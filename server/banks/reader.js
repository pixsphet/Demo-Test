// server/banks/reader.js
const id = 'reader';

const stripZW = s =>
  String(s ?? '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/\r/g, '')
    .replace(/[：]/g, ':')
    .replace(/[–—−‐‒]/g, '-');

const tidy = s =>
  stripZW(s)
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\s*\.\s*/g, '.')
    .replace(/\s*-\s*/g, '-')
    .replace(/\s*:\s*/g, ':')
    .trim();

function ensureText(any) {
  // case: ส่งเป็นสตริง
  if (typeof any === 'string') return tidy(any);

  // case: { text, lines }
  if (any && typeof any.text === 'string') return tidy(any.text);

  // case: Google Vision response
  if (any && any.fullTextAnnotation && any.fullTextAnnotation.text)
    return tidy(any.fullTextAnnotation.text);

  if (any && Array.isArray(any.textAnnotations) && any.textAnnotations.length) {
    const desc = any.textAnnotations[0]?.description;
    if (desc) return tidy(desc);
  }

  return '';
}

function ensureLines(lines, fallbackText) {
  // lines เป็น array ของ object { text }
  if (Array.isArray(lines) && typeof lines[0]?.text === 'string') {
    return lines.map(x => tidy(x.text)).filter(Boolean);
  }
  // lines เป็น array ของสตริง
  if (Array.isArray(lines) && typeof lines[0] === 'string') {
    return lines.map(tidy).filter(Boolean);
  }
  // แตกบรรทัดจาก fallbackText
  return String(fallbackText || '')
    .split('\n')
    .map(tidy)
    .filter(Boolean);
}

async function parse(input = {}) {
  const text = ensureText(input);
  const lines = ensureLines(input.lines, text);

  const payload = {
    text,
    lines,
    lineCount: lines.length,
    charCount: text.length,
    preview: lines.slice(0, 25), // โชว์ 25 บรรทัดแรกพอเป็นตัวอย่าง
  };

  // ให้มี meta บอกว่ารับรู้ input รูปแบบไหน (ช่วย debug)
  if (!text && !lines.length) {
    payload.note = 'OCR text/lines not found in input';
  }

  return payload;
}

module.exports = { id, parse };
