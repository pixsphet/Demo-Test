import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  Platform,
  ActivityIndicator,
  Modal,
  TextInput,
  Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { getAuth, signOut } from '@react-native-firebase/auth';
import { getFirestore, collection, doc, getDoc, updateDoc, serverTimestamp } from '@react-native-firebase/firestore';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';


const ProfileRow = ({ label, value, onPress, isFirst, isLast }) => {
  const rowStyles = [
    styles.rowBase,
    isFirst && styles.rowFirst,
    isLast && styles.rowLast,
  ];

  return (
    <TouchableOpacity 
      style={rowStyles} 
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={styles.rowContentWrapper}>
        <Text style={styles.rowLabel}>{label}</Text>
        <View style={styles.rowValueContainer}>
          <Icon name="pencil" size={16} color={'#333333'} style={styles.editIcon} />
          <Text style={styles.rowValue}>{value}</Text>
        </View>
      </View>
      
      {!isLast && <View style={styles.rowDivider} />}
    </TouchableOpacity>
  );
};


const EditProfileScreen = () => {
  const navigation = useNavigation();
  const authInstance = getAuth();
  const db = getFirestore();
  
  // State สำหรับข้อมูลผู้ใช้
  const [displayName, setDisplayName] = useState('กำลังโหลด...');
  const [phoneNumber, setPhoneNumber] = useState('กำลังโหลด...');
  const [birthDate, setBirthDate] = useState('กำลังโหลด...');
  const [loading, setLoading] = useState(true);

  // State สำหรับ Modal แก้ไข
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editField, setEditField] = useState(null); // 'name' | 'phone' | 'dob'
  const [editValue, setEditValue] = useState('');
  const [saving, setSaving] = useState(false);

  // ✅ ดึงข้อมูลผู้ใช้จาก Firebase
  useEffect(() => {
    const fetchUserData = async () => {
      try {
        const user = authInstance.currentUser;
        if (!user) {
          console.warn('ไม่พบผู้ใช้ที่ login');
          setLoading(false);
          return;
        }

        const uid = user.uid;

        // ดึงข้อมูลจาก Firestore
        const userDocRef = doc(db, 'users', uid);
        const userDocSnap = await getDoc(userDocRef);

        if (userDocSnap.exists()) {
          const userData = userDocSnap.data();
          
          // ดึงชื่อ
          const name = userData?.display_name || userData?.first_name || 'ไม่มีข้อมูล';
          setDisplayName(name);
          
          // ดึงเบอร์โทร
          const phone = userData?.phone_number || user.phoneNumber || 'ไม่มีข้อมูล';
          setPhoneNumber(phone);
          
          // ดึงวันเกิด (แปลง format)
          let dob = userData?.birth_date || 'ไม่มีข้อมูล';
          if (dob && dob !== 'ไม่มีข้อมูล') {
            // แปลง "2003-06-19" เป็น "19/6/2003"
            const [year, month, day] = dob.split('-');
            dob = `${day}/${month}/${year}`;
          }
          setBirthDate(dob);
        } else {
          setDisplayName('ไม่มีข้อมูล');
          setPhoneNumber('ไม่มีข้อมูล');
          setBirthDate('ไม่มีข้อมูล');
        }

        setLoading(false);
      } catch (error) {
        console.error('ข้อผิดพลาดในการดึงข้อมูล:', error);
        setDisplayName('ข้อผิดพลาด');
        setPhoneNumber('ข้อผิดพลาด');
        setBirthDate('ข้อผิดพลาด');
        setLoading(false);
      }
    };

    fetchUserData();
  }, [authInstance, db]);

  // ✅ เปิด Modal แก้ไข
  const openEditModal = (field, currentValue) => {
    setEditField(field);
    setEditValue(currentValue === 'ไม่มีข้อมูล' ? '' : currentValue);
    setEditModalVisible(true);
  };

  // ✅ บันทึกข้อมูลลง Firestore
  const handleSaveEdit = async () => {
    if (!editValue.trim()) {
      Alert.alert('ข้อผิดพลาด', 'กรุณากรอกข้อมูล');
      return;
    }

    setSaving(true);
    try {
      const user = authInstance.currentUser;
      if (!user) throw new Error('ไม่พบผู้ใช้');

      const uid = user.uid;
      const userDocRef = doc(db, 'users', uid);
      const updateData = {};

      // เตรียมข้อมูลสำหรับ update
      if (editField === 'name') {
        updateData.display_name = editValue;
        updateData.first_name = editValue;
        setDisplayName(editValue);
      } else if (editField === 'phone') {
        updateData.phone_number = editValue;
        setPhoneNumber(editValue);
      } else if (editField === 'dob') {
        // แปลง "19/6/2003" เป็น "2003-06-19" เพื่อเก็บใน Firestore
        const [day, month, year] = editValue.split('/');
        const isoDate = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
        updateData.birth_date = isoDate;
        setBirthDate(editValue);
      }

      updateData.updated_at = serverTimestamp();

      // บันทึก
      await updateDoc(userDocRef, updateData);

      Alert.alert('สำเร็จ', 'บันทึกข้อมูลเรียบร้อย');
      setEditModalVisible(false);
    } catch (error) {
      console.error('ข้อผิดพลาด:', error);
      Alert.alert('ข้อผิดพลาด', error.message || 'ไม่สามารถบันทึกได้');
    } finally {
      setSaving(false);
    }
  };

  // ✅ ออกจากระบบ
  const handleLogout = async () => {
    try {
      const user = authInstance.currentUser;
      
      if (user) {
        await signOut(authInstance);
      }
      
      navigation.reset({
        index: 0,
        routes: [{ name: ROUTES.Phone }],
      });
    } catch (error) {
      console.error('logout error:', error);
      Alert.alert('ข้อผิดพลาด', error.message || 'ไม่สามารถออกจากระบบได้');
    }
  };
  
  const handleGoBack = () => navigation.goBack();

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Text style={styles.headerText}>My Account</Text>
        </View>
        <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
          <ActivityIndicator size="large" color="#FF7BAC" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Text style={styles.headerText}>My Account</Text>
      </View>

      <View style={styles.container}>
        <View style={styles.sectionHeader}>
          <TouchableOpacity onPress={handleGoBack} style={styles.backButton}>
            <Icon name="chevron-left" size={24} color={'#333333'} />
          </TouchableOpacity>
          <Text style={styles.sectionTitle}>ข้อมูลส่วนตัว</Text>
        </View>

        <View style={styles.dataWrapper}>
          <ProfileRow
            label="ชื่อ"
            value={displayName}
            onPress={() => openEditModal('name', displayName)}
            isFirst={true}
            isLast={false}
          />
          <ProfileRow
            label="เบอร์โทรศัพท์"
            value={phoneNumber}
            onPress={() => openEditModal('phone', phoneNumber)}
            isFirst={false}
            isLast={false}
          />
          <ProfileRow
            label="วันเกิด"
            value={birthDate}
            onPress={() => openEditModal('dob', birthDate)}
            isFirst={false}
            isLast={true}
          />
        </View>
        <View style={styles.bottomButtons}>
          <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
            <Text style={styles.logoutButtonText}>ออกจากระบบ</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Modal แก้ไข */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>แก้ไข
              {editField === 'name' ? ' ชื่อ' : editField === 'phone' ? ' เบอร์โทร' : ' วันเกิด'}
            </Text>

            <TextInput
              style={styles.modalInput}
              placeholder={
                editField === 'name' ? 'ชื่อของคุณ' : 
                editField === 'phone' ? 'เบอร์โทรศัพท์' : 
                'วันเกิด (วัน/เดือน/ปี)'
              }
              placeholderTextColor="#999"
              value={editValue}
              onChangeText={setEditValue}
              keyboardType={editField === 'phone' ? 'phone-pad' : editField === 'dob' ? 'numbers-and-punctuation' : 'default'}
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setEditModalVisible(false)}
              >
                <Text style={styles.cancelButtonText}>ยกเลิก</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalButton, styles.saveButton]}
                onPress={handleSaveEdit}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#FFF" size="small" />
                ) : (
                  <Text style={styles.saveButtonText}>บันทึก</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};


const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  header: {
    paddingTop: 55,
    paddingBottom: 25, 
    backgroundColor: '#FF7BAC',
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomLeftRadius: 30, 
    borderBottomRightRadius: 30,
    ...Platform.select({
      ios: { 
          shadowColor: '#000', 
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.3,
          shadowRadius: 5
      },
      android: { elevation: 6 },
    }),
  },
  headerText: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  container: {
    flex: 1,
    paddingHorizontal: 0,
    marginTop: 0, 
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginBottom: 5,
    marginTop: 15, 
  },
  backButton: { paddingRight: 10, paddingVertical: 5 },
  sectionTitle: {
    fontSize: 18,
    color: '#333333',
    fontWeight: '600',
  },
  dataWrapper: {
    marginHorizontal: 15, 
    borderRadius: 15,
    overflow: 'hidden', 
    backgroundColor: '#ffffff',
    ...Platform.select({
        ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4 },
        android: { elevation: 3 },
    }),
  },
  rowBase: {
    backgroundColor: '#fce4ec',
    paddingHorizontal: 10, 
    paddingVertical: 15,
  },
  rowFirst: { borderTopLeftRadius: 15, borderTopRightRadius: 15 },
  rowLast: { borderBottomLeftRadius: 15, borderBottomRightRadius: 15 },
  rowContentWrapper: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rowDivider: {
    height: 1,
    backgroundColor: '#ffffff',
    marginHorizontal: -10, 
    marginTop: 15, 
    marginBottom: -15, 
  },
  rowLabel: { fontSize: 16, color: '#333333' },
  rowValueContainer: { flexDirection: 'row', alignItems: 'center' },
  editIcon: { marginRight: 8 },
  rowValue: { fontSize: 16, color: '#333333', fontWeight: '500' },

  bottomButtons: {
    marginTop: 40,
    marginBottom: 20,
    alignItems: 'center',
  },
  logoutButton: {
    width: '60%',
    paddingVertical: 12,
    backgroundColor: '#f74d6c',
    borderRadius: 30,
    alignItems: 'center',
    marginBottom: 15,
    ...Platform.select({
      ios: { shadowColor: '#e64d4d', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.8, shadowRadius: 5 },
      android: { elevation: 8 },
    }),
  },
  logoutButtonText: { color: '#ffffff', fontSize: 18, fontWeight: 'bold' },

  calendarButton: {
    width: '60%',
    paddingVertical: 12,
    backgroundColor: '#3B82F6',
    borderRadius: 30,
    alignItems: 'center',
    ...Platform.select({
      ios: { shadowColor: '#2563EB', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.8, shadowRadius: 5 },
      android: { elevation: 6 },
    }),
  },
  calendarButtonText: { color: '#ffffff', fontSize: 18, fontWeight: 'bold' },

  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: '80%',
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 20,
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8 },
      android: { elevation: 8 },
    }),
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333333',
    marginBottom: 15,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 16,
    marginBottom: 20,
    color: '#333333',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: '#e0e0e0',
  },
  cancelButtonText: {
    color: '#333333',
    fontWeight: '600',
  },
  saveButton: {
    backgroundColor: '#FF7BAC',
  },
  saveButtonText: {
    color: '#ffffff',
    fontWeight: '600',
  },
});

export default EditProfileScreen;