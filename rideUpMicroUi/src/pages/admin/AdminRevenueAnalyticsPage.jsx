import { useCallback, useEffect, useState } from "react";
import {
  FaChartLine,
  FaCoins,
  FaFilter,
  FaMoneyBillWave,
} from "react-icons/fa";
import AdminLayout from "../../components/admin/AdminLayout";
import { Card, EmptyState, KpiCard, formatVnd, inputClass, useToast, Button } from "../../components/admin/AdminUi";
import DateRangeCalendar from "../../components/admin/DateRangeCalendar";
import { getRevenueKpisApi } from "../../services/adminApi";
import { getApiErrorMessage } from "../../services/authApi";

const PAYMENT_OPTIONS = [
  { value: "ALL", label: "Tất cả" },
  { value: "CASH", label: "Tiền mặt" },
  { value: "STRIPE", label: "Thẻ" },
];

const PERIOD_TYPES = [
  { value: "month", label: "Theo tháng" },
  { value: "quarter", label: "Theo quý" },
  { value: "year", label: "Theo năm" },
  { value: "range", label: "Khoảng ngày" },
];

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, idx) => ({
  value: idx + 1,
  label: `Tháng ${idx + 1}`,
}));

const QUARTER_OPTIONS = [
  { value: 1, label: "Quý 1 (Tháng 1–3)" },
  { value: 2, label: "Quý 2 (Tháng 4–6)" },
  { value: 3, label: "Quý 3 (Tháng 7–9)" },
  { value: 4, label: "Quý 4 (Tháng 10–12)" },
];

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: 5 }, (_, idx) => CURRENT_YEAR - idx);

function toIsoLocal(date) {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}

function resolvePeriodRange(periodType, { year, month, quarter }) {
  let start;
  let end;
  if (periodType === "quarter") {
    const startMonth = (quarter - 1) * 3;
    start = new Date(year, startMonth, 1);
    end = new Date(year, startMonth + 3, 0);
  } else if (periodType === "year") {
    start = new Date(year, 0, 1);
    end = new Date(year, 11, 31);
  } else {
    start = new Date(year, month - 1, 1);
    end = new Date(year, month, 0);
  }
  // Giữ trọn kỳ đã chọn (cả những ngày chưa tới) để biểu đồ hiển thị đủ ngày/tháng của kỳ
  return { fromDate: toIsoLocal(start), toDate: toIsoLocal(end) };
}

function formatYAxisLabel(val) {
  if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1)} tỷ`;
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(val % 1_000_000 === 0 ? 0 : 1)} tr`;
  if (val >= 1_000) return `${Math.round(val / 1_000)}k`;
  if (val === 0) return "0đ";
  return `${val}đ`;
}

// Đơn vị cột của biểu đồ theo kỳ thống kê đang lọc:
// Theo tháng / Khoảng ngày ngắn → theo ngày; Theo quý / Theo năm / Khoảng ngày dài → theo tháng
function chartGranularity(periodType, seriesLength) {
  if (periodType === "quarter" || periodType === "year") return "month";
  if (periodType === "range" && seriesLength > 62) return "month";
  return "day";
}

function groupSeriesForDisplay(series, granularity) {
  if (granularity === "day") {
    return series.map((p) => ({
      key: p.date,
      label: `${p.date.slice(8, 10)}/${p.date.slice(5, 7)}`,
      tooltipTitle: `${p.date.slice(8, 10)}/${p.date.slice(5, 7)}/${p.date.slice(0, 4)}`,
      gmv: Number(p.gmv || 0),
      cashGmv: Number(p.cashGmv || 0),
      stripeGmv: Number(p.stripeGmv || 0),
      bookings: Number(p.bookings || 0),
      profit: Number(p.profit || 0),
    }));
  }

  // Gộp theo tháng (yyyy-MM)
  {
    const map = new Map();
    for (const p of series) {
      const ym = p.date.slice(0, 7);
      const cur = map.get(ym) || {
        key: ym,
        label: `T${Number(p.date.slice(5, 7))}/${p.date.slice(2, 4)}`,
        tooltipTitle: `Tháng ${p.date.slice(5, 7)}/${p.date.slice(0, 4)}`,
        gmv: 0,
        cashGmv: 0,
        stripeGmv: 0,
        bookings: 0,
        profit: 0,
      };
      cur.gmv += Number(p.gmv || 0);
      cur.cashGmv += Number(p.cashGmv || 0);
      cur.stripeGmv += Number(p.stripeGmv || 0);
      cur.bookings += Number(p.bookings || 0);
      cur.profit += Number(p.profit || 0);
      map.set(ym, cur);
    }
    return Array.from(map.values());
  }
}

const CHART_METRICS = [
  { key: "gmv", label: "Doanh thu" },
  { key: "profit", label: "Lợi nhuận của hệ thống", color: "bg-emerald-500" },
];

function chartMetricTitle(metric) {
  return CHART_METRICS.find((m) => m.key === metric)?.label || "Doanh thu";
}

function DailyRevenueChart({ series, metric = "gmv", onMetricChange, granularity = "day", paymentMethod = "ALL" }) {
  const [zoom, setZoom] = useState(1);

  if (!series || !series.length) return <EmptyState>Chưa có dữ liệu trong kỳ.</EmptyState>;

  const chartData = groupSeriesForDisplay(series, granularity);
  const showCash = paymentMethod !== "STRIPE";
  const showStripe = paymentMethod !== "CASH";
  const isGmv = metric === "gmv";
  const metricInfo = CHART_METRICS.find((m) => m.key === metric) || CHART_METRICS[0];
  const rawMax = Math.max(1, ...chartData.map((p) => (isGmv ? p.cashGmv + p.stripeGmv : p[metric])));
  const magnitude = Math.pow(10, Math.max(0, Math.floor(Math.log10(rawMax))));
  const normalized = rawMax / magnitude;
  let niceFactor = 10;
  if (normalized <= 1.2) niceFactor = 1.2;
  else if (normalized <= 2) niceFactor = 2;
  else if (normalized <= 5) niceFactor = 5;
  else niceFactor = 10;
  const max = Math.max(10000, Math.ceil(normalized / niceFactor) * niceFactor * magnitude);

  const yTicks = [max, max * 0.75, max * 0.5, max * 0.25, 0];
  const showEvery = Math.max(1, Math.ceil(chartData.length / (15 * zoom)));

  // Vị trí theo % chiều cao vùng vẽ cho từng mốc trục tung (0% = đỉnh, 100% = đáy)
  const tickTop = (idx) => `${(idx / (yTicks.length - 1)) * 100}%`;

  const clampZoom = (val) => Math.min(4, Math.max(1, Number(val.toFixed(2))));

  const handleWheel = (event) => {
    event.preventDefault();
    const delta = event.deltaY < 0 ? 0.25 : -0.25;
    setZoom((prev) => clampZoom(prev + delta));
  };

  return (
    <div className="w-full">
      {/* Thanh điều khiển thu phóng */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
            {CHART_METRICS.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => onMetricChange?.(m.key)}
                className={`rounded-lg px-3 py-1 font-semibold transition ${metric === m.key ? "bg-white text-orange-600 shadow-sm" : "text-slate-500 hover:bg-white"
                  }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => setZoom((z) => clampZoom(z - 0.5))}
            disabled={zoom <= 1}
            className="rounded-lg px-2 py-1 font-bold text-slate-600 hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
            title="Thu nhỏ"
          >
            −
          </button>
          <span className="min-w-[46px] text-center font-bold text-slate-700">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => clampZoom(z + 0.5))}
            disabled={zoom >= 4}
            className="rounded-lg px-2 py-1 font-bold text-slate-600 hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
            title="Phóng to"
          >
            +
          </button>
          {zoom > 1 ? (
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="ml-1 rounded-lg bg-white px-2 py-1 font-semibold text-orange-600 shadow-sm hover:bg-orange-50"
            >
              Đặt lại
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex gap-2.5" onWheel={handleWheel}>
        {/* Trục tung (Y-Axis): giữ cố định bên trái khi cuộn ngang */}
        <div className="pt-4">
          <div className="relative h-52 w-16 shrink-0 text-right text-[11px] font-semibold text-slate-400">
            {yTicks.map((tick, idx) => (
              <span
                key={idx}
                className="absolute right-0 -translate-y-1/2 leading-none"
                style={{ top: tickTop(idx) }}
              >
                {formatYAxisLabel(tick)}
              </span>
            ))}
          </div>
        </div>

        {/* Vùng vẽ + nhãn trục hoành: cho phép cuộn ngang khi phóng to */}
        <div className="min-w-0 flex-1 overflow-x-auto pb-1">
          <div style={{ width: `${zoom * 100}%`, minWidth: "100%" }}>
            <div className="pt-4">
              <div className="relative h-52">
                {/* Lưới ngang (Gridlines); đường đáy liền nét làm trục hoành */}
                {yTicks.map((_, idx) => (
                  <div
                    key={idx}
                    className={`pointer-events-none absolute inset-x-0 border-t ${idx === yTicks.length - 1 ? "border-slate-300" : "border-dashed border-slate-200"
                      }`}
                    style={{ top: tickTop(idx) }}
                  />
                ))}

                {/* Các cột bar */}
                <div className="relative flex h-full items-end gap-1.5">
                  {chartData.map((point) => {
                    const cash = point.cashGmv;
                    const stripe = point.stripeGmv;
                    const total = isGmv ? cash + stripe : point[metric];
                    const heightPct = total > 0 ? Math.min(100, Math.max(2, (total / max) * 100)) : 0;
                    const stripePct = total > 0 ? (stripe / total) * 100 : 0;
                    const cashPct = total > 0 ? (cash / total) * 100 : 0;

                    return (
                      <div key={point.key} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
                        {/* Tooltip bám sát đỉnh thanh cột, tự hạ xuống nếu cột cao để không bị cắt */}
                        <div
                          className="pointer-events-none absolute left-1/2 z-20 hidden -translate-x-1/2 whitespace-nowrap rounded-xl bg-slate-900/95 p-2.5 text-xs text-white shadow-xl backdrop-blur group-hover:block"
                          style={heightPct > 55 ? { top: "4px" } : { bottom: `calc(${heightPct}% + 8px)` }}
                        >
                          <p className="font-bold text-orange-400">{point.tooltipTitle}</p>
                          {!isGmv ? (
                            <p className="mt-1 font-semibold">{metricInfo.label}: {formatVnd(total)}</p>
                          ) : (<>
                          <p className="mt-1 font-semibold">Tổng giá trị: {formatVnd(point.gmv)}</p>
                          <div className="mt-1 space-y-0.5 text-[11px] text-slate-300">
                            {showCash ? (
                              <p className="flex items-center gap-1.5">
                                <span className="h-2 w-2 rounded-full bg-orange-400" />
                                Tiền mặt: {formatVnd(cash)}
                              </p>
                            ) : null}
                            {showStripe ? (
                              <p className="flex items-center gap-1.5">
                                <span className="h-2 w-2 rounded-full bg-sky-500" />
                                Thẻ: {formatVnd(stripe)}
                              </p>
                            ) : null}
                            <p className="text-slate-400">{point.bookings} vé thành công</p>
                          </div>
                          </>)}
                        </div>

                        {/* Cột dữ liệu xếp chồng */}
                        <div
                          className="w-full overflow-hidden rounded-t-sm transition-all group-hover:brightness-110"
                          style={{ height: `${heightPct}%` }}
                        >
                          {isGmv ? (
                            <>
                              <div className="w-full bg-sky-500" style={{ height: `${stripePct}%` }} />
                              <div className="w-full bg-orange-400" style={{ height: `${cashPct}%` }} />
                            </>
                          ) : (
                            <div className={`h-full w-full ${metricInfo.color}`} />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Nhãn trục hoành: đồng bộ chiều rộng với vùng vẽ */}
            <div className="mt-1.5 flex gap-1.5">
              {chartData.map((point, index) => (
                <div key={point.key} className="flex min-w-0 flex-1 justify-center">
                  {index % showEvery === 0 && (
                    <span className="whitespace-nowrap text-[10px] font-medium text-slate-400">
                      {point.label}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Chú thích biểu đồ (Legend) */}
      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
        <div className="flex gap-4 font-semibold text-slate-600">
          {isGmv ? (
            <>
              {showCash ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-orange-400" /> Tiền mặt
                </span>
              ) : null}
              {showStripe ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" /> Thẻ
                </span>
              ) : null}
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-sm ${metricInfo.color}`} /> {metricInfo.label}
            </span>
          )}
        </div>
        <p className="text-[11px] font-semibold text-slate-400">Đơn vị trục tung: VNĐ</p>
      </div>
    </div>
  );
}

function AdminRevenueAnalyticsPage() {
  const now = new Date();
  const initialPeriod = {
    periodType: "month",
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    quarter: Math.floor(now.getMonth() / 3) + 1,
  };
  const initialRange = resolvePeriodRange(initialPeriod.periodType, initialPeriod);
  const [filter, setFilter] = useState({ ...initialPeriod, ...initialRange, paymentMethod: "ALL", driverCccd: "" });
  const [appliedFilter, setAppliedFilter] = useState({ ...initialPeriod, ...initialRange, paymentMethod: "ALL", driverCccd: "" });

  const updatePeriod = (patch) => {
    setFilter((prev) => {
      const next = { ...prev, ...patch };
      if (next.periodType === "range") return next;
      return { ...next, ...resolvePeriodRange(next.periodType, next) };
    });
  };
  const [kpis, setKpis] = useState(null);
  const [isLoadingKpis, setIsLoadingKpis] = useState(true);
  const { showToast, toastElement } = useToast();

  const loadKpis = useCallback(async (params) => {
    try {
      setIsLoadingKpis(true);
      setKpis(await getRevenueKpisApi(params));
    } catch (error) {
      setKpis(null);
      showToast(getApiErrorMessage(error, "Không tải được số liệu doanh thu"), "error");
    } finally {
      setIsLoadingKpis(false);
    }
  }, [showToast]);

  useEffect(() => { loadKpis(appliedFilter); }, [appliedFilter, loadKpis]);

  const series = kpis?.dailySeries || [];
  const [chartMetric, setChartMetric] = useState("gmv");

  return (
    <AdminLayout
      title="Doanh thu - lợi nhuận"
      icon={FaChartLine}
    >
      <Card className="mb-6">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Kỳ thống kê</span>
            <select
              value={filter.periodType}
              onChange={(e) => updatePeriod({ periodType: e.target.value })}
              className={`${inputClass} mt-1 min-w-[140px]`}
            >
              {PERIOD_TYPES.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
          </label>

          {filter.periodType === "month" ? (
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Tháng</span>
              <select
                value={filter.month}
                onChange={(e) => updatePeriod({ month: Number(e.target.value) })}
                className={`${inputClass} mt-1 min-w-[130px]`}
              >
                {MONTH_OPTIONS.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </label>
          ) : null}

          {filter.periodType === "quarter" ? (
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Quý</span>
              <select
                value={filter.quarter}
                onChange={(e) => updatePeriod({ quarter: Number(e.target.value) })}
                className={`${inputClass} mt-1 min-w-[180px]`}
              >
                {QUARTER_OPTIONS.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </label>
          ) : null}

          {filter.periodType !== "range" ? (
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Năm</span>
              <select
                value={filter.year}
                onChange={(e) => updatePeriod({ year: Number(e.target.value) })}
                className={`${inputClass} mt-1 min-w-[110px]`}
              >
                {YEAR_OPTIONS.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </label>
          ) : (
              <DateRangeCalendar
                label="Khoảng thời gian"
                fromDate={filter.fromDate}
                toDate={filter.toDate}
                clearable={false}
                onChange={(next) => setFilter((prev) => ({ ...prev, ...next }))}
              />
          )}
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Loại thanh toán</span>
            <select
              value={filter.paymentMethod}
              onChange={(e) => setFilter((prev) => ({ ...prev, paymentMethod: e.target.value }))}
              className={`${inputClass} mt-1 min-w-[160px]`}
            >
              {PAYMENT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-500">CCCD tài xế</span>
            <input
              value={filter.driverCccd}
              onChange={(e) => setFilter((prev) => ({ ...prev, driverCccd: e.target.value.replace(/\D/g, "").slice(0, 12) }))}
              onKeyDown={(e) => { if (e.key === "Enter") setAppliedFilter({ ...filter }); }}
              placeholder="Tất cả tài xế"
              inputMode="numeric"
              className={`${inputClass} mt-1 block !w-[170px]`}
            />
          </label>
          <Button onClick={() => setAppliedFilter({ ...filter })} disabled={isLoadingKpis}>
            <FaFilter /> Lọc dữ liệu
          </Button>
        </div>
      </Card>

      {kpis && !kpis.financeAvailable ? (
        <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-700">
          Không lấy được dữ liệu hoa hồng/công nợ từ identity-service. Các chỉ số giá trị giao dịch vẫn chính xác.
        </div>
      ) : null}

      {kpis?.driverCccd ? (
        <div className="mb-4 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-700">
          Đang xem doanh thu - lợi nhuận của tài xế {kpis.driverName || "(chưa có tên)"} · CCCD {kpis.driverCccd}
        </div>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2">
        <KpiCard
          icon={FaMoneyBillWave}
          label="Tổng doanh thu"
          value={isLoadingKpis ? "…" : formatVnd(kpis?.totalGmv)}
          hint={kpis ? `${kpis.completedBookings} vé hoàn thành · Trung bình ${formatVnd(kpis.averageTicketValue)}/vé` : ""}
          tone="blue"
        />

        <KpiCard
          icon={FaCoins}
          label={kpis?.driverCccd ? "Lợi nhuận hệ thống từ tài xế" : "Lợi nhuận của hệ thống"}
          value={isLoadingKpis ? "…" : formatVnd(kpis?.commissionRevenue)}
          hint={kpis ? `Tiền mặt ${formatVnd(kpis.cashCommission)} · Thẻ ${formatVnd(kpis.stripeCommission)}` : ""}
          tone="orange"
        />
      </section>

      <div className="mt-6">
        <Card
          title={`${chartMetricTitle(chartMetric)} ${(PERIOD_TYPES.find((p) => p.value === appliedFilter.periodType)?.label || "Khoảng ngày").toLowerCase().replace(/^khoảng ngày$/, "theo khoảng ngày")}`}
          description={kpis ? `${String(kpis.fromDate).split("-").reverse().join("/")} → ${String(kpis.toDate).split("-").reverse().join("/")}` : ""}
          icon={FaChartLine}
        >
          <DailyRevenueChart
            series={series}
            metric={chartMetric}
            onMetricChange={setChartMetric}
            granularity={chartGranularity(appliedFilter.periodType, series.length)}
            paymentMethod={appliedFilter.paymentMethod}
          />
        </Card>
      </div>
      {toastElement}
    </AdminLayout>
  );
}

export default AdminRevenueAnalyticsPage;
