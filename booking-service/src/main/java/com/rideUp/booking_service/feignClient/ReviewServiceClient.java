package com.rideUp.booking_service.feignClient;

import com.rideUp.booking_service.config.FeignClientConfig;
import com.rideUp.booking_service.dto.response.ApiResponse;
import com.rideUp.booking_service.dto.response.BookingReviewResponse;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

@FeignClient(
        name = "review-service",
        path = "/api/review",
        configuration = FeignClientConfig.class
)
public interface ReviewServiceClient {

    /** Đánh giá khách để lại cho một vé; result = null nếu chưa đánh giá */
    @GetMapping("/reviews/booking/{bookingId}")
    ApiResponse<BookingReviewResponse> getReviewByBookingId(@PathVariable("bookingId") String bookingId);
}
