package com.example.demo.client.booking;

import com.example.demo.dto.response.ApiResponse;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

@FeignClient(name = "booking-service", path = "/api/booking")
public interface BookingServiceClient {

    @GetMapping("/bookings/code/{bookingCode}")
    ApiResponse<BookingLookupResponse> getBookingByCode(@PathVariable("bookingCode") String bookingCode);
}
