export const DEFAULT_TIMEOUT_CONFIGS = {
  CUSTOMER_CANCEL_CUTOFF: 120,
  BOOKING_MODIFICATION_CUTOFF: 120,
  BOOKING_MODIFICATION_RESPONSE_TIMEOUT: 15,
};

/**
 * Định dạng số phút thành chuỗi tiếng Việt dễ đọc (vd: 120 -> "2 tiếng", 90 -> "1 tiếng 30 phút", 15 -> "15 phút").
 */
export const formatDurationVi = (minutes) => {
  const mins = Number(minutes);
  if (!Number.isFinite(mins) || mins < 0) return '';
  if (mins >= 60) {
    const hours = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem === 0 ? `${hours} tiếng` : `${hours} tiếng ${rem} phút`;
  }
  return `${mins} phút`;
};
