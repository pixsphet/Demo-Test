// src/services/ocr/autoIngestOnLaunch.js
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAuth } from '@react-native-firebase/auth';
import {
  getFirestore,
  collection,
  query,
  where,
  limit,
  getDocs,
  runTransaction,
  doc,
  updateDoc,
  serverTimestamp,
} from '@react-native-firebase/firestore';
import { autoImportNewSlips, pingOcrServer } from '../../services/slipAutoImport';
import { INGEST_URL } from '../../config/api';

// ✅ ใช้ชื่อบัคเก็ต GCS จริง (appspot.com) — ถ้าใส่ firebasestorage.app จะ 404/ไม่เจอ
const FIREBASE_BUCKET = 'appbanteukbill.appspot.com';

const RUN_LOCK_KEY = 'autoIngest:lock';
const RUN_LOCK_TTL_MS = 20_000;

async function withSingleRunLock(fn) {
  const now = Date.now();
  try {
    const raw = await AsyncStorage.getItem(RUN_LOCK_KEY);
    if (raw && JSON.parse(raw)?.exp > now) return { ok: true, locked: true };
  } catch {}
  await AsyncStorage.setItem(RUN_LOCK_KEY, JSON.stringify({ exp: now + RUN_LOCK_TTL_MS }));
  try {
    return await fn();
  } finally {
    await AsyncStorage.removeItem(RUN_LOCK_KEY);
  }
}

function resolveIngestUrl(raw) {
  if (!raw) return '';
  const trimmed = String(raw).replace(/\/+$/, '');
  return /\/ingest$/.test(trimmed) ? trimmed : `${trimmed}/ingest`;
}

/**
 * ส่งงาน ingest ทีละเอกสารแบบ idempotent:
 * - ล็อกเอกสารด้วย Firestore transaction (clientIngestLock + status: import_queued)
 * - เรียก Cloud Run ด้วย gcsPath ที่ถูกต้อง (gs://<appspot-bucket>/...)
 * - สำเร็จ: เคลียร์ lock (ฝั่ง server จะอัปเดตสถานะจริงเอง)
 * - ล้มเหลว: คืน status = 'import' ให้ retry ได้
 */
async function forceIngestPending(max = 50) {
  const auth = getAuth();
  const uid = auth.currentUser?.uid;
  if (!uid) return { queued: 0, failed: 0 };

  // 🔐 พยายามขอโทเคน (ถ้าเซิร์ฟเวอร์ตั้ง SKIP_AUTH=1 ก็ไม่เป็นไร)
  let idToken = null;
  try {
    idToken = await auth.currentUser?.getIdToken(true);
  } catch (e) {
    console.log('[forceIngestPending] getIdToken failed (call without token):', e?.message);
  }

  const ingestEndpoint = resolveIngestUrl(INGEST_URL);
  const db = getFirestore();

  const q = query(
    collection(db, 'users', uid, 'ocr_records'),
    where('status', '==', 'import'),
    limit(max)
  );
  const snap = await getDocs(q);

  let queued = 0, failed = 0;

  for (const d of snap.docs) {
    const ref = d.ref;
    const docId = d.id;
    let storagePath = d.data()?.storagePath;

    if (!storagePath) {
      console.warn('[forceIngestPending] skip: missing storagePath for', docId);
      failed++;
      continue;
    }

    // 🔒 ล็อกเอกสารด้วย transaction กันซ้ำรอบถัดไป
    const locked = await runTransaction(db, async (tx) => {
      const s = await tx.get(ref);
      const data = s.data();
      if (!data) return false;

      // เฉพาะรายการที่ยังรอ import เท่านั้น
      if (data.status !== 'import') return false;

      const now = Date.now();
      const exp = data?.clientIngestLock?.exp || 0;
      if (exp > now) return false; // มีล็อกอยู่ → ข้าม

      tx.update(ref, {
        clientIngestLock: { by: uid, exp: now + 60_000, at: serverTimestamp() },
        status: 'import_queued',
      });

      return true;
    }).catch(() => false);

    if (!locked) continue;

    // ทำ gcsPath ให้ถูก: ตัด gs://เดิม (ถ้ามี) แล้วประกอบกับ appspot bucket
    const clean = String(storagePath).replace(/^gs:\/\/[^/]+\//, '').replace(/^\/+/, '');
    const gcsPath = `gs://${FIREBASE_BUCKET}/${clean}`;

    try {
      const headers = {};
      if (idToken) headers.Authorization = `Bearer ${idToken}`;

      const body = { gcsPath, bankId: d.data()?.bankId || null };
      console.log('[forceIngestPending] POST', ingestEndpoint, 'body =', body);

      const res = await fetch(ingestEndpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });

      const txt = await res.text().catch(() => '');
      console.log('[forceIngestPending]', docId.slice(0, 8), res.status, res.ok, txt.slice(0, 160));

      if (res.ok) {
        queued++;
        // เคลียร์ล็อกแบบอ่อน ๆ (ฝั่ง server จะอัปเดตสถานะจริง เช่น ocr_done / posted)
        await updateDoc(ref, { clientIngestLock: null, lastQueueAt: serverTimestamp() });
      } else {
        failed++;
        // คืนสถานะให้ retry ได้
        await updateDoc(ref, {
          status: 'import',
          clientIngestLock: null,
          lastErrorAt: serverTimestamp(),
          lastError: `HTTP_${res.status}`,
        });
      }
    } catch (e) {
      failed++;
      await updateDoc(ref, {
        status: 'import',
        clientIngestLock: null,
        lastErrorAt: serverTimestamp(),
        lastError: String(e?.message || 'fetch_error'),
      }).catch(() => {});
      console.log('[forceIngestPending] error via', ingestEndpoint, e?.message);
    }
  }

  return { queued, failed };
}

export async function autoIngestOnLaunch() {
  return withSingleRunLock(async () => {
    const user = getAuth().currentUser;
    if (!user) return { ok: false, reason: 'not-signed-in' };

    const healthOk = await pingOcrServer();
    console.log('[Home] OCR server =', healthOk);

    const importRes = await autoImportNewSlips();
    const { queued, failed } = await forceIngestPending(50);

    return {
      ok: true,
      imported: Number(importRes?.imported || 0),
      queued,
      failed,
      healthOk,
    };
  });
}

export default { autoIngestOnLaunch };
