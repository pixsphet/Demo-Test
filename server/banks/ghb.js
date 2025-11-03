// server/banks/ghb.js - Enhanced ธนาคารอาคารสงเคราะห์ (ธอส.)
// Government Housing Bank (GHB)

const id = 'ghb';

// ========== Thai Months ==========
const TH_MONTHS = {
  'ม.ค.':'01','ก.พ.':'02','มี.ค.':'03','เม.ย.':'04','พ.ค.':'05','มิ.ย.':'06',
  'ก.ค.':'07','ส.ค.':'08','ก.ย.':'09','ต.ค.':'10','พ.ย.':'11','ธ.ค.':'12',
  'มกราคม':'01','กุมภาพันธ์':'02','มีนาคม':'03','เมษายน':'04','พฤษภาคม':'05','มิถุนายน':'06',
  'กรกฎาคม':'07','สิงหาคม':'08','กันยายน':'09','ตุลาคม':'10','พฤศจิกายน':'11','ธันวาคม':'12',
  'มค':'01','กพ':'02','มีค':'03','เมย':'04','พค':'05','มิย':'06','กค':'07','สค':'08','กย':'09','ตค':'10','พย':'11','ธค':'12'
};

const monthKey = s => String(s || '').replace(/[^\u0E00-\u0E7F]/g,'');
const TH_MONTHS_NORM = Object.fromEntries(Object.entries(TH_MONTHS).map(([k,v]) => [monthKey(k), v]));

// ========== Constants ==========
const BANK_WORDS = /(ธอส\.?|G\s*H\s*BANK|GHB|Government\s*Housing\s*Bank|ธนาคารอาคารสงเคราะห์|ธนาคาร|Bank|BANK)/i;
const FEE_WORD = /ค่าธรรมเนียม|fee|ฟรี|free|service\s*charge/i;
const ACCT_MASK = /(x{2,}|X{2,}|\*{2,})[-\dxX\*]*|\d{3,}[-\dxX\*]+/;
const TH = /[\u0E00-\u0E7F]/;
const TIME_RE = /(?<!\d)(\d{1,2})\s*[:：.·•]\s*(\d{2})(?::?\d{2})?/;
const STOPWORDS = /(ทำรายการ|สำเร็จ|โอนเงิน|รหัสอ้างอิง|หมายเลข|ตรวจสอบ|สแกน|QR|Code|เลขที่|Transaction|Ref)/i;
const PUNCT_ONLY = /^[^A-Za-z0-9\u0E00-\u0E7F]+$/;
const TITLES = ['นาย','นาง','นางสาว','น.ส.','นส.','น.ส','เด็กชาย','เด็กหญิง','ด.ช.','ด.ญ.','บริษัท','บจก.','หจก.','Mr.','Mrs.','Ms.'];

const LABEL_FROM = ['จาก','ผู้โอน','ผู้ส่ง','Sender','From'];
const LABEL_TO = ['ไปยัง','ไปที่','ถึง','ผู้รับ','ผู้รับเงิน','รหัสพร้อมเพย์','PromptPay','Receiver','To'];
const ACCOUNT_LABELS = ['บัญชี','Account','Acc','เลขที่บัญชี','หมายเลขบัญชี'];

// ========== Text Utilities ==========
function tidy(s='') {
  return String(s)
    .replace(/\u200B|\u200C|\u200D|\uFEFF/g,'')
    .replace(/\r/g,'')
    .replace(/[ \t\f\v]+/g,' ')
    .trim();
}

function normalize(raw='') {
  let s = String(raw);
  s = s.replace(/[–—−‐‒]/g, '-');
  s = s.replace(/[：，]/g, m => (m === '，' ? ',' : ':'));
  s = s.replace(/[·•．˙∙●◦∘]/g, ':');
  s = s.replace(/(\d{1,2})[·•．˙∙●◦∘]\s*(\d{2})/g, '$1:$2');
  s = s.replace(/([ก-๙]\.)\s*(\d{4})/g, '$1 $2');
  s = s.replace(/[ \t]+/g, ' ');
  return s;
}

function cleanSpacedText(text) {
  let cleaned = String(text || '');
  
  const spacedPatterns = [
    [/ธ\s*อ\s*ส\.?/gi, 'ธอส'],
    [/น\s*\.\s*ส\s*\./gi, 'นางสาว'],
    [/จ\s*[าํ]\s*น\s*ว\s*น/gi, 'จำนวน'],
    [/เ\s*งิ\s*น/gi, 'เงิน'],
    [/พ\s*ร\s*[้อ]\s*อ\s*ม\s*เ\s*พ\s*[ยญ]์?/gi, 'พร้อมเพย์'],
    [/ท\s*[าํ]\s*รายการ/gi, 'ทำรายการ'],
    [/ส\s*[าํ]\s*เ\s*ร\s*[็จ]\s*จ/gi, 'สำเร็จ'],
    [/โ\s*อ\s*น/gi, 'โอน'],
    [/ชื่\s*อ/gi, 'ชื่อ'],
    [/บั\s*ญ\s*ชี/gi, 'บัญชี'],
  ];
  
  for (const [pattern, replacement] of spacedPatterns) {
    cleaned = cleaned.replace(pattern, replacement);
  }
  
  cleaned = cleaned.replace(/([ก-ฮ])\s+([ก-ฮ]{1,2})\s+([ก-ฮ]+)/g, '$1$2$3');
  
  return cleaned;
}

function toCEYear(yStr) {
  const y = parseInt(String(yStr), 10);
  if (isNaN(y)) return new Date().getFullYear();
  if (y > 2500) return y - 543;
  if (String(yStr).length === 2) {
    return y >= 60 ? 1957 + y : 2000 + y;
  }
  if (y >= 2000 && y <= 2100) return y;
  return y;
}

function numMoney(s) {
  if (!s) return 0;
  let cleaned = String(s).replace(/[^\d.,]/g, '');
  if (cleaned.includes(',') && cleaned.includes('.')) {
    cleaned = cleaned.replace(/,/g, '');
  } else if (cleaned.includes(',') && !cleaned.includes('.')) {
    const parts = cleaned.split(',');
    if (parts.length === 2 && parts[1].length === 2) {
      cleaned = cleaned.replace(/,/, '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  }
  const v = parseFloat(cleaned);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

function toLineObjects(text='') {
  return normalize(text)
    .split(/\n/)
    .map(line => ({ text: tidy(line) }))
    .filter(line => line.text);
}

// ========== Amount Extraction ==========
function findAmount(lines, text) {
  const candidates = [];
  const cleanedText = cleanSpacedText(text);
  
  for (let i = 0; i < lines.length; i++) {
    const curr = cleanSpacedText(lines[i].text);
    
    const match1 = curr.match(/จ[าํ]?านวน(?:เงิน)?[:\s]*([฿]?\s*[\d.,]+(?:\.\d{2})?)\s*(?:บาท|THB)?/i);
    if (match1) {
      candidates.push({ val: numMoney(match1[1]), score: 50 });
    }
    
    if (/จ[าํ]?านวน(?:เงิน)?/i.test(curr)) {
      for (let offset = 1; offset <= 3; offset++) {
        const nextLine = lines[i + offset]?.text || '';
        if (FEE_WORD.test(nextLine)) continue;
        
        const match2 = nextLine.match(/^([฿]?\s*[\d.,]+(?:\.\d{2})?)\s*(?:บาท|THB)?$/i);
        if (match2) {
          candidates.push({ val: numMoney(match2[1]), score: 45 });
          break;
        }
      }
    }
  }
  
  for (const line of lines) {
    if (FEE_WORD.test(line.text)) continue;
    const cleanLine = cleanSpacedText(line.text);
    const matches = cleanLine.matchAll(/(\d[\d.,]*\.\d{2})\s*(?:บาท|THB)/gi);
    for (const match of matches) {
      candidates.push({ val: numMoney(match[1]), score: 35 });
    }
  }
  
  for (const line of lines) {
    if (FEE_WORD.test(line.text)) continue;
    const matches = line.text.matchAll(/\b(\d[\d.,]*\.\d{2})\b/g);
    for (const match of matches) {
      const val = numMoney(match[1]);
      if (val > 0) candidates.push({ val, score: 20 });
    }
  }
  
  if (candidates.length === 0) {
    const globalMatches = cleanedText.matchAll(/(\d[\d.,]+\.\d{2})/g);
    for (const match of globalMatches) {
      const val = numMoney(match[1]);
      if (val > 0) candidates.push({ val, score: 10 });
    }
  }
  
  const filtered = candidates
    .filter(c => c.val > 0 && c.val < 1000000000)
    .sort((a, b) => (b.score - a.score) || (b.val - a.val));
  
  return filtered.length > 0 ? filtered[0].val : 0;
}

// ========== Date & Time Extraction ==========
function parseDateTime(text, lines) {
  const cleanedText = cleanSpacedText(normalize(text));
  let date = null, time = null;
  
  let match = cleanedText.match(/(\d{1,2})[\/\-]\s*(\d{1,2})[\/\-]\s*(\d{2,4})\s*[,\s]*(\d{1,2})\s*[:：]\s*(\d{2})/);
  if (match) {
    const [, day, month, year, hour, minute] = match;
    date = `${toCEYear(year)}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    time = `${hour.padStart(2, '0')}:${minute}`;
    return { date, time };
  }
  
  match = cleanedText.match(/(\d{1,2})\s+([ก-๙.]{2,12})\s+(\d{2,4})\s*[,\s]*(\d{1,2})\s*[:：]\s*(\d{2})/);
  if (match) {
    const [, day, monthToken, year, hour, minute] = match;
    const mon = TH_MONTHS_NORM[monthKey(monthToken)];
    if (mon) {
      date = `${toCEYear(year)}-${mon}-${day.padStart(2, '0')}`;
      time = `${hour.padStart(2, '0')}:${minute}`;
      return { date, time };
    }
  }
  
  for (const line of lines) {
    const cleanLine = cleanSpacedText(line.text);
    
    if (!date) {
      const dateMatch = cleanLine.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
      if (dateMatch) {
        const [, d, m, y] = dateMatch;
        date = `${toCEYear(y)}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
      }
      
      if (!date) {
        const thaiDateMatch = cleanLine.match(/(\d{1,2})\s+([ก-๙.]{2,12})\s+(\d{2,4})/);
        if (thaiDateMatch) {
          const [, d, monthToken, y] = thaiDateMatch;
          const mon = TH_MONTHS_NORM[monthKey(monthToken)];
          if (mon) {
            date = `${toCEYear(y)}-${mon}-${d.padStart(2, '0')}`;
          }
        }
      }
    }
    
    if (!time) {
      const timeMatch = cleanLine.match(TIME_RE);
      if (timeMatch) {
        time = `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`;
      }
    }
    
    if (date && time) break;
  }
  
  return { date, time };
}

// ========== Account Number Extraction ==========
function extractAccountNumber(lines, text, type = 'receiver') {
  const cleanedText = cleanSpacedText(text);
  
  const accountPatterns = [
    { pattern: /\b[xX*]{3}[-\s]?[xX*]{1,2}[-\s]?\d{4,6}[-\s]?[xX*]\b/, score: 10 },
    { pattern: /\b\d{3}[-\s]?\d{3}[-\s]?\d{4}[xX*]{3,}\b/, score: 9 },
    { pattern: /\b\d{3}[-\s]?\d{1,3}[-\s]?\d{4,6}[-\s]?\d{1,2}\b/, score: 8 },
    { pattern: /\b\d{3}[-\s]?\d{3}[-\s]?\d{4,}\b/, score: 7 },
    { pattern: /\b\d{10,15}\b/, score: 5 },
  ];
  
  const keywords = type === 'receiver' 
    ? [...LABEL_TO, ...ACCOUNT_LABELS, 'ธอส.']
    : [...LABEL_FROM, ...ACCOUNT_LABELS];
  
  const foundAccounts = [];
  
  for (let i = 0; i < lines.length; i++) {
    const lineText = cleanSpacedText(lines[i].text);
    
    const hasKeyword = keywords.some(kw => new RegExp(kw, 'i').test(lineText));
    
    if (hasKeyword) {
      for (const { pattern, score } of accountPatterns) {
        const match = lineText.match(pattern);
        if (match) {
          foundAccounts.push({ account: match[0].trim(), score: score + 5, source: 'keyword' });
        }
      }
      
      for (let offset = 1; offset <= 3; offset++) {
        const nextLine = cleanSpacedText(lines[i + offset]?.text || '');
        if (!nextLine) continue;
        
        for (const { pattern, score } of accountPatterns) {
          const match = nextLine.match(pattern);
          if (match) {
            foundAccounts.push({ account: match[0].trim(), score: score + 3, source: 'after_keyword' });
          }
        }
      }
    }
  }
  
  if (type === 'receiver') {
    for (let i = 0; i < lines.length; i++) {
      const lineText = cleanSpacedText(lines[i].text);
      
      if (/ธอส\.?(นางสาว|นาง|นาย)/i.test(lineText)) {
        for (let offset = 0; offset <= 3; offset++) {
          const targetLine = cleanSpacedText(lines[i + offset]?.text || '');
          
          for (const { pattern, score } of accountPatterns) {
            const match = targetLine.match(pattern);
            if (match) {
              foundAccounts.push({ account: match[0].trim(), score: score + 8, source: 'near_name' });
            }
          }
        }
      }
    }
  }
  
  for (const { pattern, score } of accountPatterns) {
    const matches = cleanedText.matchAll(new RegExp(pattern.source, 'g'));
    for (const match of matches) {
      const acc = match[0].trim();
      if (acc.length >= 8) {
        foundAccounts.push({ account: acc, score, source: 'global' });
      }
    }
  }
  
  if (foundAccounts.length === 0) return null;
  
  const unique = [];
  const seen = new Set();
  
  for (const item of foundAccounts) {
    if (!seen.has(item.account)) {
      seen.add(item.account);
      unique.push(item);
    }
  }
  
  unique.sort((a, b) => b.score - a.score);
  
  if (type === 'receiver') {
    return unique[0].account;
  } else {
    const receiverAcc = extractAccountNumber(lines, text, 'receiver');
    const others = unique.filter(u => u.account !== receiverAcc);
    return others.length > 0 ? others[0].account : unique[unique.length - 1]?.account || null;
  }
}

// ========== Name Extraction ==========
function joinThaiSingles(s) {
  if (!s) return s;
  const tokens = String(s).trim().split(/\s+/);
  const result = [];
  let buffer = '';
  
  const isSingleThai = t => /^[\u0E00-\u0E7F]{1,2}$/.test(t);
  
  for (const token of tokens) {
    if (isSingleThai(token)) {
      buffer += token;
    } else {
      if (buffer) {
        result.push(buffer);
        buffer = '';
      }
      result.push(token);
    }
  }
  
  if (buffer) result.push(buffer);
  return result.join(' ').trim();
}

function joinShortThaiSegments(s) {
  let text = String(s);
  for (let i = 0; i < 5; i++) {
    const next = text.replace(/([\u0E00-\u0E7F]{1,4})\s+([\u0E00-\u0E7F]{1,4})(?=(\s|$))/g, '$1$2');
    if (next === text) break;
    text = next;
  }
  return text;
}

function cleanNameCandidate(s) {
  if (!s) return null;
  
  let text = cleanSpacedText(String(s).trim());
  
  // ลบอักขระพิเศษด้านหน้า-หลัง
  text = text.replace(/^[^A-Za-z\u0E00-\u0E7F]+/, '').replace(/[^A-Za-z\u0E00-\u0E7F\s]+$/, '');
  
  // ลบ label
  const labels = [...LABEL_FROM, ...LABEL_TO, ...ACCOUNT_LABELS]
    .map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
  text = text.replace(new RegExp(`^(?:${labels})(?:[\\s()\\[\\]:\\-]+)*`, 'i'), '');
  
  // ตัดเลขบัญชี mask
  text = text.replace(/\s*[xX*]{2,}[xX\d\-*]*\s*$/i, '').trim();
  text = text.replace(/\s*\d{3,}[-\dxX*]*\s*$/i, '').trim();
  
  // ตัด "GH BANK", "Bosto", etc. ออก
  text = text.replace(/\s+(GH\s*BANK|Bosto|Bosite|Bose|Bes)\s*$/gi, '').trim();
  
  if (!text || PUNCT_ONLY.test(text)) return null;
  if (STOPWORDS.test(text)) return null;
  if (BANK_WORDS.test(text)) return null;
  if (/\d{4,}/.test(text)) return null;
  
  // กรองภาษาอังกฤษที่ไม่มีอักษรไทย
  const isEnglishNoise = /^[A-Za-z]{2,10}$/i.test(text.replace(/\s/g, ''));
  if (isEnglishNoise && !TH.test(text)) return null;
  
  // กรองคำขยะเฉพาะ
  const junkWords = /^(รอส|pa|soa|Bose|Bes|Boss|Bosto|Bosite|Bosc|BOS|BOSS|โอนเงิน)$/i;
  if (junkWords.test(text.trim())) return null;
  
  // กรองคำที่มีคำขยะปนอยู่
  if (/โอนเงิน|BOSS/i.test(text)) return null;
  
  // ฟื้นฟูคำไทย
  text = joinThaiSingles(text);
  text = joinShortThaiSegments(text);
  
  // จัดการคำนำหน้า
  for (const title of TITLES) {
    const regex = new RegExp(`^${title.replace('.', '\\.')}\\s*`, 'i');
    if (regex.test(text)) {
      text = text.replace(regex, `${title} `).trim();
      break;
    }
  }
  
  // ตรวจสอบความยาว
  if (text.length < 5 || text.length > 100) return null;
  
  // ต้องมีคำนำหน้า หรือมีอักษรไทย ≥ 8 ตัว
  const hasPrefix = TITLES.some(t => {
    const regex = new RegExp(`^${t.replace('.', '\\.')}\\s`, 'i');
    return regex.test(text);
  });
  
  const thaiChars = (text.match(/[\u0E00-\u0E7F]/g) || []).length;
  
  // ต้องมีคำนำหน้า หรือ ไทย ≥ 8 ตัว (เคร่งครัดขึ้น)
  if (!hasPrefix && thaiChars < 8) return null;
  
  return text;
}

function collectNameCandidates(lines) {
  const candidates = [];
  const seen = new Set();
  
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].text || '';
    if (!raw || !TH.test(raw)) continue;
    if (BANK_WORDS.test(raw)) continue;
    
    const name = cleanNameCandidate(raw);
    if (!name || seen.has(name)) continue;
    
    const hasPrefix = TITLES.some(t => {
      const regex = new RegExp(`^${t.replace('.', '\\.')}\\s`, 'i');
      return regex.test(name);
    });
    
    seen.add(name);
    candidates.push({ name, idx: i, hasPrefix, len: name.length });
  }
  
  return candidates;
}

function includesLabel(lineText, label) {
  const cleaned = cleanSpacedText(String(lineText || ''));
  if (cleaned.includes(label)) return true;
  const flexRegex = new RegExp(label.split('').join('\\s*'), 'i');
  return flexRegex.test(cleaned);
}

function findIndexByLabels(lines, labels) {
  for (const label of labels) {
    const idx = lines.findIndex(line => includesLabel(line.text, label));
    if (idx !== -1) return { idx, label };
  }
  return { idx: -1, label: null };
}

function findNames(lines) {
  const { idx: fromIdx } = findIndexByLabels(lines, LABEL_FROM);
  const { idx: toIdx } = findIndexByLabels(lines, LABEL_TO);
  
  const candidates = collectNameCandidates(lines);
  
  if (candidates.length === 0) {
    return { senderName: null, receiverName: null };
  }
  
  const findNextName = (startIdx) => {
    if (startIdx < 0) return null;
    
    for (let i = startIdx + 1; i < Math.min(startIdx + 6, lines.length); i++) {
      const text = cleanSpacedText(lines[i]?.text || '');
      if (!text) continue;
      if (BANK_WORDS.test(text) || ACCT_MASK.test(text)) continue;
      
      const name = cleanNameCandidate(text);
      if (name) return name;
    }
    
    return null;
  };
  
  // ========== หาผู้รับ (Receiver) ==========
  let receiverName = null;
  
  // Strategy 1: หาจาก "ธอส.น.ส.กนกวรรณ น้อยสุภาพ" (Priority สูงสุด)
  for (const line of lines) {
    const text = cleanSpacedText(line.text);
    
    // Pattern: ธอส.นางสาว/นาย/นาง + ชื่อ
    const match = text.match(/ธอส\.?(นางสาว|นาง|นาย|น\.ส\.)\s*([ก-ฮ\s]+)/i);
    if (match) {
      let title = match[1];
      if (title === 'น.ส.') title = 'นางสาว';
      
      let name = match[2].trim();
      
      // ตัดคำขยะ
      name = name
        .replace(/GH\s*BANK.*/gi, '')
        .replace(/\bxxx.*/i, '')
        .replace(/\d{3,}.*/g, '')
        .replace(/Bosto|Bosite|Bose|Bes/gi, '')
        .trim();
      
      // รวมคำไทยที่ถูกแยก
      name = joinThaiSingles(name);
      name = joinShortThaiSegments(name);
      
      // ตรวจสอบว่ามีชื่อ-นามสกุล (ควรมีอย่างน้อย 2 คำ หรือยาว > 6 ตัว)
      const words = name.split(/\s+/).filter(w => w.length > 0);
      const isValidName = words.length >= 2 || name.length > 6;
      
      if (isValidName && name.length > 3) {
        receiverName = `${title} ${name}`;
        break;
      }
    }
  }
  
  // Strategy 2: ถ้ายังไม่เจอ ลองหาจาก label
  if (!receiverName) {
    receiverName = findNextName(toIdx);
  }
  
  // Strategy 3: เลือกจาก candidates ที่มีคำนำหน้า
  if (!receiverName && candidates.length > 0) {
    const withPrefix = candidates.find(c => c.hasPrefix);
    if (withPrefix) receiverName = withPrefix.name;
  }
  
  // ========== หาผู้โอน (Sender) ==========
  let senderName = null;
  
  // Strategy 1: หาจากบรรทัดที่มี "นาย/นางสาว" + ชื่อเต็ม (ไม่ใช่ receiver)
  for (const line of lines) {
    const text = cleanSpacedText(line.text);
    
    // ข้ามบรรทัดที่มี "ธอส." (เพราะนั่นคือ receiver)
    if (/ธอส\./i.test(text)) continue;
    
    // Pattern: นาย/นางสาว + ชื่อ + นามสกุล
    const match = text.match(/^(นางสาว|นาง|นาย)\s+([ก-ฮ\s]+?)(?=\s*(?:Bosto|GH\s*BANK|$))/i);
    if (match) {
      const title = match[1];
      let name = match[2].trim();
      
      // ตัดคำขยะ
      name = name
        .replace(/Bosto|Bosite|Bose|Bes|GH\s*BANK.*/gi, '')
        .trim();
      
      // รวมคำไทย
      name = joinThaiSingles(name);
      name = joinShortThaiSegments(name);
      
      // ตรวจสอบว่ามีชื่อ-นามสกุล
      const words = name.split(/\s+/).filter(w => w.length > 0);
      const isValidName = words.length >= 2 || name.length > 8;
      
      if (isValidName && name.length > 5) {
        const fullName = `${title} ${name}`;
        // ตรวจสอบว่าไม่ซ้ำกับ receiver
        if (fullName !== receiverName) {
          senderName = fullName;
          break;
        }
      }
    }
  }
  
  // Strategy 2: หาจาก label "จาก"
  if (!senderName) {
    senderName = findNextName(fromIdx);
  }
  
  // Strategy 3: หาจาก candidates ที่เหลือ
  if (!senderName && candidates.length > 0) {
    const others = candidates.filter(c => 
      c.name !== receiverName && 
      c.hasPrefix
    );
    
    if (others.length > 0) {
      // เลือกตัวที่ยาวที่สุด (มักจะมีทั้งชื่อ-นามสกุล)
      others.sort((a, b) => b.len - a.len);
      senderName = others[0].name;
    }
  }
  
  // Fallback: ถ้ามี candidate เดียว และยังไม่มี receiver
  if (!senderName && !receiverName && candidates.length === 1) {
    senderName = candidates[0].name;
  }
  
  // ตรวจสอบว่าชื่อซ้ำกันหรือไม่
  if (receiverName === senderName && receiverName) {
    senderName = null;
  }
  
  return { senderName, receiverName };
}

// ========== Reference Number ==========
function extractReference(lines, text) {
  const cleanedText = cleanSpacedText(text);
  
  const refPatterns = [
    /เลขที่.*?ทำ?รายการ[:\s]*([0-9A-Za-z]{10,})/i,
    /Transaction\s*(?:ID|No|Ref)[:\s]*([0-9A-Za-z]{10,})/i,
    /Ref(?:erence)?\.?\s*No?\.?[:\s]*([0-9A-Za-z]{10,})/i,
    /เลขอ้างอิง[:\s]*([0-9A-Za-z]{10,})/i,
  ];
  
  for (const pattern of refPatterns) {
    const match = cleanedText.match(pattern);
    if (match && match[1].length >= 10) {
      return match[1];
    }
  }
  
  const longNumbers = cleanedText.match(/\b\d{15,}\b/g);
  if (longNumbers?.length) {
    return longNumbers[0];
  }
  
  return null;
}

// ========== Main Parse Function ==========
async function parse(input) {
  let text = '', lines = [];
  
  if (typeof input === 'string') {
    text = input || '';
  } else if (input && typeof input === 'object') {
    text = input.text || '';
    lines = Array.isArray(input.lines) ? input.lines : [];
  }
  
  const normalizedText = normalize(text);
  const normalizedLines = lines.length
    ? lines.map(l => ({ text: tidy(l.text || String(l)) })).filter(l => l.text)
    : toLineObjects(normalizedText);
  
  const amount = findAmount(normalizedLines, normalizedText) || 0;
  const { date: txnDate, time: txnTime } = parseDateTime(normalizedText, normalizedLines);
  const { senderName, receiverName } = findNames(normalizedLines);
  const receiverAccount = extractAccountNumber(normalizedLines, normalizedText, 'receiver');
  const senderAccount = extractAccountNumber(normalizedLines, normalizedText, 'sender');
  const referenceNumber = extractReference(normalizedLines, normalizedText);
  
  return {
    driverId: 'ghb',
    amount: amount || null,
    txnDate: txnDate || null,
    txnTime: txnTime || null,
    senderName: senderName || null,
    senderAccount: senderAccount || null,
    receiverName: receiverName || null,
    receiverAccount: receiverAccount || null,
    referenceNumber: referenceNumber || null,
  };
}

module.exports = { id, parse };