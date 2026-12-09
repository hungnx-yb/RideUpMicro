package com.example.demo.service;

import com.example.demo.constant.RedisKeyTTL;
import com.example.demo.constant.RedisPrefixKeyConstant;
import com.example.demo.entity.User;
import com.example.demo.enums.Role;
import com.example.demo.exception.AppException;
import com.example.demo.exception.ErrorCode;
import com.example.demo.repository.UserRepository;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/**
 * Đổi email qua link xác nhận: email mới chỉ được lưu khi người dùng bấm link gửi tới chính email đó.
 * Token lưu trong Redis (24 giờ), giá trị "userId|emailMới".
 */
@Slf4j
@Service
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class EmailChangeService {

    private static final String SEPARATOR = "|";

    UserRepository userRepository;
    MailService mailService;
    RedisTemplate<String, Object> redisTemplate;

    public void requestEmailChange(User user, String newEmail) {
        String token = UUID.randomUUID().toString();
        redisTemplate.opsForValue().set(
                RedisPrefixKeyConstant.CHANGE_EMAIL + token,
                user.getId() + SEPARATOR + newEmail,
                RedisKeyTTL.CHANGE_EMAIL_TTL);
        try {
            mailService.sendChangeEmailConfirmation(newEmail, token, user.getFullName());
        } catch (Exception e) {
            redisTemplate.delete(RedisPrefixKeyConstant.CHANGE_EMAIL + token);
            log.error("Không gửi được email xác nhận đổi email cho user {}: {}", user.getId(), e.getMessage());
            throw new AppException(ErrorCode.UNCATEGOEIZED_EXCEPTION, "Không gửi được email xác nhận. Vui lòng thử lại sau.");
        }
        log.info("User {} yêu cầu đổi email, đã gửi link xác nhận", user.getId());
    }

    @Transactional
    public void confirmEmailChange(String token) {
        String redisKey = RedisPrefixKeyConstant.CHANGE_EMAIL + token;
        Object value = redisTemplate.opsForValue().get(redisKey);
        if (value == null) {
            throw new AppException(ErrorCode.INVALID_OR_EXPIRED_TOKEN);
        }
        String raw = value.toString();
        int idx = raw.indexOf(SEPARATOR);
        String userId = raw.substring(0, idx);
        String newEmail = raw.substring(idx + 1);

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
        // Kiểm tra lại: trong lúc chờ xác nhận email có thể đã bị tài khoản cùng loại khác dùng
        for (Role role : user.getRoles()) {
            if (userRepository.existsByEmailAndRole(newEmail, role)) {
                redisTemplate.delete(redisKey);
                throw new AppException(ErrorCode.EMAIL_EXISTED);
            }
        }
        user.setEmail(newEmail);
        userRepository.save(user);
        redisTemplate.delete(redisKey);
        log.info("User {} đã xác nhận đổi email", userId);
    }
}
