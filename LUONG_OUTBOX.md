# Outbox hoạt động ra sao: luồng khách huỷ vé

Ví dụ: khách **huỷ một vé 2 ghế đã được tài xế duyệt** (`CONFIRMED`), thanh toán Stripe đang giữ tiền (`HOLDING`).
Luồng này đi qua đủ các phần: ghi outbox, relay gửi Kafka, và hai service nhận sự kiện.

## 1. Vấn đề Outbox giải quyết

Huỷ vé phải làm hai việc ở hai hệ thống khác nhau: **ghi MySQL** (vé đã huỷ) và **gửi Kafka** (báo trả ghế, huỷ giữ tiền).
Không có transaction nào bao được cả hai.

| Cách cũ: gửi Kafka ngay trong transaction | Hậu quả |
|---|---|
| Gửi được nhưng DB commit lỗi | Ghế được trả dù vé **chưa** huỷ |
| DB commit được nhưng Kafka đang chết | Vé đã huỷ nhưng ghế **không** được trả, tiền vẫn bị giữ |

**Cách mới:** không gửi Kafka trong request. Chỉ ghi "cần gửi sự kiện này" vào bảng `outbox_event`, chung transaction với vé. Một job gửi sau.

## 2. Toàn cảnh

```mermaid
sequenceDiagram
    autonumber
    participant App as App khách
    participant B as booking-service
    participant DB as booking_service_db
    participant R as OutboxRelay (job 2s)
    participant K as Kafka
    participant T as trip-service
    participant P as payment-service

    App->>B: Huỷ vé
    rect rgb(230, 240, 255)
    Note over B,DB: MỘT transaction
    B->>DB: booking = CANCELLED_USER
    B->>DB: INSERT outbox: booking.cancelled
    B->>DB: INSERT outbox: booking.cancell.request
    end
    B-->>App: Huỷ thành công

    R->>DB: SELECT dòng có sent_at IS NULL
    R->>K: send
    K-->>R: ack
    R->>DB: UPDATE sent_at

    K->>T: booking.cancelled
    T->>T: Trả 2 ghế + lưu eventId
    K->>P: booking.cancell.request
    P->>P: Huỷ giữ tiền Stripe, payment = VOIDED
```

Khách nhận kết quả **trước khi** sự kiện được gửi. Ghế và tiền được xử lý sau đó vài giây.

## 3. Từng bước

### Bước 1: Service đổi trạng thái vé

`BookingService.cancelBooking` (`@Transactional`) kiểm tra chủ vé, trạng thái và hạn huỷ, rồi:

```java
booking.setStatus(BookingStatus.CANCELLED_USER);
...
Booking saved = bookingRepository.save(booking);

if (oldStatus == BookingStatus.CONFIRMED) {
    publishBookingCancelled(saved, correlationId, cancelReason);   // -> trip-service trả ghế
}
...
publishBookingCancellRequested(saved, correlationId, cancelReason); // -> payment-service
```

Phần này **không phải sửa** khi thêm Outbox.

### Bước 2: Publisher ghi vào outbox thay vì gửi Kafka

`BookingServicePublisher`:

```java
String payload = objectMapper.writeValueAsString(event);
outboxWriter.append(bookingCancelledTopic, event.getBookingId(), payload);
// trước đây: kafkaTemplate.send(bookingCancelledTopic, event.getBookingId(), payload);
```

`OutboxWriter`:

```java
@Transactional(propagation = Propagation.MANDATORY)
public void append(String topic, String key, String payload) {
    outboxEventRepository.save(...);
}
```

`MANDATORY` nghĩa là **bắt buộc đang có transaction**. Ai gọi ngoài transaction sẽ bị ném lỗi ngay, tránh việc sự kiện được lưu tách rời khỏi vé.

Sau khi commit, bảng `outbox_event` trông như sau (giá trị minh hoạ):

| id | topic | message_key | payload | sent_at | attempts |
|---|---|---|---|---|---|
| 41 | booking.cancelled | bk-123 | `{"eventId":"e-aaa","tripId":"tr-9","seatCount":2,...}` | NULL | 0 |
| 42 | booking.cancell.request | bk-123 | `{"eventId":"e-bbb","bookingId":"bk-123",...}` | NULL | 0 |

Nếu bất kỳ bước nào trong transaction lỗi, **cả vé lẫn hai dòng này đều bị rollback**.

### Bước 3: Relay gửi lên Kafka

`OutboxRelay.publishPending` chạy mỗi 2 giây:

```java
@Scheduled(fixedDelayString = "${booking.outbox.fixed-delay-ms:2000}")
@SchedulerLock(name = "OutboxRelay_publish", lockAtMostFor = "2m")
public void publishPending() {
    for (OutboxEvent event : repository.findTop100BySentAtIsNullOrderByIdAsc()) {
        if (!publish(event) || System.nanoTime() > deadline) return;
    }
}
```

Trong `publish`:

```java
kafkaTemplate.send(topic, key, payload).get(10, TimeUnit.SECONDS); // CHỜ Kafka xác nhận
event.setSentAt(LocalDateTime.now());                              // rồi mới đánh dấu
```

| Chi tiết | Lý do |
|---|---|
| `.get(...)` chờ ack | `send()` là bất đồng bộ, không chờ thì không biết gửi được hay chưa |
| Sắp theo `id` tăng dần | Giữ đúng thứ tự ghi |
| Lỗi thì dừng cả lượt | Không cho sự kiện sau vượt sự kiện trước |
| `@SchedulerLock` (Redis) | Chạy nhiều instance cũng chỉ một instance gửi |
| Không bọc `@Transactional` | Không giữ transaction DB trong lúc chờ Kafka |

### Bước 4a: trip-service trả ghế

`TripServiceConsumer.onBookingCancelled` gọi:

```java
@Transactional
public void releaseOnce(String eventId, SeatReleaseRequest request) {
    if (processedEventRepository.existsById(eventId)) return;   // đã xử lý rồi -> bỏ qua
    tripService.releaseSeats(request);                          // +2 ghế, FULL -> OPEN
    processedEventRepository.save(new ProcessedEvent(eventId)); // ghi nhớ
}
```

Trả ghế và ghi nhớ `eventId` nằm chung một transaction. Consumer chỉ `ack` sau khi transaction đã commit.

### Bước 4b: payment-service huỷ giữ tiền

`PaymentServiceConsumer.onBookingCancelRequest` gọi `cancelPayment(bookingId)`. Hàm này đã chống trùng sẵn:

```java
if (payment.getStatus() == PaymentStatus.VOIDED) return;
```

Nếu chưa huỷ: gọi Stripe `paymentIntent.cancel()` và đặt `VOIDED`.

## 4. Khi có sự cố

| Sự cố | Chuyện gì xảy ra |
|---|---|
| Lỗi trước khi commit | Vé không đổi, không có dòng outbox, không sự kiện nào được gửi |
| Kafka chết | Khách vẫn huỷ được. Dòng 41 có `attempts` tăng dần, `sent_at` còn NULL. Kafka sống lại thì được gửi |
| booking-service chết sau commit | Dòng outbox còn trong DB, khởi động lại là gửi tiếp |
| Relay chết **sau khi Kafka nhận, trước khi ghi `sent_at`** | Sự kiện bị gửi **lần hai**. trip-service thấy `eventId` cũ nên bỏ qua, payment thấy đã `VOIDED` nên bỏ qua |
| Redis chết | ShedLock không lấy được khoá, relay tạm ngừng, sự kiện vẫn nằm trong DB |

Trường hợp gửi trùng là lý do Outbox chỉ đảm bảo **ít nhất một lần (at-least-once)**, và consumer phải idempotent.

## 5. Tự chạy thử

1. Bật MySQL, Redis, Kafka, Eureka, booking, trip, payment.
2. Đặt một vé và để tài xế duyệt. Ghi lại số ghế trống của chuyến.
3. **Tắt Kafka**, rồi huỷ vé. App vẫn báo thành công.
4. Kiểm tra:
   ```sql
   SELECT id, topic, sent_at, attempts, last_error
   FROM booking_service_db.outbox_event ORDER BY id DESC;
   ```
5. **Bật lại Kafka.** `sent_at` được điền, ghế của chuyến tăng lại, payment thành `VOIDED`.

Các bước này chưa được chạy thử trên máy, mới có test đơn vị cho relay và phần chống trả ghế trùng.

## 6. Câu hỏi phản biện hay gặp

**Sao không gửi Kafka sau khi commit (`@TransactionalEventListener`)?**
Service chết ngay sau commit thì sự kiện mất, vì nó chỉ nằm trong bộ nhớ. Outbox lưu nó trong DB.

**Sao không dùng Debezium (đọc binlog)?**
Trễ thấp hơn nhưng phải vận hành thêm Kafka Connect. Với quy mô đồ án, job quét 2 giây là đủ.

**Một sự kiện lỗi mãi thì sao?**
Nó chặn các sự kiện phía sau. Đây là đánh đổi để giữ thứ tự. Hướng cải tiến: quá N lần thì chuyển sang trạng thái lỗi và cảnh báo.

**Giới hạn khác**
- Outbox mới có ở booking-service.
- Nếu gọi Stripe `cancel()` lỗi, `cancelPayment` chỉ ghi log rồi vẫn đặt `VOIDED`, nên khoản giữ tiền có thể còn trên Stripe. Đây là hành vi có sẵn, Outbox không giải quyết.
