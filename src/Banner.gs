/**
 * Banner.gs — the "Please join us in welcoming" people-announcement banner (16:9) in the Crux style of the HR samples:
 * white left panel (logo, name, designation, intro, three key responsibilities, closing line, tri-colour rule) and a navy right panel
 * (PEOPLE ANNOUNCEMENT, a ring with the employee's initials, the effective date).
 * Built as a Google Slides file through the Slides REST API with the app's Drive authorisation (no new permission), exported as PNG.
 * The Slides file stays in the employee's folder so HR can drop in a photo or adjust wording and export again.
 */
var BANNER_C_ = { navy: { red: 0.145, green: 0.196, blue: 0.443 }, navy2: { red: 0.18, green: 0.29, blue: 0.55 }, blue: { red: 0.18, green: 0.49, blue: 0.82 }, ring: { red: 0.27, green: 0.55, blue: 0.84 },
  red: { red: 0.85, green: 0.15, blue: 0.17 }, grey: { red: 0.33, green: 0.37, blue: 0.45 }, light: { red: 0.93, green: 0.95, blue: 0.98 }, white: { red: 1, green: 1, blue: 1 } };

/** Editable first draft of the banner text, from the employee record and the role design. */
function bannerDraft_(ctx, onbId) {
  govReq_(ctx);
  const o = onbRow_(onbId), k = govKit_(o, {}), first = String(o.subject_name).split(' ')[0];
  const cards = k.d.kras.slice(0, k.xd.length ? 2 : 3).map(x => ({ title: x.label, text: x.desc })).concat(k.xd.slice(0, 1).map(x => ({ title: x.title.replace(/Executive Assistant to the Managing Director/i, 'Executive Office'), text: x.d.purpose.replace(/^to\s/i, '').replace(/^./, c => c.toUpperCase()) })));
  const cut = t => { t = String(t || '').split(/(?<=\.)\s/)[0]; return t.length > 110 ? t.slice(0, 107).replace(/\s+\S*$/, '') + '…' : t.replace(/\.?$/, '.'); };
  return {
    name: o.subject_name, designation: k.desig + (k.area ? ' – ' + k.area : ''), lead: 'Please join us in welcoming',
    intro: first + ' ' + (k.past ? 'has joined' : 'joins') + ' ' + k.legal.replace('Pvt Ltd', 'Pvt. Ltd.') + ' as ' + k.desig + (k.area ? ', for ' + k.area : '') + '.' +
      (k.ea && k.princ ? ' ' + k.she.charAt(0).toUpperCase() + k.she.slice(1) + ' will also work closely with ' + (k.princ.name ? 'Mr. ' + k.princ.name + ', ' : '') + (k.princ.designation || '') + ', as ' + (k.F ? 'his' : 'the') + ' Executive Assistant.' : ''),
    cards: cards.map(c => ({ title: c.title, text: cut(c.text) })), closing: 'Please join us in extending a warm welcome to ' + first + ' and wishing ' + (k.F ? 'her' : o.gender === 'M' ? 'him' : 'them') + ' every success at Crux.',
    effective: k.dojL ? 'Effective ' + k.dojL : '', initials: String(o.subject_name).split(/\s+/).filter(Boolean).map(x => x[0]).slice(0, 2).join('').toUpperCase()
  };
}
function bannerApi_(method, url, body) {
  const r = UrlFetchApp.fetch(url, { method: method, contentType: 'application/json', payload: body ? JSON.stringify(body) : undefined, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (r.getResponseCode() >= 300) throw new Error('Google Slides: ' + r.getResponseCode() + ' ' + r.getContentText().slice(0, 300));
  return J_(r.getContentText(), {});
}
/** Slides requests for the banner (all positions in points on a 720 × 405 page). */
function bannerRequests_(f, pageId, logoUrl) {
  const R = [], C = BANNER_C_; let n = 0;
  const id = () => 'b' + (++n) + '_' + Math.random().toString(36).slice(2, 7);
  const tf = (x, y, sx, sy) => ({ scaleX: sx || 1, scaleY: sy || 1, translateX: x, translateY: y, unit: 'PT' });
  const shape = (type, x, y, w, h, fill, opt) => { const oid = id(); opt = opt || {};
    R.push({ createShape: { objectId: oid, shapeType: type, elementProperties: { pageObjectId: pageId, size: { width: { magnitude: w, unit: 'PT' }, height: { magnitude: h, unit: 'PT' } }, transform: opt.tf || tf(x, y) } } });
    R.push({ updateShapeProperties: { objectId: oid, fields: 'shapeBackgroundFill,outline', shapeProperties: { shapeBackgroundFill: fill ? { solidFill: { color: { rgbColor: fill }, alpha: opt.alpha || 1 } } : { propertyState: 'NOT_RENDERED' },
      outline: opt.line ? { outlineFill: { solidFill: { color: { rgbColor: opt.line } } }, weight: { magnitude: opt.lw || 1, unit: 'PT' } } : { propertyState: 'NOT_RENDERED' } } } });
    return oid; };
  const text = (x, y, w, h, t, size, color, o2) => { o2 = o2 || {}; const oid = shape('TEXT_BOX', x, y, w, h, null);
    R.push({ insertText: { objectId: oid, text: t } });
    R.push({ updateTextStyle: { objectId: oid, fields: 'fontFamily,fontSize,bold,foregroundColor', style: { fontFamily: o2.font || 'Inter', fontSize: { magnitude: size, unit: 'PT' }, bold: !!o2.bold, foregroundColor: { opaqueColor: { rgbColor: color } } } } });
    R.push({ updateParagraphStyle: { objectId: oid, fields: 'alignment,lineSpacing', style: { alignment: o2.align || 'START', lineSpacing: o2.ls || 115 } } });
    R.push({ updateShapeProperties: { objectId: oid, fields: 'contentAlignment', shapeProperties: { contentAlignment: o2.va || 'TOP' } } });
    return oid; };
  // right panel with a slanted edge, and decorative chevrons
  shape('RECTANGLE', 487, 0, 233, 405, C.navy);
  shape('RIGHT_TRIANGLE', 487, 0, 73, 405, C.navy, { tf: tf(487, 0, -1, 1) });
  shape('CHEVRON', 590, 250, 110, 190, C.navy2, { alpha: 0.55 }); shape('CHEVRON', 650, 280, 90, 150, C.navy2, { alpha: 0.4 });
  text(560, 22, 150, 16, 'PEOPLE ANNOUNCEMENT', 7.5, C.light, { bold: true, align: 'END' });
  shape('ELLIPSE', 520, 60, 150, 150, C.ring); shape('ELLIPSE', 527, 67, 136, 136, C.white);
  text(527, 67, 136, 136, f.initials || '', 44, C.navy, { bold: true, align: 'CENTER', va: 'MIDDLE', font: 'Sora' });
  shape('ELLIPSE', 655, 96, 9, 9, C.red);
  if (f.effective) { shape('ROUND_RECTANGLE', 522, 322, 146, 24, null, { line: C.light, lw: 0.75 }); text(522, 322, 146, 24, f.effective, 9.5, C.white, { bold: true, align: 'CENTER', va: 'MIDDLE', font: 'Sora' }); }
  // left panel
  if (logoUrl) R.push({ createImage: { objectId: id(), url: logoUrl, elementProperties: { pageObjectId: pageId, size: { width: { magnitude: 78, unit: 'PT' }, height: { magnitude: 24, unit: 'PT' } }, transform: tf(43, 28) } } });
  shape('RECTANGLE', 43, 82, 18, 2.4, C.red);
  text(40, 88, 400, 20, f.lead || 'Please join us in welcoming', 12.5, C.grey);
  const nm = String(f.name || ''); text(40, 104, 430, 52, nm, nm.length > 18 ? 30 : 38, C.navy, { bold: true, font: 'Sora' });
  text(40, 150, 440, 22, f.designation || '', 14, C.blue, { bold: true, font: 'Sora' });
  text(40, 174, 400, 50, f.intro || '', 9.5, C.grey, { ls: 125 });
  text(40, 224, 140, 12, 'KEY RESPONSIBILITIES', 6.5, C.grey, { bold: true });
  shape('RECTANGLE', 150, 230, 253, 0.6, { red: 0.82, green: 0.85, blue: 0.9 });
  (f.cards || []).slice(0, 3).forEach((c, i) => { const x = 43 + i * 122;
    shape('RECTANGLE', x, 244, 110, 0.6, { red: 0.86, green: 0.88, blue: 0.92 });
    text(x - 3, 248, 60, 26, '0' + (i + 1), 18, C.blue, { font: 'Sora' });
    text(x - 3, 275, 116, 16, c.title || '', 9, C.navy, { bold: true, font: 'Sora' });
    text(x - 3, 290, 116, 50, c.text || '', 7.5, C.grey, { ls: 125 }); });
  text(40, 342, 420, 16, f.closing || '', 9.5, C.navy, { bold: false });
  shape('RECTANGLE', 43, 362, 216, 1.6, C.navy); shape('RECTANGLE', 259, 362, 108, 1.6, C.blue); shape('RECTANGLE', 367, 362, 36, 1.6, C.red);
  text(40, 367, 260, 14, 'Human Resources · Crux Risk Management Pvt. Ltd.', 6.5, C.grey);
  text(300, 367, 106, 14, String(setting_('COMPANY_WEBSITE') || 'cruxindia.co.in').replace(/^https?:\/\//, '').replace(/\/$/, ''), 6.5, C.grey, { align: 'END' });
  return R;
}
/** Build the banner: Slides file in the employee folder + PNG. f = edited fields from bannerDraft_. */
function bannerMake_(ctx, onbId, f) {
  govReq_(ctx);
  const o = onbRow_(onbId), d = Object.assign(bannerDraft_(ctx, onbId), f || {});
  d.cards = (d.cards || []).slice(0, 3).map(c => ({ title: str_(c.title, 40), text: str_(c.text, 140) }));
  ['name', 'designation', 'lead', 'intro', 'closing', 'effective', 'initials'].forEach(x => { d[x] = str_(d[x], x === 'intro' ? 300 : 120); });
  const title = 'Welcome banner – ' + o.subject_name, p = bannerApi_('post', 'https://slides.googleapis.com/v1/presentations', { title: title, pageSize: { width: { magnitude: 720, unit: 'PT' }, height: { magnitude: 405, unit: 'PT' } } });
  const pid = p.presentationId, oldSlide = p.slides && p.slides[0] && p.slides[0].objectId, sid = 'welcome_' + uid_('').slice(0, 6).toLowerCase();
  bannerApi_('post', 'https://slides.googleapis.com/v1/presentations/' + pid + ':batchUpdate', { requests: [{ createSlide: { objectId: sid, slideLayoutReference: { predefinedLayout: 'BLANK' } } }].concat(oldSlide ? [{ deleteObject: { objectId: oldSlide } }] : []) });
  bannerApi_('post', 'https://slides.googleapis.com/v1/presentations/' + pid + ':batchUpdate', { requests: bannerRequests_(d, sid, setting_('LOGO_URL')) });
  const folder = govFolder_(o, 'Welcome'), file = DriveApp.getFileById(pid); file.moveTo(folder);
  const ex = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + pid + '/export?mimeType=image/png', { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (ex.getResponseCode() !== 200) throw new Error('The banner was created (' + file.getUrl() + ') but could not be exported as an image (' + ex.getResponseCode() + ').');
  const name = 'Welcome_' + String(o.subject_name).replace(/[^\w]+/g, '_') + '.png', png = ex.getBlob().setName(name);
  folder.createFile(png);
  audit_(ctx, 'WELCOME_BANNER', 'Onboarding', onbId, o.req_id, 'banner', '', name, 'Slides ' + pid);
  return { name: name, mime: 'image/png', base64: Utilities.base64Encode(png.getBytes()), slides_url: 'https://docs.google.com/presentation/d/' + pid + '/edit' };
}
