// src/services/firebase/callEnsureUserAccount.js
import { httpsCallable } from '@react-native-firebase/functions';
import { functionsASIA, functionsUS } from './index';

export const callEnsureUserAccount = async () => {
  const tries = [
    { name: 'asia-southeast1', fn: functionsASIA() },
    { name: 'us-central1', fn: functionsUS() },
  ];
  for (const t of tries) {
    try {
      const ensure = httpsCallable(t.fn, 'ensureUserAccount');
      const { data } = await ensure({ mode: 'all_off' });
      console.log('ensureUserAccount OK at', t.name);
      return data;
    } catch (e) {
      const msg = (e?.code || '') + ' ' + (e?.message || '');
      console.log('ensureUserAccount fail at', t.name, msg);
      if (!msg.includes('NOT_FOUND') && !msg.includes('functions/not-found')) throw e;
    }
  }
  throw new Error('FUNCTIONS_ERROR: ensureUserAccount NOT_FOUND on all regions');
};
