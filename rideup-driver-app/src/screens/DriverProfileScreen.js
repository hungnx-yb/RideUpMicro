import React, { useState, useEffect } from 'react';
import NoelInnerBackground from '../components/NoelInnerBackground';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Alert,
  Image,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Linking,
  RefreshControl
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import DateTimePicker from '@react-native-community/datetimepicker';
import { apiService } from '../services/apiService';
import { notificationSocket } from '../services/notificationSocket';
import { BASE_URL } from '../config/api';
import FaceVerificationModal from '../components/FaceVerificationModal';
import { resolveImageUrl } from '../utils/imageUrl';
import CommissionSimulatorModal from '../components/CommissionSimulatorModal';
import DocumentScannerModal from '../components/DocumentScannerModal';
import DriverTermsModal from '../components/DriverTermsModal';
import { VEHICLE_TYPE_OPTIONS, getVehicleTypeLabel } from '../constants/vehicleTypes';
import { THEME_COLORS, registerThemeRefresh } from '../config/seasonalTheme';
import { AppSettingsModal } from '../components/LoginSettingsButton';

const SUPABASE_PUBLIC_URL = 'https://tgbtragwxkulpittcjzw.supabase.co/storage/v1/object/public/Ride_Up_Micro/';
const toStorageUri = (path) => (path ? (path.startsWith('http') ? path : `${SUPABASE_PUBLIC_URL}${path}`) : null);

const buildColors = () => ({
  background: THEME_COLORS.background, surface: THEME_COLORS.surface, primary: THEME_COLORS.primary,
  text: '#0F172A', textMuted: '#64748B', error: '#ef4444',
  border: '#E2E8F0', success: '#10b981', warning: '#f59e0b'
});
const COLORS = buildColors();

// Helpers chuyển đổi định dạng ngày giữa UI (DD/MM/YYYY) và Backend API (YYYY-MM-DD)
const formatDateToDisplay = (dateStr) => {
  if (!dateStr) return '';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) return dateStr;
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    const [y, m, d] = parts;
    return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
  }
  return dateStr;
};

// Hiển thị ngày (hoặc ngày giờ) của giấy tờ theo dd/MM/yyyy
const formatDocDate = (value, withTime = false) => {
  if (!value) return 'Chưa cập nhật';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const pad = (n) => String(n).padStart(2, '0');
  const date = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  return withTime ? `${pad(d.getHours())}:${pad(d.getMinutes())} ${date}` : date;
};

const formatDateToIso = (dateStr) => {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parts = trimmed.split('/');
  if (parts.length === 3) {
    const [d, m, y] = parts;
    if (d && m && y && d.length <= 2 && m.length <= 2 && y.length === 4) {
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }
  return null;
};

const parseDateForPicker = (str) => {
  if (!str) return new Date(2000, 0, 1);
  if (str.includes('/')) {
    const [d, m, y] = str.split('/').map(Number);
    if (d && m && y) return new Date(y, m - 1, d);
  }
  if (str.includes('-')) {
    const [y, m, d] = str.split('-').map(Number);
    if (d && m && y) return new Date(y, m - 1, d);
  }
  return new Date(2000, 0, 1);
};

const MetricBox = ({ icon, value, label, color }) => (
  <View style={styles.metricBox}>
    <View style={[styles.metricIcon, { backgroundColor: `${color}15` }]}>
      <Ionicons name={icon} size={20} color={color} />
    </View>
    <Text style={styles.metricValue}>{value}</Text>
    <Text style={styles.metricLabel}>{label}</Text>
  </View>
);

const MenuItem = ({ icon, title, subtitle, onPress, color = COLORS.text, isDestructive = false }) => (
  <TouchableOpacity style={styles.menuItem} onPress={onPress} disabled={!onPress} activeOpacity={0.7}>
    <View style={[styles.menuIconBox, isDestructive && { backgroundColor: 'rgba(239, 68, 68, 0.1)' }]}>
      <Ionicons name={icon} size={22} color={isDestructive ? COLORS.error : COLORS.primary} />
    </View>
    <View style={styles.menuContent}>
      <Text style={[styles.menuTitle, { color }]}>{title}</Text>
      {subtitle && <Text style={styles.menuSubtitle}>{subtitle}</Text>}
    </View>
    {onPress ? <Ionicons name="chevron-forward" size={20} color={COLORS.textMuted} /> : null}
  </TouchableOpacity>
);

export default function DriverProfileScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isEditModalVisible, setIsEditModalVisible] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [datePickerDate, setDatePickerDate] = useState(new Date(2000, 0, 1));
  const [isVehicleModalVisible, setIsVehicleModalVisible] = useState(false);
  const [isDriverModalVisible, setIsDriverModalVisible] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  // Kéo từ trên xuống để tải lại màn Phương tiện của tôi / Thông tin cá nhân
  const [isVehicleRefreshing, setIsVehicleRefreshing] = useState(false);
  const [isDriverRefreshing, setIsDriverRefreshing] = useState(false);

  const refreshVehicle = async () => {
    setIsVehicleRefreshing(true);
    try {
      const res = await apiService.getMyVehicle();
      if (res?.data?.result) setVehicle(res.data.result);
    } catch (e) {
      Alert.alert('Thông báo', 'Không thể tải lại thông tin phương tiện lúc này.');
    } finally {
      setIsVehicleRefreshing(false);
    }
  };

  const refreshDriver = async () => {
    setIsDriverRefreshing(true);
    try {
      const res = await apiService.getMyDriverProfile();
      if (res?.data?.result) setDriver(res.data.result);
    } catch (e) {
      Alert.alert('Thông báo', 'Không thể tải lại hồ sơ lúc này.');
    } finally {
      setIsDriverRefreshing(false);
    }
  };
  const [isFaceModalVisible, setIsFaceModalVisible] = useState(false);
  const [faceModalMode, setFaceModalMode] = useState('enroll');

  const [user, setUser] = useState({
    username: '', email: '', fullName: '',
    phoneNumber: '', dateOfBirth: '', gender: '', avatarUrl: ''
  });

  const [driver, setDriver] = useState(null);
  // Đã tải xong hồ sơ tài xế lần đầu chưa: chưa xong thì không kết luận trạng thái KYC (tránh nháy "Chưa đăng ký")
  const [isDriverLoaded, setIsDriverLoaded] = useState(false);
  const [vehicle, setVehicle] = useState(null);
  // Cập nhật hồ sơ tài xế: chỉ SĐT, email
  const [isContactEditing, setIsContactEditing] = useState(false);
  const [contactSaving, setContactSaving] = useState(false);
  const [contactForm, setContactForm] = useState({ phoneNumber: '', email: '' });
  const [avatarError, setAvatarError] = useState(false);
  const [profileMetrics, setProfileMetrics] = useState({
    reviewCount: 0,
    rating: 5.0,
    reputationScore: 80,
  });

  const [editForm, setEditForm] = useState({
    fullName: '', phoneNumber: '', dateOfBirth: '', gender: ''
  });

  const [isEditVehicleModalVisible, setIsEditVehicleModalVisible] = useState(false);
  const [vehicleSaving, setVehicleSaving] = useState(false);
  // Ảnh mới (uri) — null nghĩa là giữ ảnh hiện tại
  const EMPTY_VEHICLE_IMAGES = {
    vehicleImage: null,
    registrationImage: null,
    registrationImageBack: null,
    inspectionImage: null,
    insuranceImage: null,
  };
  const [vehicleEditForm, setVehicleEditForm] = useState({
    plateNumber: '',
    vehicleBrand: '',
    vehicleModel: '',
    vehicleColor: '',
    seatCapacity: '4',
    vehicleType: 'CAR_4_SEAT',
    ...EMPTY_VEHICLE_IMAGES,
  });
  const [showEditVehicleTypePicker, setShowEditVehicleTypePicker] = useState(false);
  // Xem lại 3 điều khoản đã đồng ý lúc đăng ký (chỉ đọc)
  const [isTermsListVisible, setIsTermsListVisible] = useState(false);
  const [termsPart, setTermsPart] = useState(null); // 'terms' | 'privacy' | 'data' | null
  const [vehicleScanner, setVehicleScanner] = useState({ visible: false, field: null, title: '', instruction: '' });

  const openVehicleDocScanner = (field, title, instruction) => {
    setVehicleScanner({ visible: true, field, title, instruction });
  };

  // Ô ảnh giấy tờ: ảnh mới chụp > ảnh hiện tại trên server > placeholder
  const renderVehicleDocBox = ({ field, icon, placeholder, onPress, height = 105 }) => {
    const newUri = vehicleEditForm[field];
    const currentUri = toStorageUri(vehicle?.[field]);
    const uri = newUri || currentUri;
    return (
      <TouchableOpacity
        key={field}
        style={{
          flex: 1,
          height,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: newUri ? COLORS.success : COLORS.border,
          borderStyle: uri ? 'solid' : 'dashed',
          backgroundColor: COLORS.surface,
          justifyContent: 'center',
          alignItems: 'center',
          overflow: 'hidden',
        }}
        onPress={onPress}
      >
        {uri ? (
          <View style={{ width: '100%', height: '100%' }}>
            <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
            {newUri && (
              <View style={{ position: 'absolute', top: 6, right: 6, backgroundColor: '#FFF', borderRadius: 12 }}>
                <Ionicons name="checkmark-circle" size={20} color={COLORS.success} />
              </View>
            )}
          </View>
        ) : (
          <View style={{ alignItems: 'center', padding: 6 }}>
            <Ionicons name={icon} size={26} color={COLORS.primary} />
            <Text style={{ marginTop: 4, color: COLORS.textMuted, fontSize: 12, textAlign: 'center' }}>{placeholder}</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const openEditVehicleModal = () => {
    if (!vehicle) return;
    const matchedType = VEHICLE_TYPE_OPTIONS.find(v => v.value === vehicle.vehicleType);
    setVehicleEditForm({
      plateNumber: vehicle.plateNumber || '',
      vehicleBrand: vehicle.vehicleBrand || '',
      vehicleModel: vehicle.vehicleModel || '',
      vehicleColor: vehicle.vehicleColor || '',
      vehicleType: matchedType ? matchedType.value : 'CAR_4_SEAT',
      seatCapacity: vehicle.seatCapacity ? String(vehicle.seatCapacity) : (matchedType?.seats || '4'),
      ...EMPTY_VEHICLE_IMAGES,
    });
    // Đóng Modal Thông Tin Xe trước để Form Chỉnh Sửa hiển thị ngay lập tức (không bị đè layer)
    setIsVehicleModalVisible(false);
    setTimeout(() => {
      setIsEditVehicleModalVisible(true);
    }, 150);
  };

  const handlePickVehicleImage = async (field) => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert("Quyền", "Bạn cần cấp quyền truy cập thư viện ảnh!");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], quality: 0.85,
      });
      if (!result.canceled && result.assets?.[0]?.uri) {
        setVehicleEditForm(prev => ({ ...prev, [field]: result.assets[0].uri }));
      }
    } catch (e) {
      Alert.alert('Lỗi', 'Không thể chọn ảnh lúc này');
    }
  };

  const handleUpdateVehicle = async () => {
    if (!vehicleEditForm.plateNumber?.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập biển số xe');
      return;
    }
    if (!vehicleEditForm.vehicleBrand?.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập thương hiệu xe');
      return;
    }
    if (!vehicleEditForm.vehicleModel?.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập dòng xe');
      return;
    }
    if (!vehicleEditForm.vehicleColor?.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập màu xe');
      return;
    }

    setVehicleSaving(true);
    try {
      const formData = new FormData();
      formData.append('plateNumber', vehicleEditForm.plateNumber.trim().toUpperCase());
      formData.append('vehicleBrand', vehicleEditForm.vehicleBrand.trim());
      formData.append('vehicleModel', vehicleEditForm.vehicleModel.trim());
      formData.append('vehicleColor', vehicleEditForm.vehicleColor.trim());
      formData.append('seatCapacity', vehicleEditForm.seatCapacity || '4');
      formData.append('vehicleType', vehicleEditForm.vehicleType || 'CAR_4_SEAT');

      // Chỉ gửi những ảnh được chụp lại
      Object.keys(EMPTY_VEHICLE_IMAGES).forEach((field) => {
        const uri = vehicleEditForm[field];
        if (uri) {
          formData.append(field, { uri, name: `${field}.jpg`, type: 'image/jpeg' });
        }
      });

      const res = await apiService.updateMyVehicle(formData);
      if (res?.data?.result) {
        setVehicle(res.data.result);
      }
      setIsEditVehicleModalVisible(false);
      Alert.alert(
        'Đã gửi hồ sơ xe',
        'Thông tin phương tiện đã được gửi đến ban quản trị để phê duyệt lại.'
      );
      fetchProfileData();
    } catch (error) {
      console.log('Update vehicle error:', error);
      Alert.alert('Thất bại', error.response?.data?.message || 'Có lỗi xảy ra khi cập nhật phương tiện.');
    } finally {
      setVehicleSaving(false);
    }
  };

  useEffect(() => {
    fetchProfileData();
  }, []);

  useEffect(() => {
    if (route?.params?.openVehicleModal) {
      setIsVehicleModalVisible(true);
      navigation.setParams({ openVehicleModal: false });
    }
  }, [route?.params?.openVehicleModal]);

  const fetchProfileData = async () => {
    try {
      const userRes = await apiService.getMyUserInfo();
      const userData = userRes?.data?.result;
      if (userData) setUser(userData);

      let driverData = null;
      try {
        const driverRes = await apiService.getMyDriverProfile();
        driverData = driverRes?.data?.result;
        if (driverData) setDriver(driverData);
      } catch (e) { console.log('No driver profile yet'); }
      finally { setIsDriverLoaded(true); }

      try {
        const vehicleRes = await apiService.getMyVehicle();
        if (vehicleRes?.data?.result) {
          setVehicle(vehicleRes.data.result);
          if (route?.params?.openVehicleModal) {
            setIsVehicleModalVisible(true);
          }
        }
      } catch (e) { console.log('No vehicle registered yet'); }

      const targetDriverId = userData?.id || driverData?.userId || driverData?.id;
      const [repRes, reviewsRes] = await Promise.all([
        apiService.getDriverReputation().catch(() => null),
        targetDriverId ? apiService.getDriverReviews(targetDriverId).catch(() => null) : Promise.resolve(null),
      ]);
      const repData = repRes?.data?.result;
      const rawReviews = reviewsRes?.data?.result;
      const reviewCount = Array.isArray(rawReviews)
        ? rawReviews.length
        : (rawReviews?.totalElements ?? rawReviews?.reviews?.length ?? 0);

      setProfileMetrics({
        reviewCount,
        rating: repData?.driverRating ?? driverData?.driverRating ?? driverData?.rating ?? 5.0,
        reputationScore: repData?.reputationScore ?? driverData?.reputationScore ?? 80,
      });

    } catch (error) {
      console.log(error);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdate = async () => {
    if (!editForm.fullName?.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập họ và tên');
      return;
    }
    if (editForm.phoneNumber?.trim() && !/^[0-9+]{9,15}$/.test(editForm.phoneNumber.trim())) {
      Alert.alert('Lỗi', 'Số điện thoại không hợp lệ (từ 9 đến 15 số)');
      return;
    }

    let isoDob = null;
    if (editForm.dateOfBirth?.trim()) {
      isoDob = formatDateToIso(editForm.dateOfBirth);
      if (!isoDob) {
        Alert.alert('Lỗi', 'Ngày sinh không đúng định dạng DD/MM/YYYY (Ví dụ: 15/01/2000)');
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        fullName: editForm.fullName.trim(),
        phoneNumber: editForm.phoneNumber?.trim() || '',
        dateOfBirth: isoDob,
        gender: editForm.gender || user.gender || 'MALE'
      };
      await apiService.updateMyUserInfo(payload);
      setUser(prev => ({ ...prev, ...payload }));
      Alert.alert('Thành công', 'Đã cập nhật thông tin tài xế!');
      setIsEditModalVisible(false);
    } catch (error) {
      Alert.alert('Thất bại', error.response?.data?.message || 'Vui lòng thử lại sau.');
    } finally {
      setSaving(false);
    }
  };

  const startContactEdit = () => {
    setContactForm({
      phoneNumber: driver?.phoneNumber || user.phoneNumber || '',
      email: driver?.email || user.email || '',
    });
    setIsContactEditing(true);
  };

  const closeDriverModal = () => {
    setIsContactEditing(false);
    setIsDriverModalVisible(false);
  };

  const handleSaveContact = async () => {
    const phoneNumber = contactForm.phoneNumber.trim();
    const email = contactForm.email.trim().toLowerCase();
    const hasChanges = phoneNumber !== (driver?.phoneNumber || user.phoneNumber || '')
      || email !== (driver?.email || user.email || '').toLowerCase();

    if (!/^(0|\+84)\d{9}$/.test(phoneNumber)) {
      Alert.alert('Thông tin chưa hợp lệ', 'Số điện thoại không hợp lệ.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      Alert.alert('Thông tin chưa hợp lệ', 'Email không hợp lệ.');
      return;
    }

    setContactSaving(true);
    try {
      const res = await apiService.updateMyDriverContact({ phoneNumber, email });
      const updated = res?.data?.result;
      // Email chỉ đổi sau khi bấm link xác nhận gửi tới email mới: tạm thời giữ email cũ trên màn hình
      const pendingEmail = updated?.pendingEmail;
      if (updated) setDriver(updated);
      setUser(prev => ({ ...prev, phoneNumber }));
      setContactForm(prev => ({ ...prev, email: updated?.email || prev.email }));
      setIsContactEditing(false);
      Alert.alert(
        'Thông báo',
        pendingEmail
          ? `Đã gửi liên kết xác nhận tới ${pendingEmail}. Vui lòng mở email và bấm vào liên kết trong 24 giờ để hoàn tất đổi email.`
          : hasChanges
            ? 'Đã cập nhật hồ sơ thành công.'
            : 'Không có thông tin nào thay đổi.'
      );
    } catch (error) {
      Alert.alert('Thất bại', error.response?.data?.message || 'Vui lòng thử lại sau.');
    } finally {
      setContactSaving(false);
    }
  };

  const handleLogout = () => {
    Alert.alert("Đăng xuất", "Bạn có chắc chắn muốn đăng xuất?", [
      { text: "Hủy", style: "cancel" },
      {
        text: "Đăng xuất", style: "destructive",
        onPress: async () => {
          try {
            notificationSocket.disconnect();
          } catch (_) { }
          await AsyncStorage.removeItem('accessToken');
          // Màn này nằm trong Tab navigator (không có route 'Login') nên phải reset ở Stack gốc
          const rootNav = navigation.getParent() || navigation;
          rootNav.reset({ index: 0, routes: [{ name: 'Login' }] });
        }
      }
    ]);
  };

  if (loading && !user.fullName) {
    return (
      <View style={[styles.container, { justifyContent: 'center' }]}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <NoelInnerBackground />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>

        {/* Header Section */}
        <View style={styles.headerCover}>
          <View style={styles.headerActions}>
            <Text style={styles.headerTitle}>Hồ Sơ Tài Xế</Text>
            <TouchableOpacity
              onPress={() =>
                Alert.alert(
                  'Hỗ trợ & Khiếu nại',
                  'Liên hệ tổng đài 1900 1900 hoặc tới văn phòng để được hỗ trợ.',
                  [
                    { text: 'Đóng', style: 'cancel' },
                    { text: 'Gọi 1900 1900', onPress: () => Linking.openURL('tel:19001900') },
                  ]
                )
              }
            >
              <Ionicons name="headset" size={24} color={COLORS.background} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Profile Info Card */}
        <View style={styles.profileCard}>
          {/* Ảnh đại diện tài xế lấy từ hồ sơ đã duyệt, không cho tự đổi */}
          <View style={styles.avatarContainer}>
            {(user.avatarUrl || driver?.portraitImage) && !avatarError ? (
              <Image
                source={{ uri: resolveImageUrl(user.avatarUrl || driver?.portraitImage) }}
                style={styles.avatar}
                onError={() => setAvatarError(true)}
              />
            ) : (
              /* Ảnh chân dung mẫu khi tài xế chưa có ảnh */
              <View style={[styles.avatar, styles.avatarPlaceholder]}>
                <Ionicons name="person" size={58} color="#94A3B8" style={{ marginTop: 14 }} />
              </View>
            )}
          </View>

          <View style={styles.infoContainer}>
            <Text style={styles.nameText}>{user.fullName || 'Tài xế đối tác'}</Text>
            <Text style={styles.emailText}>{user.email}</Text>

          </View>
        </View>



        {/* Action Menu */}
        <View style={styles.menuSection}>
          <Text style={styles.sectionTitle}>CÔNG VIỆC</Text>
          <View style={styles.menuCard}>
            <MenuItem
              icon="car-sport" title="Phương tiện của tôi"

              onPress={async () => {
                try {
                  const res = await apiService.getMyVehicle();
                  if (res?.data?.result) {
                    setVehicle(res.data.result);
                    setIsVehicleModalVisible(true);
                  } else {
                    Alert.alert('Thông báo', 'Bạn chưa đăng ký phương tiện nào.');
                  }
                } catch (e) {
                  Alert.alert('Thông báo', 'Không thể lấy thông tin phương tiện lúc này.');
                }
              }}
            />
            <View style={styles.divider} />
            <MenuItem
              icon="document-text" title="Thông tin cá nhân"
              onPress={async () => {
                try {
                  const res = await apiService.getMyDriverProfile();
                  if (res?.data?.result) {
                    setDriver(res.data.result);
                    setIsDriverModalVisible(true);
                  } else {
                    Alert.alert('Thông báo', 'Bạn chưa cập nhật hồ sơ tài xế.');
                  }
                } catch (e) {
                  Alert.alert('Thông báo', 'Không thể lấy thông tin hồ sơ lúc này.');
                }
              }}
            />
            <View style={styles.divider} />
            <MenuItem
              icon="card" title="Ví & Quản lý thu nhập"
              onPress={() => navigation.navigate('Wallet')}
            />
          </View>
        </View>

        <View style={styles.menuSection}>
          <Text style={styles.sectionTitle}>TÀI KHOẢN</Text>
          <View style={styles.menuCard}>
            <MenuItem
              icon="reader" title="Điều khoản & chính sách"
              subtitle="Các nội dung đã đồng ý khi đăng ký"
              onPress={() => setIsTermsListVisible(true)}
            />
            <View style={styles.divider} />
            <MenuItem
              icon="settings" title="Cài đặt ứng dụng"
              subtitle="Chủ đề giao diện & âm thanh nền"
              onPress={() => setShowSettingsModal(true)}
            />
            <View style={styles.divider} />
            <MenuItem
              icon="log-out" title="Đăng xuất" isDestructive={true}
              onPress={handleLogout}
            />
          </View>
        </View>
      </ScrollView>

      {/* Danh sách 3 điều khoản đã đồng ý khi đăng ký; bấm mục nào mở toàn văn mục đó */}
      <Modal
        visible={isTermsListVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsTermsListVisible(false)}
      >
        <View style={styles.termsOverlay}>
          <View style={styles.termsSheet}>
            <View style={styles.termsHeader}>
              <Text style={styles.termsHeaderTitle}>Điều khoản & chính sách</Text>
              <TouchableOpacity onPress={() => setIsTermsListVisible(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Ionicons name="close" size={24} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>
            <View style={styles.menuCard}>
              {[
                { part: 'terms', icon: 'document-text', title: 'Điều khoản sử dụng dành cho tài xế' },
                { part: 'privacy', icon: 'shield-checkmark', title: 'Chính sách bảo mật và quyền riêng tư' },
                { part: 'data', icon: 'server', title: 'Thu thập và xử lý dữ liệu cá nhân' },
              ].map((item, index) => (
                <React.Fragment key={item.part}>
                  {index > 0 ? <View style={styles.divider} /> : null}
                  <MenuItem icon={item.icon} title={item.title} onPress={() => setTermsPart(item.part)} />
                </React.Fragment>
              ))}
            </View>
          </View>
        </View>
        {/* Toàn văn: chỉ đọc (không truyền onAgree) */}
        <DriverTermsModal
          visible={Boolean(termsPart)}
          initialPart={termsPart || 'terms'}
          onClose={() => setTermsPart(null)}
        />
      </Modal>

      {/* Edit Profile Modal */}
      <Modal
        visible={isEditModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setIsEditModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.keyboardAvoidingView}
        >
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setIsEditModalVisible(false)}
          >
            <TouchableOpacity
              style={styles.modalContent}
              activeOpacity={1}
              onPress={(e) => e?.stopPropagation?.()}
            >
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.editModalScroll}
              >
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Thông Tin Cá Nhân</Text>
                  <TouchableOpacity onPress={() => setIsEditModalVisible(false)}>
                    <Ionicons name="close-circle" size={28} color={COLORS.textMuted} />
                  </TouchableOpacity>
                </View>

                <View style={styles.formGroup}>
                  <Text style={styles.label}>Họ và tên</Text>
                  <TextInput
                    style={styles.input} value={editForm.fullName} editable={false}
                    onChangeText={(t) => setEditForm(p => ({ ...p, fullName: t }))}
                    placeholder="Nhập họ và tên" placeholderTextColor={COLORS.textMuted}
                  />
                </View>

                <View style={styles.formGroup}>
                  <Text style={styles.label}>Số điện thoại</Text>
                  <TextInput
                    style={styles.input} value={editForm.phoneNumber} keyboardType="phone-pad" editable={false}
                    onChangeText={(t) => setEditForm(p => ({ ...p, phoneNumber: t }))}
                    placeholder="Nhập số điện thoại" placeholderTextColor={COLORS.textMuted}
                  />
                </View>

                <View style={styles.formGroup}>
                  <View style={styles.labelRow}>
                    <Text style={styles.label}>Ngày sinh</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.datePickerInputWrapper}
                    disabled
                    activeOpacity={0.9}
                  >
                    <TextInput
                      style={[styles.input, { flex: 1, borderWidth: 0, height: '100%', paddingHorizontal: 0 }]}
                      value={editForm.dateOfBirth}
                      editable={false}
                      onChangeText={(t) => {
                        setEditForm(p => ({ ...p, dateOfBirth: t }));
                        const parsed = parseDateForPicker(t);
                        if (parsed && !isNaN(parsed.getTime())) {
                          setDatePickerDate(parsed);
                        }
                      }}
                      placeholder="DD/MM/YYYY (VD: 15/01/2000)"
                      placeholderTextColor={COLORS.textMuted}
                      keyboardType="numbers-and-punctuation"
                      maxLength={10}
                    />
                  </TouchableOpacity>
                </View>

                {showDatePicker && (
                  <View style={styles.pickerBox}>
                    <View style={styles.datePickerHeader}>
                      <Text style={styles.datePickerHeaderLabel}>
                        Ngày đã chọn: <Text style={styles.datePickerHeaderValue}>{editForm.dateOfBirth || 'Chưa chọn'}</Text>
                      </Text>
                      <TouchableOpacity
                        style={styles.datePickerCloseBtn}
                        onPress={() => setShowDatePicker(false)}
                      >
                        <Ionicons name="close" size={20} color={COLORS.textMuted} />
                      </TouchableOpacity>
                    </View>

                    <DateTimePicker
                      value={datePickerDate}
                      mode="date"
                      display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                      themeVariant="light"
                      textColor="#0F172A"
                      maximumDate={new Date()}
                      locale="vi-VN"
                      style={styles.pickerStyle}
                      onChange={(event, selectedDate) => {
                        if (Platform.OS === 'android') {
                          setShowDatePicker(false);
                          if (event.type === 'dismissed') return;
                        }
                        if (selectedDate) {
                          setDatePickerDate(selectedDate);
                          const d = String(selectedDate.getDate()).padStart(2, '0');
                          const m = String(selectedDate.getMonth() + 1).padStart(2, '0');
                          const y = selectedDate.getFullYear();
                          setEditForm(p => ({ ...p, dateOfBirth: `${d}/${m}/${y}` }));
                        }
                      }}
                    />

                    {Platform.OS === 'ios' && (
                      <TouchableOpacity
                        style={styles.pickerDoneBtn}
                        onPress={() => setShowDatePicker(false)}
                      >
                        <Text style={styles.pickerDoneText}>Xác nhận</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}

                <View style={styles.formGroup}>
                  <Text style={styles.label}>Giới tính</Text>
                  <View style={styles.genderRow}>
                    {['MALE', 'FEMALE', 'OTHER'].map(g => (
                      <TouchableOpacity
                        key={g}
                        style={[styles.genderBtn, editForm.gender === g && styles.genderBtnActive]}
                        disabled
                      >
                        <Text style={[styles.genderText, editForm.gender === g && styles.genderTextActive]}>
                          {g === 'MALE' ? 'Nam' : g === 'FEMALE' ? 'Nữ' : 'Khác'}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                <Text style={{ color: COLORS.textMuted, fontSize: 13, textAlign: 'center', marginTop: 8 }}>
                  Thông tin đã được xác minh. Vui lòng liên hệ tổng đài 1900 1900 nếu cần thay đổi.
                </Text>
              </ScrollView>
            </TouchableOpacity>
          </TouchableOpacity>
        </KeyboardAvoidingView>
      </Modal>

      {/* Vehicle Info Modal (Full Screen) */}
      <Modal visible={isVehicleModalVisible} animationType="slide" transparent={false}>
        <View style={{ flex: 1, backgroundColor: COLORS.background, paddingTop: Math.max(insets.top, 40) }}>
          <View style={styles.fullScreenHeader}>
            <TouchableOpacity onPress={() => setIsVehicleModalVisible(false)} style={{ padding: 4 }}>
              <Ionicons name="arrow-back" size={28} color={COLORS.text} />
            </TouchableOpacity>
            <Text style={styles.fullScreenTitle}>Phương Tiện Của Tôi</Text>
            <View style={{ width: 36 }} />
          </View>

          {vehicle ? (
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ padding: 20 }}
              refreshControl={<RefreshControl refreshing={isVehicleRefreshing} onRefresh={refreshVehicle} colors={[COLORS.primary]} tintColor={COLORS.primary} />}
            >
              {/* Ảnh Xe */}
              {vehicle.vehicleImage && (
                <View style={styles.vehicleImageContainer}>
                  <Image
                    source={{ uri: `https://tgbtragwxkulpittcjzw.supabase.co/storage/v1/object/public/Ride_Up_Micro/${vehicle.vehicleImage}` }}
                    style={styles.vehicleImage}
                    resizeMode="cover"
                  />
                </View>
              )}

              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Trạng thái</Text>
                {vehicle.rejectedAt ? (
                  <View style={[styles.statusBadge, { backgroundColor: 'rgba(239, 68, 68, 0.1)' }]}>
                    <Text style={[styles.statusText, { color: COLORS.error }]}>BỊ TỪ CHỐI</Text>
                  </View>
                ) : vehicle.isVerified ? (
                  <View style={[styles.statusBadge, { backgroundColor: 'rgba(16, 185, 129, 0.1)' }]}>
                    <Text style={[styles.statusText, { color: COLORS.success }]}>ĐÃ DUYỆT</Text>
                  </View>
                ) : (
                  <View style={[styles.statusBadge, { backgroundColor: 'rgba(245, 158, 11, 0.1)' }]}>
                    <Text style={[styles.statusText, { color: COLORS.warning }]}>CHỜ DUYỆT</Text>
                  </View>
                )}
              </View>

              {/* Cảnh báo lý do từ chối xe */}
              {vehicle.rejectedAt && (
                <View style={{
                  backgroundColor: 'rgba(239, 68, 68, 0.08)',
                  borderColor: 'rgba(239, 68, 68, 0.25)',
                  borderWidth: 1,
                  borderRadius: 12,
                  padding: 12,
                  marginTop: 4,
                  marginBottom: 12
                }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                    <Ionicons name="alert-circle" size={18} color={COLORS.error} style={{ marginRight: 6 }} />
                    <Text style={{ color: COLORS.error, fontWeight: 'bold', fontSize: 13 }}>Lý do từ chối phê duyệt:</Text>
                  </View>
                  <Text style={{ color: COLORS.text, fontSize: 13, lineHeight: 18, marginLeft: 24 }}>
                    {vehicle.rejectionReason || 'Hồ sơ phương tiện không hợp lệ. Vui lòng cập nhật lại thông tin/hình ảnh xe.'}
                  </Text>
                </View>
              )}
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Biển số xe</Text>
                <View style={styles.plateBox}>
                  <Text style={styles.plateText}>{vehicle.plateNumber}</Text>
                </View>
              </View>
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Thương hiệu</Text>
                <Text style={styles.infoValue}>{vehicle.vehicleBrand}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Dòng xe</Text>
                <Text style={styles.infoValue}>{vehicle.vehicleModel} ({vehicle.vehicleColor})</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Năm sản xuất</Text>
                <Text style={styles.infoValue}>{vehicle.vehicleYear || 'Chưa cập nhật'}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Loại xe</Text>
                <Text style={styles.infoValue}>{getVehicleTypeLabel(vehicle.vehicleType)}</Text>
              </View>
              <View style={styles.divider} />


              <View style={styles.divider} />


              {/* Ảnh giấy tờ xe: đăng ký (2 mặt), đăng kiểm, bảo hiểm */}
              {(() => {
                // Hồ sơ cũ lưu mặt sau đăng ký xe vào insuranceImage (chưa có registrationImageBack)
                const isLegacy = !vehicle.registrationImageBack && !vehicle.inspectionImage;
                const toUri = (path) =>
                  path.startsWith('http')
                    ? path
                    : `https://tgbtragwxkulpittcjzw.supabase.co/storage/v1/object/public/Ride_Up_Micro/${path}`;
                const groups = [
                  {
                    title: 'Giấy đăng ký xe',
                    images: [
                      vehicle.registrationImage,
                      isLegacy ? vehicle.insuranceImage : vehicle.registrationImageBack,
                    ].filter(Boolean),
                  },
                  {
                    title: 'Đăng kiểm & Bảo hiểm',
                    images: isLegacy ? [] : [vehicle.inspectionImage, vehicle.insuranceImage].filter(Boolean),
                  },
                ].filter((group) => group.images.length > 0);

                return groups.map((group) => (
                  <View key={group.title} style={{ marginTop: 16, marginBottom: 12 }}>
                    <Text style={[styles.infoLabel, { marginBottom: 10, fontSize: 14, fontWeight: 'bold', color: COLORS.text }]}>
                      {group.title}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 12 }}>
                      {group.images.map((path) => (
                        <View key={path} style={{ flex: 1 }}>
                          <Image source={{ uri: toUri(path) }} style={styles.documentImage} resizeMode="cover" />
                        </View>
                      ))}
                    </View>
                  </View>
                ));
              })()}

              {/* Nút cập nhật phương tiện */}
              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: COLORS.primary,
                  borderRadius: 14,
                  paddingVertical: 15,
                  marginTop: 16,
                  marginBottom: Math.max(insets.bottom, 20),
                }}
                activeOpacity={0.8}
                onPress={openEditVehicleModal}
              >
                <Ionicons name="create-outline" size={20} color="#FFF" style={{ marginRight: 8 }} />
                <Text style={{ color: '#FFF', fontWeight: 'bold', fontSize: 15 }}>Cập nhật phương tiện</Text>
              </TouchableOpacity>
            </ScrollView>
          ) : (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
              <Text style={{ color: COLORS.textMuted }}>Đang tải...</Text>
            </View>
          )}

        </View>
      </Modal>

      {/* Edit Vehicle Modal (Full Screen) */}
      <Modal visible={isEditVehicleModalVisible} animationType="slide" transparent={false}>
        <KeyboardAvoidingView
          style={{ flex: 1, backgroundColor: COLORS.background }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={{ flex: 1, paddingTop: Math.max(insets.top, 40) }}>
            <View style={styles.fullScreenHeader}>
              <TouchableOpacity
                onPress={() => {
                  setIsEditVehicleModalVisible(false);
                  setTimeout(() => setIsVehicleModalVisible(true), 150);
                }}
                style={{ padding: 4 }}
              >
                <Ionicons name="arrow-back" size={28} color={COLORS.text} />
              </TouchableOpacity>
              <Text style={styles.fullScreenTitle}>Chỉnh Sửa Thông Tin Xe</Text>
              <View style={{ width: 36 }} />
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
              keyboardShouldPersistTaps="handled"
            >
              <View style={{
                backgroundColor: 'rgba(245, 158, 11, 0.1)',
                borderColor: 'rgba(245, 158, 11, 0.3)',
                borderWidth: 1,
                borderRadius: 12,
                padding: 12,
                marginBottom: 20,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10
              }}>
                <Ionicons name="information-circle" size={22} color={COLORS.warning} />
                <Text style={{ flex: 1, color: COLORS.text, fontSize: 13, lineHeight: 18 }}>
                  Sau khi lưu thông tin, trạng thái xe sẽ chuyển về <Text style={{ fontWeight: 'bold', color: COLORS.warning }}>CHỜ DUYỆT</Text> để admin phê duyệt lại trước khi tạo chuyến.
                </Text>
              </View>

              {/* Biển số xe */}
              <View style={styles.formGroup}>
                <Text style={styles.label}>Biển số xe *</Text>
                <TextInput
                  style={[styles.input, { fontWeight: 'bold' }]}
                  placeholder="Ví dụ: 29X1-88888"
                  placeholderTextColor={COLORS.textMuted}
                  value={vehicleEditForm.plateNumber}
                  onChangeText={t => setVehicleEditForm(prev => ({ ...prev, plateNumber: t }))}
                  autoCapitalize="characters"
                />
              </View>

              {/* Hãng xe & Dòng xe */}
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={[styles.formGroup, { flex: 1 }]}>
                  <Text style={styles.label}>Hãng xe *</Text>
                  <TextInput
                    style={styles.input}
                    placeholderTextColor={COLORS.textMuted}
                    value={vehicleEditForm.vehicleBrand}
                    onChangeText={t => setVehicleEditForm(prev => ({ ...prev, vehicleBrand: t }))}
                  />
                </View>
                <View style={[styles.formGroup, { flex: 1 }]}>
                  <Text style={styles.label}>Dòng xe *</Text>
                  <TextInput
                    style={styles.input}
                    placeholderTextColor={COLORS.textMuted}
                    value={vehicleEditForm.vehicleModel}
                    onChangeText={t => setVehicleEditForm(prev => ({ ...prev, vehicleModel: t }))}
                  />
                </View>
              </View>

              {/* Màu xe */}
              <View style={styles.formGroup}>
                <Text style={styles.label}>Màu xe *</Text>
                <TextInput
                  style={styles.input}
                  placeholderTextColor={COLORS.textMuted}
                  value={vehicleEditForm.vehicleColor}
                  onChangeText={t => setVehicleEditForm(prev => ({ ...prev, vehicleColor: t }))}
                />
              </View>

              {/* Loại xe ô tô (Dropdown) */}
              <View style={styles.formGroup}>
                <Text style={styles.label}>Loại xe ô tô</Text>
                <TouchableOpacity
                  style={[styles.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}
                  activeOpacity={0.7}
                  onPress={() => setShowEditVehicleTypePicker(true)}
                >
                  <Text style={{ fontSize: 14, color: COLORS.text, fontWeight: '600' }}>
                    {getVehicleTypeLabel(vehicleEditForm.vehicleType)}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={{ fontSize: 13, color: COLORS.textMuted, marginRight: 6 }}>
                      {vehicleEditForm.seatCapacity} chỗ
                    </Text>
                    <Ionicons name="chevron-down" size={18} color={COLORS.textMuted} />
                  </View>
                </TouchableOpacity>
              </View>

              <Text style={{ fontSize: 12, color: COLORS.textMuted, marginBottom: 12 }}>
                Các ảnh bên dưới đang hiển thị ảnh hiện tại. Chạm vào ảnh nào để chụp lại ảnh đó.
              </Text>

              {/* 1. Ảnh xe thực tế */}
              <View style={styles.formGroup}>
                <Text style={styles.label}>Ảnh xe thực tế</Text>
                {renderVehicleDocBox({
                  field: 'vehicleImage',
                  height: 140,
                  icon: 'car-sport-outline',
                  placeholder: 'Chụp ảnh xe thực tế',
                  onPress: () =>
                    Alert.alert('Ảnh Xe Thực Tế', 'Bạn muốn chụp ảnh mới hay chọn ảnh có sẵn?', [
                      {
                        text: 'Chụp ảnh',
                        onPress: () => openVehicleDocScanner('vehicleImage', 'Ảnh Xe Thực Tế', 'Hướng camera chụp rõ toàn cảnh phương tiện của bạn'),
                      },
                      { text: 'Chọn từ thư viện', onPress: () => handlePickVehicleImage('vehicleImage') },
                      { text: 'Hủy', style: 'cancel' },
                    ]),
                })}
              </View>

              {/* 2. Giấy đăng ký xe 2 mặt */}
              <View style={styles.formGroup}>
                <Text style={styles.label}>Giấy đăng ký xe</Text>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  {renderVehicleDocBox({
                    field: 'registrationImage',
                    icon: 'document-text-outline',
                    placeholder: 'Mặt trước',
                    onPress: () => openVehicleDocScanner('registrationImage', 'Đăng Ký Xe Mặt Trước', 'Hướng camera chụp rõ toàn bộ mặt trước Giấy đăng ký xe'),
                  })}
                  {renderVehicleDocBox({
                    field: 'registrationImageBack',
                    icon: 'document-text-outline',
                    placeholder: 'Mặt sau',
                    onPress: () => openVehicleDocScanner('registrationImageBack', 'Đăng Ký Xe Mặt Sau', 'Hướng camera chụp rõ toàn bộ mặt sau Giấy đăng ký xe'),
                  })}
                </View>
              </View>

              {/* 3. Đăng kiểm & Bảo hiểm */}
              <View style={styles.formGroup}>
                <Text style={styles.label}>Đăng kiểm & Bảo hiểm</Text>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  {renderVehicleDocBox({
                    field: 'inspectionImage',
                    icon: 'clipboard-outline',
                    placeholder: 'Giấy đăng kiểm',
                    onPress: () => openVehicleDocScanner('inspectionImage', 'Giấy Chứng Nhận Đăng Kiểm', 'Hướng camera chụp rõ toàn bộ Giấy chứng nhận kiểm định (đăng kiểm) còn hiệu lực'),
                  })}
                  {renderVehicleDocBox({
                    field: 'insuranceImage',
                    icon: 'shield-checkmark-outline',
                    placeholder: 'Bảo hiểm xe',
                    onPress: () => openVehicleDocScanner('insuranceImage', 'Giấy Bảo Hiểm Xe', 'Hướng camera chụp rõ toàn bộ Giấy chứng nhận bảo hiểm xe còn hiệu lực'),
                  })}
                </View>
              </View>

              {/* Nút lưu thay đổi */}
              <TouchableOpacity
                style={[styles.saveBtn, { marginTop: 12 }]}
                onPress={handleUpdateVehicle}
                disabled={vehicleSaving}
              >
                {vehicleSaving ? (
                  <ActivityIndicator color={COLORS.background} />
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                    <Ionicons name="checkmark-circle-outline" size={20} color={COLORS.background} />
                    <Text style={styles.saveBtnText}>Gửi Duyệt Lại Phương Tiện</Text>
                  </View>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>

        {/* Camera chụp giấy tờ xe (đặt trong Modal chỉnh sửa để hiển thị đè lên trên) */}
        <DocumentScannerModal
          visible={vehicleScanner.visible}
          title={vehicleScanner.title}
          instruction={vehicleScanner.instruction}
          scanQr={false}
          onClose={() => setVehicleScanner(prev => ({ ...prev, visible: false }))}
          onCapture={(photo) => {
            if (vehicleScanner.field && photo?.uri) {
              setVehicleEditForm(prev => ({ ...prev, [vehicleScanner.field]: photo.uri }));
            }
          }}
        />

        {/* Dropdown chọn loại xe */}
        <Modal
          visible={showEditVehicleTypePicker}
          transparent
          animationType="fade"
          onRequestClose={() => setShowEditVehicleTypePicker(false)}
        >
          <TouchableOpacity
            style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' }}
            activeOpacity={1}
            onPress={() => setShowEditVehicleTypePicker(false)}
          >
            <TouchableOpacity
              activeOpacity={1}
              style={{
                backgroundColor: COLORS.surface,
                borderTopLeftRadius: 20,
                borderTopRightRadius: 20,
                maxHeight: '65%',
                paddingTop: 16,
                paddingBottom: Math.max(insets.bottom, 20),
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
                <Text style={{ fontSize: 17, fontWeight: '700', color: COLORS.text }}>Chọn loại xe ô tô</Text>
                <TouchableOpacity onPress={() => setShowEditVehicleTypePicker(false)}>
                  <Ionicons name="close" size={22} color={COLORS.text} />
                </TouchableOpacity>
              </View>
              <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 8 }}>
                {VEHICLE_TYPE_OPTIONS.map((opt) => {
                  const isSelected = vehicleEditForm.vehicleType === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      activeOpacity={0.7}
                      onPress={() => {
                        setVehicleEditForm(prev => ({ ...prev, vehicleType: opt.value, seatCapacity: opt.seats }));
                        setShowEditVehicleTypePicker(false);
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingVertical: 14,
                        paddingHorizontal: 16,
                        borderRadius: 12,
                        marginVertical: 3,
                        backgroundColor: isSelected ? '#F0F9FF' : 'transparent',
                        borderWidth: isSelected ? 1.5 : 1,
                        borderColor: isSelected ? COLORS.primary : '#F1F5F9',
                      }}
                    >
                      <Text style={{ fontSize: 15, fontWeight: isSelected ? '700' : '600', color: isSelected ? COLORS.primary : COLORS.text }}>
                        {opt.label}
                      </Text>
                      {isSelected && <Ionicons name="checkmark-circle" size={22} color={COLORS.primary} />}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>
      </Modal>

      {/* Driver Profile Modal (Full Screen) */}
      <Modal visible={isDriverModalVisible} animationType="slide" transparent={false} onRequestClose={() => (isContactEditing ? setIsContactEditing(false) : closeDriverModal())}>
        <View style={{ flex: 1, backgroundColor: COLORS.background, paddingTop: Math.max(insets.top, 40) }}>
          <View style={styles.fullScreenHeader}>
            <TouchableOpacity
              onPress={() => (isContactEditing ? setIsContactEditing(false) : closeDriverModal())}
              style={{ padding: 4 }}
            >
              <Ionicons name="arrow-back" size={28} color={COLORS.text} />
            </TouchableOpacity>
            <Text style={styles.fullScreenTitle}>{isContactEditing ? 'Cập nhật SĐT/Email' : 'Thông tin cá nhân'}</Text>
            <View style={{ width: 36 }} />
          </View>

          {driver && isContactEditing ? (
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: 20 }}
            >
              <Text style={{ color: COLORS.textMuted, marginBottom: 16 }}>
                Bạn chỉ có thể cập nhật số điện thoại và email. Các thông tin khác vui lòng liên hệ hỗ trợ.
              </Text>
              <View style={styles.formGroup}>
                <Text style={styles.label}>Số điện thoại</Text>
                <TextInput
                  style={styles.input} value={contactForm.phoneNumber} keyboardType="phone-pad" maxLength={12}
                  onChangeText={(t) => setContactForm(p => ({ ...p, phoneNumber: t }))}
                  placeholder="Nhập số điện thoại" placeholderTextColor={COLORS.textMuted}
                />
              </View>
              <View style={styles.formGroup}>
                <Text style={styles.label}>Email</Text>
                <TextInput
                  style={styles.input} value={contactForm.email} keyboardType="email-address"
                  autoCapitalize="none" autoCorrect={false}
                  onChangeText={(t) => setContactForm(p => ({ ...p, email: t }))}
                  placeholder="Nhập email" placeholderTextColor={COLORS.textMuted}
                />
              </View>
            </ScrollView>
          ) : driver ? (
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ padding: 20 }}
              refreshControl={<RefreshControl refreshing={isDriverRefreshing} onRefresh={refreshDriver} colors={[COLORS.primary]} tintColor={COLORS.primary} />}
            >
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Trạng thái</Text>
                <View style={[styles.statusBadge, driver.status === 'APPROVED' ? { backgroundColor: 'rgba(16, 185, 129, 0.1)' } : driver.status === 'REJECTED' ? { backgroundColor: 'rgba(239, 68, 68, 0.1)' } : { backgroundColor: 'rgba(245, 158, 11, 0.1)' }]}>
                  <Text style={[styles.statusText, driver.status === 'APPROVED' ? { color: COLORS.success } : driver.status === 'REJECTED' ? { color: COLORS.error } : { color: COLORS.warning }]}>
                    {driver.status === 'APPROVED' ? "ĐÃ DUYỆT" : driver.status === 'REJECTED' ? "BỊ TỪ CHỐI" : "CHỜ DUYỆT"}
                  </Text>
                </View>
              </View>
              {driver.status === 'REJECTED' && driver.rejectionReason ? (
                <>
                  <View style={styles.divider} />
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Lý do từ chối</Text>
                    <Text style={[styles.infoValue, styles.docValueWrap, { color: COLORS.error }]}>{driver.rejectionReason}</Text>
                  </View>
                </>
              ) : null}
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Xác thực khuôn mặt</Text>
                <Text style={[styles.infoValue, { color: driver.isFaceEnrolled ? COLORS.success : COLORS.warning }]}>
                  {driver.isFaceEnrolled ? 'Đã kích hoạt' : 'Chưa đăng ký'}
                </Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Ngày nộp hồ sơ</Text>
                <Text style={styles.infoValue}>{formatDocDate(driver.createdAt)}</Text>
              </View>
              {driver.approvedAt ? (
                <>
                  <View style={styles.divider} />
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Ngày được duyệt</Text>
                    <Text style={styles.infoValue}>{formatDocDate(driver.approvedAt)}</Text>
                  </View>
                </>
              ) : null}

              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Họ và tên</Text>
                <Text style={styles.infoValue}>{driver.fullName || user.fullName || 'Chưa cập nhật'}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Số CCCD</Text>
                <Text style={styles.infoValue}>{driver.cccd || 'Chưa cập nhật'}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Số điện thoại</Text>
                <Text style={styles.infoValue}>{driver.phoneNumber || user.phoneNumber || 'Chưa cập nhật'}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Email</Text>
                <Text style={[styles.infoValue, styles.docValueWrap]}>{driver.email || user.email || 'Chưa cập nhật'}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Địa chỉ thường trú</Text>
                <Text style={[styles.infoValue, styles.docValueWrap]}>{driver.cccdAddress || 'Chưa cập nhật'}</Text>
              </View>

              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Hạng bằng lái</Text>
                <Text style={styles.infoValue}>
                  {driver.gplxClasses && driver.gplxClasses.length > 0
                    ? driver.gplxClasses.join(', ')
                    : 'Chưa cập nhật'}
                </Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Hạn bằng lái</Text>
                <Text style={styles.infoValue}>{driver.gplxExpiryDate ? formatDocDate(driver.gplxExpiryDate) : 'Không thời hạn'}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Nơi cấp</Text>
                <Text style={[styles.infoValue, styles.docValueWrap]}>{driver.gplxIssuePlace || 'Chưa cập nhật'}</Text>
              </View>

            </ScrollView>
          ) : (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
              <Text style={{ color: COLORS.textMuted }}>Đang tải...</Text>
            </View>
          )}

          <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 20) }]}>
            {isContactEditing ? (
              <TouchableOpacity
                style={[styles.editButton, contactSaving && { opacity: 0.6 }]}
                onPress={handleSaveContact}
                disabled={contactSaving}
              >
                {contactSaving ? (
                  <ActivityIndicator color={COLORS.background} style={{ marginRight: 8 }} />
                ) : (
                  <Ionicons name="checkmark-outline" size={20} color={COLORS.background} style={{ marginRight: 8 }} />
                )}
                <Text style={styles.editButtonText}>Lưu thay đổi</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={styles.editButton} onPress={startContactEdit} disabled={!driver}>
                <Ionicons name="create-outline" size={20} color={COLORS.background} style={{ marginRight: 8 }} />
                <Text style={styles.editButtonText}>Cập nhật SĐT/Email</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>

      {/* Modal Quét và Xác thực khuôn mặt AI */}
      <FaceVerificationModal
        visible={isFaceModalVisible}
        mode={faceModalMode}
        onClose={() => setIsFaceModalVisible(false)}
        onSuccess={() => {
          fetchProfileData();
        }}
      />

      <AppSettingsModal
        visible={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
      />
    </SafeAreaView>
  );
}

const buildStyles = () => StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },

  // Header 
  headerCover: { backgroundColor: COLORS.primary, height: 140, padding: 20, paddingTop: 40, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
  headerActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: COLORS.background },

  // Profile Card
  profileCard: { backgroundColor: COLORS.surface, marginHorizontal: 20, marginTop: -50, borderRadius: 20, padding: 20, alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10, elevation: 5, borderWidth: 1, borderColor: COLORS.border },
  docValueWrap: { flex: 1, textAlign: 'right', marginLeft: 16 },
  avatarPlaceholder: { backgroundColor: '#E2E8F0', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarContainer: { position: 'relative', marginBottom: 12 },
  avatar: { width: 90, height: 90, borderRadius: 45, borderWidth: 3, borderColor: COLORS.background },
  editAvatarBadge: { position: 'absolute', bottom: 0, right: 0, backgroundColor: COLORS.primary, width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: COLORS.background },
  infoContainer: { alignItems: 'center' },
  nameText: { fontSize: 22, fontWeight: 'bold', color: COLORS.text, marginBottom: 4 },
  emailText: { fontSize: 14, color: COLORS.textMuted, marginBottom: 8 },
  ratingBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(245, 158, 11, 0.1)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  ratingText: { color: COLORS.warning, fontSize: 12, fontWeight: 'bold', marginLeft: 4 },

  // Metrics
  metricsContainer: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, marginTop: 24, gap: 12 },
  metricBox: { flex: 1, backgroundColor: COLORS.surface, borderRadius: 16, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  metricIcon: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  metricValue: { color: COLORS.text, fontSize: 18, fontWeight: '900', marginBottom: 2 },
  metricLabel: { color: COLORS.textMuted, fontSize: 11, textAlign: 'center' },

  // Menu
  menuSection: { marginTop: 24, paddingHorizontal: 20 },
  sectionTitle: { color: COLORS.textMuted, fontSize: 12, fontWeight: 'bold', marginBottom: 10, letterSpacing: 1 },
  menuCard: { backgroundColor: COLORS.surface, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.border },
  menuItem: { flexDirection: 'row', alignItems: 'center', padding: 16 },
  termsOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.6)', justifyContent: 'flex-end' },
  termsSheet: { backgroundColor: COLORS.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 32 },
  termsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  termsHeaderTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  menuIconBox: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(14, 165, 233, 0.1)', justifyContent: 'center', alignItems: 'center', marginRight: 16 },
  menuContent: { flex: 1 },
  menuTitle: { fontSize: 16, fontWeight: '600' },
  menuSubtitle: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  divider: { height: 1, backgroundColor: COLORS.border, marginLeft: 72 },

  // Modal
  keyboardAvoidingView: { flex: 1 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: COLORS.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '88%' },
  editModalScroll: { paddingBottom: 24 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { color: COLORS.text, fontSize: 20, fontWeight: 'bold' },
  formGroup: { marginBottom: 16 },
  label: { color: COLORS.textMuted, fontSize: 13, marginBottom: 8, fontWeight: '600' },
  input: { backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, paddingHorizontal: 16, height: 50, color: COLORS.text },
  saveBtn: { backgroundColor: COLORS.primary, height: 52, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginTop: 16 },
  saveBtnText: { color: COLORS.background, fontWeight: 'bold', fontSize: 16 },

  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  chooseDateBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2, paddingHorizontal: 6, backgroundColor: 'rgba(14, 165, 233, 0.1)', borderRadius: 6 },
  chooseDateText: { color: COLORS.primary, fontSize: 12, fontWeight: '600' },
  datePickerInputWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, paddingHorizontal: 16, height: 50 },
  pickerBox: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, padding: 14, marginBottom: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  datePickerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  datePickerHeaderLabel: { fontSize: 13, color: COLORS.textMuted, fontWeight: '600' },
  datePickerHeaderValue: { fontSize: 14, color: COLORS.primary, fontWeight: '800' },
  datePickerCloseBtn: { padding: 4 },
  pickerStyle: { width: '100%', height: 170, backgroundColor: '#FFFFFF' },
  pickerDoneBtn: { alignSelf: 'flex-end', paddingHorizontal: 18, paddingVertical: 8, backgroundColor: COLORS.primary, borderRadius: 8, marginTop: 8 },
  pickerDoneText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 14 },

  genderRow: { flexDirection: 'row', gap: 8 },
  genderBtn: { flex: 1, height: 42, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.background, justifyContent: 'center', alignItems: 'center' },
  genderBtnActive: { backgroundColor: 'rgba(14, 165, 233, 0.1)', borderColor: COLORS.primary },
  genderText: { color: COLORS.textMuted, fontSize: 13, fontWeight: '600' },
  genderTextActive: { color: COLORS.primary, fontWeight: 'bold' },

  // Info Rows for Modals
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 16 },
  infoLabel: { color: COLORS.textMuted, fontSize: 15 },
  infoValue: { color: COLORS.text, fontSize: 16, fontWeight: 'bold' },
  plateBox: { backgroundColor: 'rgba(14, 165, 233, 0.1)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(14, 165, 233, 0.3)' },
  plateText: { color: COLORS.primary, fontSize: 16, fontWeight: '900', letterSpacing: 1.5, textTransform: 'uppercase' },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  statusText: { fontSize: 12, fontWeight: 'bold' },
  vehicleImageContainer: { width: '100%', height: 220, borderRadius: 16, overflow: 'hidden', marginBottom: 24, borderWidth: 1, borderColor: COLORS.border },
  vehicleImage: { width: '100%', height: '100%' },
  documentImage: { width: '100%', height: 120, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border },

  // Full Screen Modal Styles
  fullScreenHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  fullScreenTitle: { fontSize: 18, fontWeight: 'bold', color: COLORS.text },
  bottomBar: { padding: 20, borderTopWidth: 1, borderTopColor: COLORS.border, backgroundColor: COLORS.surface },
  editButton: { flexDirection: 'row', backgroundColor: COLORS.primary, height: 46, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  editButtonText: { color: COLORS.background, fontSize: 14, fontWeight: 'bold' }
});
let styles = buildStyles();
registerThemeRefresh(() => {
  Object.assign(COLORS, buildColors());
  styles = buildStyles();
});
