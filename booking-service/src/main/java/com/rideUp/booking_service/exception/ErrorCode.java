package com.rideUp.booking_service.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
public enum ErrorCode {
    UNCATEGOEIZED_EXCEPTION(9999, "Uncategorized error", HttpStatus.INTERNAL_SERVER_ERROR),

    // Authentication & Authorization
    UNAUTHENTICATED(1006, "User is not authenticated", HttpStatus.UNAUTHORIZED),
    UNAUTHORIZED(1007, "User does not have permission", HttpStatus.FORBIDDEN),
    INVALID_OR_EXPIRED_TOKEN(1010, "Token has been expired or is invalid", HttpStatus.BAD_REQUEST),

    // Booking related errors
    BOOKING_NOT_FOUND(6001, "Booking not found", HttpStatus.NOT_FOUND),
    BOOKING_ALREADY_CONFIRMED(6002, "Booking is already confirmed", HttpStatus.BAD_REQUEST),
    BOOKING_ALREADY_CANCELLED(6003, "Booking is already cancelled", HttpStatus.BAD_REQUEST),
    BOOKING_EXPIRED(6004, "Booking has expired", HttpStatus.BAD_REQUEST),
    BOOKING_NOT_PENDING(6010, "Booking is not in pending state", HttpStatus.BAD_REQUEST),
    INVALID_SEAT_COUNT(6005, "Seat count must be greater than zero", HttpStatus.BAD_REQUEST),
    INVALID_PAYMENT_METHOD(6006, "Invalid payment method selected", HttpStatus.BAD_REQUEST),
    INVALID_PICKUP_STOP(6007, "Invalid pickup stop selection", HttpStatus.BAD_REQUEST),
    INVALID_DROPOFF_STOP(6008, "Invalid dropoff stop selection", HttpStatus.BAD_REQUEST),
    BOOKING_CODE_ALREADY_EXISTS(6009, "Booking code already exists (idempotency)", HttpStatus.CONFLICT),

    // Trip related errors
    TRIP_NOT_FOUND(5001, "Trip not found", HttpStatus.NOT_FOUND),
    SEAT_NOT_AVAILABLE(5003, "Not enough available seats", HttpStatus.BAD_REQUEST),
    VERSION_CONFLICT(5004, "Trip was updated, please retry", HttpStatus.CONFLICT),
    TRIP_SERVICE_UNAVAILABLE(5005, "Trip service is currently unavailable", HttpStatus.SERVICE_UNAVAILABLE),
    TRIP_ALREADY_STARTED(5006, "Trip has already started. Cannot approve new bookings.", HttpStatus.BAD_REQUEST),
    TRIP_DEPARTURE_TOO_SOON(5007, "Chuyến xe sắp khởi hành, đã quá thời hạn đặt chỗ mới.", HttpStatus.BAD_REQUEST),

    // Payment related errors
    PAYMENT_SERVICE_ERROR(7001, "Payment service error occurred", HttpStatus.SERVICE_UNAVAILABLE),
    PAYMENT_FAILED(7002, "Payment processing failed", HttpStatus.BAD_REQUEST),
    INVALID_TRANSACTION_ID(7003, "Invalid transaction ID", HttpStatus.BAD_REQUEST),

    // Wallet / Debt errors
    ACCOUNT_BLOCKED_DUE_TO_DEBT(8001, "Your account is temporarily blocked. Please clear your debt to continue.", HttpStatus.FORBIDDEN),
    DUPLICATE_BOOKING(6011, "Bạn đã có vé đang hoạt động cho chuyến xe này. Không thể đặt thêm.", HttpStatus.BAD_REQUEST),
    DRIVER_STRIPE_NOT_ONBOARDED(6012, "Tài xế chưa kích hoạt cổng thanh toán Stripe Connect để nhận tiền trực tuyến", HttpStatus.BAD_REQUEST),

    // Booking Modification errors (REQ-P3-01)
    MODIFICATION_NOT_FOUND(6013, "Yêu cầu chỉnh sửa chuyến đi không tồn tại", HttpStatus.NOT_FOUND),
    MODIFICATION_ALREADY_PENDING(6014, "Đơn đặt xe đang có yêu cầu chỉnh sửa chờ tài xế duyệt", HttpStatus.BAD_REQUEST),
    MAX_MODIFICATIONS_EXCEEDED(6015, "Đơn đặt xe đã đạt giới hạn tối đa 2 lần chỉnh sửa", HttpStatus.BAD_REQUEST),
    MODIFICATION_CUTOFF_EXCEEDED(6016, "Chỉ được phép gửi yêu cầu chỉnh sửa trước giờ khởi hành tối thiểu 2 tiếng", HttpStatus.BAD_REQUEST),
    MODIFICATION_INVALID_STATUS(6017, "Trạng thái đơn đặt xe không hợp lệ để yêu cầu chỉnh sửa (chỉ hỗ trợ vé Đã xác nhận)", HttpStatus.BAD_REQUEST),
    MODIFICATION_ALREADY_RESOLVED(6018, "Yêu cầu chỉnh sửa đã được xử lý hoặc đã hết hạn", HttpStatus.BAD_REQUEST),
    CANCELLATION_CUTOFF_EXCEEDED(6019, "Đã quá mốc thời gian cho phép tự hủy vé trước giờ khởi hành", HttpStatus.BAD_REQUEST),

    // ADM-FEAT-01/03
    DRIVER_REPUTATION_TOO_LOW(6020, "Điểm uy tín của bạn thấp hơn ngưỡng tối thiểu để nhận chuyến", HttpStatus.FORBIDDEN),
    INVALID_TIMEOUT_CONFIG(6021, "Giá trị timeout nằm ngoài giới hạn cho phép", HttpStatus.BAD_REQUEST),
    TIMEOUT_CONFIG_NOT_FOUND(6022, "Không tìm thấy mã cấu hình timeout", HttpStatus.NOT_FOUND),
    DRIVER_CCCD_NOT_FOUND(6023, "Không tìm thấy tài xế với số CCCD đã nhập", HttpStatus.NOT_FOUND);

    private Integer code;
    private String message;
    private HttpStatus httpStatus;

    private ErrorCode(Integer code, String message, HttpStatus httpStatus) {
        this.code = code;
        this.message = message;
        this.httpStatus = httpStatus;
    }
}