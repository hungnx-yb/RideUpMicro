package com.rideUp.booking_service.controller;

import com.rideUp.booking_service.dto.response.ApiResponse;
import com.rideUp.booking_service.service.SystemTimeoutConfigService;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * Endpoint đọc các tham số timeout vận hành (SLA) hiện hành cho app khách hàng / tài xế.
 */
@RestController
@RequestMapping("/system-timeouts")
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class SystemTimeoutConfigController {

    SystemTimeoutConfigService timeoutConfigService;

    @GetMapping
    public ApiResponse<Map<String, Integer>> getPublicTimeouts() {
        return ApiResponse.<Map<String, Integer>>builder()
                .result(timeoutConfigService.getMinutesMap())
                .build();
    }
}
