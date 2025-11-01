// src/services/firebase/index.js
import { getAuth } from '@react-native-firebase/auth';
import { getFirestore } from '@react-native-firebase/firestore';
import { getFunctions } from '@react-native-firebase/functions';

// react-native-firebase จะอ่าน config จาก google-services.json ให้เอง
export const auth = getAuth();
export const db = getFirestore();

// ถ้าใช้ Cloud Functions ให้ระบุ region ที่ deploy จริง
export const functionsASIA = getFunctions(undefined, 'asia-southeast1');
export const functionsUS   = getFunctions(undefined, 'us-central1');
