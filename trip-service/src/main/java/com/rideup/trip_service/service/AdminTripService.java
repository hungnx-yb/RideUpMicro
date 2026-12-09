package com.rideup.trip_service.service;

import com.rideup.trip_service.dto.response.AdminTripDailyStatResponse;
import com.rideup.trip_service.dto.response.AdminTripPageResponse;
import com.rideup.trip_service.dto.response.DriverResponse;
import com.rideup.trip_service.dto.response.TripResponse;
import com.rideup.trip_service.entity.Trip;
import com.rideup.trip_service.enums.TripStatus;
import com.rideup.trip_service.feignClient.IdentityServiceClient;
import com.rideup.trip_service.repository.TripRepository;
import com.rideup.trip_service.entity.TripStop;
import com.rideup.trip_service.enums.StopType;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.modelmapper.ModelMapper;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Quản lý chuyến xe cho Web Admin: tìm kiếm + lọc + phân trang toàn bộ chuyến.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class AdminTripService {

    static final int MAX_PAGE_SIZE = 100;

    TripRepository tripRepository;
    IdentityServiceClient identityServiceClient;
    ModelMapper modelMapper;

    /**
     * @param keyword  tìm theo mã chuyến, địa chỉ đi / đến
     * @param driverId lọc chuyến của một tài xế (userId)
     * @param status   ALL | OPEN | STARTED | COMPLETED | CANCELED
     * @param fromDate lọc giờ khởi hành từ ngày này (bao gồm)
     * @param toDate   lọc giờ khởi hành đến hết ngày này (bao gồm)
     */
    public AdminTripPageResponse searchTrips(String keyword, String status, String startProvinceId,
                                             String startWardId, String endProvinceId, String endWardId,
                                             String driverId, String tripIds, LocalDate fromDate, LocalDate toDate, int page, int size) {
        Specification<Trip> baseSpec = buildSpec(keyword, startProvinceId, startWardId, endProvinceId, endWardId,
                driverId, tripIds, fromDate, toDate);
        TripStatus tripStatus = parseStatus(status);
        Specification<Trip> spec = tripStatus == null ? baseSpec : baseSpec.and(hasStatus(tripStatus));

        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        Sort sort = Sort.by(Sort.Direction.DESC, "departureTime").and(Sort.by(Sort.Direction.ASC, "id"));
        Page<Trip> result = tripRepository.findAll(spec, PageRequest.of(Math.max(page, 0), safeSize, sort));

        // Số chuyến theo từng trạng thái (trừ FULL), cùng bộ lọc để hiện trên tab
        Map<String, Long> statusCounts = new LinkedHashMap<>();
        long total = 0;
        for (TripStatus value : TripStatus.values()) {
            if (value == TripStatus.FULL) {
                continue;
            }
            long count = tripRepository.count(baseSpec.and(hasStatus(value)));
            statusCounts.put(value.name(), count);
            total += count;
        }
        statusCounts.put("ALL", total);

        return AdminTripPageResponse.builder()
                .items(toResponses(result.getContent()))
                .page(result.getNumber())
                .size(result.getSize())
                .totalElements(result.getTotalElements())
                .totalPages(result.getTotalPages())
                .statusCounts(statusCounts)
                .build();
    }

    /** Số ngày tối đa của một lần thống kê, tránh truy vấn quá rộng */
    static final int MAX_STAT_DAYS = 366;

    /**
     * Thống kê số chuyến theo từng ngày khởi hành trong [fromDate, toDate] (bao gồm 2 đầu), mỗi ngày tách theo trạng thái.
     * Ngày không có chuyến vẫn trả về với số 0 để biểu đồ liền mạch.
     */
    public List<AdminTripDailyStatResponse> dailyStats(LocalDate fromDate, LocalDate toDate) {
        LocalDate to = toDate != null ? toDate : LocalDate.now();
        LocalDate from = fromDate != null ? fromDate : to.minusDays(29);
        if (from.isAfter(to)) {
            LocalDate tmp = from;
            from = to;
            to = tmp;
        }
        if (from.plusDays(MAX_STAT_DAYS - 1L).isBefore(to)) {
            from = to.minusDays(MAX_STAT_DAYS - 1L);
        }

        Map<LocalDate, AdminTripDailyStatResponse> byDay = new LinkedHashMap<>();
        for (LocalDate day = from; !day.isAfter(to); day = day.plusDays(1)) {
            byDay.put(day, AdminTripDailyStatResponse.builder().date(day).build());
        }

        List<Object[]> rows = tripRepository.countByDepartureDayAndStatus(from.atStartOfDay(), to.plusDays(1).atStartOfDay());
        for (Object[] row : rows) {
            AdminTripDailyStatResponse stat = byDay.get(toLocalDate(row[0]));
            if (stat == null || row[1] == null) {
                continue;
            }
            long count = ((Number) row[2]).longValue();
            switch (String.valueOf(row[1])) {
                case "OPEN", "FULL" -> stat.setOpen(stat.getOpen() + count);
                case "STARTED" -> stat.setStarted(stat.getStarted() + count);
                case "COMPLETED" -> stat.setCompleted(stat.getCompleted() + count);
                case "CANCELED" -> stat.setCanceled(stat.getCanceled() + count);
                default -> log.warn("Bỏ qua trạng thái chuyến không xác định khi thống kê: {}", row[1]);
            }
        }
        return new ArrayList<>(byDay.values());
    }

    private static LocalDate toLocalDate(Object value) {
        if (value instanceof java.sql.Date sqlDate) {
            return sqlDate.toLocalDate();
        }
        if (value instanceof LocalDate localDate) {
            return localDate;
        }
        return value == null ? null : LocalDate.parse(value.toString().substring(0, 10));
    }

    static Specification<Trip> buildSpec(String keyword, String startProvinceId, String startWardId,
                                         String endProvinceId, String endWardId, String driverId, String tripIds,
                                         LocalDate fromDate, LocalDate toDate) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.notEqual(root.get("status"), TripStatus.FULL));

            if (keyword != null && !keyword.isBlank()) {
                String like = "%" + keyword.trim().toLowerCase() + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("id")), like),
                        cb.like(cb.lower(cb.coalesce(root.get("startAddressText"), "")), like),
                        cb.like(cb.lower(cb.coalesce(root.get("endAddressText"), "")), like)
                ));
            }
            if (driverId != null && !driverId.isBlank()) {
                // Hỗ trợ nhiều tài xế, ngăn cách bằng dấu phẩy
                List<String> ids = java.util.Arrays.stream(driverId.split(","))
                        .map(String::trim).filter(s -> !s.isEmpty()).toList();
                predicates.add(root.get("driverId").in(ids));
            }
            if (tripIds != null && !tripIds.isBlank()) {
                // Hỗ trợ lọc theo danh sách mã chuyến (VD: chuyến có khách hàng khớp tên/SĐT)
                List<String> ids = java.util.Arrays.stream(tripIds.split(","))
                        .map(String::trim).filter(s -> !s.isEmpty()).toList();
                predicates.add(root.get("id").in(ids));
            }
            if (startProvinceId != null && !startProvinceId.isBlank()) {
                predicates.add(cb.equal(root.get("startProvinceId"), startProvinceId));
            }
            if (endProvinceId != null && !endProvinceId.isBlank()) {
                predicates.add(cb.equal(root.get("endProvinceId"), endProvinceId));
            }
            // Xã/phường: chuyến có điểm đón (đi) / điểm trả (đến) thuộc xã/phường đó — cùng quy tắc trang tìm chuyến của khách
            if (startWardId != null && !startWardId.isBlank()) {
                predicates.add(hasStopInWard(root, query, cb, StopType.PICKUP, startWardId));
            }
            if (endWardId != null && !endWardId.isBlank()) {
                predicates.add(hasStopInWard(root, query, cb, StopType.DROPOFF, endWardId));
            }
            // Giờ khởi hành trong [fromDate 00:00, toDate + 1 ngày 00:00)
            if (fromDate != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.<LocalDateTime>get("departureTime"), fromDate.atStartOfDay()));
            }
            if (toDate != null) {
                predicates.add(cb.lessThan(root.<LocalDateTime>get("departureTime"), toDate.plusDays(1).atStartOfDay()));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    private static Predicate hasStopInWard(Root<Trip> root, CriteriaQuery<?> query, CriteriaBuilder cb,
                                           StopType stopType, String wardId) {
        Subquery<String> sub = query.subquery(String.class);
        Root<TripStop> stop = sub.from(TripStop.class);
        sub.select(stop.get("id")).where(
                cb.equal(stop.get("trip"), root),
                cb.equal(stop.get("stopType"), stopType),
                cb.equal(stop.get("wardId"), wardId));
        return cb.exists(sub);
    }

    private static Specification<Trip> hasStatus(TripStatus status) {
        return (root, query, cb) -> cb.equal(root.get("status"), status);
    }

    // Gắn thông tin tài xế / xe từ identity-service; lỗi gọi sang thì vẫn trả danh sách chuyến
    private List<TripResponse> toResponses(List<Trip> trips) {
        List<String> driverIds = trips.stream().map(Trip::getDriverId).filter(Objects::nonNull).distinct().toList();
        Map<String, DriverResponse> drivers = Collections.emptyMap();
        if (!driverIds.isEmpty()) {
            try {
                List<DriverResponse> list = identityServiceClient.getDriverDetail(driverIds).getResult();
                if (list != null) {
                    drivers = list.stream().collect(Collectors.toMap(
                            DriverResponse::getUserId, Function.identity(), (a, b) -> a));
                }
            } catch (Exception e) {
                log.warn("Không lấy được thông tin tài xế cho danh sách chuyến admin: {}", e.getMessage());
            }
        }

        Map<String, DriverResponse> driverMap = drivers;
        return trips.stream().map(trip -> {
            TripResponse response = modelMapper.map(trip, TripResponse.class);
            DriverResponse driver = driverMap.get(trip.getDriverId());
            if (driver != null) {
                response.setDriverName(driver.getFullName());
                response.setDriverPhone(driver.getPhoneNumber());
                response.setDriverEmail(driver.getEmail());
                response.setAvatarUrl(driver.getAvatarUrl());
                response.setDriverRating(driver.getDriverRating());
                response.setVehicleImage(driver.getVehicleImage());
                response.setVehicleBrand(driver.getVehicleBrand());
                response.setVehicleModel(driver.getVehicleModel());
                response.setPlateNumber(driver.getPlateNumber());
            }
            return response;
        }).toList();
    }

    private static TripStatus parseStatus(String status) {
        if (status == null || status.isBlank() || "ALL".equalsIgnoreCase(status.trim())) {
            return null;
        }
        try {
            return TripStatus.valueOf(status.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
