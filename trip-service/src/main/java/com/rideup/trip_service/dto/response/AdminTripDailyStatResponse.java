package com.rideup.trip_service.dto.response;

import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.FieldDefaults;

import java.time.LocalDate;

/**
 * Số chuyến của một ngày khởi hành, theo trạng thái (chuyến FULL tính vào "chưa khởi hành").
 */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class AdminTripDailyStatResponse {
    LocalDate date;
    long open;
    long started;
    long completed;
    long canceled;
}
