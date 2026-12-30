/**
 * Banner.gs — the "Please join us in welcoming" people-announcement banner (16:9) in the Crux style of the HR samples:
 * white left panel (logo, name, designation, intro, three key responsibilities, closing line, tri-colour rule) and a navy right panel
 * (PEOPLE ANNOUNCEMENT, a ring with the employee's initials, the effective date).
 * Drawn in the browser on a canvas (an optional photo replaces the initials) and saved as a PNG in the employee's Welcome folder.
 */

/** Editable first draft of the banner text, from the employee record and the role's KRAs in CRUX Policy (three key responsibilities). */
function bannerDraft_(ctx, onbId) {
  govReq_(ctx);
  const o = onbRow_(onbId), first = String(o.subject_name).split(' ')[0], doj = String(o.joining_date || '').slice(0, 10), past = !!doj && doj <= today_();
  const legal = shortLegal_(letterhead_()), area = str_(govPart_(o).area), F = o.gender === 'F';
  let kras = [];
  try { const role = cruxRoleFor_(o); if (role && !role.missing && cruxReady_()) kras = cruxRoleView_(cruxRoleDetail_(role.role_id)).kras; } catch (e) { console.error('banner: CRUX role', e); }
  const cut = t => { t = String(t || '').split(/(?<=\.)\s/)[0]; return t.length > 110 ? t.slice(0, 107).replace(/\s+\S*$/, '') + '…' : t.replace(/\.?$/, '.'); };
  return {
    name: o.subject_name, designation: o.designation + (area ? ' – ' + area : ''), lead: 'Please join us in welcoming',
    intro: first + ' ' + (past ? 'has joined' : 'joins') + ' ' + legal.replace('Pvt Ltd', 'Pvt. Ltd.') + ' as ' + o.designation + (area ? ', for ' + area : '') + '.',
    cards: kras.slice(0, 3).filter(x => x.title).map(x => ({ title: x.title, text: cut(x.desc || x.title) })), closing: 'Please join us in extending a warm welcome to ' + first + ' and wishing ' + (F ? 'her' : o.gender === 'M' ? 'him' : 'them') + ' every success at Crux.',
    effective: doj ? 'Effective ' + longDate_(doj) : '', initials: String(o.subject_name).split(/\s+/).filter(Boolean).map(x => x[0]).slice(0, 2).join('').toUpperCase()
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

/** Who receives the welcome announcement: To = HR (self) + the joiner's official e-mail when known; everyone else in BCC (never visible to each other). */
function bannerRecipients_(o, bccText) {
  const hr = emails_(setting_('HR_EMAIL'))[0] || 'hr@cruxindia.co.in', off = isEmail_(o.official_email) ? String(o.official_email).toLowerCase() : '';
  const to = uniq_([hr, off].filter(Boolean).map(x => x.toLowerCase()));
  const raw = String(bccText !== undefined ? bccText : (setting_('WELCOME_BCC') || props_().getProperty('WELCOME_BCC') || ''));
  const found = (raw.match(/[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []).map(x => x.toLowerCase());
  const bcc = uniq_(found).filter(x => to.indexOf(x) < 0);
  const odd = bcc.filter(x => kitEmailProblem_(x) || /\.[a-z]\.|^[a-z]+r\.e/.test(x.split('@')[0]));
  return { to: to, bcc: bcc, duplicates_removed: found.length - uniq_(found).length, check: odd, official: off };
}
function bannerRecipientsApi_(ctx, onbId) { govReq_(ctx); const o = onbRow_(onbId), r = bannerRecipients_(o); r.saved_list = setting_('WELCOME_BCC') || props_().getProperty('WELCOME_BCC') || '';
  const last = readAll_('Activity_Log').filter(l => l.action === 'WELCOME_SENT' && (l.entity_id === onbId || l.record_id === onbId)).pop(); r.last_sent = last ? (last.at || last.timestamp || last.created_at) : ''; return r; }
/** Send the welcome announcement: the banner inline (and attached) in its own e-mail, separate from the joining kit. */
/** The announcement e-mail as it will go (shared by the preview and the send). */
function bannerMail_(ctx, o, a) {
  const r = bannerRecipients_(o, a.bcc);
  if (str_(a.official_email) && isEmail_(a.official_email)) { r.to = uniq_(r.to.filter(x => x !== r.official).concat([String(a.official_email).toLowerCase()])); r.bcc = r.bcc.filter(x => r.to.indexOf(x) < 0); }
  const f = bannerDraft_(ctx, o.onb_id), subj = 'Welcome ' + o.subject_name + ' – ' + o.designation + (o.location ? ', ' + o.location : '');
  const txt = str_(a.message, 2000) || ('Dear All,\n\nPlease join us in welcoming ' + o.subject_name + ', who has joined Crux as ' + o.designation + '. ' + (f.intro || '') + '\n\nPlease extend your support and a warm welcome.');
  const sign = signaturePlain_(signer_()), hrm = emails_(setting_('HR_EMAIL'))[0] || 'hr@cruxindia.co.in';
  const html = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#1d2433">' + esc_(txt).replace(/\n/g, '<br>') + '<br><br><img src="cid:welcome" style="max-width:100%;border-radius:6px" alt="Welcome ' + esc_(o.subject_name) + '"><br><br>' + esc_(sign).replace(/\n/g, '<br>') + '</div>';
  return { r: r, subj: subj, txt: txt, sign: sign, html: html, hrm: hrm };
}
/** What the announcement will look like – nothing is sent or saved. */
function bannerPreview_(ctx, onbId, a) {
  govReq_(ctx); const o = onbRow_(onbId), m = bannerMail_(ctx, o, a || {}), rt = hrRoute_();
  return { from: hrAddr_(), route_ok: rt.ok, route_note: rt.ok ? '' : rt.note, to: m.r.to, cc: [], bcc: m.r.bcc, reply_to: m.hrm, subject: m.subj, body: m.txt + '\n\n' + m.sign, html: m.html,
    attachments: [{ ref: 'banner', label: 'Welcome banner as a file (it is also shown inside the e-mail)', name: 'Welcome_' + o.subject_name.replace(/[^\w]+/g, '_') + '.png' }], inline: ['welcome'] };
}
function bannerSend_(ctx, onbId, a) {
  govReq_(ctx);
  const o = onbRow_(onbId), m = bannerMail_(ctx, o, a), r = m.r;
  if (!a.png || !/^[A-Za-z0-9+/=]+$/.test(String(a.png).slice(0, 200))) throw new Error('No banner image – draw the banner first.');
  const fileName = 'Welcome_' + String(o.subject_name).replace(/[^\w]+/g, '_') + '_' + today_() + '.png';
  // HR's changes from the e-mail window, checked before the banner is saved or anything is sent
  const comp = mailCompose_({ to: r.to, cc: [], bcc: r.bcc, subject: m.subj, html: m.html, plain: m.txt + '\n\n' + m.sign,
    attachments: [{ ref: 'banner', name: fileName, blob: () => Utilities.newBlob(Utilities.base64Decode(a.png), 'image/png', fileName) }] }, a.compose);
  if (!comp.bcc.length && !a.allow_no_bcc) throw new Error('Add the BCC list (who should receive the announcement).');
  const saved = bannerSave_(ctx, onbId, a.png), png = DriveApp.getFileById(saved.file_id).getBlob().setName('welcome.png');
  hrSend_(comp.to, comp.subject, comp.plain, { html: comp.html, cc: comp.cc, bcc: comp.bcc, replyTo: m.hrm, inline: comp.html.indexOf('cid:welcome') >= 0 ? { welcome: png } : undefined, attachments: comp.attachments });
  if (a.bcc !== undefined && str_(a.bcc) !== String(setting_('WELCOME_BCC'))) putSetting_(ctx, 'WELCOME_BCC', str_(a.bcc, 20000), 'Welcome announcement – BCC list');
  audit_(ctx, 'WELCOME_SENT', 'Onboarding', onbId, o.req_id, 'welcome', '', comp.to.length + ' to, ' + comp.bcc.length + ' bcc', 'To: ' + comp.to.join(', ') + ' · BCC ' + comp.bcc.length + ' recipients' + (comp.changes.length ? ' · changed in the e-mail window: ' + comp.changes.join('; ') : ''));
  return { to: comp.to, bcc_count: comp.bcc.length, file: saved.name, sent_at: now_() };
}
