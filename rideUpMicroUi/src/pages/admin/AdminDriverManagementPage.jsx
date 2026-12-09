import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  FaBan,
  FaCheck,
  FaChevronLeft,
  FaChevronRight,
  FaEdit,
  FaEye,
  FaLock,
  FaLockOpen,
  FaSearch,
  FaStar,
  FaSyncAlt,
  FaTimes,
  FaUsers,
} from "react-icons/fa";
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
import {
  approveDriverApi,
  approveVehicleApi,
  rejectDriverApi,
  rejectVehicleApi,
  searchAdminDriversApi,
  suspendDriverApi,
  unsuspendDriverApi,
  updateDriverDocumentsApi,
} from "../../services/adminApi";
import { getApiErrorMessage } from "../../services/authApi";
import { resolveImageUrl, vehicleBackAndExtraDocs } from "../../utils/imageUrl";

const PAGE_SIZE = 20;

// Bộ lọc gọn: ngày gửi + ngày duyệt + trạng thái áp dụng cho loại hồ sơ đang chọn (cá nhân hoặc xe)
const DEFAULT_FILTERS = {
  // Các khoảng ngày (yyyy-MM-dd), rỗng = không lọc
  sentFrom: "",
  sentTo: "",
  approvedFrom: "",
  approvedTo: "",
  target: "ALL", // ALL = cả hai, PROFILE = hồ sơ cá nhân, VEHICLE = hồ sơ xe
  status: "ALL",
  lockStatus: "ALL",
};

const DATE_FILTERS = [
  { label: "Ngày gửi", fromKey: "sentFrom", toKey: "sentTo" },
  { label: "Ngày duyệt", fromKey: "approvedFrom", toKey: "approvedTo" },
];

const FILTER_FIELDS = [
  {
    key: "target",
    label: "Loại hồ sơ",
    options: [
      { value: "ALL", label: "Tất cả" },
      { value: "PROFILE", label: "Hồ sơ cá nhân" },
      { value: "VEHICLE", label: "Hồ sơ xe" },
    ],
  },
  {
    key: "status",
    label: "Trạng thái",
    options: [
      { value: "ALL", label: "Tất cả" },
      { value: "PENDING", label: "Chờ duyệt" },
      { value: "APPROVED", label: "Đã duyệt" },
      { value: "REJECTED", label: "Bị từ chối" },
      { value: "SUSPENDED", label: "Tạm khóa" },
    ],
  },
  {
    key: "lockStatus",
    label: "Nhận chuyến",
    options: [
      { value: "ALL", label: "Tất cả" },
      { value: "ACTIVE", label: "Đang hoạt động" },
      { value: "LOCKED", label: "Bị khóa" },
    ],
  },
];

const DRIVER_STATUS = {
  PENDING: { label: "Chờ duyệt", tone: "amber" },
  APPROVED: { label: "Đã duyệt", tone: "green" },
  REJECTED: { label: "Bị từ chối", tone: "red" },
  SUSPENDED: { label: "Tạm khóa", tone: "red" },
};

const VEHICLE_TYPE_LABELS = {
  CAR_4_SEAT: "Ô tô 4 chỗ",
  CAR_5_SEAT: "Ô tô 5 chỗ",
  CAR_7_SEAT: "Ô tô 7 chỗ",
  VAN_9_SEAT: "Xe van 9 chỗ",
  VAN_12_SEAT: "Xe van 12 chỗ",
  LIMOUSINE_9_SEAT: "Limousine 9 chỗ",
  LIMOUSINE_11_SEAT: "Limousine 11 chỗ",
  MINIBUS_16_SEAT: "Minibus 16 chỗ",
  MINIBUS_24_SEAT: "Minibus 24 chỗ",
  BUS_29_SEAT: "Xe khách 29 chỗ",
  BUS_35_SEAT: "Xe khách 35 chỗ",
  BUS_45_SEAT: "Xe khách 45 chỗ",
};

// Lý do gợi ý: giữ giống trang Duyệt tài xế / Duyệt phương tiện
const REJECT_PRESETS = {
  driver: [
    "Ảnh chụp CCCD/GPLX bị mờ, lóa sáng",
    "Khuôn mặt chụp eKYC không trùng khớp CCCD",
    "Giấy phép lái xe đã hết hạn",
    "Thông tin cá nhân không trùng khớp giấy tờ",
  ],
  vehicle: [
    "Giấy tờ xe chưa hợp lệ",
    "Ảnh đăng ký xe không hợp lệ",
    "Thông tin xe và biển số không trùng khớp",
    "Đăng kiểm hoặc bảo hiểm xe đã hết hạn",
  ],
};

// Xe chờ duyệt = có xe, chưa duyệt, chưa bị từ chối (cùng điều kiện backend cho phép duyệt)
function isVehiclePending(driver) {
  return Boolean(driver.vehicleId) && !driver.isVehicleVerified && !driver.vehicleRejectedAt;
}

function formatDate(value) {
  if (!value) return "—";
  const [y, m, d] = String(value).slice(0, 10).split("-");
  return y && m && d ? `${d}/${m}/${y}` : String(value);
}

function vehicleBadge(driver) {
  if (!driver.vehicleId) return { label: "Chưa có xe", tone: "slate" };
  if (driver.isVehicleVerified) return { label: "Xe đã duyệt", tone: "green" };
  if (driver.vehicleRejectedAt) return { label: "Xe bị từ chối", tone: "red" };
  return { label: "Xe chờ duyệt", tone: "amber" };
}

// 5 sao, tô vàng theo điểm (hỗ trợ tô một phần, VD 4.3 → sao thứ 5 tô 30%)
function RatingStars({ value }) {
  const rating = Math.max(0, Math.min(5, Number(value) || 0));
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-flex gap-0.5">
        {[0, 1, 2, 3, 4].map((i) => {
          const fill = Math.max(0, Math.min(1, rating - i)) * 100;
          return (
            <span key={i} className="relative inline-block text-xs leading-none">
              <FaStar className="text-slate-200" />
              <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill}%` }}>
                <FaStar className="text-amber-400" />
              </span>
            </span>
          );
        })}
      </span>
      <span className="text-xs font-semibold text-slate-600">{rating.toFixed(1)}</span>
    </span>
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

// Nhãn nhỏ phía trên, giá trị bên dưới: dùng cho lưới nhiều cột (thông tin xe)
function StackRow({ label, children }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-0.5 break-words text-sm font-semibold text-slate-800">{children ?? "—"}</p>
    </div>
  );
}

function InfoSection({ title, children, docs, docsSide = false, docsGridClass, rowsClass, docHeightClass }) {
  // docsSide: thông tin bên trái, ảnh bên phải
  if (docsSide && docs?.length) {
    return (
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row">
        <div className="min-w-0 flex-1">
          <h4 className="mb-1 text-xs font-extrabold uppercase tracking-wide text-slate-500">{title}</h4>
          <div className={rowsClass || "divide-y divide-slate-100"}>{children}</div>
        </div>
        <div className={docsGridClass || "grid w-full gap-3 sm:w-48 sm:shrink-0"}>
          {docs.map((doc) => (
            <DocThumb key={doc.label} doc={doc} />
          ))}
        </div>
      </section>
    );
  }
  return (
    <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4">
      <h4 className="mb-1 text-xs font-extrabold uppercase tracking-wide text-slate-500">{title}</h4>
      <div className={rowsClass || "divide-y divide-slate-100"}>{children}</div>
      {docs?.length ? (
        // mt-auto: đẩy ảnh xuống đáy để ảnh 2 khung cạnh nhau luôn thẳng hàng
        <div className={`mt-auto grid gap-3 pt-3 ${docsGridClass || (docs.length > 1 ? "grid-cols-2" : "grid-cols-1")}`}>
          {docs.map((doc) => (
            <DocThumb key={doc.label} doc={doc} heightClass={docHeightClass} />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function DocThumb({ doc, heightClass = "h-40" }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-sm">
      {doc.url ? (
        <a href={doc.url} target="_blank" rel="noreferrer" title={doc.label}>
          <img src={doc.url} alt={doc.label} className={`${heightClass} w-full object-cover transition hover:scale-105`} loading="lazy" />
        </a>
      ) : (
        <div className={`flex ${heightClass} items-center justify-center text-xs font-semibold text-slate-400`}>Chưa có ảnh</div>
      )}
      <p className="border-t border-slate-100 bg-white px-3 py-2 text-center text-xs font-semibold text-slate-600">{doc.label}</p>
    </div>
  );
}

const GENDER_LABEL = { MALE: "Nam", FEMALE: "Nữ", OTHER: "Khác" };

// GPLX hết hạn khi ngày hết hạn < hôm nay; không có ngày hết hạn = không thời hạn
function isGplxExpired(expiryDate) {
  if (!expiryDate) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(expiryDate) < today;
}

function DriverDetailModal({ driver, onClose, onUpdated, showToast }) {
  const [busy, setBusy] = useState("");
  const [rejectTarget, setRejectTarget] = useState(null); // "driver" | "vehicle" | null
  const [rejectReason, setRejectReason] = useState("");
  const [isEditingDocs, setIsEditingDocs] = useState(false);

  const canReviewDriver = driver.status === "PENDING";
  const canReviewVehicle = isVehiclePending(driver);
  // Mở sẵn tab đang cần duyệt để admin xem giấy tờ ngay; không có gì chờ duyệt thì mở tab Hoạt động
  const [activeTab, setActiveTab] = useState(() =>
    !canReviewDriver && canReviewVehicle ? "vehicle" : "driver");

  const runAction = async (key, action, patch, successMessage) => {
    setBusy(key);
    try {
      await action();
      showToast(successMessage);
      setRejectTarget(null);
      setRejectReason("");
      onUpdated({ ...driver, ...patch });
    } catch (error) {
      showToast(getApiErrorMessage(error, "Thao tác thất bại"), "error");
    } finally {
      setBusy("");
    }
  };

  const approveDriver = () => {
    runAction("approve-driver", () => approveDriverApi(driver.id),
      { status: "APPROVED", approvedAt: new Date().toISOString(), rejectionReason: null },
      "Đã duyệt hồ sơ tài xế");
  };

  const approveVehicle = () => {
    runAction("approve-vehicle", () => approveVehicleApi(driver.vehicleId),
      { isVehicleVerified: true, isVehicleActive: true, vehicleRejectedAt: null, vehicleRejectionReason: null },
      "Đã duyệt phương tiện");
  };

  const confirmReject = () => {
    const reason = rejectReason.trim();
    if (!reason) return;
    if (rejectTarget === "driver") {
      runAction("reject-driver", () => rejectDriverApi(driver.id, reason),
        { status: "REJECTED", rejectionReason: reason, approvedAt: null },
        "Đã từ chối hồ sơ tài xế");
    } else {
      runAction("reject-vehicle", () => rejectVehicleApi(driver.vehicleId, reason),
        {
          isVehicleVerified: false,
          isVehicleActive: false,
          vehicleRejectedAt: new Date().toISOString(),
          vehicleRejectionReason: reason,
        },
        "Đã từ chối phương tiện");
    }
  };

  const cancelReject = () => {
    setRejectTarget(null);
    setRejectReason("");
  };

  const footer = rejectTarget ? (
    <div>
      <p className="text-sm font-bold text-slate-800">
        {rejectTarget === "driver" ? "Lý do từ chối hồ sơ tài xế" : "Lý do từ chối phương tiện"}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {REJECT_PRESETS[rejectTarget].map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => setRejectReason(preset)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              rejectReason === preset
                ? "border-rose-300 bg-rose-50 font-semibold text-rose-700"
                : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
            }`}
          >
            {preset}
          </button>
        ))}
      </div>
      <textarea
        rows={2}
        value={rejectReason}
        onChange={(e) => setRejectReason(e.target.value)}
        placeholder="Lý do sẽ được gửi cho tài xế để chụp lại / bổ sung hồ sơ…"
        className={`${inputClass} mt-2 resize-none`}
      />
      <div className="mt-3 flex justify-end gap-2">
        <Button variant="secondary" onClick={cancelReject} disabled={Boolean(busy)}>
          Hủy
        </Button>
        <Button variant="danger" onClick={confirmReject} disabled={Boolean(busy) || !rejectReason.trim()}>
          <FaBan /> {busy ? "Đang xử lý…" : "Xác nhận từ chối"}
        </Button>
      </div>
    </div>
  ) : canReviewDriver || canReviewVehicle ? (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {canReviewDriver ? (
        <>
          <Button variant="secondary" onClick={() => setRejectTarget("driver")} disabled={Boolean(busy)}>
            <FaBan /> Từ chối hồ sơ
          </Button>
          <Button onClick={approveDriver} disabled={Boolean(busy)}>
            <FaCheck /> {busy === "approve-driver" ? "Đang duyệt…" : "Duyệt hồ sơ"}
          </Button>
        </>
      ) : null}
      {canReviewVehicle ? (
        <>
          <Button variant="secondary" onClick={() => setRejectTarget("vehicle")} disabled={Boolean(busy)}>
            <FaBan /> Từ chối xe
          </Button>
          <Button onClick={approveVehicle} disabled={Boolean(busy)}>
            <FaCheck /> {busy === "approve-vehicle" ? "Đang duyệt…" : "Duyệt xe"}
          </Button>
        </>
      ) : null}
    </div>
  ) : null;

  const status = DRIVER_STATUS[driver.status] || { label: driver.status || "—", tone: "slate" };
  const vehicle = vehicleBadge(driver);
  const avatarUrl = resolveImageUrl(driver.avatarUrl || driver.portraitImage);
  const [isAvatarOpen, setIsAvatarOpen] = useState(false);
  const cccdDocs = [
    { label: "CCCD mặt trước", url: resolveImageUrl(driver.cccdImageFront) },
    { label: "CCCD mặt sau", url: resolveImageUrl(driver.cccdImageBack) },
  ];
  const gplxDocs = [
    { label: "GPLX mặt trước", url: resolveImageUrl(driver.gplxImageFront) },
    { label: "GPLX mặt sau", url: resolveImageUrl(driver.gplxImageBack) },
  ];
  const gplxExpired = isGplxExpired(driver.gplxExpiryDate);
  const vehicleDocs = driver.vehicleId
    ? [
        { label: "Đăng ký xe mặt trước", url: resolveImageUrl(driver.registrationImage) },
        ...vehicleBackAndExtraDocs(driver),
        { label: "Hình ảnh xe", url: resolveImageUrl(driver.vehicleImage) },
      ]
    : [];
  // Ảnh xe hiển thị lớn riêng, các giấy tờ còn lại xếp hàng ngang
  const vehiclePhoto = vehicleDocs.find((doc) => doc.label === "Hình ảnh xe");
  const vehiclePapers = vehicleDocs.filter((doc) => doc !== vehiclePhoto);

  const tabs = [
    { key: "driver", label: "Thông tin cá nhân", pending: canReviewDriver },
    { key: "vehicle", label: "Thông tin xe", pending: canReviewVehicle },
  ];

  return (
    <ModalShell title="Thông tin tài xế" onClose={onClose} maxWidth="max-w-6xl h-[95vh] !max-h-[95vh]" footer={footer}>
      <div className="mb-4">
        <div className="flex min-w-0 items-center gap-4">
          {avatarUrl ? (
            <button type="button" onClick={() => setIsAvatarOpen(true)} title="Xem ảnh đại diện" className="shrink-0 rounded-full">
              <img
                src={avatarUrl}
                alt={driver.fullName || "Ảnh đại diện"}
                className="h-20 w-20 rounded-full border-2 border-white object-cover shadow-md ring-2 ring-orange-200"
              />
            </button>
          ) : (
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-orange-100 text-2xl font-extrabold text-orange-600 ring-2 ring-orange-200">
              {(driver.fullName || driver.email || "?").trim().charAt(0).toUpperCase()}
            </div>
          )}
          {/* Bấm ảnh đại diện: phóng to dạng ô tròn ngay trên trang, bấm ra ngoài để đóng */}
          {isAvatarOpen && avatarUrl ? (
            <div
              className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/70"
              onClick={() => setIsAvatarOpen(false)}
            >
              <img
                src={avatarUrl}
                alt={driver.fullName || "Ảnh đại diện"}
                className="h-[min(32rem,85vw,85vh)] w-[min(32rem,85vw,85vh)] rounded-full border-4 border-white object-cover shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              />
              <button
                type="button"
                onClick={() => setIsAvatarOpen(false)}
                className="absolute right-6 top-6 rounded-full bg-white/90 px-3 py-1 text-lg font-bold text-slate-700 hover:bg-white"
                aria-label="Đóng"
              >
                ×
              </button>
            </div>
          ) : null}
          {/* Tên + liên hệ nằm bên phải ảnh đại diện */}
          <div className="min-w-0">
            <p className="text-xl font-extrabold text-slate-900">{driver.fullName || "Chưa cập nhật tên"}</p>
            <p className="text-sm text-slate-500">{driver.email}</p>
            {driver.phoneNumber ? <p className="text-sm text-slate-500">{driver.phoneNumber}</p> : null}
            {driver.isLocked ? (
              <div className="mt-2 flex flex-wrap gap-2">
                <StatusBadge tone="red">Bị khóa nhận chuyến</StatusBadge>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div role="tablist" className="mb-4 flex gap-1 border-b border-slate-200">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-bold transition ${
              activeTab === tab.key
                ? "border-orange-500 text-orange-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {tab.label}
            {tab.pending ? <span className="h-2 w-2 rounded-full bg-amber-400" title="Đang chờ duyệt" /> : null}
          </button>
        ))}
        {/* Nút sửa giấy tờ nằm cùng hàng tab, bên phải; chỉ hiện ở tab thông tin cá nhân */}
        {activeTab === "driver" ? (
          <div className="ml-auto self-center pb-1">
            <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={() => setIsEditingDocs(true)}>
              <FaEdit /> Cập nhật thông tin CCCD / GPLX
            </Button>
          </div>
        ) : null}
      </div>

      {activeTab === "driver" ? (
        <>
          {driver.status === "SUSPENDED" ? (
            <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <strong>Tài khoản đang tạm khóa</strong>
              {driver.rejectedAt ? ` (${formatDateTime(driver.rejectedAt)})` : ""}
              {driver.rejectionReason ? `: ${driver.rejectionReason}` : ""}
            </div>
          ) : null}
          {driver.status === "REJECTED" && driver.rejectionReason ? (
            <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <strong>Lý do từ chối:</strong> {driver.rejectionReason}
            </div>
          ) : null}



          <div className="grid gap-4 md:grid-cols-2">
            <InfoSection title="Căn cước công dân" docs={cccdDocs}>
              <InfoRow label="Số CCCD">{driver.cccd}</InfoRow>
              <InfoRow label="Họ và tên">{driver.fullName}</InfoRow>
              <InfoRow label="Ngày sinh">{driver.dateOfBirth ? formatDate(driver.dateOfBirth) : "—"}</InfoRow>
              <InfoRow label="Giới tính">{GENDER_LABEL[driver.gender] || "—"}</InfoRow>
              <InfoRow label="Nơi thường trú">{driver.cccdAddress || "—"}</InfoRow>
              <InfoRow label="Ngày cấp">{driver.cccdIssueDate ? formatDate(driver.cccdIssueDate) : "—"}</InfoRow>
            </InfoSection>

            <InfoSection title="Giấy phép lái xe" docs={gplxDocs}>
              <InfoRow label="Số GPLX">{driver.gplx}</InfoRow>
              <InfoRow label="Hạng">{driver.gplxClasses?.length ? driver.gplxClasses.join(", ") : "—"}</InfoRow>
              <InfoRow label="Ngày cấp">{driver.gplxIssueDate ? formatDate(driver.gplxIssueDate) : "—"}</InfoRow>
              <InfoRow label="Ngày hết hạn">
                {driver.gplxExpiryDate ? (
                  <span className={gplxExpired ? "text-red-600" : ""}>
                    {formatDate(driver.gplxExpiryDate)}
                    {gplxExpired ? " (đã hết hạn)" : ""}
                  </span>
                ) : (
                  "Không thời hạn"
                )}
              </InfoRow>
              <InfoRow label="Nơi cấp">{driver.gplxIssuePlace}</InfoRow>
            </InfoSection>
          </div>

          <div className="mt-4">

          </div>
        </>
      ) : null}

      {activeTab === "vehicle" ? (
        driver.vehicleId ? (
          <>
            {driver.vehicleRejectedAt ? (
              <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                <strong>Phương tiện bị từ chối</strong> ({formatDateTime(driver.vehicleRejectedAt)})
                {driver.vehicleRejectionReason ? `: ${driver.vehicleRejectionReason}` : ""}
              </div>
            ) : null}

            {/* Thông tin xe bên trái, ảnh xe to bên phải; giấy tờ xe xếp hàng ngang bên dưới */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex flex-col gap-4 md:flex-row md:items-start">
                <div className="grid flex-1 grid-cols-2 content-start gap-x-6 gap-y-4 py-2 sm:grid-cols-3">
                  <StackRow label="Biển số">{driver.plateNumber}</StackRow>
                  <StackRow label="Hãng xe">{driver.vehicleBrand || "—"}</StackRow>
                  <StackRow label="Dòng xe">{driver.vehicleModel || "—"}</StackRow>
                  <StackRow label="Loại xe">{VEHICLE_TYPE_LABELS[driver.vehicleType] || driver.vehicleType}</StackRow>
                  <StackRow label="Màu xe">{driver.vehicleColor || "—"}</StackRow>
                </div>
                {vehiclePhoto ? (
                  <div className="w-full md:w-[26rem] md:shrink-0">
                    <DocThumb doc={vehiclePhoto} heightClass="h-64" />
                  </div>
                ) : null}
              </div>
              {vehiclePapers.length ? (
                <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                  {vehiclePapers.map((doc) => (
                    <DocThumb key={doc.label} doc={doc} />
                  ))}
                </div>
              ) : null}
            </section>
          </>
        ) : (
          <EmptyState>Tài xế chưa đăng ký phương tiện.</EmptyState>
        )
      ) : null}

      {isEditingDocs ? (
        <EditDriverDocumentsModal
          driver={driver}
          showToast={showToast}
          onClose={() => setIsEditingDocs(false)}
          onSaved={(updated) => {
            setIsEditingDocs(false);
            onUpdated({ ...driver, ...updated });
          }}
        />
      ) : null}
    </ModalShell>
  );
}

// Admin sửa thông tin CCCD / GPLX sau khi đối chiếu giấy tờ gốc; có hiệu lực ngay, không đổi trạng thái duyệt
function EditDriverDocumentsModal({ driver, onClose, onSaved, showToast }) {
  const toDateInput = (value) => (value ? String(value).slice(0, 10) : "");
  const [form, setForm] = useState({
    cccd: driver.cccd || "",
    fullName: driver.fullName || "",
    dateOfBirth: toDateInput(driver.dateOfBirth),
    gender: driver.gender || "",
    cccdAddress: driver.cccdAddress || "",
    cccdIssueDate: toDateInput(driver.cccdIssueDate),
    gplx: driver.gplx || "",
    gplxClasses: (driver.gplxClasses || []).join(", "),
    gplxIssueDate: toDateInput(driver.gplxIssueDate),
    gplxExpiryDate: toDateInput(driver.gplxExpiryDate),
    gplxNoExpiry: !driver.gplxExpiryDate,
    gplxIssuePlace: driver.gplxIssuePlace || "",
  });
  const [files, setFiles] = useState({});
  const [saving, setSaving] = useState(false);
  const update = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const save = async () => {
    if (!form.cccd.trim() || !form.gplx.trim()) {
      showToast("Số CCCD và số GPLX không được để trống", "error");
      return;
    }
    if (!form.gplxNoExpiry && !form.gplxExpiryDate) {
      showToast("Nhập ngày hết hạn GPLX hoặc chọn \"Không thời hạn\"", "error");
      return;
    }
    setSaving(true);
    try {
      const updated = await updateDriverDocumentsApi(driver.id, {
        ...form,
        gplxClasses: form.gplxClasses.split(",").map((c) => c.trim()).filter(Boolean),
        gplxExpiryDate: form.gplxNoExpiry ? "" : form.gplxExpiryDate,
        gplxNoExpiry: form.gplxNoExpiry ? "true" : "",
        ...files,
      });
      showToast("Đã cập nhật thông tin tài xế");
      onSaved(updated || {});
    } catch (error) {
      showToast(getApiErrorMessage(error, "Không cập nhật được thông tin"), "error");
      setSaving(false);
    }
  };

  const textField = (label, key, type = "text") => (
    <label className="block">
      <span className="text-xs font-bold text-slate-500">{label}</span>
      <input type={type} value={form[key]} onChange={(e) => update(key, e.target.value)} className={`${inputClass} mt-1 block`} />
    </label>
  );
  const fileField = (label, key) => (
    <label className="block">
      <span className="text-xs font-bold text-slate-500">{label}</span>
      <input
        type="file"
        accept="image/*"
        onChange={(e) => setFiles((prev) => ({ ...prev, [key]: e.target.files?.[0] }))}
        className="mt-1 block w-full text-xs text-slate-600 file:mr-2 file:rounded-lg file:border-0 file:bg-orange-50 file:px-3 file:py-1.5 file:font-semibold file:text-orange-600"
      />
    </label>
  );

  const footer = (
    <div className="flex justify-end gap-2">
      <Button variant="secondary" onClick={onClose} disabled={saving}>Hủy</Button>
      <Button onClick={save} disabled={saving}>
        <FaCheck /> {saving ? "Đang lưu…" : "Lưu thay đổi"}
      </Button>
    </div>
  );

  return (
    <ModalShell title="Sửa thông tin CCCD / GPLX" onClose={onClose} maxWidth="max-w-4xl" footer={footer}>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-3">
          <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">Căn cước công dân</h4>
          {textField("Số CCCD", "cccd")}
          {textField("Họ và tên", "fullName")}
          <div className="grid grid-cols-2 gap-3">
            {textField("Ngày sinh", "dateOfBirth", "date")}
            <label className="block">
              <span className="text-xs font-bold text-slate-500">Giới tính</span>
              <select value={form.gender} onChange={(e) => update("gender", e.target.value)} className={`${inputClass} mt-1 block`}>
                <option value="">—</option>
                {Object.entries(GENDER_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>
          </div>
          {textField("Nơi thường trú", "cccdAddress")}
          {textField("Ngày cấp", "cccdIssueDate", "date")}
          <div className="grid grid-cols-2 gap-3">
            {fileField("Ảnh mặt trước", "cccdImageFront")}
            {fileField("Ảnh mặt sau", "cccdImageBack")}
          </div>
        </div>
        <div className="space-y-3">
          <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">Giấy phép lái xe</h4>
          {textField("Số GPLX", "gplx")}
          {textField("Hạng (cách bởi dấu \",\")", "gplxClasses")}
          {textField("Ngày cấp", "gplxIssueDate", "date")}
          <div>
            <span className="text-xs font-bold text-slate-500">Ngày hết hạn</span>
            <div className="mt-1 flex items-center gap-3">
              <input
                type="date"
                value={form.gplxExpiryDate}
                disabled={form.gplxNoExpiry}
                onChange={(e) => update("gplxExpiryDate", e.target.value)}
                className={`${inputClass} block disabled:opacity-50`}
              />
              <label className="flex shrink-0 items-center gap-1.5 text-sm text-slate-600">
                <input type="checkbox" checked={form.gplxNoExpiry} onChange={(e) => update("gplxNoExpiry", e.target.checked)} />
                Không thời hạn
              </label>
            </div>
          </div>
          {textField("Nơi cấp", "gplxIssuePlace")}
          <div className="grid grid-cols-2 gap-3">
            {fileField("Ảnh mặt trước", "gplxImageFront")}
            {fileField("Ảnh mặt sau", "gplxImageBack")}
          </div>
        </div>
      </div>
    </ModalShell>
  );
}

// Hộp xác nhận tạm khóa (bắt buộc nhập lý do, lý do hiện cho tài xế khi đăng nhập) hoặc mở khóa
function SuspendDriverModal({ driver, onClose, onDone, showToast }) {
  const isSuspended = driver.status === "SUSPENDED";
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      if (isSuspended) {
        await unsuspendDriverApi(driver.id);
        showToast("Đã mở khóa tài khoản tài xế");
      } else {
        await suspendDriverApi(driver.id, reason.trim());
        showToast("Đã tạm khóa tài khoản tài xế");
      }
      onDone();
    } catch (error) {
      showToast(getApiErrorMessage(error, isSuspended ? "Không mở khóa được tài khoản" : "Không tạm khóa được tài khoản"), "error");
      setBusy(false);
    }
  };

  const footer = (
    <div className="flex justify-end gap-2">
      <Button variant="secondary" onClick={onClose} disabled={busy}>Hủy</Button>
      {isSuspended ? (
        <Button onClick={submit} disabled={busy}>
          <FaLockOpen /> {busy ? "Đang xử lý…" : "Mở khóa"}
        </Button>
      ) : (
        <Button variant="danger" onClick={submit} disabled={busy || !reason.trim()}>
          <FaLock /> {busy ? "Đang xử lý…" : "Xác nhận tạm khóa"}
        </Button>
      )}
    </div>
  );

  return (
    <ModalShell title={isSuspended ? "Mở khóa tài khoản" : "Tạm khóa tài khoản"} onClose={onClose} footer={footer}>
      <p className="text-sm text-slate-600">
        Tài xế: <strong className="text-slate-900">{driver.fullName || driver.email}</strong>
      </p>
      {isSuspended ? (
        <p className="mt-2 text-sm text-slate-600">
          Lý do đang khóa: <span className="font-semibold text-slate-800">{driver.rejectionReason || "—"}</span>
          <br />Sau khi mở khóa, tài xế đăng nhập và hoạt động lại bình thường.
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm text-slate-600">
            Tài xế sẽ không đăng nhập được và được thông báo lý do, kèm hướng dẫn liên hệ tổng đài hoặc tới văn phòng.
          </p>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Nhập lý do tạm khóa…"
            className={`${inputClass} mt-3 resize-none`}
            autoFocus
          />
        </>
      )}
    </ModalShell>
  );
}

// Bộ lọc ban đầu lấy từ URL (vd: /admin/drivers?status=PENDING từ thẻ "Tài xế chờ duyệt" ở Dashboard).
// Chỉ nhận giá trị có trong danh sách lựa chọn, giá trị lạ thì dùng mặc định.
function filtersFromQuery(searchParams) {
  const next = { ...DEFAULT_FILTERS };
  FILTER_FIELDS.forEach((field) => {
    const value = searchParams.get(field.key);
    if (value && field.options.some((option) => option.value === value)) next[field.key] = value;
  });
  // Tương thích link cũ ?vehicleStatus=... => chuyển sang lọc hồ sơ xe
  const vehicleStatus = searchParams.get("vehicleStatus");
  if (vehicleStatus && vehicleStatus !== "ALL") {
    next.target = "VEHICLE";
    next.status = vehicleStatus === "VERIFIED" ? "APPROVED" : vehicleStatus;
  }
  return next;
}

// Chuyển bộ lọc gọn trên form sang tham số API theo loại hồ sơ đang chọn
function toApiParams(filters) {
  const { sentFrom, sentTo, approvedFrom, approvedTo, target, status, lockStatus } = filters;
  // Xe không có trạng thái tạm khóa: chọn "Tạm khóa" thì chỉ lọc theo hồ sơ tài xế
  const vehicleStatus = status === "APPROVED" ? "VERIFIED" : status === "SUSPENDED" ? "ALL" : status;
  // Tất cả: cả hồ sơ cá nhân và hồ sơ xe cùng thỏa điều kiện
  if (target === "ALL") {
    return {
      lockStatus,
      status,
      vehicleStatus,
      submittedFrom: sentFrom,
      submittedTo: sentTo,
      vehicleSubmittedFrom: sentFrom,
      vehicleSubmittedTo: sentTo,
      fromDate: approvedFrom,
      toDate: approvedTo,
      vehicleApprovedFrom: approvedFrom,
      vehicleApprovedTo: approvedTo,
    };
  }
  if (target === "VEHICLE") {
    return {
      lockStatus,
      vehicleStatus,
      vehicleSubmittedFrom: sentFrom,
      vehicleSubmittedTo: sentTo,
      vehicleApprovedFrom: approvedFrom,
      vehicleApprovedTo: approvedTo,
    };
  }
  return {
    lockStatus,
    status,
    submittedFrom: sentFrom,
    submittedTo: sentTo,
    fromDate: approvedFrom,
    toDate: approvedTo,
  };
}

function AdminDriverManagementPage() {
  const [searchParams] = useSearchParams();
  const [keywordInput, setKeywordInput] = useState("");
  const [keyword, setKeyword] = useState("");
  // filters: bộ lọc đang áp dụng; draft: giá trị đang chọn trên form, chỉ áp dụng khi bấm "Tìm kiếm"
  const [filters, setFilters] = useState(() => filtersFromQuery(searchParams));
  const [draft, setDraft] = useState(filters);
  const [page, setPage] = useState(0);
  const [data, setData] = useState({ items: [], totalElements: 0, totalPages: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [selectedDriver, setSelectedDriver] = useState(null);
  const [suspendTarget, setSuspendTarget] = useState(null);
  const { showToast, toastElement } = useToast();
  const latestRequestRef = useRef(0);

  const loadDrivers = useCallback(async () => {
    const requestId = ++latestRequestRef.current;
    setIsLoading(true);
    try {
      const result = await searchAdminDriversApi({ keyword, ...toApiParams(filters), page, size: PAGE_SIZE });
      // Bỏ qua kết quả của request cũ về muộn hơn request mới
      if (requestId === latestRequestRef.current) setData(result);
    } catch (error) {
      if (requestId === latestRequestRef.current) {
        showToast(getApiErrorMessage(error, "Không tải được danh sách tài xế"), "error");
      }
    } finally {
      if (requestId === latestRequestRef.current) setIsLoading(false);
    }
  }, [keyword, filters, page, showToast]);

  useEffect(() => {
    loadDrivers();
  }, [loadDrivers]);

  const updateDraft = (key, value) => setDraft((prev) => ({ ...prev, [key]: value }));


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
      title="Quản lý tài xế"
      subtitle="Tra cứu toàn bộ tài xế đã gửi hồ sơ, lọc theo trạng thái hồ sơ, phương tiện, khả năng nhận chuyến và xem chi tiết giấy tờ."
      icon={FaUsers}
      actions={(
        <Button variant="secondary" onClick={loadDrivers} disabled={isLoading}>
          <FaSyncAlt className={isLoading ? "animate-spin" : ""} /> Làm mới
        </Button>
      )}
    >
      <Card className="mb-6">
        <form onSubmit={applyFilters} className="flex flex-wrap items-end gap-3">
          <label className="block w-[200px]">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Tìm kiếm</span>
            <input
              type="text"
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              placeholder="Tên, SĐT, CCCD, GPLX, email"
              className={`${inputClass} mt-1 block`}
            />
          </label>
          {DATE_FILTERS.map((range) => (
            <DateRangeCalendar
              key={range.fromKey}
              label={range.label}
              fromDate={draft[range.fromKey]}
              toDate={draft[range.toKey]}
              onChange={({ fromDate, toDate }) =>
                setDraft((prev) => ({ ...prev, [range.fromKey]: fromDate, [range.toKey]: toDate }))
              }
            />
          ))}
          {FILTER_FIELDS.map((field) => (
            <label key={field.key} className={`block ${field.key === "target" ? "w-[180px]" : "w-[140px]"}`}>
              <span className="block text-xs font-bold uppercase tracking-wide text-slate-500">{field.label}</span>
              <select
                value={draft[field.key]}
                onChange={(e) => updateDraft(field.key, e.target.value)}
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

      <Card
        title={`Danh sách tài xế (${data.totalElements ?? 0})`}
      >
        {isLoading && items.length === 0 ? (
          <EmptyState>Đang tải danh sách tài xế…</EmptyState>
        ) : items.length === 0 ? (
          <EmptyState>{hasActiveFilter ? "Không có tài xế nào khớp bộ lọc." : "Chưa có tài xế nào."}</EmptyState>
        ) : (
          <>
            <div className={`overflow-x-auto transition-opacity ${isLoading ? "opacity-60" : ""}`}>
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="border-b-2 border-slate-300 text-left text-xs uppercase tracking-wide text-slate-400">
                    <th className="w-12 py-3 pr-3 text-center">STT</th>
                    <th className="py-3 pr-3">Tài xế</th>
                    <th className="py-3 pr-3">Thông tin</th>
                    <th className="py-3 pr-3">Trạng thái</th>
                    <th className="py-3 pr-3">Ngày gửi hồ sơ</th>
                    <th className="py-3 pr-3">Ngày duyệt</th>
                    <th className="py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((driver, index) => {
                    const status = DRIVER_STATUS[driver.status] || { label: driver.status || "—", tone: "slate" };
                    const vehicle = vehicleBadge(driver);
                    return (
                      <Fragment key={driver.id}>
                      {/* Mỗi tài xế 2 hàng nhỏ: hàng 1 = hồ sơ cá nhân, hàng 2 = xe (từ cột Trạng thái) */}
                      <tr className="border-b border-dashed border-slate-200 align-middle">
                        {/* STT nối tiếp qua các trang: trang 2 bắt đầu từ 21 */}
                        <td rowSpan={2} className="border-b border-solid border-slate-200 py-3 pr-3 text-center font-semibold text-slate-500">{page * PAGE_SIZE + index + 1}</td>
                        <td rowSpan={2} className="border-b border-solid border-slate-200 py-3 pr-3">
                          <p className="font-bold text-slate-900">{driver.fullName || "Chưa cập nhật tên"}</p>
                          <div className="mt-1"><RatingStars value={driver.driverRating} /></div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Điểm uy tín: <span className="font-semibold text-slate-800">{driver.reputationScore ?? "—"}</span>
                          </p>
                        </td>
                        <td rowSpan={2} className="border-b border-solid border-slate-200 py-3 pr-3 text-xs text-slate-600">
                          <p>SĐT: <span className="font-semibold text-slate-800">{driver.phoneNumber || "—"}</span></p>
                          <p className="mt-0.5">Email: <span className="font-semibold text-slate-800">{driver.email || "—"}</span></p>
                          <p className="mt-0.5">CCCD: <span className="font-semibold text-slate-800">{driver.cccd || "—"}</span></p>
                          <p className="mt-0.5">GPLX: <span className="font-semibold text-slate-800">{driver.gplx || "—"}</span></p>
                        </td>
                        {/* Hàng 1: hồ sơ cá nhân (+ bị khóa nhận chuyến nếu có) */}
                        <td className="py-2 pr-3">
                          <div className="flex flex-col items-start gap-1">
                            <StatusBadge tone={status.tone}>Hồ sơ {status.label.toLowerCase()}</StatusBadge>
                            {driver.isLocked ? <StatusBadge tone="red">Bị khóa nhận chuyến</StatusBadge> : null}
                          </div>
                        </td>
                        <td className="py-2 pr-3 text-xs text-slate-600">
                          <span className="font-semibold text-slate-800">{driver.submittedAt ? formatDateTime(driver.submittedAt) : "—"}</span>
                        </td>
                        <td className="py-2 pr-3 text-xs text-slate-600">
                          <span className="font-semibold text-slate-800">{driver.approvedAt ? formatDateTime(driver.approvedAt) : "—"}</span>
                        </td>
                        <td rowSpan={2} className="border-b border-solid border-slate-200 py-3 text-right">
                          <div className="flex flex-col items-end gap-2">
                            <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={() => setSelectedDriver(driver)}>
                              <FaEye /> Xem
                            </Button>
                            {/* Chỉ tài xế đã duyệt mới khóa được; đang khóa thì hiện nút mở khóa */}
                            {driver.status === "SUSPENDED" ? (
                              <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={() => setSuspendTarget(driver)}>
                                <FaLockOpen /> Mở khóa
                              </Button>
                            ) : driver.status === "APPROVED" ? (
                              <Button variant="danger" className="px-3 py-1.5 text-xs" onClick={() => setSuspendTarget(driver)}>
                                <FaLock /> Khóa
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                      {/* Hàng 2: xe */}
                      <tr className="border-b border-slate-200 align-middle">
                        <td className="py-2 pr-3">
                          <StatusBadge tone={vehicle.tone}>{vehicle.label}</StatusBadge>
                        </td>
                        <td className="py-2 pr-3 text-xs text-slate-600">
                          <span className="font-semibold text-slate-800">{driver.vehicleSubmittedAt ? formatDateTime(driver.vehicleSubmittedAt) : "—"}</span>
                        </td>
                        <td className="py-2 pr-3 text-xs text-slate-600">
                          <span className="font-semibold text-slate-800">{driver.vehicleApprovedAt ? formatDateTime(driver.vehicleApprovedAt) : "—"}</span>
                        </td>
                      </tr>
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
              <span>
                Hiển thị {page * PAGE_SIZE + 1}–{page * PAGE_SIZE + items.length} / {data.totalElements} tài xế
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

      {selectedDriver ? (
        <DriverDetailModal
          key={selectedDriver.id}
          driver={selectedDriver}
          onClose={() => setSelectedDriver(null)}
          showToast={showToast}
          onUpdated={(updated) => {
            // Cập nhật ngay cửa sổ đang mở, đồng thời tải lại danh sách theo bộ lọc hiện tại
            setSelectedDriver(updated);
            loadDrivers();
          }}
        />
      ) : null}
      {suspendTarget ? (
        <SuspendDriverModal
          key={suspendTarget.id}
          driver={suspendTarget}
          showToast={showToast}
          onClose={() => setSuspendTarget(null)}
          onDone={() => {
            setSuspendTarget(null);
            loadDrivers();
          }}
        />
      ) : null}
      {toastElement}
    </AdminLayout>
  );
}

export default AdminDriverManagementPage;
