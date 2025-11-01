// src/config/api.js
/*
export const OCR_BASE_URLS = [
  'https://ocr-server-tqtzutnxda-as.a.run.app',
  'https://ocr-server-754268474367.asia-southeast1.run.app',
];

// ใช้เป็น “ชุด URL”
export const OCR_HEALTH_URLS = OCR_BASE_URLS.map(b => `${b}/health`);
export const OCR_INGEST_URLS = OCR_BASE_URLS.map(b => `${b}/ingest`);
export const OCR_UPLOAD_URLS = OCR_BASE_URLS.map(b => `${b}/upload`);

// เผื่อโค้ดเดิมที่อ้าง “ตัวเดียว”
export const OCR_HEALTH_URL = OCR_HEALTH_URLS[0];
export const OCR_INGEST_URL = OCR_INGEST_URLS[0];
export const OCR_UPLOAD_URL = OCR_UPLOAD_URLS[0];

// src/config/api.js
export const OCR_GATEWAY = 'https://ocr-gateway2-9mi7z3lr.an.gateway.dev';
export const OCR_INGEST_URLS = [`${OCR_GATEWAY}/ingest`];

// ถ้าคุณใส่ /health ใน openapi.yaml ไว้ด้วย ให้เปิดไว้ด้วย (ไม่ใส่ก็ไม่เป็นไร)
export const OCR_HEALTH_URLS = [`${OCR_GATEWAY}/health`];
*/
// src/config/api.js
export const HOSTING_API_BASE = 'https://appbanteukbill.web.app/api';
export const INGEST_URL = `${HOSTING_API_BASE}/ingest`;
export const HEALTH_URL = `${HOSTING_API_BASE}/health`;

