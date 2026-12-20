package com.rideup.notification_service.kafka.consumer;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rideup.notification_service.dto.event.BookingWaitingApprovalEvent;
import com.rideup.notification_service.dto.event.TripRequestCreatedEvent;
import com.rideup.notification_service.dto.response.DriverResponse;
import com.rideup.notification_service.feignClient.BookingFeignClient;
import com.rideup.notification_service.feignClient.IdentityFeignClient;
import com.rideup.notification_service.feignClient.TripFeignClient;
import com.rideup.notification_service.dto.event.BookingCancelledEvent;
import com.rideup.notification_service.dto.event.BookingRejectedEvent;
import com.rideup.notification_service.dto.event.BookingConfirmedEvent;
import com.rideup.notification_service.dto.response.BookingResponse;
import com.rideup.notification_service.dto.response.TripResponse;
import com.rideup.notification_service.enums.NotificationType;
import com.rideup.notification_service.service.NotificationService;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import com.rideup.notification_service.dto.event.BookingModificationRequestedEvent;
import com.rideup.notification_service.dto.event.BookingModificationResolvedEvent;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.springframework.kafka.annotation.DltHandler;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.annotation.RetryableTopic;
import org.springframework.kafka.support.Acknowledgment;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Slf4j
@Component
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class NotificationConsumer {

	NotificationService notificationService;
	BookingFeignClient bookingClient;
	TripFeignClient tripClient;
	IdentityFeignClient identityClient;
	ObjectMapper objectMapper;

	@RetryableTopic(exclude = {com.fasterxml.jackson.core.JsonProcessingException.class})
	@KafkaListener(
			topics = "${app.kafka.topics.booking-confirmed}",
			groupId = "${spring.kafka.consumer.group-id}"
	)
	public void onBookingConfirmed(String payload, Acknowledgment ack) throws Exception {
		BookingConfirmedEvent event = objectMapper.readValue(payload, BookingConfirmedEvent.class);
		BookingResponse booking = resolveBooking(event.getBookingId());
		if (booking == null || booking.getCustomerId() == null) {
			log.warn("Skip booking-confirmed notification, booking not found for {}", event.getBookingId());
			ack.acknowledge();
			return;
		}

		String tripId = booking.getTripId() == null ? event.getTripId() : booking.getTripId();
		TripResponse trip = tripId == null ? null : resolveTrip(tripId);

		String title = "Đặt chỗ thành công";
		String message = String.format("Đặt chỗ %s của bạn đã được xác nhận.",
				booking.getBookingCode() == null ? event.getBookingId() : booking.getBookingCode());
		notificationService.createNotification(
				booking.getCustomerId(),
				title,
				message,
				NotificationType.BOOKING_CONFIRMED,
				buildMetadata("bookingId", event.getBookingId(), "tripId", tripId, "type", "BOOKING_CONFIRMED")
		);

		String driverId = trip == null ? null : trip.getDriverId();
		if (driverId != null && !driverId.equals(booking.getCustomerId())) {
			String driverTitle = "Có đặt chỗ mới";
			String driverMessage = String.format("Đặt chỗ %s vừa được xác nhận cho chuyến đi của bạn.",
					booking.getBookingCode() == null ? event.getBookingId() : booking.getBookingCode());
			notificationService.createNotification(
					driverId,
					driverTitle,
					driverMessage,
					NotificationType.BOOKING_CONFIRMED,
					buildMetadata("bookingId", event.getBookingId(), "tripId", tripId, "type", "BOOKING_CONFIRMED")
			);
		}
		ack.acknowledge();
	}

	@RetryableTopic(exclude = {com.fasterxml.jackson.core.JsonProcessingException.class})
	@KafkaListener(topics = "${app.kafka.topics.booking-cancelled}", groupId = "${spring.kafka.consumer.group-id}")
	public void onBookingCancelled(String payload, Acknowledgment ack) throws Exception {
		BookingCancelledEvent event = objectMapper.readValue(payload, BookingCancelledEvent.class);
		BookingResponse booking = resolveBooking(event.getBookingId());
		if (booking == null || booking.getCustomerId() == null) {
			log.warn("Skip booking-cancelled notification, booking not found for {}", event.getBookingId());
			ack.acknowledge();
			return;
		}

		String title = "Đặt chỗ đã bị hủy";
		String reason = event.getReason() == null || event.getReason().isBlank() ? "" : (" Lý do: " + event.getReason());
		String message = String.format("Đặt chỗ %s đã bị hủy.%s",
				booking.getBookingCode() == null ? event.getBookingId() : booking.getBookingCode(),
				reason);
		notificationService.createNotification(
				booking.getCustomerId(),
				title,
				message,
				NotificationType.BOOKING_CANCELLED,
				buildMetadata("bookingId", event.getBookingId(), "tripId", booking.getTripId(), "type", "BOOKING_CANCELLED")
		);

		// Thông báo cho tài xế khi hành khách hủy đặt chỗ / chuyến
		String tripId = booking.getTripId() == null ? event.getTripId() : booking.getTripId();
		TripResponse trip = tripId == null ? null : resolveTrip(tripId);
		String driverId = trip == null ? null : trip.getDriverId();
		if (driverId != null && !driverId.equals(booking.getCustomerId())) {
			String driverTitle = "Hành khách đã hủy chuyến";
			String driverMessage = String.format("Hành khách vừa hủy đặt chỗ %s trên chuyến đi của bạn.%s",
					booking.getBookingCode() == null ? event.getBookingId() : booking.getBookingCode(),
					reason);
			notificationService.createNotification(
					driverId,
					driverTitle,
					driverMessage,
					NotificationType.BOOKING_CANCELLED,
					buildMetadata("bookingId", event.getBookingId(), "tripId", tripId, "type", "BOOKING_CANCELLED")
			);
		}
		ack.acknowledge();
	}

	@RetryableTopic(exclude = {com.fasterxml.jackson.core.JsonProcessingException.class})
	@KafkaListener(topics = "${app.kafka.topics.booking-rejected:booking.rejected}", groupId = "${spring.kafka.consumer.group-id}")
	public void onBookingRejected(String payload, Acknowledgment ack) throws Exception {
		BookingRejectedEvent event = objectMapper.readValue(payload, BookingRejectedEvent.class);
		BookingResponse booking = resolveBooking(event.getBookingId());
		if (booking == null || booking.getCustomerId() == null) {
			log.warn("Skip booking-rejected notification, booking not found for {}", event.getBookingId());
			ack.acknowledge();
			return;
		}

		String bookingCode = booking.getBookingCode() == null ? event.getBookingId() : booking.getBookingCode();
		String title = "Yêu cầu đặt chỗ bị từ chối";
		String message = String.format("Yêu cầu đặt chỗ %s không được tài xế chấp nhận. Nếu bạn đã giữ tiền qua thẻ, hệ thống đã tự động giải phóng/hoàn lại tiền.", bookingCode);

		notificationService.createNotification(
				booking.getCustomerId(),
				title,
				message,
				NotificationType.BOOKING_CANCELLED,
				buildMetadata("bookingId", event.getBookingId(), "tripId", booking.getTripId(), "type", "BOOKING_REJECTED")
		);
		ack.acknowledge();
	}

	@RetryableTopic(exclude = {com.fasterxml.jackson.core.JsonProcessingException.class})
	@KafkaListener(topics = "${app.kafka.topics.booking-completed}", groupId = "${spring.kafka.consumer.group-id}")
	public void onBookingCompleted(String payload, Acknowledgment ack) throws Exception {
		com.rideup.notification_service.dto.event.BookingCompletedEvent event = objectMapper.readValue(payload, com.rideup.notification_service.dto.event.BookingCompletedEvent.class);
		
		String title = "Chuyến đi hoàn thành";
		String message = "Chuyến đi của bạn đã hoàn thành. Vui lòng đánh giá chuyến đi.";
		// Gắn tên tài xế để màn đánh giá mở từ thông báo hiển thị đúng tên ngay
		TripResponse trip = event.getTripId() != null ? resolveTrip(event.getTripId()) : null;
		String driverName = trip != null ? trip.getDriverName() : null;
		notificationService.createNotification(
				event.getCustomerId(),
				title,
				message,
				NotificationType.BOOKING_COMPLETED,
				buildMetadata("bookingId", event.getBookingId(), "tripId", event.getTripId(), "type", "BOOKING_COMPLETED",
						"driverName", driverName)
		);
		ack.acknowledge();
	}

	@RetryableTopic(exclude = {com.fasterxml.jackson.core.JsonProcessingException.class})
	@KafkaListener(topics = "${app.kafka.topics.booking-waiting-approval}", groupId = "${spring.kafka.consumer.group-id}")
	public void onBookingWaitingApproval(String payload, Acknowledgment ack) throws Exception {
		BookingWaitingApprovalEvent event = objectMapper.readValue(payload,BookingWaitingApprovalEvent.class);
		TripResponse trip = resolveTrip(event.getTripId());
		if (trip == null || trip.getDriverId() == null) {
			log.warn("Skip booking-waiting-approval notification, trip/driver not found for {}", event.getTripId());
			ack.acknowledge();
			return;
		}

		String driverId = trip.getDriverId();
		int approvalMinutes = resolveTimeoutMinutes("BOOKING_DRIVER_APPROVAL_TIMEOUT", 120);
		String title = "Có yêu cầu đặt xe mới";
		String message = String.format(
				"Bạn có một yêu cầu đặt xe mới. Hệ thống sẽ tự động hủy trước giờ khởi hành %s nếu bạn không nhận chuyến.",
				formatDurationVi(approvalMinutes));
				
		notificationService.createNotification(
				driverId,
				title,
				message,
				NotificationType.SYSTEM,
				buildMetadata("bookingId", event.getBookingId(), "tripId", event.getTripId(), "type", "BOOKING_WAITING_APPROVAL")
		);
		ack.acknowledge();
	}


    @RetryableTopic(exclude = {com.fasterxml.jackson.core.JsonProcessingException.class})
    @KafkaListener(
            topics = "${app.kafka.topics.trip-request-created:trip-request-created}",
            groupId = "${spring.kafka.consumer.group-id}"
    )
    public void onTripRequestCreated(String payload, Acknowledgment ack) throws Exception {
        TripRequestCreatedEvent event = objectMapper.readValue(payload, TripRequestCreatedEvent.class);
        log.info("Received trip-request-created event: requestId={}, passengerId={}, route={}->{}",
                event.getTripRequestId(), event.getPassengerId(), event.getStartProvinceId(), event.getEndProvinceId());

        try {
            var response = identityClient.getDriversByOperatingProvinces(
                    event.getStartProvinceId(), event.getEndProvinceId());

            List<DriverResponse> matchingDrivers = response != null ? response.getResult() : null;
            if (matchingDrivers != null && !matchingDrivers.isEmpty()) {
                String title = "Có yêu cầu chuyến đi mới!";
                String departureStr = event.getDepartureTime() != null
                        ? event.getDepartureTime().format(java.time.format.DateTimeFormatter.ofPattern("HH:mm dd/MM"))
                        : "";
                String message = String.format("Có khách đang tìm xe %s chỗ lúc %s. Vào Chợ Khách gửi lời mời ngay!",
                        event.getSeatTotal() != null ? event.getSeatTotal() : 1, departureStr);

                for (DriverResponse driver : matchingDrivers) {
                    String recipientId = driver.getUserId() != null ? driver.getUserId() : driver.getId();
                    notificationService.createNotification(
                            recipientId,
                            title,
                            message,
                            NotificationType.SYSTEM,
                            buildMetadata(
                                    "tripRequestId", event.getTripRequestId(),
                                    "requestId", event.getTripRequestId(),
                                    "passengerId", event.getPassengerId(),
                                    "startProvinceId", event.getStartProvinceId(),
                                    "endProvinceId", event.getEndProvinceId(),
                                    "type", "TRIP_REQUEST_CREATED"
                            )
                    );
                }
                log.info("Sent notifications for tripRequestId {} to {} matching drivers", event.getTripRequestId(), matchingDrivers.size());
            } else {
                log.info("No matching drivers found for tripRequestId {} route {}->{}",
                        event.getTripRequestId(), event.getStartProvinceId(), event.getEndProvinceId());
            }
        } catch (Exception ex) {
            log.error("Failed to fetch drivers or send notification for tripRequestId {}: {}", event.getTripRequestId(), ex.getMessage(), ex);
        }

        ack.acknowledge();
    }

    @RetryableTopic(exclude = {com.fasterxml.jackson.core.JsonProcessingException.class})
    @KafkaListener(
            topics = "${app.kafka.topics.trip-request-invited:trip-request-invited}",
            groupId = "${spring.kafka.consumer.group-id}"
    )
    public void onTripRequestInvited(String payload, Acknowledgment ack) throws Exception {
        Map<String, String> event = objectMapper.readValue(payload, new com.fasterxml.jackson.core.type.TypeReference<Map<String, String>>() {});
        String passengerId = event.get("passengerId");
        String title = "Bạn có lời mời chuyến đi mới";
        String message = "Một tài xế vừa gửi lời mời đi chung xe cho nhu cầu của bạn.";
        notificationService.createNotification(
                passengerId,
                title,
                message,
                NotificationType.SYSTEM,
                buildMetadata(
                        "tripRequestId", event.get("tripRequestId"),
                        "invitationId", event.get("invitationId"),
                        "type", "TRIP_REQUEST_INVITED"
                )
        );
        ack.acknowledge();
    }

    @RetryableTopic(exclude = {com.fasterxml.jackson.core.JsonProcessingException.class})
    @KafkaListener(
            topics = "${app.kafka.topics.trip-request-invitation-rejected:trip-request-invitation-rejected}",
            groupId = "${spring.kafka.consumer.group-id}"
    )
    public void onTripRequestInvitationRejected(String payload, Acknowledgment ack) throws Exception {
        Map<String, String> event = objectMapper.readValue(payload, new com.fasterxml.jackson.core.type.TypeReference<Map<String, String>>() {});
        String driverId = event.get("driverId");
        String title = "Lời mời bị từ chối";
        String message = "Khách hàng đã từ chối lời mời chuyến đi của bạn.";
        notificationService.createNotification(
                driverId,
                title,
                message,
                NotificationType.SYSTEM,
                buildMetadata(
                        "tripRequestId", event.get("tripRequestId"),
                        "invitationId", event.get("invitationId"),
                        "type", "TRIP_REQUEST_INVITATION_REJECTED"
                )
        );
        ack.acknowledge();
    }

    @RetryableTopic(exclude = {com.fasterxml.jackson.core.JsonProcessingException.class})
    @KafkaListener(
            topics = "${app.kafka.topics.marketplace-invitation-accepted:marketplace-invitation-accepted}",
            groupId = "${spring.kafka.consumer.group-id}"
    )
    public void onMarketplaceInvitationAccepted(String payload, Acknowledgment ack) throws Exception {
        Map<String, String> event = objectMapper.readValue(payload, new com.fasterxml.jackson.core.type.TypeReference<Map<String, String>>() {});
        String driverId = event.get("driverId");
        String title = "Khách hàng đồng ý lời mời";
        String message = "Khách hàng đã đồng ý lời mời chuyến đi của bạn và đang tiến hành đặt cọc/thanh toán.";
        notificationService.createNotification(
                driverId,
                title,
                message,
                NotificationType.SYSTEM,
                buildMetadata(
                        "tripRequestId", event.get("tripRequestId"),
                        "invitationId", event.get("invitationId"),
                        "tripId", event.get("tripId"),
                        "type", "MARKETPLACE_INVITATION_ACCEPTED"
                )
        );
        ack.acknowledge();
    }

	@RetryableTopic(exclude = {com.fasterxml.jackson.core.JsonProcessingException.class})
	@KafkaListener(topics = "${app.kafka.topics.booking-modification-requested:booking.modification.requested}", groupId = "${spring.kafka.consumer.group-id}")
	public void onBookingModificationRequested(String payload, Acknowledgment ack) throws Exception {
		BookingModificationRequestedEvent event = objectMapper.readValue(payload, BookingModificationRequestedEvent.class);
		String driverId = event.getDriverId();
		if (driverId == null && event.getTripId() != null) {
			TripResponse trip = resolveTrip(event.getTripId());
			driverId = trip != null ? trip.getDriverId() : null;
		}

		if (driverId != null) {
			int responseMinutes = resolveTimeoutMinutes("BOOKING_MODIFICATION_RESPONSE_TIMEOUT", 15);
			String title = "Yêu cầu đổi điểm đón/trả";
			String message = String.format(
					"Khách hàng gửi yêu cầu thay đổi lộ trình chuyến đi. Vui lòng xem và phản hồi trong %s.",
					formatDurationVi(responseMinutes));
			notificationService.createNotification(
					driverId,
					title,
					message,
					NotificationType.BOOKING_MODIFICATION_REQUESTED,
					buildMetadata(
							"modificationId", event.getModificationId(),
							"bookingId", event.getBookingId(),
							"tripId", event.getTripId(),
							"type", "BOOKING_MODIFICATION_REQUESTED"
					)
			);
		}
		ack.acknowledge();
	}

	@RetryableTopic(exclude = {com.fasterxml.jackson.core.JsonProcessingException.class})
	@KafkaListener(topics = "${app.kafka.topics.booking-modification-resolved:booking.modification.resolved}", groupId = "${spring.kafka.consumer.group-id}")
	public void onBookingModificationResolved(String payload, Acknowledgment ack) throws Exception {
		BookingModificationResolvedEvent event = objectMapper.readValue(payload, BookingModificationResolvedEvent.class);
		String customerId = event.getCustomerId();
		if (customerId == null && event.getBookingId() != null) {
			BookingResponse booking = resolveBooking(event.getBookingId());
			customerId = booking != null ? booking.getCustomerId() : null;
		}

		if (customerId != null) {
			String title;
			String message;
			if ("APPROVED".equalsIgnoreCase(event.getStatus())) {
				title = "Yêu cầu thay đổi được chấp thuận";
				message = "Tài xế đã đồng ý cập nhật thông tin chuyến đi của bạn.";
			} else if ("REJECTED".equalsIgnoreCase(event.getStatus())) {
				title = "Yêu cầu thay đổi bị từ chối";
				message = "Tài xế từ chối thay đổi" + (event.getReason() != null ? ": " + event.getReason() : ". Thông tin vé cũ được giữ nguyên.");
			} else {
				title = "Yêu cầu thay đổi hết hạn";
				message = "Yêu cầu chỉnh sửa của bạn đã hết hạn do tài xế chưa kịp phản hồi. Lộ trình cũ được giữ nguyên an toàn.";
			}

			notificationService.createNotification(
					customerId,
					title,
					message,
					NotificationType.BOOKING_MODIFICATION_RESOLVED,
					buildMetadata(
							"modificationId", event.getModificationId(),
							"bookingId", event.getBookingId(),
							"tripId", event.getTripId(),
							"status", event.getStatus(),
							"type", "BOOKING_MODIFICATION_RESOLVED"
					)
			);
		}
		ack.acknowledge();
	}

	@RetryableTopic(exclude = {com.fasterxml.jackson.core.JsonProcessingException.class})
	@KafkaListener(
			topics = "${app.kafka.topics.refund-completed:refund.completed}",
			groupId = "${spring.kafka.consumer.group-id}"
	)
	public void onRefundCompleted(String payload, Acknowledgment ack) throws Exception {
		Map<String, String> event = objectMapper.readValue(payload, new com.fasterxml.jackson.core.type.TypeReference<Map<String, String>>() {});
		String bookingId = event.get("bookingId");
		if (bookingId != null) {
			BookingResponse booking = resolveBooking(bookingId);
			if (booking != null && booking.getCustomerId() != null) {
				notificationService.createNotification(
						booking.getCustomerId(),
						"Hoàn tiền thành công",
						String.format("Yêu cầu hoàn tiền cho mã đặt chỗ %s đã được xử lý thành công.",
								booking.getBookingCode() != null ? booking.getBookingCode() : bookingId),
						NotificationType.SYSTEM,
						buildMetadata("bookingId", bookingId, "type", "REFUND_COMPLETED")
				);
			}
		}
		ack.acknowledge();
	}

	@RetryableTopic(exclude = {com.fasterxml.jackson.core.JsonProcessingException.class})
	@KafkaListener(
			topics = "${app.kafka.topics.trip-request-expired:trip-request-expired}",
			groupId = "${spring.kafka.consumer.group-id}"
	)
	public void onTripRequestExpired(String payload, Acknowledgment ack) throws Exception {
		Map<String, String> event = objectMapper.readValue(payload, new com.fasterxml.jackson.core.type.TypeReference<Map<String, String>>() {});
		String passengerId = event.get("passengerId");
		if (passengerId != null) {
			notificationService.createNotification(
					passengerId,
					"Yêu cầu tìm xe đã hết hạn",
					"Yêu cầu tìm xe của bạn đã hết hạn do chưa có chuyến đi phù hợp. Bạn có thể tạo yêu cầu mới bất cứ lúc nào.",
					NotificationType.SYSTEM,
					buildMetadata("tripRequestId", event.get("tripRequestId"), "type", "TRIP_REQUEST_EXPIRED")
			);
		}
		ack.acknowledge();
	}

	@RetryableTopic(exclude = {com.fasterxml.jackson.core.JsonProcessingException.class})
	@KafkaListener(
			topics = "${app.kafka.topics.trip-request-cancelled:trip-request-cancelled}",
			groupId = "${spring.kafka.consumer.group-id}"
	)
	public void onTripRequestCancelled(String payload, Acknowledgment ack) throws Exception {
		Map<String, String> event = objectMapper.readValue(payload, new com.fasterxml.jackson.core.type.TypeReference<Map<String, String>>() {});
		String passengerId = event.get("passengerId");
		if (passengerId != null) {
			notificationService.createNotification(
					passengerId,
					"Hủy yêu cầu tìm xe",
					"Bạn đã hủy yêu cầu tìm xe thành công.",
					NotificationType.SYSTEM,
					buildMetadata("tripRequestId", event.get("tripRequestId"), "type", "TRIP_REQUEST_CANCELLED")
			);
		}
		ack.acknowledge();
	}

	/**
	 * Admin từ chối phương tiện (identity-service) => báo tài xế kèm lý do để sửa và gửi duyệt lại.
	 */
	@RetryableTopic(exclude = {com.fasterxml.jackson.core.JsonProcessingException.class})
	@KafkaListener(
			topics = "${app.kafka.topics.vehicle-rejected:vehicle.rejected}",
			groupId = "${spring.kafka.consumer.group-id}"
	)
	public void onVehicleRejected(String payload, Acknowledgment ack) throws Exception {
		Map<String, String> event = objectMapper.readValue(payload, new com.fasterxml.jackson.core.type.TypeReference<Map<String, String>>() {});
		String driverUserId = event.get("driverUserId");
		if (driverUserId != null && !driverUserId.isBlank()) {
			String plate = event.getOrDefault("plateNumber", "");
			String reason = event.getOrDefault("reason", "");
			String message = "Phương tiện" + (plate.isBlank() ? "" : " " + plate) + " của bạn chưa được duyệt."
					+ (reason.isBlank() ? "" : " Lý do: " + reason + ".")
					+ " Vui lòng cập nhật lại thông tin, hình ảnh xe trong mục Phương tiện của tôi để gửi duyệt lại.";
			notificationService.createNotification(
					driverUserId,
					"Phương tiện bị từ chối",
					message,
					NotificationType.SYSTEM,
					buildMetadata("type", "VEHICLE_REJECTED", "vehicleId", event.get("vehicleId"))
			);
		}
		ack.acknowledge();
	}

	/**
	 * Tự động nhắc nợ (identity-service): công nợ vừa chạm 80% hoặc 100% hạn mức.
	 */
	@RetryableTopic(exclude = {com.fasterxml.jackson.core.JsonProcessingException.class})
	@KafkaListener(
			topics = "${app.kafka.topics.driver-debt-reminder:driver.debt.reminder}",
			groupId = "${spring.kafka.consumer.group-id}"
	)
	public void onDriverDebtReminder(String payload, Acknowledgment ack) throws Exception {
		Map<String, String> event = objectMapper.readValue(payload, new com.fasterxml.jackson.core.type.TypeReference<Map<String, String>>() {});
		String driverUserId = event.get("driverUserId");
		if (driverUserId != null && !driverUserId.isBlank()) {
			boolean blocked = "BLOCKED".equals(event.get("level"));
			String debt = formatVnd(event.get("systemDebt"));
			String limit = formatVnd(event.get("creditLimit"));
			String title = blocked ? "Tài khoản bị tạm khóa do công nợ" : "Công nợ sắp chạm hạn mức";
			String message = blocked
					? "Công nợ của bạn là " + debt + ", đã chạm hạn mức " + limit
						+ ". Tài khoản tạm thời không thể nhận chuyến tiền mặt. Vui lòng vào mục Ví tài xế để thanh toán."
					: "Công nợ hoa hồng của bạn là " + debt + ", sắp chạm hạn mức " + limit
						+ ". Khi chạm hạn mức, tài khoản sẽ tạm khóa nhận chuyến tiền mặt. Vui lòng thanh toán sớm trong mục Ví tài xế.";
			notificationService.createNotification(
					driverUserId,
					title,
					message,
					NotificationType.SYSTEM,
					buildMetadata("type", "DEBT_REMINDER", "level", event.get("level"))
			);
		}
		ack.acknowledge();
	}

	/**
	 * Thông báo khi Admin điều chỉnh công nợ thủ công (trừ nợ bù khách bùng / cộng nợ phạt vi phạm).
	 */
	@RetryableTopic(exclude = {com.fasterxml.jackson.core.JsonProcessingException.class})
	@KafkaListener(
			topics = "${app.kafka.topics.driver-debt-adjusted:driver.debt.adjusted}",
			groupId = "${spring.kafka.consumer.group-id}"
	)
	public void onDriverDebtAdjusted(String payload, Acknowledgment ack) throws Exception {
		Map<String, String> event = objectMapper.readValue(payload, new com.fasterxml.jackson.core.type.TypeReference<Map<String, String>>() {});
		String driverUserId = event.get("driverUserId");
		if (driverUserId != null && !driverUserId.isBlank()) {
			java.math.BigDecimal delta = java.math.BigDecimal.ZERO;
			try {
				delta = new java.math.BigDecimal(event.getOrDefault("delta", "0"));
			} catch (Exception ignored) {
			}
			boolean isDecrease = delta.signum() < 0;
			String absDelta = formatVnd(delta.abs().toPlainString());
			String debtAfter = formatVnd(event.getOrDefault("debtAfter", "0"));
			String reason = event.getOrDefault("reason", "");
			String bookingId = event.get("bookingId");
			String bookingCode = event.get("bookingCode");
			String displayCode = (bookingCode != null && !bookingCode.isBlank()) ? bookingCode : bookingId;

			String title = isDecrease ? "Công nợ đã được điều chỉnh giảm" : "Công nợ đã được điều chỉnh tăng";
			StringBuilder msg = new StringBuilder();
			if (isDecrease) {
				msg.append("Quản trị viên đã điều chỉnh giảm ").append(absDelta)
						.append(" công nợ cho bạn (công nợ còn ").append(debtAfter).append(").");
			} else {
				msg.append("Quản trị viên đã điều chỉnh tăng ").append(absDelta)
						.append(" vào công nợ của bạn (công nợ hiện tại ").append(debtAfter).append(").");
			}
			if (reason != null && !reason.isBlank()) {
				msg.append(" Lý do: ").append(reason).append(".");
			}
			if (displayCode != null && !displayCode.isBlank()) {
				msg.append(" Mã vé: ").append(displayCode).append(".");
			}

			notificationService.createNotification(
					driverUserId,
					title,
					msg.toString(),
					NotificationType.SYSTEM,
					buildMetadata("type", "DEBT_ADJUSTMENT", "bookingId", bookingId, "debtAfter", event.get("debtAfter"))
			);
		}
		ack.acknowledge();
	}

	private static String formatVnd(String amount) {
		try {
			java.text.NumberFormat nf = java.text.NumberFormat.getInstance(new java.util.Locale("vi", "VN"));
			return nf.format(new java.math.BigDecimal(amount).setScale(0, java.math.RoundingMode.HALF_UP)) + "đ";
		} catch (Exception e) {
			return amount + "đ";
		}
	}

	private String buildMetadata(String... keyValues) {
		try {
			Map<String, String> metadata = new HashMap<>();
			for (int i = 0; i < keyValues.length - 1; i += 2) {
				String k = keyValues[i];
				String v = keyValues[i + 1];
				if (k != null && v != null) {
					metadata.put(k, v);
				}
			}
			return objectMapper.writeValueAsString(metadata);
		} catch (Exception ex) {
			return "{}";
		}
	}

	private BookingResponse resolveBooking(String bookingId) {
		try {
			var response = bookingClient.getBookingById(bookingId);
			return response == null ? null : response.getResult();
		} catch (Exception ex) {
			log.warn("Failed to fetch booking {} for notification: {}", bookingId, ex.getMessage());
			return null;
		}
	}

	private TripResponse resolveTrip(String tripId) {
		try {
			var response = tripClient.getTripById(tripId);
			return response == null ? null : response.getResult();
		} catch (Exception ex) {
			log.warn("Failed to fetch trip {} for notification: {}", tripId, ex.getMessage());
			return null;
		}
	}

	private int resolveTimeoutMinutes(String key, int defaultMinutes) {
		try {
			var response = bookingClient.getPublicTimeouts();
			if (response != null && response.getResult() != null && response.getResult().containsKey(key)) {
				Integer val = response.getResult().get(key);
				if (val != null && val > 0) {
					return val;
				}
			}
		} catch (Exception ex) {
			log.warn("Failed to fetch dynamic timeout config {}: {}", key, ex.getMessage());
		}
		return defaultMinutes;
	}

	private static String formatDurationVi(int minutes) {
		if (minutes >= 60) {
			int hours = minutes / 60;
			int rem = minutes % 60;
			return rem == 0 ? (hours + " tiếng") : (hours + " tiếng " + rem + " phút");
		}
		return minutes + " phút";
	}

	@DltHandler
	public void handleDlt(ConsumerRecord<String, String> record, Exception ex) {
		log.error("[DLT][notification-service] Message permanently failed after all retries. " +
				"MANUAL INTERVENTION REQUIRED! topic={}, offset={}, payload={}, error={}",
				record.topic(), record.offset(), record.value(), ex.getMessage());
	}
}
