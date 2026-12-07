import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ActivityIndicator,
  FlatList,
  TouchableOpacity,
  Modal,
  Platform,
  Linking,
  ScrollView,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Keyboard,
  Image,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { useStripe } from '@stripe/stripe-react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
// [MAP_DISABLED] import MapView, { Marker } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { apiService } from '../services/apiService';
import AsyncStorage from '@react-native-async-storage/async-storage';
import LocationMapPicker from '../components/LocationMapPicker';
import RadarSuccessModal from '../components/RadarSuccessModal';
import { resolveImageUrl } from '../utils/imageUrl';

const fmtDMY = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

const COLORS = {
  background: '#F8FAFC', surface: '#FFFFFF', primary: '#0ea5e9',
  text: '#0F172A', textMuted: '#64748B', error: '#ef4444',
  border: '#E2E8F0', green: '#10b981',
};
const SIZES = { small: 12, font: 14, medium: 16, large: 20, extraLarge: 24, title: 32 };

// Helper xóa dấu tiếng Việt để tìm kiếm không dấu / có dấu đều ra
const removeDiacritics = (str) => {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
};

// ===== COMPONENT: Dropdown Sheet Content =====
const DropdownSheet = ({ label, value, options, onSelect, onClose, allowAll = true }) => {
  const [keyword, setKeyword] = useState('');

  const filteredOptions = useMemo(() => {
    if (!keyword.trim()) return options;
    const q = removeDiacritics(keyword);
    const rawQ = keyword.trim().toLowerCase();
    return options.filter(o => o.name && (
      removeDiacritics(o.name).includes(q) ||
      o.name.toLowerCase().includes(rawQ)
    ));
  }, [options, keyword]);

  const handleSelect = (id) => {
    setKeyword('');
    onSelect(id);
    onClose();
  };

  return (
    <View style={styles.ddSheet}>
      <View style={styles.ddHeader}>
        <Text style={styles.ddTitle}>{label}</Text>
        <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Ionicons name="close" size={22} color={COLORS.textMuted} />
        </TouchableOpacity>
      </View>

      {/* Ô tìm kiếm trên đầu droplist - gõ chữ là lọc ngay */}
      <View style={styles.ddSearchBox}>
        <Ionicons name="search" size={18} color={COLORS.textMuted} style={{ marginRight: 8 }} />
        <TextInput
          style={styles.ddSearchInput}
          placeholder="Nhập tên để lọc nhanh..."
          placeholderTextColor={COLORS.textMuted}
          value={keyword}
          onChangeText={setKeyword}
          autoCorrect={false}
          autoCapitalize="none"
        />
        {keyword ? (
          <TouchableOpacity onPress={() => setKeyword('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Option: Tất cả */}
      {allowAll && !keyword && (
        <TouchableOpacity
          style={styles.ddItem}
          onPress={() => handleSelect('')}
        >
          <Text style={[styles.ddItemText, !value && { color: COLORS.primary, fontWeight: 'bold' }]}>
            -- Tất cả --
          </Text>
          {!value && <Ionicons name="checkmark" size={16} color={COLORS.primary} />}
        </TouchableOpacity>
      )}

      <FlatList
        data={filteredOptions}
        keyExtractor={item => String(item.id)}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <Text style={styles.ddEmpty}>Không tìm thấy kết quả phù hợp</Text>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.ddItem}
            onPress={() => handleSelect(item.id)}
          >
            <Text style={[styles.ddItemText, item.id === value && { color: COLORS.primary, fontWeight: 'bold' }]}
              numberOfLines={1}
            >
              {item.name}
            </Text>
            {item.id === value && <Ionicons name="checkmark" size={16} color={COLORS.primary} />}
          </TouchableOpacity>
        )}
        style={{ maxHeight: 340 }}
      />
    </View>
  );
};

// ===== COMPONENT: Custom Dropdown =====
const DropdownSelect = ({ label, placeholder, value, options, onSelect, disabled, onOpen }) => {
  const [open, setOpen] = useState(false);
  const selectedLabel = options.find(o => o.id === value)?.name || '';

  const handleOpen = () => {
    if (disabled) return;
    if (onOpen) {
      onOpen();
      return;
    }
    setOpen(true);
  };

  const handleClose = () => {
    setOpen(false);
  };

  return (
    <>
      <TouchableOpacity
        style={[styles.dropdownBtn, disabled && styles.dropdownBtnDisabled]}
        onPress={handleOpen}
        activeOpacity={0.8}
      >
        <Text style={selectedLabel ? styles.dropdownValue : styles.dropdownPlaceholder} numberOfLines={1}>
          {selectedLabel || placeholder}
        </Text>
        <Ionicons name="chevron-down" size={14} color={disabled ? COLORS.border : COLORS.textMuted} />
      </TouchableOpacity>

      {!onOpen && (
        <Modal visible={open} transparent animationType="slide" onRequestClose={handleClose}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.ddModalContainer}
          >
            <TouchableOpacity style={styles.ddOverlay} activeOpacity={1} onPress={handleClose} />
            <DropdownSheet
              label={label}
              value={value}
              options={options}
              onSelect={onSelect}
              onClose={handleClose}
            />
          </KeyboardAvoidingView>
        </Modal>
      )}
    </>
  );
};


// ===== COMPONENT: Single Date Calendar (CustomCalendar) =====
const DAYS_OF_WEEK = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const MONTHS_VN = ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'];

const CustomCalendar = ({ visible, selectedDate, onSelect, onClose }) => {
  const today = new Date();
  const [viewDate, setViewDate] = useState(selectedDate || today);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const prevMonth = () => setViewDate(new Date(year, month - 1, 1));
  const nextMonth = () => setViewDate(new Date(year, month + 1, 1));

  const isSameDay = (d1, d2) =>
    d1 && d2 &&
    d1.getDate() === d2.getDate() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getFullYear() === d2.getFullYear();

  const isSelected = (day) => isSameDay(new Date(year, month, day), selectedDate);
  const isToday = (day) => isSameDay(new Date(year, month, day), today);
  const isPast = (day) => new Date(year, month, day) < new Date(today.getFullYear(), today.getMonth(), today.getDate());

  const handleSelectDay = (day) => {
    if (!day || isPast(day)) return;
    onSelect(new Date(year, month, day));
    onClose();
  };

  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  const rows = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.calOverlay} activeOpacity={1} onPress={onClose} />
      <View style={styles.calSheet}>
        {/* Header tháng/năm */}
        <View style={styles.calHeader}>
          <TouchableOpacity onPress={prevMonth} style={styles.calNavBtn}>
            <Ionicons name="chevron-back" size={20} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={styles.calMonthTitle}>{MONTHS_VN[month]} {year}</Text>
          <TouchableOpacity onPress={nextMonth} style={styles.calNavBtn}>
            <Ionicons name="chevron-forward" size={20} color={COLORS.text} />
          </TouchableOpacity>
        </View>

        {/* Ngày trong tuần */}
        <View style={styles.calWeekRow}>
          {DAYS_OF_WEEK.map(d => (
            <Text key={d} style={styles.calWeekDay}>{d}</Text>
          ))}
        </View>

        {/* Grid ngày */}
        {rows.map((row, ri) => (
          <View key={ri} style={styles.calRow}>
            {row.map((day, di) => {
              const selected = day && isSelected(day);
              const past = day && isPast(day);
              const todayDay = day && isToday(day);

              return (
                <TouchableOpacity
                  key={di}
                  style={[
                    styles.calCell,
                    selected && styles.calCellSelected,
                    todayDay && !selected && styles.calCellToday,
                  ]}
                  onPress={() => handleSelectDay(day)}
                  disabled={!day || past}
                >
                  <Text style={[
                    styles.calDayText,
                    selected && styles.calDayTextSelected,
                    past && styles.calDayTextPast,
                    todayDay && !selected && styles.calDayTextToday,
                  ]}>{day || ''}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}

        {/* Footer buttons */}
        <View style={styles.calFooter}>
          <TouchableOpacity onPress={() => { onSelect(null); onClose(); }}>
            <Text style={styles.calClearBtn}>Xóa</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => { onSelect(today); onClose(); }}>
            <Text style={styles.calTodayBtn}>Hôm nay</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};


// ===== COMPONENT: Range Calendar (RangeCalendar) =====
const RangeCalendar = ({ visible, startDate, endDate, onSelectRange, onClose }) => {
  const today = new Date();
  const [viewDate, setViewDate] = useState(startDate || today);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const prevMonth = () => setViewDate(new Date(year, month - 1, 1));
  const nextMonth = () => setViewDate(new Date(year, month + 1, 1));

  const isSameDay = (d1, d2) =>
    d1 && d2 &&
    d1.getDate() === d2.getDate() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getFullYear() === d2.getFullYear();

  const isToday = (day) => isSameDay(new Date(year, month, day), today);
  const isPast = (day) => new Date(year, month, day) < new Date(today.getFullYear(), today.getMonth(), today.getDate());

  const isInRange = (d) => {
    if (!startDate || !endDate || !d) return false;
    const startZero = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()).getTime();
    const endZero = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate()).getTime();
    const curZero = d.getTime();
    return curZero >= startZero && curZero <= endZero;
  };

  const handleDayPress = (day) => {
    if (!day || isPast(day)) return;
    const clickedDate = new Date(year, month, day);

    if (!startDate || (startDate && endDate)) {
      // Bắt đầu chọn khoảng mới
      onSelectRange(clickedDate, null);
    } else if (startDate && !endDate) {
      if (clickedDate < startDate) {
        // Nếu chọn ngày trước startDate thì đặt lại startDate
        onSelectRange(clickedDate, null);
      } else {
        // Đã chọn xong khoảng ngày (startDate -> endDate)
        onSelectRange(startDate, clickedDate);
      }
    }
  };

  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  const rows = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.calOverlay} activeOpacity={1} onPress={onClose} />
      <View style={styles.calSheet}>
        {/* Header tháng/năm */}
        <View style={styles.calHeader}>
          <TouchableOpacity onPress={prevMonth} style={styles.calNavBtn}>
            <Ionicons name="chevron-back" size={20} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={styles.calMonthTitle}>{MONTHS_VN[month]} {year}</Text>
          <TouchableOpacity onPress={nextMonth} style={styles.calNavBtn}>
            <Ionicons name="chevron-forward" size={20} color={COLORS.text} />
          </TouchableOpacity>
        </View>

        {/* Ngày trong tuần */}
        <View style={styles.calWeekRow}>
          {DAYS_OF_WEEK.map(d => (
            <Text key={d} style={styles.calWeekDay}>{d}</Text>
          ))}
        </View>

        {/* Grid ngày */}
        {rows.map((row, ri) => (
          <View key={ri} style={styles.calRow}>
            {row.map((day, di) => {
              const curDate = day ? new Date(year, month, day) : null;
              const isStart = curDate && isSameDay(curDate, startDate);
              const isEnd = curDate && isSameDay(curDate, endDate);
              const inRange = curDate && isInRange(curDate);
              const past = day && isPast(day);
              const todayDay = day && isToday(day);

              return (
                <TouchableOpacity
                  key={di}
                  style={[
                    styles.calCell,
                    inRange && styles.calCellInRange,
                    (isStart || isEnd) && styles.calCellSelected,
                    todayDay && !isStart && !isEnd && !inRange && styles.calCellToday,
                  ]}
                  onPress={() => handleDayPress(day)}
                  disabled={!day || past}
                >
                  <Text style={[
                    styles.calDayText,
                    (isStart || isEnd) && styles.calDayTextSelected,
                    inRange && !isStart && !isEnd && styles.calDayTextInRange,
                    past && styles.calDayTextPast,
                    todayDay && !isStart && !isEnd && styles.calDayTextToday,
                  ]}>{day || ''}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}

        {/* Note hướng dẫn chọn */}
        <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
          <Text style={{ fontSize: 11, color: COLORS.textMuted, textAlign: 'center' }}>
            {!startDate
              ? 'Chạm để chọn Ngày bắt đầu'
              : !endDate
                ? 'Chạm ngày tiếp theo để chọn Ngày kết thúc (hoặc bấm Xong nếu chỉ đi 1 ngày)'
                : ''}
          </Text>
        </View>

        {/* Footer buttons */}
        <View style={styles.calFooter}>
          <TouchableOpacity onPress={() => { onSelectRange(null, null); onClose(); }}>
            <Text style={styles.calClearBtn}>Xóa lọc</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onClose} style={{ paddingHorizontal: 16, paddingVertical: 8, backgroundColor: COLORS.primary, borderRadius: 8 }}>
            <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 13 }}>Xong</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};


// ===== MAIN SCREEN =====
export default function SearchRideScreen({ navigation, route }) {
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filter states
  const [provinces, setProvinces] = useState([]);
  const [startWards, setStartWards] = useState([]);
  const [endWards, setEndWards] = useState([]);

  // UX states
  const [isFilterExpanded, setIsFilterExpanded] = useState(true);

  const [startProvinceId, setStartProvinceId] = useState('');
  const [startWardId, setStartWardId] = useState('');
  const [endProvinceId, setEndProvinceId] = useState('');
  const [endWardId, setEndWardId] = useState('');
  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [loadingStartWards, setLoadingStartWards] = useState(false);
  const [loadingEndWards, setLoadingEndWards] = useState(false);

  // Booking Modal State
  const [selectedTrip, setSelectedTrip] = useState(null);
  // Mở form đặt chỗ từ "Chuyến xe đang mở bán" ở trang chủ → đóng form thì quay về trang chủ
  const [openedFromDashboard, setOpenedFromDashboard] = useState(false);
  const closeBookingModal = () => {
    setSelectedTrip(null);
    if (openedFromDashboard) {
      setOpenedFromDashboard(false);
      navigation.navigate('Main', { screen: 'Dashboard' });
    }
  };
  const [isBooking, setIsBooking] = useState(false);
  const [seatCount, setSeatCount] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [bookingPassengerName, setBookingPassengerName] = useState('');
  const [bookingPassengerPhone, setBookingPassengerPhone] = useState('');
  const [bookingNote, setBookingNote] = useState('');
  const [bookingIdempotencyKey, setBookingIdempotencyKey] = useState('');
  const [acceptedInvitationId, setAcceptedInvitationId] = useState(null);
  const [isStripeAllowed, setIsStripeAllowed] = useState(true);
  const [stripeDisabledReason, setStripeDisabledReason] = useState('');
  const [checkingPaymentOptions, setCheckingPaymentOptions] = useState(false);

  // Current User Info Cache
  const [currentUserInfo, setCurrentUserInfo] = useState(null);

  // Success Modal State
  const [successBooking, setSuccessBooking] = useState(null);
  const [isRedirectingPayment, setIsRedirectingPayment] = useState(false);
  const [stripeCheckoutData, setStripeCheckoutData] = useState(null);
  const [isStripePaying, setIsStripePaying] = useState(false);

  // Marketplace States
  const [isRequestModalVisible, setIsRequestModalVisible] = useState(false);
  const [reqDropdownField, setReqDropdownField] = useState(null);
  const [isRadarVisible, setIsRadarVisible] = useState(false);
  const [isCreatingRequest, setIsCreatingRequest] = useState(false);
  const [requestSeatCount, setRequestSeatCount] = useState(1);
  const [requestPassengerName, setRequestPassengerName] = useState('');
  const [requestPassengerPhone, setRequestPassengerPhone] = useState('');
  const [requestStartAddress, setRequestStartAddress] = useState('');
  const [requestEndAddress, setRequestEndAddress] = useState('');
  const [requestDepartureDate, setRequestDepartureDate] = useState(new Date());
  const [requestNote, setRequestNote] = useState('');
  const [showRequestDatePicker, setShowRequestDatePicker] = useState(false);
  const [showRequestTimePicker, setShowRequestTimePicker] = useState(false);

  // Mở modal phát tín hiệu: điền sẵn tuyến từ bộ lọc (nếu có), thiếu thì chọn ngay trong modal
  const handleOpenRequestModal = () => {
    if (provinces.length === 0) {
      fetchProvinces();
    }
    setReqDropdownField(null);
    // Địa chỉ chi tiết để trống để người dùng nhập số nhà / tên đường, không điền tên tỉnh xã vào đây
    setRequestStartAddress('');
    setRequestEndAddress('');

    // Xử lý thời gian khởi hành hợp lệ (> now + 30 phút theo yêu cầu backend)
    const now = new Date();
    let initialDate;
    if (startDate) {
      initialDate = new Date(startDate);
      if (initialDate.toDateString() === now.toDateString()) {
        initialDate = new Date(now.getTime() + 60 * 60 * 1000); // 1 tiếng sau hiện tại
      } else {
        initialDate.setHours(8, 0, 0, 0); // 8:00 sáng
      }
    } else {
      initialDate = new Date(now.getTime() + 60 * 60 * 1000);
    }

    setRequestDepartureDate(initialDate);
    setRequestSeatCount(1);
    setRequestPassengerName(currentUserInfo?.fullName || '');
    setRequestPassengerPhone(currentUserInfo?.phoneNumber || '');
    setRequestNote('');
    setIsRequestModalVisible(true);
  };

  const closeRequestModal = () => {
    setReqDropdownField(null);
    setIsRequestModalVisible(false);
  };

  const openReqWardPicker = (type) => {
    if (type === 'startWard') {
      if (!startProvinceId) {
        Alert.alert('Chưa chọn Tỉnh/Thành', 'Vui lòng chọn Tỉnh/Thành đón trước.');
        return;
      }
      setReqDropdownField('startWard');
    } else {
      if (!endProvinceId) {
        Alert.alert('Chưa chọn Tỉnh/Thành', 'Vui lòng chọn Tỉnh/Thành đến trước.');
        return;
      }
      setReqDropdownField('endWard');
    }
  };

  const reqDropdownConfig = useMemo(() => {
    switch (reqDropdownField) {
      case 'startProvince':
        return {
          label: 'Chọn Tỉnh/Thành đón',
          value: startProvinceId,
          options: provinces,
          onSelect: setStartProvinceId,
          allowAll: false,
        };
      case 'startWard':
        return {
          label: 'Chọn Phường/Xã đón',
          value: startWardId,
          options: startWards,
          onSelect: setStartWardId,
          allowAll: false,
        };
      case 'endProvince':
        return {
          label: 'Chọn Tỉnh/Thành đến',
          value: endProvinceId,
          options: provinces,
          onSelect: setEndProvinceId,
          allowAll: false,
        };
      case 'endWard':
        return {
          label: 'Chọn Phường/Xã đến',
          value: endWardId,
          options: endWards,
          onSelect: setEndWardId,
          allowAll: false,
        };
      default:
        return null;
    }
  }, [reqDropdownField, startProvinceId, startWardId, endProvinceId, endWardId, provinces, startWards, endWards]);

  const handleCreateTripRequest = async () => {
    if (!startProvinceId) {
      Alert.alert('Thiếu thông tin', 'Vui lòng chọn Tỉnh/Thành điểm đón.');
      return;
    }
    if (!startWardId) {
      Alert.alert('Thiếu thông tin', 'Vui lòng chọn Phường/Xã điểm đón.');
      return;
    }
    if (!requestStartAddress || !requestStartAddress.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập địa chỉ chi tiết điểm đón (số nhà, ngõ/đường).');
      return;
    }
    if (!endProvinceId) {
      Alert.alert('Thiếu thông tin', 'Vui lòng chọn Tỉnh/Thành điểm đến.');
      return;
    }
    if (!endWardId) {
      Alert.alert('Thiếu thông tin', 'Vui lòng chọn Phường/Xã điểm đến.');
      return;
    }
    if (!requestEndAddress || !requestEndAddress.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập địa chỉ chi tiết điểm đến (số nhà, ngõ/đường).');
      return;
    }

    const minTime = new Date(Date.now() + 30 * 60 * 1000);
    if (requestDepartureDate < minTime) {
      Alert.alert(
        'Thời gian không hợp lệ',
        'Thời gian khởi hành phải cách hiện tại ít nhất 30 phút để tài xế kịp tiếp nhận chuyến đi.'
      );
      return;
    }

    setIsCreatingRequest(true);
    try {
      const tzOffset = requestDepartureDate.getTimezoneOffset() * 60000;
      const localISOTime = new Date(requestDepartureDate.getTime() - tzOffset).toISOString().slice(0, 19);

      const payload = {
        startProvinceId,
        startWardId,
        endProvinceId,
        endWardId,
        startAddressText: requestStartAddress.trim(),
        endAddressText: requestEndAddress.trim(),
        departureTime: localISOTime,
        seatTotal: requestSeatCount,
        passengerName: requestPassengerName.trim() || undefined,
        passengerPhone: requestPassengerPhone.trim() || undefined,
        note: requestNote.trim(),
      };

      const res = await apiService.createTripRequest(payload);
      if (res.data.code === 1000) {
        closeRequestModal();
        setIsRadarVisible(true);
      } else {
        Alert.alert('Lỗi', res.data.message || 'Không thể tạo yêu cầu tìm xe.');
      }
    } catch (error) {
      console.log('createTripRequest error:', error?.response?.data || error);
      Alert.alert('Lỗi', error?.response?.data?.message || 'Có lỗi xảy ra khi phát tín hiệu tìm xe.');
    } finally {
      setIsCreatingRequest(false);
    }
  };

  const [pickupWardId, setPickupWardId] = useState('');
  const [pickupLocation, setPickupLocation] = useState({ lat: NaN, lng: NaN, addressText: '' });

  const [dropoffWardId, setDropoffWardId] = useState('');
  const [dropoffLocation, setDropoffLocation] = useState({ lat: NaN, lng: NaN, addressText: '' });

  const [page, setPage] = useState(0);
  const [totalElements, setTotalElements] = useState(0);

  // Rời màn (chuyển tab / sang màn khác) → làm sạch bộ lọc, quay lại thấy danh sách mặc định
  useFocusEffect(
    useCallback(() => {
      return () => {
        setStartProvinceId('');
        setStartWardId('');
        setEndProvinceId('');
        setEndWardId('');
        setStartDate(null);
        setEndDate(null);
        setIsFilterExpanded(true);
        setOpenedFromDashboard(false);
        setPage(0);
        fetchTrips(0, false, {});
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
  );

  useEffect(() => {
    fetchTrips(0, false); // Không thu gọn bộ lọc trong lần tải đầu tiên
    fetchProvinces();
    apiService.getMyUserInfo()
      .then(res => {
        if (res?.data?.result) {
          setCurrentUserInfo(res.data.result);
        }
      })
      .catch(e => console.log('Fetch user info error:', e));
  }, []);

  useEffect(() => {
    if (route?.params?.prefillInvitation && route?.params?.tripRequest) {
      const { prefillInvitation, tripRequest } = route.params;

      const loadInvitationTrip = async () => {
        try {
          const res = await apiService.getTripDetail(prefillInvitation.tripId);
          const trip = res?.data?.result || res?.data;
          if (trip && trip.id) {
            setSelectedTrip(trip);

            // Tìm điểm đón và điểm trả từ stops của chuyến xe khớp với wardId của yêu cầu
            const pickups = trip.stops?.filter(s => s.stopType === 'PICKUP') || [];
            const dropoffs = trip.stops?.filter(s => s.stopType === 'DROPOFF') || [];

            const matchedPickup = pickups.find(s => String(s.wardId) === String(tripRequest.startWardId));
            const matchedDropoff = dropoffs.find(s => String(s.wardId) === String(tripRequest.endWardId));

            setPickupWardId(matchedPickup ? String(matchedPickup.wardId) : (pickups[0]?.wardId ? String(pickups[0].wardId) : String(tripRequest.startWardId || '')));
            setDropoffWardId(matchedDropoff ? String(matchedDropoff.wardId) : (dropoffs[0]?.wardId ? String(dropoffs[0].wardId) : String(tripRequest.endWardId || '')));

            setPickupLocation({
              lat: NaN,
              lng: NaN,
              addressText: tripRequest.startAddressText || '',
            });
            setDropoffLocation({
              lat: NaN,
              lng: NaN,
              addressText: tripRequest.endAddressText || '',
            });

            setSeatCount(tripRequest.seatTotal || 1);
            setPaymentMethod('CASH');
            setBookingPassengerName(tripRequest.passengerName || currentUserInfo?.fullName || '');
            setBookingPassengerPhone(tripRequest.passengerPhone || currentUserInfo?.phoneNumber || '');
            setBookingNote(tripRequest.note || '');
            setBookingIdempotencyKey(generateUuid());
            setAcceptedInvitationId(prefillInvitation.id);

            // Kiểm tra phương thức thanh toán Stripe của tài xế
            setIsStripeAllowed(true);
            setStripeDisabledReason('');
            setCheckingPaymentOptions(true);
            try {
              const payRes = await apiService.getTripPaymentOptions(trip.id);
              if (payRes && payRes.data && payRes.data.result) {
                const { stripeEnabled, message } = payRes.data.result;
                setIsStripeAllowed(stripeEnabled);
                if (!stripeEnabled) {
                  setStripeDisabledReason(message || 'Tài xế chưa kích hoạt thanh toán thẻ Stripe');
                  setPaymentMethod('CASH');
                }
              }
            } catch (err) {
              console.warn('Lỗi kiểm tra phương thức thanh toán trip:', err);
            } finally {
              setCheckingPaymentOptions(false);
            }
            return;
          }
        } catch (e) {
          console.warn('Không tải được chi tiết chuyến xe từ lời mời:', e);
        }

        // Fallback an toàn nếu API getTripDetail bị lỗi
        const unitPrice = tripRequest.seatTotal && prefillInvitation.price
          ? Math.round(Number(prefillInvitation.price) / Number(tripRequest.seatTotal))
          : (Number(prefillInvitation.price) || 0);

        const fallbackTrip = {
          id: prefillInvitation.tripId,
          driverName: prefillInvitation.driverName || 'Tài xế',
          stops: [
            ...(tripRequest.startWardId ? [{ stopType: 'PICKUP', wardId: tripRequest.startWardId, addressText: tripRequest.startAddressText || 'Điểm đón' }] : []),
            ...(tripRequest.endWardId ? [{ stopType: 'DROPOFF', wardId: tripRequest.endWardId, addressText: tripRequest.endAddressText || 'Điểm trả' }] : []),
          ],
          seatAvailable: tripRequest.seatTotal || 4,
          priceVnd: unitPrice,
          startAddressText: tripRequest.startAddressText || 'Điểm đi',
          endAddressText: tripRequest.endAddressText || 'Điểm đến',
        };

        setSelectedTrip(fallbackTrip);
        setPickupWardId(tripRequest.startWardId || '');
        setDropoffWardId(tripRequest.endWardId || '');
        setPickupLocation({ lat: NaN, lng: NaN, addressText: tripRequest.startAddressText || '' });
        setDropoffLocation({ lat: NaN, lng: NaN, addressText: tripRequest.endAddressText || '' });
        setSeatCount(tripRequest.seatTotal || 1);
        setPaymentMethod('CASH');
        setBookingPassengerName(tripRequest.passengerName || currentUserInfo?.fullName || '');
        setBookingPassengerPhone(tripRequest.passengerPhone || currentUserInfo?.phoneNumber || '');
        setBookingNote(tripRequest.note || '');
        setBookingIdempotencyKey(generateUuid());
        setAcceptedInvitationId(prefillInvitation.id);
      };

      loadInvitationTrip();
      navigation.setParams({ prefillInvitation: undefined, tripRequest: undefined });
    }
    if (route?.params?.directTrip) {
      const targetTrip = route.params.directTrip;
      setOpenedFromDashboard(true);
      setSelectedTrip(targetTrip);
      setPickupWardId(targetTrip.stops?.find(s => s.stopType === 'PICKUP')?.wardId || '');
      setDropoffWardId(targetTrip.stops?.find(s => s.stopType === 'DROPOFF')?.wardId || '');
      setSeatCount(1);
      setPaymentMethod('CASH');
      setBookingPassengerName(currentUserInfo?.fullName || '');
      setBookingPassengerPhone(currentUserInfo?.phoneNumber || '');
      setBookingNote('');
      setBookingIdempotencyKey(generateUuid());
      navigation.setParams({ directTrip: undefined });
    }
    if (route?.params?.startProvinceId) {
      setStartProvinceId(route.params.startProvinceId);
    }
    if (route?.params?.endProvinceId) {
      setEndProvinceId(route.params.endProvinceId);
    }
    if (route?.params?.openPostRequest) {
      navigation.setParams({ openPostRequest: undefined });
      setTimeout(() => {
        setIsRequestModalVisible(true);
      }, 400);
    }
  }, [route?.params]);

  useEffect(() => {
    if (startProvinceId) {
      setLoadingStartWards(true);
      setStartWardId('');
      apiService.getAllWards(startProvinceId)
        .then(res => { if (res?.data?.result) setStartWards(res.data.result); })
        .catch(e => console.log(e))
        .finally(() => setLoadingStartWards(false));
    } else {
      setStartWards([]);
      setStartWardId('');
    }
  }, [startProvinceId]);

  useEffect(() => {
    if (endProvinceId) {
      setLoadingEndWards(true);
      setEndWardId('');
      apiService.getAllWards(endProvinceId)
        .then(res => { if (res?.data?.result) setEndWards(res.data.result); })
        .catch(e => console.log(e))
        .finally(() => setLoadingEndWards(false));
    } else {
      setEndWards([]);
      setEndWardId('');
    }
  }, [endProvinceId]);

  const fetchProvinces = async () => {
    try {
      const res = await apiService.getAllProvinces();
      if (res?.data?.result) setProvinces(res.data.result);
    } catch (e) {
      console.log('fetchProvinces error:', e);
    }
  };

  // overrideFilters: truyền bộ lọc trực tiếp (vd: sau khi reset) thay vì đọc state chưa kịp cập nhật
  const fetchTrips = async (targetPage = 0, autoCollapse = true, overrideFilters = null) => {
    const f = overrideFilters ?? { startProvinceId, startWardId, endProvinceId, endWardId, startDate, endDate };
    setLoading(true);
    if (autoCollapse) {
      // Chỉ thu gọn khi bấm nút Tìm kiếm
      setIsFilterExpanded(false);
    }
    try {
      const formatLocalDate = (d) => {
        if (!d) return undefined;
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      };

      const fromDateStr = formatLocalDate(f.startDate);
      const toDateStr = formatLocalDate(f.endDate) || fromDateStr;

      const response = await apiService.getAllTrips({
        startProvinceId: f.startProvinceId || undefined,
        startWardId: f.startWardId || undefined,
        endProvinceId: f.endProvinceId || undefined,
        endWardId: f.endWardId || undefined,
        fromDate: fromDateStr,
        toDate: toDateStr,
        page: targetPage,
        size: 10
      });
      const count = response?.data?.count ?? 0;
      setTotalElements(count);
      setPage(targetPage);

      let list = [];
      if (Array.isArray(response?.data?.result)) {
        list = response.data.result;
      } else if (response?.data?.result?.items) {
        list = response.data.result.items;
      }

      // Đảm bảo chỉ hiển thị chuyến xe khởi hành >= hôm nay
      const now = new Date();
      now.setHours(0, 0, 0, 0);
      list = list.filter(t => !t.departureTime || new Date(t.departureTime) >= now);

      // Sắp xếp theo thời gian tạo chuyến giảm dần (createdAt DESC)
      list.sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return timeB - timeA;
      });

      setTrips(list);
    } catch (error) {
      console.log('Fetch trips error:', error);
      setTrips([]);
      setTotalElements(0);
    } finally {
      setLoading(false);
    }
  };

  const generateUuid = () => {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  };

  const handleOpenBooking = async (trip) => {
    setSelectedTrip(trip);
    const pickups = trip.stops?.filter(s => s.stopType === 'PICKUP') || [];
    const dropoffs = trip.stops?.filter(s => s.stopType === 'DROPOFF') || [];
    setPickupWardId(pickups[0]?.wardId || '');
    setDropoffWardId(dropoffs[0]?.wardId || '');
    setPickupLocation({ lat: NaN, lng: NaN, addressText: '' });
    setDropoffLocation({ lat: NaN, lng: NaN, addressText: '' });
    setSeatCount(1);
    setPaymentMethod('CASH');
    setBookingPassengerName(currentUserInfo?.fullName || '');
    setBookingPassengerPhone(currentUserInfo?.phoneNumber || '');
    setBookingNote('');
    setBookingIdempotencyKey(generateUuid());
    setAcceptedInvitationId(null); // Reset when manually booking

    // Check Stripe Connect eligibility of driver
    setIsStripeAllowed(true);
    setStripeDisabledReason('');
    setCheckingPaymentOptions(true);
    try {
      const res = await apiService.getTripPaymentOptions(trip.id);
      if (res && res.data && res.data.result) {
        const { stripeEnabled, message } = res.data.result;
        setIsStripeAllowed(stripeEnabled);
        if (!stripeEnabled) {
          setStripeDisabledReason(message || 'Tài xế chưa kích hoạt thanh toán thẻ Stripe');
          setPaymentMethod('CASH');
        }
      }
    } catch (err) {
      console.warn('Lỗi kiểm tra phương thức thanh toán trip:', err);
    } finally {
      setCheckingPaymentOptions(false);
    }
  };

  const confirmBooking = async () => {
    if (!selectedTrip) return;
    if (paymentMethod === 'STRIPE' && !isStripeAllowed) {
      Alert.alert('Phương thức không khả dụng', 'Tài xế chuyến này chưa kích hoạt nhận thanh toán thẻ Stripe. Vui lòng chọn Tiền mặt.');
      return;
    }
    const pickupAddr = pickupLocation.addressText?.trim();
    const dropoffAddr = dropoffLocation.addressText?.trim();
    if (!pickupWardId || !pickupAddr || !pickupAddr.length) {
      Alert.alert('Thiếu thông tin', 'Vui lòng chọn phường/xã và địa chỉ chi tiết điểm đón');
      return;
    }
    if (!dropoffWardId || !dropoffAddr || !dropoffAddr.length) {
      Alert.alert('Thiếu thông tin', 'Vui lòng chọn phường/xã và địa chỉ chi tiết điểm trả');
      return;
    }
    setIsBooking(true);

    // 1. ƯU TIÊN KIỂM TRA TRÙNG BOOKING TRƯỚC TIÊN (cho cả CASH và STRIPE)
    try {
      await apiService.checkDuplicateBooking(selectedTrip.id);
    } catch (error) {
      setIsBooking(false);
      const errData = error?.response?.data;
      const errMsg = errData?.message || 'Bạn đã có vé đang hoạt động cho chuyến xe này. Không thể đặt thêm.';
      Alert.alert('Không thể đặt chuyến', errMsg);
      return;
    }

    const pickupWardName = selectedTrip?.stops?.find(s => String(s.wardId) === String(pickupWardId))?.addressText || '';
    const dropoffWardName = selectedTrip?.stops?.find(s => String(s.wardId) === String(dropoffWardId))?.addressText || '';
    const startProvName = selectedTrip?.startAddressText || '';
    const endProvName = selectedTrip?.endAddressText || '';

    const buildFullAddress = (detail, ward, province) => {
      let parts = [];
      if (detail) parts.push(detail);
      if (ward && (!detail || !removeDiacritics(detail).includes(removeDiacritics(ward)))) {
        parts.push(ward);
      }
      if (province && (!detail || !removeDiacritics(detail).includes(removeDiacritics(province)))) {
        parts.push(province);
      }
      return parts.join(', ');
    };

    const fullPickupAddress = buildFullAddress(pickupAddr, pickupWardName, startProvName);
    const fullDropoffAddress = buildFullAddress(dropoffAddr, dropoffWardName, endProvName);

    const payload = {
      tripId: selectedTrip.id,
      seatCount: seatCount,
      paymentMethod: paymentMethod,
      pickupWardId: pickupWardId,
      pickupAddressText: fullPickupAddress,
      dropoffWardId: dropoffWardId,
      dropoffAddressText: fullDropoffAddress,
      passengerName: bookingPassengerName.trim() || undefined,
      passengerPhone: bookingPassengerPhone.trim() || undefined,
      note: bookingNote.trim(),
    };

    if (acceptedInvitationId) {
      payload.invitationId = acceptedInvitationId;
    }

    // Nếu chọn STRIPE: KHÔNG tạo booking ngay! Hiển thị popup direct thanh toán + nút thay đổi phương thức
    if (paymentMethod === 'STRIPE') {
      Keyboard.dismiss();
      setIsBooking(false);
      setStripeCheckoutData({
        trip: selectedTrip,
        payload: payload,
        totalAmount: (selectedTrip?.priceVnd || 0) * seatCount,
        seatCount: seatCount,
      });
      return;
    }

    // Với CASH: Tạo booking trực tiếp
    try {
      const response = await apiService.createBooking(payload, bookingIdempotencyKey);
      if (response.data.code === 1000) {
        const result = response.data.result;
        if (acceptedInvitationId) {
          try {
            await apiService.acceptTripRequestInvitation(acceptedInvitationId);
          } catch (e) {
            console.warn('Accept invitation error:', e);
          }
        }
        setSelectedTrip(null);
        setBookingIdempotencyKey('');
        setAcceptedInvitationId(null);
        setSuccessBooking({
          id: result.id,
          bookingCode: result.bookingCode || '',
          paymentMethod: 'CASH',
        });
      } else {
        Alert.alert('Lỗi', response.data.message || 'Lỗi đặt chuyến');
      }
    } catch (error) {
      const errData = error?.response?.data;
      const errMsg = errData?.message || error?.message || 'Không thể tạo booking. Vui lòng thử lại.';
      Alert.alert('Lỗi đặt chỗ', errMsg);
    } finally {
      setIsBooking(false);
    }
  };

  const handleStripeDirectPay = async () => {
    if (!stripeCheckoutData || isStripePaying) return;
    setIsStripePaying(true);
    try {
      // 1. Tạo Stripe Payment Intent trên payment-service (chưa tạo booking)
      const res = await apiService.createPaymentIntent({
        amount: stripeCheckoutData.totalAmount,
        tripId: stripeCheckoutData.trip?.id,
      });

      const intentData = res?.data?.result;
      if (!intentData?.clientSecret) {
        Alert.alert('Lỗi khởi tạo', 'Không thể tạo thông tin thanh toán Stripe. Vui lòng thử lại.');
        setIsStripePaying(false);
        return;
      }

      // 2. Khởi tạo Stripe PaymentSheet
      const { error: initError } = await initPaymentSheet({
        merchantDisplayName: 'RideUp',
        paymentIntentClientSecret: intentData.clientSecret,
        returnURL: 'rideup://stripe-redirect',
      });

      if (initError) {
        Alert.alert('Lỗi khởi tạo', initError.message);
        setIsStripePaying(false);
        return;
      }

      // 3. Hiển thị PaymentSheet để người dùng thanh toán
      const { error: presentError } = await presentPaymentSheet();

      if (presentError) {
        if (presentError.code !== 'Canceled') {
          Alert.alert('Thanh toán thất bại', presentError.message || 'Giao dịch chưa hoàn thành');
        }
        setIsStripePaying(false);
        return;
      }

      // 4. Thanh toán thành công! CHỈ KHI NÀY MỚI TẠO BOOKING
      const bookingPayload = {
        ...stripeCheckoutData.payload,
        paymentIntentId: intentData.paymentIntentId,
      };

      const key = bookingIdempotencyKey || generateUuid();
      const createRes = await apiService.createBooking(bookingPayload, key);

      if (createRes.data.code === 1000) {
        const result = createRes.data.result;
        if (acceptedInvitationId) {
          try {
            await apiService.acceptTripRequestInvitation(acceptedInvitationId);
          } catch (e) {
            console.warn('Accept invitation error:', e);
          }
        }
        setStripeCheckoutData(null);
        setSelectedTrip(null);
        setBookingIdempotencyKey('');
        setAcceptedInvitationId(null);
        setStripeSuccessBooking({
          id: result.id,
          bookingCode: result.bookingCode || '',
        });
      } else {
        Alert.alert('Lỗi tạo booking', createRes.data.message || 'Không thể ghi nhận đặt chỗ.');
      }
    } catch (error) {
      console.error('Stripe direct pay error:', error);
      console.error('Stripe error response data:', JSON.stringify(error?.response?.data));
      const errData = error?.response?.data;
      const errMsg = errData?.message || error?.message || 'Không thể hoàn tất thanh toán. Vui lòng thử lại.';
      Alert.alert('Lỗi thanh toán', errMsg);
    } finally {
      setIsStripePaying(false);
    }
  };

  const handleChangePaymentMethod = () => {
    // Đóng popup Stripe, giữ modal đặt chỗ và chuyển phương thức sang Tiền mặt
    setStripeCheckoutData(null);
    setPaymentMethod('CASH');
  };

  const [stripeSuccessBooking, setStripeSuccessBooking] = useState(null);

  const formatTime = (isoString) => {
    if (!isoString) return '--:--';
    return new Date(isoString).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  };
  const formatDate = (isoString) => {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '';
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  };
  const formatMoney = (val) => `${Number(val || 0).toLocaleString('vi-VN')}đ`;

  const renderStars = (rating, size = 12) => {
    const val = rating != null && !isNaN(rating) && Number(rating) > 0 ? Number(rating) : 5;
    const r = Math.floor(val * 2) / 2;
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={{ fontSize: size, fontWeight: 'bold', color: '#f59e0b', marginRight: 3 }}>{val.toFixed(1)}</Text>
        {[1, 2, 3, 4, 5].map((i) => (
          <Ionicons key={i} name={r >= i ? 'star' : r >= i - 0.5 ? 'star-half' : 'star-outline'} size={size} color="#f59e0b" style={{ marginRight: 1 }} />
        ))}
      </View>
    );
  };

  const renderTrip = ({ item }) => {
    const seats = item.seatAvailable ?? item.seatTotal ?? 0;
    const seatColor = seats === 0 ? COLORS.error : seats <= 2 ? '#f97316' : COLORS.green;

    return (
      <TouchableOpacity style={styles.tripCard} onPress={() => handleOpenBooking(item)} activeOpacity={0.92}>

        {/* === HEADER: TÀI XẾ === */}
        <View style={styles.cardHeader}>
          <View style={styles.driverRow}>
            <View style={styles.driverInfo}>
              <Text style={styles.driverName} numberOfLines={1}>{item.driverName || 'Tài xế RideUp'}</Text>
              {renderStars(item.driverRating, 12)}
              <Text style={styles.vehicleInfo} numberOfLines={1}>
                {item.vehicleBrand} {item.vehicleModel}
              </Text>
            </View>
          </View>
          <TouchableOpacity style={styles.bookBtn} onPress={() => handleOpenBooking(item)}>
            <Text style={styles.bookBtnText}>Đặt ngay</Text>
          </TouchableOpacity>
        </View>

        {/* === BODY: LỘ TRÌNH === */}
        <View style={styles.cardBody}>
          {/* Ngày khởi hành */}
          {item.departureTime ? (
            <View style={styles.departureDateBanner}>
              <Ionicons name="calendar-outline" size={13} color={COLORS.primary} style={{ marginRight: 5 }} />
              <Text style={styles.departureDateBannerText}>
                Ngày khởi hành: <Text style={{ fontWeight: 'bold', color: COLORS.primary }}>{formatDate(item.departureTime)}</Text>
              </Text>
            </View>
          ) : null}

          <View style={styles.routeRow}>
            <View style={styles.timeBox}>
              <Text style={styles.timeText}>{formatTime(item.departureTime)}</Text>
            </View>
            <View style={styles.iconBox}>
              <Ionicons name="location" size={18} color={COLORS.primary} />
              <View style={styles.routeLine} />
            </View>
            <View style={styles.addressBox}>
              <Text style={styles.addressText} numberOfLines={1}>{item.startAddressText || 'Điểm đón'}</Text>
              {item.stops?.filter(s => s.stopType === 'PICKUP').map((s, i) => (
                <Text key={`pickup-${i}`} style={styles.subAddressText} numberOfLines={1}>↳ {s.addressText}</Text>
              ))}
            </View>
          </View>

          <View style={styles.routeRow}>
            <View style={styles.timeBox}>
              <Text style={styles.timeText}>{formatTime(item.estimatedArrivalTime)}</Text>
            </View>
            <View style={styles.iconBox}>
              <Ionicons name="flag" size={18} color="#F59E0B" />
            </View>
            <View style={styles.addressBox}>
              <Text style={styles.addressText} numberOfLines={1}>{item.endAddressText || 'Điểm đến'}</Text>
              {item.stops?.filter(s => s.stopType === 'DROPOFF').map((s, i) => (
                <Text key={`dropoff-${i}`} style={styles.subAddressText} numberOfLines={1}>↳ {s.addressText}</Text>
              ))}
            </View>
          </View>
        </View>

        {/* === FOOTER: GIÁ + CHỖ === */}
        <View style={styles.cardFooter}>
          <View style={styles.priceWrap}>
            <Text style={styles.priceLabel}>GIÁ VÉ</Text>
            <Text style={styles.priceAmount}>{formatMoney(item.priceVnd)}<Text style={styles.priceUnit}>/người</Text></Text>
          </View>
          <View style={[styles.seatPill, { backgroundColor: seatColor + '15' }]}>
            <Ionicons name="people" size={14} color={seatColor} />
            <Text style={[styles.seatPillText, { color: seatColor }]}>
              {seats === 0 ? 'Hết chỗ' : `Còn ${seats} chỗ`}
            </Text>
          </View>
        </View>

      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerSub}>RIDEUP</Text>
          <Text style={styles.headerTitle}>Tìm chuyến đi</Text>
        </View>
      </View>

      {/* Trip List */}
      <FlatList
        data={loading ? [] : trips}
        keyExtractor={(item) => item.id}
        renderItem={renderTrip}
        contentContainerStyle={styles.listContainer}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ marginHorizontal: -16 }}>
            {/* Search Filter Card */}
            <View style={styles.filterCard}>
              <TouchableOpacity
                style={[styles.filterCardHeader, !isFilterExpanded && { marginBottom: 4 }]}
                onPress={() => setIsFilterExpanded((prev) => !prev)}
                activeOpacity={0.75}
              >
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.cardTitle}>Bộ lọc tìm kiếm</Text>
                </View>
                <View style={styles.toggleBtn}>
                  <Text style={styles.toggleBtnText}>
                    {isFilterExpanded ? 'Thu gọn' : 'Mở bộ lọc'}
                  </Text>
                  <Ionicons
                    name={isFilterExpanded ? 'chevron-up' : 'chevron-down'}
                    size={14}
                    color={COLORS.primary}
                  />
                </View>
              </TouchableOpacity>
              {isFilterExpanded && (
                <View style={styles.filterBody}>
                  {/* Row 1: Điểm đi */}
                  <View style={styles.filterRow}>
                    <View style={styles.filterCol}>
                      <Text style={styles.filterLabel}>TỈNH/THÀNH ĐI</Text>
                      <DropdownSelect
                        label="Chọn Tỉnh/thành đi"
                        placeholder="Chọn Tỉnh/thành đi"
                        value={startProvinceId}
                        options={provinces}
                        onSelect={setStartProvinceId}
                      />
                    </View>
                    <View style={styles.filterCol}>
                      <Text style={styles.filterLabel}>PHƯỜNG/XÃ ĐI</Text>
                      {loadingStartWards
                        ? <ActivityIndicator size="small" color={COLORS.primary} style={{ height: 44, alignSelf: 'center' }} />
                        : <DropdownSelect
                          label="Chọn Phường/Xã đi"
                          placeholder="Chọn phường/xã đi"
                          value={startWardId}
                          options={startWards}
                          onSelect={setStartWardId}
                          disabled={startWards.length === 0}
                        />
                      }
                    </View>
                  </View>

                  {/* Row 2: Điểm đến */}
                  <View style={styles.filterRow}>
                    <View style={styles.filterCol}>
                      <Text style={styles.filterLabel}>TỈNH/THÀNH ĐẾN</Text>
                      <DropdownSelect
                        label="Chọn Tỉnh/Thành đến"
                        placeholder="Chọn Tỉnh/Thành đến"
                        value={endProvinceId}
                        options={provinces}
                        onSelect={setEndProvinceId}
                      />
                    </View>
                    <View style={styles.filterCol}>
                      <Text style={styles.filterLabel}>PHƯỜNG/XÃ ĐẾN</Text>
                      {loadingEndWards
                        ? <ActivityIndicator size="small" color={COLORS.primary} style={{ height: 44, alignSelf: 'center' }} />
                        : <DropdownSelect
                          label="Chọn Phường/Xã đến"
                          placeholder="Chọn phường/xã đến"
                          value={endWardId}
                          options={endWards}
                          onSelect={setEndWardId}
                          disabled={endWards.length === 0}
                        />
                      }
                    </View>
                  </View>

                  {/* Row 3: Khoảng ngày đi + Nút tìm */}
                  <View style={styles.filterRow}>
                    <View style={[styles.filterCol, { flex: 1.6 }]}>
                      <Text style={styles.filterLabel}>KHOẢNG NGÀY ĐI</Text>
                      <TouchableOpacity style={styles.dateBox} onPress={() => setShowDatePicker(true)}>
                        <Text style={(startDate || endDate) ? styles.dateValue : styles.datePlaceholder} numberOfLines={1}>
                          {startDate && endDate
                            ? (startDate.getTime() === endDate.getTime()
                              ? fmtDMY(startDate)
                              : `${fmtDMY(startDate)} - ${fmtDMY(endDate)}`)
                            : startDate
                              ? fmtDMY(startDate)
                              : 'Chọn khoảng ngày'}
                        </Text>
                        {(startDate || endDate) && (
                          <TouchableOpacity onPress={() => { setStartDate(null); setEndDate(null); }} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                            <Ionicons name="close-circle" size={16} color={COLORS.textMuted} />
                          </TouchableOpacity>
                        )}
                      </TouchableOpacity>
                      <RangeCalendar
                        visible={showDatePicker}
                        startDate={startDate}
                        endDate={endDate}
                        onSelectRange={(start, end) => {
                          setStartDate(start);
                          setEndDate(end);
                        }}
                        onClose={() => setShowDatePicker(false)}
                      />
                    </View>
                    <View style={[styles.filterCol, { justifyContent: 'flex-end' }]}>
                      <TouchableOpacity style={styles.searchBtn} onPress={() => fetchTrips(0, true)}>
                        <Ionicons name="search" size={15} color="#FFFFFF" style={{ marginRight: 5 }} />
                        <Text style={styles.searchBtnText}>Tìm chuyến</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              )}
            </View>
          </View>
        }
        ListEmptyComponent={loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 30 }} />
        ) : (
          <View style={{ alignItems: 'center', marginTop: 40, paddingHorizontal: 20 }}>
            <Ionicons name="car-sport-outline" size={60} color={COLORS.border} style={{ marginBottom: 12 }} />
            <Text style={styles.emptyText}>Chưa có chuyến xe nào đang mở.</Text>
            <Text style={{ textAlign: 'center', color: COLORS.textMuted, fontSize: 13, marginTop: 8, marginBottom: 24, lineHeight: 20 }}>
              Bạn có muốn phát tín hiệu đến các tài xế quanh đây để họ chủ động liên hệ không?
            </Text>
            <TouchableOpacity
              style={{ backgroundColor: COLORS.primary, paddingVertical: 14, paddingHorizontal: 24, borderRadius: 30, flexDirection: 'row', alignItems: 'center', shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 5 }}
              onPress={handleOpenRequestModal}
            >
              <Ionicons name="radio-outline" size={20} color={COLORS.surface} style={{ marginRight: 8 }} />
              <Text style={{ color: COLORS.surface, fontWeight: 'bold', fontSize: 15 }}>Phát Tín Hiệu Tìm Xe</Text>
            </TouchableOpacity>
          </View>
        )}
        ListFooterComponent={
          !loading && trips.length > 0 ? (
            <View>
              {totalElements > 10 && (
                <View style={styles.paginationRow}>
                  <TouchableOpacity
                    style={[styles.pageBtn, page === 0 && styles.pageBtnDisabled]}
                    disabled={page === 0 || loading}
                    onPress={() => fetchTrips(page - 1, false)}
                  >
                    <Ionicons name="chevron-back" size={16} color={page === 0 ? COLORS.border : COLORS.primary} />
                    <Text style={[styles.pageBtnText, page === 0 && styles.pageBtnTextDisabled]}>Trước</Text>
                  </TouchableOpacity>

                  <Text style={styles.pageInfoText}>
                    Trang <Text style={{ fontWeight: 'bold', color: COLORS.primary }}>{page + 1}</Text> / {Math.max(1, Math.ceil(totalElements / 10))}
                  </Text>

                  <TouchableOpacity
                    style={[styles.pageBtn, (page >= Math.ceil(totalElements / 10) - 1) && styles.pageBtnDisabled]}
                    disabled={page >= Math.ceil(totalElements / 10) - 1 || loading}
                    onPress={() => fetchTrips(page + 1, false)}
                  >
                    <Text style={[styles.pageBtnText, (page >= Math.ceil(totalElements / 10) - 1) && styles.pageBtnTextDisabled]}>Sau</Text>
                    <Ionicons name="chevron-forward" size={16} color={(page >= Math.ceil(totalElements / 10) - 1) ? COLORS.border : COLORS.primary} />
                  </TouchableOpacity>
                </View>
              )}
              <View style={{ paddingVertical: 24, alignItems: 'center' }}>
                <Text style={{ color: COLORS.textMuted, fontSize: 13, marginBottom: 10 }}>
                  Không tìm thấy chuyến xe phù hợp với lịch trình?
                </Text>
                <TouchableOpacity
                  style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(14, 165, 233, 0.1)', paddingVertical: 10, paddingHorizontal: 20, borderRadius: 20 }}
                  onPress={handleOpenRequestModal}
                >
                  <Ionicons name="radio-outline" size={16} color={COLORS.primary} style={{ marginRight: 6 }} />
                  <Text style={{ color: COLORS.primary, fontWeight: 'bold', fontSize: 13 }}>
                    Phát tín hiệu để tài xế báo giá
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null
        }
      />

      {/* Booking Confirmation Modal */}
      <Modal visible={!!selectedTrip} transparent={false} animationType="slide" statusBarTranslucent onRequestClose={closeBookingModal}>
        <View style={{ flex: 1, backgroundColor: COLORS.background }}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
            <SafeAreaView style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeaderRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modalTitle}>Xác nhận đặt chỗ</Text>
                    {selectedTrip?.id && (
                      <View style={styles.modalTripCodeBadge}>
                        <Text style={styles.modalTripCodeText}>
                          Mã chuyến: #{selectedTrip.id.length > 12 ? selectedTrip.id.slice(0, 8).toUpperCase() : selectedTrip.id}
                        </Text>
                      </View>
                    )}
                  </View>
                  <TouchableOpacity onPress={closeBookingModal} style={styles.modalCloseIcon}>
                    <Ionicons name="close" size={24} color={COLORS.text} />
                  </TouchableOpacity>
                </View>

                <ScrollView contentContainerStyle={{ paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
                  {/* 1. KHỞI HÀNH NỔI BẬT */}
                  <View style={styles.modalTimeHeroCard}>
                    <View style={styles.modalTimeIconWrap}>
                      <Ionicons name="time" size={22} color="#FFFFFF" />
                    </View>
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={styles.modalTimeHeroSub}>THỜI GIAN KHỞI HÀNH</Text>
                      <Text style={styles.modalTimeHeroMain}>
                        {formatTime(selectedTrip?.departureTime)} {formatDate(selectedTrip?.departureTime) || 'Trong ngày'}
                      </Text>
                      {selectedTrip?.estimatedArrivalTime && (
                        <Text style={styles.modalTimeHeroEta}>
                          ↳ Dự kiến đến: {formatTime(selectedTrip?.estimatedArrivalTime)} {formatDate(selectedTrip?.estimatedArrivalTime)}
                        </Text>
                      )}
                    </View>
                    <View style={styles.modalSeatBadge}>
                      <Ionicons name="people" size={12} color={COLORS.green} />
                      <Text style={styles.modalSeatBadgeText}>
                        Còn {selectedTrip?.seatAvailable ?? selectedTrip?.seatTotal ?? 0} chỗ
                      </Text>
                    </View>
                  </View>

                  {/* 2. TÀI XẾ & PHƯƠNG TIỆN */}
                  <View style={styles.modalDriverCard}>
                    <View style={[styles.modalDriverAvatar, selectedTrip?.avatarUrl && { overflow: 'hidden' }]}>
                      {selectedTrip?.avatarUrl ? (
                        <Image source={{ uri: resolveImageUrl(selectedTrip.avatarUrl) }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                      ) : (
                        <Text style={styles.modalDriverAvatarText}>
                          {(selectedTrip?.driverName || 'D').charAt(0).toUpperCase()}
                        </Text>
                      )}
                    </View>
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Text style={styles.modalDriverName} numberOfLines={1}>
                          {selectedTrip?.driverName}
                        </Text>
                        {selectedTrip?.driverPhone && (
                          <View style={styles.modalPhoneBadge}>
                            <Ionicons name="call" size={11} color="#0284c7" />
                            <Text style={styles.modalPhoneText}>{selectedTrip.driverPhone}</Text>
                          </View>
                        )}
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
                        {renderStars(selectedTrip?.driverRating, 14)}
                        {(selectedTrip?.vehicleBrand || selectedTrip?.vehicleModel) && (
                          <Text style={styles.modalVehicleText} numberOfLines={1}>
                            🚗 {selectedTrip.vehicleBrand} {selectedTrip.vehicleModel}
                          </Text>
                        )}
                        {selectedTrip?.plateNumber && (
                          <View style={styles.modalPlateBadge}>
                            <Text style={styles.modalPlateText}>{selectedTrip.plateNumber}</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </View>

                  {/* 3. LỘ TRÌNH TỔNG THỂ */}
                  <View style={styles.modalRouteCard}>
                    <View style={styles.modalRoutePoint}>
                      <View style={[styles.modalRouteDot, { backgroundColor: COLORS.primary }]} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.modalRouteLabel}>Tuyến đi từ</Text>
                        <Text style={styles.modalRouteAddress}>{selectedTrip?.startAddressText || 'Điểm xuất phát'}</Text>
                      </View>
                    </View>
                    <View style={styles.modalRouteLine} />
                    <View style={styles.modalRoutePoint}>
                      <View style={[styles.modalRouteDot, { backgroundColor: COLORS.error }]} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.modalRouteLabel}>Đến</Text>
                        <Text style={styles.modalRouteAddress}>{selectedTrip?.endAddressText || 'Điểm kết thúc'}</Text>
                      </View>
                    </View>
                    <View style={styles.modalPricePerSeatRow}>
                      <Text style={styles.modalPricePerSeatLabel}>Giá cước chuyến</Text>
                      <Text style={styles.modalPricePerSeatVal}>
                        {formatMoney(selectedTrip?.priceVnd)} <Text style={{ fontSize: 11, fontWeight: 'normal', color: COLORS.textMuted }}>/ ghế</Text>
                      </Text>
                    </View>
                  </View>

                  <LocationMapPicker
                    title="Điểm Đón"
                    wardOptions={selectedTrip?.stops?.filter(s => s.stopType === 'PICKUP').map(s => ({ id: s.wardId, name: s.addressText })) || []}
                    wardId={pickupWardId}
                    onWardChange={(id) => {
                      setPickupWardId(id);
                      setPickupLocation({ lat: NaN, lng: NaN, addressText: '' });
                    }}
                    value={pickupLocation}
                    onChange={setPickupLocation}
                    accentColor="#0ea5e9"
                  />

                  <LocationMapPicker
                    title="Điểm Trả"
                    wardOptions={selectedTrip?.stops?.filter(s => s.stopType === 'DROPOFF').map(s => ({ id: s.wardId, name: s.addressText })) || []}
                    wardId={dropoffWardId}
                    onWardChange={(id) => {
                      setDropoffWardId(id);
                      setDropoffLocation({ lat: NaN, lng: NaN, addressText: '' });
                    }}
                    value={dropoffLocation}
                    onChange={setDropoffLocation}
                    accentColor="#0ea5e9"
                  />

                  <View style={styles.selectionRow}>
                    <Text style={styles.selectionLabel}>Số lượng ghế:</Text>
                    <View style={styles.counterBox}>
                      <TouchableOpacity onPress={() => setSeatCount(Math.max(1, seatCount - 1))} style={styles.counterBtn}>
                        <Text style={styles.counterText}>-</Text>
                      </TouchableOpacity>
                      <Text style={styles.counterValue}>{seatCount}</Text>
                      <TouchableOpacity onPress={() => setSeatCount(Math.min(selectedTrip?.seatAvailable || 1, seatCount + 1))} style={styles.counterBtn}>
                        <Text style={styles.counterText}>+</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* PHƯƠNG THỨC THANH TOÁN (Clean Radio Cards) */}
                  <View style={{ marginTop: 6, marginBottom: 16 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                      <Text style={styles.selectionLabel}>Phương thức thanh toán:</Text>
                      {checkingPaymentOptions && (
                        <ActivityIndicator size="small" color={COLORS.primary} />
                      )}
                    </View>

                    {/* Card 1: Tiền mặt */}
                    <TouchableOpacity
                      style={[
                        styles.paymentRadioCard,
                        paymentMethod === 'CASH' && styles.paymentRadioCardActive,
                      ]}
                      onPress={() => setPaymentMethod('CASH')}
                      activeOpacity={0.8}
                    >
                      <View style={[styles.paymentRadioIconCircle, { backgroundColor: '#ECFDF5' }]}>
                        <Ionicons name="cash-outline" size={22} color="#10B981" />
                      </View>
                      <View style={styles.paymentRadioContent}>
                        <Text style={styles.paymentRadioTitle}>Tiền mặt trực tiếp</Text>
                        <Text style={styles.paymentRadioSub}>Thanh toán cho tài xế sau khi chuyến đi hoàn tất</Text>
                      </View>
                      <View style={[styles.paymentRadioCircle, paymentMethod === 'CASH' && styles.paymentRadioCircleActive]}>
                        {paymentMethod === 'CASH' && <View style={styles.paymentRadioDot} />}
                      </View>
                    </TouchableOpacity>

                    {/* Card 2: Stripe Connect Thẻ */}
                    <TouchableOpacity
                      style={[
                        styles.paymentRadioCard,
                        paymentMethod === 'STRIPE' && styles.paymentRadioCardActive,
                        !isStripeAllowed && styles.paymentRadioCardDisabled,
                      ]}
                      onPress={() => {
                        if (isStripeAllowed) {
                          setPaymentMethod('STRIPE');
                        } else {
                          Alert.alert(
                            'Cổng thẻ tạm khoá',
                            stripeDisabledReason || 'Tài xế chuyến xe này chưa liên kết tài khoản Stripe Connect để nhận tiền tự động. Vui lòng chọn Tiền mặt.'
                          );
                        }
                      }}
                      activeOpacity={isStripeAllowed ? 0.8 : 1}
                    >
                      <View style={[styles.paymentRadioIconCircle, { backgroundColor: isStripeAllowed ? '#E0F2FE' : '#F1F5F9' }]}>
                        <Ionicons
                          name={isStripeAllowed ? "card-outline" : "lock-closed-outline"}
                          size={22}
                          color={isStripeAllowed ? COLORS.primary : COLORS.textMuted}
                        />
                      </View>
                      <View style={styles.paymentRadioContent}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                          <Text style={[styles.paymentRadioTitle, !isStripeAllowed && { color: COLORS.textMuted }]}>
                            Thẻ ATM / Visa / Mastercard
                          </Text>
                          <View style={styles.escrowBadge}>
                            <Text style={styles.escrowBadgeText}>🛡️ Stripe Escrow</Text>
                          </View>
                        </View>
                        <Text style={styles.paymentRadioSub}>
                          {isStripeAllowed
                            ? 'Hệ thống giữ tiền an toàn, hoàn tiền 100% nếu tài xế hủy'
                            : (stripeDisabledReason || 'Tài xế chưa kích hoạt Stripe. Vui lòng thanh toán tiền mặt.')}
                        </Text>
                        <View style={styles.paymentBadgesRow}>
                          <View style={styles.cardBrandBadge}><Text style={styles.cardBrandText}>VISA</Text></View>
                          <View style={styles.cardBrandBadge}><Text style={styles.cardBrandText}>MC</Text></View>
                          <View style={styles.cardBrandBadge}><Text style={styles.cardBrandText}>NAPAS</Text></View>
                        </View>
                      </View>
                      <View style={[
                        styles.paymentRadioCircle,
                        paymentMethod === 'STRIPE' && styles.paymentRadioCircleActive,
                        !isStripeAllowed && { borderColor: '#CBD5E1' }
                      ]}>
                        {paymentMethod === 'STRIPE' && <View style={styles.paymentRadioDot} />}
                      </View>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.modalPriceBox}>
                    <Text style={styles.modalPriceLabel}>Tổng thanh toán</Text>
                    <Text style={styles.modalPrice}>{formatMoney((selectedTrip?.priceVnd || 0) * seatCount)}</Text>
                  </View>

                  {/* Thông tin người đi */}
                  <View style={styles.passengerBox}>
                    <Text style={styles.noteLabel}>Thông tin người đi</Text>
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <TextInput
                          style={styles.passengerInput}
                          placeholder="Tên người đi"
                          placeholderTextColor={COLORS.textMuted}
                          value={bookingPassengerName}
                          onChangeText={setBookingPassengerName}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <TextInput
                          style={styles.passengerInput}
                          placeholder="Số điện thoại"
                          placeholderTextColor={COLORS.textMuted}
                          value={bookingPassengerPhone}
                          onChangeText={setBookingPassengerPhone}
                          keyboardType="phone-pad"
                        />
                      </View>
                    </View>
                  </View>

                  <View style={styles.noteBox}>
                    <Text style={styles.noteLabel}>Ghi chú cho tài xế</Text>
                    <TextInput
                      style={styles.noteInput}
                      placeholder="VD: Đi được từ 7h, gọi trước 10 phút..."
                      placeholderTextColor={COLORS.textMuted}
                      value={bookingNote}
                      onChangeText={setBookingNote}
                      multiline
                      numberOfLines={3}
                      maxLength={200}
                      textAlignVertical="top"
                    />
                    <Text style={styles.noteCount}>{bookingNote.length}/200</Text>
                  </View>

                </ScrollView>
                <View style={styles.modalActions}>
                  <TouchableOpacity style={styles.cancelBtn} onPress={closeBookingModal} disabled={isBooking}>
                    <Text style={styles.cancelText}>ĐÓNG</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.confirmBtn} onPress={confirmBooking} disabled={isBooking}>
                    {isBooking ? <ActivityIndicator color={COLORS.background} /> : <Text style={styles.confirmText}>XÁC NHẬN</Text>}
                  </TouchableOpacity>
                </View>
              </View>
            </SafeAreaView>
          </KeyboardAvoidingView>

          {/* Stripe Direct Payment Overlay Popup - FULL SCREEN */}
          {!!stripeCheckoutData && (
            <View style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              width: '100%',
              height: '100%',
              backgroundColor: 'rgba(15,23,42,0.85)',
              justifyContent: 'center',
              alignItems: 'center',
              padding: 20,
              zIndex: 999999,
              elevation: 999999,
            }}>
              <View style={{ width: '100%', maxWidth: 380, backgroundColor: '#fff', borderRadius: 24, padding: 24, alignItems: 'center', shadowColor: '#0ea5e9', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.35, shadowRadius: 30, elevation: 25, position: 'relative' }}>
                {/* Close button top right */}
                <TouchableOpacity
                  style={{ position: 'absolute', top: 16, right: 16, padding: 6, zIndex: 10 }}
                  onPress={() => setStripeCheckoutData(null)}
                  disabled={isStripePaying}
                >
                  <Ionicons name="close-circle" size={24} color="#94A3B8" />
                </TouchableOpacity>

                {/* Header Icon */}
                <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(14, 165, 233, 0.1)', justifyContent: 'center', alignItems: 'center', marginBottom: 14, borderWidth: 2, borderColor: 'rgba(14, 165, 233, 0.3)' }}>
                  <Ionicons name="card" size={36} color="#0ea5e9" />
                </View>

                <Text style={{ fontSize: 22, fontWeight: '900', color: '#0F172A', marginBottom: 6, textAlign: 'center' }}>Thanh Toán Stripe</Text>

                <Text style={{ fontSize: 13, color: '#64748B', textAlign: 'center', marginBottom: 18, lineHeight: 19 }}>
                  Tiền cọc sẽ được giữ an toàn qua Stripe và chỉ thanh toán sau khi hoàn tất chuyến đi.
                </Text>

                {/* Thông tin chuyến đi & giá */}
                <View style={{ width: '100%', backgroundColor: '#F8FAFC', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#E2E8F0', marginBottom: 18 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                    <Text style={{ color: '#64748B', fontSize: 13 }}>Tài xế:</Text>
                    <Text style={{ color: '#0F172A', fontSize: 13, fontWeight: 'bold' }}>{stripeCheckoutData?.trip?.driverName || 'Tài xế RideUp'}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                    <Text style={{ color: '#64748B', fontSize: 13 }}>Số lượng vé:</Text>
                    <Text style={{ color: '#0F172A', fontSize: 13, fontWeight: 'bold' }}>{stripeCheckoutData?.seatCount} ghế</Text>
                  </View>
                  <View style={{ height: 1, backgroundColor: '#E2E8F0', marginVertical: 6 }} />
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ color: '#0F172A', fontSize: 13, fontWeight: '700' }}>Tổng thanh toán:</Text>
                    <Text style={{ color: '#0ea5e9', fontSize: 19, fontWeight: '900' }}>{formatMoney(stripeCheckoutData?.totalAmount)}</Text>
                  </View>
                </View>

                {/* Nút thanh toán trực tiếp */}
                <TouchableOpacity
                  style={{ backgroundColor: '#0F172A', width: '100%', paddingVertical: 15, borderRadius: 16, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.25, shadowRadius: 10, elevation: 8, marginBottom: 10 }}
                  onPress={handleStripeDirectPay}
                  disabled={isStripePaying}
                  activeOpacity={0.8}
                >
                  {isStripePaying ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <>
                      <Ionicons name="card" size={20} color="#fff" style={{ marginRight: 8 }} />
                      <Text style={{ color: '#fff', fontSize: 15, fontWeight: '800' }}>THANH TOÁN BẰNG THẺ</Text>
                    </>
                  )}
                </TouchableOpacity>

                {/* Nút thay đổi phương thức thanh toán */}
                <TouchableOpacity
                  style={{ width: '100%', paddingVertical: 13, borderRadius: 16, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', borderWidth: 1.5, borderColor: '#CBD5E1', backgroundColor: '#F8FAFC' }}
                  onPress={handleChangePaymentMethod}
                  disabled={isStripePaying}
                  activeOpacity={0.8}
                >
                  <Ionicons name="swap-horizontal" size={18} color="#475569" style={{ marginRight: 6 }} />
                  <Text style={{ color: '#475569', fontSize: 14, fontWeight: '700' }}>Thay đổi phương thức thanh toán</Text>
                </TouchableOpacity>

              </View>
            </View>
          )}
        </View>
      </Modal>

      {/* Success Modal (Before Payment) - Premium UI */}
      <Modal visible={!!successBooking} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.85)', justifyContent: 'center', padding: 24 }}>
          <View style={{ backgroundColor: '#fff', borderRadius: 24, padding: 32, alignItems: 'center', shadowColor: '#0ea5e9', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.3, shadowRadius: 30, elevation: 20 }}>
            {/* Header Icon */}
            <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(14, 165, 233, 0.1)', justifyContent: 'center', alignItems: 'center', marginBottom: 20, borderWidth: 2, borderColor: 'rgba(14, 165, 233, 0.3)' }}>
              <Ionicons name="receipt" size={40} color="#0ea5e9" />
            </View>

            <Text style={{ fontSize: 22, fontWeight: '900', color: '#0F172A', marginBottom: 8, textAlign: 'center' }}>Phiếu Đặt Chỗ</Text>

            <View style={{ backgroundColor: '#F1F5F9', paddingHorizontal: 16, paddingVertical: 6, borderRadius: 8, marginBottom: 20 }}>
              <Text style={{ fontSize: 13, color: '#475569', fontWeight: 'bold' }}>Mã: {successBooking?.bookingCode || successBooking?.id}</Text>
            </View>

            <View style={{ width: '100%', alignItems: 'center' }}>
              <Text style={{ fontSize: 14, color: '#64748B', textAlign: 'center', marginBottom: 24, lineHeight: 22 }}>
                Yêu cầu đặt chỗ của bạn đã được gửi. Bạn sẽ thanh toán bằng tiền mặt trực tiếp cho tài xế.
              </Text>
              <TouchableOpacity
                style={{ backgroundColor: '#10b981', width: '100%', paddingVertical: 16, borderRadius: 16, alignItems: 'center', shadowColor: '#10b981', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.3, shadowRadius: 10, elevation: 8 }}
                onPress={() => {
                  setSuccessBooking(null);
                  try {
                    navigation.navigate('Main', { screen: 'MyTrips' });
                  } catch (_) {
                    navigation.navigate('MyTrips');
                  }
                }}
              >
                <Text style={{ color: '#fff', fontSize: 15, fontWeight: '800' }}>XONG</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Stripe Success Modal - Premium UI */}
      <Modal visible={!!stripeSuccessBooking} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.85)', justifyContent: 'center', padding: 24 }}>
          <View style={{ backgroundColor: '#fff', borderRadius: 24, padding: 32, alignItems: 'center', shadowColor: '#0ea5e9', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.3, shadowRadius: 30, elevation: 20 }}>
            {/* Header Icon */}
            <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(16, 185, 129, 0.1)', justifyContent: 'center', alignItems: 'center', marginBottom: 20, borderWidth: 2, borderColor: 'rgba(16, 185, 129, 0.3)' }}>
              <Ionicons name="checkmark-done" size={48} color="#10b981" />
            </View>

            <Text style={{ fontSize: 24, fontWeight: '900', color: '#0F172A', marginBottom: 8, textAlign: 'center' }}>Thanh toán thành công!</Text>
            <Text style={{ fontSize: 14, color: '#64748B', textAlign: 'center', marginBottom: 24, lineHeight: 22 }}>
              Hệ thống đã giữ tiền an toàn qua thẻ tín dụng. Đang chờ tài xế xác nhận yêu cầu của bạn.
            </Text>

            {/* Receipt Box */}
            <View style={{ width: '100%', backgroundColor: '#F8FAFC', borderRadius: 16, padding: 20, borderWidth: 1, borderColor: '#E2E8F0', marginBottom: 24 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: '#64748B', fontSize: 13, fontWeight: '600' }}>Mã chuyến đi</Text>
                <Text style={{ color: '#0F172A', fontSize: 15, fontWeight: 'bold' }}>{stripeSuccessBooking?.bookingCode || stripeSuccessBooking?.id}</Text>
              </View>
            </View>

            <TouchableOpacity
              style={{ backgroundColor: '#0ea5e9', width: '100%', paddingVertical: 16, borderRadius: 16, alignItems: 'center', shadowColor: '#0ea5e9', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.4, shadowRadius: 12, elevation: 8 }}
              activeOpacity={0.8}
              onPress={() => {
                setStripeSuccessBooking(null);
                try {
                  navigation.navigate('Main', { screen: 'MyTrips' });
                } catch (_) {
                  navigation.navigate('MyTrips');
                }
              }}
            >
              <Text style={{ color: '#fff', fontSize: 15, fontWeight: '800', letterSpacing: 0.5 }}>HOÀN TẤT & THEO DÕI</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Create Request Modal - Đồng bộ với thông tin đã tìm kiếm */}
      <Modal visible={isRequestModalVisible} transparent animationType="slide" onRequestClose={closeRequestModal}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <View style={styles.reqModalOverlay}>
            <View style={styles.reqModalSheet}>
              {/* Header */}
              <View style={styles.reqModalHeader}>
                <View style={styles.reqModalIconCircle}>
                  <Ionicons name="radio" size={24} color={COLORS.primary} />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.reqModalTitle}>Phát Tín Hiệu Tìm Xe</Text>
                  <Text style={styles.reqModalSub}>Dữ liệu lấy từ tìm kiếm, phát sóng đến các tài xế</Text>
                </View>
                <TouchableOpacity onPress={closeRequestModal} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <Ionicons name="close" size={24} color={COLORS.textMuted} />
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
                {/* Lộ trình tóm tắt lấy từ tìm kiếm */}
                <View style={styles.reqRouteCard}>
                  <View style={styles.reqRouteHeader}>
                    <Ionicons name="navigate-circle" size={16} color={COLORS.primary} />
                    <Text style={styles.reqRouteHeaderText}>TUYẾN ĐƯỜNG</Text>
                  </View>

                  {/* Điểm đón */}
                  <View style={styles.reqInputRow}>
                    <View style={styles.reqBadgeRow}>
                      <Ionicons name="location" size={16} color={COLORS.primary} />
                      <Text style={styles.reqBadgeLabel}>Điểm đón:</Text>
                    </View>
                    <View style={[styles.filterRow, { marginBottom: 8 }]}>
                      <View style={styles.filterCol}>
                        <DropdownSelect
                          label="Chọn Tỉnh/Thành đón"
                          placeholder="Tỉnh/Thành"
                          value={startProvinceId}
                          options={provinces}
                          onSelect={setStartProvinceId}
                          onOpen={() => setReqDropdownField('startProvince')}
                        />
                      </View>
                      <View style={styles.filterCol}>
                        {loadingStartWards
                          ? <ActivityIndicator size="small" color={COLORS.primary} style={{ height: 44, alignSelf: 'center' }} />
                          : <DropdownSelect
                            label="Chọn Phường/Xã đón"
                            placeholder="Phường/Xã"
                            value={startWardId}
                            options={startWards}
                            onSelect={setStartWardId}
                            onOpen={() => openReqWardPicker('startWard')}
                          />}
                      </View>
                    </View>
                    <TextInput
                      style={styles.reqTextInput}
                      value={requestStartAddress}
                      onChangeText={setRequestStartAddress}
                      placeholder="Số nhà, tên ngõ/đường đón (bắt buộc)..."
                      placeholderTextColor={COLORS.textMuted}
                    />
                  </View>

                  {/* Điểm đến */}
                  <View style={[styles.reqInputRow, { marginTop: 12 }]}>
                    <View style={styles.reqBadgeRow}>
                      <Ionicons name="flag" size={16} color="#F59E0B" />
                      <Text style={styles.reqBadgeLabel}>Điểm đến:</Text>
                    </View>
                    <View style={[styles.filterRow, { marginBottom: 8 }]}>
                      <View style={styles.filterCol}>
                        <DropdownSelect
                          label="Chọn Tỉnh/Thành đến"
                          placeholder="Tỉnh/Thành"
                          value={endProvinceId}
                          options={provinces}
                          onSelect={setEndProvinceId}
                          onOpen={() => setReqDropdownField('endProvince')}
                        />
                      </View>
                      <View style={styles.filterCol}>
                        {loadingEndWards
                          ? <ActivityIndicator size="small" color={COLORS.primary} style={{ height: 44, alignSelf: 'center' }} />
                          : <DropdownSelect
                            label="Chọn Phường/Xã đến"
                            placeholder="Phường/Xã"
                            value={endWardId}
                            options={endWards}
                            onSelect={setEndWardId}
                            onOpen={() => openReqWardPicker('endWard')}
                          />}
                      </View>
                    </View>
                    <TextInput
                      style={styles.reqTextInput}
                      value={requestEndAddress}
                      onChangeText={setRequestEndAddress}
                      placeholder="Số nhà, tên ngõ/đường đến (bắt buộc)..."
                      placeholderTextColor={COLORS.textMuted}
                    />
                  </View>
                </View>

                {/* Thời gian khởi hành (Chọn riêng cả Ngày và Giờ) */}
                <View style={styles.reqSectionBox}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <Text style={styles.reqSectionTitle}>THỜI GIAN KHỞI HÀNH</Text>
                    <Text style={{ fontSize: 11, color: COLORS.primary, fontWeight: '700' }}>
                      {requestDepartureDate.toLocaleDateString('vi-VN')} • {requestDepartureDate.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                  </View>

                  <View style={styles.reqDateTimeRow}>
                    {/* Nút Chọn Ngày */}
                    <TouchableOpacity
                      style={styles.reqDateTimeCard}
                      onPress={() => {
                        setShowRequestDatePicker(true);
                        setShowRequestTimePicker(false);
                      }}
                      activeOpacity={0.8}
                    >
                      <View style={styles.reqDateTimeIconCircle}>
                        <Ionicons name="calendar" size={18} color={COLORS.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.reqDateTimeLabel}>NGÀY ĐI</Text>
                        <Text style={styles.reqDateTimeValue}>
                          {requestDepartureDate.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                        </Text>
                      </View>
                      <Ionicons name="chevron-down" size={14} color={COLORS.textMuted} />
                    </TouchableOpacity>

                    {/* Nút Chọn Giờ */}
                    <TouchableOpacity
                      style={styles.reqDateTimeCard}
                      onPress={() => {
                        setShowRequestTimePicker(true);
                        setShowRequestDatePicker(false);
                      }}
                      activeOpacity={0.8}
                    >
                      <View style={[styles.reqDateTimeIconCircle, { backgroundColor: '#FEF3C7' }]}>
                        <Ionicons name="time" size={18} color="#D97706" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.reqDateTimeLabel}>GIỜ XUẤT PHÁT</Text>
                        <Text style={styles.reqDateTimeValue}>
                          {requestDepartureDate.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                        </Text>
                      </View>
                      <Ionicons name="chevron-down" size={14} color={COLORS.textMuted} />
                    </TouchableOpacity>
                  </View>

                  {/* Các mốc giờ gợi ý nhanh */}
                  <View style={styles.reqTimePresetsRow}>
                    <Text style={styles.reqPresetLabel}>Giờ phổ biến:</Text>
                    {[
                      { label: '07:00', h: 7, m: 0 },
                      { label: '09:00', h: 9, m: 0 },
                      { label: '11:30', h: 11, m: 30 },
                      { label: '14:00', h: 14, m: 0 },
                      { label: '17:30', h: 17, m: 30 },
                      { label: '20:00', h: 20, m: 0 },
                    ].map((slot, idx) => {
                      const isMatch = requestDepartureDate.getHours() === slot.h && requestDepartureDate.getMinutes() === slot.m;
                      return (
                        <TouchableOpacity
                          key={idx}
                          style={[styles.reqPresetChip, isMatch && styles.reqPresetChipActive]}
                          onPress={() => {
                            const d = new Date(requestDepartureDate);
                            d.setHours(slot.h, slot.m, 0, 0);
                            setRequestDepartureDate(d);
                          }}
                        >
                          <Text style={[styles.reqPresetChipText, isMatch && styles.reqPresetChipTextActive]}>
                            {slot.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Số lượng ghế */}
                <View style={[styles.reqSectionBox, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
                  <View>
                    <Text style={styles.reqSectionTitle}>SỐ GHẾ CẦN TÌM</Text>
                    <Text style={{ fontSize: 12, color: COLORS.textMuted }}>Số chỗ cần giữ trên xe</Text>
                  </View>
                  <View style={styles.counterBox}>
                    <TouchableOpacity onPress={() => setRequestSeatCount(Math.max(1, requestSeatCount - 1))} style={styles.counterBtn}>
                      <Text style={styles.counterText}>-</Text>
                    </TouchableOpacity>
                    <Text style={styles.counterValue}>{requestSeatCount}</Text>
                    <TouchableOpacity onPress={() => setRequestSeatCount(Math.min(10, requestSeatCount + 1))} style={styles.counterBtn}>
                      <Text style={styles.counterText}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Thông tin người đi */}
                <View style={styles.reqSectionBox}>
                  <Text style={styles.reqSectionTitle}>THÔNG TIN NGƯỜI ĐI</Text>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <TextInput
                      style={[styles.reqNoteInput, { flex: 1, minHeight: 44, paddingVertical: 8 }]}
                      placeholder="Tên người đi"
                      placeholderTextColor={COLORS.textMuted}
                      value={requestPassengerName}
                      onChangeText={setRequestPassengerName}
                    />
                    <TextInput
                      style={[styles.reqNoteInput, { flex: 1, minHeight: 44, paddingVertical: 8 }]}
                      placeholder="Số điện thoại"
                      placeholderTextColor={COLORS.textMuted}
                      value={requestPassengerPhone}
                      onChangeText={setRequestPassengerPhone}
                      keyboardType="phone-pad"
                    />
                  </View>
                </View>

                {/* Ghi chú cho tài xế */}
                <View style={styles.reqSectionBox}>
                  <Text style={styles.reqSectionTitle}>GHI CHÚ GỬI TÀI XẾ (TÙY CHỌN)</Text>
                  <TextInput
                    style={styles.reqNoteInput}
                    placeholder="VD: Cần xe đón đúng giờ, có 1 vali lớn, xe không mùi..."
                    placeholderTextColor={COLORS.textMuted}
                    value={requestNote}
                    onChangeText={setRequestNote}
                    multiline
                    numberOfLines={2}
                    maxLength={150}
                  />
                </View>
              </ScrollView>

              {/* Action buttons */}
              <View style={styles.reqModalActions}>
                <TouchableOpacity style={styles.cancelBtn} onPress={closeRequestModal} disabled={isCreatingRequest}>
                  <Text style={styles.cancelText}>HỦY</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.confirmBtn} onPress={handleCreateTripRequest} disabled={isCreatingRequest}>
                  {isCreatingRequest ? (
                    <ActivityIndicator color={COLORS.surface} />
                  ) : (
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name="radio-outline" size={18} color={COLORS.surface} style={{ marginRight: 6 }} />
                      <Text style={styles.confirmText}>PHÁT SÓNG TÌM XE</Text>
                    </View>
                  )}
                </TouchableOpacity>
              </View>

              <CustomCalendar
                visible={showRequestDatePicker}
                selectedDate={requestDepartureDate}
                onSelect={(d) => {
                  if (d) {
                    const newD = new Date(d);
                    newD.setHours(requestDepartureDate.getHours(), requestDepartureDate.getMinutes(), 0, 0);
                    setRequestDepartureDate(newD);
                  }
                  setShowRequestDatePicker(false);
                }}
                onClose={() => setShowRequestDatePicker(false)}
              />

              {/* Android TimePicker */}
              {showRequestTimePicker && Platform.OS === 'android' && (
                <DateTimePicker
                  value={requestDepartureDate}
                  mode="time"
                  is24Hour={true}
                  display="clock"
                  onChange={(event, selectedTime) => {
                    setShowRequestTimePicker(false);
                    if (event.type === 'dismissed' || !selectedTime) return;
                    const d = new Date(requestDepartureDate);
                    d.setHours(selectedTime.getHours(), selectedTime.getMinutes(), 0, 0);
                    setRequestDepartureDate(d);
                  }}
                />
              )}

              {/* iOS TimePicker Modal */}
              {Platform.OS === 'ios' && (
                <Modal
                  visible={showRequestTimePicker}
                  transparent
                  animationType="fade"
                  onRequestClose={() => setShowRequestTimePicker(false)}
                >
                  <TouchableOpacity
                    style={styles.calOverlay}
                    activeOpacity={1}
                    onPress={() => setShowRequestTimePicker(false)}
                  />
                  <View style={styles.timeSheet}>
                    <View style={styles.timeSheetHeader}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Ionicons name="time" size={20} color={COLORS.primary} />
                        <Text style={styles.timeSheetTitle}>Chọn giờ xuất phát</Text>
                      </View>
                      <TouchableOpacity onPress={() => setShowRequestTimePicker(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                        <Ionicons name="close-circle" size={24} color={COLORS.textMuted} />
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.timeSheetSub}>
                      Đang chọn:{' '}
                      <Text style={{ fontWeight: 'bold', color: COLORS.primary, fontSize: 16 }}>
                        {requestDepartureDate.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                      </Text>
                      {' • '}
                      {requestDepartureDate.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}
                    </Text>
                    <View style={{ alignItems: 'center', marginVertical: 8 }}>
                      <DateTimePicker
                        value={requestDepartureDate}
                        mode="time"
                        is24Hour={true}
                        display="spinner"
                        themeVariant="light"
                        textColor="#0F172A"
                        locale="vi-VN"
                        style={{ width: '100%', height: 160 }}
                        onChange={(event, selectedTime) => {
                          if (selectedTime) {
                            const d = new Date(requestDepartureDate);
                            d.setHours(selectedTime.getHours(), selectedTime.getMinutes(), 0, 0);
                            setRequestDepartureDate(d);
                          }
                        }}
                      />
                    </View>
                    <TouchableOpacity
                      style={styles.timeSheetDoneBtn}
                      onPress={() => setShowRequestTimePicker(false)}
                    >
                      <Text style={styles.timeSheetDoneText}>Xác nhận giờ này</Text>
                    </TouchableOpacity>
                  </View>
                </Modal>
              )}
            </View>
            {reqDropdownConfig && (
              <View style={styles.ddInlineOverlay}>
                <TouchableOpacity
                  style={styles.ddOverlay}
                  activeOpacity={1}
                  onPress={() => setReqDropdownField(null)}
                />
                <DropdownSheet
                  label={reqDropdownConfig.label}
                  value={reqDropdownConfig.value}
                  options={reqDropdownConfig.options}
                  onSelect={reqDropdownConfig.onSelect}
                  onClose={() => setReqDropdownField(null)}
                  allowAll={reqDropdownConfig.allowAll}
                />
              </View>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <RadarSuccessModal
        visible={isRadarVisible}
        onClose={() => setIsRadarVisible(false)}
        onNavigateRequests={() => {
          setIsRadarVisible(false);
          navigation.navigate('MyTrips', { initialTab: 'REQUESTS' });
        }}
      />

    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 16, backgroundColor: COLORS.surface, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 4, zIndex: 10 },
  headerSub: { color: COLORS.primary, fontSize: SIZES.small, fontWeight: 'bold', letterSpacing: 1, marginBottom: 2 },
  headerTitle: { fontSize: 22, fontWeight: '800', color: COLORS.text },

  // Filter Card
  filterCard: { backgroundColor: COLORS.surface, marginHorizontal: 16, marginTop: 16, marginBottom: 12, borderRadius: 16, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 6, borderWidth: 1, borderColor: COLORS.border },
  filterCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, paddingBottom: 10 },
  brandText: { color: COLORS.green, fontSize: 11, fontWeight: 'bold', letterSpacing: 1, marginBottom: 4 },
  cardTitle: { color: COLORS.text, fontSize: 17, fontWeight: 'bold' },
  toggleBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(14, 165, 233, 0.1)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, gap: 4 },
  toggleBtnText: { color: COLORS.primary, fontSize: 11, fontWeight: 'bold' },
  filterBody: { borderTopWidth: 1, borderTopColor: '#F8FAFC', paddingTop: 16 },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  filterCol: { flex: 1 },
  filterLabel: { color: COLORS.textMuted, fontSize: 10, fontWeight: 'bold', letterSpacing: 0.5, marginBottom: 5 },

  // Custom Dropdown Button
  dropdownBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: COLORS.background, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 10, paddingVertical: 11 },
  dropdownBtnDisabled: { opacity: 0.4 },
  dropdownValue: { color: COLORS.text, fontSize: 13, flex: 1, marginRight: 4 },
  dropdownPlaceholder: { color: COLORS.textMuted, fontSize: 12, flex: 1, marginRight: 4 },

  // Dropdown Modal
  ddModalContainer: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  ddInlineOverlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 50, elevation: 20 },
  ddOverlay: { ...StyleSheet.absoluteFillObject },
  ddSheet: { backgroundColor: COLORS.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, maxHeight: '80%' },
  ddHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  ddTitle: { color: COLORS.text, fontSize: SIZES.medium, fontWeight: 'bold' },
  ddSearchBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.background, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 8 },
  ddSearchInput: { flex: 1, color: COLORS.text, fontSize: SIZES.font },
  ddItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  ddItemText: { color: COLORS.text, fontSize: SIZES.font, flex: 1 },
  ddEmpty: { color: COLORS.textMuted, textAlign: 'center', paddingVertical: 20 },

  // Date Box
  dateBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.background, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 10, paddingVertical: 11 },
  dateInput: { flex: 1, color: COLORS.text, fontSize: 13 },
  dateValue: { flex: 1, color: COLORS.text, fontSize: 13 },
  datePlaceholder: { flex: 1, color: COLORS.textMuted, fontSize: 13 },

  // Search Button
  searchBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 14, marginTop: 4, shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 5 },
  searchBtnText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: SIZES.font },

  // Trip List
  listContainer: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16 },
  emptyText: { color: COLORS.textMuted, textAlign: 'center', marginTop: 40, fontSize: SIZES.font },

  // ===== TRIP CARD - Super App Style =====
  tripCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    marginBottom: 14,
    borderWidth: 1, borderColor: '#F1F5F9',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 10, elevation: 4,
  },

  // Header
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderBottomWidth: 1, borderBottomColor: '#F8FAFC' },
  driverRow: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  avatarWrap: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(14, 165, 233, 0.1)', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  avatarText: { color: COLORS.primary, fontWeight: '900', fontSize: 16 },
  driverInfo: { flex: 1 },
  driverName: { color: COLORS.text, fontWeight: 'bold', fontSize: 14, marginBottom: 2 },
  vehicleInfo: { color: COLORS.textMuted, fontSize: 12, fontWeight: '500' },
  bookBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16 },
  bookBtnText: { color: '#FFF', fontWeight: 'bold', fontSize: 12 },

  // Body
  cardBody: { padding: 14, position: 'relative' },
  departureDateBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(14, 165, 233, 0.08)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    marginBottom: 10,
    alignSelf: 'flex-start',
  },
  departureDateBannerText: {
    color: COLORS.text,
    fontSize: 12,
  },
  routeRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
  timeBox: { width: 44, paddingTop: 2 },
  timeText: { color: COLORS.text, fontSize: 13, fontWeight: '800' },

  iconBox: { width: 24, alignItems: 'center', zIndex: 2 },
  routeLine: { width: 2, height: 26, backgroundColor: '#E2E8F0', borderStyle: 'dashed', position: 'absolute', top: 20 },

  addressBox: { flex: 1, paddingLeft: 8 },
  addressText: { color: COLORS.text, fontWeight: '700', fontSize: 14 },
  subAddressText: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },

  // Footer
  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, backgroundColor: '#F8FAFC', borderBottomLeftRadius: 16, borderBottomRightRadius: 16, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  priceWrap: { flexDirection: 'column' },
  priceLabel: { color: '#94A3B8', fontSize: 10, fontWeight: 'bold', letterSpacing: 0.5, marginBottom: 2 },
  priceAmount: { color: COLORS.primary, fontWeight: '900', fontSize: 18 },
  priceUnit: { color: COLORS.textMuted, fontWeight: '600', fontSize: 12 },
  seatPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  seatPillText: { fontSize: 12, fontWeight: 'bold' },

  // Booking Modal
  modalOverlay: { flex: 1, backgroundColor: COLORS.background },
  modalContent: { flex: 1, backgroundColor: COLORS.surface, padding: 20 },
  modalHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 22, fontWeight: '900', color: COLORS.text },
  modalCloseIcon: { padding: 4 },
  modalSub: { color: COLORS.textMuted, fontSize: SIZES.font, marginBottom: 20 },
  modalTripCodeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(14, 165, 233, 0.1)',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    marginTop: 3,
    gap: 4,
  },
  modalTripCodeText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 0.5,
  },
  modalTimeHeroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 4,
  },
  modalTimeIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalTimeHeroSub: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  modalTimeHeroMain: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  modalTimeHeroEta: {
    fontSize: 11,
    color: COLORS.primary,
    marginTop: 2,
  },
  modalSeatBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  modalSeatBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.green,
  },
  modalDriverCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
  },
  modalDriverAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(14, 165, 233, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalDriverAvatarText: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.primary,
  },
  modalDriverName: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
    flex: 1,
  },
  modalPhoneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 3,
  },
  modalPhoneText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0284c7',
  },
  modalDriverRating: {
    fontSize: 12,
    fontWeight: '700',
    color: '#D97706',
  },
  modalVehicleText: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  modalPlateBadge: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  modalPlateText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  modalRouteCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
  },
  modalRoutePoint: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  modalRouteDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 4,
  },
  modalRouteLine: {
    width: 2,
    height: 14,
    backgroundColor: '#CBD5E1',
    marginLeft: 4,
    marginVertical: 2,
  },
  modalRouteLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
  },
  modalRouteAddress: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
    marginTop: 1,
  },
  modalPricePerSeatRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  modalPricePerSeatLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  modalPricePerSeatVal: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.primary,
  },
  modalRoute: { backgroundColor: COLORS.background, padding: 16, borderRadius: 12, marginBottom: 20 },
  addressSection: { marginBottom: 16, backgroundColor: COLORS.background, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border },
  addressSectionTitle: { color: COLORS.primary, fontSize: 13, fontWeight: 'bold', marginBottom: 8, textTransform: 'uppercase' },
  addressInput: { backgroundColor: COLORS.surface, borderRadius: 8, paddingHorizontal: 12, height: 44, color: COLORS.text, fontSize: 14, borderWidth: 1, borderColor: COLORS.border },
  mapBtn: { width: 44, height: 44, borderRadius: 8, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, justifyContent: 'center', alignItems: 'center' },
  selectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  selectionLabel: { color: COLORS.text, fontSize: SIZES.medium, fontWeight: '500' },
  counterBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.background, borderRadius: 8 },
  counterBtn: { paddingHorizontal: 16, paddingVertical: 8 },
  counterText: { color: COLORS.primary, fontSize: SIZES.large, fontWeight: 'bold' },
  counterValue: { color: COLORS.text, fontSize: SIZES.medium, fontWeight: 'bold', marginHorizontal: 8 },
  // Payment Radio Cards
  paymentRadioCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  paymentRadioCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: '#F0F9FF',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  paymentRadioCardDisabled: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    opacity: 0.65,
  },
  paymentRadioIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  paymentRadioContent: {
    flex: 1,
  },
  paymentRadioTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 2,
  },
  paymentRadioSub: {
    fontSize: 11,
    color: COLORS.textMuted,
    lineHeight: 15,
  },
  escrowBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
  },
  escrowBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#15803D',
  },
  paymentBadgesRow: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 4,
  },
  cardBrandBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  cardBrandText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#475569',
  },
  paymentRadioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  paymentRadioCircleActive: {
    borderColor: COLORS.primary,
  },
  paymentRadioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.primary,
  },
  payBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: COLORS.primary, backgroundColor: COLORS.surface },
  payBtnActive: { backgroundColor: COLORS.primary },
  payBtnText: { color: COLORS.primary, fontWeight: 'bold', fontSize: 13 },
  modalPriceBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'rgba(14, 165, 233, 0.08)', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, marginTop: 12 },
  modalPriceLabel: { color: COLORS.textMuted, fontSize: 12, fontWeight: 'bold' },
  modalPrice: { color: COLORS.primary, fontSize: 20, fontWeight: '900' },

  passengerBox: { marginTop: 12 },
  passengerInput: { backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 10, color: COLORS.text, fontSize: 13 },

  noteBox: { marginTop: 12 },
  noteLabel: { color: COLORS.textMuted, fontSize: SIZES.small, fontWeight: '600', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  noteInput: { backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 12, color: COLORS.text, fontSize: SIZES.font, minHeight: 80, lineHeight: 20 },
  noteCount: { color: COLORS.textMuted, fontSize: 11, textAlign: 'right', marginTop: 4 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cancelBtn: { flex: 1, paddingVertical: 11, borderRadius: 10, backgroundColor: COLORS.border, alignItems: 'center' },
  cancelText: { color: COLORS.text, fontWeight: '600', fontSize: SIZES.font },
  confirmBtn: { flex: 1, paddingVertical: 11, borderRadius: 10, backgroundColor: COLORS.primary, alignItems: 'center' },
  confirmText: { color: COLORS.background, fontWeight: 'bold', fontSize: SIZES.font },

  // Custom Calendar
  calOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  calSheet: { backgroundColor: COLORS.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 30 },
  calHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  calNavBtn: { padding: 8 },
  calMonthTitle: { color: COLORS.text, fontSize: SIZES.medium, fontWeight: 'bold' },
  calWeekRow: { flexDirection: 'row', marginBottom: 8 },
  calWeekDay: { flex: 1, textAlign: 'center', color: COLORS.textMuted, fontSize: 12, fontWeight: 'bold' },
  calRow: { flexDirection: 'row', marginBottom: 4 },
  calCell: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 40, borderRadius: 20 },
  calCellSelected: { backgroundColor: COLORS.primary },
  calCellInRange: { backgroundColor: 'rgba(14, 165, 233, 0.15)', borderRadius: 0 },
  calCellToday: { borderWidth: 1.5, borderColor: COLORS.primary },
  calDayText: { color: COLORS.text, fontSize: 14 },
  calDayTextSelected: { color: COLORS.background, fontWeight: 'bold' },
  calDayTextInRange: { color: COLORS.primary, fontWeight: 'bold' },
  calDayTextPast: { color: COLORS.border },
  calDayTextToday: { color: COLORS.primary, fontWeight: 'bold' },
  calFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: COLORS.border },
  calClearBtn: { color: COLORS.textMuted, fontSize: SIZES.medium, fontWeight: 'bold', padding: 8 },
  calTodayBtn: { color: COLORS.primary, fontSize: SIZES.medium, fontWeight: 'bold', padding: 8 },

  // Success Modal
  successOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  successCard: { backgroundColor: COLORS.surface, width: '100%', borderRadius: 24, padding: 32, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.15, shadowRadius: 20, elevation: 10 },
  successIcon: { marginBottom: 16 },
  successTitle: { fontSize: 24, fontWeight: '900', color: COLORS.text, marginBottom: 8, textAlign: 'center' },
  successSub: { fontSize: 14, color: COLORS.textMuted, marginBottom: 24, textAlign: 'center' },
  successCode: { fontWeight: 'bold', color: COLORS.text },
  payLaterBtn: { paddingVertical: 12, width: '100%', alignItems: 'center' },
  payLaterBtnText: { color: COLORS.textMuted, fontWeight: '600', fontSize: 14 },
  doneBtn: { backgroundColor: COLORS.green, paddingVertical: 14, borderRadius: 16, width: '100%', alignItems: 'center', shadowColor: COLORS.green, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
  doneBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },

  stripeBox: { backgroundColor: 'rgba(14, 165, 233, 0.05)', padding: 20, borderRadius: 16, width: '100%', alignItems: 'center', borderWidth: 1, borderColor: 'rgba(14, 165, 233, 0.2)' },
  stripeDesc: { color: COLORS.text, fontSize: 13, textAlign: 'center', marginBottom: 16, lineHeight: 20, fontWeight: '500' },
  stripeBtn: { backgroundColor: COLORS.primary, paddingVertical: 14, paddingHorizontal: 20, borderRadius: 14, width: '100%', alignItems: 'center', shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
  stripeBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },

  // Pagination
  paginationRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 20,
    gap: 16,
    marginTop: 8,
    marginBottom: 24,
  },
  pageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
    gap: 4,
  },
  pageBtnDisabled: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
    opacity: 0.6,
    elevation: 0,
  },
  pageBtnText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: 'bold',
  },
  pageBtnTextDisabled: {
    color: COLORS.textMuted,
  },
  pageInfoText: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '600',
  },

  // Marketplace Request Modal
  reqModalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.6)', justifyContent: 'flex-end' },
  reqModalSheet: { backgroundColor: COLORS.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '88%' },
  reqModalHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  reqModalIconCircle: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(14, 165, 233, 0.1)', justifyContent: 'center', alignItems: 'center' },
  reqModalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  reqModalSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },

  reqRouteCard: { backgroundColor: '#F8FAFC', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#E2E8F0', marginBottom: 14 },
  reqRouteHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  reqRouteHeaderText: { fontSize: 11, fontWeight: 'bold', color: COLORS.primary, letterSpacing: 0.5 },
  reqInputRow: { width: '100%' },
  reqBadgeRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6, gap: 6 },
  reqBadgeLabel: { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
  reqPill: { backgroundColor: '#E0F2FE', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  reqPillText: { fontSize: 12, fontWeight: 'bold', color: '#0369A1' },
  reqTextInput: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13, color: COLORS.text },

  reqSectionBox: { backgroundColor: '#F8FAFC', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#E2E8F0', marginBottom: 14 },
  reqSectionTitle: { fontSize: 11, fontWeight: 'bold', color: COLORS.textMuted, letterSpacing: 0.5, marginBottom: 8 },
  reqSectionSub: { fontSize: 12, color: COLORS.textMuted, marginBottom: 8 },
  reqDateTimeRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  reqDateTimeCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  reqDateTimeIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(14, 165, 233, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  reqDateTimeLabel: { fontSize: 10, fontWeight: '800', color: COLORS.textMuted, letterSpacing: 0.5, marginBottom: 2 },
  reqDateTimeValue: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  reqTimePresetsRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  reqPresetLabel: { fontSize: 11, color: COLORS.textMuted, fontWeight: '600', marginRight: 2 },
  reqPresetChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1' },
  reqPresetChipActive: { backgroundColor: 'rgba(14, 165, 233, 0.1)', borderColor: COLORS.primary },
  reqPresetChipText: { fontSize: 11, color: COLORS.textMuted, fontWeight: '600' },
  reqPresetChipTextActive: { color: COLORS.primary, fontWeight: '800' },

  timeSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 36,
  },
  timeSheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  timeSheetTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  timeSheetSub: { fontSize: 13, color: COLORS.textMuted, textAlign: 'center', marginBottom: 4 },
  timeSheetDoneBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  timeSheetDoneText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },

  reqTimeDisplayBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surface, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, justifyContent: 'space-between' },
  reqTimeDisplayText: { flex: 1, fontSize: 13, fontWeight: 'bold', color: COLORS.text },
  reqChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  reqChip: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16 },
  reqChipText: { fontSize: 11, fontWeight: '600', color: COLORS.text },
  reqNoteInput: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, padding: 10, fontSize: 13, color: COLORS.text, minHeight: 60, textAlignVertical: 'top' },
  reqModalActions: { flexDirection: 'row', gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
});

