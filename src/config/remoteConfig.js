// src/config/remoteConfig.js
import { getApp } from '@react-native-firebase/app';
import {
  getRemoteConfig,
  setConfigSettings,
  setDefaults,
  fetchAndActivate,
  getValue,
} from '@react-native-firebase/remote-config';
import {
  OCR_HEALTH_URLS as HEALTH_DEFAULTS,
  OCR_INGEST_URLS as INGEST_DEFAULTS,
} from './api';

const safeJson = (s) => { try { const v = JSON.parse(s); return Array.isArray(v) ? v : []; } catch { return []; } };

export async function initRemoteConfig() {
  const app = getApp();
  const rc = getRemoteConfig(app);

  // โหมด dev: ดึงค่าถี่ ๆ
  await setConfigSettings(rc, { minimumFetchIntervalMillis: 0 });

  // กันค่า RC หาย: ตั้งค่า default จากไฟล์ api.js
  await setDefaults(rc, {
    OCR_HEALTH_URLS: JSON.stringify(HEALTH_DEFAULTS),
    OCR_INGEST_URLS: JSON.stringify(INGEST_DEFAULTS),
  });

  await fetchAndActivate(rc);
}

export function getOcrHealthUrls() {
  const rc = getRemoteConfig(getApp());
  const arr = safeJson(getValue(rc, 'OCR_HEALTH_URLS').asString());
  return arr.length ? arr : HEALTH_DEFAULTS;
}

export function getOcrIngestUrls() {
  const rc = getRemoteConfig(getApp());
  const arr = safeJson(getValue(rc, 'OCR_INGEST_URLS').asString());
  return arr.length ? arr : INGEST_DEFAULTS;
}
