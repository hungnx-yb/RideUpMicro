package com.example.demo.dto.request.admin;

import com.example.demo.enums.Gender;
import lombok.AccessLevel;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDate;
import java.util.List;

/**
 * Admin cập nhật thông tin CCCD / GPLX của tài xế (sau khi đối chiếu giấy tờ gốc).
 * Trường null = giữ nguyên; ảnh chỉ thay khi có gửi file mới.
 */
@Data
@NoArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class AdminDriverDocumentsUpdateRequest {
    // Căn cước công dân
    String cccd;
    String fullName;
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    LocalDate dateOfBirth;
    Gender gender;
    String cccdAddress;
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    LocalDate cccdIssueDate;
    MultipartFile cccdImageFront;
    MultipartFile cccdImageBack;

    // Giấy phép lái xe
    String gplx;
    List<String> gplxClasses;
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    LocalDate gplxIssueDate;
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    LocalDate gplxExpiryDate;
    // true = GPLX không thời hạn (xóa ngày hết hạn)
    Boolean gplxNoExpiry;
    String gplxIssuePlace;
    MultipartFile gplxImageFront;
    MultipartFile gplxImageBack;
}
