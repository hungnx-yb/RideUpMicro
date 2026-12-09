package com.example.demo.dto.response.user;

import com.example.demo.enums.DriverStatus;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@FieldDefaults(level = AccessLevel.PRIVATE)
public class DriverResponse {
    String id;
    // Email mới đang chờ xác nhận qua link (chỉ có trong phản hồi cập nhật liên hệ)
    String pendingEmail;
    String cccd;
    String cccdAddress;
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
    List<String> gplxClasses;
    Double driverRating;
    Integer totalDriverRides;
    DriverStatus status;
    // Ngày gửi hồ sơ tài xế (hồ sơ cũ chưa có thì lấy createdAt)
    LocalDateTime submittedAt;
    LocalDateTime approvedAt;
    String approvedBy;
    LocalDateTime rejectedAt;
    String rejectionReason;
    LocalDateTime createdAt;
    LocalDateTime updatedAt;
    List<String> operatingProvinceIds;
    Boolean isFaceEnrolled;
    LocalDateTime lastFaceVerifiedAt;
    Double faceMatchScore;

    // Quản trị: điểm uy tín, công nợ hoa hồng và trạng thái bị khóa nhận chuyến
    // (reputationScore / systemDebt map thẳng từ DriverProfile; isLocked do AdminDriverService tính)
    Integer reputationScore;
    java.math.BigDecimal systemDebt;
    Boolean isLocked;
    
    // User info
    String userId;
    String fullName;
    String email;
    String phoneNumber;
    String avatarUrl;
    LocalDate dateOfBirth;
    String gender;

//    Vehicle info
    String vehicleId;
    String plateNumber;
    String vehicleBrand;
    String vehicleModel;
    String vehicleColor;
    Integer vehicleYear;
    Integer seatCapacity;
    String vehicleType;
    String vehicleImage;
    String registrationImage;
    String registrationImageBack;
    String inspectionImage;
    String insuranceImage;
    Boolean isVehicleVerified;
    Boolean isVehicleActive;
    // Xe bị từ chối: isVehicleVerified = false nhưng có thời điểm + lý do từ chối
    // Ngày gửi hồ sơ xe (xe cũ chưa có thì lấy createdAt của xe)
    LocalDateTime vehicleSubmittedAt;
    LocalDateTime vehicleApprovedAt;
    LocalDateTime vehicleRejectedAt;
    String vehicleRejectionReason;

    public DriverResponse(
            String userId,
            String fullName,
            String email,
            String phoneNumber,
            String avatarUrl,
            Double driverRating,
            String vehicleId,
            String vehicleImage,
            String vehicleBrand,
            String vehicleModel
    ) {
        this.userId = userId;
        this.fullName = fullName;
        this.email = email;
        this.phoneNumber = phoneNumber;
        this.avatarUrl = avatarUrl;
        this.driverRating = driverRating;
        this.vehicleId = vehicleId;
        this.vehicleImage = vehicleImage;
        this.vehicleBrand = vehicleBrand;
        this.vehicleModel = vehicleModel;
    }

    public DriverResponse(
            String userId,
            String fullName,
            String email,
            String phoneNumber,
            String avatarUrl,
            Double driverRating,
            String vehicleId,
            String vehicleImage,
            String vehicleBrand,
            String vehicleModel,
            Integer seatCapacity
    ) {
        this.userId = userId;
        this.fullName = fullName;
        this.email = email;
        this.phoneNumber = phoneNumber;
        this.avatarUrl = avatarUrl;
        this.driverRating = driverRating;
        this.vehicleId = vehicleId;
        this.vehicleImage = vehicleImage;
        this.vehicleBrand = vehicleBrand;
        this.vehicleModel = vehicleModel;
        this.seatCapacity = seatCapacity;
    }

    public DriverResponse(
            String userId,
            String fullName,
            String email,
            String phoneNumber,
            String avatarUrl,
            Double driverRating,
            String vehicleId,
            String vehicleImage,
            String vehicleBrand,
            String vehicleModel,
            Integer seatCapacity,
            Boolean isVehicleVerified,
            Boolean isVehicleActive,
            String plateNumber
    ) {
        this.plateNumber = plateNumber;
        this.userId = userId;
        this.fullName = fullName;
        this.email = email;
        this.phoneNumber = phoneNumber;
        this.avatarUrl = avatarUrl;
        this.driverRating = driverRating;
        this.vehicleId = vehicleId;
        this.vehicleImage = vehicleImage;
        this.vehicleBrand = vehicleBrand;
        this.vehicleModel = vehicleModel;
        this.seatCapacity = seatCapacity;
        this.isVehicleVerified = isVehicleVerified;
        this.isVehicleActive = isVehicleActive;
    }

}
