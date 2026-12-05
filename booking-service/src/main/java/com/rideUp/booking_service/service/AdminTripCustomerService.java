package com.rideUp.booking_service.service;

import com.rideUp.booking_service.dto.response.TripCustomerResponse;
import com.rideUp.booking_service.dto.response.UserResponse;
import com.rideUp.booking_service.entity.Booking;
import com.rideUp.booking_service.enums.BookingStatus;
import com.rideUp.booking_service.feignClient.IdentityServiceClient;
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

    public List<TripCustomerResponse> getTripCustomers(String tripId) {
        List<Booking> bookings = bookingRepository.findByTripIdAndStatusIn(tripId, ACTIVE_STATUSES).stream()
                .sorted(Comparator.comparing(Booking::getCreatedAt, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();

        // Ưu tiên tên/SĐT hành khách nhập khi đặt; thiếu thì lấy từ tài khoản khách
        Map<String, UserResponse> users = loadUsers(bookings);
        return bookings.stream().map(booking -> {
            UserResponse user = users.get(booking.getCustomerId());
            return TripCustomerResponse.builder()
                    .bookingId(booking.getId())
                    .customerName(firstNonBlank(booking.getPassengerName(), user != null ? user.getFullName() : null))
                    .customerPhone(firstNonBlank(booking.getPassengerPhone(), user != null ? user.getPhoneNumber() : null))
                    .customerEmail(user != null ? user.getEmail() : null)
                    .seatCount(booking.getSeatCount())
                    .build();
        }).toList();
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
