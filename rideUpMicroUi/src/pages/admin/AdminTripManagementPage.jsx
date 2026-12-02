import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FaCarSide,
  FaChevronLeft,
  FaChevronRight,
  FaEye,
  FaMapMarkerAlt,
  FaSearch,
  FaStar,
  FaSyncAlt,
  FaTimes,
} from "react-icons/fa";
import AdminLayout from "../../components/admin/AdminLayout";
import {
  Button,
  Card,
  EmptyState,
  ModalShell,
  StatusBadge,
  formatDateTime,
  formatVnd,
  inputClass,
  useToast,
} from "../../components/admin/AdminUi";
import DateRangeCalendar from "../../components/admin/DateRangeCalendar";
import { getTripCustomersApi, searchAdminDriversApi, searchAdminTripsApi } from "../../services/adminApi";
import { getApiErrorMessage } from "../../services/authApi";
import { getAllProvinces, getAllWards } from "../../services/locationApi";
import { resolveImageUrl } from "../../utils/imageUrl";

const PAGE_SIZE = 20;

const DEFAULT_FILTERS = {
  startProvinceId: "",
  startWardId: "",
  endProvinceId: "",
  endWardId: "",
  // Lọc theo tài xế (userId), rỗng = tất cả
  driverId: "",
  // Lọc theo ngày khởi hành (yyyy-MM-dd), rỗng = không lọc
  fromDate: "",
  toDate: "",
};

const TRIP_STATUS = {
  OPEN: { label: "Đang nhận khách", tone: "blue" },
  STARTED: { label: "Đang chạy", tone: "orange" },
  COMPLETED: { label: "Hoàn thành", tone: "green" },
  CANCELED: { label: "Đã hủy", tone: "red" },
};

const STATUS_TABS = [
  { key: "ALL", label: "Tất cả" },
  ...Object.entries(TRIP_STATUS).map(([key, value]) => ({ key, label: value.label })),
];

function tripStatusOf(trip) {
  return TRIP_STATUS[trip.status] || { label: trip.status || "—", tone: "slate" };
}

// "A → B"; thiếu một đầu thì chỉ hiện đầu còn lại, thiếu cả hai thì trả về "" (không hiện "— → —")
function routeText(from, to) {
  return [from, to].filter(Boolean).join(" → ");
}

function bookedSeats(trip) {
  return Math.max(0, (trip.seatTotal ?? 0) - (trip.seatAvailable ?? 0));
}

function InfoRow({ label, children }) {
  return (
    <div className="flex justify-between gap-3 py-1.5 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-semibold text-slate-800">{children ?? "—"}</span>
    </div>
  );
}

function InfoSection({ title, children }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4">
      <h4 className="mb-1 text-xs font-extrabold uppercase tracking-wide text-slate-500">{title}</h4>
      <div className="divide-y divide-slate-100">{children}</div>
    </section>
  );
}

function TripDetailModal({ trip, provinceName, onClose }) {
  const status = tripStatusOf(trip);
  const avatarUrl = resolveImageUrl(trip.avatarUrl);
  const vehicleImage = resolveImageUrl(trip.vehicleImage);
  const pickups = (trip.stops || []).filter((stop) => stop.stopType === "PICKUP");
  const dropoffs = (trip.stops || []).filter((stop) => stop.stopType === "DROPOFF");

  // Khách đã đặt chuyến: null = đang tải, "error" = lỗi
  const [customers, setCustomers] = useState(null);
  useEffect(() => {
    let active = true;
    getTripCustomersApi(trip.id)
      .then((list) => active && setCustomers(list))
      .catch(() => active && setCustomers("error"));
    return () => { active = false; };
  }, [trip.id]);

  return (
    <ModalShell title="Chi tiết chuyến xe" onClose={onClose} maxWidth="max-w-4xl">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xl font-extrabold text-slate-900">
            {routeText(provinceName(trip.startProvinceId, ""), provinceName(trip.endProvinceId, ""))
              || routeText(trip.startAddressText, trip.endAddressText)
              || "Chuyến xe"}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">Mã chuyến: {trip.id}</p>
        </div>
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      </div>

      {trip.status === "CANCELED" ? (
        <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <strong>Chuyến đã hủy</strong>
          {trip.cancelReason ? `: ${trip.cancelReason}` : ""}
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <InfoSection title="Lịch trình">
          <InfoRow label="Khởi hành">{formatDateTime(trip.departureTime)}</InfoRow>
          <InfoRow label="Dự kiến đến">{trip.estimatedArrivalTime ? formatDateTime(trip.estimatedArrivalTime) : "—"}</InfoRow>
          <InfoRow label="Điểm đi">{trip.startAddressText || provinceName(trip.startProvinceId)}</InfoRow>
          <InfoRow label="Điểm đến">{trip.endAddressText || provinceName(trip.endProvinceId)}</InfoRow>
          <InfoRow label="Ngày tạo chuyến">{formatDateTime(trip.createdAt)}</InfoRow>
        </InfoSection>

        <InfoSection title="Ghế & giá vé">
          <InfoRow label="Giá vé / ghế">{formatVnd(trip.priceVnd)}</InfoRow>
          <InfoRow label="Tổng số ghế">{trip.seatTotal ?? "—"}</InfoRow>
          <InfoRow label="Đã đặt">{bookedSeats(trip)}</InfoRow>
          <InfoRow label="Còn trống">{trip.seatAvailable ?? "—"}</InfoRow>
          <InfoRow label="Ghi chú của tài xế">{trip.note || "—"}</InfoRow>
        </InfoSection>

        <InfoSection title="Tài xế">
          <div className="flex items-center gap-3 py-2">
            {avatarUrl ? (
              <img src={avatarUrl} alt={trip.driverName || "Tài xế"} className="h-12 w-12 rounded-full object-cover ring-2 ring-orange-200" />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-orange-100 text-lg font-extrabold text-orange-600">
                {(trip.driverName || "?").trim().charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="font-bold text-slate-900">{trip.driverName || "Không rõ tài xế"}</p>
              <p className="text-xs text-slate-500">{[trip.driverPhone, trip.driverEmail].filter(Boolean).join(" · ") || "—"}</p>
            </div>
          </div>
          <InfoRow label="Đánh giá">
            <span className="inline-flex items-center gap-1">
              <FaStar className="text-amber-400" /> {Number(trip.driverRating ?? 0).toFixed(1)}
            </span>
          </InfoRow>
        </InfoSection>

        <InfoSection title="Phương tiện">
          <InfoRow label="Biển số">{trip.plateNumber || "—"}</InfoRow>
          <InfoRow label="Hãng / dòng xe">{[trip.vehicleBrand, trip.vehicleModel].filter(Boolean).join(" ") || "—"}</InfoRow>
          {vehicleImage ? (
            <a href={vehicleImage} target="_blank" rel="noreferrer" className="block pt-2">
              <img src={vehicleImage} alt="Hình ảnh xe" className="h-32 w-full rounded-xl object-cover" loading="lazy" />
            </a>
          ) : null}
        </InfoSection>
      </div>

      {pickups.length || dropoffs.length ? (
        <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
          <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">Điểm đón / trả</h4>
          <div className="mt-2 grid gap-4 md:grid-cols-2">
            {[{ title: "Điểm đón", list: pickups, color: "text-green-600" }, { title: "Điểm trả", list: dropoffs, color: "text-red-500" }].map((group) => (
              <div key={group.title}>
                <p className="text-sm font-bold text-slate-700">{group.title}</p>
                {group.list.length ? (
                  <ul className="mt-1 space-y-1.5">
                    {group.list.map((stop) => (
                      <li key={stop.id} className="flex items-start gap-2 text-sm text-slate-700">
                        <FaMapMarkerAlt className={`mt-0.5 shrink-0 ${group.color}`} /> {stop.addressText || "—"}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-sm text-slate-400">Không có</p>
                )}
              </div>
            ))}
          </div>
        </section>
      ) : null}
      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
          Khách đã đặt{Array.isArray(customers) ? ` (${customers.length})` : ""}
        </h4>
        {customers === null ? (
          <p className="mt-2 text-sm text-slate-400">Đang tải…</p>
        ) : customers === "error" ? (
          <p className="mt-2 text-sm text-red-600">Không tải được danh sách khách.</p>
        ) : customers.length === 0 ? (
          <p className="mt-2 text-sm text-slate-400">Chưa có khách đặt chuyến này.</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400">
                  <th className="w-10 py-2 pr-3 text-center">STT</th>
                  <th className="py-2 pr-3">Họ tên</th>
                  <th className="py-2 pr-3">Email</th>
                  <th className="py-2 pr-3">Số điện thoại</th>
                  <th className="py-2 text-right">Số ghế</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map((customer, index) => (
                  <tr key={customer.bookingId}>
                    <td className="py-2 pr-3 text-center text-slate-400">{index + 1}</td>
                    <td className="py-2 pr-3 font-semibold text-slate-800">{customer.customerName || "Chưa có tên"}</td>
                    <td className="py-2 pr-3 text-slate-600">{customer.customerEmail || "—"}</td>
                    <td className="py-2 pr-3 text-slate-600">{customer.customerPhone || "—"}</td>
                    <td className="py-2 text-right">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        {customer.seatCount ?? 1} ghế
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </ModalShell>
  );
}

function AdminTripManagementPage() {
  // keyword/filters: đang áp dụng; keywordInput/draft: đang chọn trên form, chỉ áp dụng khi bấm "Tìm kiếm"
  const [keywordInput, setKeywordInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [draft, setDraft] = useState(DEFAULT_FILTERS);
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(0);
  const [data, setData] = useState({ items: [], totalElements: 0, totalPages: 0, statusCounts: {} });
  const [isLoading, setIsLoading] = useState(true);
  const [provinces, setProvinces] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [selectedTrip, setSelectedTrip] = useState(null);
  const { showToast, toastElement } = useToast();
  const latestRequestRef = useRef(0);

  useEffect(() => {
    getAllProvinces().then((list) => setProvinces(list || [])).catch(() => {});
    // Tài xế đã duyệt (mới có thể tạo chuyến) cho ô lọc tài xế
    searchAdminDriversApi({ status: "APPROVED", sort: "NEWEST", page: 0, size: 100 })
      .then((result) => setDrivers(result?.items || []))
      .catch(() => {});
  }, []);

  // Danh sách xã/phường theo tỉnh đang chọn trên form
  const [wards, setWards] = useState({ start: [], end: [] });
  useEffect(() => {
    let active = true;
    getAllWards(draft.startProvinceId)
      .then((list) => active && setWards((prev) => ({ ...prev, start: list || [] })))
      .catch(() => active && setWards((prev) => ({ ...prev, start: [] })));
    return () => { active = false; };
  }, [draft.startProvinceId]);
  useEffect(() => {
    let active = true;
    getAllWards(draft.endProvinceId)
      .then((list) => active && setWards((prev) => ({ ...prev, end: list || [] })))
      .catch(() => active && setWards((prev) => ({ ...prev, end: [] })));
    return () => { active = false; };
  }, [draft.endProvinceId]);

  const provinceMap = useMemo(
    () => Object.fromEntries(provinces.map((province) => [province.id, province.name])),
    [provinces],
  );
  const provinceName = useCallback((id, fallback = "—") => provinceMap[id] || fallback, [provinceMap]);

  const loadTrips = useCallback(async () => {
    const requestId = ++latestRequestRef.current;
    setIsLoading(true);
    try {
      const result = await searchAdminTripsApi({ keyword, status, ...filters, page, size: PAGE_SIZE });
      // Bỏ qua kết quả của request cũ về muộn hơn request mới
      if (requestId === latestRequestRef.current) setData(result);
    } catch (error) {
      if (requestId === latestRequestRef.current) {
        showToast(getApiErrorMessage(error, "Không tải được danh sách chuyến xe"), "error");
      }
    } finally {
      if (requestId === latestRequestRef.current) setIsLoading(false);
    }
  }, [keyword, status, filters, page, showToast]);

  useEffect(() => {
    loadTrips();
  }, [loadTrips]);

  const applyFilters = (event) => {
    event?.preventDefault();
    setKeyword(keywordInput.trim());
    setFilters(draft);
    setPage(0);
  };

  const changeStatus = (next) => {
    setStatus(next);
    setPage(0);
  };

  const hasActiveFilter =
    keywordInput.trim() !== "" || Object.keys(DEFAULT_FILTERS).some((key) => draft[key] !== DEFAULT_FILTERS[key]);

  const resetFilters = () => {
    setKeywordInput("");
    setKeyword("");
    setDraft(DEFAULT_FILTERS);
    setFilters(DEFAULT_FILTERS);
    setPage(0);
  };

  const totalPages = Math.max(1, data.totalPages || 0);
  const items = data.items || [];
  const counts = data.statusCounts || {};

  const locationSelect = ({ label, value, onChange, options, disabled, placeholder = "Tất cả" }) => (
    <label className="block w-[180px]">
      <span className="block text-xs font-bold uppercase tracking-wide text-slate-500">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} className={`${inputClass} mt-1 block`}>
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>{option.name}</option>
        ))}
      </select>
    </label>
  );

  // Đổi tỉnh thì bỏ chọn xã/phường cũ
  const locationFilters = (side, provinceLabel, wardLabel) => (
    <>
      {locationSelect({
        label: provinceLabel,
        value: draft[`${side}ProvinceId`],
        options: provinces,
        onChange: (value) => setDraft((prev) => ({ ...prev, [`${side}ProvinceId`]: value, [`${side}WardId`]: "" })),
      })}
      {locationSelect({
        label: wardLabel,
        value: draft[`${side}WardId`],
        options: wards[side],
        disabled: !draft[`${side}ProvinceId`],
        placeholder: draft[`${side}ProvinceId`] ? "Tất cả" : "Chọn tỉnh trước",
        onChange: (value) => setDraft((prev) => ({ ...prev, [`${side}WardId`]: value })),
      })}
    </>
  );

  return (
    <AdminLayout
      title="Quản lý chuyến xe"
      subtitle="Tra cứu toàn bộ chuyến xe tài xế đã tạo, lọc theo trạng thái, tuyến đường, ngày khởi hành và xem chi tiết chuyến."
      icon={FaCarSide}
      actions={(
        <Button variant="secondary" onClick={loadTrips} disabled={isLoading}>
          <FaSyncAlt className={isLoading ? "animate-spin" : ""} /> Làm mới
        </Button>
      )}
    >
      <Card className="mb-6">
        <form onSubmit={applyFilters} className="flex flex-wrap items-end gap-3">
          <label className="block w-[340px]">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Tìm kiếm</span>
            <div className="relative mt-1">
              <FaSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
                placeholder="Mã chuyến, địa chỉ điểm đi / điểm đến…"
                className={`${inputClass} pl-9`}
              />
            </div>
          </label>
          <DateRangeCalendar
            label="Ngày khởi hành"
            fromDate={draft.fromDate}
            toDate={draft.toDate}
            maxDate="9999-12-31"
            onChange={({ fromDate, toDate }) => setDraft((prev) => ({ ...prev, fromDate, toDate }))}
          />
          <label className="block w-[220px]">
            <span className="block text-xs font-bold uppercase tracking-wide text-slate-500">Tài xế</span>
            <select
              value={draft.driverId}
              onChange={(e) => setDraft((prev) => ({ ...prev, driverId: e.target.value }))}
              className={`${inputClass} mt-1 block`}
            >
              <option value="">Tất cả</option>
              {drivers.map((driver) => (
                <option key={driver.userId} value={driver.userId}>
                  {driver.fullName || driver.email}{driver.phoneNumber ? ` · ${driver.phoneNumber}` : ""}
                </option>
              ))}
            </select>
          </label>
          {locationFilters("start", "Tỉnh đi", "Xã/phường đi")}
          {locationFilters("end", "Tỉnh đến", "Xã/phường đến")}
          <Button type="submit" disabled={isLoading}>
            <FaSearch /> Tìm kiếm
          </Button>
          {hasActiveFilter ? (
            <Button type="button" variant="ghost" onClick={resetFilters}>
              <FaTimes /> Xóa bộ lọc
            </Button>
          ) : null}
        </form>
      </Card>

      <Card>
        <div role="tablist" className="mb-4 flex flex-wrap gap-1 border-b border-slate-200">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={status === tab.key}
              onClick={() => changeStatus(tab.key)}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-bold transition ${
                status === tab.key
                  ? "border-orange-500 text-orange-600"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              {tab.label}
              <span
                className={`rounded-full px-2 py-0.5 text-xs ${
                  status === tab.key ? "bg-orange-100 text-orange-700" : "bg-slate-100 text-slate-500"
                }`}
              >
                {counts[tab.key] ?? 0}
              </span>
            </button>
          ))}
        </div>

        {isLoading && items.length === 0 ? (
          <EmptyState>Đang tải danh sách chuyến xe…</EmptyState>
        ) : items.length === 0 ? (
          <EmptyState>{hasActiveFilter || status !== "ALL" ? "Không có chuyến nào khớp bộ lọc." : "Chưa có chuyến xe nào."}</EmptyState>
        ) : (
          <>
            <div className={`overflow-x-auto transition-opacity ${isLoading ? "opacity-60" : ""}`}>
              <table className="w-full min-w-[960px] text-sm">
                <thead>
                  <tr className="border-b-2 border-slate-300 text-left text-xs uppercase tracking-wide text-slate-400">
                    <th className="w-12 py-3 pr-3 text-center">STT</th>
                    <th className="py-3 pr-3">Tuyến</th>
                    <th className="py-3 pr-3">Khởi hành</th>
                    <th className="py-3 pr-3">Tài xế</th>
                    <th className="py-3 pr-3 text-center">Ghế đã đặt</th>
                    <th className="py-3 pr-3 text-center">Giá vé</th>
                    <th className="py-3 pr-3 text-center">Trạng thái</th>
                    <th className="py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((trip, index) => {
                    const tripStatus = tripStatusOf(trip);
                    return (
                      <tr key={trip.id} className="border-b border-slate-200 align-middle hover:bg-slate-50/70">
                        <td className="py-3 pr-3 text-center font-semibold text-slate-500">{page * PAGE_SIZE + index + 1}</td>
                        <td className="max-w-[300px] py-3 pr-3">
                          {(() => {
                            const provinceRoute = routeText(provinceMap[trip.startProvinceId], provinceMap[trip.endProvinceId]);
                            const addressRoute = routeText(trip.startAddressText, trip.endAddressText);
                            // Địa chỉ trùng tên tỉnh thì chỉ hiện một dòng
                            const showAddress = addressRoute && addressRoute !== provinceRoute;
                            return (
                              <>
                                {provinceRoute || addressRoute ? (
                                  <p className="font-bold text-slate-900">{provinceRoute || addressRoute}</p>
                                ) : null}
                              </>
                            );
                          })()}
                        </td>
                        <td className="py-3 pr-3 font-semibold text-slate-700">{formatDateTime(trip.departureTime)}</td>
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-slate-800">{trip.driverName || "—"}</p>
                          <p className="text-xs text-slate-500">
                            {[trip.driverEmail, trip.plateEmail].filter(Boolean).join(" · ") || "—"}
                          </p>
                        </td>
                        <td className="py-3 pr-3 text-center font-bold text-slate-800">
                          {bookedSeats(trip)}/{trip.seatTotal ?? 0}
                        </td>
                        <td className="py-3 pr-3 text-right font-bold text-slate-800">{formatVnd(trip.priceVnd)}</td>
                        <td className="py-3 pr-3 text-center font-semibold text-slate-800">
                          <StatusBadge tone={tripStatus.tone}>{tripStatus.label}</StatusBadge>
                        </td>
                        <td className="py-3 text-right">
                          <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={() => setSelectedTrip(trip)}>
                            <FaEye /> Xem
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
              <span>
                Hiển thị {page * PAGE_SIZE + 1}–{page * PAGE_SIZE + items.length} / {data.totalElements} chuyến
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  className="px-3 py-1.5 text-xs"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0 || isLoading}
                >
                  <FaChevronLeft /> Trước
                </Button>
                <span className="font-semibold">Trang {page + 1} / {totalPages}</span>
                <Button
                  variant="secondary"
                  className="px-3 py-1.5 text-xs"
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={page >= totalPages - 1 || isLoading}
                >
                  Sau <FaChevronRight />
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      {selectedTrip ? (
        <TripDetailModal trip={selectedTrip} provinceName={provinceName} onClose={() => setSelectedTrip(null)} />
      ) : null}
      {toastElement}
    </AdminLayout>
  );
}

export default AdminTripManagementPage;
