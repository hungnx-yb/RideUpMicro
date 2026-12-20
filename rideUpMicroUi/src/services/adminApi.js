import axiosClient from "./axiosClient";

const shortLivedGetCache = new Map();
const SHORT_CACHE_TTL_MS = 1500;

function getAuthTokenForCache() {
  return localStorage.getItem("auth_token") || "";
}

async function getWithShortCache(url, ttlMs = SHORT_CACHE_TTL_MS) {
  const token = getAuthTokenForCache();
  const cacheKey = `${token}::${url}`;
  const now = Date.now();
  const cached = shortLivedGetCache.get(cacheKey);

  if (cached?.data !== undefined && cached.expiresAt > now) {
    return cached.data;
  }

  if (cached?.promise) {
    return cached.promise;
  }

  const promise = axiosClient
    .get(url)
    .then((response) => {
      const data = unwrapApiResponse(response) || [];
      shortLivedGetCache.set(cacheKey, {
        data,
        promise: null,
        expiresAt: Date.now() + ttlMs,
      });
      return data;
    })
    .catch((error) => {
      shortLivedGetCache.delete(cacheKey);
      throw error;
    });

  shortLivedGetCache.set(cacheKey, {
    data: undefined,
    promise,
    expiresAt: now + ttlMs,
  });

  return promise;
}

function unwrapApiResponse(response) {
  return response?.data?.result;
}

export async function getPendingDriversApi() {
  return getWithShortCache("/drivers/admin/pending");
}

export async function getPendingDriversCountApi(status = "PENDING") {
  const response = await axiosClient.get("/drivers/admin/count/pending-driver", {
    params: { status },
  });
  return Number(unwrapApiResponse(response) || 0);
}

export async function approveDriverApi(driverId) {
  const response = await axiosClient.post(`/drivers/admin/${driverId}/approve`);
  return unwrapApiResponse(response);
}

export async function rejectDriverApi(driverId, reason) {
  const response = await axiosClient.post(`/drivers/admin/${driverId}/reject`, null, {
    params: reason ? { reason } : undefined,
  });
  return unwrapApiResponse(response);
}

// Admin cập nhật thông tin CCCD / GPLX của tài xế (multipart: chỉ gửi trường có giá trị, ảnh khi có thay)
export async function updateDriverDocumentsApi(driverId, fields) {
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    if (Array.isArray(value)) value.forEach((item) => form.append(key, item));
    else form.append(key, value);
  });
  const response = await axiosClient.put(`/admin/drivers/${driverId}/documents`, form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return unwrapApiResponse(response);
}

// Admin tạm khóa tài khoản tài xế (kèm lý do) / mở khóa
export async function suspendDriverApi(driverId, reason) {
  const response = await axiosClient.post(`/drivers/admin/${driverId}/suspend`, null, {
    params: reason ? { reason } : undefined,
  });
  return unwrapApiResponse(response);
}

export async function unsuspendDriverApi(driverId) {
  const response = await axiosClient.post(`/drivers/admin/${driverId}/unsuspend`);
  return unwrapApiResponse(response);
}

export async function getPendingVehiclesApi() {
  return getWithShortCache("/vehicles/admin/pending");
}

export async function getPendingVehiclesCountApi(isVerified = false) {
  const response = await axiosClient.get("/vehicles/admin/count/pending-driver", {
    params: { isVerified },
  });
  return Number(unwrapApiResponse(response) || 0);
}

export async function approveVehicleApi(vehicleId) {
  const response = await axiosClient.post(`/vehicles/admin/${vehicleId}/approve`);
  return unwrapApiResponse(response);
}

export async function rejectVehicleApi(vehicleId, reason) {
  const response = await axiosClient.post(`/vehicles/admin/${vehicleId}/reject`, null, {
    params: reason ? { reason } : undefined,
  });
  return unwrapApiResponse(response);
}

export async function getCommissionConfigApi() {
  const response = await axiosClient.get("/admin/commission-config");
  return unwrapApiResponse(response);
}

export async function updateCommissionConfigApi(payload) {
  const response = await axiosClient.put("/admin/commission-config", payload);
  return unwrapApiResponse(response);
}

// =====================================================================
// PHÂN HỆ QUẢN TRỊ MỞ RỘNG (ADM-FEAT-01 → ADM-FEAT-06)
// =====================================================================
const adminGatewayUrl = (import.meta.env.VITE_API_GATEWAY_URL || "http://localhost:8080").replace(/\/$/, "");

function serviceUrl(envPath, defaultPath) {
  const path = envPath || defaultPath;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  // Tương thích truy cập qua IP LAN giống axiosClient
  let base = adminGatewayUrl;
  if (typeof window !== "undefined" && window.location.hostname
    && !["localhost", "127.0.0.1"].includes(window.location.hostname)) {
    base = base.replace("localhost", window.location.hostname).replace("127.0.0.1", window.location.hostname);
  }
  return `${base}${normalizedPath}`;
}

const bookingAdminBase = serviceUrl(import.meta.env.VITE_BOOKING_SERVICE_PATH, "/api/booking");
const tripAdminBase = serviceUrl(import.meta.env.VITE_TRIP_SERVICE_PATH, "/api/trip");
const notificationAdminBase = serviceUrl(import.meta.env.VITE_NOTIFICATION_SERVICE_PATH, "/api/notification");

// ---------- ADM-FEAT-01 & 02: Công nợ / tài chính (identity-service) ----------
export async function getFinanceSummaryApi(params) {
  const response = await axiosClient.get("/admin/finance/summary", { params });
  return unwrapApiResponse(response);
}

/**
 * Quản lý tài xế: danh sách toàn bộ tài xế (đã gửi đủ hồ sơ) kèm bộ lọc + phân trang.
 * Trả về { items, page, size, totalElements, totalPages }.
 */
export async function searchAdminDriversApi({
  keyword,
  status = "ALL",
  vehicleStatus = "ALL",
  lockStatus = "ALL",
  sort = "NEWEST",
  fromDate,
  toDate,
  submittedFrom,
  submittedTo,
  vehicleSubmittedFrom,
  vehicleSubmittedTo,
  vehicleApprovedFrom,
  vehicleApprovedTo,
  page = 0,
  size = 20,
} = {}) {
  const response = await axiosClient.get("/admin/drivers", {
    params: {
      keyword: keyword || undefined,
      status,
      vehicleStatus,
      lockStatus,
      sort,
      // fromDate/toDate: ngày duyệt hồ sơ
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      submittedFrom: submittedFrom || undefined,
      submittedTo: submittedTo || undefined,
      vehicleSubmittedFrom: vehicleSubmittedFrom || undefined,
      vehicleSubmittedTo: vehicleSubmittedTo || undefined,
      vehicleApprovedFrom: vehicleApprovedFrom || undefined,
      vehicleApprovedTo: vehicleApprovedTo || undefined,
      page,
      size,
    },
  });
  return unwrapApiResponse(response) || { items: [], page: 0, size, totalElements: 0, totalPages: 0 };
}

/**
 * Quản lý khách hàng: danh sách tài khoản khách hàng kèm bộ lọc + phân trang.
 * Trả về { items, page, size, totalElements, totalPages }.
 */
export async function searchAdminCustomersApi({
  keyword,
  verified = "ALL",
  sort = "NEWEST",
  fromDate,
  toDate,
  page = 0,
  size = 20,
} = {}) {
  const response = await axiosClient.get("/admin/customers", {
    params: {
      keyword: keyword || undefined,
      verified,
      sort,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      page,
      size,
    },
  });
  return unwrapApiResponse(response) || { items: [], page: 0, size, totalElements: 0, totalPages: 0 };
}

export async function getDriverDebtsApi({ keyword, status } = {}) {
  const response = await axiosClient.get("/admin/finance/driver-debts", {
    params: { keyword: keyword || undefined, status: status || "ALL" },
  });
  return unwrapApiResponse(response) || [];
}

export async function getDriverDebtTransactionsApi(driverUserId) {
  const response = await axiosClient.get(`/admin/finance/driver-debts/${driverUserId}/transactions`);
  return unwrapApiResponse(response) || [];
}

export async function previewAdjustDriverDebtApi(driverUserId, { bookingCode, adjustmentType }) {
  const response = await axiosClient.get(`/admin/finance/driver-debts/${driverUserId}/adjust-preview`, {
    params: { bookingCode, adjustmentType },
  });
  return unwrapApiResponse(response);
}

export async function adjustDriverDebtApi(driverUserId, payload) {
  const response = await axiosClient.post(`/admin/finance/driver-debts/${driverUserId}/adjust`, payload);
  return unwrapApiResponse(response);
}

// ---------- ADM-FEAT-02: Doanh thu (booking-service) ----------
export async function getRevenueKpisApi({ fromDate, toDate, paymentMethod, driverCccd } = {}) {
  const response = await axiosClient.get(`${bookingAdminBase}/admin/analytics/revenue-kpis`, {
    params: { fromDate, toDate, paymentMethod: paymentMethod || "ALL", driverCccd: driverCccd?.trim() || undefined },
  });
  return unwrapApiResponse(response);
}

// ---------- ADM-FEAT-03: Timeout SLA (booking-service) ----------
export async function getSystemTimeoutsApi() {
  const response = await axiosClient.get(`${bookingAdminBase}/admin/system-timeouts`);
  return unwrapApiResponse(response) || [];
}

export async function updateSystemTimeoutApi(configKey, valueMinutes) {
  const response = await axiosClient.put(`${bookingAdminBase}/admin/system-timeouts/${configKey}`, { valueMinutes });
  return unwrapApiResponse(response);
}

export async function updateAllSystemTimeoutsApi(items) {
  const response = await axiosClient.put(`${bookingAdminBase}/admin/system-timeouts`, items);
  return unwrapApiResponse(response) || [];
}

export async function resetSystemTimeoutApi(configKey) {
  const response = await axiosClient.post(`${bookingAdminBase}/admin/system-timeouts/${configKey}/reset`);
  return unwrapApiResponse(response);
}

// ---------- ADM-FEAT-04: Phát sóng thông báo (notification-service) ----------
export async function previewBroadcastAudienceApi(filter) {
  const response = await axiosClient.post(`${notificationAdminBase}/admin/broadcasts/audience-preview`, filter);
  return unwrapApiResponse(response);
}

export async function saveBroadcastDraftApi(payload) {
  const response = await axiosClient.post(`${notificationAdminBase}/admin/broadcasts/drafts`, payload);
  return unwrapApiResponse(response);
}

export async function sendBroadcastApi(payload) {
  const response = await axiosClient.post(`${notificationAdminBase}/admin/broadcasts/send-now`, payload);
  return unwrapApiResponse(response);
}

export async function getBroadcastCampaignsApi() {
  const response = await axiosClient.get(`${notificationAdminBase}/admin/broadcasts`);
  return unwrapApiResponse(response) || [];
}

// ---------- ADM-FEAT-05: Khung giá cước (trip-service) ----------
export async function getFareBoundaryApi() {
  const response = await axiosClient.get(`${tripAdminBase}/admin/fare-boundaries`);
  return unwrapApiResponse(response);
}

export async function updateFareBoundaryApi(payload) {
  const response = await axiosClient.put(`${tripAdminBase}/admin/fare-boundaries`, payload);
  return unwrapApiResponse(response);
}

export async function estimateFareApi(startProvinceId, endProvinceId) {
  const response = await axiosClient.get(`${tripAdminBase}/fare-boundaries/estimate`, {
    params: { startProvinceId, endProvinceId },
  });
  return unwrapApiResponse(response);
}


// ---------- Quản lý chuyến xe (trip-service) ----------
export async function searchAdminTripsApi({
  keyword,
  status = "ALL",
  startProvinceId,
  startWardId,
  endProvinceId,
  endWardId,
  driverId,
  tripIds,
  fromDate,
  toDate,
  page = 0,
  size = 20,
} = {}) {
  const response = await axiosClient.get(`${tripAdminBase}/admin/trips`, {
    params: {
      keyword: keyword || undefined,
      status,
      startProvinceId: startProvinceId || undefined,
      startWardId: startWardId || undefined,
      endProvinceId: endProvinceId || undefined,
      endWardId: endWardId || undefined,
      driverId: driverId || undefined,
      tripIds: tripIds || undefined,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      page,
      size,
    },
  });
  return unwrapApiResponse(response) || { items: [], page: 0, size, totalElements: 0, totalPages: 0, statusCounts: {} };
}

// Khách đã đặt một chuyến (booking-service)
export async function getTripCustomersApi(tripId) {
  const response = await axiosClient.get(`${bookingAdminBase}/admin/trips/${tripId}/customers`);
  return unwrapApiResponse(response) || [];
}

export async function searchTripIdsByCustomerApi(keyword) {
  const response = await axiosClient.get(`${bookingAdminBase}/admin/trips/search-by-customer`, {
    params: { keyword },
  });
  return unwrapApiResponse(response) || [];
}

// Thống kê số chuyến theo ngày khởi hành và trạng thái (trip-service)
export async function getAdminTripDailyStatsApi({ fromDate, toDate } = {}) {
  const response = await axiosClient.get(`${tripAdminBase}/admin/trips/stats/daily`, {
    params: { fromDate: fromDate || undefined, toDate: toDate || undefined },
  });
  return unwrapApiResponse(response) || [];
}
