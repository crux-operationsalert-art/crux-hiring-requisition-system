/**
 * PeopleService.gs — current staff: the register (imported from the PAN-India staff workbook), letters on request
 * (Bonafide certificate for police verification, bank, address proof and other purposes; experience certificate) and the exit
 * process by type – resigned with notice, resigned without full notice, absconded, terminated – with a recommended
 * checklist and the documents and e-mails for each step.
 *
 * Privacy (DPDP Act, 2023; spec §8.4): only the last four Aadhaar digits are kept; PAN is not imported. The workbook is
 * converted in Drive, read once and deleted.
 */
var STAFF_ST_ = { WORKING: 'Working', ON_LEAVE: 'On leave', NOTICE: 'Serving notice', RESIGNED: 'Resigned', ABSCONDED: 'Absconded', TERMINATED: 'Terminated', LEFT: 'Left' };
var EXIT_TYPES_ = {
  RESIGN_NOTICE: 'Resigned – serving notice', RESIGN_SHORT: 'Resigned – leaving without full notice', ABSCONDED: 'Absconded (absent without leave)', TERMINATED: 'Terminated by the Company'
};
var BONAFIDE_PURPOSES_ = { POLICE: 'Police verification', BANK: 'Opening a bank account / bank requirement', ADDRESS: 'Address proof', LOAN: 'Loan / credit application', VISA: 'Visa / travel', OTHER: 'Other (type the purpose)' };

function staffStatusOf_(raw) {
  const t = String(raw || '').toLowerCase();
  if (/abscond/.test(t)) return 'ABSCONDED'; if (/terminat/.test(t)) return 'TERMINATED'; if (/resign/.test(t)) return 'RESIGNED';
  if (/leave/.test(t)) return 'ON_LEAVE'; if (/notice/.test(t)) return 'NOTICE'; if (/left|exit/.test(t)) return 'LEFT'; if (/work|active/.test(t)) return 'WORKING';
  return t ? 'LEFT' : 'WORKING';
}
function staffHr_(ctx) { if (!isStaff_(ctx)) throw new Error('The staff register is for HR and Admin.'); }
/** One person = one key. Employee codes are re-used inside a branch sheet (e.g. Mum-1066 is both Akanksha Mishra and Vicky Salvi), so the name is part of the key. */
function staffKey_(branch, code, name) { return (String(branch).trim() + ':' + String(code).trim() + ':' + String(name || '').replace(/[^A-Za-z]/g, '')).toUpperCase().replace(/\s+/g, ''); }
/** Give every register row its own key and void any letter/exit that was opened on a shared key (it may have landed on the wrong person). */
function staffRekey_(ctx) {
  const all = readAll_('Staff'), cnt = {}, oldId = all.map(s => s.staff_id); all.forEach(s => { cnt[s.staff_id] = (cnt[s.staff_id] || 0) + 1; });
  const map = {}, shared = {}; let changed = 0;
  all.forEach(s => { const nid = staffKey_(s.branch, s.emp_code, s.name); if (cnt[s.staff_id] > 1) shared[s.staff_id] = 1; else map[s.staff_id] = nid;
    if (nid !== s.staff_id) { writeRow_('Staff', s, { staff_id: nid }); changed++; } });
  let moved = 0, voided = 0, trashed = 0;
  readAll_('Staff_Cases').forEach(c => {
    if (shared[c.staff_id]) {
      const h = J_(c.history, []); h.push({ at: now_(), by: 'system', action: 'VOID', note: 'Opened on a register record whose employee code is shared by two people (' + c.staff_id + '), so it may be attached to the wrong person. Voided; its letters were not e-mailed and are moved to Drive trash. Start it again from the right person.' });
      J_(c.docs, []).forEach(d => [d.pdf, d.docx].forEach(id => { if (!id || d.emailed_to) return; try { DriveApp.getFileById(id).setTrashed(true); trashed++; } catch (e) { /* already gone */ } }));
      writeRow_('Staff_Cases', c, { status: 'VOID', closed_at: now_(), history: JSON.stringify(h) }); voided++;
      const pv = J_(c.data, {}).prev_status, ps = pv && all.find((x, i) => oldId[i] === c.staff_id && x.status === staffExitStatus_(c)); if (ps) writeRow_('Staff', ps, { status: pv, updated_at: now_(), updated_by: 'system' });
      audit_(ctx, 'STAFF_CASE_VOID', 'Staff_Cases', c.case_id, '', 'status', c.status, 'VOID', 'Shared employee code ' + c.staff_id);
    } else if (map[c.staff_id] && map[c.staff_id] !== c.staff_id) { writeRow_('Staff_Cases', c, { staff_id: map[c.staff_id] }); moved++; }
  });
  return changed + ' register keys made unique (' + Object.keys(shared).length + ' codes were shared); ' + moved + ' case(s) re-linked; ' + voided + ' case(s) on shared codes voided; ' + trashed + ' unsent letter file(s) moved to trash';
}
function isoOf_(v) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, 'Asia/Kolkata', 'yyyy-MM-dd');
  const s = String(v || '').trim(), m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/); if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

/** Import (or refresh) the register from the PAN-India staff workbook. file: {name, base64}. Fields edited in the app (e-mail, gender, address) are kept. */
function staffImport_(ctx, file) {
  staffHr_(ctx);
  if (!file || !file.base64) throw new Error('Choose the staff workbook (.xlsx).');
  const bytes = Utilities.base64Decode(file.base64), tok = ScriptApp.getOAuthToken(), boundary = 'crux' + Utilities.getUuid().replace(/-/g, '');
  const head = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify({ name: 'staff_import_tmp', mimeType: 'application/vnd.google-apps.spreadsheet' }) + '\r\n--' + boundary +
    '\r\nContent-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\r\n\r\n';
  const up = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', { method: 'post', contentType: 'multipart/related; boundary=' + boundary,
    payload: Utilities.newBlob(head).getBytes().concat(bytes).concat(Utilities.newBlob('\r\n--' + boundary + '--').getBytes()), headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true });
  if (up.getResponseCode() !== 200) throw new Error('Could not read the workbook (' + up.getResponseCode() + ').');
  const tmpId = JSON.parse(up.getContentText()).id, rows = [];
  try {
    SpreadsheetApp.openById(tmpId).getSheets().forEach(sh => {
      const v = sh.getDataRange().getValues(); if (v.length < 2) return;
      const hi = v.findIndex(r => r.some(c => /name/i.test(String(c))) && r.some(c => /designation/i.test(String(c)))); if (hi < 0) return;
      const hd = v[hi].map(c => String(c || '').trim().toLowerCase()), col = re => hd.findIndex(x => re.test(x));
      const c = { id: col(/employee id|^c$|emp.*id/), name: col(/name/), phone: col(/contact|mobile|phone/), desig: col(/designation/), sal: col(/salary/), client: col(/client/), doj: col(/date of joining|doj/),
        lwd: col(/^lwd|last working/), aad: col(/aadha/), st: col(/current status|status/), rem: col(/remarks/) };
      v.slice(hi + 1).forEach(r => {
        const code = c.id >= 0 ? String(r[c.id] || '').trim() : '', name = String(r[c.name] || '').replace(/\s+/g, ' ').trim();
        if (!code || !name || /^total|grand total/i.test(code)) return;
        const aad = String(c.aad >= 0 ? r[c.aad] : '').replace(/\D/g, '');
        rows.push({ key: staffKey_(sh.getName(), code, name), emp_code: code, name: name, branch: sh.getName().trim(), designation: String(r[c.desig] || '').trim(), client: String(c.client >= 0 ? r[c.client] : '').trim(),
          doj: isoOf_(r[c.doj]), doj_text: r[c.doj] instanceof Date ? '' : String(r[c.doj] || '').trim(), lwd: isoOf_(c.lwd >= 0 ? r[c.lwd] : ''), status_raw: String(c.st >= 0 ? r[c.st] : '').trim(),
          phone: String(c.phone >= 0 ? r[c.phone] : '').replace(/[^\d+]/g, ''), aadhaar_last4: aad.length >= 4 ? aad.slice(-4) : '', basic_salary: num_(c.sal >= 0 ? r[c.sal] : 0) || '',
          remarks: String(c.rem >= 0 ? r[c.rem] : '').trim() });
      });
    });
  } finally { try { DriveApp.getFileById(tmpId).setTrashed(true); } catch (e) { /* temp */ } }
  if (!rows.length) throw new Error('No staff rows found – the workbook needs a header row with "Name" and "Designation".');
  return withLock_(() => {
    const cur = {}; readAll_('Staff').forEach(s => { cur[s.staff_id] = s; });
    let added = 0, updated = 0;
    rows.forEach(x => {
      const st = staffStatusOf_(x.status_raw), base = { emp_code: x.emp_code, name: x.name, branch: x.branch, designation: x.designation, client: x.client, doj: x.doj, doj_text: x.doj_text, lwd: x.lwd,
        status_raw: x.status_raw, phone: x.phone, aadhaar_last4: x.aadhaar_last4, basic_salary: x.basic_salary, remarks: x.remarks, source: 'Workbook ' + str_(file.name, 80) + ' ' + today_(), updated_at: now_(), updated_by: ctx.email };
      const s = cur[x.key];
      if (s) { if (s.status_locked !== 'TRUE') base.status = st; writeRow_('Staff', s, base); updated++; }
      else if (cur[x.key] !== null) { cur[x.key] = null; append_('Staff', Object.assign({ staff_id: x.key, status: st, email: '', gender: '', address: '', status_locked: 'FALSE', created_at: now_() }, base)); added++; }
    });
    audit_(ctx, 'STAFF_IMPORT', 'Staff', 'ALL', '', 'rows', '', String(rows.length), added + ' added, ' + updated + ' updated from ' + str_(file.name, 80));
    return { added: added, updated: updated, total: rows.length };
  });
}

function staffView_(s, full) {
  const v = { staff_id: s.staff_id, emp_code: s.emp_code, name: s.name, branch: s.branch, designation: s.designation, client: s.client, doj: s.doj, doj_text: s.doj_text, lwd: s.lwd, status: s.status,
    status_label: STAFF_ST_[s.status] || s.status, phone: s.phone, email: s.email, gender: s.gender };
  if (full) Object.assign(v, { address: s.address, aadhaar_last4: s.aadhaar_last4, basic_salary: s.basic_salary, remarks: s.remarks, status_raw: s.status_raw, source: s.source, updated_at: s.updated_at });
  return v;
}
function staffList_(ctx) {
  staffHr_(ctx);
  const open = {}; readAll_('Staff_Cases').filter(c => c.status === 'OPEN').forEach(c => { (open[c.staff_id] = open[c.staff_id] || []).push({ case_id: c.case_id, kind: c.kind, subtype: c.subtype }); });
  const rows = readAll_('Staff').map(s => Object.assign(staffView_(s), { open: open[s.staff_id] || [] }));
  const count = k => rows.filter(r => r.status === k).length;
  return { rows: rows, statuses: Object.keys(STAFF_ST_).map(k => ({ key: k, label: STAFF_ST_[k], n: count(k) })).filter(x => x.n), branches: uniq_(rows.map(r => r.branch)).sort() };
}
function staffGet_(ctx, id) {
  staffHr_(ctx);
  const s = findById_('Staff', id); if (!s) throw new Error('Staff record not found.');
  const cases = readAll_('Staff_Cases').filter(c => c.staff_id === id).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).map(caseView_);
  return { staff: staffView_(s, true), cases: cases, exit_types: EXIT_TYPES_, purposes: BONAFIDE_PURPOSES_, cc: docCc_(s.email, branchCc_(s.branch)), from: hrAddr_(), route: hrRoute_() };
}
function staffSave_(ctx, id, p) {
  staffHr_(ctx);
  return withLock_(() => {
    const s = findById_('Staff', id); if (!s) throw new Error('Staff record not found.');
    const patch = {};
    if (p.email !== undefined) { const e = str_(p.email, 120).toLowerCase(); if (e && (!isEmail_(e) || kitEmailProblem_(e))) throw new Error('E-mail: ' + (kitEmailProblem_(e) || 'not valid')); patch.email = e; }
    if (p.gender !== undefined) patch.gender = /^[MF]$/.test(p.gender) ? p.gender : '';
    if (p.address !== undefined) patch.address = kitAddress_(str_(p.address, 300));
    ['designation', 'phone'].forEach(k => { if (p[k] !== undefined) patch[k] = str_(p[k], 120); });
    if (p.doj !== undefined && str_(p.doj)) { const x = isoOf_(p.doj); if (!x || x > today_()) throw new Error('Date of joining: give a valid past date.'); if (x !== s.doj) patch.doj = x; }
    if (!Object.keys(patch).length) throw new Error('Nothing to save.');
    writeRow_('Staff', s, Object.assign(patch, { updated_at: now_(), updated_by: ctx.email }));
    audit_(ctx, 'STAFF_EDITED', 'Staff', id, '', Object.keys(patch).join(','), '', '', '');
    return staffGet_(ctx, id);
  });
}

/* ---------------- cases: letters and exits ---------------- */
function caseView_(c) { const st = c.kind === 'EXIT' ? caseState_(c) : { past: false }, sg = sigEffective_(sigById_(J_(c.data, {}).signatory_id) || govHrSignatory_());
  return Object.assign({}, c, { _row: undefined, data: J_(c.data, {}), checklist: J_(c.checklist, []), docs: J_(c.docs, []), history: J_(c.history, []), past: st.past, suggest: caseSuggest_(c), types: caseDocTypes_(c),
    signatory: sg ? { id: sg.id || 'HR', name: sg.name, designation: sg.designation, has_image: !!sg.file_id } : null }); }
/** Recommended exit checklist by type (tick-only; each tick needs a note). */
/** Status of a person with an exit in progress – follows the last working day, not the checklist:
 *  resigned / terminated with the last working day still ahead → "Serving notice"; once it has passed → "Resigned" / "Terminated";
 *  absconded → "Absconded" from the start. The checklist and letters can still be completed afterwards. */
function staffExitStatus_(c) {
  const d = J_(c.data, {}), past = !!d.lwd && d.lwd <= today_();
  return { RESIGN_NOTICE: past ? 'RESIGNED' : 'NOTICE', RESIGN_SHORT: past ? 'RESIGNED' : 'NOTICE', ABSCONDED: 'ABSCONDED', TERMINATED: past ? 'TERMINATED' : 'NOTICE' }[c.subtype] || '';
}
function staffSyncExit_(ctx, c) {
  if (!c || c.kind !== 'EXIT' || c.status !== 'OPEN') return false;
  const s = findById_('Staff', c.staff_id), to = staffExitStatus_(c), d = J_(c.data, {}); if (!s || !to || s.status === to) return false;
  if (!d.prev_status) { d.prev_status = s.status || 'WORKING'; writeRow_('Staff_Cases', c, { data: JSON.stringify(d) }); }   // so a voided exit can put it back
  writeRow_('Staff', s, { status: to, lwd: d.lwd || d.absent_from || s.lwd, status_locked: 'TRUE', updated_at: now_(), updated_by: ctx ? ctx.email : 'system' });
  audit_(ctx, 'STAFF_STATUS', 'Staff', s.staff_id, '', 'status', s.status, to, (EXIT_TYPES_[c.subtype] || c.subtype) + (d.lwd ? ' · last working day ' + d.lwd : ''));
  return true;
}
/** Every open exit (daily, and once as a data fix): status follows the last working day. */
function staffSyncExits_(ctx) {
  let n = 0; withLock_(() => readAll_('Staff_Cases').filter(c => c.kind === 'EXIT' && c.status === 'OPEN').forEach(c => { if (staffSyncExit_(ctx, c)) n++; }));
  return n + ' status(es) updated';
}
function exitChecklist_(type) {
  const L = [];
  if (type === 'RESIGN_NOTICE' || type === 'RESIGN_SHORT') L.push(['RESIGNATION', 'Resignation received in writing (date recorded)'], ['ACCEPTANCE', 'Resignation acceptance letter issued with the last working day']);
  if (type === 'RESIGN_SHORT') L.push(['SHORTFALL', 'Notice shortfall decided – recovered as permitted by law, or waived with approval (record which)']);
  if (type === 'ABSCONDED') L.push(['NOTICE1', 'Absence notice sent (e-mail and post): report for duty or explain within 7 days'], ['NOTICE2', 'No reply within 7 days – final letter sent: employment treated as abandoned']);
  if (type === 'TERMINATED') L.push(['SHOWCAUSE', 'Show-cause notice issued and the reply (or no reply) on record'], ['DECISION', 'Decision recorded and approved by the authorised signatory'], ['TERM_LETTER', 'Termination letter issued']);
  L.push(['HANDOVER', 'Handover completed – pending cases, files, client contacts, passwords and credentials handed to the reporting manager'],
    ['ASSETS', 'All Company assets returned as per the Asset Issue Form (or recovery recorded)'], ['ACCESS', 'Access revoked – Company e-mail, systems, client portals, WhatsApp groups, ID card'],
    ['UNDERTAKING', type === 'ABSCONDED' ? 'Continuing obligations (confidentiality, non-solicitation) stated in the final letter' : 'Exit undertaking signed – confidentiality, return of data, 6-month non-solicitation'],
    ['FNF', 'Full and final settlement paid within two working days of the last working day (Code on Wages, 2019); statutory dues never withheld'],
    ['STATUTORY', 'PF / ESI date of exit updated; payroll and HRMS status updated']);
  if (type !== 'ABSCONDED') L.push(['RELIEVING', type === 'TERMINATED' ? 'Experience certificate issued on request (no relieving letter)' : 'Relieving letter and experience certificate issued after clearance']);
  if (type !== 'TERMINATED' && type !== 'ABSCONDED') L.push(['EXIT_INTERVIEW', 'Exit interview held (reasons recorded)']);
  return L.map(x => ({ key: x[0], label: x[1], done: false, note: '', by: '', at: '' }));
}
/** Documents available for a case, in the order they are used. */
function caseDocTypes_(c) {
  if (c.kind === 'LETTER') return [c.subtype];
  return { RESIGN_NOTICE: ['RESIGN_ACCEPT', 'EXIT_UNDERTAKING', 'RELIEVING', 'EXPERIENCE'], RESIGN_SHORT: ['RESIGN_ACCEPT', 'EXIT_UNDERTAKING', 'RELIEVING', 'EXPERIENCE'],
    ABSCONDED: ['ABSENCE_NOTICE', 'ABANDON_LETTER'], TERMINATED: ['TERMINATION', 'EXIT_UNDERTAKING', 'EXPERIENCE'] }[c.subtype] || [];
}
/** Where an exit stands: is the last working day past, and which checklist steps are done – the letters and the e-mail are worded from this. */
function caseState_(c) {
  const d = J_(c.data, {}), cl = J_(c.checklist, []), done = k => !!(cl.find(x => x.key === k) || {}).done, lwd = d.lwd || '';
  return { past: !!lwd && lwd < today_(), lwd: lwd, done: done, handover: done('HANDOVER'), assets: done('ASSETS'), undertaking: done('UNDERTAKING'), fnf: done('FNF') };
}
/** Letters to tick by default: before the last working day – acceptance + exit undertaking; after it – no acceptance (it is too late to accept),
 *  the undertaking if not yet signed, then the relieving letter and experience certificate. */
function caseSuggest_(c) {
  const st = caseState_(c), sent = t => J_(c.docs, []).some(x => x.type === t && x.emailed_to && !x.superseded), all = caseDocTypes_(c);
  if (c.kind !== 'EXIT') return all;
  let want;
  if (c.subtype === 'RESIGN_NOTICE' || c.subtype === 'RESIGN_SHORT') want = st.past ? [st.undertaking ? '' : 'EXIT_UNDERTAKING', 'RELIEVING', 'EXPERIENCE'] : ['RESIGN_ACCEPT', 'EXIT_UNDERTAKING'];
  else if (c.subtype === 'TERMINATED') want = ['TERMINATION', st.undertaking ? '' : 'EXIT_UNDERTAKING'];
  else want = all.slice(0, 1);
  return want.filter(t => t && all.indexOf(t) >= 0 && !sent(t));
}
var STAFF_DOC_LABEL_ = { BONAFIDE: 'Bonafide certificate', EXPERIENCE: 'Experience certificate', RESIGN_ACCEPT: 'Resignation acceptance letter', EXIT_UNDERTAKING: 'Exit undertaking',
  RELIEVING: 'Relieving letter', ABSENCE_NOTICE: 'Absence notice (report within 7 days)', ABANDON_LETTER: 'Final letter – employment treated as abandoned', TERMINATION: 'Termination letter' };

/** Open a case. a: { staff_id, kind: LETTER|EXIT, subtype, data } */
function caseOpen_(ctx, a) {
  staffHr_(ctx);
  return withLock_(() => {
    const s = findById_('Staff', a.staff_id); if (!s) throw new Error('Staff record not found.');
    const kind = a.kind === 'EXIT' ? 'EXIT' : 'LETTER', sub = str_(a.subtype, 40), d = caseData_(kind, sub, a.data || {}, s);
    if (kind === 'EXIT') {
      if (!EXIT_TYPES_[sub]) throw new Error('Choose the type of exit.');
      if (readAll_('Staff_Cases').some(c => c.staff_id === s.staff_id && c.kind === 'EXIT' && c.status === 'OPEN')) throw new Error('An exit is already open for ' + s.name + '.');
    } else if (['BONAFIDE', 'EXPERIENCE'].indexOf(sub) < 0) throw new Error('Choose the letter.');
    const id = 'CASE-' + uid_('').slice(0, 8);
    append_('Staff_Cases', { case_id: id, staff_id: s.staff_id, kind: kind, subtype: sub, status: 'OPEN', data: JSON.stringify(d), checklist: JSON.stringify(kind === 'EXIT' ? exitChecklist_(sub) : []), docs: '[]',
      created_by: ctx.email, created_at: now_(), closed_at: '', history: JSON.stringify([{ at: now_(), by: ctx.email, action: 'OPENED', note: kind === 'EXIT' ? EXIT_TYPES_[sub] : STAFF_DOC_LABEL_[sub] }]) });
    if (kind === 'EXIT') staffSyncExit_(ctx, findById_('Staff_Cases', id));
    audit_(ctx, 'STAFF_CASE_OPENED', 'Staff_Cases', id, '', 'type', '', kind + ':' + sub, s.name);
    return staffGet_(ctx, s.staff_id);
  });
}
/** Validate the inputs a case needs (dates, purpose, reasons). Nothing is invented: missing required inputs stop the case. */
function caseData_(kind, sub, v, s) {
  const d = {}, date = (k, label, req) => { const x = isoOf_(v[k]); if (req && !x) throw new Error(label + ' is required (date).'); if (x) d[k] = x; };
  ['email', 'gender', 'address', 'purpose', 'purpose_text', 'reason', 'showcause_ref', 'decision', 'notice_pay', 'shortfall', 'addressee'].forEach(k => { if (v[k] !== undefined && str_(v[k])) d[k] = str_(v[k], 800); });
  if (kind === 'LETTER' && sub === 'BONAFIDE') { if (!BONAFIDE_PURPOSES_[d.purpose]) throw new Error('Choose the purpose of the bonafide certificate.'); if (d.purpose === 'OTHER' && !d.purpose_text) throw new Error('Type the purpose.'); }
  if (kind === 'EXIT') {
    if (sub === 'RESIGN_NOTICE' || sub === 'RESIGN_SHORT') { date('resign_date', 'Date of resignation', true); date('lwd', 'Last working day', true); }
    if (sub === 'RESIGN_SHORT' && !/^(RECOVER|WAIVE)$/.test(d.shortfall || '')) throw new Error('Choose whether the notice shortfall is recovered or waived.');
    if (sub === 'ABSCONDED') { date('absent_from', 'Absent from (first day of absence)', true); }
    if (sub === 'TERMINATED') { date('lwd', 'Effective date of termination', true); date('showcause_date', 'Show-cause notice date', true);
      if (!d.reason) throw new Error('Give the reason for termination as recorded in the inquiry / decision.'); if (!/^(PAID|NOT_PAID)$/.test(d.notice_pay || '')) throw new Error('Choose whether notice pay is paid (or not, for proved serious misconduct).'); }
  }
  return d;
}
function caseTick_(ctx, caseId, key, done, note) {
  staffHr_(ctx);
  return withLock_(() => {
    const c = findById_('Staff_Cases', caseId); if (!c) throw new Error('Case not found.'); if (c.status !== 'OPEN') throw new Error('This case is closed.');
    const cl = J_(c.checklist, []), it = cl.find(x => x.key === key); if (!it) throw new Error('Unknown item.');
    if (done && !str_(note)) throw new Error('Add a note (date, who, reference).');
    Object.assign(it, done ? { done: true, note: str_(note, 300), by: ctx.email, at: now_() } : { done: false, note: '', by: '', at: '' });
    const h = J_(c.history, []); h.push({ at: now_(), by: ctx.email, action: done ? 'TICKED' : 'REOPENED', note: it.label + (note ? ' – ' + str_(note, 200) : '') });
    writeRow_('Staff_Cases', c, { checklist: JSON.stringify(cl), history: JSON.stringify(h) });
    return staffGet_(ctx, c.staff_id);
  });
}
/** Close: an exit closes only when every item is ticked; the register is updated (status, last working day). */
function caseClose_(ctx, caseId, note) {
  staffHr_(ctx);
  return withLock_(() => {
    const c = findById_('Staff_Cases', caseId); if (!c) throw new Error('Case not found.');
    const cl = J_(c.checklist, []), open = cl.filter(x => !x.done);
    if (c.kind === 'EXIT' && open.length) throw new Error(open.length + ' item(s) still open: ' + open.map(x => x.label.split(' – ')[0]).join('; '));
    const h = J_(c.history, []); h.push({ at: now_(), by: ctx.email, action: 'CLOSED', note: str_(note, 300) });
    writeRow_('Staff_Cases', c, { status: 'CLOSED', closed_at: now_(), history: JSON.stringify(h) });
    if (c.kind === 'EXIT') { const s = findById_('Staff', c.staff_id), d = J_(c.data, {});
      writeRow_('Staff', s, { status: { RESIGN_NOTICE: 'RESIGNED', RESIGN_SHORT: 'RESIGNED', ABSCONDED: 'ABSCONDED', TERMINATED: 'TERMINATED' }[c.subtype], lwd: d.lwd || d.absent_from || s.lwd, status_locked: 'TRUE', updated_at: now_(), updated_by: ctx.email }); }
    audit_(ctx, 'STAFF_CASE_CLOSED', 'Staff_Cases', caseId, '', 'status', 'OPEN', 'CLOSED', str_(note, 200));
    return staffGet_(ctx, c.staff_id);
  });
}

/* ---------------- letters ---------------- */
function staffLetterMarkup_(type, s, c, ref) {
  const d = J_(c.data, {}), lh = letterhead_(), legal = shortLegal_(lh), g = d.gender || s.gender, sal = g === 'F' ? 'Ms.' : g === 'M' ? 'Mr.' : '', he = g === 'F' ? 'she' : g === 'M' ? 'he' : 'they',
    his = g === 'F' ? 'her' : g === 'M' ? 'his' : 'their', him = g === 'F' ? 'her' : g === 'M' ? 'him' : 'them', He = he.charAt(0).toUpperCase() + he.slice(1), nm = (sal ? sal + ' ' : '') + s.name;
  const doj = s.doj ? longDate_(s.doj) : s.doj_text, addr = kitAddress_(d.address || s.address), st = caseState_(c), L = [];
  const head = (to) => { L.push('| Reference | ' + ref + ' |', '| Date | ' + longDate_(today_()) + ' |', ''); if (to) L.push(to, ''); };
  const toEmp = () => { const t = ['To,', '**' + gm_(nm) + '**', gm_(s.designation) + ' · Employee code ' + gm_(s.emp_code)]; if (addr) t.push(gm_(addr)); if (d.email || s.email) t.push('Email: ' + gm_(d.email || s.email)); return t.join('\n'); };
  if (type === 'BONAFIDE') {
    const purpose = d.purpose === 'OTHER' ? d.purpose_text : BONAFIDE_PURPOSES_[d.purpose];
    head(d.addressee ? 'To,\n' + gm_(d.addressee) : 'To whom it may concern');
    L.push('# Bonafide Certificate', '');
    L.push('This is to certify that **' + gm_(nm) + '**' + (addr ? ', residing at ' + gm_(addr) + ',' : '') + ' is employed with ' + legal + ' (the "Company") as **' + gm_(s.designation) + '** at our ' + gm_(s.branch) + ' office' + (doj ? ' since ' + gm_(doj) : '') + '. ' + He + ' is on the rolls of the Company and ' + his + ' employee code is ' + gm_(s.emp_code) + '.', '');
    if (d.purpose === 'POLICE') L.push('The Company provides verification and due-diligence services to banks and financial institutions, and requires police verification of the antecedents of its employees. We request the police authorities to kindly verify ' + his + ' antecedents and issue the police verification certificate. The Company will cooperate with any information required for the verification.', '');
    L.push('This certificate is issued at the request of the employee for the purpose of **' + gm_(purpose) + '** and for no other purpose. It is not a guarantee or undertaking of any kind by the Company.', '');
    L.push('[[SIGN:COMPANY]]');
  } else if (type === 'EXPERIENCE') {
    head('To whom it may concern'); L.push('# Experience Certificate', '');
    L.push('This is to certify that **' + gm_(nm) + '** (employee code ' + gm_(s.emp_code) + ') was employed with ' + legal + ' as **' + gm_(s.designation) + '** at our ' + gm_(s.branch) + ' office from ' + gm_(doj) + ' to ' + gm_(longDate_(d.lwd || s.lwd)) + '.', '');
    L.push('This certificate is issued at ' + his + ' request.', '', '[[SIGN:COMPANY]]');
  } else if (type === 'RESIGN_ACCEPT') {
    head(toEmp()); L.push('# Acceptance of Resignation', '', 'Dear ' + gm_(nm) + ',', '');
    L.push('We acknowledge receipt of your resignation dated ' + gm_(longDate_(d.resign_date)) + '. Your resignation is accepted, and your last working day with the Company ' + (st.past ? 'was' : 'will be') + ' **' + gm_(longDate_(d.lwd)) + '**.', '');
    if (c.subtype === 'RESIGN_SHORT') L.push(d.shortfall === 'WAIVE' ? 'The Company has agreed to waive the balance of your notice period.' : 'As you ' + (st.past ? 'did' : 'will') + ' not serve the full notice period, salary for the shortfall will be adjusted against amounts payable to you, as permitted by law and your terms of employment.', '');
    const thanks = [st.handover && 'completing the handover of your work', st.assets && 'returning the Company assets issued to you', st.undertaking && 'signing the exit undertaking'].filter(Boolean);
    const todo = [!st.handover && 'hand over your pending work, files, client contacts, passwords and credentials to your reporting manager;', !st.assets && 'return every Company asset issued to you, with its accessories and data, in the condition in which it was issued;', !st.undertaking && 'sign the exit undertaking that HR has given you.'].filter(Boolean);
    if (thanks.length) L.push('Thank you for ' + thanks.join(', ').replace(/, ([^,]*)$/, ' and $1') + '.', '');
    if (todo.length) L.push(st.past ? 'Please complete the following at the earliest:' : 'Before your last working day, please:', ...todo.map(x => '- ' + x), '');
    L.push((st.fnf ? 'Your full and final settlement has been paid.' : st.past ? 'Your full and final settlement is being processed and will be paid as required by the Code on Wages, 2019, after lawful adjustments; statutory dues are not withheld.' : 'Your full and final settlement will be paid within two working days of your last working day, as required by the Code on Wages, 2019.') +
      (st.handover && st.assets ? ' Your relieving letter and experience certificate will be issued to you.' : ' Your relieving letter and experience certificate will be issued after the handover and exit clearance.'), '');
    L.push('Your obligations of confidentiality, and your other obligations that continue after employment, remain in force. We thank you for your contribution and wish you well.', '', '[[SIGN:COMPANY]]');
  } else if (type === 'RELIEVING') {
    head(toEmp()); L.push('# Relieving Letter', '', 'Dear ' + gm_(nm) + ',', '');
    L.push('Further to your resignation dated ' + gm_(longDate_(d.resign_date)) + ', you ' + (st.past || !d.lwd ? 'were' : 'will be') + ' relieved from the services of ' + legal + ' with effect from the close of business on **' + gm_(longDate_(d.lwd || s.lwd)) + '**' + (st.handover && st.assets ? ', after completing the handover and exit clearance' : '') + '.', '');
    L.push('You were employed with us as ' + gm_(s.designation) + ' at our ' + gm_(s.branch) + ' office' + (doj ? ' from ' + gm_(doj) : '') + '. Your obligations of confidentiality and non-solicitation, and your exit undertaking, continue to apply.', '', 'We wish you success in the future.', '', '[[SIGN:COMPANY]]');
  } else if (type === 'EXIT_UNDERTAKING') {
    L.push('| Reference | ' + ref + ' |', '| Employee | ' + gm_(s.name) + ' (' + gm_(s.emp_code) + ') |', '| Designation | ' + gm_(s.designation) + ' |', '| Last working day | ' + gm_(longDate_(d.lwd || s.lwd)) + ' |', '');
    L.push('# Exit Undertaking', '', 'I, ' + gm_(s.name) + ', on leaving the employment of ' + legal + ' (the "Company"), confirm and undertake that:', '');
    L.push('1. **Return of property and data.** I have returned every Company asset, document, file and record, and all Company and client data, and I have kept no copy in any form, on any device or account.',
      '2. **Confidentiality.** I will keep confidential, without limit of time, all non-public information about the Company, its clients, their customers and applicants, its Business Associates and employees, and I will not use it for any purpose.',
      '3. **Non-solicitation (6 months).** For 6 months from my last working day – or for any longer period stated in my appointment letter – I will not, directly or indirectly, solicit or deal with any client of the Company with whom I dealt in my last 12 months, for services of the kind the Company provides; or solicit or induce any employee, field executive, Business Associate or vendor of the Company to leave it or reduce work with it; or use the Company\'s confidential information to compete with it.',
      '4. **Non-disparagement.** I will not represent myself as connected with the Company, and I will not make any false or disparaging statement about the Company, its management, employees or clients.',
      '5. **Personal data.** I have deleted any personal data of clients\' customers, applicants and employees that I held for work, as required by the Digital Personal Data Protection Act, 2023.',
      '6. **Remedies and jurisdiction.** I understand that the Company may seek an injunction and damages for a breach. ' + kitJur_('This undertaking is', false).replace('your employment, and you and the Company submit', 'it, and I submit'), '');
    L.push('Nothing in this undertaking prevents me from taking up any lawful employment or profession.', '', 'Signed at ________________ on ____________________', '', '[[SIGN:EMPLOYEE,COMPANY]]');
  } else if (type === 'ABSENCE_NOTICE') {
    head(toEmp()); L.push('# Notice: Unauthorised Absence', '', 'Dear ' + gm_(nm) + ',', '');
    L.push('You have been absent from duty without approved leave or intimation since **' + gm_(longDate_(d.absent_from)) + '**.', '');
    L.push('You are directed to report for duty, or to explain your absence in writing to ' + gm_(setting_('HR_EMAIL') || 'hr@cruxindia.co.in') + ', **within 7 days** of the date of this notice. If you do neither, you will be treated as having voluntarily abandoned your employment from the first day of absence, without further notice, and the Company will proceed with your exit.', '');
    L.push('Please also return every Company asset in your possession immediately. Your obligations of confidentiality continue to apply.', '', '[[SIGN:COMPANY]]');
  } else if (type === 'ABANDON_LETTER') {
    head(toEmp()); L.push('# Employment Treated as Abandoned', '', 'Dear ' + gm_(nm) + ',', '');
    L.push('By our notice dated ' + gm_(longDate_(d.notice1_date || '')) + ' you were directed to report for duty or explain your absence since ' + gm_(longDate_(d.absent_from)) + ' within 7 days. You have neither reported nor replied.', '');
    L.push('You are therefore treated as having voluntarily abandoned your employment with ' + legal + ' with effect from **' + gm_(longDate_(d.absent_from)) + '**, and your name is removed from the rolls.', '');
    L.push('You must return every Company asset, document and data in your possession within 7 days. The value of any asset not returned will be recovered as permitted by law. Amounts due to you, after lawful adjustments, will be paid on completion of exit formalities. Your obligations of confidentiality and non-solicitation continue to apply after your employment.', '', '[[SIGN:COMPANY]]');
  } else if (type === 'TERMINATION') {
    head(toEmp()); L.push('# Termination of Employment', '', 'Dear ' + gm_(nm) + ',', '');
    L.push('Reference is made to the show-cause notice dated ' + gm_(longDate_(d.showcause_date)) + (d.showcause_ref ? ' (' + gm_(d.showcause_ref) + ')' : '') + ' and to your reply, if any, and the proceedings that followed.', '');
    L.push('After considering the matter, the Company has found that ' + gm_(d.reason).replace(/\.$/, '') + '. Your employment with ' + legal + ' is accordingly terminated with effect from **' + gm_(longDate_(d.lwd)) + '**' +
      (d.notice_pay === 'PAID' ? ', and you will be paid salary in lieu of notice.' : ', without notice or salary in lieu of notice, for serious misconduct proved after inquiry.'), '');
    L.push((st.handover && st.assets ? '' : 'Please ' + [!st.handover && 'hand over your work', !st.assets && 'return every Company asset, document and data in your possession'].filter(Boolean).join(' and ') + ' immediately. ') + (st.fnf ? 'Your full and final settlement has been paid.' : 'Your full and final settlement will be paid' + (st.past ? '' : ' within two working days') + ' as required by the Code on Wages, 2019, after lawful adjustments; statutory dues are not withheld.') + ' Your obligations of confidentiality and non-solicitation continue to apply.', '', '[[SIGN:COMPANY]]');
  }
  return L.join('\n');
}
/** Make one letter of a case (PDF + Word on letterhead, saved in the person's folder). Returns the document record; nothing is e-mailed. */
function caseMakeDoc_(ctx, caseId, type) {
  const c0 = findById_('Staff_Cases', caseId); if (!c0) throw new Error('Case not found.');
  if (c0.status === 'VOID') throw new Error('This case was voided.');
  const s = findById_('Staff', c0.staff_id);
  if (caseDocTypes_(c0).indexOf(type) < 0) throw new Error('That document is not part of this case.');
  if (type === 'EXPERIENCE' && !s.doj && !s.doj_text) throw new Error('Record ' + s.name + '\'s date of joining (Details below) – the experience certificate states the period of employment.');
  const d = J_(c0.data, {});
  if (type === 'ABANDON_LETTER') { const n1 = J_(c0.docs, []).find(x => x.type === 'ABSENCE_NOTICE' && x.emailed_to); if (!n1) throw new Error('E-mail the absence notice first.');
    if ((Date.now() - new Date(n1.at).getTime()) < 7 * 864e5) throw new Error('The 7 days given in the absence notice (sent ' + d_(n1.at) + ') have not passed yet.'); d.notice1_date = String(n1.at).slice(0, 10);
    withLock_(() => writeRow_('Staff_Cases', findById_('Staff_Cases', caseId), { data: JSON.stringify(d) })); }
  const seq = J_(c0.docs, []).length + 1, ref = 'CRUX/HR/' + ({ BONAFIDE: 'BON', EXPERIENCE: 'EXP', RESIGN_ACCEPT: 'RSA', RELIEVING: 'REL', EXIT_UNDERTAKING: 'EXU', ABSENCE_NOTICE: 'ABS', ABANDON_LETTER: 'ABD', TERMINATION: 'TRM' }[type]) + '/' + today_().slice(0, 4) + '/' + String(s.emp_code).replace(/[^\w-]/g, '') + '-' + seq;
  const markup = staffLetterMarkup_(type, s, findById_('Staff_Cases', caseId), ref), sg = sigEffective_(sigById_(d.signatory_id) || govHrSignatory_()) || { name: '', designation: '' }, lh = letterhead_();
  const sigs = { COMPANY: { head: 'For ' + shortLegal_(lh), lines: [sg.name, sg.designation, longDate_(today_())].filter(Boolean), image: true }, EMPLOYEE: { lines: [s.name, s.designation, 'Date:'] } };
  const fname = (String(s.name).replace(/[^\w]+/g, '_') + '_' + STAFF_DOC_LABEL_[type].replace(/[^\w]+/g, '_') + '_' + today_()).slice(0, 120);
  const ro = { title: STAFF_DOC_LABEL_[type] + ' – ' + s.name, sigs: sigs, initials: type === 'EXIT_UNDERTAKING' ? 'EMPLOYEE' : '', sigImage: true, signFileId: sg.file_id || '' };
  const html = markupToHtml_(markup, ro), docx = markupToDocx_(markup, fname, ro), pdf = docxToPdf_(docx, fname, html);
  let base; try { base = folder_('06_HR_Documents'); } catch (e) { ensureFolders_(); base = folder_('06_HR_Documents'); }
  const folder = childFolder_(childFolder_(base, 'Staff'), String(s.name).replace(/[^\w .-]+/g, '').trim() + ' (' + String(s.emp_code).replace(/[^\w-]+/g, '') + ')');
  const rec = { type: type, label: STAFF_DOC_LABEL_[type], ref: ref, signed_by: sg.name, signed: !!sg.file_id, pdf: folder.createFile(pdf.setName(fname + '.pdf')).getId(), docx: folder.createFile(docx.setName(fname + '.docx')).getId(), at: now_(), by: ctx.email, emailed_to: '', name: fname };
  withLock_(() => { const c = findById_('Staff_Cases', caseId), docs = J_(c.docs, []), h = J_(c.history, []); docs.push(rec); h.push({ at: now_(), by: ctx.email, action: 'DOC_GENERATED', note: rec.label + ' ' + ref });
    writeRow_('Staff_Cases', c, { docs: JSON.stringify(docs), history: JSON.stringify(h) }); audit_(ctx, 'STAFF_DOC', 'Staff_Cases', caseId, '', type, '', ref, 'generated'); });
  return rec;
}
/** The e-mail that carries one or more letters of a case – one message, worded from the type of case, the letters attached,
 *  whether the last working day has passed (was / is) and the checklist (handover, assets, undertaking, settlement).
 *  prev: the earlier e-mail(s) this one replaces ({ dates, refs, reason }) – then it opens by asking the employee to ignore them. */
function caseMailBody_(c, s, recs, prev) {
  const d = J_(c.data, {}), has = t => recs.some(r => r.type === t), L = [], dt = x => longDate_(x), st = caseState_(c), exit = c.kind === 'EXIT' && /^RESIGN_/.test(c.subtype);
  L.push('Dear ' + s.name + ',', '');
  if (prev) L.push('This e-mail replaces our earlier e-mail' + (prev.dates.length > 1 ? 's' : '') + ' of ' + prev.dates.join(', ') + '. Please ignore ' + (prev.dates.length > 1 ? 'those e-mails' : 'that e-mail') + ' and the letters attached to ' + (prev.dates.length > 1 ? 'them' : 'it') + ' (' + prev.refs.join(', ') + ')' + (prev.reason ? ' – ' + prev.reason.replace(/\.$/, '') : '') + '. The correct letters are attached to this e-mail.', '');
  if (c.kind === 'LETTER') L.push('As requested, please find attached your ' + recs.map(r => r.label.toLowerCase()).join(' and ') + '.');
  else if (c.subtype === 'ABSCONDED') L.push(has('ABANDON_LETTER') ? 'You did not report for duty or reply to our notice, so your employment is treated as abandoned. The letter is attached.' : 'You have been absent from duty without approval since ' + dt(d.absent_from) + '. Please read the attached notice and report for duty or reply within 7 days.');
  else if (c.subtype === 'TERMINATED') L.push('Please find attached the letter about your employment, effective ' + dt(d.lwd) + '.');
  else if (has('RESIGN_ACCEPT')) L.push('Further to your resignation dated ' + dt(d.resign_date) + ', please find attached:');
  else if ((has('RELIEVING') || has('EXPERIENCE')) && st.handover && st.assets) L.push('Thank you for completing your exit formalities. Please find attached:');
  else L.push('Further to your resignation dated ' + dt(d.resign_date) + (st.past ? ' and your last working day on ' + dt(d.lwd) : '') + ', please find attached:');
  L.push('');
  recs.forEach((r, i) => L.push((i + 1) + '. ' + r.label + ' (' + r.ref + ')'));
  L.push('');
  if (exit || c.subtype === 'TERMINATED') {
    if (exit && d.lwd) L.push('Your last working day ' + (st.past ? 'was' : 'is') + ' ' + dt(d.lwd) + '.');
    const thanks = [st.handover && 'the handover of your work', st.assets && 'returning the Company assets'].filter(Boolean);
    if (thanks.length && !(has('RELIEVING') || has('EXPERIENCE'))) L.push('Thank you for ' + (st.handover ? 'completing ' : '') + thanks.join(' and ') + '.');
    const todo = [!st.handover && 'hand over your work, files and credentials to your reporting manager', !st.assets && 'return all Company assets issued to you'].filter(Boolean);
    if (todo.length) L.push((st.past || c.subtype === 'TERMINATED' ? 'Please ' : 'Before then, please ') + todo.join(' and ') + (st.past || c.subtype === 'TERMINATED' ? ' at the earliest' : '') + '.');
    if (has('EXIT_UNDERTAKING') && !st.undertaking) L.push('Please print, sign and return the exit undertaking to HR' + (st.past ? ' at the earliest.' : ' on or before your last working day.'));
    L.push(st.fnf ? 'Your full and final settlement has been paid.' : st.past || c.subtype === 'TERMINATED' ? 'Your full and final settlement is being processed and will be paid as required by the Code on Wages, 2019.' : 'Your full and final settlement will be paid within two working days of your last working day, after the handover and asset return.');
  }
  if (has('ABSENCE_NOTICE') || has('ABANDON_LETTER')) L.push('Please return every Company asset, document and data in your possession.');
  if (has('RELIEVING') || has('EXPERIENCE')) L.push('We wish you every success in the future.');
  L.push('', 'For any question, reply to this e-mail – it reaches HR.');
  return L.join('\n');
}
/** Make (or reuse) the chosen letters and e-mail them together in ONE message. a: { case_id, types: [...], to, email: true|false } */
function caseSend_(ctx, a) {
  staffHr_(ctx);
  const types = uniq_((a.types || (a.type ? [a.type] : [])).map(t => str_(t, 30)).filter(Boolean)); if (!types.length) throw new Error('Tick at least one document.');
  const c0 = findById_('Staff_Cases', a.case_id); if (!c0) throw new Error('Case not found.');
  const s = findById_('Staff', c0.staff_id), d = J_(c0.data, {});
  const existing = J_(c0.docs, []);
  // Who signs: HR by default; a saved signatory when HR picks one (kept on the case for the letters that follow).
  if (a.signatory !== undefined && String(a.signatory || 'HR') !== String(d.signatory_id || 'HR')) {
    const sg = sigById_(a.signatory); if (!sg) throw new Error('That signatory is no longer in the saved list – reload the page and choose who signs again.');
    withLock_(() => { const c = findById_('Staff_Cases', a.case_id), dd = J_(c.data, {}); dd.signatory_id = sg.id === 'HR' ? '' : sg.id; writeRow_('Staff_Cases', c, { data: JSON.stringify(dd) }); });
    a.fresh = true;
  }
  // A corrected e-mail replaces every earlier e-mail of this case: fresh letters, and the employee is told to ignore the earlier ones.
  const prevDocs = a.supersede ? existing.filter(x => x.emailed_to && !x.superseded) : [];
  if (a.supersede && !prevDocs.length) throw new Error('Nothing has been e-mailed yet for this case, so there is nothing to replace.');
  if (a.supersede) a.fresh = true;
  const prev = prevDocs.length ? { dates: uniq_(prevDocs.map(x => longDate_(String(x.emailed_at || x.at).slice(0, 10)))), refs: prevDocs.map(x => x.ref), reason: str_(a.reason, 300) } : null;
  // Sending after a preview: attach exactly the letters that were previewed (same refs), never new ones.
  const byRef = Array.isArray(a.refs) && a.refs.length ? a.refs.map(r => existing.find(x => x.ref === r && !x.emailed_to)) : null;
  if (byRef && byRef.some(x => !x)) throw new Error('These letters changed since the preview – open the preview again.');
  let recs = byRef || types.map(t => (a.fresh ? null : existing.slice().reverse().find(x => x.type === t && !x.emailed_to)) || caseMakeDoc_(ctx, a.case_id, t));
  let emailed = '';
  if (a.email || a.preview) {
    const fromWin = a.compose && a.email ? (mailAddrList_(a.compose.to).ok[0] || '') : '';   // sending from the e-mail window: its To is checked there
    const to = str_(a.to, 120).toLowerCase() || fromWin || d.email || s.email; if (!fromWin && (!to || !isEmail_(to) || kitEmailProblem_(to))) throw new Error('Give a valid e-mail address for ' + s.name + (to ? ' (' + (kitEmailProblem_(to) || 'not valid') + ')' : '') + '.');
    const hrm = emails_(setting_('HR_EMAIL'))[0] || 'hr@cruxindia.co.in', c = findById_('Staff_Cases', a.case_id);
    const subj = (prev ? 'Revised – please ignore the earlier e-mail – ' : '') + (c.kind === 'EXIT' ? { RESIGN_NOTICE: 'Resignation', RESIGN_SHORT: 'Resignation', ABSCONDED: 'Unauthorised absence', TERMINATED: 'Employment' }[c.subtype] + ' – ' : '') + recs.map(r => r.label).join(', ') + ' – ' + s.name;
    const body = caseMailBody_(c, s, recs, prev) + '\n\n' + signaturePlain_(signer_());
    const cc = a.cc_exact !== undefined ? emails_(str_(a.cc_exact, 2000)).filter(e => e !== to) : docCc_(to, branchCc_(s.branch).concat(emails_(str_(a.cc, 1000))));
    const html = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#1d2433">' + esc_(body).replace(/\n/g, '<br>') + '</div>';
    if (a.preview) { const rt = hrRoute_(); return { preview: { from: hrAddr_(), route_ok: rt.ok, route_note: rt.ok ? '' : rt.note, to: [to], cc: cc, bcc: [], reply_to: hrm, subject: subj.slice(0, 240), body: body, html: html,
      attachments: recs.map(r => ({ ref: r.ref, label: r.label, name: r.name + '.pdf', pdf: r.pdf, signed_by: r.signed_by || '', signed: !!r.signed })), min_attach: 1, supersedes: prev ? prev.refs : [] } }; }
    // HR's changes from the e-mail window (checked before anything is sent); unticked letters are not sent and stay unsent on the case
    const comp = mailCompose_({ to: [to], cc: cc, bcc: [], subject: subj.slice(0, 240), html: html, plain: body, attachments: recs.map(r => ({ ref: r.ref, name: r.name + '.pdf', blob: () => DriveApp.getFileById(r.pdf).getBlob().setName(r.name + '.pdf') })) },
      a.compose, { minAttach: 1, attachLabel: 'Tick at least one letter – this e-mail sends the letters.' });
    hrSend_(comp.to, comp.subject, comp.plain, { html: comp.html, cc: comp.cc, bcc: comp.bcc, replyTo: hrm, attachments: comp.attachments });
    recs = recs.filter(r => comp.kept.indexOf(r.ref) >= 0);
    emailed = comp.to.join(', ');
    if (comp.changes.length) a._edits = comp.changes.join('; ');
  }
  return withLock_(() => {
    const c = findById_('Staff_Cases', a.case_id), docs = J_(c.docs, []), h = J_(c.history, []), patch = {};
    if (emailed) {
      recs.forEach(r => { const x = docs.find(z => z.ref === r.ref); if (x) Object.assign(x, { emailed_to: emailed, emailed_at: now_() }); });
      if (prev) { docs.forEach(x => { if (prev.refs.indexOf(x.ref) >= 0) Object.assign(x, { superseded: true, superseded_by: recs.map(r => r.ref).join(', '), superseded_at: now_() }); });
        h.push({ at: now_(), by: ctx.email, action: 'DOC_SUPERSEDED', note: 'Employee asked to ignore ' + prev.refs.join(', ') + (prev.reason ? ' – ' + prev.reason : '') }); }
      h.push({ at: now_(), by: ctx.email, action: 'DOC_EMAILED', note: recs.map(r => r.label + ' ' + r.ref).join(', ') + ' → ' + emailed + ' (one e-mail, from ' + hrAddr_() + ')' });
      const cl = J_(c.checklist, []); let ticked = false;
      recs.forEach(r => { const auto = { RESIGN_ACCEPT: 'ACCEPTANCE', ABSENCE_NOTICE: 'NOTICE1', ABANDON_LETTER: 'NOTICE2', TERMINATION: 'TERM_LETTER', RELIEVING: 'RELIEVING' }[r.type], it = auto && cl.find(x => x.key === auto);
        if (it && !it.done && (r.type !== 'RELIEVING' || recs.some(z => z.type === 'EXPERIENCE') || !caseDocTypes_(c).includes('EXPERIENCE'))) { Object.assign(it, { done: true, note: r.label + ' ' + r.ref + ' e-mailed to ' + emailed, by: ctx.email, at: now_() }); ticked = true; } });
      const acc = cl.find(x => x.key === 'ACCEPTANCE'), st = caseState_(c);
      if (acc && !acc.done && st.past && recs.some(r => r.type === 'RELIEVING')) { Object.assign(acc, { done: true, note: 'Not issued separately – the last working day (' + longDate_(st.lwd) + ') had passed; relieving letter ' + recs.find(r => r.type === 'RELIEVING').ref + ' e-mailed to ' + emailed, by: ctx.email, at: now_() }); ticked = true; }
      if (ticked) patch.checklist = JSON.stringify(cl);
      if (c.kind === 'LETTER') Object.assign(patch, { status: 'CLOSED', closed_at: now_() });
      audit_(ctx, 'STAFF_DOC_EMAILED', 'Staff_Cases', c.case_id, '', 'docs', '', recs.map(r => r.ref).join(', '), 'one e-mail to ' + emailed + (a._edits ? ' · changed in the e-mail window: ' + a._edits : ''));
    } else if (c.kind === 'LETTER') Object.assign(patch, { status: 'CLOSED', closed_at: now_() });
    writeRow_('Staff_Cases', c, Object.assign(patch, { docs: JSON.stringify(docs), history: JSON.stringify(h) }));
    return Object.assign(staffGet_(ctx, c.staff_id), { last: { refs: recs.map(r => r.ref), pdf: recs[0].pdf, pdfs: recs.map(r => ({ ref: r.ref, pdf: r.pdf, label: r.label })), emailed_to: emailed } });
  });
}
/** Kept for one letter at a time (same as caseSend_ with one type). */
function caseDoc_(ctx, a) { const r = caseSend_(ctx, { case_id: a.case_id, types: [a.type], to: a.to, email: !!a.email, fresh: true }); r.last.ref = r.last.refs[0]; return r; }
function staffFile_(ctx, a) {
  staffHr_(ctx);
  const c = findById_('Staff_Cases', a.case_id); if (!c) throw new Error('Case not found.');
  const d = J_(c.docs, []).find(x => x.pdf === a.file_id || x.docx === a.file_id); if (!d) throw new Error('File not found.');
  const b = DriveApp.getFileById(a.file_id).getBlob();
  return { name: b.getName(), mime: b.getContentType(), base64: Utilities.base64Encode(b.getBytes()) };
}
