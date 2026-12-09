import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FaBan, FaCarSide, FaChartLine, FaCheckCircle, FaRoad, FaSyncAlt, FaTable } from "react-icons/fa";
import AdminLayout from "../../components/admin/AdminLayout";
import { Button, Card, EmptyState, KpiCard, useToast } from "../../components/admin/AdminUi";
import DateRangeCalendar from "../../components/admin/DateRangeCalendar";
import { getAdminTripDailyStatsApi } from "../../services/adminApi";
import { getApiErrorMessage } from "../../services/authApi";

// Màu gắn cố định theo trạng thái, không theo thứ hạng
const SERIES = [
  { key: "completed", label: "Hoàn thành", color: "#00b894" },
  { key: "started", label: "Đang chạy", color: "#f2a600" },
  { key: "open", label: "Chưa khởi hành", color: "#257de0" },
  { key: "canceled", label: "Đã hủy", color: "#ec4647" },
];

const CHART_HEIGHT = 320;
const PAD = { top: 16, right: 16, bottom: 32, left: 44 };

function toIsoDate(date) {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}

function defaultRange() {
  const today = new Date();
  const from = new Date(today);
  from.setDate(from.getDate() - 29);
  return { fromDate: toIsoDate(from), toDate: toIsoDate(today) };
}

function formatDay(iso) {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

function totalOf(point) {
  return SERIES.reduce((sum, s) => sum + (point[s.key] || 0), 0);
}

// Bậc trục Y gọn: 1, 2, 5 × 10^n
function niceMax(value) {
  if (value <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(value / 4));
  const nice = [1, 2, 5, 10].map((k) => k * step).find((s) => s * 4 >= value);
  return nice * 4;
}

function TripLineChart({ data }) {
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(800);
  const [hoverIndex, setHoverIndex] = useState(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(320, entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const innerW = width - PAD.left - PAD.right;
  const innerH = CHART_HEIGHT - PAD.top - PAD.bottom;
  const yMax = niceMax(Math.max(0, ...data.flatMap((p) => SERIES.map((s) => p[s.key] || 0))));
  const x = (i) => PAD.left + (data.length <= 1 ? innerW / 2 : (i * innerW) / (data.length - 1));
  const y = (v) => PAD.top + innerH - (v / yMax) * innerH;

  const yTicks = [0, 1, 2, 3, 4].map((k) => (yMax / 4) * k);
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(innerW / 64))));

  const handleMove = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - rect.left - PAD.left;
    const i = data.length <= 1 ? 0 : Math.round((px / innerW) * (data.length - 1));
    setHoverIndex(Math.min(data.length - 1, Math.max(0, i)));
  };

  const hovered = hoverIndex != null ? data[hoverIndex] : null;
  const tooltipLeft = hoverIndex != null ? x(hoverIndex) : 0;

  return (
    <div ref={wrapRef} className="relative w-full">
      <svg
        width={width}
        height={CHART_HEIGHT}
        role="img"
        aria-label="Biểu đồ đường số chuyến theo ngày khởi hành, mỗi đường một trạng thái"
        onMouseMove={handleMove}
        onMouseLeave={() => setHoverIndex(null)}
        className="block"
      >
        {yTicks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeWidth="1" />
            <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-slate-500 text-[11px]">
              {Number.isInteger(t) ? t : t.toFixed(1)}
            </text>
          </g>
        ))}
        {SERIES.map((series) => (
          <polyline
            key={series.key}
            points={data.map((p, i) => `${x(i)},${y(p[series.key] || 0)}`).join(" ")}
            fill="none"
            stroke={series.color}
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        {data.map((p, i) => (i % labelEvery === 0 || i === data.length - 1 ? (
          <text key={p.date} x={x(i)} y={CHART_HEIGHT - 10} textAnchor="middle" className="fill-slate-500 text-[11px]">
            {formatDay(p.date)}
          </text>
        ) : null))}
        {hovered ? (
          <g>
            <line x1={tooltipLeft} x2={tooltipLeft} y1={PAD.top} y2={PAD.top + innerH} stroke="#334155" strokeWidth="1" strokeDasharray="3 3" />
            {SERIES.map((series) => (
              <circle
                key={series.key}
                cx={tooltipLeft}
                cy={y(hovered[series.key] || 0)}
                r="4.5"
                fill={series.color}
                stroke="#ffffff"
                strokeWidth="2"
              />
            ))}
          </g>
        ) : null}
      </svg>

      {hovered ? (
        <div
          className="pointer-events-none absolute top-2 z-10 w-48 rounded-2xl border border-slate-200 bg-white p-3 text-xs shadow-lg"
          style={tooltipLeft > width / 2 ? { right: width - tooltipLeft + 12 } : { left: tooltipLeft + 12 }}
        >
          <p className="mb-2 font-bold text-slate-900">Ngày {formatDay(hovered.date)}/{hovered.date.slice(0, 4)}</p>
          {[...SERIES].reverse().map((s) => (
            <div key={s.key} className="flex items-center justify-between gap-2 py-0.5">
              <span className="flex items-center gap-2 text-slate-600">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: s.color }} />
                {s.label}
              </span>
              <span className="font-semibold text-slate-900">{hovered[s.key] || 0}</span>
            </div>
          ))}
          <div className="mt-1 flex justify-between border-t border-slate-100 pt-1 font-bold text-slate-900">
            <span>Tổng</span>
            <span>{totalOf(hovered)}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function AdminTripStatsPage() {
  const { showToast, toastElement } = useToast();
  const [range, setRange] = useState(defaultRange);
  const [data, setData] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showTable, setShowTable] = useState(false);

  const loadStats = useCallback(async () => {
    setIsLoading(true);
    try {
      const result = await getAdminTripDailyStatsApi(range);
      setData(Array.isArray(result) ? result : []);
    } catch (error) {
      showToast(getApiErrorMessage(error, "Không thể tải thống kê chuyến đi."), "error");
    } finally {
      setIsLoading(false);
    }
  }, [range, showToast]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const totals = useMemo(() => {
    const sum = { open: 0, started: 0, completed: 0, canceled: 0 };
    data.forEach((p) => SERIES.forEach((s) => { sum[s.key] += p[s.key] || 0; }));
    return { ...sum, all: sum.open + sum.started + sum.completed + sum.canceled };
  }, [data]);

  const percent = (v) => (totals.all ? `${((v / totals.all) * 100).toFixed(1)}% tổng số chuyến` : "—");

  return (
    <AdminLayout
      title="Thống kê chuyến đi"
      subtitle="Số chuyến xe theo ngày khởi hành, tách theo trạng thái."
      icon={FaChartLine}
      actions={(
        <Button variant="secondary" onClick={loadStats} disabled={isLoading}>
          <FaSyncAlt className={isLoading ? "animate-spin" : ""} /> Làm mới
        </Button>
      )}
    >
      <Card className="mb-6">
        <div className="flex flex-wrap items-end gap-3">
          <DateRangeCalendar
            label="Ngày khởi hành"
            fromDate={range.fromDate}
            toDate={range.toDate}
            maxDate="9999-12-31"
            clearable={false}
            minWidthClass="w-[240px] min-w-0"
            onChange={({ fromDate, toDate }) => {
              if (fromDate && toDate) setRange({ fromDate, toDate });
            }}
          />
        </div>
      </Card>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard icon={FaCarSide} label="Tổng số chuyến" value={totals.all.toLocaleString("vi-VN")} hint="Trong khoảng ngày đã chọn" tone="orange" />
        <KpiCard icon={FaCheckCircle} label="Hoàn thành" value={totals.completed.toLocaleString("vi-VN")} hint={percent(totals.completed)} tone="emerald" />
        <KpiCard icon={FaRoad} label="Chưa khởi hành / đang chạy" value={(totals.open + totals.started).toLocaleString("vi-VN")} hint={percent(totals.open + totals.started)} tone="blue" />
        <KpiCard icon={FaBan} label="Đã hủy" value={totals.canceled.toLocaleString("vi-VN")} hint={percent(totals.canceled)} tone="red" />
      </div>

      <Card
        title="Số chuyến theo ngày"
        description="Mỗi đường là một trạng thái chuyến; di chuột để xem số liệu từng ngày."
        icon={FaChartLine}
        actions={(
          <Button variant="ghost" onClick={() => setShowTable((v) => !v)}>
            <FaTable /> {showTable ? "Ẩn bảng số liệu" : "Xem bảng số liệu"}
          </Button>
        )}
      >
        <div className="mb-4 flex flex-wrap gap-4 text-sm text-slate-600">
          {[...SERIES].reverse().map((s) => (
            <span key={s.key} className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: s.color }} />
              {s.label}
            </span>
          ))}
        </div>

        {isLoading && !data.length ? (
          <EmptyState>Đang tải thống kê…</EmptyState>
        ) : totals.all === 0 ? (
          <EmptyState>Không có chuyến nào trong khoảng ngày đã chọn.</EmptyState>
        ) : (
          <TripLineChart data={data} />
        )}

        {showTable && data.length ? (
          <div className="mt-6 max-h-[420px] overflow-auto rounded-2xl border border-slate-200">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2 text-left">Ngày</th>
                  {[...SERIES].reverse().map((s) => <th key={s.key} className="px-4 py-2 text-right">{s.label}</th>)}
                  <th className="px-4 py-2 text-right">Tổng</th>
                </tr>
              </thead>
              <tbody>
                {data.map((p) => (
                  <tr key={p.date} className="border-t border-slate-100">
                    <td className="px-4 py-2 font-semibold text-slate-700">{formatDay(p.date)}/{p.date.slice(0, 4)}</td>
                    {[...SERIES].reverse().map((s) => <td key={s.key} className="px-4 py-2 text-right text-slate-700">{p[s.key] || 0}</td>)}
                    <td className="px-4 py-2 text-right font-bold text-slate-900">{totalOf(p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Card>
      {toastElement}
    </AdminLayout>
  );
}
