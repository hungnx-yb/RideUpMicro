import { useEffect, useRef, useState } from "react";
import { FaCalendarAlt, FaChevronLeft, FaChevronRight, FaTimes } from "react-icons/fa";

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

// yyyy-MM-dd theo giờ máy (không dùng toISOString trực tiếp vì lệch múi giờ)
function toIsoDate(date) {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}

function parseIsoDate(value) {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatDisplay(value) {
  if (!value) return "";
  const [y, m, d] = value.split("-");
  return `${d}/${m}/${y}`;
}

function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

const PRESETS = [
  {
    label: "Hôm nay",
    range: (today) => ({ fromDate: toIsoDate(today), toDate: toIsoDate(today) }),
  },
  {
    label: "7 ngày qua",
    range: (today) => {
      const from = new Date(today);
      from.setDate(today.getDate() - 6);
      return { fromDate: toIsoDate(from), toDate: toIsoDate(today) };
    },
  },
  {
    label: "30 ngày qua",
    range: (today) => {
      const from = new Date(today);
      from.setDate(today.getDate() - 29);
      return { fromDate: toIsoDate(from), toDate: toIsoDate(today) };
    },
  },
  {
    label: "Tháng này",
    range: (today) => ({
      fromDate: toIsoDate(new Date(today.getFullYear(), today.getMonth(), 1)),
      toDate: toIsoDate(today),
    }),
  },
  {
    label: "Tháng trước",
    range: (today) => ({
      fromDate: toIsoDate(new Date(today.getFullYear(), today.getMonth() - 1, 1)),
      toDate: toIsoDate(new Date(today.getFullYear(), today.getMonth(), 0)),
    }),
  },
];

/**
 * Chọn khoảng ngày trên cùng một lịch: bấm lần 1 = từ ngày, bấm lần 2 = đến ngày.
 * Giá trị dạng yyyy-MM-dd, chuỗi rỗng = không lọc.
 */
function DateRangeCalendar({
  label,
  fromDate,
  toDate,
  onChange,
  placeholder = "Chọn khoảng ngày",
  maxDate,
  minWidthClass = "min-w-[230px]",
  clearable = true, // false: luôn phải có khoảng ngày (ẩn nút xóa)
}) {
  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState(() => startOfMonth(new Date()));
  const [draftFrom, setDraftFrom] = useState("");
  const [draftTo, setDraftTo] = useState("");
  const [hoverDate, setHoverDate] = useState("");
  const containerRef = useRef(null);

  const today = new Date();
  const todayIso = toIsoDate(today);
  const maxIso = maxDate ?? todayIso;

  const openCalendar = () => {
    setDraftFrom(fromDate || "");
    setDraftTo(toDate || "");
    setHoverDate("");
    setViewMonth(startOfMonth(toDate || fromDate ? parseIsoDate(toDate || fromDate) : today));
    setOpen(true);
  };

  // Đóng khi bấm ra ngoài hoặc nhấn Esc (bỏ phần đang chọn dở)
  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const commit = (range) => {
    onChange(range);
    setOpen(false);
  };

  const pickDay = (iso) => {
    // Chưa chọn gì hoặc đã đủ 2 đầu => bắt đầu khoảng mới
    if (!draftFrom || draftTo) {
      setDraftFrom(iso);
      setDraftTo("");
      return;
    }
    // Bấm ngày trước ngày bắt đầu thì tự đảo lại cho đúng thứ tự
    commit(iso < draftFrom ? { fromDate: iso, toDate: draftFrom } : { fromDate: draftFrom, toDate: iso });
  };

  // Đang chọn dở: tô trước khoảng tới ngày đang rê chuột
  const rangeEnd = draftTo || (draftFrom && hoverDate ? hoverDate : "");
  const [lo, hi] = rangeEnd && rangeEnd < draftFrom ? [rangeEnd, draftFrom] : [draftFrom, rangeEnd];

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const leadingBlanks = (viewMonth.getDay() + 6) % 7; // tuần bắt đầu từ thứ Hai
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [
    ...Array.from({ length: leadingBlanks }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => toIsoDate(new Date(year, month, i + 1))),
  ];
  const canGoNext = toIsoDate(new Date(year, month + 1, 1)) <= maxIso;

  const hasValue = Boolean(fromDate || toDate);
  const displayText = hasValue
    ? fromDate === toDate
      ? formatDisplay(fromDate)
      : `${formatDisplay(fromDate) || "…"} – ${formatDisplay(toDate) || "…"}`
    : placeholder;

  return (
    <div ref={containerRef} className="relative block">
      {label ? <span className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</span> : null}
      <div className="relative mt-1">
        <button
          type="button"
          onClick={() => (open ? setOpen(false) : openCalendar())}
          className={`flex w-full ${minWidthClass} cursor-pointer select-none items-center gap-2 rounded-xl border bg-white px-3 py-2.5 pr-9 text-left text-sm outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-100 ${
            open ? "border-orange-400 ring-2 ring-orange-100" : "border-slate-300"
          }`}
        >
          <FaCalendarAlt className="shrink-0 text-slate-400" />
          <span className={`truncate whitespace-nowrap ${hasValue ? "font-semibold text-slate-800" : "text-slate-400"}`}>{displayText}</span>
        </button>
        {hasValue && clearable ? (
          <button
            type="button"
            onClick={() => commit({ fromDate: "", toDate: "" })}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Xóa khoảng ngày"
          >
            <FaTimes className="text-xs" />
          </button>
        ) : null}
      </div>

      {open ? (
        <div className="absolute left-0 top-full z-30 mt-2 w-[320px] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
          <div className="mb-3 flex flex-wrap gap-1.5">
            {PRESETS.map((preset) => {
              const range = preset.range(today);
              const active = range.fromDate === fromDate && range.toDate === toDate;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => commit(range)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    active
                      ? "border-orange-300 bg-orange-50 text-orange-700"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setViewMonth(new Date(year, month - 1, 1))}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              aria-label="Tháng trước"
            >
              <FaChevronLeft className="text-xs" />
            </button>
            <span className="text-sm font-extrabold text-slate-800">Tháng {month + 1}, {year}</span>
            <button
              type="button"
              onClick={() => setViewMonth(new Date(year, month + 1, 1))}
              disabled={!canGoNext}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-30"
              aria-label="Tháng sau"
            >
              <FaChevronRight className="text-xs" />
            </button>
          </div>

          <div className="grid grid-cols-7 text-center text-[11px] font-bold uppercase text-slate-400">
            {WEEKDAYS.map((day) => (
              <span key={day} className="py-1">{day}</span>
            ))}
          </div>

          <div className="grid grid-cols-7" onMouseLeave={() => setHoverDate("")}>
            {cells.map((iso, index) => {
              if (!iso) return <span key={`blank-${index}`} />;
              const disabled = iso > maxIso;
              const isStart = iso === lo;
              const isEnd = Boolean(hi) && iso === hi;
              const inRange = Boolean(hi) && iso > lo && iso < hi;
              const hasSpan = Boolean(hi) && lo !== hi;
              // Dải nền nối liền các ngày trong khoảng; ở 2 đầu chỉ tô nửa ô
              const band = inRange
                ? "bg-orange-50"
                : hasSpan && isStart
                  ? "bg-gradient-to-r from-transparent from-50% to-orange-50 to-50%"
                  : hasSpan && isEnd
                    ? "bg-gradient-to-r from-orange-50 from-50% to-transparent to-50%"
                    : "";
              return (
                <div key={iso} className={`py-0.5 ${band}`}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => pickDay(iso)}
                    onMouseEnter={() => setHoverDate(iso)}
                    className={`mx-auto flex h-9 w-9 select-none items-center ${disabled ? "" : "cursor-pointer"} justify-center rounded-full text-sm transition ${
                      isStart || isEnd
                        ? "bg-orange-500 font-bold text-white"
                        : disabled
                          ? "cursor-not-allowed text-slate-300"
                          : `text-slate-700 hover:bg-orange-100 ${iso === todayIso ? "font-extrabold text-orange-600 ring-1 ring-orange-300" : ""}`
                    }`}
                  >
                    {Number(iso.slice(8))}
                  </button>
                </div>
              );
            })}
          </div>

          <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
            {draftFrom && !draftTo
              ? `Từ ${formatDisplay(draftFrom)} — chọn ngày kết thúc`
              : "Chọn ngày bắt đầu, sau đó chọn ngày kết thúc"}
          </p>
        </div>
      ) : null}
    </div>
  );
}

export default DateRangeCalendar;
