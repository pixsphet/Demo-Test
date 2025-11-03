// server/lib/detectBank.js

// ช่วย normalize ข้อความให้จับแพทเทิร์นได้แม่นขึ้น
const normalize = s => String(s || '')
  .replace(/\u200B|\u200C|\u200D|\uFEFF/g, '')   // zero-width
  .replace(/[ \t\r]+/g, ' ')
  .trim();

// ----- Bank patterns -----
const BANK_PATTERNS = [
  {
    id: 'bay',
    logos: [/Krungsri/i, /\bBAY\b/i, /Bank of Ayudhya/i],
    text: [/กรุง\s*ศรี/i, /\bkrungs?ri\b/i, /\bBAYM\d{6,}\b/i]
  },
  { id: 'ttb', logos: [/\bTTB\b/i, /TMBThanachart/i], text: [/\bttb\b/i, /ttb\s*touch/i, /ทหารไทยธนชาต/i] },
  { id: 'kbank', logos: [/\bKBank\b/i, /KASIKORN/i], text: [/กสิกรไทย/i, /\bK\s*\+\b/i, /\bK\s*PLUS\b/i] },
  { id: 'scb', logos: [/\bSCB\b/i], text: [/ไทยพาณิชย์/i, /\bSCB\b/i] },
  { id: 'ktb', logos: [/\bKTB\b/i, /Krungthai/i], text: [/กรุงไทย(?!มหานคร)/i, /Krungthai\s*NEXT/i] },
  { id: 'bbl', logos: [/Bangkok\s*Bank/i, /\bBBL\b/i], text: [/ธนาคารกรุงเทพ/i, /Bangkok\s*Bank/i] },
  { id: 'gsb', logos: [/\bGSB\b/i, /MyMo/i, /Government\s*Savings\s*Bank/i], text:  [/ออมสิน/i, /\bGSB\b/i, /MyMo/i]},
  { id: 'ghb', logos: [/G\s*H\s*BANK/i, /\bGHB\b/i], text:  [/ธอส\.?/i, /G\s*H\s*BANK/i, /\bGHB\b/i, /ธนาคารอาคารสงเคราะห์/i]},
];

// ---- main ----
async function detectBankSimple(buffer, fullText, visionClient) {
  const t = normalize(fullText);
  const score = {};
  const hit = (id, w) => (score[id] = (score[id] || 0) + w);

  // 0) fast-path สำหรับ Krungsri: อ้างอิง BAYMxxxx ถือว่าใช่แน่ ๆ
  if (/\bBAYM\d{6,}\b/i.test(t)) return 'bay';

  // 1) text patterns ก่อน
  for (const b of BANK_PATTERNS) {
    if ((b.text || []).some(r => r.test(t))) hit(b.id, 3);
  }

  // 2) ยังไม่เจอชัด -> ใช้ Vision logoDetection
  const needLogo = !Object.keys(score).length;
  if (needLogo && visionClient && buffer) {
    try {
      const [logoRes] = await visionClient.logoDetection(buffer);
      const logos = (logoRes?.logoAnnotations || []).map(l => l.description || '');
      for (const desc of logos) {
        for (const b of BANK_PATTERNS) {
          if ((b.logos || []).some(r => r.test(desc))) hit(b.id, 4);
        }
      }
    } catch (_) { /* เงียบไว้ */ }
  }

  // 3) ถ้าทั้งหมดเงียบ ให้ลอง rule อ่อน ๆ สำหรับ Krungsri ที่ OCR แตกคำ
  if (!Object.keys(score).length) {
    // จับ "กรุง ศรี" ที่ถูกแบ่ง
    if (/กรุง\s*ศรี/.test(t)) hit('bay', 2);
    // คร่าว ๆ กับอังกฤษที่ตกตัวอักษร (crungsri/krungsm/ungsri)
    if (/(?:^|[^a-z])[ck]?rungs?ri(?:[^a-z]|$)/i.test(t)) hit('bay', 1);
  }

  const best = Object.entries(score).sort((a, b) => b[1] - a[1])[0];
  return best ? best[0] : null; // null = เดาไม่ได้
}

module.exports = { detectBankSimple };
