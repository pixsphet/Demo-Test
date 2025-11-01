// BubbleSwitch.js
import React, { useEffect, useRef } from "react";
import { Pressable, Text, StyleSheet, Animated, Easing } from "react-native";

export default function BubbleSwitch({ value, onChange, width = 56, height = 28 }) {
  const pad = 4;
  const thumbSize = height - pad * 2;
  const maxX = width - pad - thumbSize;
  // ON = วงกลมซ้าย (0), OFF = วงกลมขวา (maxX)
  const x = useRef(new Animated.Value(value ? 0 : maxX)).current;

  useEffect(() => {
    Animated.timing(x, {
      toValue: value ? 0 : maxX,
      duration: 180,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [value, maxX, x]);

  return (
    <Pressable
      onPress={() => onChange?.(!value)}
      style={[
        styles.track,
        { width, height, borderRadius: height / 2, padding: pad },
        value ? styles.trackOn : styles.trackOff,
      ]}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
    >
      {/* label ขวา = on (แสดงเฉพาะตอน ON) */}
      <Text style={[styles.label, styles.rightLabel, !value && styles.hidden]}>on</Text>
      {/* label ซ้าย = off (แสดงเฉพาะตอน OFF) */}
      <Text style={[styles.label, styles.leftLabel, value && styles.hidden]}>off</Text>

      {/* วงกลม */}
      <Animated.View
        style={[
          styles.thumb,
          {
            width: thumbSize,
            height: thumbSize,
            borderRadius: thumbSize / 2,
            transform: [{ translateX: x }],
          },
        ]}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    justifyContent: "center",
  },
  trackOn:  { 
    backgroundColor: "#3A5255" 
  },
  trackOff: { 
    backgroundColor: "#3A5255"
  }, 
  thumb: {
    backgroundColor: "#FFF",
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
    zIndex: 2, 
  },
  label: {
    position: "absolute",
    top: "50%",
    transform: [{ translateY: -5 }], 
    color: "#FFF",
    fontSize: 12,      
  },
  leftLabel:  { 
    left: 8,  
    textAlign: "left"  
  },
  rightLabel: { 
    right: 8, 
    textAlign: "right" 
  },
  hidden: { opacity: 0 },
});
