import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const CHANNEL_ID = 'reminders';
const IDS_KEY = 'reminder.notificationIds';
const ENABLED_KEY = 'reminder.enabled';
const TIME_KEY = 'reminder.time';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true, shouldPlaySound: false, shouldSetBadge: false,
  }),
});

async function ensureReady() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Reminders',
      importance: Notifications.AndroidImportance.HIGH, // เด้งแบบ heads-up
      sound: 'default',
    });
  }
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') {
    const req = await Notifications.requestPermissionsAsync();
    if (req.status !== 'granted') throw new Error('ผู้ใช้ไม่อนุญาตการแจ้งเตือน');
  }
}

/** --- ฟังก์ชันทดสอบ --- */
export async function testNow() {
  await ensureReady();
  await Notifications.presentNotificationAsync({
    title: 'ทดสอบแจ้งเตือน',
    body: 'เด้งทันทีสำเร็จ 🎉',
  });
}

export async function scheduleIn(seconds = 10) {
  await ensureReady();
  return Notifications.scheduleNotificationAsync({
    content: { title: 'นัดทดสอบ', body: `จะเด้งใน ${seconds} วินาที` },
    trigger: { seconds, channelId: CHANNEL_ID, repeats: false },
  });
}

export async function listScheduled() {
  return Notifications.getAllScheduledNotificationsAsync();
}
/** --- /ฟังก์ชันทดสอบ --- */

export async function enableDailyReminder(hour = 21, minute = 0) {
  await ensureReady();
  await cancelAllReminders();
  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: 'ถึงเวลา “จดบันทึกรายจ่าย”',
      body: 'อัปเดตรายรับรายจ่ายของวันนี้กันหน่อย 📒',
    },
    trigger: { channelId: CHANNEL_ID, hour, minute, repeats: true },
  });
  await AsyncStorage.setItem(IDS_KEY, JSON.stringify([id]));
  await AsyncStorage.setItem(ENABLED_KEY, 'true');
  await AsyncStorage.setItem(TIME_KEY, JSON.stringify({ hour, minute }));
  return id;
}

export async function cancelAllReminders() {
  const existed = JSON.parse((await AsyncStorage.getItem(IDS_KEY)) || '[]');
  await Promise.all(existed.map(id =>
    Notifications.cancelScheduledNotificationAsync(id).catch(()=>{})));
  await AsyncStorage.removeItem(IDS_KEY);
  await AsyncStorage.setItem(ENABLED_KEY, 'false');
}

export async function getReminderEnabled() {
  return (await AsyncStorage.getItem(ENABLED_KEY)) === 'true';
}

export async function getReminderTime() {
  const raw = await AsyncStorage.getItem(TIME_KEY);
  return raw ? JSON.parse(raw) : { hour: 21, minute: 0 };
}
