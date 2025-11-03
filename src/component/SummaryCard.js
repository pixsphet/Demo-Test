import { View, Text, StyleSheet, Image, TouchableOpacity, Platform } from 'react-native';
import Vector from '../../assets/icons/Vector.png';

const fmt = (n) => Number(n || 0).toLocaleString('th-TH', { maximumFractionDigits: 0 });

export default function SummaryCard({ balance = 0, income = 0, expense = 0, lastText = '' }) {
  return (
    <View style={styles.card}>
      {/* ✅ ด้านบน: ยอดรวมรายจ่าย (ตรงกลาง) */}
      <View style={styles.topSection}>
        <Text style={styles.expenseLabel}>รายจ่าย</Text>
        <Text style={styles.expenseAmount}>{fmt(expense)} บาท</Text>
      </View>

      {/* ✅ ด้านล่าง: รายรับ (ซ้าย) + ยอดรวม (ขวา) */}
      <View style={styles.bottomRow}>
        {/* ซ้าย: รายรับ */}
        <View style={styles.box}>
          <Text style={styles.label}>รายรับ</Text>
          <Text style={styles.incomeAmount}>{fmt(income)} บาท</Text>
        </View>

        {/* ขวา: ยอดรวมหักลบ */}
        <View style={styles.box}>
          <Text style={styles.label}>ยอดรวม</Text>
          <Text style={[styles.balanceAmount, { color: balance >= 0 ? '#2ECC71' : '#E74C3C' }]}>
            {fmt(balance)} บาท
          </Text>
        </View>
      </View>

      {/* ✅ ล่างสุด: Last text */}
      {lastText && (
        <View style={styles.rowCenter}>
          <TouchableOpacity>
            <Image source={Vector} style={styles.icon} />
          </TouchableOpacity>
          <Text style={styles.title2}>{lastText}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#F2D9EE', 
    marginHorizontal: 20,
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 20,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 5,
    elevation: 3,
  },

  // ✅ ด้านบน: ยอดรวมรายจ่าย
  topSection: {
    alignItems: 'center',
    marginBottom: 10,
    borderBottomColor: '#E8D7E5',
  },
  expenseLabel: {
    fontSize: 12,
    color: '#888',
    marginBottom: 2,
    fontWeight: '500',
    fontFamily: Platform.OS === 'ios' ? 'Avenir Next' : 'sans-serif-medium',
    letterSpacing: 0.5,
  },
  expenseAmount: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#E74C3C',
    fontFamily: Platform.OS === 'ios' ? 'Avenir Next' : 'sans-serif-medium',
    letterSpacing: 0.5,
  },

  // ✅ ด้านล่าง: รายรับ + ยอดรวม
  bottomRow: {
    flexDirection: 'row',
    gap: 5,
    marginBottom: 10,
  },
  box: {
    flex: 1,
    backgroundColor: '#FFF9FC',
    borderRadius: 12,
    padding: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F0E6EB',
  },
  label: {
    fontSize: 12,
    color: '#888',
    marginBottom: 2,
    fontFamily: Platform.OS === 'ios' ? 'Avenir Next' : 'sans-serif',
    letterSpacing: 0.3,
  },
  incomeAmount: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#27AE60',
    fontFamily: Platform.OS === 'ios' ? 'Avenir Next' : 'sans-serif-medium',
    letterSpacing: 0.5,
  },
  balanceAmount: {
    fontSize: 18,
    fontWeight: 'bold',
    fontFamily: Platform.OS === 'ios' ? 'Avenir Next' : 'sans-serif-medium',
    letterSpacing: 0.5,
  },

  // ✅ ล่างสุด: Last text
  rowCenter: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'center', 
    gap: 6 
  },
  title2: { 
    color: '#737373',
    fontSize: 12,
    fontFamily: Platform.OS === 'ios' ? 'Avenir Next' : 'sans-serif',
    letterSpacing: 0.2,
  },
  icon: { 
    width: 14, 
    height: 14, 
    resizeMode: 'contain' 
  },

  // เก่า (unused)
  balanceText: {
    fontSize: 30, 
    fontWeight: 'bold', 
    color: '#3A2C39', 
    textAlign: 'center', 
    marginBottom: 6,
  },
  rowSp: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    paddingHorizontal: 6, 
    marginBottom: 8 
  },
  small: { 
    fontSize: 13 
  },
});