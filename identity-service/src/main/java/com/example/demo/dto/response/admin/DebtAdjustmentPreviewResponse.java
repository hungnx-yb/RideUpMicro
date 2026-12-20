package com.example.demo.dto.response.admin;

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
public class DebtAdjustmentPreviewResponse {
    String bookingId;
    String bookingCode;
    String adjustmentType;
    String paymentMethod;
    BigDecimal grossAmount;
    BigDecimal commissionRate;
    BigDecimal commissionAmount;
    BigDecimal debtBefore;
    BigDecimal debtChange;
    BigDecimal debtAfter;
}
