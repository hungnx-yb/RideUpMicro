// Đổi ACTIVE_THEME thành "default" để đặt giao diện mặc định khi mới cài app
export let ACTIVE_THEME = 'noel';
export let isNoelTheme = ACTIVE_THEME === 'noel';

export const THEME_PALETTES = {
  noel: {
    background: '#F0F6FC',
    surface: '#FFFFFF',
    primary: '#C81E1E',
    primaryDark: '#991B1B',
    tabBorder: '#FECACA',
    border: '#E2E8F0',
  },
  default: {
    background: '#F8FAFC',
    surface: '#FFFFFF',
    primary: '#0ea5e9',
    primaryDark: '#0284c7',
    tabBorder: '#E2E8F0',
    border: '#E2E8F0',
  },
};

export const getThemeColors = (theme) =>
  theme === 'noel' ? THEME_PALETTES.noel : THEME_PALETTES.default;

export const THEME_COLORS = { ...getThemeColors(ACTIVE_THEME) };

const themeListeners = new Set();

/**
 * Đăng ký callback để màn hình tự dựng lại COLORS / StyleSheet khi đổi chủ đề.
 */
export function registerThemeRefresh(callback) {
  if (typeof callback === 'function') {
    themeListeners.add(callback);
  }
  return () => themeListeners.delete(callback);
}

/**
 * Cập nhật đồng bộ biến theme toàn cục & làm mới tất cả style đã đăng ký.
 */
export function applySeasonalTheme(theme) {
  const normalized = theme === 'noel' ? 'noel' : 'default';
  ACTIVE_THEME = normalized;
  isNoelTheme = normalized === 'noel';
  Object.assign(THEME_COLORS, getThemeColors(normalized));
  themeListeners.forEach((cb) => {
    try {
      cb(normalized, THEME_COLORS, isNoelTheme);
    } catch (_e) {}
  });
  return normalized;
}
