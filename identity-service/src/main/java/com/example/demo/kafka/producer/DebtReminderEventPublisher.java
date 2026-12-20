package com.example.demo.kafka.producer;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.experimental.NonFinal;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;

/**
 * Tự động nhắc nợ: bắn sự kiện khi công nợ của tài xế vừa vượt ngưỡng 80% hoặc 100% hạn mức.
 * Gửi sau khi transaction commit; lỗi Kafka chỉ làm mất thông báo, không ảnh hưởng ghi nợ.
 */
@Slf4j
@Component
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class DebtReminderEventPublisher {

    /** Ngưỡng cảnh báo: 80% hạn mức */
    public static final BigDecimal WARNING_RATIO = new BigDecimal("0.8");

    KafkaTemplate<String, String> kafkaTemplate;
    ObjectMapper objectMapper;

    @NonFinal
    @Value("${app.kafka.topics.driver-debt-reminder:driver.debt.reminder}")
    String topic;

    @NonFinal
    @Value("${app.kafka.topics.driver-debt-adjusted:driver.debt.adjusted}")
    String adjustedTopic;

    /**
     * Chỉ gửi khi nợ VỪA vượt ngưỡng (trước < ngưỡng <= sau) để không nhắc lặp mỗi cuốc.
     */
    public void publishIfThresholdCrossed(String driverUserId, BigDecimal debtBefore, BigDecimal debtAfter, BigDecimal creditLimit) {
        if (driverUserId == null || creditLimit == null || creditLimit.signum() <= 0
                || debtBefore == null || debtAfter == null) {
            return;
        }
        BigDecimal warning = creditLimit.multiply(WARNING_RATIO);
        String level = null;
        if (crossed(debtBefore, debtAfter, creditLimit)) {
            level = "BLOCKED";
        } else if (crossed(debtBefore, debtAfter, warning)) {
            level = "WARNING";
        }
        if (level == null) return;

        Map<String, String> event = new HashMap<>();
        event.put("driverUserId", driverUserId);
        event.put("level", level);
        event.put("systemDebt", debtAfter.toPlainString());
        event.put("creditLimit", creditLimit.toPlainString());
        event.put("createdAt", LocalDateTime.now().toString());

        runAfterCommit(() -> send(topic, driverUserId, event));
    }

    /**
     * Gửi thông báo khi Admin điều chỉnh công nợ thủ công (cộng phạt hoặc trừ bù khách bùng).
     */
    public void publishDebtAdjusted(String driverUserId, BigDecimal delta, BigDecimal debtBefore,
                                    BigDecimal debtAfter, String reason, String bookingId, String bookingCode) {
        if (driverUserId == null || delta == null || delta.signum() == 0) {
            return;
        }
        Map<String, String> event = new HashMap<>();
        event.put("driverUserId", driverUserId);
        event.put("delta", delta.toPlainString());
        event.put("debtBefore", debtBefore != null ? debtBefore.toPlainString() : "0");
        event.put("debtAfter", debtAfter != null ? debtAfter.toPlainString() : "0");
        event.put("reason", reason != null ? reason : "");
        if (bookingId != null && !bookingId.isBlank()) {
            event.put("bookingId", bookingId.trim());
        }
        if (bookingCode != null && !bookingCode.isBlank()) {
            event.put("bookingCode", bookingCode.trim());
        }
        event.put("createdAt", LocalDateTime.now().toString());

        runAfterCommit(() -> send(adjustedTopic, driverUserId, event));
    }

    private static boolean crossed(BigDecimal before, BigDecimal after, BigDecimal threshold) {
        return before.compareTo(threshold) < 0 && after.compareTo(threshold) >= 0;
    }

    private void send(String targetTopic, String key, Map<String, String> event) {
        try {
            kafkaTemplate.send(targetTopic, key, objectMapper.writeValueAsString(event));
            log.info("[Kafka] Published {} for user {}", targetTopic, key);
        } catch (Exception e) {
            log.warn("[Kafka] Failed to publish {} for user {}: {}", targetTopic, key, e.getMessage());
        }
    }

    private static void runAfterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }
}
