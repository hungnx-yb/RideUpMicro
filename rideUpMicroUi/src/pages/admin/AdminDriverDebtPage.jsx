import { useCallback, useEffect, useMemo, useState } from "react";
import { FaExclamationTriangle, FaSearch, FaShieldAlt, FaUserLock } from "react-icons/fa";
import AdminLayout from "../../components/admin/AdminLayout";
import {
  Button,
  Card,
  EmptyState,
  KpiCard,
  ModalShell,
  StatusBadge,
  formatDateTime,
  formatVnd,
  inputClass,
  useToast,
} from "../../components/admin/AdminUi";
import DriverDebtTable from "../../components/admin/DriverDebtTable";
import {
  adjustDriverDebtApi,
  previewAdjustDriverDebtApi,
  getDriverDebtTransactionsApi,
  getDriverDebtsApi,
} from "../../services/adminApi";
import { getApiErrorMessage } from "../../services/authApi";

const TX_TYPE_LABEL = {
  CASH_COMMISSION: { label: "Thanh toán tiền mặt", tone: "amber" },
  STRIPE_COMMISSION: { label: "Thanh toán thẻ", tone: "blue" },
  STRIPE_OFFSET: { label: "Cấn trừ nợ", tone: "green" },
  MANUAL_PAYMENT: { label: "Tài xế nộp tiền", tone: "green" },
  ADJUSTMENT: { label: "Điều chỉnh", tone: "slate" },
};

function AdminDriverDebtPage() {
  const [debts, setDebts] = useState([]);
  const [debtStatus, setDebtStatus] = useState("ALL");
  const [debtKeyword, setDebtKeyword] = useState("");
  const [isLoadingDebts, setIsLoadingDebts] = useState(true);
  const [historyDriver, setHistoryDriver] = useState(null);
  const [historyRows, setHistoryRows] = useState([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [adjustDriver, setAdjustDriver] = useState(null);
  const [adjustType, setAdjustType] = useState("DECREASE");
  const [adjustBookingCode, setAdjustBookingCode] = useState("");
  const [adjustReason, setAdjustReason] = useState("");
  const [adjustPreview, setAdjustPreview] = useState(null);
  const [isPreviewingAdjust, setIsPreviewingAdjust] = useState(false);
  const [isAdjusting, setIsAdjusting] = useState(false);
  const { showToast, toastElement } = useToast();

  const loadDebts = useCallback(async () => {
    try {
      setIsLoadingDebts(true);
      setDebts(await getDriverDebtsApi({ status: debtStatus }));
    } catch (error) {
      showToast(getApiErrorMessage(error, "Không tải được sổ công nợ tài xế"), "error");
    } finally {
      setIsLoadingDebts(false);
    }
  }, [debtStatus, showToast]);

  useEffect(() => {
    loadDebts();
  }, [loadDebts]);

  const filteredDebts = useMemo(() => {
    const keyword = debtKeyword.trim().toLowerCase();
    if (!keyword) return debts;
    return debts.filter((row) =>
      [row.fullName, row.email, row.phoneNumber].some((v) => v && v.toLowerCase().includes(keyword)));
  }, [debts, debtKeyword]);

  const summary = useMemo(() => {
    let totalDebt = 0;
    let withDebt = 0;
    let blocked = 0;
    for (const row of filteredDebts) {
      const debt = Number(row.systemDebt || 0);
      totalDebt += debt;
      if (debt > 0) withDebt += 1;
      if (row.debtStatus === "BLOCKED") blocked += 1;
    }
    return { totalDebt, withDebt, blocked };
  }, [filteredDebts]);

  const openHistory = async (row) => {
    setHistoryDriver(row);
    setHistoryRows([]);
    if (!row.userId) return;
    try {
      setIsLoadingHistory(true);
      setHistoryRows(await getDriverDebtTransactionsApi(row.userId));
    } catch (error) {
      showToast(getApiErrorMessage(error, "Không tải được lịch sử nợ"), "error");
    } finally {
      setIsLoadingHistory(false);
    }
  };


  const openAdjustModal = (row) => {
    setAdjustDriver(row);
    setAdjustType("DECREASE");
    setAdjustBookingCode("");
    setAdjustReason("");
    setAdjustPreview(null);
  };

  const handlePreviewAdjust = async (nextType = adjustType, nextCode = adjustBookingCode) => {
    if (!adjustDriver?.userId || !nextCode.trim()) {
      showToast("Vui lòng nhập mã đặt chỗ (bookingCode)", "error");
      return;
    }
    try {
      setIsPreviewingAdjust(true);
      const preview = await previewAdjustDriverDebtApi(adjustDriver.userId, {
        bookingCode: nextCode.trim(),
        adjustmentType: nextType,
      });
      setAdjustPreview(preview);
    } catch (error) {
      setAdjustPreview(null);
      showToast(getApiErrorMessage(error, "Không tìm thấy giao dịch hoa hồng phù hợp"), "error");
    } finally {
      setIsPreviewingAdjust(false);
    }
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!adjustDriver?.userId) return;
    if (!adjustBookingCode.trim()) {
      showToast("Vui lòng nhập mã đặt chỗ (bookingCode)", "error");
      return;
    }
    if (!adjustReason.trim()) {
      showToast("Vui lòng nhập lý do điều chỉnh công nợ", "error");
      return;
    }
    try {
      setIsAdjusting(true);
      await adjustDriverDebtApi(adjustDriver.userId, {
        adjustmentType: adjustType,
        reason: adjustReason.trim(),
        bookingCode: adjustBookingCode.trim(),
      });
      showToast("Đã điều chỉnh công nợ và gửi thông báo tới tài xế", "success");
      setAdjustDriver(null);
      setAdjustPreview(null);
      await loadDebts();
    } catch (error) {
      showToast(getApiErrorMessage(error, "Không thể điều chỉnh công nợ"), "error");
    } finally {
      setIsAdjusting(false);
    }
  };

  return (
    <AdminLayout
      title="Công nợ"
      subtitle="Theo dõi công nợ hoa hồng của tài xế, xem lịch sử biến động. Hệ thống tự động nhắc nợ khi tài xế đạt 80% hạn mức."
      icon={FaUserLock}
    >
      <section className="mb-6 grid gap-4 sm:grid-cols-3">
        <KpiCard
          icon={FaShieldAlt}
          label="Hạn mức công nợ"
          value={isLoadingDebts ? "…" : debts?.[0]?.creditLimit != null ? formatVnd(debts[0].creditLimit) : "—"}
          hint="Vượt mức này tài xế bị khóa nhận chuyến tiền mặt"
          tone="blue"
        />
        <KpiCard
          icon={FaUserLock}
          label="Tổng công nợ đang treo"
          value={isLoadingDebts ? "…" : formatVnd(summary.totalDebt)}
          tone="red"
        />
        <KpiCard
          icon={FaExclamationTriangle}
          label="Tài xế quá hạn mức"
          value={isLoadingDebts ? "…" : summary.blocked}
          tone="orange"
        />
      </section>

      <Card
        title="Bảng công nợ"
        icon={FaUserLock}
        actions={(
          <div className="flex flex-nowrap items-center gap-2">
            <div className="relative shrink-0">
              <FaSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400" />
              <input
                value={debtKeyword}
                onChange={(e) => setDebtKeyword(e.target.value)}
                placeholder="Tên, email, SĐT..."
                className={`${inputClass} !w-64 pl-8`}
              />
            </div>
            <select value={debtStatus} onChange={(e) => setDebtStatus(e.target.value)} className={`${inputClass} !w-52 shrink-0`}>
              <option value="ALL">Tất cả trạng thái</option>
              <option value="BLOCKED">Quá hạn mức</option>
              <option value="WARNING">Sắp chạm hạn mức</option>
              <option value="NORMAL">Bình thường</option>
            </select>
          </div>
        )}
      >
        {isLoadingDebts ? (
          <EmptyState>Đang tải sổ công nợ…</EmptyState>
        ) : (
          <DriverDebtTable
            rows={filteredDebts}
            onViewHistory={openHistory}
            onAdjustDebt={openAdjustModal}
          />
        )}
      </Card>

      {historyDriver ? (
        <ModalShell title={`Lịch sử giao dịch - ${historyDriver.fullName || historyDriver.email}`} onClose={() => setHistoryDriver(null)} maxWidth="max-w-4xl">
          {isLoadingHistory ? (
            <EmptyState>Đang tải…</EmptyState>
          ) : historyRows.length === 0 ? (
            <EmptyState>Chưa có biến động công nợ nào được ghi nhận.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400">
                    <th className="py-2 pr-3">Thời gian</th>
                    <th className="py-2 pr-3">Loại thanh toán</th>
                    <th className="py-2 pr-3">Ghi chú</th>
                    <th className="py-2 pr-3 text-right">Giá trị vé</th>
                    <th className="py-2 pr-3 text-center">Hoa hồng</th>
                    <th className="py-2 pr-3 text-right">Biến động nợ</th>
                    <th className="py-2 text-center">Nợ</th>
                  </tr>
                </thead>
                <tbody>
                  {historyRows.map((tx) => {
                    const meta = TX_TYPE_LABEL[tx.type] || { label: tx.type, tone: "slate" };
                    const change = Number(tx.debtChange || 0);
                    const openAdjustModal = (row) => {
    setAdjustDriver(row);
    setAdjustType("DECREASE");
    setAdjustBookingCode("");
    setAdjustReason("");
    setAdjustPreview(null);
  };

  const handlePreviewAdjust = async (nextType = adjustType, nextCode = adjustBookingCode) => {
    if (!adjustDriver?.userId || !nextCode.trim()) {
      showToast("Vui lòng nhập mã đặt chỗ (bookingCode)", "error");
      return;
    }
    try {
      setIsPreviewingAdjust(true);
      const preview = await previewAdjustDriverDebtApi(adjustDriver.userId, {
        bookingCode: nextCode.trim(),
        adjustmentType: nextType,
      });
      setAdjustPreview(preview);
    } catch (error) {
      setAdjustPreview(null);
      showToast(getApiErrorMessage(error, "Không tìm thấy giao dịch hoa hồng phù hợp"), "error");
    } finally {
      setIsPreviewingAdjust(false);
    }
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!adjustDriver?.userId) return;
    if (!adjustBookingCode.trim()) {
      showToast("Vui lòng nhập mã đặt chỗ (bookingCode)", "error");
      return;
    }
    if (!adjustReason.trim()) {
      showToast("Vui lòng nhập lý do điều chỉnh công nợ", "error");
      return;
    }
    try {
      setIsAdjusting(true);
      await adjustDriverDebtApi(adjustDriver.userId, {
        adjustmentType: adjustType,
        reason: adjustReason.trim(),
        bookingCode: adjustBookingCode.trim(),
      });
      showToast("Đã điều chỉnh công nợ và gửi thông báo tới tài xế", "success");
      setAdjustDriver(null);
      setAdjustPreview(null);
      await loadDebts();
    } catch (error) {
      showToast(getApiErrorMessage(error, "Không thể điều chỉnh công nợ"), "error");
    } finally {
      setIsAdjusting(false);
    }
  };

  return (
                      <tr key={tx.id} className="border-b border-slate-100">
                        <td className="py-2 pr-3 text-slate-600">{formatDateTime(tx.createdAt)}</td>
                        <td className="py-2 pr-3"><StatusBadge tone={meta.tone}>{meta.label}</StatusBadge></td>
                        <td className="py-2 pr-3 text-xs text-slate-600">{tx.note || "—"}</td>
                        <td className="py-2 pr-3 text-right">{tx.grossAmount != null ? formatVnd(tx.grossAmount) : "—"}</td>
                        <td className="py-2 pr-3 text-right">
                          {tx.commissionAmount != null ? `${formatVnd(tx.commissionAmount)} (${(Number(tx.commissionRate) * 100).toFixed(1)}%)` : "—"}
                        </td>
                        <td className={`py-2 pr-3 text-right font-bold ${change > 0 ? "text-red-600" : change < 0 ? "text-emerald-600" : "text-slate-400"}`}>
                          {change > 0 ? "+" : ""}{formatVnd(change)}
                        </td>
                        <td className="py-2 text-right font-semibold text-slate-800">{formatVnd(tx.debtAfter)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </ModalShell>
      ) : null}

      {adjustDriver ? (
        <ModalShell
          title={`Điều chỉnh công nợ - ${adjustDriver.fullName || adjustDriver.email}`}
          onClose={() => !isAdjusting && setAdjustDriver(null)}
          maxWidth="max-w-lg"
        >
          <form onSubmit={handleAdjustSubmit} className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
              <p className="text-slate-500">
                Công nợ hiện tại:{" "}
                <span className="font-extrabold text-slate-900">{formatVnd(adjustDriver.systemDebt)}</span>
              </p>
            </div>

            <div>
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Loại điều chỉnh</span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAdjustType("DECREASE");
                    setAdjustPreview(null);
                  }}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    adjustType === "DECREASE"
                      ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  − Trừ nợ (Khách bùng tiền mặt)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdjustType("INCREASE");
                    setAdjustPreview(null);
                  }}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    adjustType === "INCREASE"
                      ? "border-red-500 bg-red-50 text-red-700"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  + Cộng nợ (Không đón khách Stripe)
                </button>
              </div>
            </div>

            <div>
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Mã đặt chỗ (bookingCode) *</span>
              <div className="mt-1 flex gap-2">
                <input
                  required
                  value={adjustBookingCode}
                  onChange={(e) => {
                    setAdjustBookingCode(e.target.value);
                    setAdjustPreview(null);
                  }}
                  placeholder="VD: BK202612201234"
                  className={`${inputClass} flex-1 uppercase`}
                />
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isPreviewingAdjust || !adjustBookingCode.trim()}
                  onClick={() => handlePreviewAdjust()}
                >
                  {isPreviewingAdjust ? "Đang kiểm tra…" : "Kiểm tra mã"}
                </Button>
              </div>
            </div>

            {adjustPreview ? (
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">Mã vé:</span>
                  <span className="font-mono font-bold text-slate-900">{adjustPreview.bookingCode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Giá vé gốc:</span>
                  <span className="font-semibold text-slate-800">{formatVnd(adjustPreview.grossAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Hoa hồng gốc:</span>
                  <span className="font-semibold text-slate-800">{formatVnd(adjustPreview.commissionAmount)}</span>
                </div>
                <div className="flex justify-between border-t border-sky-200 pt-1.5">
                  <span className="font-bold text-slate-700">Biến động công nợ dự kiến:</span>
                  <span className={`font-extrabold ${Number(adjustPreview.debtChange) > 0 ? "text-red-600" : "text-emerald-600"}`}>
                    {Number(adjustPreview.debtChange) > 0 ? "+" : ""}
                    {formatVnd(adjustPreview.debtChange)} (còn {formatVnd(adjustPreview.debtAfter)})
                  </span>
                </div>
              </div>
            ) : null}

            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Lý do (sẽ gửi thông báo cho tài xế)</span>
              <textarea
                rows={3}
                required
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder={
                  adjustType === "DECREASE"
                    ? "VD: Hoàn trừ hoa hồng do khách đặt tiền mặt không lên xe"
                    : "VD: Phạt vi phạm bấm hoàn thành chuyến nhưng không đón khách"
                }
                className={`${inputClass} mt-1 w-full`}
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                disabled={isAdjusting}
                onClick={() => setAdjustDriver(null)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={isAdjusting}>
                {isAdjusting ? "Đang xử lý…" : "Xác nhận điều chỉnh"}
              </Button>
            </div>
          </form>
        </ModalShell>
      ) : null}
      {toastElement}
    </AdminLayout>
  );
}

export default AdminDriverDebtPage;
