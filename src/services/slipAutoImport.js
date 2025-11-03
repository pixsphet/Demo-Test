// src/services/slipAutoImport.js
import { Platform, PermissionsAndroid } from "react-native";
import * as MediaLibrary from "expo-media-library";
// ใช้ตัว legacy ได้ ถ้าโปรเจกต์คุณตั้งแบบนี้ไว้
import * as FileSystem from "expo-file-system/legacy";
import CryptoJS from "crypto-js";
import { getAuth } from "@react-native-firebase/auth";
import {
  getFirestore, collection, query, where, limit, getDocs,
  setDoc, doc, serverTimestamp
} from "@react-native-firebase/firestore";
import {
  getStorage, ref, uploadString
} from "@react-native-firebase/storage";
// สำหรับ fallback ถ้าไม่มี uploadString
import storage from "@react-native-firebase/storage";

// ✅ ใช้ OCR Server URL จาก config
import { HEALTH_URL, INGEST_URL } from "../config/api";

const FIREBASE_BUCKET = "appbanteukbill.firebasestorage.app";

const L = (...a) => console.log("[slip-auto-import]", ...a);

// ให้แน่ใจว่า endpoint ลงท้าย /ingest (กันพลาดถ้าใส่ base มา)
const resolveIngestUrl = (u) => {
  if (!u) return "";
  const t = String(u).replace(/\/+$/, "");
  return /\/ingest$/.test(t) ? t : `${t}/ingest`;
};

// 🔐 helper: POST พร้อมแนบ Firebase ID Token
async function authPost(url, body) {
  const user = getAuth().currentUser;
  const headers = { 'Content-Type': 'application/json' };

  try {
    if (user) {
      // modular API ถูกต้อง
      const token = await getAuth().currentUser?.getIdToken(true);
      if (token) headers.Authorization = `Bearer ${token}`;
    }
  } catch (e) {
    // เซิร์ฟเวอร์เราตั้ง SKIP_AUTH=1 ไว้แล้ว → ถ้าเอา token ไม่ได้ให้ยิงแบบไม่ใส่ auth ได้
    console.log('[authPost] no token, sending without auth (SKIP_AUTH=1):', e?.message);
  }

  const finalUrl = resolveIngestUrl(url);
  const res = await fetch(finalUrl, { method: 'POST', headers, body: JSON.stringify(body) });

  let data = null;
  try { data = await res.json(); } catch {}
  console.log('[authPost] status:', res.status, 'ok:', res.ok, 'url:', finalUrl);
  return { status: res.status, ok: res.ok, data };
}

// ✅ mapping อัลบั้ม → bankId
const BANK_ALBUMS = ["KPlus", "SCB EASY", "Krungthai", "Bangkok Bank", "BBL"];
const BANK_MAP = { KPlus: "kbank", "SCB EASY": "scb", Krungthai: "ktb", "Bangkok Bank": "bbl", BBL: "bbl" };

// -----------------------------------------------------
// Permission
// -----------------------------------------------------
async function ensurePhotosPermission() {
  if (Platform.OS === "android" && Platform.Version >= 33) {
    const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.READ_MEDIA_IMAGES);
    if (r === PermissionsAndroid.RESULTS.GRANTED) return true;
  }
  if (Platform.OS === "android") {
    const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE);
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
  return FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
}

function sha256(b64) {
  return CryptoJS.SHA256(CryptoJS.enc.Base64.parse(b64)).toString();
}

async function isDuplicate(db, uid, hash) {
  const snap = await getDocs(
    query(collection(db, "users", uid, "ocr_records"), where("sha256", "==", hash), limit(1))
  );
  return !snap.empty;
}

const guessContentType = (fn = "") =>
  /png$/i.test(fn) ? "image/png"
  : /webp$/i.test(fn) ? "image/webp"
  : /heic|heif$/i.test(fn) ? "image/heic"
  : "image/jpeg";

// -----------------------------------------------------
// Ping server (ผ่าน OCR Server)
// -----------------------------------------------------
export async function pingOcrServer() {
  try {
    const r = await fetch(HEALTH_URL);
    console.log('[ping]', HEALTH_URL, r.ok, r.status);
    if (!r.ok) {
      const t = await r.text().catch(()=> '');
      console.log('[ping] body:', t.slice(0, 200));
    }
    return !!r.ok;
  } catch (e) {
    console.log('[ping]', HEALTH_URL, 'ERROR', e?.name, e?.message);
    return false;
  }
}
// -----------------------------------------------------
// Main
// -----------------------------------------------------
export async function autoImportNewSlips(limitPerAlbum = 50, recentsFallback = 120) {
  const auth = getAuth();
  const uid = auth.currentUser?.uid;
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
      const storageMod = getStorage();
      const storageRef = ref(storageMod, storagePath);
      try {
        // RNFB v23+ (ที่ expose uploadString)
        await uploadString(storageRef, b64, "base64", {
          contentType: ctype,
          customMetadata: { ownerUid: uid, source: albumLabel, client: "app" },
        });
      } catch (e) {
        // Fallback สำหรับบางเวอร์ชันที่ไม่มี uploadString
        await storage().ref(storagePath).putString(b64, "base64", {
          contentType: ctype,
          customMetadata: { ownerUid: uid, source: albumLabel, client: "app" },
        });
      }
    } catch (e) {
      L("upload fail:", e?.message || e);
      skipped++;
      return;
    }

    // 4) เขียน ocr_records (เบื้องต้น)
    await setDoc(
      doc(db, "users", uid, "ocr_records", hash),
      {
        ownerUid: uid,
        storagePath,            // <— ใช้ path เดียวกับที่อัปโหลด
        sha256: hash,
        source: albumLabel,
        bankId: BANK_MAP[albumLabel] || null,
        status: "import",       // <— ให้ forceIngest เจอ
        image: { fileName: filename },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    // 5) แจ้ง OCR ingest
    try {
      const clean = String(storagePath).replace(/^gs:\/\/[^/]+\//, "").replace(/^\/+/, "");
      const gcsPath = `gs://${FIREBASE_BUCKET}/${clean}`;
      const bankId = BANK_MAP[albumLabel] || undefined;
      const r = await authPost(INGEST_URL, { gcsPath, bankId: bankId || null, uid, docId: hash, });
      L(
        "[ingest]",
        hash.slice(0, 8),
        r.status,
        r.ok,
        "via",
        resolveIngestUrl(INGEST_URL),
        typeof r.data === "string" ? r.data.slice(0, 120) : JSON.stringify(r.data || {}).slice(0, 120)
      );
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
      const found = albums.find((a) => (a.title || "").toLowerCase().includes(title.toLowerCase()));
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
    const res = await MediaLibrary.getAssetsAsync({ first: recentsFallback, mediaType: ["photo"] });
    for (const asset of res.assets || []) {
      await processAsset(asset, "recents");
    }
  }

  return { imported, skipped };
}

export async function forceIngestOne(item) {
  let gcsPath = item?.gcsPath;
  if (!gcsPath) {
    if (typeof item?.imageUrl === 'string' && item.imageUrl.startsWith('gs://')) {
      gcsPath = item.imageUrl;
    } else if (item?.storagePath) {
      const clean = String(item.storagePath).replace(/^gs:\/\/[^/]+\//, '').replace(/^\/+/, '');
      gcsPath = `gs://${FIREBASE_BUCKET}/${clean}`;
    }
  }
  if (!gcsPath) throw new Error('forceIngestOne: missing gcsPath / storagePath');

  const bankId = item?.bankId || undefined;

  // ✅ ส่งแค่นี้พอ (อย่าส่ง uid/docId)
  const r = await authPost(INGEST_URL, { gcsPath, bankId });
  console.log('[forceIngest]', item.localId || item.id || 'n/a', r.status, r.ok, r.data);
  return r;
}


// ---- exports ----
export { autoImportNewSlips as importSlipsAuto };
export default { autoImportNewSlips, pingOcrServer, forceIngestOne };
