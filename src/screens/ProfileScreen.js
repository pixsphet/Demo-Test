// src/screens/ProfileScreen.js
import React, { useMemo, useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import BottomNavigation from "../component/BottomNavigation";
import BubbleSwitch from "../component/BubbleSwitch";
import { useTheme } from "../theme/ThemeProvider";
import { useNavigation } from "@react-navigation/native";
import {
  enableDailyReminder,
  cancelAllReminders,
  getReminderEnabled,
  getReminderTime,
} from "../utils/reminder";
import { getAuth } from '@react-native-firebase/auth';
import { getFirestore, collection, doc, setDoc, getDocs } from '@react-native-firebase/firestore';

function Segmented3({ value, onChange }) {
  const options = ["week", "month"];
  return (
    <View style={stylesStatic.segmentWrap}>
      {options.map((opt) => {
        const active = value === opt;
        return (
          <TouchableOpacity
            key={opt}
            onPress={() => onChange(opt)}
            activeOpacity={0.8}
            style={[stylesStatic.segmentBtn, active && stylesStatic.segmentBtnActive]}
          >
            <Text style={[stylesStatic.segmentText, active && stylesStatic.segmentTextActive, { textTransform: 'capitalize' }]}>
              {opt}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export default function ProfileScreen() {
  const [uid, setUid] = useState(null);
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [navH, setNavH] = useState(0);
  const padBottom = insets.bottom + navH + 24;

  const [period, setPeriod] = useState("month");
  const [notify, setNotify] = useState(true);
  const [loadingNotify, setLoadingNotify] = useState(false);

  // เวลาแจ้งเตือน + ตัวเลือกเวลา
  const [time, setTime] = useState({ hour: 21, minute: 0 });
  const [showPicker, setShowPicker] = useState(false);
  const pad = (n) => String(n).padStart(2, "0");

  useEffect(() => {
    const unsub = getAuth().onAuthStateChanged(u => setUid(u?.uid ?? null));
    return unsub;
  }, []);


  useEffect(() => {
    if (!uid) return;
    
    // ✅ โหลด date_filter_preference จาก Firestore
    (async () => {
      try {
        const userDocSnap = await getDocs(collection(db, 'users'));
        const userDoc = userDocSnap.docs.find(d => d.id === uid);
        if (userDoc?.exists()) {
          const pref = userDoc.data()?.date_filter_preference;
          if (pref && ['week', 'month'].includes(pref)) {
            setPeriod(pref);
            console.log('✅ ProfileScreen loaded date_filter_preference:', pref);
          }
        }
      } catch (e) {
        console.warn('⚠️ ProfileScreen load error:', e.message);
      }
    })();
  }, [uid]);

  // เพิ่มใน useEffect หลัง setUid:
  useEffect(() => {
    if (!uid) return;
    (async () => {
      try {
        const userDocSnap = await getDocs(collection(db, 'users'));
        const userDoc = userDocSnap.docs.find(d => d.id === uid);
        if (userDoc?.exists()) {
          const pref = userDoc.data()?.date_filter_preference;
          if (pref && ['week', 'month'].includes(pref)) {
            setPeriod(pref);
            console.log('✅ ProfileScreen loaded:', pref);
          }
        }
      } catch (e) {
        console.warn('⚠️ Load error:', e.message);
      }
    })();
  }, [uid]);

  useEffect(() => {
    (async () => {
      try {
        const enabled = await getReminderEnabled();
        setNotify(enabled);
      } catch {}
      try {
        const t = await getReminderTime();
        if (t?.hour != null && t?.minute != null) setTime(t);
      } catch {}
    })();
  }, []);

  // THEME
  const { isDark, colors, darkEnabled, setDarkEnabled, textStyles } = useTheme();
  const t = useMemo(() => makeStyles(colors, isDark, textStyles), [colors, isDark, textStyles]);

  const handlePeriodChange = async (val) => {
    setPeriod(val);
    if (uid) {
      try {
        await setDoc(
          doc(getFirestore(), 'users', uid),
          { date_filter_preference: val },
          { merge: true }
        );
        console.log('✅ Saved date_filter_preference:', val);
      } catch (e) {
        console.warn('⚠️ Save period error:', e.message);
      }
    }
  };

  // เลือกเวลาแล้วตั้งแจ้งเตือน (ถ้าเปิดอยู่)
  const onPicked = async (date) => {
    const h = date.getHours();
    const m = date.getMinutes();
    setTime({ hour: h, minute: m });
    if (notify) {
      await enableDailyReminder(h, m);
      Alert.alert("ตั้งเวลาแจ้งเตือนแล้ว", `ทุกวัน ${pad(h)}:${pad(m)} น.`);
    }
  };

  const openTimePicker = () => {
    const value = new Date();
    value.setHours(time.hour, time.minute, 0, 0);
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        mode: "time",
        is24Hour: true,
        value,
        onChange: (_, d) => d && onPicked(d),
      });
    } else {
      setShowPicker(true);
    }
  };

  return (
    <View style={t.container}>
      <Text style={[t.headText, textStyles.h3, { marginTop: insets.top + 35 }]}>My Account</Text>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: padBottom }}>
        <View style={t.whitebox}>
          <Text style={[t.headerTitle, textStyles.h5]}>ตั้งค่าบัญชีผู้ใช้</Text>

          <TouchableOpacity style={t.menuItem1} onPress={() => navigation.navigate("EditProfileScreen")}>
            <Text style={[t.menuText, textStyles.bodyMedium]}>ข้อมูลส่วนตัว</Text>
          </TouchableOpacity>

          <View style={t.menuItemRow}>
            <Text style={[t.menuText, t.rowLabel, textStyles.bodyMedium]}>ตั้งค่าเริ่มต้นปฏิทิน</Text>
            <View style={t.rowRight}>
              <Segmented3 value={period} onChange={handlePeriodChange} />
            </View>
          </View>

          <View style={t.menuItemRow}>
            <Text style={[t.menuText, t.rowLabel, textStyles.bodyMedium]}>โหมดมืด</Text>
            <View style={t.rowRight}>
              <BubbleSwitch
                width={48}
                height={24}
                value={darkEnabled}
                onChange={(v) => setDarkEnabled(v)}
              />
            </View>
          </View>

          {/* สวิตช์การแจ้งเตือน */}
          <View style={t.menuItemRow}>
            <Text style={[t.menuText, t.rowLabel, textStyles.bodyMedium]}>การแจ้งเตือน</Text>
            <View style={t.rowRight}>
              <BubbleSwitch
                width={48}
                height={24}
                value={notify}
                disabled={loadingNotify}
                onChange={async (v) => {
                  try {
                    setLoadingNotify(true);
                    setNotify(v);
                    if (v) {
                      await enableDailyReminder(time.hour, time.minute);
                      Alert.alert(
                        "ตั้งแจ้งเตือนแล้ว",
                        `ทุกวัน ${pad(time.hour)}:${pad(time.minute)} น.`
                      );
                    } else {
                      await cancelAllReminders();
                      Alert.alert("ปิดการแจ้งเตือนแล้ว");
                    }
                  } catch (e) {
                    setNotify(!v);
                    Alert.alert("ตั้งค่าล้มเหลว", e?.message ?? String(e));
                  } finally {
                    setLoadingNotify(false);
                  }
                }}
              />
            </View>
          </View>

          {/* แถวตั้งเวลาแจ้งเตือน */}
          <View style={t.menuItemRow}>
            <Text style={[t.menuText, t.rowLabel, textStyles.bodyMedium]}>เวลาแจ้งเตือน</Text>
            <View style={t.rowRight}>
              <TouchableOpacity onPress={openTimePicker} activeOpacity={0.8}>
                <Text style={[textStyles.semibold, { color: colors.brand, fontSize: textStyles.bodyMedium.fontSize }]}>
                  {pad(time.hour)}:{pad(time.minute)}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* iOS time picker */}
          {showPicker && Platform.OS === "ios" && (
            <DateTimePicker
              mode="time"
              display="spinner"
              is24Hour
              value={new Date(0, 0, 0, time.hour, time.minute)}
              onChange={(_, d) => {
                if (d) onPicked(d);
                setShowPicker(false);
              }}
            />
          )}

          <Text style={[t.headerTitle, textStyles.h5]}>แนะนำวิธีการใช้ "บันทึกบิล"</Text>

          <TouchableOpacity style={t.menuItem1}>
            <Text style={[t.menuText, textStyles.bodyMedium]}>วิธีการใช้งาน</Text>
          </TouchableOpacity>
          <TouchableOpacity style={t.menuItem1}>
            <Text style={[t.menuText, textStyles.bodyMedium]}>คำถามที่พบบ่อย</Text>
          </TouchableOpacity>
          <TouchableOpacity style={t.menuItem1}>
            <Text style={[t.menuText, textStyles.bodyMedium]}>การดูสรุปรายจ่าย</Text>
          </TouchableOpacity>

          <Text style={[t.headerTitle, textStyles.h5]}>ช่องทางการติดต่อ</Text>
          <TouchableOpacity style={t.menuItem2}>
            <Text style={[t.menuText, textStyles.body, { lineHeight: textStyles.body.lineHeight * 1.2 }]}>
              สามารถติดต่อหรือสอบถามหากมีข้อสงสัยกับเราได้ที่ @BanTeukBill ได้เลย
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <View onLayout={(e) => setNavH(e.nativeEvent.layout.height)}>
        <BottomNavigation />
      </View>
    </View>
  );
}

/* ---------- สไตล์จากธีม ---------- */
function makeStyles(colors, isDark, textStyles) {
  const rowBg = colors.inputBg;
  const divider = colors.divider;

  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.page },
    headText: { alignSelf: "center", color: "#FFFFFF" },

    whitebox: {
      backgroundColor: colors.card,
      borderTopLeftRadius: 50,
      borderTopRightRadius: 50,
      paddingTop: 16,
      paddingBottom: 16,
      marginTop: 30,
      overflow: "hidden",
      shadowColor: colors.shadow,
      shadowOpacity: isDark ? 0.25 : 0.05,
      shadowOffset: { width: 0, height: -3 },
      shadowRadius: 5,
      elevation: 2,
      minHeight: "100%",
    },

    headerTitle: {
      color: colors.textDim,
      marginTop: 40,
      marginBottom: 12,
      paddingHorizontal: 16,
    },

    menuItemRow: {
      backgroundColor: rowBg,
      alignSelf: "stretch",
      height: 44,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: divider,
      marginHorizontal: -16,
    },

    menuItem1: {
      backgroundColor: rowBg,
      alignSelf: "stretch",
      height: 44,
      justifyContent: "center",
      paddingHorizontal: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: divider,
      marginHorizontal: -16,
    },

    menuItem2: {
      backgroundColor: rowBg,
      alignSelf: "stretch",
      minHeight: 60,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "flex-start",
      paddingHorizontal: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: divider,
      marginHorizontal: -16,
    },

    menuText: {
      color: colors.text,
      paddingHorizontal: 40,
    },
    rowLabel: { paddingHorizontal: 40, flex: 1 },
    rowRight: { marginLeft: "auto", alignItems: "flex-end", paddingRight: 18 },
  });
}

/* ---------- สไตล์คงที่ของ segmented ---------- */
const stylesStatic = StyleSheet.create({
  segmentWrap: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  segmentBtn: { width: 48, paddingVertical: 4, alignItems: "center", justifyContent: "center" },
  segmentBtnActive: { backgroundColor: "#D7EFF5" },
  segmentText: { fontSize: 12, color: "#666", fontWeight: "600", letterSpacing: 0.5 },
  segmentTextActive: { color: "#2B6C73", fontWeight: "700", letterSpacing: 0.5 },
});
