# Kịch bản & Thứ tự Demo Bảo vệ Đồ án — RideUp

> **Mục tiêu:** Demo theo **một câu chuyện xuyên suốt (End-to-End)** trong khoảng **7–10 phút**, thể hiện đầy đủ nghiệp vụ 3 vai trò (**Khách hàng – Tài xế – Quản trị viên**) cùng các điểm nhấn kỹ thuật (**Microservices, Kafka/WebSocket Realtime, AI eKYC**).

---

## 0. Chuẩn bị trước khi lên bục (Setup sẵn)

Mở sẵn **3 cửa sổ/thiết bị song song** để không mất thời gian đăng xuất/đăng nhập lại:

- [ ] **Admin Web (`rideUpMicroUi`):** Đã đăng nhập tài khoản Quản trị viên.
- [ ] **Driver App:** Đã đăng nhập tài khoản Tài xế **đã được duyệt** (chuẩn bị thêm 1 tài khoản mới chưa duyệt nếu muốn demo trực tiếp bước eKYC).
- [ ] **Customer App:** Đã đăng nhập tài khoản Khách hàng.
- [ ] **Hệ thống Backend:** Kiểm tra `discovery-server`, `api-gateway`, `kafka`, các microservice, database và `ai-service` đã khởi động ổn định; có sẵn dữ liệu tỉnh/xã và vài chuyến xe mẫu.

---

## 1. Thứ tự Demo chi tiết (6 Chặng)

### Chặng 1: Điểm nhấn AI eKYC & Thẩm định hồ sơ (~1.5 phút)
*Mục tiêu: Tạo ấn tượng ngay đầu với tính năng AI chống giả mạo và quy trình kiểm duyệt.*

1. **Tài xế:** Mở mục đăng ký hồ sơ tài xế → tải giấy tờ (CCCD/GPLX), khai báo phương tiện và thực hiện **xác thực khuôn mặt (eKYC)** qua `ai-service` (kiểm tra liveness/chống giả mạo).
2. **Admin Web:** Vào mục **Thẩm định hồ sơ** → kiểm tra thông tin, giấy tờ và kết quả xác thực AI → bấm **Phê duyệt**.

> **Mẹo tiết kiệm thời gian:** Nếu hội đồng muốn đi nhanh, có thể mở sẵn một hồ sơ mẫu trên Admin Web để giới thiệu luồng eKYC, rồi dùng luôn tài khoản Tài xế đã duyệt sẵn cho Chặng 2.

---

### Chặng 2: Luồng chính — Tạo chuyến, Tìm chuyến & Đặt vé (~2 – 2.5 phút)
*Mục tiêu: Chứng minh nghiệp vụ cốt lõi của hệ thống đặt xe.*

1. **Tài xế:** Tạo chuyến xe mới (chọn điểm đi/đến, điểm dừng dọc đường, giờ khởi hành, số ghế trống, giá vé — có kiểm tra khung giá trần/sàn).
2. **Khách hàng:** Tìm kiếm chuyến xe vừa tạo → xem chi tiết → chọn điểm đón/trả, số ghế, phương thức thanh toán → bấm **Đặt vé**.
3. **Tài xế:** Nhận thông báo có yêu cầu đặt vé mới → vào **Duyệt yêu cầu đặt vé** → bấm **Chấp nhận**.
4. **Khách hàng:** Kiểm tra trạng thái vé đã chuyển sang xác nhận (nếu demo thanh toán online thì thực hiện nhanh; nếu mạng chậm có thể chọn thanh toán tiền mặt).

---

### Chặng 3: Tương tác theo vé & Chỉnh sửa vé (~1.5 phút)
*Mục tiêu: Thể hiện giao tiếp realtime và khả năng xử lý thay đổi thông tin.*

1. **Nhắn tin theo vé:** Ngay khi vé được xác nhận, phòng chat gắn với vé tự động mở → **Khách hàng** gửi tin nhắn, **Tài xế** nhận và phản hồi ngay lập tức (minh họa WebSocket/Realtime).
2. **Sửa thông tin vé:** Khách hàng gửi yêu cầu đổi điểm đón hoặc ghi chú → Tài xế xem và duyệt yêu cầu chỉnh sửa vé.

---

### Chặng 4: Luồng đảo ngược — "Sàn chợ" & Mời ghép khách (~1.5 phút)
*Mục tiêu: Nhấn mạnh điểm khác biệt nghiệp vụ của RideUp so với ứng dụng đặt xe thông thường.*

1. **Khách hàng:** Khi không tìm thấy chuyến phù hợp → đăng nhu cầu đi xe lên **Sàn chợ**.
2. **Tài xế:** Mở **Sàn chợ**, lọc nhu cầu phù hợp → gửi **Lời mời ghép khách** gắn với chuyến xe của mình.
3. **Khách hàng:** Nhận thông báo lời mời → bấm **Chấp nhận** → hệ thống tự động tạo vé đặt chỗ tương ứng.

---

### Chặng 5: Vận hành hành trình, Đánh giá & Ví công nợ (~1.5 phút)
*Mục tiêu: Khép kín vòng đời chuyến đi và dòng tiền/công nợ.*

1. **Tài xế:** Bấm **Bắt đầu chuyến đi** → cập nhật trạng thái đón khách → bấm **Hoàn thành hành trình**.
2. **Khách hàng:** Vào lịch sử vé đã hoàn thành → thực hiện **Đánh giá tài xế** (chấm sao và viết nhận xét).
3. **Tài xế:** Mở **Ví công nợ** → chỉ ra hệ thống đã tự động ghi nhận hoa hồng/công nợ cho chuyến vừa hoàn tất (giới thiệu thêm lịch sử giao dịch và tính năng tất toán công nợ).

---

### Chặng 6: Quản trị hệ thống & Phát sóng thông báo — Chốt hạ (~1 phút)
*Mục tiêu: Khẳng định tính đồng bộ dữ liệu toàn hệ thống.*

1. **Admin Web:** Mở **Thống kê doanh thu & công nợ** → cho hội đồng thấy số liệu chuyến đi, doanh thu và công nợ vừa tăng theo luồng demo.
2. Lướt nhanh màn hình **Cấu hình tham số vận hành** (tỷ lệ hoa hồng, khung giá trần/sàn, thời gian chờ).
3. Vào **Phát sóng thông báo (Broadcast)** → gửi một thông báo toàn hệ thống → chuyển sang **Customer App / Driver App** thấy thông báo hiển thị ngay lập tức để kết thúc phần demo.

---

## 2. Phương án dự phòng rủi ro (Plan B)

- **Mạng hội trường chậm / cổng thanh toán sandbox lỗi:** Ưu tiên chọn phương thức **Tiền mặt** ở bước đặt vé, đồng thời chuẩn bị sẵn 1 vé đã thanh toán online thành công từ trước để trình chiếu khi cần.
- **Ánh sáng phòng bảo vệ tối / ngược sáng khiến eKYC khó nhận diện:** Chuẩn bị sẵn tài khoản đã hoàn tất eKYC để không làm gián đoạn mạch demo chính.
- **Bị hội đồng nhắc rút ngắn thời gian:** Ưu tiên hoàn thành trọn vẹn **Chặng 2** (Luồng đặt vé chính) và **Chặng 4** (Sàn chợ ghép xe), vì đây là hai luồng thể hiện rõ nhất giá trị cốt lõi của sản phẩm.
