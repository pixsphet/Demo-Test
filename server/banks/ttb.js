// server/banks/ttb.js

const TH_MONTHS = {
  'ม.ค.':'01','ก.พ.':'02','มี.ค.':'03','เม.ย.':'04','พ.ค.':'05','มิ.ย.':'06',
  'ก.ค.':'07','ส.ค.':'08','ก.ย.':'09','ต.ค.':'10','พ.ย.':'11','ธ.ค.':'12',
  'มกราคม':'01','กุมภาพันธ์':'02','มีนาคม':'03','เมษายน':'04','พฤษภาคม':'05','มิถุนายน':'06',
  'กรกฎาคม':'07','สิงหาคม':'08','กันยายน':'09','ตุลาคม':'10','พฤศจิกายน':'11','ธันวาคม':'12'
};
const monthKey = s => String(s || '').replace(/[^\u0E00-\u0E7F]/g, ''); // เก็บเฉพาะอักษรไทย (ต.ค./ต.ค/ตค -> ตค)
const TH_MONTHS_NORM = Object.fromEntries(Object.entries(TH_MONTHS).map(([k,v]) => [monthKey(k), v]));

const BANK_WORDS = /(ธนาคาร|ttb|ทหารไทยธนชาต|kbank|kasikorn|scb|กรุงไทย|กรุงเทพ|กรุงศรี|ออมสิน|ยูโอบี|KBANK|KBank|SCB|KTB|BBL|BAY|UOB|GSB|GHB|Bangkok\s*Bank|Krungsri)/i;
const FEE_WORD = /ค่าธรรมเนียม|fee/i;
const ACCT_LIKE = /(x{2,}|X{2,}|XXX|[\d\-]{6,}|[0-9]{3}-[0-9\-]{5,})/;
const TH = /[\u0E00-\u0E7F]/;

const TIME_RE = /(?<!\d)(\d{1,2})\s*[:：.]\s*(\d{2})/;  // ใช้ซ้ำหลายจุด

// ---- Label/Name helpers ----
const LABEL_FROM = ['จาก','ผู้โอน','ผู้ส่ง'];
const LABEL_TO   = ['ไปยัง','ถึง','ผู้รับ','ผู้รับเงิน'];
const STOPWORDS  = /(คิวอาร์โค้ด|ตรวจสอบสถานะ|โปรดเก็บหลักฐาน|ติดต่อ|คำสั่ง|สำเร็จ|โอนเงิน|รายการ|รายละเอียด)/i;
const PUNCT_ONLY = /^[^A-Za-z0-9\u0E00-\u0E7F]+$/;

const tidy = (s='') =>
  String(s).replace(/\u200B|\u200C|\u200D|\uFEFF/g,'')
           .replace(/\r/g,'')
           .replace(/[ \t\f\v]+/g,' ')
           .trim();

function normalize(raw='') {
  return String(raw)
    .replace(/[–—−‐‒]/g,'-')
    .replace(/[：]/g,':')
    .replace(/(\d{1,2})[·•．•˙∙●◦∘·]\s*(\d{2})/g,'$1:$2')
    .replace(/[ \t]+/g,' ');
}

function toCEYear(yStr, hadThaiContext=true) {
  const y = parseInt(String(yStr), 10);
  if (String(yStr).length === 2) {
    if (hadThaiContext && y >= 60) return 2000 + y - 43; // 68 -> 2025
    return 2000 + y;
  }
  if (y > 2400) return y - 543;
  return y;
}

function numMoney(s) {
  if (!s) return 0;
  let t = String(s).replace(/[^\d.,]/g, '');
  if (t.includes(',') && t.includes('.')) t = t.replace(/,/g, '');
  else if (t.includes(',') && !t.includes('.')) t = t.replace(/,/g, '').replace(/(\d{2})$/, '.$1');
  else t = t.replace(/,/g, '');
  const v = parseFloat(t);
  return Number.isFinite(v) ? v : 0;
}

function getLines(text='') {
  return normalize(text).split(/\n/).map(tidy).filter(Boolean).map(x => ({ text: x }));
}

// ---------- Amount ----------
function findAmount(lines, text) {
  const cands = [];
  for (const L of lines) {
    if (FEE_WORD.test(L.text)) continue;
    if (/(จำนวน(?:เงิน)?|ยอด(?:รวม)?|ยอดชำระ|amount|total|บาท|THB)/i.test(L.text)) {
      const m = L.text.match(/([฿]?\s*[\d.,]+(?:\.\d{2})?)/);
      if (m) cands.push({ val: numMoney(m[1]), score: 10 + (L.maxX || 0) / 1000 });
    }
  }
  for (const L of lines) {
    if (FEE_WORD.test(L.text)) continue;
    const m = L.text.match(/\b([\d.,]{3,})\b/);
    if (m) cands.push({ val: numMoney(m[1]), score: 5 + (L.maxX || 0) / 1000 });
  }
  const filtered = cands.filter(c => c.val > 0 && c.val < 1e8);
  if (!filtered.length) return 0;
  filtered.sort((a,b) => (b.score - a.score) || (b.val - a.val));
  return filtered[0].val;
}

// ---------- Date & Time ----------
function parseDateTimeTTB(text, lines) {
  let date = null, time = null;

  // รูปแบบมาตรฐาน ttb: "15 ต.ค. 68, 11:42 น."
  const m1 = text.match(
    /\b(\d{1,2})\s*([ก-ฮ.]{1,12})\s*(\d{2,4})\s*[,，]?\s*(\d{1,2})\s*[:：.]\s*(\d{2})(?:\s*น\.?)?/i
  );
  if (m1) {
    const [, d, monTok, y, hh, mm] = m1;
    const mon = TH_MONTHS_NORM[monthKey(monTok)];
    if (mon) {
      date = `${toCEYear(y, true)}-${mon}-${String(d).padStart(2,'0')}`;
      time = `${String(hh).padStart(2,'0')}:${mm}`;
      return { date, time };
    }
  }

  // บรรทัดที่มี "วันที่" / "เวลา"
  for (const L of lines) {
    if (!date && /วันที่/i.test(L.text)) {
      const a = L.text.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
      if (a) {
        const [, d, m, y] = a;
        date = `${toCEYear(y, true)}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
      } else {
        const keys = Object.keys(TH_MONTHS).join('|');
        const b = L.text.match(new RegExp(`(\\d{1,2})\\s*(${keys})\\s*(\\d{2,4})`, 'i'));
        if (b) {
          const [, d, mon, y] = b;
          date = `${toCEYear(y, true)}-${TH_MONTHS[mon]}-${String(d).padStart(2,'0')}`;
        }
      }
    }
    if (!time && /เวลา/i.test(L.text)) {
      const t = L.text.match(TIME_RE);
      if (t) time = `${String(t[1]).padStart(2,'0')}:${t[2]}`;
    }
    if (date && time) break;
  }

  // Fallback: หาเวลา
  if (!time) {
    for (let i = 0; i < Math.min(12, lines.length); i++) {
      const L = lines[i];
      if (!L || /ค่าธรรมเนียม|fee/i.test(L.text)) continue;
      const t = L.text.match(TIME_RE);
      if (t) { time = `${String(t[1]).padStart(2,'0')}:${t[2]}`; break; }
    }
    if (!time) {
      const t = text.match(TIME_RE);
      if (t && !/ค่าธรรมเนียม.{0,12}\d{1,2}\s*[:：.]\s*\d{2}/i.test(text)) {
        time = `${String(t[1]).padStart(2,'0')}:${t[2]}`;
      }
    }
  }

  // Fallback จากรหัสอ้างอิง 202510161821...
  if (!time || !date) {
    const ref = text.match(/\b(20\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\d+\b/);
    if (ref) {
      const [, Y, M, D, H, Min] = ref;
      if (!date) date = `${Y}-${M}-${D}`;
      if (!time) time = `${H}:${Min}`;
    }
  }

  // สำรองสุดท้าย
  if (!time) {
    const t = text.match(TIME_RE);
    if (t) time = `${String(t[1]).padStart(2,'0')}:${t[2]}`;
  }
  if (!date) {
    const dmy = text.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})\b/);
    if (dmy) {
      const [, d, m, y] = dmy;
      date = `${toCEYear(y, true)}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    }
  }
  return { date, time };
}

// ---------- Name formatting (เน้นจัดเว้นวรรค) ----------
function normalizePrefix(raw='') {
  const t = String(raw).replace(/\s+/g,'');
  if (/^น\.?ส\.?$/i.test(t)) return 'น.ส.'; // คงรูปย่อ
  if (/^นางสาว$/i.test(t)) return 'นางสาว';
  if (/^นาย$/i.test(t)) return 'นาย';
  if (/^นาง$/i.test(t)) return 'นาง';
  return raw.trim();
}

// รวมตัวไทยที่ถูกแยกเป็นตัว ๆ -> คำเดียว
function joinThaiSingles(s) {
  if (!s) return s;
  const toks = String(s).trim().split(/\s+/);
  const out=[]; let buf='';
  const isSingleThai = t => /^[\u0E00-\u0E7F]{1,2}$/.test(t);
  for (const t of toks) {
    if (isSingleThai(t)) buf += t;
    else { if (buf){ out.push(buf); buf=''; } out.push(t); }
  }
  if (buf) out.push(buf);
  return out.join(' ').trim();
}

// รวมชิ้นไทยสั้น ๆ ที่คั่นด้วยช่องว่าง (1–4 ตัว) -> ติดกัน (คงแสงธรรม, น้อยสุภาพ ฯลฯ)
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

// คำใบ้นามสกุลสำหรับเดารอยตัด
const SUR_HINT = /(วงศ์|ศรี|แสง|ทอง|น้อย|กุล|บุญ|ใจ|ดวง|เทพ|ธรรม|ชาติ|สุข|เพชร|จันทร์|ไชย|ชัย|พงศ์|พงษ์|ภักดี|มงคล|กานต์|ทิพย์)/;

function rebuildThaiFullname(prefix, tailNoSpaces) {
  // เจอ hint ของนามสกุล → ผ่าตรงนั้น
  const m = tailNoSpaces.match(new RegExp(`^(.+?)(${SUR_HINT.source}.*)$`));
  if (m) {
    let head = m[1], sur = m[2];
    // เคสชื่อจบด้วย "คง" → ย้าย "คง" ไปขึ้นต้นนามสกุล (คงแสงธรรม)
    if (/คง$/.test(head)) { head = head.slice(0,-2); sur = 'คง' + sur; }
    return `${prefix ? prefix + ' ' : ''}${head} ${sur}`.replace(/\s+/g,' ').trim();
  }
  // ไม่เจอ hint: ผ่าทางท้าย ~4–6 ตัว
  const cut = Math.min(6, Math.max(4, Math.floor(tailNoSpaces.length/2)));
  const pos = Math.max(2, tailNoSpaces.length - cut);
  return `${prefix ? prefix + ' ' : ''}${tailNoSpaces.slice(0,pos)} ${tailNoSpaces.slice(pos)}`.replace(/\s+/g,' ').trim();
}

// ล้าง + จัดรูปชื่อให้เป็น "คำนำหน้า ชื่อ นามสกุล"
function beautifyThaiName(raw) {
  if (!raw) return null;
  let t = tidy(raw);
  if (!t || PUNCT_ONLY.test(t)) return null;

  // ตัด label ต้นบรรทัด + เลขบัญชี mask ท้ายบรรทัด
  const labelRe = new RegExp(`^(?:${[...LABEL_FROM, ...LABEL_TO].join('|')})[\\s()\\[\\]:\\-]*`);
  t = t.replace(labelRe, '').replace(/\s*x{2,}[x\\d-]*\s*$/i,'').trim();

  // ไม่เอาคำธนาคาร/ตัวเลข/ข้อความระบบ
  if (BANK_WORDS.test(t) || /\d/.test(t) || STOPWORDS.test(collapseThaiForCheck(t))) return null;

  // รวมคำที่แตก
  t = joinThaiSingles(t);
  t = joinShortThaiSegments(t);

  // จับคำนำหน้า ถ้ามี
  let prefix = '';
  const pm = t.match(/^(นางสาว|น\.ส\.?|นส\.?|นาย|นาง)\s*([\u0E00-\u0E7F].*)$/);
  if (pm) { prefix = normalizePrefix(pm[1]); t = pm[2].trim(); }

  // แตกเป็นคำ ๆ
  const words = t.split(/\s+/).filter(Boolean);

  // ✅ กรณีเหลือ "2 คำไทย" (เช่น "ปณิตตราน้อย สุภาพ")
  // ลองรวมแล้วผ่าตาม SUR_HINT เพื่อได้ "ปณิตตรา | น้อยสุภาพ"
  if (words.length === 2 && /^[\u0E00-\u0E7F]+$/.test(words[0] + words[1])) {
    const combo = collapseThaiForCheck(words.join(' ')); // ปณิตตราน้อยสุภาพ
    const mm = combo.match(new RegExp(`^(.+?)(${SUR_HINT.source}.*)$`));
    if (mm) {
      let head = mm[1], sur = mm[2];
      if (/คง$/.test(head)) { head = head.slice(0, -2); sur = 'คง' + sur; } // เคส "…คง|แสงธรรม"
      return `${prefix ? prefix + ' ' : ''}${head} ${sur}`.replace(/\s+/g, ' ').trim();
    }
    // ถ้าเดาไม่ได้จริง ๆ ก็คืนแบบ 2 คำเดิม
    return `${prefix ? prefix + ' ' : ''}${words[0]} ${words[1]}`.trim();
  }

  // ถ้าเหลือก้อนไทยติดกัน → เดา “ชื่อ นามสกุล”
  const collapsed = collapseThaiForCheck(t);
  if (/^[\u0E00-\u0E7F]+$/.test(collapsed)) {
    return rebuildThaiFullname(prefix, collapsed);
  }

  // ถ้ามีก้อนไทย ≥ 2 ก้อน → รวมแล้วเดา
  const thaiOnly = words.filter(w => /^[\u0E00-\u0E7F]+$/.test(w));
  if (thaiOnly.length >= 2) {
    return rebuildThaiFullname(prefix, collapseThaiForCheck(thaiOnly.join(' ')));
  }

  return null;
}

// ---------- Names extraction ----------
function findNamesTTB(lines) {
  const found = [];

  // A) จากบรรทัดเลขบัญชี → ย้อนขึ้นไปหา “ชื่อ” 1–2 บรรทัด
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i]?.text || '';
    if (!L) continue;
    if (ACCT_LIKE.test(L)) {
      for (let k = 1; k <= 2; k++) {
        const prev = lines[i - k]?.text || '';
        if (!prev) continue;
        const name = beautifyThaiName(prev);
        if (name && TH.test(name)) { found.push(name); break; }
      }
    }
    if (found.length >= 2) break;
  }

  // B) ยังไม่ครบสองชื่อ → เก็บ candidate ทั้งเอกสาร
  if (found.length < 2) {
    const candidates = lines
      .map(L => beautifyThaiName(L.text))
      .filter(Boolean)
      .filter(t => !/(ยอด|จำนวน|คำสั่ง|วันที่|เวลา|รหัสอ้างอิง)/.test(t));
    for (const c of candidates) {
      if (!found.includes(c)) found.push(c);
      if (found.length >= 2) break;
    }
  }

  // คืนค่า
  return { senderName: found[0] || null, receiverName: found[1] || null };
}

// ---------- Main ----------
async function parseTTB(input = { text: '', lines: [] }) {
  let text = '';
  let lines = [];

  if (typeof input === 'string') {
    text = input || '';
    lines = getLines(text);
  } else if (input && typeof input === 'object') {
    text = input.text || '';
    lines = Array.isArray(input.lines) && input.lines.length
      ? input.lines.map(L => ({ text: tidy(L.text || String(L)) })).filter(L => L.text)
      : getLines(text);
  } else {
    lines = [];
  }

  const amount = findAmount(lines, text) || 0;
  const { date: txnDate, time: txnTime } = parseDateTimeTTB(text, lines);
  const { senderName, receiverName } = findNamesTTB(lines);

  return {
    driverId: 'ttb',
    amount,
    txnDate: txnDate || null,
    txnTime: txnTime || null,
    senderName: senderName || null,
    receiverName: receiverName || null,
  };
}

module.exports = { id: 'ttb', parse: parseTTB };
