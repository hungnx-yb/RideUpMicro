package com.example.demo.dto.response.driver;

import lombok.*;
import lombok.experimental.FieldDefaults;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class DriverProfitSummaryResponse {
    BigDecimal grossRevenue;
    BigDecimal totalCommission;
    BigDecimal totalOffset;
    BigDecimal netProfit;
}
