// server/server.js
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');

// ===== Imports ภายในโปรเจกต์ =====
const { normalize } = require('./lib/utils');
const { buildLinesFromAnnotations } = require('./lib/ocr');
const { detectBankSimple } = require('./lib/detectBank');
const { parseByBank } = require('./banks');

// ===== Firebase Admin =====
const keyFilePath = path.join(__dirname, 'firebase-admin-key.json');
const BUCKET_NAME = String(process.env.FIREBASE_STORAGE_BUCKET || 'appbanteukbill.firebasestorage.app')
  .replace(/^gs:\/\//, '')
  .trim();

let credential;
if (fs.existsSync(keyFilePath)) {
  credential = admin.credential.cert(require('./firebase-admin-key.json'));
} else {
  credential = admin.credential.applicationDefault();
}

admin.initializeApp({ credential, storageBucket: BUCKET_NAME });
const bucket = admin.storage().bucket(BUCKET_NAME);
const db = admin.firestore();

// ===== Google Vision =====
const vision = require('@google-cloud/vision');
const visionClient = new vision.ImageAnnotatorClient();

async function ocrDocumentFromBuffer(buffer) {
  const [result] = await visionClient.documentTextDetection({
    image: { content: buffer },
    imageContext: { languageHints: ['th', 'en'] },
  });
  return result || {};
}

// ===== Express setup =====
const app = express();
const upload = multer({ storage: multer.memoryStorage() });
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ===== Helpers =====
const SKIP_AUTH = process.env.SKIP_AUTH === '1';

async function verifyIdToken(req, res, next) {
  try {
    if (SKIP_AUTH) return next();
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) return res.status(401).json({ ok: false, error: 'No token' });
    const decoded = await admin.auth().verifyIdToken(token);
    req.user = decoded;
    next();
  } catch (e) {
    res.status(401).json({ ok: false, error: 'UNAUTHENTICATED: ' + e.message });
  }
}

function parseGcsPath(p) {
  const m = String(p || '').match(/^gs:\/\/([^/]+)\/(.+)$/);
  if (!m) throw new Error(`Bad gcsPath: ${p}`);
  return { bucket: m[1], path: m[2].replace(/^\/+/, '') };
}

function storageUrl(bucketName, filePath, token) {
  return `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodeURIComponent(filePath)}?alt=media&token=${token}`;
}

function extractFeeAndNote(text = '', lines = []) {
  const feeMatch = text.match(/ค่าธรรมเนียม[:\s]*([0-9,]+(?:\.[0-9]{1,2})?)/i) || text.match(/fee[:\s]*([0-9,]+(?:\.[0-9]{1,2})?)/i);
  const fee = feeMatch ? parseFloat(feeMatch[1].replace(/,/g, '')) : null;
  const noteMatch = text.match(/(หมายเหตุ|note|memo)[:\s-]*(.+)/i) || lines.find(l => /(หมายเหตุ|note|memo)/i.test(l.text || ''));
  const note = (noteMatch?.[2] || (typeof noteMatch === 'object' && noteMatch?.text ? noteMatch.text.replace(/(หมายเหตุ|note|memo)[:\s-]*/i, '') : '')).trim() || null;
  return { fee, note };
}

// ✅ Helper: บันทึก + อัปเดต
async function saveAndUpdate(uid, amount, parsed, note, bankId, fee, gcsPath, filePath) {
  if (!uid || !amount || amount <= 0) return;
  try {
    const txn = await db.collection('users').doc(uid).collection('transaction_records').add({
      type: 'expense',
      amount: -amount,
      note: note || '',
      txnDate: parsed?.txnDate || null,
      txnTime: parsed?.txnTime || null,
      bankId,
      senderName: parsed?.senderName || '',
      receiverName: parsed?.receiverName || '',
      fee: fee || 0,
      categoryId: null,
      recordStatus: 'ocr_auto',
      ocrRecordId: gcsPath,
      txnAt: admin.firestore.FieldValue.serverTimestamp(),
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    console.log('[save] ✅ txn:', txn.id);

    const ocr = await db.collection('ocr_records').where('storagePath', '==', filePath).limit(1).get();
    if (!ocr.empty) {
      await db.collection('ocr_records').doc(ocr.docs[0].id).update({
        status: 'processed',
        linkedTxnRecordId: txn.id,
        processedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      console.log('[save] ✅ ocr updated');
    }
  } catch (e) {
    console.warn('[save] ⚠️', e.message);
  }
}

// ===== Routes =====
app.get('/', (_req, res) => res.type('text').send('OK'));

app.get('/health', (_req, res) => res.json({ ok: true, bucket: bucket.name }));

app.get('/ingest', async (req, res) => {
  if (!SKIP_AUTH) return res.status(405).json({ ok: false, error: 'Use POST' });
  if (!req.query?.gcsPath) return res.status(400).json({ ok: false, error: 'Missing gcsPath' });
  req.body = { gcsPath: String(req.query.gcsPath), bankId: req.query.bankId || null };
  return app._router.handle(req, res, () => {}, 'post', '/ingest');
});

app.post('/ingest', verifyIdToken, async (req, res) => {
  try {
    const { gcsPath, bankId: hintBankId } = req.body || {};
    if (!gcsPath) return res.status(400).json({ ok: false, error: 'Missing gcsPath' });

    const { bucket: rawBucket, path } = parseGcsPath(gcsPath);
    const [buffer] = await admin.storage().bucket(rawBucket).file(path).download();

    const ocrRes = await ocrDocumentFromBuffer(buffer);
    const rawText = ocrRes?.fullTextAnnotation?.text || '';
    const text = normalize(rawText);
    const lines = buildLinesFromAnnotations((ocrRes?.textAnnotations || []).slice(1));

    const detectedBankId = await detectBankSimple(buffer, text, visionClient);
    const finalBankId = hintBankId || detectedBankId || 'generic';
    const parsedOut = await parseByBank({ bankId: finalBankId, ocr: { text, lines }, mode: 'both' });

    const { fee, note } = extractFeeAndNote(text, lines);
    const parsed = { ...parsedOut.parsed, fee: parsedOut.parsed?.fee ?? fee ?? null, note: parsedOut.parsed?.note ?? note ?? null };

    // ✅ บันทึก + อัปเดต (1 บรรทัด)
    await saveAndUpdate(req.user?.uid, parsed?.amount, parsed, note, finalBankId, fee, gcsPath, path);

    res.json({ ok: true, bankId: finalBankId, driverId: parsedOut.driverId || finalBankId, parsed, raw: { text: rawText, lineCount: lines.length } });
  } catch (e) {
    console.error('[ingest]', e.message);
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.post('/scan-receipt', verifyIdToken, upload.single('image'), async (req, res) => {
  try {
    if (!req.file?.buffer) return res.status(400).json({ ok: false, error: 'No image' });

    const buffer = req.file.buffer;
    const fileName = `slips/${Date.now()}-${uuidv4()}.jpg`;
    const token = uuidv4();

    await bucket.file(fileName).save(buffer, {
      contentType: req.file.mimetype || 'image/jpeg',
      resumable: false,
      gzip: true,
      metadata: { cacheControl: 'private', metadata: { firebaseStorageDownloadTokens: token } },
    });

    const ocrRes = await ocrDocumentFromBuffer(buffer);
    const rawText = ocrRes?.fullTextAnnotation?.text || '';
    const text = normalize(rawText);
    const lines = buildLinesFromAnnotations((ocrRes?.textAnnotations || []).slice(1));

    const detectedBankId = await detectBankSimple(buffer, text, visionClient);
    const finalBankId = req.body?.bankId || detectedBankId || 'generic';
    const parsedOut = await parseByBank({ bankId: finalBankId, ocr: { text, lines }, mode: 'both' });

    const { fee, note } = extractFeeAndNote(text, lines);
    const parsed = { ...parsedOut.parsed, fee: parsedOut.parsed?.fee ?? fee ?? null, note: parsedOut.parsed?.note ?? note ?? null };

    // ✅ บันทึก + อัปเดต (1 บรรทัด)
    const gcsPath = `gs://${BUCKET_NAME}/${fileName}`;
    await saveAndUpdate(req.user?.uid, parsed?.amount, parsed, note, finalBankId, fee, gcsPath, fileName);

    res.json({ ok: true, bankId: finalBankId, driverId: parsedOut.driverId || finalBankId, parsed, raw: { text: rawText, lineCount: lines.length }, image: { path: fileName, url: storageUrl(bucket.name, fileName, token) } });
  } catch (e) {
    console.error('[scan-receipt]', e.message);
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.use((err, _req, res, _next) => res.status(500).json({ ok: false, error: err.message }));

app.listen(PORT, () => console.log(`🚀 Port ${PORT}`));