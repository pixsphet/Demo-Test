// server/banks/gsb.js
// Government Savings Bank (GSB / MyMo) driver
// amount + txnDate + txnTime + senderName + receiverName
// ใช้ได้ทั้ง parse(ocrText) และ parse({ text, lines })

// ---------- Thai months ----------
const TH_MONTHS = {
  'ม.ค.':'01','ก.พ.':'02','มี.ค.':'03','เม.ย.':'04','พ.ค.':'05','มิ.ย.':'06',
  'ก.ค.':'07','ส.ค.':'08','ก.ย.':'09','ต.ค.':'10','พ.ย.':'11','ธ.ค.':'12',
  'มกราคม':'01','กุมภาพันธ์':'02','มีนาคม':'03','เมษายน':'04','พฤษภาคม':'05','มิถุนายน':'06',
  'กรกฎาคม':'07','สิงหาคม':'08','กันยายน':'09','ตุลาคม':'10','พฤศจิกายน':'11','ธันวาคม':'12',
  'มค':'01','กพ':'02','มีค':'03','เมย':'04','พค':'05','มิย':'06','กค':'07','สค':'08','กย':'09','ตค':'10','พย':'11','ธค':'12'
};
const monthKey = s => String(s || '').replace(/[^\u0E00-\u0E7F]/g,'');
const TH_MONTHS_NORM = Object.fromEntries(Object.entries(TH_MONTHS).map(([k,v]) => [monthKey(k), v]));

// ---------- Constants & helpers ----------
const BANK_WORDS = /(ออมสิน|GSB|MyMo|Government\s*Savings\s*Bank|ธนาคารออมสิน)/i;
const FEE_WORD  = /ค่าธรรมเนียม|fee/i;
const ACCT_MASK = /(x{2,}|X{2,}|XXX)[-\dxX]+/;
const TH        = /[\u0E00-\u0E7F]/;
const TIME_RE   = /(?<!\d)(\d{1,2})\s*[:：.·•]\s*(\d{2})(?::\d{2})?/;

const LABEL_FROM = ['จาก','ผู้โอน','ผู้ส่ง'];
const LABEL_TO   = ['ถึง','ไปยัง','ผู้รับ','ผู้รับเงิน'];
// ✅ กันข้อความท้ายสลิปไม่ให้กลายเป็นชื่อ
const STOPWORDS  = /(รายการโอนเงินสำเร็จ|โอนเงินสำเร็จ|รหัสอ้างอิง|หมายเลขอ้างอิง|สแกน|ตรวจสอบ|QR\s*Code|รายละเอียด(?:\s*ของ)?\s*รายการ)/i;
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
    .replace(/[：，]/g, m => (m === '，' ? ',' : ':'))
    .replace(/(\d{1,2})[·•．•˙∙●◦∘·]\s*(\d{2})/g,'$1:$2')
    .replace(/([ก-๙]\.)\s*(\d{4})/g,'$1 $2')
    .replace(/[ \t]+/g,' ');
}

const toCEYear = yStr => {
  const y = parseInt(String(yStr),10);
  if (y > 2400) return y - 543;
  if (String(y).length === 2) return y + 1957;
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

  // 1) แบบ label+เลขอยู่บรรทัดถัดไป
  for (let i = 0; i < lines.length; i++) {
    const cur = lines[i].text;
    if (/จำนวน(?:เงิน)?/i.test(cur)) {
      const next = (lines[i+1]?.text || '').trim();
      const m = next.match(/^([฿]?\s*[\d.,]+(?:\.\d{2})?)$/);
      if (m) cands.push({ val: numMoney(m[1]), score: 30 });
    }
  }

  // 2) อยู่บรรทัดเดียวกัน
  for (const L of lines) {
    if (FEE_WORD.test(L.text)) continue;
    const m1 = L.text.match(/จำนวน(?:เงิน)?[:\s]*([฿]?\s*[\d.,]+(?:\.\d{2})?)/i);
    if (m1) cands.push({ val:numMoney(m1[1]), score:25 });
  }

  // 3) บรรทัดเป็น "ตัวเลขล้วน" (ไม่มี THB/บาท)
  for (const L of lines) {
    if (FEE_WORD.test(L.text)) continue;
    const m = L.text.match(/^\s*([฿]?\s*[\d][\d,]*(?:\.\d{2})?)\s*$/);
    if (m) cands.push({ val:numMoney(m[1]), score:18 });
  }

  // 4) fallback หาเลขทศนิยมทั้งหมดจาก text (กรองบรรทัดที่เป็นค่าธรรมเนียมออก)
  const allDec = [];
  for (const L of lines) {
    if (FEE_WORD.test(L.text)) continue;
    const ms = [...L.text.matchAll(/(\d[\d,]*\.\d{2})/g)].map(m=>numMoney(m[1]));
    allDec.push(...ms);
  }
  if (allDec.length) cands.push({ val: Math.max(...allDec), score:10 });

  const filtered = cands.filter(c => c.val > 0 && c.val < 1e12);
  if (!filtered.length) return 0;
  filtered.sort((a,b)=> (b.score-a.score) || (b.val-a.val));
  return filtered[0].val;
}

// ---------- Date & Time ----------
function parseDateTime(text, lines) {
  let date=null, time=null;
  const t = normalize(text);

  let m = t.match(/(\d{1,2})\s*([ก-๙.]{1,12})\s*(\d{2,4})\s*[,\- ]\s*(\d{1,2})\s*[:：.·•]\s*(\d{2})(?::\d{2})?/);
  if (m) {
    const [, d, monTok, y, hh, mm] = m;
    const mon = TH_MONTHS_NORM[monthKey(monTok)];
    if (mon) return { date:`${toCEYear(y)}-${mon}-${String(d).padStart(2,'0')}`, time:`${String(hh).padStart(2,'0')}:${mm}` };
  }

  for (const L of lines) {
    if (!date) {
      const a = L.text.match(/(\d{1,2})\s*([ก-๙.]{1,12})\s*(\d{2,4})/);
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

  // ตัดอักขระนำ/ท้าย + label
  t = t.replace(/^[^A-Za-z\u0E00-\u0E7F]+/, '').replace(/[^A-Za-z\u0E00-\u0E7F]+$/, '');
  const labels = [...LABEL_FROM, ...LABEL_TO].map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
  t = t.replace(new RegExp(`^(?:${labels})(?:[\\s()\\[\\]:\\-]+)*`), '');

  // ตัดเลขบัญชี mask
  t = t.replace(/\s*x{1,}[x\d-]*\s*$/i,'').trim();

  if (!t || PUNCT_ONLY.test(t)) return null;

  // ฟื้นคำไทยและรวมชิ้นสั้น
  t = joinThaiSingles(t);
  t = joinShortThaiSegments(t);

  // สเปซหลังคำนำหน้า
  t = t.replace(/^(นางสาว|น\.ส\.?|นาย|นาง)\s*([\u0E00-\u0E7F].*)$/, '$1 $2');

  const collapsed = collapseThaiForCheck(t).replace(/ส[ําํ]เร็จ/g,'สำเร็จ');
  if (/^รายการ.*สำเร็จ|^โอนเงิน.*สำเร็จ/.test(collapsed)) return null;
  if (STOPWORDS.test(collapsed)) return null;

  if (/(^|[^A-Za-z])[xX]{2,}([^A-Za-z]|$)/.test(t)) return null;
  if (/\d/.test(t)) return null;
  if (ACCT_MASK.test(t)) return null;
  if (BANK_WORDS.test(t)) return null;

  const m = t.match(/^(นางสาว|น\.ส\.?|นาย|นาง)\s+([\u0E00-\u0E7F\s]+)$/);
  if (m) {
    const prefix = m[1];
    const tailNoSpaces = collapseThaiForCheck(m[2]);
    return rebuildThaiFullname(prefix, tailNoSpaces);
  }

  if (['จาก','ถึง','ไปยัง','ผู้รับ','ผู้รับเงิน'].includes(t)) return null;
  return t;
}

// label matcher ยืดหยุ่น
function includesLabel(lineText, label) {
  const s = String(lineText || '');
  if (s.includes(label)) return true;
  const collapsed = collapseThaiForCheck(s);
  if (collapsed.includes(label)) return true;
  const re = new RegExp(label.split('').join('\\s*'));
  return re.test(s);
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
    if (BANK_WORDS.test(raw)) continue;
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

// GSB สลิป: "จาก" → (โลโก้/ชื่อธนาคาร) → "บัญชี mask" และ "ถึง" ก็คล้ายกัน
function findNames(lines) {
  const { idx: fromIdx } = findIndexByLabels(lines, LABEL_FROM);
  const { idx: toIdx }   = findIndexByLabels(lines, LABEL_TO);

  const nextNameAfter = (idx) => {
    if (idx < 0) return null;
    for (let i = idx+1; i <= idx+6 && i < lines.length; i++) {
      const t = lines[i]?.text || '';
      if (!t) continue;
      if (BANK_WORDS.test(t)) continue;
      if (ACCT_MASK.test(t)) continue;
      const cand = cleanNameCandidate(t);
      if (cand) return cand;
    }
    for (let i = idx+1; i <= idx+8 && i < lines.length; i++) {
      if (BANK_WORDS.test(lines[i]?.text || '') || ACCT_MASK.test(lines[i]?.text || '')) {
        const prev = cleanNameCandidate(lines[i-1]?.text || '');
        if (prev) return prev;
      }
    }
    return null;
  };

  let sender = nextNameAfter(fromIdx);
  let receiver = nextNameAfter(toIdx);

  if (!sender || !receiver) {
    const cands = collectNameCandidates(lines);
    if (!sender && cands.length) sender = fromIdx >= 0 ? pickClosest(cands, fromIdx) : cands[0].name;
    if (!receiver && cands.length) {
      receiver = toIdx >= 0 ? pickClosest(cands, toIdx, sender) : (cands.find(c => c.name !== sender)?.name || null);
    }
  }

  if (receiver === sender) receiver = null;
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
    driverId: 'gsb',
    amount,
    txnDate: txnDate || null,
    txnTime: txnTime || null,
    senderName: senderName || null,
    receiverName: receiverName || null,
  };
}

module.exports = { id: 'gsb', parse };
