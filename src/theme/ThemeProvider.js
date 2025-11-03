// src/theme/ThemeProvider.js
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DARK, BASE_LIGHT } from './colors';
import * as Typography from './typography';

const ThemeCtx = createContext(null);

export function ThemeProvider({ children }) {
  const [darkEnabled, setDarkEnabled] = useState(false);
  const [lightOverrides, setLightOverrides] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      const savedDark = await AsyncStorage.getItem('@darkEnabled');
      const savedOverrides = await AsyncStorage.getItem('@lightOverrides');
      setDarkEnabled(savedDark === '1');
      setLightOverrides(savedOverrides ? JSON.parse(savedOverrides) : null);
      setReady(true);
    })();
  }, []);

  const isDark = darkEnabled;
  const lightColors = useMemo(
    () => ({ ...BASE_LIGHT, ...(lightOverrides || {}) }),
    [lightOverrides]
  );

  const colors = isDark ? { ...lightColors, ...DARK } : lightColors;

  const setDark = async (on) => {
    setDarkEnabled(!!on);
    await AsyncStorage.setItem('@darkEnabled', on ? '1' : '0');
  };

  // อัปเดตสีโหมดสว่างเฉพาะคีย์ (merge + persist)
  const updateLightColors = async (partial) => {
    const next = { ...(lightOverrides || {}), ...(partial || {}) };
    setLightOverrides(next);
    await AsyncStorage.setItem('@lightOverrides', JSON.stringify(next));
  };

  const resetLightColors = async () => {
    setLightOverrides(null);
    await AsyncStorage.removeItem('@lightOverrides');
  };

  const value = useMemo(() => ({
    // อ่าน
    isDark, darkEnabled, colors, lightOverrides,
    // Typography
    typography: Typography,
    fonts: Typography.FONTS,
    fontSizes: Typography.FONT_SIZES,
    fontWeights: Typography.FONT_WEIGHTS,
    textStyles: Typography.TEXT_STYLES,
    // เขียน
    setDarkEnabled: setDark,
    updateLightColors,
    resetLightColors,

    // compat เดิม (ถ้าโค้ดเก่าเคยเรียก setMode)
    setMode: (m) => setDark(m === 'dark'),
  }), [isDark, darkEnabled, colors, lightOverrides]);

  if (!ready) return null;
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeCtx);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}

export function makeNavigationTheme(isDark, colors, DefaultTheme, DarkTheme) {
  const base = isDark ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      background: colors.page,
      card: colors.card,
      text: colors.text,
      border: colors.divider,
      primary: colors.brand,
    },
  };
}
