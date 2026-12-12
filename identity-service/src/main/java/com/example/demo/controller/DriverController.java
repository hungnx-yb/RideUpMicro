package com.example.demo.controller;

import com.example.demo.dto.request.driver.DriverFaceCompareRequest;
import com.example.demo.dto.request.driver.DriverFaceEnrollRequest;
import com.example.demo.dto.request.driver.DriverFaceVerifyRequest;
import com.example.demo.dto.response.driver.DriverFaceCompareResponse;
import com.example.demo.dto.response.driver.DriverFaceStatusResponse;
import com.example.demo.dto.response.driver.DriverFaceVerifyResponse;
import com.example.demo.dto.request.user.DriverRegisterRequest;
import com.example.demo.dto.request.user.DriverUpdateRequest;
import com.example.demo.dto.request.user.OperatingProvincesRequest;
import com.example.demo.dto.response.ApiResponse;
import com.example.demo.dto.response.user.DriverResponse;
import com.example.demo.dto.response.user.DriverStatusResponse;
import com.example.demo.service.DriverService;
import io.lettuce.core.dynamic.annotation.Param;
import jakarta.validation.Valid;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import com.example.demo.dto.response.admin.DebtTransactionResponse;
import com.example.demo.dto.response.driver.DriverCommissionRateResponse;
import com.example.demo.dto.response.driver.DriverProfitSummaryResponse;
import com.example.demo.dto.response.driver.DriverReputationResponse;
import com.example.demo.service.CommissionService;
import com.example.demo.service.DebtLedgerService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.context.SecurityContextHolder;
import com.example.demo.dto.request.driver.UpdateDriverStripeStatusRequest;
import com.example.demo.dto.response.driver.DriverFinancialProfileResponse;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import java.math.BigDecimal;
import java.time.LocalDate;

import java.util.List;

@RestController
@RequestMapping("/drivers")
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class DriverController {
    DriverService driverService;
    CommissionService commissionService;
    DebtLedgerService debtLedgerService;

    @PostMapping(value = "/register", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<DriverResponse> registerDriver( @ModelAttribute DriverRegisterRequest request) {
        return ApiResponse.<DriverResponse>builder()
                .result(driverService.registerDriver(request))
                .message("Driver registration submitted successfully. Please wait for approval.")
                .build();
    }

    @PostMapping("/face/enroll")
    public ApiResponse<DriverResponse> enrollFace(@Valid @RequestBody DriverFaceEnrollRequest request) {
        return ApiResponse.<DriverResponse>builder()
                .result(driverService.enrollFace(request))
                .message("Đăng ký khuôn mặt eKYC thành công")
                .build();
    }

    @PostMapping("/face/verify")
    public ApiResponse<DriverFaceVerifyResponse> verifyFaceToCheckIn(@Valid @RequestBody DriverFaceVerifyRequest request) {
        return ApiResponse.<DriverFaceVerifyResponse>builder()
                .result(driverService.verifyFaceToCheckIn(request))
                .message("Xác minh khuôn mặt điểm danh thành công")
                .build();
    }

    @GetMapping("/face/status")
    public ApiResponse<DriverFaceStatusResponse> getFaceStatus() {
        return ApiResponse.<DriverFaceStatusResponse>builder()
                .result(driverService.getFaceVerificationStatus())
                .message("Lấy trạng thái sinh trắc học khuôn mặt thành công")
                .build();
    }

    @PostMapping("/face/compare")
    public ApiResponse<DriverFaceCompareResponse> compareFaces(@Valid @RequestBody DriverFaceCompareRequest request) {
        return ApiResponse.<DriverFaceCompareResponse>builder()
                .result(driverService.compareFaces(request))
                .message("So khớp hai khuôn mặt thành công")
                .build();
    }

    @GetMapping("/me")
    public ApiResponse<DriverResponse> getMyDriverProfile() {
        return ApiResponse.<DriverResponse>builder()
                .result(driverService.getMyDriverProfile())
                .message("Driver profile retrieved successfully")
                .build();
    }

    @PutMapping(value = "/me", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<DriverResponse> updateMyDriverProfile(@ModelAttribute DriverUpdateRequest request) {
        return ApiResponse.<DriverResponse>builder()
                .result(driverService.updateMyDriverProfile(request))
                .message("Driver profile updated successfully")
                .build();
    }

    @PutMapping("/me/contact")
    public ApiResponse<DriverResponse> updateMyContactInfo(
            @Valid @RequestBody com.example.demo.dto.request.driver.DriverContactUpdateRequest request) {
        return ApiResponse.<DriverResponse>builder()
                .result(driverService.updateMyContactInfo(request))
                .message("Cập nhật hồ sơ thành công")
                .build();
    }

    @GetMapping("/me/status")
    public ApiResponse<DriverStatusResponse> getMyDriverStatus() {
        return ApiResponse.<DriverStatusResponse>builder()
                .result(driverService.getMyDriverStatus())
                .message("Driver status retrieved successfully")
                .build();
    }

    @DeleteMapping("/me")
    public ApiResponse<Void> deleteMyDriverProfile() {
        driverService.deleteMyDriverProfile();
        return ApiResponse.<Void>builder()
                .message("Driver profile deleted successfully")
                .build();
    }

    @GetMapping("/admin/pending")
    public ApiResponse<List<DriverResponse>> getPendingDrivers() {
        return ApiResponse.<List<DriverResponse>>builder()
                .result(driverService.getPendingDrivers())
                .message("Pending drivers retrieved successfully")
                .build();
    }

//    @PreAuthorize("hasAuthority('ADMIN')")
    @PostMapping("/admin/{driverId}/approve")
    public ApiResponse<DriverResponse> approveDriver(@PathVariable String driverId) {
        return ApiResponse.<DriverResponse>builder()
                .result(driverService.approveDriver(driverId))
                .message("Driver approved successfully")
                .build();
    }

//    @PreAuthorize("hasAuthority('ADMIN')")
    @PostMapping("/admin/{driverId}/reject")
    public ApiResponse<DriverResponse> rejectDriver(@PathVariable String driverId,
                                                    @RequestParam(required = false) String reason) {
        return ApiResponse.<DriverResponse>builder()
                .result(driverService.rejectDriver(driverId, reason))
                .message("Driver rejected successfully")
                .build();
    }

    @PostMapping("/admin/{driverId}/suspend")
    public ApiResponse<DriverResponse> suspendDriver(@PathVariable String driverId,
                                                     @RequestParam(required = false) String reason) {
        return ApiResponse.<DriverResponse>builder()
                .result(driverService.suspendDriver(driverId, reason))
                .message("Driver suspended successfully")
                .build();
    }

    @PostMapping("/admin/{driverId}/unsuspend")
    public ApiResponse<DriverResponse> unsuspendDriver(@PathVariable String driverId) {
        return ApiResponse.<DriverResponse>builder()
                .result(driverService.unsuspendDriver(driverId))
                .message("Driver unsuspended successfully")
                .build();
    }

    @GetMapping("/admin/count/pending-driver")
    public ApiResponse<Long>  getCountStatusDrivers(@RequestParam String status) {
        return ApiResponse.<Long >builder()
                .result(driverService.countDriverByStatus(status))
                .message("Driver count retrieved successfully")
                .build();
    }

    @PostMapping("/detail")
    public ApiResponse<List<DriverResponse>> getDriverDetailList(@RequestBody List<String> driverIds) {
        return ApiResponse.<List<DriverResponse>>builder()
                .result(driverService.getDriverDetailList(driverIds))
                .message("Driver details retrieved successfully")
                .build();
    }

    /**
     * ADM-FEAT-01/02: Trạng thái đủ điều kiện nhận chuyến theo hạn mức nợ & điểm uy tín cấu hình động.
     */
    @GetMapping("/me/eligibility")
    public ApiResponse<com.example.demo.dto.response.driver.DriverEligibilityResponse> getMyEligibility() {
        return ApiResponse.<com.example.demo.dto.response.driver.DriverEligibilityResponse>builder()
                .result(commissionService.getMyEligibility())
                .build();
    }

    /**
     * Tham số chính sách hoa hồng hiện hành (chỉ đọc) để tài xế mô phỏng hoa hồng trong hồ sơ.
     */
    @GetMapping("/me/commission-policy")
    public ApiResponse<com.example.demo.dto.response.driver.CommissionConfigResponse> getCommissionPolicy() {
        return ApiResponse.<com.example.demo.dto.response.driver.CommissionConfigResponse>builder()
                .result(commissionService.getCommissionConfig())
                .build();
    }

    @GetMapping("/internal/{driverId}/eligibility")
    public ApiResponse<com.example.demo.dto.response.driver.DriverEligibilityResponse> getEligibilityInternal(
            @PathVariable String driverId) {
        return ApiResponse.<com.example.demo.dto.response.driver.DriverEligibilityResponse>builder()
                .result(commissionService.getDriverEligibility(driverId))
                .build();
    }

    @GetMapping("/me/wallet")
    public ApiResponse<java.math.BigDecimal> getMyWallet() {
        com.example.demo.entity.User currentUser = driverService.getMyDriverProfile().getUserId() != null ? 
            null : null; // Hack to use driverService
        return ApiResponse.<java.math.BigDecimal>builder()
                .result(driverService.getDriverDebt(driverService.getMyDriverProfile().getId()))
                .message("Wallet retrieved successfully")
                .build();
    }

    @PostMapping("/internal/{driverId}/add-debt")
    public ApiResponse<Void> addDebtInternal(@PathVariable String driverId, @RequestParam java.math.BigDecimal amount) {
        driverService.addDriverDebt(driverId, amount);
        return ApiResponse.<Void>builder()
                .message("Debt added successfully")
                .build();
    }

    @PutMapping("/me/operating-provinces")
    public ApiResponse<DriverResponse> updateOperatingProvinces(@Valid @RequestBody OperatingProvincesRequest request) {
        return ApiResponse.<DriverResponse>builder()
                .result(driverService.updateOperatingProvinces(request))
                .message("Operating provinces updated successfully")
                .build();
    }

    @GetMapping("/internal/by-operating-provinces")
    public ApiResponse<List<DriverResponse>> getDriversByOperatingProvinces(
            @RequestParam String startProvinceId, 
            @RequestParam String endProvinceId) {
        return ApiResponse.<List<DriverResponse>>builder()
                .result(driverService.getDriversByOperatingProvinces(startProvinceId, endProvinceId))
                .message("Drivers retrieved successfully")
                .build();
    }

    @GetMapping("/{driverId}/commission-rate")
    public ApiResponse<DriverCommissionRateResponse> getCommissionRate(@PathVariable String driverId) {
        return ApiResponse.<DriverCommissionRateResponse>builder()
                .result(commissionService.getDriverCommissionDetails(driverId))
                .message("Driver commission rate retrieved successfully")
                .build();
    }

    @GetMapping("/internal/{driverId}/commission-rate")
    public ApiResponse<DriverCommissionRateResponse> getCommissionRateInternal(
            @PathVariable String driverId,
            @RequestParam(value = "tripId", required = false) String tripId) {
        return ApiResponse.<DriverCommissionRateResponse>builder()
                .result(commissionService.getDriverCommissionDetails(driverId, tripId))
                .message("Driver commission rate retrieved successfully")
                .build();
    }

    @GetMapping("/me/reputation")
    public ApiResponse<DriverReputationResponse> getMyReputation() {
        String userId = SecurityContextHolder.getContext().getAuthentication().getName();
        return ApiResponse.<DriverReputationResponse>builder()
                .result(commissionService.getDriverReputation(userId))
                .message("Driver reputation retrieved successfully")
                .build();
    }

    @GetMapping("/me/profit-summary")
    public ApiResponse<DriverProfitSummaryResponse> getMyProfitSummary(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {
        String userId = SecurityContextHolder.getContext().getAuthentication().getName();
        return ApiResponse.<DriverProfitSummaryResponse>builder()
                .result(debtLedgerService.getDriverProfitSummary(userId, startDate, endDate))
                .message("Driver profit summary retrieved successfully")
                .build();
    }

    @GetMapping("/me/debt-transactions")
    public ApiResponse<List<DebtTransactionResponse>> getMyDebtTransactions(
            @RequestParam(required = false) List<String> bookingIds) {
        String userId = SecurityContextHolder.getContext().getAuthentication().getName();
        return ApiResponse.<List<DebtTransactionResponse>>builder()
                .result(debtLedgerService.getDriverDebtTransactions(userId, bookingIds))
                .message("Driver debt transactions retrieved successfully")
                .build();
    }

    @GetMapping("/internal/{driverId}/financial-profile")
    public ApiResponse<DriverFinancialProfileResponse> getFinancialProfileInternal(@PathVariable String driverId) {
        return ApiResponse.<DriverFinancialProfileResponse>builder()
                .result(driverService.getDriverFinancialProfile(driverId))
                .message("Driver financial profile retrieved successfully")
                .build();
    }

    @PutMapping("/internal/{driverId}/stripe-status")
    public ApiResponse<Void> updateDriverStripeStatusInternal(
            @PathVariable String driverId,
            @Valid @RequestBody UpdateDriverStripeStatusRequest request) {
        driverService.updateDriverStripeStatus(driverId, request);
        return ApiResponse.<Void>builder()
                .message("Driver Stripe status updated successfully")
                .build();
    }

    @PutMapping("/internal/stripe-account/{stripeAccountId}/status")
    public ApiResponse<Void> updateDriverStripeStatusByAccountIdInternal(
            @PathVariable String stripeAccountId,
            @Valid @RequestBody UpdateDriverStripeStatusRequest request) {
        driverService.updateDriverStripeStatusByAccountId(stripeAccountId, request);
        return ApiResponse.<Void>builder()
                .message("Driver Stripe status updated successfully by stripeAccountId")
                .build();
    }

    @PostMapping("/internal/{driverId}/deduct-debt")
    public ApiResponse<Void> deductDebtInternal(
            @PathVariable String driverId,
            @RequestParam BigDecimal amount,
            @RequestParam(required = false) String bookingId) {
        driverService.deductDriverDebt(driverId, amount, bookingId);
        return ApiResponse.<Void>builder()
                .message("Driver debt deducted successfully")
                .build();
    }

    @GetMapping("/me/stripe-status")
    public ApiResponse<DriverFinancialProfileResponse> getMyStripeStatus() {
        String userId = SecurityContextHolder.getContext().getAuthentication().getName();
        return ApiResponse.<DriverFinancialProfileResponse>builder()
                .result(driverService.getDriverFinancialProfile(userId))
                .message("Driver Stripe financial profile retrieved successfully")
                .build();
    }
}

