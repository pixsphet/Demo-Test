// server/banks/scb.js
// SCB driver (robust): amount + txnDate + txnTime + senderName + receiverName
// ใช้ได้ทั้ง parse(ocrText) และ parse({ text, lines })

const TH_MONTHS = {
  'ม.ค.':'01','ก.พ.':'02','มี.ค.':'03','เม.ย.':'04','พ.ค.':'05','มิ.ย.':'06',
  'ก.ค.':'07','ส.ค.':'08','ก.ย.':'09','ต.ค.':'10','พ.ย.':'11','ธ.ค.':'12',
  'มกราคม':'01','กุมภาพันธ์':'02','มีนาคม':'03','เมษายน':'04','พฤษภาคม':'05','มิถุนายน':'06',
  'กรกฎาคม':'07','สิงหาคม':'08','กันยายน':'09','ตุลาคม':'10','พฤศจิกายน':'11','ธันวาคม':'12',
  'มค':'01','กพ':'02','มีค':'03','เมย':'04','พค':'05','มิย':'06','กค':'07','สค':'08','กย':'09','ตค':'10','พย':'11','ธค':'12'
};
const monthKey = s => String(s || '').replace(/[^\u0E00-\u0E7F]/g,'');
const TH_MONTHS_NORM = Object.fromEntries(Object.entries(TH_MONTHS).map(([k,v]) => [monthKey(k), v]));

const BANK_WORDS = /(ธนาคาร|kbank|scb|กรุงไทย|กรุงเทพ|กรุงศรี|ออมสิน|ยูโอบี|KBANK|KBank|SCB|KTB|BBL|BAY|UOB|GSB|GHB|Bangkok\s*Bank|Krungsri)/i;
const FEE_WORD  = /ค่าธรรมเนียม|fee/i;
const ACCT_LIKE = /(x{2,}|X{2,}|XXX|[\d\-]{6,}|[0-9]{3}-[0-9\-]{5,})/;
const TH        = /[\u0E00-\u0E7F]/;
const TIME_RE   = /(?<!\d)(\d{1,2})\s*[:：.·•]\s*(\d{2})/;

const LABEL_FROM = ['จาก','ผู้โอน','ผู้ส่ง'];
const LABEL_TO   = ['ไปยัง','ไปยง','ถึง','ผู้รับ','ผู้รับเงิน'];
const STOPWORDS  = /(ผู้รับเงินสามารถสแกนคิวอาร์โค้ดนี้เพื่อ|สแกนคิวอาร์โค้ดนี้เพื่อ|ตรวจสอบสถานะการโอนเงิน|โปรดเก็บหลักฐาน|สอบถาม|ติดต่อ)/i;
const PUNCT_ONLY = /^[^A-Za-z0-9\u0E00-\u0E7F]+$/;

// ✅ แพทเทิร์น label แบบ escape แล้วรวม (ไม่พึ่ง \b)
const LABELS_REGEX_SRC = [...LABEL_FROM, ...LABEL_TO]
  .map(l => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  .join('|');

const tidy = (s='') =>
  String(s).replace(/\u200B|\u200C|\u200D|\uFEFF/g,'')
           .replace(/\r/g,'')
           .replace(/[ \t\f\v]+/g,' ')
           .trim();

function normalize(raw='') {
  return String(raw)
    .replace(/ส[\u0E33\u0E4D\u0E32]เร็จ/g,'สำเร็จ')
    .replace(/[–—−‐‒]/g,'-')
    .replace(/[：]/g,':')
    .replace(/(\d{1,2})[·•．•˙∙●◦∘·]\s*(\d{2})/g,'$1:$2')
    .replace(/([ก-๙]\.)\s*(\d{4})/g,'$1 $2')
    .replace(/[ \t]+/g,' ');
}

const toCEYear = yStr => {
  const y = parseInt(String(yStr),10);
  if (y > 2400) return y - 543;
  if (String(y).length === 2) return 2000 + y;
  return y;
};

const numMoney = s => {
  if (!s) return 0;
  s = String(s).replace(/[^\d.,]/g,'');
  if (s.includes(',') && s.includes('.')) s = s.replace(/,/g,'');
  else if (s.includes(',') && !s.includes('.')) s = s.replace(/,/g,'').replace(/(\d{2})$/,'.$1');
  else s = s.replace(/,/g,'');
  const v = parseFloat(s);
  return Number.isFinite(v) ? v : 0;
};

function toLineObjects(text='') {
  return normalize(text).split(/\n/).map(tidy).filter(Boolean).map(t => ({ text:t }));
}

// ---------- Amount ----------
function findAmount(lines, text) {
  const cands = [];
  for (const L of lines) {
    if (FEE_WORD.test(L.text)) continue;
    const m = L.text.match(/จำนวน(?:เงิน)?[:\s]*([฿]?\s*[\d.,]+(?:\.\d{2})?)/);
    if (m) cands.push({ val:numMoney(m[1]), score:20 });
  }
  for (const L of lines) {
    if (FEE_WORD.test(L.text)) continue;
    const m = L.text.match(/(\d[\d,]*\.\d{2})/);
    if (m) cands.push({ val:numMoney(m[1]), score:10 });
  }
  const allDec = Array.from(normalize(text).matchAll(/(\d[\d,]*\.\d{2})/g)).map(m => numMoney(m[1])).filter(v=>v>0);
  if (allDec.length) cands.push({ val:Math.max(...allDec), score:5 });
  const filtered = cands.filter(c => c.val>0 && c.val<1e9);
  if (!filtered.length) return 0;
  filtered.sort((a,b)=> (b.score-a.score) || (b.val-a.val));
  return filtered[0].val;
}

// ---------- Date & Time ----------
function parseDateTime(text, lines) {
  let date=null, time=null;
  const t = normalize(text);

  let m = t.match(/โอนเงิน(?:สำเร็จ)?\s*(\d{1,2})\s*([ก-ฮ.]{1,12})\s*(\d{2,4})\s*-?\s*(\d{1,2})\s*[:：.·•]\s*(\d{2})/i);
  if (m) {
    const [, d, monTok, y, hh, mm] = m;
    const mon = TH_MONTHS_NORM[monthKey(monTok)];
    if (mon) return { date:`${toCEYear(y)}-${mon}-${String(d).padStart(2,'0')}`, time:`${String(hh).padStart(2,'0')}:${mm}` };
  }

  for (const L of lines) {
    if (!date) {
      const a = L.text.match(/(\d{1,2})\s*([ก-ฮ.]{1,12})\s*(\d{2,4})/);
      if (a) {
        const [, d, monTok, y] = a;
        const mon = TH_MONTHS_NORM[monthKey(monTok)];
        if (mon) date = `${toCEYear(y)}-${mon}-${String(d).padStart(2,'0')}`;
      }
      if (!date) {
        const b = L.text.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
        if (b) {
          const [, d, mth, y] = b;
          date = `${toCEYear(y)}-${String(mth).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
        }
      }
    }
    if (!time) {
      const t2 = L.text.match(TIME_RE);
      if (t2) time = `${String(t2[1]).padStart(2,'0')}:${t2[2]}`;
    }
    if (date && time) break;
  }

  if (!date) {
    const ref = t.match(/รหัสอ้างอิง[:\s]*\b(20\d{2})(\d{2})(\d{2})/i);
    if (ref) {
      const [, Y, M, D] = ref;
      date = `${Y}-${M}-${D}`;
    }
  }
  return { date, time };
}

// ---------- Name helpers ----------
// รวมตัวไทยเดี่ยวเป็นคำเดียว เช่น "ป ณิ ต ตรา" -> "ปณิตตรา"
function joinThaiSingles(s) {
  if (!s) return s;
  const toks = String(s).trim().split(/\s+/);
  const out = []; let buf = '';
  const isSingleThai = t => /^[\u0E00-\u0E7F]{1,2}$/.test(t);
  for (const t of toks) {
    if (isSingleThai(t)) buf += t;
    else { if (buf) { out.push(buf); buf=''; } out.push(t); }
  }
  if (buf) out.push(buf);
  return out.join(' ').trim();
}
// รวมชิ้นไทยสั้น ๆ (1–4 ตัว) ที่คั่นด้วยช่องว่าง เช่น "คง แสง ธรรม" -> "คงแสงธรรม"
function joinShortThaiSegments(s) {
  let t = String(s);
  for (let i=0;i<6;i++) {
    const next = t.replace(/([\u0E00-\u0E7F]{1,4})\s+([\u0E00-\u0E7F]{1,4})(?=(\s|$))/g,'$1$2');
    if (next === t) break;
    t = next;
  }
  return t;
}
const collapseThaiForCheck = s => String(s).replace(/([\u0E00-\u0E7F])\s+(?=[\u0E00-\u0E7F])/g,'$1');

// ใช้เดารอยตัด "ชื่อ–นามสกุล" เมื่อเหลืออักษรไทยติดกัน
const SUR_HINT = /(วงศ์|ศรี|แสง|ทอง|น้อย|กุล|บุญ|ใจ|ดวง|เทพ|ธรรม|ชาติ|สุข|เพชร|จันทร์|ไชย|ชัย|พงศ์|พงษ์|ภักดี|มงคล|กานต์|ทิพย์)/;

function rebuildThaiFullname(prefix, thaiTailNoSpaces) {
  // ถ้าเจอ hint ของนามสกุล ให้ตัดตั้งแต่นั้น
  const hint = thaiTailNoSpaces.match(new RegExp(`^(.+?)(${SUR_HINT.source}.*)$`));
  if (hint) {
    let head = hint[1];
    let tail = hint[2];
    // กรณีชื่อจบด้วย "คง" ให้ย้าย "คง" ไปขึ้นต้นนามสกุล (เช่น ณัฐชยา|คงแสงธรรม)
    if (/คง$/.test(head)) {
      head = head.slice(0, -2);
      tail = 'คง' + tail;
    }
    return `${prefix} ${head} ${tail}`.replace(/\s+/g,' ').trim();
  }
  // ไม่เจอ hint: ใช้ heuristic — ตัดท้าย ~4–6 ตัว
  const cut = Math.min(6, Math.max(4, Math.floor(thaiTailNoSpaces.length/2)));
  const pos = Math.max(2, thaiTailNoSpaces.length - cut);
  return `${prefix} ${thaiTailNoSpaces.slice(0,pos)} ${thaiTailNoSpaces.slice(pos)}`.replace(/\s+/g,' ').trim();
}

// ล้าง + จัดรูป candidate ให้เป็นชื่อที่ถูกต้อง
function cleanNameCandidate(s) {
  if (!s) return null;
  let t = String(s).trim();

  // ตัดอักขระนำหน้าที่ไม่ใช่ตัวอักษร (กัน . : - ( ) นำหน้า)
  t = t.replace(/^[^A-Za-z\u0E00-\u0E7F]+/, '');

  // ตัด label ต้นบรรทัดให้เกลี้ยง (รองรับ "จาก (", "ไปยัง:", "ผู้รับ - " ฯลฯ)
  const labelRe = new RegExp(`^(?:${LABELS_REGEX_SRC})(?:[\\s()\\[\\]:\\-]+)*`);
  t = t.replace(labelRe, '');

  // ตัดเลขบัญชีที่ถูก mask ท้ายบรรทัด เช่น xxx-xxx048-8
  t = t.replace(/\s*x{1,}[x\d-]*\s*$/i,'').trim();
  if (!t || PUNCT_ONLY.test(t)) return null;

  // รวมตัวไทยที่ถูกแยกทีละตัว + รวมชิ้นสั้น (1–4 ตัว) ให้เป็นคำ
  t = joinThaiSingles(t);
  t = joinShortThaiSegments(t);

  // บังคับเว้นวรรคหลังคำนำหน้า
  t = t.replace(/^(นางสาว|น\.ส\.?|นาย|นาง)\s*([\u0E00-\u0E7F].*)$/, '$1 $2');

  // กันหัวสลิป/ข้อความ QR แม้เว้นวรรคทีละตัว
  const collapsed = collapseThaiForCheck(t).replace(/ส[ําํ]เร็จ/g, 'สำเร็จ');
  if (/^โอนเงิน.*สำเร็จ/.test(collapsed)) return null;
  if (STOPWORDS.test(collapsed)) return null;

  // ฟิลเตอร์ทั่วไป
  if (/(^|[^A-Za-z])[xX]{2,}([^A-Za-z]|$)/.test(t)) return null;
  if (/\d/.test(t)) return null;
  if (ACCT_LIKE.test(t)) return null;
  if (BANK_WORDS.test(t)) return null;

  // ถ้าเป็นรูป "คำนำหน้า + ไทยก้อนเดียว (มี/ไม่มีสเปซมั่ว)" → เดาแบ่งชื่อ-สกุลให้เนียน
  const m = t.match(/^(นางสาว|น\.ส\.?|นาย|นาง)\s+([\u0E00-\u0E7F\s]+)$/);
  if (m) {
    const prefix = m[1];
    const tailNoSpaces = collapseThaiForCheck(m[2]);
    t = rebuildThaiFullname(prefix, tailNoSpaces);
  }

  // กัน label เปล่า ๆ หลังทำความสะอาดแล้ว
  if (['จาก','ไปยัง','ผู้รับ','ผู้รับเงิน'].includes(t)) return null;

  return t;
}

function findIndexByLabels(lines, labels) {
  for (const lab of labels) {
    const idx = lines.findIndex(L => (L.text || '').includes(lab));
    if (idx !== -1) return { idx, lab };
  }
  return { idx:-1, lab:null };
}

// --- รวม candidate ชื่อทั้งเอกสาร พร้อมตำแหน่งบรรทัด ---
function collectNameCandidates(lines) {
  const list = [];
  for (let i=0;i<lines.length;i++){
    const raw = lines[i].text || '';
    if (!raw || !TH.test(raw)) continue;
    const name = cleanNameCandidate(raw);
    if (!name) continue;
    list.push({ name, idx:i, hasPrefix: /^(นางสาว|น\.ส\.?|นาย|นาง)\b/.test(name), len: name.length });
  }
  const seen = new Set();
  return list.filter(c => (seen.has(c.name) ? false : (seen.add(c.name), true)));
}

// --- เลือกชื่อที่ใกล้ label ที่สุด ---
function pickClosest(cands, targetIdx, forbidName=null) {
  if (targetIdx < 0 || !cands.length) return null;
  const scored = cands
    .filter(c => !forbidName || c.name !== forbidName)
    .map(c => {
      const dist = Math.abs(c.idx - targetIdx);
      const score = 1000 - 50*dist + (c.hasPrefix?30:0) + Math.min(c.len, 30);
      return { ...c, dist, score };
    })
    .sort((a,b)=> (b.score - a.score) || (a.dist - b.dist));
  return scored[0]?.name || null;
}

function findNames(lines) {
  const { idx: fromIdx } = findIndexByLabels(lines, LABEL_FROM);
  const { idx: toIdx }   = findIndexByLabels(lines, LABEL_TO);

  const candidates = collectNameCandidates(lines);

  // ผู้โอน: ใกล้ "จาก"
  let sender = fromIdx >= 0 ? pickClosest(candidates, fromIdx) : (candidates[0]?.name || null);
  // ผู้รับ: ใกล้ "ไปยัง/ผู้รับ" และไม่ซ้ำผู้โอน
  let receiver = toIdx >= 0 ? pickClosest(candidates, toIdx, sender) : null;

  // Fallback เฉพาะบริเวณหลัง label
  if (!receiver && toIdx >= 0) {
    for (let i = toIdx+1; i <= toIdx+8 && i < lines.length; i++) {
      const cand = cleanNameCandidate(lines[i].text || '');
      if (cand && cand !== sender) { receiver = cand; break; }
    }
  }

  if (!sender || !receiver) {
    const uniq = candidates.map(c => c.name).filter((v,i,a)=>a.indexOf(v)===i);
    if (!sender && uniq[0]) sender = uniq[0];
    if (!receiver) {
      const alt = uniq.find(n => n !== sender);
      if (alt) receiver = alt;
    }
  }
  return { senderName: sender || null, receiverName: receiver || null };
}

// ---------- Main ----------
async function parse(input) {
  let text = '', lines = [];
  if (typeof input === 'string') {
    text = input || '';
  } else if (input && typeof input === 'object') {
    text = input.text || '';
    lines = Array.isArray(input.lines) ? input.lines : [];
  }

  const normText  = normalize(text);
  const normLines = (lines.length
    ? lines.map(L => ({ text: tidy(L.text || String(L)) })).filter(L => L.text)
    : toLineObjects(normText));

  const amount = findAmount(normLines, normText) || 0;
  const { date: txnDate, time: txnTime } = parseDateTime(normText, normLines);
  const { senderName, receiverName } = findNames(normLines);

  return {
    driverId: 'scb',
    amount,
    txnDate: txnDate || null,
    txnTime: txnTime || null,
    senderName: senderName || null,
    receiverName: receiverName || null,
  };
}

module.exports = { id: 'scb', parse };
