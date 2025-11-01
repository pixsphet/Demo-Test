// src/screens/AddListScreen.js
import React, { useEffect, useMemo, useState } from 'react';
import {
  View, Text, TouchableOpacity, TextInput, StyleSheet, Image,
  Alert, ActivityIndicator, ScrollView, Platform,
  Modal, Pressable
} from 'react-native';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import { getAuth } from '@react-native-firebase/auth';
import {
  getFirestore, collection, doc, addDoc, setDoc, getDoc, updateDoc, serverTimestamp
} from '@react-native-firebase/firestore';
import {
  getStorage, ref as storageRef, getDownloadURL, uploadString
} from '@react-native-firebase/storage';
import { launchImageLibrary } from 'react-native-image-picker';
import { useTheme } from '../theme/ThemeProvider';

import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, CATEGORY_BY_ID } from '../constants/categories';

// ===== OCR server URL (ตั้งค่าใน .env แล้วนำมาใส่ตรงนี้ หรือเปลี่ยนเป็น import จาก config/@env ได้) =====
const OCR_SERVER_URL = ''; // e.g. 'https://<your-cloud-run-domain>/ocr/parse'

// ===== helper วันที่ =====
const toYMDLocal = (d = new Date()) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

// ✅ แปลง YYYY-MM-DD เป็น "วัน. dd เดือนย่อ ปีค.ศ"
const formatDisplayDate = (ymdStr) => {
  if (!ymdStr) return 'ไม่พบวันที่';
  const [y, m, d] = ymdStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  
  const dayShort = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'][date.getDay()];
  const monthShort = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'][m - 1];
  const yearAD = y;
  const dayStr = String(d).padStart(2, '0');
  
  return `${dayShort}. ${dayStr} ${monthShort} ${yearAD}`;
};

const deriveYMDFromPrefill = (pf) => {
  if (pf?.txnDate) return pf.txnDate;
  const ts = pf?.txnAt || pf?.datetime || pf?.createdAt;
  const d = ts?.toDate ? ts.toDate() : ts ? new Date(ts) : null;
  return d && !Number.isNaN(d.getTime()) ? toYMDLocal(d) : toYMDLocal();
};

export default function AddListScreen() {
  const { params } = useRoute();
  const navigation = useNavigation();
  const prefill = params?.prefill || {};
  const isEditing = !!prefill.txnId;

  const db = getFirestore();

  // ===== state หลัก =====
  const [editingTxnId, setEditingTxnId] = useState(null);
  const [dateDirty, setDateDirty] = useState(false);
  const [selectedDate, setSelectedDate] = useState(deriveYMDFromPrefill(prefill));

  const [mode, setMode] = useState('expense');                // 'expense' | 'income'
  const [note, setNote] = useState('');
  const [bankId, setBankId] = useState(prefill?.bankId ?? prefill?.source?.bankId ?? null);

  const [amountExpense, setAmountExpense] = useState('');
  const [amountIncome, setAmountIncome] = useState('');

  const [saving, setSaving] = useState(false);

  // สลิป + OCR
  const [slip, setSlip] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [thumbRatio, setThumbRatio] = useState(3 / 4);
  const [existingOcrId, setExistingOcrId] = useState(null);
  const [prefillAttachmentPath, setPrefillAttachmentPath] = useState(null);
  const [slipPreviewUrl, setSlipPreviewUrl] = useState(null);

  // 🔽 หมวดหมู่ที่เลือก + รายการหมวดตามโหมด
  const [categoryId, setCategoryId] = useState(null);
  const categories = useMemo(
    () => (mode === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES),
    [mode]
  );

  // THEME
  const { colors, isDark } = useTheme();
  const s = useMemo(() => makeStyles(colors, isDark), [colors, isDark]);

  // ===== รับ selectedDate จาก SelectCalendar =====
  useFocusEffect(
    React.useCallback(() => {
      const newDate = params?.selectedDate;
      if (newDate) {
        setSelectedDate(newDate);
        setDateDirty(true);
      }
    }, [params?.selectedDate])
  );

  // ===== อ่านค่า prefill =====
  useEffect(() => {
    const pf = params?.prefill;
    if (!pf) return;

    setMode(pf.mode || 'expense');
    setNote(pf.note || '');
    setEditingTxnId(pf.txnId ?? null);
    setExistingOcrId(pf.ocrRecordId ?? null);
    setBankId(pf.bankId ?? pf?.source?.bankId ?? null);

    if (pf.txnDate) {
      setSelectedDate(pf.txnDate);
      setDateDirty(false);
    }
    if (pf.attachmentUrl) setSlipPreviewUrl(pf.attachmentUrl);
    if (pf.attachmentStoragePath) setPrefillAttachmentPath(pf.attachmentStoragePath);

    // จำนวนเงิน
    if (pf.mode === 'income') {
      setAmountIncome(pf.amount || '');
      setAmountExpense('');
    } else {
      setAmountExpense(pf.amount || '');
      setAmountIncome('');
    }

    // 🔽 ตั้งหมวดจาก prefill (รองรับทั้งชื่อฟิลด์เก่า/ใหม่)
    setCategoryId(pf.category_id ?? pf.categoryId ?? null);
  }, [params]);

  // ===== ปรับ category ให้เข้ากับโหมด (กันหมวดค้างผิดชนิด) =====
  useEffect(() => {
    if (categoryId && !categories.find(c => c.id === categoryId)) setCategoryId(null);
  }, [mode, categories, categoryId]);

  // ===== โหลดรูปจาก storagePath (ถ้ามี) =====
  useEffect(() => {
    const run = async () => {
      if (!prefillAttachmentPath) return;
      try {
        const url = await getDownloadURL(storageRef(getStorage(), prefillAttachmentPath));
        setSlipPreviewUrl(url);
      } catch (e) {
        console.warn('load preview from storagePath error:', e?.message || e);
      }
    };
    run();
  }, [prefillAttachmentPath]);

  // ===== โหลดรูปจาก OCR record (ถ้ามี) =====
  useEffect(() => {
    const run = async () => {
      try {
        const uid = getAuth().currentUser?.uid;
        if (!uid || !existingOcrId || slipPreviewUrl) return;

        const snap = await getDoc(doc(db, 'users', uid, 'ocr_records', existingOcrId));
        const path = snap?.data()?.image?.storagePath || snap?.data()?.storagePath;
        if (!path) return;

        const url = await getDownloadURL(storageRef(getStorage(), path));
        setSlipPreviewUrl(url);
      } catch (e) {
        console.warn('load existing slip preview error:', e?.message || e);
      }
    };
    run();
  }, [existingOcrId, slipPreviewUrl, db]);

  // ===== amount & validate =====
  const amountStr = mode === 'expense' ? amountExpense : amountIncome;
  const amountNum = useMemo(() => Number((amountStr || '').replace(/,/g, '')), [amountStr]);
  const canSave = useMemo(() => !isNaN(amountNum) && amountNum > 0 && !saving, [amountNum, saving]);
  const saveDisabled = !canSave || (mode === 'expense' && (uploading || ocrLoading));

  // ===== อัปโหลดรูปสลิป และคืนค่า { id, attachment } =====
  const uploadSlip = async (uid, asset, ocrDocId) => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const ext = (asset.fileName?.split('.').pop() || 'jpg').toLowerCase();
    const path = `slips/${uid}/${yyyy}/${mm}/${dd}/${ocrDocId}.${ext}`;
    const fileRef = storageRef(getStorage(), path);

    try {
      if (asset.base64) {
        const contentType = asset.type || (ext === 'png' ? 'image/png' : 'image/jpeg');
        await uploadString(fileRef, asset.base64, 'base64', { contentType });
      } else {
        let filePath = asset.uri;
        if (Platform.OS === 'ios' && filePath.startsWith('file://')) filePath = filePath.replace('file://', '');
        if (typeof fileRef.putFile === 'function') {
          await fileRef.putFile(filePath);
        } else {
          throw new Error('No base64 provided and putFile() is unavailable on this build.');
        }
      }
      return { path };
    } catch (err) {
      console.warn('uploadSlip error:', err);
      throw err;
    }
  };

  // ===== สร้าง OCR record (return { id, attachment }) =====
  const createOcrRecord = async (uid, asset) => {
    const ocrDocId = doc(collection(db, 'users', uid, 'ocr_records')).id;
    const ocrRef = doc(db, 'users', uid, 'ocr_records', ocrDocId);

    const uploadRes = await uploadSlip(uid, asset, ocrDocId);

    const recordData = {
      uid,
      source: { mode: 'manual' },
      storagePath: uploadRes.path,
      status: 'done',
      image: {
        storagePath: uploadRes.path,
        fileName: asset.fileName || 'photo.jpg',
        width: asset.width,
        height: asset.height,
        sizeBytes: asset.fileSize,
      },
      importedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ocrRef, recordData);

    // ทำ URL สำหรับแสดงพรีวิว
    const url = await getDownloadURL(storageRef(getStorage(), uploadRes.path));
    return {
      id: ocrDocId,
      attachment: {
        storagePath: uploadRes.path,
        url,
        width: asset.width || null,
        height: asset.height || null,
        sizeBytes: asset.fileSize || null,
        fileName: asset.fileName || 'photo.jpg',
      }
    };
  };

  // ===== เรียก OCR server เพื่อ prefill =====
  const runOcrForAsset = async (asset) => {
    const uid = getAuth().currentUser?.uid;
    if (!uid) throw new Error('Not signed in');

    setOcrLoading(true);
    try {
      // 1) อัปสลิป + สร้าง ocr_records
      setUploading(true);
      const { id: ocrRecordId, attachment } = await createOcrRecord(uid, asset);
      setUploading(false);

      // เก็บไว้ใช้ตอนบันทึก
      setExistingOcrId(ocrRecordId);
      setSlipPreviewUrl(attachment.url);
      setSlip(asset);

      // 2) ถ้าไม่ได้ตั้ง OCR_SERVER_URL ไว้ ให้จบที่แค่อัปโหลด
      if (!OCR_SERVER_URL) {
        console.log('OCR_SERVER_URL not set. Skip server OCR.');
        return;
      }

      // 3) เรียก OCR server
      let headers = { 'Content-Type': 'application/json' };
      const token = await getAuth().currentUser?.getIdToken?.();
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(OCR_SERVER_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          uid,
          recordId: ocrRecordId,
          storagePath: attachment.storagePath,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);

      // 4) เติมจำนวน/วันที่ (ผู้ใช้ยังแก้ได้)
      const amt = Number(json?.parsed?.amount);
      if (!Number.isNaN(amt) && amt > 0) {
        setMode('expense');                 // slip โอนส่วนใหญ่เป็นรายจ่าย
        setAmountExpense(String(amt));
      }
      if (json?.parsed?.txnDate) {
        setSelectedDate(json.parsed.txnDate); // 'YYYY-MM-DD'
        setDateDirty(true);
      }
    } catch (e) {
      console.warn('runOcrForAsset error:', e);
      Alert.alert('อ่านสลิปไม่สำเร็จ', e?.message || 'ลองใหม่อีกครั้ง');
    } finally {
      setOcrLoading(false);
    }
  };

  // ===== เลือกรูปสลิป =====
  const pickSlip = async () => {
    try {
      const res = await launchImageLibrary({
        mediaType: 'photo', quality: 0.9, selectionLimit: 1, includeBase64: true
      });
      if (res.didCancel) return;
      if (res.errorCode) return Alert.alert('เลือกภาพไม่สำเร็จ', res.errorMessage || res.errorCode);
      const asset = res.assets?.[0];
      if (!asset?.uri) return Alert.alert('เลือกภาพไม่สำเร็จ', 'ไม่พบไฟล์ภาพ');

      if (asset.width && asset.height && asset.height !== 0) {
        setThumbRatio(asset.width / asset.height);
      } else {
        setThumbRatio(3 / 4);
      }

      // ⤵️ อัปสลิป + เรียก OCR server เพื่อ prefill (และตั้ง existingOcrId)
      await runOcrForAsset(asset);
    } catch (e) {
      Alert.alert('เกิดข้อผิดพลาด', String(e?.message || e));
    }
  };

  // ===== เซฟรายการ =====
  const onSave = async () => {
    try {
      setSaving(true);
      const uid = getAuth().currentUser?.uid;
      if (!uid) throw new Error('Not signed in');

      const amount = amountNum;
      const finalAmount = mode === 'expense' ? -amount : amount;
      const finalBankId = mode === 'income' ? null : (bankId ?? null);

      // 🔽 ต้องเลือกหมวดก่อน
      if (!categoryId) {
        Alert.alert('เลือกหมวดหมู่', 'กรุณาเลือกหมวดก่อนบันทึก');
        setSaving(false);
        return;
      }
      const catMeta = CATEGORY_BY_ID[categoryId];

      // ถ้ายังไม่มี OCR record (เช่น ผู้ใช้ไม่ได้เลือกสลิป) และโหมดเป็นรายจ่าย → ไม่ต้องสร้างซ้ำถ้ามีแล้ว
      let newOcrRecordId = null;
      if (slip?.uri && mode === 'expense' && !existingOcrId) {
        try {
          setUploading(true);
          const res = await createOcrRecord(uid, slip);
          newOcrRecordId = res.id;
        } finally {
          setUploading(false);
        }
      }

      if (editingTxnId) {
        const updates = {
          type: mode,
          amount: finalAmount,
          note,
          bankId: finalBankId,
          category_id: categoryId,                 // ✅ save category
          category_name: catMeta?.name_th || '',
          updatedAt: serverTimestamp(),
        };
        if (dateDirty && selectedDate) updates.txnDate = selectedDate;
        const sourceRecordId = newOcrRecordId || existingOcrId;
        if (sourceRecordId) updates.source = { recordId: sourceRecordId };

        await updateDoc(doc(db, 'users', uid, 'transaction_records', editingTxnId), updates);
        Alert.alert('สำเร็จ', 'อัปเดตรายการแล้ว');
      } else {
        const txnDateToSave = dateDirty ? selectedDate : (prefill?.txnDate || toYMDLocal());
        const newDoc = {
          uid,
          type: mode,
          amount: finalAmount,
          note,
          txnDate: txnDateToSave,
          bankId: finalBankId,
          category_id: categoryId,                 // ✅ save category
          category_name: catMeta?.name_th || '',
          source: (newOcrRecordId || existingOcrId) ? { recordId: newOcrRecordId || existingOcrId } : null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await addDoc(collection(db, 'users', uid, 'transaction_records'), newDoc);
        Alert.alert('สำเร็จ', 'บันทึกรายการแล้ว');
      }

      if (navigation.canGoBack()) navigation.goBack();
    } catch (e) {
      Alert.alert('บันทึกไม่สำเร็จ', e?.message || 'กรุณาลองใหม่');
    } finally {
      setSaving(false);
    }
  };

  // ===== ไปหน้าเลือกวันที่ =====
  const handleCalendarPress = () => {
    navigation.navigate(ROUTES.SelectCalendar, {
      initial: selectedDate,
      onPick: (ymd) => {
        setSelectedDate(ymd);
        setDateDirty(true);
      },
    });
  };

  return (
    <View style={s.container}>
      {/* Calendar Button */}
      <TouchableOpacity style={s.calendarButton} onPress={handleCalendarPress}>
        <Image source={require('../../assets/icons/Calendar.png')} style={s.calendarIcon} />
      </TouchableOpacity>

      <TouchableOpacity style={s.backButton} onPress={() => navigation.goBack()}>
        <Image source={require('../../assets/icons/returnicon.png')} style={s.backIcon} />
      </TouchableOpacity>

      <View style={s.whitebox}>
        <ScrollView style={s.contentScroll} contentContainerStyle={s.contentInner} showsVerticalScrollIndicator={false}>
          <View style={s.form}>
            {/* Mode Selection */}
            <View style={s.row}>
              <TouchableOpacity
                style={[s.button, mode === 'expense' ? [s.activeBtn, s.bigBtn] : s.inactiveBtn]}
                onPress={() => { setMode('expense'); setAmountIncome(''); }}
              >
                <Image source={require('../../assets/icons/Expenses.png')} style={s.icon} />
                <Text style={s.text}>รายจ่าย</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[s.button, mode === 'income' ? [s.activeBtn, s.bigBtn] : s.inactiveBtn]}
                onPress={() => { setMode('income'); setAmountExpense(''); }}
              >
                <Image source={require('../../assets/icons/Income.png')} style={s.icon} />
                <Text style={s.text}>รายรับ</Text>
              </TouchableOpacity>
            </View>

            <View style={s.divider} />

            {/* ✅ แสดงวันที่ที่เลือก */}
            <View style={s.dateDisplay}>
              <Text style={s.dateDisplayText}>{formatDisplayDate(selectedDate)}</Text>
            </View>

            {mode === 'expense' && (
              <>
                <View style={s.amountRow}>
                  <View style={s.amountBox}>
                    <Image source={require('../../assets/icons/arrowup.png')} style={s.amountIcon} />
                    <TextInput
                      style={s.amountInput}
                      placeholder={isEditing && amountExpense ? `${amountExpense} บาท` : 'บาท'}
                      placeholderTextColor={colors.textDim}
                      value={amountExpense}
                      onChangeText={(t) => setAmountExpense((t || '').replace(/[^\d.]/g, ''))}
                      keyboardType="numeric"
                      returnKeyType="done"
                    />
                  </View>

                  <TouchableOpacity style={s.slipButton} onPress={pickSlip} activeOpacity={0.8} disabled={uploading || ocrLoading}>
                    <Image source={require('../../assets/icons/camera.png')} style={s.slipIcon} />
                    <Text style={s.slipText}>
                      {(slip?.uri || slipPreviewUrl) ? 'เปลี่ยนรูปสลิป' : 'เพิ่มรูปสลิป'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {(slip?.uri || slipPreviewUrl) && (
                  <TouchableOpacity style={s.thumbWrap} onPress={() => setPreviewOpen(true)} activeOpacity={0.9}>
                    <Image
                      source={{ uri: slip?.uri || slipPreviewUrl }}
                      style={[s.thumbImage, { aspectRatio: thumbRatio || 3 / 4 }]}
                    />
                    <View style={s.thumbHint}><Text style={s.thumbHintText}>แตะเพื่อขยาย</Text></View>
                    {(uploading || ocrLoading) && <ActivityIndicator style={{ marginTop: 8 }} color={colors.textDim} />}
                  </TouchableOpacity>
                )}

                <View style={s.noteWrap}>
                  <TextInput
                    style={s.noteInput}
                    placeholder="Note : "
                    placeholderTextColor={colors.textDim}
                    value={note}
                    onChangeText={setNote}
                  />
                </View>

                {/* ปุ่มหมวดหมู่ ใต้ Note — แบบกริดแนวตั้ง */}
                <View style={s.catGrid}>
                  {categories.map(cat => {
                    const active = categoryId === cat.id;
                    return (
                      <TouchableOpacity
                        key={cat.id}
                        onPress={() => setCategoryId(cat.id)}
                        activeOpacity={0.9}
                        style={[s.catBtn, active && s.catBtnActive]}
                      >
                        <Image source={cat.icon} style={s.catIcon} />
                        <Text style={[s.catLabel, active && s.catLabelActive]} numberOfLines={1}>
                          {cat.name_th}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}

            {mode === 'income' && (
              <>
                <View style={s.amountRow}>
                  <View style={s.amountBox}>
                    <Image source={require('../../assets/icons/arrowdown.png')} style={s.amountIcon} />
                    <TextInput
                      style={s.amountInput}
                      placeholder={isEditing && amountIncome ? `${amountIncome} บาท` : 'บาท'}
                      placeholderTextColor={colors.textDim}
                      value={amountIncome}
                      onChangeText={(t) => setAmountIncome((t || '').replace(/[^\d.]/g, ''))}
                      keyboardType="numeric"
                      returnKeyType="done"
                    />
                  </View>
                </View>

                <View style={s.noteWrap}>
                  <TextInput
                    style={s.noteInput}
                    placeholder="Note : "
                    placeholderTextColor={colors.textDim}
                    value={note}
                    onChangeText={setNote}
                  />
                </View>

                {/* ปุ่มหมวดหมู่ ใต้ Note — แบบกริดแนวตั้ง */}
                <View style={s.catGrid}>
                  {categories.map(cat => {
                    const active = categoryId === cat.id;
                    return (
                      <TouchableOpacity
                        key={cat.id}
                        onPress={() => setCategoryId(cat.id)}
                        activeOpacity={0.9}
                        style={[s.catBtn, active && s.catBtnActive]}
                      >
                        <Image source={cat.icon} style={s.catIcon} />
                        <Text style={[s.catLabel, active && s.catLabelActive]} numberOfLines={1}>
                          {cat.name_th}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}
          </View>
        </ScrollView>
      </View>

      {/* ปุ่มคงที่ติดล่าง */}
      <View style={s.globalFooter}>
        <TouchableOpacity
          style={[s.saveBtn, saveDisabled && s.saveBtnDisabled]}
          onPress={onSave}
          activeOpacity={0.85}
          disabled={saveDisabled}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          {saving ? <ActivityIndicator color={colors.textDim} /> : <Text style={s.pillText}>{isEditing ? 'อัปเดตรายการ' : 'บันทึกรายการ'}</Text>}
        </TouchableOpacity>
      </View>

      {/* Modal พรีวิวรูปใหญ่ */}
      <Modal visible={previewOpen} transparent animationType="fade" onRequestClose={() => setPreviewOpen(false)}>
        <View style={s.modalRoot}>
          <Pressable style={s.modalBackdrop} onPress={() => setPreviewOpen(false)} />
          <View style={s.modalContent}>
            {!!(slip?.uri || slipPreviewUrl) && (
              <Image source={{ uri: slip?.uri || slipPreviewUrl }} style={s.modalImage} />
            )}
            <TouchableOpacity style={s.modalClose} onPress={() => setPreviewOpen(false)}>
              <Text style={s.modalCloseText}>✕</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

/* ---------- สไตล์จากธีม ---------- */
function makeStyles(colors, isDark) {
  return StyleSheet.create({
    container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.page },

    whitebox: {
      flex: 1, position: 'relative', overflow: 'visible', minHeight: '100%',
      backgroundColor: colors.card, borderTopLeftRadius: 50, borderTopRightRadius: 50,
      padding: 16, shadowColor: colors.shadow, shadowOpacity: isDark ? 0.25 : 0.05,
      shadowOffset: { width: 0, height: -3 }, shadowRadius: 5, elevation: 2,
      marginTop: 250, width: '100%', paddingBottom: 110,
    },

    contentScroll: { flex: 1, width: '100%' },
    contentInner: { paddingBottom: 16 },

    calendarButton: { position: 'absolute', top: 70, right: 35, zIndex: 10 },
    calendarIcon: { width: 30, height: 30, resizeMode: 'contain' },
    backButton: { position: 'absolute', top: 60, left: 20, padding: 8 },
    backIcon: { width: 35, height: 35, resizeMode: 'contain' },

    row: { flexDirection: 'row', justifyContent: 'center', gap: 20, marginTop: 10 },
    button: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, paddingVertical: 3, borderRadius: 20, shadowColor: colors.shadow, shadowOpacity: 0.15, shadowRadius: 6, elevation: 5 },
    inactiveBtn: { backgroundColor: colors.inputBg },
    activeBtn: { backgroundColor: isDark ? '#49464F' : '#F6DDEF' },
    bigBtn: { transform: [{ scale: 1.1 }] },
    icon: { width: 28, height: 28, marginRight: 6 },
    text: { fontSize: 16, color: colors.textDim },

    form: { alignItems: 'center' },
    label: { alignItems: 'center', paddingTop: 30, color: colors.textDim, fontSize: 16 },
    divider: { width: '90%', backgroundColor: colors.divider, height: 1, marginTop: 13 },

    // ✅ แสดงวันที่ (เดือนย่อ + ปีค.ศ)
    dateDisplay: {
      marginTop: 14,
      alignItems: 'center',
      paddingVertical: 10,
    },
    dateDisplayText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.brand,
    },

    amountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', paddingHorizontal: 16, marginTop: 20 },
    amountBox: { width: 130, height: 40, borderRadius: 21, backgroundColor: colors.inputBg, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, shadowColor: colors.shadow, shadowOpacity: 0.12, shadowRadius: 16, elevation: 5 },
    amountIcon: { width: 18, height: 18 },
    amountInput: { flex: 1, fontSize: 16, color: colors.text, paddingHorizontal: 10 },

    noteWrap: { alignSelf: 'center', backgroundColor: colors.inputBg, borderRadius: 25, paddingHorizontal: 15, marginTop: 25, elevation: 5, width: 350, height: 40 },
    noteInput: { fontSize: 14, width: 190, height: 41, color: colors.text },

    slipIcon: { width: 24, height: 24, marginLeft: 5, resizeMode: 'contain' },
    slipButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.inputBg, borderRadius: 24, paddingHorizontal: 14, width: 130, height: 40, shadowColor: colors.shadow, shadowOpacity: 0.12, shadowRadius: 16, elevation: 5, marginLeft: 10 },
    slipText: { fontSize: 14, color: colors.textDim },

    // 🔽 กริดหมวดหมู่ (แนวตั้ง 3 คอลัมน์)
    catGrid: {
      marginTop: 14,
      paddingHorizontal: 12,
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
    },
    catBtn: {
      flexBasis: '30%',
      maxWidth: '30%',
      aspectRatio: 1,
      borderRadius: 16,
      backgroundColor: colors.inputBg,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 6,
      shadowColor: colors.shadow,
      shadowOpacity: 0.08,
      shadowRadius: 8,
      elevation: 3,
    },
    catBtnActive: {
      backgroundColor: isDark ? '#3e3a45' : '#F6DDEF',
      borderWidth: 2,
      borderColor: colors.brand,
    },
    catIcon: { width: 44, height: 44, marginBottom: 6, resizeMode: 'contain' },
    catLabel: { fontSize: 12, color: colors.textDim, textAlign: 'center' },
    catLabelActive: { color: colors.text },

    globalFooter: { position: 'absolute', left: 0, right: 0, bottom: 50, zIndex: 9999, elevation: 24, alignItems: 'center' },
    saveBtn: { width: 240, height: 48, borderRadius: 24, backgroundColor: colors.card, borderWidth: 2, borderColor: colors.brand, justifyContent: 'center', alignItems: 'center', elevation: 8, alignSelf: 'center' },
    saveBtnDisabled: { borderColor: colors.outline, opacity: 0.6 },
    pillText: { fontSize: 16, fontWeight: '700', color: colors.textDim },

    thumbWrap: { marginTop: 12, alignSelf: 'center', width: 180, alignItems: 'center' },
    thumbImage: { width: '100%', borderRadius: 12, backgroundColor: colors.inputBg, resizeMode: 'contain' },
    thumbHint: { marginTop: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: isDark ? '#333' : '#EEE' },
    thumbHintText: { fontSize: 12, color: colors.textDim },

    modalRoot: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16 },
    modalBackdrop: { ...StyleSheet.absoluteFillObject },
    modalContent: { width: '100%', maxWidth: 420, alignItems: 'center' },
    modalImage: { width: '100%', height: undefined, aspectRatio: 3 / 4, resizeMode: 'contain', borderRadius: 14, backgroundColor: isDark ? '#1E1E22' : '#111' },
    modalClose: { position: 'absolute', top: -8, right: -8, backgroundColor: isDark ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.9)', width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', elevation: 6 },
    modalCloseText: { fontSize: 18, fontWeight: '700', color: '#333' },
  });
}