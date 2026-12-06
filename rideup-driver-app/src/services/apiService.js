import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BASE_URL } from '../config/api';

// 1. Tạo instance của Axios dùng chung
const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 600000, // Timeout 10 phút (để dễ test/debug)
});

// 2. Tự động đính kèm Token vào Header trước khi gửi API
apiClient.interceptors.request.use(
  async (config) => {
    // Không đính kèm token nếu đang gọi API đăng nhập, đăng ký hoặc dữ liệu địa lý công khai
    if (
      config.url &&
      (config.url.includes('/auth/authentication') ||
        config.url.includes('/auth/register') ||
        config.url.includes('/api/location/province') ||
        config.url.includes('/api/location/ward') ||
        config.url.includes('/config/max-distance'))
    ) {
      return config;
    }

    const token = await AsyncStorage.getItem('accessToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// ==========================================
// ĐỊNH NGHĨA CÁC HÀM GỌI API Ở ĐÂY
// ==========================================

export const apiService = {
  // Identity Service
  login: async (email, password) => {
    return await apiClient.post('/api/identity/auth/authentication', { email, password, role: 'DRIVER' });
  },
  register: async (payload) => {
    return await apiClient.post('/api/identity/auth/register', payload);
  },
  forgotPassword: async (email) => {
    return await apiClient.post('/api/identity/auth/forgot-password', { email, role: 'DRIVER' });
  },
  getMyUserInfo: async () => {
    return await apiClient.get('/api/identity/users/me');
  },
  updateMyUserInfo: async (payload) => {
    return await apiClient.put('/api/identity/users/me', payload);
  },
  updateAvatar: async (formData) => {
    return await apiClient.post('/api/identity/users/avatar', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },
  registerDriver: async (formData) => {
    return await apiClient.post('/api/identity/drivers/register', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },
  getMyDriverProfile: async () => {
    return await apiClient.get('/api/identity/drivers/me');
  },
  updateMyDriverContact: async (payload) => {
    return await apiClient.put('/api/identity/drivers/me/contact', payload);
  },
  updateOperatingProvinces: async (operatingProvinceIds) => {
    return await apiClient.put('/api/identity/drivers/me/operating-provinces', { operatingProvinceIds });
  },
  registerVehicle: async (formData) => {
    return await apiClient.post('/api/identity/vehicles', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },
  getMyVehicle: async () => {
    return await apiClient.get('/api/identity/vehicles/me');
  },
  updateMyVehicle: async (formData) => {
    return await apiClient.put('/api/identity/vehicles/me', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },
  getMyWallet: async () => {
    return await apiClient.get('/api/identity/drivers/me/wallet');
  },
  getMyProfitSummary: async (startDate, endDate) => {
    return await apiClient.get('/api/identity/drivers/me/profit-summary', {
      params: { startDate, endDate },
    });
  },
  getMyDebtTransactions: async (bookingIds = []) => {
    const params = bookingIds && bookingIds.length > 0
      ? { bookingIds: bookingIds.join(',') }
      : undefined;
    return await apiClient.get('/api/identity/drivers/me/debt-transactions', { params });
  },
  // ADM-FEAT-01/02: hạn mức nợ & ngưỡng uy tín do Admin cấu hình động
  getMyEligibility: async () => {
    return await apiClient.get('/api/identity/drivers/me/eligibility');
  },
  // Tham số chính sách hoa hồng (mô phỏng trong hồ sơ)
  getCommissionPolicy: async () => {
    return await apiClient.get('/api/identity/drivers/me/commission-policy');
  },
  // ADM-FEAT-03: các mốc timeout vận hành (SLA) do Admin cấu hình động
  getSystemTimeouts: async () => {
    return await apiClient.get('/api/booking/system-timeouts');
  },
  // ADM-FEAT-05: khoảng giá vé hợp lệ theo tuyến
  estimateFare: async (startProvinceId, endProvinceId) => {
    return await apiClient.get('/api/trip/fare-boundaries/estimate', { params: { startProvinceId, endProvinceId } });
  },
  enrollDriverFace: async (imageBase64, cccdImageBase64 = null) => {
    return await apiClient.post('/api/identity/drivers/face/enroll', {
      imageBase64,
      cccdImageBase64,
    });
  },
  verifyDriverFace: async (imageBase64) => {
    return await apiClient.post('/api/identity/drivers/face/verify', { imageBase64 });
  },
  getDriverFaceStatus: async () => {
    return await apiClient.get('/api/identity/drivers/face/status');
  },

  // Booking Service
  createBooking: async (payload) => {
    return await apiClient.post('/api/booking/bookings', payload);
  },
  getMyBookings: async () => {
    return await apiClient.get('/api/booking/bookings/my-bookings');
  },
  getBookingsByTripId: async (tripId) => {
    return await apiClient.get(`/api/booking/bookings/trip/${tripId}`);
  },
  getBookingDetail: async (bookingId) => {
    return await apiClient.get(`/api/booking/bookings/${bookingId}`);
  },
  rateTrip: async (bookingId, payload) => {
    return await apiClient.post(`/api/booking/bookings/${bookingId}/rate`, payload);
  },
  approveBooking: async (bookingId) => {
    return await apiClient.post(`/api/booking/bookings/${bookingId}/approve`);
  },
  rejectBooking: async (bookingId) => {
    return await apiClient.post(`/api/booking/bookings/${bookingId}/reject`);
  },
  completeBooking: async (bookingId) => {
    return await apiClient.post(`/api/booking/bookings/${bookingId}/complete`);
  },
  getPendingModificationsByTrip: async (tripId) => {
    return await apiClient.get(`/api/booking/bookings/trip/${tripId}/pending-modifications`);
  },
  approveBookingModification: async (modificationId) => {
    return await apiClient.post(`/api/booking/bookings/modifications/${modificationId}/approve`);
  },
  rejectBookingModification: async (modificationId, reason) => {
    return await apiClient.post(`/api/booking/bookings/modifications/${modificationId}/reject`, { reason });
  },
  getBookingModifications: async (bookingId) => {
    return await apiClient.get(`/api/booking/bookings/${bookingId}/modifications`);
  },

  // Payment Service
  getPaymentUrl: async (bookingId) => {
    return await apiClient.get(`/api/payment/payments/booking/${bookingId}`);
  },
  depositWallet: async () => {
    return await apiClient.post('/api/payment/payments/wallet/deposit');
  },
  confirmDeposit: async (transactionId) => {
    return await apiClient.post(`/api/payment/payments/wallet/confirm?transactionId=${transactionId}`);
  },
  // Stripe Connect & Reputation (Giai đoạn 2 & 3)
  getDriverReputation: async () => {
    return await apiClient.get('/api/identity/drivers/me/reputation');
  },
  getDriverReviews: async (driverId) => {
    return await apiClient.get(`/api/review/reviews/driver/${driverId}`);
  },
  getStripeAccountStatus: async () => {
    return await apiClient.get('/api/payment/payments/stripe/driver/account-status');
  },
  createStripeOnboardLink: async () => {
    return await apiClient.post('/api/payment/payments/stripe/driver/onboard-link');
  },
  createStripeDashboardLink: async () => {
    return await apiClient.post('/api/payment/payments/stripe/driver/dashboard-link');
  },
  getDriverPayouts: async () => {
    return await apiClient.get('/api/payment/payments/stripe/driver/payouts');
  },

  // Trip Service
  getAllTrips: async (params) => {
    return await apiClient.get('/api/trip/trip', { params });
  },
  createTrip: async (payload) => {
    return await apiClient.post('/api/trip/trip', payload);
  },
  getDriverTrips: async (params) => {
    return await apiClient.get('/api/trip/trip/driver', { params });
  },
  changeTripStatus: async (tripId, status, cancelReason) => {
    const payload = { status };
    if (cancelReason) payload.cancelReason = cancelReason;
    return await apiClient.patch(`/api/trip/trip/${tripId}/status`, payload);
  },
  getTripDetail: async (tripId) => {
    return await apiClient.get(`/api/trip/trip/${tripId}`);
  },

  // Booking Modifications
  getPendingModificationsByTrip: async (tripId) => {
    return await apiClient.get(`/api/booking/bookings/trip/${tripId}/pending-modifications`);
  },
  approveBookingModification: async (modificationId) => {
    return await apiClient.post(`/api/booking/bookings/modifications/${modificationId}/approve`);
  },
  rejectBookingModification: async (modificationId, reason) => {
    return await apiClient.post(`/api/booking/bookings/modifications/${modificationId}/reject`, { reason });
  },

  // --- MARKETPLACE (CHỢ NHU CẦU) ---
  getMarketplaceTripRequests: async (params) => {
    return await apiClient.get('/api/trip/trip-requests/marketplace', { params });
  },
  getTripRequestById: async (id) => {
    return await apiClient.get(`/api/trip/trip-requests/${id}`);
  },
  sendTripRequestInvitation: async (payload) => {
    return await apiClient.post('/api/trip/trip-requests/invitations', payload);
  },

  // Location Service
  getAllProvinces: async (keyword) => {
    return await apiClient.get('/api/location/province', { params: keyword ? { keyword } : undefined });
  },
  getProvinceById: async (provinceId) => {
    return await apiClient.get(`/api/location/province/${provinceId}`);
  },
  getAllWards: async (provinceId, keyword) => {
    return await apiClient.get('/api/location/ward', { params: { provinceId, ...(keyword ? { keyword } : {}) } });
  },
  getWardById: async (wardId) => {
    return await apiClient.get(`/api/location/ward/${wardId}`);
  },
  getMaxDistanceConfig: async (provinceId) => {
    return await apiClient.get('/api/location/config/max-distance', { params: provinceId ? { provinceId } : undefined });
  },

  // Notification Service
  getMyNotifications: async (params = {}) => {
    return await apiClient.get('/api/notification/notifications/my', { params });
  },
  getUnreadNotificationCount: async () => {
    return await apiClient.get('/api/notification/notifications/unread-count');
  },
  markNotificationRead: async (id) => {
    return await apiClient.post(`/api/notification/notifications/${id}/read`);
  },
  markAllNotificationsRead: async () => {
    return await apiClient.post('/api/notification/notifications/read-all');
  },
  // Driver Chat Service
  createConversationByBookingId: async (bookingId) => {
    return await apiClient.post(`/api/chat/conversations/booking/${bookingId}`);
  },
  listConversationMessages: async (conversationId, page = 0, size = 20) => {
    return await apiClient.get(`/api/chat/conversations/${conversationId}/messages`, {
      params: { page, size }
    });
  },
  uploadChatFile: async (fileUri, fileName, mimeType) => {
    const formData = new FormData();
    formData.append('file', { uri: fileUri, name: fileName, type: mimeType });
    return await apiClient.post('/api/chat/file/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  }
};

export default apiClient;

/**
 * true chỉ khi server xác nhận tài xế CHƯA có hồ sơ (HTTP 404 / mã DRIVER_PROFILE_NOT_FOUND = 2002).
 * Lỗi mạng, timeout, 5xx, 401... trả về false để không đẩy nhầm tài xế về màn đăng ký.
 */
export const isDriverProfileMissing = (error) =>
  !!error?.response && (error.response.status === 404 || error.response.data?.code === 2002);
