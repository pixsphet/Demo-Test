// src/services/ocr/autoIngestOnLaunch.js
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAuth } from '@react-native-firebase/auth';
import { getFirestore, collection, query, where, limit, getDocs } from '@react-native-firebase/firestore';
import { autoImportNewSlips, pingOcrServer } from '../../services/slipAutoImport';

// ✅ ใช้ Cloud Run URL โดยตรง (ไม่ใช่ API Gateway)
const CLOUD_RUN_URL = 'https://ocr-server-754268474367.asia-southeast1.run.app/ingest';

const RUN_LOCK_KEY = 'autoIngest:lock';
const RUN_LOCK_TTL_MS = 20_000;

async function withSingleRunLock(fn) {
  const now = Date.now();
  try {
    const raw = await AsyncStorage.getItem(RUN_LOCK_KEY);
    if (raw && JSON.parse(raw)?.exp > now) return { ok: true, locked: true };
  } catch {}
  await AsyncStorage.setItem(RUN_LOCK_KEY, JSON.stringify({ exp: now + RUN_LOCK_TTL_MS }));
  try { return await fn(); }
  finally { await AsyncStorage.removeItem(RUN_LOCK_KEY); }
}

/**
 * ✅ แก้ไข: ใช้ Cloud Run URL + Firebase ID Token
 */
async function forceIngestPending(max = 50) {
  const auth = getAuth();
  const uid = auth.currentUser?.uid;
  
  if (!uid) return { queued: 0, failed: 0 };
  
  // ✅ ดึง Firebase ID Token
  let idToken = null;
  try {
    idToken = await auth.currentUser.getIdToken(true);
    console.log('[forceIngestPending] Got idToken:', idToken?.slice(0, 20) + '...');
  } catch (e) {
    console.error('[forceIngestPending] Failed to get idToken:', e?.message);
    return { queued: 0, failed: 0 };
  }

  const db = getFirestore();

  const snap = await getDocs(
    query(
      collection(db, 'users', uid, 'ocr_records'),
      where('status', '==', 'import'),
      limit(max)
    )
  );

  let queued = 0, failed = 0;
  for (const d of snap.docs) {
    const docId = d.id;
    
    try {
      // ✅ ใช้ Cloud Run URL โดยตรง (ไม่ใช่ OCR_INGEST_URLS)
      const res = await fetch(CLOUD_RUN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,  // ← Firebase token
        },
        body: JSON.stringify({ uid, docId }),
      });
      
      const txt = await res.text().catch(() => '');
      console.log(
        '[forceIngestPending]',
        docId.slice(0, 8),
        res.status,
        res.ok,
        'via',
        CLOUD_RUN_URL,
        txt.slice(0, 120)
      );
      
      if (res.ok) {
        queued++;
      } else {
        failed++;
      }
    } catch (e) {
      console.log('[forceIngestPending] error via', CLOUD_RUN_URL, e?.message);
      failed++;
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

    return { ok: true, imported: importRes.imported, queued, failed, healthOk };
  });
}

export default { autoIngestOnLaunch };