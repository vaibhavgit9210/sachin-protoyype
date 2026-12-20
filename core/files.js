// Tiny, dependency-free generators for ZIP (store), PDF and DOCX so Classic exports and dossier
// documents can be produced identically on the server and in the browser demo.
import { concatBytes, crc32, utf8 } from './util.js';

// ---------------------------------------------------------------------------
// ZIP (STORE method, UTF-8 names, explicit directory entries)
// ---------------------------------------------------------------------------
function dosDateTime(d) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const date = ((Math.max(d.getFullYear(), 1980) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

/** @param {{path:string, data?:Uint8Array, dir?:boolean}[]} entries */
export function zip(entries, when = new Date()) {
  const chunks = [];
  const central = [];
  let offset = 0;
  const { time, date } = dosDateTime(when);
  for (const e of entries) {
    const isDir = e.dir || e.path.endsWith('/');
    const path = isDir && !e.path.endsWith('/') ? `${e.path}/` : e.path;
    const name = utf8(path);
    const data = isDir ? new Uint8Array(0) : e.data;
    const crc = crc32(data);
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true); lv.setUint16(8, 0, true);
    lv.setUint16(10, time, true); lv.setUint16(12, date, true); lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true); lv.setUint16(26, name.length, true); lv.setUint16(28, 0, true);
    local.set(name, 30);
    chunks.push(local, data);
    const cen = new Uint8Array(46 + name.length);
    const cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true);
    cv.setUint16(12, time, true); cv.setUint16(14, date, true); cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true); cv.setUint32(38, isDir ? 0x10 : 0, true); cv.setUint32(42, offset, true);
    cen.set(name, 46);
    central.push(cen);
    offset += local.length + data.length;
  }
  const cdSize = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
  return concatBytes([...chunks, ...central, end]);
}

/** Minimal reader used by tests to verify exports (STORE entries only). */
export function unzip(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = [];
  let p = 0;
  while (p + 4 <= bytes.length && dv.getUint32(p, true) === 0x04034b50) {
    const size = dv.getUint32(p + 18, true);
    const nameLen = dv.getUint16(p + 26, true);
    const extra = dv.getUint16(p + 28, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 30, p + 30 + nameLen));
    const start = p + 30 + nameLen + extra;
    out.push({ path: name, data: bytes.subarray(start, start + size) });
    p = start + size;
  }
  return out;
}

// ---------------------------------------------------------------------------
// PDF (Helvetica, WinAnsi, auto-wrapping, multi-page, branded header/footer)
// ---------------------------------------------------------------------------
const WIN = { '€': 0x80, '‚': 0x82, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99 };
function winAnsi(str) {
  const s = String(str ?? '').replace(/₹\s?/g, 'Rs. ').replace(/→/g, '->').replace(/✓/g, 'v');
  const out = [];
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (c === 0x28 || c === 0x29 || c === 0x5c) out.push(0x5c, c);
    else if (c < 0x80) out.push(c);
    else if (WIN[ch] !== undefined) out.push(WIN[ch]);
    else if (c >= 0xa0 && c <= 0xff) out.push(c);
    else out.push(0x3f);
  }
  return out;
}
const latin = (s) => Uint8Array.from(String(s), (c) => c.charCodeAt(0) & 0xff);

function wrap(text, size, maxWidth) {
  const avg = size * 0.52; // conservative average Helvetica advance
  const maxChars = Math.max(10, Math.floor(maxWidth / avg));
  const lines = [];
  for (const para of String(text ?? '').split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      if (!word) continue;
      if ((line ? `${line} ${word}` : word).length > maxChars) {
        if (line) lines.push(line);
        line = word.length > maxChars ? word.slice(0, maxChars) : word;
      } else line = line ? `${line} ${word}` : word;
    }
    lines.push(line);
  }
  return lines;
}

/**
 * @param {{title:string, subtitle?:string, footer?:string, blocks:Array<{type:string,text?:string,key?:string,value?:string,items?:string[]}>}} doc
 */
export function pdf(doc) {
  const W = 595, H = 842, M = 56, bottom = 64;
  const pages = [];
  let ops = [];
  let y = 0;
  const color = { aub: '0.208 0.043 0.180', ink: '0.161 0.145 0.176', muted: '0.40 0.38 0.42', gold: '0.776 0.651 0.365', line: '0.86 0.84 0.87' };
  const text = (x, yy, s, size = 10, bold = false, rgb = color.ink) => {
    ops.push(latin(`BT ${rgb} rg /${bold ? 'F2' : 'F1'} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${yy.toFixed(2)} Tm (`), Uint8Array.from(winAnsi(s)), latin(') Tj ET\n'));
  };
  const newPage = () => {
    if (ops.length) pages.push(concatBytes(ops));
    ops = [];
    ops.push(latin(`${color.aub} rg 0 ${H - 52} ${W} 52 re f\n`));
    ops.push(latin(`${color.gold} rg ${M} ${H - 56} 40 2 re f\n`));
    text(M, H - 32, 'TALHEX', 13, true, '1 1 1');
    text(M + 62, H - 32, 'People & HR Solutions', 9, false, '0.92 0.88 0.91');
    text(W - M - 150, H - 32, 'CONFIDENTIAL', 8, true, '0.92 0.88 0.91');
    y = H - 92;
  };
  const ensure = (h) => { if (y - h < bottom) newPage(); };
  newPage();
  for (const line of wrap(doc.title, 20, W - 2 * M)) { ensure(26); text(M, y, line, 20, true, color.aub); y -= 26; }
  if (doc.subtitle) for (const line of wrap(doc.subtitle, 10, W - 2 * M)) { ensure(14); text(M, y, line, 10, false, color.muted); y -= 14; }
  y -= 10;
  for (const b of doc.blocks) {
    if (b.type === 'h2') {
      y -= 6; ensure(30);
      text(M, y, b.text, 12, true, color.aub); y -= 6;
      ops.push(latin(`${color.line} RG 0.6 w ${M} ${y.toFixed(2)} m ${W - M} ${y.toFixed(2)} l S\n`)); y -= 14;
    } else if (b.type === 'kv') {
      const lines = wrap(b.value ?? '—', 10, W - 2 * M - 170);
      ensure(14 * lines.length);
      text(M, y, b.key, 10, true, color.muted);
      lines.forEach((l, i) => text(M + 170, y - i * 14, l, 10));
      y -= 14 * lines.length + 2;
    } else if (b.type === 'li') {
      for (const item of b.items || []) {
        const lines = wrap(item, 10, W - 2 * M - 14);
        ensure(14 * lines.length);
        text(M, y, '•', 10, false, color.aub);
        lines.forEach((l, i) => text(M + 14, y - i * 14, l, 10));
        y -= 14 * lines.length + 2;
      }
    } else if (b.type === 'note') {
      for (const l of wrap(b.text, 8.5, W - 2 * M)) { ensure(12); text(M, y, l, 8.5, false, color.muted); y -= 12; }
    } else {
      for (const l of wrap(b.text, 10, W - 2 * M)) { ensure(14); text(M, y, l, 10); y -= 14; }
      y -= 4;
    }
  }
  pages.push(concatBytes(ops));

  // Assemble objects: 1 catalog, 2 pages, 3 F1, 4 F2, 5 info, then page+content pairs.
  const objs = [];
  const pageIds = pages.map((_, i) => 6 + i * 2);
  objs[1] = latin('<< /Type /Catalog /Pages 2 0 R >>');
  objs[2] = latin(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`);
  objs[3] = latin('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objs[4] = latin('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  objs[5] = concatBytes([latin('<< /Producer (TALHEX prototype) /Title ('), Uint8Array.from(winAnsi(String(doc.title).replace(/[^\x20-\x7e]/g, '-'))), latin(') >>')]);
  pages.forEach((content, i) => {
    const footer = concatBytes([latin(`BT ${color.muted} rg /F1 7.5 Tf 1 0 0 1 ${M} 34 Tm (`), Uint8Array.from(winAnsi(doc.footer || 'Generated by TALHEX from approved master records.')), latin(`) Tj ET\nBT ${color.muted} rg /F1 7.5 Tf 1 0 0 1 ${W - M - 40} 34 Tm (Page ${i + 1} of ${pages.length}) Tj ET\n`)]);
    const stream = concatBytes([content, footer]);
    objs[6 + i * 2] = latin(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`);
    objs[7 + i * 2] = concatBytes([latin(`<< /Length ${stream.length} >>\nstream\n`), stream, latin('\nendstream')]);
  });
  const out = [latin('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')];
  let offset = out[0].length;
  const offsets = [];
  for (let i = 1; i < objs.length; i++) {
    const body = concatBytes([latin(`${i} 0 obj\n`), objs[i], latin('\nendobj\n')]);
    offsets[i] = offset;
    out.push(body);
    offset += body.length;
  }
  let xref = `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objs.length; i++) xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out.push(latin(`${xref}trailer\n<< /Size ${objs.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${offset}\n%%EOF\n`));
  return concatBytes(out);
}

// ---------------------------------------------------------------------------
// DOCX (WordprocessingML with direct formatting)
// ---------------------------------------------------------------------------
const xmlEsc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const run = (t, { bold, size = 21, color } = {}) => `<w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>${bold ? '<w:b/>' : ''}${color ? `<w:color w:val="${color}"/>` : ''}<w:sz w:val="${size}"/></w:rPr><w:t xml:space="preserve">${xmlEsc(t)}</w:t></w:r>`;
const para = (runs, { spacingAfter = 120 } = {}) => `<w:p><w:pPr><w:spacing w:after="${spacingAfter}"/></w:pPr>${runs}</w:p>`;

export function docx(doc) {
  const body = [];
  body.push(para(run('TALHEX – People & HR Solutions · Confidential', { size: 16, color: '6F6874' })));
  body.push(para(run(doc.title, { bold: true, size: 36, color: '350B2E' }), { spacingAfter: 60 }));
  if (doc.subtitle) body.push(para(run(doc.subtitle, { size: 18, color: '6F6874' }), { spacingAfter: 240 }));
  for (const b of doc.blocks) {
    if (b.type === 'h2') body.push(para(run(b.text, { bold: true, size: 26, color: '350B2E' }), { spacingAfter: 80 }));
    else if (b.type === 'kv') body.push(para(run(`${b.key}: `, { bold: true }) + run(b.value ?? '—'), { spacingAfter: 60 }));
    else if (b.type === 'li') for (const item of b.items || []) body.push(para(run(`•  ${item}`), { spacingAfter: 60 }));
    else if (b.type === 'note') body.push(para(run(b.text, { size: 16, color: '6F6874' })));
    else body.push(para(run(b.text)));
  }
  body.push(para(run(doc.footer || 'Generated by TALHEX from approved master records.', { size: 16, color: '6F6874' })));
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>';
  const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>';
  const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xmlEsc(doc.title)}</dc:title><dc:creator>TALHEX</dc:creator></cp:coreProperties>`;
  return zip([
    { path: '[Content_Types].xml', data: utf8(contentTypes) },
    { path: '_rels/.rels', data: utf8(rels) },
    { path: 'word/document.xml', data: utf8(documentXml) },
    { path: 'docProps/core.xml', data: utf8(core) },
  ]);
}

export const MIME = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  zip: 'application/zip',
  json: 'application/json',
};
