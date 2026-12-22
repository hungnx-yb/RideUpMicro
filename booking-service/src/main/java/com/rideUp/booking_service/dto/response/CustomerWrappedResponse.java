package com.rideUp.booking_service.dto.response;

import lombok.*;
import lombok.experimental.FieldDefaults;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class CustomerWrappedResponse {
    int year;
    String customerId;
    String customerName;
    String customerAvatar;

    // Tổng quan hành trình (100% từ DB booking thật)
    int totalBookings;
    int completedTrips;
    int cancelledTrips;
    int totalSeatsBooked;
    int uniqueRoutesCount;
    int uniqueDriversCount;

    // Chi phí & Tác động xanh
    BigDecimal totalSpent;
    BigDecimal estimatedSaved;
    BigDecimal highestSingleTripAmount;
    double co2SavedKg;

    // Tuyến đường ruột
    RouteStat topRoute;
    List<RouteStat> topRoutes;

    // Nhịp di chuyển theo tháng (12 phần tử: T1 -> T12)
    List<Integer> monthlyTrips;
    int busiestMonth;
    int busiestMonthTrips;
    String peakTimeSlot;
    String peakTimeSlotLabel;
    String favoriteDayOfWeek;
    LocalDateTime firstTripDate;
    LocalDateTime latestTripDate;

    // Phương thức thanh toán
    int cashBookingsCount;
    int onlineBookingsCount;

    // Tương tác đánh giá (best-effort từ review-service)
    int reviewsGivenCount;
    int fiveStarCount;
    double averageRatingGiven;

    // Tài xế đồng hành nhiều nhất (best-effort từ trip-service + identity-service)
    String favoriteDriverId;
    String favoriteDriverName;
    String favoriteDriverAvatar;
    int favoriteDriverTripCount;

    // Danh hiệu & lời nhắn cá nhân hóa
    String badgeTitle;
    String badgeSubtitle;
    String badgeEmoji;
    String personalMessage;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    @FieldDefaults(level = AccessLevel.PRIVATE)
    public static class RouteStat {
        String pickup;
        String dropoff;
        String label;
        int tripCount;
        BigDecimal totalSpent;
    }
}
