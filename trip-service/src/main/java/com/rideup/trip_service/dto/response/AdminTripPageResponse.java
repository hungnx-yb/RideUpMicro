package com.rideup.trip_service.dto.response;

import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.FieldDefaults;

import java.util.List;
import java.util.Map;

/**
 * Danh sách chuyến cho Web Admin: phân trang + số chuyến theo từng trạng thái
 * (đếm theo cùng bộ lọc, bỏ qua bộ lọc trạng thái) để hiển thị trên các tab.
 */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class AdminTripPageResponse {
    List<TripResponse> items;
    int page;
    int size;
    long totalElements;
    int totalPages;
    Map<String, Long> statusCounts;
}
