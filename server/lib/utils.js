// server/lib/utils.js
const THAI_DIGITS = { '๐':'0','๑':'1','๒':'2','๓':'3','๔':'4','๕':'5','๖':'6','๗':'7','๘':'8','๙':'9' };
const TH_MONTHS = {
  'ม.ค.':'01','ก.พ.':'02','มี.ค.':'03','เม.ย.':'04','พ.ค.':'05','มิ.ย.':'06',
  'ก.ค.':'07','ส.ค.':'08','ก.ย.':'09','ต.ค.':'10','พ.ย.':'11','ธ.ค.':'12',
  'มกราคม':'01','กุมภาพันธ์':'02','มีนาคม':'03','เมษายน':'04','พฤษภาคม':'05','มิถุนายน':'06',
  'กรกฎาคม':'07','สิงหาคม':'08','กันยายน':'09','ตุลาคม':'10','พฤศจิกายน':'11','ธันวาคม':'12'
};
const monthKey = s => String(s||'').replace(/[^ก-ฮ.]/g,'');

function fixThaiSpacing(s='') {
  return String(s||'')
    .replace(/[\u200B-\u200D\u2060\u00A0]/g, '')
    .replace(/\s*([.:\/,-])\s*/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
function normalize(raw='') {
  return fixThaiSpacing(
    String(raw)
      .replace(/[๐-๙]/g, d => THAI_DIGITS[d] || d)
      .replace(/เวลา\s*(\d{1,2})\.(\d{2})/gi, 'เวลา $1:$2')
  );
}

function toCEYear(yStr, hadThaiContext=false) {
  const y = parseInt(yStr, 10);
  if (yStr.length === 2) {
    // ถ้าอยู่ในบริบทไทย (มีเดือนไทย/คำไทย) → 68 หมายถึง 2568 → ค.ศ. 2025
    return hadThaiContext && y >= 60 ? 2000 + y - 43 : 2000 + y;
  }
  return y > 2400 ? y - 543 : y;
}

function parseThaiDateTimeLoose(text='') {
  // ครอบคลุม: 15 ต.ค. 68, 11:42 น. | 16 ตุลาคม 2568 18:59
  const m = text.match(/\b(\d{1,2})\s*([ก-ฮ.]+)\s*(\d{2,4})\s*[,，]?\s*(\d{1,2})[:.](\d{2})(?:\s*น\.?)?/i);
  if (!m) return null;
  const [, d, monTok, y, hh, mm] = m;
  const mon = TH_MONTHS[monthKey(monTok)];
  if (!mon) return null;
  const year = toCEYear(String(y), true);
  return { date: `${year}-${mon}-${String(d).padStart(2,'0')}`, time: `${String(hh).padStart(2,'0')}:${mm}` };
}

// แปลงเลขเงินอย่างปลอดภัย
function toNumberMoney(s) {
  if (!s) return 0;
  s = String(s).replace(/[^\d.,]/g,'').trim();
  if (s.includes(',') && s.includes('.')) s = s.replace(/,/g,'');
  else if (s.includes(',') && !s.includes('.')) s = s.replace(/,/g,'').replace(/(\d{2})$/, '.$1');
  else s = s.replace(/,/g,'');
  const v = parseFloat(s);
  return Number.isFinite(v) ? v : 0;
}

// หาตัวเลขเงินจากบรรทัด โดย “กันวันที่/เวลา/รหัส/ค่าธรรมเนียม”
function moneyFromLineSafe(line='') {
  const L = fixThaiSpacing(line);
  if (/วันที่|เวลา|อ้างอิง|reference|ref\.?|รหัส|ค่าธรรมเนียม/i.test(L)) return 0;
  if (/[ก-ฮ]{2,}\.?/.test(L) && /\d{1,2}[:.]\d{2}/.test(L)) return 0; // มีเดือน/เวลา → ไม่ใช่ยอด
  const m =
    L.match(/฿\s*([\d.,]+(?:\.\d{2})?)/) ||
    L.match(/\b([\d.,]+(?:\.\d{2})?)\s*(?:บาท|THB)\b/i) ||
    L.match(/\b([\d.,]+\.\d{2})\b/); // บังคับมีทศนิยมจะปลอดภัยขึ้น
  return m ? toNumberMoney(m[1]) : 0;
}

module.exports = {
  TH_MONTHS, normalize, fixThaiSpacing, toCEYear, parseThaiDateTimeLoose, toNumberMoney, moneyFromLineSafe
};
