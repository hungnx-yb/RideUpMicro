package com.rideup.trip_service.exception;


import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
public enum ErrorCode {
    UNCATEGOEIZED_EXCEPTION(9999, "Uncategized error", HttpStatus.INTERNAL_SERVER_ERROR),
    USER_EXISTED(1001, "User already exists", HttpStatus.BAD_REQUEST),
    USER_NAME_WRONG(1002, "Username must be at least {min} characters", HttpStatus.BAD_REQUEST),
    PASSWORD_WRONG(1003, "Password must be at least {min} characters", HttpStatus.BAD_REQUEST),
    INVALID_KEY(1004, "Invalid message key", HttpStatus.BAD_REQUEST),
    USER_NOT_EXISTED(1005, "User does not exist", HttpStatus.NOT_FOUND),
    UNAUTHENTICATED(1006, "Unauthicated", HttpStatus.UNAUTHORIZED),
    UNAUTHORIZED(1007, "You do not have permision", HttpStatus.FORBIDDEN),
    INVALID_DOB(1008, "Your age must be at least {min}", HttpStatus.BAD_REQUEST),
    EMAIL_EXISTED(1009,"Email is already used with another account", HttpStatus.BAD_REQUEST),
    INVALID_OR_EXPIRED_TOKEN(1010,"Your token has been expired" ,HttpStatus.BAD_REQUEST ),
    CONVERSATION_NOT_FOUND(1012,"Conversation hasn't been found" ,HttpStatus.NOT_FOUND ),
    PARTNER_NOT_FOUND(1013,"Partner has been not found" ,HttpStatus.NOT_FOUND ),
    PASSWORD_NOT_CORRECT(1017,"Password is not correct" ,HttpStatus.BAD_REQUEST ),

    // Driver related errors
    DRIVER_ALREADY_REGISTERED(2001, "You already have a driver profile", HttpStatus.BAD_REQUEST),
    DRIVER_PROFILE_NOT_FOUND(2002, "Driver profile not found", HttpStatus.NOT_FOUND),
    CCCD_ALREADY_USED(2003, "This CCCD number is already registered", HttpStatus.BAD_REQUEST),
    GPLX_ALREADY_USED(2004, "This GPLX number is already registered", HttpStatus.BAD_REQUEST),
    GPLX_EXPIRED(2005, "Your GPLX has expired", HttpStatus.BAD_REQUEST),
    CANNOT_UPDATE_APPROVED_DRIVER(2006, "Cannot update approved driver profile. Please contact support.", HttpStatus.BAD_REQUEST),
    DRIVER_NOT_APPROVED(2007, "Your driver profile must be approved before registering a vehicle", HttpStatus.BAD_REQUEST),

    // Vehicle related errors
    VEHICLE_ALREADY_REGISTERED(3001, "You already have a vehicle registered", HttpStatus.BAD_REQUEST),
    VEHICLE_NOT_FOUND(3002, "Vehicle not found", HttpStatus.NOT_FOUND),
    PLATE_NUMBER_ALREADY_USED(3003, "This plate number is already registered", HttpStatus.BAD_REQUEST),
    REGISTRATION_EXPIRED(3004, "Vehicle registration has expired", HttpStatus.BAD_REQUEST),
    INSURANCE_EXPIRED(3005, "Vehicle insurance has expired", HttpStatus.BAD_REQUEST),
    NO_DOCUMENT_TO_UPDATE(3006, "No document information provided to update", HttpStatus.BAD_REQUEST),
    VEHICLE_ALREADY_APPROVED(3007, "Vehicle is already approved", HttpStatus.BAD_REQUEST),
    VEHICLE_NOT_PENDING(3008, "Vehicle is not in pending status", HttpStatus.BAD_REQUEST),
    VEHICLE_NOT_VERIFIED(3009, "Phương tiện của bạn chưa được phê duyệt hoặc chưa kích hoạt hoạt động", HttpStatus.BAD_REQUEST),

    // Route related errors
    ROUTE_NOT_FOUND(4001, "Route not found", HttpStatus.NOT_FOUND),
    ROUTE_ALREADY_EXISTS(4002, "Route already exists with this start and end province", HttpStatus.BAD_REQUEST),
    ROUTE_START_END_MUST_BE_DIFFERENT(4003, "Start province and end province must be different", HttpStatus.BAD_REQUEST),

    // Location validation errors
    INVALID_PROVINCE_ID(4004, "Province does not exist", HttpStatus.BAD_REQUEST),
    LOCATION_SERVICE_UNAVAILABLE(4005, "Location service is unavailable", HttpStatus.SERVICE_UNAVAILABLE),

    // Trip / seat errors
    TRIP_NOT_FOUND(5001, "Trip not found", HttpStatus.NOT_FOUND),
    INVALID_SEAT_COUNT(5002, "Seat count must be greater than zero", HttpStatus.BAD_REQUEST),
    SEAT_NOT_AVAILABLE(5003, "Not enough available seats", HttpStatus.BAD_REQUEST),
    VERSION_CONFLICT(5004, "Trip was updated, please retry", HttpStatus.CONFLICT),
    
    // Marketplace errors
    TRIP_REQUEST_NOT_FOUND(5101, "Trip request not found", HttpStatus.NOT_FOUND),
    TRIP_REQUEST_INVITATION_NOT_FOUND(5102, "Invitation not found", HttpStatus.NOT_FOUND),
    INVITATION_ALREADY_SENT(5103, "Bạn đã gửi lời mời cho yêu cầu tìm xe này rồi, không thể gửi trùng.", HttpStatus.BAD_REQUEST),
    REQUEST_NOT_OPEN(5104, "This trip request is no longer open", HttpStatus.BAD_REQUEST),
    NOT_YOUR_REQUEST(5105, "You do not own this trip request", HttpStatus.FORBIDDEN),
    DEPARTURE_TIME_TOO_SOON(5106, "Departure time must be at least 30 minutes from now", HttpStatus.BAD_REQUEST),
    DUPLICATE_TRIP_REQUEST(5107, "You already have an open trip request for this route and time", HttpStatus.BAD_REQUEST),
    CUSTOMER_ALREADY_HAS_BOOKING(5108, "You already have a confirmed booking for this time slot", HttpStatus.BAD_REQUEST),
    TRIP_REQUEST_EXPIRED(5109, "This trip request has expired", HttpStatus.BAD_REQUEST),
    TRIP_NOT_AVAILABLE(5110, "Your trip is not available for sending invitations", HttpStatus.BAD_REQUEST),
    TOO_MANY_PENDING_INVITATIONS(5111, "This trip request has reached the maximum number of pending invitations", HttpStatus.BAD_REQUEST),

    // Wallet / Debt errors
    ACCOUNT_BLOCKED_DUE_TO_DEBT(6001, "Your account is temporarily blocked. Please clear your debt to continue.", HttpStatus.FORBIDDEN),
    CANNOT_CANCEL_STARTED_TRIP(5007, "Chuyến xe đã bắt đầu di chuyển, không thể huỷ chuyến.", HttpStatus.BAD_REQUEST),
    SEAT_EXCEEDS_CAPACITY(5008, "Số ghế tạo chuyến không được vượt quá số ghế đăng ký của xe", HttpStatus.BAD_REQUEST),
    CANNOT_START_WITHOUT_PASSENGERS(5009, "Chuyến đi chưa có hành khách nào. Vui lòng duyệt ít nhất 1 khách trước khi bắt đầu chuyến.", HttpStatus.BAD_REQUEST),

    // ADM-FEAT-01 / ADM-FEAT-05
    DRIVER_REPUTATION_TOO_LOW(6002, "Điểm uy tín của bạn thấp hơn ngưỡng tối thiểu để nhận chuyến", HttpStatus.FORBIDDEN),
    FARE_OUT_OF_RANGE(5201, "Giá vé không nằm trong khung giá cước cho phép của tuyến", HttpStatus.BAD_REQUEST),
    INVALID_FARE_BOUNDARY(5202, "Cấu hình khung giá không hợp lệ: 0 < giá sàn <= giá trần", HttpStatus.BAD_REQUEST);

    private Integer code;
    private String message;
    private HttpStatus httpStatus;

    private ErrorCode(Integer code, String message, HttpStatus httpStatus) {
        this.code = code;
        this.message = message;
        this.httpStatus = httpStatus;
    }
}