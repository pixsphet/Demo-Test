// src/screens/SelectCalendarScreen.js
import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, SafeAreaView, Platform,
  Dimensions, StatusBar, Modal, FlatList, TouchableWithoutFeedback
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import RNCalendarEvents from 'react-native-calendar-events';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme } from '../theme/ThemeProvider'; // ✅ Import useTheme

const { width } = Dimensions.get('window');
const CALENDAR_WIDTH = width * 0.9;

const SelectCalendarScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const { isDark, colors } = useTheme(); // ✅ ดึง isDark และ colors จากธีม

  // ✅ รับค่ามาจาก AddListScreen
  const initialYMD = route.params?.initial; // 'YYYY-MM-DD'
  const onPick = route.params?.onPick;      // callback
  const today = new Date();

  // ✅ ตั้งเดือนเริ่มต้นตรงกับ initialYMD ถ้ามี
  const [currentDate, setCurrentDate] = useState(() => {
    if (typeof initialYMD === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(initialYMD)) {
      const [y, m] = initialYMD.split('-').map(Number);
      return new Date(y, m - 1, 1);
    }
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });

  // ✅ เลขวันที่ถูกเลือก
  const [selectedDate, setSelectedDate] = useState(() => {
    if (typeof initialYMD === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(initialYMD)) {
      const [, , d] = initialYMD.split('-').map(Number);
      return d;
    }
    return today.getDate();
  });

  const [monthPickerVisible, setMonthPickerVisible] = useState(false);
  const [yearPickerVisible, setYearPickerVisible] = useState(false);

  // (ออปชัน) โหลดอีเวนต์เพื่อไฮไลท์วัน
  const [events, setEvents] = useState([]);
  const [eventModalVisible, setEventModalVisible] = useState(false);
  const [selectedDayEvents, setSelectedDayEvents] = useState([]);

  const monthNames = [
    'January','February','March','April','May','June',
    'July','August','September','October','November','December'
  ];
  const dayNames = ['S','M','T','W','T','F','S'];
  const years = Array.from({ length: 11 }, (_, i) => today.getFullYear() - 5 + i);

  // ✅ Memoize styles เพื่อ update เมื่อ isDark หรือ colors เปลี่ยน
  const styles = useMemo(() => makeStyles(colors, isDark), [colors, isDark]);

  const getDaysInMonth = (date) => new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const getFirstDayOfMonth = (date) => new Date(date.getFullYear(), date.getMonth(), 1).getDay();

  const currentYear = currentDate.getFullYear();
  const currentMonthIndex = currentDate.getMonth();
  const daysInMonth = getDaysInMonth(currentDate);
  const firstDay = getFirstDayOfMonth(currentDate);

  const days = [];
  for (let i = 0; i < firstDay; i++) days.push(null);
  for (let i = 1; i <= daysInMonth; i++) days.push(i);

  // ✅ คืนค่าเป็น 'YYYY-MM-DD'
  const toYMDLocal = (day) => {
    const y = currentYear;
    const m = String(currentMonthIndex + 1).padStart(2, '0');
    const d = String(day).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  // โหลดอีเวนต์ (ออปชัน)
  useEffect(() => {
    const loadEvents = async () => {
      try {
        const status = await RNCalendarEvents.checkPermissions();
        if (status !== 'authorized') {
          await RNCalendarEvents.requestPermissions();
        }
        const startDate = new Date(currentYear, currentMonthIndex, 1).toISOString();
        const endDate = new Date(currentYear, currentMonthIndex + 1, 0, 23, 59, 59).toISOString();
        const nativeEvents = await RNCalendarEvents.fetchAllEvents(startDate, endDate);
        setEvents(nativeEvents);
      } catch (error) {
        console.log('Error fetching events:', error);
      }
    };
    loadEvents();
  }, [currentDate]);

  const handlePrevMonth = () =>
    setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));

  const handleNextMonth = () =>
    setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));

  const handleSelectMonth = (index) => {
    setCurrentDate(new Date(currentYear, index, 1));
    setMonthPickerVisible(false);
  };

  const handleSelectYear = (year) => {
    setCurrentDate(new Date(year, currentMonthIndex, 1));
    setYearPickerVisible(false);
  };

  // ✅ กดวัน → ส่งกลับผ่าน onPick แล้ว ปิดหน้า
  const handleDayPress = (day) => {
    const selectedDateStr = toYMDLocal(day);
    setSelectedDate(day);
    if (typeof onPick === 'function') onPick(selectedDateStr);
    navigation.goBack();
  };

  const renderDayCell = (day, index) => {
    if (!day) return <View key={`empty-${index}`} style={styles.dayCellBase} />;

    const isSelected = day === selectedDate;
    const isToday =
      day === today.getDate() &&
      currentMonthIndex === today.getMonth() &&
      currentYear === today.getFullYear();

    const dayHasEvent = events.some(e => {
      const eventDate = new Date(e.startDate || e.start);
      return (
        eventDate.getDate() === day &&
        eventDate.getMonth() === currentMonthIndex &&
        eventDate.getFullYear() === currentYear
      );
    });

    return (
      <TouchableOpacity
        key={index}
        style={[
          styles.dayCellBase,
          styles.dayCell,
          dayHasEvent && styles.dayCellHasEvent,
          isSelected && styles.dayCellSelected,
          isToday && styles.todayCell,
        ]}
        onPress={() => handleDayPress(day)}
        activeOpacity={0.7}
      >
        <Text
          style={[
            styles.dayText,
            isSelected && styles.dayTextSelected,
            isToday && styles.todayText,
          ]}
        >
          {day}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle={isDark ? 'light-content' : 'light-content'} backgroundColor={colors.brand} />

      <View style={styles.header}>
        <Text style={styles.headerText}>เลือกวันที่บันทึก</Text>
      </View>

      <View style={styles.curvedMask} />

      <View style={styles.container}>
        <View style={styles.monthNavigation}>
          <TouchableOpacity onPress={handlePrevMonth} style={styles.chevronButton}>
            <MaterialCommunityIcons name="chevron-left" size={30} color={colors.text} />
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setMonthPickerVisible(true)}>
            <Text style={styles.monthTitle}>{monthNames[currentMonthIndex]}</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setYearPickerVisible(true)}>
            <Text style={[styles.monthTitle, { marginLeft: 5 }]}>{currentYear}</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={handleNextMonth} style={styles.chevronButton}>
            <MaterialCommunityIcons name="chevron-right" size={30} color={colors.text} />
          </TouchableOpacity>
        </View>

        <View style={styles.calendarCard}>
          <View style={styles.calendarHeader}>
            <View>
              <Text style={styles.yearText}>{currentYear}</Text>
              <Text style={styles.monthLargeText}>{monthNames[currentMonthIndex]}</Text>
            </View>
          </View>

          <View style={styles.dayHeaderRow}>
            {dayNames.map((day, idx) => (
              <View key={idx} style={styles.dayHeaderCell}>
                <Text style={styles.dayHeaderText}>{day}</Text>
              </View>
            ))}
          </View>

          <View style={styles.dayGrid}>{days.map(renderDayCell)}</View>
        </View>

        {/* Modal (ออปชัน) */}
        <Modal visible={eventModalVisible} transparent animationType="fade">
          <TouchableWithoutFeedback onPress={() => setEventModalVisible(false)}>
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                {selectedDayEvents.length === 0 ? (
                  <Text style={styles.modalItemText}>ไม่มีเหตุการณ์</Text>
                ) : (
                  <FlatList
                    data={selectedDayEvents}
                    keyExtractor={(item) => item.id}
                    renderItem={({ item }) => (
                      <Text style={styles.modalItemText}>{item.title}</Text>
                    )}
                  />
                )}
              </View>
            </View>
          </TouchableWithoutFeedback>
        </Modal>

        {/* Month Picker */}
        <Modal visible={monthPickerVisible} transparent animationType="fade">
          <TouchableWithoutFeedback onPress={() => setMonthPickerVisible(false)}>
            <View style={styles.modalOverlay}>
              <TouchableWithoutFeedback>
                <View style={styles.modalContent}>
                  <FlatList
                    data={monthNames}
                    keyExtractor={(item, index) => index.toString()}
                    renderItem={({ item, index }) => (
                      <TouchableOpacity
                        style={styles.modalItem}
                        onPress={() => handleSelectMonth(index)}
                      >
                        <Text style={styles.modalItemText}>{item}</Text>
                      </TouchableOpacity>
                    )}
                  />
                </View>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </Modal>

        {/* Year Picker */}
        <Modal visible={yearPickerVisible} transparent animationType="fade">
          <TouchableWithoutFeedback onPress={() => setYearPickerVisible(false)}>
            <View style={styles.modalOverlay}>
              <TouchableWithoutFeedback>
                <View style={styles.modalContent}>
                  <FlatList
                    data={years}
                    keyExtractor={(item) => item.toString()}
                    renderItem={({ item }) => (
                      <TouchableOpacity
                        style={styles.modalItem}
                        onPress={() => handleSelectYear(item)}
                      >
                        <Text style={styles.modalItemText}>{item}</Text>
                      </TouchableOpacity>
                    )}
                  />
                </View>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </Modal>
      </View>
    </SafeAreaView>
  );
};

// ✅ Dynamic styles ที่ depend บน colors และ isDark
function makeStyles(colors, isDark) {
  return StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.card },
    header: {
      paddingTop: 55,
      paddingBottom: 25,
      backgroundColor: '#FF7BAC',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1,
    },
    headerText: { color: '#ffffff', fontSize: 20, fontWeight: 'bold' },
    curvedMask: {
      position: 'absolute',
      top: 150,
      left: 0,
      right: 0,
      borderTopLeftRadius: 1000,
      borderTopRightRadius: 1000,
      height: 1000,
      backgroundColor: colors.card,
      zIndex: 2,
    },
    container: { flex: 1, alignItems: 'center', marginTop: -40, zIndex: 3, paddingTop: 20 },
    monthNavigation: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 20,
      width: CALENDAR_WIDTH,
    },
    monthTitle: { fontSize: 18, fontWeight: '600', color: colors.text, textAlign: 'center', top: 60 },
    chevronButton: { padding: 5, top: 60 },
    calendarCard: {
      width: CALENDAR_WIDTH,
      backgroundColor: colors.card,
      borderRadius: 24,
      padding: 28,
      top: 80,
      borderWidth: 1,
      borderColor: isDark ? colors.outline : '#00000052',
      ...Platform.select({
        ios: { shadowColor: colors.shadow, shadowOffset: { width: 0, height: 12 }, shadowOpacity: isDark ? 0.3 : 0.1, shadowRadius: 5 },
        android: { elevation: 3 },
      }),
    },
    calendarHeader: {
      flexDirection: 'row',
      justifyContent: 'flex-start',
      alignItems: 'flex-start',
      marginBottom: 24,
      paddingBottom: 20,
      borderBottomWidth: 1,
      borderBottomColor: colors.divider,
    },
    yearText: { fontSize: 15, fontWeight: '400', color: colors.textDim, letterSpacing: 2, marginBottom: 4 },
    monthLargeText: { fontSize: 36, fontWeight: '500', color: colors.text, letterSpacing: -0.5 },
    dayHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16, paddingHorizontal: 2 },
    dayHeaderCell: { width: (CALENDAR_WIDTH - 56) / 7 - 4, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
    dayHeaderText: { fontSize: 11, fontWeight: '600', color: colors.text, letterSpacing: 0.5 },
    dayGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
    dayCellBase: { width: (CALENDAR_WIDTH - 56) / 7 - 4, aspectRatio: 1, margin: 2, borderRadius: 8 },
    dayCell: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.divider },
    dayCellHasEvent: { 
      backgroundColor: isDark ? 'rgba(255, 152, 198, 0.2)' : '#d1f7d6',
    },
    dayText: { fontSize: 15, color: colors.text, fontWeight: '400' },
    dayCellSelected: {
      backgroundColor: colors.brand,
      borderColor: colors.brand,
      ...Platform.select({
        ios: { shadowColor: colors.brand, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.3, shadowRadius: 8 },
        android: { elevation: 2 },
      }),
    },
    dayTextSelected: { color: '#ffffff', fontWeight: '600' },
    todayCell: { borderColor: colors.brand, borderWidth: 2 },
    todayText: { color: colors.brand, fontWeight: '600' },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'center', alignItems: 'center' },
    modalContent: { width: '80%', backgroundColor: colors.card, borderRadius: 16, padding: 16, maxHeight: '70%' },
    modalItem: { paddingVertical: 12, alignItems: 'center' },
    modalItemText: { fontSize: 18, color: colors.text },
  });
}

export default SelectCalendarScreen;