package com.example.demo.dto.request.admin;

import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.FieldDefaults;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class AdjustDriverDebtRequest {
    /**
     * Số tiền điều chỉnh: dương = cộng thêm công nợ (phạt vi phạm), âm = trừ bớt công nợ (bù khách bùng chuyến).
     */
    /** DECREASE (khách bùng tiền mặt) | INCREASE (tài xế không đón khách Stripe) */
    String adjustmentType;
    BigDecimal amount;
    String reason;
    String bookingCode;
    String bookingId;
}
