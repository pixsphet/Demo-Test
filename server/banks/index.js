// server/banks/index.js
const generic = require('./generic');
const ttb     = require('./ttb');
const kbank   = require('./kbank');
const scb     = require('./scb');
const bay     = require('./bay');
const ktb     = require('./ktb');
const bbl     = require('./bbl');
const gsb     = require('./gsb');
const ghb     = require('./ghb');
const reader  = require('./reader');

// ===== Helpers (เดิมๆ เผื่อไดรเวอร์ใช้) =====
const TH_MONTHS = {
  'ม.ค.':'01','ก.พ.':'02','มี.ค.':'03','เม.ย.':'04','พ.ค.':'05','มิ.ย.':'06',
  'ก.ค.':'07','ส.ค.':'08','ก.ย.':'09','ต.ค.':'10','พ.ย.':'11','ธ.ค.':'12',
  'มกราคม':'01','กุมภาพันธ์':'02','มีนาคม':'03','เมษายน':'04','พฤษภาคม':'05','มิถุนายน':'06',
  'กรกฎาคม':'07','สิงหาคม':'08','กันยายน':'09','ตุลาคม':'10','พฤศจิกายน':'11','ธันวาคม':'12'
};
const monthKey = (s='') => s.replace(/[^ก-ฮ.]/g,'');
const TH_MONTHS_NORM = Object.fromEntries(Object.entries(TH_MONTHS).map(([k,v]) => [monthKey(k), v]));

function toCEYear(yStr, hadThaiContext = false) {
  const yTxt = String(yStr);
  let y = parseInt(yTxt, 10);
  if (yTxt.length === 2) {
    if (hadThaiContext && y >= 60) return 2000 + y - 43; // 68 (พ.ศ.) -> 2025
    return 2000 + y;
  }
  if (y > 2400) return y - 543; // BE -> CE
  return y;
}

// 15 ต.ค. 68, 11:42 น. / 16 ตุลาคม 2568 18:59
function parseThaiDateTimeLoose(text='') {
  const m = text.match(/\b(\d{1,2})\s*([ก-ฮ.\u0E00-\u0E7F]{2,12})\s*(\d{2,4})\s*[,，]?\s*(\d{1,2})[:.](\d{2})(?:\s*น\.?)?/i);
  if (!m) return null;
  const [ , d, monTok, y, hh, mm ] = m;
  const mon = TH_MONTHS_NORM[monthKey(monTok)];
  if (!mon) return null;
  const year = toCEYear(y, true);
  return { date: `${year}-${mon}-${String(d).padStart(2,'0')}`, time: `${String(hh).padStart(2,'0')}:${mm}` };
}

// ===== Amount helpers =====
function findMoneyTokens(s='') {
  const out = [];
  const rx = /฿?\s*([0-9]{1,3}(?:,[0-9]{3})*\.[0-9]{2}|[0-9]+\.[0-9]{2})\b/g;
  let m; while ((m = rx.exec(s))) out.push(m[1]);
  return out;
}
const toNumberMoney = s => parseFloat(String(s).replace(/,/g,''));

function findRightAlignedAmount(lines = [], labelRe) {
  for (let i=0;i<lines.length;i++){
    const L0 = lines[i]?.text || '';
    if (!labelRe.test(L0)) continue;

    const here = findMoneyTokens(L0);
    if (here.length) return toNumberMoney(here.pop());

    for (let k=1;k<=2;k++){
      const Lk = lines[i+k]?.text || '';
      if (!Lk) continue;
      if (/ค่าธรรมเนียม|fee/i.test(Lk)) continue;
      const there = findMoneyTokens(Lk);
      if (there.length) return toNumberMoney(there.pop());
    }
  }
  return 0;
}
function findAnyAmount(lines = [], text = '') {
  const cands = [];
  for (const L of lines) {
    if (/ค่าธรรมเนียม|fee/i.test(L.text)) continue;
    const toks = findMoneyTokens(L.text);
    for (const t of toks) cands.push(toNumberMoney(t));
  }
  if (!cands.length) {
    const toks2 = findMoneyTokens(text);
    for (const t of toks2) cands.push(toNumberMoney(t));
  }
  return cands.length ? Math.max(...cands) : 0;
}

function pullNameAfter(lines, labelRe) {
  const isJunk = (s='') => {
    const compact = s.replace(/\s+|\./g,'');
    return (
      /ธนาคาร|กสิกร|กรุงไทย|กรุงเทพ|ไทยพาณิชย์|กรุงศรี|ออมสิน|ยูโอบี|ทหารไทย|อาคารสงเคราะห์|KBank|SCB|KTB|BBL|BAY|TTB|UOB|GSB|GHB/i.test(compact) ||
      /[0-9xX＊*]{4,}/.test(s) ||
      /พร้อมเพย์|Prompt\s*Pay/i.test(s)
    );
  };
  for (let i=0;i<lines.length;i++){
    const L = lines[i]?.text || '';
    if (!labelRe.test(L)) continue;
    for (let k=1;k<=3;k++){
      const s = (lines[i+k]?.text || '').trim();
      if (!s) continue;
      if (!isJunk(s)) return s;
    }
  }
  return null;
}

const helpers = {
  TH_MONTHS_NORM, toCEYear, parseThaiDateTimeLoose,
  findRightAlignedAmount, findAnyAmount, pullNameAfter,
};

// ---------- Driver map ----------
const DRIVERS = { 
  generic, 
  ttb, 
  kbank, 
  scb, 
  bay, krungsri: bay, 
  ktb,  
  bbl, bangkokbank: bbl,
  gsb,
  ghb,
};

async function parseByBank({ bankId, ocr, mode = 'both' }) {
  // 1) อ่านแบบ "ไม่แยกฟิลด์" เสมอ ด้วย reader
  const raw = await reader.parse(ocr); // { text, lines, lineCount, ... }

  // 2) ถ้าอยากได้แบบ “แยกฟิลด์” ด้วย
  let parsed = null;
  let driverId = 'reader';
  if (mode !== 'raw') {
    const driver = (bankId && DRIVERS[bankId]) ? DRIVERS[bankId] : generic;
    parsed = await driver.parse({ text: raw.text, lines: raw.lines, helpers });
    driverId = driver.id;
  }


  return {
    driverId,
    raw,
    ...(parsed ? { parsed } : {})
  };
}

module.exports = { parseByBank };
