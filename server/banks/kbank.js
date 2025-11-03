// kbank-standalone-v3.js
// ============================================================
// KBank Parser - v3 POSITION-BASED (Simplest & Most Stable!)
//
// Logic:
//   Sender = Line after Date/Time
//   Receiver = Line after Account Mask
// ============================================================

// ============================================================
// CONSTANTS
// ============================================================

const TH_MONTHS = {
  'ม.ค.': '01', 'ก.พ.': '02', 'มี.ค.': '03', 'เม.ย.': '04',
  'พ.ค.': '05', 'มิ.ย.': '06', 'ก.ค.': '07', 'ส.ค.': '08',
  'ก.ย.': '09', 'ต.ค.': '10', 'พ.ย.': '11', 'ธ.ค.': '12',
  'มกราคม': '01', 'กุมภาพันธ์': '02', 'มีนาคม': '03', 'เมษายน': '04',
  'พฤษภาคม': '05', 'มิถุนายน': '06', 'กรกฎาคม': '07', 'สิงหาคม': '08',
  'กันยายน': '09', 'ตุลาคม': '10', 'พฤศจิกายน': '11', 'ธันวาคม': '12',
  'มค': '01', 'กพ': '02', 'มีค': '03', 'เมย': '04', 'พค': '05', 'มิย': '06',
  'กค': '07', 'สค': '08', 'กย': '09', 'ตค': '10', 'พย': '11', 'ธค': '12'
};

const THAI_DIGITS = {
  '๐': '0', '๑': '1', '๒': '2', '๓': '3', '๔': '4',
  '๕': '5', '๖': '6', '๗': '7', '๘': '8', '๙': '9'
};

const PATTERNS = {
  THAI_CHAR: /[\u0E00-\u0E7F]/,
  THAI_ONLY: /^[\u0E00-\u0E7F]+$/,
  PUNCT_ONLY: /^[^A-Za-z0-9\u0E00-\u0E7F]+$/,
  ACCT_MASK: /(x{2,}|X{2,}|XXX)[-\dxX]+/i,
  ZERO_WIDTH: /[\u200B-\u200D\uFEFF]/g,
  NBSP: /\u00A0/g,
  DASHES: /[–—−‐‒]/g,
  COLONS: /[：]/g,
};

const STOPWORDS = /(สแกน|ตรวจสอบ|โปรดเก็บหลักฐาน|สอบถาม|ติดต่อ|QR\s*Code|รหัสอ้างอิง|หมายเลขอ้างอิง|รายการ|รายละเอียด)/i;

const BANK_KEYWORDS = /(ธนาคาร|กสิกร|กรุงไทย|กรุงเทพ|กรุงศรี|ออมสิน|ยูโอบี|ทหารไทย|ไทยพาณิชย์|อาคารสงเคราะห์)/i;

// ============================================================
// HELPER FUNCTIONS
// ============================================================

function thaiToEnglish(str) {
  return String(str || '').replace(/[๐-๙]/g, d => THAI_DIGITS[d] || d);
}

function getMonthKey(str) {
  return String(str || '').replace(/[^\u0E00-\u0E7F]/g, '');
}

function normalize(raw = '') {
  return String(raw)
    .replace(PATTERNS.ZERO_WIDTH, '')
    .replace(PATTERNS.NBSP, ' ')
    .replace(/[๐-๙]/g, d => THAI_DIGITS[d] || d)
    .replace(/ส[\u0E33\u0E4D\u0E32]เร็จ/g, 'สำเร็จ')
    .replace(PATTERNS.DASHES, '-')
    .replace(PATTERNS.COLONS, ':')
    .replace(/(\d{1,2})[·•．•˙∙●◦∘·]\s*(\d{2})/g, '$1:$2')
    .replace(/([ก-๙]\.)\s*(\d{4})/g, '$1 $2')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function tidy(s = '') {
  return String(s)
    .replace(PATTERNS.ZERO_WIDTH, '')
    .replace(/\r/g, '')
    .replace(/[ \t\f\v]+/g, ' ')
    .trim();
}

function toLineObjects(text = '') {
  return normalize(text)
    .split(/\n/)
    .map(tidy)
    .filter(Boolean);
}

function toCEYear(yStr, hadThaiContext = false) {
  const y = parseInt(String(yStr), 10);
  const yLen = String(yStr).length;
  
  if (yLen === 2) {
    return hadThaiContext && y >= 60 ? 2000 + y - 43 : 2000 + y;
  }
  
  if (y > 2400) {
    return y - 543;
  }
  
  return y;
}

function toMoneyNumber(str) {
  if (!str) return 0;
  
  let s = String(str).replace(/[^\d.,]/g, '');
  
  if (s.includes(',') && s.includes('.')) {
    s = s.replace(/,/g, '');
  } else if (s.includes(',') && !s.includes('.')) {
    s = s.replace(/,/g, '').replace(/(\d{2})$/, '.$1');
  } else {
    s = s.replace(/,/g, '');
  }
  
  const v = parseFloat(s);
  return Number.isFinite(v) ? v : 0;
}

function getMonthNumber(monthStr) {
  if (!monthStr) return null;
  const key = getMonthKey(monthStr);
  return TH_MONTHS[key] || null;
}

function joinThaiSingles(str) {
  if (!str) return str;
  
  const tokens = String(str).trim().split(/\s+/);
  const result = [];
  let buffer = '';
  
  const isSingleThai = t => /^[\u0E00-\u0E7F]{1,2}$/.test(t);
  
  for (const t of tokens) {
    if (isSingleThai(t)) {
      buffer += t;
    } else {
      if (buffer) {
        result.push(buffer);
        buffer = '';
      }
      result.push(t);
    }
  }
  
  if (buffer) result.push(buffer);
  return result.join(' ').trim();
}

function cleanupSpaces(str) {
  if (!str) return str;
  
  let s = String(str);
  s = s.replace(/\s*\(\s*/g, '(');
  s = s.replace(/\s*\)\s*/g, ')');
  s = s.replace(/\s*\[\s*/g, '[');
  s = s.replace(/\s*\]\s*/g, ']');
  s = s.replace(/\s+/g, ' ');
  
  return s.trim();
}

function normalizeNameSpacing(line) {
  if (!line) return line;
  
  let s = String(line).trim();
  
  s = cleanupSpaces(s);
  s = joinThaiSingles(s);
  
  // Keep space after title prefix
  s = s.replace(/^(นาย|นาง|นางสาว|น\.ส\.?)\s+/g, (match) => {
    return match.trim() + ' ';
  });
  
  s = cleanupSpaces(s);
  
  return s.trim();
}

// ============================================================
// NAME CLEANING
// ============================================================

function cleanNameCandidate(str) {
  if (!str) return null;
  
  let t = String(str).trim();
  
  // Remove non-alphanumeric prefix/suffix
  t = t.replace(/^[^A-Za-z\u0E00-\u0E7F]+/, '')
       .replace(/[^A-Za-z\u0E00-\u0E7F]+$/, '');
  
  // Remove label prefixes
  const labelPatterns = ['จาก', 'ไปยัง', 'ถึง', 'ผู้โอน', 'ผู้รับ', 'ผู้ส่ง', 'ผู้รับเงิน'];
  const labelRegex = new RegExp(`^(?:${labelPatterns.map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?:[\\s()\\[\\]:\\-]+)*`);
  t = t.replace(labelRegex, '');
  
  // Remove account mask
  t = t.replace(/\s*x{1,}[x\d-]*\s*$/i, '').trim();
  
  if (!t || PATTERNS.PUNCT_ONLY.test(t)) return null;
  
  // Normalize spacing
  t = normalizeNameSpacing(t);
  
  if (!t || PATTERNS.PUNCT_ONLY.test(t)) return null;
  
  // Check for bad patterns
  if (STOPWORDS.test(t)) return null;
  if (/(^|[^A-Za-z])[xX]{2,}([^A-Za-z]|$)/.test(t)) return null;
  if (/\d/.test(t)) return null;
  if (PATTERNS.ACCT_MASK.test(t)) return null;
  if (BANK_KEYWORDS.test(t)) return null;
  
  if (['จาก', 'ไปยัง', 'ถึง', 'ผู้รับ', 'ผู้รับเงิน', 'ผู้โอน'].includes(t)) {
    return null;
  }
  
  return t;
}

// ============================================================
// KBANK-SPECIFIC
// ============================================================

/**
 * ✨ NEW: Detect if line is Date/Time
 */
function isDateTimeLine(line) {
  const s = String(line).replace(/น\.\s*$/, '').trim();
  return /(\d{1,2})\s+([^\s\d]+)\.?\s*(\d{2,4})\s+(\d{1,2}:\d{2})/.test(s);
}

/**
 * ✨ NEW: Parse Date/Time from line
 */
function parseDateTimeFromLine(line) {
  const s = String(line).replace(/น\.\s*$/, '').trim();
  const m = s.match(/(\d{1,2})\s+([^\s\d]+)\.?\s*(\d{2,4})\s+(\d{1,2}:\d{2})/);
  
  if (!m) return null;
  
  let [, d, monStr, yStr, hhmm] = m;
  d = thaiToEnglish(d);
  yStr = thaiToEnglish(yStr);
  hhmm = thaiToEnglish(hhmm);
  
  const mon = getMonthNumber(monStr);
  if (!mon) return null;
  
  let year = parseInt(yStr, 10);
  if (String(yStr).length === 2) {
    year = (2000 + year) - 43;
  } else if (year >= 2400) {
    year -= 543;
  }
  
  const day = String(parseInt(d, 10)).padStart(2, '0');
  
  return {
    date: `${year}-${mon}-${day}`,
    time: hhmm
  };
}

/**
 * ✨ NEW: Check if line is account mask
 */
function isAccountMaskLine(line) {
  return PATTERNS.ACCT_MASK.test(String(line));
}

/**
 * ✨ NEW: Extract names from RAW TEXT (better spacing!)
 * Uses lines to find position, then extracts from text
 */
function extractNamesFromText(text, lines) {
  let sender = null, receiver = null;
  
  // Step 1: Find Sender - text after Date/Time
  const dateTimeRegex = /(\d{1,2})\s+([^\s\d]+)\.?\s+(\d{2,4})\s+(\d{1,2}:\d{2})\s*น\.?[\s\n]*(.+?)(?=\n|ธ\.)/;
  const senderMatch = text.match(dateTimeRegex);
  if (senderMatch) {
    const senderCandidate = senderMatch[5].trim();
    const cleaned = cleanNameCandidate(senderCandidate);
    if (cleaned) sender = cleaned;
  }
  
  // Step 2: Find Receiver - text after account mask
  const accountMaskRegex = /[xX]{2,}[-\dxX]+[\s\n]+(.+?)(?=\n(?:[A-Z0-9]+|เลข|จำนวน|ค่า|สแกน|ธ\.|PromptPay|0\d))/;
  const receiverMatch = text.match(accountMaskRegex);
  if (receiverMatch) {
    const receiverCandidate = receiverMatch[1].trim();
    const cleaned = cleanNameCandidate(receiverCandidate);
    if (cleaned) receiver = cleaned;
  }
  
  return { sender, receiver };
}

/**
 * ✨ BACKUP: Position-Based Name Extraction (fallback)
 * Uses lines array if text extraction fails
 */
function extractNamesPositionBased(lines) {
  let sender = null, receiver = null;
  
  // Find sender: line after Date/Time
  for (let i = 0; i < lines.length - 1; i++) {
    if (isDateTimeLine(lines[i])) {
      // Next line should be sender
      for (let j = i + 1; j < Math.min(i + 3, lines.length); j++) {
        const line = lines[j];
        if (line && !/^(ธ|K\+|Prompt|Pay)/.test(line)) { // Skip bank/service lines
          const candidate = cleanNameCandidate(line);
          if (candidate) {
            sender = candidate;
            break;
          }
        }
      }
      break;
    }
  }
  
  // Find receiver: line after Account Mask
  for (let i = 0; i < lines.length - 1; i++) {
    if (isAccountMaskLine(lines[i])) {
      // Next non-noise lines should be receiver
      for (let j = i + 1; j < Math.min(i + 3, lines.length); j++) {
        const line = lines[j];
        // Skip noise/labels
        if (line && !/:/.test(line) && !/^(ธ|เลข|จำนวน|ค่า|ชำระ|โอน|สแกน)/.test(line)) {
          const candidate = cleanNameCandidate(line);
          if (candidate) {
            receiver = candidate;
            break;
          }
        }
      }
      // Only take first account mask match
      if (receiver) break;
    }
  }
  
  return { sender, receiver };
}

/**
 * Find Date/Time in lines
 */
function findDateTime(lines) {
  for (const line of lines) {
    if (isDateTimeLine(line)) {
      return parseDateTimeFromLine(line);
    }
  }
  return null;
}

/**
 * Find amount in text
 */
function findAmount(lines, text) {
  const t = thaiToEnglish(text);
  
  let m = t.match(/จำนวน\s*[:：]?\s*([0-9.,]+)\s*บาท/);
  if (m) return toMoneyNumber(m[1]);
  
  m = t.match(/([0-9][0-9.,]*)\s*บาท/);
  if (m) return toMoneyNumber(m[1]);
  
  for (const line of lines) {
    const s = thaiToEnglish(line);
    const mm = s.match(/([0-9][0-9.,]*)\s*บาท/);
    if (mm) return toMoneyNumber(mm[1]);
  }
  
  return null;
}

// ============================================================
// MAIN PARSER
// ============================================================

async function parse(input) {
  let text = '';
  let lines = [];
  
  if (typeof input === 'string') {
    text = input || '';
  } else if (input && typeof input === 'object') {
    text = input.text || '';
    lines = Array.isArray(input.lines) ? input.lines : [];
  }
  
  // Normalize
  const normText = normalize(text);
  const normLines = lines.length
    ? lines.map(L => tidy(L.text || String(L)))
      .filter(Boolean)
    : toLineObjects(normText);
  
  // ✨ Step 1: Try extracting from RAW TEXT (better spacing!)
  let { sender, receiver } = extractNamesFromText(normText, normLines);
  
  // ✨ Step 2: Fallback to lines if needed
  if (!sender || !receiver) {
    const { sender: s2, receiver: r2 } = extractNamesPositionBased(normLines);
    if (!sender) sender = s2;
    if (!receiver) receiver = r2;
  }
  
  const dt = findDateTime(normLines);
  const amount = findAmount(normLines, normText) || null;
  
  return {
    driverId: 'kbank',
    amount,
    txnDate: dt ? dt.date : null,
    txnTime: dt ? dt.time : null,
    senderName: sender || null,
    receiverName: receiver || null,
  };
}

module.exports = { id: 'kbank', parse };