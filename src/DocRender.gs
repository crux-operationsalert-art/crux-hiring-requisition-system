/**
 * DocRender.gs — renders HR document markup to a letterhead HTML preview, an editable Word file (.docx built from
 * Office Open XML) and a PDF (the .docx converted by Google Drive, so page numbers and the letterhead are identical).
 *
 * Markup (one block per line):  # Title · ## Heading · ### Sub-heading · - bullet · 1. numbered · | a | b | table row
 * (first row = header) · blank line = new paragraph · **bold** inline · [[PAGEBREAK]] · [[SIGN:COMPANY,EMPLOYEE]] ·
 * [[ACK:EMPLOYEE]] (acknowledgement + signature).  Placeholders and clauses are resolved before rendering.
 */
const DOC_BRAND_ = { navy: '05247A', sky: '0A9BFF', red: 'B30000', ink: '0D1B3E', line: 'C9D3E3', font: 'Arial' };
const PARTY_LABEL_ = { COMPANY: 'For the Company', EMPLOYEE: 'Employee', CANDIDATE: 'Candidate', BA: 'For the Business Associate', WITNESS: 'Witness' };

/** Company letterhead data from Settings. Missing mandatory items are returned in .missing (issue is blocked on them). */
function letterhead_() {
  const c = {
    legal: setting_('COMPANY_LEGAL_NAME'), brand: setting_('COMPANY_NAME', 'Crux India'), address: setting_('COMPANY_ADDRESS'), phone: setting_('COMPANY_PHONE'),
    email: setting_('COMPANY_EMAIL'), website: setting_('COMPANY_WEBSITE'), cin: setting_('COMPANY_CIN'), gstin: setting_('COMPANY_GSTIN'),
    logo: setting_('LOGO_URL'), signName: setting_('DOC_SIGNATORY_NAME'), signDesig: setting_('DOC_SIGNATORY_DESIGNATION')
  };
  c.missing = [['legal', 'Company legal name (COMPANY_LEGAL_NAME)'], ['address', 'Registered office address (COMPANY_ADDRESS)'], ['logo', 'Company logo (LOGO_URL)'],
    ['signName', 'Authorised signatory name (DOC_SIGNATORY_NAME)'], ['signDesig', 'Authorised signatory designation (DOC_SIGNATORY_DESIGNATION)']]
    .filter(x => !str_(c[x[0]])).map(x => x[1]);
  return c;
}

/** Parse markup into blocks: {t:'title'|'h2'|'h3'|'p'|'li'|'ol'|'table'|'sign'|'ack'|'break', text, rows, parties} */
function parseMarkup_(src) {
  const lines = String(src || '').replace(/\r/g, '').split('\n'), out = [];
  let para = [], table = null;
  const flushP = () => { if (para.length) out.push({ t: 'p', text: para.join('\n') }); para = []; };
  const flushT = () => { if (table) out.push({ t: 'table', rows: table, head: !!table.head || Math.max.apply(null, table.map(r => r.length)) >= 3 }); table = null; };
  lines.forEach(raw => {
    const l = raw.trim();
    if (/^\|.*\|$/.test(l)) { flushP(); if (/^\|[\s:\-|]+\|$/.test(l)) { if (table) table.head = true; return; } (table = table || []).push(l.slice(1, -1).split('|').map(c => c.trim())); return; }
    flushT();
    let m;
    if (!l) { flushP(); return; }
    if ((m = l.match(/^\[\[SIGN:([A-Z_,\s]+)\]\]$/))) { flushP(); out.push({ t: 'sign', parties: m[1].split(',').map(x => x.trim()).filter(Boolean) }); return; }
    if ((m = l.match(/^\[\[ACK:([A-Z_]+)\]\]$/))) { flushP(); out.push({ t: 'ack', parties: [m[1]] }); return; }
    if (l === '[[PAGEBREAK]]') { flushP(); out.push({ t: 'break' }); return; }
    if ((m = l.match(/^(#{1,3})\s+(.*)$/))) { flushP(); out.push({ t: m[1].length === 1 ? 'title' : m[1].length === 2 ? 'h2' : 'h3', text: m[2] }); return; }
    if ((m = l.match(/^[-•*]\s+(.*)$/))) { flushP(); out.push({ t: 'li', text: m[1] }); return; }
    if ((m = l.match(/^(\d+)[.)]\s+(.*)$/))) { flushP(); out.push({ t: 'ol', n: m[1], text: m[2] }); return; }
    para.push(l);
  });
  flushP(); flushT();
  return out;
}

/** Inline runs: [{text, b}] from **bold** markers. */
function runs_(text) {
  const parts = String(text).split(/(\*\*[^*]+\*\*)/g).filter(x => x !== '');
  return parts.map(p => /^\*\*[^*]+\*\*$/.test(p) ? { text: p.slice(2, -2), b: true } : { text: p, b: false });
}

/* ---------------- HTML (preview + print) ---------------- */
function inlineHtml_(text) { return runs_(String(text).replace(/\s*¶\s*/g, '\n')).map(r => r.b ? '<b>' + esc_(r.text) + '</b>' : esc_(r.text)).join('').replace(/\n/g, '<br>'); }
function signHtml_(parties, sigs, ack) {
  sigs = sigs || {};
  return '<table class="sig"><tr>' + parties.map(p => {
    const s = sigs[p] || {};
    if (s.lines) return '<td>' + (ack ? '<div class="ack">I have read, understood and agree to the above.</div>' : '') + (s.head ? '<div><b>' + esc_(s.head) + '</b></div>' : '') + '<div class="sp"></div><div class="ln"></div>' +
      s.lines.map((x, i) => '<div>' + (i ? esc_(x) : '<b>' + esc_(x) + '</b>') + '</div>').join('') + '</td>';
    return '<td>' + (ack ? '<div class="ack">I have read, understood and agree to the above.</div>' : '') + '<div class="sp"></div><div class="ln"></div>' +
      '<div><b>' + esc_(PARTY_LABEL_[p] || p) + '</b></div><div>Name: ' + esc_(s.name || '') + '</div>' + (s.designation ? '<div>Designation: ' + esc_(s.designation) + '</div>' : '') +
      '<div>Date: ' + esc_(s.date || '') + '</div><div>Place: ' + esc_(s.place || '') + '</div></td>';
  }).join('') + '</tr></table>';
}
function markupToHtml_(markup, opts) {
  opts = opts || {};
  const lh = letterhead_(), blocks = parseMarkup_(markup);
  let body = '', inList = false;
  blocks.forEach(b => {
    if (b.t !== 'li' && inList) { body += '</ul>'; inList = false; }
    if (b.t === 'title') body += '<h1>' + inlineHtml_(b.text) + '</h1>';
    else if (b.t === 'h2') body += '<h2>' + inlineHtml_(b.text) + '</h2>';
    else if (b.t === 'h3') body += '<h3>' + inlineHtml_(b.text) + '</h3>';
    else if (b.t === 'li') { if (!inList) { body += '<ul>'; inList = true; } body += '<li>' + inlineHtml_(b.text) + '</li>'; }
    else if (b.t === 'ol') body += '<p class="ol"><span>' + esc_(b.n) + '.</span> ' + inlineHtml_(b.text) + '</p>';
    else if (b.t === 'table') body += '<table class="t' + (b.head ? '' : ' kv') + '">' + b.rows.map((r, i) => '<tr>' + r.map((c, j) => (i || !b.head ? '<td' + (!b.head && j === 0 ? ' class="k"' : '') + '>' : '<th>') + inlineHtml_(c) + (i || !b.head ? '</td>' : '</th>')).join('') + '</tr>').join('') + '</table>';
    else if (b.t === 'sign') body += signHtml_(b.parties, opts.sigs, false);
    else if (b.t === 'ack') body += signHtml_(b.parties, opts.sigs, true);
    else if (b.t === 'break') body += '<div class="pb"></div>';
    else body += '<p>' + inlineHtml_(b.text) + '</p>';
  });
  if (inList) body += '</ul>';
  const foot = [lh.legal, lh.address].filter(Boolean).join(' · ') + '<br>' + [lh.phone && 'Tel ' + lh.phone, lh.email, lh.website, lh.cin && 'CIN ' + lh.cin].filter(Boolean).map(esc_).join(' · ');
  const B = DOC_BRAND_;
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc_(opts.title || 'Document') + '</title><style>' +
    '@page{size:A4;margin:18mm 18mm 22mm}body{font-family:Arial,Helvetica,sans-serif;font-size:10.5pt;line-height:1.45;color:#' + B.ink + ';margin:0;background:#eef1f6}' +
    '.page{background:#fff;max-width:210mm;margin:0 auto;padding:14mm 18mm 16mm;box-sizing:border-box;position:relative}' +
    '.lh{display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #' + B.navy + ';padding-bottom:6px;margin-bottom:14px}.lh img{height:44px}' +
    '.lh .co{text-align:right;font-size:8.5pt;color:#' + B.navy + '}.lh .co b{font-size:10pt}' +
    'h1{font-size:14pt;text-align:center;color:#' + B.navy + ';margin:6px 0 12px;text-transform:uppercase;letter-spacing:.3px}h2{font-size:11pt;color:#' + B.navy + ';margin:14px 0 6px}' +
    'h3{font-size:10.5pt;margin:10px 0 4px}p{margin:0 0 8px;text-align:justify}p.ol{padding-left:18px;text-indent:-18px}ul{margin:0 0 8px 0;padding-left:20px}li{margin:0 0 3px}' +
    'table.t{border-collapse:collapse;width:100%;margin:6px 0 10px;page-break-inside:avoid}table.t th{background:#' + B.navy + ';color:#fff;text-align:left;font-size:9.5pt}' +
    'table.t td,table.t th{border:1px solid #' + B.line + ';padding:4px 6px;vertical-align:top}table.t td.k{background:#F1F5FB;font-weight:bold;width:34%}table.sig{width:100%;margin-top:18px;page-break-inside:avoid}table.sig td{width:50%;vertical-align:bottom;padding-right:18px}' +
    '.sig .sp{height:48px}.sig .ln{border-top:1px solid #' + B.ink + ';width:70%;margin-bottom:4px}.ack{font-style:italic;margin-bottom:6px}.pb{page-break-after:always;height:0}.pb+h1,.pb+h2{margin-top:0}' +
    '.ft{border-top:1px solid #' + B.line + ';margin-top:22px;padding-top:6px;font-size:7.5pt;color:#5d6b86;text-align:center}' +
    '.wm{position:absolute;top:40%;left:0;right:0;text-align:center;font-size:72pt;color:rgba(179,0,0,.08);transform:rotate(-24deg);pointer-events:none;font-weight:bold}' +
    '@media print{body{background:#fff}.page{padding:0;max-width:none}}</style></head><body><div class="page">' +
    (opts.watermark ? '<div class="wm">' + esc_(opts.watermark) + '</div>' : '') +
    '<div class="lh">' + (lh.logo ? '<img src="' + esc_(lh.logo) + '" alt="' + esc_(lh.brand) + '">' : '<b>' + esc_(lh.brand) + '</b>') +
    '<div class="co"><b>' + esc_(lh.legal || lh.brand) + '</b><br>' + esc_(lh.address) + '</div></div>' + body +
    '<div class="ft">' + foot + '</div></div></body></html>';
}

/* ---------------- DOCX (Office Open XML) ---------------- */
function xe_(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); }
function wRun_(text, o) {
  o = o || {};
  const pr = (o.b ? '<w:b/>' : '') + (o.i ? '<w:i/>' : '') + (o.color ? '<w:color w:val="' + o.color + '"/>' : '') + (o.sz ? '<w:sz w:val="' + o.sz + '"/><w:szCs w:val="' + o.sz + '"/>' : '') + (o.caps ? '<w:caps/>' : '');
  return '<w:r>' + (pr ? '<w:rPr>' + pr + '</w:rPr>' : '') + String(text).split('\t').map(t => '<w:t xml:space="preserve">' + xe_(t) + '</w:t>').join('<w:tab/>') + '</w:r>';
}
function wPara_(text, o) {
  o = o || {};
  const ppr = (o.style ? '<w:pStyle w:val="' + o.style + '"/>' : '') + (o.keepNext ? '<w:keepNext/>' : '') + (o.pageBreakBefore ? '<w:pageBreakBefore/>' : '') +
    (o.numId ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="' + o.numId + '"/></w:numPr>' : '') + (o.hang ? '<w:tabs><w:tab w:val="left" w:pos="' + o.ind + '"/></w:tabs>' : '') + (o.after !== undefined ? '<w:spacing w:after="' + o.after + '"/>' : '') +
    (o.ind ? '<w:ind w:left="' + o.ind + '" w:hanging="' + (o.hang || 0) + '"/>' : '') + (o.jc ? '<w:jc w:val="' + o.jc + '"/>' : '');
  const content = o.raw !== undefined ? o.raw : runs_(text).map(r => String(r.text).split('\n').map(seg => wRun_(seg, Object.assign({}, o.run || {}, { b: r.b || (o.run || {}).b }))).join('<w:r><w:br/></w:r>')).join('');
  return '<w:p>' + (ppr ? '<w:pPr>' + ppr + '</w:pPr>' : '') + content + '</w:p>';
}
function wTable_(rows, head) {
  if (head === undefined) head = true;
  const cols = Math.max.apply(null, rows.map(r => r.length)), bd = '<w:top w:val="single" w:sz="4" w:color="' + DOC_BRAND_.line + '"/><w:left w:val="single" w:sz="4" w:color="' + DOC_BRAND_.line + '"/><w:bottom w:val="single" w:sz="4" w:color="' + DOC_BRAND_.line + '"/><w:right w:val="single" w:sz="4" w:color="' + DOC_BRAND_.line + '"/><w:insideH w:val="single" w:sz="4" w:color="' + DOC_BRAND_.line + '"/><w:insideV w:val="single" w:sz="4" w:color="' + DOC_BRAND_.line + '"/>';
  const want = []; for (let c = 0; c < cols; c++) want.push(Math.max(9, Math.pow(Math.min(160, Math.max(6, Math.max.apply(null, rows.map(r => String(r[c] || '').replace(/\*\*/g, '').split('¶').reduce((m, x) => Math.max(m, x.length), 0))))), 0.7)));
  const sum = want.reduce((s, v) => s + v, 0), ws = want.map(v => Math.floor(9360 * v / sum)); ws[cols - 1] += 9360 - ws.reduce((s, v) => s + v, 0);
  let x = '<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders>' + bd + '</w:tblBorders><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' +
    ws.map(v => '<w:gridCol w:w="' + v + '"/>').join('') + '</w:tblGrid>';
  rows.forEach((r, i) => {
    const hd = head && i === 0;
    x += '<w:tr>' + (hd ? '<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>');
    for (let c = 0; c < cols; c++) {
      const key = !head && c === 0;
      x += '<w:tc><w:tcPr><w:tcW w:w="' + ws[c] + '" w:type="dxa"/>' + (hd ? '<w:shd w:val="clear" w:color="auto" w:fill="' + DOC_BRAND_.navy + '"/>' : key ? '<w:shd w:val="clear" w:color="auto" w:fill="F1F5FB"/>' : '') + '</w:tcPr>' +
        wPara_(String(r[c] || '').replace(/\s*¶\s*/g, '\n'), { after: 40, run: hd ? { b: true, color: 'FFFFFF', sz: 19 } : key ? { b: true, sz: 20 } : { sz: 20 } }) + '</w:tc>';
    }
    x += '</w:tr>';
  });
  return x + '</w:tbl>' + wPara_('', { after: 60 });
}
function wSign_(parties, sigs, ack) {
  sigs = sigs || {};
  const w = Math.floor(9360 / Math.max(1, parties.length));
  let x = '<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders></w:tblPr><w:tblGrid>' +
    parties.map(() => '<w:gridCol w:w="' + w + '"/>').join('') + '</w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>';
  parties.forEach(p => {
    const s = sigs[p] || {};
    if (s.lines) { x += '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/></w:tcPr>' + (ack ? wPara_('I have read, understood and agree to the above.', { after: 120, run: { i: true } }) : '') +
      wPara_(s.head || '', { after: 0, run: { b: true } }) + (s.image && sigs._img ? wPara_('', { raw: sigImageXml_(sigs._img), after: 0 }) : wPara_('', { after: 560 })) + wPara_('', { raw: '<w:r><w:t xml:space="preserve">______________________________</w:t></w:r>', after: 40 }) +
      s.lines.map((l, i) => wPara_(l, { after: 20, run: { b: !i } })).join('') + '</w:tc>'; return; }
    x += '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/></w:tcPr>' + (ack ? wPara_('I have read, understood and agree to the above.', { after: 120, run: { i: true } }) : '') +
      wPara_('', { after: 600 }) + wPara_('', { raw: '<w:r><w:t xml:space="preserve">______________________________</w:t></w:r>', after: 40 }) +
      wPara_(PARTY_LABEL_[p] || p, { after: 20, run: { b: true } }) + wPara_('Name: ' + (s.name || ''), { after: 20 }) + (s.designation ? wPara_('Designation: ' + s.designation, { after: 20 }) : '') +
      wPara_('Date: ' + (s.date || ''), { after: 20 }) + wPara_('Place: ' + (s.place || ''), { after: 20 }) + '</w:tc>';
  });
  return x + '</w:tr></w:tbl>';
}
/** Signature and Company stamp images, side by side (signature about 4.2 cm wide, stamp about 3 cm). */
function sigImageXml_(img) {
  img = img || {};
  const pic = (rid, nm, id, wh, cmW) => { if (!wh) return ''; const cx = Math.round(cmW * 360000), cy = Math.round(cx * wh[1] / Math.max(1, wh[0]));
    return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="114300"><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:docPr id="' + id + '" name="' + nm + '"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      '<pic:pic><pic:nvPicPr><pic:cNvPr id="' + id + '" name="' + nm + '.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
      '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>'; };
  return pic('rIdSig', 'Signature', 2, img.sigWH, img.legacy ? 5 : 4.2) + pic('rIdStamp', 'Stamp', 3, img.stampWH, 3);
}
/** PNG width and height from its header (null if not a PNG). */
function pngWH_(b) { if (!b || b.length < 24 || (b[1] & 255) !== 0x50 || (b[2] & 255) !== 0x4E) return null; const u = i => ((b[i] & 255) << 24 | (b[i + 1] & 255) << 16 | (b[i + 2] & 255) << 8 | (b[i + 3] & 255)) >>> 0; return [u(16), u(20)]; }
function driveBytes_(id) { if (!id) return null; try { return DriveApp.getFileById(id).getBlob().getBytes(); } catch (e) { console.error('signature image ' + id, e && e.message); return null; } }
/** Images for the Company signature block: the signatory's signature (signFileId, else none) and the Company stamp (Settings DOC_STAMP_FILE_ID).
 *  The old single "signature + stamp" image (DOC_SIGNATURE_STAMP_FILE_ID) is used only when neither new image is set. */
function sigImageBytes_(signFileId) {
  const stamp = driveBytes_(setting_('DOC_STAMP_FILE_ID')), sig = driveBytes_(signFileId);
  if (!sig && !stamp) { const old = driveBytes_(setting_('DOC_SIGNATURE_STAMP_FILE_ID')); return old && pngWH_(old) ? { sig: old, sigWH: pngWH_(old), legacy: true } : null; }
  const o = {}; if (sig && pngWH_(sig)) { o.sig = sig; o.sigWH = pngWH_(sig); } if (stamp && pngWH_(stamp)) { o.stamp = stamp; o.stampWH = pngWH_(stamp); }
  return o.sig || o.stamp ? o : null;
}
function markupToDocxXml_(markup, sigs) {
  let x = '', pb = false;
  const blocks = parseMarkup_(markup);
  blocks.forEach((b, bi) => {
    // keep the paragraph(s) just before a signature block on the same page as the signatures
    const nx = blocks[bi + 1], nx2 = blocks[bi + 2], sigNext = nx && (nx.t === 'sign' || nx.t === 'ack' || (nx2 && (nx2.t === 'sign' || nx2.t === 'ack') && ['p', 'h2', 'h3'].indexOf(nx.t) >= 0));
    if (b.t === 'break') { pb = true; return; }
    const para = ['title', 'h2', 'h3', 'li', 'ol', 'p'].indexOf(b.t) >= 0, pbb = pb && para;
    if (pb && !para) x += wPara_('', { raw: '<w:r><w:br w:type="page"/></w:r>', after: 0 });
    pb = false;
    if (b.t === 'title') x += wPara_(b.text, { style: 'Title', jc: 'center', pageBreakBefore: pbb });
    else if (b.t === 'h2') x += wPara_(b.text, { style: 'Heading1', keepNext: true, pageBreakBefore: pbb });
    else if (b.t === 'h3') x += wPara_(b.text, { style: 'Heading2', keepNext: true, pageBreakBefore: pbb });
    else if (b.t === 'li') x += wPara_(b.text, { numId: 1, after: 60, pageBreakBefore: pbb });
    else if (b.t === 'ol') x += wPara_(b.n + '.\t' + b.text, { ind: 360, hang: 360, after: 80, pageBreakBefore: pbb });
    else if (b.t === 'table') x += wTable_(b.rows, b.head);
    else if (b.t === 'sign') x += wSign_(b.parties, sigs, false);
    else if (b.t === 'ack') x += wSign_(b.parties, sigs, true);
    else x += wPara_(b.text, { jc: /\n/.test(b.text) ? 'left' : 'both', pageBreakBefore: pbb, keepNext: sigNext });
  });
  return x;
}
function logoBytes_() {
  const url = setting_('LOGO_URL'); if (!url) return null;
  const cache = CacheService.getScriptCache(), k = 'LOGO:' + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, url)).slice(0, 20);
  const hit = cache.get(k); if (hit) return Utilities.base64Decode(hit);
  try { const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true }); if (r.getResponseCode() !== 200) return null; const b = r.getBlob().getBytes(); cache.put(k, Utilities.base64Encode(b), 21600); return b; }
  catch (e) { return null; }
}
/** Build a .docx blob. opts: {title, watermark, sigs} */
function markupToDocx_(markup, name, opts) {
  opts = opts || {};
  const lh = letterhead_(), logo = logoBytes_(), B = DOC_BRAND_;
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const cx = 1645920, cy = Math.round(1645920 * 196 / 640);
  const logoXml = logo ? '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:docPr id="1" name="Logo"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
    '<pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
    '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>' : wRun_(lh.brand, { b: true, color: B.navy, sz: 28 });
  const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ' + NS + '>' +
    '<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders><w:bottom w:val="single" w:sz="18" w:color="' + B.navy + '"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="4200"/><w:gridCol w:w="5160"/></w:tblGrid><w:tr>' +
    '<w:tc><w:tcPr><w:tcW w:w="4200" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:spacing w:after="60"/></w:pPr>' + logoXml + '</w:p></w:tc>' +
    '<w:tc><w:tcPr><w:tcW w:w="5160" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>' + wPara_(lh.legal || lh.brand, { jc: 'right', after: 0, run: { b: true, color: B.navy, sz: 20 } }) +
    wPara_(lh.address, { jc: 'right', after: 60, run: { color: B.navy, sz: 16 } }) + '</w:tc></w:tr></w:tbl>' +
    (opts.watermark ? wPara_(opts.watermark, { jc: 'right', after: 0, run: { b: true, color: B.red, sz: 18 } }) : '') + '</w:hdr>';
  const fld = (instr) => '<w:r><w:rPr><w:sz w:val="15"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:sz w:val="15"/></w:rPr><w:instrText xml:space="preserve"> ' + instr + ' </w:instrText></w:r><w:r><w:rPr><w:sz w:val="15"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:sz w:val="15"/></w:rPr><w:t>1</w:t></w:r><w:r><w:rPr><w:sz w:val="15"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>';
  const sm = t => wRun_(t, { sz: 15, color: '5D6B86' });
  const ini = opts.initials === 'BOTH' ? 'Initials · For the Company: ________________   Employee: ________________ (initials on this page signify acceptance of this page)'
    : opts.initials === 'EMPLOYEE' ? 'Employee\'s initials: ________________ (initials on this page signify acceptance of this page)' : '';
  const footer = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ' + NS + '>' + (ini ? wPara_(ini, { after: 80, run: { sz: 16, color: B.ink } }) : '') +
    '<w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="4" w:color="' + B.line + '"/></w:pBdr><w:jc w:val="center"/><w:spacing w:after="0"/></w:pPr>' + sm([lh.legal, lh.address].filter(Boolean).join(' · ')) + '</w:p>' +
    '<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="0"/></w:pPr>' + sm([lh.phone && 'Tel ' + lh.phone, lh.email, lh.website, lh.cin && 'CIN ' + lh.cin].filter(Boolean).join(' · ')) + '</w:p>' +
    '<w:p><w:pPr><w:jc w:val="right"/><w:spacing w:after="0"/></w:pPr>' + sm('Page ') + fld('PAGE') + sm(' of ') + fld('NUMPAGES') + '</w:p></w:ftr>';
  const sigBytes = opts.sigImage ? sigImageBytes_(opts.signFileId) : null;
  const body = markupToDocxXml_(markup, Object.assign({}, opts.sigs || {}, { _img: sigBytes }));
  const document = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + NS + '><w:body>' + body +
    '<w:sectPr><w:headerReference w:type="default" r:id="rIdH"/><w:footerReference w:type="default" r:id="rIdF"/><w:pgSz w:w="11906" w:h="16838"/>' +
    '<w:pgMar w:top="1700" w:right="1134" w:bottom="1700" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>';
  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/><w:color w:val="' + B.ink + '"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="en-IN"/></w:rPr></w:rPrDefault>' +
    '<w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:jc w:val="center"/><w:spacing w:before="120" w:after="240"/></w:pPr><w:rPr><w:b/><w:caps/><w:color w:val="' + B.navy + '"/><w:sz w:val="28"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="100"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="' + B.navy + '"/><w:sz w:val="23"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="160" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="21"/></w:rPr></w:style></w:styles>';
  const numbering = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="567" w:hanging="283"/></w:pPr></w:lvl></w:abstractNum>' +
    '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>';
  const ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' +
    '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' +
    '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>';
  const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>';
  const docRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '<Relationship Id="rIdN" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>' +
    '<Relationship Id="rIdH" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' +
    '<Relationship Id="rIdF" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' +
    (sigBytes && sigBytes.sig ? '<Relationship Id="rIdSig" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/sig.png"/>' : '') + (sigBytes && sigBytes.stamp ? '<Relationship Id="rIdStamp" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/stamp.png"/>' : '') + '</Relationships>';
  const hdrRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    (logo ? '<Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/>' : '') + '</Relationships>';
  const core = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    '<dc:title>' + xe_(opts.title || name) + '</dc:title><dc:creator>' + xe_(lh.legal || lh.brand) + '</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">' + new Date().toISOString().slice(0, 19) + 'Z</dcterms:created></cp:coreProperties>';
  const b = (path, s) => Utilities.newBlob(s, 'application/xml', path);
  const parts = [b('[Content_Types].xml', ct), b('_rels/.rels', rels), b('docProps/core.xml', core), b('word/document.xml', document), b('word/styles.xml', styles),
    b('word/numbering.xml', numbering), b('word/header1.xml', header), b('word/footer1.xml', footer), b('word/_rels/document.xml.rels', docRels), b('word/_rels/header1.xml.rels', hdrRels)];
  if (logo) parts.push(Utilities.newBlob(logo, 'image/png', 'word/media/logo.png'));
  if (sigBytes && sigBytes.sig) parts.push(Utilities.newBlob(sigBytes.sig, 'image/png', 'word/media/sig.png'));
  if (sigBytes && sigBytes.stamp) parts.push(Utilities.newBlob(sigBytes.stamp, 'image/png', 'word/media/stamp.png'));
  return Utilities.zip(parts, name + '.docx').setContentType('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}

/** Convert a .docx blob to PDF with Google Drive (keeps the header, footer and page numbers). Falls back to the HTML route. */
function docxToPdf_(docxBlob, name, fallbackHtml) {
  try {
    const boundary = 'crux' + Utilities.getUuid().replace(/-/g, '');
    const meta = JSON.stringify({ name: name, mimeType: 'application/vnd.google-apps.document' });
    const head = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + meta + '\r\n--' + boundary +
      '\r\nContent-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document\r\n\r\n';
    const payload = Utilities.newBlob(head).getBytes().concat(docxBlob.getBytes()).concat(Utilities.newBlob('\r\n--' + boundary + '--').getBytes());
    const tok = ScriptApp.getOAuthToken();
    const up = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true', { method: 'post', contentType: 'multipart/related; boundary=' + boundary,
      payload: payload, headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true });
    if (up.getResponseCode() !== 200) throw new Error('upload ' + up.getResponseCode() + ' ' + up.getContentText().slice(0, 200));
    const id = JSON.parse(up.getContentText()).id;
    try {
      const ex = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '/export?mimeType=application/pdf', { headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true });
      if (ex.getResponseCode() !== 200) throw new Error('export ' + ex.getResponseCode());
      return ex.getBlob().setName(name + '.pdf');
    } finally { try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { /* temp doc */ } }
  } catch (e) {
    console.error('docxToPdf_ fallback', e && e.message);
    return Utilities.newBlob(fallbackHtml, MimeType.HTML, name + '.html').getAs(MimeType.PDF).setName(name + '.pdf');
  }
}

/** Convert several .docx blobs to PDF at once (Drive uploads and exports run in parallel). items: [{docx, name, html}] → PDF blobs in the same order. */
function docxToPdfBatch_(items) {
  if (items.length < 2) return items.map(it => docxToPdf_(it.docx, it.name, it.html));
  const tok = ScriptApp.getOAuthToken(), out = new Array(items.length);
  try {
    const ups = UrlFetchApp.fetchAll(items.map(it => {
      const boundary = 'crux' + Utilities.getUuid().replace(/-/g, ''), meta = JSON.stringify({ name: it.name, mimeType: 'application/vnd.google-apps.document' });
      const head = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + meta + '\r\n--' + boundary + '\r\nContent-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document\r\n\r\n';
      return { url: 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true', method: 'post', contentType: 'multipart/related; boundary=' + boundary,
        payload: Utilities.newBlob(head).getBytes().concat(it.docx.getBytes()).concat(Utilities.newBlob('\r\n--' + boundary + '--').getBytes()), headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true };
    }));
    const ids = ups.map(r => r.getResponseCode() === 200 ? JSON.parse(r.getContentText()).id : '');
    const ex = UrlFetchApp.fetchAll(ids.map(id => ({ url: 'https://www.googleapis.com/drive/v3/files/' + (id || 'x') + '/export?mimeType=application/pdf', headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true })));
    ex.forEach((r, i) => { if (ids[i] && r.getResponseCode() === 200) out[i] = r.getBlob().setName(items[i].name + '.pdf'); });
    try { UrlFetchApp.fetchAll(ids.filter(Boolean).map(id => ({ url: 'https://www.googleapis.com/drive/v3/files/' + id, method: 'delete', headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true }))); } catch (e) { /* temp docs */ }
  } catch (e) { console.error('docxToPdfBatch_', e && e.message); }
  return out.map((b, i) => b || docxToPdf_(items[i].docx, items[i].name, items[i].html));
}
