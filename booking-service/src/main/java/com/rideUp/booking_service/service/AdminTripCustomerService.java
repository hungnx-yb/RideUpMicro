package com.rideUp.booking_service.service;

import com.rideUp.booking_service.dto.response.TripCustomerResponse;
import com.rideUp.booking_service.dto.response.UserResponse;
import com.rideUp.booking_service.entity.Booking;
import com.rideUp.booking_service.enums.BookingStatus;
import com.rideUp.booking_service.dto.response.BookingReviewResponse;
import com.rideUp.booking_service.feignClient.IdentityServiceClient;
import com.rideUp.booking_service.feignClient.ReviewServiceClient;
import com.rideUp.booking_service.repository.BookingRepository;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Danh sách khách đã đặt một chuyến cho Web Admin.
 * Chỉ tính lượt đặt còn hiệu lực (chưa hủy / hết hạn / bị từ chối).
 */
@Slf4j
@Service
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class AdminTripCustomerService {

    static final List<BookingStatus> ACTIVE_STATUSES = List.of(
            BookingStatus.PENDING_PAYMENT,
            BookingStatus.WAITING_DRIVER_APPROVAL,
            BookingStatus.CONFIRMED,
            BookingStatus.COMPLETED);

    BookingRepository bookingRepository;
    IdentityServiceClient identityServiceClient;
    ReviewServiceClient reviewServiceClient;

    public List<TripCustomerResponse> getTripCustomers(String tripId) {
        List<Booking> bookings = bookingRepository.findByTripIdAndStatusIn(tripId, ACTIVE_STATUSES).stream()
                .sorted(Comparator.comparing(Booking::getCreatedAt, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();

        // Ưu tiên tên/SĐT hành khách nhập khi đặt; thiếu thì lấy từ tài khoản khách
        Map<String, UserResponse> users = loadUsers(bookings);
        return bookings.stream().map(booking -> {
            UserResponse user = users.get(booking.getCustomerId());
            // Không lọc theo COMPLETED: khách có thể đánh giá khi vé chưa chuyển trạng thái
            BookingReviewResponse review = loadReview(booking.getId());
            return TripCustomerResponse.builder()
                    .bookingId(booking.getId())
                    .bookingCode(booking.getBookingCode())
                    .customerName(firstNonBlank(booking.getPassengerName(), user != null ? user.getFullName() : null))
                    .customerPhone(firstNonBlank(booking.getPassengerPhone(), user != null ? user.getPhoneNumber() : null))
                    .customerEmail(user != null ? user.getEmail() : null)
                    .seatCount(booking.getSeatCount())
                    .paymentMethod(booking.getPaymentMethod() != null ? booking.getPaymentMethod().name() : "CASH")
                    .paymentStatus(booking.getPaymentStatus() != null ? booking.getPaymentStatus().name() : null)
                    .pickupAddressText(booking.getPickupAddressText())
                    .dropoffAddressText(booking.getDropoffAddressText())
                    .note(booking.getNote())
                    .reviewRating(review != null ? review.getRating() : null)
                    .reviewComment(review != null ? review.getComment() : null)
                    .build();
        }).toList();
    }

    /** Lấy đánh giá của vé; lỗi review-service thì bỏ qua để danh sách khách vẫn hiển thị */
    private BookingReviewResponse loadReview(String bookingId) {
        try {
            var res = reviewServiceClient.getReviewByBookingId(bookingId);
            return res != null ? res.getResult() : null;
        } catch (Exception e) {
            log.warn("Không lấy được đánh giá của booking {}: {}", bookingId, e.getMessage());
            return null;
        }
    }

    public List<String> searchTripIdsByCustomer(String keyword) {
        if (isBlank(keyword)) {
            return Collections.emptyList();
        }
        String like = "%" + keyword.trim().toLowerCase() + "%";
        return bookingRepository.findTripIdsByCustomerKeyword(ACTIVE_STATUSES, like);
    }

    private Map<String, UserResponse> loadUsers(List<Booking> bookings) {
        List<String> ids = bookings.stream()
                .map(Booking::getCustomerId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        if (ids.isEmpty()) {
            return Collections.emptyMap();
        }
        try {
            List<UserResponse> list = identityServiceClient.getUsersInfoByIds(ids).getResult();
            return list == null ? Collections.emptyMap()
                    : list.stream().collect(Collectors.toMap(UserResponse::getId, Function.identity(), (a, b) -> a));
        } catch (Exception e) {
            log.warn("Không lấy được thông tin khách cho chuyến: {}", e.getMessage());
            return Collections.emptyMap();
        }
    }

    private static String firstNonBlank(String a, String b) {
        return !isBlank(a) ? a : b;
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
