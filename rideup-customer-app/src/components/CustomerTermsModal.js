import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Modal,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiService } from '../services/apiService';
import { DEFAULT_TIMEOUT_CONFIGS, formatDurationVi } from '../utils/policyConfig';
import { THEME_COLORS } from '../config/seasonalTheme';

const COLORS = {
  background: THEME_COLORS.background,
  surface: THEME_COLORS.surface,
  primary: THEME_COLORS.primary,
  text: '#0F172A',
  textMuted: '#64748B',
  border: '#E2E8F0',
  divider: '#F1F5F9',
};

export default function CustomerTermsModal({ visible, initialPart = 'terms', onClose }) {
  const [cfg, setCfg] = useState(DEFAULT_TIMEOUT_CONFIGS);
  const [activePart, setActivePart] = useState(initialPart);

  useEffect(() => {
    if (visible) {
      setActivePart(initialPart || 'terms');
      apiService
        .getSystemTimeouts()
        .then((res) => {
          if (res?.data?.result) {
            setCfg((prev) => ({ ...prev, ...res.data.result }));
          }
        })
        .catch(() => {});
    }
  }, [visible, initialPart]);

  const dur = (key) => formatDurationVi(cfg[key] ?? DEFAULT_TIMEOUT_CONFIGS[key]);

  const parts = [
    {
      key: 'terms',
      tabLabel: 'Điều khoản',
      title: 'ĐIỀU KHOẢN SỬ DỤNG DỊCH VỤ',
      sections: [
        {
          title: '1. Giới thiệu chung',
          paragraphs: [
            'Ứng dụng VINFLASH cung cấp nền tảng kết nối hành khách có nhu cầu di chuyển với tài xế chạy tuyến phù hợp, hỗ trợ đặt chỗ, theo dõi lịch trình, nhắn tin trao đổi và thanh toán minh bạch.',
          ],
        },
        {
          title: '2. Quyền & Nghĩa vụ của hành khách',
          bullets: [
            'Cung cấp chính xác thông tin hành khách, số điện thoại liên hệ và điểm đón/trả khi đặt vé.',
            'Có mặt đúng giờ tại điểm đón đã thỏa thuận với tài xế.',
            'Thanh toán đầy đủ cước phí theo đúng phương thức đã chọn (Tiền mặt hoặc Thẻ quốc tế).',
            'Tôn trọng tài xế và hành khách đi cùng, không mang theo hàng hóa cấm theo quy định pháp luật.',
          ],
        },
        {
          title: '3. Cam kết từ nền tảng',
          bullets: [
            'Toàn bộ tài xế đều được xác thực danh tính (CCCD, GPLX, eKYC khuôn mặt) và giấy tờ xe hợp lệ.',
            'Giá vé hiển thị là giá trọn gói cuối cùng, không phụ thu ẩn.',
          ],
        },
      ],
    },
    {
      key: 'privacy',
      tabLabel: 'Bảo mật',
      title: 'CHÍNH SÁCH BẢO MẬT & QUYỀN RIÊNG TƯ',
      sections: [
        {
          title: '1. Thông tin thu thập',
          bullets: [
            'Thông tin tài khoản: Họ tên, email, số điện thoại, ngày sinh, giới tính và ảnh đại diện.',
            'Thông tin chuyến đi: Điểm đón/trả, thời gian di chuyển, lịch sử đặt vé và đánh giá.',
          ],
        },
        {
          title: '2. Mục đích & Phạm vi sử dụng',
          bullets: [
            'Phục vụ xác nhận đặt chỗ, điều phối đón trả và hỗ trợ liên lạc giữa hành khách với tài xế.',
            'Chỉ chia sẻ thông tin cần thiết (tên, SĐT, điểm đón/trả) cho tài xế phụ trách chuyến sau khi đặt chỗ hợp lệ.',
            'Không bán hoặc cung cấp dữ liệu cá nhân cho bên thứ ba ngoài phạm vi vận hành dịch vụ và quy định pháp luật.',
          ],
        },
        {
          title: '3. An toàn dữ liệu',
          paragraphs: [
            'Dữ liệu thanh toán qua thẻ quốc tế được xử lý an toàn thông qua cổng thanh toán Stripe; ứng dụng không lưu trữ trực tiếp số thẻ của bạn.',
          ],
        },
      ],
    },
    {
      key: 'policy',
      tabLabel: 'Đặt & Hủy vé',
      title: 'CHÍNH SÁCH ĐẶT, SỬA & HỦY CHUYẾN',
      sections: [
        {
          title: '1. Hủy vé & Hoàn tiền',
          bullets: [
            `Hành khách được tự hủy vé trên ứng dụng trước giờ khởi hành tối thiểu ${dur('CUSTOMER_CANCEL_CUTOFF')}.`,
            'Vé thanh toán qua thẻ quốc tế (Stripe) sẽ được hoàn tiền 100% khi hủy hợp lệ hoặc khi tài xế từ chối/hủy chuyến.',
          ],
        },
        {
          title: '2. Sửa thông tin vé',
          bullets: [
            `Hỗ trợ gửi yêu cầu chỉnh sửa thông tin vé (điểm đón/trả, tên/SĐT hành khách, ghi chú) tối đa 2 lần trước giờ khởi hành ít nhất ${dur('BOOKING_MODIFICATION_CUTOFF')}.`,
            `Với vé đã xác nhận, tài xế có tối đa ${dur('BOOKING_MODIFICATION_RESPONSE_TIMEOUT')} để duyệt hoặc từ chối yêu cầu thay đổi.`,
          ],
        },
        {
          title: '3. Chợ nhu cầu tìm xe',
          bullets: [
            `Yêu cầu tìm xe trên Chợ nhu cầu có hiệu lực tối đa ${dur('MARKETPLACE_REQUEST_TTL')} nếu chưa được chốt chuyến.`,
          ],
        },
      ],
    },
  ];

  const current = parts.find((p) => p.key === activePart) || parts[0];

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close" size={26} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Điều khoản & Chính sách</Text>
          <View style={{ width: 34 }} />
        </View>

        <View style={styles.tabRow}>
          {parts.map((part) => {
            const active = part.key === current.key;
            return (
              <TouchableOpacity
                key={part.key}
                style={[styles.tabBtn, active && styles.tabBtnActive]}
                activeOpacity={0.8}
                onPress={() => setActivePart(part.key)}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {part.tabLabel}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.docCard}>
            <Text style={styles.docTitle}>{current.title}</Text>
            {current.sections.map((sec) => (
              <View key={sec.title} style={styles.secBlock}>
                <Text style={styles.secTitle}>{sec.title}</Text>
                {sec.paragraphs?.map((p, idx) => (
                  <Text key={idx} style={styles.paragraph}>{p}</Text>
                ))}
                {sec.bullets?.map((b, idx) => (
                  <View key={idx} style={styles.bulletRow}>
                    <View style={styles.bulletDot} />
                    <Text style={styles.bulletText}>{b}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity style={styles.closeActionBtn} activeOpacity={0.85} onPress={onClose}>
            <Text style={styles.closeActionText}>Đã hiểu</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  closeBtn: { padding: 4 },
  headerTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text },

  tabRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: COLORS.primary,
  },
  tabText: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  tabTextActive: { color: '#FFFFFF' },

  content: { padding: 16, paddingBottom: 28 },
  docCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  docTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.primary,
    marginBottom: 14,
  },
  secBlock: { marginBottom: 16 },
  secTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text, marginBottom: 6 },
  paragraph: { fontSize: 13, color: COLORS.textMuted, lineHeight: 20, marginBottom: 6 },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 6 },
  bulletDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: COLORS.primary, marginTop: 8 },
  bulletText: { flex: 1, fontSize: 13, color: COLORS.textMuted, lineHeight: 20 },

  footer: {
    padding: 16,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  closeActionBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  closeActionText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
