// src/screens/SignupProfileScreen.js (Design ตรงกับ theme)
import React, { useMemo, useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  ScrollView,
} from 'react-native';

// 🔐 Firebase modular v22
import { getAuth } from '@react-native-firebase/auth';
import {
  getFirestore, doc, setDoc, serverTimestamp
} from '@react-native-firebase/firestore';

// ✅ Theme ของแอป
const THEME = {
  page: '#FFE5F0',      // Background ชมพูอ่อน
  card: '#FFFFFF',      // Card ขาว
  text: '#111827',      // Text เข้ม
  textDim: '#6B7280',   // Text dim
  inputBg: '#F9FAFB',   // Input background
  brand: '#FF5DA8',     // Primary color ชมพูเข้ม
  brandLight: '#FF7BAC', // Secondary brand
  error: '#DC2626',     // Error color
  errorBg: '#FEF2F2',   // Error background
  shadow: '#FF5DA8',    // Shadow
};

// ---------- helpers ----------
const tidy = (s = '') => s.replace(/\s+/g, ' ').trim();
const normalizeThai = (s = '') => (s ? s.normalize('NFC') : '');

// auto-format เป็น YYYY-MM-DD ระหว่างพิมพ์
const formatBirth = (raw) => {
  const d = String(raw || '').replace(/\D/g, '').slice(0, 8);
  const p1 = d.slice(0, 4);
  const p2 = d.slice(4, 6);
  const p3 = d.slice(6, 8);
  let out = p1;
  if (p2) out += '-' + p2;
  if (p3) out += '-' + p3;
  return out;
};

const isValidBirth = (yyyy_mm_dd) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(yyyy_mm_dd)) return false;
  const [y, m, d] = yyyy_mm_dd.split('-').map((v) => parseInt(v, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return false;

  const today = new Date();
  const minYear = 1900;
  if (y < minYear) return false;

  const age =
    today.getFullYear() - y -
    (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d) ? 1 : 0);

  return age >= 10 && age <= 120;
};

export default function SignupProfileScreen({ route, navigation }) {
  const phone = route?.params?.phone || '';
  const [firstName, setFirstName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [loading, setLoading] = useState(false);

  const firstNameOk = useMemo(() => tidy(firstName).length >= 2, [firstName]);
  const birthOk = useMemo(() => isValidBirth(birthDate), [birthDate]);
  const canSave = firstNameOk && birthOk && !loading;

  const onSave = async () => {
    try {
      if (!canSave) return;
      setLoading(true);

      const uid = getAuth().currentUser?.uid;
      if (!uid) {
        Alert.alert('ยังไม่เข้าสู่ระบบ', 'กรุณาลองใหม่');
        return;
      }

      const db = getFirestore();
      const firstNameClean = normalizeThai(tidy(firstName));

      await setDoc(
        doc(db, 'users', uid),
        {
          first_name: firstNameClean,
          first_name_th: firstNameClean,
          display_name: firstNameClean,
          birth_date: birthDate,
          phone_number: phone || null,
          updated_at: serverTimestamp(),
        },
        { merge: true }
      );

      navigation.replace('HomeScreen');
    } catch (e) {
      Alert.alert('บันทึกไม่สำเร็จ', e?.message ?? 'เกิดข้อผิดพลาด');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 24 : 0}
      >
        <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
          <View style={styles.container}>
            {/* ✅ Header */}
            <View style={styles.header}>
              <Text style={styles.icon}>👤</Text>
              <Text style={styles.title}>ตั้งค่าโปรไฟล์</Text>
              <Text style={styles.subtitle}>กรอกข้อมูลพื้นฐานเพื่อใช้งานแอปได้เต็มรูปแบบ</Text>
            </View>

            {/* ✅ Phone Badge */}
            {!!phone && (
              <View style={styles.phoneBadge}>
                <Text style={styles.phoneBadgeIcon}>📱</Text>
                <Text style={styles.phoneBadgeText}>เบอร์ที่ยืนยัน: {phone}</Text>
              </View>
            )}

            {/* ✅ Form Card */}
            <View style={styles.card}>
              {/* First Name */}
              <View style={styles.formGroup}>
                <View style={styles.labelContainer}>
                  <Text style={styles.label}>ชื่อ</Text>
                  <Text style={[styles.label, { color: THEME.brand }]}>*</Text>
                </View>
                <Text style={styles.hint}>ภาษาไทยหรือภาษาอังกฤษได้</Text>
                <TextInput
                  value={firstName}
                  onChangeText={setFirstName}
                  placeholder="เช่น สมชาย"
                  placeholderTextColor={THEME.textDim}
                  style={[
                    styles.input,
                    styles.inputThai,
                    !firstNameOk && firstName.length > 0 && styles.inputError,
                  ]}
                  inputMode="text"
                  autoCapitalize="words"
                  autoCorrect={false}
                  autoComplete="name"
                  returnKeyType="next"
                  editable={!loading}
                />
                {firstName.length > 0 && !firstNameOk && (
                  <Text style={styles.errorText}>❌ กรุณากรอกอย่างน้อย 2 ตัวอักษร</Text>
                )}
                {firstName.length >= 2 && firstNameOk && (
                  <Text style={styles.successText}>✓ ชื่อถูกต้อง</Text>
                )}
              </View>

              {/* Birth Date */}
              <View style={[styles.formGroup, { marginTop: 24 }]}>
                <View style={styles.labelContainer}>
                  <Text style={styles.label}>วันเกิด</Text>
                  <Text style={[styles.label, { color: THEME.brand }]}>*</Text>
                </View>
                <Text style={styles.hint}>รูปแบบ YYYY-MM-DD (เช่น 2000-05-21)</Text>
                <TextInput
                  value={birthDate}
                  onChangeText={(t) => setBirthDate(formatBirth(t))}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={THEME.textDim}
                  style={[
                    styles.input,
                    !!birthDate && !birthOk && styles.inputError,
                    !!birthDate && birthOk && styles.inputSuccess,
                  ]}
                  keyboardType="number-pad"
                  autoComplete="birthdate-full"
                  textContentType="none"
                  maxLength={10}
                  returnKeyType="done"
                  editable={!loading}
                />
                {birthDate.length > 0 && !birthOk && (
                  <Text style={styles.errorText}>❌ รูปแบบไม่ถูกต้อง หรืออายุไม่สมเหตุผล (10–120 ปี)</Text>
                )}
                {birthDate.length > 0 && birthOk && (
                  <Text style={styles.successText}>✓ วันเกิดถูกต้อง</Text>
                )}
              </View>
            </View>

            {/* ✅ Actions */}
            <TouchableOpacity
              style={[styles.button, !canSave && styles.buttonDisabled]}
              disabled={!canSave}
              onPress={onSave}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator size="large" color={THEME.card} />
              ) : (
                <Text style={styles.buttonText}>✓ บันทึกและเริ่มใช้งาน</Text>
              )}
            </TouchableOpacity>

            {/* ✅ Skip Link */}
            <TouchableOpacity
              onPress={() => navigation.replace('HomeScreen')}
              style={styles.linkBtn}
              activeOpacity={0.7}
              disabled={loading}
            >
              <Text style={[styles.linkText, loading && { opacity: 0.5 }]}>⏭ ข้ามก่อน</Text>
            </TouchableOpacity>

            {/* ✅ Footer Info */}
            <View style={styles.footerInfo}>
              <Text style={styles.footerTitle}>ℹ️ ข้อมูลคืออะไร?</Text>
              <Text style={styles.footerText}>
                เราใช้ข้อมูลนี้เพื่อให้บริการที่ตรงกับตัวคุณมากขึ้น และจำได้ว่าคุณเป็นใครในครั้งหน้าที่ใช้แอป
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ---------- styles ----------
const styles = StyleSheet.create({
  safe: { 
    flex: 1, 
    backgroundColor: THEME.page,
  },
  flex: { 
    flex: 1,
  },
  scrollContainer: {
    paddingBottom: 20,
  },
  container: { 
    flex: 1, 
    padding: 20,
    paddingTop: 12,
  },

  // ✅ Header
  header: {
    alignItems: 'center',
    marginBottom: 28,
  },
  icon: {
    fontSize: 48,
    marginBottom: 12,
  },
  title: { 
    fontSize: 26, 
    fontWeight: '800', 
    color: THEME.text,
    marginBottom: 8,
  },
  subtitle: { 
    fontSize: 13, 
    color: THEME.textDim,
    textAlign: 'center',
    lineHeight: 18,
  },

  // ✅ Phone Badge
  phoneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: THEME.card,
    borderColor: THEME.brandLight,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    marginBottom: 24,
  },
  phoneBadgeIcon: {
    fontSize: 16,
    marginRight: 8,
  },
  phoneBadgeText: { 
    color: THEME.brand, 
    fontWeight: '600',
    fontSize: 13,
  },

  // ✅ Card
  card: {
    backgroundColor: THEME.card,
    borderRadius: 16,
    padding: 20,
    borderColor: THEME.brandLight,
    borderWidth: 1,
    shadowColor: THEME.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
    marginBottom: 20,
  },

  // ✅ Form Group
  formGroup: {
    marginBottom: 8,
  },
  labelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  label: { 
    color: THEME.text, 
    fontWeight: '700', 
    fontSize: 14,
  },
  hint: {
    fontSize: 12,
    color: THEME.textDim,
    marginBottom: 8,
  },
  input: {
    borderWidth: 1.5,
    borderColor: THEME.brandLight,
    backgroundColor: THEME.inputBg,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    color: THEME.text,
    fontSize: 15,
    fontWeight: '500',
  },
  inputThai: Platform.select({
    ios: { fontFamily: 'Thonburi' },
    android: { fontFamily: 'sans-serif' }
  }),
  inputError: { 
    borderColor: THEME.error, 
    backgroundColor: THEME.errorBg,
  },
  inputSuccess: {
    borderColor: '#10B981',
    backgroundColor: '#F0FDF4',
  },
  errorText: { 
    color: THEME.error, 
    fontSize: 12, 
    marginTop: 6,
    fontWeight: '600',
  },
  successText: {
    color: '#10B981',
    fontSize: 12,
    marginTop: 6,
    fontWeight: '600',
  },

  // ✅ Button
  button: {
    backgroundColor: THEME.brand,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 12,
    shadowColor: THEME.shadow,
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  buttonDisabled: { 
    backgroundColor: THEME.textDim,
    shadowOpacity: 0,
    elevation: 0,
  },
  buttonText: { 
    color: THEME.card, 
    fontSize: 15, 
    fontWeight: '700',
  },

  // ✅ Link Button
  linkBtn: { 
    marginVertical: 8,
    paddingVertical: 10,
  },
  linkText: { 
    color: THEME.textDim,
    fontSize: 13,
    textAlign: 'center',
    fontWeight: '600',
  },

  // ✅ Footer Info
  footerInfo: {
    marginTop: 24,
    backgroundColor: THEME.card,
    borderLeftWidth: 3,
    borderLeftColor: THEME.brand,
    padding: 14,
    borderRadius: 8,
  },
  footerTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.text,
    marginBottom: 6,
  },
  footerText: {
    fontSize: 12,
    color: THEME.textDim,
    lineHeight: 16,
  },
});