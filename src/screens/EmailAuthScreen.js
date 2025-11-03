// src/screens/EmailAuthScreen.js
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { useTheme } from '../theme/ThemeProvider';

import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  fetchSignInMethodsForEmail,
  updateProfile,
  reload,
} from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';

// ====== ตั้งค่าตัวเลือก (แก้ได้ตามต้องการ) ======
const ALLOW_DOMAINS = null; // เช่น ['gmail.com','ku.th'] ถ้าจะจำกัดโดเมน
const PASSWORD_MIN = 8;

// ====== Validation (อยู่ในไฟล์นี้ทั้งหมด) ======
const EMAIL_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;
const COMMON_WEAK = new Set(['123456','123456789','password','qwerty','111111','123123','abc123']);

const normalizeEmail = (e) => String(e || '').trim().toLowerCase();

function isValidEmail(email, allowDomains = ALLOW_DOMAINS) {
  const e = normalizeEmail(email);
  if (!EMAIL_REGEX.test(e)) return false;
  if (allowDomains && allowDomains.length) {
    const domain = e.split('@')[1];
    return allowDomains.includes(domain);
  }
  return true;
}

function passwordIssues(pw, email) {
  const issues = [];
  const e = normalizeEmail(email);
  const local = e.split('@')[0];

  if (typeof pw !== 'string') return ['รหัสผ่านไม่ถูกต้อง'];
  if (pw.length < PASSWORD_MIN) issues.push(`อย่างน้อย ${PASSWORD_MIN} ตัวอักษร`);
  if (!/[a-z]/.test(pw)) issues.push('ต้องมีตัวพิมพ์เล็ก');
  if (!/[A-Z]/.test(pw)) issues.push('ต้องมีตัวพิมพ์ใหญ่');
  if (!/[0-9]/.test(pw)) issues.push('ต้องมีตัวเลข');
  if (!/[!@#$%^&*()_\-+=\[{\]};:\'",<.>/?\\|`~]/.test(pw)) issues.push('ต้องมีอักขระพิเศษ');
  if (/\s/.test(pw)) issues.push('ห้ามมีช่องว่าง');
  if (local && pw.toLowerCase().includes(local)) issues.push('ห้ามมีอีเมล/ชื่อผู้ใช้ในรหัสผ่าน');
  if (COMMON_WEAK.has(pw.toLowerCase())) issues.push('ห้ามใช้รหัสผ่านยอดฮิต/เดาง่าย');

  return issues;
}

function passwordStrength(pw) {
  let score = 0;
  if (pw.length >= PASSWORD_MIN) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[!@#$%^&*()_\-+=\[{\]};:\'",<.>/?\\|`~]/.test(pw)) score++;
  return Math.min(score, 4); // 0..4
}

const strengthColor = ['#999','#c77','#fa0','#6a5','#2a2'];
const strengthLabel = ['แย่','อ่อน','พอใช้','ดี','แข็งมาก'];

// ====== จอเดียว ครบทุกโหมด ======
export default function EmailAuthScreen({ navigation }) {
  const [mode, setMode] = useState('login'); // 'login' | 'signup' | 'forgot' | 'verify'
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [verEmail, setVerEmail] = useState(''); // สำหรับโหมด verify แสดงอีเมล
  const pollRef = useRef(null);

  const db = firestore();

  // ====== Helpers ======
  const mapError = (e) => {
    switch (e?.code) {
      case 'auth/invalid-email': return 'อีเมลไม่ถูกต้อง';
      case 'auth/user-not-found': return 'ไม่พบบัญชีนี้';
      case 'auth/wrong-password': return 'รหัสผ่านไม่ถูกต้อง';
      case 'auth/email-already-in-use': return 'อีเมลนี้ถูกใช้แล้ว';
      case 'auth/weak-password': return 'รหัสผ่านสั้นเกินไป';
      case 'auth/too-many-requests': return 'พยายามมากเกินไป โปรดลองใหม่ภายหลัง';
      case 'auth/network-request-failed': return 'เครือข่ายมีปัญหา โปรดตรวจเน็ตแล้วลองใหม่';
      default: return e?.message || 'เกิดข้อผิดพลาด';
    }
  };

  const goHome = () => navigation?.replace?.('HomeScreen');

  // ====== Firestore writes ======
  async function ensureUserDoc(user, extra = {}) {
    const now = firestore.FieldValue.serverTimestamp();
    await db.collection('users').doc(user.uid).set({
      email: user.email || null,
      display_name: user.displayName || null,
      email_verified: !!user.emailVerified,
      created_at: now,
      updated_at: now,
      last_login_at: now,
      ...extra,
    }, { merge: true });
  }

  // ====== Signup ======
  async function onSignup() {
    const mail = normalizeEmail(email);
    const issues = passwordIssues(pw, mail);
    const can = isValidEmail(mail) && !issues.length && pw === pw2 && name.trim().length >= 2;
    if (!can) return Alert.alert('ตรวจข้อมูล', 'อีเมล/รหัสผ่านยังไม่ผ่านเกณฑ์ หรือชื่อสั้นเกินไป');

    try {
      setLoading(true);
      const userCred = await createUserWithEmailAndPassword(getAuth(), mail, pw);
      if (name.trim()) await updateProfile(userCred.user, { displayName: name.trim() });

      await ensureUserDoc(userCred.user, { display_name: name.trim() || null });

      await sendEmailVerification(userCred.user);
      setVerEmail(userCred.user.email || mail);
      setMode('verify');

      // เริ่ม polling ตรวจ emailVerified
      startVerifyPolling();
    } catch (e) {
      Alert.alert('สมัครไม่สำเร็จ', mapError(e));
    } finally {
      setLoading(false);
    }
  }

  // ====== Login ======
  async function onLogin() {
    const mail = normalizeEmail(email);
    if (!isValidEmail(mail) || pw.length < 6) {
      return Alert.alert('กรอกข้อมูลไม่ครบ', 'อีเมลถูกต้องและรหัสผ่านอย่างน้อย 6 ตัว');
    }
    try {
      setLoading(true);
      const userCred = await signInWithEmailAndPassword(getAuth(), mail, pw);

      // รีโหลดแล้วเช็คยืนยันอีเมล
      await reload(userCred.user);
      if (!userCred.user.emailVerified) {
        await ensureUserDoc(userCred.user, { email_verified: false });
        setVerEmail(userCred.user.email || mail);
        setMode('verify');
        startVerifyPolling();
        return;
      }

      await ensureUserDoc(userCred.user, { email_verified: true });
      goHome();
    } catch (e) {
      Alert.alert('เข้าสู่ระบบไม่สำเร็จ', mapError(e));
    } finally {
      setLoading(false);
    }
  }

  // ====== Forgot (ยืนยันตัวตนขั้นต่ำ: ต้องเป็นอีเมลที่เคยสมัคร และรูปแบบถูกต้อง) ======
  async function onForgot() {
    const mail = normalizeEmail(email);
    if (!isValidEmail(mail)) return Alert.alert('อีเมลไม่ถูกต้อง', 'ตรวจรูปแบบอีเมลอีกครั้ง');

    try {
      setLoading(true);
      // 1) ต้องมีบัญชี และเป็นเมธอด password
      const methods = await fetchSignInMethodsForEmail(getAuth(), mail);
      if (!methods || !methods.includes('password')) {
        return Alert.alert('ไม่พบบัญชี', 'อีเมลนี้ยังไม่ได้สมัครด้วยรหัสผ่าน');
      }
      // 2) ส่งลิงก์รีเซ็ต
      await sendPasswordResetEmail(getAuth(), mail);
      Alert.alert('ส่งลิงก์รีเซ็ตแล้ว', 'โปรดตรวจกล่องอีเมลของคุณ');
      setMode('login');
    } catch (e) {
      Alert.alert('ส่งลิงก์ไม่สำเร็จ', mapError(e));
    } finally {
      setLoading(false);
    }
  }

  // ====== Verify email ======
  function startVerifyPolling() {
    stopVerifyPolling();
    pollRef.current = setInterval(async () => {
      try {
        const u = getAuth().currentUser;
        if (!u) return;
        await reload(u);
        if (u.emailVerified) {
          await ensureUserDoc(u, { email_verified: true });
          stopVerifyPolling();
          goHome();
        }
      } catch {}
    }, 2000);
  }
  function stopVerifyPolling() {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }
  useEffect(() => () => stopVerifyPolling(), []);

  // ====== UI ======
  const { colors, textStyles } = useTheme();
  const strength = useMemo(() => passwordStrength(pw), [pw]);
  const issues = useMemo(() => (mode === 'signup' ? passwordIssues(pw, email) : []), [pw, email, mode]);
  
  const dynamicStyles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.page, { backgroundColor: colors.page }]} keyboardShouldPersistTaps="handled">
        {mode === 'login' && (
          <View style={[styles.card, dynamicStyles.card]}>
            <Text style={[styles.title, textStyles.h2, { color: colors.text }]}>เข้าสู่ระบบ</Text>
            <TextInput
              style={[styles.input, dynamicStyles.input]} placeholder="อีเมล" autoCapitalize="none"
              keyboardType="email-address" value={email} onChangeText={setEmail}
              placeholderTextColor={colors.textDim}
            />
            <TextInput
              style={[styles.input, dynamicStyles.input]} placeholder="รหัสผ่าน" secureTextEntry
              value={pw} onChangeText={setPw}
              placeholderTextColor={colors.textDim}
            />
            <TouchableOpacity style={[styles.btn, loading && styles.btnDisabled, { backgroundColor: colors.brand }]} onPress={onLogin} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff"/> : <Text style={[styles.btnText, textStyles.button, { color: '#fff' }]}>เข้าสู่ระบบ</Text>}
            </TouchableOpacity>

            <TouchableOpacity onPress={() => setMode('forgot')} disabled={loading}>
              <Text style={[styles.link, textStyles.caption, { color: colors.textDim }]}>ลืมรหัสผ่าน</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setMode('signup')} disabled={loading}>
              <Text style={[styles.switch, textStyles.bodyMedium, { color: colors.text, fontWeight: textStyles.semibold.fontWeight }]}>ยังไม่มีบัญชี? สมัครสมาชิก</Text>
            </TouchableOpacity>
          </View>
        )}

        {mode === 'signup' && (
          <View style={[styles.card, dynamicStyles.card]}>
            <Text style={[styles.title, textStyles.h2, { color: colors.text }]}>สมัครสมาชิก</Text>
            <TextInput 
              style={[styles.input, dynamicStyles.input]} 
              placeholder="ชื่อที่แสดง" 
              value={name} 
              onChangeText={setName}
              placeholderTextColor={colors.textDim}
            />
            <TextInput
              style={[styles.input, dynamicStyles.input]} 
              placeholder="อีเมล" 
              autoCapitalize="none"
              keyboardType="email-address" 
              value={email} 
              onChangeText={setEmail}
              placeholderTextColor={colors.textDim}
            />
            <TextInput
              style={[styles.input, dynamicStyles.input]} 
              placeholder={`รหัสผ่าน (≥${PASSWORD_MIN} + ใหญ่/เล็ก/เลข/พิเศษ)`}
              secureTextEntry 
              value={pw} 
              onChangeText={setPw}
              placeholderTextColor={colors.textDim}
            />
            <Text style={[styles.strength, textStyles.semibold, {color: strengthColor[strength]}]}>
              ความแข็งแรงรหัส: {strengthLabel[strength]}
            </Text>
            {issues.length ? <Text style={[styles.issues, textStyles.caption, { color: '#b00' }]}>• {issues.join('\n• ')}</Text> : null}
            <TextInput
              style={[styles.input, dynamicStyles.input]} 
              placeholder="ยืนยันรหัสผ่าน" 
              secureTextEntry
              value={pw2} 
              onChangeText={setPw2}
              placeholderTextColor={colors.textDim}
            />
            <TouchableOpacity style={[styles.btn, loading && styles.btnDisabled, { backgroundColor: colors.brand }]} onPress={onSignup} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff"/> : <Text style={[styles.btnText, textStyles.button, { color: '#fff' }]}>สมัคร + ส่งลิงก์ยืนยัน</Text>}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setMode('login')} disabled={loading}>
              <Text style={[styles.switch, textStyles.bodyMedium, { color: colors.text, fontWeight: textStyles.semibold.fontWeight }]}>มีบัญชีแล้ว? เข้าสู่ระบบ</Text>
            </TouchableOpacity>
          </View>
        )}

        {mode === 'forgot' && (
          <View style={[styles.card, dynamicStyles.card]}>
            <Text style={[styles.title, textStyles.h2, { color: colors.text }]}>ลืมรหัสผ่าน</Text>
            <TextInput
              style={[styles.input, dynamicStyles.input]} 
              placeholder="อีเมลที่ใช้สมัคร" 
              autoCapitalize="none"
              keyboardType="email-address" 
              value={email} 
              onChangeText={setEmail}
              placeholderTextColor={colors.textDim}
            />
            <TouchableOpacity style={[styles.btn, loading && styles.btnDisabled, { backgroundColor: colors.brand }]} onPress={onForgot} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff"/> : <Text style={[styles.btnText, textStyles.button, { color: '#fff' }]}>ส่งลิงก์รีเซ็ต</Text>}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setMode('login')} disabled={loading}>
              <Text style={[styles.switch, textStyles.bodyMedium, { color: colors.text, fontWeight: textStyles.semibold.fontWeight }]}>ย้อนกลับไปเข้าสู่ระบบ</Text>
            </TouchableOpacity>
          </View>
        )}

        {mode === 'verify' && (
          <View style={[styles.card, dynamicStyles.card]}>
            <Text style={[styles.title, textStyles.h2, { color: colors.text }]}>ยืนยันอีเมลของคุณ</Text>
            <Text style={[styles.centerText, textStyles.body, { color: colors.text }]}>
              เราได้ส่งลิงก์ยืนยันไปที่: {'\n'}
              <Text style={[textStyles.bold, { color: colors.text }]}>{verEmail || email}</Text>{'\n'}
              เปิดอีเมลและกดลิงก์ จากนั้นกลับมาหน้านี้ ระบบจะพาคุณเข้าสู่แอปอัตโนมัติ
            </Text>
            <TouchableOpacity
              style={[styles.btnOutline, loading && styles.btnOutlineDisabled, { borderColor: colors.brand }]}
              onPress={async () => {
                try {
                  setLoading(true);
                  const u = getAuth().currentUser;
                  if (!u) return;
                  await sendEmailVerification(u);
                  Alert.alert('ส่งลิงก์อีกครั้งแล้ว', 'กรุณาตรวจอีเมลของคุณ');
                } catch (e) {
                  Alert.alert('ไม่สามารถส่งลิงก์ได้', mapError(e));
                } finally {
                  setLoading(false);
                }
              }}
              disabled={loading}
            >
              {loading ? <ActivityIndicator/> : <Text style={[styles.btnOutlineText, textStyles.button, { color: colors.brand }]}>ส่งลิงก์อีกครั้ง</Text>}
            </TouchableOpacity>

            <TouchableOpacity onPress={() => setMode('login')} disabled={loading}>
              <Text style={[styles.switch, textStyles.bodyMedium, { color: colors.text, fontWeight: textStyles.semibold.fontWeight }]}>เปลี่ยนอีเมล/เข้าสู่ระบบใหม่</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ====== Styles ======
const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'center', padding: 20, backgroundColor: '#fff' },
  card: {
    borderRadius:16, padding:18,
    borderWidth:1, shadowColor:'#000', shadowOpacity:0.05, shadowRadius:8, shadowOffset:{width:0,height:4}, elevation:2
  },
  title: { marginBottom: 14, textAlign: 'center' },
  input: {
    borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12,
    marginBottom: 10
  },
  btn: { paddingVertical: 14, borderRadius: 12, alignItems: 'center', marginTop: 6 },
  btnText: {},
  btnDisabled: { opacity: 0.7 },
  link: { textAlign: 'center', marginTop: 12 },
  switch: { textAlign: 'center', marginTop: 16 },
  strength: { marginTop: -2, marginBottom: 6 },
  issues: { marginBottom: 6, lineHeight: 18 },
  btnOutline: { marginTop: 8, borderWidth:1.5, borderRadius:12, paddingVertical:12, alignItems:'center' },
  btnOutlineText: {},
  btnOutlineDisabled: { opacity: .6 },
  centerText: { textAlign:'center', marginBottom:10 }
});

function makeStyles(colors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderColor: colors.outline,
    },
    input: {
      borderColor: colors.outline,
      color: colors.text,
      backgroundColor: colors.inputBg,
    },
  });
}
