package com.rideUp.booking_service.kafka.outbox;

import com.rideUp.booking_service.entity.OutboxEvent;
import com.rideUp.booking_service.repository.OutboxEventRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;


@Slf4j
@Component
@RequiredArgsConstructor
public class OutboxRelay {

    private static final long ACK_TIMEOUT_SECONDS = 10;
    private static final Duration BATCH_TIME_BUDGET = Duration.ofSeconds(30);
    private static final int RETENTION_DAYS = 7;

    private final OutboxEventRepository outboxEventRepository;
    private final KafkaTemplate<String, String> kafkaTemplate;

    @Scheduled(fixedDelayString = "${booking.outbox.fixed-delay-ms:2000}")
    @SchedulerLock(name = "OutboxRelay_publish", lockAtMostFor = "2m")
    public void publishPending() {
        long deadline = System.nanoTime() + BATCH_TIME_BUDGET.toNanos();
        for (OutboxEvent event : outboxEventRepository.findTop100BySentAtIsNullOrderByIdAsc()) {
            // Dừng ở lỗi đầu tiên để không gửi sự kiện sau vượt trước sự kiện trước
            if (!publish(event) || System.nanoTime() > deadline) {
                return;
            }
        }
    }

    private boolean publish(OutboxEvent event) {
        try {
            kafkaTemplate.send(event.getTopic(), event.getMessageKey(), event.getPayload())
                    .get(ACK_TIMEOUT_SECONDS, TimeUnit.SECONDS);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return false;
        } catch (ExecutionException | TimeoutException | RuntimeException ex) {
            event.setAttempts(event.getAttempts() + 1);
            event.setLastError(truncate(String.valueOf(ex.getMessage())));
            outboxEventRepository.save(event);
            log.warn("Outbox publish failed id={}, topic={}, attempts={}: {}",
                    event.getId(), event.getTopic(), event.getAttempts(), ex.getMessage());
            return false;
        }
        event.setSentAt(LocalDateTime.now());
        event.setLastError(null);
        outboxEventRepository.save(event);
        log.info("Outbox published id={}, topic={}, key={}", event.getId(), event.getTopic(), event.getMessageKey());
        return true;
    }

    @Scheduled(cron = "${booking.outbox.cleanup-cron:0 30 3 * * *}")
    @SchedulerLock(name = "OutboxRelay_cleanup")
    @Transactional
    public void deleteOldSentEvents() {
        int deleted = outboxEventRepository.deleteSentBefore(LocalDateTime.now().minusDays(RETENTION_DAYS));
        if (deleted > 0) {
            log.info("Outbox cleanup removed {} sent events", deleted);
        }
    }

    private static String truncate(String message) {
        return message.length() <= 500 ? message : message.substring(0, 500);
    }
}
