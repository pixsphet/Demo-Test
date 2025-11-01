// src/screens/OTPScreen.js
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  ScrollView,
  Animated,
} from 'react-native';

// 🔐 Auth: ใช้ RNFirebase แบบ native
import auth from '@react-native-firebase/auth';

// 🔥 Firestore (ตามที่คุณใช้อยู่)
import {
  getFirestore,
  writeBatch,
  doc,
  setDoc,
  getDoc,
  serverTimestamp,
} from '@react-native-firebase/firestore';

import { BANKS as BANKS_SRC } from '../constants/banks';

// ✅ Theme
const THEME = {
  page: '#FFE5F0',
  card: '#FFFFFF',
  text: '#111827',
  textDim: '#6B7280',
  inputBg: '#F9FAFB',
  brand: '#FF5DA8',
  brandLight: '#FF7BAC',
  error: '#DC2626',
  success: '#10B981',
  shadow: '#FF5DA8',
};

const HOME_ROUTE = 'HomeScreen';
const PROFILE_ROUTE = 'SignupProfileScreen';
const PHONE_ROUTE_DEFAULT = 'PhoneScreen';

// ❗ เอา getAuth() ออก และใช้ db ตามเดิม
const db = getFirestore();

const RESEND_COOLDOWN = 30;
const EXPIRE_MS = 2 * 60 * 1000;

async function ensureUserClientFallback(uid, phone) {
  const now = serverTimestamp();
  const batch = writeBatch(db);

  batch.set(
    doc(db, 'users', uid),
    { phone_number: phone ?? null, updated_at: now },
    { merge: true }
  );

  ['accounts/__placeholder','categories/__placeholder','ocr_records/__placeholder','transaction_records/__placeholder']
    .forEach((p) => {
      batch.set(doc(db, `users/${uid}/${p}`), { created_at: now }, { merge: true });
    });

  const BANKS_ARR = Array.isArray(BANKS_SRC)
    ? BANKS_SRC
    : (typeof BANKS_SRC === 'object' && BANKS_SRC
        ? Object.entries(BANKS_SRC).map(([id, v]) => ({
            id,
            name: v?.label || v?.name || id,
            icon: v?.icon,
          }))
        : []);

  BANKS_ARR.forEach((b, idx) => {
    const id = b?.id || b?.bankID || b?.name;
    if (!id) return;
    batch.set(
      doc(db, 'users', uid, 'accounts', id),
      {
        id,
        bankId: id,
        name: b?.name || id,
        icon_key: id,
        is_active: true,
        order_index: idx,
        created_at: now,
        updated_at: now,
      },
      { merge: true }
    );
  });

  await batch.commit();
}

export default function OTPScreen({ route, navigation }) {
  const { verificationId: initialVerificationId, phone, phoneRoute } = route.params || {};
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN);
  const [verId, setVerId] = useState(initialVerificationId || null);
  const [sentAt, setSentAt] = useState(initialVerificationId ? Date.now() : null);
  const [otpSent, setOtpSent] = useState(!!initialVerificationId);

  const inputs = useRef([]);
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const code = useMemo(() => digits.join(''), [digits]);
  const canSubmit = code.length === 6;
  const expired = !!sentAt && Date.now() - sentAt > EXPIRE_MS;

  useEffect(() => {
    const t1 = setInterval(() => setCooldown((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => { clearInterval(t1); };
  }, []);

  useEffect(() => {
    if (!verId && !initialVerificationId && phone) {
      (async () => {
        try {
          // ✅ ใช้แบบ native
          const confirmation = await auth().signInWithPhoneNumber(phone);
          setVerId(confirmation.verificationId);
          setSentAt(Date.now());
          setOtpSent(true);
          setCooldown(RESEND_COOLDOWN);
        } catch (e) {
          Alert.alert('ไม่สามารถส่ง OTP ได้', e?.message ?? 'กรุณาลองใหม่');
        }
      })();
    }
  }, [verId, initialVerificationId, phone]);

  const onChangeDigit = (i, val) => {
    const v = val.replace(/[^\d]/g, '');
    setDigits((prev) => {
      const next = [...prev];
      next[i] = v.slice(-1);
      return next;
    });
    if (v && i < 5) inputs.current[i + 1]?.focus();
  };

  const onKeyPress = (i, e) => {
    if (e.nativeEvent.key === 'Backspace' && !digits[i] && i > 0) {
      inputs.current[i - 1]?.focus();
    }
  };

  const resend = async () => {
    if (cooldown > 0 || !phone) return;
    try {
      setCooldown(RESEND_COOLDOWN);
      // ✅ ใช้แบบ native
      const confirmation = await auth().signInWithPhoneNumber(phone);
      setVerId(confirmation.verificationId);
      setSentAt(Date.now());
      setOtpSent(true);
      setDigits(['', '', '', '', '', '']);
      inputs.current[0]?.focus();
      Alert.alert('✓ ส่งรหัสใหม่สำเร็จ', 'ตรวจสอบข้อความใน SMS');
    } catch (e) {
      Alert.alert('ส่ง OTP ใหม่ไม่สำเร็จ', e?.message ?? 'เกิดข้อผิดพลาด');
    }
  };

  const onConfirm = async () => {
    try {
      if (!canSubmit) return;
      if (expired) return Alert.alert('รหัสหมดอายุ', 'กรุณาขอรหัสใหม่อีกครั้ง');
      if (!verId)   return Alert.alert('ผิดพลาด', 'ไม่พบรหัสยืนยัน กรุณาขอรหัสใหม่');

      setLoading(true);

      Animated.sequence([
        Animated.timing(scaleAnim, { toValue: 0.95, duration: 100, useNativeDriver: true }),
        Animated.timing(scaleAnim, { toValue: 1, duration: 100, useNativeDriver: true }),
      ]).start();

      // ✅ ใช้แบบ native
      const credential = auth.PhoneAuthProvider.credential(verId, code);
      await auth().signInWithCredential(credential);

      const uid = auth().currentUser?.uid;
      if (!uid) throw new Error('POST_OTP_ERROR: no current user');

      await ensureUserClientFallback(uid, phone);

      const snap = await getDoc(doc(db, 'users', uid));
      const d = snap.data() || {};
      const done = !!d.first_name && !!d.birth_date;

      navigation.replace(done ? HOME_ROUTE : PROFILE_ROUTE, { phone });
    } catch (e) {
      Alert.alert('ยืนยัน OTP ไม่สำเร็จ', e?.message ?? 'เกิดข้อผิดพลาด');
    } finally {
      setLoading(false);
    }
  };

  const goChangePhone = () => {
    if (navigation.canGoBack()) return navigation.goBack();
    if (phoneRoute) return navigation.navigate(phoneRoute);
    navigation.reset({ index: 0, routes: [{ name: PHONE_ROUTE_DEFAULT }] });
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.iconBox}><Text style={styles.icon}>📲</Text></View>
            <Text style={styles.title}>ยืนยันตัวตน</Text>
            <Text style={styles.subtitle}>เราได้ส่งรหัส 6 หลักไปยัง</Text>
          </View>

          {!!phone && (
            <View style={styles.phoneBadge}>
              <Text style={styles.phoneBadgeText}>{phone}</Text>
            </View>
          )}

          {otpSent && (
            <View style={styles.statusBox}>
              <Text style={styles.statusIcon}>✓</Text>
              <Text style={styles.statusText}>รหัสถูกส่งไปแล้ว</Text>
            </View>
          )}

          {/* OTP Inputs */}
          <View style={styles.otpSection}>
            <Text style={styles.sectionLabel}>ใส่รหัส 6 หลัก</Text>
            <View style={styles.otpRow}>
              {digits.map((d, i) => (
                <TextInput
                  key={i}
                  ref={(r) => (inputs.current[i] = r)}
                  style={[
                    styles.otpBox,
                    d && styles.otpBoxFilled,
                    expired && styles.otpBoxExpired,
                  ]}
                  value={d}
                  onChangeText={(v) => onChangeDigit(i, v)}
                  onKeyPress={(e) => onKeyPress(i, e)}
                  keyboardType="number-pad"
                  maxLength={1}
                  autoFocus={i === 0}
                  textAlign="center"
                  returnKeyType="done"
                  editable={!loading && !expired}
                  placeholderTextColor={THEME.textDim}
                />
              ))}
            </View>
          </View>

          {/* Resend Button */}
          <View style={styles.resendSection}>
            <TouchableOpacity 
              onPress={resend} 
              style={[
                styles.resendButton,
                cooldown > 0 && styles.resendButtonDisabled
              ]}
              activeOpacity={cooldown > 0 ? 1 : 0.7}
              disabled={cooldown > 0 || loading}
            >
              <Text style={[
                styles.resendButtonText,
                cooldown > 0 && styles.resendButtonTextDisabled
              ]}>
                🔄 ขอรหัสใหม่ {cooldown > 0 && `(${cooldown}s)`}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Confirm */}
          <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
            <TouchableOpacity
              style={[styles.button, (!canSubmit || loading || expired) && styles.buttonDisabled]}
              onPress={onConfirm}
              disabled={!canSubmit || loading || expired}
              activeOpacity={0.8}
            >
              {loading ? (
                <ActivityIndicator size="large" color={THEME.card} />
              ) : (
                <Text style={styles.buttonText}>✓ ยืนยันรหัส</Text>
              )}
            </TouchableOpacity>
          </Animated.View>

          {/* Change phone */}
          <TouchableOpacity onPress={goChangePhone} style={styles.changePhoneBtn} activeOpacity={0.7} disabled={loading}>
            <Text style={[styles.changePhoneText, loading && { opacity: 0.5 }]}>← เปลี่ยนเบอร์โทร</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ---------- styles ----------
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: THEME.page },
  scrollContent: { paddingBottom: 20 },
  container: { paddingHorizontal: 20, paddingVertical: 24, marginTop: 60, },
  header: { alignItems: 'center', marginBottom: 28 },
  iconBox: {
    width: 64, height: 64, borderRadius: 32, backgroundColor: THEME.card,
    borderWidth: 2, borderColor: THEME.brandLight, alignItems: 'center', justifyContent: 'center',
    marginBottom: 16, shadowColor: THEME.shadow, shadowOpacity: 0.1, shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 }, elevation: 3,
  },
  icon: { fontSize: 32 },
  title: { fontSize: 28, fontWeight: '800', color: THEME.text, marginBottom: 8 },
  subtitle: { fontSize: 14, color: THEME.textDim, textAlign: 'center' },
  phoneBadge: {
    alignSelf: 'center', backgroundColor: THEME.card, borderLeftWidth: 3, borderLeftColor: THEME.brand,
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, marginBottom: 20,
  },
  phoneBadgeText: { fontSize: 16, fontWeight: '700', color: THEME.brand, letterSpacing: 0.5 },
  statusBox: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#ECFDF5', borderLeftWidth: 3,
    borderLeftColor: THEME.success, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8,
    marginBottom: 24,
  },
  statusIcon: { fontSize: 18, color: THEME.success, marginRight: 10 },
  statusText: { fontSize: 13, color: THEME.success, fontWeight: '600' },
  otpSection: { marginVertical: 28 },
  sectionLabel: { fontSize: 13, fontWeight: '700', color: THEME.text, marginBottom: 12 },
  otpRow: { flexDirection: 'row', justifyContent: 'space-between' },
  otpBox: {
    width: '14%', aspectRatio: 1, borderRadius: 12, borderWidth: 2, borderColor: THEME.brandLight,
    backgroundColor: THEME.inputBg, fontSize: 20, fontWeight: '700', color: THEME.text,
  },
  otpBoxFilled: { borderColor: THEME.brand, backgroundColor: THEME.page, color: THEME.brand },
  otpBoxExpired: { borderColor: THEME.error, backgroundColor: '#FEF2F2' },
  resendSection: { alignItems: 'center', marginBottom: 20 },
  resendButton: { 
    paddingHorizontal: 16, paddingVertical: 12, borderRadius: 8, backgroundColor: THEME.card, 
    borderWidth: 1.5, borderColor: THEME.brand 
  },
  resendButtonDisabled: {
    backgroundColor: THEME.inputBg,
    borderColor: THEME.textDim,
    opacity: 0.6,
  },
  resendButtonText: { fontSize: 14, fontWeight: '600', color: THEME.brand },
  resendButtonTextDisabled: { color: THEME.textDim },
  button: {
    backgroundColor: THEME.brand, paddingVertical: 16, borderRadius: 12, alignItems: 'center',
    marginBottom: 12, shadowColor: THEME.shadow, shadowOpacity: 0.15, shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 }, elevation: 5,
  },
  buttonDisabled: { backgroundColor: THEME.textDim, shadowOpacity: 0, elevation: 0 },
  buttonText: { color: THEME.card, fontSize: 16, fontWeight: '700' },
  changePhoneBtn: { alignItems: 'center', paddingVertical: 12, marginBottom: 24 },
  changePhoneText: { fontSize: 13, color: THEME.textDim, fontWeight: '600' },
  helpSection: { backgroundColor: THEME.card, borderLeftWidth: 3, borderLeftColor: THEME.brandLight, padding: 14, borderRadius: 8 },
  helpTitle: { fontSize: 12, fontWeight: '700', color: THEME.text, marginBottom: 8 },
  helpText: { fontSize: 12, color: THEME.textDim, lineHeight: 18 },
});