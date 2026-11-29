import { useCallback, useEffect, useRef, useState } from "react";
import { FaChevronLeft, FaChevronRight, FaEye, FaSearch, FaSyncAlt, FaTimes, FaUserFriends } from "react-icons/fa";
import AdminLayout from "../../components/admin/AdminLayout";
import {
  Button,
  Card,
  EmptyState,
  ModalShell,
  StatusBadge,
  formatDateTime,
  inputClass,
  useToast,
} from "../../components/admin/AdminUi";
import DateRangeCalendar from "../../components/admin/DateRangeCalendar";
import { searchAdminCustomersApi } from "../../services/adminApi";
import { getApiErrorMessage } from "../../services/authApi";
import { resolveImageUrl } from "../../utils/imageUrl";

const PAGE_SIZE = 20;

const DEFAULT_FILTERS = {
  verified: "ALL",
  sort: "NEWEST",
  // Lọc theo ngày tạo tài khoản (yyyy-MM-dd), rỗng = không lọc
  fromDate: "",
  toDate: "",
};

const FILTER_FIELDS = [
  {
    key: "verified",
    label: "Xác thực email",
    options: [
      { value: "ALL", label: "Tất cả" },
      { value: "VERIFIED", label: "Đã xác thực" },
      { value: "UNVERIFIED", label: "Chưa xác thực" },
    ],
  },
  {
    key: "sort",
    label: "Sắp xếp",
    options: [
      { value: "NEWEST", label: "Mới nhất" },
      { value: "OLDEST", label: "Cũ nhất" },
      { value: "NAME_ASC", label: "Tên A → Z" },
    ],
  },
];

const GENDER_LABEL = { MALE: "Nam", FEMALE: "Nữ", OTHER: "Khác" };

function formatDate(value) {
  if (!value) return "—";
  const [y, m, d] = String(value).slice(0, 10).split("-");
  return y && m && d ? `${d}/${m}/${y}` : String(value);
}

function verifiedBadge(customer) {
  return customer.verified
    ? { label: "Đã xác thực", tone: "green" }
    : { label: "Chưa xác thực", tone: "amber" };
}

function Avatar({ customer, size = "h-10 w-10 text-base" }) {
  const url = resolveImageUrl(customer.avatarUrl);
  if (url) {
    return <img src={url} alt={customer.fullName || "Ảnh đại diện"} className={`${size} rounded-full object-cover`} />;
  }
  return (
    <div className={`${size} flex items-center justify-center rounded-full bg-orange-100 font-extrabold text-orange-600`}>
      {(customer.fullName || customer.email || "?").trim().charAt(0).toUpperCase()}
    </div>
  );
}

function InfoRow({ label, children }) {
  return (
    <div className="flex justify-between gap-3 py-1.5 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-semibold text-slate-800">{children ?? "—"}</span>
    </div>
  );
}

function CustomerDetailModal({ customer, onClose }) {
  const verified = verifiedBadge(customer);
  const isAlsoDriver = (customer.roles || []).includes("DRIVER");
  return (
    <ModalShell title="Thông tin khách hàng" onClose={onClose}>
      <div className="mb-4 flex items-center gap-4">
        <Avatar customer={customer} size="h-20 w-20 text-2xl" />
        <div className="min-w-0">
          <p className="text-xl font-extrabold text-slate-900">{customer.fullName || "Chưa cập nhật tên"}</p>
          <p className="text-sm text-slate-500">{customer.email}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <StatusBadge tone={verified.tone}>{verified.label}</StatusBadge>
            {isAlsoDriver ? <StatusBadge tone="blue">Cũng là tài xế</StatusBadge> : null}
          </div>
        </div>
      </div>
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="divide-y divide-slate-100">
          <InfoRow label="Họ và tên">{customer.fullName || "—"}</InfoRow>
          <InfoRow label="Email">{customer.email || "—"}</InfoRow>
          <InfoRow label="Số điện thoại">{customer.phoneNumber || "—"}</InfoRow>
          <InfoRow label="Ngày sinh">{formatDate(customer.dateOfBirth)}</InfoRow>
          <InfoRow label="Giới tính">{GENDER_LABEL[customer.gender] || "—"}</InfoRow>
          <InfoRow label="Ngày tạo tài khoản">{customer.createdAt ? formatDateTime(customer.createdAt) : "—"}</InfoRow>
          <InfoRow label="Mã tài khoản">
            <span className="font-mono text-xs">{customer.id}</span>
          </InfoRow>
        </div>
      </section>
    </ModalShell>
  );
}

function AdminCustomerManagementPage() {
  // keyword/filters: đang áp dụng; keywordInput/draft: đang chọn trên form, chỉ áp dụng khi bấm "Tìm kiếm"
  const [keywordInput, setKeywordInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [draft, setDraft] = useState(DEFAULT_FILTERS);
  const [page, setPage] = useState(0);
  const [data, setData] = useState({ items: [], totalElements: 0, totalPages: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const { showToast, toastElement } = useToast();
  const latestRequestRef = useRef(0);

  const loadCustomers = useCallback(async () => {
    const requestId = ++latestRequestRef.current;
    setIsLoading(true);
    try {
      const result = await searchAdminCustomersApi({ keyword, ...filters, page, size: PAGE_SIZE });
      // Bỏ qua kết quả của request cũ về muộn hơn request mới
      if (requestId === latestRequestRef.current) setData(result);
    } catch (error) {
      if (requestId === latestRequestRef.current) {
        showToast(getApiErrorMessage(error, "Không tải được danh sách khách hàng"), "error");
      }
    } finally {
      if (requestId === latestRequestRef.current) setIsLoading(false);
    }
  }, [keyword, filters, page, showToast]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const applyFilters = (event) => {
    event?.preventDefault();
    setKeyword(keywordInput.trim());
    setFilters(draft);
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

  return (
    <AdminLayout
      title="Quản lý khách hàng"
      subtitle="Tra cứu tài khoản khách hàng, lọc theo trạng thái xác thực, ngày tạo tài khoản và xem chi tiết."
      icon={FaUserFriends}
      actions={(
        <Button variant="secondary" onClick={loadCustomers} disabled={isLoading}>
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
                placeholder="Tên, email, số điện thoại"
                className={`${inputClass} pl-9`}
              />
            </div>
          </label>
          <DateRangeCalendar
            label="Ngày tạo"
            fromDate={draft.fromDate}
            toDate={draft.toDate}
            onChange={({ fromDate, toDate }) => setDraft((prev) => ({ ...prev, fromDate, toDate }))}
          />
          {FILTER_FIELDS.map((field) => (
            <label key={field.key} className="block w-[160px]">
              <span className="block text-xs font-bold uppercase tracking-wide text-slate-500">{field.label}</span>
              <select
                value={draft[field.key]}
                onChange={(e) => setDraft((prev) => ({ ...prev, [field.key]: e.target.value }))}
                className={`${inputClass} mt-1 block`}
              >
                {field.options.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
          ))}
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

      <Card title={`Danh sách khách hàng (${data.totalElements ?? 0})`}>
        {isLoading && items.length === 0 ? (
          <EmptyState>Đang tải danh sách khách hàng…</EmptyState>
        ) : items.length === 0 ? (
          <EmptyState>{hasActiveFilter ? "Không có khách hàng nào khớp bộ lọc." : "Chưa có khách hàng nào."}</EmptyState>
        ) : (
          <>
            <div className={`overflow-x-auto transition-opacity ${isLoading ? "opacity-60" : ""}`}>
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="border-b-2 border-slate-300 text-left text-xs uppercase tracking-wide text-slate-400">
                    <th className="w-12 py-3 pr-3 text-center">STT</th>
                    <th className="py-3 pr-3">Khách hàng</th>
                    <th className="py-3 pr-3">Liên hệ</th>
                    <th className="py-3 pr-3">Ngày tạo</th>
                    <th className="py-3 pr-3">Trạng thái</th>
                    <th className="py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((customer, index) => {
                    const verified = verifiedBadge(customer);
                    return (
                      <tr key={customer.id} className="border-b border-slate-200 align-middle hover:bg-slate-50/70">
                        {/* STT nối tiếp qua các trang: trang 2 bắt đầu từ 21 */}
                        <td className="py-3 pr-3 text-center font-semibold text-slate-500">{page * PAGE_SIZE + index + 1}</td>
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-3">
                            <Avatar customer={customer} />
                            <p className="font-bold text-slate-900">{customer.fullName || "Chưa cập nhật tên"}</p>
                          </div>
                        </td>
                        <td className="py-3 pr-3 text-xs text-slate-600">
                          <p>Email: <span className="font-semibold text-slate-800">{customer.email || "—"}</span></p>
                          <p className="mt-0.5">SĐT: <span className="font-semibold text-slate-800">{customer.phoneNumber || "—"}</span></p>
                        </td>
                        <td className="py-3 pr-3 text-slate-600">{formatDate(customer.createdAt)}</td>
                        <td className="py-3 pr-3">
                          <StatusBadge tone={verified.tone}>{verified.label}</StatusBadge>
                        </td>
                        <td className="py-3 text-right">
                          <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={() => setSelectedCustomer(customer)}>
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
                Hiển thị {page * PAGE_SIZE + 1}–{page * PAGE_SIZE + items.length} / {data.totalElements} khách hàng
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

      {selectedCustomer ? (
        <CustomerDetailModal customer={selectedCustomer} onClose={() => setSelectedCustomer(null)} />
      ) : null}
      {toastElement}
    </AdminLayout>
  );
}

export default AdminCustomerManagementPage;
