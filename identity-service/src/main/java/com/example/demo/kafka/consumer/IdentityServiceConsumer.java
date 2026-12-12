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

                    // 1. Tính hoa hồng cá nhân hóa theo snapshot của chuyến (đồng nhất giữa identity-service và payment-service)
                    java.math.BigDecimal dynamicRate = commissionService.resolveTripCommissionRate(event.getTripId(), driverProfile);
                    java.math.BigDecimal commission = event.getTotalAmount().multiply(dynamicRate)
                            .setScale(0, java.math.RoundingMode.HALF_UP);

                    // 2. Với cuốc tiền mặt (CASH), cộng công nợ hoa hồng cho tài xế. Với STRIPE, sàn đã tự trích giữ hoa hồng tại nguồn.
                    boolean isCash = event.getPaymentMethod() == null || "CASH".equalsIgnoreCase(event.getPaymentMethod());
                    java.math.BigDecimal debtBefore = driverProfile.getSystemDebt() != null ? driverProfile.getSystemDebt() : java.math.BigDecimal.ZERO;
                    java.math.BigDecimal debtDelta = isCash ? commission : java.math.BigDecimal.ZERO;
                    java.math.BigDecimal debtAfter = debtBefore.add(debtDelta);
                    int nextRides = (driverProfile.getTotalDriverRides() != null ? driverProfile.getTotalDriverRides() : 0) + 1;
                    int currentReputation = driverProfile.getReputationScore();
                    String driverProfileId = driverProfile.getId();
                    String driverUserId = driverProfile.getUser() != null ? driverProfile.getUser().getId() : null;

                    // ADM-FEAT-02: ghi sổ cái hoa hồng (phục vụ thống kê doanh thu sàn & lịch sử nợ)
                    debtLedgerService.recordCommission(driverProfile, event.getBookingId(), event.getPaymentMethod(),
                            event.getTotalAmount(), dynamicRate, commission,
                            debtBefore, debtAfter);

                    // 3. Atomic update công nợ & tổng số cuốc hoàn thành (không đụng reputation_score / driver_rating)
                    driverProfileRepository.recordBookingCompletedStats(driverProfileId, debtDelta);

                    // 4. Tự động nhắc nợ khi công nợ vừa chạm 80% / 100% hạn mức
                    if (isCash) {
                        java.math.BigDecimal creditLimit = commissionService.getCommissionConfig().getCreditLimit();
                        if (creditLimit == null) creditLimit = com.example.demo.service.CommissionService.DEFAULT_CREDIT_LIMIT;
                        debtReminderEventPublisher.publishIfThresholdCrossed(
                                driverUserId, debtBefore, debtAfter, creditLimit);
                    }

                    log.info("[Kafka][Commission] Applied dynamic rate {} (commission: {}) to driver {}. Total debt: {}, total rides: {}, reputation: {}",
                            dynamicRate, commission, event.getDriverId(), debtAfter,
                            nextRides, currentReputation);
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
                commissionService.snapshotTripRateIfAbsent(event.getTripId(), event.getDriverId());
                int updated = driverProfileRepository.adjustReputationScore(event.getDriverId(), 1);
                if (updated > 0) {
                    log.info("[Kafka][Reputation] Rewarded +1 reputation atomically on trip completion (tripId={}) for driver {}",
                            event.getTripId(), event.getDriverId());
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
                commissionService.snapshotTripRateIfAbsent(event.getTripId(), event.getDriverId());
                int updated = driverProfileRepository.adjustReputationScore(event.getDriverId(), -event.getPenaltyPoints());
                if (updated > 0) {
                    log.info("[Kafka][Reputation] Deducted -{} reputation atomically for driver {} (tripId={}, reason='{}')",
                            event.getPenaltyPoints(), event.getDriverId(), event.getTripId(), event.getReason());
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
