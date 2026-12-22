import React, { useState, useEffect, useCallback } from 'react';
import { isNoelTheme, THEME_COLORS, registerThemeRefresh } from '../config/seasonalTheme';
import NoelInnerBackground from '../components/NoelInnerBackground';
import { useFocusEffect } from '@react-navigation/native';
import {
  View, Text, StyleSheet, SafeAreaView,
  TouchableOpacity, ScrollView, Dimensions, ActivityIndicator,
  Modal, TextInput, Alert, KeyboardAvoidingView, Platform, Image,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { apiService } from '../services/apiService';
import { notificationSocket } from '../services/notificationSocket';
import LocationMapPicker from '../components/LocationMapPicker';
import { DEFAULT_TIMEOUT_CONFIGS, formatDurationVi } from '../utils/policyConfig';
import { resolveImageUrl } from '../utils/imageUrl';

const { width: SCREEN_W } = Dimensions.get('window');

// ===== DESIGN TOKENS =====
const buildColors = () => ({
  bg: THEME_COLORS.background, surface: THEME_COLORS.surface, primary: THEME_COLORS.primary, primaryDark: THEME_COLORS.primaryDark,
  text: '#0F172A', textSec: '#475569', textMuted: '#94A3B8',
  green: '#10b981', greenBg: 'rgba(16,185,129,0.08)',
  orange: '#f97316', orangeBg: 'rgba(249,115,22,0.08)',
  yellow: '#f59e0b', yellowBg: 'rgba(245,158,11,0.08)',
  red: '#ef4444', redBg: 'rgba(239,68,68,0.08)',
  border: '#E2E8F0', divider: '#F1F5F9',
});
const COLORS = buildColors();

// ===== STATUS CONFIG =====
const STATUS_MAP = {
  PENDING_PAYMENT: { label: 'Chờ thanh toán', color: COLORS.orange, bg: COLORS.orangeBg, icon: 'time-outline' },
  WAITING_DRIVER_APPROVAL: { label: 'Đang chờ tài xế duyệt', color: COLORS.yellow, bg: COLORS.yellowBg, icon: 'hourglass-outline' },
  CONFIRMED: { label: 'Đã xác nhận', color: COLORS.green, bg: COLORS.greenBg, icon: null },
  COMPLETED: { label: 'Hoàn thành', color: COLORS.green, bg: COLORS.greenBg, icon: 'checkmark-done-outline' },
  REJECTED_BY_DRIVER: { label: 'Bị từ chối', color: COLORS.red, bg: COLORS.redBg, icon: 'close-circle-outline' },
  EXPIRED: { label: 'Hết hạn', color: COLORS.red, bg: COLORS.redBg, icon: 'time-outline' },
  CANCELLED_USER: { label: 'Đã huỷ', color: COLORS.red, bg: COLORS.redBg, icon: 'close-circle-outline' },
  CANCELLED_DRIVER: { label: 'Tài xế huỷ chuyến', color: COLORS.red, bg: COLORS.redBg, icon: 'close-circle-outline' },
  CANCELLED_PAYMENT_FAILED: { label: 'Lỗi thanh toán', color: COLORS.red, bg: COLORS.redBg, icon: 'alert-circle-outline' },
};
const getStatus = (s) => STATUS_MAP[s] || { label: s || 'Không rõ', color: COLORS.textMuted, bg: '#f1f5f9', icon: 'ellipse-outline' };

const MOD_STATUS_MAP = {
  PENDING_DRIVER: { label: 'Chờ tài xế duyệt', color: '#f59e0b', bg: '#FEF3C7', icon: 'time-outline' },
  APPROVED: { label: 'Tài xế đã duyệt', color: '#10b981', bg: '#ECFDF5', icon: 'checkmark-circle-outline' },
  REJECTED: { label: 'Tài xế từ chối', color: '#ef4444', bg: '#FEF2F2', icon: 'close-circle-outline' },
  EXPIRED: { label: 'Hết hạn duyệt', color: '#64748b', bg: '#F1F5F9', icon: 'hourglass-outline' },
};
const getModStatus = (s) => MOD_STATUS_MAP[s] || { label: s || 'Chờ duyệt', color: '#64748b', bg: '#F1F5F9', icon: 'ellipse-outline' };

const getModificationChanges = (mod) => {
  if (!mod) return [];
  const normalize = (v) => (v == null ? '' : String(v).trim());
  const fields = [
    { key: 'pickup', icon: 'location', color: COLORS.primary, label: 'Điểm đón', oldVal: mod.oldPickupAddressText, newVal: mod.newPickupAddressText },
    { key: 'dropoff', icon: 'flag', color: COLORS.orange, label: 'Điểm trả', oldVal: mod.oldDropoffAddressText, newVal: mod.newDropoffAddressText },
    { key: 'passengerName', icon: 'person-outline', color: COLORS.primaryDark, label: 'Tên hành khách', oldVal: mod.oldPassengerName, newVal: mod.newPassengerName },
    { key: 'passengerPhone', icon: 'call-outline', color: COLORS.green, label: 'Số điện thoại', oldVal: mod.oldPassengerPhone, newVal: mod.newPassengerPhone },
    { key: 'note', icon: 'chatbubble-outline', color: COLORS.textSec, label: 'Ghi chú', oldVal: mod.oldNote, newVal: mod.newNote },
  ];
  const changed = fields.filter((f) => {
    const o = normalize(f.oldVal);
    const n = normalize(f.newVal);
    if (f.key === 'note') {
      return f.newVal != null && n !== o;
    }
    return n !== '' && n !== o;
  });
  if (changed.length > 0) return changed;
  return fields.slice(0, 2).filter((f) => normalize(f.newVal) !== '');
};

// ===== HELPERS =====
const money = (v) => `${Number(v || 0).toLocaleString('vi-VN')}đ`;
const fDate = (iso) => {
  if (!iso) return '--';
  const d = new Date(iso);
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
};
const fTime = (iso) => {
  if (!iso) return '--';
  return new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
};

const removeDiacritics = (str) => {
  if (!str) return '';
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
};

/**
 * Phân tách địa chỉ chuỗi thành { detail, ward, province }
 * Đảm bảo ô 'detail' chỉ chứa số nhà, ngõ, tên đường (không chứa phường hay tỉnh)
 */
const parseAddressComponents = (fullText, wardName = '', provinceName = '') => {
  if (!fullText) {
    return { detail: '', ward: wardName || '', province: provinceName || '' };
  }

  const parts = fullText.split(',').map(p => p.trim()).filter(Boolean);
  let detail = fullText;
  let parsedWard = wardName || '';
  let parsedProvince = provinceName || '';

  if (parts.length >= 3) {
    parsedProvince = provinceName || parts[parts.length - 1];
    parsedWard = wardName || parts[parts.length - 2];
    detail = parts.slice(0, -2).join(', ');
  } else if (parts.length === 2) {
    parsedProvince = provinceName || parts[1];
    detail = parts[0];
  }

  // Tinh chỉnh nếu detail vẫn còn dính phần phường hoặc tỉnh
  if (detail) {
    const detailParts = detail.split(',').map(p => p.trim()).filter(Boolean);
    const clean = [];
    const normWard = removeDiacritics(parsedWard);
    const normProv = removeDiacritics(parsedProvince);

    for (const p of detailParts) {
      const normP = removeDiacritics(p);
      if (normWard && (normP === normWard || normP.includes(normWard))) continue;
      if (normProv && (normP === normProv || normP.includes(normProv))) continue;
      clean.push(p);
    }
    if (clean.length > 0) {
      detail = clean.join(', ');
    }
  }

  return {
    detail: detail.trim(),
    ward: parsedWard.trim(),
    province: parsedProvince.trim(),
  };
};

/**
 * Ghép lại số nhà/đường với phường và tỉnh thành
 */
const buildFullAddress = (detail, ward, province) => {
  const parts = [];
  const cleanDetail = (detail || '').trim();
  if (cleanDetail) parts.push(cleanDetail);

  const normDetail = removeDiacritics(cleanDetail);
  if (ward && (!cleanDetail || !normDetail.includes(removeDiacritics(ward)))) {
    parts.push(ward.trim());
  }
  if (province && (!cleanDetail || !normDetail.includes(removeDiacritics(province)))) {
    parts.push(province.trim());
  }
  return parts.join(', ');
};

// ──────────────────────────────── COMPONENT ────────────────────────────────
const BookingDetailScreen = ({ route, navigation }) => {
  const { booking: initialBooking } = route.params || {};
  const [booking, setBooking] = useState(initialBooking || {});
  const [trip, setTrip] = useState(initialBooking?.trip || null);
  const [loadingTrip, setLoadingTrip] = useState(false);
  const [existingReview, setExistingReview] = useState(null);
  const [modifications, setModifications] = useState([]);
  const [loadingMods, setLoadingMods] = useState(false);
  const [showModHistory, setShowModHistory] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submittingMod, setSubmittingMod] = useState(false);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('Thay đổi kế hoạch cá nhân');
  const [customCancelReason, setCustomCancelReason] = useState('');
  const [submittingCancel, setSubmittingCancel] = useState(false);
  const [timeoutConfigs, setTimeoutConfigs] = useState(DEFAULT_TIMEOUT_CONFIGS);
  const [editForm, setEditForm] = useState({
    pickupDetailAddress: '',
    pickupWardId: '',
    dropoffDetailAddress: '',
    dropoffWardId: '',
    passengerName: '',
    passengerPhone: '',
    note: '',
  });

  const fetchModifications = useCallback(async (bookingId) => {
    if (!bookingId) return;
    setLoadingMods(true);
    try {
      const res = await apiService.getBookingModifications(bookingId);
      if (res?.data?.result) {
        setModifications(res.data.result);
      }
    } catch (err) {
      console.log('Fetch modifications error:', err);
    } finally {
      setLoadingMods(false);
    }
  }, []);

  const fetchBooking = useCallback(async () => {
    if (!booking?.id) return;
    try {
      const res = await apiService.getBookingDetail(booking.id);
      if (res?.data?.result) {
        setBooking(prev => ({ ...prev, ...res.data.result }));
      }
    } catch (err) {
      console.log('Fetch booking detail error in BookingDetail:', err);
    }
    fetchModifications(booking.id);
  }, [booking?.id, fetchModifications]);

  useEffect(() => {
    fetchBooking();
  }, [fetchBooking]);

  useEffect(() => {
    let unsubscribe = null;
    notificationSocket.connect();
    unsubscribe = notificationSocket.subscribe((newNoti) => {
      if (!newNoti) return;
      let meta = {};
      if (newNoti.metadata) {
        try {
          meta = typeof newNoti.metadata === 'string' ? JSON.parse(newNoti.metadata) : newNoti.metadata;
        } catch (_) { }
      }
      const targetBookingId = meta.bookingId || newNoti.bookingId;
      if (!targetBookingId || targetBookingId === booking?.id) {
        fetchBooking();
      }
    });
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [booking?.id, fetchBooking]);

  const fetchSystemTimeouts = useCallback(async () => {
    try {
      const res = await apiService.getSystemTimeouts();
      if (res?.data?.result) {
        const merged = { ...DEFAULT_TIMEOUT_CONFIGS, ...res.data.result };
        setTimeoutConfigs(merged);
        return merged;
      }
    } catch (err) {
      console.log('Fetch system timeouts error:', err);
    }
    return null;
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchSystemTimeouts();
    }, [fetchSystemTimeouts])
  );

  useEffect(() => {
    if (booking?.tripId) {
      setLoadingTrip(true);
      apiService.getTripDetail(booking.tripId)
        .then(res => {
          if (res?.data?.result) {
            setTrip(res.data.result);
          }
        })
        .catch(err => console.log('Fetch trip error in BookingDetail:', err))
        .finally(() => setLoadingTrip(false));
    }
  }, [booking?.tripId]);

  useEffect(() => {
    if (booking?.id) {
      AsyncStorage.getItem(`@review_${booking.id}`)
        .then(cached => {
          if (cached) {
            setExistingReview(JSON.parse(cached));
          }
        })
        .catch(() => { });

      if (booking?.status === 'COMPLETED') {
        apiService.getReviewByBookingId(booking.id)
          .then(res => {
            if (res?.data?.result) {
              setExistingReview(res.data.result);
              AsyncStorage.setItem(`@review_${booking.id}`, JSON.stringify(res.data.result)).catch(() => { });
            }
          })
          .catch(err => console.log('Check existing review error:', err));
      }
    }
  }, [booking?.id, booking?.status]);

  if (!booking || !booking.id) {
    return (
      <SafeAreaView style={s.safe}>
        <Text style={{ textAlign: 'center', marginTop: 80, color: COLORS.textMuted }}>Không tìm thấy thông tin chuyến đi.</Text>
      </SafeAreaView>
    );
  }

  const status = getStatus(booking.status);
  const shortCode = (booking.bookingCode || booking.id || '').toUpperCase();

  // Location breakdown & phân tách địa chỉ chi tiết sạch
  const pickupWardName = trip?.stops?.find(s => String(s.wardId) === String(booking.pickupWardId))?.addressText || '';
  const dropoffWardName = trip?.stops?.find(s => String(s.wardId) === String(booking.dropoffWardId))?.addressText || '';
  const startProvinceName = trip?.startAddressText || '';
  const endProvinceName = trip?.endAddressText || '';

  const rawPickupParsed = parseAddressComponents(booking.pickupAddressText, pickupWardName, startProvinceName);
  const rawDropoffParsed = parseAddressComponents(booking.dropoffAddressText, dropoffWardName, endProvinceName);

  const pickupDisplayProvince = startProvinceName || rawPickupParsed.province;
  const pickupDisplayWard = pickupWardName || rawPickupParsed.ward;
  const pickupDisplayDetail = rawPickupParsed.detail;

  const dropoffDisplayProvince = endProvinceName || rawDropoffParsed.province;
  const dropoffDisplayWard = dropoffWardName || rawDropoffParsed.ward;
  const dropoffDisplayDetail = rawDropoffParsed.detail;

  // ── Context‑aware actions ──
  const showChat = ['CONFIRMED', 'RESERVED', 'PENDING_PAYMENT'].includes(booking.status);
  const showRate = booking.status === 'COMPLETED';
  const showRebook = ['COMPLETED', 'CANCELLED_USER', 'CANCELLED_DRIVER', 'REJECTED_BY_DRIVER', 'EXPIRED', 'CANCELLED_PAYMENT_FAILED'].includes(booking.status);

  // ── Modification Calculations ──
  const pendingMod = modifications.find(m => m.status === 'PENDING_DRIVER');
  const pastMods = modifications.filter(m => m.status !== 'PENDING_DRIVER');
  const approvedCount = modifications.filter(m => m.status === 'APPROVED').length;
  const canModify = ['CONFIRMED', 'WAITING_DRIVER_APPROVAL'].includes(booking.status) && !pendingMod && approvedCount < 2;

  // ── Policy Configs ──
  const cancelCutoffMinutes = timeoutConfigs.CUSTOMER_CANCEL_CUTOFF ?? DEFAULT_TIMEOUT_CONFIGS.CUSTOMER_CANCEL_CUTOFF;
  const modCutoffMinutes = timeoutConfigs.BOOKING_MODIFICATION_CUTOFF ?? DEFAULT_TIMEOUT_CONFIGS.BOOKING_MODIFICATION_CUTOFF;
  const modResponseMinutes = timeoutConfigs.BOOKING_MODIFICATION_RESPONSE_TIMEOUT ?? DEFAULT_TIMEOUT_CONFIGS.BOOKING_MODIFICATION_RESPONSE_TIMEOUT;
  const cancelCutoffText = formatDurationVi(cancelCutoffMinutes);
  const modCutoffText = formatDurationVi(modCutoffMinutes);
  const modResponseText = formatDurationVi(modResponseMinutes);

  // ── Cancellation Calculations (REQ: Cho phép khách huỷ trước X phút cấu hình) ──
  const canCancel = ['CONFIRMED', 'WAITING_DRIVER_APPROVAL', 'PENDING_PAYMENT'].includes(booking.status);
  const tripDepTime = booking.trip?.departureTime || trip?.departureTime;
  const minutesUntilDep = tripDepTime
    ? (new Date(tripDepTime).getTime() - new Date().getTime()) / (1000 * 60)
    : 999999;
  const isPastCutoff = tripDepTime && minutesUntilDep < cancelCutoffMinutes;

  // ── Driver Details Resolution ──
  const resolvedDriverName = trip?.driverName || booking.trip?.driverName || booking.driverName || 'Tài xế';
  const resolvedDriverPhone = trip?.driverPhone || booking.trip?.driverPhone || booking.driverPhone || '';
  // Backend trả đường dẫn tương đối (vd: drivers/documents/x.jpg) → ghép thành URL Supabase công khai
  const resolvedDriverAvatar = resolveImageUrl(trip?.avatarUrl || booking.trip?.driverAvatar || null);
  const resolvedDriverRating = trip?.driverRating || booking.trip?.driverRating || 0;
  const resolvedVehicleInfo = [trip?.vehicleBrand, trip?.vehicleModel].filter(Boolean).join(' ')
    || booking.trip?.vehicleType
    || (booking.trip?.vehiclePlate ? `Xe ${booking.trip.vehiclePlate}` : '')
    || '';
  const resolvedVehicleName = [trip?.vehicleBrand, trip?.vehicleModel].filter(Boolean).join(' ') || booking.trip?.vehicleType || '';
  const resolvedPlate = trip?.plateNumber || booking.trip?.vehiclePlate || '';
  const hasDriverInfo = !!(trip?.driverName || booking.trip?.driverName || booking.driverName || trip?.driverId || booking.driverId);

  const handleOpenCancelModal = async () => {
    const latestConfigs = await fetchSystemTimeouts();
    const latestCancelCutoff = latestConfigs?.CUSTOMER_CANCEL_CUTOFF ?? cancelCutoffMinutes;
    const latestCancelCutoffText = formatDurationVi(latestCancelCutoff);
    const latestIsPastCutoff = tripDepTime && minutesUntilDep < latestCancelCutoff;

    if (booking.status === 'CONFIRMED' && latestIsPastCutoff) {
      Alert.alert(
        'Không thể hủy vé',
        `Theo chính sách của VINFLASH, chỉ được phép hủy vé trước giờ khởi hành tối thiểu ${latestCancelCutoffText}. Hiện chuyến xe đã quá cận giờ chạy.`
      );
      return;
    }
    setCancelReason('Thay đổi kế hoạch cá nhân');
    setCustomCancelReason('');
    setIsCancelModalOpen(true);
  };

  const handleConfirmCancel = async () => {
    const finalReason = cancelReason === 'Khác' ? customCancelReason.trim() : cancelReason;
    if (cancelReason === 'Khác' && !finalReason) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập lý do hủy chuyến.');
      return;
    }

    setSubmittingCancel(true);
    try {
      await apiService.cancelBooking(booking.id, finalReason);
      setIsCancelModalOpen(false);
      Alert.alert(
        'Đã hủy vé thành công',
        'Vé của bạn đã được hủy. Tiền thanh toán (nếu có) sẽ được xử lý hoàn lại theo chính sách của VINFLASH.',
        [{ text: 'Đồng ý', onPress: () => fetchBooking() }]
      );
    } catch (err) {
      console.log('Error cancelling booking:', err);
      const msg = err?.response?.data?.message || 'Có lỗi xảy ra khi hủy vé. Vui lòng thử lại.';
      Alert.alert('Không thể hủy vé', msg);
    } finally {
      setSubmittingCancel(false);
    }
  };

  const pickupWards = trip?.stops?.filter(s => s.stopType === 'PICKUP').map(s => ({ id: String(s.wardId), name: s.addressText })) || [];
  const dropoffWards = trip?.stops?.filter(s => s.stopType === 'DROPOFF').map(s => ({ id: String(s.wardId), name: s.addressText })) || [];

  const handleOpenEditModal = async () => {
    await fetchSystemTimeouts();
    // Chỉ lấy phần số nhà/tên đường vào ô chỉnh sửa chi tiết, loại bỏ phường/tỉnh
    const parsedPickup = parseAddressComponents(booking.pickupAddressText, pickupDisplayWard, pickupDisplayProvince);
    const parsedDropoff = parseAddressComponents(booking.dropoffAddressText, dropoffDisplayWard, dropoffDisplayProvince);

    setEditForm({
      pickupDetailAddress: parsedPickup.detail || '',
      pickupWardId: String(booking.pickupWardId || ''),
      dropoffDetailAddress: parsedDropoff.detail || '',
      dropoffWardId: String(booking.dropoffWardId || ''),
      passengerName: booking.passengerName || booking.userName || '',
      passengerPhone: booking.passengerPhone || booking.userPhone || '',
      note: booking.note || '',
    });
    setIsModalOpen(true);
  };

  const handleSendModification = async () => {
    if (!editForm.pickupDetailAddress.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập địa chỉ chi tiết (số nhà, tên đường) điểm đón.');
      return;
    }
    if (!editForm.dropoffDetailAddress.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập địa chỉ chi tiết (số nhà, tên đường) điểm trả.');
      return;
    }

    // Ghép số nhà đã sửa với Phường và Tỉnh cố định thành địa chỉ hoàn chỉnh gửi lên máy chủ
    const fullPickup = buildFullAddress(
      editForm.pickupDetailAddress,
      pickupDisplayWard,
      pickupDisplayProvince
    );
    const fullDropoff = buildFullAddress(
      editForm.dropoffDetailAddress,
      dropoffDisplayWard,
      dropoffDisplayProvince
    );

    setSubmittingMod(true);
    try {
      const payload = {
        pickupAddressText: fullPickup,
        pickupWardId: String(editForm.pickupWardId || booking.pickupWardId || '0'),
        dropoffAddressText: fullDropoff,
        dropoffWardId: String(editForm.dropoffWardId || booking.dropoffWardId || '0'),
        passengerName: editForm.passengerName.trim(),
        passengerPhone: editForm.passengerPhone.trim(),
        note: editForm.note.trim(),
      };
      const res = await apiService.requestBookingModification(booking.id, payload);
      setIsModalOpen(false);

      const isAutoUpdated = booking.status === 'WAITING_DRIVER_APPROVAL' || res?.data?.result?.status === 'APPROVED';
      if (isAutoUpdated) {
        Alert.alert(
          'Đã cập nhật thành công',
          'Chuyến đi đang chờ tài xế duyệt nên thông tin đón/trả và người đi đã được tự động cập nhật ngay vào vé.',
          [{ text: 'Đã hiểu' }]
        );
      } else {
        Alert.alert(
          'Đã gửi yêu cầu thành công',
          `Yêu cầu sửa đổi lộ trình đã được gửi tới tài xế. Tài xế có tối đa ${modResponseText} để phản hồi.`,
          [{ text: 'Đã hiểu' }]
        );
      }
      fetchModifications(booking.id);
      apiService.getBookingDetail(booking.id).then(res => {
        if (res?.data?.result) {
          setBooking(prev => ({ ...prev, ...res.data.result }));
        }
      });
    } catch (err) {
      console.log('Modify booking error:', err);
      const errMsg = err?.response?.data?.message || 'Không thể gửi yêu cầu chỉnh sửa lúc này. Vui lòng thử lại sau.';
      Alert.alert('Không thể chỉnh sửa', errMsg);
    } finally {
      setSubmittingMod(false);
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <NoelInnerBackground />
      {/* ── TOP BAR ── */}
      <View style={s.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={s.backBtn} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={22} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={s.topTitle}>Chi tiết chuyến đi</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* ═══ STATUS BANNER ═══ */}
        <View style={[s.statusBanner, { backgroundColor: status.bg, borderColor: status.color }]}>
          {status.icon && <Ionicons name={status.icon} size={28} color={status.color} />}
          <View style={{ marginLeft: 12, flex: 1 }}>
            <Text style={[s.statusLabel, { color: status.color }]}>{status.label}</Text>
            <Text style={s.statusCode}>Mã: {shortCode}</Text>
          </View>
        </View>

        {/* ═══ PENDING MODIFICATION ALERT ═══ */}
        {pendingMod && (
          <View style={s.modPendingCard}>
            <View style={s.modPendingHeader}>
              <View style={s.modPendingHeaderLeft}>
                <Ionicons name="time" size={18} color="#D97706" />
                <Text style={s.modPendingTitle}>YÊU CẦU ĐỔI LỘ TRÌNH ĐANG CHỜ DUYỆT</Text>
              </View>
            </View>

            <Text style={s.modPendingDesc}>
              Bạn đã đề xuất điều chỉnh thông tin đón/trả. Lộ trình mới sẽ được áp dụng ngay khi tài xế nhấn chấp thuận.
            </Text>

            <View style={s.modPendingDiff}>
              {getModificationChanges(pendingMod).map((change, idx) => (
                <View key={change.key} style={[s.modDiffRow, idx > 0 && { marginTop: 10 }]}>
                  <Ionicons name={change.icon} size={14} color={change.color} style={{ marginTop: 2, marginRight: 6 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.modDiffLabel}>{change.label}:</Text>
                    {!!change.oldVal && (
                      <Text style={s.modDiffOldValue}>Cũ: {change.oldVal}</Text>
                    )}
                    <Text style={s.modDiffValue}>Mới: {change.newVal || '(Không có)'}</Text>
                  </View>
                </View>
              ))}
            </View>

            <View style={s.modPendingFooter}>
              <Ionicons name="information-circle-outline" size={14} color="#D97706" style={{ marginRight: 4 }} />
              <Text style={s.modPendingFooterText}>
                Hết hạn duyệt: {fTime(pendingMod.expiresAt)} • {fDate(pendingMod.expiresAt)}
              </Text>
            </View>
          </View>
        )}

        {/* ═══ ROUTE CARD ═══ */}
        <View style={s.card}>
          <Text style={s.sectionTitle}>Lộ trình đón trả</Text>

          <View>
            {/* Pickup */}
            <View style={s.routeWrap}>
              <View style={s.routeTimeline}>
                <View style={[s.dot, { backgroundColor: COLORS.primary }]} />
                <View style={s.dashLine} />
              </View>
              <View style={[s.routeTexts, { paddingBottom: 20 }]}>
                <Text style={[s.routeTag, { color: COLORS.primary }]}>ĐIỂM ĐÓN</Text>
                {pickupDisplayProvince ? (
                  <View style={s.addrBreakdown}>
                    <View style={s.addrItemRow}>
                      <Text style={s.addrAreaText}>
                        <Text style={{ fontWeight: '700', color: COLORS.text }}>Tỉnh thành: </Text>{pickupDisplayProvince}
                      </Text>
                    </View>
                    {!!pickupDisplayWard && (
                      <View style={s.addrItemRow}>
                        <Text style={s.addrAreaText}>
                          <Text style={{ fontWeight: '700', color: COLORS.text }}>Phường/Xã: </Text>{pickupDisplayWard}
                        </Text>
                      </View>
                    )}
                    <View style={s.addrItemRow}>
                      <Text style={s.addrDetailText}>
                        <Text style={{ fontWeight: '700', color: COLORS.text }}>Địa chỉ chi tiết: </Text>{pickupDisplayDetail || 'Số nhà / điểm hẹn'}
                      </Text>
                    </View>
                  </View>
                ) : (
                  <Text style={s.routeAddr} numberOfLines={3}>{booking.pickupAddressText || booking.pickupLocation || 'Không rõ'}</Text>
                )}
              </View>
            </View>

            {/* Dropoff */}
            <View style={s.routeWrap}>
              <View style={s.routeTimeline}>
                <View style={[s.dot, { backgroundColor: COLORS.orange }]} />
              </View>
              <View style={s.routeTexts}>
                <Text style={[s.routeTag, { color: COLORS.orange }]}>ĐIỂM ĐẾN</Text>
                {dropoffDisplayProvince ? (
                  <View style={s.addrBreakdown}>
                    <View style={s.addrItemRow}>
                      <Text style={s.addrAreaText}>
                        <Text style={{ fontWeight: '700', color: COLORS.text }}>Tỉnh thành: </Text>{dropoffDisplayProvince}
                      </Text>
                    </View>
                    {!!dropoffDisplayWard && (
                      <View style={s.addrItemRow}>
                        <Text style={s.addrAreaText}>
                          <Text style={{ fontWeight: '700', color: COLORS.text }}>Phường/Xã: </Text>{dropoffDisplayWard}
                        </Text>
                      </View>
                    )}
                    <View style={s.addrItemRow}>
                      <Text style={s.addrDetailText}>
                        <Text style={{ fontWeight: '700', color: COLORS.text }}>Địa chỉ chi tiết: </Text>{dropoffDisplayDetail || 'Số nhà / điểm đến'}
                      </Text>
                    </View>
                  </View>
                ) : (
                  <Text style={s.routeAddr} numberOfLines={3}>{booking.dropoffAddressText || booking.dropoffLocation || 'Không rõ'}</Text>
                )}
              </View>
            </View>
          </View>
        </View>

        {/* ═══ DRIVER INFO ═══ */}
        {hasDriverInfo && (
          <View style={s.card}>
            <Text style={s.sectionTitle}>Tài xế</Text>
            <View style={s.driverRow}>
              <View style={[s.avatarCircle, resolvedDriverAvatar && { overflow: 'hidden' }]}>
                {resolvedDriverAvatar ? (
                  <Image source={{ uri: resolvedDriverAvatar }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                ) : (
                  <Ionicons name="person" size={26} color={COLORS.primary} />
                )}
              </View>
              <View style={{ flex: 1, marginLeft: 14 }}>
                <Text style={s.driverName}>{resolvedDriverName}</Text>
                {resolvedDriverRating > 0 && (
                  <View style={s.ratingRow}>
                    <Text style={[s.ratingText, { marginRight: 4 }]}>{resolvedDriverRating}</Text>
                    {(() => {
                      const r = Math.floor(Number(resolvedDriverRating) * 2) / 2;
                      return [1, 2, 3, 4, 5].map((i) => {
                        const name = r >= i ? 'star' : r >= i - 0.5 ? 'star-half' : 'star-outline';
                        return <Ionicons key={i} name={name} size={14} color="#f59e0b" style={{ marginRight: 1 }} />;
                      });
                    })()}
                  </View>
                )}
                {(!!resolvedVehicleName || !!resolvedPlate) && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 6, gap: 6 }}>
                    {!!resolvedVehicleName && (
                      <Text style={{ fontSize: 13, color: COLORS.textMuted, fontWeight: '600' }}>{resolvedVehicleName}</Text>
                    )}
                    {!!resolvedPlate && (
                      <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: COLORS.border, backgroundColor: '#F9FAFB' }}>
                        <Text style={{ fontSize: 12, fontWeight: '800', color: COLORS.text, letterSpacing: 0.5 }}>{resolvedPlate}</Text>
                      </View>
                    )}
                  </View>
                )}
              </View>
              {showChat && (
                <TouchableOpacity
                  style={s.driverChatBtn}
                  activeOpacity={0.7}
                  onPress={() => navigation.navigate('BookingChat', {
                    bookingId: booking.id,
                    tripId: booking.tripId || trip?.id,
                    driverId: trip?.driverId || booking.driverId,
                    driverName: resolvedDriverName,
                    driverPhone: resolvedDriverPhone,
                    driverAvatar: resolvedDriverAvatar,
                    vehicleInfo: resolvedVehicleInfo,
                  })}
                >
                  <Ionicons name="chatbubble-ellipses" size={18} color={COLORS.primary} />
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {/* ═══ TRIP INFO ═══ */}
        <View style={s.card}>
          <Text style={s.sectionTitle}>Thông tin chuyến</Text>

          {!!(booking.passengerName || booking.userName) && (
            <InfoRow icon="person-outline" label="Tên khách hàng" value={booking.passengerName || booking.userName} />
          )}
          {!!(booking.passengerPhone || booking.userPhone) && (
            <InfoRow icon="call-outline" label="Số điện thoại" value={booking.passengerPhone || booking.userPhone} />
          )}
          <InfoRow icon="calendar-outline" label="Thời gian đặt" value={`${fTime(booking.createdAt)}, ${fDate(booking.createdAt)}`} />
          {(trip?.departureTime || booking.trip?.departureDate) && (
            <InfoRow icon="airplane-outline" label="Khởi hành" value={`${fTime(trip?.departureTime || booking.trip?.departureDate)}, ${fDate(trip?.departureTime || booking.trip?.departureDate)}`} />
          )}
          <InfoRow icon="people-outline" label="Số ghế" value={`${booking.seatsBooked || booking.seatCount || 1} ghế`} />
          {(trip?.vehicleBrand || trip?.vehicleModel || booking.trip?.vehicleType) && (
            <InfoRow icon="car-outline" label="Phương tiện" value={`${trip?.vehicleBrand || ''} ${trip?.vehicleModel || ''}`.trim() || booking.trip?.vehicleType} />
          )}
        </View>

        {/* ═══ PRICING ═══ */}
        <View style={s.card}>
          <Text style={s.sectionTitle}>THANH TOÁN</Text>

          <View style={s.priceRow}>
            <Text style={s.priceLabel}>Giá vé</Text>
            <Text style={s.priceVal}>{money(booking.totalAmount || booking.totalPrice || booking.price)}</Text>
          </View>
          {booking.discountAmount > 0 && (
            <View style={s.priceRow}>
              <Text style={s.priceLabel}>Giảm giá</Text>
              <Text style={[s.priceVal, { color: COLORS.green }]}>-{money(booking.discountAmount)}</Text>
            </View>
          )}
          <View style={s.priceDivider} />
          <View style={s.priceRow}>
            <Text style={[s.priceLabel, { fontWeight: '800', color: COLORS.text }]}>Tổng thanh toán</Text>
            <Text style={[s.priceVal, { fontWeight: '800', color: COLORS.primary, fontSize: 20 }]}>
              {money(booking.totalAmount || booking.finalPrice || booking.totalPrice || booking.price)}
            </Text>
          </View>

          {/* ── Phương thức thanh toán ── */}
          <View style={s.priceDivider} />
          {(() => {
            const isStripe = booking.paymentMethod === 'STRIPE' || (booking.paymentMethod !== 'CASH' && booking.paymentStatus === 'HOLDING');
            const methodLabel = isStripe ? 'Thẻ quốc tế (Stripe)' : 'Tiền mặt';
            const methodIcon = isStripe ? 'card' : 'cash-outline';
            const methodColor = isStripe ? '#2563EB' : '#D97706';

            // Payment status config
            let statusLabel, statusIcon, statusBg, statusColor, guidanceText;
            if (isStripe) {
              if (booking.paymentStatus === 'PAID') {
                statusLabel = 'Đã thanh toán';
                statusIcon = 'checkmark-circle';
                statusBg = '#ECFDF5'; statusColor = '#059669';
                guidanceText = 'Số tiền đã được thanh toán thành công qua thẻ. Bạn không cần trả thêm cho tài xế.';
              } else if (booking.paymentStatus === 'REFUNDED' || booking.paymentStatus === 'VOIDED') {
                statusLabel = 'Đã hoàn tiền';
                statusIcon = 'refresh-circle';
                statusBg = '#F3F4F6'; statusColor = '#6B7280';
                guidanceText = 'Số tiền đã được hoàn về thẻ của bạn.';
              } else if (booking.paymentStatus === 'FAILED') {
                statusLabel = 'Thanh toán thất bại';
                statusIcon = 'close-circle';
                statusBg = '#FEF2F2'; statusColor = '#DC2626';
                guidanceText = 'Thanh toán qua thẻ không thành công. Vui lòng thử lại hoặc chọn phương thức khác.';
              } else if (booking.paymentStatus === 'HOLDING') {
                statusLabel = 'Đã giữ cọc qua thẻ';
                statusIcon = 'shield-checkmark';
                statusBg = '#EFF6FF'; statusColor = '#2563EB';
                guidanceText = 'Số tiền đang được giữ an toàn trên thẻ của bạn. Sau khi hoàn thành chuyến, tiền sẽ tự động chuyển cho tài xế.';
              } else {
                statusLabel = 'Chờ thanh toán';
                statusIcon = 'time-outline';
                statusBg = '#FEF3C7'; statusColor = '#D97706';
                guidanceText = 'Đang xử lý thanh toán qua thẻ...';
              }
            }

            return (
              <>
                <View style={s.priceRow}>
                  <Text style={s.priceLabel}>Phương thức</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    {isStripe && <Ionicons name={methodIcon} size={16} color={methodColor} style={{ marginRight: 5 }} />}
                    <Text style={[s.priceVal, { color: methodColor, fontSize: 14 }]}>{methodLabel}</Text>
                  </View>
                </View>

                {statusLabel && (
                  <View style={s.priceRow}>
                    <Text style={s.priceLabel}>Thanh toán</Text>
                    <View style={[s.payStatusBadge, { backgroundColor: statusBg }]}>
                      <Ionicons name={statusIcon} size={14} color={statusColor} style={{ marginRight: 4 }} />
                      <Text style={[s.payStatusText, { color: statusColor }]}>{statusLabel}</Text>
                    </View>
                  </View>
                )}

                {/* Guidance box */}
                {guidanceText ? (
                  <View style={[s.payGuidanceBox, { backgroundColor: statusBg, borderColor: statusColor + '30' }]}>
                    <Ionicons name="information-circle-outline" size={16} color={statusColor} style={{ marginRight: 8, marginTop: 1 }} />
                    <Text style={[s.payGuidanceText, { color: statusColor }]}>{guidanceText}</Text>
                  </View>
                ) : null}
              </>
            );
          })()}
        </View>

        {/* ═══ MODIFICATION HISTORY (DROPDOWN) ═══ */}
        {pastMods.length > 0 && (
          <View style={s.card}>
            <TouchableOpacity
              style={s.modHistoryHeaderBtn}
              activeOpacity={0.75}
              onPress={() => setShowModHistory(prev => !prev)}
            >
              <Text style={[s.sectionTitle, { marginBottom: 0 }]}>
                Lịch sử đổi lộ trình ({pastMods.length})
              </Text>
              <View style={s.modHistoryToggleRight}>
                <Text style={s.modHistoryToggleHint}>
                  {showModHistory ? 'Thu gọn' : 'Xem chi tiết'}
                </Text>
                <Ionicons
                  name={showModHistory ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={COLORS.primary}
                />
              </View>
            </TouchableOpacity>
            {showModHistory && (
              <View style={{ marginTop: 8 }}>
                {pastMods.map((item, idx) => {
                  const mStatus = getModStatus(item.status);
                  const changes = getModificationChanges(item);
                  return (
                    <View key={item.id || idx} style={[s.modHistoryItem, idx > 0 && s.modHistoryBorder]}>
                      <View style={s.modHistoryTop}>
                        <View style={[s.modStatusChip, { backgroundColor: mStatus.bg }]}>
                          <Ionicons name={mStatus.icon} size={13} color={mStatus.color} style={{ marginRight: 4 }} />
                          <Text style={[s.modStatusChipText, { color: mStatus.color }]}>{mStatus.label}</Text>
                        </View>
                        <Text style={s.modHistoryTime}>{fTime(item.resolvedAt || item.createdAt)} • {fDate(item.resolvedAt || item.createdAt)}</Text>
                      </View>
                      <View style={s.modHistoryChangesWrap}>
                        {changes.map((change) => (
                          <View key={change.key} style={s.modHistoryChangeRow}>
                            <Ionicons name={change.icon} size={13} color={change.color} style={{ marginTop: 2, marginRight: 6 }} />
                            <View style={{ flex: 1 }}>
                              <Text style={s.modHistoryChangeLabel}>{change.label}</Text>
                              {!!change.oldVal && (
                                <Text style={s.modHistoryOldText}>Cũ: {change.oldVal}</Text>
                              )}
                              <Text style={s.modHistoryNewText}>Mới: {change.newVal || '(Không có)'}</Text>
                            </View>
                          </View>
                        ))}
                      </View>
                      {!!item.rejectionReason && (
                        <Text style={s.modRejectReason}>Lý do từ chối: {item.rejectionReason}</Text>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {/* ═══ NOTE CARD ═══ */}
        <View style={s.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
            <Text style={s.sectionTitle}>Ghi chú chuyến đi</Text>
          </View>
          <View style={s.noteDisplayBox}>
            <Text style={booking.note ? s.noteDisplayText : s.noteDisplayEmptyText}>
              {booking.note ? booking.note : 'Không có ghi chú nào cho chuyến đi này.'}
            </Text>
          </View>
          {!!pendingMod?.newNote && pendingMod.newNote !== booking.note && (
            <View style={s.notePendingDiffBox}>
              <Ionicons name="time-outline" size={14} color="#D97706" style={{ marginRight: 6, marginTop: 1 }} />
              <View style={{ flex: 1 }}>
                <Text style={s.notePendingDiffLabel}>Ghi chú mới đang chờ duyệt:</Text>
                <Text style={s.notePendingDiffText}>{pendingMod.newNote}</Text>
              </View>
            </View>
          )}
        </View>

        {/* ═══ ACTION BUTTONS ═══ */}
        <View style={s.actions}>
          {canModify && (
            <TouchableOpacity
              style={s.btnSecondary}
              activeOpacity={0.8}
              onPress={handleOpenEditModal}
            >
              <Ionicons name="create-outline" size={18} color={COLORS.primary} />
              <Text style={s.btnSecondaryText}>Sửa thông tin vé</Text>
            </TouchableOpacity>
          )}

          {showChat && (
            <TouchableOpacity
              style={s.btnPrimary}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('BookingChat', {
                bookingId: booking.id,
                tripId: booking.tripId || trip?.id,
                driverId: trip?.driverId || booking.driverId,
                driverName: resolvedDriverName,
                driverPhone: resolvedDriverPhone,
                driverAvatar: resolvedDriverAvatar,
                vehicleInfo: resolvedVehicleInfo,
              })}
            >
              <Ionicons name="chatbubble-ellipses" size={18} color="#fff" />
              <Text style={s.btnPrimaryText}>Nhắn tin tài xế</Text>
            </TouchableOpacity>
          )}

          {showRate && (
            <TouchableOpacity
              style={existingReview ? s.btnOutline : s.btnPrimary}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('Rating', {
                bookingId: booking.id,
                tripId: booking.tripId || trip?.id,
                driverId: trip?.driverId || booking.driverId,
                driverName: resolvedDriverName,
                driverPhone: resolvedDriverPhone,
                driverAvatar: resolvedDriverAvatar,
                driverRating: resolvedDriverRating,
                vehicleInfo: resolvedVehicleInfo,
                existingReview: existingReview,
              })}
            >
              <Text style={existingReview ? s.btnOutlineText : s.btnPrimaryText}>
                {existingReview ? `Xem đánh giá của bạn` : 'Đánh giá chuyến đi'}
              </Text>
            </TouchableOpacity>
          )}

          {canCancel && (
            <TouchableOpacity
              style={[s.btnCancelBooking, isPastCutoff && booking.status === 'CONFIRMED' && s.btnCancelDisabled]}
              activeOpacity={0.8}
              onPress={handleOpenCancelModal}
            >
              <Ionicons
                name="close-circle-outline"
                size={18}
                color={isPastCutoff && booking.status === 'CONFIRMED' ? COLORS.textMuted : COLORS.red}
              />
              <Text style={[s.btnCancelText, isPastCutoff && booking.status === 'CONFIRMED' && { color: COLORS.textMuted }]}>
                {isPastCutoff && booking.status === 'CONFIRMED'
                  ? `Hết hạn hủy (Dưới ${cancelCutoffText} trước giờ chạy)`
                  : 'Hủy vé chuyến đi'}
              </Text>
            </TouchableOpacity>
          )}

          {showRebook && (
            <TouchableOpacity
              style={s.btnOutline}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('SearchRide')}
            >
              <Ionicons name="search" size={18} color={COLORS.primary} />
              <Text style={s.btnOutlineText}>Đặt lại chuyến mới</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* ═══ MODAL CHỈNH SỬA LỘ TRÌNH ═══ */}
      <Modal
        visible={isModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setIsModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={s.modalOverlay}
        >
          <View style={s.modalContainer}>
            {/* Header */}
            <View style={s.modalHeader}>
              <View>
                <Text style={s.modalTitle}>Sửa thông tin vé</Text>
                <Text style={s.modalSubtitle}>Thay đổi thông tin đón trả có kiểm soát</Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsModalOpen(false)}
                style={s.modalCloseBtn}
                activeOpacity={0.7}
              >
                <Ionicons name="close" size={20} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.modalForm}>
              {/* Notice Policy */}
              <View style={s.modalNoticeBox}>
                <Ionicons name="shield-checkmark-outline" size={18} color={COLORS.primary} style={{ marginRight: 8, marginTop: 2 }} />
                <Text style={s.modalNoticeText}>
                  {booking.status === 'WAITING_DRIVER_APPROVAL'
                    ? 'Vé đang chờ tài xế duyệt: Bạn có thể cập nhật lại điểm đón/trả và thông tin người đi, hệ thống sẽ tự động cập nhật ngay vào vé mà không cần chờ tài xế duyệt lại.'
                    : `Chính sách: Bạn được chỉnh sửa tối đa 2 lần và phải thực hiện trước giờ xuất phát ít nhất ${modCutoffText}. Tài xế có ${modResponseText} để phản hồi xác nhận.`}
                </Text>
              </View>

              {/* ── KHỐI ĐIỂM ĐÓN MỚI ── */}
              <View style={s.sectionCardBlock}>
                <View style={s.sectionCardHeader}>
                  <Ionicons name="location" size={16} color={COLORS.primary} />
                  <Text style={s.sectionCardTitle}>ĐIỂM ĐÓN CỦA BẠN</Text>
                </View>

                {/* Thanh Tỉnh/Thành (Disable) */}
                <View style={s.formGroupDisabled}>
                  <View style={s.disabledFieldHeader}>
                    <Text style={s.disabledLabel}>TỈNH / THÀNH PHỐ</Text>
                    <View style={s.disabledBadge}>
                      <Ionicons name="lock-closed" size={10} color={COLORS.textMuted} />
                      <Text style={s.disabledBadgeText}>Cố định theo tuyến</Text>
                    </View>
                  </View>
                  <View style={s.disabledInputBox}>
                    <Ionicons name="map-outline" size={16} color={COLORS.textMuted} style={{ marginRight: 8 }} />
                    <Text style={s.disabledInputText} numberOfLines={1}>{pickupDisplayProvince || 'Không xác định'}</Text>
                  </View>
                </View>

                {/* Thanh Phường/Xã (Disable) */}
                <View style={s.formGroupDisabled}>
                  <View style={s.disabledFieldHeader}>
                    <Text style={s.disabledLabel}>PHƯỜNG / XÃ</Text>
                    <View style={s.disabledBadge}>
                      <Ionicons name="lock-closed" size={10} color={COLORS.textMuted} />
                      <Text style={s.disabledBadgeText}>Cố định</Text>
                    </View>
                  </View>
                  <View style={s.disabledInputBox}>
                    <Ionicons name="business-outline" size={16} color={COLORS.textMuted} style={{ marginRight: 8 }} />
                    <Text style={s.disabledInputText} numberOfLines={1}>{pickupDisplayWard || 'Không xác định'}</Text>
                  </View>
                </View>

                {/* Thanh Địa chỉ chi tiết (Được phép sửa) */}
                <View style={s.formGroup}>
                  <Text style={s.formLabel}>
                    ĐỊA CHỈ CHI TIẾT (SỐ NHÀ, TÊN ĐƯỜNG) <Text style={{ color: COLORS.red }}>*</Text>
                  </Text>


                  <TextInput
                    style={s.formInput}
                    placeholder="Nhập số nhà, ngõ, tên đường (Ví dụ: Số 5, ngõ 12...)"
                    placeholderTextColor={COLORS.textMuted}
                    value={editForm.pickupDetailAddress}
                    onChangeText={(text) => setEditForm(p => ({ ...p, pickupDetailAddress: text }))}
                    multiline
                  />
                  <View style={s.previewAddrWrap}>
                    <Text style={s.previewAddrLabel}>Địa chỉ đầy đủ sẽ lưu:</Text>
                    <Text style={s.previewAddrText} numberOfLines={2}>
                      {buildFullAddress(editForm.pickupDetailAddress, pickupDisplayWard, pickupDisplayProvince) || '...'}
                    </Text>
                  </View>
                </View>
              </View>

              {/* ── KHỐI ĐIỂM TRẢ MỚI ── */}
              <View style={[s.sectionCardBlock, { borderColor: '#FED7AA' }]}>
                <View style={s.sectionCardHeader}>
                  <Ionicons name="flag" size={16} color={COLORS.orange} />
                  <Text style={[s.sectionCardTitle, { color: COLORS.orange }]}>ĐIỂM TRẢ CỦA BẠN</Text>
                </View>

                {/* Thanh Tỉnh/Thành (Disable) */}
                <View style={s.formGroupDisabled}>
                  <View style={s.disabledFieldHeader}>
                    <Text style={[s.disabledLabel, { color: COLORS.orange }]}>TỈNH / THÀNH PHỐ</Text>
                    <View style={s.disabledBadge}>
                      <Ionicons name="lock-closed" size={10} color={COLORS.textMuted} />
                      <Text style={s.disabledBadgeText}>Cố định theo tuyến</Text>
                    </View>
                  </View>
                  <View style={s.disabledInputBox}>
                    <Ionicons name="map-outline" size={16} color={COLORS.textMuted} style={{ marginRight: 8 }} />
                    <Text style={s.disabledInputText} numberOfLines={1}>{dropoffDisplayProvince || 'Không xác định'}</Text>
                  </View>
                </View>

                {/* Thanh Phường/Xã (Disable) */}
                <View style={s.formGroupDisabled}>
                  <View style={s.disabledFieldHeader}>
                    <Text style={[s.disabledLabel, { color: COLORS.orange }]}>PHƯỜNG / XÃ</Text>
                    <View style={s.disabledBadge}>
                      <Ionicons name="lock-closed" size={10} color={COLORS.textMuted} />
                      <Text style={s.disabledBadgeText}>Cố định</Text>
                    </View>
                  </View>
                  <View style={s.disabledInputBox}>
                    <Ionicons name="business-outline" size={16} color={COLORS.textMuted} style={{ marginRight: 8 }} />
                    <Text style={s.disabledInputText} numberOfLines={1}>{dropoffDisplayWard || 'Không xác định'}</Text>
                  </View>
                </View>

                {/* Thanh Địa chỉ chi tiết (Được phép sửa) */}
                <View style={s.formGroup}>
                  <Text style={[s.formLabel, { color: COLORS.orange }]}>
                    ĐỊA CHỈ CHI TIẾT (SỐ NHÀ, TÊN ĐƯỜNG) <Text style={{ color: COLORS.red }}>*</Text>
                  </Text>

                  <TextInput
                    style={s.formInput}
                    placeholder="Nhập số nhà, ngõ, tên đường (Ví dụ: Số 123 đường ABC...)"
                    placeholderTextColor={COLORS.textMuted}
                    value={editForm.dropoffDetailAddress}
                    onChangeText={(text) => setEditForm(p => ({ ...p, dropoffDetailAddress: text }))}
                    multiline
                  />
                  <View style={s.previewAddrWrap}>
                    <Text style={s.previewAddrLabel}>Địa chỉ đầy đủ sẽ lưu:</Text>
                    <Text style={s.previewAddrText} numberOfLines={2}>
                      {buildFullAddress(editForm.dropoffDetailAddress, dropoffDisplayWard, dropoffDisplayProvince) || '...'}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Input Hành Khách */}
              <View style={s.formRow}>
                <View style={[s.formGroup, { flex: 1, marginRight: 8 }]}>
                  <Text style={s.formLabel}>TÊN HÀNH KHÁCH</Text>
                  <TextInput
                    style={s.formInputSingle}
                    placeholder="Tên người đi"
                    placeholderTextColor={COLORS.textMuted}
                    value={editForm.passengerName}
                    onChangeText={(text) => setEditForm(p => ({ ...p, passengerName: text }))}
                  />
                </View>
                <View style={[s.formGroup, { flex: 1 }]}>
                  <Text style={s.formLabel}>SỐ ĐIỆN THOẠI</Text>
                  <TextInput
                    style={s.formInputSingle}
                    placeholder="SĐT liên hệ"
                    keyboardType="phone-pad"
                    placeholderTextColor={COLORS.textMuted}
                    value={editForm.passengerPhone}
                    onChangeText={(text) => setEditForm(p => ({ ...p, passengerPhone: text }))}
                  />
                </View>
              </View>

              {/* Input Ghi chú */}
              <View style={s.formGroup}>
                <Text style={s.formLabel}>LÝ DO / GHI CHÚ CHO TÀI XẾ</Text>
                <TextInput
                  style={[s.formInput, { height: 70 }]}
                  placeholder="Ví dụ: Đổi sang cổng đối diện, em mang thêm 1 vali nhỏ..."
                  placeholderTextColor={COLORS.textMuted}
                  value={editForm.note}
                  onChangeText={(text) => setEditForm(p => ({ ...p, note: text }))}
                  multiline
                />
              </View>
            </ScrollView>

            {/* Modal Actions */}
            <View style={s.modalActionRow}>
              <TouchableOpacity
                style={s.modalBtnCancel}
                onPress={() => setIsModalOpen(false)}
                disabled={submittingMod}
              >
                <Text style={s.modalBtnCancelText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.modalBtnSubmit, submittingMod && { opacity: 0.7 }]}
                onPress={handleSendModification}
                disabled={submittingMod}
              >
                {submittingMod ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <Ionicons name="paper-plane" size={16} color="#fff" />
                    <Text style={s.modalBtnSubmitText}>Gửi cho tài xế</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      {/* ═══ MODAL HỦY VÉ CHUYẾN ĐI ═══ */}
      <Modal
        visible={isCancelModalOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setIsCancelModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={s.modalOverlay}
        >
          <View style={[s.modalContainer, { maxHeight: '85%' }]}>
            <View style={s.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="alert-circle" size={24} color={COLORS.red} />
                <Text style={[s.modalTitle, { color: COLORS.red }]}>HỦY VÉ CHUYẾN ĐI</Text>
              </View>
              <TouchableOpacity onPress={() => setIsCancelModalOpen(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Ionicons name="close" size={22} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16 }}>
              {/* Box cảnh báo & quy định */}
              <View style={s.cancelWarningCard}>
                <Ionicons name="time-outline" size={18} color="#991B1B" style={{ marginTop: 2 }} />
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <Text style={s.cancelWarningTitle}>Quy định hủy chuyến VINFLASH</Text>
                  <Text style={s.cancelWarningDesc}>
                    • Chỉ áp dụng hủy vé trước giờ khởi hành tối thiểu {cancelCutoffText}.{"\n"}
                    • Số tiền đã thanh toán/đặt cọc (nếu có) sẽ được xử lý hoàn trả theo chính sách.{"\n"}
                    • Vé sau khi hủy sẽ giải phóng ghế và không thể hoàn tác.
                  </Text>
                </View>
              </View>

              <Text style={s.cancelReasonLabel}>Chọn lý do hủy vé:</Text>
              {[
                'Thay đổi kế hoạch cá nhân',
                'Tìm được phương tiện di chuyển khác',
                'Thời gian đón/trả không phù hợp',
                'Tài xế yêu cầu hủy / không liên lạc được',
                'Khác',
              ].map((item) => {
                const isSelected = cancelReason === item;
                return (
                  <TouchableOpacity
                    key={item}
                    style={[s.cancelReasonRow, isSelected && s.cancelReasonRowSelected]}
                    activeOpacity={0.7}
                    onPress={() => setCancelReason(item)}
                  >
                    <Ionicons
                      name={isSelected ? 'radio-button-on' : 'radio-button-off'}
                      size={20}
                      color={isSelected ? COLORS.red : COLORS.textMuted}
                    />
                    <Text style={[s.cancelReasonText, isSelected && s.cancelReasonTextSelected]}>
                      {item}
                    </Text>
                  </TouchableOpacity>
                );
              })}

              {cancelReason === 'Khác' && (
                <View style={{ marginTop: 10 }}>
                  <TextInput
                    style={s.cancelCustomInput}
                    placeholder="Nhập lý do hủy chuyến cụ thể..."
                    placeholderTextColor={COLORS.textMuted}
                    value={customCancelReason}
                    onChangeText={setCustomCancelReason}
                    multiline
                    numberOfLines={3}
                  />
                </View>
              )}
            </ScrollView>

            <View style={s.modalActionRow}>
              <TouchableOpacity
                style={s.modalBtnCancel}
                onPress={() => setIsCancelModalOpen(false)}
                disabled={submittingCancel}
              >
                <Text style={s.modalBtnCancelText}>Giữ lại vé</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.modalBtnDanger, submittingCancel && { opacity: 0.7 }]}
                onPress={handleConfirmCancel}
                disabled={submittingCancel}
              >
                {submittingCancel ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <Ionicons name="trash-outline" size={16} color="#fff" />
                    <Text style={s.modalBtnDangerText}>Xác nhận hủy</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

// ── Reusable row ──
const InfoRow = ({ icon, label, value }) => (
  <View style={s.infoRow}>
    <View style={s.infoIcon}>
      <Ionicons name={icon} size={18} color={COLORS.primary} />
    </View>
    <Text style={s.infoLabel}>{label}</Text>
    <Text style={s.infoValue}>{value}</Text>
  </View>
);

// ════════════════════════════════ STYLES ════════════════════════════════
const buildStyles = () => StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },

  // Top Bar
  topBar: isNoelTheme
    ? { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, backgroundColor: 'transparent' }
    : { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, backgroundColor: COLORS.surface, borderBottomWidth: 1, borderBottomColor: COLORS.divider, elevation: 3, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 6 },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },

  scroll: { padding: 16 },

  // Status Banner
  statusBanner: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 16, borderLeftWidth: 5, marginBottom: 16 },
  statusLabel: { fontSize: 16, fontWeight: '800' },
  statusCode: { fontSize: 12, color: COLORS.textSec, marginTop: 2, fontWeight: '600' },

  // Card
  card: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 18, marginBottom: 14, shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.04, shadowRadius: 8, elevation: 3, borderWidth: 1, borderColor: COLORS.divider },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 16 },

  // Route
  routeWrap: { flexDirection: 'row' },
  routeTimeline: { width: 24, alignItems: 'center', paddingTop: 1 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  dashLine: { width: 2, flex: 1, backgroundColor: COLORS.border, marginVertical: 3 },
  routeTexts: { flex: 1, marginLeft: 10 },
  routeBlock: {},
  routeTag: { fontSize: 10, fontWeight: '800', color: COLORS.textMuted, letterSpacing: 0.5, marginBottom: 3 },
  routeAddr: { fontSize: 15, fontWeight: '700', color: COLORS.text, lineHeight: 22 },
  addrBreakdown: { marginTop: 4, gap: 4 },
  addrItemRow: { flexDirection: 'row', alignItems: 'flex-start' },
  addrAreaText: { flex: 1, fontSize: 13, color: COLORS.text, lineHeight: 19 },
  addrDetailText: { flex: 1, fontSize: 13, color: COLORS.textSec, lineHeight: 19 },

  // Info rows
  infoRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.divider },
  infoIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: 'rgba(14,165,233,0.08)', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  infoLabel: { flex: 1, fontSize: 14, color: COLORS.textSec, fontWeight: '500' },
  infoValue: { fontSize: 14, fontWeight: '700', color: COLORS.text },

  // Pricing
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  priceLabel: { fontSize: 14, color: COLORS.textSec, fontWeight: '500' },
  priceVal: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  priceDivider: { height: 1, backgroundColor: COLORS.border, marginVertical: 8 },

  // Driver
  driverRow: { flexDirection: 'row', alignItems: 'center' },
  avatarCircle: { width: 50, height: 50, borderRadius: 25, backgroundColor: 'rgba(14,165,233,0.08)', alignItems: 'center', justifyContent: 'center' },
  driverName: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  driverSub: { fontSize: 13, color: COLORS.textSec, marginTop: 2, fontWeight: '500' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 4 },
  ratingText: { fontSize: 13, fontWeight: '700', color: '#6B7280' },
  driverChatBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(14,165,233,0.1)', alignItems: 'center', justifyContent: 'center' },

  // Actions
  actions: { marginTop: 6, gap: 12 },
  btnPrimary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.primary, paddingVertical: 15, borderRadius: 14, gap: 10, shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 10, elevation: 5 },
  btnPrimaryText: { color: '#fff', fontSize: 15, fontWeight: '800', letterSpacing: 0.3 },
  btnOutline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surface, paddingVertical: 15, borderRadius: 14, gap: 10, borderWidth: 2, borderColor: COLORS.primary },
  btnOutlineText: { color: COLORS.primary, fontSize: 15, fontWeight: '800', letterSpacing: 0.3 },

  // Payment Status
  payStatusBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  payStatusText: { fontSize: 12, fontWeight: '700' },
  payGuidanceBox: { flexDirection: 'row', alignItems: 'flex-start', padding: 12, borderRadius: 10, borderWidth: 1, marginTop: 8 },
  payGuidanceText: { flex: 1, fontSize: 12, fontWeight: '500', lineHeight: 18 },

  // Pending Modification Card
  modPendingCard: { backgroundColor: '#FFFBEB', borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1.5, borderColor: '#F59E0B', shadowColor: '#D97706', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 6, elevation: 3 },
  modPendingHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  modPendingHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  modPendingTitle: { fontSize: 13, fontWeight: '800', color: '#B45309' },
  modPendingDesc: { fontSize: 12, color: '#92400E', lineHeight: 18, marginBottom: 12 },
  modPendingDiff: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#FDE68A', marginBottom: 10 },
  modDiffRow: { flexDirection: 'row', alignItems: 'flex-start' },
  modDiffLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textSec },
  modDiffOldValue: { fontSize: 12, color: COLORS.textMuted, textDecorationLine: 'line-through', marginTop: 2, lineHeight: 17 },
  modDiffValue: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginTop: 2, lineHeight: 18 },
  modPendingFooter: { flexDirection: 'row', alignItems: 'center' },
  modPendingFooterText: { fontSize: 12, color: '#B45309', fontWeight: '600' },

  // Modification History
  modHistoryHeaderBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modHistoryToggleRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  modHistoryToggleHint: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  modHistoryItem: { paddingVertical: 12 },
  modHistoryBorder: { borderTopWidth: 1, borderTopColor: COLORS.divider },
  modHistoryTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  modStatusChip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  modStatusChipText: { fontSize: 11, fontWeight: '700' },
  modHistoryTime: { fontSize: 11, color: COLORS.textMuted },
  modHistoryChangesWrap: { gap: 8 },
  modHistoryChangeRow: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: '#F8FAFC', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderColor: COLORS.divider },
  modHistoryChangeLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textSec, marginBottom: 2 },
  modHistoryOldText: { fontSize: 12, color: COLORS.textMuted, textDecorationLine: 'line-through', lineHeight: 17 },
  modHistoryNewText: { fontSize: 13, fontWeight: '600', color: COLORS.text, lineHeight: 18, marginTop: 1 },
  modRejectReason: { fontSize: 12, color: COLORS.red, fontStyle: 'italic', marginTop: 6 },

  // Secondary Button
  btnSecondary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#F0F9FF', paddingVertical: 15, borderRadius: 14, gap: 10, borderWidth: 1.5, borderColor: COLORS.primary },
  btnSecondaryText: { color: COLORS.primaryDark, fontSize: 15, fontWeight: '800', letterSpacing: 0.3 },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.6)', justifyContent: 'flex-end' },
  modalContainer: { backgroundColor: COLORS.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: SCREEN_W > 400 ? '90%' : '95%', paddingBottom: 24 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: COLORS.divider },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  modalSubtitle: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  modalCloseBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  modalForm: { padding: 20 },
  modalNoticeBox: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: '#F0F9FF', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#BAE6FD', marginBottom: 16 },
  modalNoticeText: { flex: 1, fontSize: 12, color: '#0369A1', lineHeight: 18 },

  // Block Section Card
  sectionCardBlock: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#BAE6FD',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
  },
  sectionCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  sectionCardTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.primaryDark,
    letterSpacing: 0.5,
  },

  // Disabled Field
  formGroupDisabled: {
    marginBottom: 10,
  },
  disabledFieldHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  disabledLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.3,
  },
  disabledBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  disabledBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  disabledInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
  },
  disabledInputText: {
    fontSize: 13.5,
    color: '#64748B',
    fontWeight: '600',
    flex: 1,
  },

  // Preview Addr
  previewAddrWrap: {
    marginTop: 6,
    padding: 8,
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.primary,
  },
  previewAddrLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  previewAddrText: {
    fontSize: 12,
    color: COLORS.text,
    fontWeight: '600',
    marginTop: 2,
    lineHeight: 16,
  },

  // Note Display Box
  noteDisplayBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  noteDisplayText: {
    fontSize: 13.5,
    color: COLORS.text,
    lineHeight: 20,
    fontWeight: '500',
  },
  noteDisplayEmptyText: {
    fontSize: 13,
    color: COLORS.textMuted,
    fontStyle: 'italic',
  },
  notePendingDiffBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFFBEB',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
    marginTop: 8,
  },
  notePendingDiffLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
  },
  notePendingDiffText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78350F',
    marginTop: 2,
  },

  formGroup: { marginBottom: 14 },
  formRow: { flexDirection: 'row' },
  formLabel: { fontSize: 12, fontWeight: '800', color: COLORS.textSec, marginBottom: 6, letterSpacing: 0.3 },
  mapToggleBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: COLORS.primary, backgroundColor: '#F0F9FF' },
  mapToggleBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  formInput: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: COLORS.text, minHeight: 46, textAlignVertical: 'top' },
  formInputSingle: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: COLORS.text, height: 46 },
  modalActionRow: { flexDirection: 'row', paddingHorizontal: 20, gap: 12, paddingTop: 10 },
  modalBtnCancel: { flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  modalBtnCancelText: { fontSize: 15, fontWeight: '700', color: COLORS.textSec },
  modalBtnSubmit: { flex: 2, flexDirection: 'row', paddingVertical: 14, borderRadius: 12, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', gap: 8 },
  modalBtnSubmitText: { fontSize: 15, fontWeight: '800', color: '#fff' },

  // Cancel Booking
  btnCancelBooking: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
    gap: 8,
    marginTop: 10,
  },
  btnCancelDisabled: {
    backgroundColor: '#F1F5F9',
    borderColor: '#CBD5E1',
    opacity: 0.7,
  },
  btnCancelText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.red,
  },
  cancelWarningCard: {
    flexDirection: 'row',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  cancelWarningTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#991B1B',
    marginBottom: 4,
  },
  cancelWarningDesc: {
    fontSize: 12,
    color: '#7F1D1D',
    lineHeight: 18,
  },
  cancelReasonLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 10,
  },
  cancelReasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.divider,
    marginBottom: 8,
    gap: 10,
  },
  cancelReasonRowSelected: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  cancelReasonText: {
    fontSize: 14,
    color: COLORS.textSec,
    fontWeight: '500',
  },
  cancelReasonTextSelected: {
    color: '#991B1B',
    fontWeight: '700',
  },
  cancelCustomInput: {
    borderWidth: 1,
    borderColor: COLORS.divider,
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    color: COLORS.text,
    minHeight: 60,
    textAlignVertical: 'top',
    backgroundColor: '#FAFAFA',
  },
  modalBtnDanger: {
    flex: 2,
    flexDirection: 'row',
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: COLORS.red,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  modalBtnDangerText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#fff',
  },
});
let s = buildStyles();
registerThemeRefresh(() => {
  Object.assign(COLORS, buildColors());
  s = buildStyles();
});

export default BookingDetailScreen;
