package com.example.demo.repository;

import com.example.demo.dto.response.user.DriverResponse;
import com.example.demo.entity.DriverProfile;
import com.example.demo.entity.User;
import com.example.demo.enums.DriverStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface DriverProfileRepository extends JpaRepository<DriverProfile, String>,
        JpaSpecificationExecutor<DriverProfile> {
    Optional<DriverProfile> findByUser(User user);
    Optional<DriverProfile> findByUserId(String userId);
    Optional<DriverProfile> findByStripeAccountId(String stripeAccountId);
    boolean existsByUser(User user);
    boolean existsByCccd(String cccd);

    Optional<DriverProfile> findByCccd(String cccd);
    boolean existsByGplx(String gplx);

    // Tài xế "đang hoạt động" = hồ sơ PENDING/APPROVED (REJECTED không tính); bỏ qua chính user đang thao tác
    @Query("""
            SELECT COUNT(d) > 0 FROM DriverProfile d
            WHERE d.user.phoneNumber = :phoneNumber
              AND d.user.id <> :excludeUserId
              AND d.status IN (com.example.demo.enums.DriverStatus.PENDING, com.example.demo.enums.DriverStatus.APPROVED)
            """)
    boolean existsActiveDriverWithPhone(@Param("phoneNumber") String phoneNumber,
                                        @Param("excludeUserId") String excludeUserId);
    long countByStatus(DriverStatus status);
    List<DriverProfile> findAllByStatus(DriverStatus status);
    // Hồ sơ đã gửi đầy đủ: cccd chỉ được ghi khi tài xế submit toàn bộ form (registerDriver).
    // Hồ sơ nháp tạo lúc chụp mặt eKYC ở bước 1 có cccd = null.
    long countByStatusAndCccdIsNotNull(DriverStatus status);
    List<DriverProfile> findAllByStatusAndCccdIsNotNull(DriverStatus status);
    List<DriverProfile> findByStatusAndReputationScoreLessThan(DriverStatus status, Integer reputationScore);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = """
            UPDATE driver_profile
            SET reputation_score = LEAST(100, GREATEST(0, COALESCE(reputation_score, 80) + :delta)),
                updated_at = NOW()
            WHERE id = :driverId OR user_id = :driverId
            """, nativeQuery = true)
    int adjustReputationScore(@Param("driverId") String driverId, @Param("delta") int delta);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = """
            UPDATE driver_profile
            SET reputation_score = LEAST(100, GREATEST(0, COALESCE(reputation_score, 80) + :reputationDelta)),
                total_driver_rides = COALESCE(total_driver_rides, 0) + 1,
                updated_at = NOW()
            WHERE id = :driverId OR user_id = :driverId
            """, nativeQuery = true)
    int recordTripCompletedStats(@Param("driverId") String driverId, @Param("reputationDelta") int reputationDelta);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = """
            UPDATE driver_profile
            SET system_debt = COALESCE(system_debt, 0) + :debtDelta,
                updated_at = NOW()
            WHERE id = :id
            """, nativeQuery = true)
    int recordBookingCompletedStats(@Param("id") String id, @Param("debtDelta") java.math.BigDecimal debtDelta);

    @Query(value = """
        SELECT * FROM driver_profile dp 
        WHERE JSON_CONTAINS(dp.operating_provinces, CONCAT('"', :startProvinceId, '"')) 
          AND JSON_CONTAINS(dp.operating_provinces, CONCAT('"', :endProvinceId, '"')) 
          AND dp.status = 'APPROVED'
        """, nativeQuery = true)
    List<DriverProfile> findApprovedByOperatingProvinces(@Param("startProvinceId") String startProvinceId, @Param("endProvinceId") String endProvinceId);

    @Query("""
    SELECT new com.example.demo.dto.response.user.DriverResponse(
        u.id,
        u.fullName,
        u.email,
        u.phoneNumber,
        COALESCE(NULLIF(u.avatarUrl, ''), d.portraitImage),
        d.driverRating,
        v.id,
        v.vehicleImage,
        v.vehicleBrand,
        v.vehicleModel,
        v.seatCapacity,
        v.isVerified,
        v.isActive,
        v.plateNumber
    )
    FROM User u
    JOIN DriverProfile d ON u.id = d.user.id
    JOIN Vehicle v ON d.id = v.driver.id
    WHERE u.id IN :driverIds
""")
    List<DriverResponse> getDriverDetailList(@Param("driverIds") List<String> driverIds);

    // ===== ADM-FEAT-02: Thống kê công nợ =====
    @Query("SELECT COALESCE(SUM(d.systemDebt), 0) FROM DriverProfile d WHERE d.systemDebt > 0")
    java.math.BigDecimal sumOutstandingDebt();

    @Query("SELECT COUNT(d) FROM DriverProfile d WHERE d.systemDebt > 0")
    long countDriversWithDebt();

    @Query("SELECT COUNT(d) FROM DriverProfile d WHERE d.systemDebt >= :creditLimit")
    long countDriversOverLimit(@Param("creditLimit") java.math.BigDecimal creditLimit);

    /** Danh sách tài xế cho sổ công nợ: đã duyệt hoặc đang có nợ (fetch sẵn user & xe tránh N+1) */
    @Query("""
            SELECT d FROM DriverProfile d
            LEFT JOIN FETCH d.user
            LEFT JOIN FETCH d.vehicle
            WHERE d.status = :status OR d.systemDebt > 0
            ORDER BY d.systemDebt DESC
            """)
    List<DriverProfile> findForDebtLedger(@Param("status") DriverStatus status);
}
