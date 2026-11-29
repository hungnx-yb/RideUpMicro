package com.example.demo.controller;

import com.example.demo.dto.response.ApiResponse;
import com.example.demo.dto.response.admin.PageResult;
import com.example.demo.dto.response.user.UserResponse;
import com.example.demo.service.AdminCustomerService;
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
 * Quản lý khách hàng cho Web Admin: danh sách tài khoản khách hàng kèm bộ lọc và phân trang.
 */
@RestController
@RequestMapping("/admin/customers")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class AdminCustomerController {

    AdminCustomerService adminCustomerService;

    @GetMapping
    public ApiResponse<PageResult<UserResponse>> searchCustomers(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false, defaultValue = "ALL") String verified,
            @RequestParam(required = false, defaultValue = "NEWEST") String sort,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false, defaultValue = "0") int page,
            @RequestParam(required = false, defaultValue = "20") int size) {
        PageResult<UserResponse> result = adminCustomerService.searchCustomers(
                keyword, verified, sort, fromDate, toDate, page, size);
        return ApiResponse.<PageResult<UserResponse>>builder()
                .result(result)
                .count(result.getTotalElements())
                .build();
    }
}
