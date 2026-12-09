package com.example.demo.controller;

import com.example.demo.dto.request.auth.*;
import com.example.demo.dto.response.ApiResponse;
import com.example.demo.dto.response.auth.AuthenticationResponse;
import com.example.demo.dto.response.user.UserResponse;
import com.example.demo.service.AuthenticationService;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;

import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.web.bind.annotation.*;

import lombok.extern.slf4j.Slf4j;

@Slf4j
@RestController
@RequestMapping("/auth")
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class AuthenticationController {

    AuthenticationService authenticationService;
    com.example.demo.service.EmailChangeService emailChangeService;
    RedisTemplate<String, Object> redisTemplate;


    @PostMapping("/register")
    public ApiResponse<UserResponse> registerAccount(@RequestBody AccountRegisterRequest request) throws Exception {
        log.info("Processing registration request for email: {}", request.getEmail());
        return ApiResponse.<UserResponse>builder()
                .result(authenticationService.registerAccount(request))
                .message("Register account successfully")
                .build();
    }

    @GetMapping("/verification")
    public ApiResponse<String> verifyAccount(@RequestParam("token") String token) {
        authenticationService.verifyAccount(token);
        return ApiResponse.<String>builder()
                .message("Verify account successfully")
                .build();
    }

    /** Mở từ link trong email: xác nhận đổi sang email mới. */
    @GetMapping("/email-change/confirm")
    public ApiResponse<String> confirmEmailChange(@RequestParam("token") String token) {
        emailChangeService.confirmEmailChange(token);
        return ApiResponse.<String>builder()
                .message("Đổi email thành công")
                .build();
    }

    @PostMapping("/authentication")
    public ApiResponse<AuthenticationResponse> login(@RequestBody AuthenticationRequest request){
        log.info("Processing login request for user: {}", request.getEmail());
        return ApiResponse.<AuthenticationResponse>builder()
                .result(authenticationService.authenticate(request))
                .message("Login successfully")
                .build();
    }

    @PostMapping("/logout")
    public ApiResponse<Void > logout(@RequestBody LogoutRequest request){
        authenticationService.logout(request);
        return ApiResponse.<Void>builder()
                .message("Logout successfully")
                .build();
    }

    @PostMapping("/refresh-token")
    public ApiResponse<AuthenticationResponse> refreshToken(@RequestBody RefreshRequest refreshToken){
        return ApiResponse.<AuthenticationResponse>builder()
                .result(authenticationService.refreshToken(refreshToken))
                .message("Refresh token successfully")
                .build();
    }

    @PostMapping("/request-otp")
    public ApiResponse<Void> requestOtp(@RequestBody SendOtpRequest request) {
        authenticationService.requestOtp(request);
        return ApiResponse.<Void>builder()
                .message("OTP has been send successfully")
                .build();
    }

    @PostMapping("/change-password")
    public ApiResponse<Void> changePassword(@RequestBody ChangePasswordRequest request) {
        authenticationService.changePassword(request);
        return ApiResponse.<Void>builder()
                .message("Change password successfully")
                .build();
    }

    @PostMapping("/forgot-password")
    public ApiResponse<Void> forgotPassword(@RequestBody ForgotPasswordRequest request) {
        authenticationService.forgotPassword(request);
        return ApiResponse.<Void>builder()
                .message("Mật khẩu mới đã được gửi về email của bạn")
                .build();
    }


    @GetMapping("/set")
    public ApiResponse<String> set() {
        redisTemplate.opsForValue().set("key", "value");
        return ApiResponse.<String>builder()
                .result("OK")
                .message("Set value successfully")
                .build();
    }



}
