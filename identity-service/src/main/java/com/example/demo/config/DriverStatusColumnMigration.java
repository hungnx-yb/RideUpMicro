package com.example.demo.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Hibernate (ddl-auto: update) tạo cột driver_profile.status dạng ENUM của MySQL và không tự thêm giá trị mới.
 * Khi enum DriverStatus có thêm giá trị (vd: SUSPENDED) thì đổi cột sang VARCHAR để lưu được.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class DriverStatusColumnMigration implements ApplicationRunner {

    private final JdbcTemplate jdbcTemplate;

    @Override
    public void run(ApplicationArguments args) {
        try {
            List<String> types = jdbcTemplate.queryForList(
                    "SELECT DATA_TYPE FROM information_schema.COLUMNS "
                            + "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'driver_profile' AND COLUMN_NAME = 'status'",
                    String.class);
            if (!types.isEmpty() && "enum".equalsIgnoreCase(types.get(0))) {
                jdbcTemplate.execute("ALTER TABLE driver_profile MODIFY COLUMN status VARCHAR(20)");
                log.info("Đã đổi cột driver_profile.status từ ENUM sang VARCHAR(20)");
            }
        } catch (Exception e) {
            log.warn("Không kiểm tra/đổi được kiểu cột driver_profile.status: {}", e.getMessage());
        }
    }
}
