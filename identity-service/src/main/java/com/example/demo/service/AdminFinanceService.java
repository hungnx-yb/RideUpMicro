package com.example.demo.service;

import com.example.demo.client.booking.BookingLookupResponse;
import com.example.demo.client.booking.BookingServiceClient;
import com.example.demo.dto.request.admin.AdjustDriverDebtRequest;
import com.example.demo.dto.response.ApiResponse;
import com.example.demo.dto.request.admin.BroadcastAudienceRequest;
import com.example.demo.dto.response.admin.BroadcastAudienceResponse;
import com.example.demo.dto.response.admin.DebtTransactionResponse;
import com.example.demo.dto.response.admin.DriverDebtResponse;
import com.example.demo.dto.response.admin.FinanceSummaryResponse;
import com.example.demo.dto.response.driver.CommissionConfigResponse;
import com.example.demo.entity.DebtTransaction;
import com.example.demo.entity.DriverProfile;
import com.example.demo.entity.User;
import com.example.demo.enums.DebtTransactionType;
import com.example.demo.enums.DriverStatus;
import com.example.demo.enums.Role;
import com.example.demo.exception.AppException;
import com.example.demo.exception.ErrorCode;
import com.example.demo.kafka.producer.DebtReminderEventPublisher;
import com.example.demo.repository.DebtTransactionRepository;
import com.example.demo.repository.DriverProfileRepository;
import com.example.demo.repository.UserRepository;
import feign.FeignException;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * ADM-FEAT-02 (phần công nợ & hoa hồng) và ADM-FEAT-04 (lọc người nhận phát sóng).
 */
@Slf4j
@Service
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class AdminFinanceService {

    private static final BigDecimal WARNING_RATIO = new BigDecimal("0.8");

    DriverProfileRepository driverProfileRepository;
    DebtTransactionRepository debtTransactionRepository;
    UserRepository userRepository;
    CommissionService commissionService;
    DebtLedgerService debtLedgerService;
    DebtReminderEventPublisher debtReminderEventPublisher;
    BookingServiceClient bookingServiceClient;

    @Transactional(readOnly = true)
    public FinanceSummaryResponse getFinanceSummary(LocalDate fromDate, LocalDate toDate, String paymentMethod) {
        return getFinanceSummary(fromDate, toDate, paymentMethod, null);
    }

    /**
     * @param driverCccd CCCD tài xế; có giá trị thì chỉ tính hoa hồng/công nợ của tài xế đó
     */
    @Transactional(readOnly = true)
    public FinanceSummaryResponse getFinanceSummary(LocalDate fromDate, LocalDate toDate, String paymentMethod,
                                                    String driverCccd) {
        LocalDateTime from = (fromDate != null ? fromDate : LocalDate.now().withDayOfMonth(1)).atStartOfDay();
        LocalDateTime to = (toDate != null ? toDate : LocalDate.now()).plusDays(1).atStartOfDay();
        String method = paymentMethod == null ? "ALL" : paymentMethod.trim().toUpperCase(Locale.ROOT);

        if (driverCccd != null && !driverCccd.isBlank()) {
            return getDriverFinanceSummary(driverCccd.trim(), from, to, method);
        }

        BigDecimal cashCommission = "STRIPE".equals(method) ? BigDecimal.ZERO
                : debtTransactionRepository.sumCommission(EnumSet.of(DebtTransactionType.CASH_COMMISSION), from, to);
        BigDecimal stripeCommission = "CASH".equals(method) ? BigDecimal.ZERO
                : debtTransactionRepository.sumCommission(EnumSet.of(DebtTransactionType.STRIPE_COMMISSION), from, to);

        BigDecimal creditLimit = resolveCreditLimit();

        return FinanceSummaryResponse.builder()
                .cashCommission(cashCommission)
                .stripeCommission(stripeCommission)
                .commissionRevenue(cashCommission.add(stripeCommission))
                .outstandingDebt(driverProfileRepository.sumOutstandingDebt())
                .stripeOffsetRecovered(debtTransactionRepository.sumDebtReduced(DebtTransactionType.STRIPE_OFFSET, from, to))
                .manualDebtPaid(debtTransactionRepository.sumDebtReduced(DebtTransactionType.MANUAL_PAYMENT, from, to))
                .driversWithDebt(driverProfileRepository.countDriversWithDebt())
                .driversOverLimit(driverProfileRepository.countDriversOverLimit(creditLimit))
                .creditLimit(creditLimit)
                .build();
    }

    private FinanceSummaryResponse getDriverFinanceSummary(String cccd, LocalDateTime from, LocalDateTime to,
                                                           String method) {
        DriverProfile profile = driverProfileRepository.findByCccd(cccd)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));
        String driverUserId = profile.getUser() != null ? profile.getUser().getId() : null;
        if (driverUserId == null) {
            throw new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND);
        }

        BigDecimal cashCommission = "STRIPE".equals(method) ? BigDecimal.ZERO
                : debtTransactionRepository.sumDriverCommission(driverUserId,
                        EnumSet.of(DebtTransactionType.CASH_COMMISSION), from, to);
        BigDecimal stripeCommission = "CASH".equals(method) ? BigDecimal.ZERO
                : debtTransactionRepository.sumDriverCommission(driverUserId,
                        EnumSet.of(DebtTransactionType.STRIPE_COMMISSION), from, to);
        BigDecimal debt = profile.getSystemDebt() != null ? profile.getSystemDebt() : BigDecimal.ZERO;
        BigDecimal creditLimit = resolveCreditLimit();

        return FinanceSummaryResponse.builder()
                .cashCommission(cashCommission)
                .stripeCommission(stripeCommission)
                .commissionRevenue(cashCommission.add(stripeCommission))
                .outstandingDebt(debt)
                .stripeOffsetRecovered(debtTransactionRepository.sumDriverDebtReduced(
                        driverUserId, DebtTransactionType.STRIPE_OFFSET, from, to))
                .manualDebtPaid(debtTransactionRepository.sumDriverDebtReduced(
                        driverUserId, DebtTransactionType.MANUAL_PAYMENT, from, to))
                .driversWithDebt(debt.compareTo(BigDecimal.ZERO) > 0 ? 1 : 0)
                .driversOverLimit(debt.compareTo(creditLimit) >= 0 ? 1 : 0)
                .creditLimit(creditLimit)
                .driverUserId(driverUserId)
                .driverName(profile.getUser().getFullName())
                .driverCccd(profile.getCccd())
                .driverBookingIds(debtTransactionRepository.findDriverBookingIds(driverUserId,
                        EnumSet.of(DebtTransactionType.CASH_COMMISSION, DebtTransactionType.STRIPE_COMMISSION)))
                .build();
    }

    /**
     * Sổ công nợ tài xế. status: ALL | NORMAL | WARNING | BLOCKED
     */
    @Transactional(readOnly = true)
    public List<DriverDebtResponse> getDriverDebts(String keyword, String status) {
        BigDecimal creditLimit = resolveCreditLimit();
        String kw = keyword == null ? "" : keyword.trim().toLowerCase(Locale.ROOT);
        String statusFilter = status == null || status.isBlank() ? "ALL" : status.trim().toUpperCase(Locale.ROOT);

        return driverProfileRepository.findForDebtLedger(DriverStatus.APPROVED).stream()
                .map(profile -> toDebtResponse(profile, creditLimit))
                .filter(row -> "ALL".equals(statusFilter) || statusFilter.equals(row.getDebtStatus()))
                .filter(row -> kw.isEmpty() || matches(row, kw))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<DebtTransactionResponse> getDriverDebtTransactions(String driverUserId) {
        return debtTransactionRepository.findTop100ByDriverUserIdOrderByCreatedAtDesc(driverUserId).stream()
                .map(this::toTransactionResponse)
                .toList();
    }

    /**
     * ADM-FEAT-02: Admin điều chỉnh công nợ thủ công (cộng phạt vi phạm hoặc trừ bù khách bùng chuyến)
     * và bắn Kafka event gửi thông báo tới tài xế.
     */
    @Transactional
    public DriverDebtResponse adjustDriverDebt(String driverUserId, AdjustDriverDebtRequest request) {
        if (request == null || request.getAmount() == null || request.getAmount().signum() == 0
                || request.getReason() == null || request.getReason().isBlank()) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        DriverProfile profile = driverProfileRepository.findByUserId(driverUserId)
                .or(() -> driverProfileRepository.findById(driverUserId))
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));

        BigDecimal debtBefore = profile.getSystemDebt() != null ? profile.getSystemDebt() : BigDecimal.ZERO;
        BigDecimal debtAfter = debtBefore.add(request.getAmount());
        if (debtAfter.compareTo(BigDecimal.ZERO) < 0) {
            debtAfter = BigDecimal.ZERO;
        }
        BigDecimal actualDelta = debtAfter.subtract(debtBefore);

        profile.setSystemDebt(debtAfter);
        driverProfileRepository.save(profile);

        String trimmedReason = request.getReason().trim();
        String bookingCode = request.getBookingCode() != null && !request.getBookingCode().isBlank()
                ? request.getBookingCode().trim().toUpperCase(Locale.ROOT)
                : null;
        String bookingId = request.getBookingId() != null && !request.getBookingId().isBlank()
                ? request.getBookingId().trim()
                : null;

        if (bookingCode != null) {
            BookingLookupResponse resolvedBooking = resolveBookingByCode(bookingCode);
            bookingId = resolvedBooking.getId();
            if (resolvedBooking.getBookingCode() != null && !resolvedBooking.getBookingCode().isBlank()) {
                bookingCode = resolvedBooking.getBookingCode();
            }
        }

        String resolvedUserId = profile.getUser() != null ? profile.getUser().getId() : driverUserId;
        BigDecimal creditLimit = resolveCreditLimit();

        if (actualDelta.signum() != 0) {
            debtLedgerService.recordDebtChange(
                    profile,
                    DebtTransactionType.ADJUSTMENT,
                    bookingId,
                    debtBefore,
                    debtAfter,
                    trimmedReason
            );
            debtReminderEventPublisher.publishDebtAdjusted(
                    resolvedUserId,
                    actualDelta,
                    debtBefore,
                    debtAfter,
                    trimmedReason,
                    bookingId,
                    bookingCode
            );
            debtReminderEventPublisher.publishIfThresholdCrossed(resolvedUserId, debtBefore, debtAfter, creditLimit);
        }

        return toDebtResponse(profile, creditLimit);
    }

    /**
     * ADM-FEAT-04: Lọc danh sách userId nhận thông báo theo vai trò / tỉnh hoạt động / điểm uy tín.
     */
    @Transactional(readOnly = true)
    public BroadcastAudienceResponse resolveAudience(BroadcastAudienceRequest request, boolean includeUserIds) {
        String role = request.getTargetRole() == null ? "ALL" : request.getTargetRole().trim().toUpperCase(Locale.ROOT);
        List<String> userIds;

        switch (role) {
            case "DRIVER" -> {
                Set<String> provinceFilter = request.getProvinceIds() == null
                        ? Set.of() : new HashSet<>(request.getProvinceIds());
                int minRep = request.getMinReputation() != null ? request.getMinReputation() : 0;
                int maxRep = request.getMaxReputation() != null ? request.getMaxReputation() : 100;

                userIds = driverProfileRepository.findAllByStatus(DriverStatus.APPROVED).stream()
                        .filter(p -> p.getUser() != null)
                        .filter(p -> {
                            int rep = p.getReputationScore() != null ? p.getReputationScore() : 80;
                            return rep >= minRep && rep <= maxRep;
                        })
                        .filter(p -> provinceFilter.isEmpty()
                                || (p.getOperatingProvinceIds() != null
                                && p.getOperatingProvinceIds().stream().anyMatch(provinceFilter::contains)))
                        .map(p -> p.getUser().getId())
                        .distinct()
                        .toList();
            }
            case "CUSTOMER" -> userIds = userRepository.findIdsByRole(Role.CUSTOMER);
            default -> userIds = userRepository.findAllIds();
        }

        return BroadcastAudienceResponse.builder()
                .totalRecipients(userIds.size())
                .userIds(includeUserIds ? userIds : null)
                .build();
    }

    // ===================== Helpers =====================

    private BookingLookupResponse resolveBookingByCode(String bookingCode) {
        try {
            ApiResponse<BookingLookupResponse> response = bookingServiceClient.getBookingByCode(bookingCode);
            BookingLookupResponse booking = response != null ? response.getResult() : null;
            if (booking == null || booking.getId() == null || booking.getId().isBlank()) {
                throw new AppException(ErrorCode.BOOKING_NOT_FOUND);
            }
            return booking;
        } catch (FeignException.NotFound e) {
            throw new AppException(ErrorCode.BOOKING_NOT_FOUND);
        } catch (AppException e) {
            throw e;
        } catch (Exception e) {
            log.warn("[AdminFinance] Failed to lookup bookingCode={}: {}", bookingCode, e.getMessage());
            throw new AppException(ErrorCode.BOOKING_NOT_FOUND);
        }
    }

    private BigDecimal resolveCreditLimit() {
        CommissionConfigResponse config = commissionService.getCommissionConfig();
        return config.getCreditLimit() != null ? config.getCreditLimit() : CommissionService.DEFAULT_CREDIT_LIMIT;
    }

    private DriverDebtResponse toDebtResponse(DriverProfile profile, BigDecimal creditLimit) {
        User user = profile.getUser();
        BigDecimal debt = profile.getSystemDebt() != null ? profile.getSystemDebt() : BigDecimal.ZERO;

        String debtStatus = "NORMAL";
        if (creditLimit.signum() > 0) {
            if (debt.compareTo(creditLimit) >= 0) {
                debtStatus = "BLOCKED";
            } else if (debt.compareTo(creditLimit.multiply(WARNING_RATIO).setScale(2, RoundingMode.HALF_UP)) >= 0) {
                debtStatus = "WARNING";
            }
        }

        return DriverDebtResponse.builder()
                .driverProfileId(profile.getId())
                .userId(user != null ? user.getId() : null)
                .fullName(user != null ? user.getFullName() : null)
                .email(user != null ? user.getEmail() : null)
                .phoneNumber(user != null ? user.getPhoneNumber() : null)
                .plateNumber(profile.getVehicle() != null ? profile.getVehicle().getPlateNumber() : null)
                .operatingProvinceIds(profile.getOperatingProvinceIds())
                .systemDebt(debt)
                .creditLimit(creditLimit)
                .reputationScore(profile.getReputationScore())
                .driverRating(profile.getDriverRating())
                .debtStatus(debtStatus)
                .build();
    }

    private boolean matches(DriverDebtResponse row, String kw) {
        return contains(row.getFullName(), kw) || contains(row.getEmail(), kw)
                || contains(row.getPhoneNumber(), kw) || contains(row.getPlateNumber(), kw);
    }

    private boolean contains(String value, String kw) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(kw);
    }

    private DebtTransactionResponse toTransactionResponse(DebtTransaction tx) {
        return DebtTransactionResponse.builder()
                .id(tx.getId())
                .bookingId(tx.getBookingId())
                .type(tx.getType().name())
                .paymentMethod(tx.getPaymentMethod())
                .grossAmount(tx.getGrossAmount())
                .commissionRate(tx.getCommissionRate())
                .commissionAmount(tx.getCommissionAmount())
                .debtChange(tx.getDebtChange())
                .debtBefore(tx.getDebtBefore())
                .debtAfter(tx.getDebtAfter())
                .note(tx.getNote())
                .createdAt(tx.getCreatedAt())
                .build();
    }
}
