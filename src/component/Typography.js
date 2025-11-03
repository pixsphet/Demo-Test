// src/component/Typography.js
// Typography Component สำหรับใช้งานง่าย - รองรับ preset styles

import React from 'react';
import { Text, StyleSheet } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { TEXT_STYLES } from '../theme/typography';

/**
 * Typography Component - ข้อความที่ใช้ฟอนต์สวยงาม
 * 
 * @param {string} variant - ประเภทข้อความ (h1, h2, h3, h4, h5, h6, body, bodyLarge, bodyMedium, bodySmall, bold, semibold, caption, captionSmall, number, numberLarge, button, link)
 * @param {string} color - สีข้อความ (ใช้จาก theme.colors หรือสีอื่นๆ)
 * @param {string} align - จัดตำแหน่งข้อความ (left, center, right)
 * @param {number} opacity - ความโปร่งใส (0-1)
 * @param {object} style - style เพิ่มเติม
 * @param {React.ReactNode} children - ข้อความที่ต้องการแสดง
 */
export default function Typography({
  variant = 'body',
  color,
  align = 'left',
  opacity = 1,
  style,
  children,
  ...props
}) {
  const { colors } = useTheme();
  
  // เลือก style จาก preset
  const baseStyle = TEXT_STYLES[variant] || TEXT_STYLES.body;
  
  // สีข้อความ - ใช้จาก prop หรือจาก theme
  const textColor = color || colors.text;
  
  const combinedStyle = StyleSheet.flatten([
    baseStyle,
    {
      color: textColor,
      textAlign: align,
      opacity: opacity,
    },
    style,
  ]);

  return (
    <Text style={combinedStyle} {...props}>
      {children}
    </Text>
  );
}

// Export presets สำหรับใช้งานแบบ inline
export const H1 = ({ children, ...props }) => <Typography variant="h1" {...props}>{children}</Typography>;
export const H2 = ({ children, ...props }) => <Typography variant="h2" {...props}>{children}</Typography>;
export const H3 = ({ children, ...props }) => <Typography variant="h3" {...props}>{children}</Typography>;
export const H4 = ({ children, ...props }) => <Typography variant="h4" {...props}>{children}</Typography>;
export const H5 = ({ children, ...props }) => <Typography variant="h5" {...props}>{children}</Typography>;
export const H6 = ({ children, ...props }) => <Typography variant="h6" {...props}>{children}</Typography>;
export const Body = ({ children, ...props }) => <Typography variant="body" {...props}>{children}</Typography>;
export const BodyLarge = ({ children, ...props }) => <Typography variant="bodyLarge" {...props}>{children}</Typography>;
export const BodyMedium = ({ children, ...props }) => <Typography variant="bodyMedium" {...props}>{children}</Typography>;
export const BodySmall = ({ children, ...props }) => <Typography variant="bodySmall" {...props}>{children}</Typography>;
export const Caption = ({ children, ...props }) => <Typography variant="caption" {...props}>{children}</Typography>;
export const Bold = ({ children, ...props }) => <Typography variant="bold" {...props}>{children}</Typography>;
export const Number = ({ children, ...props }) => <Typography variant="number" {...props}>{children}</Typography>;
export const NumberLarge = ({ children, ...props }) => <Typography variant="numberLarge" {...props}>{children}</Typography>;

