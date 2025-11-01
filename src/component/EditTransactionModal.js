// src/component/EditTransactionModal.js
import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image,
  Platform,
  ActivityIndicator
} from 'react-native';

// ไอคอนรายรับ/รายจ่าย (ใช้ไฟล์เดียวกับที่หน้าอื่นใช้)
const IncomeIcon  = require('../../assets/icons/Income.png');
const ExpenseIcon = require('../../assets/icons/Expenses.png');

export default function EditTransactionModal({
  visible,
  item,                    
  onClose,
  onDelete,
  onEdit,
  getBankLabel = (id) => id,
  formatMoney = (n) => String(n),
  deleting = false,
}) {
  if (!visible) return null;

  const isIncome  = item?.type === 'income';
  const amt       = Math.abs(Number(item?.amount || 0));
  const bankName  = item?.bankId ? getBankLabel(item.bankId) : '';

  return (
    <View style={styles.overlay}>
      <View style={styles.card}>
        {/* Header */}
        <View style={styles.headerRow}>
          {/* ปิด */}
          <TouchableOpacity
            style={styles.circleBtn}
            onPress={onClose}
            activeOpacity={0.9}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.circleBtnText}>×</Text>
          </TouchableOpacity>

          <View style={{ flex: 1 }} />

          {/* ลบ */}
          <TouchableOpacity
            style={styles.circleBtn}
            onPress={() => onDelete?.(item?.id)}
            activeOpacity={0.9}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            disabled={deleting}
          >
              <Image source={require('../../assets/icons/bin.png')} style={styles.headerIcon} />
          </TouchableOpacity>

          {/* แก้ไข (ให้หน้าพ่อ navigate ไป AddList) */}
          <TouchableOpacity
            style={[styles.circleBtn, { marginLeft: 8 }]}
            onPress={() => onEdit?.(item)}
            activeOpacity={0.9}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Image source={require('../../assets/icons/iconsax-pen-add.png')} style={styles.headerIcon} />
          </TouchableOpacity>
        </View>

        {/* เนื้อหาหลัก */}
          <View style={styles.darkPanel}>
            <View style={styles.panelRow}>
              {/* ซ้าย: ไอคอน + ชื่อธนาคารใต้ไอคอน */}
              <View style={styles.leftCol}>
                <View style={styles.iconCard}>
                  <Image
                    source={isIncome ? IncomeIcon : ExpenseIcon}
                    style={styles.typeIcon}
                  />
                </View>
                <Text style={styles.bankBelow} numberOfLines={1}>
                  {bankName || '—'}
                </Text>
              </View>
              <View style={styles.rightCol}>
              <View style={styles.titleRow}>
                <Text style={styles.typeTitle}>
                  {isIncome ? 'รายรับ' : 'รายจ่าย'}
                </Text>
                <Text
                  style={[styles.amountText,{ color: isIncome ? '#43A047' : '#E53935' },]}
                  numberOfLines={1}
                >
                  {isIncome ? '+ ' : '- '}
                  {formatMoney(amt)} บาท
                </Text>
              </View>
            </View>
            </View>
          </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    inset: 0,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
  },
  card: {
    width: '70%',          // ⬅️ ปรับขนาดกล่องได้ที่นี่ (กว้าง)
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10 },
      android: { elevation: 8 },
    }),
    minHeight: 190,        // ⬅️ สูงขั้นต่ำ
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  circleBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleBtnText: {
    fontSize: 18,
    lineHeight: 18,
    color: '#333',
    fontWeight: '600',
  },
  headerIcon: { 
    width: 20, 
    height: 20, 
    tintColor: '#333', 
    resizeMode: 'contain' 
  },

  // ===== Styles: วางแทนของเดิมที่เกี่ยวข้อง =====
  darkPanel: {
    backgroundColor: '#3A5255',
    borderRadius: 14,
    padding: 14,
    minHeight: 125,
  },

  panelRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  leftCol: {
    width: 64,
    alignItems: 'center',
    marginTop: 10,
  },

  iconCard: {
    width: 40,
    height: 40,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
      android: { elevation: 4 },
    }),
  },

  typeIcon: {
    width: 28,
    height: 28,
    resizeMode: 'contain',
  },  
  bankBelow: {
    color: '#E6EEF0',
    fontSize: 12,
    textAlign: 'center',
    width: '100%',
    right: 5,
    marginTop: 10,
  },
  rightCol: { 
    flex: 1,
    marginTop: 20,
  },
  titleRow: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 4,
  },

  panelContent: {
    flex: 1,
  },

  typeTitle: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
    right: 60,
  },

  amountText: {
    fontWeight: '800',
    fontSize: 14,
    textAlign: 'right',
    maxWidth: '55%',
    marginTop: 12,
    marginRight: 60,
  },
  noteInPanel: {
    color: '#D0D8DC',
    fontSize: 12,
  },

});
