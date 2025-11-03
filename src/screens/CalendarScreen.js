// src/screens/CalendarScreen.js
import React, { useMemo, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Image, Platform } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useTheme } from "../theme/ThemeProvider";

export default function CalendarScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const onSelect = route?.params?.onSelect; // อาจเป็น undefined ได้

  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate]     = useState(null);
  const [showStart, setShowStart] = useState(false);
  const [showEnd, setShowEnd]     = useState(false);

  const { colors, isDark } = useTheme();
  const s = useMemo(() => makeStyles(colors, isDark), [colors, isDark]);

  const fmt = (d) => {
    if (!d) return "dd/mm/yyyy";
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  };

  // ---- ส่งผลลัพธ์แบบ payload เดียวกันเสมอ ----
  const sendToHome = (payload) => {
    if (typeof onSelect === 'function') {
      onSelect(payload);
      navigation.goBack();
    } else {
      // fallback: ส่งพารามฯไปให้ Home อ่านเอง
      navigation.navigate('HomeScreen', { selectedPeriod: payload });
    }
  };

  const pickPreset = (key) => {
    if (key === 'all') {
      sendToHome({ type: 'preset', key: 'all' });
      return;
    }
    const { start, end } = buildPresetRange(key);
    sendToHome({ type: 'preset', key, start, end });
  };

  const applyRange = () => {
    if (!startDate || !endDate) return;
    let s = startDate, e = endDate;
    if (e < s) [s, e] = [e, s];
    // รวมเวลาให้เต็มวัน
    s = startOfDay(s); 
    e = endOfDay(e);
    sendToHome({ type: "range", start: s, end: e });
  };

  return (
    <View style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backButton} onPress={() => navigation.goBack()}>
          <Image source={require("../../assets/icons/returnicon.png")} style={s.backIcon} />
        </TouchableOpacity>
        <Text style={s.headText}>เลือกช่วงเวลาที่ต้องการเเสดง</Text>
      </View>

      <TouchableOpacity style={s.menu} onPress={() => pickPreset("all")}><Text style={s.menuText}>All</Text></TouchableOpacity>
      <TouchableOpacity style={s.menu} onPress={() => pickPreset("today")}><Text style={s.menuText}>Today</Text></TouchableOpacity>
      <TouchableOpacity style={s.menu} onPress={() => pickPreset("yesterday")}><Text style={s.menuText}>Yesterday</Text></TouchableOpacity>
      <TouchableOpacity style={s.menu} onPress={() => pickPreset("thisWeek")}><Text style={s.menuText}>This Week</Text></TouchableOpacity>
      <TouchableOpacity style={s.menu} onPress={() => pickPreset("lastWeek")}><Text style={s.menuText}>Last Week</Text></TouchableOpacity>
      <TouchableOpacity style={s.menu} onPress={() => pickPreset("lastMonth")}><Text style={s.menuText}>Last Month</Text></TouchableOpacity>

      <Text style={s.text}>เลือกวันที่ด้วยตัวเอง</Text>

      <TouchableOpacity style={s.menuRow} onPress={() => setShowStart(true)}>
        <Text style={s.menuTextLeft}>Start Date</Text>
        <View style={s.rightWrap}>
          <Text style={s.rightText}>{fmt(startDate)}</Text>
          <Image source={require('../../assets/icons/Polygon 1.png')} style={s.chev} />
        </View>
      </TouchableOpacity>

      <TouchableOpacity style={s.menuRow} onPress={() => setShowEnd(true)}>
        <Text style={s.menuTextLeft}>End Date</Text>
        <View style={s.rightWrap}>
          <Text style={s.rightText}>{fmt(endDate)}</Text>
          <Image source={require('../../assets/icons/Polygon 1.png')} style={s.chev} />
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        style={[s.applyBtn, !(startDate && endDate) && { opacity: 0.4 }]}
        onPress={applyRange}
        disabled={!(startDate && endDate)}
        activeOpacity={0.9}
      >
        <Text style={s.applyText}>Apply</Text>
      </TouchableOpacity>

      {showStart && (
        <DateTimePicker
          mode="date"
          display={Platform.OS === "ios" ? "spinner" : "default"}
          value={startDate || new Date()}
          onChange={(_e, d) => {
            setShowStart(false);
            if (d) setStartDate(d);
          }}
          maximumDate={endDate || undefined}
        />
      )}

      {showEnd && (
        <DateTimePicker
          mode="date"
          display={Platform.OS === "ios" ? "spinner" : "default"}
          value={endDate || new Date()}
          onChange={(_e, d) => {
            setShowEnd(false);
            if (d) setEndDate(d);
          }}
          minimumDate={startDate || undefined}
        />
      )}
    </View>
  );
}

/* ---------- helpers ---------- */
function startOfDay(d) { const x = new Date(d); x.setHours(0,0,0,0); return x; }
function endOfDay(d)   { const x = new Date(d); x.setHours(23,59,59,999); return x; }
function mondayOfWeek(d) { const day = d.getDay(); const diff = (day + 6) % 7; const x = new Date(d); x.setDate(d.getDate()-diff); return startOfDay(x); }
function sundayOfWeek(d) { const mon = mondayOfWeek(d); const x = new Date(mon); x.setDate(mon.getDate()+6); return endOfDay(x); }
function firstDayOfPrevMonth(d) { return startOfDay(new Date(d.getFullYear(), d.getMonth()-1, 1)); }
function lastDayOfPrevMonth(d)  { return endOfDay(new Date(d.getFullYear(), d.getMonth(), 0)); }

function buildPresetRange(key) {
  const now = new Date();
  const todayS = startOfDay(now), todayE = endOfDay(now);
  switch (key) {
    case "today":     return { start: todayS, end: todayE };
    case "yesterday": {
      const y = new Date(todayS); y.setDate(y.getDate()-1);
      return { start: startOfDay(y), end: endOfDay(y) };
    }
    case "thisWeek":  return { start: mondayOfWeek(now), end: todayE };
    case "lastWeek":  {
      const w = new Date(now); w.setDate(now.getDate()-7);
      return { start: mondayOfWeek(w), end: sundayOfWeek(w) };
    }
    case "lastMonth": return { start: firstDayOfPrevMonth(now), end: lastDayOfPrevMonth(now) };
    default:          return { start: todayS, end: todayE };
  }
}

/* ---------- styles ---------- */
function makeStyles(colors, isDark) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.card },
    header: { backgroundColor: colors.page, height: 135, justifyContent: "center", alignItems: "center" },
    headText: { alignSelf: "center", fontSize: 20, color: "#fff", marginTop: 30, fontWeight: "bold" },
    backButton: { position: "absolute", top: 60, left: 20, padding: 8 },
    backIcon: { width: 35, height: 35, resizeMode: "contain" },

    menu: {
      alignSelf: "stretch", height: 56, justifyContent: "center",
      paddingHorizontal: 16, borderBottomWidth: 0.5, borderBottomColor: colors.divider, marginHorizontal: -16,
    },
    menuRow: {
      alignSelf: "stretch", height: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between",
      paddingHorizontal: 16, borderBottomWidth: 0.5, borderBottomColor: colors.divider, marginHorizontal: -16,
    },

    menuText: { fontSize: 25, color: colors.text, paddingHorizontal: 40 },
    text: { fontSize: 20, color: colors.textDim, fontWeight: "400", paddingHorizontal: 25, paddingTop: 25 },
    rightText: { fontSize: 14, color: colors.textDim, paddingRight: 20 },

    applyBtn: {
      marginTop: 16, marginHorizontal: 16, backgroundColor: colors.brand, borderRadius: 12, height: 46,
      alignItems: "center", justifyContent: "center",
    },
    applyText: { color: "#fff", fontWeight: "700" },

    menuTextLeft: { fontSize: 25, color: colors.text, paddingLeft: 40, paddingRight: 5 },
    rightWrap: { flexDirection: 'row', alignItems: 'center', marginLeft: 'auto', paddingRight: 5 },
    chev: { width: 16, height: 16, marginLeft: 6, tintColor: colors.textDim, resizeMode: 'contain' },
  });
}
