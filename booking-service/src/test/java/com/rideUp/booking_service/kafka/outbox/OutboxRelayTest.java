package com.rideUp.booking_service.kafka.outbox;

import com.rideUp.booking_service.entity.OutboxEvent;
import com.rideUp.booking_service.repository.OutboxEventRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.kafka.core.KafkaTemplate;

import java.util.List;
import java.util.concurrent.CompletableFuture;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class OutboxRelayTest {

    private final OutboxEventRepository repository = mock(OutboxEventRepository.class);
    @SuppressWarnings("unchecked")
    private final KafkaTemplate<String, String> kafka = mock(KafkaTemplate.class);
    private final OutboxRelay relay = new OutboxRelay(repository, kafka);

    private final OutboxEvent first = OutboxEvent.builder().id(1L).topic("t").messageKey("b1").payload("p1").build();
    private final OutboxEvent second = OutboxEvent.builder().id(2L).topic("t").messageKey("b1").payload("p2").build();

    @BeforeEach
    void setUp() {
        when(repository.findTop100BySentAtIsNullOrderByIdAsc()).thenReturn(List.of(first, second));
    }

    @Test
    void marksSentAfterBrokerAck() {
        when(kafka.send(anyString(), anyString(), anyString())).thenReturn(CompletableFuture.completedFuture(null));

        relay.publishPending();

        assertNotNull(first.getSentAt());
        assertNotNull(second.getSentAt());
    }

    @Test
    void keepsEventAndStopsBatchWhenKafkaFails() {
        when(kafka.send("t", "b1", "p1"))
                .thenReturn(CompletableFuture.failedFuture(new IllegalStateException("broker down")));

        relay.publishPending();

        assertNull(first.getSentAt());
        assertEquals(1, first.getAttempts());
        assertNotNull(first.getLastError());
        verify(repository).save(first);
        verify(kafka, never()).send("t", "b1", "p2");
    }
}
