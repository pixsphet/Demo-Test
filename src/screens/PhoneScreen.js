// src/screens/PhoneScreen.js
import React, { useMemo, useState, useEffect } from 'react';
import {
  SafeAreaView, View, Text, TextInput, TouchableOpacity,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Alert, ScrollView
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import auth from '@react-native-firebase/auth';

// ---- helpers ----
const toE164 = (raw) => {
  const s = String(raw || '').replace(/[^\d+]/g, '');
  if (!s) return '';
  if (s.startsWith('+')) return s;
  if (s.startsWith('66')) return '+' + s;
  if (s.startsWith('0')) return '+66' + s.slice(1);
  if (s.startsWith('8') && s.length === 9) return '+668' + s.slice(1);
  return '+66' + s;
};
const isValidPhone = (raw) => {
  const d = String(raw || '').replace(/\D/g, '');
  if (d.length === 9 && d[0] === '8') return true; // 8xxxxxxxx
  return d.length === 10 && d[0] === '0';
};

export default function PhoneScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [focused, setFocused] = useState(false);
  const canSend = useMemo(() => isValidPhone(phone), [phone]);

  const sendOtp = async () => {
    try {
      if (!canSend || loading) return;
      setLoading(true);
      const e164 = toE164(phone);
      const confirmation = await auth().signInWithPhoneNumber(e164);
      navigation.replace('OTPScreen', {
        phone: e164,
        verificationId: confirmation.verificationId,
      });
    } catch (e) {
      Alert.alert('ส่ง OTP ไม่สำเร็จ', e?.message ?? 'เกิดข้อผิดพลาด');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
      >
        <View style={styles.screen}>
          {/* เนื้อหาเลื่อนตามขนาดจอ/คีย์บอร์ด */}
          <ScrollView
            style={styles.flex}
            contentContainerStyle={[
              styles.content,
              { paddingBottom: 24, paddingTop: 12 } // เผื่อพื้นที่เหนือปุ่ม
            ]}
            keyboardShouldPersistTaps="handled"
          >
            {/* Header */}
            <View style={styles.headerSection}>
              <View style={styles.iconContainer}>
                <Text style={styles.phoneIcon}>📱</Text>
              </View>
              <Text style={styles.title}>ยืนยันเบอร์โทร</Text>
              <Text style={styles.subtitle}>ใส่เบอร์โทรศัพท์ของคุณเพื่อรับรหัส OTP</Text>
            </View>

            {/* Card Input */}
            <View style={styles.cardSection}>
              <Text style={styles.label}>เบอร์โทรศัพท์</Text>

              <View style={[
                styles.inputGroup,
                focused && styles.inputGroupFocused,
                !canSend && phone && styles.inputGroupError
              ]}>
                <View style={styles.prefix}>
                  <Text style={styles.prefixText}>+66</Text>
                </View>
                <TextInput
                  style={styles.input}
                  keyboardType="phone-pad"
                  placeholder="8xxxxxxxx หรือ 08xxxxxxxx"
                  placeholderTextColor="#BDBDBD"
                  value={phone}
                  onChangeText={(t) => setPhone(t.replace(/\s+/g, ''))}
                  maxLength={12}
                  returnKeyType="done"
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  onSubmitEditing={sendOtp}
                />
                {phone ? (
                  <View style={styles.statusIcon}>
                    <Text style={{ fontSize: 18 }}>{canSend ? '✅' : '❌'}</Text>
                  </View>
                ) : null}
              </View>

              {phone && !canSend && (
                <Text style={styles.helperText}>⚠️ กรุณาใส่เบอร์โทรให้ถูกต้อง (9–10 หลัก)</Text>
              )}
              {phone && canSend && (
                <Text style={styles.helperTextSuccess}>✓ เบอร์โทรถูกต้อง</Text>
              )}
            </View>
          </ScrollView>

          {/* แถบปุ่มล่าง (ติดขอบ & ขยับหนีคีย์บอร์ดอัตโนมัติ) */}
          <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 100) }]}>
            <TouchableOpacity
              style={[
                styles.button,
                !canSend && styles.buttonDisabled,
                loading && styles.buttonLoading
              ]}
              onPress={sendOtp}
              disabled={!canSend || loading}
              activeOpacity={0.9}
            >
              {loading ? (
                <ActivityIndicator color="#FFF" size="small" />
              ) : (
                <>
                  <Text style={styles.buttonText}>ส่ง OTP</Text>
                  <Text style={styles.buttonArrow}>→</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const MAX_WIDTH = 520;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F8F6FB' },
  flex: { flex: 1 },

  screen: {
    flex: 1,
    //alignItems: 'center',
    backgroundColor: '#F8F6FB',
  },
  content: {
    width: '100%',
    //maxWidth: MAX_WIDTH,
    //alignSelf: 'center',
    paddingHorizontal: 20,
    //paddingTop: 50,
  },

  // Header
  headerSection: { alignItems: 'center', marginBottom: 20 , marginTop: 200},
  iconContainer: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: '#FFE5F0', justifyContent: 'center', alignItems: 'center',
    marginBottom: 16,
  },
  phoneIcon: { fontSize: 40 },
  title: { fontSize: 28, fontWeight: '800', color: '#1A1A1A', marginBottom: 8, textAlign: 'center' },
  subtitle: { fontSize: 14, color: '#666', textAlign: 'center', lineHeight: 20 },

  // Card
  cardSection: {
    backgroundColor: '#FFF', borderRadius: 20, padding: 20, marginBottom: 12,
    shadowColor: '#000', shadowOpacity: 0.08, shadowOffset: { width: 0, height: 4 }, shadowRadius: 12, elevation: 3,
  },
  label: { fontSize: 13, fontWeight: '600', color: '#666', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
  inputGroup: {
    flexDirection: 'row', alignItems: 'center', borderRadius: 14, borderWidth: 1.5,
    borderColor: '#E8E8E8', backgroundColor: '#F9F9F9', overflow: 'hidden',
    // (ลบ transition: ไม่รองรับใน RN)
  },
  inputGroupFocused: {
    borderColor: '#E75480', backgroundColor: '#FFF8FB',
    shadowColor: '#E75480', shadowOpacity: 0.1, shadowOffset: { width: 0, height: 2 }, shadowRadius: 8, elevation: 2,
  },
  inputGroupError: { borderColor: '#FF6B6B' },
  prefix: {
    paddingHorizontal: 14, paddingVertical: 16,
    borderRightWidth: 1, borderRightColor: '#E8E8E8', backgroundColor: '#F5F5F5',
  },
  prefixText: { fontSize: 16, fontWeight: '700', color: '#333' },
  input: { flex: 1, paddingHorizontal: 14, paddingVertical: 16, fontSize: 16, color: '#111', fontWeight: '500' },
  statusIcon: { paddingHorizontal: 12, paddingVertical: 16 },
  helperText: { fontSize: 12, color: '#FF6B6B', marginTop: 8, fontWeight: '500' },
  helperTextSuccess: { fontSize: 12, color: '#51CF66', marginTop: 8, fontWeight: '500' },

  // Bottom bar
  bottomBar: {
    width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center',
    paddingHorizontal: 20, paddingTop: 8
  },
  button: {
    flexDirection: 'row', backgroundColor: '#FF7BAC', // ✅ แก้จาก "##FF7BAC"
    paddingVertical: 16, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 8,
    shadowColor: '#FF7BAC', // ✅ แก้จาก "##FF7BAC"
    shadowOpacity: 0.3, shadowOffset: { width: 0, height: 8 }, shadowRadius: 16, elevation: 6,
  },
  buttonDisabled: { backgroundColor: '#BDBDBD', shadowOpacity: 0.1 },
  buttonLoading: { opacity: 0.85 },
  buttonText: { color: '#FFF', fontSize: 16, fontWeight: '700', letterSpacing: 0.5 },
  buttonArrow: { color: '#FFF', fontSize: 18, fontWeight: '700' },
});
