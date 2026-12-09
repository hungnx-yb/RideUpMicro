package com.rideup.trip_service.controller;

import com.rideup.trip_service.dto.response.AdminTripDailyStatResponse;
import com.rideup.trip_service.dto.response.AdminTripPageResponse;
import com.rideup.trip_service.dto.response.ApiResponse;
import com.rideup.trip_service.service.AdminTripService;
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
import java.util.List;

/**
 * Quản lý chuyến xe cho Web Admin: danh sách toàn bộ chuyến kèm bộ lọc và phân trang.
 */
@RestController
@RequestMapping("/admin/trips")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class AdminTripController {

    AdminTripService adminTripService;

    @GetMapping
    public ApiResponse<AdminTripPageResponse> searchTrips(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false, defaultValue = "ALL") String status,
            @RequestParam(required = false) String startProvinceId,
            @RequestParam(required = false) String startWardId,
            @RequestParam(required = false) String endProvinceId,
            @RequestParam(required = false) String endWardId,
            @RequestParam(required = false) String driverId,
            @RequestParam(required = false) String tripIds,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false, defaultValue = "0") int page,
            @RequestParam(required = false, defaultValue = "20") int size) {
        AdminTripPageResponse result = adminTripService.searchTrips(
                keyword, status, startProvinceId, startWardId, endProvinceId, endWardId, driverId, tripIds, fromDate, toDate, page, size);
        return ApiResponse.<AdminTripPageResponse>builder()
                .result(result)
                .count(result.getTotalElements())
                .build();
    }

    /** Thống kê số chuyến theo ngày khởi hành và trạng thái, cho biểu đồ trang Thống kê chuyến đi */
    @GetMapping("/stats/daily")
    public ApiResponse<List<AdminTripDailyStatResponse>> dailyStats(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return ApiResponse.<List<AdminTripDailyStatResponse>>builder()
                .result(adminTripService.dailyStats(fromDate, toDate))
                .build();
    }
}
