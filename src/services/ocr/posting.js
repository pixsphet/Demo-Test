// src/services/posting.js
import { getAuth } from '@react-native-firebase/auth';
import {
  getFirestore,
  doc, collection, getDoc, updateDoc,
  Timestamp, serverTimestamp,
  runTransaction,
} from '@react-native-firebase/firestore';
import CryptoJS from 'crypto-js';

/** helper: Date -> 'YYYY-MM-DD' */
function toYMD(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** สร้างคีย์กันซ้ำจาก uid|date|amount_cents|bankId|note|recId (เสถียรกว่าเดิม) */
function buildTxnKey({ uid, txnDateISO, amount, bankId, note, recId }) {
  const ymd = txnDateISO || new Date().toISOString().slice(0, 10); // fallback ปลอดภัย
  const cents = Math.round(Math.abs(Number(amount || 0)) * 100);
  const bank = String(bankId || '').trim().toLowerCase();
  const base = [uid, ymd, cents, bank, String(note || '').trim().toLowerCase(), recId || ''].join('|');
  return CryptoJS.SHA256(base).toString(CryptoJS.enc.Hex);
}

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

  const txnAt =
    data?.txnISO ? Timestamp.fromDate(new Date(String(data.txnISO))) : serverTimestamp();

  const extRef = await (await import('@react-native-firebase/firestore')).addDoc(extCol, {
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
 * โพสต์ธุรกรรมจริงจาก extracted → transaction_records (idempotent)
 * - กัน “โพสต์ซ้ำ” ด้วย txn_index/{txnKey} + Firestore transaction
 * - บังคับ note: '' (ให้ผู้ใช้ไปกรอกเองทีหลัง)
 * - amount: ไม่กำหนดชนิด → ถือเป็นรายจ่าย (ติดลบ)
 * - ติดธง isBankTxn + tag 'bank_slip' สำหรับหน้า Home
 * - บันทึก txnDate: 'YYYY-MM-DD' ใช้งานง่าย
 */
export async function postTransactionFromExtract(extractId) {
  const uid = getAuth().currentUser?.uid;
  if (!uid) throw new Error('Not signed in');

  const db = getFirestore();

  const extRef = doc(db, 'users', uid, 'ocr_extracted_data', extractId);
  const extSnap = await getDoc(extRef);
  const ext = extSnap.data();
  if (!ext) throw new Error('extract not found');

  const rawAmount = Number(ext.amount || 0);
  const isIncome = String(ext?.type || '').toLowerCase() === 'income';
  const amount = isIncome ? Math.abs(rawAmount) : -Math.abs(rawAmount);

  const txnAt = ext?.txnAt || serverTimestamp(); // Firestore Timestamp หรือ server time
  const bankId = ext?.bankId || null;
  const bankIdNorm = bankId ? String(bankId).toLowerCase() : null;
  const fee = Number(ext?.fee || 0);

  // วันที่โอน (ให้เสถียร): ใช้ txnDateOriginal ถ้ามี, ถ้าไม่มีให้ derive จาก txnAt
  const txnDateISO =
    ext?.txnDateOriginal
      ? String(ext.txnDateOriginal)
      : (ext?.txnAt?.toDate ? toYMD(ext.txnAt.toDate()) : null);

  // อ้างอิง ocr_record
  const recId =
    (ext.ocrRecordRef && typeof ext.ocrRecordRef.id === 'string')
      ? ext.ocrRecordRef.id
      : (ext.recordRefId || null);

  // === Idempotent save ด้วย transaction ===
  const txCol = collection(db, 'users', uid, 'transaction_records');
  const idxCol = collection(db, 'users', uid, 'txn_index');

  const txnKey = buildTxnKey({
    uid,
    txnDateISO,
    amount,
    bankId: bankIdNorm,
    note: '', // โพสต์จาก OCR บังคับว่าง
    recId,    // เพิ่ม recId เพื่อลดโอกาสชนโดยบังเอิญ
  });

  // เตรียม doc ref สำหรับสร้างใน transaction (ต้องกำหนด id ก่อน)
  const txRef = doc(txCol); // auto-id

  const resultId = await runTransaction(db, async (tx) => {
    const idxRef = doc(idxCol, txnKey);
    const idxSnap = await tx.get(idxRef);

    if (idxSnap.exists()) {
      // เคยสร้างไปแล้ว → คืน txId เดิม (กันซ้ำ)
      const prev = idxSnap.data();
      return prev?.txId || 'DUPLICATE';
    }

    // สร้าง tx document ภายใน transaction
    tx.set(txRef, {
      ownerUid: uid,
      type: amount < 0 ? 'expense' : 'income',
      amount,
      txnAt,                                // Firestore Timestamp
      txnDate: txnDateISO || null,          // ✅ ใช้ query/group ง่าย
      createdAt: serverTimestamp(),
      note: '',                             // ผู้ใช้จะมาแก้ทีหลัง
      bankId: bankIdNorm,
      fee,
      currency: 'THB',
      needsCategory: true,
      // ✅ ติด tag ว่าเป็นสลิปธนาคาร + คง tag เดิม
      tags: Array.from(new Set(['ocr', 'bank_slip', 'uncategorized', ...(ext?.tags || [])])),
      // ✅ ธงให้หน้า Home กรองได้ทันที
      isBankTxn: true,
      source: {
        mode: 'ocr',
        recordId: recId || null,
        extractId,
      },
      txnKey,
    });

    // สร้าง index กันซ้ำชี้ไปที่ txRef
    tx.set(idxRef, {
      createdAt: serverTimestamp(),
      extractId,
      ocrRecordId: recId || null,
      txId: txRef.id,
      txnDate: txnDateISO || null,
      amount,
      bankId: bankIdNorm || null,
    });

    return txRef.id;
  });

  // อัปเดตสถานะ ocr_record (เงียบ ๆ ถ้าไม่พบ)
  try {
    if (recId && resultId && resultId !== 'DUPLICATE') {
      await updateDoc(doc(db, 'users', uid, 'ocr_records', recId), {
        status: 'posted',
        postedTxId: resultId,
        updatedAt: serverTimestamp(),
      });
    }
  } catch {}

  // ✅ อัปเดตสถานะ extracted เพื่อไม่ให้ถูกโพสต์ซ้ำจากต้นทาง
  try {
    if (resultId && resultId !== 'DUPLICATE') {
      await updateDoc(extRef, {
        status: 'posted',
        postedTxId: resultId,
        postedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {}

  return resultId;
}
