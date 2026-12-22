package com.rideUp.booking_service.service;

import com.rideUp.booking_service.dto.response.ApiResponse;
import com.rideUp.booking_service.dto.response.BookingReviewResponse;
import com.rideUp.booking_service.dto.response.CustomerWrappedResponse;
import com.rideUp.booking_service.dto.response.CustomerWrappedResponse.RouteStat;
import com.rideUp.booking_service.dto.response.TripResponse;
import com.rideUp.booking_service.dto.response.UserResponse;
import com.rideUp.booking_service.entity.Booking;
import com.rideUp.booking_service.enums.BookingStatus;
import com.rideUp.booking_service.enums.PaymentMethod;
import com.rideUp.booking_service.exception.AppException;
import com.rideUp.booking_service.exception.ErrorCode;
import com.rideUp.booking_service.feignClient.IdentityServiceClient;
import com.rideUp.booking_service.feignClient.ReviewServiceClient;
import com.rideUp.booking_service.feignClient.TripServiceClient;
import com.rideUp.booking_service.repository.BookingRepository;
import com.rideUp.booking_service.utils.SecurityUtils;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
@Slf4j
public class CustomerWrappedService {

    static final int MAX_TRIP_LOOKUPS = 15;
    static final int MAX_REVIEW_LOOKUPS = 20;
    // Hệ số ước tính CO2 tiết kiệm khi đi xe ghép thay vì xe riêng (kg / ghế-chuyến liên tỉnh trung bình)
    static final double CO2_KG_PER_SHARED_SEAT = 4.2;
    // Ước tính xe ghép rẻ hơn đi riêng ~35% -> tiền tiết kiệm ~ totalSpent * (0.35 / 0.65)
    static final BigDecimal SAVINGS_MULTIPLIER = new BigDecimal("0.5385");

    BookingRepository bookingRepository;
    TripServiceClient tripServiceClient;
    IdentityServiceClient identityServiceClient;
    ReviewServiceClient reviewServiceClient;

    public CustomerWrappedResponse getCustomerWrapped(Integer requestedYear) {
        String customerId = SecurityUtils.getCurrentUserId();
        if (customerId == null || customerId.isBlank() || "anonymous".equalsIgnoreCase(customerId)) {
            throw new AppException(ErrorCode.UNAUTHENTICATED);
        }

        int year = (requestedYear != null && requestedYear >= 2020 && requestedYear <= 2100)
                ? requestedYear
                : LocalDateTime.now().getYear();

        List<Booking> allCustomerBookings = bookingRepository.findByCustomerIdOrderByCreatedAtDesc(customerId);

        List<Booking> yearBookings = allCustomerBookings.stream()
                .filter(b -> getReferenceTime(b) != null && getReferenceTime(b).getYear() == year)
                .toList();

        List<Booking> completed = yearBookings.stream()
                .filter(b -> b.getStatus() == BookingStatus.COMPLETED)
                .toList();

        int cancelledTrips = (int) yearBookings.stream()
                .filter(b -> b.getStatus() == BookingStatus.CANCELLED_USER)
                .count();

        int totalSeats = completed.stream()
                .mapToInt(b -> b.getSeatCount() != null ? b.getSeatCount() : 1)
                .sum();

        BigDecimal totalSpent = completed.stream()
                .map(b -> b.getTotalAmount() != null ? b.getTotalAmount() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal estimatedSaved = totalSpent.multiply(SAVINGS_MULTIPLIER)
                .setScale(0, RoundingMode.HALF_UP);

        BigDecimal highestSingleTripAmount = completed.stream()
                .map(b -> b.getTotalAmount() != null ? b.getTotalAmount() : BigDecimal.ZERO)
                .max(BigDecimal::compareTo)
                .orElse(BigDecimal.ZERO);

        double co2SavedKg = Math.round(totalSeats * CO2_KG_PER_SHARED_SEAT * 10.0) / 10.0;

        // Gom tuyến đường từ địa chỉ đón -> trả
        Map<String, List<Booking>> routeGroups = new LinkedHashMap<>();
        for (Booking b : completed) {
            String pickup = shortenLocation(b.getPickupAddressText(), "Điểm đón");
            String dropoff = shortenLocation(b.getDropoffAddressText(), "Điểm trả");
            if (normalizeKey(pickup).equals(normalizeKey(dropoff))) {
                pickup = shortenLocationWithArea(b.getPickupAddressText(), pickup);
                dropoff = shortenLocationWithArea(b.getDropoffAddressText(), dropoff);
            }
            String key = normalizeKey(pickup) + "->" + normalizeKey(dropoff);
            routeGroups.computeIfAbsent(key, k -> new ArrayList<>()).add(b);
        }

        List<RouteStat> topRoutes = routeGroups.values().stream()
                .map(list -> {
                    Booking sample = list.get(0);
                    String pickup = shortenLocation(sample.getPickupAddressText(), "Điểm đón");
                    String dropoff = shortenLocation(sample.getDropoffAddressText(), "Điểm trả");
                    if (normalizeKey(pickup).equals(normalizeKey(dropoff))) {
                        pickup = shortenLocationWithArea(sample.getPickupAddressText(), pickup);
                        dropoff = shortenLocationWithArea(sample.getDropoffAddressText(), dropoff);
                    }
                    BigDecimal spent = list.stream()
                            .map(x -> x.getTotalAmount() != null ? x.getTotalAmount() : BigDecimal.ZERO)
                            .reduce(BigDecimal.ZERO, BigDecimal::add);
                    return RouteStat.builder()
                            .pickup(pickup)
                            .dropoff(dropoff)
                            .label(pickup + " → " + dropoff)
                            .tripCount(list.size())
                            .totalSpent(spent)
                            .build();
                })
                .sorted(Comparator.comparingInt(RouteStat::getTripCount).reversed()
                        .thenComparing(RouteStat::getTotalSpent, Comparator.reverseOrder()))
                .limit(3)
                .toList();

        RouteStat topRoute = topRoutes.isEmpty() ? null : topRoutes.get(0);

        // Thống kê theo tháng (T1..T12)
        int[] monthly = new int[12];
        Map<String, Integer> slotCounts = new LinkedHashMap<>();
        Map<DayOfWeek, Integer> dayCounts = new EnumMap<>(DayOfWeek.class);
        LocalDateTime firstTripDate = null;
        LocalDateTime latestTripDate = null;

        int cashCount = 0;
        int onlineCount = 0;

        for (Booking b : completed) {
            LocalDateTime ref = getReferenceTime(b);
            if (ref != null) {
                monthly[ref.getMonthValue() - 1]++;
                String slot = toTimeSlot(ref.getHour());
                slotCounts.merge(slot, 1, Integer::sum);
                dayCounts.merge(ref.getDayOfWeek(), 1, Integer::sum);
                if (firstTripDate == null || ref.isBefore(firstTripDate)) firstTripDate = ref;
                if (latestTripDate == null || ref.isAfter(latestTripDate)) latestTripDate = ref;
            }
            if (b.getPaymentMethod() == PaymentMethod.CASH) {
                cashCount++;
            } else if (b.getPaymentMethod() != null) {
                onlineCount++;
            }
        }

        // Nếu chưa có chuyến completed, dùng all yearBookings để vẫn tính đúng tháng/khung giờ hay đặt
        if (completed.isEmpty() && !yearBookings.isEmpty()) {
            for (Booking b : yearBookings) {
                if (b.getPaymentMethod() == PaymentMethod.CASH) cashCount++;
                else if (b.getPaymentMethod() != null) onlineCount++;
            }
        }

        int busiestMonth = 1;
        int busiestMonthTrips = 0;
        for (int i = 0; i < 12; i++) {
            if (monthly[i] > busiestMonthTrips) {
                busiestMonthTrips = monthly[i];
                busiestMonth = i + 1;
            }
        }

        String peakTimeSlot = slotCounts.entrySet().stream()
                .max(Map.Entry.comparingByValue())
                .map(Map.Entry::getKey)
                .orElse("MORNING");

        String favoriteDay = dayCounts.entrySet().stream()
                .max(Map.Entry.comparingByValue())
                .map(e -> toVietnameseDay(e.getKey()))
                .orElse(null);

        // Best-effort: thông tin khách hàng
        String customerName = completed.stream()
                .map(Booking::getPassengerName)
                .filter(n -> n != null && !n.isBlank())
                .findFirst()
                .orElse("Bạn");
        String customerAvatar = null;

        // Best-effort: gọi trip-service để tìm tài xế đi cùng nhiều nhất
        Map<String, Integer> driverCounts = new HashMap<>();
        List<String> uniqueTripIds = completed.stream()
                .map(Booking::getTripId)
                .filter(id -> id != null && !id.isBlank())
                .distinct()
                .limit(MAX_TRIP_LOOKUPS)
                .toList();

        for (String tripId : uniqueTripIds) {
            try {
                ApiResponse<TripResponse> tripRes = tripServiceClient.getTripById(tripId);
                if (tripRes != null && tripRes.getResult() != null && tripRes.getResult().getDriverId() != null) {
                    String driverId = tripRes.getResult().getDriverId();
                    long freq = completed.stream().filter(b -> tripId.equals(b.getTripId())).count();
                    driverCounts.merge(driverId, (int) Math.max(1, freq), Integer::sum);
                }
            } catch (Exception e) {
                log.debug("Wrapped: skip trip lookup tripId={} reason={}", tripId, e.getMessage());
            }
        }

        String favoriteDriverId = null;
        int favoriteDriverTripCount = 0;
        for (Map.Entry<String, Integer> entry : driverCounts.entrySet()) {
            if (entry.getValue() > favoriteDriverTripCount) {
                favoriteDriverId = entry.getKey();
                favoriteDriverTripCount = entry.getValue();
            }
        }

        String favoriteDriverName = null;
        String favoriteDriverAvatar = null;

        // Lấy tên/avatar user + favoriteDriver qua identity-service (1 batch call)
        List<String> userIdsToFetch = new ArrayList<>();
        userIdsToFetch.add(customerId);
        if (favoriteDriverId != null) {
            userIdsToFetch.add(favoriteDriverId);
        }
        try {
            ApiResponse<List<UserResponse>> usersRes = identityServiceClient.getUsersInfoByIds(userIdsToFetch);
            if (usersRes != null && usersRes.getResult() != null) {
                for (UserResponse u : usersRes.getResult()) {
                    if (customerId.equals(u.getId())) {
                        if (u.getFullName() != null && !u.getFullName().isBlank()) {
                            customerName = u.getFullName();
                        }
                        customerAvatar = u.getAvatarUrl();
                    } else if (favoriteDriverId != null && favoriteDriverId.equals(u.getId())) {
                        favoriteDriverName = u.getFullName();
                        favoriteDriverAvatar = u.getAvatarUrl();
                    }
                }
            }
        } catch (Exception e) {
            log.debug("Wrapped: skip identity batch lookup reason={}", e.getMessage());
        }

        // Best-effort: thống kê đánh giá từ review-service
        int reviewsGivenCount = 0;
        int fiveStarCount = 0;
        int ratingSum = 0;
        List<Booking> reviewCandidates = completed.stream().limit(MAX_REVIEW_LOOKUPS).toList();
        for (Booking b : reviewCandidates) {
            try {
                ApiResponse<BookingReviewResponse> revRes = reviewServiceClient.getReviewByBookingId(b.getId());
                if (revRes != null && revRes.getResult() != null && revRes.getResult().getRating() != null) {
                    int rating = revRes.getResult().getRating();
                    reviewsGivenCount++;
                    ratingSum += rating;
                    if (rating == 5) fiveStarCount++;
                }
            } catch (Exception e) {
                log.debug("Wrapped: skip review lookup bookingId={} reason={}", b.getId(), e.getMessage());
            }
        }
        double averageRatingGiven = reviewsGivenCount > 0
                ? Math.round((ratingSum * 10.0) / reviewsGivenCount) / 10.0
                : 0.0;

        // Danh hiệu cá nhân hóa dựa trên dữ liệu thật
        String[] badge = resolveBadge(completed.size(), topRoute, peakTimeSlot, fiveStarCount, yearBookings.size());
        String personalMessage = buildPersonalMessage(year, customerName, completed.size(), topRoute, estimatedSaved, badge[0]);

        List<Integer> monthlyList = Arrays.stream(monthly).boxed().collect(Collectors.toList());

        return CustomerWrappedResponse.builder()
                .year(year)
                .customerId(customerId)
                .customerName(customerName)
                .customerAvatar(customerAvatar)
                .totalBookings(yearBookings.size())
                .completedTrips(completed.size())
                .cancelledTrips(cancelledTrips)
                .totalSeatsBooked(totalSeats)
                .uniqueRoutesCount(routeGroups.size())
                .uniqueDriversCount(driverCounts.size())
                .totalSpent(totalSpent)
                .estimatedSaved(estimatedSaved)
                .highestSingleTripAmount(highestSingleTripAmount)
                .co2SavedKg(co2SavedKg)
                .topRoute(topRoute)
                .topRoutes(topRoutes)
                .monthlyTrips(monthlyList)
                .busiestMonth(busiestMonth)
                .busiestMonthTrips(busiestMonthTrips)
                .peakTimeSlot(peakTimeSlot)
                .peakTimeSlotLabel(toTimeSlotLabel(peakTimeSlot))
                .favoriteDayOfWeek(favoriteDay)
                .firstTripDate(firstTripDate)
                .latestTripDate(latestTripDate)
                .cashBookingsCount(cashCount)
                .onlineBookingsCount(onlineCount)
                .reviewsGivenCount(reviewsGivenCount)
                .fiveStarCount(fiveStarCount)
                .averageRatingGiven(averageRatingGiven)
                .favoriteDriverId(favoriteDriverId)
                .favoriteDriverName(favoriteDriverName)
                .favoriteDriverAvatar(favoriteDriverAvatar)
                .favoriteDriverTripCount(favoriteDriverTripCount)
                .badgeTitle(badge[0])
                .badgeSubtitle(badge[1])
                .badgeEmoji(badge[2])
                .personalMessage(personalMessage)
                .build();
    }

    private LocalDateTime getReferenceTime(Booking b) {
        if (b.getCompletedAt() != null) return b.getCompletedAt();
        if (b.getCreatedAt() != null) return b.getCreatedAt();
        return b.getUpdatedAt();
    }

    private List<String> extractAddressParts(String raw) {
        if (raw == null || raw.isBlank()) return List.of();
        List<String> result = new ArrayList<>();
        for (String part : raw.split(",")) {
            String p = part.trim();
            if (p.isEmpty()) continue;
            if (p.equalsIgnoreCase("Việt Nam") || p.equalsIgnoreCase("Vietnam")) continue;
            if (p.matches("\\d{4,6}")) continue; // bỏ mã bưu chính
            result.add(p);
        }
        return result;
    }

    private String stripAdminPrefix(String name) {
        if (name == null) return "";
        String trimmed = name.trim();
        String lower = trimmed.toLowerCase(Locale.ROOT);
        if (lower.startsWith("thành phố ")) return trimmed.substring(10).trim();
        if (lower.startsWith("tp. ")) return trimmed.substring(4).trim();
        if (lower.startsWith("tp ")) return trimmed.substring(3).trim();
        if (lower.startsWith("tỉnh ")) return trimmed.substring(5).trim();
        return trimmed;
    }

    private String shortenLocation(String raw, String fallback) {
        List<String> parts = extractAddressParts(raw);
        if (parts.isEmpty()) return fallback;
        String province = stripAdminPrefix(parts.get(parts.size() - 1));
        if (province.isEmpty()) return fallback;
        return province.length() > 28 ? province.substring(0, 28) + "…" : province;
    }

    private String shortenLocationWithArea(String raw, String fallback) {
        List<String> parts = extractAddressParts(raw);
        if (parts.size() >= 2) {
            String area = parts.get(parts.size() - 2);
            String province = stripAdminPrefix(parts.get(parts.size() - 1));
            String combined = area + ", " + province;
            return combined.length() > 34 ? area : combined;
        }
        return fallback;
    }

    private String normalizeKey(String s) {
        return s == null ? "" : s.trim().toLowerCase(Locale.ROOT);
    }

    private String toTimeSlot(int hour) {
        if (hour >= 5 && hour < 11) return "MORNING";
        if (hour >= 11 && hour < 14) return "NOON";
        if (hour >= 14 && hour < 18) return "AFTERNOON";
        if (hour >= 18 && hour < 22) return "EVENING";
        return "NIGHT";
    }

    private String toTimeSlotLabel(String slot) {
        return switch (slot) {
            case "MORNING" -> "Sáng sớm (5h – 11h)";
            case "NOON" -> "Buổi trưa (11h – 14h)";
            case "AFTERNOON" -> "Buổi chiều (14h – 18h)";
            case "EVENING" -> "Buổi tối (18h – 22h)";
            default -> "Cú đêm (22h – 5h)";
        };
    }

    private String toVietnameseDay(DayOfWeek dow) {
        return switch (dow) {
            case MONDAY -> "Thứ Hai";
            case TUESDAY -> "Thứ Ba";
            case WEDNESDAY -> "Thứ Tư";
            case THURSDAY -> "Thứ Năm";
            case FRIDAY -> "Thứ Sáu";
            case SATURDAY -> "Thứ Bảy";
            case SUNDAY -> "Chủ Nhật";
        };
    }

    private String[] resolveBadge(int completedTrips, RouteStat topRoute, String peakSlot, int fiveStarCount, int totalBookings) {
        if (completedTrips == 0) {
            if (totalBookings > 0) {
                return new String[]{
                        "Người Khởi Hành Mới",
                        "Bạn đã đặt chuyến đầu tiên cùng VinFlash — năm tới sẽ bùng nổ hơn nữa!",
                        "🚀"
                };
            }
            return new String[]{
                    "Hành Khách Tiềm Năng",
                    "Chuyến xe ghép đầu tiên của bạn đang chờ lăn bánh trên VinFlash!",
                    "✨"
            };
        }
        if (completedTrips >= 15) {
            return new String[]{
                    "Thổ Địa Xe Ghép",
                    "Mọi cung đường liên tỉnh đều quen thuộc dưới bánh xe của bạn.",
                    "👑"
            };
        }
        if (topRoute != null && topRoute.getTripCount() >= 4) {
            return new String[]{
                    "Chiến Thần Tuyến Quen",
                    "Gần như có hộ khẩu thứ 2 trên tuyến " + topRoute.getLabel() + ".",
                    "🛣️"
            };
        }
        if ("NIGHT".equals(peakSlot)) {
            return new String[]{
                    "Cú Đêm Liên Tỉnh",
                    "Thành phố lên đèn là lúc bạn bắt đầu những chuyến đi chớp nhoáng.",
                    "🌙"
            };
        }
        if (fiveStarCount >= 3) {
            return new String[]{
                    "Đại Sứ 5 Sao",
                    "Bạn luôn hào phóng năng lượng tích cực cho các bác tài.",
                    "⭐"
            };
        }
        if (completedTrips >= 5) {
            return new String[]{
                    "Bậc Thầy Săn Ghế",
                    "Đi ghép thông minh, tiết kiệm tối đa và thân thiện môi trường.",
                    "⚡"
            };
        }
        return new String[]{
                "Khách Hàng Chớp Nhoáng",
                "Gọn gàng, đúng giờ và luôn chọn cách di chuyển xanh cùng VinFlash.",
                "💚"
        };
    }

    private String buildPersonalMessage(int year, String name, int completedTrips, RouteStat topRoute, BigDecimal saved, String badge) {
        String shortName = (name == null || name.isBlank()) ? "bạn" : name;
        if (completedTrips == 0) {
            return "Năm " + year + " mới chỉ là màn khởi động thôi, " + shortName + "! Hẹn gặp bạn trên những cung đường xe ghép đầy ắp niềm vui sắp tới.";
        }
        StringBuilder sb = new StringBuilder();
        sb.append("Cảm ơn ").append(shortName).append(" đã cùng VinFlash hoàn thành ")
                .append(completedTrips).append(" chuyến đi trong năm ").append(year).append(". ");
        if (topRoute != null && topRoute.getTripCount() >= 2) {
            sb.append("Tuyến ").append(topRoute.getLabel()).append(" đúng là 'chân ái' của bạn với ")
                    .append(topRoute.getTripCount()).append(" lần lăn bánh! ");
        }
        if (saved != null && saved.compareTo(BigDecimal.ZERO) > 0) {
            sb.append("Ước tính bạn đã tiết kiệm được ").append(String.format("%,d đ", saved.longValue()))
                    .append(" nhờ đi xe ghép — chuẩn danh hiệu ").append(badge).append("!");
        }
        return sb.toString();
    }
}
