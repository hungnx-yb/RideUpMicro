import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Modal,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Linking,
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

export default function HelpCenterModal({ visible, onClose }) {
  const [cfg, setCfg] = useState(DEFAULT_TIMEOUT_CONFIGS);
  const [expandedId, setExpandedId] = useState('book');

  useEffect(() => {
    if (!visible) return;
    apiService
      .getSystemTimeouts()
      .then((res) => {
        if (res?.data?.result) {
          setCfg((prev) => ({ ...prev, ...res.data.result }));
        }
      })
      .catch(() => {});
  }, [visible]);

  const dur = (key) => formatDurationVi(cfg[key] ?? DEFAULT_TIMEOUT_CONFIGS[key]);

  const faqs = [
    {
      id: 'book',
      question: 'Làm thế nào để đặt xe hoặc gửi yêu cầu tìm xe?',
      answer:
        'Tại màn hình Tìm chuyến, bạn chọn điểm đón, điểm trả, ngày đi và số ghế để tìm chuyến phù hợp. Nếu chưa thấy chuyến ưng ý, bạn có thể tạo yêu cầu tìm xe trên Chợ nhu cầu để tài xế gửi lời mời.',
    },
    {
      id: 'cancel',
      question: 'Chính sách hủy vé và hoàn tiền như thế nào?',
      answer: `Bạn có thể hủy vé miễn phí trước giờ khởi hành tối thiểu ${dur('CUSTOMER_CANCEL_CUTOFF')} và được hoàn 100% tiền đã thanh toán/đặt cọc qua thẻ. Sau mốc thời gian này, hệ thống không hỗ trợ tự hủy vé trên ứng dụng.`,
    },
    {
      id: 'modify',
      question: 'Tôi có thể sửa thông tin vé hoặc điểm đón/trả không?',
      answer: `Bạn được phép sửa thông tin vé (điểm đón, điểm trả, tên/SĐT hành khách, ghi chú) tối đa 2 lần trước giờ khởi hành ít nhất ${dur('BOOKING_MODIFICATION_CUTOFF')}. Khi vé đã được duyệt, tài xế sẽ phản hồi yêu cầu chỉnh sửa trong vòng ${dur('BOOKING_MODIFICATION_RESPONSE_TIMEOUT')}.`,
    },
    {
      id: 'payment',
      question: 'Ứng dụng hỗ trợ những hình thức thanh toán nào?',
      answer:
        'VINFLASH hỗ trợ thanh toán bằng Tiền mặt trực tiếp cho tài xế hoặc thanh toán trực tuyến qua Thẻ quốc tế (Stripe). Với thẻ quốc tế, tiền được giữ cọc an toàn và chỉ quyết toán khi chuyến đi hoàn thành.',
    },
    {
      id: 'contact',
      question: 'Làm sao để liên hệ với tài xế sau khi đặt vé?',
      answer:
        'Sau khi đặt vé, bạn có thể vào mục Chuyến đi của tôi -> Chi tiết chuyến đi và nhấn nút Nhắn tin để trao đổi trực tiếp với tài xế về điểm đón và thời gian xuất phát.',
    },
  ];

  const toggleFaq = (id) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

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
          <Text style={styles.headerTitle}>Trung tâm trợ giúp</Text>
          <View style={{ width: 34 }} />
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.heroCard}>
            <View style={styles.heroIconBox}>
              <Ionicons name="help-buoy-outline" size={26} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroTitle}>Chúng tôi luôn sẵn sàng hỗ trợ</Text>
              <Text style={styles.heroSub}>Thời gian hỗ trợ: 07:00 – 22:00 hàng ngày</Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Câu hỏi thường gặp</Text>
            {faqs.map((item) => {
              const isOpen = expandedId === item.id;
              return (
                <TouchableOpacity
                  key={item.id}
                  style={styles.faqCard}
                  activeOpacity={0.8}
                  onPress={() => toggleFaq(item.id)}
                >
                  <View style={styles.faqHeader}>
                    <Text style={styles.faqQuestion}>{item.question}</Text>
                    <Ionicons
                      name={isOpen ? 'chevron-up' : 'chevron-down'}
                      size={18}
                      color={COLORS.primary}
                    />
                  </View>
                  {isOpen && <Text style={styles.faqAnswer}>{item.answer}</Text>}
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Liên hệ hỗ trợ</Text>
            <TouchableOpacity
              style={styles.contactCard}
              activeOpacity={0.75}
              onPress={() => Linking.openURL('tel:19001900')}
            >
              <View style={styles.contactIconBox}>
                <Ionicons name="call-outline" size={20} color={COLORS.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.contactTitle}>Tổng đài hỗ trợ</Text>
                <Text style={styles.contactSub}>1900 1900 (Nhấn để gọi ngay)</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.contactCard}
              activeOpacity={0.75}
              onPress={() => Linking.openURL('mailto:support@vinflash.vn')}
            >
              <View style={styles.contactIconBox}>
                <Ionicons name="mail-outline" size={20} color={COLORS.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.contactTitle}>Email hỗ trợ</Text>
                <Text style={styles.contactSub}>support@vinflash.vn</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>
        </ScrollView>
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
  content: { padding: 16, paddingBottom: 36 },

  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.divider,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  heroIconBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(14, 165, 233, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  heroTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  heroSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 3 },

  section: { marginTop: 22 },
  sectionTitle: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    marginBottom: 10,
    marginLeft: 4,
    letterSpacing: 0.5,
  },
  faqCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  faqHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  faqQuestion: { flex: 1, fontSize: 14, fontWeight: '700', color: COLORS.text, lineHeight: 20 },
  faqAnswer: {
    fontSize: 13,
    color: COLORS.textMuted,
    lineHeight: 20,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
  },

  contactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: 16,
    borderRadius: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  contactIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(14, 165, 233, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  contactTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  contactSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
});
