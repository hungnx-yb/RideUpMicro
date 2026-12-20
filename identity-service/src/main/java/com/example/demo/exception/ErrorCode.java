package com.example.demo.exception;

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
    DRIVER_OPERATING_PROVINCES_EXCEED_LIMIT(2008, "You can only select up to 5 operating provinces", HttpStatus.BAD_REQUEST),
    FACE_ALREADY_ENROLLED(2009, "Driver face is already registered", HttpStatus.BAD_REQUEST),
    FACE_NOT_ENROLLED(2010, "Driver face is not enrolled yet. Please complete face registration.", HttpStatus.BAD_REQUEST),
    FACE_VERIFICATION_FAILED(2011, "Face verification failed. Face does not match registered driver profile.", HttpStatus.BAD_REQUEST),
    FACE_SPOOF_DETECTED(2012, "Spoofed or fake face detected. Please use live camera.", HttpStatus.BAD_REQUEST),
    AI_SERVICE_ERROR(2013, "AI face verification service is unavailable or encountered an error.", HttpStatus.SERVICE_UNAVAILABLE),
    CUSTOMER_PHONE_ALREADY_USED(1018, "Số điện thoại đã tồn tại", HttpStatus.BAD_REQUEST),
    DRIVER_PHONE_ALREADY_USED(2015, "Số điện thoại đã được dùng cho một tài khoản tài xế khác đang hoạt động", HttpStatus.BAD_REQUEST),
    DRIVER_AVATAR_CHANGE_NOT_ALLOWED(2016, "Tài xế không được tự thay đổi ảnh đại diện", HttpStatus.FORBIDDEN),
    DRIVER_SUSPENDED(2017, "Tài khoản tài xế đang bị tạm khóa", HttpStatus.FORBIDDEN),
    DRIVER_NOT_SUSPENDED(2018, "Tài khoản tài xế không ở trạng thái tạm khóa", HttpStatus.BAD_REQUEST),
    FACE_NOT_MATCH_ID_CARD(2014, "Khuôn mặt quét eKYC không khớp với ảnh chân dung trên thẻ CCCD. Vui lòng quét khuôn mặt chính chủ.", HttpStatus.BAD_REQUEST),
    
    // Vehicle related errors
    VEHICLE_ALREADY_REGISTERED(3001, "You already have a vehicle registered", HttpStatus.BAD_REQUEST),
    VEHICLE_NOT_FOUND(3002, "Vehicle not found", HttpStatus.NOT_FOUND),
    PLATE_NUMBER_ALREADY_USED(3003, "This plate number is already registered", HttpStatus.BAD_REQUEST),
    REGISTRATION_EXPIRED(3004, "Vehicle registration has expired", HttpStatus.BAD_REQUEST),
    INSURANCE_EXPIRED(3005, "Vehicle insurance has expired", HttpStatus.BAD_REQUEST),
    NO_DOCUMENT_TO_UPDATE(3006, "No document information provided to update", HttpStatus.BAD_REQUEST),
    VEHICLE_ALREADY_APPROVED(3007, "Vehicle is already approved", HttpStatus.BAD_REQUEST),
    VEHICLE_NOT_PENDING(3008, "Vehicle is not in pending status", HttpStatus.BAD_REQUEST),

    // Commission Configuration
    INVALID_COMMISSION_CONFIG(4001, "Invalid commission rate configuration. Conditions: 0 < minRate <= baseRate <= maxRate <= 0.5 (50%)", HttpStatus.BAD_REQUEST),
    BOOKING_NOT_FOUND(4002, "Booking not found with the provided code", HttpStatus.NOT_FOUND),
    BOOKING_COMMISSION_NOT_FOUND(4003, "Không tìm thấy giao dịch hoa hồng phù hợp với tài xế và mã đặt chỗ này", HttpStatus.BAD_REQUEST),
    BOOKING_ALREADY_ADJUSTED(4004, "Mã đặt chỗ này đã được điều chỉnh công nợ trước đó", HttpStatus.BAD_REQUEST);

    private Integer code;
    private String message;
    private HttpStatus httpStatus;

    private ErrorCode(Integer code, String message, HttpStatus httpStatus) {
        this.code = code;
        this.message = message;
        this.httpStatus = httpStatus;
    }
}