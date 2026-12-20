package com.rideUp.booking_service.dto.response;

import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.FieldDefaults;

/** Khách đã đặt một chuyến (Web Admin xem trong chi tiết chuyến). */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class TripCustomerResponse {
    String bookingId;
    String bookingCode;
    String customerName;
    String customerPhone;
    String customerEmail;
    Integer seatCount;
    String paymentMethod;
    String paymentStatus;
    String pickupAddressText;
    String dropoffAddressText;
    String note;
    Integer reviewRating;
    String reviewComment;
}
