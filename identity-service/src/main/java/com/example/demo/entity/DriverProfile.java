package com.example.demo.entity;

import com.example.demo.enums.DriverStatus;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.GenericGenerator;
import org.hibernate.annotations.UpdateTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@FieldDefaults(level = AccessLevel.PRIVATE)
public class DriverProfile {
    @Id
    @GeneratedValue(generator = "driver-profile-id-generator")
    @GenericGenerator(name = "driver-profile-id-generator", type = com.example.demo.util.DriverProfileIdGenerator.class)
    String id;

    @PrePersist
    public void ensureId() {
        if (this.id == null || this.id.isBlank()) {
            this.id = com.example.demo.util.IdStandardizer.generateDriverProfileId();
        }
    }
    String cccd;
    // Thông tin đọc từ mã QR trên CCCD (ngày sinh / giới tính lưu ở User)
    @Column(name = "cccd_address", length = 500)
    String cccdAddress;
    @Column(name = "cccd_issue_date")
    LocalDate cccdIssueDate;
    String cccdImageFront;
    String cccdImageBack;
    String portraitImage;
    String gplx;
    LocalDate gplxIssueDate;
    LocalDate gplxExpiryDate;
    String gplxIssuePlace;
    String gplxImageFront;
    String gplxImageBack;

    @Column(name = "gplx_class")
    String gplxClasses;
    Double driverRating;
    Integer totalDriverRides;
    @Column(name = "reputation_score")
    @Builder.Default
    Integer reputationScore = 80;
    @Enumerated(EnumType.STRING)
    DriverStatus status;
    // Thời điểm tài xế nộp (hoặc nộp lại) hồ sơ để chờ duyệt
    LocalDateTime submittedAt;
    LocalDateTime approvedAt;
    String approvedBy;
    LocalDateTime rejectedAt;
    String rejectionReason;
    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    LocalDateTime createdAt;

    @Column(name = "system_debt", precision = 15, scale = 2)
    @Builder.Default
    java.math.BigDecimal systemDebt = java.math.BigDecimal.ZERO;

    @Column(name = "stripe_account_id", unique = true)
    String stripeAccountId;

    @Enumerated(EnumType.STRING)
    @Column(name = "stripe_account_status")
    @Builder.Default
    com.example.demo.enums.StripeAccountStatus stripeAccountStatus = com.example.demo.enums.StripeAccountStatus.NOT_CONNECTED;

    @Column(name = "stripe_payouts_enabled")
    @Builder.Default
    Boolean stripePayoutsEnabled = false;

    @UpdateTimestamp
    @Column(name = "updated_at")
    LocalDateTime updatedAt;

    @Column(name = "operating_provinces", columnDefinition = "json")
    @JdbcTypeCode(SqlTypes.JSON)
    @Builder.Default
    List<String> operatingProvinceIds = new ArrayList<>();

    // Sinh trắc học khuôn mặt AI
    @Lob
    @Column(name = "face_embedding", columnDefinition = "TEXT")
    String faceEmbedding;

    @Column(name = "is_face_enrolled")
    @Builder.Default
    Boolean isFaceEnrolled = false;

    @Column(name = "last_face_verified_at")
    LocalDateTime lastFaceVerifiedAt;

    @Column(name = "face_match_score")
    Double faceMatchScore;

    // User liên kết (1-1)
    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    User user;

    // Xe của tài xế (1-1)
    @OneToOne(mappedBy = "driver", cascade = CascadeType.ALL, fetch = FetchType.LAZY)
    Vehicle vehicle;

    public LocalDate getGplxIssueDate() {
        return gplxIssueDate;
    }

    public void setGplxIssueDate(LocalDate gplxIssueDate) {
        this.gplxIssueDate = gplxIssueDate;
    }

    public String getGplxIssuePlace() {
        return gplxIssuePlace;
    }

    public void setGplxIssuePlace(String gplxIssuePlace) {
        this.gplxIssuePlace = gplxIssuePlace;
    }

    public Integer getReputationScore() {
        return reputationScore != null ? reputationScore : 80;
    }

    public com.example.demo.enums.StripeAccountStatus getStripeAccountStatus() {
        return stripeAccountStatus != null ? stripeAccountStatus : com.example.demo.enums.StripeAccountStatus.NOT_CONNECTED;
    }

    public Boolean getStripePayoutsEnabled() {
        return stripePayoutsEnabled != null ? stripePayoutsEnabled : false;
    }
}
