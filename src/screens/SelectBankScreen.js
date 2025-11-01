// src/screens/SelectBankScreen.js
import React, { useEffect, useMemo, useState } from 'react';
import { View, StyleSheet, Text, TouchableOpacity, Image, FlatList, ScrollView, Alert } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';

// 🔐 Firebase modular v22
import { getAuth } from '@react-native-firebase/auth';
import {
  getFirestore,
  collection, doc,
  query, where, orderBy,
  onSnapshot, setDoc, updateDoc,
  serverTimestamp
} from '@react-native-firebase/firestore';

import ReturnIcon from '../../assets/icons/returnicon.png';
import { BANK_ICONS } from '../constants/banks';
//import { ensureUserAccounts } from '../services/accounts.js';
import { useTheme } from '../theme/ThemeProvider';

const HOME_ROUTE = 'HomeScreen';

export default function SelectBankScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const highlightAdd = route?.params?.highlightAdd ?? false;

  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [enabledBankDocs, setEnabledBankDocs] = useState([]);

  // 'ADD' | 'ALL' | '{bankId}'
  const [selectedKey, setSelectedKey] = useState(highlightAdd ? 'ADD' : 'ALL');

  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors, isDark), [colors, isDark]);

  useEffect(() => {
    const auth = getAuth();
    const db = getFirestore();

    let unsubAuth;
    let unsubAccAll;
    let unsubAccActive;

    setLoading(true);

    unsubAuth = auth.onAuthStateChanged(async (user) => {
      if (!user) {
        unsubAccAll?.(); unsubAccActive?.();
        setAccounts([]); setEnabledBankDocs([]); setLoading(false);
        return;
      }
      try {
        await ensureUserAccounts(user.uid);

        // ทั้งหมด (เรียง order_index)
        const qAll = query(
          collection(db, 'users', user.uid, 'accounts'),
          orderBy('order_index', 'asc')
        );
        unsubAccAll?.();
        unsubAccAll = onSnapshot(
          qAll,
          (snap) => {
            const rows = (snap?.docs ?? []).map(d => ({ id: d.id, ...d.data() }));
            setAccounts(rows);
            setLoading(false);
          },
          (err) => {
            console.log('[SelectBank] all accounts error:', err?.message || err);
            setAccounts([]); setLoading(false);
          }
        );

        // เฉพาะ active
        const qActive = query(
          collection(db, 'users', user.uid, 'accounts'),
          where('is_active', '==', true)
        );
        unsubAccActive?.();
        unsubAccActive = onSnapshot(
          qActive,
          (snap) => {
            let rows = (snap?.docs ?? []).map(d => ({ id: d.id, ...d.data() }));
            rows.sort((a,b) => (a.order_index ?? 0) - (b.order_index ?? 0));
            setEnabledBankDocs(rows);
          },
          (err) => {
            console.log('[SelectBank] active accounts error:', err?.message || err);
            setEnabledBankDocs([]);
          }
        );
      } catch (e) {
        console.warn('[SelectBank] ensure/listen error:', e);
        setAccounts([]); setEnabledBankDocs([]); setLoading(false);
      }
    });

    return () => { unsubAccAll?.(); unsubAccActive?.(); unsubAuth?.(); };
  }, []);

  // ชิปด้านบน
  const chipItems = useMemo(() => {
    const chips = (enabledBankDocs || []).map(b => ({
      key: b.id,
      label: b.name || b.id,
      icon: BANK_ICONS?.[b.icon_key] ?? BANK_ICONS?.[b.id] ?? null,
      type: 'bank',
    }));
    return [
      ...chips,
      { key: 'ALL', label: 'ALL', text: 'ALL', type: 'all' },
      { key: 'ADD', label: '+', type: 'add' },
    ];
  }, [enabledBankDocs]);

  const filteredAccounts = useMemo(() => {
    if (!selectedKey || selectedKey === 'ALL' || selectedKey === 'ADD') return accounts;
    return accounts.filter(a => (a.id || a.bankId) === selectedKey);
  }, [accounts, selectedKey]);

  const toggleBank = async (item) => {
    const uid = getAuth().currentUser?.uid;
    if (!uid) return;

    const db = getFirestore();
    const bankKey = (item?.id || item?.bankId || '').trim();
    const next = !Boolean(item?.is_active);
    const ref = doc(db, 'users', uid, 'accounts', bankKey);

    try {
      await updateDoc(ref, { is_active: next, updated_at: serverTimestamp() });
    } catch {
      try {
        await setDoc(
          ref,
          {
            bankId: bankKey,
            name: item?.name || bankKey,
            icon_key: item?.icon_key || bankKey,
            order_index: typeof item?.order_index === 'number' ? item.order_index : 999,
            is_active: next,
            created_at: serverTimestamp(),
            updated_at: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (e2) {
        console.log('[toggleBank:set] error:', e2?.code, e2?.message, e2);
        Alert.alert('อัปเดตไม่สำเร็จ', `${e2?.code ?? ''} ${e2?.message ?? ''}`.trim() || 'กรุณาลองใหม่อีกครั้ง');
      }
    }
  };

  const onSave = async () => {
    try {
      setSaving(true);
      if (navigation.canGoBack()) navigation.goBack();
      else navigation.navigate(HOME_ROUTE);
    } finally {
      setSaving(false);
    }
  };

  const renderItem = ({ item }) => {
    const isSelected = !!item.is_active;
    const iconSource =
      BANK_ICONS[item.icon_key] ?? BANK_ICONS[item.bankId] ?? BANK_ICONS[item.id];

    return (
      <TouchableOpacity style={styles.bankRow} onPress={() => toggleBank(item)}>
        <View style={styles.rowLeft}>
          {iconSource ? (
            <Image source={iconSource} style={styles.bankLogo} />
          ) : (
            <View style={[styles.bankLogo, { backgroundColor: colors.inputBg }]} />
          )}
          <Text style={styles.bankName}>{item.name || item.bankId || item.id}</Text>
        </View>
        {isSelected ? (
          <View style={styles.checkBox}>
            <Text style={styles.checkMark}>✓</Text>
          </View>
        ) : (
          <Text style={styles.plusIcon}>＋</Text>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.calendarButton} onPress={() => console.log('Calendar pressed')}>
        <Image source={require('../../assets/icons/Calendar.png')} style={styles.calendarIcon} />
      </TouchableOpacity>

      <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
        <Image source={ReturnIcon} style={styles.backIcon} />
      </TouchableOpacity>

      <ScrollView
        horizontal
        style={styles.bankScroll}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 24, paddingVertical: 12 }}
      >
        <View style={styles.row}>
          {chipItems.map((item, idx) => {
            const isSelected =
              item.type === 'all' ? selectedKey === 'ALL' :
              item.type === 'add' ? selectedKey === 'ADD' :
              selectedKey === item.key;

            const isAll = item.type === 'all';
            const isAdd = item.type === 'add';

            return (
              <TouchableOpacity
                key={item.key}
                style={[
                  styles.baseButton,
                  isAdd && styles.addButton, // เหลืองตลอด
                  isSelected && !isAdd && (isAll ? styles.selectedAllButton : styles.selectedButton),
                  { marginRight: idx === chipItems.length - 1 ? 0 : 24 },
                ]}
                onPress={() => {
                  if (item.type === 'all') {
                    setSelectedKey('ALL');
                    if (navigation.canGoBack()) navigation.goBack();
                  } else if (item.type === 'add') {
                    setSelectedKey('ADD');
                  } else {
                    setSelectedKey(item.key);
                  }
                }}
                activeOpacity={0.8}
              >
                {isAdd ? (
                  <View style={[styles.iconWrapper, styles.addIconWrapper]}>
                    <Image source={require('../../assets/icons/iconplus.png')} style={styles.iconImage} />
                  </View>
                ) : item.icon ? (
                  <View style={[
                    styles.iconWrapper,
                    isSelected && (isAll ? styles.selectedAllIconWrapper : styles.selectedIconWrapper)
                  ]}>
                    <Image source={item.icon} style={styles.iconImage} />
                  </View>
                ) : (
                  <Text
                    style={[
                      styles.textIcon,
                      isSelected && (isAll ? { color: '#333333' } : { color: '#FFFFFF' })
                    ]}
                  >
                    {item.text ?? item.label}
                  </Text>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      <View style={styles.whitebox}>
        <Text style={styles.title}>
          {selectedKey && selectedKey !== 'ALL' && selectedKey !== 'ADD'
            ? `เลือกรายการจากธนาคาร: ${String(selectedKey).toUpperCase()}`
            : 'เลือกรายการจากธนาคาร...'}
        </Text>

        <FlatList
          data={filteredAccounts}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            !loading ? <Text style={{ textAlign: 'center', color: colors.textDim }}>ไม่มีข้อมูล</Text> : null
          }
        />

        <TouchableOpacity style={styles.saveButton} onPress={onSave} disabled={saving}>
          <Text style={styles.saveText}>{saving ? 'กำลังบันทึก...' : 'บันทึก'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

/* ---------- styles จากธีม ---------- */
function makeStyles(colors, isDark) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.page,
      borderTopLeftRadius: 40,
      borderTopRightRadius: 40,
      padding: 24,
    },
    title: { fontSize: 16, fontWeight: '500', color: colors.textDim, textAlign: 'center', marginBottom: 16, marginTop: 20 },
    listContent: { paddingBottom: 100 },
    bankRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.divider },
    rowLeft: { flexDirection: 'row', alignItems: 'center' },
    bankName: { fontSize: 16, color: colors.text },
    plusIcon: { fontSize: 24, color: colors.textDim },

    whitebox: {
      position: 'absolute', top: 220, left: 0, right: 0, bottom: 0,
      backgroundColor: colors.card, borderTopLeftRadius: 50, borderTopRightRadius: 50,
      padding: 30, zIndex: 1, shadowColor: colors.shadow,
      shadowOpacity: isDark ? 0.25 : 0.05, shadowOffset: { width: 0, height: -3 }, shadowRadius: 5, elevation: 2,
    },

    bankScroll: { position: 'absolute', top: 100, left: 24, right: 24, elevation: 2 },
    backButton: { position: 'absolute', top: 60, left: 20, padding: 8 },

    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start' },

    baseButton: {
      width: 60, height: 60, borderRadius: 20, backgroundColor: colors.inputBg,
      justifyContent: 'center', alignItems: 'center',
      shadowColor: colors.shadow, shadowOpacity: 0.15, shadowOffset: { width: 0, height: 4 }, shadowRadius: 6, elevation: 6, marginRight: 24
    },

    // ธนาคารทั่วไป (ตอนเลือก)
    selectedButton: { backgroundColor: colors.brand },
    selectedIconWrapper: { backgroundColor: colors.brand },

    // ALL (ตอนเลือก) = เหลืองคงที่
    selectedAllButton: { backgroundColor: '#FFFF00' },
    selectedAllIconWrapper: { backgroundColor: '#FFFF00' },

    // ปุ่ม + = เหลืองตลอด
    addButton: { backgroundColor: '#FFFF00' },
    addIconWrapper: { backgroundColor: '#FFFF00' },

    iconWrapper: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.inputBg, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
    iconImage: { width: 45, height: 45, borderRadius: 23, resizeMode: 'cover' },
    textIcon: { fontSize: 18, fontWeight: 'bold', color: colors.text },

    calendarButton: { position: 'absolute', top: 70, right: 35, zIndex: 10 },
    calendarIcon: { width: 30, height: 30, resizeMode: 'contain' },
    backIcon: { width: 35, height: 35, resizeMode: 'contain' },

    bankLogo: { width: 56, height: 56, borderRadius: 14, resizeMode: 'cover', marginRight: 12 },

    // กล่องติ๊กถูก
    checkBox: {
      width: 34, height: 34, borderRadius: 10,
      backgroundColor: '#F2D9EE',
      justifyContent: 'center', alignItems: 'center',
    },
    checkMark: { color: '#fff', fontWeight: '700', fontSize: 20, lineHeight: 20 },

    saveButton: {
      position: 'absolute',
      left: 80, right: 80, bottom: 30, height: 48, borderRadius: 14, backgroundColor: colors.brand,
      justifyContent: 'center', alignItems: 'center', elevation: 4
    },
    saveText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  });
}
