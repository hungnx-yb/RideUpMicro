import { FaEdit, FaHistory } from "react-icons/fa";
import { EmptyState, StatusBadge, formatVnd } from "./AdminUi";

const STATUS_META = {
  BLOCKED: { label: "Quá hạn mức (Bị khóa)", tone: "red" },
  WARNING: { label: "Sắp chạm hạn mức", tone: "amber" },
  NORMAL: { label: "Bình thường", tone: "green" },
};

/**
 * Sổ công nợ tài xế (Driver Debt Ledger).
 */
function DriverDebtTable({ rows, onViewHistory, onAdjustDebt }) {
  if (!rows.length) {
    return <EmptyState>Không có tài xế nào phù hợp bộ lọc.</EmptyState>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[700px] text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400">
            <th className="py-3 pr-3">Tài xế</th>
            <th className="py-3 pr-3">Email</th>
            <th className="py-3 pr-3">SĐT</th>
            <th className="py-3 pr-3 text-right">Nợ hiện tại</th>
            <th className="py-3 pr-3">Trạng thái</th>
            <th className="py-3 text-right">Hành động</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const meta = STATUS_META[row.debtStatus] || STATUS_META.NORMAL;
            const debtVal = Number(row.systemDebt || 0);
            const ratio = row.creditLimit > 0 ? Math.max(0, Math.min(100, (debtVal / Number(row.creditLimit)) * 100)) : 0;
            return (
              <tr key={row.driverProfileId} className="border-b border-slate-100 align-top">
                <td className="py-3 pr-3">
                  <p className="font-bold text-slate-900">{row.fullName || "Chưa cập nhật"}</p>
                </td>
                <td className="py-3 pr-3 text-slate-600">{row.email || "—"}</td>
                <td className="py-3 pr-3 text-slate-600">{row.phoneNumber || "—"}</td>
                <td className="py-3 pr-3 text-right">
                  {debtVal < 0 ? (
                    <p className="font-extrabold text-emerald-600">Dư cấn trừ: {formatVnd(Math.abs(debtVal))}</p>
                  ) : (
                    <p className="font-extrabold text-slate-900">{formatVnd(debtVal)}</p>
                  )}
                  <div className="ml-auto mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${ratio >= 100 ? "bg-red-500" : ratio >= 80 ? "bg-amber-500" : "bg-emerald-500"}`}
                      style={{ width: `${ratio}%` }}
                    />
                  </div>
                </td>
                <td className="py-3 pr-3"><StatusBadge tone={meta.tone}>{meta.label}</StatusBadge></td>
                <td className="py-3">
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => onAdjustDebt?.(row)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-2.5 py-1.5 text-xs font-bold text-orange-700 hover:bg-orange-100"
                    >
                      <FaEdit /> Điều chỉnh
                    </button>
                    <button
                      type="button"
                      onClick={() => onViewHistory(row)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                    >
                      <FaHistory /> Lịch sử
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default DriverDebtTable;
