// server/banks/bay.js
// Krungsri (BAY) driver (robust): amount + txnDate + txnTime + senderName + receiverName
// ใช้ได้ทั้ง parse(ocrText) และ parse({ text, lines })

// ---------- Thai months ----------
const TH_MONTHS = {
  'ม.ค.':'01','ก.พ.':'02','มี.ค.':'03','เม.ย.':'04','พ.ค.':'05','มิ.ย.':'06',
  'ก.ค.':'07','ส.ค.':'08','ก.ย.':'09','ต.ค.':'10','พ.ย.':'11','ธ.ค.':'12',
  'มกราคม':'01','กุมภาพันธ์':'02','มีนาคม':'03','เมษายน':'04','พฤษภาคม':'05','มิถุนายน':'06',
  'กรกฎาคม':'07','สิงหาคม':'08','กันยายน':'09','ตุลาคม':'10','พฤศจิกายน':'11','ธันวาคม':'12',
  // เขียนแบบย่อไม่มีจุด
  'มค':'01','กพ':'02','มีค':'03','เมย':'04','พค':'05','มิย':'06','กค':'07','สค':'08','กย':'09','ตค':'10','พย':'11','ธค':'12'
};
const monthKey = s => String(s || '').replace(/[^\u0E00-\u0E7F]/g,'');
const TH_MONTHS_NORM = Object.fromEntries(Object.entries(TH_MONTHS).map(([k,v]) => [monthKey(k), v]));

// ---------- Constants & helpers ----------
const BANK_WORDS = /(krungsri|กรุงศรี|SCB|KBank|KBANK|กรุงไทย|กรุงเทพ|ออมสิน|UOB|BBL|BAY|ธนาคาร|Bangkok\s*Bank)/i;
const BANK_NOISE = /\b(?:krungs?ri?|rungs?|crungs?ri?|ungsri|krungsn|krungsm)\b/ig; // ล้าง noise “krungsri แตกคำ”
const FEE_WORD  = /ค่าธรรมเนียม|fee/i;
const ACCT_MASK = /(x{2,}|X{2,}|XXX)[-\dxX]+/;
const TH        = /[\u0E00-\u0E7F]/;
const TIME_RE   = /(?<!\d)(\d{1,2})\s*[:：.·•]\s*(\d{2})(?::\d{2})?/;

const LABEL_FROM = ['จาก','ผู้โอน','ผู้ส่ง'];
const LABEL_TO   = ['ไปยัง','ถึง','ผู้รับ','ผู้รับเงิน'];
const STOPWORDS  = /(สแกนตรวจสอบ|ตรวจสอบสถานะ|โปรดเก็บหลักฐาน|สอบถาม|ติดต่อ)/i;
const PUNCT_ONLY = /^[^A-Za-z0-9\u0E00-\u0E7F]+$/;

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
    .replace(/([ก-๙]\.)\s*(\d{4})/g,'$1 $2') // <— ใช้ช่วงอักษรไทยเต็ม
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
    const m1 = L.text.match(/จำนวน(?:เงิน)?[:\s]*([฿]?\s*[\d.,]+(?:\.\d{2})?)/i);
    if (m1) cands.push({ val:numMoney(m1[1]), score:20 });
    const m2 = L.text.match(/([\d][\d,]*\.\d{2})\s*(?:THB|บาท)/i);
    if (m2) cands.push({ val:numMoney(m2[1]), score:15 });
  }
  const m3 = normalize(text).match(/([\d][\d,]*\.\d{2})\s*(?:THB|บาท)/i);
  if (m3) cands.push({ val:numMoney(m3[1]), score:10 });
  const filtered = cands.filter(c => c.val>0 && c.val<1e9);
  if (!filtered.length) return 0;
  filtered.sort((a,b)=> (b.score-a.score) || (b.val-a.val));
  return filtered[0].val;
}

// ---------- Date & Time ----------
function parseDateTime(text, lines) {
  let date=null, time=null;
  const t = normalize(text);

  // Krungsri มักเป็น "06 มี.ค. 2562 12:54:46" หรือ "06 มี.ค.2562 12:54"
  let m = t.match(/(\d{1,2})\s*([ก-๙.]{1,12})\s*(\d{2,4})\s+(\d{1,2})\s*[:：.·•]\s*(\d{2})(?::\d{2})?/); // <— [ก-๙]
  if (m) {
    const [, d, monTok, y, hh, mm] = m;
    const mon = TH_MONTHS_NORM[monthKey(monTok)];
    if (mon) return { date:`${toCEYear(y)}-${mon}-${String(d).padStart(2,'0')}`, time:`${String(hh).padStart(2,'0')}:${mm}` };
  }

  for (const L of lines) {
    if (!date) {
      const a = L.text.match(/(\d{1,2})\s*([ก-๙.]{1,12})\s*(\d{2,4})/); // <— [ก-๙]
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
  return { date, time };
}

// ---------- Name helpers ----------
const TITLES = ['นาย','นาง','นางสาว','น.ส.','นส.','เด็กชาย','เด็กหญิง','ด.ช.','ด.ญ.','บริษัท','บจก.','หจก.'];

const isThai = s => /^[\u0E00-\u0E7F]+$/.test(s);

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
const SUR_HINT = /(วงศ์|ศรี|แสง|ทอง|น้อย|กุล|บุญ|ใจ|ดวง|เทพ|ธรรม|ชาติ|สุข|เพชร|จันทร์|ไชย|ชัย|พงศ์|พงษ์|ภักดี|มงคล|กานต์|ทิพย์)/;
function rebuildThaiFullname(prefix, thaiTailNoSpaces) {
  const hint = thaiTailNoSpaces.match(new RegExp(`^(.+?)(${SUR_HINT.source}.*)$`));
  if (hint) return `${prefix} ${hint[1]} ${hint[2]}`.replace(/\s+/g,' ').trim();
  const cut = Math.min(6, Math.max(4, Math.floor(thaiTailNoSpaces.length/2)));
  const pos = Math.max(2, thaiTailNoSpaces.length - cut);
  return `${prefix} ${thaiTailNoSpaces.slice(0,pos)} ${thaiTailNoSpaces.slice(pos)}`.replace(/\s+/g,' ').trim();
}

function cleanNameCandidate(s) {
  if (!s) return null;
  let t = String(s).trim();

  // ตัดอักขระนำ/ท้ายทั่วไป
  t = t.replace(/^[^A-Za-z\u0E00-\u0E7F]+/, '').replace(/[^A-Za-z\u0E00-\u0E7F]+$/, '');

  // ตัด label ต้นบรรทัด ("จาก", "ไปยัง")
  const labels = [...LABEL_FROM, ...LABEL_TO].map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
  t = t.replace(new RegExp(`^(?:${labels})(?:[\\s()\\[\\]:\\-]+)*`), '');

  // ตัดเลขบัญชี mask ท้ายบรรทัด
  t = t.replace(/\s*x{1,}[x\d-]*\s*$/i,'').trim();

  // ล้าง bank noise ที่แตกคำยับ ๆ ออก
  t = t.replace(BANK_NOISE, ' ').replace(/\s{2,}/g,' ').trim();

  if (!t || PUNCT_ONLY.test(t)) return null;

  // ฟื้นสเปซภาษาไทย
  t = joinThaiSingles(t);
  t = joinShortThaiSegments(t);
  t = t.replace(/^(นางสาว|น\.ส\.?|นาย|นาง)\s*([\u0E00-\u0E7F].*)$/, '$1 $2');

  const collapsed = collapseThaiForCheck(t).replace(/ส[ําํ]เร็จ/g,'สำเร็จ');
  if (/^โอนเงิน.*สำเร็จ/.test(collapsed)) return null;
  if (STOPWORDS.test(collapsed)) return null;

  if (/(^|[^A-Za-z])[xX]{2,}([^A-Za-z]|$)/.test(t)) return null;
  if (/\d/.test(t)) return null;
  if (ACCT_MASK.test(t)) return null;
  if (BANK_WORDS.test(t)) return null;

  // เดาแบ่งชื่อ-สกุลเมื่อเป็น "คำนำหน้า + ไทยก้อนเดียว"
  const m = t.match(/^(นางสาว|น\.ส\.?|นาย|นาง)\s+([\u0E00-\u0E7F\s]+)$/);
  if (m) {
    const prefix = m[1];
    const tailNoSpaces = collapseThaiForCheck(m[2]);
    t = rebuildThaiFullname(prefix, tailNoSpaces);
  }
  if (['จาก','ไปยัง','ผู้รับ','ผู้รับเงิน'].includes(t)) return null;
  return t;
}

// ตรวจ label แบบยืดหยุ่น (เช็กแบบ includes + แบบลบช่องว่างไทยคั่น + regex แทรก \s*)
function includesLabel(lineText, label) {
  const t = String(lineText || '');
  if (t.includes(label)) return true;
  const collapsed = collapseThaiForCheck(t);
  if (collapsed.includes(label)) return true;
  const re = new RegExp(label.split('').join('\\s*')); // ex: 'ไปยัง' -> /ไป\s*ย\s*ง/
  return re.test(t);
}

function findIndexByLabels(lines, labels) {
  for (const lab of labels) {
    const idx = lines.findIndex(L => includesLabel(L.text, lab));
    if (idx !== -1) return { idx, lab };
  }
  return { idx:-1, lab:null };
}

function collectNameCandidates(lines) {
  const list = [];
  const seen = new Set();
  for (let i=0;i<lines.length;i++){
    const raw = lines[i].text || '';
    if (!raw || !TH.test(raw)) continue;
    const name = cleanNameCandidate(raw);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    list.push({ name, idx:i, hasPrefix:/^(นางสาว|น\.ส\.?|นาย|นาง)\b/.test(name), len:name.length });
  }
  return list;
}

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

// BAY รูปแบบบ่อย: label "จาก" / "ไปยัง" แล้วตามด้วย "ชื่อ" บรรทัดถัดไป และ "เลขบัญชี mask" อีกบรรทัด
function findNames(lines) {
  const { idx: fromIdx } = findIndexByLabels(lines, LABEL_FROM);
  const { idx: toIdx }   = findIndexByLabels(lines, LABEL_TO);

  const candidates = collectNameCandidates(lines);

  // heuristic: ถัดจาก label แล้วข้ามบรรทัดที่เป็น mask
  const nextNameAfter = (idx) => {
    if (idx < 0) return null;
    for (let i = idx+1; i <= idx+4 && i < lines.length; i++) {
      const t = lines[i]?.text || '';
      if (!t) continue;
      if (ACCT_MASK.test(t)) continue; // ข้ามเลขบัญชี mask
      const cand = cleanNameCandidate(t);
      if (cand) return cand;
    }
    // ถ้าไม่เจอ ลองดูบรรทัดก่อนเลขบัญชี mask
    for (let i = idx+1; i <= idx+6 && i < lines.length; i++) {
      if (ACCT_MASK.test(lines[i]?.text || '')) {
        const prev = cleanNameCandidate(lines[i-1]?.text || '');
        if (prev) return prev;
      }
    }
    return null;
  };

  let sender = nextNameAfter(fromIdx);
  let receiver = nextNameAfter(toIdx);

  // Fallback ด้วย closest candidates ถ้า label-based ไม่เจอ
  if (!sender && candidates.length) sender = fromIdx >= 0 ? pickClosest(candidates, fromIdx) : candidates[0].name;
  if (!receiver && candidates.length) receiver = toIdx >= 0 ? pickClosest(candidates, toIdx, sender) : null;

  // กันชื่อซ้ำ
  if (receiver === sender) {
    const alt = candidates.find(c => c.name !== sender);
    if (alt) receiver = alt.name;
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
    driverId: 'bay',
    amount,
    txnDate: txnDate || null,
    txnTime: txnTime || null,
    senderName: senderName || null,
    receiverName: receiverName || null,
  };
}

module.exports = { id: 'bay', parse };
