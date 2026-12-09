import React, { useEffect, useState } from 'react';
import { View, Text, Modal, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiService } from '../services/apiService';
import { DEFAULT_TIMEOUT_CONFIGS, formatDurationVi } from '../utils/policyConfig';

const COLORS = { surface: '#FFFFFF', primary: '#0ea5e9', text: '#0F172A', textMuted: '#64748B' };

const PolicyItem = ({ title, children }) => (
  <View style={styles.policyItem}>
    <View style={styles.policyItemDot} />
    <View style={{ flex: 1 }}>
      <Text style={styles.policyItemTitle}>{title}</Text>
      <Text style={styles.policyItemDesc}>{children}</Text>
    </View>
  </View>
);

// Popup "Chính sách & An toàn": cam kết bảo vệ hành khách, hủy vé, đổi điểm đón/trả...
export default function PolicyModal({ visible, onClose }) {
  const [cfg, setCfg] = useState(DEFAULT_TIMEOUT_CONFIGS);

  useEffect(() => {
    if (!visible) return;
    apiService.getSystemTimeouts()
      .then(res => { if (res?.data?.result) setCfg(prev => ({ ...prev, ...res.data.result })); })
      .catch(() => {});
  }, [visible]);

  const dur = (key) => formatDurationVi(cfg[key] ?? DEFAULT_TIMEOUT_CONFIGS[key]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.policyModalCard}>
          <View style={styles.policyModalHeader}>
            <View style={styles.policyModalIconCircle}>
              <Ionicons name="shield-checkmark" size={24} color="#16A34A" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.policyModalTitle}>Chính sách & An toàn</Text>
              <Text style={styles.policyModalSub}>VINFLASH cam kết bảo vệ quyền lợi tối đa</Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close" size={22} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView style={{ maxHeight: 400 }} showsVerticalScrollIndicator={false}>
            <PolicyItem title="Cam kết bảo vệ hành khách 100%">
              Hủy miễn phí trước {dur('CUSTOMER_CANCEL_CUTOFF')}, tài xế xác thực sinh trắc học và hoàn tiền tự động.
            </PolicyItem>
            <PolicyItem title="Hủy vé & Hoàn tiền linh hoạt">
              Hành khách được hoàn lại 100% tiền cọc khi hủy trước giờ khởi hành trên {dur('CUSTOMER_CANCEL_CUTOFF')}. Nếu hủy cận giờ, tiền cọc sẽ được chuyển hỗ trợ chi phí cho tài xế.
            </PolicyItem>
            <PolicyItem title="Tài xế xác minh danh tính 100%">
              Toàn bộ tài xế bắt buộc xác thực CCCD gắn chip, Bằng lái xe hợp lệ và eKYC sinh trắc học khuôn mặt trước khi nhận khách.
            </PolicyItem>
            <PolicyItem title="Đổi điểm đón/trả tiện lợi">
              Hỗ trợ gửi yêu cầu đổi điểm đón/trả tối đa 2 lần trước giờ chạy {dur('BOOKING_MODIFICATION_CUTOFF')}. Tài xế sẽ phản hồi duyệt trong vòng {dur('BOOKING_MODIFICATION_RESPONSE_TIMEOUT')}.
            </PolicyItem>
            <PolicyItem title="Không phụ thu phát sinh">
              Giá vé hiển thị là giá trọn gói cuối cùng theo lộ trình đã đăng ký, cam kết không ép giá hay tính thêm phí ẩn trên xe.
            </PolicyItem>
          </ScrollView>

          <TouchableOpacity style={styles.policyCloseBtn} onPress={onClose}>
            <Text style={styles.policyCloseBtnText}>Đã hiểu & Đồng ý</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  policyModalCard: {
    backgroundColor: COLORS.surface, borderRadius: 24, padding: 22, width: '100%', maxWidth: 420,
    shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.2, shadowRadius: 20, elevation: 10,
  },
  policyModalHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  policyModalIconCircle: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#DCFCE7', justifyContent: 'center', alignItems: 'center' },
  policyModalTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  policyModalSub: { fontSize: 11, color: COLORS.textMuted, marginTop: 1 },
  policyItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 14 },
  policyItemDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#16A34A', marginTop: 6 },
  policyItemTitle: { fontSize: 13, fontWeight: '800', color: COLORS.text, marginBottom: 2 },
  policyItemDesc: { fontSize: 11.5, color: COLORS.textMuted, lineHeight: 17 },
  policyCloseBtn: { backgroundColor: COLORS.primary, paddingVertical: 12, borderRadius: 14, alignItems: 'center', marginTop: 8 },
  policyCloseBtnText: { color: '#FFF', fontSize: 13, fontWeight: '800' },
});
