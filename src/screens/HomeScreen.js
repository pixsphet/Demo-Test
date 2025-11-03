// src/screens/HomeScreen.js
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Image, TouchableOpacity, ScrollView,
  Platform, ActivityIndicator, useWindowDimensions, Alert, AppState,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getAuth, onAuthStateChanged } from '@react-native-firebase/auth';
import { getFirestore, collection, doc, query, where ,orderBy, onSnapshot,getDocs, deleteDoc, updateDoc,serverTimestamp } from '@react-native-firebase/firestore';

import BottomNavigation from '../component/BottomNavigation';
import SummaryCard from '../component/SummaryCard';
import TransactionSection from '../component/TransactionSection';
import EditTransactionModal from '../component/EditTransactionModal';

import { BANK_ICONS } from '../constants/banks.js';
import { ensureUserAccounts } from '../services/accounts.js';
import PenIcon from '../../assets/icons/pen.png';
import { useTheme } from '../theme/ThemeProvider';
import { autoIngestOnLaunch } from '../services/ocr/autoIngestOnLaunch';

const HEADER_RATIO = 0.34;

export default function HomeScreen({ navigation }) {
  const getTxnBankId = (t) => t?.source?.bankId || t?.bankId || null;
  const [uid, setUid] = useState(null);
  const [lastAppOpenAt, setLastAppOpenAt] = useState(null);
  const [lastLoginAt, setLastLoginAt] = useState(null);
  // ⬇️ ใช้ object เสมอ (ให้ตรงกับ CalendarScreen)
  const [dateFilter, setDateFilter] = useState({ type: 'preset', key: 'all' });
  const appStateRef = useRef(AppState.currentState);

  // Modal edit
  const [editing, setEditing] = useState(null);
  const [editVisible, setEditVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Banks
  const [enabledBanks, setEnabledBanks] = useState([]);
  const [enabledBankDocs, setEnabledBankDocs] = useState([]);
  const [selectedKey, setSelectedKey] = useState(null);

  // Transactions
  const [txns, setTxns] = useState([]);
  const [loadingTx, setLoadingTx] = useState(true);

  // Responsive
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { textStyles } = useTheme();
  const headerVisualH = Math.round(width * HEADER_RATIO);
  const headerTotalH = headerVisualH + insets.top;

  // measure BottomNavigation height
  const [navH, setNavH] = useState(0);
  const FAB_Y_ADJ = 60;
  const fabBottom = insets.bottom + navH + 16 + FAB_Y_ADJ;
  const contentPadB = insets.bottom + navH + 120;

  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors, isDark, textStyles), [colors, isDark, textStyles]);

  const db = getFirestore();
  const fbAuth = getAuth();

  // ---- Auth guard + bootstrap ----
  useEffect(() => {
    const unsub = onAuthStateChanged(fbAuth, async (user) => {
      if (!user) {
        setUid(null);
        // ⬇️ เปลี่ยนให้ไป EmailAuthScreen แทน PhoneScreen
        navigation.reset({ index: 0, routes: [{ name: 'EmailAuthScreen' }] });
        return;
      }
      setUid(user.uid);
      try { await ensureUserAccounts(user.uid); } catch (e) { console.warn('ensureUserAccounts:', e); }
      let last = null;
      const meta = user?.metadata;
      if (meta?.lastSignInTime) {
        const d = new Date(meta.lastSignInTime);
        if (!isNaN(d.getTime())) last = d;
      }
      setLastLoginAt(last || new Date());

      try {
        await updateDoc(doc(getFirestore(), 'users', user.uid), {
          last_login_at: serverTimestamp(),
        });
      } catch (e) {
        console.log('update last_login_at failed:', e?.message);
      }

      // ⛔️ ลบการตั้งค่าเก่าที่เขียนทับ dateFilter เป็น string ('week'/'month') เพื่อไม่ให้พัง
      // ถ้าต้องมีจริงในอนาคตควร map เป็น object {type:'preset', key:'thisMonth' ...}
      // try {
      //   const userDocSnap = await getDocs(collection(db, 'users'));
      //   const userDoc = userDocSnap.docs.find(d => d.id === user.uid);
      //   if (userDoc?.exists()) {
      //     const pref = userDoc.data()?.date_filter_preference;
      //     // map เป็น payload ที่ถูกต้องที่นี่ ถ้าต้องใช้
      //   }
      // } catch (e) {
      //   console.warn('HomeScreen load date_filter_preference error:', e.message);
      // }
     });
    return unsub;
  }, [navigation, fbAuth]);

  // ---- อ่าน accounts ที่เปิดใช้งาน ----
  useEffect(() => {
    if (!uid) {
      setEnabledBankDocs([]);
      setEnabledBanks([]);
      return;
    }
    const ref = query(
      collection(db, 'users', uid, 'accounts'),
      where('is_active', '==', true)
    );

    const unsub = onSnapshot(
      ref,
      async (snap) => {
        let rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        rows.sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));

        setEnabledBankDocs(rows);
        setEnabledBanks(rows.map(b => b.id));

        if (rows.length === 0) {
          const all = await getDocs(collection(db, 'users', uid, 'accounts'));
          console.log('[Home] all accounts:',
            all.docs.map(d => ({ id: d.id, is_active: d.data()?.is_active, order_index: d.data()?.order_index }))
          );
        }
      },
      (err) => {
        console.log('[Home] listen accounts error:', err?.code, err?.message || err);
        setEnabledBankDocs([]);
        setEnabledBanks([]);
        Alert.alert('อ่านบัญชีไม่สำเร็จ', err?.message || String(err));
      }
    );
    return unsub;
  }, [uid, db]);

  useEffect(() => {
    if (selectedKey && !enabledBanks.includes(selectedKey)) setSelectedKey(null);
  }, [enabledBanks, selectedKey]);

  // map bankId -> doc (ชื่อสำหรับโชว์)
  const userBankMap = useMemo(
    () => Object.fromEntries(enabledBankDocs.map((b) => [b.id, b])),
    [enabledBankDocs]
  );
  const getBankLabel = (id) => userBankMap[id]?.name ?? id?.toUpperCase?.() ?? String(id || '');

  // ---- chips ของปุ่มบัญชี ----
  const chipItems = useMemo(() => {
    const chips = (enabledBankDocs || []).map((b) => ({
      key: b.id,
      label: b.name || b.id,
      icon: BANK_ICONS?.[b.icon_key] ?? BANK_ICONS?.[b.id] ?? null,
      type: 'bank',
    }));
    return [
      ...chips,
      { key: 'ALL', label: 'ALL', text: 'ALL', type: 'all' },
      { key: 'ADD', label: '+', icon: require('../../assets/icons/iconplus.png'), type: 'add' },
    ];
  }, [enabledBankDocs]);

  const handleChipPress = (item) => {
    if (item.type === 'add') {
      setSelectedKey('ADD');
      navigation.navigate('SelectBankScreen', { highlightAdd: true });
      return;
    }
    if (item.type === 'all') {
      setSelectedKey(null);
      return;
    }
    setSelectedKey(item.key);
  };

  // ---- subscribe รายการธุรกรรม ----
  useEffect(() => {
    if (!uid) {
      setTxns([]);
      setLoadingTx(false);
      return;
    }
    setLoadingTx(true);

    const qRef = query(
      collection(db, 'users', uid, 'transaction_records'),
      orderBy('createdAt', 'desc')
    );

    const unsub = onSnapshot(
      qRef,
      (snap) => {
        const rows = (snap?.docs ?? []).map((d) => ({ id: d.id, ...d.data() }));
        setTxns(rows);
        setLoadingTx(false);
      },
      (err) => {
        console.log('[txns] onSnapshot error:', err?.code, err?.message || err);
        setLoadingTx(false);
        Alert.alert('โหลดรายการไม่สำเร็จ', err?.message || String(err));
      }
    );
    return unsub;
  }, [uid, db]);

  // track app active time
  useEffect(() => {
    setLastAppOpenAt(new Date());
    const sub = AppState.addEventListener('change', (next) => {
      const prev = appStateRef.current;
      if ((prev === 'inactive' || prev === 'background') && next === 'active') {
        setLastAppOpenAt(new Date());
      }
      appStateRef.current = next;
    });
    return () => sub?.remove();
  }, []);

  // ---------- Auto import + ingest เมื่อเปิดแอป ----------
  useEffect(() => {
    if (!uid) return;
    const timer = setTimeout(async () => {
      try {
        console.log('[Home] Running autoIngestOnLaunch...');
        const res = await autoIngestOnLaunch(); // รวม ping + auto-import + ingest
        console.log('[Home] autoIngestOnLaunch =', res);
      } catch (e) {
        console.error('[Home] Auto ingest error:', e?.message || String(e));
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [uid]);

  // ---------- วันที่ของรายการ ----------
  const getDateFromTxn = (t) => {
    // ถ้ามี txnDate (YYYY-MM-DD) ให้ถือเป็นหลัก (แปลงแบบ local กัน timezone เพี้ยน)
    if (t?.txnDate && typeof t.txnDate === 'string') {
      const parts = t.txnDate.split('-').map(Number);
      if (parts.length === 3) {
        const [y,m,d] = parts;
        return new Date(y, (m-1), d, 0, 0, 0, 0);
      }
      // fallback เดิม
      return new Date(`${t.txnDate}T00:00:00`);
    }
    const ts = t?.txnAt || t?.createdAt || t?.datetime;
    if (ts?.toDate) return ts.toDate();
    if (ts instanceof Date) return ts;
    return ts ? new Date(ts) : new Date();
  };

  const formatDateFromTxn = (t) => {
    const d = getDateFromTxn(t);
    return d.toLocaleDateString('th-TH', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
    });
  };

  // ---------- helper แปลง period → {start,end} ----------
  function toStartOfDay(d) { const x = new Date(d); x.setHours(0,0,0,0); return x; }
  function toEndOfDay(d)   { const x = new Date(d); x.setHours(23,59,59,999); return x; }

  function normalizePeriodToRange(period) {
    if (!period) return null;

    // กันเคสเก่า: ถ้าเผลอเป็น string
    if (typeof period === 'string') {
      if (period === 'all') return null;
      const [y, m] = period.split('-').map(Number);
      if (!y || !m) return null;
      const start = new Date(y, m - 1, 1, 0, 0, 0, 0);
      const end   = new Date(y, m, 0, 23, 59, 59, 999);
      return { start, end };
    }

    // object จาก CalendarScreen
    if (period?.type === 'preset' || period?.type === 'range') {
      if (period.key === 'all') return null;
      const s = period.start ? new Date(period.start) : null;
      const e = period.end   ? new Date(period.end)   : null;
      if (!s || !e) return null;
      return { start: toStartOfDay(s), end: toEndOfDay(e) };
    }
    return null;
  }

  // ---------- คำนวณรายการที่แสดง ----------
  const displayItems = useMemo(() => {
    // 1) กรองตามช่วงเวลาถ้ามีการเลือก
    const rng = normalizePeriodToRange(dateFilter);
    const byPeriod = rng
      ? txns.filter((t) => {
          const d = getDateFromTxn(t);
          return d >= rng.start && d <= rng.end;
        })
      : txns;

    // 2) กรองตามที่มาของรายการ
    const validBankIds = new Set(['kbank', 'scb', 'ktb', 'bbl', 'bay', 'gsb', 'ttb', 'ghb']); // ธนาคารที่มีในระบบ

    if (!selectedKey || selectedKey === 'ADD') {
      // กรณีเลือก ALL: แสดงทั้งรายการจากธนาคารและรายการที่ผู้ใช้กรอกเอง
      return byPeriod.filter(t => {
        const bankId = getTxnBankId(t);
        // กรณีไม่มี bankId หรือ bankId เป็น manual = รายการที่ผู้ใช้กรอกเอง
        if (!bankId || bankId.toLowerCase() === 'manual') return true;
        // กรณีมี bankId = ต้องเป็นธนาคารที่มีในระบบ
        return validBankIds.has(bankId.toLowerCase());
      });
    } else {
      // กรณีเลือกธนาคารใดธนาคารหนึ่ง: แสดงเฉพาะรายการของธนาคารนั้น
      return byPeriod.filter((t) => getTxnBankId(t) === selectedKey);
    }
  }, [txns, dateFilter, selectedKey]);

  const [sumIncome, sumExpense] = useMemo(() => {
    let income = 0, expense = 0;
    for (const t of displayItems) {
      const amt = Number(t?.amount || 0);
      if (amt > 0) income += amt;
      else expense -= amt;
    }
    return [income, expense];
  }, [displayItems]);

  const net = sumIncome - sumExpense;

  // ✅ lastLoginText - เวลาล็อกอินครั้งล่าสุด
  const lastLoginText = useMemo(() => {
    if (!lastLoginAt) return '-';
    const t = lastLoginAt;
    const timeStr = t.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
    return `จดบันทึกล่าสุดเมื่อ ${timeStr} น.`;
  }, [lastLoginAt]);

  // ✅ lastAppOpenAtText - เวลาเปิดแอปครั้งล่าสุด
  const lastAppOpenAtText = useMemo(() => {
    if (!lastAppOpenAt) return '-';
    const t = lastAppOpenAt;
    const timeStr = t.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
    return `จดบันทึกล่าสุดเมื่อ ${timeStr} น.`;
  }, [lastAppOpenAt]);

  // ✅ displayLastText - ใช้ lastAppOpenAtText แต่ถ้าไม่มี ให้ fallback เป็น lastLoginText
  const displayLastText = useMemo(() => {
    if (lastAppOpenAtText && lastAppOpenAtText !== '-') {
      return lastAppOpenAtText;
    }
    return lastLoginText;
  }, [lastAppOpenAtText, lastLoginText]);

  const pickBankId = (row) => {
    const v = row?.bankId ?? row?.source?.bankId ?? row?.accountId ?? null;
    if (!v) return null;
    const bad = new Set([
      'default', 'DEFAULT', 'default_account', 'manual', 'MANUAL',
      'none', 'NONE', 'unknown', 'UNKNOWN', 'all', 'ALL'
    ]);
    return bad.has(String(v)) ? null : v;
  };

  const handleItemPress = (rowIn) => {
    const row = rowIn?.raw || rowIn;
    const amt = Number(row?.amount || 0);
    const isIncome = row?.type ? row.type === 'income' : amt > 0;
    setEditing({
      id: row?.id,
      type: isIncome ? 'income' : 'expense',
      amount: Math.abs(amt),
      note: row?.note || '',
      bankId: pickBankId(row),
      source: row?.source || null,
      attachment: row?.attachment || row?.image || null,
      txnTime: row?.txnTime || '',
      senderName: row?.senderName || '',
      receiverName: row?.receiverName || '',
      txnDate: row?.txnDate || '',
      ocrRecordId: row?.ocrRecordId || null,
    });
    setEditVisible(true);
  };

  const handleEditFromModal = (row) => {
    const bankId =
      row?.source?.bankId ??
      row?.bankId ?? null;

    // ✅ ดึงเวลาธุรกรรมเดิม (รองรับ Firestore Timestamp, Date, หรือ string)
    const ts = row?.txnAt ?? row?.datetime ?? row?.createdAt ?? null;
    const originalDate =
        ts?.toDate ? ts.toDate()
      : ts instanceof Date ? ts
      : ts ? new Date(ts)
      : null;

    const attachmentUrl =
      row?.attachment?.downloadUrl ??
      row?.image?.downloadUrl ??
      row?.source?.image?.downloadUrl ?? null;

    const attachmentStoragePath =
      row?.attachment?.storagePath ??
      row?.image?.storagePath ??
      row?.source?.image?.storagePath ?? null;

    setEditVisible(false);

    navigation.navigate('AddListScreen', {
      prefill: {
        txnId: row?.id,
        mode: row?.type || 'expense',
        amount: Math.abs(Number(row?.amount || 0)).toString(),
        note: row?.note || '',
        bankId,
        ocrRecordId: row?.ocrRecordId || null,
        attachmentUrl,
        attachmentStoragePath,
        category_id: row?.category_id ?? null,
        category_name: row?.category_name ?? '',
        txnAt: originalDate,
        txnDate: row?.txnDate ?? undefined,
        txnTime: row?.txnTime || '',
        senderName: row?.senderName || '',
        receiverName: row?.receiverName || '',
      },
    });
  };

  const handleDelete = (idOrItem) => {
    const id = typeof idOrItem === 'string' ? idOrItem : idOrItem?.id;
    if (!id) {
      Alert.alert('ลบไม่ได้', 'ไม่พบรหัสรายการ (id)');
      return;
    }
    Alert.alert('ลบรายการ?', 'คุณต้องการลบรายการนี้หรือไม่', [
      { text: 'ยกเลิก', style: 'cancel', onPress: () => setDeleting(false) },
      {
        text: 'ลบ',
        style: 'destructive',
        onPress: async () => {
          setEditVisible(false);
          await deleteNow(id);
        },
      },
    ]);
  };

  const deleteNow = async (id) => {
    try {
      if (!uid || !id) return;
      setDeleting(true);
      setTxns(prev => prev.filter(t => t.id !== id));
      await deleteDoc(doc(db, 'users', uid, 'transaction_records', id));
      setEditVisible(false);
      setEditing(null);
    } catch (e) {
      Alert.alert('ลบรายการไม่สำเร็จ', e?.message || 'กรุณาลองใหม่');
    } finally {
      setDeleting(false);
    }
  };

  useEffect(() => { if (!editVisible) setDeleting(false); }, [editVisible]);

  const handleEdit = (row) => {
    setEditing(row);
    setEditVisible(true);
  };

  const handleOpenDetail = (row) => {
    const bankId =
      row?.source?.bankId ??
      row?.bankId ?? null;

    const ocrRecordId =
      row?.source?.recordId ??
      row?.ocrRecordId ?? null;

    const attachmentUrl =
      row?.attachment?.downloadUrl ??
      row?.image?.downloadUrl ??
      row?.source?.image?.downloadUrl ??
      row?.imageUrl ?? null;

    const attachmentStoragePath =
      row?.attachment?.storagePath ??
      row?.image?.storagePath ??
      row?.source?.image?.storagePath ?? null;

    setEditVisible(false);
    navigation.navigate('AddListScreen', {
      prefill: {
        txnId: row?.id,
        mode: row?.type || 'expense',
        amount: Math.abs(Number(row?.amount || 0)).toString(),
        note: row?.note || '',
        bankId,
        ocrRecordId,
        attachmentUrl,
        attachmentStoragePath,

        // ส่งหมวดไปด้วยเพื่อให้หน้า Add เลือกหมวดเดิมให้
        category_id: row?.category_id ?? null,
        category_name: row?.category_name ?? '',

        // ส่งวันที่ไว้กันเพี้ยน
        txnDate: row?.txnDate ?? undefined,
      },
    });
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { height: headerTotalH, paddingTop: insets.top + 12 }]}>
        <View style={styles.titleRow}>
          <Text style={styles.title}>เลือกบัญชีที่ต้องการเพิ่ม</Text>
          <TouchableOpacity
            style={styles.calendarButton}
            onPress={() =>
              navigation.navigate('CalendarScreen', {
                onSelect: (picked) => setDateFilter(picked),
              })
            }
          >
            <Image source={require('../../assets/icons/Calendar.png')} style={styles.calendarIcon} />
          </TouchableOpacity>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsContainer}>
          <View style={styles.chipsRow}>
            {chipItems.map((item, idx) => {
              const isSelected =
                item.type === 'all'
                  ? selectedKey === null
                  : item.type === 'add'
                    ? selectedKey === 'ADD'
                    : selectedKey === item.key;

              const isAll = item.type === 'all';

              return (
                <TouchableOpacity
                  key={item.key}
                  style={[
                    styles.baseButton,
                    isSelected && (isAll ? styles.selectedAllButton : styles.selectedButton),
                    { marginRight: idx === chipItems.length - 1 ? 0 : 16 },
                  ]}
                  onPress={() => handleChipPress(item)}
                  activeOpacity={0.8}
                >
                  {item.icon ? (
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
      </View>

      <View style={[styles.whitebox, { paddingBottom: contentPadB, flex: 1 }]}>
        <SummaryCard
          balance={net}
          income={sumIncome}
          expense={sumExpense}
          lastText={displayLastText}
        />

        {loadingTx ? (
          <View style={{ paddingVertical: 20, alignItems: 'center' }}>
            <ActivityIndicator color={colors.textDim} />
            <Text style={{ color: colors.textDim, marginTop: 8 }}>กำลังโหลดรายการ...</Text>
          </View>
        ) : (
          <TransactionSection
            items={displayItems}
            loading={false}
            getBankLabel={getBankLabel}
            formatMoney={(n) => Number(n || 0).toLocaleString('th-TH', { maximumFractionDigits: 0 })}
            onItemPress={handleItemPress}
          />
        )}
      </View>

      <TouchableOpacity
        style={[styles.fab, { bottom: fabBottom }]}
        onPress={() => navigation.navigate('AddListScreen')}
        activeOpacity={0.9}
      >
        <Image source={PenIcon} style={styles.fabIcon} />
      </TouchableOpacity>

      <EditTransactionModal
        visible={editVisible}
        item={editing}
        onClose={() => setEditVisible(false)}
        onDelete={handleDelete}
        onEdit={handleEditFromModal}
        getBankLabel={getBankLabel}
        formatMoney={(n) => Number(n || 0).toLocaleString('th-TH', { maximumFractionDigits: 0 })}
        deleting={deleting}
      />

      <View onLayout={(e) => setNavH(e.nativeEvent.layout.height)}>
        <BottomNavigation />
      </View>
    </View>
  );
}

/* ---------- สไตล์จากธีม ---------- */
function makeStyles(colors, isDark, textStyles) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.page },
    header: { paddingHorizontal: 16, justifyContent: 'flex-start', backgroundColor: colors.page, position: 'relative' },
    titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 0 },
    title: {
      ...textStyles.bodyMedium,
      color: isDark ? colors.text : '#FFFFFF',
      marginTop: 8,
      marginLeft: 40,
      flex: 1,
    },
    calendarButton: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center', borderRadius: 20, zIndex: 10 },
    calendarIcon: { width: 30, height: 30, marginRight: 20, resizeMode: 'contain' },
    chipsContainer: { paddingHorizontal: 20, paddingVertical: 8 },
    chipsRow: { flexDirection: 'row', alignItems: 'center' },
    baseButton: {
      width: 60, height: 60, borderRadius: 20, backgroundColor: colors.inputBg,
      justifyContent: 'center', alignItems: 'center',
      shadowColor: colors.shadow, shadowOpacity: 0.15, shadowOffset: { width: 0, height: 4 }, shadowRadius: 6, elevation: 6,
    },
    selectedButton: { backgroundColor: colors.brand },
    selectedIconWrapper: { backgroundColor: colors.brand },
    selectedAllButton: { backgroundColor: '#FFFF00' },
    selectedAllIconWrapper: { backgroundColor: '#FFFF00' },
    iconWrapper: {
      width: 46, height: 46, borderRadius: 23, backgroundColor: colors.inputBg,
      overflow: 'hidden', justifyContent: 'center', alignItems: 'center',
    },
    iconImage: { width: 45, height: 45, borderRadius: 23, resizeMode: 'cover' },
    textIcon: { ...textStyles.bold, fontSize: textStyles.bold.fontSize, color: colors.text },
    whitebox: {
      backgroundColor: colors.card,
      borderTopLeftRadius: 50, borderTopRightRadius: 50,
      padding: 16, shadowColor: colors.shadow, shadowOpacity: isDark ? 0.25 : 0.05,
      shadowOffset: { width: 0, height: -3 }, shadowRadius: 5, elevation: 2, flex: 1,
    },
    fab: {
      position: 'absolute', right: 30, width: 70, height: 70, borderRadius: 30,
      backgroundColor: '#FFA41B',
      justifyContent: 'center', alignItems: 'center',
      elevation: 12, shadowColor: colors.shadow, shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 4 },
      zIndex: 50,
    },
    fabIcon: { width: 34, height: 34, resizeMode: 'contain' },
  });
}
