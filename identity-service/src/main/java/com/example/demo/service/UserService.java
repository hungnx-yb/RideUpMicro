package com.example.demo.service;
import com.example.demo.constant.StoragePrefixConstant;
import com.example.demo.dto.request.user.UserAvatarRequest;
import com.example.demo.dto.request.user.UserInforRequest;
import com.example.demo.dto.response.user.UserResponse;
import com.example.demo.entity.User;
import com.example.demo.exception.AppException;
import com.example.demo.exception.ErrorCode;
import com.example.demo.enums.DriverStatus;
import com.example.demo.enums.Role;
import com.example.demo.repository.DriverProfileRepository;
import com.example.demo.repository.UserRepository;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.modelmapper.ModelMapper;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.util.Collections;
import java.util.List;
import java.util.Objects;

@Service
@RequiredArgsConstructor
@Slf4j
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class UserService {
    UserRepository userRepository;
    DriverProfileRepository driverProfileRepository;
    ModelMapper modelMapper;
    FileService fileService;

    public User getCurrentUser() {
        User user = userRepository.findById(SecurityContextHolder.getContext().getAuthentication().getName())
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
        return user;
    }

    public UserResponse getMyInfor() {
        String userId = SecurityContextHolder.getContext().getAuthentication().getName();
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
        return modelMapper.map(user, UserResponse.class);
    }

    public UserResponse getUserInfor(String userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
        return modelMapper.map(user, UserResponse.class);
    }


    public UserResponse uploadAvatar(UserAvatarRequest request) {
        User  user = getCurrentUser();
        if(!Objects.isNull(user.getAvatarUrl())){
            fileService.delete(user.getAvatarUrl());
        }
        String avatarUrl = fileService.upload(request.getAvatarFile(), StoragePrefixConstant.AVATARS);
        user.setAvatarUrl(avatarUrl);
        return modelMapper.map(userRepository.save(user), UserResponse.class);
    }

    public UserResponse updateMyInfor(UserInforRequest request) {
        User user = getCurrentUser();
        if (request.getFullName() != null) user.setFullName(request.getFullName());
        if (request.getPhoneNumber() != null) {
            String phoneNumber = request.getPhoneNumber().trim();
            boolean phoneChanged = !phoneNumber.equals(user.getPhoneNumber());
            // Khách hàng không được dùng số đã thuộc về tài khoản khách hàng khác
            if (phoneChanged && !phoneNumber.isEmpty()
                    && user.getRoles() != null && user.getRoles().contains(Role.CUSTOMER)
                    && userRepository.existsByRoleAndPhone(Role.CUSTOMER, phoneNumber, user.getId())) {
                throw new AppException(ErrorCode.CUSTOMER_PHONE_ALREADY_USED);
            }
            // Tài xế đang hoạt động không được đổi sang số đã thuộc về tài xế đang hoạt động khác
            boolean isActiveDriver = driverProfileRepository.findByUser(user)
                    .map(p -> p.getStatus() == DriverStatus.PENDING || p.getStatus() == DriverStatus.APPROVED)
                    .orElse(false);
            if (isActiveDriver && phoneChanged
                    && driverProfileRepository.existsActiveDriverWithPhone(phoneNumber, user.getId())) {
                throw new AppException(ErrorCode.DRIVER_PHONE_ALREADY_USED);
            }
            user.setPhoneNumber(phoneNumber);
        }
        if (request.getDateOfBirth() != null) user.setDateOfBirth(request.getDateOfBirth());
        if (request.getGender() != null) user.setGender(request.getGender());
        return modelMapper.map(userRepository.save(user), UserResponse.class);
    }

    public List<UserResponse> getUserByIds(List<String> userIds) {
         if (userIds == null || userIds.isEmpty()) {
            return Collections.emptyList();
        }


        return userRepository.findAllByIdIn(userIds).stream()
                .map(user -> modelMapper.map(user, UserResponse.class))
                .toList();
    }
}
