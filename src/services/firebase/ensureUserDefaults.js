// src/services/firebase/ensureUserDefaults.js
import { db } from './index';
import { doc, getDoc, setDoc, serverTimestamp, writeBatch } from '@react-native-firebase/firestore';

export const ensureUserDefaults = async (uid, phone) => {
  const batch = writeBatch(db);

  const userRef = doc(db, 'users', uid);
  const userSnap = await getDoc(userRef);
  if (!userSnap.exists()) {
    batch.set(userRef, {
      phone_number: phone || null,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    }, { merge: true });
  } else {
    batch.set(userRef, { updated_at: serverTimestamp() }, { merge: true });
  }

  const prefBanksRef = doc(db, 'users', uid, 'preferences', 'banks');
  if (!(await getDoc(prefBanksRef)).exists()) {
    batch.set(prefBanksRef, { enabled: [], updated_at: serverTimestamp() });
  }

  const walletRef = doc(db, 'users', uid, 'accounts', 'wallet');
  if (!(await getDoc(walletRef)).exists()) {
    batch.set(walletRef, { name: 'กระเป๋าสตางค์', type: 'cash', balance: 0, created_at: serverTimestamp() });
  }

  const kbankRef = doc(db, 'users', uid, 'accounts', 'kbank');
  if (!(await getDoc(kbankRef)).exists()) {
    batch.set(kbankRef, { name: 'K Bank', type: 'bank', balance: 0, created_at: serverTimestamp() });
  }

  const catsRef = doc(db, 'users', uid, 'categories', 'defaults');
  if (!(await getDoc(catsRef)).exists()) {
    batch.set(catsRef, {
      expense: ['อาหาร', 'เดินทาง', 'บิล', 'ช้อปปิ้ง', 'อื่น ๆ'],
      income:  ['เงินเดือน', 'ดอกเบี้ย', 'อื่น ๆ'],
      updated_at: serverTimestamp(),
    });
  }

  await batch.commit();
};
