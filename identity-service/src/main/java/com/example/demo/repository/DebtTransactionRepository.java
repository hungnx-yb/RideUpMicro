package com.example.demo.repository;

import com.example.demo.entity.DebtTransaction;
import com.example.demo.enums.DebtTransactionType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface DebtTransactionRepository extends JpaRepository<DebtTransaction, String> {

    List<DebtTransaction> findTop100ByDriverUserIdOrderByCreatedAtDesc(String driverUserId);

    List<DebtTransaction> findByDriverUserIdAndBookingIdInOrderByCreatedAtDesc(
            String driverUserId, Collection<String> bookingIds);

    boolean existsByBookingIdAndTypeIn(String bookingId, Collection<DebtTransactionType> types);

    Optional<DebtTransaction> findTopByDriverUserIdAndBookingIdAndTypeOrderByCreatedAtDesc(
            String driverUserId, String bookingId, DebtTransactionType type);

    @Query("""
            SELECT COALESCE(SUM(t.commissionAmount), 0) FROM DebtTransaction t
            WHERE (t.type = :primaryType
                   OR (t.type = com.example.demo.enums.DebtTransactionType.ADJUSTMENT AND t.paymentMethod = :paymentMethod))
              AND t.createdAt >= :from AND t.createdAt < :to
            """)
    BigDecimal sumCommissionByMethod(@Param("primaryType") DebtTransactionType primaryType,
                                     @Param("paymentMethod") String paymentMethod,
                                     @Param("from") LocalDateTime from,
                                     @Param("to") LocalDateTime to);

    @Query("""
            SELECT COALESCE(SUM(t.grossAmount), 0) FROM DebtTransaction t
            WHERE t.type = com.example.demo.enums.DebtTransactionType.ADJUSTMENT
              AND t.paymentMethod = :paymentMethod
              AND t.createdAt >= :from AND t.createdAt < :to
            """)
    BigDecimal sumGrossAdjustmentByMethod(@Param("paymentMethod") String paymentMethod,
                                          @Param("from") LocalDateTime from,
                                          @Param("to") LocalDateTime to);

    @Query("""
            SELECT COALESCE(SUM(t.commissionAmount), 0) FROM DebtTransaction t
            WHERE t.driverUserId = :driverUserId
              AND (t.type = :primaryType
                   OR (t.type = com.example.demo.enums.DebtTransactionType.ADJUSTMENT AND t.paymentMethod = :paymentMethod))
              AND t.createdAt >= :from AND t.createdAt < :to
            """)
    BigDecimal sumDriverCommissionByMethod(@Param("driverUserId") String driverUserId,
                                           @Param("primaryType") DebtTransactionType primaryType,
                                           @Param("paymentMethod") String paymentMethod,
                                           @Param("from") LocalDateTime from,
                                           @Param("to") LocalDateTime to);

    @Query("""
            SELECT COALESCE(SUM(t.grossAmount), 0) FROM DebtTransaction t
            WHERE t.driverUserId = :driverUserId
              AND t.type = com.example.demo.enums.DebtTransactionType.ADJUSTMENT
              AND t.paymentMethod = :paymentMethod
              AND t.createdAt >= :from AND t.createdAt < :to
            """)
    BigDecimal sumDriverGrossAdjustmentByMethod(@Param("driverUserId") String driverUserId,
                                                @Param("paymentMethod") String paymentMethod,
                                                @Param("from") LocalDateTime from,
                                                @Param("to") LocalDateTime to);

    @Query("""
            SELECT COALESCE(SUM(t.commissionAmount), 0) FROM DebtTransaction t
            WHERE t.type IN :types
              AND t.createdAt >= :from AND t.createdAt < :to
            """)
    BigDecimal sumCommission(@Param("types") Collection<DebtTransactionType> types,
                             @Param("from") LocalDateTime from,
                             @Param("to") LocalDateTime to);

    /** Tổng số nợ đã giảm (debtChange âm) theo loại giao dịch */
    @Query("""
            SELECT COALESCE(SUM(-t.debtChange), 0) FROM DebtTransaction t
            WHERE t.type = :type
              AND t.createdAt >= :from AND t.createdAt < :to
            """)
    BigDecimal sumDebtReduced(@Param("type") DebtTransactionType type,
                              @Param("from") LocalDateTime from,
                              @Param("to") LocalDateTime to);

    @Query("""
            SELECT COALESCE(SUM(t.commissionAmount), 0) FROM DebtTransaction t
            WHERE t.driverUserId = :driverUserId
              AND t.type IN :types
              AND t.createdAt >= :from AND t.createdAt < :to
            """)
    BigDecimal sumDriverCommission(@Param("driverUserId") String driverUserId,
                                   @Param("types") Collection<DebtTransactionType> types,
                                   @Param("from") LocalDateTime from,
                                   @Param("to") LocalDateTime to);

    @Query("""
            SELECT COALESCE(SUM(t.grossAmount), 0) FROM DebtTransaction t
            WHERE t.driverUserId = :driverUserId
              AND t.type IN :types
              AND t.createdAt >= :from AND t.createdAt < :to
            """)
    BigDecimal sumDriverGross(@Param("driverUserId") String driverUserId,
                              @Param("types") Collection<DebtTransactionType> types,
                              @Param("from") LocalDateTime from,
                              @Param("to") LocalDateTime to);

    @Query("""
            SELECT COALESCE(SUM(-t.debtChange), 0) FROM DebtTransaction t
            WHERE t.driverUserId = :driverUserId
              AND t.type = :type
              AND t.createdAt >= :from AND t.createdAt < :to
            """)
    BigDecimal sumDriverDebtReduced(@Param("driverUserId") String driverUserId,
                                    @Param("type") DebtTransactionType type,
                                    @Param("from") LocalDateTime from,
                                    @Param("to") LocalDateTime to);

    /** Mã các vé đã phát sinh hoa hồng của một tài xế (mỗi vé hoàn thành có 1 giao dịch hoa hồng) */
    @Query("""
            SELECT DISTINCT t.bookingId FROM DebtTransaction t
            WHERE t.driverUserId = :driverUserId
              AND t.type IN :types
              AND t.bookingId IS NOT NULL
            """)
    List<String> findDriverBookingIds(@Param("driverUserId") String driverUserId,
                                      @Param("types") Collection<DebtTransactionType> types);
}
