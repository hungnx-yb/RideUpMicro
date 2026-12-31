package com.rideup.trip_service.service;

import com.rideup.trip_service.dto.request.SeatReleaseRequest;
import com.rideup.trip_service.entity.ProcessedEvent;
import com.rideup.trip_service.repository.ProcessedEventRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class SeatReleaseEventHandler {

    private final ProcessedEventRepository processedEventRepository;
    private final TripService tripService;

    /** Trả ghế đúng một lần cho mỗi eventId: đánh dấu và trả ghế chung một transaction. */
    @Transactional
    public void releaseOnce(String eventId, SeatReleaseRequest request) {
        if (processedEventRepository.existsById(eventId)) {
            log.info("Skip duplicated seat release eventId={}, tripId={}", eventId, request.getTripId());
            return;
        }
        tripService.releaseSeats(request);
        processedEventRepository.save(new ProcessedEvent(eventId));
    }
}
