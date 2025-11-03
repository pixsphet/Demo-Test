// src/services/firebase/index.js
import { getAuth } from '@react-native-firebase/auth';
import { getFirestore } from '@react-native-firebase/firestore';
import { getFunctions } from '@react-native-firebase/functions';

// react-native-firebase จะอ่าน config จาก google-services.json ให้เอง
let _auth, _db, _functionsASIA, _functionsUS;

try {
  _auth = getAuth();
} catch (e) {
  console.warn('[Firebase] Auth not ready:', e.message);
  _auth = null;
}

try {
  _db = getFirestore();
} catch (e) {
  console.warn('[Firebase] Firestore not ready:', e.message);
  _db = null;
}

try {
  _functionsASIA = getFunctions(undefined, 'asia-southeast1');
} catch (e) {
  console.warn('[Firebase] Functions ASIA not ready:', e.message);
  _functionsASIA = null;
}

try {
  _functionsUS = getFunctions(undefined, 'us-central1');
} catch (e) {
  console.warn('[Firebase] Functions US not ready:', e.message);
  _functionsUS = null;
}

// Lazy getters ที่ retry ถ้ายังไม่ ready
export const auth = () => {
  if (!_auth) {
    try {
      _auth = getAuth();
    } catch (e) {
      throw new Error(`Firebase Auth not available: ${e.message}. Make sure native modules are linked and app is rebuilt.`);
    }
  }
  return _auth;
};

export const db = () => {
  if (!_db) {
    try {
      _db = getFirestore();
    } catch (e) {
      throw new Error(`Firebase Firestore not available: ${e.message}. Make sure native modules are linked and app is rebuilt.`);
    }
  }
  return _db;
};

export const functionsASIA = () => {
  if (!_functionsASIA) {
    try {
      _functionsASIA = getFunctions(undefined, 'asia-southeast1');
    } catch (e) {
      throw new Error(`Firebase Functions ASIA not available: ${e.message}`);
    }
  }
  return _functionsASIA;
};

export const functionsUS = () => {
  if (!_functionsUS) {
    try {
      _functionsUS = getFunctions(undefined, 'us-central1');
    } catch (e) {
      throw new Error(`Firebase Functions US not available: ${e.message}`);
    }
  }
  return _functionsUS;
};
