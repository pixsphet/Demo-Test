// src/component/TransactionSection.js
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Image, ScrollView, TouchableOpacity } from 'react-native';
import DownArrow from '../../assets/icons/down_arrow.png';
import { CATEGORY_BY_ID } from '../constants/categories';

const IncomeIcon = require('../../assets/icons/Income.png');
const ExpenseIcon = require('../../assets/icons/Expenses.png');

// ---- ค่า placeholder สำหรับ bankId ที่ไม่ควรแสดง ----
const PLACEHOLDER_BANK_IDS = new Set([
  '', 'default', 'DEFAULT', 'default_account', 'manual', 'MANUAL',
  'none', 'NONE', 'unknown', 'UNKNOWN', 'all', 'ALL'
]);
const normalizeBankId = (x) => {
  const v = (x ?? '').toString().trim();
  if (!v || PLACEHOLDER_BANK_IDS.has(v)) return null;
  return v;
};

// ✅ ใช้ไอคอนหมวด ถ้ามี; ถ้าไม่มีค่อย fallback เป็นรายรับ/รายจ่าย
const getItemIcon = (src) => {
  const categoryId = src?.category_id ?? src?.raw?.category_id;
  const type = src?.type ?? src?.raw?.type;
  const cat = categoryId ? CATEGORY_BY_ID[categoryId] : null;
  return cat?.icon || (type === 'income' ? IncomeIcon : ExpenseIcon);
};

export default function TransactionSection({
  items = [],
  loading = false,
  getBankLabel = (id) => id,
  formatMoney = (n) => n,
  onItemPress,
}) {
  const groups = useMemo(() => {
    const map = new Map();

    for (const t of items) {
      const amtRaw = Number(t.amount) || 0;
      const isIncome = t.type ? t.type === 'income' : amtRaw > 0;
      const amt = Math.abs(amtRaw);

      const dateKey =
        t.txnDate ||
        tsToYMDLocal(t.txnAt) ||
        tsToYMDLocal(t.created_at) ||
        tsToYMDLocal(t.updated_at) ||
        'unknown';

      if (!map.has(dateKey)) {
        map.set(dateKey, { date: dateKey, income: 0, expense: 0, items: [] });
      }
      const g = map.get(dateKey);

      // 👇 ดึง bankId จากหลายที่ + normalize ทิ้งค่า placeholder
      const rawBankId = t?.bankId ?? t?.source?.bankId ?? t?.accountId ?? null;
      const bankId = normalizeBankId(rawBankId);

      g.items.push({
        id: t.id,
        raw: t,
        // ✅ ชื่อ: ใช้ชื่อหมวดก่อน > title > คำว่า รายรับ/รายจ่าย
        title: t.category_name || t.title || (isIncome ? 'รายรับ' : 'รายจ่าย'),
        amount: isIncome ? amt : -amt,
        note: t.note || '',
        bankId,
      });

      if (isIncome) g.income += amt;
      else g.expense += amt;
    }

    // เรียงวันที่ใหม่สุดก่อน
    return Array.from(map.values()).sort((a, b) => {
      if (a.date === 'unknown' && b.date !== 'unknown') return 1;
      if (b.date === 'unknown' && a.date !== 'unknown') return -1;
      return a.date < b.date ? 1 : -1;
    });
  }, [items]);

  const [expandedMap, setExpandedMap] = useState({});
  useEffect(() => {
    setExpandedMap((prev) => {
      const next = { ...prev };
      for (let i = 0; i < groups.length; i++) if (!(i in next)) next[i] = true;
      Object.keys(next).forEach((k) => { if (Number(k) >= groups.length) delete next[k]; });
      const same = Object.keys(prev).length === Object.keys(next).length &&
                   Object.keys(next).every((k) => prev[k] === next[k]);
      return same ? prev : next;
    });
  }, [groups.length]);

  const toggleExpand = (idx) => setExpandedMap((p) => ({ ...p, [idx]: !p[idx] }));

  if (loading) return <Text style={{ textAlign: 'center', color: '#888' }}>กำลังโหลด...</Text>;
  if (!groups.length) return <Text style={{ textAlign: 'center', color: '#888' }}>ยังไม่มีรายการ</Text>;

  return (
    <View style={styles.container}>
      <ScrollView style={styles.scrollContainer}>
        {groups.map((day, index) => (
          <View key={day.date} style={styles.card}>
            <TouchableOpacity style={styles.header} onPress={() => toggleExpand(index)} activeOpacity={0.8}>
              <View style={styles.headerLeft}>
                <Image
                  source={DownArrow}
                  style={[styles.arrowIcon, !expandedMap[index] && { transform: [{ rotate: '-90deg' }] }]}
                />
                <Text style={styles.dateText}>{formatDateDisplayTH(day.date)}</Text>
              </View>
            </TouchableOpacity>

            {expandedMap[index] && (
              <View style={styles.detailBox}>
                {day.items.length === 0 ? (
                  <Text style={styles.noItem}>ไม่มีรายการ</Text>
                ) : (
                  day.items.map((item, i) => {
                    const bankLabel = item.bankId ? String(getBankLabel(item.bankId) ?? '').trim() : '';
                    return (
                      <TouchableOpacity
                        key={item.id ?? `${day.date}-${i}`}
                        style={styles.item}
                        activeOpacity={0.85}
                        onPress={() => onItemPress?.(item.raw ?? item)}
                      >
                        {/* ✅ ไอคอนหมวด (fallback เป็นรายรับ/รายจ่ายถ้าไม่เจอ) */}
                        <Image source={getItemIcon(item.raw ?? item)} style={styles.itemIcon} />

                        <View style={styles.itemContent}>
                          <Text style={styles.itemTitle}>{item.title}</Text>
                          <Text style={styles.itemNote}>Note : {item.note || ''}</Text>
                        </View>

                        <View style={styles.rightCol}>
                          <Text style={[styles.amount, { color: item.amount >= 0 ? '#43A047' : '#E53935' }]}>
                            {item.amount >= 0 ? `+${formatMoney(item.amount)}` : `-${formatMoney(Math.abs(item.amount))}`}
                          </Text>
                          {!!bankLabel && <Text style={styles.textBank}>{bankLabel}</Text>}
                        </View>
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>
            )}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

/* ---------- Date helpers (Local Time) ---------- */
const pad2 = (n) => String(n).padStart(2, '0');
const toYMDLocal = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const tsToYMDLocal = (ts) => {
  if (!ts) return undefined;
  const d = ts?.toDate ? ts.toDate() : new Date(ts);
  if (Number.isNaN(d?.getTime?.())) return undefined;
  return toYMDLocal(d);
};
const parseYMDLocal = (s) => {
  if (!s || typeof s !== 'string') return undefined;
  const [y, m, d] = s.split('-').map((x) => parseInt(x, 10));
  if (!y || !m || !d) return undefined;
  return new Date(y, m - 1, d);
};
const formatDateDisplayTH = (dateStr) => {
  if (!dateStr || dateStr === 'unknown') return dateStr || 'unknown';
  const local = parseYMDLocal(dateStr) || new Date(dateStr);
  if (Number.isNaN(local.getTime())) return dateStr;
  const TH_WK = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
  return `${TH_WK[local.getDay()]}, ${pad2(local.getDate())}/${pad2(local.getMonth() + 1)}`;
};

/* ---------- Styles ---------- */
const styles = StyleSheet.create({
  container: { paddingHorizontal: 16 },
  scrollContainer: { maxHeight: 500, paddingBottom: 20 },
  card: { backgroundColor: '#F9F9F9', borderRadius: 16, marginBottom: 16, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 6, elevation: 4 },
  header: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#EFEFEF', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 12 },
  headerLeft: { flexDirection: 'row', alignItems: 'center' },
  arrowIcon: { width: 16, height: 16, tintColor: '#444', marginRight: 8 },
  dateText: { fontWeight: 'bold', fontSize: 14, color: '#444' },
  detailBox: { padding: 12 },
  noItem: { textAlign: 'center', color: '#999', fontStyle: 'italic' },
  item: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  itemIcon: { width: 42, height: 42, resizeMode: 'contain', marginRight: 10 },
  itemContent: { flex: 1 },
  itemTitle: { fontWeight: 'bold', fontSize: 14, marginBottom: 2 },
  itemNote: { fontSize: 12, color: '#777' },
  rightCol: { alignItems: 'flex-end', justifyContent: 'center', marginLeft: 8, minWidth: 90 },
  amount: { fontWeight: 'bold', fontSize: 14 },
  textBank: { fontSize: 12, color: '#555', marginTop: 4, textAlign: 'right' },
});
