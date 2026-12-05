# RIDEUP - TÀI LIỆU TEST DESIGN TOÀN DIỆN THEO LUỒNG (E2E FLOWS)
**Dự án:** Nền tảng Xe ghép Liên tỉnh RideUp (Microservices Architecture)  
**Tài liệu đối chiếu:** `VinFlash_DoAnTotNghiep.docx` (Chương 3 & Chương 5)  
**Phiên bản:** 2.0 (Sắp xếp theo luồng thực thi liên hoàn để tối ưu thời gian test)  
**Tổng số Test Case:** 92 Test Cases (đã bổ sung đầy đủ các luồng còn thiếu từ tài liệu đồ án).

---

## CHIẾN LƯỢC TEST NHANH TRONG 1 BUỔI TỐI (EXECUTION ROADMAP)

Thay vì chia theo Role (phải tạo lại dữ liệu mồi nhiều lần), bộ Test Case được sắp xếp thành **7 Luồng Liên Hoàn (E2E Flows)**. Dữ liệu tạo ra ở luồng trước được dùng trực tiếp cho luồng sau:

| Thứ tự | Luồng kiểm thử | Mục tiêu & Dữ liệu tái sử dụng | Số TC |
| :--- | :--- | :--- | :---: |
| **Luồng 1** | **Đăng ký $\rightarrow$ eKYC AI $\rightarrow$ Admin Duyệt $\rightarrow$ Stripe Connect** | Tạo sẵn 1 tài khoản Khách hàng (`CUS_A`), 1 tài khoản Tài xế (`DRV_B`) đã duyệt cả hồ sơ + xe + Stripe Connect, và 1 tài khoản Tài xế chưa onboard Stripe (`DRV_C`). | 20 |
| **Luồng 2** | **Cấu hình Admin $\rightarrow$ Tạo Chuyến xe & Khung giá Km** | Admin tinh chỉnh tham số SLA/Hoa hồng/Khung cước; `DRV_B` tạo chuyến Hà Nội $\rightarrow$ Hải Phòng để dùng ngay cho Luồng 3 & 4. | 11 |
| **Luồng 3** | **Tìm kiếm $\rightarrow$ Đặt vé $\rightarrow$ Chat $\rightarrow$ Đổi lộ trình $\rightarrow$ Duyệt vé** | `CUS_A` đặt vé trên chuyến của `DRV_B`, test Chat STOMP, sửa lộ trình, `DRV_B` duyệt/từ chối và test Optimistic Locking. | 23 |
| **Luồng 4** | **Hủy vé $\rightarrow$ Hủy chuyến & Chính sách Cutoff** | Kiểm tra hủy vé trước/sau mốc Cutoff, nhả ghế `FULL` $\rightarrow$ `OPEN`, void tiền Stripe, hủy chuyến. | 5 |
| **Luồng 5** | **Sàn Chợ Nhu Cầu Đi Xe (Marketplace E2E)** | `CUS_A` đăng tìm xe $\rightarrow$ `DRV_B` & `DRV_C` gửi lời mời $\rightarrow$ `CUS_A` từ chối 1, chấp thuận 1 $\rightarrow$ tạo vé `CONFIRMED` tức thì. | 7 |
| **Luồng 6** | **Vận hành Chuyến $\rightarrow$ Quyết toán FinTech & Ví Nợ $\rightarrow$ Đánh giá** | Hoàn thành chuyến Tiền mặt (tạo nợ `CASH_COMMISSION`) $\rightarrow$ Hoàn thành chuyến Stripe test đủ **3 kịch bản cấn trừ nợ** $\rightarrow$ Nạp tiền trả nợ $\rightarrow$ Đánh giá sao. | 15 |
| **Luồng 7** | **Thống kê Admin $\rightarrow$ Phát sóng Thông báo $\rightarrow$ Bảo mật Token** | Kiểm tra KPI doanh thu, xuất Excel, Broadcast WebSocket `/topic/announcements`, Đổi mật khẩu OTP, Refresh Token & Đăng xuất. | 11 |

> **Chuẩn bị trước khi chạy:**
> - Khởi chạy Docker (`MySQL`, `MongoDB`, `Redis`, `Kafka`), các Microservices backend, `ai-service` (FastAPI), `rideUpMicroUi` (Web Admin), `rideup-customer-app` và `rideup-driver-app`.
> - Chuẩn bị thẻ Test Stripe: `4242 4242 4242 4242` (hợp lệ), `4000 0000 0000 0002` (thẻ bị từ chối), CVC `123`, Exp tương lai.
> - Chuẩn bị sẵn ảnh CCCD thật + ảnh chụp màn hình/ảnh in để test Anti-Spoofing.

---

# LUỒNG 1: ĐĂNG KÝ, XÁC THỰC, eKYC AI, THẨM ĐỊNH & STRIPE CONNECT

### 1.1. Đăng ký tài khoản & Kích hoạt Email
| ID | Tên Test Case | Điều kiện tiên quyết | Các bước thực hiện | Dữ liệu kiểm thử | Kết quả mong đợi | Mức độ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-F1-01** | Đăng ký tài khoản mới thành công | Email & SĐT chưa tồn tại | 1. Mở Customer App $\rightarrow$ [Đăng ký].<br>2. Nhập Họ tên, Email, SĐT, Mật khẩu, Xác nhận mật khẩu.<br>3. Bấm [Đăng ký]. | Email: `cus_a@gmail.com`<br>Phone: `0987654321` | - Tạo user với `ROLE_CUSTOMER`, `verified = false`.<br>- Sinh token kích hoạt lưu Redis có TTL và gửi link về email.<br>- App thông báo kiểm tra email để kích hoạt. | **P1** |
| **TC-F1-02** | Kích hoạt tài khoản qua liên kết Email | Đã nhận email từ TC-F1-01 | 1. Mở hộp thư email.<br>2. Bấm vào liên kết kích hoạt tài khoản. | Token kích hoạt hợp lệ trong Redis | - `identity-service` kiểm tra token trong Redis hợp lệ.<br>- Cập nhật `verified = true`, xóa token khỏi Redis.<br>- Hiển thị trang kích hoạt thành công. | **P1** |
| **TC-F1-03** | Chặn đăng ký trùng Email & Token kích hoạt hết hạn | Email `cus_a@gmail.com` đã tồn tại; có 1 link kích hoạt đã quá hạn | 1. Đăng ký lại bằng email `cus_a@gmail.com`.<br>2. Bấm vào link kích hoạt đã hết hạn. | Email trùng / Token hết hạn | - Bước 1 trả lỗi `EMAIL_EXISTED`.<br>- Bước 2 trả lỗi `INVALID_OR_EXPIRED_TOKEN`. | **P2** |

### 1.2. Đăng nhập, Phân quyền RBAC & Quản lý Phiên
| ID | Tên Test Case | Điều kiện tiên quyết | Các bước thực hiện | Dữ liệu kiểm thử | Kết quả mong đợi | Mức độ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-F1-04** | Đăng nhập thành công nhận cặp JWT & Refresh Token | Tài khoản `cus_a@gmail.com` đã `verified = true` | 1. Nhập Email và Mật khẩu.<br>2. Bấm [Đăng nhập]. | Đúng email, đúng mật khẩu | - Trả về `accessToken` (JWT lưu Redis, hạn 1 giờ) và `refreshToken` (lưu bản băm trong CSDL, hạn 30 ngày).<br>- Vào màn hình chính đúng vai trò. | **P1** |
| **TC-F1-05** | Đăng nhập thất bại khi sai Email hoặc Mật khẩu | Tài khoản tồn tại | 1. Nhập sai mật khẩu hoặc email chưa đăng ký.<br>2. Bấm [Đăng nhập]. | Sai mật khẩu | Trả về lỗi `USER_NOT_EXISTED` hoặc `PASSWORD_NOT_CORRECT`, không cấp token. | **P2** |
| **TC-F1-06** | Chặn đăng nhập sai vai trò ứng dụng | Tài khoản chỉ có `ROLE_CUSTOMER` | 1. Mở **Driver App**.<br>2. Đăng nhập bằng tài khoản `cus_a@gmail.com`. | Role app: `DRIVER`<br>User role: `CUSTOMER` | `identity-service` trả lỗi `UNAUTHORIZED`. App thông báo tài khoản không có quyền sử dụng ứng dụng tài xế. | **P1** |
| **TC-F1-07** | Chặn truy cập trái quyền API Admin (RBAC) | Đang giữ token `ROLE_CUSTOMER` | 1. Gửi request `GET /api/v1/admin/audit-logs` kèm Bearer Token của Khách hàng. | Bearer Token của Customer | Gateway / Service trả về HTTP `403 Forbidden` do thiếu quyền `ROLE_ADMIN`. | **P1** |

### 1.3. eKYC Sinh trắc học AI & Nộp hồ sơ Tài xế/Xe
| ID | Tên Test Case | Điều kiện tiên quyết | Các bước thực hiện | Dữ liệu kiểm thử | Kết quả mong đợi | Mức độ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-F1-08** | eKYC chặn ảnh giả mạo (Anti-Spoofing MiniFASNet) | Tài khoản `DRV_B` đăng nhập Driver App; chuẩn bị ảnh in/màn hình | 1. Vào [Đăng ký tài xế] $\rightarrow$ Bước 1.<br>2. Tải CCCD mặt trước.<br>3. Chụp lại ảnh khuôn mặt trên giấy A4 hoặc màn hình điện thoại. | Ảnh chụp lại từ màn hình/giấy in | MiniFASNet phát hiện giả mạo (`is_real = false`) $\rightarrow$ Trả lỗi `FACE_SPOOF_DETECTED` (hoặc `FACE_LIVENESS_FAILED`), yêu cầu chụp trực tiếp. | **P1** |
| **TC-F1-09** | eKYC chặn khi khuôn mặt không khớp CCCD (FaceNet) | CCCD của người A, selfie thật của người B | 1. Tải CCCD người A.<br>2. Chụp selfie trực tiếp người B. | CCCD người A + Selfie người B | FaceNet tính Cosine Similarity dưới ngưỡng (ngưỡng đồ án `0.55` / config `0.65`) $\rightarrow$ Trả lỗi `FACE_NOT_MATCH_ID_CARD` (hoặc `FACE_MISMATCH`). | **P1** |
| **TC-F1-10** | eKYC thành công với người thật & CCCD chính chủ | Ảnh CCCD rõ nét + người thật chính chủ | 1. Chụp 2 mặt CCCD.<br>2. Chụp selfie trực tiếp bằng camera trước. | CCCD thật + Selfie thật cùng 1 người | - MiniFASNet xác định Liveness = Real.<br>- FaceNet đạt ngưỡng tương đồng $\ge$ ngưỡng (VD: 0.82).<br>- Lưu vector khuôn mặt 512 chiều & điểm tương đồng, mở khóa sang Bước 2. | **P1** |
| **TC-F1-11** | Nộp đầy đủ hồ sơ Bước 2 (Cá nhân) & Bước 3 (GPLX, Xe) | Đã qua Bước 1 ở TC-F1-10 | 1. Nhập thông tin CCCD, họ tên, ngày sinh, địa chỉ.<br>2. Nhập GPLX còn hạn, thông tin xe (Toyota Vios, 4 chỗ, `29A-123.45`), tải ảnh GPLX, Cavet, Bảo hiểm TNDS.<br>3. Bấm [Gửi hồ sơ]. | Số ghế xe: `4`<br>Hạn GPLX: `2030` | - Ảnh được tải lên Supabase Storage.<br>- Hồ sơ tài xế lưu trạng thái `PENDING`.<br>- Phương tiện lưu trạng thái `isVerified = false`. | **P1** |
| **TC-F1-12** | Chặn nộp hồ sơ khi CCCD/GPLX trùng hoặc GPLX hết hạn | Đã có hồ sơ dùng số CCCD/GPLX này hoặc GPLX hết hạn | 1. Nhập số CCCD đã tồn tại / GPLX đã tồn tại / ngày hết hạn GPLX ở quá khứ.<br>2. Bấm [Gửi hồ sơ]. | GPLX hết hạn `2020` hoặc CCCD trùng | Hệ thống từ chối và trả lỗi tương ứng: `CCCD_ALREADY_USED`, `GPLX_ALREADY_USED`, hoặc `GPLX_EXPIRED`. | **P2** |
| **TC-F1-13** | Xử lý lỗi khi `ai-service` không phản hồi | Tắt `ai-service` tạm thời | 1. Thực hiện chụp ảnh chân dung xác thực eKYC ở Bước 1. | `ai-service` down | `identity-service` trả lỗi `AI_SERVICE_ERROR`, app hiển thị thông báo đề nghị thử lại sau (không crash app). *(Khởi động lại `ai-service` sau khi test xong)*. | **P2** |

### 1.4. Thẩm định trên Web Admin & Liên kết Stripe Connect
| ID | Tên Test Case | Điều kiện tiên quyết | Các bước thực hiện | Dữ liệu kiểm thử | Kết quả mong đợi | Mức độ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-F1-14** | Admin từ chối hồ sơ kèm lý do & Tài xế nộp lại | Hồ sơ `DRV_B` đang `PENDING` | 1. Admin mở Web Admin $\rightarrow$ Duyệt tài xế $\rightarrow$ Bấm [Từ chối], nhập: "Ảnh GPLX bị lóa".<br>2. `DRV_B` mở Driver App xem lý do và nộp lại hồ sơ mới. | Lý do: "Ảnh GPLX bị lóa" | - Hồ sơ chuyển `REJECTED`, lưu lý do.<br>- Tài xế nhận thông báo và nộp lại được hồ sơ về `PENDING`. | **P1** |
| **TC-F1-15** | Chặn duyệt xe khi hồ sơ tài xế chưa được duyệt | Hồ sơ `DRV_B` đang `PENDING` | 1. Admin gọi API hoặc thao tác duyệt xe của `DRV_B` trước khi duyệt tài xế. | Driver status = `PENDING` | Hệ thống ném lỗi `DRIVER_NOT_APPROVED`, không cho phép duyệt xe. | **P1** |
| **TC-F1-16** | Admin duyệt hồ sơ tài xế (`APPROVED`) | Hồ sơ `DRV_B` đang `PENDING` | 1. Admin đối chiếu ảnh CCCD, GPLX, ảnh selfie & điểm tương đồng.<br>2. Bấm [Phê duyệt]. | Driver `DRV_B` | - `driverProfile.status = APPROVED`, lưu `approvedBy`, `approvedAt`.<br>- Ghi log `AdminAuditLogService`.<br>- Phương tiện vẫn ở trạng thái `isVerified = false`. | **P1** |
| **TC-F1-17** | Kiểm chứng: Chỉ duyệt tài xế (chưa duyệt xe) bị chặn tạo chuyến | `DRV_B` đã `APPROVED`, xe chưa duyệt (`isVerified = false`) | 1. `DRV_B` mở Driver App $\rightarrow$ thử Tạo chuyến xe. | `isVerified = false` | Hệ thống kiểm tra `!driver.getIsVehicleVerified()` $\rightarrow$ ném lỗi `VEHICLE_NOT_VERIFIED`, chặn không cho tạo chuyến. | **P1** |
| **TC-F1-18** | Admin phê duyệt phương tiện (`isVerified = true`) | `DRV_B` đã `APPROVED`, xe chờ duyệt | 1. Admin mở trang Duyệt phương tiện.<br>2. Kiểm tra Cavet, Bảo hiểm TNDS.<br>3. Bấm [Phê duyệt xe]. | Xe `29A-123.45` | `vehicle.isVerified = true`, `vehicle.isActive = true`. Tài xế đạt trạng thái hoạt động toàn diện. | **P1** |
| **TC-F1-19** | Tài xế liên kết tài khoản nhận tiền Stripe Connect Express | `DRV_B` đã duyệt, `stripePayoutsEnabled = false` | 1. `DRV_B` mở Ví $\rightarrow$ bấm [Liên kết tài khoản nhận tiền].<br>2. Điền thông tin ngân hàng test trên trang onboarding Stripe.<br>3. Hoàn tất và quay lại app. | Stripe Express Test | - `payment-service` tạo Stripe Express account & lưu mã tài khoản.<br>- Webhook Stripe cập nhật `stripePayoutsEnabled = true` cho `DRV_B`. | **P1** |
| **TC-F1-20** | Chuẩn bị tài khoản `DRV_C` chưa liên kết Stripe | Tạo & duyệt `DRV_C` như trên nhưng **bỏ qua** TC-F1-19 | 1. Duyệt hồ sơ & xe cho `DRV_C`.<br>2. Không bấm liên kết Stripe Connect. | `stripePayoutsEnabled = false` | `DRV_C` có thể tạo chuyến nhưng không thể nhận thanh toán thẻ (dùng để test Luồng 3 & 6). | **P2** |

---

# LUỒNG 2: CẤU HÌNH THAM SỐ ADMIN & TẠO CHUYẾN XE (KHUNG GIÁ KM)

### 2.1. Cấu hình Tham số Vận hành trên Web Admin
| ID | Tên Test Case | Điều kiện tiên quyết | Các bước thực hiện | Dữ liệu kiểm thử | Kết quả mong đợi | Mức độ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-F2-01** | Cập nhật SLA động & kiểm tra hiệu lực tức thì | Admin đăng nhập Web Admin | 1. Vào trang Cấu hình SLA.<br>2. Đổi `CUSTOMER_CANCEL_CUTOFF` từ `120` phút thành `60` phút (sau đó test xong đổi lại `120` phút).<br>3. Bấm [Lưu]. | `CUSTOMER_CANCEL_CUTOFF`: `60` | - Lưu DB/Redis và phát Kafka `system-config-changed`.<br>- Tham số mới có hiệu lực ngay trên Booking Service. | **P1** |
| **TC-F2-02** | Cập nhật Hoa hồng & Công cụ mô phỏng công thức | Admin đăng nhập Web Admin | 1. Vào Cấu hình Hoa hồng.<br>2. Nhập thử vào công cụ mô phỏng: Rating `4.8`, Uy tín `90`.<br>3. Đổi `baseRate = 18%`, `creditLimit = 500.000` đ và bấm [Lưu]. | Rating `4.8`, Uy tín `90` | - Công cụ mô phỏng tính đúng tỷ lệ áp dụng (theo công thức trừ thưởng rating/uy tín, giới hạn trong sàn–trần).<br>- Lưu DB & làm mới cache Redis. | **P1** |
| **TC-F2-03** | Cập nhật Khung cước theo Km | Admin đăng nhập Web Admin | 1. Vào trang Cấu hình Khung cước.<br>2. Kiểm tra/cập nhật giá sàn và giá trần (VD: trần `3.500` đ/km) và bấm [Lưu]. | Giá trần mới | `trip-service` lưu cấu hình và làm mới cache, áp dụng ngay khi tài xế ước tính giá chuyến. | **P2** |
| **TC-F2-04** | Chặn lưu cấu hình SLA / Hoa hồng sai miền giá trị | Admin đang ở trang Cấu hình | 1. Nhập SLA = `2` phút (ngoài miền `5–1440`) hoặc `baseRate` âm.<br>2. Bấm [Lưu]. | SLA = `2` | Hệ thống trả lỗi kiểm tra dữ liệu (validation error), không lưu cấu hình sai. | **P2** |

### 2.2. Tạo Chuyến xe & Rào cản Tài xế
| ID | Tên Test Case | Điều kiện tiên quyết | Các bước thực hiện | Dữ liệu kiểm thử | Kết quả mong đợi | Mức độ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-F2-05** | Chặn tạo chuyến khi giá vé dưới sàn Km (Phá giá) | `DRV_B` đủ điều kiện | 1. Chọn tuyến Hà Nội $\rightarrow$ Hải Phòng (~105 km).<br>2. Nhập giá vé: `30.000` đ/ghế.<br>3. Bấm [Đăng chuyến]. | Giá: `30.000` đ | `trip-service` ném lỗi `FARE_OUT_OF_RANGE` ("Giá cước quá thấp so với khung quy định"). | **P1** |
| **TC-F2-06** | Chặn tạo chuyến khi giá vé vượt trần Km (Đội giá) | `DRV_B` đủ điều kiện | 1. Nhập giá vé: `900.000` đ/ghế.<br>2. Bấm [Đăng chuyến]. | Giá: `900.000` đ | `trip-service` ném lỗi `FARE_OUT_OF_RANGE` ("Giá cước vượt quá mức trần cho phép"). | **P1** |
| **TC-F2-07** | Chặn tạo chuyến khi số ghế vượt sức chứa xe | Xe `DRV_B` đăng kiểm 4 chỗ | 1. Nhập số ghế mở bán: `6` ghế.<br>2. Bấm [Đăng chuyến]. | Số ghế: `6`, Xe: `4` chỗ | Ném lỗi `SEAT_EXCEEDS_CAPACITY` ("Số ghế vượt quá sức chứa đăng kiểm của xe"). | **P2** |
| **TC-F2-08** | Chặn trùng xã/phường trên các điểm đón/trả | Đang ở form Tạo chuyến | 1. Thêm 2 điểm đón dọc đường có cùng `wardId`.<br>2. Bấm [Đăng chuyến]. | Trùng `wardId` điểm đón | Từ chối tạo chuyến, yêu cầu các điểm đón/trả thuộc xã/phường phân biệt. | **P2** |
| **TC-F2-09** | Chặn tạo chuyến khi nợ vượt hạn mức | Set/giả lập `systemDebt = 600.000` đ ($> 500.000$ đ) | 1. Tài xế thực hiện tạo chuyến bất kỳ. | Dư nợ: `600.000` đ | Chặn với lỗi `ACCOUNT_BLOCKED_DUE_TO_DEBT`. *(Reset nợ về `0` sau khi test xong)*. | **P1** |
| **TC-F2-10** | Chặn tạo chuyến khi điểm uy tín dưới ngưỡng | Set/giả lập điểm uy tín = `45` ($< 50$) | 1. Tài xế thực hiện tạo chuyến bất kỳ. | Uy tín: `45` | Chặn với lỗi `DRIVER_REPUTATION_TOO_LOW`. *(Reset uy tín về `80–100` sau khi test xong)*. | **P1** |
| **TC-F2-11** | Tạo chuyến xe thành công với giá cước hợp lệ | `DRV_B` nợ `0`, uy tín $\ge 80$ | 1. Chọn Hà Nội $\rightarrow$ Hải Phòng, giờ chạy sau hiện tại $> 4$ tiếng, `4` ghế, giá `200.000` đ/ghế.<br>2. Bấm [Đăng chuyến].<br>3. *(Tạo thêm 1 chuyến tương tự cho `DRV_C` để test ở Luồng 3 & 6)*. | Tuyến: HN $\rightarrow$ HP<br>Giá: `200.000` đ<br>Ghế: `4` | - Chuyến `TRIP_B` lưu trạng thái `OPEN`, `seatAvailable = 4`.<br>- Hiển thị khung giá Km gợi ý chính xác trên giao diện. | **P1** |

---

# LUỒNG 3: TÌM KIẾM, ĐẶT VÉ, CHAT REALTIME, ĐỔI LỘ TRÌNH & DUYỆT VÉ

### 3.1. Tìm kiếm Chuyến xe
| ID | Tên Test Case | Điều kiện tiên quyết | Các bước thực hiện | Dữ liệu kiểm thử | Kết quả mong đợi | Mức độ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-F3-01** | Tìm kiếm chuyến hợp lệ có kết quả | Có `TRIP_B` (`OPEN`, `4` ghế) | 1. `CUS_A` mở màn hình Tìm chuyến.<br>2. Chọn Hà Nội $\rightarrow$ Hải Phòng, ngày đi, `2` ghế $\rightarrow$ [Tìm chuyến]. | HN $\rightarrow$ HP, `2` ghế | Hiển thị `TRIP_B` với đầy đủ: Giờ chạy, Tên tài xế, Rating, Hiệu xe, Biển số, Giá vé, Số ghế trống. | **P1** |
| **TC-F3-02** | Lọc bỏ chuyến không đủ số ghế yêu cầu | Có chuyến chỉ còn `1` ghế trống | 1. Chọn đúng tuyến & ngày, số ghế = `2` $\rightarrow$ [Tìm chuyến]. | Số ghế: `2` | Chuyến còn 1 ghế không xuất hiện trong kết quả. | **P1** |
| **TC-F3-03** | Tìm không có chuyến (Gợi ý sang Sàn Chợ) | Không có chuyến Hà Nội $\rightarrow$ Cà Mau | 1. Chọn Hà Nội $\rightarrow$ Cà Mau $\rightarrow$ [Tìm chuyến]. | HN $\rightarrow$ Cà Mau | Hiển thị thông báo không tìm thấy chuyến và nút **[Đăng yêu cầu tìm xe]** chuyển sang Sàn Chợ. | **P2** |
| **TC-F3-04** | Chặn tìm kiếm khi điểm đi trùng điểm đến | Không | 1. Chọn Tỉnh đi = Hà Nội, Tỉnh đến = Hà Nội $\rightarrow$ [Tìm chuyến]. | HN $\rightarrow$ HN | Cảnh báo lỗi điểm đi và điểm đến không được trùng nhau. | **P2** |

### 3.2. Đặt vé (Tiền mặt & Thẻ Stripe Pre-auth)
| ID | Tên Test Case | Điều kiện tiên quyết | Các bước thực hiện | Dữ liệu kiểm thử | Kết quả mong đợi | Mức độ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-F3-05** | Tài xế chưa onboard Stripe chỉ cho đặt Tiền mặt | Chọn chuyến của `DRV_C` (`stripePayoutsEnabled = false`) | 1. `CUS_A` vào form Đặt chỗ của chuyến `DRV_C`. | `DRV_C` chưa onboard | Giao diện chỉ cho phép chọn **Tiền mặt** (ẩn/khóa tùy chọn thanh toán thẻ Stripe). | **P2** |
| **TC-F3-06** | Hủy ngang PaymentSheet & Thẻ Stripe bị từ chối | Mở đặt vé trên `TRIP_B` của `DRV_B` | 1. Chọn **Thẻ Stripe** $\rightarrow$ PaymentSheet mở ra $\rightarrow$ bấm [Đóng/Hủy].<br>2. Mở lại PaymentSheet, nhập thẻ từ chối `4000 0000 0000 0002` $\rightarrow$ Thanh toán. | Thẻ từ chối `4000...0002` | - Trường hợp 1: Không tạo booking, không trừ tiền.<br>- Trường hợp 2: Stripe báo thanh toán thất bại, không tạo booking, cho phép chọn thẻ khác/tiền mặt. | **P2** |
| **TC-F3-07** | Đặt vé Thẻ Stripe thành công (`HOLDING`) | `TRIP_B` còn ghế, `DRV_B` đã onboard Stripe | 1. `CUS_A` chọn đón/trả, `1` ghế, chọn **Thẻ (Stripe)**.<br>2. Nhập thẻ `4242 4242 4242 4242` $\rightarrow$ Thanh toán. | `STRIPE`, `1` ghế | - `createPaymentIntent` (`capture_method = MANUAL`).<br>- Tạo vé `BK_STRIPE_1` trạng thái `WAITING_DRIVER_APPROVAL`, `paymentStatus = HOLDING`.<br>- Tiền tạm giữ trên thẻ, **chưa trừ ghế**. | **P1** |
| **TC-F3-08** | Chặn đặt trùng chuyến (`DUPLICATE_BOOKING`) | `CUS_A` đã có `BK_STRIPE_1` trên `TRIP_B` | 1. `CUS_A` bấm đặt thêm 1 vé nữa trên chính `TRIP_B`. | Cùng `CUS_A` & `TRIP_B` | Hệ thống báo lỗi `DUPLICATE_BOOKING`, không cho tạo đơn thứ hai. | **P1** |
| **TC-F3-09** | Đặt vé Tiền mặt thành công (`CASH`) + Idempotency Key | Dùng tài khoản khách phụ `CUS_B` (hoặc tạo nhanh) đặt trên `TRIP_B` | 1. Bật Throttle 3G.<br>2. Chọn đón/trả, `1` ghế, chọn **Tiền mặt**.<br>3. Bấm liên tiếp nút [Xác nhận đặt vé] 2–3 lần trong 1 giây. | `CASH`, cùng `Idempotency-Key` | - Chỉ tạo duy nhất 1 vé `BK_CASH_1` (`WAITING_DRIVER_APPROVAL`, `paymentStatus = PENDING`).<br>- `expiresAt = min(now + 120p, departureTime - 1h)`. | **P1** |
| **TC-F3-10** | Chặn đặt vé khi hết ghế hoặc sát giờ khởi hành | Chuyến chỉ còn 0 ghế hoặc sắp chạy | 1. Thực hiện đặt vé trên chuyến hết ghế / sát giờ chạy. | Ghế = 0 / cận giờ | Trả lỗi `SEAT_NOT_AVAILABLE` hoặc `TRIP_DEPARTURE_TOO_SOON`. | **P2** |

### 3.3. Chat Thời gian thực (WebSocket STOMP)
| ID | Tên Test Case | Điều kiện tiên quyết | Các bước thực hiện | Dữ liệu kiểm thử | Kết quả mong đợi | Mức độ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-F3-11** | Gửi nhận tin nhắn 2 chiều realtime theo `bookingId` | Có vé `BK_STRIPE_1` của `CUS_A` trên chuyến `DRV_B` | 1. `CUS_A` mở chat trên `BK_STRIPE_1` gửi: "Anh đón em ở cổng trường nhé".<br>2. `DRV_B` mở chat trả lời: "OK em". | Topic: `/topic/booking/{bookingId}` | - Tin nhắn hiển thị 2 chiều độ trễ $< 500$ms.<br>- Lưu MongoDB (`chat_service`), thoát ra vào lại còn nguyên lịch sử. | **P1** |
| **TC-F3-12** | Mất kết nối WebSocket & tự đồng bộ lịch sử | Đang mở phòng chat `BK_STRIPE_1` | 1. Tắt mạng 5 giây trên máy khách hàng rồi bật lại.<br>2. Trong lúc tắt mạng, `DRV_B` gửi 1 tin nhắn. | Ngắt mạng tạm thời | App tự động reconnect STOMP và đồng bộ lại tin nhắn mới nhất từ lịch sử `chat_service`. | **P2** |
| **TC-F3-13** | Chặn người không liên quan vào phòng chat của vé | Tài khoản `CUS_B` không phải chủ vé `BK_STRIPE_1` | 1. `CUS_B` gọi API mở phòng chat hoặc subscribe/gửi tin vào `BK_STRIPE_1`. | `CUS_B` không thuộc vé | `chat-service` từ chối truy cập / chặn phát sóng tin nhắn. | **P2** |

### 3.4. Chỉnh sửa Lộ trình Đón/Trả & Duyệt/Từ chối của Tài xế
| ID | Tên Test Case | Điều kiện tiên quyết | Các bước thực hiện | Dữ liệu kiểm thử | Kết quả mong đợi | Mức độ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-F3-14** | Tự động cập nhật lộ trình khi vé đang `WAITING_DRIVER_APPROVAL` | `BK_STRIPE_1` đang `WAITING_DRIVER_APPROVAL` | 1. `CUS_A` mở Chi tiết vé $\rightarrow$ [Sửa lộ trình].<br>2. Đổi số nhà thành "Số 99 Cầu Giấy" $\rightarrow$ [Lưu]. | Đón mới: "Số 99 Cầu Giấy" | - Booking cập nhật ngay lập tức.<br>- Tạo `BookingModification` trạng thái `APPROVED`. | **P1** |
| **TC-F3-15** | Tài xế Duyệt đón khách thành công (`CONFIRMED`) | `BK_STRIPE_1` (`1` ghế) & `BK_CASH_1` (`1` ghế) đang chờ duyệt; `TRIP_B` còn `4` ghế | 1. `DRV_B` mở Driver App $\rightarrow$ Tab Đơn chờ duyệt.<br>2. Bấm **[Duyệt đón]** cho `BK_STRIPE_1` và `BK_CASH_1`. | `BK_STRIPE_1`, `BK_CASH_1` | - Cả 2 vé chuyển `CONFIRMED`.<br>- `seatAvailable` giảm từ `4` xuống `2`.<br>- `CUS_A` & `CUS_B` nhận thông báo xác nhận. | **P1** |
| **TC-F3-16** | Khách gửi yêu cầu đổi lộ trình khi vé đã `CONFIRMED` | `BK_STRIPE_1` đang `CONFIRMED`, còn $> 2$ tiếng | 1. `CUS_A` bấm [Sửa lộ trình], đổi sang "Cổng bến xe Mỹ Đình" $\rightarrow$ [Gửi yêu cầu]. | Đón mới: "Cổng bến xe Mỹ Đình" | - Tạo `BookingModification` trạng thái `PENDING_DRIVER`, `expiresAt = now + 15p`.<br>- Vé gốc giữ nguyên lộ trình cũ cho tới khi tài xế duyệt. | **P1** |
| **TC-F3-17** | Tài xế Từ chối yêu cầu đổi lộ trình | Có yêu cầu `PENDING_DRIVER` từ TC-F3-16 | 1. `DRV_B` mở thông báo sửa vé, xem màn hình so sánh Before/After.<br>2. Bấm **[Từ chối]** $\rightarrow$ nhập lý do "Ngược chiều cao tốc". | Lý do: "Ngược chiều cao tốc" | - Yêu cầu sửa vé chuyển `REJECTED`.<br>- Vé `BK_STRIPE_1` giữ nguyên lộ trình cũ.<br>- `CUS_A` nhận thông báo bị từ chối. | **P1** |
| **TC-F3-18** | Tài xế Chấp thuận yêu cầu đổi lộ trình | `CUS_A` gửi lại 1 yêu cầu sửa vé mới (`PENDING_DRIVER`) | 1. `DRV_B` mở màn hình so sánh Before/After.<br>2. Bấm **[Chấp thuận thay đổi]**. | Modification mới | - Yêu cầu chuyển `APPROVED`.<br>- Thông tin đón/trả mới ghi đè vào `BK_STRIPE_1`.<br>- `CUS_A` nhận thông báo thành công. | **P1** |
| **TC-F3-19** | Chặn sửa vé khi đã đủ 2 lần `APPROVED` | `BK_STRIPE_1` đã có 2 lần sửa `APPROVED` (TC-F3-14 & TC-F3-18) | 1. `CUS_A` mở chi tiết vé `BK_STRIPE_1` và thử bấm [Sửa lộ trình]. | `approvedCount = 2` | Nút [Sửa lộ trình] bị ẩn/vô hiệu hóa; gọi API trực tiếp trả lỗi `MODIFICATION_LIMIT_EXCEEDED`. | **P2** |
| **TC-F3-20** | Chặn sửa vé cận giờ ($< 2$ tiếng) & Hết hạn SLA 15 phút | Vé `CONFIRMED` còn 90p; hoặc có yêu cầu `PENDING_DRIVER` quá 15p | 1. Thử sửa vé khi còn $< 2$ tiếng.<br>2. Để 1 yêu cầu `PENDING_DRIVER` quá 15 phút không phản hồi. | Còn 90p / Quá 15p | - Còn 90p: Báo lỗi cận giờ khởi hành.<br>- Quá 15p: Scheduler `expirePendingModifications` chuyển yêu cầu sang `EXPIRED`. | **P2** |

### 3.5. Từ chối vé, Tranh chấp ghế (Optimistic Locking) & Hết hạn duyệt
| ID | Tên Test Case | Điều kiện tiên quyết | Các bước thực hiện | Dữ liệu kiểm thử | Kết quả mong đợi | Mức độ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-F3-21** | Tài xế Từ chối đón vé Stripe (`VOIDED`) | Có 1 vé Stripe `WAITING_DRIVER_APPROVAL` | 1. `DRV_B` bấm **[Từ chối]**, nhập lý do: "Không tiện đường". | Lý do: "Không tiện đường" | - Vé chuyển `REJECTED_BY_DRIVER`.<br>- Stripe tự động hủy giữ tiền (`VOIDED`), ghế không đổi. | **P1** |
| **TC-F3-22** | Tranh chấp ghế cuối cùng (Race Condition - Optimistic Locking) | Chuyến xe còn đúng `1` ghế trống; có 2 đơn chờ duyệt 1 ghế (`Đơn 1`, `Đơn 2`) | 1. Mở 2 tab/thiết bị Driver.<br>2. Bấm **[Duyệt đón]** `Đơn 1` và `Đơn 2` đồng thời trong cùng 1 giây. | 2 request duyệt đồng thời cho 1 ghế cuối | - 1 đơn `CONFIRMED`, ghế giảm về `0`, chuyến chuyển `FULL`.<br>- Đơn còn lại gặp `OptimisticLockingFailureException`, retry thấy hết ghế $\rightarrow$ trả lỗi `SEAT_NOT_AVAILABLE`, **không bị âm ghế**. | **P1** |
| **TC-F3-23** | Tự động hết hạn duyệt vé sau SLA 120 phút (`EXPIRED`) | Vé `WAITING_DRIVER_APPROVAL` quá hạn `expiresAt` | 1. Chờ qua `BOOKING_DRIVER_APPROVAL_TIMEOUT` (hoặc chỉnh cấu hình SLA ngắn để test nhanh) cho `BookingExpireScheduler` quét. | Quá hạn duyệt | - Vé chuyển `EXPIRED`.<br>- Nếu là Stripe: tự động void tiền giữ (`VOIDED`). | **P2** |

---

# LUỒNG 4: HỦY VÉ, HỦY CHUYẾN & CHÍNH SÁCH CUTOFF

| ID | Tên Test Case | Điều kiện tiên quyết | Các bước thực hiện | Dữ liệu kiểm thử | Kết quả mong đợi | Mức độ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-F4-01** | Khách hủy vé khi đang `WAITING_DRIVER_APPROVAL` | Có vé Stripe `WAITING_DRIVER_APPROVAL` | 1. Mở Chi tiết vé $\rightarrow$ [Hủy vé] $\rightarrow$ chọn lý do $\rightarrow$ Xác nhận. | Lý do: "Đổi kế hoạch" | - Vé chuyển `CANCELLED_USER`.<br>- Stripe chuyển `VOIDED`. Ghế không đổi (vì chưa trừ). | **P1** |
| **TC-F4-02** | Khách hủy vé `CONFIRMED` trước Cutoff $\ge 2$ tiếng | Chuyến `FULL` (hoặc `OPEN`), vé `CONFIRMED`, còn 4 tiếng mới chạy | 1. Mở Chi tiết vé $\rightarrow$ [Hủy vé] $\rightarrow$ Xác nhận. | Còn 4 tiếng trước giờ chạy | - Vé chuyển `CANCELLED_USER`.<br>- Cộng trả lại số ghế vào chuyến (nếu chuyến đang `FULL` tự động về `OPEN`).<br>- Nếu Stripe: gọi void tiền (`VOIDED`). | **P1** |
| **TC-F4-03** | Chặn khách hủy vé khi quá Cutoff ($< 2$ tiếng) | Vé `CONFIRMED`, chuyến chạy sau 60 phút | 1. Mở Chi tiết vé $\rightarrow$ bấm [Hủy vé]. | Còn 60 phút | Hiển thị cảnh báo chặn theo chính sách Cutoff 2 tiếng (`CANCELLATION_CUTOFF_EXCEEDED`), không cho hủy. | **P1** |
| **TC-F4-04** | Tài xế hủy chuyến chưa chạy (`CANCELED`) | Có chuyến `OPEN`/`FULL` đang có vé `CONFIRMED`, yêu cầu sửa vé `PENDING_DRIVER` hoặc lời mời Chợ `PENDING` | 1. Tài xế bấm [Hủy chuyến xe], nhập lý do "Xe hỏng lốp" $\rightarrow$ Xác nhận. | Lý do: "Xe hỏng lốp" | - Chuyến chuyển `CANCELED`.<br>- Toàn bộ vé chuyển `CANCELLED_DRIVER` & void Stripe.<br>- Yêu cầu sửa vé `PENDING_DRIVER` & lời mời Sàn chợ `PENDING` gắn chuyến tự động bị từ chối. | **P1** |
| **TC-F4-05** | Chặn tài xế hủy chuyến đã `STARTED` / `COMPLETED` | Chuyến đang `STARTED` hoặc `COMPLETED` | 1. Tài xế bấm [Hủy chuyến xe]. | Chuyến đã chạy | Trả lỗi `CANNOT_CANCEL_STARTED_TRIP`, không cho hủy. | **P2** |

---

# LUỒNG 5: SÀN CHỢ NHU CẦU ĐI XE (MARKETPLACE E2E)

| ID | Tên Test Case | Điều kiện tiên quyết | Các bước thực hiện | Dữ liệu kiểm thử | Kết quả mong đợi | Mức độ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-F5-01** | Khách đăng yêu cầu tìm xe (`TripRequest`) | `CUS_A` đã đăng nhập | 1. Vào Sàn Chợ $\rightarrow$ [Đăng tìm xe].<br>2. Nhập Hà Nội $\rightarrow$ Hải Phòng, ngày mai, `2` ghế, ghi chú "Có 1 vali" $\rightarrow$ [Đăng]. | HN $\rightarrow$ HP, `2` ghế | - Tạo `TripRequest` trạng thái `OPEN`, `expiresAt = now + 24h`.<br>- Thông báo gửi tới tài xế hoạt động tại tỉnh đi/đến. | **P1** |
| **TC-F5-02** | Tài xế lọc Sàn Chợ & Gửi lời mời ghép khách | `TripRequest` đang `OPEN`; `DRV_B` & `DRV_C` có chuyến `OPEN` còn $\ge 2$ ghế | 1. `DRV_B` và `DRV_C` vào Sàn Chợ, lọc tuyến HN $\rightarrow$ HP.<br>2. Chọn yêu cầu của `CUS_A`, chọn chuyến của mình, nhập lời nhắn $\rightarrow$ [Gửi lời mời]. | 2 lời mời từ `DRV_B` & `DRV_C` | - Lưu 2 `Invitation` trạng thái `PENDING`.<br>- `CUS_A` nhận thông báo "Có lời mời ghép xe". | **P1** |
| **TC-F5-03** | Chặn tài xế mời trùng / không đủ ghế / quá 5 lời mời chờ | `DRV_B` đã gửi lời mời cho yêu cầu này | 1. `DRV_B` bấm gửi lại lời mời trên cùng cặp (yêu cầu – chuyến).<br>2. Thử mời khi chuyến không đủ `2` ghế hoặc đã có `5` lời mời `PENDING`. | Mời trùng / thiếu ghế / >5 | Trả lỗi tương ứng: `INVITATION_ALREADY_SENT`, `SEAT_NOT_AVAILABLE`, hoặc giới hạn tối đa 5 lời mời đang chờ. | **P2** |
| **TC-F5-04** | Khách từ chối 1 lời mời cụ thể | `CUS_A` có 2 lời mời `PENDING` (`DRV_B`, `DRV_C`) | 1. `CUS_A` mở danh sách lời mời $\rightarrow$ bấm [Từ chối] lời mời của `DRV_C`. | Từ chối `DRV_C` | - Lời mời `DRV_C` chuyển `REJECTED`, `DRV_C` nhận thông báo.<br>- `TripRequest` vẫn giữ `OPEN` để chọn lời mời khác. | **P2** |
| **TC-F5-05** | Khách chấp thuận lời mời $\rightarrow$ Tạo vé `CONFIRMED` tức thì | `CUS_A` còn lời mời `PENDING` của `DRV_B` | 1. `CUS_A` bấm [Chấp thuận lời mời] của `DRV_B`, chọn điểm đón/trả & phương thức Tiền mặt/Stripe. | Chấp thuận `DRV_B` | - `TripRequest` chuyển `ACCEPTED`, lời mời `DRV_B` thành `ACCEPTED`, các lời mời chờ khác thành `REJECTED`.<br>- Tự động tạo vé **`CONFIRMED`** (không qua chờ duyệt) & **trừ ngay 2 ghế** trên chuyến `DRV_B`. | **P1** |
| **TC-F5-06** | Khách chủ động hủy yêu cầu tìm xe | Tạo 1 `TripRequest` mới đang `OPEN` có lời mời `PENDING` | 1. Mở chi tiết yêu cầu $\rightarrow$ bấm [Hủy yêu cầu]. | Yêu cầu `OPEN` | `TripRequest` chuyển `CANCELLED`, toàn bộ lời mời `PENDING` tự động chuyển `REJECTED`. | **P2** |
| **TC-F5-07** | Yêu cầu tìm xe tự động hết hạn sau 24h (`EXPIRED`) | Có `TripRequest` quá `MARKETPLACE_REQUEST_TTL` | 1. Chờ/chạy scheduler hết hạn yêu cầu trên `trip-service`. | Quá 24h | `TripRequest` chuyển `EXPIRED`, các lời mời `PENDING` chuyển `REJECTED`, thông báo cho khách. | **P2** |

---

# LUỒNG 6: VẬN HÀNH HÀNH TRÌNH, QUYẾT TOÁN FINTECH & ĐÁNH GIÁ

### 6.1. Vận hành Chuyến xe & Vòng đời Tự động
| ID | Tên Test Case | Điều kiện tiên quyết | Các bước thực hiện | Dữ liệu kiểm thử | Kết quả mong đợi | Mức độ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-F6-01** | Chặn bắt đầu chuyến xe rỗng (0 hành khách) | Có 1 chuyến `OPEN` chưa có vé `CONFIRMED` nào | 1. Tài xế bấm **[Bắt đầu chuyến đi]**. | Khách `CONFIRMED` = `0` | Trả lỗi `CANNOT_START_WITHOUT_PASSENGERS`, chặn bắt đầu chuyến. | **P1** |
| **TC-F6-02** | Bắt đầu hành trình thành công (`STARTED`) | `TRIP_B` có vé `CONFIRMED` (từ Luồng 3) | 1. `DRV_B` bấm **[Bắt đầu chuyến đi]**. | Có vé `CONFIRMED` | Chuyến chuyển `STARTED`; các vé `WAITING_DRIVER_APPROVAL` còn sót tự động bị hủy để khóa sổ. | **P1** |
| **TC-F6-03** | Hoàn thành chuyến xe (`COMPLETED`) | `TRIP_B` đang `STARTED` | 1. `DRV_B` bấm **[Hoàn thành chuyến đi]**. | Chuyến `STARTED` | Chuyến & các vé `CONFIRMED` chuyển `COMPLETED`; phát Kafka `trip-completed` / `booking-completed` kích hoạt quyết toán tài chính. | **P1** |
| **TC-F6-04** | Tự động Hủy chuyến trễ $> 1$ giờ & Trừ 5 điểm uy tín | Chuyến `OPEN`/`FULL` quá `departureTime + 1h` chưa bấm Start (có khách) | 1. Chờ/chạy `TripLifecycleScheduler`. | Trễ $> 60$ phút | Chuyến tự động chuyển `CANCELED`, vé chuyển `CANCELLED_DRIVER` & void Stripe; phát `driver.reputation.penalty` **trừ 5 điểm uy tín** tài xế (nếu có khách). | **P2** |
| **TC-F6-05** | Tự động Hoàn tất chuyến trễ $> 30$ phút & Trừ 2 điểm uy tín | Chuyến `STARTED` quá `arrivalTime + 30p` chưa bấm Complete | 1. Chờ/chạy `TripLifecycleScheduler`. | Trễ $> 30$ phút | Chuyến tự động chuyển `COMPLETED`, kích hoạt Payout và phát `driver.reputation.penalty` **trừ 2 điểm uy tín** tài xế. | **P2** |

### 6.2. Quyết toán Dòng tiền, 3 Kịch bản Cấn trừ Nợ & Ví Công nợ
| ID | Tên Test Case | Điều kiện tiên quyết | Các bước thực hiện | Dữ liệu kiểm thử | Kết quả mong đợi | Mức độ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-F6-06** | Hoàn thành vé Tiền mặt $\rightarrow$ Ghi nhận nợ hoa hồng (`CASH_COMMISSION`) | Vé `CASH` giá `200.000` đ hoàn thành, hoa hồng `18%` | 1. Kiểm tra Ví tài xế & `debt_ledger` ngay sau khi hoàn thành vé `CASH`. | Vé `CASH` `200.000` đ, Rate `18%` | - Không gọi Stripe.<br>- Dư nợ `systemDebt` của tài xế **tăng thêm `36.000` đ**.<br>- Bảng Ledger ghi biến động loại `CASH_COMMISSION`. | **P1** |
| **TC-F6-07** | Kịch bản 1 Stripe: Không nợ sàn ($debt \le 0$) $\rightarrow$ Transfer 100% | Tài xế `debt = 0` đ; vé Stripe `200.000` đ hoàn thành (`18%` phí $\rightarrow$ thu nhập `164.000` đ) | 1. Hoàn thành chuyến có vé Stripe `200.000` đ. | Thu nhập: `164.000` đ<br>Nợ cũ: `0` đ | - Stripe capture `200.000` đ.<br>- `debtDeducted = 0` đ.<br>- Gọi Stripe `Transfer.create` chuyển đủ **`164.000` đ**, `PayoutStatus = COMPLETED`. | **P1** |
| **TC-F6-08** | Kịch bản 2 Stripe: Nợ nhỏ hơn thu nhập ($0 < debt < income$) | Tài xế có nợ `64.000` đ; vé Stripe thu nhập `164.000` đ | 1. Hoàn thành chuyến có vé Stripe `200.000` đ. | Thu nhập: `164.000` đ<br>Nợ cũ: `64.000` đ | - `debtDeducted = 64.000` đ (nợ về `0` đ).<br>- Gọi Stripe `Transfer.create` chuyển **`100.000` đ**.<br>- `PayoutStatus = COMPLETED`, Ledger ghi cấn trừ `64.000` đ. | **P1** |
| **TC-F6-09** | Kịch bản 3 Stripe: Nợ $\ge$ thu nhập ($debt \ge income$) | Tài xế có nợ `300.000` đ; vé Stripe thu nhập `164.000` đ | 1. Hoàn thành chuyến có vé Stripe `200.000` đ. | Thu nhập: `164.000` đ<br>Nợ cũ: `300.000` đ | - `debtDeducted = 164.000` đ, `finalPayoutAmount = 0` đ.<br>- **Không gọi Stripe Transfer API**.<br>- `PayoutStatus = FULL_DEBT_OFFSET`, `stripe_transfer_id = "N/A_FULL_OFFSET"`.<br>- Nợ mới giảm còn **`136.000` đ**. | **P1** |
| **TC-F6-10** | Tài xế chưa onboard Stripe (`SKIPPED_NOT_ONBOARDED`) | `DRV_C` (`stripePayoutsEnabled = false`) có vé Stripe hoàn thành | 1. Hoàn thành chuyến có vé Stripe của `DRV_C`. | Chưa onboard Stripe | Ghi nhận `PayoutStatus = SKIPPED_NOT_ONBOARDED`, tiền được giữ an toàn trên nền tảng chờ liên kết. | **P2** |
| **TC-F6-11** | Nạp tiền thanh toán nợ sàn qua Stripe (`wallet/confirm`) | Tài xế đang nợ `400.000` đ (hoặc `600.000` đ bị khóa tạo chuyến) | 1. Mở Ví $\rightarrow$ [Nạp tiền trả nợ] $\rightarrow$ nhập số tiền $\rightarrow$ thanh toán thẻ `4242...` trên PaymentSheet. | Nạp `400.000` đ | - `/payments/wallet/confirm` xác nhận thành công.<br>- Dư nợ giảm về `0` đ, ghi Ledger, gỡ cờ chặn tạo chuyến ngay lập tức. | **P1** |
| **TC-F6-12** | Nạp tiền trả nợ thất bại khi thẻ bị từ chối | Tài xế đang nợ `200.000` đ | 1. Thực hiện nạp tiền trả nợ nhưng nhập thẻ `4000 0000 0000 0002`. | Thẻ bị từ chối | App báo thanh toán thất bại, dư nợ của tài xế giữ nguyên `200.000` đ. | **P2** |

### 6.3. Đánh giá Chuyến đi & Công thức Rating Thực tế
| ID | Tên Test Case | Điều kiện tiên quyết | Các bước thực hiện | Dữ liệu kiểm thử | Kết quả mong đợi | Mức độ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-F6-13** | Khách đánh giá chuyến đi thành công (`COMPLETED`) | Vé `BK_STRIPE_1` đã `COMPLETED` ở TC-F6-03 | 1. `CUS_A` mở vé $\rightarrow$ [Đánh giá] $\rightarrow$ chọn `4` sao, nhập nhận xét $\rightarrow$ [Gửi]. | Rating: `4` | Lưu Review vào MongoDB, bắn Kafka `driver-rating-updated`, cập nhật `driverRating` cho `DRV_B`. | **P1** |
| **TC-F6-14** | Xác minh công thức Rating trung bình cộng số học | `DRV_B` đang có 1 đánh giá `4` sao ($v = 1$) | 1. Khách thứ 2 (`CUS_B`) đánh giá `5` sao cho `DRV_B`. | Rating mới: `5` | Tổng lượt $v = 2$, điểm trung bình = $\frac{4.0 + 5.0}{2} = \mathbf{4.5}$ sao (không bị làm mịn Bayesian ảo). | **P1** |
| **TC-F6-15** | Chặn đánh giá trùng lặp trên cùng 1 vé | `BK_STRIPE_1` đã đánh giá ở TC-F6-13 | 1. Thử gửi đánh giá lần 2 cho `BK_STRIPE_1`. | `bookingId` đã đánh giá | Trả lỗi `REVIEW_ALREADY_EXISTS`, hiển thị đánh giá đã gửi trước đó. | **P2** |

---

# LUỒNG 7: THỐNG KÊ ADMIN, PHÁT SÓNG THÔNG BÁO & BẢO MẬT TÀI KHOẢN

### 7.1. Thống kê Doanh thu & Công nợ trên Web Admin
| ID | Tên Test Case | Điều kiện tiên quyết | Các bước thực hiện | Dữ liệu kiểm thử | Kết quả mong đợi | Mức độ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-F7-01** | Xem Dashboard Phân tích Doanh thu (GMV, Hoa hồng, Nợ) | Đã có các vé `COMPLETED` từ Luồng 6 | 1. Admin mở Phân tích doanh thu, chọn khoảng ngày hôm nay, phương thức "Tất cả". | Khoảng ngày có dữ liệu | Hiển thị chính xác thẻ KPI (Tổng GMV, GMV Tiền mặt, GMV Stripe, Hoa hồng, Nợ treo, Nợ đã cấn trừ) và biểu đồ theo ngày khớp với Luồng 6. | **P1** |
| **TC-F7-02** | Xuất báo cáo thống kê ra tệp Excel | Đang ở trang Phân tích doanh thu | 1. Bấm nút [Xuất báo cáo Excel]. | Dữ liệu tháng hiện tại | Trình duyệt tải xuống tệp `.xlsx` chứa đầy đủ số liệu doanh thu/công nợ khớp với bảng hiển thị. | **P2** |
| **TC-F7-03** | Xem Bảng Công nợ & Lịch sử biến động nợ của 1 tài xế | Đã phát sinh biến động nợ ở Luồng 6 | 1. Vào tab Công nợ tài xế $\rightarrow$ chọn `DRV_B`. | Tài xế `DRV_B` | Hiển thị đúng `systemDebt`, uy tín, rating và từng dòng biến động trong `debt_ledger` (loại, số tiền, nợ trước, nợ sau, thời điểm). | **P2** |
| **TC-F7-04** | Thống kê khi khoảng ngày không có dữ liệu | Chọn khoảng ngày ở tương lai | 1. Chọn khoảng ngày năm sau trên trang Phân tích doanh thu. | Ngày không có vé | Các chỉ số KPI bằng `0`, hiển thị thông báo không có dữ liệu (không lỗi UI/API). | **P2** |

### 7.2. Phát sóng Thông báo & Hộp thư In-App
| ID | Tên Test Case | Điều kiện tiên quyết | Các bước thực hiện | Dữ liệu kiểm thử | Kết quả mong đợi | Mức độ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-F7-05** | Admin lọc đối tượng & Xem trước số người nhận | Admin mở trang Phát sóng thông báo | 1. Nhập tiêu đề, nội dung.<br>2. Chọn vai trò `DRIVER`, tỉnh `Hà Nội`, kênh `IN_APP` & `WEBSOCKET`.<br>3. Bấm [Xem trước]. | Role: `DRIVER`, Tỉnh: `Hà Nội` | Hiển thị chính xác số lượng người nhận thỏa mãn điều kiện lọc từ `identity-service`. | **P1** |
| **TC-F7-06** | Admin Gửi phát sóng & Tài xế nhận realtime | `DRV_B` đang mở Driver App (trực tuyến) | 1. Admin bấm **[Gửi ngay]**. | Chiến dịch từ TC-F7-05 | - Lưu chiến dịch trạng thái `SENT`.<br>- Đẩy bản tin lên `/topic/announcements`, Driver App đang mở hiển thị thông báo ngay lập tức. | **P1** |
| **TC-F7-07** | Kiểm tra Hộp thư Thông báo In-App & Đánh dấu đã đọc | Đã có thông báo từ TC-F7-06 và các luồng trước | 1. Mở màn hình Hộp thư Thông báo trên Customer/Driver App.<br>2. Bấm vào 1 thông báo chưa đọc. | Thông báo mới | Danh sách hiển thị đầy đủ thông báo; trạng thái chuyển sang đã đọc và giảm số đếm chưa đọc (badge). | **P2** |

### 7.3. Bảo mật Tài khoản, Đổi mật khẩu OTP & Quản lý Token
| ID | Tên Test Case | Điều kiện tiên quyết | Các bước thực hiện | Dữ liệu kiểm thử | Kết quả mong đợi | Mức độ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-F7-08** | Đổi mật khẩu qua mã OTP 6 số gửi Email | Đã đăng nhập `CUS_A` | 1. Vào Cài đặt $\rightarrow$ [Đổi mật khẩu], nhập mật khẩu hiện tại.<br>2. Lấy mã OTP 6 số trong email.<br>3. Nhập OTP & mật khẩu mới $\rightarrow$ Xác nhận. | OTP 6 số trong Redis | - Kiểm tra OTP hợp lệ, cập nhật mật khẩu mã hóa BCrypt mới và xóa OTP khỏi Redis.<br>- Đăng nhập lại bằng mật khẩu mới thành công. | **P1** |
| **TC-F7-09** | Làm mới phiên đăng nhập (Refresh Token) | Đang giữ `refreshToken` hợp lệ | 1. Khi `accessToken` hết hạn (hoặc gọi endpoint `/auth/refresh`), gửi `refreshToken` lên `identity-service`. | `refreshToken` hợp lệ | Cấp `accessToken` mới hợp lệ mà không bắt người dùng đăng nhập lại. | **P2** |
| **TC-F7-10** | Đăng xuất & Thu hồi Token | Đang đăng nhập | 1. Bấm **[Đăng xuất]** trên App.<br>2. Thử dùng lại `accessToken` cũ để gọi API. | `accessToken` cũ | - `identity-service` xóa `accessToken` khỏi Redis và thu hồi `refreshToken`.<br>- Gọi API bằng token cũ bị từ chối (`401 Unauthorized`). | **P1** |
| **TC-F7-11** | Tự động dọn dẹp Token hết hạn (`cleanUpExpiredTokens`) | Có token hết hạn trong bảng lưu token | 1. Kích hoạt/kiểm tra scheduler `AuthenticationService.cleanUpExpiredTokens` (chạy 02:00 sáng hàng ngày). | Token quá hạn | Toàn bộ token quá hạn bị xóa sạch khỏi CSDL. | **P2** |
