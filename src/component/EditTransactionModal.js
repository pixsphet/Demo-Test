// src/component/EditTransactionModal.js
import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image,
  Platform,
} from 'react-native';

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
        {/* ===== Header Row ===== */}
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

          {/* แก้ไข */}
          <TouchableOpacity
            style={[styles.circleBtn, { marginLeft: 8 }]}
            onPress={() => {
              console.log('[EditModal] onEdit called with item:', item);
              onEdit?.(item);
            }}
            activeOpacity={0.9}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Image source={require('../../assets/icons/iconsax-pen-add.png')} style={styles.headerIcon} />
          </TouchableOpacity>
        </View>

        {/* ===== Main Content Panel ===== */}
        <View style={styles.darkPanel}>
          {/* แถว 1: ไอคอน + ชื่อประเภท + จำนวนเงิน */}
          <View style={styles.panelRow}>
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
              <Text style={styles.typeTitle}>
                {isIncome ? 'รายรับ' : 'รายจ่าย'}
              </Text>
              <Text
                style={[
                  styles.amountText,
                  { color: isIncome ? '#43A047' : '#E53935' },
                ]}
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
    width: '70%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10 },
      android: { elevation: 8 },
    }),
    minHeight: 190,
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
    resizeMode: 'contain',
  },

  // ===== Dark Panel Styles =====
  darkPanel: {
    backgroundColor: '#3A5255',
    borderRadius: 14,
    padding: 14,
    minHeight: 125,
  },

  panelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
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
    marginTop: 10,
  },

  rightCol: {
    flex: 1,
    marginTop: 20,
  },

  typeTitle: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
    textAlign: 'center',
  },

  amountText: {
    fontWeight: '800',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
  },

  // ✅ Styles สำหรับแสดง txnTime, senderName, receiverName
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginBottom: 6,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 8,
    alignItems: 'center',
  },
  infoLabel: {
    color: '#D0D8DC',
    fontSize: 12,
    fontWeight: '600',
    minWidth: 50,
  },
  infoValue: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
    textAlign: 'right',
    marginLeft: 8,
  },
});