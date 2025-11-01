// src/screens/ChartScreen.js (modular v23 - fixed account filtering)
import { useEffect, useMemo, useState } from 'react';
import {
  Dimensions,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Image,
} from 'react-native';
import { PieChart } from 'react-native-chart-kit';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getAuth } from '@react-native-firebase/auth';
import {
  getFirestore, collection, doc, getDocs, query, where, orderBy, limit, setDoc
} from '@react-native-firebase/firestore';

import { useTheme } from '../theme/ThemeProvider';
import { BANK_ICONS } from '../constants/banks';
import BottomNavigation from '../component/BottomNavigation';

const { width } = Dimensions.get('window');
const db = getFirestore();

/* ---------- Helper function: Initialize Categories ---------- */
const EXPENSE_CATEGORIES = [
  { id: 'food', name: 'อาหาร/เครื่องดื่ม', type: 'expense', color: '#f87171' },
  { id: 'beauty', name: 'เสริมสวย', type: 'expense', color: '#fb923c' },
  { id: 'transport', name: 'เดินทาง', type: 'expense', color: '#fbbf24' },
  { id: 'health', name: 'สุขภาพ', type: 'expense', color: '#a3e635' },
  { id: 'shopping', name: 'ช้อปปิ้ง', type: 'expense', color: '#34d399' },
  { id: 'housing', name: 'ที่อยู่อาศัย', type: 'expense', color: '#22d3ee' },
  { id: 'internet', name: 'โทรศัพท์/อินเตอร์เน็ต', type: 'expense', color: '#60a5fa' },
];

const INCOME_CATEGORIES = [
  { id: 'salary', name: 'เงินเดือน', type: 'income', color: '#33FF57' },
  { id: 'side', name: 'รายได้เสริม', type: 'income', color: '#76FF03' },
  { id: 'bonus', name: 'เงินปันผล', type: 'income', color: '#00E676' },
  { id: 'gift', name: 'ของขวัญ', type: 'income', color: '#00C853' },
];

async function initializeCategories(uid) {
  if (!uid) return;
  try {
    // ตรวจสอบว่ามี categories แล้วหรือไม่
    const existingSnap = await getDocs(collection(db, 'users', uid, 'categories'));
    const hasRealCategories = existingSnap.docs.some(d => d.id !== '__placeholder' && !d.id.startsWith('_'));
    
    if (hasRealCategories) {
      console.log('✅ Categories already exist');
      return;
    }

    console.log('⏳ Creating categories...');
    
    // สร้าง expense categories
    for (const cat of EXPENSE_CATEGORIES) {
      await setDoc(doc(db, 'users', uid, 'categories', cat.id), {
        id: cat.id,
        name: cat.name,
        type: cat.type,
        color: cat.color,
        createdAt: new Date(),
      });
      console.log(`✅ Created: ${cat.name}`);
    }

    // สร้าง income categories
    for (const cat of INCOME_CATEGORIES) {
      await setDoc(doc(db, 'users', uid, 'categories', cat.id), {
        id: cat.id,
        name: cat.name,
        type: cat.type,
        color: cat.color,
        createdAt: new Date(),
      });
      console.log(`✅ Created: ${cat.name}`);
    }

    console.log('✅ Categories created successfully!');
  } catch (error) {
    console.warn('⚠️ Initialize categories error:', error);
  }
}

/* ---------- helpers เวลา ---------- */
const startOfToday = () => { const d = new Date(); d.setHours(0,0,0,0); return d; };
const getWeekRange = (base = new Date()) => {
  const d = new Date(base); d.setHours(0,0,0,0);
  const day = (d.getDay() + 6) % 7; // Mon start
  const start = new Date(d); start.setDate(d.getDate() - day);
  const end = new Date(start); end.setDate(start.getDate() + 6); end.setHours(23,59,59,999);
  return { start, end };
};
const getMonthRange = (base = new Date()) => {
  const start = new Date(base.getFullYear(), base.getMonth(), 1, 0,0,0,0);
  const end   = new Date(base.getFullYear(), base.getMonth()+1, 0, 23,59,59,999);
  return { start, end };
};
const tsToDate = (tsLike) => (tsLike?.toDate ? tsLike.toDate() : new Date(tsLike));

/* ---------- หา icon จากบัญชี ---------- */
const NAME_TO_ID = { 'กสิกรไทย':'kbank','ไทยพาณิชย์':'scb','กรุงไทย':'ktb','กรุงเทพ':'bbl','กรุงศรีอยุธยา':'bay','ออมสิน':'gsb','ทหารไทยธนชาต':'ttb','ยูโอบี':'uob','อาคารสงเคราะห์':'ghb','ทิสโก้':'tisco' };
const norm = (s) => String(s||'').toLowerCase().replace(/\s+/g,'');
const bankIconFor = (acc) => {
  const candidates = [acc?.icon_key, acc?.bankId, acc?.id, NAME_TO_ID[acc?.name], NAME_TO_ID[acc?.bankName], acc?.name, acc?.bankName].filter(Boolean);
  for (const k of candidates) {
    if (BANK_ICONS[k]) return BANK_ICONS[k];
    const n = norm(k); if (BANK_ICONS[n]) return BANK_ICONS[n];
  }
  for (const k of candidates.map(norm)) {
    if (k.includes('kasikorn') || k==='kbank') return BANK_ICONS.kbank ?? null;
    if (k.includes('siam')     || k==='scb')   return BANK_ICONS.scb   ?? null;
    if (k.includes('krungthai')|| k==='ktb')   return BANK_ICONS.ktb   ?? null;
    if (k.includes('bangkokbank')||k==='bbl')  return BANK_ICONS.bbl   ?? null;
    if (k.includes('krungsri') || k.includes('ayudhya') || k==='bay') return BANK_ICONS.bay ?? null;
    if (k==='ttb'||k==='tmb')   return BANK_ICONS.ttb ?? null;
    if (k.includes('uob'))      return BANK_ICONS.uob ?? null;
    if (k.includes('gsb'))      return BANK_ICONS.gsb ?? null;
    if (k.includes('ghb'))      return BANK_ICONS.ghb ?? null;
    if (k.includes('tisco'))    return BANK_ICONS.tisco ?? null;
  }
  return null;
};

/* ---------- ปุ่มเลือกบัญชี ---------- */
const CategoryIcon = ({ isSelected, onPress, label, iconSource, isDark }) => {
  const bgColor = iconSource ? (isDark ? '#111827' : '#F2D9EE') : (isDark ? '#1f2937' : '#4B5563');
  return (
    <TouchableOpacity
      style={[
        styles.iconButton,
        { backgroundColor: bgColor, borderColor: isDark ? '#374151' : '#F2D9EE' },
        isSelected && { borderWidth: 3, borderColor: '#ec4899' },
      ]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      {iconSource ? <Image source={iconSource} style={styles.iconImage} /> :
        label ? <Text style={[styles.iconText, { color: isDark ? '#E5E7EB' : '#fff' }]}>{label}</Text> : null}
    </TouchableOpacity>
  );
};

/* ---------- dropdown ---------- */
const TimeframeDropdown = ({ timeframe, setTimeframe, isVisible, toggleDropdown, C }) => {
  const options = [
    { id: 'week',  label: 'ภาพรวมประจำสัปดาห์' },
    { id: 'month', label: 'ภาพรวมประจำเดือน' },
  ];
  const currentLabel = options.find((opt) => opt.id === timeframe)?.label || 'ภาพรวมประจำเดือน';
  return (
    <View style={{ zIndex: 10, marginBottom: 8 }}>
      <TouchableOpacity
        style={[
          styles.dropdownButton,
          { backgroundColor: C.chipBg, borderColor: C.chipBorder },
        ]}
        onPress={toggleDropdown}
      >
        <Text style={[styles.dropdownText, { color: C.chipText }]}>{currentLabel}</Text>
        <Text style={[styles.dropdownArrow, { color: C.chipText }]}>{isVisible ? '▲' : '▼'}</Text>
      </TouchableOpacity>

      {isVisible && (
        <View
          style={[
            styles.dropdownMenu,
            { backgroundColor: C.dropdownBg, borderColor: C.dropdownBorder },
          ]}
        >
          {options.map((opt) => (
            <TouchableOpacity
              key={opt.id}
              style={[styles.dropdownItem, { borderBottomColor: C.border }]}
              onPress={() => { setTimeframe(opt.id); toggleDropdown(); }}
            >
              <Text style={[styles.dropdownItemText, { color: C.text }]}>{opt.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
};

/* ---------- กราฟแท่ง ---------- */
const GroupedBarChart = ({ data, C }) => {
  if (!data || data.labels.length === 0) return <Text style={[styles.noDataText, { color: C.subtext }]}>ไม่มีข้อมูล</Text>;

  const rawMax = Math.max(...data.incomeData, ...data.expenseData);
  const maxValue = Math.max(1, rawMax);
  const chartHeight = 200;
  const barWidth = 15;
  const groupWidth = barWidth * 2 + 10;
  const chartWidth = width - 64;
  const availableWidth = chartWidth - 60;
  const spacing = Math.max((availableWidth - groupWidth * data.labels.length) / (data.labels.length + 1), 15);

  return (
    <View style={styles.customChartContainer}>
      <View style={styles.yAxisContainer}>
        <Text style={[styles.yAxisLabel, { color: C.subtext }]}>฿{maxValue}</Text>
        <Text style={[styles.yAxisLabel, { color: C.subtext }]}>฿{Math.round(maxValue/2)}</Text>
        <Text style={[styles.yAxisLabel, { color: C.subtext }]}>฿0</Text>
      </View>

      <View style={styles.chartArea}>
        <View style={styles.gridLinesContainer}>
          <View style={[styles.gridLine, { backgroundColor: C.grid }]} />
          <View style={[styles.gridLine, { backgroundColor: C.grid }]} />
          <View style={[styles.gridLine, { backgroundColor: C.grid }]} />
        </View>

        <View style={styles.barsContainer}>
          {data.labels.map((_, i) => {
            const incomeHeight  = (data.incomeData[i]  / maxValue) * chartHeight || 0;
            const expenseHeight = (data.expenseData[i] / maxValue) * chartHeight || 0;
            return (
              <View key={i} style={[styles.barGroup, { marginLeft: spacing }]}>
                <View style={styles.barWrapper}>
                  <View style={[styles.bar, { backgroundColor: C.positive, height: incomeHeight || 2 }]} />
                </View>
                <View style={styles.barWrapper}>
                  <View style={[styles.bar, { backgroundColor: C.negative, height: expenseHeight || 2 }]} />
                </View>
              </View>
            );
          })}
        </View>

        <View style={styles.xAxisContainer}>
          {data.labels.map((label, i) => (
            <View key={i} style={[styles.xAxisLabelWrapper, { marginLeft: spacing }]}>
              <Text style={[styles.xAxisLabel, { color: C.subtext }]}>{label}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
};

/* ---------- พาเล็ต fallback ---------- */
const PALETTE = ['#f87171','#fb923c','#fbbf24','#a3e635','#34d399','#22d3ee','#60a5fa','#a78bfa','#f472b6','#94a3b8'];

const ChartScreen = () => {
  const { isDark = false, colors, toggleTheme } = (useTheme?.() || {});

  // 🎨 กำหนดสีจากธีม (มี fallback)
  const C = useMemo(() => ({
    bg:       colors?.bg       ?? (isDark ? '#0b0f14' : '#ffffff'),
    card:     colors?.card     ?? (isDark ? '#111827' : '#F9F9F9'),
    header:   colors?.header   ?? (isDark ? '#8a1e49' : '#FF7BAC'),
    text:     colors?.text     ?? (isDark ? '#E5E7EB' : '#374151'),
    subtext:  colors?.subtext  ?? (isDark ? '#9CA3AF' : '#6B7280'),
    border:   colors?.border   ?? (isDark ? '#334155' : '#e5e7eb'),
    chipBg:   colors?.chipBg   ?? (isDark ? '#0f172a' : '#D9F9FF'),
    chipBorder:colors?.chipBorder ?? (isDark ? '#1f2937' : '#ADD8E6'),
    chipText: colors?.chipText ?? (isDark ? '#E5E7EB' : '#374151'),
    dropdownBg: colors?.dropdownBg ?? (isDark ? '#111827' : '#fff'),
    dropdownBorder: colors?.dropdownBorder ?? (isDark ? '#374151' : '#ccc'),
    positive: colors?.positive ?? '#33FF57',
    negative: colors?.negative ?? '#ec4899',
    grid:     colors?.grid     ?? (isDark ? '#1f2937' : '#e5e7eb'),
    pieLegend: colors?.pieLegend ?? (isDark ? '#E5E7EB' : '#374151'),
  }), [isDark, colors]);

  const [uid, setUid] = useState(null);
  const [accountsActive, setAccountsActive] = useState([]);
  const [selectedAccount, setSelectedAccount] = useState('all');
  const [timeframe, setTimeframe] = useState('week');
  const [isDropdownVisible, setIsDropdownVisible] = useState(false);
  const [transactions, setTransactions] = useState([]);
  const [categoriesMap, setCategoriesMap] = useState({});
  const [accountsMap, setAccountsMap] = useState({});

  useEffect(() => {
    const unsub = getAuth().onAuthStateChanged((u) => {
      console.log('👤 User:', u?.uid);
      setUid(u?.uid ?? null);
    });
    return unsub;
  }, []);

  // ✅ ดึงข้อมูลบัญชี
  useEffect(() => {
    if (!uid) return;
    getDocs(collection(db, 'users', uid, 'accounts'))
      .then((snap) => {
        const arr = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const actives = arr.filter((a) => a.is_active);
        actives.sort((a,b) => (a.order_index ?? 0) - (b.order_index ?? 0));
        setAccountsActive(actives);
        console.log('🏦 Accounts loaded:', arr.length, 'total,', actives.length, 'active');
        console.log('🏦 Accounts:', actives);

        // สร้าง map สำหรับ lookup
        const map = {};
        arr.forEach((acc) => {
          const accountId = acc.id ?? acc.bankId ?? acc.icon_key;
          const bankId = acc.bankId ?? acc.id;
          map[accountId] = acc;
          if (bankId) map[bankId] = acc;
        });
        setAccountsMap(map);

        if (selectedAccount !== 'all') {
          const ok = actives.some((a) => (a.id ?? a.bankId ?? a.icon_key) === selectedAccount);
          if (!ok) setSelectedAccount('all');
        }
      })
      .catch(console.warn);
  }, [uid]);

  // ✅ ดึงข้อมูล categories
  useEffect(() => {
    if (!uid) return;
    
    // ✅ สร้าง categories ถ้าไม่มี
    initializeCategories(uid);
    
    // ดึง categories
    getDocs(collection(db, 'users', uid, 'categories'))
      .then((snap) => {
        const map = {}; let idx = 0;
        snap.forEach((docSnap) => {
          const c = docSnap.data(); const id = docSnap.id;
          // ข้ามสิ่งที่เป็น placeholder
          if (id === '__placeholder' || id.startsWith('_')) return;
          
          map[id] = { 
            id, 
            name: c.name ?? id, 
            type: c.type ?? 'expense', 
            color: c.color || PALETTE[idx++ % PALETTE.length] 
          };
        });
        console.log('📂 Categories loaded:', Object.keys(map).length, 'items');
        console.log('📂 Categories:', map);
        setCategoriesMap(map);
      }).catch(console.warn);
  }, [uid]);

  // ✅ ดึงข้อมูล transactions
  useEffect(() => {
    if (!uid) return;
    
    console.log('📊 Loading transactions for uid:', uid);
    
    const now = startOfToday();
    const { start, end } = timeframe === 'week' ? getWeekRange(now) : getMonthRange(now);
    
    // ✅ ดึงทั้งหมด แล้ว filter ด้วย txnDate ในโค้ด
    const q = query(
      collection(db, 'users', uid, 'transaction_records'),
      orderBy('createdAt','desc'),
      limit(500) // ดึงสูงสุด 500
    );
    
    getDocs(q)
      .then((snap) => {
        console.log('📊 Raw snapshot docs:', snap.size);
        const arr = snap.docs.map((d) => {
          const x = d.data();
          
          // ✅ สร้าง txnDate จาก txnDate field (format: "2025-10-25")
          let txnDate = new Date();
          if (x.txnDate) {
            // Parse "2025-10-25" → Date object
            const dateParts = String(x.txnDate).split('-');
            const year = parseInt(dateParts[0]);
            const month = parseInt(dateParts[1]) - 1; // JavaScript month เริ่มจาก 0
            const day = parseInt(dateParts[2]);
            
            const timeParts = String(x.txnTime || '00:00').split(':');
            const hour = parseInt(timeParts[0]) || 0;
            const minute = parseInt(timeParts[1]) || 0;
            
            txnDate = new Date(year, month, day, hour, minute);
            console.log('📅 txnDate parsed:', x.txnDate, '→', txnDate);
          } else {
            txnDate = tsToDate(x.createdAt ?? x.created_at ?? new Date());
          }
          
          return {
            id: d.id,
            amount: Number(x.amount)||0,
            type: x.type ?? 'expense',
            categoryId: x.category_id ?? x.categoryId ?? null,
            accountId:  x.account_id ?? x.accountId ?? null,
            bankId:     x.bankId ?? null,
            txnDate,
          };
        });
        
        // ✅ Filter ด้วย txnDate ตามช่วง timeframe
        const filtered = arr.filter(t => {
          return t.txnDate >= start && t.txnDate <= end;
        });
        
        // ✅ Debug: แสดงรายละเอียด income/expense
        let totalIncome = 0, totalExpense = 0;
        filtered.forEach(t => {
          if (t.type === 'income') totalIncome += t.amount;
          else totalExpense += Math.abs(t.amount);
        });
        
        console.log('📊 Transactions loaded:', arr.length, 'items');
        console.log('📊 Filtered by timeframe:', filtered.length, 'items');
        console.log('💰 Total Income:', totalIncome);
        console.log('💸 Total Expense:', totalExpense);
        console.log('📊 First transaction:', filtered[0]);
        
        // แสดง breakdown by type
        const incomeList = filtered.filter(t => t.type === 'income');
        const expenseList = filtered.filter(t => t.type === 'expense');
        console.log(`📥 Income count: ${incomeList.length}, 📤 Expense count: ${expenseList.length}`);
        
        setTransactions(filtered);
      })
      .catch((err) => {
        console.error('❌ Load transactions error:', err.code, err.message);
        setTransactions([]);
      });
  }, [uid, timeframe]);

  // ✅ สร้าง account icons พร้อม bankId
  const accountIcons = useMemo(() => ([
    { id: 'all', name: 'ALL', isSystem: true, icon: null },
    ...accountsActive.map((acc) => ({
      id: acc.id ?? acc.bankId ?? acc.icon_key,
      bankId: acc.bankId ?? acc.id,
      name: acc.name ?? acc.bankName ?? '',
      isSystem: false,
      icon: bankIconFor(acc),
    })),
  ]), [accountsActive]);

  // ✅ Filter transactions ตามบัญชีที่เลือก
  const transactionsByAccount = useMemo(() => {
    console.log('🔍 Filtering transactions... selectedAccount:', selectedAccount);
    console.log('🔍 All transactions:', transactions.length, 'items');
    
    if (selectedAccount === 'all') {
      console.log('✅ Showing ALL transactions');
      return transactions;
    }
    
    // เลือก account ที่ match กับ selectedAccount
    const selectedAcc = accountsActive.find(a => (a.id ?? a.bankId ?? a.icon_key) === selectedAccount);
    console.log('🏦 Selected account:', selectedAcc);
    
    if (!selectedAcc) return transactions;

    const accountId = selectedAcc.id;
    const bankId = selectedAcc.bankId ?? selectedAcc.id;

    console.log('🔗 Filtering by accountId:', accountId, 'or bankId:', bankId);

    // Filter transactions ที่ match accountId หรือ bankId
    const filtered = transactions.filter((t) => {
      return (t.accountId === accountId || t.accountId === bankId || 
              t.bankId === bankId || t.bankId === accountId ||
              accountsMap[t.accountId]?.id === accountId || 
              accountsMap[t.bankId]?.id === accountId);
    });
    
    console.log('📊 Filtered transactions:', filtered.length, 'items');
    console.log('📊 First filtered transaction:', filtered[0]);
    return filtered;
  }, [transactions, selectedAccount, accountsActive, accountsMap]);

  // ✅ สร้างข้อมูล bar chart (ใช้ type field)
  const barChartData = useMemo(() => {
    console.log('📈 Building bar chart... transactions:', transactionsByAccount.length);
    
    if (!transactionsByAccount.length) {
      console.log('⚠️ No transactions to chart');
      return { labels: [], incomeData: [], expenseData: [] };
    }

    const today = startOfToday();
    if (timeframe === 'week') {
      const { start, end } = getWeekRange(today);
      const labels = [], incomeData = [], expenseData = [];
      for (let d = new Date(start); d <= end; d.setDate(d.getDate()+1)) {
        const label = `${d.getDate()}/${d.getMonth()+1}`;
        labels.push(label);
        let inc = 0, exp = 0;
        transactionsByAccount.forEach((t) => {
          if (t.txnDate.toDateString() !== d.toDateString()) return;
          
          // ✅ ใช้ t.type แทน categoriesMap
          if (t.type === 'income') {
            inc += t.amount;
          } else {
            exp += Math.abs(t.amount);
          }
        });
        incomeData.push(inc); 
        expenseData.push(exp);
      }
      console.log('📊 Bar chart data:', { labels, incomeData, expenseData });
      return { labels, incomeData, expenseData };
    }

    const weeks = ['สัปดาห์ 1', 'สัปดาห์ 2', 'สัปดาห์ 3', 'สัปดาห์ 4'];
    const incomeData = [0,0,0,0], expenseData = [0,0,0,0];
    transactionsByAccount.forEach((t) => {
      const day = t.txnDate.getDate(); 
      const idx = Math.min(3, Math.floor((day-1)/7));
      
      // ✅ ใช้ t.type แทน categoriesMap
      if (t.type === 'income') {
        incomeData[idx] += t.amount;
      } else {
        expenseData[idx] += Math.abs(t.amount);
      }
    });
    console.log('📊 Month bar chart data:', { labels: weeks, incomeData, expenseData });
    return { labels: weeks, incomeData, expenseData };
  }, [transactionsByAccount, timeframe]);

  // ✅ สร้างข้อมูล pie chart (เฉพาะรายจ่าย breakdown by categoryId)
  const expenseByCategory = useMemo(() => {
    console.log('🥧 Building pie chart... transactions:', transactionsByAccount.length);
    
    const summary = {};
    
    transactionsByAccount.forEach((t) => {
      // ✅ ใช้ t.type แทน categoriesMap
      if (t.type !== 'expense') return; // เอาแค่ expense
      
      const expenseAmount = Math.abs(t.amount);
      
      // Group by categoryId
      const catId = t.categoryId || '__uncategorized';
      summary[catId] = (summary[catId] || 0) + expenseAmount;
    });
    
    // สร้าง result array
    const result = [];
    
    Object.entries(summary).forEach(([catId, amount], i) => {
      // ดึงชื่อ category จาก categoriesMap
      let name = catId;
      let color = PALETTE[i % PALETTE.length];
      
      if (catId !== '__uncategorized' && categoriesMap[catId]) {
        name = categoriesMap[catId].name;
        color = categoriesMap[catId].color;
      } else if (catId === '__uncategorized') {
        name = 'อื่น ๆ';
        color = '#94a3b8';
      }
      
      if (amount > 0) {
        result.push({
          name,
          amount: Math.round(amount),
          color,
          legendFontColor: C.pieLegend,
          legendFontSize: 12,
        });
      }
    });
    
    console.log('🥧 Pie chart data (expense only):', result);
    return result;
  }, [transactionsByAccount, categoriesMap, C.pieLegend]);

  // ✅ หาข้อมูลบัญชีที่เลือก
  const currentAccount =
    selectedAccount === 'all'
      ? { bankName: 'ทุกบัญชี' }
      : (accountsActive.find((a) => (a.id ?? a.bankId ?? a.icon_key) === selectedAccount) || { bankName: '' });

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: C.bg }]} edges={['top']}>
      <View style={[styles.pinkHeader, { backgroundColor: C.header }]} />

      {/* ปุ่มสลับธีม */}
      {typeof toggleTheme === 'function' && (
        <TouchableOpacity
          onPress={toggleTheme}
          style={{ position: 'absolute', top: 12, right: 16, zIndex: 20, padding: 8 }}
        >
          <Text style={{ fontSize: 18 }}>{isDark ? '🌙' : '☀️'}</Text>
        </TouchableOpacity>
      )}

      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        <View style={{ marginTop: 16 }}>
          <TimeframeDropdown
            timeframe={timeframe}
            setTimeframe={setTimeframe}
            isVisible={isDropdownVisible}
            toggleDropdown={() => setIsDropdownVisible((prev) => !prev)}
            C={C}
          />

          <View style={styles.iconBar}>
            {accountIcons.map((acc) => (
              <CategoryIcon
                key={acc.id}
                isSelected={selectedAccount === acc.id}
                onPress={() => setSelectedAccount(acc.id)}
                label={acc.isSystem ? acc.name : ''}
                iconSource={!acc.isSystem ? acc.icon : null}
                isDark={isDark}
              />
            ))}
          </View>
        </View>

        <View style={styles.contentArea}>
          <Text style={[styles.accountNameTitle, { color: C.text }]}>{currentAccount.bankName}</Text>
          <Text style={[styles.summaryTimeframeText, { color: C.subtext }]}>
            (สรุปประจำ{timeframe === 'month' ? 'เดือน' : 'สัปดาห์'})
          </Text>

          <GroupedBarChart data={barChartData} C={{ ...C, positive: C.positive, negative: C.negative }} />

          <View style={styles.legendContainer}>
            <View style={styles.legendItem}>
              <View style={[styles.legendColor, { backgroundColor: C.positive }]} />
              <Text style={[styles.legendText, { color: C.text }]}>รายรับ</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendColor, { backgroundColor: C.negative }]} />
              <Text style={[styles.legendText, { color: C.text }]}>รายจ่าย</Text>
            </View>
          </View>

          {expenseByCategory.length > 0 ? (
            <>
              <Text style={[styles.chartSectionTitle, { color: C.text }]}>รายจ่ายตามหมวดหมู่</Text>
              <PieChart
                data={expenseByCategory}
                width={width - 32}
                height={220}
                accessor="amount"
                backgroundColor="transparent"
                paddingLeft="15"
                chartConfig={{ color: (opacity = 1) => `rgba(0,0,0,${opacity})` }}
                absolute
              />
            </>
          ) : (
            <Text style={[styles.noDataText, { color: C.subtext }]}>ไม่มีรายการรายจ่าย</Text>
          )}
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      <BottomNavigation />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollView: { flex: 1, paddingHorizontal: 16, marginTop: 130 },
  pinkHeader: {
    height: 150, width: '100%', position: 'absolute', top: 0, left: 0, zIndex: 0,
    borderBottomLeftRadius: 25, borderBottomRightRadius: 25, justifyContent: 'flex-start', paddingTop: 50, paddingLeft: 20,
  },

  dropdownButton: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    paddingVertical: 8, paddingHorizontal: 16, marginBottom: 16,
    borderRadius: 20, borderWidth: 1,
    alignSelf: 'center',
    ...Platform.select({ ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 3 }, android: { elevation: 3 } }),
  },
  dropdownText: { fontSize: 16, fontWeight: '500', marginRight: 5 },
  dropdownArrow: { fontSize: 12 },

  dropdownMenu: {
    position: 'absolute', top: 40, left: width / 2 - 100 - 16, width: 200,
    borderRadius: 8, borderWidth: 1,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 3, elevation: 5,
  },
  dropdownItem: { padding: 10, borderBottomWidth: 1 },
  dropdownItemText: { fontSize: 16 },

  iconBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', paddingBottom: 16, paddingHorizontal: 0, marginTop: 16 },
  iconButton: {
    width: 50, height: 50, borderRadius: 25, marginHorizontal: 5,
    justifyContent: 'center', alignItems: 'center', overflow: 'hidden',
    borderWidth: 2,
  },
  iconText: { fontWeight: 'bold', fontSize: 10, textAlign: 'center' },
  iconImage: { width: 40, height: 40, resizeMode: 'contain', borderRadius: 25 },

  contentArea: { minHeight: 300, marginTop: 10 },
  accountNameTitle: { fontSize: 18, fontWeight: '700', textAlign: 'center', marginTop: 8 },
  summaryTimeframeText: { fontSize: 14, textAlign: 'center', marginBottom: 16 },

  noDataText: { textAlign: 'center', marginTop: 20 },

  customChartContainer: { flexDirection: 'row', marginVertical: 20, paddingHorizontal: 10 },
  yAxisContainer: { width: 40, height: 200, justifyContent: 'space-between', alignItems: 'flex-end', paddingRight: 8 },
  yAxisLabel: { fontSize: 10 },

  chartArea: { flex: 1, height: 220 },
  gridLinesContainer: { position: 'absolute', width: '100%', height: 200, justifyContent: 'space-between' },
  gridLine: { height: 1 },

  barsContainer: { flexDirection: 'row', height: 200, alignItems: 'flex-end' },
  barGroup: { flexDirection: 'row', alignItems: 'flex-end' },
  barWrapper: { width: 15, alignItems: 'center' },
  bar: { width: 15, borderTopLeftRadius: 3, borderTopRightRadius: 3, minHeight: 2 },

  xAxisContainer: { flexDirection: 'row', marginTop: 8 },
  xAxisLabelWrapper: { width: 34, alignItems: 'center' },
  xAxisLabel: { fontSize: 10, textAlign: 'center' },

  legendContainer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 10, marginBottom: 20 },
  legendItem: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 12 },
  legendColor: { width: 16, height: 16, borderRadius: 3, marginRight: 6 },
  legendText: { fontSize: 14, fontWeight: '500' },
  chartSectionTitle: { fontSize: 16, fontWeight: '600', textAlign: 'center', marginTop: 24, marginBottom: 12 },
});

export default ChartScreen;