package com.rideUp.booking_service.kafka.producer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rideUp.booking_service.dto.event.BookingCancelledEvent;
import com.rideUp.booking_service.dto.event.BookingConfirmedEvent;
import com.rideUp.booking_service.dto.event.PaymentRequestedEvent;
import com.rideUp.booking_service.kafka.outbox.OutboxWriter;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.experimental.NonFinal;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class BookingServicePublisher {

    OutboxWriter outboxWriter;
    ObjectMapper objectMapper;

    @NonFinal
    @Value("${app.kafka.topics.payment-requested}")
    String paymentRequestedTopic;

    @NonFinal
    @Value("${app.kafka.topics.booking-confirmed}")
    String bookingConfirmedTopic;

    @NonFinal
    @Value("${app.kafka.topics.booking-cancelled}")
    String bookingCancelledTopic;

    @NonFinal
    @Value("${app.kafka.topics.booking-cancell-request}")
    String bookingCancellRequestTopic;

    @NonFinal
    @Value("${app.kafka.topics.booking-completed}")
    String bookingCompletedTopic;

    public void publishPaymentRequested(PaymentRequestedEvent event) {
        try {
            String payload = objectMapper.writeValueAsString(event);
            outboxWriter.append(paymentRequestedTopic, event.getBookingId(), payload);
            log.info("Queued PaymentRequestedEvent eventId={}, bookingId={}, paymentMethod={}, correlationId={}",
                    event.getEventId(), event.getBookingId(), event.getPaymentMethod(), event.getCorrelationId());
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to serialize PaymentRequestedEvent", ex);
        }
    }

    public void publishBookingConfirmed(BookingConfirmedEvent event) {
        try {
            String payload = objectMapper.writeValueAsString(event);
            outboxWriter.append(bookingConfirmedTopic, event.getBookingId(), payload);
            log.info("Queued BookingConfirmedEvent eventId={}, bookingId={}, correlationId={}",
                    event.getEventId(), event.getBookingId(), event.getCorrelationId());
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to serialize BookingConfirmedEvent", ex);
        }
    }

    public void publishBookingCancelled(BookingCancelledEvent event) {
        try {
            String payload = objectMapper.writeValueAsString(event);
            outboxWriter.append(bookingCancelledTopic, event.getBookingId(), payload);
            log.info("Queued BookingCancelledEvent eventId={}, bookingId={}, correlationId={}",
                    event.getEventId(), event.getBookingId(), event.getCorrelationId());
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to serialize BookingCancelledEvent", ex);
        }
    }


    public void publishBookingCancellRequest(BookingCancelledEvent event) {
        try{
            String payload = objectMapper.writeValueAsString(event);
            outboxWriter.append(bookingCancellRequestTopic, event.getBookingId(), payload);
            log.info("Queued BookingCancellRequestEvent eventId={}, bookingId={}, correlationId={}",
                    event.getEventId(), event.getBookingId(), event.getCorrelationId());
        }
        catch (JsonProcessingException ex){
            throw new IllegalStateException("Failed to serialize BookingCancelledEvent", ex);
        }
    }

    @NonFinal
    @Value("${app.kafka.topics.booking-rejected}")
    String bookingRejectedTopic;

    @NonFinal
    @Value("${app.kafka.topics.booking-waiting-approval}")
    String bookingWaitingApprovalTopic;

    public void publishBookingWaitingApproval(com.rideUp.booking_service.dto.event.BookingWaitingApprovalEvent event) {
        try {
            String payload = objectMapper.writeValueAsString(event);
            outboxWriter.append(bookingWaitingApprovalTopic, event.getBookingId(), payload);
            log.info("Queued BookingWaitingApprovalEvent eventId={}, bookingId={}, correlationId={}",
                    event.getEventId(), event.getBookingId(), event.getCorrelationId());
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to serialize BookingWaitingApprovalEvent", ex);
        }
    }

    public void publishBookingCompleted(com.rideUp.booking_service.dto.event.BookingCompletedEvent event) {
        try {
            String payload = objectMapper.writeValueAsString(event);
            outboxWriter.append(bookingCompletedTopic, event.getBookingId(), payload);
            log.info("Queued BookingCompletedEvent eventId={}, bookingId={}, correlationId={}",
                    event.getEventId(), event.getBookingId(), event.getCorrelationId());
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to serialize BookingCompletedEvent", ex);
        }
    }

    public void publishBookingRejected(com.rideUp.booking_service.dto.event.BookingRejectedEvent event) {
        try {
            String payload = objectMapper.writeValueAsString(event);
            outboxWriter.append(bookingRejectedTopic, event.getBookingId(), payload);
            log.info("Queued BookingRejectedEvent eventId={}, bookingId={}, correlationId={}",
                    event.getEventId(), event.getBookingId(), event.getCorrelationId());
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to serialize BookingRejectedEvent", ex);
        }
    }

    @NonFinal
    @Value("${app.kafka.topics.booking-marketplace-created:booking-marketplace-created}")
    String bookingMarketplaceCreatedTopic;

    public void publishMarketplaceBookingCreated(com.rideUp.booking_service.dto.event.MarketplaceBookingCreatedEvent event) {
        try {
            String payload = objectMapper.writeValueAsString(event);
            outboxWriter.append(bookingMarketplaceCreatedTopic, event.getBookingId(), payload);
            log.info("Queued MarketplaceBookingCreatedEvent bookingId={}, invitationId={}",
                    event.getBookingId(), event.getInvitationId());
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to serialize MarketplaceBookingCreatedEvent", ex);
        }
    }

    @NonFinal
    @Value("${app.kafka.topics.booking-modification-requested:booking.modification.requested}")
    String bookingModificationRequestedTopic;

    @NonFinal
    @Value("${app.kafka.topics.booking-modification-resolved:booking.modification.resolved}")
    String bookingModificationResolvedTopic;

    public void publishBookingModificationRequested(com.rideUp.booking_service.dto.event.BookingModificationRequestedEvent event) {
        try {
            String payload = objectMapper.writeValueAsString(event);
            outboxWriter.append(bookingModificationRequestedTopic, event.getBookingId(), payload);
            log.info("Queued BookingModificationRequestedEvent eventId={}, modId={}, bookingId={}",
                    event.getEventId(), event.getModificationId(), event.getBookingId());
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to serialize BookingModificationRequestedEvent", ex);
        }
    }

    public void publishBookingModificationResolved(com.rideUp.booking_service.dto.event.BookingModificationResolvedEvent event) {
        try {
            String payload = objectMapper.writeValueAsString(event);
            outboxWriter.append(bookingModificationResolvedTopic, event.getBookingId(), payload);
            log.info("Queued BookingModificationResolvedEvent eventId={}, modId={}, status={}",
                    event.getEventId(), event.getModificationId(), event.getStatus());
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to serialize BookingModificationResolvedEvent", ex);
        }
    }
}

