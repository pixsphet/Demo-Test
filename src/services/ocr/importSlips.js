// src/services/ocr/importSlips.js
import { getAuth } from "@react-native-firebase/auth";
import { OCR_UPLOAD_URL } from "../../config/api"; // ✅ ใช้อันเดียวให้ชัดเจน
import * as FileSystem from "expo-file-system/legacy";
import CryptoJS from "crypto-js";

/** คำนวณ SHA-256 จากเนื้อไฟล์ (base64) */
async function computeFileHash(localUri) {
  const path = String(localUri || '').replace(/^file:\/\//, '');
  const b64 = await FileSystem.readAsStringAsync(path, { encoding: FileSystem.EncodingType.Base64 });
  return CryptoJS.SHA256(b64).toString(CryptoJS.enc.Hex);
}

/** đo đo đo: หา content-type จากชื่อไฟล์ */
const guessContentType = (fn = "") =>
  /png$/i.test(fn) ? "image/png"
  : /webp$/i.test(fn) ? "image/webp"
  : /heic|heif$/i.test(fn) ? "image/heic"
  : "image/jpeg";

const safeName = (s = "slip.jpg") => String(s).replace(/[^\w.\-]/g, "_");

/**
 * อัปโหลดรูปไปที่ OCR Server (Cloud Run) แบบ idempotent
 * - ใส่ Authorization: Bearer <idToken>
 * - ใส่ X-Idempotency-Key: <sha256 ของไฟล์>
 * - form-data ไม่ต้องตั้ง Content-Type เอง ให้ RN ใส่ boundary
 */
export async function uploadSlipToServer(localUri, filename = "slip.jpg", extra = {}) {
  const uid = getAuth().currentUser?.uid;
  if (!uid) throw new Error("Not signed in");

  const idToken = await getAuth().currentUser.getIdToken(true).catch(() => null);

  // ถ้า caller ไม่ได้ส่ง sha256 มา คำนวณเอง
  const sha256 = extra.sha256 || (await computeFileHash(localUri));

  const form = new FormData();
  form.append("file", {
    uri: localUri,
    name: safeName(filename),
    type: guessContentType(filename),
  });

  // metadata (ฝั่ง server อ่านจาก req.body / fields)
  form.append("ownerUid", uid);
  form.append("sha256", sha256);
  if (extra.source) form.append("source", extra.source);
  form.append("client", "app");

  const headers = {
    'X-Idempotency-Key': sha256,
  };
  if (idToken) headers['Authorization'] = `Bearer ${idToken}`;

  const res = await fetch(OCR_UPLOAD_URL, {
    method: "POST",
    headers,
    body: form,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`UPLOAD_FAILED ${res.status}: ${text || res.statusText}`);
  }
  return await res.json();
}

export default { uploadSlipToServer };
