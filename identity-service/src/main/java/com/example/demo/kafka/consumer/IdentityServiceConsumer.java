package com.example.demo.kafka.consumer;

import com.example.demo.entity.User;
import com.example.demo.exception.AppException;
import com.example.demo.exception.ErrorCode;
import com.example.demo.repository.UserRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.example.demo.dto.event.DriverRatingUpdatedEvent;
import com.example.demo.entity.DriverProfile;
import com.example.demo.repository.DriverProfileRepository;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.DltHandler;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.annotation.RetryableTopic;
import org.springframework.kafka.support.Acknowledgment;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Component
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class IdentityServiceConsumer {

    DriverProfileRepository driverProfileRepository;
    ObjectMapper objectMapper;
    UserRepository userRepository;
    com.example.demo.service.CommissionService commissionService;
    com.example.demo.service.DebtLedgerService debtLedgerService;
    com.example.demo.kafka.producer.DebtReminderEventPublisher debtReminderEventPublisher;

    @RetryableTopic(
            exclude = {JsonProcessingException.class, IllegalArgumentException.class}
    )
    @Transactional
    @KafkaListener(
            topics = "${app.kafka.topics.driver-rating-updated}",
            groupId = "${spring.kafka.consumer.group-id}"
    )
    public void consumeDriverRatingUpdated(String payload, Acknowledgment ack) {
        log.info("[Kafka] Received DriverRatingUpdatedEvent: {}", payload);
        try {
            DriverRatingUpdatedEvent event = objectMapper.readValue(payload, DriverRatingUpdatedEvent.class);
            DriverProfile driverProfile = driverProfileRepository.findById(event.getDriverId())
                    .or(() -> driverProfileRepository.findByUserId(event.getDriverId()))
                    .orElse(null);

            if (driverProfile != null) {
                driverProfile.setDriverRating(event.getAverageRating());

                // Thưởng +1 điểm uy tín nếu đánh giá đạt 5 sao (tối đa 100)
                if (event.getAverageRating() >= 5.0) {
                    int currentRep = driverProfile.getReputationScore();
                    if (currentRep < 100) {
                        driverProfile.setReputationScore(currentRep + 1);
                        log.info("[Kafka][Reputation] Rewarded +1 reputation for 5-star rating to driver {}. New score: {}",
                                event.getDriverId(), driverProfile.getReputationScore());
                    }
                }

                driverProfileRepository.save(driverProfile);
                log.info("[Kafka] Updated driver rating to {} for driverId: {}",
                        event.getAverageRating(), event.getDriverId());
            } else {
                log.warn("[Kafka] DriverProfile not found for driverId: {}. Skipping.", event.getDriverId());
            }

            ack.acknowledge();

        } catch (JsonProcessingException e) {
            log.error("[Kafka][POISON-PILL] Cannot deserialize, sending to DLT. payload={}", payload, e);
            throw new IllegalArgumentException("Poison pill detected", e);
        } catch (Exception e) {
            log.error("[Kafka] Transient error, will retry via RetryableTopic.", e);
            throw e;
        }
    }

    @RetryableTopic(exclude = {JsonProcessingException.class, IllegalArgumentException.class})
    @Transactional
    @KafkaListener(
            topics = "${app.kafka.topics.booking-completed}",
            groupId = "${spring.kafka.consumer.group-id}"
    )
    public void consumeBookingCompleted(String payload, Acknowledgment ack) {
        log.info("[Kafka] Received BookingCompletedEvent: {}", payload);
        try {
            com.example.demo.dto.event.BookingCompletedEvent event = objectMapper.readValue(payload, com.example.demo.dto.event.BookingCompletedEvent.class);
            if (event.getDriverId() != null && event.getTotalAmount() != null) {
                DriverProfile driverProfile = driverProfileRepository.findById(event.getDriverId())
                        .or(() -> driverProfileRepository.findByUserId(event.getDriverId()))
                        .orElse(null);

                if (driverProfile != null && debtLedgerService.isCommissionRecorded(event.getBookingId())) {
                    // Kafka retry / gửi lặp: cuốc này đã được ghi nhận hoa hồng => bỏ qua để không cộng nợ 2 lần
                    log.warn("[Kafka] Commission for booking {} already recorded. Skipping duplicate event.", event.getBookingId());
                } else if (driverProfile != null) {

                    // 1. Tính hoa hồng cá nhân hóa theo thời gian thực (12% - 25%)
                    java.math.BigDecimal dynamicRate = commissionService.calculateCommissionRate(driverProfile);
                    java.math.BigDecimal commission = event.getTotalAmount().multiply(dynamicRate)
                            .setScale(0, java.math.RoundingMode.HALF_UP);

                    // 2. Với cuốc tiền mặt (CASH), cộng công nợ hoa hồng cho tài xế. Với STRIPE, sàn đã tự trích giữ hoa hồng tại nguồn.
                    boolean isCash = event.getPaymentMethod() == null || "CASH".equalsIgnoreCase(event.getPaymentMethod());
                    java.math.BigDecimal debtBefore = driverProfile.getSystemDebt() != null ? driverProfile.getSystemDebt() : java.math.BigDecimal.ZERO;
                    if (isCash) {
                        driverProfile.setSystemDebt(debtBefore.add(commission));
                    }
                    // ADM-FEAT-02: ghi sổ cái hoa hồng (phục vụ thống kê doanh thu sàn & lịch sử nợ)
                    debtLedgerService.recordCommission(driverProfile, event.getBookingId(), event.getPaymentMethod(),
                            event.getTotalAmount(), dynamicRate, commission,
                            debtBefore, driverProfile.getSystemDebt() != null ? driverProfile.getSystemDebt() : debtBefore);

                    // 3. Tăng tổng số cuốc hoàn thành của tài xế
                    int currentRides = driverProfile.getTotalDriverRides() != null ? driverProfile.getTotalDriverRides() : 0;
                    driverProfile.setTotalDriverRides(currentRides + 1);

                    driverProfileRepository.save(driverProfile);

                    // 4. Tự động nhắc nợ khi công nợ vừa chạm 80% / 100% hạn mức
                    if (isCash) {
                        java.math.BigDecimal creditLimit = commissionService.getCommissionConfig().getCreditLimit();
                        if (creditLimit == null) creditLimit = com.example.demo.service.CommissionService.DEFAULT_CREDIT_LIMIT;
                        String driverUserId = driverProfile.getUser() != null ? driverProfile.getUser().getId() : null;
                        debtReminderEventPublisher.publishIfThresholdCrossed(
                                driverUserId, debtBefore, driverProfile.getSystemDebt(), creditLimit);
                    }

                    log.info("[Kafka][Commission] Applied dynamic rate {} (commission: {}) to driver {}. Total debt: {}, total rides: {}, reputation: {}",
                            dynamicRate, commission, event.getDriverId(), driverProfile.getSystemDebt(),
                            driverProfile.getTotalDriverRides(), driverProfile.getReputationScore());
                } else {
                    log.warn("[Kafka] DriverProfile not found for driverId: {}", event.getDriverId());
                }
            } else {
                log.warn("[Kafka] BookingCompletedEvent missing driverId or totalAmount. payload={}", payload);
            }
            ack.acknowledge();
        } catch (JsonProcessingException e) {
            log.error("[Kafka][POISON-PILL] Cannot deserialize BookingCompletedEvent, sending to DLT. payload={}", payload, e);
            throw new IllegalArgumentException("Poison pill detected", e);
        } catch (Exception e) {
            log.error("[Kafka] Transient error processing BookingCompletedEvent.", e);
            throw e;
        }
    }

    @RetryableTopic(exclude = {JsonProcessingException.class, IllegalArgumentException.class})
    @Transactional
    @KafkaListener(
            topics = "${app.kafka.topics.trip-completed:trip.completed}",
            groupId = "${spring.kafka.consumer.group-id}"
    )
    public void consumeTripCompleted(String payload, Acknowledgment ack) {
        log.info("[Kafka] Received TripCompletedEvent: {}", payload);
        try {
            com.example.demo.dto.event.TripCompletedEvent event = objectMapper.readValue(
                    payload, com.example.demo.dto.event.TripCompletedEvent.class);

            if (event.getDriverId() != null) {
                DriverProfile driverProfile = driverProfileRepository.findById(event.getDriverId())
                        .or(() -> driverProfileRepository.findByUserId(event.getDriverId()))
                        .orElse(null);

                if (driverProfile != null) {
                    // Thưởng +1 điểm uy tín khi hoàn thành toàn bộ chuyến đi (tối đa 100)
                    int currentRep = driverProfile.getReputationScore() != null ? driverProfile.getReputationScore() : 80;
                    if (currentRep < 100) {
                        driverProfile.setReputationScore(currentRep + 1);
                        driverProfileRepository.save(driverProfile);
                        log.info("[Kafka][Reputation] Rewarded +1 reputation on trip completion (tripId={}) for driver {}. New score: {}",
                                event.getTripId(), event.getDriverId(), driverProfile.getReputationScore());
                    }
                } else {
                    log.warn("[Kafka] DriverProfile not found for driverId: {} on TripCompletedEvent.", event.getDriverId());
                }
            }
            ack.acknowledge();
        } catch (JsonProcessingException e) {
            log.error("[Kafka][POISON-PILL] Cannot deserialize TripCompletedEvent, sending to DLT. payload={}", payload, e);
            throw new IllegalArgumentException("Poison pill detected", e);
        } catch (Exception e) {
            log.error("[Kafka] Transient error processing TripCompletedEvent.", e);
            throw e;
        }
    }

    @RetryableTopic(exclude = {JsonProcessingException.class, IllegalArgumentException.class})
    @Transactional
    @KafkaListener(
            topics = "${app.kafka.topics.driver-reputation-penalty:driver.reputation.penalty}",
            groupId = "${spring.kafka.consumer.group-id}"
    )
    public void consumeDriverReputationPenalty(String payload, Acknowledgment ack) {
        log.info("[Kafka] Received DriverReputationPenaltyEvent: {}", payload);
        try {
            com.example.demo.dto.event.DriverReputationPenaltyEvent event = objectMapper.readValue(
                    payload, com.example.demo.dto.event.DriverReputationPenaltyEvent.class);

            if (event.getDriverId() != null && event.getPenaltyPoints() != null && event.getPenaltyPoints() > 0) {
                DriverProfile driverProfile = driverProfileRepository.findById(event.getDriverId())
                        .or(() -> driverProfileRepository.findByUserId(event.getDriverId()))
                        .orElse(null);

                if (driverProfile != null) {
                    int currentRep = driverProfile.getReputationScore();
                    int newRep = Math.max(0, currentRep - event.getPenaltyPoints());
                    driverProfile.setReputationScore(newRep);
                    driverProfileRepository.save(driverProfile);
                    log.info("[Kafka][Reputation] Deducted -{} reputation for driver {} (tripId={}, reason='{}'). {} -> {}",
                            event.getPenaltyPoints(), event.getDriverId(), event.getTripId(),
                            event.getReason(), currentRep, newRep);
                } else {
                    log.warn("[Kafka] DriverProfile not found for driverId: {}. Skipping penalty.", event.getDriverId());
                }
            }
            ack.acknowledge();
        } catch (JsonProcessingException e) {
            log.error("[Kafka][POISON-PILL] Cannot deserialize DriverReputationPenaltyEvent, sending to DLT. payload={}", payload, e);
            throw new IllegalArgumentException("Poison pill detected", e);
        } catch (Exception e) {
            log.error("[Kafka] Transient error processing DriverReputationPenaltyEvent.", e);
            throw e;
        }
    }

    @DltHandler
    public void handleDlt(String payload, Exception ex) {
        log.error("[DLT] Message permanently failed after all retries. " +
                "MANUAL INTERVENTION REQUIRED! payload={}, error={}", payload, ex.getMessage());
    }
}
