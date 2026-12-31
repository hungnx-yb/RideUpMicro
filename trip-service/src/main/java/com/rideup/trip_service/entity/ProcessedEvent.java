package com.rideup.trip_service.entity;

import jakarta.persistence.*;
import lombok.Getter;
import org.springframework.data.domain.Persistable;

import java.time.LocalDateTime;

/** eventId của các sự kiện Kafka đã xử lý, để không xử lý lại khi bị gửi trùng. */
@Entity
@Getter
@Table(name = "processed_event")
public class ProcessedEvent implements Persistable<String> {

    @Id
    @Column(name = "event_id")
    private String eventId;

    @Column(name = "processed_at", nullable = false)
    private LocalDateTime processedAt;

    protected ProcessedEvent() {
    }

    public ProcessedEvent(String eventId) {
        this.eventId = eventId;
        this.processedAt = LocalDateTime.now();
    }

    @Override
    public String getId() {
        return eventId;
    }

    // Luôn INSERT: nếu trùng khóa chính thì transaction rollback thay vì ghi đè
    @Override
    @Transient
    public boolean isNew() {
        return true;
    }
}
