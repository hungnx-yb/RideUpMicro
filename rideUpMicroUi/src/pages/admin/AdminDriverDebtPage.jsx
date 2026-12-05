import { useCallback, useEffect, useMemo, useState } from "react";
import { FaExclamationTriangle, FaSearch, FaShieldAlt, FaUserLock } from "react-icons/fa";
import AdminLayout from "../../components/admin/AdminLayout";
import {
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
  getDriverDebtTransactionsApi,
  getDriverDebtsApi,
} from "../../services/adminApi";
import { getApiErrorMessage } from "../../services/authApi";

const TX_TYPE_LABEL = {
  CASH_COMMISSION: { label: "Tiền mặt", tone: "amber" },
  STRIPE_COMMISSION: { label: "Thẻ", tone: "blue" },
  STRIPE_OFFSET: { label: "Cấn trừ qua thẻ", tone: "green" },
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
                    return (
                      <tr key={tx.id} className="border-b border-slate-100">
                        <td className="py-2 pr-3 text-slate-600">{formatDateTime(tx.createdAt)}</td>
                        <td className="py-2 pr-3"><StatusBadge tone={meta.tone}>{meta.label}</StatusBadge></td>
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
      {toastElement}
    </AdminLayout>
  );
}

export default AdminDriverDebtPage;
