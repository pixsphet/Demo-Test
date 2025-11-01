// src/services/posting.js
import { getAuth } from '@react-native-firebase/auth';
import {
  getFirestore,
  doc, collection, addDoc, setDoc, getDoc, updateDoc,
  Timestamp, serverTimestamp,
} from '@react-native-firebase/firestore';

/**
 * ใช้ทดสอบตอนยังไม่ต่อ OCR จริง:
 * สร้างเอกสาร ocr_extracted_data จากข้อมูลจำลอง
 * data = { amount, txnDate, txnTime, txnISO?, bankId?, accountName?, fee?, note? }
 */
export async function simulateOcr(recordId, data) {
  const uid = getAuth().currentUser?.uid;
  if (!uid) throw new Error('Not signed in');

  const db = getFirestore();

  const recRef = doc(db, 'users', uid, 'ocr_records', recordId);
  const extCol = collection(db, 'users', uid, 'ocr_extracted_data');

  // txnAt: ให้สิทธิ์ส่ง ISO มาตรง ๆ หรือประกอบเองข้างนอก
  const txnAt =
    data?.txnISO ? Timestamp.fromDate(new Date(String(data.txnISO))) : serverTimestamp();

  const extRef = await addDoc(extCol, {
    ownerUid: uid,
    ocrRecordRef: recRef,
    rawText: null,

    amount: Number(data.amount ?? 0),
    txnDateOriginal: data.txnDate ?? null,
    txnTimeOriginal: data.txnTime ?? null,
    txnAt,                         // <- เก็บวันที่โอนจริงตั้งแต่ชั้น extracted
    accountName: data.accountName || null,
    bankId: data.bankId || null,
    fee: Number(data.fee || 0),

    // ที่ชั้น extracted จะเก็บ note ได้ แต่ตอนโพสต์ transaction จะ “บังคับว่าง”
    note: data.note ?? null,

    status: 'ocr_done',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await updateDoc(recRef, { status: 'ocr_done', updatedAt: serverTimestamp() });

  return extRef.id;
}

/**
 * โพสต์ธุรกรรมจริงจาก extracted → transaction_records
 * - บังคับ note: '' (ให้ผู้ใช้ไปกรอกเองทีหลัง)
 * - ใช้ txnAt เป็นวัน-เวลาโอนจริง (fallback เป็น serverTimestamp)
 * - amount: ถ้าไม่ได้ระบุชนิด จะตีความเป็น “รายจ่าย” → บันทึกติดลบ
 */
export async function postTransactionFromExtract(extractId) {
  const uid = getAuth().currentUser?.uid;
  if (!uid) throw new Error('Not signed in');

  const db = getFirestore();

  const extRef = doc(db, 'users', uid, 'ocr_extracted_data', extractId);
  const extSnap = await getDoc(extRef);
  const ext = extSnap.data();
  if (!ext) throw new Error('extract not found');

  const txCol = collection(db, 'users', uid, 'transaction_records');

  // ------- สร้างค่าที่ต้องการบันทึก -------
  const rawAmount = Number(ext.amount || 0);

  // ถ้าไม่ได้กำหนดชนิด ให้ถือเป็นรายจ่าย (ติดลบ)
  // ถ้ามี ext.type === 'income' ก็เก็บบวกได้
  const isIncome = String(ext?.type || '').toLowerCase() === 'income';
  const amount = isIncome ? Math.abs(rawAmount) : -Math.abs(rawAmount);

  const txnAt = ext?.txnAt || serverTimestamp(); // Firestore Timestamp หรือ server time
  const bankId = ext?.bankId || null;
  const fee = Number(ext?.fee || 0);

  // ดึง id ของ ocr_record (รองรับทั้งเป็น DocumentReference หรือเก็บไว้เป็น recordRefId)
  const recId =
    (ext.ocrRecordRef && typeof ext.ocrRecordRef.id === 'string')
      ? ext.ocrRecordRef.id
      : (ext.recordRefId || null);

  // ------- เขียนลง transaction_records -------
  const txRef = await addDoc(txCol, {
    ownerUid: uid,

    // ชนิดรายการตาม amount
    type: amount < 0 ? 'expense' : 'income',

    amount,
    txnAt,                    // ✅ วัน-เวลาโอนจริง
    createdAt: serverTimestamp(),

    // บังคับว่างตาม requirement
    note: '',                // ✅ ผู้ใช้จะมาแก้ทีหลัง

    // ข้อมูลเสริม (แล้วแต่คุณจะใช้โชว์)
    bankId,
    fee,
    currency: 'THB',

    needsCategory: true,
    tags: Array.from(new Set(['ocr', 'uncategorized', ...(ext?.tags || [])])),

    source: {
      mode: 'ocr',
      recordId: recId || null,
      extractId,             // อ้างอิงกลับไปที่ extracted
    },
  });

  // อัปเดตสถานะของ ocr_record ว่าโพสต์แล้ว (ถ้ารู้ recId)
  try {
    if (recId) {
      await updateDoc(doc(db, 'users', uid, 'ocr_records', recId), {
        status: 'posted',
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // เงียบ ๆ ถ้าไม่พบ recId
  }

  return txRef.id;
}
