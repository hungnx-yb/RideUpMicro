import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BASE_URL } from '../config/api';

// 1. Tạo instance của Axios dùng chung
const apiClient = axios.create({
  baseURL: BASE_URL,
  // 30 giây: đủ cho request chậm, nhưng không để màn hình quay vòng hàng phút khi server treo
  timeout: 30000,
});

// 2. Tự động đính kèm Token vào Header trước khi gửi API
apiClient.interceptors.request.use(
  async (config) => {
    // Không đính kèm token nếu đang gọi API đăng nhập, đăng ký hoặc dữ liệu địa lý công khai
    if (
      config.url &&
      (config.url.includes('/auth/authentication') ||
        config.url.includes('/auth/register') ||
        config.url.includes('/auth/forgot-password') ||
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
    return await apiClient.post('/api/identity/auth/authentication', { email, password, role: 'CUSTOMER' });
  },
  register: async (payload) => {
    return await apiClient.post('/api/identity/auth/register', payload);
  },
  forgotPassword: async (email) => {
    return await apiClient.post('/api/identity/auth/forgot-password', { email, role: 'CUSTOMER' });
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

  // Booking Service
  checkDuplicateBooking: async (tripId) => {
    return await apiClient.get(`/api/booking/bookings/check-duplicate/${tripId}`);
  },
  createBooking: async (payload, idempotencyKey) => {
    return await apiClient.post('/api/booking/bookings', payload, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });
  },
  getMyBookings: async () => {
    return await apiClient.get('/api/booking/bookings/my-bookings');
  },
  getCustomerWrapped: async (year) => {
    return await apiClient.get('/api/booking/bookings/wrapped', {
      params: year ? { year } : undefined,
      timeout: 45000,
    });
  },
  rateTrip: async (bookingId, payload) => {
    return await apiClient.post('/api/review/reviews', { ...payload, bookingId });
  },
  createReview: async (payload) => {
    return await apiClient.post('/api/review/reviews', payload);
  },
  getReviewByBookingId: async (bookingId) => {
    return await apiClient.get(`/api/review/reviews/booking/${bookingId}`);
  },
  getDriverReviews: async (driverId) => {
    return await apiClient.get(`/api/review/reviews/driver/${driverId}`);
  },
  requestBookingModification: async (bookingId, payload) => {
    return await apiClient.post(`/api/booking/bookings/${bookingId}/modify`, payload);
  },
  getBookingModifications: async (bookingId) => {
    return await apiClient.get(`/api/booking/bookings/${bookingId}/modifications`);
  },
  getSystemTimeouts: async () => {
    return await apiClient.get('/api/booking/system-timeouts');
  },

  // Payment Service
  createPaymentIntent: async (payload) => {
    return await apiClient.post('/api/payment/payments/create-intent', payload);
  },
  getPaymentUrl: async (bookingId) => {
    return await apiClient.get(`/api/payment/payments/booking/${bookingId}`);
  },

  // Trip Service
  getAllTrips: async (params) => {
    return await apiClient.get('/api/trip/trip', { params });
  },
  getTripDetail: async (tripId) => {
    return await apiClient.get(`/api/trip/trip/${tripId}`);
  },
  getTripPaymentOptions: async (tripId) => {
    return await apiClient.get(`/api/trip/trip/${tripId}/payment-options`);
  },
  getBookingDetail: async (bookingId) => {
    return await apiClient.get(`/api/booking/bookings/${bookingId}`);
  },
  cancelBooking: async (bookingId, reason) => {
    return await apiClient.post(`/api/booking/bookings/${bookingId}/cancel`, { reason });
  },

  // --- MARKETPLACE (CHỢ NHU CẦU) ---
  createTripRequest: async (payload) => {
    return await apiClient.post('/api/trip/trip-requests', payload);
  },
  getMyTripRequests: async (params) => {
    return await apiClient.get('/api/trip/trip-requests/me', { params });
  },
  rejectTripRequestInvitation: async (invitationId) => {
    return await apiClient.post(`/api/trip/trip-requests/invitations/${invitationId}/reject`);
  },
  acceptTripRequestInvitation: async (invitationId) => {
    return await apiClient.post(`/api/trip/trip-requests/invitations/${invitationId}/accept`);
  },
  cancelTripRequest: async (requestId) => {
    return await apiClient.delete(`/api/trip/trip-requests/${requestId}`);
  },

  // Location Service
  getAllProvinces: async () => {
    return await apiClient.get('/api/location/province');
  },
  getAllWards: async (provinceId) => {
    return await apiClient.get('/api/location/ward', { params: { provinceId } });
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

  // Customer Chat Service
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
