// src/services/ocr/processSlipService.js
/**
 * Service สำหรับ:
 * 1. ดึงรูปจากเครื่อง (local)
 * 2. Upload ไป Firebase Storage
 * 3. บันทึก metadata ลง users/{uid}/ocr_records (status=import)
 * 4. เรียก OCR Server (Cloud Run)
 * 5. บันทึก users/{uid}/transaction_records
 */

import { launchImageLibrary } from 'react-native-image-picker';
import {
  getStorage,
  ref,
  uploadString,
  getDownloadURL,
} from '@react-native-firebase/storage';
import {
  getFirestore,
  collection,
  addDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from '@react-native-firebase/firestore';
import { getAuth } from '@react-native-firebase/auth';

// ============================================
// Configuration
// ============================================
const REQUEST_TIMEOUT = 60000; // 60s
import { SCAN_URL } from '../../config/api'; // ควรเป็น .../scan-receipt

// ใช้ AbortController ทำ timeout ที่ทำงานจริง
async function fetchWithTimeout(url, options = {}, timeoutMs = 30000) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(t);
  }
}

// ============================================
// 1️⃣ Get Local Image (from device)
// ============================================
export const getLocalImage = async () => {
  try {
    console.log('[OCR] Getting local image...');

    return new Promise((resolve, reject) => {
      launchImageLibrary(
        {
          mediaType: 'photo',
          quality: 0.8,
          selectionLimit: 1,
          includeBase64: false,
        },
        (response) => {
          if (response.didCancel) {
            console.log('[OCR] Image pick cancelled');
            resolve(null);
          } else if (response.errorCode) {
            reject(new Error(`Error: ${response.errorMessage}`));
          } else if (response.assets && response.assets.length > 0) {
            const imageUri = response.assets[0].uri;
            console.log('[OCR] ✅ Image selected:', imageUri);
            resolve(imageUri);
          } else {
            reject(new Error('No image selected'));
          }
        }
      );
    });
  } catch (error) {
    console.error('[OCR] ❌ Error getting image:', error.message);
    throw error;
  }
};

// ============================================
// 2️⃣ Upload to Firebase Storage
// ============================================
export const uploadToFirebaseStorage = async (imageUri, uid) => {
  try {
    if (!uid) throw new Error('User not authenticated');
    if (!imageUri) throw new Error('No image URI provided');

    console.log('[OCR] Uploading to Firebase Storage...');

    // ดึงไฟล์แล้วอ่านเป็น base64
    const response = await fetch(imageUri);
    const blob = await response.blob();

    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = async () => {
        try {
          const base64Data = reader.result.split(',')[1];

          const timestamp = Date.now();
          const filename = `slip-${timestamp}.jpg`;

          const storage = getStorage();
          const storageRef = ref(storage, `users/${uid}/slips/${filename}`);

          console.log(`[OCR] Uploading ${filename}...`);
          await uploadString(storageRef, base64Data, 'base64', {
            contentType: 'image/jpeg',
          });

          const downloadURL = await getDownloadURL(storageRef);

          const imageInfo = {
            filename,
            // ✅ path ที่จะใช้เป็น storagePath ให้ฝั่ง ingest
            path: `users/${uid}/slips/${filename}`,
            downloadURL,
            size: blob.size,
          };

          console.log(`[OCR] ✅ Uploaded: ${filename}`);
          console.log(`[OCR] URL: ${downloadURL}`);

          resolve(imageInfo);
        } catch (error) {
          console.error('[OCR] ❌ FileReader/Upload error:', error.message);
          reject(error);
        }
      };

      reader.onerror = () => {
        console.error('[OCR] ❌ Failed to read file');
        reject(new Error('Failed to read file'));
      };

      reader.readAsDataURL(blob);
    });
  } catch (error) {
    console.error('[OCR] ❌ Storage upload error:', error.message);
    throw error;
  }
};

// ============================================
// 3️⃣ Save to users/{uid}/ocr_records (status=import)
// ============================================
export const saveToOCRRecords = async (imageInfo, uid) => {
  try {
    if (!uid) throw new Error('User not authenticated');
    if (!imageInfo) throw new Error('No image info provided');

    console.log('[OCR] Saving to users/{uid}/ocr_records...');

    const db = getFirestore();

    const ocrRecord = {
      userId: uid,

      // ✅ ให้ Auto-Ingest เจอ: ต้องเป็น 'import'
      status: 'import', // import | processing | completed | failed

      // ✅ storagePath ที่ root (forceIngestPending จะอ่านจากฟิลด์นี้)
      storagePath: imageInfo.path,

      // เก็บเมตาไว้ใน image
      image: {
        path: imageInfo.path,
        url: imageInfo.downloadURL,
        filename: imageInfo.filename,
        size: imageInfo.size,
      },

      createdAt: serverTimestamp(),
      processedAt: null,
      result: null,
      error: null,
    };

    // ✅ บันทึกเป็น subcollection ของผู้ใช้
    const docRef = await addDoc(
      collection(db, 'users', uid, 'ocr_records'),
      ocrRecord
    );

    console.log(`[OCR] ✅ Saved to ocr_records: ${docRef.id}`);

    return {
      id: docRef.id,
      ...ocrRecord,
    };
  } catch (error) {
    console.error('[OCR] ❌ Error saving to ocr_records:', error.message);
    throw error;
  }
};

// ============================================
// 4️⃣ Call OCR Server (Cloud Run)
// ============================================
export const callOCRServer = async (imageUri, uid) => {
  try {
    if (!uid) throw new Error('User not authenticated');
    if (!imageUri) throw new Error('No image URI provided');

    console.log('[OCR] Calling OCR Server...');
    console.log('[OCR] Server URL:', SCAN_URL);

    // Get image blob
    const response = await fetch(imageUri);
    const blob = await response.blob();

    // เตรียม FormData
    const formData = new FormData();
    formData.append('image', blob, {
      name: 'receipt.jpg',
      type: 'image/jpeg',
    });
    formData.append('uid', uid);
    formData.append('mode', 'both'); // raw + parsed

    // แนบ Firebase ID Token (กรณี Cloud Run ไม่เปิด public)
    let idToken = null;
    try {
      idToken = await getAuth().currentUser?.getIdToken(true);
    } catch (e) {
      // ไม่บังคับ ถ้า Cloud Run เปิด unauthenticated
      console.log('[OCR] skip attaching token:', e?.message);
    }

    console.log('[OCR] Sending request to OCR Server...');

    const ocrResponse = await fetchWithTimeout(
      SCAN_URL,
      {
        method: 'POST',
        headers: idToken
          ? { Authorization: `Bearer ${idToken}` }
          : undefined,
        body: formData,
      },
      REQUEST_TIMEOUT
    );

    if (!ocrResponse.ok) {
      throw new Error(`OCR Server error: ${ocrResponse.status} ${ocrResponse.statusText}`);
    }

    const data = await ocrResponse.json();

    console.log('[OCR] ✅ OCR Server responded');
    console.log('[OCR] Status:', ocrResponse.status);
    console.log('[OCR] Bank:', data.bankId);
    console.log('[OCR] Amount:', data.parsed?.amount);
    console.log('[OCR] Date:', data.parsed?.txnDate);

    if (!data.ok) {
      throw new Error(data.error || 'OCR processing failed');
    }

    return data;
  } catch (error) {
    console.error('[OCR] ❌ OCR Server error:', error.message);
    throw error;
  }
};

// ============================================
// 5️⃣ Save to users/{uid}/transaction_records
// ============================================
export const saveToTransactionRecords = async (ocrResult, imageInfo, uid) => {
  try {
    if (!uid) throw new Error('User not authenticated');
    if (!ocrResult) throw new Error('No OCR result provided');

    console.log('[OCR] Saving to transaction_records...');

    const db = getFirestore();

    const amt = Number(ocrResult.parsed?.amount || 0);
    const isIncome = amt > 0;

    const transactionRecord = {
      // Core transaction data
      type: isIncome ? 'income' : 'expense',
      amount: Math.abs(amt),
      note: ocrResult.parsed?.senderName || '',

      status: 'completed',

      // Parsed OCR fields
      parsed: {
        amount: ocrResult.parsed?.amount ?? null,
        txnDate: ocrResult.parsed?.txnDate ?? null,
        txnTime: ocrResult.parsed?.txnTime ?? null,
        senderName: ocrResult.parsed?.senderName ?? null,
        receiverName: ocrResult.parsed?.receiverName ?? null,
      },

      // OCR source info
      source: {
        mode: 'ocr',
        bankId: ocrResult.bankId || null,
        driverId: ocrResult.driverId || null,
        recordId: ocrResult.docId || null,
      },

      // Image attachment
      attachment: {
        downloadUrl: imageInfo.downloadURL,
        storagePath: imageInfo.path,
        filename: imageInfo.filename,
      },

      // Raw OCR data
      rawText: ocrResult.raw?.text ?? null,
      ocr: {
        bankId: ocrResult.bankId || null,
        driverId: ocrResult.driverId || null,
        lineCount: ocrResult.raw?.lineCount || 0,
      },

      // Timestamps
      txnAt: serverTimestamp(),
      txnDate: ocrResult.parsed?.txnDate ?? null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      processedAt: serverTimestamp(),

      // Metadata
      userId: uid,
    };

    const docRef = await addDoc(
      collection(getFirestore(), 'users', uid, 'transaction_records'),
      transactionRecord
    );

    console.log(`[OCR] ✅ Saved to transaction_records: ${docRef.id}`);

    return {
      id: docRef.id,
      ...transactionRecord,
    };
  } catch (error) {
    console.error('[OCR] ❌ Error saving to transaction_records:', error.message);
    throw error;
  }
};

// ============================================
// Main Function: Process Slip (All Steps)
// ============================================
export const processSlip = async (uid, onProgress = null) => {
  try {
    console.log('\n');
    console.log('═══════════════════════════════════════════════');
    console.log('🚀 Starting OCR Process');
    console.log('═══════════════════════════════════════════════\n');

    if (!uid) throw new Error('User ID required');

    // Step 1: Get image
    console.log('━━━ STEP 1: GET IMAGE ━━━');
    onProgress?.({ step: 1, status: 'Getting image...' });
    const imageUri = await getLocalImage();
    if (!imageUri) {
      console.log('[OCR] Process cancelled by user');
      return { success: false, error: 'Process cancelled' };
    }

    // Step 2: Upload to Storage
    console.log('\n━━━ STEP 2: UPLOAD TO STORAGE ━━━');
    onProgress?.({ step: 2, status: 'Uploading image...' });
    const imageInfo = await uploadToFirebaseStorage(imageUri, uid);

    // Step 3: Save to ocr_records (status=import)
    console.log('\n━━━ STEP 3: SAVE TO OCR_RECORDS ━━━');
    onProgress?.({ step: 3, status: 'Saving metadata...' });
    const ocrRecord = await saveToOCRRecords(imageInfo, uid);

    // Step 4: Call OCR Server
    console.log('\n━━━ STEP 4: CALL OCR SERVER ━━━');
    onProgress?.({ step: 4, status: 'Processing with OCR...' });
    const ocrResult = await callOCRServer(imageUri, uid);

    // Step 5: Save to transaction_records
    console.log('\n━━━ STEP 5: SAVE TO TRANSACTION_RECORDS ━━━');
    onProgress?.({ step: 5, status: 'Saving transaction...' });
    const transaction = await saveToTransactionRecords(ocrResult, imageInfo, uid);

    // (ทางเลือก) อัปเดตสถานะ ocr_record ให้สมบูรณ์
    try {
      await updateDoc(
        doc(getFirestore(), 'users', uid, 'ocr_records', ocrRecord.id),
        {
          status: 'completed',
          processedAt: serverTimestamp(),
          result: {
            bankId: ocrResult.bankId ?? null,
            amount: ocrResult.parsed?.amount ?? null,
            txnDate: ocrResult.parsed?.txnDate ?? null,
            txnTime: ocrResult.parsed?.txnTime ?? null,
          },
          transactionId: transaction.id,
          updatedAt: serverTimestamp(),
        }
      );
    } catch (e) {
      console.log('[OCR] update ocr_record status failed:', e?.message);
    }

    // Done!
    console.log('\n═══════════════════════════════════════════════');
    console.log('✅✅✅ PROCESS COMPLETE! ✅✅✅');
    console.log('═══════════════════════════════════════════════');
    console.log('Amount:', ocrResult.parsed?.amount);
    console.log('Date:', ocrResult.parsed?.txnDate);
    console.log('From:', ocrResult.parsed?.senderName);
    console.log('To:', ocrResult.parsed?.receiverName);
    console.log('═══════════════════════════════════════════════\n');

    onProgress?.({ step: 6, status: 'Done!' });

    return {
      success: true,
      data: {
        ocrRecord,
        transaction,
        ocrResult,
      },
    };
  } catch (error) {
    console.error('\n═══════════════════════════════════════════════');
    console.error('❌❌❌ ERROR ❌❌❌');
    console.error('═══════════════════════════════════════════════');
    console.error('Error:', error.message);
    console.error('═══════════════════════════════════════════════\n');

    onProgress?.({ step: 0, status: 'Error', error: error.message });

    return {
      success: false,
      error: error.message,
    };
  }
};

export default {
  getLocalImage,
  uploadToFirebaseStorage,
  saveToOCRRecords,
  callOCRServer,
  saveToTransactionRecords,
  processSlip,
};
