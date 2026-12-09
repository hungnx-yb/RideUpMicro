package com.example.demo.service;

import com.example.demo.constant.RedisKeyTTL;
import com.example.demo.constant.RedisPrefixKeyConstant;
import com.example.demo.dto.request.auth.*;
import com.example.demo.dto.response.auth.AuthenticationResponse;
import com.example.demo.dto.response.user.UserResponse;
import com.example.demo.entity.DriverProfile;
import com.example.demo.entity.RefreshToken;
import com.example.demo.entity.User;
import com.example.demo.enums.DriverStatus;
import com.example.demo.enums.Role;
import com.example.demo.exception.AppException;
import com.example.demo.exception.ErrorCode;
import com.example.demo.repository.RefreshTokenRepository;
import com.example.demo.repository.UserRepository;
import com.nimbusds.jose.*;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jwt.JWTClaimsSet;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.experimental.NonFinal;
import lombok.extern.slf4j.Slf4j;
import org.modelmapper.ModelMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.CollectionUtils;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class AuthenticationService {
    UserRepository userRepository;
    RefreshTokenRepository refreshTokenRepository;
    RedisTemplate<String, Object> redisTemplate;
    MailService mailService;
    UserService userService;
    private final ModelMapper modelMapper;

    @NonFinal
    @Value("${jwt.signerKey}")
    protected String SIGNER_KEY;

    @NonFinal
    @Value("${jwt.valid-duration}")
    protected long VALID_DURATION;


    @NonFinal
    @Value("${jwt.refreshable-duration}")
    protected Long REFRESHABLE_DURATION;

    public UserResponse  registerAccount(AccountRegisterRequest request) throws Exception {
        PasswordEncoder passwordEncoder = new BCryptPasswordEncoder(10);

        String requestedRole = request.getRole();
        Role role = requestedRole == null || requestedRole.isBlank()
                ? Role.CUSTOMER
                : Role.valueOf(requestedRole.toUpperCase());
        // Email chỉ cần duy nhất trong cùng loại tài khoản: đăng ký tài xế không bị chặn bởi tài khoản khách hàng và ngược lại
        if (userRepository.existsByEmailAndRole(request.getEmail(), role)) {
            throw new AppException(ErrorCode.EMAIL_EXISTED);
        }
        User user = modelMapper.map(request, User.class);
        if (request.getPhoneNumber() != null && !request.getPhoneNumber().isBlank()) {
            user.setPhoneNumber(request.getPhoneNumber());
        }
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setRoles(new HashSet<>(Collections.singletonList(role)));
        user.setVerified(false);

        userRepository.save(user);

        String token = UUID.randomUUID().toString();
        redisTemplate.opsForValue().set(RedisPrefixKeyConstant.ACTIVE_ACCOUNT+token, user.getId(), RedisKeyTTL.ACTIVE_ACCOUNT_TTL);

        mailService.sendVerificationEmail(user.getEmail(), token, user.getFullName());

        return modelMapper.map(user, UserResponse.class);
    }

    public void verifyAccount(String token) {
        String redisKey = RedisPrefixKeyConstant.ACTIVE_ACCOUNT + token;
        String userId = (String)redisTemplate.opsForValue().get(redisKey);
        if (userId == null) {
            throw new AppException(ErrorCode.INVALID_OR_EXPIRED_TOKEN);
        }
        User user = userRepository.findById(userId).orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
        user.setVerified(true);
        userRepository.save(user);
        redisTemplate.delete(redisKey);
    }


    /** Tài xế bị admin tạm khóa: chặn đăng nhập, báo lý do và hướng dẫn liên hệ. */
    private void ensureDriverNotSuspended(User user) {
        if (user.getRoles() == null || !user.getRoles().contains(Role.DRIVER)) return;
        DriverProfile profile = user.getDriverProfile();
        if (profile == null || profile.getStatus() != DriverStatus.SUSPENDED) return;
        String reason = profile.getRejectionReason();
        String message = "Tài khoản của bạn đang bị tạm khóa"
                + (reason != null && !reason.isBlank() ? ". Lý do: " + reason.trim() : "")
                + ".\nVui lòng liên hệ tổng đài 1900 1900 hoặc tới văn phòng để được hỗ trợ.";
        throw new AppException(ErrorCode.DRIVER_SUSPENDED, message);
    }

    public AuthenticationResponse authenticate(AuthenticationRequest request) {
        PasswordEncoder passwordEncoder = new BCryptPasswordEncoder(10);
        List<User> candidates = userRepository.findAllByEmailAndVerifiedIsTrue(request.getEmail());
        if (candidates.isEmpty()) throw new AppException(ErrorCode.USER_NOT_EXISTED);

        // Chọn đúng tài khoản theo app đang đăng nhập (1 email có thể có cả tài khoản khách hàng và tài xế)
        User user;
        if (request.getRole() != null && !request.getRole().isEmpty()) {
            Role requiredRole;
            try {
                requiredRole = Role.valueOf(request.getRole().toUpperCase());
            } catch (IllegalArgumentException e) {
                throw new AppException(ErrorCode.UNAUTHORIZED);
            }
            // Ngăn tài xế login app customer và ngược lại
            user = candidates.stream()
                    .filter(u -> u.getRoles() != null && u.getRoles().contains(requiredRole))
                    .findFirst()
                    .orElseThrow(() -> new AppException(ErrorCode.UNAUTHORIZED));
        } else if (candidates.size() == 1) {
            user = candidates.get(0);
        } else {
            // Không gửi role (web admin): ưu tiên tài khoản ADMIN
            user = candidates.stream()
                    .filter(u -> u.getRoles() != null && u.getRoles().contains(Role.ADMIN))
                    .findFirst()
                    .orElseThrow(() -> new AppException(ErrorCode.UNAUTHORIZED));
        }

        boolean authenticated = passwordEncoder.matches(request.getPassword(), user.getPassword());
        if (!authenticated) throw new AppException(ErrorCode.PASSWORD_NOT_CORRECT);
        ensureDriverNotSuspended(user);

        var token = generateToken(user);
        redisTemplate.opsForValue().set(
                RedisPrefixKeyConstant.TOKEN + token,
                user.getId(),
                RedisKeyTTL.TOKEN_TTL
        );

        String rawRefreshToken = UUID.randomUUID().toString();
        String hashedToken = hashToken(rawRefreshToken);
        RefreshToken refreshTokenEntity = RefreshToken.builder()
                .token(hashedToken)
                .user(user)
                .expiresAt(
                        LocalDateTime.now()
                                .plusSeconds(REFRESHABLE_DURATION)
                )
                .isRevoked(false)
                .build();
        refreshTokenRepository.save(refreshTokenEntity);

        return AuthenticationResponse.builder()
                .token(token)
                .refreshToken(rawRefreshToken)
                .authenticated(true)
                .user(modelMapper.map(user, UserResponse.class))
                .build();
    }


    private String generateToken(User user) {
        JWSHeader header = new JWSHeader(JWSAlgorithm.HS512);

        JWTClaimsSet jwtClaimsSet = new JWTClaimsSet.Builder()
                .subject(user.getId())
                .issuer("rideUp.com")
                .issueTime(new Date())
                .expirationTime(new Date(
                        Instant.now().plus(VALID_DURATION, ChronoUnit.SECONDS).toEpochMilli()))
                .jwtID(UUID.randomUUID().toString())
                .claim("scope", buildScope(user))
                .build();

        Payload payload = new Payload(jwtClaimsSet.toJSONObject());

        JWSObject jwsObject = new JWSObject(header, payload);

        try {
            jwsObject.sign(new MACSigner(SIGNER_KEY.getBytes()));
            return jwsObject.serialize();
        } catch (JOSEException e) {
            log.error("Cannot create token", e);
            throw new RuntimeException(e);
        }
    }

    private String buildScope(User user) {
        StringJoiner stringJoiner = new StringJoiner(",");

        if (!CollectionUtils.isEmpty(user.getRoles())) {
            user.getRoles().forEach(role -> {
                stringJoiner.add("ROLE_" + role.name());
            });
        }

        return stringJoiner.toString();
    }

    @Transactional
    public void logout(LogoutRequest request) {

        redisTemplate.delete(RedisPrefixKeyConstant.TOKEN + request.getToken());

        String hashed = hashToken(request.getRefreshToken());

        refreshTokenRepository
                .findByTokenAndIsRevokedFalseAndExpiresAtAfter(
                        hashed,
                        LocalDateTime.now()
                )
                .ifPresent(token -> {
                    token.setIsRevoked(true);
                    refreshTokenRepository.save(token);
                });
    }

    @Transactional
    public AuthenticationResponse refreshToken(RefreshRequest request) {

        String hashedToken = hashToken(request.getRefreshToken());

        RefreshToken oldToken =
                refreshTokenRepository
                        .findByTokenAndIsRevokedFalseAndExpiresAtAfter(
                                hashedToken,
                                LocalDateTime.now()
                        )
                        .orElseThrow(() ->
                                new AppException(ErrorCode.INVALID_OR_EXPIRED_TOKEN));

        User user = oldToken.getUser();

        oldToken.setIsRevoked(true);
        refreshTokenRepository.save(oldToken);

        String newRawToken = UUID.randomUUID().toString();

        RefreshToken newToken = RefreshToken.builder()
                .token(hashToken(newRawToken))
                .user(user)
                .expiresAt(LocalDateTime.now().plusSeconds(REFRESHABLE_DURATION))
                .isRevoked(false)
                .build();

        refreshTokenRepository.save(newToken);

        String newAccessToken = generateToken(user);

        redisTemplate.opsForValue().set(
                RedisPrefixKeyConstant.TOKEN + newAccessToken,
                user.getId(),
                RedisKeyTTL.TOKEN_TTL
        );

        return AuthenticationResponse.builder()
                .token(newAccessToken)
                .refreshToken(newRawToken)
                .authenticated(true)
                .build();
    }

    public void requestOtp(SendOtpRequest request) {
        User user = userService.getCurrentUser();
        PasswordEncoder passwordEncoder = new BCryptPasswordEncoder(10);
        boolean authenticated = passwordEncoder.matches(request.getPassword(), user.getPassword());
        if (!authenticated) throw new AppException(ErrorCode.PASSWORD_NOT_CORRECT);
        String otp = String.valueOf(100000 + new Random().nextInt(900000));
        redisTemplate.opsForValue().set(
                RedisPrefixKeyConstant.OTP_CHANGE_PASSWORD + user.getId(),
                otp,
                RedisKeyTTL.OTP_CHANGE_PASSWORD_TTL
        );
        mailService.sendOtpChangePasswordEmail(user.getEmail(), otp, user.getFullName());
    }

    @Transactional
    public void changePassword(ChangePasswordRequest request) {
        User user = userService.getCurrentUser();
        String cachedOtp = (String) redisTemplate.opsForValue().get(RedisPrefixKeyConstant.OTP_CHANGE_PASSWORD + user.getId());
        if (cachedOtp == null || !cachedOtp.equals(request.getOtp())) {
            throw new AppException(ErrorCode.INVALID_OR_EXPIRED_TOKEN);
        }
        PasswordEncoder passwordEncoder = new BCryptPasswordEncoder(10);
        user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        userRepository.save(user);
        redisTemplate.delete(RedisPrefixKeyConstant.OTP_CHANGE_PASSWORD + user.getId());
        refreshTokenRepository.revokeAllByUser(user);
    }

    @Transactional
    public void forgotPassword(ForgotPasswordRequest request) {
        if (request == null || request.getEmail() == null || request.getEmail().isBlank()) {
            throw new AppException(ErrorCode.USER_NOT_EXISTED);
        }

        String email = request.getEmail().trim();
        List<User> candidates = userRepository.findAllByEmailAndVerifiedIsTrue(email);
        if (candidates.isEmpty()) {
            throw new AppException(ErrorCode.USER_NOT_EXISTED);
        }

        Role targetRole = Role.DRIVER;
        if (request.getRole() != null && !request.getRole().isBlank()) {
            try {
                targetRole = Role.valueOf(request.getRole().trim().toUpperCase());
            } catch (IllegalArgumentException e) {
                throw new AppException(ErrorCode.UNAUTHORIZED);
            }
        }

        Role finalRole = targetRole;
        User user = candidates.stream()
                .filter(u -> u.getRoles() != null && u.getRoles().contains(finalRole))
                .findFirst()
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));

        String newPassword = generateRandomPassword(10);
        PasswordEncoder passwordEncoder = new BCryptPasswordEncoder(10);
        user.setPassword(passwordEncoder.encode(newPassword));
        userRepository.save(user);
        refreshTokenRepository.revokeAllByUser(user);

        mailService.sendNewPasswordEmail(user.getEmail(), newPassword, user.getFullName());
    }

    private String generateRandomPassword(int length) {
        final String chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
        SecureRandom random = new SecureRandom();
        StringBuilder sb = new StringBuilder(length);
        for (int i = 0; i < length; i++) {
            sb.append(chars.charAt(random.nextInt(chars.length())));
        }
        return sb.toString();
    }

    @Scheduled(cron = "0 0 2 * * ?")
    @Transactional
    public void cleanupExpiredTokens() {
        refreshTokenRepository.deleteExpiredTokens(LocalDateTime.now());
    }

    private String hashToken(String token) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(token.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(hash);
        } catch (Exception e) {
            throw new RuntimeException("Cannot hash token", e);
        }
    }
}

