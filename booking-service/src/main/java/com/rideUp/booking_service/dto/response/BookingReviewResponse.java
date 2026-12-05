package com.rideUp.booking_service.dto.response;

import lombok.*;
import lombok.experimental.FieldDefaults;

import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class BookingReviewResponse {
    String id;
    String bookingId;
    Integer rating;
    String comment;
    LocalDateTime createdAt;
}
