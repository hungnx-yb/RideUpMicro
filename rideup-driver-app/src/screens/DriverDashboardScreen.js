import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, SafeAreaView, ScrollView,
  TouchableOpacity, ActivityIndicator, RefreshControl, Dimensions, Image, Modal, Alert, Platform, Linking
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { apiService, isDriverProfileMissing } from '../services/apiService';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { chatSocket } from '../services/chatSocket';
import { notificationSocket } from '../services/notificationSocket';
import { resolveImageUrl } from '../utils/imageUrl';


const { width } = Dimensions.get('window');

const COLORS = {
  background: '#F8FAFC', surface: '#FFFFFF', primary: '#0ea5e9',
  text: '#0F172A', textMuted: '#64748B', border: '#E2E8F0',
  success: '#10b981', warning: '#f59e0b', error: '#ef4444'
};

const formatMoney = (val) => {
  if (!val && val !== 0) return '0 đ';
  return Number(val).toLocaleString('vi-VN') + ' đ';
};

const getStartOfMonth = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
const getEndOfMonth = (d = new Date()) => new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);

const formatYMD = (date) => {
  if (!date) return '';
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDisplayDate = (date) => {
  if (!date) return '--';
  const d = new Date(date);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

const formatExpireTime = (expiresAt, fallbackDepartureTime) => {
  let target = expiresAt;
  if (!target && fallbackDepartureTime) {
    const dep = new Date(fallbackDepartureTime);
    if (!isNaN(dep.getTime())) {
      target = new Date(dep.getTime() - 60 * 60 * 1000);
    }
  }
  if (!target) return 'Chờ xác nhận';
  const d = new Date(target);
  if (isNaN(d.getTime())) return 'Chờ xác nhận';

  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const timeStr = `${hours}:${minutes}`;

  const now = new Date();
  const isSameDay =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();

  if (isSameDay) {
    return `Tự hủy lúc ${timeStr}`;
  }
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `Tự hủy lúc ${timeStr} ${day}/${month}`;
};

const buildDashboardStats = (statsRes, profitRes, driverRating) => {
  const rawStatsTrips = statsRes?.data?.result;
  const statsTrips = Array.isArray(rawStatsTrips) ? rawStatsTrips : (rawStatsTrips?.content || []);

  let completed = 0;
  let passengers = 0;
  statsTrips.forEach(t => {
    // Chỉ tính số chuyến xong và số khách đã chở cho các chuyến ĐÃ HOÀN THÀNH (COMPLETED)
    if ((t.status || '').toUpperCase() === 'COMPLETED') {
      completed++;
      passengers += Math.max((t.seatTotal || 0) - (t.seatAvailable || 0), 0);
    }
  });

  // Lấy Gross, Hoa hồng, Cấn trừ và Net đồng bộ từ sổ cái DebtTransaction (identity-service)
  const profit = profitRes?.data?.result;
  const totalRevenue = Number(profit?.grossRevenue) || 0;
  const totalCommission = Number(profit?.totalCommission) || 0;
  const totalOffset = Number(profit?.totalOffset) || 0;
  const netProfit = profit?.netProfit != null
    ? Math.max(0, Number(profit.netProfit) || 0)
    : Math.max(0, totalRevenue - totalCommission - totalOffset);

return {
  totalRevenue,
  totalCommission,
  totalOffset,
  netProfit,
  tripsCompleted: completed,
  totalPassengers: passengers,
  rating: Number(driverRating || 5.0).toFixed(1)
};
};

const DEBT_TX_META = {
  CASH_COMMISSION: { label: 'Hoa hồng tiền mặt', color: '#D97706', bg: '#FEF3C7' },
  STRIPE_COMMISSION: { label: 'Hoa hồng Stripe', color: '#0284C7', bg: '#E0F2FE' },
  STRIPE_OFFSET: { label: 'Cấn trừ nợ Stripe', color: '#059669', bg: '#D1FAE5' },
  MANUAL_PAYMENT: { label: 'Nộp tiền trả nợ', color: '#059669', bg: '#D1FAE5' },
  ADJUSTMENT: { label: 'Điều chỉnh nợ', color: '#DC2626', bg: '#FEE2E2' },
};

const formatDateTimeStr = (isoStr) => {
  if (!isoStr) return '--/-- --:--';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return String(isoStr);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
};

export default function DriverDashboardScreen() {
  const navigation = useNavigation();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState({
    totalRevenue: 0,
    totalCommission: 0,
    totalOffset: 0,
    netProfit: 0,
    tripsCompleted: 0,
    totalPassengers: 0,
    rating: '5.0'
  });
  const [dateRange, setDateRange] = useState({
    startDate: getStartOfMonth(),
    endDate: getEndOfMonth(),
    preset: 'THIS_MONTH' // 'THIS_MONTH' | 'TODAY' | 'LAST_7_DAYS' | 'LAST_MONTH' | 'CUSTOM'
  });
  const [tempDateRange, setTempDateRange] = useState({
    startDate: getStartOfMonth(),
    endDate: getEndOfMonth(),
    preset: 'THIS_MONTH'
  });
  const [showDateFilterModal, setShowDateFilterModal] = useState(false);
  const [datePickerMode, setDatePickerMode] = useState(null); // 'start' | 'end' | null
  const [statsLoading, setStatsLoading] = useState(false);
  const dateRangeRef = React.useRef(dateRange);
  dateRangeRef.current = dateRange;

  const [upcomingTrips, setUpcomingTrips] = useState([]);
  const [dashboardTripSeats, setDashboardTripSeats] = useState({});
  const [pendingRequests, setPendingRequests] = useState([]);
  const [pendingPage, setPendingPage] = useState(0);
  const [actionLoading, setActionLoading] = useState(false);
  const [driverInfo, setDriverInfo] = useState(null);
  const [driverProfile, setDriverProfile] = useState(null);
  const [walletDebt, setWalletDebt] = useState(0);
  // ADM-FEAT-01: hạn mức nợ do Admin cấu hình (mặc định 500.000đ)
  const [creditLimit, setCreditLimit] = useState(500000);
  const [stripeStatus, setStripeStatus] = useState(null);
  const [resultModal, setResultModal] = useState(null); // { type: 'success'|'reject'|'error'|'debt'|'mod_approved'|'mod_rejected', bookingId }
  const [pendingModifications, setPendingModifications] = useState([]);
  const [showRejectModModal, setShowRejectModModal] = useState(false);
  const [rejectingMod, setRejectingMod] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [showDebtHistoryModal, setShowDebtHistoryModal] = useState(false);
  const [debtHistoryLoading, setDebtHistoryLoading] = useState(false);
  const [debtHistoryPage, setDebtHistoryPage] = useState(0);
  const [debtHistoryTotalPages, setDebtHistoryTotalPages] = useState(1);
  const [debtHistoryTotalCount, setDebtHistoryTotalCount] = useState(0);
  const [debtHistoryTrips, setDebtHistoryTrips] = useState([]);
  const [expandedHistoryTripId, setExpandedHistoryTripId] = useState(null);
  const [provinceMap, setProvinceMap] = useState({});
  const [policyInfo, setPolicyInfo] = useState({
    reputationScore: 80,
    minAcceptScore: 50,
    driverRating: 5.0,
    effectiveRate: 0.18,
    baseRate: 0.18,
    minRate: 0.12,
    maxRate: 0.25,
    ratingBenchmark: 4.5,
    reputationBenchmark: 80,
    discount: 0,
    tripUnstartedAutoCancelMinutes: 60,
    tripAutoCompleteMinutes: 30,
    bookingDriverApprovalMinutes: 120,
    bookingModificationResponseMinutes: 15,
  });

  const PENDING_PAGE_SIZE = 3;
  const totalPendingPages = Math.ceil(pendingRequests.length / PENDING_PAGE_SIZE) || 1;
  const currentPendingRequests = pendingRequests.slice(
    pendingPage * PENDING_PAGE_SIZE,
    (pendingPage + 1) * PENDING_PAGE_SIZE
  );

  useEffect(() => {
    if (pendingPage >= totalPendingPages) {
      setPendingPage(Math.max(0, totalPendingPages - 1));
    }
  }, [pendingRequests.length, totalPendingPages]);

  useFocusEffect(
    React.useCallback(() => {
      // Mở socket ngay khi load Dashboard
      chatSocket.connect();

      fetchDashboardData(false, dateRangeRef.current);
      return () => { };
    }, [])
  );

  const handleIncomingBooking = async (msg) => {
    // Điều hướng tài xế về màn hình Dashboard ngay lập tức nếu họ đang ở màn hình khác (Ví, Profile...)
    navigation.navigate('Dashboard');
    setLoading(true);
    try {
      let meta = {};
      if (msg && msg.metadata) {
        meta = typeof msg.metadata === 'string' ? JSON.parse(msg.metadata) : msg.metadata;
      } else if (msg) {
        meta = msg;
      }

      if (meta.bookingId && meta.tripId) {
        // Đợi thêm 1 chút phòng hờ DB chưa commit xong
        await new Promise(r => setTimeout(r, 1000));

        // Lấy danh sách chuyến đi để gắn kèm thông tin hành trình
        const tripsRes = await apiService.getDriverTrips({ size: 100, page: 0 });
        const tripDetails = tripsRes?.data?.result?.find(t => t.id === meta.tripId);

        // Gọi API lấy trực tiếp booking khách hàng
        const bookingRes = await apiService.getBookingDetail(meta.bookingId);
        const bookingData = bookingRes?.data?.result;

        if (bookingData) {
          const enrichedBooking = { ...bookingData, tripDetails };
          setPendingRequests(prev => {
            if (prev.some(b => String(b.id) === String(enrichedBooking.id))) return prev;
            return [enrichedBooking, ...prev];
          });
        } else {
          fetchDashboardData(true);
        }
      } else {
        fetchDashboardData(true);
      }
    } catch (err) {
      console.warn("Failed to fetch incoming booking directly:", err);
      fetchDashboardData(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let unsubscribe;
    const setup = async () => {
      // Setup Socket
      await notificationSocket.connect();

      unsubscribe = notificationSocket.subscribe(() => {
        // Không hiện Alert popup gây phiền nhiễu (đã có thông báo chuông),
        // chỉ âm thầm làm mới danh sách chờ duyệt / đổi lộ trình / chuyến xe trên Dashboard
        setTimeout(() => fetchDashboardData(true), 600);
      });
    };
    setup();
    return () => { if (unsubscribe) unsubscribe(); };
  }, []);

  const getRevenueTitle = () => {
    if (dateRange.preset === 'THIS_MONTH') {
      return `LỢI NHUẬN THÁNG ${dateRange.startDate.getMonth() + 1}/${dateRange.startDate.getFullYear()}`;
    }
    if (dateRange.preset === 'TODAY') {
      return 'LỢI NHUẬN HÔM NAY';
    }
    if (dateRange.preset === 'LAST_7_DAYS') {
      return 'LỢI NHUẬN 7 NGÀY GẦN NHẤT';
    }
    if (dateRange.preset === 'LAST_MONTH') {
      return `LỢI NHUẬN THÁNG ${dateRange.startDate.getMonth() + 1}/${dateRange.startDate.getFullYear()}`;
    }
    return 'LỢI NHUẬN THEO KHOẢNG NGÀY';
  };

  const handleOpenFilterModal = () => {
    setTempDateRange({ ...dateRange });
    setDatePickerMode(null);
    setShowDateFilterModal(true);
  };

  const handleSelectPreset = (presetKey) => {
    const now = new Date();
    let start, end;
    if (presetKey === 'THIS_MONTH') {
      start = getStartOfMonth(now);
      end = getEndOfMonth(now);
    } else if (presetKey === 'TODAY') {
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    } else if (presetKey === 'LAST_7_DAYS') {
      end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      start = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
      start.setHours(0, 0, 0, 0);
    } else if (presetKey === 'LAST_MONTH') {
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    }
    setTempDateRange({
      startDate: start,
      endDate: end,
      preset: presetKey
    });
    setDatePickerMode(null);
  };

  const handleDateChange = (event, selectedDate) => {
    if (Platform.OS === 'android') {
      setDatePickerMode(null);
    }
    if (selectedDate) {
      if (datePickerMode === 'start') {
        setTempDateRange(prev => ({
          ...prev,
          startDate: selectedDate,
          preset: 'CUSTOM'
        }));
      } else if (datePickerMode === 'end') {
        setTempDateRange(prev => ({
          ...prev,
          endDate: selectedDate,
          preset: 'CUSTOM'
        }));
      }
    }
  };

  const handleResetFilter = () => {
    handleSelectPreset('THIS_MONTH');
  };

  const handleApplyFilter = () => {
    let finalStart = new Date(tempDateRange.startDate);
    let finalEnd = new Date(tempDateRange.endDate);
    if (finalStart > finalEnd) {
      const temp = finalStart;
      finalStart = finalEnd;
      finalEnd = temp;
    }
    const newRange = {
      startDate: finalStart,
      endDate: finalEnd,
      preset: tempDateRange.preset
    };
    setDateRange(newRange);
    setShowDateFilterModal(false);
    setDatePickerMode(null);
    fetchRevenueStats(newRange.startDate, newRange.endDate);
  };

  const fetchRevenueStats = async (start, end) => {
    setStatsLoading(true);
    try {
      const sDateStr = formatYMD(start);
      const eDateStr = formatYMD(end);
      const [statsRes, repRes, profitRes] = await Promise.all([
        apiService.getDriverTrips({ startDate: sDateStr, endDate: eDateStr, size: 500, page: 0 }).catch(() => null),
        apiService.getDriverReputation().catch(() => null),
        apiService.getMyProfitSummary(sDateStr, eDateStr).catch(() => null)
      ]);
      const driverRating = repRes?.data?.result?.driverRating || driverProfile?.rating || 5.0;
      const nextStats = buildDashboardStats(statsRes, profitRes, driverRating);

      setStats(prev => ({
        ...prev,
        ...nextStats
      }));
    } catch (err) {
      console.warn("Failed to fetch revenue stats:", err);
    } finally {
      setStatsLoading(false);
    }
  };

  const fetchTripDebtHistory = async (page = 0) => {
    setDebtHistoryLoading(true);
    setExpandedHistoryTripId(null);
    try {
      let currentProvinceMap = provinceMap;
      if (Object.keys(currentProvinceMap).length === 0) {
        const provRes = await apiService.getAllProvinces().catch(() => null);
        const provList = provRes?.data?.result || provRes?.data || [];
        if (Array.isArray(provList)) {
          currentProvinceMap = Object.fromEntries(provList.map(p => [p.id, p.name]));
          setProvinceMap(currentProvinceMap);
        }
      }

      const tripsRes = await apiService.getDriverTrips({ page, size: 10, status: 'COMPLETED' }).catch(() => null);
      const rawTrips = tripsRes?.data?.result;
      const pageTrips = Array.isArray(rawTrips) ? rawTrips : (rawTrips?.content || []);
      const totalCount = Number(tripsRes?.data?.count) || pageTrips.length;
      const totalPages = Math.max(1, Math.ceil(totalCount / 10));

      // Sắp xếp từ gần đến xa theo giờ khởi hành
      const sortedTrips = [...pageTrips].sort((a, b) => {
        const ta = a.departureTime ? new Date(a.departureTime).getTime() : 0;
        const tb = b.departureTime ? new Date(b.departureTime).getTime() : 0;
        return tb - ta;
      });

      const bookingResults = await Promise.all(
        sortedTrips.map(t => apiService.getBookingsByTripId(t.id).catch(() => null))
      );

      const bookingToTrip = {};
      const allBookingIds = [];
      sortedTrips.forEach((trip, idx) => {
        const bList = bookingResults[idx]?.data?.result || [];
        if (Array.isArray(bList)) {
          bList.forEach(b => {
            if (b?.id) {
              bookingToTrip[b.id] = trip.id;
              allBookingIds.push(b.id);
            }
          });
        }
      });

      let debtTxs = [];
      if (allBookingIds.length > 0) {
        const debtRes = await apiService.getMyDebtTransactions(allBookingIds).catch(() => null);
        debtTxs = debtRes?.data?.result || [];
      }

      const txsByTrip = {};
      if (Array.isArray(debtTxs)) {
        debtTxs.forEach(tx => {
          const tripId = bookingToTrip[tx.bookingId];
          if (!tripId) return;
          if (!txsByTrip[tripId]) txsByTrip[tripId] = [];
          txsByTrip[tripId].push(tx);
        });
      }

      const enrichedTrips = sortedTrips.map(trip => {
        const txs = txsByTrip[trip.id] || [];
        let grossTotal = 0;
        let commissionTotal = 0;
        let offsetTotal = 0;
        let debtAdded = 0;
        let debtReduced = 0;

        txs.forEach(tx => {
          if (tx.type === 'CASH_COMMISSION' || tx.type === 'STRIPE_COMMISSION') {
            grossTotal += Number(tx.grossAmount) || 0;
            commissionTotal += Number(tx.commissionAmount) || 0;
          }
          if (tx.type === 'STRIPE_OFFSET') {
            offsetTotal += Math.abs(Number(tx.debtChange) || 0);
          }
          const dc = Number(tx.debtChange) || 0;
          if (dc > 0) debtAdded += dc;
          else if (dc < 0) debtReduced += Math.abs(dc);
        });

        const netTotal = Math.max(0, grossTotal - commissionTotal - offsetTotal);
        return {
          ...trip,
          startProvinceName: currentProvinceMap[trip.startProvinceId] || trip.startAddressText || 'Điểm đón',
          endProvinceName: currentProvinceMap[trip.endProvinceId] || trip.endAddressText || 'Điểm đến',
          grossTotal,
          commissionTotal,
          offsetTotal,
          netTotal,
          debtAdded,
          debtReduced,
          transactions: txs,
        };
      });

      setDebtHistoryTrips(enrichedTrips);
      setDebtHistoryPage(page);
      setDebtHistoryTotalPages(totalPages);
      setDebtHistoryTotalCount(totalCount);
    } catch (err) {
      console.warn('Failed to fetch trip debt history:', err);
    } finally {
      setDebtHistoryLoading(false);
    }
  };

  const handleOpenDebtHistoryModal = () => {
    setShowDebtHistoryModal(true);
    fetchTripDebtHistory(0);
  };

  const fetchDashboardData = async (isRefresh = false, targetDateRange = dateRangeRef.current) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const sDateStr = formatYMD(targetDateRange.startDate);
      const eDateStr = formatYMD(targetDateRange.endDate);

      // 1. Gọi song song thông tin người dùng, hồ sơ sinh trắc học, chuyến đi, dữ liệu tài chính và thống kê khoảng ngày
      const [userRes, driverRes, res, walletRes, stripeRes, statsRes, repRes, eligibilityRes, profitRes, timeoutsRes] = await Promise.all([
        apiService.getMyUserInfo().catch(() => null),
        // Giữ lại lỗi để phân biệt "chưa có hồ sơ" (404) với lỗi mạng/server tạm thời
        apiService.getMyDriverProfile().catch((err) => ({ error: err })),
        apiService.getDriverTrips({ size: 100, page: 0 }).catch(() => null),
        apiService.getMyWallet().catch(() => null),
        apiService.getStripeAccountStatus().catch(() => null),
        apiService.getDriverTrips({ startDate: sDateStr, endDate: eDateStr, size: 500, page: 0 }).catch(() => null),
        apiService.getDriverReputation().catch(() => null),
        apiService.getMyEligibility().catch(() => null),
        apiService.getMyProfitSummary(sDateStr, eDateStr).catch(() => null),
        apiService.getSystemTimeouts().catch(() => null)
      ]);
      if (walletRes?.data?.result !== undefined) {
        setWalletDebt(Number(walletRes.data.result) || 0);
      }
      if (Number(eligibilityRes?.data?.result?.creditLimit) > 0) {
        setCreditLimit(Number(eligibilityRes.data.result.creditLimit));
      }
      const repData = repRes?.data?.result;
      const eligData = eligibilityRes?.data?.result;
      const timeoutData = timeoutsRes?.data?.result;
      if (repData || eligData || timeoutData) {
        setPolicyInfo((prev) => ({
          ...prev,
          reputationScore: eligData?.reputationScore ?? repData?.reputationScore ?? prev.reputationScore,
          minAcceptScore: eligData?.minAcceptScore ?? prev.minAcceptScore,
          driverRating: repData?.driverRating ?? prev.driverRating,
          effectiveRate: repData?.effectiveRate ?? prev.effectiveRate,
          baseRate: repData?.baseRate ?? prev.baseRate,
          minRate: repData?.minRate ?? prev.minRate,
          maxRate: repData?.maxRate ?? prev.maxRate,
          ratingBenchmark: repData?.ratingBenchmark ?? prev.ratingBenchmark,
          reputationBenchmark: repData?.reputationBenchmark ?? prev.reputationBenchmark,
          discount: repData?.discount ?? prev.discount,
          tripUnstartedAutoCancelMinutes: timeoutData?.TRIP_UNSTARTED_AUTO_CANCEL_TIMEOUT ?? prev.tripUnstartedAutoCancelMinutes,
          tripAutoCompleteMinutes: timeoutData?.TRIP_AUTO_COMPLETE_TIMEOUT ?? prev.tripAutoCompleteMinutes,
          bookingDriverApprovalMinutes: timeoutData?.BOOKING_DRIVER_APPROVAL_TIMEOUT ?? prev.bookingDriverApprovalMinutes,
          bookingModificationResponseMinutes: timeoutData?.BOOKING_MODIFICATION_RESPONSE_TIMEOUT ?? prev.bookingModificationResponseMinutes,
        }));
      }
      if (stripeRes?.data?.result) {
        setStripeStatus(stripeRes.data.result);
      }
      if (userRes?.data?.result) {
        setDriverInfo(userRes.data.result);
      }
      if (driverRes?.data?.result) {
        const dProfile = driverRes.data.result;
        setDriverProfile(dProfile);

        // Bảo vệ route: Nếu chưa duyệt hoặc chưa eKYC thì không cho ở lại Dashboard
        if (dProfile.status !== 'APPROVED' || !dProfile.isFaceEnrolled) {
          navigation.reset({ index: 0, routes: [{ name: 'DriverOnboarding' }] });
          return;
        }
      } else if (isDriverProfileMissing(driverRes?.error)) {
        // Server xác nhận chưa có hồ sơ -> đá về Onboarding
        navigation.reset({ index: 0, routes: [{ name: 'DriverOnboarding' }] });
        return;
      } else {
        // Lỗi mạng / timeout / server tạm thời: giữ nguyên màn hình, lần làm mới sau sẽ tải lại
        console.log('[Dashboard] Không tải được hồ sơ tài xế, giữ nguyên màn hình:', driverRes?.error?.message);
      }

      // Xử lý thống kê khoảng ngày
      const driverRating = repRes?.data?.result?.driverRating || driverRes?.data?.result?.rating || 5.0;
      setStats(buildDashboardStats(statsRes, profitRes, driverRating));

      const rawTrips = res?.data?.result;
      const trips = Array.isArray(rawTrips) ? rawTrips : (rawTrips?.content || []);

      // De-duplicate trips list to avoid duplicate keys and duplicate queries
      const uniqueTrips = [];
      const seenTripIds = new Set();
      for (const t of trips) {
        if (t && t.id && !seenTripIds.has(String(t.id))) {
          seenTripIds.add(String(t.id));
          uniqueTrips.push(t);
        }
      }

      const now = new Date();
      // Lấy tối đa 3 chuyến đi sắp tới gần nhất (sắp xếp tăng dần theo giờ khởi hành)
      const validUpcomingTrips = uniqueTrips
        .filter(t => {
          const status = (t.status || '').toUpperCase();
          const tripDate = new Date(t.departureTime);
          return tripDate > now && (status === 'OPEN' || status === 'FULL' || status === 'STARTED');
        })
        .sort((a, b) => new Date(a.departureTime) - new Date(b.departureTime))
        .slice(0, 3);

      setUpcomingTrips(validUpcomingTrips);

      // 2. Gọi song song các request booking và modification cho tất cả chuyến xe đang mở
      const activeTripsList = uniqueTrips.filter(t => t.status === 'OPEN' || t.status === 'FULL');
      if (activeTripsList.length > 0) {
        const tripBookedSeatsMap = {};
        const [bookingResponses, modResponses] = await Promise.all([
          Promise.all(
            activeTripsList.map(trip =>
              apiService.getBookingsByTripId(trip.id)
                .then(bookingRes => {
                  const bookings = bookingRes?.data?.result || [];
                  const approved = bookings.filter(b => ['CONFIRMED', 'COMPLETED'].includes(b.status));
                  const bookedSeats = approved.reduce((sum, b) => sum + (b.seatCount || 1), 0);
                  tripBookedSeatsMap[trip.id] = bookedSeats;
                  const waiting = bookings.filter(b => b.status === 'WAITING_DRIVER_APPROVAL');
                  return waiting.map(b => ({ ...b, tripDetails: trip }));
                })
                .catch(() => [])
            )
          ),
          Promise.all(
            activeTripsList.map(trip =>
              apiService.getPendingModificationsByTrip(trip.id)
                .then(modRes => {
                  const mods = modRes?.data?.result || [];
                  return mods.map(m => ({ ...m, tripDetails: trip }));
                })
                .catch(() => [])
            )
          )
        ]);
        setDashboardTripSeats(tripBookedSeatsMap);

        // De-duplicate bookings list by id
        const uniqueBookings = [];
        const seenBookingIds = new Set();
        for (const b of bookingResponses.flat()) {
          if (b && b.id && !seenBookingIds.has(String(b.id))) {
            seenBookingIds.add(String(b.id));
            uniqueBookings.push(b);
          }
        }
        setPendingRequests(uniqueBookings);

        // De-duplicate modifications list by id
        const uniqueMods = [];
        const seenModIds = new Set();
        for (const m of modResponses.flat()) {
          if (m && m.id && !seenModIds.has(String(m.id))) {
            seenModIds.add(String(m.id));
            uniqueMods.push(m);
          }
        }
        setPendingModifications(uniqueMods);
      } else {
        setDashboardTripSeats({});
        setPendingRequests([]);
        setPendingModifications([]);
      }

    } catch (error) {
      console.log('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  if (loading && !refreshing) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  const handleApprove = async (bookingId) => {
    if (!driverProfile?.isFaceEnrolled) {
      Alert.alert(
        'Yêu cầu đăng ký sinh trắc học',
        'Bạn cần hoàn thành đăng ký khuôn mặt (eKYC) trước khi duyệt nhận khách.',
        [
          { text: 'Để sau', style: 'cancel' },
          { text: 'Đăng ký ngay', onPress: () => navigation.navigate('DriverOnboarding') }
        ]
      );
      return;
    }

    setActionLoading(true);
    try {
      await apiService.approveBooking(bookingId);
      await fetchDashboardData(true);
      setResultModal({ type: 'success', bookingId });
    } catch (e) {
      const errorCode = e.response?.data?.code;
      const errorMessage = e.response?.data?.message || '';
      if (errorCode === 6001 || errorCode === 8001 || errorMessage.includes('ACCOUNT_BLOCKED_DUE_TO_DEBT')) {
        setResultModal({ type: 'debt', bookingId });
      } else {
        setResultModal({ type: 'error', message: errorMessage || 'Không thể nhận chuyến lúc này' });
      }
      console.log('Approve Error', e);
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async (bookingId) => {
    setActionLoading(true);
    try {
      await apiService.rejectBooking(bookingId);
      await fetchDashboardData(true);
      setResultModal({ type: 'reject', bookingId });
    } catch (e) {
      console.log('Reject Error', e);
    } finally {
      setActionLoading(false);
    }
  };

  const handleApproveModification = async (modId) => {
    setActionLoading(true);
    try {
      await apiService.approveBookingModification(modId);
      await fetchDashboardData(true);
      setResultModal({
        type: 'mod_approved',
        message: 'Đã chấp thuận đổi lộ trình. Điểm đón/trả của hành khách đã được cập nhật thành công!'
      });
    } catch (e) {
      console.log('Approve Modification Error', e);
      const errMsg = e.response?.data?.message || 'Không thể phê duyệt đổi lộ trình lúc này.';
      setResultModal({ type: 'error', message: errMsg });
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenRejectModification = (mod) => {
    setRejectingMod(mod);
    setRejectReason('Lệch cung đường di chuyển quá xa');
    setShowRejectModModal(true);
  };

  const handleConfirmRejectModification = async () => {
    if (!rejectingMod) return;
    setActionLoading(true);
    try {
      await apiService.rejectBookingModification(rejectingMod.id, rejectReason || 'Không thuận đường di chuyển');
      setShowRejectModModal(false);
      setRejectingMod(null);
      await fetchDashboardData(true);
      setResultModal({
        type: 'mod_rejected',
        message: 'Đã từ chối yêu cầu đổi lộ trình. Khách hàng vẫn áp dụng lộ trình ban đầu.'
      });
    } catch (e) {
      console.log('Reject Modification Error', e);
      const errMsg = e.response?.data?.message || 'Không thể từ chối yêu cầu lúc này.';
      setResultModal({ type: 'error', message: errMsg });
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER TÀI XẾ (NHỎ GỌN) */}
      <View style={styles.header}>
        <View style={styles.headerTextContainer}>
          <Text style={styles.greetingText}>Ngày mới tốt lành,</Text>
          <Text style={styles.nameText}>{driverInfo?.fullName || 'Tài xế'}</Text>
        </View>
        <TouchableOpacity style={styles.avatarContainer} activeOpacity={0.8} onPress={() => navigation.navigate('Profile')}>
          {driverInfo?.avatarUrl ? (
            <Image source={{ uri: resolveImageUrl(driverInfo.avatarUrl) }} style={styles.avatar} />
          ) : (
            <Text style={styles.avatarLetter}>{(driverInfo?.fullName || 'T')[0].toUpperCase()}</Text>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => fetchDashboardData(true, dateRangeRef.current)} tintColor={COLORS.primary} />}
      >

        {/* SMART FINANCIAL ALERT BANNERS (REQ-P3-04 & REQ-P3-06) */}
        {stripeStatus && stripeStatus.status !== 'ACTIVE' && (
          <TouchableOpacity
            style={styles.smartAlertBannerWarning}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('Wallet')}
          >
            <View style={styles.smartAlertIconCircle}>
              <Ionicons name="card-outline" size={20} color="#6366F1" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.smartAlertTitle}>Liên kết tài khoản Stripe Express</Text>
              <Text style={styles.smartAlertDesc}>
                Khách hàng hiện chưa thể trả thẻ trên xe của bạn. Bấm để liên kết ngay trong 1 phút!
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#6366F1" />
          </TouchableOpacity>
        )}

        {walletDebt >= creditLimit * 0.8 && (
          <TouchableOpacity
            style={walletDebt >= creditLimit ? styles.smartAlertBannerDanger : styles.smartAlertBannerAmber}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('Wallet')}
          >
            <View style={[styles.smartAlertIconCircle, { backgroundColor: walletDebt >= creditLimit ? '#FEE2E2' : '#FEF3C7' }]}>
              <Ionicons
                name={walletDebt >= creditLimit ? 'lock-closed' : 'warning'}
                size={20}
                color={walletDebt >= creditLimit ? '#EF4444' : '#F59E0B'}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.smartAlertTitle, { color: walletDebt >= creditLimit ? '#B91C1C' : '#92400E' }]}>
                {walletDebt >= creditLimit ? 'Tài khoản bị tạm khóa nhận chuyến' : `Dư nợ sắp chạm hạn mức ${Number(creditLimit).toLocaleString('vi-VN')}đ`}
              </Text>
              <Text style={[styles.smartAlertDesc, { color: walletDebt >= creditLimit ? '#991B1B' : '#78350F' }]}>
                Dư nợ hiện tại: {Number(walletDebt).toLocaleString('vi-VN')} đ. Bấm để thanh toán nợ ngay.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={walletDebt >= creditLimit ? '#EF4444' : '#F59E0B'} />
          </TouchableOpacity>
        )}



        {/* THẺ DOANH THU & HIỆU SUẤT TỔNG HỢP */}
        <View style={styles.revenueCard}>
          {/* Header Row: Label & Nút Lịch sử công nợ từng chuyến */}
          <View style={styles.revenueTop}>
            <Text style={styles.revenueLabel} numberOfLines={1}>{getRevenueTitle()}</Text>
            <TouchableOpacity style={styles.walletBtn} onPress={handleOpenDebtHistoryModal} activeOpacity={0.8}>
              <Ionicons name="receipt-outline" size={14} color={COLORS.primary} style={{ marginRight: 4 }} />
              <Text style={styles.walletBtnText}>Lịch sử</Text>
              <Ionicons name="chevron-forward" size={14} color={COLORS.primary} />
            </TouchableOpacity>
          </View>

          {/* Net Profit Amount */}
          <Text style={styles.netCaption}>Thực nhận</Text>
          <View style={styles.revenueValueRow}>
            <Text style={styles.revenueValue}>{formatMoney(stats.netProfit)}</Text>
            {statsLoading && (
              <ActivityIndicator size="small" color="#FFF" style={{ marginLeft: 10, alignSelf: 'center' }} />
            )}
          </View>

          <View style={styles.revenueBreakdownRow}>
            <View style={styles.revenueBreakdownItem}>
              <Text style={styles.revenueBreakdownLabel}>Doanh thu</Text>
              <Text style={styles.revenueBreakdownVal}>{formatMoney(stats.totalRevenue)}</Text>
            </View>
            <View style={styles.revenueBreakdownDivider} />
            <View style={styles.revenueBreakdownItem}>
              <Text style={styles.revenueBreakdownLabel}>Hoa hồng</Text>
              <Text style={styles.revenueBreakdownVal}>−{formatMoney(stats.totalCommission)}</Text>
            </View>
            <View style={styles.revenueBreakdownDivider} />
            <View style={styles.revenueBreakdownItem}>
              <Text style={styles.revenueBreakdownLabel}>Cấn trừ</Text>
              <Text style={styles.revenueBreakdownVal}>
                {stats.totalOffset > 0 ? `−${formatMoney(stats.totalOffset)}` : '0 đ'}
              </Text>
            </View>
          </View>

          {/* Date Filter Badge Row (Nhấn vào để mở Modal lọc khoảng ngày) */}
          <View style={styles.dateFilterRow}>
            <TouchableOpacity
              style={styles.dateRangeBadge}
              onPress={handleOpenFilterModal}
              activeOpacity={0.8}
            >
              <Ionicons name="calendar-outline" size={13} color="#FFF" />
              <Text style={styles.dateRangeBadgeText}>
                {formatDisplayDate(dateRange.startDate)} - {formatDisplayDate(dateRange.endDate)}
              </Text>
              <View style={styles.filterBadgePill}>
                <Ionicons name="funnel-outline" size={11} color="#FFF" />
                <Text style={styles.filterBadgePillText}>Lọc ngày</Text>
              </View>
            </TouchableOpacity>
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Ionicons name="car" size={18} color="#FFF" />
              <View style={styles.statInfo}>
                <Text style={styles.statVal}>{stats.tripsCompleted}</Text>
                <Text style={styles.statDesc}>Chuyến xong</Text>
              </View>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statBox}>
              <Ionicons name="people" size={18} color="#FFF" />
              <View style={styles.statInfo}>
                <Text style={styles.statVal}>{stats.totalPassengers}</Text>
                <Text style={styles.statDesc}>Khách chở</Text>
              </View>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statBox}>
              <Ionicons name="star" size={18} color="#FFD700" />
              <View style={styles.statInfo}>
                <Text style={styles.statVal}>{stats.rating || '5.0'}</Text>
                <Text style={styles.statDesc}>Đánh giá</Text>
              </View>
            </View>
          </View>
        </View>

        {/* LƯỚI TÍNH NĂNG NHANH (QUICK ACTIONS) */}
        <View style={styles.quickActions}>
          <TouchableOpacity style={styles.actionItem} onPress={() => navigation.navigate('Wallet')}>
            <View style={[styles.actionIconBox, { backgroundColor: 'rgba(16, 185, 129, 0.1)' }]}>
              <Ionicons name="wallet" size={24} color={COLORS.success} />
            </View>
            <Text style={styles.actionText}>Ví tài xế</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionItem} onPress={() => navigation.navigate('DriverTrips')}>
            <View style={[styles.actionIconBox, { backgroundColor: 'rgba(245, 158, 11, 0.1)' }]}>
              <Ionicons name="time" size={24} color={COLORS.warning} />
            </View>
            <Text style={styles.actionText}>Lịch sử</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionItem} onPress={() => setShowSupportModal(true)}>
            <View style={[styles.actionIconBox, { backgroundColor: 'rgba(239, 68, 68, 0.1)' }]}>
              <Ionicons name="headset" size={24} color={COLORS.error} />
            </View>
            <Text style={styles.actionText}>Hỗ trợ</Text>
          </TouchableOpacity>
        </View>

        {/* CHUYẾN ĐI TIẾP THEO (TỐI ĐA 3 CHUYẾN) */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            Chuyến đi tiếp theo
          </Text>
          <TouchableOpacity onPress={() => navigation.navigate('DriverTrips')}>
            <Text style={styles.seeAllText}>Tất cả</Text>
          </TouchableOpacity>
        </View>

        {upcomingTrips.length > 0 ? (
          upcomingTrips.map((trip, idx) => {
            const tripDate = new Date(trip.departureTime);
            const timeStr = tripDate.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
            const dateStr = tripDate.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
            const isStarted = (trip.status || '').toUpperCase() === 'STARTED';

            return (
              <View key={`upcoming-${trip.id || idx}-${idx}`} style={styles.ticketCard}>
                <View style={styles.ticketHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="time" size={16} color={COLORS.text} />
                    <Text style={styles.ticketTime}>
                      {timeStr} • {dateStr}
                    </Text>
                  </View>
                  <View style={[styles.ticketBadge, isStarted && { backgroundColor: 'rgba(14,165,233,0.1)' }]}>
                    <Text style={[styles.ticketBadgeText, isStarted && { color: COLORS.primary }]}>
                      {isStarted ? 'ĐANG CHẠY' : 'SẮP KHỞI HÀNH'}
                    </Text>
                  </View>
                </View>

                <View style={styles.ticketBody}>
                  <View style={styles.routeItem}>
                    <View style={[styles.routeDot, { backgroundColor: COLORS.primary }]} />
                    <Text style={styles.routeText} numberOfLines={1}>{trip.startAddressText}</Text>
                  </View>
                  <View style={styles.routeLine} />
                  <View style={styles.routeItem}>
                    <View style={[styles.routeDot, { backgroundColor: COLORS.error }]} />
                    <Text style={styles.routeText} numberOfLines={1}>{trip.endAddressText}</Text>
                  </View>
                </View>

                <View style={styles.ticketDividerWrap}>
                  <View style={styles.ticketNotchLeft} />
                  <View style={styles.ticketDashedLine} />
                  <View style={styles.ticketNotchRight} />
                </View>

                <View style={styles.ticketFooter}>
                  <View style={styles.ticketMeta}>
                    <Text style={styles.ticketMetaLabel}>TÌNH TRẠNG</Text>
                    <Text style={styles.ticketMetaValue}>
                      {dashboardTripSeats[trip.id] !== undefined
                        ? dashboardTripSeats[trip.id]
                        : Math.max((trip.seatTotal || 0) - (trip.seatAvailable || 0), 0)}/{trip.seatTotal || 0} ghế đã đặt
                    </Text>
                  </View>
                  <TouchableOpacity style={styles.detailBtn} onPress={() => navigation.navigate('DriverTrips')}>
                    <Text style={styles.detailBtnText}>{isStarted ? 'Chi tiết' : 'Bắt đầu'}</Text>
                    <Ionicons name="arrow-forward" size={16} color={COLORS.background} />
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        ) : (
          <TouchableOpacity
            style={styles.emptyTicket}
            activeOpacity={0.8}
            onPress={async () => {
              // Lấy trạng thái xe từ /vehicles/me giống CreateTripScreen.
              // (/drivers/me trả DriverResponse phẳng, không có object `vehicle` nên không dùng được ở đây.)
              let v = null;
              try {
                const vehicleRes = await apiService.getMyVehicle();
                v = vehicleRes?.data?.result ?? null;
              } catch (e) {
                // Lỗi mạng: vẫn cho vào màn tạo chuyến, màn đó tự kiểm tra lại khi gửi
                navigation.navigate('CreateTrip');
                return;
              }
              if (!v || !v.isVerified || !v.isActive) {
                Alert.alert(
                  'Chưa thể tạo chuyến',
                  'Phương tiện của bạn chưa được duyệt hoặc chưa kích hoạt hoạt động. Vui lòng kiểm tra lại trạng thái xe.',
                  [
                    { text: 'Đóng', style: 'cancel' },
                    { text: 'Xem xe của tôi', onPress: () => navigation.navigate('Profile', { openVehicleModal: true }) }
                  ]
                );
                return;
              }
              navigation.navigate('CreateTrip');
            }}
          >
            <View style={styles.emptyIconCircle}>
              <Ionicons name="add" size={32} color={COLORS.primary} />
            </View>
            <Text style={styles.emptyTicketTitle}>Chưa có chuyến đi nào</Text>
            <Text style={styles.emptyTicketSub}>Tạo ngay chuyến đi mới để bắt đầu nhận khách</Text>
          </TouchableOpacity>
        )}

        {/* CẢNH BÁO YÊU CẦU ĐỔI LỘ TRÌNH TỪ KHÁCH HÀNG */}
        {pendingModifications.length > 0 && (
          <View style={[styles.pendingSection, { marginTop: 24 }]}>
            <View style={styles.modSectionHeaderRow}>
              <View style={styles.modSectionBadge}>
                <Ionicons name="swap-horizontal" size={16} color="#B45309" />
              </View>
              <Text style={styles.pendingModTitle}>YÊU CẦU ĐỔI LỘ TRÌNH ({pendingModifications.length})</Text>
            </View>

            {pendingModifications.map((mod, idx) => {
              const expireDate = mod.expiresAt ? new Date(mod.expiresAt) : null;
              const fallbackMins = policyInfo?.bookingModificationResponseMinutes || 15;
              const expireText = expireDate ? expireDate.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : `${fallbackMins} phút`;

              return (
                <View key={`mod-${mod.id || idx}-${idx}`} style={styles.pendingModCard}>
                  {/* Header */}
                  <View style={styles.pendingModHeader}>
                    <View style={styles.modTimerRow}>
                      <Ionicons name="time" size={14} color="#D97706" />
                      <Text style={styles.pendingModTimer}>Chờ duyệt (Hết hạn lúc {expireText})</Text>
                    </View>
                    <View style={styles.modCodeBadge}>
                      <Text style={styles.modCodeBadgeText}>MÃ: {(mod.bookingId || '').substring(0, 8).toUpperCase()}</Text>
                    </View>
                  </View>

                  {/* Body: Before vs After Comparison */}
                  <View style={styles.pendingModBody}>
                    {(mod.newPassengerName || mod.newPassengerPhone) && (
                      <View style={styles.modPassengerInfo}>
                        <Ionicons name="person-circle-outline" size={16} color={COLORS.primary} />
                        <Text style={styles.modPassengerName}>{mod.newPassengerName || 'Hành khách'}</Text>
                        {!!mod.newPassengerPhone && (
                          <Text style={styles.modPassengerPhone}> • {mod.newPassengerPhone}</Text>
                        )}
                      </View>
                    )}

                    {/* Diff: Pickup Comparison */}
                    <View style={styles.diffBox}>
                      <View style={styles.diffHeaderRow}>
                        <Ionicons name="location" size={15} color={COLORS.primary} />
                        <Text style={styles.diffSectionTitle}>ĐIỂM ĐÓN</Text>
                      </View>
                      <View style={styles.diffItemOld}>
                        <Text style={styles.diffLabelOld}>Cũ:</Text>
                        <Text style={styles.diffTextOld} numberOfLines={2}>
                          {mod.oldPickupAddressText || 'Địa chỉ cũ'}
                        </Text>
                      </View>
                      <View style={styles.diffItemNew}>
                        <Ionicons name="arrow-forward" size={14} color={COLORS.success} style={{ marginTop: 2, marginRight: 4 }} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.diffLabelNew}>Mới đề xuất:</Text>
                          <Text style={styles.diffTextNew} numberOfLines={2}>
                            {mod.newPickupAddressText}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Diff: Dropoff Comparison */}
                    <View style={[styles.diffBox, { marginTop: 10 }]}>
                      <View style={styles.diffHeaderRow}>
                        <Ionicons name="flag" size={15} color={COLORS.warning} />
                        <Text style={[styles.diffSectionTitle, { color: COLORS.warning }]}>ĐIỂM TRẢ</Text>
                      </View>
                      <View style={styles.diffItemOld}>
                        <Text style={styles.diffLabelOld}>Cũ:</Text>
                        <Text style={styles.diffTextOld} numberOfLines={2}>
                          {mod.oldDropoffAddressText || 'Địa chỉ cũ'}
                        </Text>
                      </View>
                      <View style={styles.diffItemNew}>
                        <Ionicons name="arrow-forward" size={14} color={COLORS.success} style={{ marginTop: 2, marginRight: 4 }} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.diffLabelNew}>Mới đề xuất:</Text>
                          <Text style={styles.diffTextNew} numberOfLines={2}>
                            {mod.newDropoffAddressText}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Customer note / reason */}
                    {!!mod.newNote && (
                      <View style={styles.modNoteBox}>
                        <Ionicons name="chatbubble-ellipses-outline" size={14} color="#64748B" />
                        <Text style={styles.modNoteText}>Khách nhắn: "{mod.newNote}"</Text>
                      </View>
                    )}
                  </View>

                  {/* Actions */}
                  <View style={styles.pendingModActions}>
                    <TouchableOpacity
                      style={styles.btnModReject}
                      onPress={() => handleOpenRejectModification(mod)}
                      disabled={actionLoading}
                    >
                      <Text style={styles.btnModRejectText}>TỪ CHỐI</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.btnModApprove}
                      onPress={() => handleApproveModification(mod.id)}
                      disabled={actionLoading}
                    >
                      <Ionicons name="checkmark" size={16} color="#fff" />
                      <Text style={styles.btnModApproveText}>ĐỒNG Ý ĐỔI</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* CẢNH BÁO YÊU CẦU CHỜ DUYỆT (DI CHUYỂN XUỐNG DƯỚI) */}
        {pendingRequests.length > 0 && (
          <View style={[styles.pendingSection, { marginTop: 24 }]}>
            <View style={styles.pendingHeaderRow}>
              <Text style={styles.pendingTitle}>YÊU CẦU ĐẶT XE MỚI ({pendingRequests.length})</Text>
              {totalPendingPages > 1 && (
                <View style={styles.pendingPaginationWrap}>
                  <TouchableOpacity
                    style={[styles.pendingPageBtn, pendingPage === 0 && styles.pendingPageBtnDisabled]}
                    onPress={() => setPendingPage(p => Math.max(0, p - 1))}
                    disabled={pendingPage === 0}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons
                      name="chevron-back"
                      size={16}
                      color={pendingPage === 0 ? '#CBD5E1' : COLORS.primary}
                    />
                  </TouchableOpacity>
                  <Text style={styles.pendingPageText}>
                    {pendingPage + 1}/{totalPendingPages}
                  </Text>
                  <TouchableOpacity
                    style={[styles.pendingPageBtn, pendingPage >= totalPendingPages - 1 && styles.pendingPageBtnDisabled]}
                    onPress={() => setPendingPage(p => Math.min(totalPendingPages - 1, p + 1))}
                    disabled={pendingPage >= totalPendingPages - 1}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color={pendingPage >= totalPendingPages - 1 ? '#CBD5E1' : COLORS.primary}
                    />
                  </TouchableOpacity>
                </View>
              )}
            </View>
            {currentPendingRequests.map((req, idx) => (
              <View key={`pending-${req.id || idx}-${idx}`} style={styles.pendingCard}>
                <View style={styles.pendingHeader}>
                  <Text style={styles.pendingTimer}>
                    ⏱️ {formatExpireTime(req.expiresAt, req.tripDetails?.departureTime)}
                  </Text>
                  {/* Đã bỏ phương thức thanh toán theo yêu cầu */}
                </View>
                <View style={styles.pendingBody}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      {req.userAvatar ? (
                        <Image source={{ uri: resolveImageUrl(req.userAvatar) }} style={{ width: 32, height: 32, borderRadius: 16 }} />
                      ) : (
                        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center' }}>
                          <Text style={{ color: '#fff', fontSize: 14, fontWeight: 'bold' }}>
                            {(req.userName || 'K')[0].toUpperCase()}
                          </Text>
                        </View>
                      )}
                      <View>
                        <Text style={{ fontSize: 14, fontWeight: 'bold', color: COLORS.text }}>
                          {req.userName || 'Khách hàng'}
                        </Text>
                        <Text style={{ fontSize: 11, color: COLORS.textMuted }}>ID: {req.bookingCode || req.customerId?.substring(0, 6)}</Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.pendingRoute}>
                    {(() => {
                      const pWard = req.tripDetails?.stops?.find(s => String(s.wardId) === String(req.pickupWardId))?.addressText || '';
                      const dWard = req.tripDetails?.stops?.find(s => String(s.wardId) === String(req.dropoffWardId))?.addressText || '';
                      const startProv = req.tripDetails?.startAddressText || '';
                      const endProv = req.tripDetails?.endAddressText || '';
                      return (
                        <>
                          <View style={styles.routeRow}>
                            <View style={[styles.routeDotLine, { backgroundColor: COLORS.primary }]} />
                            <View style={{ flex: 1 }}>
                              {(startProv || pWard) && (
                                <Text style={{ fontSize: 11, color: COLORS.primary, fontWeight: 'bold', marginBottom: 2 }}>
                                  {pWard ? `${pWard}, ` : ''}{startProv}
                                </Text>
                              )}
                              <Text style={styles.pendingRouteText} numberOfLines={2}>
                                <Text style={{ fontWeight: 'bold' }}>Đón: </Text>{req.pickupAddressText || req.tripDetails?.startAddressText || 'Chưa cập nhật'}
                              </Text>
                            </View>
                          </View>
                          <View style={styles.routeDivider} />
                          <View style={styles.routeRow}>
                            <View style={[styles.routeDotLine, { backgroundColor: COLORS.error }]} />
                            <View style={{ flex: 1 }}>
                              {(endProv || dWard) && (
                                <Text style={{ fontSize: 11, color: COLORS.error, fontWeight: 'bold', marginBottom: 2 }}>
                                  {dWard ? `${dWard}, ` : ''}{endProv}
                                </Text>
                              )}
                              <Text style={styles.pendingRouteText} numberOfLines={2}>
                                <Text style={{ fontWeight: 'bold' }}>Trả: </Text>{req.dropoffAddressText || req.tripDetails?.endAddressText || 'Chưa cập nhật'}
                              </Text>
                            </View>
                          </View>
                        </>
                      );
                    })()}
                  </View>

                  <View style={[styles.noteBox, !req.note && { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' }]}>
                    <Ionicons name="chatbubble-ellipses-outline" size={14} color={req.note ? '#D97706' : COLORS.textMuted} />
                    <Text style={[styles.noteText, !req.note && { color: COLORS.textMuted, fontStyle: 'italic' }]} numberOfLines={2}>
                      Ghi chú: {req.note ? req.note : 'Không có ghi chú'}
                    </Text>
                  </View>

                  <View style={styles.pendingMetaBox}>
                    <View style={styles.metaItem}>
                      <Ionicons name="people-outline" size={16} color={COLORS.primary} />
                      <Text style={styles.metaText}>{req.seatCount || 1} ghế</Text>
                    </View>
                    <View style={styles.metaItem}>
                      <Ionicons name="cash-outline" size={16} color={COLORS.success} />
                      <Text style={[styles.metaText, { color: COLORS.success, fontWeight: 'bold' }]}>
                        {formatMoney(req.totalAmount)}
                      </Text>
                    </View>
                  </View>
                </View>
                <View style={styles.pendingActions}>
                  <TouchableOpacity style={styles.btnReject} onPress={() => handleReject(req.id)} disabled={actionLoading}>
                    <Text style={styles.btnRejectText}>TỪ CHỐI</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.btnApprove} onPress={() => handleApprove(req.id)} disabled={actionLoading}>
                    <Text style={styles.btnApproveText}>NHẬN CHUYẾN</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}

      </ScrollView>

      {/* MODAL KẾT QUẢ CHẤP NHẬN / HỦY */}
      <Modal visible={!!resultModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.resultModal}>
            {resultModal?.type === 'success' && (
              <>
                <View style={[styles.resultIconWrap, { backgroundColor: 'rgba(16,185,129,0.12)' }]}>
                  <Ionicons name="checkmark-circle" size={56} color={COLORS.success} />
                </View>
                <Text style={styles.resultTitle}>Nhận chuyến thành công!</Text>
                <Text style={styles.resultDesc}>Bạn đã tiếp nhận yêu cầu đặt xe. Hãy nhắn tin để xác nhận điểm đón với khách hàng nhé.</Text>
                <View style={styles.resultActions}>
                  <TouchableOpacity style={styles.resultBtnSecondary} onPress={() => setResultModal(null)}>
                    <Text style={styles.resultBtnSecondaryText}>Đóng</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.resultBtnPrimary, { backgroundColor: COLORS.success }]} onPress={() => { setResultModal(null); navigation.navigate('Chat', { bookingId: resultModal.bookingId }); }}>
                    <Ionicons name="chatbubble-ellipses" size={16} color="#fff" />
                    <Text style={styles.resultBtnPrimaryText}>Nhắn tin ngay</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
            {resultModal?.type === 'reject' && (
              <>
                <View style={[styles.resultIconWrap, { backgroundColor: 'rgba(100,116,139,0.12)' }]}>
                  <Ionicons name="close-circle" size={56} color={COLORS.textMuted} />
                </View>
                <Text style={styles.resultTitle}>Đã hủy yêu cầu</Text>
                <Text style={styles.resultDesc}>Bạn đã từ chối yêu cầu đặt xe này. Khách hàng sẽ được thông báo và tìm tài xế khác.</Text>
                <View style={styles.resultActions}>
                  <TouchableOpacity style={[styles.resultBtnPrimary, { backgroundColor: COLORS.textMuted }]} onPress={() => setResultModal(null)}>
                    <Text style={styles.resultBtnPrimaryText}>Đã hiểu</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
            {resultModal?.type === 'debt' && (
              <>
                <View style={[styles.resultIconWrap, { backgroundColor: 'rgba(245,158,11,0.12)' }]}>
                  <Ionicons name="warning" size={56} color={COLORS.warning} />
                </View>
                <Text style={styles.resultTitle}>Tạm khóa nhận chuyến</Text>
                <Text style={styles.resultDesc}>Dư nợ hoa hồng của bạn đã chạm hạn mức {Number(creditLimit).toLocaleString('vi-VN')}đ. Vui lòng thanh toán để tiếp tục hoạt động.</Text>
                <View style={styles.resultActions}>
                  <TouchableOpacity style={styles.resultBtnSecondary} onPress={() => setResultModal(null)}>
                    <Text style={styles.resultBtnSecondaryText}>Đóng</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.resultBtnPrimary, { backgroundColor: COLORS.warning }]} onPress={() => { setResultModal(null); navigation.navigate('Wallet'); }}>
                    <Ionicons name="wallet" size={16} color="#fff" />
                    <Text style={styles.resultBtnPrimaryText}>Đi tới Ví</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
            {resultModal?.type === 'mod_approved' && (
              <>
                <View style={[styles.resultIconWrap, { backgroundColor: 'rgba(16,185,129,0.12)' }]}>
                  <Ionicons name="checkmark-circle" size={56} color={COLORS.success} />
                </View>
                <Text style={styles.resultTitle}>Cập nhật lộ trình thành công!</Text>
                <Text style={styles.resultDesc}>{resultModal?.message}</Text>
                <View style={styles.resultActions}>
                  <TouchableOpacity style={[styles.resultBtnPrimary, { backgroundColor: COLORS.success }]} onPress={() => setResultModal(null)}>
                    <Text style={styles.resultBtnPrimaryText}>Đã hiểu</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
            {resultModal?.type === 'mod_rejected' && (
              <>
                <View style={[styles.resultIconWrap, { backgroundColor: 'rgba(100,116,139,0.12)' }]}>
                  <Ionicons name="close-circle" size={56} color={COLORS.textMuted} />
                </View>
                <Text style={styles.resultTitle}>Đã từ chối đổi lộ trình</Text>
                <Text style={styles.resultDesc}>{resultModal?.message}</Text>
                <View style={styles.resultActions}>
                  <TouchableOpacity style={[styles.resultBtnPrimary, { backgroundColor: COLORS.textMuted }]} onPress={() => setResultModal(null)}>
                    <Text style={styles.resultBtnPrimaryText}>Đã hiểu</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
            {resultModal?.type === 'error' && (
              <>
                <View style={[styles.resultIconWrap, { backgroundColor: 'rgba(239,68,68,0.12)' }]}>
                  <Ionicons name="alert-circle" size={56} color={COLORS.error} />
                </View>
                <Text style={styles.resultTitle}>Đã có lỗi xảy ra</Text>
                <Text style={styles.resultDesc}>{resultModal?.message || 'Không thể nhận chuyến lúc này. Vui lòng thử lại.'}</Text>
                <View style={styles.resultActions}>
                  <TouchableOpacity style={[styles.resultBtnPrimary, { backgroundColor: COLORS.error }]} onPress={() => setResultModal(null)}>
                    <Text style={styles.resultBtnPrimaryText}>Đóng</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* MODAL TỪ CHỐI ĐỔI LỘ TRÌNH */}
      <Modal visible={showRejectModModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.rejectModalContainer}>
            <View style={styles.rejectModalHeader}>
              <Text style={styles.rejectModalTitle}>Từ chối đổi lộ trình</Text>
              <TouchableOpacity onPress={() => setShowRejectModModal(false)}>
                <Ionicons name="close" size={22} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <Text style={styles.rejectModalDesc}>
              Vui lòng chọn lý do từ chối để thông báo tới khách hàng:
            </Text>

            {['Lệch cung đường di chuyển quá xa', 'Sắp đến giờ xe khởi hành', 'Khu vực cấm dừng đỗ / đường hẹp', 'Khác'].map((reasonOption) => (
              <TouchableOpacity
                key={reasonOption}
                style={[
                  styles.reasonChip,
                  rejectReason === reasonOption && styles.reasonChipActive
                ]}
                onPress={() => setRejectReason(reasonOption)}
              >
                <Ionicons
                  name={rejectReason === reasonOption ? "radio-button-on" : "radio-button-off"}
                  size={16}
                  color={rejectReason === reasonOption ? COLORS.primary : COLORS.textMuted}
                />
                <Text style={[styles.reasonChipText, rejectReason === reasonOption && styles.reasonChipTextActive]}>
                  {reasonOption}
                </Text>
              </TouchableOpacity>
            ))}

            <View style={styles.rejectActionRow}>
              <TouchableOpacity
                style={styles.rejectBtnCancel}
                onPress={() => setShowRejectModModal(false)}
                disabled={actionLoading}
              >
                <Text style={styles.rejectBtnCancelText}>Quay lại</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.rejectBtnConfirm}
                onPress={handleConfirmRejectModification}
                disabled={actionLoading}
              >
                {actionLoading ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.rejectBtnConfirmText}>Xác nhận từ chối</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL LỌC KHOẢNG NGÀY DOANH THU */}
      <Modal
        visible={showDateFilterModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowDateFilterModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.filterModalCard}>
            {/* Modal Header */}
            <View style={styles.filterModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={styles.filterIconCircle}>
                  <Ionicons name="calendar" size={18} color={COLORS.primary} />
                </View>
                <Text style={styles.filterModalTitle}>Lọc doanh thu & thống kê</Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowDateFilterModal(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={22} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            {/* Quick Presets */}
            <Text style={styles.filterSectionLabel}>Chọn nhanh khoảng thời gian</Text>
            <View style={styles.presetRow}>
              {[
                { key: 'THIS_MONTH', label: 'Tháng này' },
                { key: 'TODAY', label: 'Hôm nay' },
                { key: 'LAST_7_DAYS', label: '7 ngày qua' },
                { key: 'LAST_MONTH', label: 'Tháng trước' },
              ].map(p => {
                const isActive = tempDateRange.preset === p.key;
                return (
                  <TouchableOpacity
                    key={p.key}
                    style={[styles.presetChip, isActive && styles.presetChipActive]}
                    onPress={() => handleSelectPreset(p.key)}
                  >
                    <Text style={[styles.presetChipText, isActive && styles.presetChipTextActive]}>
                      {p.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Custom Date Inputs */}
            <Text style={[styles.filterSectionLabel, { marginTop: 14 }]}>Hoặc chọn khoảng ngày tùy chỉnh</Text>
            <View style={styles.dateInputsRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.dateInputSubLabel}>Từ ngày</Text>
                {Platform.OS === 'web' ? (
                  <View style={styles.webDateInputBox}>
                    <input
                      type="date"
                      value={formatYMD(tempDateRange.startDate)}
                      onChange={(e) => {
                        if (e.target.value) {
                          const [y, m, d] = e.target.value.split('-').map(Number);
                          setTempDateRange(prev => ({
                            ...prev,
                            startDate: new Date(y, m - 1, d, 0, 0, 0, 0),
                            preset: 'CUSTOM'
                          }));
                        }
                      }}
                      style={{
                        width: '100%',
                        border: 'none',
                        outline: 'none',
                        fontSize: 13,
                        fontWeight: '600',
                        color: COLORS.text,
                        backgroundColor: 'transparent'
                      }}
                    />
                  </View>
                ) : (
                  <TouchableOpacity
                    style={[styles.dateInputBox, datePickerMode === 'start' && styles.dateInputBoxActive]}
                    onPress={() => setDatePickerMode(datePickerMode === 'start' ? null : 'start')}
                  >
                    <Ionicons name="calendar-outline" size={16} color={COLORS.primary} />
                    <Text style={styles.dateInputText}>{formatDisplayDate(tempDateRange.startDate)}</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={{ justifyContent: 'center', paddingTop: 18 }}>
                <Ionicons name="arrow-forward" size={16} color={COLORS.textMuted} />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.dateInputSubLabel}>Đến ngày</Text>
                {Platform.OS === 'web' ? (
                  <View style={styles.webDateInputBox}>
                    <input
                      type="date"
                      value={formatYMD(tempDateRange.endDate)}
                      onChange={(e) => {
                        if (e.target.value) {
                          const [y, m, d] = e.target.value.split('-').map(Number);
                          setTempDateRange(prev => ({
                            ...prev,
                            endDate: new Date(y, m - 1, d, 23, 59, 59, 999),
                            preset: 'CUSTOM'
                          }));
                        }
                      }}
                      style={{
                        width: '100%',
                        border: 'none',
                        outline: 'none',
                        fontSize: 13,
                        fontWeight: '600',
                        color: COLORS.text,
                        backgroundColor: 'transparent'
                      }}
                    />
                  </View>
                ) : (
                  <TouchableOpacity
                    style={[styles.dateInputBox, datePickerMode === 'end' && styles.dateInputBoxActive]}
                    onPress={() => setDatePickerMode(datePickerMode === 'end' ? null : 'end')}
                  >
                    <Ionicons name="calendar-outline" size={16} color={COLORS.primary} />
                    <Text style={styles.dateInputText}>{formatDisplayDate(tempDateRange.endDate)}</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Native Date Picker display */}
            {Platform.OS !== 'web' && (datePickerMode === 'start' || datePickerMode === 'end') && (
              <View style={styles.pickerWrapper}>
                <DateTimePicker
                  value={datePickerMode === 'start' ? (tempDateRange.startDate || new Date()) : (tempDateRange.endDate || new Date())}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'inline' : 'calendar'}
                  themeVariant="light"
                  onChange={handleDateChange}
                />
                {Platform.OS === 'ios' && (
                  <TouchableOpacity
                    style={styles.pickerConfirmBtn}
                    onPress={() => setDatePickerMode(null)}
                  >
                    <Text style={styles.pickerConfirmBtnText}>Xong</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* Modal Actions */}
            <View style={styles.filterModalActions}>
              <TouchableOpacity
                style={styles.resetFilterBtn}
                onPress={handleResetFilter}
              >
                <Ionicons name="refresh" size={15} color={COLORS.textMuted} />
                <Text style={styles.resetFilterBtnText}>Mặc định (Tháng này)</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.applyFilterBtn}
                onPress={handleApplyFilter}
              >
                <Text style={styles.applyFilterBtnText}>Áp dụng</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL HỖ TRỢ & CHÍNH SÁCH TÀI XẾ */}
      <Modal
        visible={showSupportModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSupportModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.filterModalCard, { maxHeight: '85%' }]}>
            <View style={styles.filterModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={[styles.filterIconCircle, { backgroundColor: 'rgba(239,68,68,0.1)' }]}>
                  <Ionicons name="headset" size={18} color={COLORS.error} />
                </View>
                <Text style={styles.filterModalTitle}>Chính sách & Hỗ trợ tài xế</Text>
              </View>
              <TouchableOpacity onPress={() => setShowSupportModal(false)}>
                <Ionicons name="close" size={22} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 430 }}>
              {/* Thông số hiện tại của tài xế */}
              <View style={styles.policyHighlightBox}>
                <Text style={styles.policySectionTitle}>THÔNG SỐ ÁP DỤNG CỦA BẠN</Text>
                <View style={styles.policyStatRow}>
                  <Text style={styles.policyStatLabel}>Hoa hồng áp dụng</Text>
                  <Text style={styles.policyStatValue}>
                    {(Number(policyInfo.effectiveRate || 0.18) * 100).toFixed(1)}%
                    {Number(policyInfo.discount) > 0
                      ? ` (giảm ${(Number(policyInfo.discount) * 100).toFixed(1)}%)`
                      : ''}
                  </Text>
                </View>
                <View style={styles.policyStatRow}>
                  <Text style={styles.policyStatLabel}>Điểm uy tín hiện tại</Text>
                  <Text style={styles.policyStatValue}>
                    {policyInfo.reputationScore}/100 (Tối thiểu: {policyInfo.minAcceptScore})
                  </Text>
                </View>
                <View style={styles.policyStatRow}>
                  <Text style={styles.policyStatLabel}>Hạn mức công nợ</Text>
                  <Text style={styles.policyStatValue}>
                    {formatMoney(walletDebt)} / {formatMoney(creditLimit)}
                  </Text>
                </View>
              </View>

              {/* Quy tắc tính hoa hồng */}
              <View style={styles.policyCard}>
                <Text style={styles.policyCardTitle}>1. Quy tắc tính hoa hồng</Text>
                <Text style={styles.policyBullet}>
                  • Mức cơ bản của sàn: {Number((Number(policyInfo.baseRate ?? 0.18) * 100).toFixed(2))}% (dao động từ {Number((Number(policyInfo.minRate ?? 0.12) * 100).toFixed(2))}% đến {Number((Number(policyInfo.maxRate ?? 0.25) * 100).toFixed(2))}% tùy cấu hình Admin).
                </Text>
                <Text style={styles.policyBullet}>
                  • Hoa hồng cá nhân hóa = Cơ bản − Ưu đãi Rating − Ưu đãi Uy tín. Tài xế mới chưa có đánh giá được tính mặc định 5.0★ và 80 điểm uy tín.
                </Text>
                <Text style={styles.policyBullet}>
                  • Giữ đánh giá trên {Number(policyInfo.ratingBenchmark ?? 4.5).toFixed(1)}★ và uy tín trên {policyInfo.reputationBenchmark ?? 80} điểm sẽ được giảm trực tiếp % chiết khấu trên mỗi chuyến hoàn thành.
                </Text>
              </View>

              {/* Quy tắc cộng / trừ điểm uy tín */}
              <View style={styles.policyCard}>
                <Text style={styles.policyCardTitle}>2. Quy tắc cộng / trừ điểm uy tín</Text>
                <Text style={[styles.policyBullet, { color: COLORS.success }]}>
                  • +1 điểm: Hoàn thành chuyến đi (tối đa 100 điểm).
                </Text>
                <Text style={[styles.policyBullet, { color: COLORS.success }]}>
                  • +1 điểm: Nhận đánh giá trung bình đạt 5.0 sao.
                </Text>
                <Text style={[styles.policyBullet, { color: COLORS.success }]}>
                  • +1 điểm/ngày (00:00): Tự động phục hồi khi điểm uy tín đang dưới ngưỡng tối thiểu ({policyInfo.minAcceptScore} điểm).
                </Text>
                <Text style={[styles.policyBullet, { color: COLORS.error }]}>
                  • −5 điểm: Chuyến đã có khách đặt nhưng quá {policyInfo.tripUnstartedAutoCancelMinutes} phút sau giờ khởi hành vẫn chưa bấm "Bắt đầu" (hệ thống tự hủy chuyến).
                </Text>
                <Text style={[styles.policyBullet, { color: COLORS.error }]}>
                  • −2 điểm: Quá {policyInfo.tripAutoCompleteMinutes} phút sau giờ đến dự kiến nhưng chưa bấm "Hoàn thành" (hệ thống tự đóng chuyến).
                </Text>
              </View>

              {/* Tham số tự động chuyển trạng thái & Tạm khóa */}
              <View style={styles.policyCard}>
                <Text style={styles.policyCardTitle}>3. Tự động chuyển trạng thái (SLA) & Tạm khóa</Text>
                <Text style={styles.policyBullet}>
                  • Tự hủy chuyến chưa chạy: Sau {policyInfo.tripUnstartedAutoCancelMinutes} phút kể từ giờ khởi hành nếu chưa bấm "Bắt đầu" (tự hoàn tiền/cọc cho khách).
                </Text>
                <Text style={styles.policyBullet}>
                  • Tự hoàn thành chuyến: Sau {policyInfo.tripAutoCompleteMinutes} phút kể từ giờ đến dự kiến nếu chưa bấm "Hoàn thành" (tự quyết toán hoa hồng).
                </Text>
                <Text style={styles.policyBullet}>
                  • Vé chờ duyệt & sửa vé: Vé chờ duyệt tự hủy trước giờ khởi hành {policyInfo.bookingDriverApprovalMinutes} phút; yêu cầu sửa vé hết hạn sau {policyInfo.bookingModificationResponseMinutes} phút nếu chưa phản hồi.
                </Text>
                <Text style={styles.policyBullet}>
                  • Tạm khóa nhận chuyến nếu điểm uy tín dưới {policyInfo.minAcceptScore} điểm hoặc dư nợ công tác đạt từ {formatMoney(creditLimit)} trở lên.
                </Text>
                <Text style={styles.policyBullet}>
                  • Giá vé tạo chuyến phải nằm trong khung giá sàn/trần theo tuyến do Quản trị viên quy định (mốc SLA có thể thay đổi theo cấu hình Admin).
                </Text>
              </View>
            </ScrollView>

            {/* Hotline khiếu nại */}
            <TouchableOpacity
              style={styles.hotlineBtn}
              activeOpacity={0.85}
              onPress={() => Linking.openURL('tel:19001900')}
            >
              <Ionicons name="call" size={18} color="#FFF" />
              <Text style={styles.hotlineBtnText}>Gọi Hotline khiếu nại: 1900 1900</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* POPUP LỊCH SỬ CÔNG NỢ & TIỀN VÀO RA THEO CHUYẾN */}
      <Modal
        visible={showDebtHistoryModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDebtHistoryModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.filterModalCard, { maxHeight: '88%' }]}>
            <View style={styles.filterModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <View style={styles.filterIconCircle}>
                  <Ionicons name="receipt-outline" size={18} color={COLORS.primary} />
                </View>
                <Text style={styles.filterModalTitle}>Lịch sử dòng tiền & công nợ</Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowDebtHistoryModal(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={22} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>

            {debtHistoryLoading ? (
              <View style={{ paddingVertical: 48, alignItems: 'center' }}>
                <ActivityIndicator size="large" color={COLORS.primary} />
                <Text style={{ marginTop: 10, fontSize: 13, color: COLORS.textMuted }}>
                  Đang tải lịch sử chuyến...
                </Text>
              </View>
            ) : debtHistoryTrips.length === 0 ? (
              <View style={{ paddingVertical: 48, alignItems: 'center' }}>
                <Ionicons name="document-text-outline" size={40} color={COLORS.textMuted} />
                <Text style={{ marginTop: 10, fontSize: 13, color: COLORS.textMuted }}>
                  Chưa có dữ liệu chuyến đi nào.
                </Text>
              </View>
            ) : (
              <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
                {debtHistoryTrips.map((trip) => {
                  const isExpanded = expandedHistoryTripId === trip.id;
                  return (
                    <View key={trip.id} style={styles.historyTripCard}>
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={() => setExpandedHistoryTripId(isExpanded ? null : trip.id)}
                      >
                        <View style={styles.historyTripTop}>
                          <View style={{ flex: 1, marginRight: 8 }}>
                            <Text style={styles.historyTripTime}>
                              {formatDateTimeStr(trip.departureTime)}
                            </Text>
                            <Text style={styles.historyTripRoute} numberOfLines={2}>
                              {trip.startProvinceName} → {trip.endProvinceName}
                            </Text>
                          </View>
                          <View style={{ alignItems: 'flex-end', gap: 4 }}>
                            <View style={styles.historyStatusPill}>
                              <Text style={styles.historyStatusText}>{trip.status}</Text>
                            </View>
                            <Ionicons
                              name={isExpanded ? 'chevron-up' : 'chevron-down'}
                              size={16}
                              color={COLORS.textMuted}
                            />
                          </View>
                        </View>

                        <View style={styles.historyMetricsGrid}>
                          <View style={styles.historyMetricBox}>
                            <Text style={styles.historyMetricLabel}>Tổng nhận</Text>
                            <Text style={styles.historyMetricVal}>{formatMoney(trip.grossTotal)}</Text>
                          </View>
                          <View style={styles.historyMetricBox}>
                            <Text style={styles.historyMetricLabel}>Hoa hồng</Text>
                            <Text style={[styles.historyMetricVal, { color: '#D97706' }]}>
                              −{formatMoney(trip.commissionTotal)}
                            </Text>
                          </View>
                          <View style={styles.historyMetricBox}>
                            <Text style={styles.historyMetricLabel}>Cấn trừ</Text>
                            <Text style={[styles.historyMetricVal, { color: '#059669' }]}>
                              {trip.offsetTotal > 0 ? `−${formatMoney(trip.offsetTotal)}` : '0 đ'}
                            </Text>
                          </View>
                          <View style={styles.historyMetricBox}>
                            <Text style={styles.historyMetricLabel}>Thực nhận</Text>
                            <Text style={[styles.historyMetricVal, { color: COLORS.primary }]}>
                              {formatMoney(trip.netTotal)}
                            </Text>
                          </View>
                        </View>
                      </TouchableOpacity>

                      {isExpanded && (
                        <View style={styles.historyExpandBox}>
                          <View style={styles.historyExpandSummary}>
                            <Text style={styles.historyExpandSummaryText}>
                              Cộng nợ: <Text style={{ color: '#DC2626', fontWeight: '800' }}>+{formatMoney(trip.debtAdded)}</Text>
                              {'  •  '}
                              Trừ nợ: <Text style={{ color: '#059669', fontWeight: '800' }}>−{formatMoney(trip.debtReduced)}</Text>
                              {'  •  '}
                              Được: <Text style={{ color: COLORS.primary, fontWeight: '800' }}>{formatMoney(trip.netTotal)}</Text>
                            </Text>
                          </View>

                          {trip.transactions.length === 0 ? (
                            <Text style={{ fontSize: 12, color: COLORS.textMuted, fontStyle: 'italic', paddingVertical: 6 }}>
                              Chuyến này chưa có biến động công nợ nào được ghi nhận.
                            </Text>
                          ) : (
                            trip.transactions.map((tx) => {
                              const meta = DEBT_TX_META[tx.type] || { label: tx.type, color: COLORS.text, bg: '#F1F5F9' };
                              const dc = Number(tx.debtChange) || 0;
                              return (
                                <View key={tx.id} style={styles.historyTxRow}>
                                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                    <View style={[styles.historyTxBadge, { backgroundColor: meta.bg }]}>
                                      <Text style={[styles.historyTxBadgeText, { color: meta.color }]}>{meta.label}</Text>
                                    </View>
                                    <Text style={{ fontSize: 11, color: COLORS.textMuted }}>
                                      {formatDateTimeStr(tx.createdAt)}
                                    </Text>
                                  </View>

                                  {tx.grossAmount != null && (
                                    <Text style={{ fontSize: 12, color: COLORS.text, marginBottom: 2 }}>
                                      Giá vé: <Text style={{ fontWeight: '700' }}>{formatMoney(tx.grossAmount)}</Text>
                                      {tx.commissionAmount != null
                                        ? `  •  Hoa hồng (${(Number(tx.commissionRate || 0) * 100).toFixed(1)}%): ${formatMoney(tx.commissionAmount)}`
                                        : ''}
                                    </Text>
                                  )}

                                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
                                    <Text style={{ fontSize: 12, color: COLORS.textMuted }}>
                                      Nợ: {formatMoney(tx.debtBefore)} → <Text style={{ fontWeight: '700', color: COLORS.text }}>{formatMoney(tx.debtAfter)}</Text>
                                    </Text>
                                    <Text style={{
                                      fontSize: 13,
                                      fontWeight: '800',
                                      color: dc > 0 ? '#DC2626' : dc < 0 ? '#059669' : COLORS.textMuted
                                    }}>
                                      {dc > 0 ? `+${formatMoney(dc)}` : dc < 0 ? `−${formatMoney(Math.abs(dc))}` : '0 đ'}
                                    </Text>
                                  </View>
                                </View>
                              );
                            })
                          )}
                        </View>
                      )}
                    </View>
                  );
                })}
              </ScrollView>
            )}

            {/* Pagination Footer */}
            <View style={styles.historyPaginationRow}>
              <TouchableOpacity
                style={[styles.historyPageBtn, debtHistoryPage <= 0 && styles.historyPageBtnDisabled]}
                disabled={debtHistoryPage <= 0 || debtHistoryLoading}
                onPress={() => fetchTripDebtHistory(debtHistoryPage - 1)}
              >
                <Ionicons name="chevron-back" size={16} color={debtHistoryPage <= 0 ? COLORS.textMuted : COLORS.primary} />
                <Text style={[styles.historyPageBtnText, debtHistoryPage <= 0 && { color: COLORS.textMuted }]}>Trước</Text>
              </TouchableOpacity>

              <Text style={styles.historyPageIndicator}>
                Trang {debtHistoryPage + 1} / {debtHistoryTotalPages}
              </Text>

              <TouchableOpacity
                style={[styles.historyPageBtn, debtHistoryPage + 1 >= debtHistoryTotalPages && styles.historyPageBtnDisabled]}
                disabled={debtHistoryPage + 1 >= debtHistoryTotalPages || debtHistoryLoading}
                onPress={() => fetchTripDebtHistory(debtHistoryPage + 1)}
              >
                <Text style={[styles.historyPageBtnText, debtHistoryPage + 1 >= debtHistoryTotalPages && { color: COLORS.textMuted }]}>Sau</Text>
                <Ionicons name="chevron-forward" size={16} color={debtHistoryPage + 1 >= debtHistoryTotalPages ? COLORS.textMuted : COLORS.primary} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 24, paddingBottom: 16 },
  headerTextContainer: { flex: 1 },
  greetingText: { color: COLORS.textMuted, fontSize: 13, fontWeight: '600' },
  nameText: { color: COLORS.text, fontSize: 20, fontWeight: '900', marginTop: 2 },
  avatarContainer: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(14, 165, 233, 0.1)', justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: COLORS.surface, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 6, elevation: 3 },
  avatar: { width: '100%', height: '100%', borderRadius: 22 },
  avatarLetter: { color: COLORS.primary, fontSize: 18, fontWeight: 'bold' },

  notificationBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.surface, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  notificationBadge: { position: 'absolute', top: 10, right: 12, width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.error, borderWidth: 1, borderColor: COLORS.surface },

  scrollContent: { padding: 20, paddingBottom: 40 },

  // Status
  statusBanner: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(16, 185, 129, 0.1)', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, marginBottom: 20 },
  statusDotWrapper: { position: 'relative', width: 12, height: 12, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.success, zIndex: 2 },
  statusPulse: { position: 'absolute', width: 12, height: 12, borderRadius: 6, backgroundColor: COLORS.success, opacity: 0.4 },
  statusText: { color: COLORS.success, fontSize: 13, fontWeight: 'bold' },

  // Revenue Card
  revenueCard: { backgroundColor: COLORS.primary, borderRadius: 24, padding: 20, shadowColor: COLORS.primary, shadowOpacity: 0.3, shadowRadius: 15, elevation: 8, marginBottom: 24 },
  revenueTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  revenueLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontWeight: 'bold', letterSpacing: 0.8, flex: 1, marginRight: 8 },
  revenueValueRow: { flexDirection: 'row', alignItems: 'baseline', marginBottom: 10 },
  revenueValue: { color: '#FFF', fontSize: 32, fontWeight: '900', letterSpacing: -0.5 },
  netCaption: { color: 'rgba(255,255,255,0.8)', fontSize: 11, fontWeight: '700', marginBottom: 2 },
  revenueBreakdownRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.14)', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10, marginBottom: 12 },
  revenueBreakdownItem: { flex: 1, alignItems: 'center' },
  revenueBreakdownLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 10, fontWeight: '600', marginBottom: 2 },
  revenueBreakdownVal: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  revenueBreakdownDivider: { width: 1, height: 24, backgroundColor: 'rgba(255,255,255,0.2)' },
  dateFilterRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  dateRangeBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.18)', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  dateRangeBadgeText: { color: '#FFF', fontSize: 11, fontWeight: '700' },
  filterBadgePill: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(255,255,255,0.22)', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, marginLeft: 4 },
  filterBadgePillText: { color: '#FFF', fontSize: 10, fontWeight: '800' },
  walletBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  walletBtnText: { color: COLORS.primary, fontSize: 12, fontWeight: 'bold', marginRight: 2 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: 'rgba(0,0,0,0.15)', borderRadius: 16, padding: 16 },
  statBox: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statInfo: { justifyContent: 'center' },
  statVal: { color: '#FFF', fontSize: 14, fontWeight: 'bold' },
  statDesc: { color: 'rgba(255,255,255,0.7)', fontSize: 10, fontWeight: '600' },
  statDivider: { width: 1, height: '100%', backgroundColor: 'rgba(255,255,255,0.2)' },

  // Quick Actions
  quickActions: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 32 },
  actionItem: { alignItems: 'center', flex: 1 },
  actionIconBox: { width: 56, height: 56, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  actionText: { color: COLORS.text, fontSize: 12, fontWeight: '600' },

  // Sections
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  sectionTitle: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  seeAllText: { color: COLORS.primary, fontSize: 14, fontWeight: 'bold' },

  // Ticket (Boarding Pass)
  ticketCard: { backgroundColor: COLORS.surface, borderRadius: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.05, shadowRadius: 15, elevation: 4, marginBottom: 8 },
  ticketHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, paddingBottom: 16 },
  ticketTime: { color: COLORS.text, fontSize: 16, fontWeight: '900' },
  ticketBadge: { backgroundColor: 'rgba(16, 185, 129, 0.1)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  ticketBadgeText: { color: COLORS.success, fontSize: 10, fontWeight: 'bold' },
  ticketBody: { paddingHorizontal: 20, paddingBottom: 16 },
  routeItem: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  routeDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: 'rgba(255,255,255,0.5)' },
  routeLine: { width: 2, height: 20, backgroundColor: COLORS.border, marginLeft: 4, marginVertical: 4 },
  routeText: { color: COLORS.text, fontSize: 15, fontWeight: '700', flex: 1 },
  ticketDividerWrap: { flexDirection: 'row', alignItems: 'center', height: 1 },
  ticketNotchLeft: { width: 16, height: 16, borderRadius: 8, backgroundColor: COLORS.background, marginLeft: -8 },
  ticketDashedLine: { flex: 1, height: 1, borderWidth: 1, borderColor: COLORS.border, borderStyle: 'dashed', marginHorizontal: 4 },
  ticketNotchRight: { width: 16, height: 16, borderRadius: 8, backgroundColor: COLORS.background, marginRight: -8 },
  ticketFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20 },
  ticketMetaLabel: { color: COLORS.textMuted, fontSize: 10, fontWeight: 'bold', marginBottom: 2 },
  ticketMetaValue: { color: COLORS.text, fontSize: 14, fontWeight: '800' },
  detailBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.primary, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12 },
  detailBtnText: { color: COLORS.background, fontSize: 13, fontWeight: 'bold' },

  // Empty Ticket
  emptyTicket: { backgroundColor: COLORS.surface, borderRadius: 20, padding: 30, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 10, elevation: 3 },
  emptyIconCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(14, 165, 233, 0.1)', justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  emptyTicketTitle: { color: COLORS.text, fontSize: 16, fontWeight: 'bold', marginBottom: 8 },
  emptyTicketSub: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center' },

  // Opportunities
  opportunitiesScroll: { gap: 12, paddingRight: 20, paddingBottom: 10 },
  oppCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: COLORS.surface, borderRadius: 16, padding: 16, minWidth: 260, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 3 },
  oppIconWrap: { width: 44, height: 44, borderRadius: 12, backgroundColor: 'rgba(239, 68, 68, 0.1)', justifyContent: 'center', alignItems: 'center' },
  oppTitle: { color: COLORS.text, fontSize: 14, fontWeight: 'bold', marginBottom: 4 },
  oppSub: { color: COLORS.textMuted, fontSize: 12 },

  // Pending Requests
  pendingSection: { marginBottom: 24 },
  pendingHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  pendingTitle: { color: COLORS.error, fontSize: 13, fontWeight: '900', letterSpacing: 1 },
  pendingPaginationWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F8FAFC', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: '#E2E8F0' },
  pendingPageBtn: { width: 26, height: 26, borderRadius: 6, backgroundColor: '#EFF6FF', justifyContent: 'center', alignItems: 'center' },
  pendingPageBtnDisabled: { backgroundColor: '#F1F5F9' },
  pendingPageText: { fontSize: 12, fontWeight: 'bold', color: COLORS.text },
  pendingCard: { backgroundColor: '#fff', borderRadius: 16, padding: 16, borderWidth: 2, borderColor: 'rgba(239,68,68,0.2)', shadowColor: COLORS.error, shadowOpacity: 0.1, shadowRadius: 15, elevation: 5, marginBottom: 16 },
  pendingHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  pendingTimer: { color: COLORS.error, fontSize: 13, fontWeight: 'bold' },
  paymentBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  paymentBadgeText: { fontSize: 11, fontWeight: 'bold' },
  pendingBody: { marginBottom: 16 },
  pendingCustomer: { fontSize: 13, fontWeight: 'bold', color: COLORS.textMuted },
  pendingRoute: { backgroundColor: '#F8FAFC', padding: 12, borderRadius: 8, marginBottom: 12, borderWidth: 1, borderColor: COLORS.border },
  routeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  routeDotLine: { width: 8, height: 8, borderRadius: 4, marginTop: 4 },
  routeDivider: { width: 2, height: 16, backgroundColor: COLORS.border, marginLeft: 3, marginVertical: 2 },
  pendingRouteText: { fontSize: 13, color: COLORS.text, flex: 1, lineHeight: 18 },
  noteBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFBEB', padding: 10, borderRadius: 8, gap: 6, marginBottom: 12, borderWidth: 1, borderColor: '#FEF3C7' },
  noteText: { color: '#92400E', fontSize: 12, flex: 1, fontStyle: 'italic' },
  pendingMetaBox: { flexDirection: 'row', gap: 16, marginTop: 4 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 14, color: COLORS.text, fontWeight: '600' },
  pendingActions: { flexDirection: 'row', gap: 12 },
  btnReject: { flex: 1, backgroundColor: '#F1F5F9', paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  btnRejectText: { color: COLORS.textMuted, fontSize: 14, fontWeight: '800' },
  btnApprove: { flex: 1, backgroundColor: COLORS.success, paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  btnApproveText: { color: '#FFF', fontSize: 14, fontWeight: '800' },

  // Result Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.7)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  resultModal: { backgroundColor: COLORS.surface, borderRadius: 24, padding: 28, width: '100%', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.2, shadowRadius: 24, elevation: 16 },
  resultIconWrap: { width: 88, height: 88, borderRadius: 44, justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
  resultTitle: { fontSize: 20, fontWeight: '900', color: COLORS.text, marginBottom: 10, textAlign: 'center' },
  resultDesc: { fontSize: 14, color: COLORS.textMuted, textAlign: 'center', lineHeight: 22, marginBottom: 24 },
  resultActions: { flexDirection: 'row', gap: 12, width: '100%' },
  resultBtnSecondary: { flex: 1, backgroundColor: COLORS.background, paddingVertical: 14, borderRadius: 14, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  resultBtnSecondaryText: { color: COLORS.text, fontWeight: '700', fontSize: 14 },
  resultBtnPrimary: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 14, borderRadius: 14, gap: 6 },
  resultBtnPrimaryText: { color: '#FFF', fontWeight: '800', fontSize: 14 },

  // Pending Route Modifications
  modSectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  modSectionBadge: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#FEF3C7', alignItems: 'center', justifyContent: 'center' },
  pendingModTitle: { color: '#B45309', fontSize: 13, fontWeight: '900', letterSpacing: 0.5 },
  pendingModCard: { backgroundColor: '#fff', borderRadius: 16, padding: 16, borderWidth: 2, borderColor: '#F59E0B', shadowColor: '#D97706', shadowOpacity: 0.12, shadowRadius: 15, elevation: 5, marginBottom: 16 },
  pendingModHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modTimerRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  pendingModTimer: { color: '#B45309', fontSize: 13, fontWeight: 'bold' },
  modCodeBadge: { backgroundColor: '#FEF3C7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  modCodeBadgeText: { fontSize: 10, fontWeight: '800', color: '#92400E' },
  pendingModBody: { marginBottom: 16 },
  modPassengerInfo: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, backgroundColor: '#F8FAFC', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  modPassengerName: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginLeft: 6 },
  modPassengerPhone: { fontSize: 13, color: COLORS.textMuted },
  diffBox: { backgroundColor: '#F8FAFC', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border },
  diffHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  diffSectionTitle: { fontSize: 11, fontWeight: '800', color: COLORS.primary, letterSpacing: 0.5 },
  diffItemOld: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 2 },
  diffLabelOld: { fontSize: 11, color: COLORS.textMuted, fontWeight: '700' },
  diffTextOld: { fontSize: 12, color: COLORS.textMuted, textDecorationLine: 'line-through', flex: 1 },
  diffItemNew: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 4, backgroundColor: '#ECFDF5', padding: 6, borderRadius: 6 },
  diffLabelNew: { fontSize: 11, color: '#047857', fontWeight: '800' },
  diffTextNew: { fontSize: 13, color: '#065F46', fontWeight: '700', flex: 1, lineHeight: 18, marginTop: 1 },
  modNoteBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFBEB', padding: 10, borderRadius: 8, gap: 6, marginTop: 10, borderWidth: 1, borderColor: '#FEF3C7' },
  modNoteText: { color: '#92400E', fontSize: 12, flex: 1, fontStyle: 'italic' },
  pendingModActions: { flexDirection: 'row', gap: 12 },
  btnModReject: { flex: 1, backgroundColor: '#F1F5F9', paddingVertical: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  btnModRejectText: { color: COLORS.textMuted, fontSize: 14, fontWeight: '800' },
  btnModApprove: { flex: 1.5, flexDirection: 'row', backgroundColor: COLORS.primary, paddingVertical: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 6 },
  btnModApproveText: { color: '#FFF', fontSize: 14, fontWeight: '800' },

  // Reject Modification Modal
  rejectModalContainer: { backgroundColor: COLORS.surface, borderRadius: 24, padding: 24, width: '100%', shadowColor: '#000', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.2, shadowRadius: 24, elevation: 16 },
  rejectModalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  rejectModalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  rejectModalDesc: { fontSize: 13, color: COLORS.textMuted, marginBottom: 16, lineHeight: 18 },
  reasonChip: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: COLORS.border, marginBottom: 10, backgroundColor: '#F8FAFC' },
  reasonChipActive: { borderColor: COLORS.primary, backgroundColor: 'rgba(14,165,233,0.06)' },
  reasonChipText: { fontSize: 14, color: COLORS.textSec, fontWeight: '500' },
  reasonChipTextActive: { color: COLORS.primary, fontWeight: '700' },
  rejectActionRow: { flexDirection: 'row', gap: 12, marginTop: 16 },
  rejectBtnCancel: { flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: '#F1F5F9', alignItems: 'center' },
  rejectBtnCancelText: { color: COLORS.textMuted, fontSize: 14, fontWeight: '700' },
  rejectBtnConfirm: { flex: 1.5, paddingVertical: 14, borderRadius: 12, backgroundColor: COLORS.error, alignItems: 'center' },
  rejectBtnConfirmText: { color: '#FFF', fontSize: 14, fontWeight: '800' },

  // Smart Alert Banners
  smartAlertBannerWarning: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#EEF2FF', borderWidth: 1, borderColor: '#C7D2FE', borderRadius: 16, padding: 14, marginBottom: 16, gap: 12 },
  smartAlertBannerAmber: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 16, padding: 14, marginBottom: 16, gap: 12 },
  smartAlertBannerDanger: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 16, padding: 14, marginBottom: 16, gap: 12 },
  smartAlertIconCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#E0E7FF', alignItems: 'center', justifyContent: 'center' },
  smartAlertTitle: { fontSize: 14, fontWeight: '800', color: '#4338CA', marginBottom: 2 },
  smartAlertDesc: { fontSize: 12, color: '#4B5563', lineHeight: 16 },

  // Date Filter Modal
  filterModalCard: { backgroundColor: COLORS.surface, borderRadius: 24, padding: 22, width: '100%', maxWidth: 460, shadowColor: '#000', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.25, shadowRadius: 24, elevation: 16 },
  filterModalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  filterIconCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(14,165,233,0.1)', justifyContent: 'center', alignItems: 'center' },
  filterModalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  filterSectionLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  presetChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: COLORS.border },
  presetChipActive: { backgroundColor: 'rgba(14,165,233,0.12)', borderColor: COLORS.primary },
  presetChipText: { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
  presetChipTextActive: { color: COLORS.primary, fontWeight: '800' },
  dateInputsRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  dateInputSubLabel: { fontSize: 11, fontWeight: '600', color: COLORS.textMuted, marginBottom: 4 },
  dateInputBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  dateInputBoxActive: { borderColor: COLORS.primary, backgroundColor: '#F0F9FF' },
  dateInputText: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  webDateInputBox: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  pickerWrapper: { backgroundColor: '#F8FAFC', borderRadius: 16, padding: 10, borderWidth: 1, borderColor: COLORS.border, marginBottom: 14 },
  pickerConfirmBtn: { backgroundColor: COLORS.primary, paddingVertical: 10, borderRadius: 10, alignItems: 'center', marginTop: 8 },
  pickerConfirmBtnText: { color: '#FFF', fontWeight: 'bold', fontSize: 13 },
  filterModalActions: { flexDirection: 'row', gap: 12, marginTop: 8 },
  resetFilterBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 12, backgroundColor: '#F1F5F9' },
  resetFilterBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  applyFilterBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: COLORS.primary },
  applyFilterBtnText: { fontSize: 14, fontWeight: '800', color: '#FFF' },

  // Support & Policy Modal
  policyHighlightBox: { backgroundColor: '#F0F9FF', borderWidth: 1, borderColor: '#BAE6FD', borderRadius: 14, padding: 14, marginBottom: 12 },
  policySectionTitle: { fontSize: 11, fontWeight: '800', color: COLORS.primary, marginBottom: 8, letterSpacing: 0.5 },
  policyStatRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  policyStatLabel: { fontSize: 13, color: COLORS.textMuted, fontWeight: '600' },
  policyStatValue: { fontSize: 13, color: COLORS.text, fontWeight: '800' },
  policyCard: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, padding: 14, marginBottom: 12 },
  policyCardTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text, marginBottom: 8 },
  policyBullet: { fontSize: 12.5, color: COLORS.textMuted, lineHeight: 19, marginBottom: 5 },
  hotlineBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: COLORS.error, paddingVertical: 13, borderRadius: 14, marginTop: 10 },
  hotlineBtnText: { color: '#FFF', fontSize: 14, fontWeight: '800' },

  // Trip Debt History Modal
  historyTripCard: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 16, padding: 12, marginBottom: 10, backgroundColor: '#FAFCFF' },
  historyTripTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 },
  historyTripTime: { fontSize: 11, fontWeight: '700', color: COLORS.primary, marginBottom: 2 },
  historyTripRoute: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  historyStatusPill: { backgroundColor: '#E0F2FE', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  historyStatusText: { fontSize: 10, fontWeight: '800', color: COLORS.primary },
  historyMetricsGrid: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#FFF', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 6, borderWidth: 1, borderColor: '#EEF2F6' },
  historyMetricBox: { flex: 1, alignItems: 'center' },
  historyMetricLabel: { fontSize: 10, color: COLORS.textMuted, fontWeight: '600', marginBottom: 2 },
  historyMetricVal: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  historyExpandBox: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.border },
  historyExpandSummary: { backgroundColor: '#F1F5F9', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7, marginBottom: 8 },
  historyExpandSummaryText: { fontSize: 11, color: COLORS.text, fontWeight: '600', textAlign: 'center' },
  historyTxRow: { backgroundColor: '#FFF', borderRadius: 10, padding: 10, marginBottom: 6, borderWidth: 1, borderColor: '#E2E8F0' },
  historyTxBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  historyTxBadgeText: { fontSize: 10, fontWeight: '800' },
  historyPaginationRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.border },
  historyPageBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, backgroundColor: '#EFF6FF' },
  historyPageBtnDisabled: { backgroundColor: '#F1F5F9' },
  historyPageBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  historyPageIndicator: { fontSize: 12, fontWeight: '700', color: COLORS.text },
});
