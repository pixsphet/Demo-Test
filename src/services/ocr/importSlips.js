// src/services/ocr/importSlips.js
import { OCR_UPLOAD_URL } from "../config/api";
import { getAuth } from "@react-native-firebase/auth";
import { OCR_UPLOAD_URL } from "../../config/api";

/** đo đo đo: หา content-type จากชื่อไฟล์ */
const guessContentType = (fn = "") =>
  /png$/i.test(fn) ? "image/png"
  : /webp$/i.test(fn) ? "image/webp"
  : /heic|heif$/i.test(fn) ? "image/heic"
  : "image/jpeg";

const safeName = (s = "slip.jpg") => String(s).replace(/[^\w.\-]/g, "_");

/**
 * อัปโหลดรูปไปที่ OCR Server (Cloud Run)
 * - localUri: file:///....jpg
 * - filename: ชื่อไฟล์ต้นฉบับ (optional)
 * - extra: { sha256, source } ส่ง metadata เพิ่มเติมไปกับ request
 */
export async function uploadSlipToServer(localUri, filename = "slip.jpg", extra = {}) {
  const uid = getAuth().currentUser?.uid;
  if (!uid) throw new Error("Not signed in");

  // FormData แบบ React Native: อย่าตั้ง header Content-Type เอง ให้ RN ใส่ boundary อัตโนมัติ
  const form = new FormData();
  form.append("file", {
    uri: localUri,
    name: safeName(filename),
    type: guessContentType(filename),
  });
  // metadata (ฝั่ง server อ่านจาก req.body)
  form.append("ownerUid", uid);
  if (extra.sha256) form.append("sha256", extra.sha256);
  if (extra.source) form.append("source", extra.source);
  form.append("client", "app"); // เผื่อ tag ฝั่ง server/logs

  const res = await fetch(OCR_UPLOAD_URL, {
    method: "POST",
    body: form,
  });

  // ถ้า server ส่ง error กลับมา
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`UPLOAD_FAILED ${res.status}: ${text || res.statusText}`);
  }
  return await res.json();
}

export default { uploadSlipToServer };
