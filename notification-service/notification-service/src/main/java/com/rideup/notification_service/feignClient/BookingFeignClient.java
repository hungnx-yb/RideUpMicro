package com.rideup.notification_service.feignClient;

import com.rideup.notification_service.config.FeignClientConfig;
import com.rideup.notification_service.dto.response.ApiResponse;
import com.rideup.notification_service.dto.response.BookingResponse;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import java.util.Map;

@FeignClient(name = "booking-service",
             path = "/api/booking",
             configuration = FeignClientConfig.class
)
public interface BookingFeignClient {

    @GetMapping("/bookings/{id}")
    ApiResponse<BookingResponse> getBookingById(@PathVariable("id") String bookingId);

    @GetMapping("/system-timeouts")
    ApiResponse<Map<String, Integer>> getPublicTimeouts();
}
