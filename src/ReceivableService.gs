/**
 * ReceivableService.gs — BA receivables register for Finance (information + adjustment tracking, never an approval).
 * Lifecycle: COMMITTED (undertaking accepted) → DUE (one-time fee, position filled) / RECOVERING (monthly salary recovery from joining)
 *            → ADJUSTED (fee fully adjusted against BA claim) / CLOSED (recovery ended);  CANCELLED / WAIVED.
 * Moves automatically with the requisition (transition_ → recvOnStatus_).
 */
function baFeeOn_() { return settingBool_('BA_HIRING_FEE_ENABLED'); }
function recvCreate_(ctx, r, u) {
  // BA requirement (BA_DEPLOY): salary recovery depends on the payroll chosen at onboarding – created per person there (recvForOnb_).
  if (r.track === TRACKS.BA_DEPLOY) return null;
  // Hiring-assistance fee only while BA hiring fees are switched on (Settings → BA_HIRING_FEE_ENABLED).
  if (r.track === TRACKS.BA_ASSIST && !baFeeOn_()) return null;
  const ba = J_(r.ba_details, {}), pos = Math.max(1, num_(r.positions)), assist = r.track === TRACKS.BA_ASSIST;
  const unit = assist ? num_(u.fee) : num_(ba.monthly_recovery), tax = assist ? num_(u.tax_pct) : 0;
  const amount = unit * pos, taxAmt = Math.round(amount * tax / 100);
  const rec = { rec_id: uid_('R'), req_id: r.req_id, und_id: u.und_id, type: assist ? 'HIRING_FEE' : 'SALARY_RECOVERY', frequency: assist ? 'One-time' : (ba.claim_frequency || 'Monthly'),
    ba_firm: ba.ba_firm, ba_code: ba.ba_code, ba_email: u.ba_email, positions: pos, unit_amount: unit, tax_pct: tax, amount: amount, tax_amount: taxAmt,
    total: amount + taxAmt, status: 'COMMITTED', due_from: '', adjusted_total: 0, adjustments: [], created_at: now_(), updated_at: now_(),
    notes: assist ? 'Fee ₹' + unit.toLocaleString('en-IN') + ' × ' + pos + ' position(s) + ' + (r.tax_name || 'GST') + ' ' + tax + '% (rate ' + r.rate_id + ' v' + r.rate_version + ')'
      : 'Monthly recovery ₹' + unit.toLocaleString('en-IN') + ' × ' + pos + ' from joining; components: ' + (ba.components || []).join(', ') + '; claim ref ' + ba.claim_ref };
  append_('BA_Receivables', rec);
  audit_(ctx, 'RECEIVABLE_CREATED', 'BA_Receivables', rec.rec_id, r.req_id, 'total', '', rec.total, rec.notes);
  convSystem_(ctx, r, 'BA receivable ' + rec.rec_id + ' committed: ' + rec.notes + ' – total ₹' + rec.total.toLocaleString('en-IN') + (assist ? '' : '/month') + '. Finance notified (information only).');
  return rec;
}
function recvMail_(rec) {
  return { baFirm: rec.ba_firm, recTotal: num_(rec.total).toLocaleString('en-IN') + (rec.type === 'SALARY_RECOVERY' ? '/month' : ''), recBasis: rec.notes, recStatus: String(rec.status).toLowerCase() };
}

/** Salary recovery for one BA hire on Crux payroll (called inside the onboarding lock). */
function recvForOnb_(ctx, o, req, amount, claimRef) {
  const ba = J_(req.ba_details, {}), unit = num_(amount), filled = req.status === ST.FILLED;
  const rec = { rec_id: uid_('R'), req_id: req.req_id, und_id: req.und_id || '', onb_id: o.onb_id, type: 'SALARY_RECOVERY', frequency: ba.claim_frequency || 'Monthly',
    ba_firm: ba.ba_firm || o.ba_firm, ba_code: ba.ba_code || o.ba_code, ba_email: ba.ba_signatory_email || '', positions: 1, unit_amount: unit, tax_pct: 0, amount: unit, tax_amount: 0,
    total: unit, status: filled ? 'RECOVERING' : 'COMMITTED', due_from: filled ? String(req.joining_date || today_()).slice(0, 10) : '', adjusted_total: 0, adjustments: [], created_at: now_(), updated_at: now_(),
    notes: 'Crux payroll – ' + o.subject_name + ': deduct ₹' + unit.toLocaleString('en-IN') + '/month from BA claims' + (claimRef ? ' (claim ref ' + claimRef + ')' : '') + ' from joining; onboarding ' + o.onb_id };
  append_('BA_Receivables', rec);
  audit_(ctx, 'RECEIVABLE_CREATED', 'BA_Receivables', rec.rec_id, req.req_id, 'total', '', rec.total, rec.notes);
  return rec;
}
function recvCancelForOnb_(ctx, o, why) {
  const x = o.rec_id ? findById_('BA_Receivables', o.rec_id) : null;
  if (!x || ['CANCELLED', 'CLOSED', 'WAIVED'].indexOf(x.status) >= 0) return null;
  if (num_(x.adjusted_total)) throw new Error('Finance has already adjusted ₹' + num_(x.adjusted_total).toLocaleString('en-IN') + ' in BA claims for this person – ask Finance to close the recovery first.');
  writeRow_('BA_Receivables', x, { status: 'CANCELLED', notes: x.notes + ' | Cancelled: ' + why, updated_at: now_() });
  audit_(ctx, 'RECEIVABLE_STATUS', 'BA_Receivables', x.rec_id, x.req_id, 'status', x.status, 'CANCELLED', why);
  return x;
}

/** Cascade from requisition status changes (called inside the lock by transition_). Emails are queued on the row object. */
function recvOnStatus_(ctx, r, to) {
  readAll_('BA_Receivables').filter(x => x.req_id === r.req_id).forEach(x => {
    let patch = null;
    if (to === ST.FILLED && x.status === 'COMMITTED') {
      const filled = x.onb_id ? 1 : Math.max(1, num_(r.positions_filled) || num_(r.positions)), amount = num_(x.unit_amount) * filled, taxAmt = Math.round(amount * num_(x.tax_pct) / 100);
      patch = { status: x.type === 'HIRING_FEE' ? 'DUE' : 'RECOVERING', positions: filled, amount: amount, tax_amount: taxAmt, total: amount + taxAmt, due_from: String(r.joining_date || today_()).slice(0, 10) };
      if (x.type === 'HIRING_FEE') {
        const cs = chargeStateOn_(patch.due_from);
        patch.charge_status = cs.state === 'PAUSED' ? 'EXCLUDED_PAUSE' : 'CHARGEABLE';
        if (cs.state === 'PAUSED') {
          patch.status = 'EXCLUDED_PAUSED';
          patch.notes = x.notes + ' | Not charged: BA hiring charges paused WEF ' + fmtDateDoc_(String(cs.entry.wef).slice(0, 10)) + ' (joining ' + fmtDateDoc_(patch.due_from) + ')';
          DB_.pendingMail = (DB_.pendingMail || []).concat([['RECEIVABLE_UPDATED', Object.assign({}, x, patch, { _c: 'Position filled, but BA hiring charges are paused on the joining date – this fee is not charged.' })]]);
        } else DB_.pendingMail = (DB_.pendingMail || []).concat([['RECEIVABLE_DUE', Object.assign({}, x, patch)]]);
      } else DB_.pendingMail = (DB_.pendingMail || []).concat([['RECEIVABLE_DUE', Object.assign({}, x, patch)]]);
    } else if ([ST.CANCELLED, ST.CLOSED_UNFILLED, ST.REJECTED].indexOf(to) >= 0 && ['COMMITTED', 'DUE', 'EXCLUDED_PAUSED'].indexOf(x.status) >= 0 && !num_(x.adjusted_total) && !x.invoice_id) {
      patch = { status: 'CANCELLED', notes: x.notes + ' | Cancelled: requisition ' + ST_LABEL[to] };
      DB_.pendingMail = (DB_.pendingMail || []).concat([['RECEIVABLE_UPDATED', Object.assign({}, x, patch, { _c: 'Requisition ' + ST_LABEL[to] + ' – receivable cancelled.' })]]);
    }
    if (patch) { writeRow_('BA_Receivables', x, Object.assign(patch, { updated_at: now_() })); audit_(ctx, 'RECEIVABLE_STATUS', 'BA_Receivables', x.rec_id, r.req_id, 'status', x.status, patch.status); }
  });
}
/** Send receivable emails queued during a locked transaction. */
function flushRecvMail_(r) {
  const q = DB_.pendingMail || []; DB_.pendingMail = [];
  q.forEach(([ev, rec]) => notify_(ev, r, Object.assign(recvMail_(rec), { comments: rec._c || '' })));
}

function recvList_(ctx, f) {
  requireRole_(ctx, ['FINANCE', 'HR', 'ADMIN']);
  f = f || {};
  return readAll_('BA_Receivables').filter(x => (!f.status || x.status === f.status) && (!f.ba_firm || String(x.ba_firm).toLowerCase().indexOf(String(f.ba_firm).toLowerCase()) >= 0))
    .map(x => { const o = {}; SCHEMA.BA_Receivables.forEach(k => o[k] = x[k]); o.adjustments = J_(x.adjustments, []); o.balance = num_(x.total) - num_(x.adjusted_total); return o; })
    .sort((a, b) => String(b.created_at).localeCompare(a.created_at));
}

/** Finance records an adjustment against the BA claim, closes a monthly recovery, or waives. */
function recvUpdate_(ctx, recId, p) {
  requireRole_(ctx, ['FINANCE', 'ADMIN']);
  let r, rec;
  withLock_(() => {
    const x = findById_('BA_Receivables', recId);
    if (!x) throw new Error('Receivable not found.');
    if (['CANCELLED', 'ADJUSTED', 'CLOSED', 'WAIVED', 'INVOICED'].indexOf(x.status) >= 0) throw new Error('This receivable is already ' + x.status.toLowerCase() + '.');
    if (x.status === 'EXCLUDED_PAUSED') throw new Error('Not chargeable – BA hiring charges were paused on the joining date.');
    if (x.invoice_id) throw new Error('This receivable is in invoice-ready statement ' + x.invoice_id + '. Void that draft first, or record it through Accounts.');
    const patch = { updated_at: now_() }, adj = J_(x.adjustments, []);
    let msg = '';
    if (p.action === 'ADJUST') {
      const amt = num_(p.amount), claim = str_(p.claim_ref, 120), period = str_(p.period, 40);
      if (amt <= 0 || !claim) throw new Error('Enter the adjusted amount and the BA claim reference.');
      if (x.status === 'COMMITTED') throw new Error('Not due yet – it becomes due when the position is filled.');
      adj.push({ amount: amt, claim_ref: claim, period: period, on: str_(p.on, 10) || today_(), by: ctx.email, at: now_() });
      patch.adjustments = adj; patch.adjusted_total = num_(x.adjusted_total) + amt;
      if (x.type === 'HIRING_FEE' && patch.adjusted_total >= num_(x.total)) patch.status = 'ADJUSTED';
      msg = '₹' + amt.toLocaleString('en-IN') + ' adjusted in BA claim ' + claim + (period ? ' (' + period + ')' : '') + '. Adjusted so far ₹' + patch.adjusted_total.toLocaleString('en-IN') + ' of ₹' + num_(x.total).toLocaleString('en-IN') + (x.type === 'SALARY_RECOVERY' ? '/month' : '') + '.';
    } else if (p.action === 'CLOSE' && x.type === 'SALARY_RECOVERY') { patch.status = 'CLOSED'; msg = 'Salary recovery closed: ' + str_(p.note, 300); }
    else if (p.action === 'WAIVE') { if (!str_(p.note)) throw new Error('Give a reason for waiving.'); patch.status = 'WAIVED'; msg = 'Waived: ' + str_(p.note, 300); }
    else throw new Error('Unknown action.');
    rec = writeRow_('BA_Receivables', x, patch);
    audit_(ctx, 'RECEIVABLE_' + p.action, 'BA_Receivables', recId, x.req_id, 'adjusted_total', x.adjusted_total, rec.adjusted_total, msg);
    r = findById_('Requests', x.req_id);
    convAdd_(ctx, r, 'SYSTEM', 'Finance – receivable ' + recId + ': ' + msg, 'ALL');
    rec._c = msg;
  });
  notify_('RECEIVABLE_UPDATED', r, Object.assign(recvMail_(rec), { comments: rec._c }));
  return recvList_(ctx, {});
}
