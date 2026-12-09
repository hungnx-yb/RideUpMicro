package com.example.demo.controller;

import com.example.demo.dto.response.ApiResponse;
import com.example.demo.dto.response.admin.PageResult;
import com.example.demo.dto.response.user.DriverResponse;
import com.example.demo.service.AdminDriverService;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

/**
 * Quản lý tài xế cho Web Admin: danh sách toàn bộ tài xế kèm bộ lọc và phân trang.
 */
@RestController
@RequestMapping("/admin/drivers")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class AdminDriverController {

    AdminDriverService adminDriverService;
    com.example.demo.service.DriverService driverService;

    /** Admin cập nhật thông tin CCCD / GPLX (multipart: các trường + ảnh mới nếu thay). */
    @org.springframework.web.bind.annotation.PutMapping(value = "/{driverId}/documents",
            consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<DriverResponse> updateDriverDocuments(
            @org.springframework.web.bind.annotation.PathVariable String driverId,
            @org.springframework.web.bind.annotation.ModelAttribute
            com.example.demo.dto.request.admin.AdminDriverDocumentsUpdateRequest request) {
        return ApiResponse.<DriverResponse>builder()
                .result(driverService.adminUpdateDriverDocuments(driverId, request))
                .message("Cập nhật thông tin tài xế thành công")
                .build();
    }

    @GetMapping
    public ApiResponse<PageResult<DriverResponse>> searchDrivers(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false, defaultValue = "ALL") String status,
            @RequestParam(required = false, defaultValue = "ALL") String vehicleStatus,
            @RequestParam(required = false, defaultValue = "ALL") String lockStatus,
            @RequestParam(required = false, defaultValue = "NEWEST") String sort,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate submittedFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate submittedTo,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate vehicleSubmittedFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate vehicleSubmittedTo,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate vehicleApprovedFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate vehicleApprovedTo,
            @RequestParam(required = false, defaultValue = "0") int page,
            @RequestParam(required = false, defaultValue = "20") int size) {
        AdminDriverService.DateFilters dates = new AdminDriverService.DateFilters(
                fromDate, toDate, submittedFrom, submittedTo, vehicleSubmittedFrom, vehicleSubmittedTo,
                vehicleApprovedFrom, vehicleApprovedTo);
        PageResult<DriverResponse> result = adminDriverService.searchDrivers(
                keyword, status, vehicleStatus, lockStatus, sort, dates, page, size);
        return ApiResponse.<PageResult<DriverResponse>>builder()
                .result(result)
                .count(result.getTotalElements())
                .build();
    }
}
