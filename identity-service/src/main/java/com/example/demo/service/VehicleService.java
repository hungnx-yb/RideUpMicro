package com.example.demo.service;

import com.example.demo.kafka.producer.VehicleReviewEventPublisher;
import com.example.demo.dto.request.vehicle.VehicleDocumentsUpdateRequest;
import com.example.demo.dto.request.vehicle.VehicleRegisterRequest;
import com.example.demo.dto.request.vehicle.VehicleUpdateRequest;
import com.example.demo.dto.response.vehicle.VehicleResponse;
import com.example.demo.dto.response.vehicle.VehicleStatusResponse;
import com.example.demo.entity.DriverProfile;
import com.example.demo.entity.User;
import com.example.demo.entity.Vehicle;
import com.example.demo.enums.DriverStatus;
import com.example.demo.enums.VehicleReviewStatus;
import com.example.demo.exception.AppException;
import com.example.demo.exception.ErrorCode;
import com.example.demo.repository.DriverProfileRepository;
import com.example.demo.repository.VehicleRepository;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.modelmapper.ModelMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class VehicleService {
    VehicleRepository vehicleRepository;
    DriverProfileRepository driverProfileRepository;
    UserService userService;
    ModelMapper modelMapper;
    FileService fileService;
    AdminAuditLogService auditLogService;
    VehicleReviewEventPublisher vehicleReviewEventPublisher;

    @Transactional
    public VehicleResponse registerVehicle(VehicleRegisterRequest request) {
        User currentUser = userService.getCurrentUser();
        
        DriverProfile driverProfile = driverProfileRepository.findByUser(currentUser)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));
        
        if (driverProfile.getStatus() != DriverStatus.APPROVED) {
            throw new AppException(ErrorCode.DRIVER_NOT_APPROVED);
        }
        
        if (vehicleRepository.existsByDriver(driverProfile)) {
            throw new AppException(ErrorCode.VEHICLE_ALREADY_REGISTERED);
        }
        
        if (vehicleRepository.existsByPlateNumber(request.getPlateNumber())) {
            throw new AppException(ErrorCode.PLATE_NUMBER_ALREADY_USED);
        }
        
        if (request.getRegistrationExpiryDate().isBefore(LocalDate.now())) {
            throw new AppException(ErrorCode.REGISTRATION_EXPIRED);
        }
        
        if (request.getInsuranceExpiryDate().isBefore(LocalDate.now())) {
            throw new AppException(ErrorCode.INSURANCE_EXPIRED);
        }
        
        Vehicle vehicle = Vehicle.builder()
                .driver(driverProfile)
                .plateNumber(request.getPlateNumber())
                .vehicleBrand(request.getVehicleBrand())
                .vehicleModel(request.getVehicleModel())
                .vehicleYear(request.getVehicleYear())
                .vehicleColor(request.getVehicleColor())
                .seatCapacity(request.getSeatCapacity())
                .vehicleType(request.getVehicleType())
                .vehicleImage(fileService.upload(request.getVehicleImage(), "vehicles/images"))
                .registrationImage(fileService.upload(request.getRegistrationImage(), "vehicles/documents"))
                .registrationExpiryDate(request.getRegistrationExpiryDate())
                .insuranceImage(fileService.upload(request.getInsuranceImage(), "vehicles/documents"))
                .insuranceExpiryDate(request.getInsuranceExpiryDate())
                .driver(driverProfile)
                .submittedAt(LocalDateTime.now())
                .build();
        vehicle = vehicleRepository.save(vehicle);
        log.info("Vehicle registered for driver {} with ID: {}", driverProfile.getId(), vehicle.getId());
        
        return mapToVehicleResponse(vehicle);
    }

    public VehicleResponse getMyVehicle() {
        User currentUser = userService.getCurrentUser();
        
        DriverProfile driverProfile = driverProfileRepository.findByUser(currentUser)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));
        
        Vehicle vehicle = vehicleRepository.findByDriver(driverProfile)
                .orElseThrow(() -> new AppException(ErrorCode.VEHICLE_NOT_FOUND));
        
        return mapToVehicleResponse(vehicle);
    }

    public VehicleStatusResponse getMyVehicleStatus() {
        User currentUser = userService.getCurrentUser();

        DriverProfile driverProfile = driverProfileRepository.findByUser(currentUser)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));

        return vehicleRepository.findByDriver(driverProfile)
                .map(this::buildVehicleStatus)
                .orElseGet(() -> VehicleStatusResponse.builder()
                        .status(VehicleReviewStatus.NOT_REGISTERED)
                        .hasVehicle(false)
                        .canAcceptTrips(false)
                        .message("Bạn chưa đăng ký xe.")
                        .build());
    }

    public List<VehicleResponse> getPendingVehicles() {
        return vehicleRepository.findAllByIsVerifiedFalseAndRejectedAtIsNull()
                .stream()
                .map(this::mapToVehicleResponse)
                .toList();
    }

    @Transactional
    public VehicleResponse approveVehicle(String vehicleId) {
        Vehicle vehicle = vehicleRepository.findById(vehicleId)
                .orElseThrow(() -> new AppException(ErrorCode.VEHICLE_NOT_FOUND));

        if (Boolean.TRUE.equals(vehicle.getIsVerified())) {
            throw new AppException(ErrorCode.VEHICLE_ALREADY_APPROVED);
        }

        if (vehicle.getRejectedAt() != null) {
            throw new AppException(ErrorCode.VEHICLE_NOT_PENDING);
        }

        User approver = userService.getCurrentUser();
        vehicle.setIsVerified(true);
        vehicle.setIsActive(true);
        vehicle.setApprovedAt(LocalDateTime.now());
        vehicle.setApprovedBy(approver.getEmail());
        vehicle.setRejectedAt(null);
        vehicle.setRejectionReason(null);
        vehicle.setRejectedBy(null);

        vehicle = vehicleRepository.save(vehicle);
        auditLogService.record("APPROVE_VEHICLE", "VEHICLE", vehicle.getId(),
                "Phê duyệt phương tiện " + vehicle.getPlateNumber(),
                java.util.Map.of("isVerified", false), java.util.Map.of("isVerified", true, "isActive", true));
        return mapToVehicleResponse(vehicle);
    }

    @Transactional
    public VehicleResponse rejectVehicle(String vehicleId, String reason) {
        Vehicle vehicle = vehicleRepository.findById(vehicleId)
                .orElseThrow(() -> new AppException(ErrorCode.VEHICLE_NOT_FOUND));

        if (Boolean.TRUE.equals(vehicle.getIsVerified())) {
            throw new AppException(ErrorCode.VEHICLE_ALREADY_APPROVED);
        }

        User rejecter = userService.getCurrentUser();
        vehicle.setIsVerified(false);
        vehicle.setIsActive(false);
        vehicle.setRejectedAt(LocalDateTime.now());
        vehicle.setRejectionReason(reason);
        vehicle.setRejectedBy(rejecter.getEmail());
        vehicle.setApprovedAt(null);
        vehicle.setApprovedBy(null);

        vehicle = vehicleRepository.save(vehicle);
        auditLogService.record("REJECT_VEHICLE", "VEHICLE", vehicle.getId(),
                "Từ chối phương tiện " + vehicle.getPlateNumber()
                        + (reason != null && !reason.isBlank() ? ": " + reason : ""),
                null, java.util.Map.of("isVerified", false, "isActive", false));

        // Báo cho tài xế (gửi sau khi commit) để họ sửa giấy tờ và gửi duyệt lại
        String driverUserId = vehicle.getDriver() != null && vehicle.getDriver().getUser() != null
                ? vehicle.getDriver().getUser().getId() : null;
        vehicleReviewEventPublisher.publishVehicleRejected(driverUserId, vehicle.getId(),
                vehicle.getPlateNumber(), reason);
        return mapToVehicleResponse(vehicle);
    }

    @Transactional
    public VehicleResponse updateMyVehicle(VehicleUpdateRequest request) {
        User currentUser = userService.getCurrentUser();

        DriverProfile driverProfile = driverProfileRepository.findByUser(currentUser)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));

        Vehicle vehicle = vehicleRepository.findByDriver(driverProfile)
                .orElseThrow(() -> new AppException(ErrorCode.VEHICLE_NOT_FOUND));

        if (request.getPlateNumber() != null && !request.getPlateNumber().equals(vehicle.getPlateNumber())) {
            if (vehicleRepository.existsByPlateNumber(request.getPlateNumber())) {
                throw new AppException(ErrorCode.PLATE_NUMBER_ALREADY_USED);
            }
            vehicle.setPlateNumber(request.getPlateNumber());
        }

        if (request.getVehicleBrand() != null) {
            vehicle.setVehicleBrand(request.getVehicleBrand());
        }

        if (request.getVehicleModel() != null) {
            vehicle.setVehicleModel(request.getVehicleModel());
        }

        if (request.getVehicleYear() != null) {
            vehicle.setVehicleYear(request.getVehicleYear());
        }

        if (request.getVehicleColor() != null) {
            vehicle.setVehicleColor(request.getVehicleColor());
        }

        if (request.getSeatCapacity() != null) {
            vehicle.setSeatCapacity(request.getSeatCapacity());
        }

        if (request.getVehicleType() != null) {
            vehicle.setVehicleType(request.getVehicleType());
        }

        if (request.getVehicleImage() != null) {
            vehicle.setVehicleImage(fileService.upload(request.getVehicleImage(), "vehicles/images"));
        }

        if (request.getRegistrationImage() != null) {
            vehicle.setRegistrationImage(fileService.upload(request.getRegistrationImage(), "vehicles/documents"));
        }

        if (request.getRegistrationImageBack() != null && !request.getRegistrationImageBack().isEmpty()) {
            vehicle.setRegistrationImageBack(fileService.upload(request.getRegistrationImageBack(), "vehicles/documents"));
        }

        if (request.getInspectionImage() != null && !request.getInspectionImage().isEmpty()) {
            vehicle.setInspectionImage(fileService.upload(request.getInspectionImage(), "vehicles/documents"));
        }

        if (request.getRegistrationExpiryDate() != null) {
            if (request.getRegistrationExpiryDate().isBefore(LocalDate.now())) {
                throw new AppException(ErrorCode.REGISTRATION_EXPIRED);
            }
            vehicle.setRegistrationExpiryDate(request.getRegistrationExpiryDate());
        }

        if (request.getInsuranceImage() != null) {
            vehicle.setInsuranceImage(fileService.upload(request.getInsuranceImage(), "vehicles/documents"));
        }

        if (request.getInsuranceExpiryDate() != null) {
            if (request.getInsuranceExpiryDate().isBefore(LocalDate.now())) {
                throw new AppException(ErrorCode.INSURANCE_EXPIRED);
            }
            vehicle.setInsuranceExpiryDate(request.getInsuranceExpiryDate());
        }

        // Đổi trạng thái phương tiện về CHỜ DUYỆT để admin phê duyệt lại
        vehicle.setSubmittedAt(LocalDateTime.now());
        vehicle.setIsVerified(false);
        vehicle.setIsActive(false);
        vehicle.setRejectedAt(null);
        vehicle.setRejectionReason(null);
        vehicle.setRejectedBy(null);
        vehicle.setApprovedAt(null);
        vehicle.setApprovedBy(null);

        vehicle = vehicleRepository.save(vehicle);

        log.info("Vehicle {} updated by driver {} and waiting for admin review", vehicle.getId(), driverProfile.getId());

        return mapToVehicleResponse(vehicle);
    }

    @Transactional
    public VehicleResponse updateMyVehicleDocuments(VehicleDocumentsUpdateRequest request) {
        User currentUser = userService.getCurrentUser();

        DriverProfile driverProfile = driverProfileRepository.findByUser(currentUser)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));

        Vehicle vehicle = vehicleRepository.findByDriver(driverProfile)
                .orElseThrow(() -> new AppException(ErrorCode.VEHICLE_NOT_FOUND));

        boolean updated = false;

        // Update registration documents
        if (request.getRegistrationImage() != null) {
            vehicle.setRegistrationImage(fileService.upload(request.getRegistrationImage(),"vehicles/images"));
            vehicle.setIsVerified(false); // Requires re-verification
            updated = true;
        }

        if (request.getRegistrationExpiryDate() != null) {
            if (request.getRegistrationExpiryDate().isBefore(LocalDate.now())) {
                throw new AppException(ErrorCode.REGISTRATION_EXPIRED);
            }
            vehicle.setRegistrationExpiryDate(request.getRegistrationExpiryDate());
            updated = true;
        }

        if (request.getInsuranceImage() != null) {
            vehicle.setInsuranceImage(fileService.upload(request.getInsuranceImage(),"vehicles/images"));
            updated = true;
        }

        if (request.getInsuranceExpiryDate() != null) {
            if (request.getInsuranceExpiryDate().isBefore(LocalDate.now())) {
                throw new AppException(ErrorCode.INSURANCE_EXPIRED);
            }
            vehicle.setInsuranceExpiryDate(request.getInsuranceExpiryDate());
            updated = true;
        }

        if (!updated) {
            throw new AppException(ErrorCode.NO_DOCUMENT_TO_UPDATE);
        }

        // Xe đang bị từ chối mà tài xế gửi lại giấy tờ => quay về "chờ duyệt"
        // (giống updateMyVehicle), nếu không xe sẽ kẹt mãi ở trạng thái bị từ chối
        // và không bao giờ hiện lại trong danh sách chờ duyệt của admin.
        if (vehicle.getRejectedAt() != null) {
            vehicle.setSubmittedAt(LocalDateTime.now());
            vehicle.setIsVerified(false);
            vehicle.setIsActive(false);
            vehicle.setRejectedAt(null);
            vehicle.setRejectionReason(null);
            vehicle.setRejectedBy(null);
        }

        vehicle = vehicleRepository.save(vehicle);

        log.info("Vehicle {} documents updated by driver {}", vehicle.getId(), driverProfile.getId());

        return mapToVehicleResponse(vehicle);
    }

    @Transactional
    public void deleteMyVehicle() {
        User currentUser = userService.getCurrentUser();
        
        DriverProfile driverProfile = driverProfileRepository.findByUser(currentUser)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));
        
        Vehicle vehicle = vehicleRepository.findByDriver(driverProfile)
                .orElseThrow(() -> new AppException(ErrorCode.VEHICLE_NOT_FOUND));

        vehicleRepository.delete(vehicle);
        
        log.info("Vehicle {} deleted by driver {}", vehicle.getId(), driverProfile.getId());
    }

    private VehicleResponse mapToVehicleResponse(Vehicle vehicle) {
        VehicleResponse response = modelMapper.map(vehicle, VehicleResponse.class);
        DriverProfile driver = vehicle.getDriver();
        User user = driver.getUser();
        response.setDriverId(driver.getId());
        response.setDriverName(user.getFullName());
        response.setDriverPhone(user.getPhoneNumber());
        response.setDriverEmail(user.getEmail());
        response.setDriverRating(driver.getDriverRating());
        return response;
    }

    private VehicleStatusResponse buildVehicleStatus(Vehicle vehicle) {
        if (vehicle.getRegistrationExpiryDate() != null && vehicle.getRegistrationExpiryDate().isBefore(LocalDate.now())) {
            return VehicleStatusResponse.builder()
                    .status(VehicleReviewStatus.EXPIRED_DOCUMENTS)
                    .hasVehicle(true)
                    .canAcceptTrips(false)
                    .message("Giấy đăng kiểm đã hết hạn. Vui lòng cập nhật lại hồ sơ xe.")
                    .build();
        }

        if (vehicle.getInsuranceExpiryDate() != null && vehicle.getInsuranceExpiryDate().isBefore(LocalDate.now())) {
            return VehicleStatusResponse.builder()
                    .status(VehicleReviewStatus.EXPIRED_DOCUMENTS)
                    .hasVehicle(true)
                    .canAcceptTrips(false)
                    .message("Bảo hiểm xe đã hết hạn. Vui lòng cập nhật lại hồ sơ xe.")
                    .build();
        }

        if (Boolean.TRUE.equals(vehicle.getIsVerified()) && Boolean.TRUE.equals(vehicle.getIsActive())) {
            return VehicleStatusResponse.builder()
                    .status(VehicleReviewStatus.APPROVED)
                    .hasVehicle(true)
                    .canAcceptTrips(true)
                    .message("Xe của bạn đã được duyệt. Bạn có thể nhận cuốc.")
                    .build();
        }

        if (vehicle.getRejectedAt() != null) {
            return VehicleStatusResponse.builder()
                    .status(VehicleReviewStatus.REJECTED)
                    .hasVehicle(true)
                    .canAcceptTrips(false)
                    .rejectionReason(vehicle.getRejectionReason())
                    .message("Xe của bạn đã bị từ chối. Vui lòng cập nhật hồ sơ xe và đăng ký lại.")
                    .build();
        }

        return VehicleStatusResponse.builder()
                .status(VehicleReviewStatus.PENDING)
                .hasVehicle(true)
                .canAcceptTrips(false)
                .message("Xe của bạn đang chờ admin duyệt.")
                .build();
    }

    public Long countVehicleByStatus(Boolean isVerified) {
        // "Chờ duyệt" phải khớp với getPendingVehicles(): không đếm xe đã bị từ chối
        // (xe bị từ chối vẫn có isVerified = false nhưng rejectedAt != null)
        if (Boolean.FALSE.equals(isVerified)) {
            return vehicleRepository.countByIsVerifiedFalseAndRejectedAtIsNull();
        }
        return vehicleRepository.countByIsVerified(isVerified);
    }
}
