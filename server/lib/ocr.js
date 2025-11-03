// server/lib/ocr.js
const vision = require('@google-cloud/vision');

function buildLinesFromAnnotations(ann = []) {
  const items = ann.map(a => {
    const v = a.boundingPoly?.vertices || [];
    const ys = v.map(p => p?.y ?? 0);
    const xs = v.map(p => p?.x ?? 0);
    const midY = (Math.min(...ys) + Math.max(...ys)) / 2;
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    return { text: a.description || '', y: midY, x: minX, minX, maxX };
  });
  const lines = [];
  const tol = 12;
  items.sort((a,b)=> a.y===b.y ? a.x-b.x : a.y-b.y);
  for (const it of items) {
    const last = lines[lines.length-1];
    if (last && Math.abs(last.y - it.y) <= tol) {
      last.items.push(it);
      last.y = (last.y * last.items.length + it.y) / (last.items.length + 1);
      last.minX = Math.min(last.minX, it.minX);
      last.maxX = Math.max(last.maxX, it.maxX);
    } else {
      lines.push({ y: it.y, items: [it], minX: it.minX, maxX: it.maxX });
    }
  }
  return lines.map(l => ({
    y: l.y, minX: l.minX, maxX: l.maxX,
    text: l.items.sort((a,b)=>a.x-b.x).map(z=>z.text).join(' ').replace(/\s+/g,' ').trim()
  })).filter(l => l.text);
}

function createVisionClient(serviceAccount) {
  return new vision.ImageAnnotatorClient({
    projectId: serviceAccount.project_id,
    credentials: {
      client_email: serviceAccount.client_email,
      private_key: serviceAccount.private_key,
    },
  });
}

module.exports = { buildLinesFromAnnotations, createVisionClient };
