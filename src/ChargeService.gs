/**
 * ChargeService.gs — Business Associate hiring-charge control (pause / resume with an effective-from date), Accounts
 * MIS and invoice-ready statements (v2.0).
 *
 * Rules (spec C.2):
 *  - the charge state on a date = the last non-cancelled control entry with WEF ≤ that date (default ACTIVE);
 *  - a new entry must be dated after every existing entry and must change the state (no overlapping or contradictory
 *    periods); effective entries are never deleted; only the latest, still-future entry can be cancelled;
 *  - a back-dated WEF needs an explicit retro authorisation;
 *  - receivables not yet invoiced or adjusted are re-evaluated on every change; invoiced/adjusted ones are never touched
 *    (the MIS flags them for the approved adjustment process).
 * Only HIRING_FEE receivables (BA hiring assistance) are "hiring charges"; salary recovery is not affected (SOW A2).
 */
const CC_STATES = ['ACTIVE', 'PAUSED'];

function ccRows_() { return readAll_('Charge_Control').filter(c => c.status !== 'CANCELLED').sort((a, b) => String(a.wef).localeCompare(b.wef) || String(a.created_at).localeCompare(b.created_at)); }
function dayBefore_(d) { return Utilities.formatDate(new Date(new Date(d + 'T12:00:00+05:30').getTime() - 86400000), 'Asia/Kolkata', 'yyyy-MM-dd'); }
/** Charge state on a date (yyyy-MM-dd). */
function chargeStateOn_(date) {
  const d = String(date || today_()).slice(0, 10);
  const e = ccRows_().filter(c => String(c.wef).slice(0, 10) <= d).pop();
  return { state: e ? e.state : 'ACTIVE', entry: e || null };
}
/** Effective periods as [{state, from, to}] (to = '' for open-ended). */
function chargePeriods_() {
  const rows = ccRows_(), out = [];
  rows.forEach((c, i) => out.push({ state: c.state, from: String(c.wef).slice(0, 10), to: rows[i + 1] ? dayBefore_(String(rows[i + 1].wef).slice(0, 10)) : '', cc_id: c.cc_id }));
  return out;
}
function periodText_(date) {
  if (!date) return '';
  const p = chargePeriods_().filter(x => x.from <= date && (!x.to || x.to >= date)).pop();
  if (!p) { const first = ccRows_()[0]; return first ? 'Active (before the first pause, ' + fmtDateDoc_(String(first.wef).slice(0, 10)) + ')' : 'Active (charges never paused)'; }
  return (p.state === 'PAUSED' ? 'Paused' : 'Active') + ' ' + fmtDateDoc_(p.from) + ' → ' + (p.to ? fmtDateDoc_(p.to) : 'open');
}
function ccView_(ctx) {
  requireRole_(ctx, ['ADMIN', 'FINANCE', 'HR']);
  const today = today_(), now = chargeStateOn_(today);
  const all = readAll_('Charge_Control').sort((a, b) => String(b.created_at).localeCompare(a.created_at)).map(c => {
    const o = {}; SCHEMA.Charge_Control.forEach(k => o[k] = c[k]);
    o.effective = c.status !== 'CANCELLED' && String(c.wef).slice(0, 10) <= today; o.scheduled = c.status !== 'CANCELLED' && String(c.wef).slice(0, 10) > today; return o; });
  const rows = ccRows_(), last = rows[rows.length - 1];
  return { today: today, state: now.state, since: now.entry ? now.entry.wef : '', since_reason: now.entry ? now.entry.reason : '', scheduled: all.filter(c => c.scheduled),
    history: all, periods: chargePeriods_(), can_edit: has_(ctx, 'ADMIN'), last_wef: last ? String(last.wef).slice(0, 10) : '', next_state: (last ? last.state : 'ACTIVE') === 'ACTIVE' ? 'PAUSED' : 'ACTIVE' };
}
function ccSave_(ctx, a) {
  requireRole_(ctx, ['ADMIN']);
  const state = String(a.state || '').toUpperCase(), wef = str_(a.wef, 10), reason = str_(a.reason, 1000), auth = str_(a.authorised_by, 200);
  if (CC_STATES.indexOf(state) < 0) throw new Error('Choose Pause or Resume.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(wef)) throw new Error('Choose the effective-from (WEF) date.');
  if (reason.length < 10) throw new Error('Give the reason for the change (at least 10 characters).');
  if (!auth) throw new Error('Enter who approved this change (name / email or approval reference).');
  const res = withLock_(() => {
    const rows = ccRows_(), last = rows[rows.length - 1];
    if (last && wef <= String(last.wef).slice(0, 10)) throw new Error('The WEF date must be after the last change (' + fmtDateDoc_(String(last.wef).slice(0, 10)) + ', ' + last.state.toLowerCase() + '). To change a scheduled entry, cancel it first.');
    const before = last ? last.state : 'ACTIVE';
    if (before === state) throw new Error('Hiring charges are already ' + (state === 'PAUSED' ? 'paused' : 'active') + ' from ' + (last ? fmtDateDoc_(String(last.wef).slice(0, 10)) : 'the start') + '.');
    if (wef < today_() && !a.retro_authorised) throw new Error('This WEF date is in the past. Tick "Back-dating authorised" and include the authorisation in the reason, or choose today or a later date.');
    const row = { cc_id: 'CC-' + uid_('').slice(0, 8), state: state, wef: wef, reason: reason, authorised_by: auth, retro_authorised: wef < today_() ? 'TRUE' : 'FALSE',
      status: 'ACTIVE', created_by: ctx.email, created_at: now_() };
    append_('Charge_Control', row);
    audit_(ctx, 'CHARGE_' + (state === 'PAUSED' ? 'PAUSE' : 'RESUME'), 'Charge_Control', row.cc_id, '', 'state WEF ' + wef, before, state, 'Approved by ' + auth + '. ' + reason + (row.retro_authorised === 'TRUE' ? ' [BACK-DATED]' : ''));
    const changed = chargeReconcile_(ctx);
    return { row: row, changed: changed };
  });
  notify_('CHARGE_CHANGE', { req_id: '' }, { to: [setting_('FINANCE_EMAILS'), setting_('HR_EMAIL'), setting_('ADMIN_EMAILS')].join(','), internal: true,
    chargeState: state === 'PAUSED' ? 'PAUSED' : 'RESUMED', wef: fmtDateDoc_(wef), comments: reason + ' (approved by ' + auth + ')' + (res.changed ? '. ' + res.changed + ' receivable(s) re-classified.' : ''), undLink: appUrl_() + '?page=charges', cta: 'Open charge control' });
  return ccView_(ctx);
}
function ccCancel_(ctx, id, reason) {
  requireRole_(ctx, ['ADMIN']);
  reason = str_(reason, 500); if (!reason) throw new Error('Give a reason.');
  withLock_(() => {
    const c = findById_('Charge_Control', id); if (!c || c.status === 'CANCELLED') throw new Error('Entry not found.');
    if (String(c.wef).slice(0, 10) <= today_()) throw new Error('This entry is already in effect and cannot be cancelled. Add a new pause/resume entry instead.');
    const rows = ccRows_(); if (rows[rows.length - 1].cc_id !== id) throw new Error('Cancel the later scheduled entry first.');
    writeRow_('Charge_Control', c, { status: 'CANCELLED', cancelled_by: ctx.email, cancelled_at: now_(), cancel_reason: reason });
    audit_(ctx, 'CHARGE_CANCELLED', 'Charge_Control', id, '', 'status', 'ACTIVE', 'CANCELLED', c.state + ' WEF ' + c.wef + ': ' + reason);
    chargeReconcile_(ctx);
  });
  return ccView_(ctx);
}
/** Re-classify open hiring-fee receivables (not invoiced, not adjusted) by the state on their charge date. */
function chargeReconcile_(ctx) {
  let n = 0;
  readAll_('BA_Receivables').filter(x => x.type === 'HIRING_FEE' && ['DUE', 'EXCLUDED_PAUSED'].indexOf(x.status) >= 0 && !num_(x.adjusted_total) && !x.invoice_id && x.due_from).forEach(x => {
    const st = chargeStateOn_(String(x.due_from).slice(0, 10)).state, want = st === 'PAUSED' ? 'EXCLUDED_PAUSED' : 'DUE';
    if (x.status === want) return;
    writeRow_('BA_Receivables', x, { status: want, charge_status: want === 'DUE' ? 'CHARGEABLE' : 'EXCLUDED_PAUSE', updated_at: now_(),
      notes: x.notes + ' | ' + (want === 'DUE' ? 'Chargeable again: charges active on ' : 'Not charged: hiring charges paused on ') + fmtDateDoc_(String(x.due_from).slice(0, 10)) });
    audit_(ctx, 'RECEIVABLE_CHARGE_STATUS', 'BA_Receivables', x.rec_id, x.req_id, 'status', x.status, want, periodText_(String(x.due_from).slice(0, 10)));
    n++;
  });
  return n;
}

/* ======================= MIS ======================= */
const MIS_CLASS = { ELIGIBLE: 'Eligible for billing', EXCLUDED_PAUSE: 'Excluded – charges paused', INVOICED: 'Already invoiced', PENDING_VERIFICATION: 'Pending Accounts verification',
  VERIFIED: 'Verified – invoice to be issued', ADJUSTED: 'Recovered via BA claim adjustment', NOT_YET_DUE: 'Not yet due (position not filled)', CANCELLED: 'Cancelled', WAIVED: 'Waived', RECOVERY: 'Salary recovery (not a hiring charge)' };
function misRows_(f) {
  f = f || {};
  const reqs = {}; readAll_('Requests').forEach(r => reqs[r.req_id] = r);
  const invs = {}; readAll_('Invoice_Drafts').forEach(i => invs[i.inv_id] = i);
  const q = String(f.ba || '').toLowerCase();
  return readAll_('BA_Receivables').filter(x => f.type === 'ALL' || x.type === 'HIRING_FEE').map(x => {
    const r = reqs[x.req_id] || {}, inv = x.invoice_id ? invs[x.invoice_id] : null, date = String(x.due_from || '').slice(0, 10);
    let cls;
    if (x.type !== 'HIRING_FEE') cls = 'RECOVERY';
    else if (x.status === 'COMMITTED') cls = 'NOT_YET_DUE';
    else if (x.status === 'CANCELLED') cls = 'CANCELLED';
    else if (x.status === 'WAIVED') cls = 'WAIVED';
    else if (x.status === 'EXCLUDED_PAUSED') cls = 'EXCLUDED_PAUSE';
    else if (inv && inv.status === 'ISSUED') cls = 'INVOICED';
    else if (inv && inv.status === 'VERIFIED') cls = 'VERIFIED';
    else if (inv && inv.status === 'DRAFT') cls = 'PENDING_VERIFICATION';
    else if (num_(x.adjusted_total) > 0) cls = 'ADJUSTED';
    else cls = 'ELIGIBLE';
    const paused = date && chargeStateOn_(date).state === 'PAUSED';
    const remarks = [];
    if (paused && ['INVOICED', 'VERIFIED', 'PENDING_VERIFICATION', 'ADJUSTED'].indexOf(cls) >= 0) remarks.push('Charge date falls in a paused period – raise an approved adjustment / credit note');
    if (num_(x.adjusted_total) > 0 && cls !== 'ADJUSTED') remarks.push('Partly adjusted ₹' + fmtMoneyDoc_(x.adjusted_total));
    const chargeable = ['ELIGIBLE', 'PENDING_VERIFICATION', 'VERIFIED', 'INVOICED', 'ADJUSTED'].indexOf(cls) >= 0;
    return { rec_id: x.rec_id, req_id: x.req_id, ba_firm: x.ba_firm, ba_code: x.ba_code, ba_email: x.ba_email, location: r.location || '', designation: r.designation || '',
      candidate: r.candidate_name || '', placement_date: date, rate: num_(x.unit_amount), positions: num_(x.positions), tax_pct: num_(x.tax_pct),
      charge_amount: chargeable ? num_(x.amount) : 0, tax_amount: chargeable ? num_(x.tax_amount) : 0, total: chargeable ? num_(x.total) : 0, listed_total: num_(x.total),
      class: cls, class_label: MIS_CLASS[cls], period: date ? periodText_(date) : '', invoice_id: x.invoice_id || '', invoice_period: inv ? fmtDateDoc_(inv.period_from) + ' – ' + fmtDateDoc_(inv.period_to) : '',
      invoice_ref: inv ? (inv.invoice_ref || inv.inv_id + ' (draft)') : '', status: x.status, remarks: remarks.concat(x.type === 'HIRING_FEE' ? [] : [x.frequency]).join('; '), notes: x.notes };
  }).filter(m => (!f.from || (m.placement_date && m.placement_date >= f.from)) && (!f.to || (m.placement_date && m.placement_date <= f.to)) &&
    (!q || [m.ba_firm, m.ba_code, m.ba_email].join(' ').toLowerCase().indexOf(q) >= 0) && (!f.location || m.location === f.location) && (!f.class || m.class === f.class))
    .sort((a, b) => String(a.ba_firm).localeCompare(b.ba_firm) || String(a.placement_date).localeCompare(b.placement_date));
}
function misGroup_(rows, keyFn) {
  const g = {};
  rows.forEach(r => { const k = keyFn(r) || '—'; const x = g[k] = g[k] || { key: k, records: 0, eligible: 0, excluded: 0, invoiced: 0, pending: 0, adjusted: 0, chargeable_total: 0 };
    x.records++; if (r.class === 'ELIGIBLE') x.eligible += r.total; if (r.class === 'EXCLUDED_PAUSE') x.excluded += r.listed_total; if (r.class === 'INVOICED') x.invoiced += r.total;
    if (r.class === 'PENDING_VERIFICATION' || r.class === 'VERIFIED') x.pending += r.total; if (r.class === 'ADJUSTED') x.adjusted += r.total; x.chargeable_total += r.total; });
  return Object.keys(g).sort().map(k => g[k]);
}
function chargeMis_(ctx, f) {
  requireRole_(ctx, ['FINANCE', 'ADMIN', 'HR']);
  const rows = misRows_(f), sum = c => rows.filter(r => r.class === c).reduce((a, r) => a + r.total, 0);
  return { rows: rows, totals: { eligible: sum('ELIGIBLE'), excluded: rows.filter(r => r.class === 'EXCLUDED_PAUSE').reduce((a, r) => a + r.listed_total, 0), invoiced: sum('INVOICED'),
      pending: sum('PENDING_VERIFICATION') + sum('VERIFIED'), adjusted: sum('ADJUSTED'), not_yet_due: rows.filter(r => r.class === 'NOT_YET_DUE').reduce((a, r) => a + r.listed_total, 0) },
    by_ba: misGroup_(rows, r => r.ba_firm + (r.ba_code ? ' (' + r.ba_code + ')' : '')), by_location: misGroup_(rows, r => r.location), by_period: misGroup_(rows, r => String(r.placement_date).slice(0, 7)),
    classes: MIS_CLASS, state_today: chargeStateOn_(today_()).state, can_invoice: has_(ctx, 'FINANCE') || has_(ctx, 'ADMIN') };
}
const MIS_COLS_ = [['ba_firm', 'Business Associate'], ['ba_code', 'BA code'], ['location', 'Branch / location'], ['req_id', 'Requisition'], ['candidate', 'Candidate / employee'],
  ['designation', 'Position'], ['placement_date', 'Hiring / placement date'], ['rate', 'Applicable rate (₹)'], ['positions', 'Positions'], ['tax_pct', 'Tax %'], ['class_label', 'Chargeable status'],
  ['charge_amount', 'Charge amount (₹)'], ['tax_amount', 'Tax (₹)'], ['total', 'Total (₹)'], ['period', 'Pause / resume period'], ['invoice_period', 'Invoice period'], ['invoice_ref', 'Invoice / draft ref'], ['remarks', 'Remarks'], ['rec_id', 'Receivable']];
/** Excel export (MIS + by BA + by location + by period) via a temporary Google Sheet. */
function chargeExportXlsx_(ctx, f) {
  requireRole_(ctx, ['FINANCE', 'ADMIN', 'HR']);
  const m = chargeMis_(ctx, f), ss = SpreadsheetApp.create('Accounts_MIS_' + today_());
  try {
    const put = (name, head, rows) => { const sh = ss.insertSheet(name); const data = [head].concat(rows.length ? rows : [head.map(() => '')]); sh.getRange(1, 1, data.length, head.length).setValues(data); sh.setFrozenRows(1); };
    put('MIS', MIS_COLS_.map(c => c[1]), m.rows.map(r => MIS_COLS_.map(c => r[c[0]] === undefined ? '' : r[c[0]])));
    const gh = ['Group', 'Records', 'Eligible (₹)', 'Excluded – paused (₹)', 'Invoiced (₹)', 'Pending verification (₹)', 'Adjusted in claim (₹)', 'Chargeable total (₹)'];
    const gr = list => list.map(x => [x.key, x.records, x.eligible, x.excluded, x.invoiced, x.pending, x.adjusted, x.chargeable_total]);
    put('By BA', gh, gr(m.by_ba)); put('By location', gh, gr(m.by_location)); put('By period', gh, gr(m.by_period));
    const s1 = ss.getSheetByName('Sheet1'); if (s1) ss.deleteSheet(s1);
    SpreadsheetApp.flush();
    const r = UrlFetchApp.fetch('https://docs.google.com/spreadsheets/d/' + ss.getId() + '/export?format=xlsx', { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('Excel export failed (' + r.getResponseCode() + '). Use the CSV export instead.');
    audit_(ctx, 'MIS_EXPORT', 'BA_Receivables', '', '', 'rows', '', m.rows.length, 'xlsx');
    return { name: 'Accounts_MIS_' + today_() + '.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', base64: Utilities.base64Encode(r.getBlob().getBytes()) };
  } finally { try { DriveApp.getFileById(ss.getId()).setTrashed(true); } catch (e) { /* temp */ } }
}

/* ======================= invoice-ready statements ======================= */
function invView_(i) { const o = {}; SCHEMA.Invoice_Drafts.forEach(k => o[k] = i[k]); o.lines = J_(i.lines, []); o.rec_ids = J_(i.rec_ids, []); return o; }
function invList_(ctx, f) {
  requireRole_(ctx, ['FINANCE', 'ADMIN', 'HR']);
  f = f || {};
  return readAll_('Invoice_Drafts').filter(i => !f.status || i.status === f.status).map(invView_).sort((a, b) => String(b.created_at).localeCompare(a.created_at));
}
function invCreate_(ctx, a) {
  requireRole_(ctx, ['FINANCE', 'ADMIN']);
  const from = str_(a.period_from, 10), to = str_(a.period_to, 10), key = String(a.ba || '').trim().toLowerCase();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) throw new Error('Choose a valid invoice period.');
  if (!key) throw new Error('Choose the Business Associate.');
  const inv = withLock_(() => {
    const rows = misRows_({ from: from, to: to }).filter(m => m.class === 'ELIGIBLE' && [m.ba_code, m.ba_email].map(x => String(x || '').toLowerCase()).indexOf(key) >= 0);
    if (!rows.length) throw new Error('No eligible (unbilled, chargeable) records for this BA in this period.');
    const recs = rows.map(m => findById_('BA_Receivables', m.rec_id));
    if (recs.some(x => x.invoice_id)) throw new Error('Some records were just added to another draft. Refresh and try again.');
    const lines = rows.map(m => ({ rec_id: m.rec_id, req_id: m.req_id, candidate: m.candidate, position: m.designation, location: m.location, date: m.placement_date, rate: m.rate, positions: m.positions, amount: m.charge_amount, tax_pct: m.tax_pct, tax_amount: m.tax_amount, total: m.total }));
    const row = { inv_id: 'INVD-' + uid_('').slice(0, 8), ba_code: rows[0].ba_code, ba_firm: rows[0].ba_firm, ba_email: rows[0].ba_email, period_from: from, period_to: to,
      rec_ids: JSON.stringify(rows.map(m => m.rec_id)), lines: JSON.stringify(lines), amount: lines.reduce((s, l) => s + l.amount, 0), tax_amount: lines.reduce((s, l) => s + l.tax_amount, 0),
      total: lines.reduce((s, l) => s + l.total, 0), status: 'DRAFT', created_by: ctx.email, created_at: now_(), remarks: str_(a.remarks, 500) };
    append_('Invoice_Drafts', row);
    recs.forEach(x => writeRow_('BA_Receivables', x, { invoice_id: row.inv_id, charge_status: 'IN_INVOICE_DRAFT', updated_at: now_() }));
    audit_(ctx, 'INVOICE_DRAFT_CREATED', 'Invoice_Drafts', row.inv_id, '', 'total', '', row.total, row.ba_firm + ' ' + from + '…' + to + ' (' + lines.length + ' records)');
    return row;
  });
  invRender_(inv.inv_id);
  return invView_(findById_('Invoice_Drafts', inv.inv_id));
}
function invVerify_(ctx, id, note) {
  requireRole_(ctx, ['FINANCE', 'ADMIN']);
  withLock_(() => {
    const i = findById_('Invoice_Drafts', id); if (!i) throw new Error('Draft not found.');
    if (i.status !== 'DRAFT') throw new Error('Only drafts can be verified.');
    if (i.created_by === ctx.email) throw new Error('Another Finance / Admin user must verify a draft you prepared.');
    writeRow_('Invoice_Drafts', i, { status: 'VERIFIED', verified_by: ctx.email, verified_at: now_(), remarks: [i.remarks, str_(note, 300)].filter(Boolean).join(' | ') });
    audit_(ctx, 'INVOICE_DRAFT_VERIFIED', 'Invoice_Drafts', id, '', 'status', 'DRAFT', 'VERIFIED', str_(note, 300));
  });
  invRender_(id);
  return invView_(findById_('Invoice_Drafts', id));
}
function invIssue_(ctx, id, a) {
  requireRole_(ctx, ['FINANCE', 'ADMIN']);
  const ref = str_(a.invoice_ref, 60), date = str_(a.invoice_date, 10);
  if (!ref) throw new Error('Enter the invoice number from the accounting system.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Enter the invoice date.');
  withLock_(() => {
    const i = findById_('Invoice_Drafts', id); if (!i) throw new Error('Draft not found.');
    if (i.status !== 'VERIFIED') throw new Error('Verify the draft before recording the invoice.');
    if (readAll_('Invoice_Drafts').some(x => x.inv_id !== id && x.status !== 'VOID' && String(x.invoice_ref).toLowerCase() === ref.toLowerCase())) throw new Error('Invoice number ' + ref + ' is already used.');
    writeRow_('Invoice_Drafts', i, { status: 'ISSUED', invoice_ref: ref, invoice_date: date, issued_by: ctx.email, issued_at: now_() });
    J_(i.rec_ids, []).forEach(rid => { const x = findById_('BA_Receivables', rid); if (x) writeRow_('BA_Receivables', x, { status: 'INVOICED', charge_status: 'INVOICED', updated_at: now_(), notes: x.notes + ' | Invoiced ' + ref + ' dt ' + date }); });
    audit_(ctx, 'INVOICE_ISSUED', 'Invoice_Drafts', id, '', 'invoice_ref', '', ref, date);
  });
  invRender_(id);
  return invView_(findById_('Invoice_Drafts', id));
}
function invVoid_(ctx, id, reason) {
  requireRole_(ctx, ['FINANCE', 'ADMIN']);
  reason = str_(reason, 500); if (!reason) throw new Error('Give a reason.');
  withLock_(() => {
    const i = findById_('Invoice_Drafts', id); if (!i) throw new Error('Draft not found.');
    if (i.status === 'ISSUED') throw new Error('An issued invoice cannot be voided here. Raise a credit note / adjustment in the accounting system as per the approved process, then record it in the remarks.');
    if (i.status === 'VOID') throw new Error('Already void.');
    writeRow_('Invoice_Drafts', i, { status: 'VOID', void_reason: reason });
    J_(i.rec_ids, []).forEach(rid => { const x = findById_('BA_Receivables', rid); if (x && x.invoice_id === id) writeRow_('BA_Receivables', x, { invoice_id: '', charge_status: 'CHARGEABLE', updated_at: now_() }); });
    audit_(ctx, 'INVOICE_DRAFT_VOID', 'Invoice_Drafts', id, '', 'status', i.status, 'VOID', reason);
    chargeReconcile_(ctx);
  });
  return invView_(findById_('Invoice_Drafts', id));
}
function invRemark_(ctx, id, text) {
  requireRole_(ctx, ['FINANCE', 'ADMIN']);
  text = str_(text, 500); if (!text) throw new Error('Enter the remark.');
  withLock_(() => { const i = findById_('Invoice_Drafts', id); if (!i) throw new Error('Draft not found.'); writeRow_('Invoice_Drafts', i, { remarks: [i.remarks, today_() + ' ' + ctx.email + ': ' + text].filter(Boolean).join(' | ') }); audit_(ctx, 'INVOICE_REMARK', 'Invoice_Drafts', id, '', 'remarks', '', text); });
  return invView_(findById_('Invoice_Drafts', id));
}
function invMarkup_(i) {
  const u = readAll_('Users').find(x => String(x.email).toLowerCase() === String(i.ba_email).toLowerCase()) || {}, lh = letterhead_(), L = J_(i.lines, []);
  const status = { DRAFT: 'DRAFT – pending Accounts verification', VERIFIED: 'VERIFIED – invoice to be raised', ISSUED: 'Invoice raised: ' + i.invoice_ref + ' dated ' + fmtDateDoc_(i.invoice_date), VOID: 'VOID – ' + i.void_reason }[i.status];
  return ['# Invoice-ready statement – BA hiring charges', 'This statement supports the invoice raised by Accounts. **It is not a tax invoice.** Tax is shown at the rate on the Finance-approved rate card.',
    '| Item | Details |', '|---|---|', '| Statement ref | ' + i.inv_id + ' |', '| Status | ' + status + ' |', '| Business Associate | ' + (i.ba_firm || '') + (i.ba_code ? ' (' + i.ba_code + ')' : '') + ' |',
    '| BA GSTIN | ' + (u.gstin || 'Not on record') + ' |', '| BA address | ' + String(u.address || 'Not on record').replace(/\n/g, ', ') + ' |', '| Company GSTIN | ' + (lh.gstin || 'To be confirmed by Accounts') + ' |',
    '| Period | ' + fmtDateDoc_(i.period_from) + ' to ' + fmtDateDoc_(i.period_to) + ' |', '',
    '## Chargeable placements', '| # | Requisition | Candidate | Position | Location | Placement date | Rate (₹) | Pos. | Amount (₹) | Tax % | Tax (₹) | Total (₹) |']
    .concat(L.map((l, n) => '| ' + (n + 1) + ' | ' + l.req_id + ' | ' + (l.candidate || '—') + ' | ' + (l.position || '') + ' | ' + (l.location || '') + ' | ' + fmtDateDoc_(l.date) + ' | ' + fmtMoneyDoc_(l.rate) + ' | ' + l.positions + ' | ' + fmtMoneyDoc_(l.amount) + ' | ' + l.tax_pct + ' | ' + fmtMoneyDoc_(l.tax_amount) + ' | ' + fmtMoneyDoc_(l.total) + ' |'))
    .concat(['| | **Total** | | | | | | | **' + fmtMoneyDoc_(i.amount) + '** | | **' + fmtMoneyDoc_(i.tax_amount) + '** | **' + fmtMoneyDoc_(i.total) + '** |', '',
      'Records with a placement date inside a period when BA hiring charges were paused are excluded. Charge applicability: ' + chargePeriods_().map(p => (p.state === 'PAUSED' ? 'paused ' : 'active ') + fmtDateDoc_(p.from) + (p.to ? '–' + fmtDateDoc_(p.to) : ' onwards')).join('; ') + (chargePeriods_().length ? '.' : 'active throughout.'),
      '', '| Prepared by | Verified by (Accounts) |', '|---|---|', '| ' + i.created_by + ' · ' + fmtDateDoc_(String(i.created_at).slice(0, 10)) + ' | ' + (i.verified_by ? i.verified_by + ' · ' + fmtDateDoc_(String(i.verified_at).slice(0, 10)) : 'Pending') + ' |']).join('\n');
}
function invRender_(id) {
  const i = findById_('Invoice_Drafts', id), name = i.inv_id + '_' + String(i.ba_firm || '').replace(/[^\w]+/g, '_').slice(0, 40) + '_' + i.status, mk = invMarkup_(i);
  const html = markupToHtml_(mk, { title: name, watermark: i.status === 'ISSUED' ? '' : i.status });
  const pdf = docxToPdf_(markupToDocx_(mk, name, { title: name, watermark: i.status === 'ISSUED' ? '' : i.status }), name, html);
  let folder; try { folder = folder_('04_Reports_Exports'); } catch (e) { ensureFolders_(); folder = folder_('04_Reports_Exports'); }
  const fid = childFolder_(folder, 'Invoice_Ready_Statements').createFile(pdf).getId();
  withLock_(() => { const cur = findById_('Invoice_Drafts', id); if (cur.pdf_file_id) { try { DriveApp.getFileById(cur.pdf_file_id).setTrashed(true); } catch (e) { /* old */ } } writeRow_('Invoice_Drafts', cur, { pdf_file_id: fid }); });
  return fid;
}
function invPdf_(ctx, id) {
  requireRole_(ctx, ['FINANCE', 'ADMIN', 'HR']);
  const i = findById_('Invoice_Drafts', id); if (!i) throw new Error('Draft not found.');
  return streamFile_(i.pdf_file_id || invRender_(id));
}
