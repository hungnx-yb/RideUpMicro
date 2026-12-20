package com.example.demo.service;

import com.example.demo.dto.response.admin.DebtTransactionResponse;
import com.example.demo.dto.response.driver.DriverProfitSummaryResponse;
import com.example.demo.entity.DebtTransaction;
import com.example.demo.entity.DriverProfile;
import com.example.demo.enums.DebtTransactionType;
import com.example.demo.repository.DebtTransactionRepository;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.List;

/**
 * ADM-FEAT-02: Ghi sổ cái mọi biến động công nợ của tài xế.
 * Gọi trong cùng transaction với thao tác cập nhật DriverProfile.systemDebt.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class DebtLedgerService {

    DebtTransactionRepository debtTransactionRepository;

    /** Cuốc xe này đã được ghi nhận hoa hồng chưa (chống cộng nợ trùng khi Kafka retry) */
    public boolean isCommissionRecorded(String bookingId) {
        if (bookingId == null || bookingId.isBlank()) {
            return false;
        }
        return debtTransactionRepository.existsByBookingIdAndTypeIn(bookingId,
                EnumSet.of(DebtTransactionType.CASH_COMMISSION, DebtTransactionType.STRIPE_COMMISSION));
    }

    public void recordCommission(DriverProfile profile, String bookingId, String paymentMethod,
                                 BigDecimal grossAmount, BigDecimal rate, BigDecimal commission,
                                 BigDecimal debtBefore, BigDecimal debtAfter) {
        boolean isCash = paymentMethod == null || "CASH".equalsIgnoreCase(paymentMethod);
        save(DebtTransaction.builder()
                .driverProfileId(profile.getId())
                .driverUserId(resolveUserId(profile))
                .bookingId(bookingId)
                .type(isCash ? DebtTransactionType.CASH_COMMISSION : DebtTransactionType.STRIPE_COMMISSION)
                .paymentMethod(isCash ? "CASH" : "STRIPE")
                .grossAmount(grossAmount)
                .commissionRate(rate)
                .commissionAmount(commission)
                .debtChange(debtAfter.subtract(debtBefore))
                .debtBefore(debtBefore)
                .debtAfter(debtAfter)
                .note(isCash ? "Hoa hồng cuốc tiền mặt cộng vào công nợ" : "Hoa hồng cuốc Stripe trích tại nguồn")
                .build());
    }

    public void recordDebtChange(DriverProfile profile, DebtTransactionType type,
                                 BigDecimal debtBefore, BigDecimal debtAfter, String note) {
        recordDebtChange(profile, type, null, debtBefore, debtAfter, note);
    }

    public void recordDebtChange(DriverProfile profile, DebtTransactionType type, String bookingId,
                                 BigDecimal debtBefore, BigDecimal debtAfter, String note) {
        save(DebtTransaction.builder()
                .driverProfileId(profile.getId())
                .driverUserId(resolveUserId(profile))
                .bookingId(bookingId)
                .type(type)
                .paymentMethod(type == DebtTransactionType.STRIPE_OFFSET ? "STRIPE" : null)
                .debtChange(debtAfter.subtract(debtBefore))
                .debtBefore(debtBefore)
                .debtAfter(debtAfter)
                .note(note)
                .build());
    }

    public void recordAdjustment(DriverProfile profile, String bookingId, String paymentMethod,
                                 BigDecimal grossAmount, BigDecimal commissionRate, BigDecimal commissionAmount,
                                 BigDecimal debtBefore, BigDecimal debtAfter, String note) {
        save(DebtTransaction.builder()
                .driverProfileId(profile.getId())
                .driverUserId(resolveUserId(profile))
                .bookingId(bookingId)
                .type(DebtTransactionType.ADJUSTMENT)
                .paymentMethod(paymentMethod)
                .grossAmount(grossAmount)
                .commissionRate(commissionRate)
                .commissionAmount(commissionAmount)
                .debtChange(debtAfter.subtract(debtBefore))
                .debtBefore(debtBefore)
                .debtAfter(debtAfter)
                .note(note)
                .build());
    }

    private void save(DebtTransaction transaction) {
        debtTransactionRepository.save(transaction);
        log.info("[DebtLedger] {} driver={} change={} ({} -> {})", transaction.getType(),
                transaction.getDriverUserId(), transaction.getDebtChange(),
                transaction.getDebtBefore(), transaction.getDebtAfter());
    }

    private String resolveUserId(DriverProfile profile) {
        return profile.getUser() != null ? profile.getUser().getId() : profile.getId();
    }

    /**
     * Tổng hợp doanh thu gộp, hoa hồng thực tế đã ghi nhận và lợi nhuận thực nhận của tài xế theo khoảng ngày.
     */
    public DriverProfitSummaryResponse getDriverProfitSummary(String driverUserId, LocalDate startDate, LocalDate endDate) {
        LocalDate effectiveStart = startDate != null ? startDate : LocalDate.now().withDayOfMonth(1);
        LocalDate effectiveEnd = endDate != null ? endDate : LocalDate.now();
        if (effectiveStart.isAfter(effectiveEnd)) {
            LocalDate tmp = effectiveStart;
            effectiveStart = effectiveEnd;
            effectiveEnd = tmp;
        }
        LocalDateTime from = effectiveStart.atStartOfDay();
        LocalDateTime to = effectiveEnd.plusDays(1).atStartOfDay();
        EnumSet<DebtTransactionType> commissionTypes = EnumSet.of(
                DebtTransactionType.CASH_COMMISSION,
                DebtTransactionType.STRIPE_COMMISSION,
                DebtTransactionType.ADJUSTMENT
        );

        BigDecimal gross = debtTransactionRepository.sumDriverGross(driverUserId, commissionTypes, from, to);
        BigDecimal commission = debtTransactionRepository.sumDriverCommission(driverUserId, commissionTypes, from, to);
        BigDecimal offset = debtTransactionRepository.sumDriverDebtReduced(
                driverUserId, DebtTransactionType.STRIPE_OFFSET, from, to);
        if (gross == null) gross = BigDecimal.ZERO;
        if (commission == null) commission = BigDecimal.ZERO;
        if (offset == null) offset = BigDecimal.ZERO;
        // Cấn trừ bản chất là thu hoa hồng nên lợi nhuận chỉ = doanh thu - hoa hồng
        BigDecimal net = gross.subtract(commission).max(BigDecimal.ZERO);

        return DriverProfitSummaryResponse.builder()
                .grossRevenue(gross)
                .totalCommission(commission)
                .totalOffset(offset)
                .netProfit(net)
                .build();
    }

    /**
     * Lấy danh sách biến động công nợ của tài xế (lọc theo danh sách bookingId nếu có, hoặc 100 giao dịch gần nhất).
     */
    public List<DebtTransactionResponse> getDriverDebtTransactions(String driverUserId, List<String> bookingIds) {
        List<DebtTransaction> txs = (bookingIds != null && !bookingIds.isEmpty())
                ? debtTransactionRepository.findByDriverUserIdAndBookingIdInOrderByCreatedAtDesc(driverUserId, bookingIds)
                : debtTransactionRepository.findTop100ByDriverUserIdOrderByCreatedAtDesc(driverUserId);

        return txs.stream()
                .map(tx -> DebtTransactionResponse.builder()
                        .id(tx.getId())
                        .bookingId(tx.getBookingId())
                        .type(tx.getType() != null ? tx.getType().name() : null)
                        .paymentMethod(tx.getPaymentMethod())
                        .grossAmount(tx.getGrossAmount())
                        .commissionRate(tx.getCommissionRate())
                        .commissionAmount(tx.getCommissionAmount())
                        .debtChange(tx.getDebtChange())
                        .debtBefore(tx.getDebtBefore())
                        .debtAfter(tx.getDebtAfter())
                        .note(tx.getNote())
                        .createdAt(tx.getCreatedAt())
                        .build())
                .toList();
    }
}
