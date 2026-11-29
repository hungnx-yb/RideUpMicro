package com.example.demo.service;

import com.example.demo.dto.response.admin.PageResult;
import com.example.demo.dto.response.user.UserResponse;
import com.example.demo.entity.User;
import com.example.demo.enums.Role;
import com.example.demo.repository.UserRepository;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.Predicate;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.modelmapper.ModelMapper;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Quản lý khách hàng cho Web Admin: tìm kiếm + lọc + phân trang các tài khoản có role CUSTOMER.
 */
@Service
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class AdminCustomerService {

    static final int MAX_PAGE_SIZE = 100;

    UserRepository userRepository;
    ModelMapper modelMapper;

    /**
     * @param keyword  tìm theo họ tên, email, số điện thoại
     * @param verified ALL | VERIFIED (đã xác thực email) | UNVERIFIED
     * @param sort     NEWEST | OLDEST | NAME_ASC
     * @param fromDate lọc ngày tạo tài khoản từ ngày này (bao gồm)
     * @param toDate   lọc ngày tạo tài khoản đến hết ngày này (bao gồm)
     */
    public PageResult<UserResponse> searchCustomers(String keyword, String verified, String sort,
                                                    LocalDate fromDate, LocalDate toDate, int page, int size) {
        Specification<User> spec = buildSpec(keyword, verified, fromDate, toDate);
        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        Page<User> result = userRepository.findAll(spec, PageRequest.of(Math.max(page, 0), safeSize, toSort(sort)));

        List<UserResponse> items = result.getContent().stream()
                .map(user -> modelMapper.map(user, UserResponse.class))
                .toList();

        return PageResult.<UserResponse>builder()
                .items(items)
                .page(result.getNumber())
                .size(result.getSize())
                .totalElements(result.getTotalElements())
                .totalPages(result.getTotalPages())
                .build();
    }

    private static Specification<User> buildSpec(String keyword, String verified,
                                                 LocalDate fromDate, LocalDate toDate) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            Join<User, Role> roles = root.join("roles");
            predicates.add(cb.equal(roles, Role.CUSTOMER));
            query.distinct(true);

            if (keyword != null && !keyword.isBlank()) {
                String like = "%" + keyword.trim().toLowerCase() + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(cb.coalesce(root.get("fullName"), "")), like),
                        cb.like(cb.lower(cb.coalesce(root.get("email"), "")), like),
                        cb.like(cb.coalesce(root.get("phoneNumber"), ""), like)
                ));
            }
            if ("VERIFIED".equalsIgnoreCase(verified)) {
                predicates.add(cb.isTrue(root.get("verified")));
            } else if ("UNVERIFIED".equalsIgnoreCase(verified)) {
                predicates.add(cb.or(cb.isNull(root.get("verified")), cb.isFalse(root.get("verified"))));
            }
            if (fromDate != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.<LocalDateTime>get("createdAt"), fromDate.atStartOfDay()));
            }
            if (toDate != null) {
                predicates.add(cb.lessThan(root.<LocalDateTime>get("createdAt"), toDate.plusDays(1).atStartOfDay()));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    private static Sort toSort(String sort) {
        if ("OLDEST".equalsIgnoreCase(sort)) {
            return Sort.by(Sort.Direction.ASC, "createdAt").and(Sort.by("id"));
        }
        if ("NAME_ASC".equalsIgnoreCase(sort)) {
            return Sort.by(Sort.Direction.ASC, "fullName").and(Sort.by("id"));
        }
        return Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by("id"));
    }
}
