package com.rideup.trip_service.service;

import com.rideup.trip_service.dto.request.SeatReleaseRequest;
import com.rideup.trip_service.entity.ProcessedEvent;
import com.rideup.trip_service.repository.ProcessedEventRepository;
import org.junit.jupiter.api.Test;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SeatReleaseEventHandlerTest {

    private final ProcessedEventRepository repository = mock(ProcessedEventRepository.class);
    private final TripService tripService = mock(TripService.class);
    private final SeatReleaseEventHandler handler = new SeatReleaseEventHandler(repository, tripService);
    private final SeatReleaseRequest request = SeatReleaseRequest.builder().tripId("trip").seatCount(2).build();

    @Test
    void releasesSeatsOnceForRedeliveredEvent() {
        when(repository.existsById("e1")).thenReturn(false, true);

        handler.releaseOnce("e1", request);
        handler.releaseOnce("e1", request);

        verify(tripService, times(1)).releaseSeats(request);
        verify(repository, times(1)).save(any(ProcessedEvent.class));
    }

    @Test
    void doesNotReleaseAlreadyProcessedEvent() {
        when(repository.existsById("e1")).thenReturn(true);

        handler.releaseOnce("e1", request);

        verify(tripService, never()).releaseSeats(any());
    }
}
