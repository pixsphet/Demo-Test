// src/services/slipAutoImport.js
import { Platform, PermissionsAndroid } from "react-native";
import * as MediaLibrary from "expo-media-library";
// ใช้ legacy API เพื่อตัด warning + คงเมธอดเดิม
import * as FileSystem from "expo-file-system/legacy";
import CryptoJS from "crypto-js";
import auth from "@react-native-firebase/auth";
import {
  getFirestore, collection, query, where, limit, getDocs,
  setDoc, doc, serverTimestamp
} from "@react-native-firebase/firestore";
import storage from "@react-native-firebase/storage";

// 🔁 เปลี่ยนมาใช้ Hosting URL แทน Gateway/Run
const HOSTING_API_BASE = "https://appbanteukbill.web.app/api";
const INGEST_URL = `${HOSTING_API_BASE}/ingest`;
const HEALTH_URL = `${HOSTING_API_BASE}/health`;
const FIREBASE_BUCKET = "appbanteukbill.appspot.com"; // ชื่อ bucket จริงของ Firebase Storage

// 🔐 helper: POST พร้อมแนบ Firebase ID Token
async function authPost(url, body) {
  const user = auth().currentUser;
  if (!user) throw new Error("Not signed in");
  const idToken = await user.getIdToken();
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(body),
  });
  let data = null;
  try { data = await res.json(); } catch { /* ignore */ }
  return { status: res.status, ok: res.ok, data };
}

// ✅ mapping อัลบั้ม → bankId
const BANK_ALBUMS = ["KPlus", "SCB EASY", "Krungthai", "Bangkok Bank", "BBL"];
const BANK_MAP = { "KPlus":"kbank","SCB EASY":"scb","Krungthai":"ktb","Bangkok Bank":"bbl","BBL":"bbl" };

const L = (...a) => console.log("[slip-auto-import]", ...a);

// -----------------------------------------------------
// Permission
// -----------------------------------------------------
async function ensurePhotosPermission() {
  if (Platform.OS === "android" && Platform.Version >= 33) {
    const r = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.READ_MEDIA_IMAGES
    );
    if (r === PermissionsAndroid.RESULTS.GRANTED) return true;
  }
  if (Platform.OS === "android") {
    const r = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE
    );
    if (r === PermissionsAndroid.RESULTS.GRANTED) return true;
  }
  let perm = await MediaLibrary.getPermissionsAsync();
  if (perm.granted) return true;
  perm = await MediaLibrary.requestPermissionsAsync();
  return perm.granted === true;
}

// -----------------------------------------------------
// Helpers
// -----------------------------------------------------
async function resolveLocalFilePath(uriOrAsset) {
  if (typeof uriOrAsset === "object" && uriOrAsset?.uri) {
    const asset = uriOrAsset;
    if (asset.uri.startsWith("ph://")) {
      const info = await MediaLibrary.getAssetInfoAsync(asset);
      if (info?.localUri) return info.localUri.replace("file://", "");
      throw new Error("No localUri for iOS asset");
    }
    return asset.uri.replace("file://", "");
  }
  const uri = String(uriOrAsset || "");
  if (uri.startsWith("ph://")) throw new Error("Cannot read ph:// without asset info");
  return uri.startsWith("file://") ? uri.replace("file://", "") : uri;
}

async function readFileB64(uriOrAsset) {
  const path = await resolveLocalFilePath(uriOrAsset);
  const uri = path.startsWith("file://") ? path : `file://${path}`;
  return FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
}

function sha256(b64) {
  return CryptoJS.SHA256(CryptoJS.enc.Base64.parse(b64)).toString();
}

async function isDuplicate(db, uid, hash) {
  const snap = await getDocs(
    query(
      collection(db, "users", uid, "ocr_records"),
      where("sha256", "==", hash),
      limit(1)
    )
  );
  return !snap.empty;
}

const guessContentType = (fn = "") =>
  /png$/i.test(fn) ? "image/png"
  : /webp$/i.test(fn) ? "image/webp"
  : /heic|heif$/i.test(fn) ? "image/heic"
  : "image/jpeg";

// -----------------------------------------------------
// Ping server (ผ่าน Hosting → Functions)
// -----------------------------------------------------
export async function pingOcrServer() {
  try {
    const r = await fetch(HEALTH_URL, { method: "GET" });
    console.log("[ping] →", HEALTH_URL, r.ok);
    return !!r.ok;
  } catch {
    console.log("[ping] →", HEALTH_URL, false);
    return false;
  }
}

// -----------------------------------------------------
// Main
// -----------------------------------------------------
export async function autoImportNewSlips(
  limitPerAlbum = 50,
  recentsFallback = 120
) {
  const uid = auth().currentUser?.uid;
  if (!uid) return { imported: 0, error: "Not signed in" };

  const okPerm = await ensurePhotosPermission();
  if (!okPerm) return { imported: 0, error: "Photos permission denied" };

  const db = getFirestore();

  let imported = 0, skipped = 0;

  const processAsset = async (asset, albumLabel = "unknown") => {
    const filename = asset.filename || "slip.jpg";

    // 1) อ่านไฟล์ + ทำแฮช
    let b64;
    try {
      b64 = await readFileB64(asset);
    } catch (e) {
      L("read fail:", filename, e?.message || e);
      skipped++;
      return;
    }
    const hash = sha256(b64);

    // 2) เช็คซ้ำ Firestore
    if (await isDuplicate(db, uid, hash)) {
      L("dup skip", filename);
      skipped++;
      return;
    }

    // 3) อัปขึ้น Firebase Storage
    const storagePath = `slips/${uid}/${hash}.jpg`;
    const ctype = guessContentType(filename);
    try {
      const ref = storage().ref(storagePath);
      await ref.putString(b64, 'base64', {
        contentType: ctype,
        customMetadata: { ownerUid: uid, source: albumLabel, client: "app" },
      });
    } catch (e) {
      L("upload fail:", e?.message || e);
      skipped++;
      return;
    }

    // 4) เขียน ocr_records (เบื้องต้น)
    await setDoc(doc(db, "users", uid, "ocr_records", hash), {
      ownerUid: uid,
      storagePath,
      sha256: hash,
      source: albumLabel,
      bankId: BANK_MAP[albumLabel] || null,
      status: "import",
      image: { fileName: filename },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }, { merge: true });

    // 5) แจ้ง OCR ingest → Hosting URL (ส่ง gcsPath)
    try {
      const gcsPath = `gs://${FIREBASE_BUCKET}/${storagePath}`;
      const bankId = BANK_MAP[albumLabel] || undefined;
      const r = await authPost(INGEST_URL, { gcsPath, bankId });
      L("[ingest]", hash.slice(0,8), r.status, r.ok, "via", INGEST_URL,
        typeof r.data === "string" ? r.data.slice(0,120) : JSON.stringify(r.data || {}).slice(0,120));
      // TODO: ถ้าต้องอัปเดตสถานะ doc เพิ่มเมื่อ ingest ok ให้ทำที่นี่
    } catch (e) {
      console.warn("[slip-auto-import] ingest call failed:", e?.message || e);
    }

    imported++;
    L("imported", filename, "→", storagePath);
  };

  // 1) อัลบั้มธนาคาร
  try {
    const albums = await MediaLibrary.getAlbumsAsync();
    for (const title of BANK_ALBUMS) {
      const found = albums.find(a => (a.title || "").toLowerCase().includes(title.toLowerCase()));
      if (!found) continue;
      const res = await MediaLibrary.getAssetsAsync({
        album: found.id, first: limitPerAlbum, mediaType: ["photo"]
      });
      for (const asset of res.assets || []) {
        await processAsset(asset, title);
      }
    }
  } catch (e) {
    L("album scan error:", e?.message);
  }

  // 2) Fallback: Recents
  if (imported === 0 && recentsFallback > 0) {
    const res = await MediaLibrary.getAssetsAsync({
      first: recentsFallback, mediaType: ["photo"]
    });
    for (const asset of (res.assets || [])) {
      await processAsset(asset, "recents");
    }
  }

  return { imported, skipped };
}

export async function forceIngestOne(item) {
  // รองรับรูปแบบเดิม: ถ้ามี gcsPath แล้วใช้เลย, ถ้าไม่มีก็ประกอบจาก storagePath
  let gcsPath = item?.gcsPath;
  if (!gcsPath) {
    if (typeof item?.imageUrl === "string" && item.imageUrl.startsWith("gs://")) {
      gcsPath = item.imageUrl;
    } else if (item?.storagePath) {
      gcsPath = `gs://${FIREBASE_BUCKET}/${item.storagePath}`;
    }
  }
  if (!gcsPath) throw new Error("forceIngestOne: missing gcsPath / storagePath");

  const bankId = item?.bankId || undefined;
  const r = await authPost(INGEST_URL, { gcsPath, bankId });
  console.log('[forceIngest]', item.localId || item.id || 'n/a', r.status, r.ok, r.data);
  return r;
}

// ---- exports ----
export { autoImportNewSlips as importSlipsAuto };
export default { autoImportNewSlips, pingOcrServer, forceIngestOne };
