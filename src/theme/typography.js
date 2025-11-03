// src/theme/typography.js
// ระบบ Typography สำหรับแอป - ใช้ฟอนต์ที่สวยงามและอ่านง่าย

import { Platform } from 'react-native';

// ฟอนต์หลัก - ใช้ฟอนต์ที่รองรับภาษาไทยและภาษาอังกฤษได้ดี
export const FONTS = {
  // สำหรับหัวข้อหลัก - ใช้ฟอนต์ที่โดดเด่น
  heading: Platform.select({
    ios: 'Avenir Next',      // iOS: Avenir Next (รองรับภาษาไทยและอังกฤษ)
    android: 'sans-serif-medium', // Android: Roboto Medium (รองรับภาษาไทยและอังกฤษ)
  }),
  
  // สำหรับข้อความทั่วไป - ใช้ฟอนต์ที่อ่านง่าย
  body: Platform.select({
    ios: 'Avenir Next',      // iOS: Avenir Next Regular
    android: 'sans-serif',   // Android: Roboto Regular
  }),
  
  // สำหรับข้อความที่เน้น - ใช้ฟอนต์หนา
  bold: Platform.select({
    ios: 'Avenir Next',
    android: 'sans-serif-medium',
  }),
  
  // สำหรับข้อความเล็ก/รอง
  caption: Platform.select({
    ios: 'Avenir Next',
    android: 'sans-serif',
  }),
  
  // สำหรับตัวเลข/จำนวนเงิน
  mono: Platform.select({
    ios: 'Menlo',           // iOS: Monospace font
    android: 'monospace',    // Android: Monospace
  }),
};

// ขนาดฟอนต์ (scale ที่สวยงาม)
export const FONT_SIZES = {
  xs: 10,      // Extra small
  sm: 12,      // Small
  base: 14,    // Base
  md: 16,      // Medium
  lg: 18,      // Large
  xl: 20,      // Extra Large
  '2xl': 24,   // 2X Large
  '3xl': 28,   // 3X Large
  '4xl': 32,   // 4X Large
  '5xl': 36,   // 5X Large
};

// น้ำหนักฟอนต์
export const FONT_WEIGHTS = {
  light: '300',
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  extrabold: '800',
  black: '900',
};

// Line height (สำหรับการจัดระยะบรรทัด)
export const LINE_HEIGHTS = {
  tight: 1.2,    // สำหรับหัวข้อ
  normal: 1.5,   // สำหรับข้อความปกติ
  relaxed: 1.75, // สำหรับข้อความยาว
  loose: 2.0,    // สำหรับข้อความที่ต้องการระยะห่างมาก
};

// Letter spacing (ระยะห่างระหว่างตัวอักษร)
export const LETTER_SPACING = {
  tighter: -0.5,
  tight: -0.25,
  normal: 0,
  wide: 0.5,
  wider: 1,
  widest: 2,
};

// Preset styles สำหรับใช้งาน
export const TEXT_STYLES = {
  // หัวข้อหลัก - ใหญ่ หนา
  h1: {
    fontFamily: FONTS.heading,
    fontSize: FONT_SIZES['4xl'],
    fontWeight: FONT_WEIGHTS.extrabold,
    lineHeight: FONT_SIZES['4xl'] * LINE_HEIGHTS.tight,
    letterSpacing: LETTER_SPACING.tight,
  },
  
  // หัวข้อรอง
  h2: {
    fontFamily: FONTS.heading,
    fontSize: FONT_SIZES['3xl'],
    fontWeight: FONT_WEIGHTS.bold,
    lineHeight: FONT_SIZES['3xl'] * LINE_HEIGHTS.tight,
    letterSpacing: LETTER_SPACING.tight,
  },
  
  // หัวข้อเล็ก
  h3: {
    fontFamily: FONTS.heading,
    fontSize: FONT_SIZES['2xl'],
    fontWeight: FONT_WEIGHTS.bold,
    lineHeight: FONT_SIZES['2xl'] * LINE_HEIGHTS.normal,
    letterSpacing: LETTER_SPACING.normal,
  },
  
  // หัวข้อเล็กมาก
  h4: {
    fontFamily: FONTS.heading,
    fontSize: FONT_SIZES.xl,
    fontWeight: FONT_WEIGHTS.semibold,
    lineHeight: FONT_SIZES.xl * LINE_HEIGHTS.normal,
  },
  
  // หัวข้อเล็กที่สุด
  h5: {
    fontFamily: FONTS.heading,
    fontSize: FONT_SIZES.lg,
    fontWeight: FONT_WEIGHTS.semibold,
    lineHeight: FONT_SIZES.lg * LINE_HEIGHTS.normal,
  },
  
  // หัวข้อเล็กมาก
  h6: {
    fontFamily: FONTS.heading,
    fontSize: FONT_SIZES.md,
    fontWeight: FONT_WEIGHTS.semibold,
    lineHeight: FONT_SIZES.md * LINE_HEIGHTS.normal,
  },
  
  // ข้อความใหญ่
  bodyLarge: {
    fontFamily: FONTS.body,
    fontSize: FONT_SIZES.lg,
    fontWeight: FONT_WEIGHTS.regular,
    lineHeight: FONT_SIZES.lg * LINE_HEIGHTS.normal,
  },
  
  // ข้อความปกติ
  body: {
    fontFamily: FONTS.body,
    fontSize: FONT_SIZES.base,
    fontWeight: FONT_WEIGHTS.regular,
    lineHeight: FONT_SIZES.base * LINE_HEIGHTS.normal,
  },
  
  // ข้อความกลาง
  bodyMedium: {
    fontFamily: FONTS.body,
    fontSize: FONT_SIZES.md,
    fontWeight: FONT_WEIGHTS.regular,
    lineHeight: FONT_SIZES.md * LINE_HEIGHTS.normal,
  },
  
  // ข้อความเล็ก
  bodySmall: {
    fontFamily: FONTS.body,
    fontSize: FONT_SIZES.sm,
    fontWeight: FONT_WEIGHTS.regular,
    lineHeight: FONT_SIZES.sm * LINE_HEIGHTS.normal,
  },
  
  // ข้อความที่เน้น
  bold: {
    fontFamily: FONTS.bold,
    fontSize: FONT_SIZES.base,
    fontWeight: FONT_WEIGHTS.bold,
    lineHeight: FONT_SIZES.base * LINE_HEIGHTS.normal,
  },
  
  // ข้อความหนา
  semibold: {
    fontFamily: FONTS.bold,
    fontSize: FONT_SIZES.base,
    fontWeight: FONT_WEIGHTS.semibold,
    lineHeight: FONT_SIZES.base * LINE_HEIGHTS.normal,
  },
  
  // ข้อความรอง/จาง
  caption: {
    fontFamily: FONTS.caption,
    fontSize: FONT_SIZES.sm,
    fontWeight: FONT_WEIGHTS.regular,
    lineHeight: FONT_SIZES.sm * LINE_HEIGHTS.normal,
  },
  
  // ข้อความเล็กมาก
  captionSmall: {
    fontFamily: FONTS.caption,
    fontSize: FONT_SIZES.xs,
    fontWeight: FONT_WEIGHTS.regular,
    lineHeight: FONT_SIZES.xs * LINE_HEIGHTS.normal,
  },
  
  // ตัวเลข/จำนวนเงิน
  number: {
    fontFamily: FONTS.mono,
    fontSize: FONT_SIZES.base,
    fontWeight: FONT_WEIGHTS.medium,
    letterSpacing: LETTER_SPACING.wide,
  },
  
  // ตัวเลขใหญ่ (สำหรับจำนวนเงิน)
  numberLarge: {
    fontFamily: FONTS.mono,
    fontSize: FONT_SIZES['2xl'],
    fontWeight: FONT_WEIGHTS.bold,
    letterSpacing: LETTER_SPACING.wide,
  },
  
  // ปุ่ม
  button: {
    fontFamily: FONTS.bold,
    fontSize: FONT_SIZES.md,
    fontWeight: FONT_WEIGHTS.bold,
    letterSpacing: LETTER_SPACING.wide,
  },
  
  // ลิงก์
  link: {
    fontFamily: FONTS.body,
    fontSize: FONT_SIZES.base,
    fontWeight: FONT_WEIGHTS.semibold,
    textDecorationLine: 'underline',
  },
};

// Helper function สำหรับสร้าง text style ตามต้องการ
export function createTextStyle({
  size = FONT_SIZES.base,
  weight = FONT_WEIGHTS.regular,
  family = FONTS.body,
  lineHeight = size * LINE_HEIGHTS.normal,
  letterSpacing = LETTER_SPACING.normal,
}) {
  return {
    fontFamily: family,
    fontSize: size,
    fontWeight: weight,
    lineHeight: lineHeight,
    letterSpacing: letterSpacing,
  };
}

