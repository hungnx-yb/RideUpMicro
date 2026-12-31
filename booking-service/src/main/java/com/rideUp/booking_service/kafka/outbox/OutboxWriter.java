package com.rideUp.booking_service.kafka.outbox;

import com.rideUp.booking_service.entity.OutboxEvent;
import com.rideUp.booking_service.repository.OutboxEventRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Component
@RequiredArgsConstructor
public class OutboxWriter {

    private final OutboxEventRepository outboxEventRepository;

    @Transactional(propagation = Propagation.MANDATORY)
    public void append(String topic, String key, String payload) {
        outboxEventRepository.save(OutboxEvent.builder()
                .topic(topic)
                .messageKey(key)
                .payload(payload)
                .build());
    }
}
