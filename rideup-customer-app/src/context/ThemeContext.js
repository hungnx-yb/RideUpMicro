import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ACTIVE_THEME, applySeasonalTheme, getThemeColors } from '../config/seasonalTheme';

const THEME_STORAGE_KEY = 'app_seasonal_theme';
const SOUND_STORAGE_KEY = 'app_bgm_sound_enabled';

const ThemeContext = createContext({
  theme: ACTIVE_THEME,
  themeVersion: 0,
  isNoelTheme: ACTIVE_THEME === 'noel',
  themeColors: getThemeColors(ACTIVE_THEME),
  soundEnabled: true,
  isReady: false,
  setTheme: () => {},
  setSoundEnabled: () => {},
  toggleSound: () => {},
});

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(ACTIVE_THEME);
  const [themeVersion, setThemeVersion] = useState(0);
  const [soundEnabled, setSoundEnabledState] = useState(true);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [savedTheme, savedSound] = await Promise.all([
          AsyncStorage.getItem(THEME_STORAGE_KEY),
          AsyncStorage.getItem(SOUND_STORAGE_KEY),
        ]);
        if (!mounted) return;
        if (savedTheme === 'noel' || savedTheme === 'default') {
          applySeasonalTheme(savedTheme);
          setThemeState(savedTheme);
          setThemeVersion((v) => v + 1);
        }
        if (savedSound === 'true' || savedSound === 'false') {
          setSoundEnabledState(savedSound === 'true');
        }
      } catch (_e) {
        // Giữ nguyên giá trị mặc định nếu không đọc được storage
      } finally {
        if (mounted) setIsReady(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const setTheme = useCallback(async (nextTheme) => {
    const normalized = applySeasonalTheme(nextTheme);
    setThemeState(normalized);
    setThemeVersion((v) => v + 1);
    try {
      await AsyncStorage.setItem(THEME_STORAGE_KEY, normalized);
    } catch (_e) {}
  }, []);

  const setSoundEnabled = useCallback(async (nextValue) => {
    const boolVal = Boolean(nextValue);
    setSoundEnabledState(boolVal);
    try {
      await AsyncStorage.setItem(SOUND_STORAGE_KEY, String(boolVal));
    } catch (_e) {}
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabledState((prev) => {
      const next = !prev;
      AsyncStorage.setItem(SOUND_STORAGE_KEY, String(next)).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      theme,
      themeVersion,
      isNoelTheme: theme === 'noel',
      themeColors: getThemeColors(theme),
      soundEnabled,
      isReady,
      setTheme,
      setSoundEnabled,
      toggleSound,
    }),
    [theme, themeVersion, soundEnabled, isReady, setTheme, setSoundEnabled, toggleSound]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
