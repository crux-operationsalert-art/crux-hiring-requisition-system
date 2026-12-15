/**
 * Banner.gs — the "Please join us in welcoming" people-announcement banner (16:9) in the Crux style of the HR samples:
 * white left panel (logo, name, designation, intro, three key responsibilities, closing line, tri-colour rule) and a navy right panel
 * (PEOPLE ANNOUNCEMENT, a ring with the employee's initials, the effective date).
 * Drawn in the browser on a canvas (an optional photo replaces the initials) and saved as a PNG in the employee's Welcome folder.
 */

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
/** Save the banner PNG drawn in the browser (no Slides API, no extra permission) in the employee's Welcome folder. */
function bannerSave_(ctx, onbId, png) {
  govReq_(ctx);
  if (!png || !/^[A-Za-z0-9+/=]+$/.test(png.slice(0, 200))) throw new Error('No image to save.');
  const o = onbRow_(onbId), bytes = Utilities.base64Decode(png);
  if (bytes.length > 8 * 1024 * 1024) throw new Error('Image too large.');
  const name = 'Welcome_' + String(o.subject_name).replace(/[^\w]+/g, '_') + '_' + today_() + '.png', folder = govFolder_(o, 'Welcome');
  const f = folder.createFile(Utilities.newBlob(bytes, 'image/png', name));
  audit_(ctx, 'WELCOME_BANNER', 'Onboarding', onbId, o.req_id, 'banner', '', name, 'Saved from the app');
  return { name: name, file_id: f.getId() };
}
