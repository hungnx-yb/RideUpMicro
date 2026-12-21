// Đổi ACTIVE_THEME thành "default" để tắt toàn bộ trang trí theo mùa
export const ACTIVE_THEME = 'noel';
export const isNoelTheme = ACTIVE_THEME === 'noel';

export const THEME_COLORS = isNoelTheme
  ? {
      background: '#F0F6FC',
      surface: '#FFFFFF',
      primary: '#C81E1E',
      primaryDark: '#991B1B',
      tabBorder: '#FECACA',
      border: '#E2E8F0',
    }
  : {
      background: '#F8FAFC',
      surface: '#FFFFFF',
      primary: '#0ea5e9',
      primaryDark: '#0284c7',
      tabBorder: '#E2E8F0',
      border: '#E2E8F0',
    };
