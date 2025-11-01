// src/services/accounts.js
import {
  getFirestore,
  collection, doc, getDocs,
  writeBatch, runTransaction, serverTimestamp
} from '@react-native-firebase/firestore';
import { BANKS } from '../constants/banks';

const db = getFirestore();

export async function ensureUserAccounts(uid) {
  const colRef = collection(db, 'users', uid, 'accounts');
  const snap = await getDocs(colRef);
  const existing = new Set(snap.docs.map(d => d.id));

  const batch = writeBatch(db);
  let ops = 0;

  (BANKS || []).forEach((b, idx) => {
    const id = b?.id || b?.bankId || b?.name;
    if (!id || existing.has(id)) return;
    batch.set(doc(db, 'users', uid, 'accounts', id), {
      bankId: id,
      name: b?.name || id,
      icon_key: id,
      is_active: true,
      order_index: idx,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
    ops++;
  });

  if (ops > 0) await batch.commit();
}

export async function setAccountActive(uid, bankId, active) {
  const ref = doc(db, 'users', uid, 'accounts', bankId);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      tx.set(ref, {
        bankId,
        name: bankId,
        icon_key: bankId,
        is_active: !!active,
        order_index: 999,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    } else {
      tx.update(ref, {
        is_active: !!active,
        updated_at: serverTimestamp(),
      });
    }
  });
}
