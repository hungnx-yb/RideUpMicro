package com.example.demo.service;

import com.example.demo.dto.request.user.DriverRegisterRequest;
import com.example.demo.dto.request.user.DriverUpdateRequest;
import com.example.demo.dto.request.user.OperatingProvincesRequest;
import com.example.demo.dto.response.user.DriverResponse;
import com.example.demo.dto.response.user.DriverStatusResponse;
import com.example.demo.entity.DriverProfile;
import com.example.demo.entity.User;
import com.example.demo.entity.Vehicle;
import com.example.demo.enums.DriverStatus;
import com.example.demo.enums.Role;
import com.example.demo.exception.AppException;
import com.example.demo.exception.ErrorCode;
import com.example.demo.repository.DriverProfileRepository;
import com.example.demo.repository.UserRepository;
import com.example.demo.dto.request.driver.UpdateDriverStripeStatusRequest;
import com.example.demo.dto.response.driver.DriverFinancialProfileResponse;
import com.example.demo.dto.request.driver.DriverFaceCompareRequest;
import com.example.demo.dto.request.driver.DriverFaceEnrollRequest;
import com.example.demo.dto.request.driver.DriverFaceVerifyRequest;
import com.example.demo.dto.response.driver.DriverFaceCompareResponse;
import com.example.demo.dto.response.driver.DriverFaceStatusResponse;
import com.example.demo.dto.response.driver.DriverFaceVerifyResponse;
import com.example.demo.client.ai.*;
import java.time.temporal.ChronoUnit;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.modelmapper.ModelMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class DriverService {
    DriverProfileRepository driverProfileRepository;
    UserRepository userRepository;
    com.example.demo.repository.VehicleRepository vehicleRepository;
    UserService userService;
    ModelMapper modelMapper;
    FileService fileService;
    AiServiceClient aiServiceClient;
    ObjectMapper objectMapper;
    DebtLedgerService debtLedgerService;
    AdminAuditLogService auditLogService;
    EmailChangeService emailChangeService;

    @Transactional
    public DriverResponse registerDriver(DriverRegisterRequest request) {
        User currentUser = userService.getCurrentUser();
        DriverProfile existingProfile = driverProfileRepository.findByUser(currentUser).orElse(null);
        if (existingProfile != null && existingProfile.getCccd() != null && !existingProfile.getCccd().isBlank()) {
            if (existingProfile.getStatus() != DriverStatus.REJECTED) {
                throw new AppException(ErrorCode.DRIVER_ALREADY_REGISTERED);
            }
        }
        
        if (existingProfile == null || !request.getCccd().equals(existingProfile.getCccd())) {
            if (driverProfileRepository.existsByCccd(request.getCccd())) {
                throw new AppException(ErrorCode.CCCD_ALREADY_USED);
            }
        }
        
        if (existingProfile == null || !request.getGplx().equals(existingProfile.getGplx())) {
            if (driverProfileRepository.existsByGplx(request.getGplx())) {
                throw new AppException(ErrorCode.GPLX_ALREADY_USED);
            }
        }
        
        if (request.getGplxExpiryDate() != null && request.getGplxExpiryDate().isBefore(LocalDate.now())) {
            throw new AppException(ErrorCode.GPLX_EXPIRED);
        }

        String cccdImageFrontUrl = fileService.upload(request.getCccdImageFront(), "drivers/documents");
        String cccdImageBackUrl = fileService.upload(request.getCccdImageBack(), "drivers/documents");
        String portraitImageUrl = request.getPortraitImage() != null 
                ? fileService.upload(request.getPortraitImage(), "drivers/documents") 
                : null;
        String gplxImageFrontUrl = request.getGplxImageFront() != null 
                ? fileService.upload(request.getGplxImageFront(), "drivers/documents")
                : null;
        String gplxImageBackUrl = request.getGplxImageBack() != null 
                ? fileService.upload(request.getGplxImageBack(), "drivers/documents")
                : null;

        DriverProfile driverProfile = existingProfile != null ? existingProfile : DriverProfile.builder()
                .user(currentUser)
                .driverRating(5.0)
                .totalDriverRides(0)
                .build();

        driverProfile.setCccd(request.getCccd());
        driverProfile.setCccdAddress(request.getCccdAddress());
        driverProfile.setCccdIssueDate(request.getCccdIssueDate());
        driverProfile.setCccdImageFront(cccdImageFrontUrl);
        driverProfile.setCccdImageBack(cccdImageBackUrl);
        if (portraitImageUrl != null) {
            driverProfile.setPortraitImage(portraitImageUrl);
            if (currentUser.getAvatarUrl() == null || currentUser.getAvatarUrl().isBlank()) {
                currentUser.setAvatarUrl(portraitImageUrl);
            }
        }
        driverProfile.setGplx(request.getGplx());
        driverProfile.setGplxIssueDate(request.getGplxIssueDate());
        driverProfile.setGplxExpiryDate(request.getGplxExpiryDate());
        driverProfile.setGplxIssuePlace(request.getGplxIssuePlace());
        driverProfile.setGplxImageFront(gplxImageFrontUrl);
        driverProfile.setGplxImageBack(gplxImageBackUrl);
        if (request.getGplxClasses() != null && !request.getGplxClasses().isEmpty()) {
            driverProfile.setGplxClasses(String.join(", ", request.getGplxClasses()));
        }
        driverProfile.setStatus(DriverStatus.PENDING);
        driverProfile.setSubmittedAt(LocalDateTime.now());
        driverProfile.setRejectedAt(null);
        driverProfile.setRejectionReason(null);
        driverProfile.setApprovedAt(null);
        driverProfile.setApprovedBy(null);
        
        driverProfile = driverProfileRepository.save(driverProfile);
        currentUser.getRoles().add(Role.DRIVER);
        userRepository.save(currentUser);

        // Lưu thông tin xe của tài xế nếu có gửi lên cùng
        if (request.getPlateNumber() != null && !request.getPlateNumber().isBlank()) {
            String vehImg = request.getVehicleImage() != null ? fileService.upload(request.getVehicleImage(), "vehicles/images") : gplxImageFrontUrl;
            
            MultipartFile regFrontFile = request.getRegistrationImageFront() != null ? request.getRegistrationImageFront() : request.getRegistrationImage();
            String regImg = regFrontFile != null ? fileService.upload(regFrontFile, "vehicles/documents") : gplxImageFrontUrl;
            
            String regBackImg = uploadIfPresent(request.getRegistrationImageBack(), "vehicles/documents");
            String inspectionImg = uploadIfPresent(request.getInspectionImage(), "vehicles/documents");
            String insImg = uploadIfPresent(request.getInsuranceImage(), "vehicles/documents");
            Vehicle vehicle = driverProfile.getVehicle() != null ? driverProfile.getVehicle() : new Vehicle();
            vehicle.setDriver(driverProfile);
            vehicle.setPlateNumber(request.getPlateNumber());
            vehicle.setVehicleBrand(request.getVehicleBrand());
            vehicle.setVehicleModel(request.getVehicleModel());
            vehicle.setVehicleColor(request.getVehicleColor());
            vehicle.setVehicleYear(request.getVehicleYear() != null ? request.getVehicleYear() : 2022);
            vehicle.setSeatCapacity(request.getSeatCapacity() != null ? request.getSeatCapacity() : 2);
            vehicle.setVehicleType(request.getVehicleType() != null ? request.getVehicleType() : com.example.demo.enums.VehicleType.CAR_4_SEAT);
            vehicle.setVehicleImage(vehImg);
            vehicle.setRegistrationImage(regImg);
            vehicle.setRegistrationImageBack(regBackImg);
            vehicle.setInspectionImage(inspectionImg);
            vehicle.setInsuranceImage(insImg);
            vehicle.setIsVerified(false);
            vehicle.setSubmittedAt(LocalDateTime.now());
            vehicle.setRejectedAt(null);
            vehicle.setRejectionReason(null);
            vehicleRepository.save(vehicle);
            driverProfile.setVehicle(vehicle);
        }

        return mapToDriverResponse(driverProfile);
    }

    public DriverResponse getMyDriverProfile() {
        User currentUser = userService.getCurrentUser();
        
        DriverProfile driverProfile = driverProfileRepository.findByUser(currentUser)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));
        // Dùng mapper chung: tách gplxClasses ("B1, B2") thành danh sách, kèm thông tin xe
        return mapToDriverResponse(driverProfile);
    }

    /** Cập nhật SĐT / email của tài xế; không đổi trạng thái duyệt. */
    @Transactional
    public DriverResponse updateMyContactInfo(com.example.demo.dto.request.driver.DriverContactUpdateRequest request) {
        User currentUser = userService.getCurrentUser();
        DriverProfile driverProfile = driverProfileRepository.findByUser(currentUser)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));

        boolean changed = false;
        String phone = request.getPhoneNumber().trim();
        if (!phone.equals(currentUser.getPhoneNumber())) {
            if (driverProfileRepository.existsActiveDriverWithPhone(phone, currentUser.getId())) {
                throw new AppException(ErrorCode.DRIVER_PHONE_ALREADY_USED);
            }
            currentUser.setPhoneNumber(phone);
            changed = true;
        }

        // Một email được dùng cho tối đa 1 tài khoản tài xế (và 1 tài khoản khách riêng)
        // Email KHÔNG đổi ngay: gửi link xác nhận tới email mới, bấm link mới đổi
        String email = request.getEmail().trim().toLowerCase();
        String pendingEmail = null;
        if (!email.equalsIgnoreCase(currentUser.getEmail())) {
            if (userRepository.existsByEmailAndRole(email, com.example.demo.enums.Role.DRIVER)) {
                throw new AppException(ErrorCode.EMAIL_EXISTED);
            }
            emailChangeService.requestEmailChange(currentUser, email);
            pendingEmail = email;
        }

        if (changed) {
            // SĐT chỉ là thông tin liên hệ: giữ nguyên trạng thái duyệt để tài xế vẫn hoạt động bình thường
            log.info("Tài xế {} cập nhật số điện thoại", currentUser.getId());
            userRepository.save(currentUser);
        }
        DriverResponse response = mapToDriverResponse(driverProfile);
        response.setPendingEmail(pendingEmail);
        return response;
    }

    @Transactional
    public DriverResponse updateMyDriverProfile(DriverUpdateRequest request) {
        User currentUser = userService.getCurrentUser();
        DriverProfile driverProfile = driverProfileRepository.findByUser(currentUser)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));
        if (driverProfile.getStatus() == DriverStatus.APPROVED) {
            throw new AppException(ErrorCode.CANNOT_UPDATE_APPROVED_DRIVER);
        }
        if (request.getCccd() != null && !request.getCccd().equals(driverProfile.getCccd())) {
            if (driverProfileRepository.existsByCccd(request.getCccd())) {
                throw new AppException(ErrorCode.CCCD_ALREADY_USED);
            }
            driverProfile.setCccd(request.getCccd());
        }
        if (request.getCccdImageFront() != null) {
            driverProfile.setCccdImageFront(fileService.upload(request.getCccdImageFront(), "drivers/documents"));
        }
        if (request.getCccdImageBack() != null) {
            driverProfile.setCccdImageBack(fileService.upload(request.getCccdImageBack(), "drivers/documents"));
        }
        if (request.getGplx() != null && !request.getGplx().equals(driverProfile.getGplx())) {
            if (driverProfileRepository.existsByGplx(request.getGplx())) {
                throw new AppException(ErrorCode.GPLX_ALREADY_USED);
            }
            driverProfile.setGplx(request.getGplx());
        }
        if (request.getGplxIssueDate() != null) {
            driverProfile.setGplxIssueDate(request.getGplxIssueDate());
        }
        if (request.getGplxIssuePlace() != null) {
            driverProfile.setGplxIssuePlace(request.getGplxIssuePlace());
        }
        if (request.getGplxExpiryDate() != null) {
            if (request.getGplxExpiryDate().isBefore(LocalDate.now())) {
                throw new AppException(ErrorCode.GPLX_EXPIRED);
            }
            driverProfile.setGplxExpiryDate(request.getGplxExpiryDate());
        }
        
        if (request.getGplxImageFront() != null) {
            driverProfile.setGplxImageFront(fileService.upload(request.getGplxImageFront(), "drivers/documents"));
        }
        if (request.getGplxImageBack() != null) {
            driverProfile.setGplxImageBack(fileService.upload(request.getGplxImageBack(), "drivers/documents"));
        }
        
        if (request.getGplxClasses() != null) {
            driverProfile.setGplxClasses(String.join(", ", request.getGplxClasses()));
        }
        
        if (driverProfile.getStatus() == DriverStatus.REJECTED) {
            driverProfile.setStatus(DriverStatus.PENDING);
            driverProfile.setRejectedAt(null);
            driverProfile.setRejectionReason(null);
        }
        
        driverProfile = driverProfileRepository.save(driverProfile);
        return modelMapper.map(driverProfile, DriverResponse.class);
    }

    public DriverStatusResponse getMyDriverStatus() {
        User currentUser = userService.getCurrentUser();
        
        DriverProfile driverProfile = driverProfileRepository.findByUser(currentUser)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));
        
        String message = switch (driverProfile.getStatus()) {
            case PENDING -> "Your driver registration is being reviewed by our team.";
            case APPROVED -> "Congratulations! Your driver account has been approved.";
            case REJECTED -> "Your driver registration has been rejected. Reason: " + 
                           (driverProfile.getRejectionReason() != null ? driverProfile.getRejectionReason() : "Not specified");
            case SUSPENDED -> "Tài khoản của bạn đang bị tạm khóa"
                    + (driverProfile.getRejectionReason() != null ? ". Lý do: " + driverProfile.getRejectionReason() : "")
                    + ".\nVui lòng liên hệ tổng đài 1900 1900 hoặc tới văn phòng để được hỗ trợ.";
        };
        
        DriverStatusResponse driverStatusResponse = modelMapper.map(driverProfile, DriverStatusResponse.class);
        driverStatusResponse.setMessage(message);
        return driverStatusResponse;
    }

    @Transactional
    public void deleteMyDriverProfile() {
        User currentUser = userService.getCurrentUser();
        
        DriverProfile driverProfile = driverProfileRepository.findByUser(currentUser)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));

        currentUser.getRoles().remove(Role.DRIVER);
        userRepository.save(currentUser);
        driverProfileRepository.delete(driverProfile);
    }

    public List<DriverResponse> getPendingDrivers() {
        // Bỏ qua hồ sơ nháp (mới chụp mặt eKYC, chưa gửi đủ thông tin) để admin chỉ thấy hồ sơ hoàn chỉnh
        return driverProfileRepository.findAllByStatusAndCccdIsNotNull(DriverStatus.PENDING)
                .stream()
                .map(this::mapToDriverResponse)
                .toList();
    }

    @Transactional
    public DriverResponse approveDriver(String driverId) {
        DriverProfile driverProfile = driverProfileRepository.findById(driverId)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));

        User approver = userService.getCurrentUser();
        driverProfile.setStatus(DriverStatus.APPROVED);
        driverProfile.setApprovedAt(LocalDateTime.now());
        driverProfile.setApprovedBy(approver.getEmail());
        driverProfile = driverProfileRepository.save(driverProfile);
        auditLogService.record("APPROVE_DRIVER", "DRIVER_PROFILE", driverProfile.getId(),
                "Phê duyệt hồ sơ tài xế", java.util.Map.of("status", "PENDING"),
                java.util.Map.of("status", "APPROVED"));
        return mapToDriverResponse(driverProfile);
    }

    @Transactional
    public DriverResponse rejectDriver(String driverId, String reason) {
        DriverProfile driverProfile = driverProfileRepository.findById(driverId)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));

        User approver = userService.getCurrentUser();
        driverProfile.setStatus(DriverStatus.REJECTED);
        driverProfile.setRejectedAt(LocalDateTime.now());
        driverProfile.setRejectionReason(reason);
        driverProfile.setApprovedAt(null);
        driverProfile.setApprovedBy(approver.getEmail());

        driverProfile = driverProfileRepository.save(driverProfile);
        auditLogService.record("REJECT_DRIVER", "DRIVER_PROFILE", driverProfile.getId(),
                "Từ chối hồ sơ tài xế" + (reason != null && !reason.isBlank() ? ": " + reason : ""),
                java.util.Map.of("status", "PENDING"), java.util.Map.of("status", "REJECTED"));
        return modelMapper.map(driverProfile, DriverResponse.class);
    }

    /**
     * Admin cập nhật thông tin CCCD / GPLX (sau khi đối chiếu giấy tờ gốc tại văn phòng).
     * Có hiệu lực ngay, không đổi trạng thái duyệt; ghi nhật ký giá trị cũ / mới.
     */
    @Transactional
    public DriverResponse adminUpdateDriverDocuments(String driverId,
                                                     com.example.demo.dto.request.admin.AdminDriverDocumentsUpdateRequest request) {
        DriverProfile profile = driverProfileRepository.findById(driverId)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));
        User user = profile.getUser();
        java.util.Map<String, Object> oldValues = new java.util.LinkedHashMap<>();
        java.util.Map<String, Object> newValues = new java.util.LinkedHashMap<>();

        // --- Căn cước công dân ---
        String cccd = trimToNull(request.getCccd());
        if (cccd != null && !cccd.equals(profile.getCccd())) {
            if (driverProfileRepository.existsByCccd(cccd)) {
                throw new AppException(ErrorCode.CCCD_ALREADY_USED, "Số CCCD đã được đăng ký cho tài xế khác");
            }
            trackChange(oldValues, newValues, "cccd", profile.getCccd(), cccd);
            profile.setCccd(cccd);
        }
        String fullName = trimToNull(request.getFullName());
        if (fullName != null && !fullName.equals(user.getFullName())) {
            trackChange(oldValues, newValues, "fullName", user.getFullName(), fullName);
            user.setFullName(fullName);
        }
        if (request.getDateOfBirth() != null && !request.getDateOfBirth().equals(user.getDateOfBirth())) {
            trackChange(oldValues, newValues, "dateOfBirth", user.getDateOfBirth(), request.getDateOfBirth());
            user.setDateOfBirth(request.getDateOfBirth());
        }
        if (request.getGender() != null && request.getGender() != user.getGender()) {
            trackChange(oldValues, newValues, "gender", user.getGender(), request.getGender());
            user.setGender(request.getGender());
        }
        String cccdAddress = trimToNull(request.getCccdAddress());
        if (cccdAddress != null && !cccdAddress.equals(profile.getCccdAddress())) {
            trackChange(oldValues, newValues, "cccdAddress", profile.getCccdAddress(), cccdAddress);
            profile.setCccdAddress(cccdAddress);
        }
        if (request.getCccdIssueDate() != null && !request.getCccdIssueDate().equals(profile.getCccdIssueDate())) {
            trackChange(oldValues, newValues, "cccdIssueDate", profile.getCccdIssueDate(), request.getCccdIssueDate());
            profile.setCccdIssueDate(request.getCccdIssueDate());
        }
        if (hasFile(request.getCccdImageFront())) {
            String url = fileService.upload(request.getCccdImageFront(), "drivers/documents");
            trackChange(oldValues, newValues, "cccdImageFront", profile.getCccdImageFront(), url);
            profile.setCccdImageFront(url);
        }
        if (hasFile(request.getCccdImageBack())) {
            String url = fileService.upload(request.getCccdImageBack(), "drivers/documents");
            trackChange(oldValues, newValues, "cccdImageBack", profile.getCccdImageBack(), url);
            profile.setCccdImageBack(url);
        }

        // --- Giấy phép lái xe ---
        String gplx = trimToNull(request.getGplx());
        if (gplx != null && !gplx.equals(profile.getGplx())) {
            if (driverProfileRepository.existsByGplx(gplx)) {
                throw new AppException(ErrorCode.GPLX_ALREADY_USED, "Số GPLX đã được đăng ký cho tài xế khác");
            }
            trackChange(oldValues, newValues, "gplx", profile.getGplx(), gplx);
            profile.setGplx(gplx);
        }
        if (request.getGplxClasses() != null) {
            String classes = String.join(", ", request.getGplxClasses().stream()
                    .map(String::trim).filter(c -> !c.isEmpty()).toList());
            if (!classes.isEmpty() && !classes.equals(profile.getGplxClasses())) {
                trackChange(oldValues, newValues, "gplxClasses", profile.getGplxClasses(), classes);
                profile.setGplxClasses(classes);
            }
        }
        if (request.getGplxIssueDate() != null && !request.getGplxIssueDate().equals(profile.getGplxIssueDate())) {
            trackChange(oldValues, newValues, "gplxIssueDate", profile.getGplxIssueDate(), request.getGplxIssueDate());
            profile.setGplxIssueDate(request.getGplxIssueDate());
        }
        if (Boolean.TRUE.equals(request.getGplxNoExpiry())) {
            if (profile.getGplxExpiryDate() != null) {
                trackChange(oldValues, newValues, "gplxExpiryDate", profile.getGplxExpiryDate(), null);
                profile.setGplxExpiryDate(null);
            }
        } else if (request.getGplxExpiryDate() != null && !request.getGplxExpiryDate().equals(profile.getGplxExpiryDate())) {
            if (request.getGplxExpiryDate().isBefore(LocalDate.now())) {
                throw new AppException(ErrorCode.GPLX_EXPIRED, "Ngày hết hạn GPLX phải từ hôm nay trở đi");
            }
            trackChange(oldValues, newValues, "gplxExpiryDate", profile.getGplxExpiryDate(), request.getGplxExpiryDate());
            profile.setGplxExpiryDate(request.getGplxExpiryDate());
        }
        String gplxIssuePlace = trimToNull(request.getGplxIssuePlace());
        if (gplxIssuePlace != null && !gplxIssuePlace.equals(profile.getGplxIssuePlace())) {
            trackChange(oldValues, newValues, "gplxIssuePlace", profile.getGplxIssuePlace(), gplxIssuePlace);
            profile.setGplxIssuePlace(gplxIssuePlace);
        }
        if (hasFile(request.getGplxImageFront())) {
            String url = fileService.upload(request.getGplxImageFront(), "drivers/documents");
            trackChange(oldValues, newValues, "gplxImageFront", profile.getGplxImageFront(), url);
            profile.setGplxImageFront(url);
        }
        if (hasFile(request.getGplxImageBack())) {
            String url = fileService.upload(request.getGplxImageBack(), "drivers/documents");
            trackChange(oldValues, newValues, "gplxImageBack", profile.getGplxImageBack(), url);
            profile.setGplxImageBack(url);
        }

        if (newValues.isEmpty()) {
            return mapToDriverResponse(profile);
        }
        userRepository.save(user);
        profile = driverProfileRepository.save(profile);
        auditLogService.record("UPDATE_DRIVER_DOCUMENTS", "DRIVER_PROFILE", profile.getId(),
                "Cập nhật thông tin CCCD / GPLX của tài xế: " + String.join(", ", newValues.keySet()),
                oldValues, newValues);
        return mapToDriverResponse(profile);
    }

    private static String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static boolean hasFile(org.springframework.web.multipart.MultipartFile file) {
        return file != null && !file.isEmpty();
    }

    // LinkedHashMap chấp nhận null (giá trị cũ có thể chưa có)
    private static void trackChange(java.util.Map<String, Object> oldValues, java.util.Map<String, Object> newValues,
                                    String field, Object oldValue, Object newValue) {
        oldValues.put(field, oldValue != null ? oldValue.toString() : null);
        newValues.put(field, newValue != null ? newValue.toString() : null);
    }

    /** Admin tạm khóa tài khoản tài xế: lưu lý do vào rejectionReason, thời điểm vào rejectedAt. */
    @Transactional
    public DriverResponse suspendDriver(String driverId, String reason) {
        DriverProfile driverProfile = driverProfileRepository.findById(driverId)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));
        if (driverProfile.getStatus() != DriverStatus.APPROVED) {
            throw new AppException(ErrorCode.DRIVER_NOT_APPROVED, "Chỉ tạm khóa được tài xế đã được duyệt hồ sơ");
        }
        driverProfile.setStatus(DriverStatus.SUSPENDED);
        driverProfile.setRejectedAt(LocalDateTime.now());
        driverProfile.setRejectionReason(reason);
        driverProfile = driverProfileRepository.save(driverProfile);
        auditLogService.record("SUSPEND_DRIVER", "DRIVER_PROFILE", driverProfile.getId(),
                "Tạm khóa tài khoản tài xế" + (reason != null && !reason.isBlank() ? ": " + reason : ""),
                java.util.Map.of("status", "APPROVED"), java.util.Map.of("status", "SUSPENDED"));
        return mapToDriverResponse(driverProfile);
    }

    /** Admin mở khóa: đưa tài xế về trạng thái đã duyệt, giữ nguyên ngày duyệt cũ. */
    @Transactional
    public DriverResponse unsuspendDriver(String driverId) {
        DriverProfile driverProfile = driverProfileRepository.findById(driverId)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));
        if (driverProfile.getStatus() != DriverStatus.SUSPENDED) {
            throw new AppException(ErrorCode.DRIVER_NOT_SUSPENDED);
        }
        driverProfile.setStatus(DriverStatus.APPROVED);
        driverProfile.setRejectedAt(null);
        driverProfile.setRejectionReason(null);
        driverProfile = driverProfileRepository.save(driverProfile);
        auditLogService.record("UNSUSPEND_DRIVER", "DRIVER_PROFILE", driverProfile.getId(),
                "Mở khóa tài khoản tài xế",
                java.util.Map.of("status", "SUSPENDED"), java.util.Map.of("status", "APPROVED"));
        return mapToDriverResponse(driverProfile);
    }

    public Long countDriverByStatus(String  status) {
        DriverStatus driverStatus = DriverStatus.valueOf(status);
        // Số "chờ duyệt" phải khớp với danh sách admin thấy: không đếm hồ sơ nháp
        if (driverStatus == DriverStatus.PENDING) {
            return driverProfileRepository.countByStatusAndCccdIsNotNull(driverStatus);
        }
        return  driverProfileRepository.countByStatus(driverStatus);
    }

    private String uploadIfPresent(MultipartFile file, String prefix) {
        return file != null && !file.isEmpty() ? fileService.upload(file, prefix) : null;
    }

    // public để AdminDriverService dùng lại cùng một cách map (user + vehicle + hạng GPLX)
    public DriverResponse mapToDriverResponse(DriverProfile driverProfile) {

        DriverResponse response = modelMapper.map(driverProfile, DriverResponse.class);

        if (driverProfile.getUser() != null) {
            response.setUserId(driverProfile.getUser().getId());
            response.setFullName(driverProfile.getUser().getFullName());
            response.setEmail(driverProfile.getUser().getEmail());
            response.setPhoneNumber(driverProfile.getUser().getPhoneNumber());
            response.setAvatarUrl(driverProfile.getUser().getAvatarUrl());
            response.setDateOfBirth(driverProfile.getUser().getDateOfBirth());
            response.setGender(driverProfile.getUser().getGender() != null
                    ? driverProfile.getUser().getGender().name() : null);
        }

        if (driverProfile.getVehicle() != null) {
            Vehicle vehicle = driverProfile.getVehicle();
            response.setVehicleId(vehicle.getId());
            response.setPlateNumber(vehicle.getPlateNumber());
            response.setVehicleBrand(vehicle.getVehicleBrand());
            response.setVehicleModel(vehicle.getVehicleModel());
            response.setVehicleColor(vehicle.getVehicleColor());
            response.setVehicleYear(vehicle.getVehicleYear());
            response.setSeatCapacity(vehicle.getSeatCapacity());
            response.setVehicleType(vehicle.getVehicleType() != null ? vehicle.getVehicleType().name() : null);
            response.setVehicleImage(vehicle.getVehicleImage());
            response.setRegistrationImage(vehicle.getRegistrationImage());
            response.setRegistrationImageBack(vehicle.getRegistrationImageBack());
            response.setInspectionImage(vehicle.getInspectionImage());
            response.setInsuranceImage(vehicle.getInsuranceImage());
            response.setIsVehicleVerified(vehicle.getIsVerified());
            response.setIsVehicleActive(vehicle.getIsActive());
            response.setVehicleSubmittedAt(vehicle.getSubmittedAt() != null
                    ? vehicle.getSubmittedAt() : vehicle.getCreatedAt());
            response.setVehicleApprovedAt(vehicle.getApprovedAt());
            response.setVehicleRejectedAt(vehicle.getRejectedAt());
            response.setVehicleRejectionReason(vehicle.getRejectionReason());
        }

        if (response.getSubmittedAt() == null) {
            response.setSubmittedAt(driverProfile.getCreatedAt());
        }

        if (driverProfile.getGplxClasses() != null && !driverProfile.getGplxClasses().isBlank()) {
            String[] parts = driverProfile.getGplxClasses().split("[,\\s]+");
            response.setGplxClasses(java.util.Arrays.stream(parts).filter(s -> !s.isBlank()).toList());
        }

        return response;
    }


    public List<DriverResponse>  getDriverDetailList(List<String> driverIds){
        return driverProfileRepository.getDriverDetailList(driverIds);
    }

    public java.math.BigDecimal getDriverDebt(String driverId) {
        DriverProfile driverProfile = driverProfileRepository.findById(driverId)
                .or(() -> driverProfileRepository.findByUserId(driverId))
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));
        return driverProfile.getSystemDebt() != null ? driverProfile.getSystemDebt() : java.math.BigDecimal.ZERO;
    }

    @Transactional
    public void addDriverDebt(String driverId, java.math.BigDecimal amount) {
        DriverProfile driverProfile = driverProfileRepository.findById(driverId)
                .or(() -> driverProfileRepository.findByUserId(driverId))
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));
        
        java.math.BigDecimal currentDebt = driverProfile.getSystemDebt() != null ? driverProfile.getSystemDebt() : java.math.BigDecimal.ZERO;
        java.math.BigDecimal newDebt = currentDebt.add(amount);
        if (newDebt.compareTo(java.math.BigDecimal.ZERO) < 0) {
            newDebt = java.math.BigDecimal.ZERO;
        }
        driverProfile.setSystemDebt(newDebt);
        driverProfileRepository.save(driverProfile);

        // ADM-FEAT-02: amount âm = tài xế nộp tiền trả nợ (wallet), dương = điều chỉnh tăng nợ
        boolean isPayment = amount.signum() < 0;
        debtLedgerService.recordDebtChange(driverProfile,
                isPayment ? com.example.demo.enums.DebtTransactionType.MANUAL_PAYMENT
                          : com.example.demo.enums.DebtTransactionType.ADJUSTMENT,
                currentDebt, newDebt,
                isPayment ? "Tài xế nộp tiền thanh toán công nợ" : "Điều chỉnh tăng công nợ");
    }

    @Transactional
    public void deductDriverDebt(String driverId, java.math.BigDecimal amount, String bookingId) {
        DriverProfile driverProfile = driverProfileRepository.findById(driverId)
                .or(() -> driverProfileRepository.findByUserId(driverId))
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));

        java.math.BigDecimal currentDebt = driverProfile.getSystemDebt() != null ? driverProfile.getSystemDebt() : java.math.BigDecimal.ZERO;
        java.math.BigDecimal newDebt = currentDebt.subtract(amount);
        if (newDebt.compareTo(java.math.BigDecimal.ZERO) < 0) {
            newDebt = java.math.BigDecimal.ZERO;
        }
        driverProfile.setSystemDebt(newDebt);
        driverProfileRepository.save(driverProfile);
        debtLedgerService.recordDebtChange(driverProfile, com.example.demo.enums.DebtTransactionType.STRIPE_OFFSET,
                bookingId, currentDebt, newDebt, "Cấn trừ nợ tự động từ tiền payout Stripe");
        log.info("[DriverService] Deducted debt {} for driver {} (booking={}). Old debt: {}, New debt: {}",
                amount, driverId, bookingId, currentDebt, newDebt);
    }

    public DriverFinancialProfileResponse getDriverFinancialProfile(String driverId) {
        DriverProfile driverProfile = driverProfileRepository.findById(driverId)
                .or(() -> driverProfileRepository.findByUserId(driverId))
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));

        String resolvedUserId = driverProfile.getUser() != null ? driverProfile.getUser().getId() : driverProfile.getId();

        return DriverFinancialProfileResponse.builder()
                .driverId(resolvedUserId)
                .stripeAccountId(driverProfile.getStripeAccountId())
                .stripeAccountStatus(driverProfile.getStripeAccountStatus())
                .stripePayoutsEnabled(driverProfile.getStripePayoutsEnabled())
                .systemDebt(driverProfile.getSystemDebt() != null ? driverProfile.getSystemDebt() : java.math.BigDecimal.ZERO)
                .build();
    }

    @Transactional
    public void updateDriverStripeStatus(String driverId, UpdateDriverStripeStatusRequest request) {
        DriverProfile driverProfile = driverProfileRepository.findById(driverId)
                .or(() -> driverProfileRepository.findByUserId(driverId))
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));

        if (request.getStripeAccountId() != null && !request.getStripeAccountId().isBlank()) {
            driverProfile.setStripeAccountId(request.getStripeAccountId());
        }
        if (request.getStripeAccountStatus() != null) {
            driverProfile.setStripeAccountStatus(request.getStripeAccountStatus());
        }
        if (request.getStripePayoutsEnabled() != null) {
            driverProfile.setStripePayoutsEnabled(request.getStripePayoutsEnabled());
        }
        driverProfileRepository.save(driverProfile);
        log.info("[DriverService] Updated Stripe status for driver {}: status={}, payoutsEnabled={}",
                driverId, driverProfile.getStripeAccountStatus(), driverProfile.getStripePayoutsEnabled());
    }

    @Transactional
    public void updateDriverStripeStatusByAccountId(String stripeAccountId, UpdateDriverStripeStatusRequest request) {
        DriverProfile driverProfile = driverProfileRepository.findByStripeAccountId(stripeAccountId)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));

        if (request.getStripeAccountStatus() != null) {
            driverProfile.setStripeAccountStatus(request.getStripeAccountStatus());
        }
        if (request.getStripePayoutsEnabled() != null) {
            driverProfile.setStripePayoutsEnabled(request.getStripePayoutsEnabled());
        }
        driverProfileRepository.save(driverProfile);
        log.info("[DriverService] Updated Stripe status by accountId {}: status={}, payoutsEnabled={}",
                stripeAccountId, driverProfile.getStripeAccountStatus(), driverProfile.getStripePayoutsEnabled());
    }

    @Transactional
    public DriverResponse updateOperatingProvinces(OperatingProvincesRequest request) {
        User currentUser = userService.getCurrentUser();
        DriverProfile driverProfile = driverProfileRepository.findByUser(currentUser)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));
        
        if (request.getOperatingProvinceIds() != null && request.getOperatingProvinceIds().size() > 5) {
            throw new AppException(ErrorCode.DRIVER_OPERATING_PROVINCES_EXCEED_LIMIT);
        }

        driverProfile.setOperatingProvinceIds(request.getOperatingProvinceIds());
        driverProfile = driverProfileRepository.save(driverProfile);
        return mapToDriverResponse(driverProfile);
    }

    public List<DriverResponse> getDriversByOperatingProvinces(String startProvinceId, String endProvinceId) {
        return driverProfileRepository.findApprovedByOperatingProvinces(startProvinceId, endProvinceId)
                .stream()
                .map(this::mapToDriverResponse)
                .toList();
    }

    /**
     * Bước eKYC: kiểm tra khuôn mặt (người thật + khớp CCCD); thành công thì lưu luôn
     * dữ liệu khuôn mặt, % khớp CCCD và ảnh chân dung vào hồ sơ.
     */
    @Transactional
    public DriverResponse enrollFace(DriverFaceEnrollRequest request) {
        User currentUser = userService.getCurrentUser();
        DriverProfile driverProfile = driverProfileRepository.findByUser(currentUser)
                .orElseGet(() -> {
                    // Nếu tài xế quét eKYC ở Bước 1 trước khi gửi form thông tin -> tự động tạo hồ sơ nháp
                    DriverProfile draft = DriverProfile.builder()
                            .user(currentUser)
                            .status(DriverStatus.PENDING)
                            .driverRating(5.0)
                            .totalDriverRides(0)
                            .isFaceEnrolled(false)
                            .build();
                    return driverProfileRepository.save(draft);
                });

        String cccdBase64 = request.getCccdImageBase64();
        if ((cccdBase64 == null || cccdBase64.isBlank())
                && driverProfile.getCccdImageFront() != null && !driverProfile.getCccdImageFront().isBlank()) {
            cccdBase64 = fileService.downloadAsBase64(driverProfile.getCccdImageFront());
        }

        FaceAnalysis analysis = analyzeFace(request.getImageBase64(), cccdBase64);

        driverProfile.setFaceEmbedding(analysis.embeddingJson);
        if (analysis.matchScore != null) {
            driverProfile.setFaceMatchScore(analysis.matchScore);
        }
        driverProfile.setIsFaceEnrolled(true);
        driverProfile.setLastFaceVerifiedAt(LocalDateTime.now());

        // Lưu ảnh chân dung eKYC
        String portraitUrl = fileService.uploadBase64(request.getImageBase64(), "drivers/documents");
        driverProfile.setPortraitImage(portraitUrl);
        if (currentUser.getAvatarUrl() == null || currentUser.getAvatarUrl().isBlank()) {
            currentUser.setAvatarUrl(portraitUrl);
            userRepository.save(currentUser);
        }

        driverProfile = driverProfileRepository.save(driverProfile);
        return mapToDriverResponse(driverProfile);
    }

    private static class FaceAnalysis {
        String embeddingJson;
        Double matchScore;
    }

    /** Gọi AI: trích xuất đặc trưng + kiểm tra người thật + so khớp với ảnh CCCD (nếu có). */
    private FaceAnalysis analyzeFace(String selfieBase64, String cccdBase64) {
        AiExtractEmbeddingResponse aiResponse;
        try {
            aiResponse = aiServiceClient.extractEmbedding(AiExtractEmbeddingRequest.builder()
                    .imageBase64(selfieBase64)
                    .checkLiveness(true)
                    .build());
        } catch (Exception e) {
            log.error("[AI Service Error] Failed to call extractEmbedding: {}", e.getMessage());
            throw new AppException(ErrorCode.AI_SERVICE_ERROR);
        }

        if (aiResponse == null || "error".equalsIgnoreCase(aiResponse.getStatus())) {
            throw new AppException(ErrorCode.AI_SERVICE_ERROR);
        }

        if (Boolean.FALSE.equals(aiResponse.getIsReal())) {
            throw new AppException(ErrorCode.FACE_SPOOF_DETECTED);
        }

        if (aiResponse.getEmbedding() == null || aiResponse.getEmbedding().isEmpty()) {
            throw new AppException(ErrorCode.FACE_VERIFICATION_FAILED);
        }

        FaceAnalysis result = new FaceAnalysis();

        // So sánh khuôn mặt quét eKYC với ảnh chân dung trên thẻ CCCD
        if (cccdBase64 != null && !cccdBase64.isBlank()) {
            try {
                AiCompareFacesResponse compareRes = aiServiceClient.compareFaces(AiCompareFacesRequest.builder()
                        .image1Base64(cccdBase64)
                        .image2Base64(selfieBase64)
                        .threshold(0.55)
                        .checkLiveness(false)
                        .build());

                if (compareRes != null && Boolean.FALSE.equals(compareRes.getIsMatched())) {
                    log.warn("Khuôn mặt quét eKYC không trùng khớp với ảnh CCCD. Similarity: {}", compareRes.getSimilarity());
                    throw new AppException(ErrorCode.FACE_NOT_MATCH_ID_CARD);
                }

                if (compareRes != null && compareRes.getSimilarity() != null) {
                    result.matchScore = compareRes.getSimilarity();
                }
            } catch (AppException ae) {
                throw ae;
            } catch (Exception e) {
                log.error("Lỗi khi gọi AI so khớp ảnh chân dung CCCD và selfie: {}", e.getMessage());
                throw new AppException(ErrorCode.AI_SERVICE_ERROR);
            }
        }

        try {
            result.embeddingJson = objectMapper.writeValueAsString(aiResponse.getEmbedding());
        } catch (JsonProcessingException e) {
            log.error("Failed to serialize face embedding: {}", e.getMessage());
            throw new AppException(ErrorCode.UNCATEGOEIZED_EXCEPTION);
        }
        return result;
    }

    @Transactional
    public DriverFaceVerifyResponse verifyFaceToCheckIn(DriverFaceVerifyRequest request) {
        User currentUser = userService.getCurrentUser();
        DriverProfile driverProfile = driverProfileRepository.findByUser(currentUser)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));

        if (Boolean.FALSE.equals(driverProfile.getIsFaceEnrolled()) || driverProfile.getFaceEmbedding() == null) {
            throw new AppException(ErrorCode.FACE_NOT_ENROLLED);
        }

        List<Double> targetEmbedding;
        try {
            targetEmbedding = objectMapper.readValue(driverProfile.getFaceEmbedding(), new TypeReference<List<Double>>() {});
        } catch (JsonProcessingException e) {
            log.error("Failed to parse stored face embedding: {}", e.getMessage());
            throw new AppException(ErrorCode.UNCATEGOEIZED_EXCEPTION);
        }

        AiVerifyDriverResponse aiResponse;
        try {
            aiResponse = aiServiceClient.verifyDriver(AiVerifyDriverRequest.builder()
                    .imageBase64(request.getImageBase64())
                    .targetEmbedding(targetEmbedding)
                    .threshold(0.65)
                    .build());
        } catch (Exception e) {
            log.error("[AI Service Error] Failed to call verifyDriver: {}", e.getMessage());
            throw new AppException(ErrorCode.AI_SERVICE_ERROR);
        }

        if (aiResponse == null) {
            throw new AppException(ErrorCode.AI_SERVICE_ERROR);
        }

        if (Boolean.FALSE.equals(aiResponse.getIsReal())) {
            throw new AppException(ErrorCode.FACE_SPOOF_DETECTED);
        }

        if (!Boolean.TRUE.equals(aiResponse.getIsVerified())) {
            throw new AppException(ErrorCode.FACE_VERIFICATION_FAILED);
        }

        driverProfile.setLastFaceVerifiedAt(LocalDateTime.now());
        driverProfileRepository.save(driverProfile);

        return DriverFaceVerifyResponse.builder()
                .isVerified(true)
                .isReal(true)
                .similarity(aiResponse.getSimilarity())
                .livenessScore(aiResponse.getLivenessScore())
                .message("Xác minh khuôn mặt tài xế thành công")
                .verifiedAt(driverProfile.getLastFaceVerifiedAt())
                .build();
    }

    public DriverFaceStatusResponse getFaceVerificationStatus() {
        User currentUser = userService.getCurrentUser();
        DriverProfile driverProfile = driverProfileRepository.findByUser(currentUser)
                .orElseThrow(() -> new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND));

        boolean isEnrolled = Boolean.TRUE.equals(driverProfile.getIsFaceEnrolled());
        LocalDateTime lastVerified = driverProfile.getLastFaceVerifiedAt();

        if (!isEnrolled) {
            return DriverFaceStatusResponse.builder()
                    .isFaceEnrolled(false)
                    .lastFaceVerifiedAt(lastVerified)
                    .isValidToday(false)
                    .status("NOT_ENROLLED")
                    .message("Tài xế chưa hoàn thành đăng ký khuôn mặt (eKYC)")
                    .build();
        }

        if (lastVerified == null) {
            return DriverFaceStatusResponse.builder()
                    .isFaceEnrolled(true)
                    .lastFaceVerifiedAt(null)
                    .isValidToday(false)
                    .status("NEEDS_VERIFY")
                    .message("Tài xế cần quét khuôn mặt điểm danh trước khi hoạt động")
                    .build();
        }

        long hoursSinceVerification = ChronoUnit.HOURS.between(lastVerified, LocalDateTime.now());
        boolean isValidToday = hoursSinceVerification < 24;

        return DriverFaceStatusResponse.builder()
                .isFaceEnrolled(true)
                .lastFaceVerifiedAt(lastVerified)
                .isValidToday(isValidToday)
                .status(isValidToday ? "VALID" : "EXPIRED")
                .message(isValidToday ? "Trạng thái sinh trắc học hợp lệ" : "Đã quá 24h kể từ lần điểm danh cuối, vui lòng quét lại khuôn mặt")
                .build();
    }

    public DriverFaceCompareResponse compareFaces(DriverFaceCompareRequest request) {
        AiCompareFacesResponse aiResponse;
        try {
            aiResponse = aiServiceClient.compareFaces(AiCompareFacesRequest.builder()
                    .image1Base64(request.getImage1Base64())
                    .image2Base64(request.getImage2Base64())
                    .threshold(request.getThreshold() != null ? request.getThreshold() : 0.65)
                    .checkLiveness(true)
                    .build());
        } catch (Exception e) {
            log.error("[AI Service Error] Failed to call compareFaces: {}", e.getMessage());
            throw new AppException(ErrorCode.AI_SERVICE_ERROR);
        }

        if (aiResponse == null) {
            throw new AppException(ErrorCode.AI_SERVICE_ERROR);
        }

        return DriverFaceCompareResponse.builder()
                .isMatched(aiResponse.getIsMatched())
                .isReal(aiResponse.getIsReal())
                .similarity(aiResponse.getSimilarity())
                .threshold(aiResponse.getThreshold())
                .message(aiResponse.getMessage())
                .build();
    }
}
