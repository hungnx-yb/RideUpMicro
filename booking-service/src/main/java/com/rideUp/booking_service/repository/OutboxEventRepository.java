package com.rideUp.booking_service.repository;

import com.rideUp.booking_service.entity.OutboxEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface OutboxEventRepository extends JpaRepository<OutboxEvent, Long> {

    List<OutboxEvent> findTop100BySentAtIsNullOrderByIdAsc();

    @Modifying
    @Query("delete from OutboxEvent e where e.sentAt < :before")
    int deleteSentBefore(@Param("before") LocalDateTime before);
}
