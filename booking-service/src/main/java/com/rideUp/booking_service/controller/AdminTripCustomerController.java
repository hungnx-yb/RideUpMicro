package com.rideUp.booking_service.controller;

import com.rideUp.booking_service.dto.response.ApiResponse;
import com.rideUp.booking_service.dto.response.TripCustomerResponse;
import com.rideUp.booking_service.service.AdminTripCustomerService;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Web Admin: khách đã đặt một chuyến (hiện trong chi tiết chuyến xe). */
@RestController
@RequestMapping("/admin/trips")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class AdminTripCustomerController {

    AdminTripCustomerService adminTripCustomerService;

    @GetMapping("/{tripId}/customers")
    public ApiResponse<List<TripCustomerResponse>> getTripCustomers(@PathVariable String tripId) {
        return ApiResponse.<List<TripCustomerResponse>>builder()
                .result(adminTripCustomerService.getTripCustomers(tripId))
                .build();
    }

    @GetMapping("/search-by-customer")
    public ApiResponse<List<String>> searchTripIdsByCustomer(@RequestParam String keyword) {
        return ApiResponse.<List<String>>builder()
                .result(adminTripCustomerService.searchTripIdsByCustomer(keyword))
                .build();
    }
}
