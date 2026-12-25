/**
 * OnboardingService.gs — HRMS Onboarding Status (v2.0). Separate checklists for Crux employees (company / BA-deployed
 * staff) and for Business Associates. The parent "HRMS Onboarding Status" is ALWAYS calculated – there is no action that
 * marks it complete. Exceptions need an HR reason and Admin approval by a different person, and are audited.
 *
 * Item types: system (computed from the requisition / profile / documents), doc (linked HR document must be Completed),
 * manual (HR or Admin ticks with a note), upload (branch / BA uploads, HR verifies), ack (BA acknowledges in the app).
 */
const ONB_KIND = { EMPLOYEE: 'EMPLOYEE', BA: 'BA' };
const ONB_ITEM_OK_ = ['DONE', 'EXCEPTION', 'NA'];

function onbChecklist_(kind) {
  const cat = kind === ONB_KIND.BA ? 'ONB_BA' : 'ONB_EMPLOYEE';
  return readAll_('Lookup_Master').filter(r => r.category === cat && bool_(r.active)).sort((a, b) => num_(a.sort) - num_(b.sort))
    .map(r => Object.assign({ mandatory: true, applies: '*', owner: 'HR', type: 'manual' }, J_(r.extra, {}), { key: r.value, label: r.label }));
}
const ONB_PAYROLL_LABEL = { COMPANY: 'Crux payroll (company hiring)', CRUX: 'Crux payroll – salary adjusted in BA claims', BA: 'Paid directly by the BA – nothing adjusted in claims' };
function onbIsBaReq_(req) { return !!req && (req.track === TRACKS.BA_DEPLOY || req.track === TRACKS.BA_ASSIST); }
/** Payroll of an employee onboarding: COMPANY (company track), CRUX (BA hire on Crux payroll) or BA (paid directly by the BA). */
function onbPayroll_(onb, req) {
  if (onb.kind !== ONB_KIND.EMPLOYEE) return '';
  if (onb.payroll) return String(onb.payroll);
  if (req === undefined) req = onb.req_id ? findById_('Requests', onb.req_id) : null;
  return onbIsBaReq_(req) ? 'CRUX' : 'COMPANY';
}
function onbApplies_(item, onb) {
  if (item.payroll && onb.kind === ONB_KIND.EMPLOYEE) {
    const allowed = [].concat(item.payroll).map(String);
    if (allowed.indexOf(onbPayroll_(onb)) < 0) return false;
  }
  const a = String(item.applies || '*').trim();
  if (a === '*' || !a) return true;
  return a.split(',').map(x => x.trim().toLowerCase()).indexOf(String(onb.employment_type || '').toLowerCase()) >= 0;
}
function onbRow_(id) { const o = findById_('Onboarding', id); if (!o) throw new Error('Onboarding record not found.'); return o; }
function onbOwnerEmail_(owner, onb) {
  if (owner === 'BRANCH') { const r = onb.req_id ? findById_('Requests', onb.req_id) : null; return r ? r.requester_email : ''; }
  if (owner === 'BA') return onb.subject_email;
  if (owner === 'ADMIN') return emails_(setting_('ADMIN_EMAILS'))[0] || '';
  if (owner === 'FINANCE') return emails_(setting_('FINANCE_EMAILS'))[0] || '';
  return onb.owner_email || setting_('HR_EMAIL');
}

/** Pure computation of every item, percentage, parent status and pending list. */
function onbCompute_(onb, docsByOnb) {
  const stored = {}; J_(onb.items, []).forEach(i => stored[i.key] = i);
  const req = onb.req_id ? findById_('Requests', onb.req_id) : null;
  const docs = (docsByOnb || readAll_('HR_Documents').filter(d => d.onb_id === onb.onb_id)).filter(d => d.onb_id === onb.onb_id && ['VOIDED', 'REJECTED', 'SUPERSEDED'].indexOf(d.status) < 0);
  const items = onbChecklist_(onb.kind).map(def => {
    const s = stored[def.key] || {};
    const it = Object.assign({}, def, { status: 'PENDING', detail: '', note: s.note || '', by: s.by || '', at: s.at || '', files: s.files || [], exception: s.exception || null, doc_id: '' });
    if (!onbApplies_(def, onb)) { it.status = 'NA'; it.detail = def.payroll && [].concat(def.payroll).indexOf(onbPayroll_(onb, req)) < 0 ? 'Not applicable – ' + (ONB_PAYROLL_LABEL[onbPayroll_(onb, req)] || '') : 'Not applicable to ' + (onb.employment_type || 'this record'); return it; }
    if (s.status === 'NOT_REQUIRED' && !def.final) {   // HR decided this item does not apply to this hire (audited; can be re-opened)
      it.status = 'NA'; it.nr = true; it.detail = 'Not required' + (s.note && s.note !== 'Not required' ? ' – ' + s.note : '') + (s.by ? ' (' + String(s.by).split('@')[0] + (s.at ? ', ' + d_(s.at) : '') + ')' : ''); return it;
    }
    if (def.type === 'system') {
      if (def.key === 'REQ_APPROVED' || def.key === 'BA_REQ_APPROVED') {
        if (!req) { if (def.key === 'BA_REQ_APPROVED') { it.status = 'NA'; it.detail = 'Not linked to a requisition'; } else it.detail = 'Link an approved requisition'; }
        else if (RECRUITMENT_STATUSES.indexOf(req.status) >= 0 && req.status !== 'CLOSED_UNFILLED') { it.status = 'DONE'; it.detail = req.req_id + ' – ' + (ST_LABEL[req.status] || req.status); }
        else it.detail = req.req_id + ' – ' + (ST_LABEL[req.status] || req.status);
      } else if (def.key === 'CANDIDATE_SELECTED') {
        // starting onboarding for a named person IS the selection – no separate status change is needed
        if (/[a-z]/i.test(str_(onb.subject_name))) { it.status = 'DONE'; it.detail = onb.subject_name + (req ? ' – selected on ' + req.req_id : ''); }
        else it.detail = 'Enter the selected candidate\'s name';
      } else if (def.key === 'BA_DETAILS') {
        const u = readAll_('Users').find(x => String(x.email).toLowerCase() === String(onb.subject_email).toLowerCase());
        const miss = !u ? ['BA has not signed up with ' + onb.subject_email] : [['ba_firm', 'firm name'], ['name', 'contact name'], ['mobile', 'mobile'], ['address', 'address']].filter(x => !str_(u[x[0]])).map(x => x[1]);
        if (!miss.length) { it.status = 'DONE'; it.detail = 'Profile complete'; } else it.detail = 'Missing: ' + miss.join(', ');
      } else if (def.key === 'SIGNED_DOCS' || def.key === 'BA_DOCS_UPLOADED') it.status = 'DEFERRED';
      return it;
    }
    if (def.type === 'doc') {
      const d = docs.filter(x => x.doc_type === def.doc_type).sort((a, b) => num_(b.version) - num_(a.version))[0];
      if (s.exception && s.exception.status === 'APPROVED') { it.status = 'EXCEPTION'; it.detail = 'Exception approved: ' + s.exception.reason; return it; }
      if (!d) { it.detail = 'Document not created yet'; if (s.exception && s.exception.status === 'REQUESTED') it.status = 'EXCEPTION_REQUESTED'; return it; }
      it.doc_id = d.doc_id; it.doc_status = d.status;
      if (d.status === 'COMPLETED') { it.status = 'DONE'; it.detail = 'Completed – HRMS ref ' + (d.hrms_ref || '—'); }
      else { it.status = s.exception && s.exception.status === 'REQUESTED' ? 'EXCEPTION_REQUESTED' : 'IN_PROGRESS'; it.detail = DOC_ST_LABEL[d.status] || d.status; }
      return it;
    }
    if (s.exception && s.exception.status === 'APPROVED') { it.status = 'EXCEPTION'; it.detail = 'Exception approved: ' + s.exception.reason; return it; }
    if (['APPT_ISSUED', 'SIGNED_ACCEPTANCE', 'POLICY_ACK_RECEIVED'].indexOf(def.key) >= 0 && s.status !== 'DONE' && onb.crux_pack) {   // the joining pack from CRUX Policy
      const cp = cruxPack_(onb), pol = (cp.items || []).some(x => /polic|code of conduct/i.test((x.type || '') + ' ' + (x.title || '')));
      if (def.key === 'APPT_ISSUED' && cp.sent_at) { it.status = 'DONE'; it.detail = 'Joining pack link e-mailed ' + d_(cp.sent_at) + ' (CRUX Policy)'; return it; }
      if (def.key === 'SIGNED_ACCEPTANCE' && cp.status === 'signed') { it.status = 'DONE'; it.detail = 'Signed in CRUX Policy' + (cp.signed_at ? ' on ' + d_(cp.signed_at) : ''); return it; }
      if (def.key === 'POLICY_ACK_RECEIVED' && cp.status === 'signed' && pol) { it.status = 'DONE'; it.detail = 'Policies signed in CRUX Policy' + (cp.signed_at ? ' on ' + d_(cp.signed_at) : ''); return it; }
    }
    if ((def.key === 'APPT_ISSUED' || def.key === 'SIGNED_ACCEPTANCE') && s.status !== 'DONE') {
      const ap = (docsByOnb || readAll_('HR_Documents')).filter(x => x.onb_id === onb.onb_id && x.doc_type === 'APPOINTMENT_PACK').sort((a, b) => num_(b.version) - num_(a.version));
      const iss = ap.find(x => x.issued_at), acc = ap.find(x => x.accepted_at);
      if (def.key === 'APPT_ISSUED' && iss) { it.status = 'DONE'; it.detail = 'Issued ' + d_(iss.issued_at) + ' (v' + iss.version + ', HR Governance)'; return it; }
      if (def.key === 'SIGNED_ACCEPTANCE' && acc) { it.status = 'DONE'; it.detail = 'Accepted ' + d_(acc.accepted_at) + ' – ' + acc.acceptance_method; return it; }
    }
    it.status = s.status === 'DONE' ? 'DONE' : s.status === 'SUBMITTED' ? 'SUBMITTED' : (s.exception && s.exception.status === 'REQUESTED') ? 'EXCEPTION_REQUESTED' : 'PENDING';
    it.detail = it.status === 'DONE' ? (s.note || 'Done') : it.status === 'SUBMITTED' ? 'Uploaded – waiting for HR verification' : def.type === 'upload' ? 'Upload needed' : def.type === 'ack' ? 'Acknowledgement needed' : '';
    return it;
  });
  // documents roll-up items
  const docItems = items.filter(i => i.type === 'doc' && i.mandatory && i.status !== 'NA');
  items.filter(i => i.status === 'DEFERRED').forEach(i => {
    const open = docItems.filter(x => ONB_ITEM_OK_.indexOf(x.status) < 0);
    i.status = open.length ? 'PENDING' : 'DONE';
    i.detail = open.length ? open.length + ' document(s) not yet completed: ' + open.map(x => x.label).join(', ') : 'All required documents received and uploaded';
  });
  // final item only counts when everything else is satisfied
  const others = items.filter(i => !i.final && i.mandatory && i.status !== 'NA');
  const othersOk = others.every(i => ONB_ITEM_OK_.indexOf(i.status) >= 0);
  items.filter(i => i.final).forEach(i => { if (i.status === 'DONE' && !othersOk) { i.status = 'PENDING'; i.detail = 'Reset – an earlier item is no longer complete'; i.reset = true; } });
  const mand = items.filter(i => i.mandatory && i.status !== 'NA'), ok = mand.filter(i => ONB_ITEM_OK_.indexOf(i.status) >= 0);
  const percent = mand.length ? Math.round(ok.length / mand.length * 100) : 0;
  const exc = items.some(i => i.status === 'EXCEPTION');
  const status = onb.status === 'CANCELLED' ? 'CANCELLED' : (ok.length === mand.length && mand.length ? (exc ? 'COMPLETED_WITH_EXCEPTIONS' : 'COMPLETED') : ok.length ? 'IN_PROGRESS' : 'NOT_STARTED');
  const pending = mand.filter(i => ONB_ITEM_OK_.indexOf(i.status) < 0).map(i => ({ key: i.key, label: i.label, owner: i.owner, owner_email: onbOwnerEmail_(i.owner, onb), detail: i.detail, status: i.status }));
  return { items: items, percent: percent, status: status, pending: pending };
}
const ONB_ST_LABEL = { NOT_STARTED: 'Not started', IN_PROGRESS: 'In progress', COMPLETED: 'Completed', COMPLETED_WITH_EXCEPTIONS: 'Completed with approved exceptions', CANCELLED: 'Cancelled' };

/** Persist the calculated state (inside the caller's lock). */
function onbRecalc_(ctx, id) {
  return withLock_(() => {
    const o = findById_('Onboarding', id); if (!o) return null;
    const c = onbCompute_(o);
    const byKey = {}; J_(o.items, []).forEach(i => byKey[i.key] = i);
    const keep = c.items.map(i => { const s = byKey[i.key] || {};
      return { key: i.key, status: i.reset ? 'PENDING' : i.nr ? 'NOT_REQUIRED' : (['manual', 'upload', 'ack'].indexOf(i.type) >= 0 ? (s.status || 'PENDING') : i.status),
        note: i.reset ? 'Reset: an earlier item was reopened' : (s.note || ''), by: s.by || '', at: s.at || '', files: s.files || [], exception: s.exception || null }; });
    const patch = { items: JSON.stringify(keep), percent: c.percent, status: c.status, pending: JSON.stringify(c.pending.map(p => p.label + ' (' + p.owner + ')')), updated_at: now_() };
    if ((c.status === 'COMPLETED' || c.status === 'COMPLETED_WITH_EXCEPTIONS') && !o.completed_at) patch.completed_at = now_();
    if (c.status !== 'COMPLETED' && c.status !== 'COMPLETED_WITH_EXCEPTIONS' && o.completed_at) patch.completed_at = '';
    if (String(o.status) !== c.status) audit_(ctx, 'ONB_STATUS', 'Onboarding', id, o.req_id, 'status', o.status, c.status, c.percent + '%');
    writeRow_('Onboarding', o, patch);
    if (patch.completed_at && o.kind === ONB_KIND.EMPLOYEE) { try { staffFromOnb_(ctx, id); reqSyncFromOnb_(ctx, o.req_id); } catch (e) { console.error('staff/req sync', e); } }
    return c;
  });
}

/* ---------------- access ---------------- */
function onbFinanceCase_(o) { return o.kind === ONB_KIND.EMPLOYEE && onbPayroll_(o) === 'CRUX'; }
function onbCanSee_(ctx, o) {
  if (isDocHr_(ctx)) return true;
  if (has_(ctx, 'FINANCE') && onbFinanceCase_(o)) return true;
  if (o.kind === ONB_KIND.EMPLOYEE) return String(o.requester_sub) === ctx.sub;
  const u = ctx.user || {}, code = String(u.ba_code || '').toLowerCase();
  return String(u.user_type) === USER_TYPES.BA && (String(o.subject_email).toLowerCase() === ctx.email || (code && String(o.ba_code).toLowerCase() === code));
}
function onbView_(ctx, o, docs) {
  const c = onbCompute_(o, docs), hr = isDocHr_(ctx);
  const v = { onb_id: o.onb_id, kind: o.kind, req_id: o.req_id, subject_name: o.subject_name, subject_email: hr || o.kind === 'BA' ? o.subject_email : '', subject_ref: o.subject_ref,
    employment_type: o.employment_type, payroll: onbPayroll_(o), payroll_label: ONB_PAYROLL_LABEL[onbPayroll_(o)] || '', monthly_recovery: hr || has_(ctx, 'FINANCE') ? num_(o.monthly_recovery) : '',
    claim_ref: hr || has_(ctx, 'FINANCE') ? o.claim_ref : '', rec_id: hr || has_(ctx, 'FINANCE') ? o.rec_id : '', designation: o.designation, department: o.department, location: o.location, ba_firm: o.ba_firm, ba_code: o.ba_code, owner_email: o.owner_email,
    created_at: o.created_at, updated_at: o.updated_at, completed_at: o.completed_at, notes: hr ? o.notes : '', percent: c.percent, status: c.status, status_label: ONB_ST_LABEL[c.status], pending: c.pending };
  v.items = c.items.map(i => {
    const x = { key: i.key, label: i.label, type: i.type, owner: i.owner, mandatory: i.mandatory, final: !!i.final, status: i.status, nr: !!i.nr, detail: i.detail, at: i.at, by: hr ? i.by : '', note: hr ? i.note : '' };
    if (!hr) { // HR notes, evidence, HRMS references and exception reasons stay internal
      if (['manual', 'upload', 'ack'].indexOf(i.type) >= 0) x.detail = { DONE: i.type === 'ack' && i.by === ctx.email ? 'Acknowledged by you' : 'Done', SUBMITTED: 'Uploaded – waiting for HR verification', EXCEPTION: 'Exception approved by Admin', EXCEPTION_REQUESTED: 'Exception requested' }[i.status] || (i.type === 'upload' ? 'Upload needed' : i.type === 'ack' ? 'Acknowledgement needed' : 'With HR');
      else if (i.type === 'doc') x.detail = i.status === 'DONE' ? 'Completed' : i.status === 'EXCEPTION' ? 'Exception approved by Admin' : i.doc_status ? (DOC_ST_LABEL[i.doc_status] || '') : 'Not started';
      else if (i.status === 'EXCEPTION') x.detail = 'Exception approved by Admin';
    }
    if (hr) { x.doc_id = i.doc_id; x.doc_type = i.doc_type; x.doc_status = i.doc_status; x.exception = i.exception; x.files = i.files; }
    else { x.files = (i.files || []).filter(f => f.by === ctx.email).map(f => ({ fileId: f.fileId, name: f.name, at: f.at })); }
    x.can = {
      tick: (i.owner === 'FINANCE' ? (has_(ctx, 'FINANCE') || has_(ctx, 'ADMIN')) : hr && (i.owner !== 'ADMIN' || has_(ctx, 'ADMIN'))) && ['manual', 'upload', 'ack'].indexOf(i.type) >= 0 && ['DONE', 'NA', 'EXCEPTION'].indexOf(i.status) < 0,
      untick: (i.owner === 'FINANCE' ? (has_(ctx, 'FINANCE') || has_(ctx, 'ADMIN')) : hr) && ((['manual', 'upload', 'ack'].indexOf(i.type) >= 0 && i.status === 'DONE') || !!i.nr),
      nr: (i.owner === 'FINANCE' ? (has_(ctx, 'FINANCE') || has_(ctx, 'ADMIN')) : i.owner === 'ADMIN' ? has_(ctx, 'ADMIN') : hr) && !i.final && i.mandatory && i.status !== 'NA' && ONB_ITEM_OK_.indexOf(i.status) < 0,
      upload: i.type === 'upload' && ['DONE', 'NA', 'EXCEPTION'].indexOf(i.status) < 0 && (hr || (i.owner === 'BRANCH' && o.kind === 'EMPLOYEE' && String(o.requester_sub) === ctx.sub) || (i.owner === 'BA' && o.kind === 'BA' && onbCanSee_(ctx, o))),
      ack: i.type === 'ack' && i.owner === 'BA' && !hr && o.kind === 'BA' && onbCanSee_(ctx, o) && i.status === 'PENDING',
      exception: hr && !i.final && i.mandatory && ['PENDING', 'IN_PROGRESS', 'SUBMITTED'].indexOf(i.status) >= 0,   // the page offers "Not required" (HR decision, audited) instead; requests made earlier can still be decided
      decideException: has_(ctx, 'ADMIN') && i.status === 'EXCEPTION_REQUESTED' && i.exception && i.exception.requested_by !== ctx.email
    };
    return x;
  });
  if (!hr) v.pending = v.pending.map(p => Object.assign({}, p, { owner_email: '', detail: (v.items.find(i => i.key === p.key) || {}).detail || '' }));
  const req = o.req_id ? findById_('Requests', o.req_id) : null;
  v.ba_requirement = o.kind === ONB_KIND.EMPLOYEE && onbIsBaReq_(req);
  if (v.ba_requirement && req) v.suggested_recovery = num_(J_(req.ba_details, {}).monthly_recovery) || num_(req.sal_max);
  v.can = { cancel: hr && c.status !== 'CANCELLED' && c.status.indexOf('COMPLETED') < 0, docs: hr, edit: hr && c.status !== 'CANCELLED',
    payroll: hr && v.ba_requirement && c.status !== 'CANCELLED' && c.status.indexOf('COMPLETED') < 0 };
  if (hr) v.documents = (docs || readAll_('HR_Documents')).filter(d => d.onb_id === o.onb_id).map(docSummary_);
  return v;
}
function onbList_(ctx, f) {
  f = f || {};
  const docs = readAll_('HR_Documents'), q = String(f.q || '').toLowerCase();
  return readAll_('Onboarding').filter(o => onbCanSee_(ctx, o)).map(o => onbView_(ctx, o, docs))
    .filter(v => (!f.kind || v.kind === f.kind) && (!f.status || (f.status === 'INCOMPLETE' ? ['COMPLETED', 'COMPLETED_WITH_EXCEPTIONS', 'CANCELLED'].indexOf(v.status) < 0 : v.status === f.status)) &&
      (!f.location || v.location === f.location) && (!f.owner || v.pending.some(p => p.owner === f.owner)) && (!f.from || String(v.created_at).slice(0, 10) >= f.from) && (!f.to || String(v.created_at).slice(0, 10) <= f.to) &&
      (!q || [v.onb_id, v.subject_name, v.req_id, v.ba_firm, v.designation].join(' ').toLowerCase().indexOf(q) >= 0))
    .map(v => { const o = Object.assign({}, v); delete o.items; delete o.documents; return o; })
    .sort((a, b) => String(b.updated_at).localeCompare(a.updated_at));
}
function onbGet_(ctx, id) { const o = onbRow_(id); if (!onbCanSee_(ctx, o)) throw new Error('Onboarding record not found or access denied.'); return onbView_(ctx, o); }

/* ---------------- create / cancel ---------------- */
function onbCreate_(ctx, a) {
  requireDocHr_(ctx);
  const kind = a.kind === ONB_KIND.BA ? ONB_KIND.BA : ONB_KIND.EMPLOYEE;
  const req = a.req_id ? findById_('Requests', a.req_id) : null;
  if (a.req_id && !req) throw new Error('Requisition not found.');
  const row = { onb_id: 'ONB-' + uid_('').slice(0, 8), kind: kind, req_id: req ? req.req_id : '', owner_email: ctx.email, requester_sub: req ? req.requester_sub : '',
    created_by: ctx.email, created_at: now_(), updated_at: now_(), items: '[]', percent: 0, status: 'NOT_STARTED', notes: str_(a.notes, 500) };
  if (kind === ONB_KIND.EMPLOYEE) {
    if (!req) throw new Error('Employee onboarding starts from an approved requisition. Choose the requisition.');
    if (RECRUITMENT_STATUSES.indexOf(req.status) < 0 || req.status === 'CLOSED_UNFILLED') throw new Error('The requisition must be approved before onboarding starts.');
    const reqName = str_(req.candidate_name, 120), oneName = /[a-z]/i.test(reqName) && !/[,;&\/]|\band\b/i.test(reqName) ? reqName : '';
    Object.assign(row, { subject_name: str_(a.subject_name, 120) || oneName, subject_email: str_(a.subject_email, 120).toLowerCase(), subject_ref: str_(a.subject_ref, 60),
      employment_type: str_(a.employment_type, 40) || req.employment_type || 'Permanent', designation: req.designation, department: req.department, location: req.location });
    if (!row.subject_name) throw new Error('Enter the selected candidate\'s name.');
    if (!/[a-z]{2}/i.test(row.subject_name)) throw new Error('"' + row.subject_name + '" is not a name – enter the selected candidate\'s full name.');
    if (row.subject_email && !isEmail_(row.subject_email)) throw new Error('Candidate email is not valid.');
    if (onbIsBaReq_(req)) {
      Object.assign(row, onbPayrollFields_(a), { ba_firm: J_(req.ba_details, {}).ba_firm || '', ba_code: J_(req.ba_details, {}).ba_code || '', payroll_by: ctx.email, payroll_at: now_() });
    } else row.payroll = 'COMPANY';
  } else {
    const ba = req ? J_(req.ba_details, {}) : {};
    const email = (str_(a.subject_email, 120) || ba.ba_signatory_email || '').toLowerCase();
    if (!isEmail_(email)) throw new Error('Enter the Business Associate\'s email (the account they sign in with).');
    const u = readAll_('Users').find(x => String(x.email).toLowerCase() === email) || {};
    Object.assign(row, { subject_email: email, ba_firm: str_(a.ba_firm, 120) || u.ba_firm || ba.ba_firm || '', ba_code: str_(a.ba_code, 60) || u.ba_code || ba.ba_code || '',
      location: str_(a.location, 120) || u.ba_location || ba.ba_location || (req ? req.location : ''), employment_type: 'Business Associate', designation: 'Business Associate', department: 'Business Associates' });
    row.subject_name = row.ba_firm || u.name || email; row.subject_ref = row.ba_code;
    if (!row.ba_firm) throw new Error('Enter the BA firm name.');
  }
  return withLock_(() => {
    const dup = readAll_('Onboarding').find(o => o.status !== 'CANCELLED' && o.kind === kind && (kind === ONB_KIND.EMPLOYEE ? o.req_id === row.req_id && String(o.subject_name).toLowerCase() === row.subject_name.toLowerCase()
      : (String(o.subject_email).toLowerCase() === row.subject_email || (row.ba_code && String(o.ba_code).toLowerCase() === row.ba_code.toLowerCase())) && ['COMPLETED', 'COMPLETED_WITH_EXCEPTIONS'].indexOf(o.status) < 0));
    if (dup) throw new Error('An onboarding record already exists: ' + dup.onb_id + ' (' + (ONB_ST_LABEL[dup.status] || dup.status) + ').');
    if (kind === ONB_KIND.EMPLOYEE) {
      const n = readAll_('Onboarding').filter(o => o.req_id === row.req_id && o.kind === kind && o.status !== 'CANCELLED').length;
      if (n >= Math.max(1, num_(req.positions))) throw new Error('All ' + req.positions + ' position(s) of ' + req.req_id + ' already have an onboarding record.');
    }
    if (row.payroll === 'CRUX') row.rec_id = recvForOnb_(ctx, row, req, row.monthly_recovery, row.claim_ref).rec_id;
    append_('Onboarding', row);
    if (a.cand_id) try { candLinkOnb_(a.cand_id, row.onb_id); } catch (e) { console.warn('candidate link', e.message); }
    audit_(ctx, 'ONB_CREATED', 'Onboarding', row.onb_id, row.req_id, 'kind', '', kind, row.subject_name + (row.payroll ? ' · payroll ' + row.payroll : ''));
    if (kind === ONB_KIND.EMPLOYEE) { try { govInitOnb_(ctx, row.onb_id, a); } catch (e) { console.error('gov init', e); audit_(ctx, 'GOV_INIT_FAILED', 'Onboarding', row.onb_id, row.req_id, 'init', '', 'FAILED', String(e.message || e).slice(0, 300)); } }
    if (req) convSystem_(ctx, req, (kind === 'BA' ? 'Business Associate' : 'Employee') + ' onboarding ' + row.onb_id + ' started for ' + row.subject_name + '.' + onbPayrollNote_(row));
    onbRecalc_(ctx, row.onb_id);
    if (kind === ONB_KIND.EMPLOYEE && req) { try { reqSyncFromOnb_(ctx, req.req_id); } catch (e) { console.error('req sync', e); } }
    if (row.payroll === 'CRUX') onbNotifyFinance_(row, req);
    return onbView_(ctx, findById_('Onboarding', row.onb_id));
  });
}
function onbPayrollFields_(a) {
  const p = String(a.payroll || '').toUpperCase();
  if (['CRUX', 'BA'].indexOf(p) < 0) throw new Error('Choose the payroll for this Business Associate hire: Crux payroll or paid directly by the BA.');
  if (p === 'BA') return { payroll: 'BA', monthly_recovery: '', claim_ref: '' };
  const amt = num_(a.monthly_recovery);
  if (!(amt > 0)) throw new Error('Enter the monthly amount to adjust / deduct from the BA\'s claims (salary + employer PF/ESIC/gratuity).');
  return { payroll: 'CRUX', monthly_recovery: amt, claim_ref: str_(a.claim_ref, 80) };
}
function onbPayrollNote_(o) {
  if (o.payroll === 'CRUX') return ' Payroll: Crux – ₹' + num_(o.monthly_recovery).toLocaleString('en-IN') + '/month to be adjusted in BA claims; Finance notified to confirm the deduction.';
  if (o.payroll === 'BA') return ' Payroll: paid directly by the BA – nothing adjusted in claims (Finance not involved).';
  return '';
}
function onbNotifyFinance_(o, req) {
  notify_('ONB_PAYROLL', req || {}, { internal: true, onbId: o.onb_id, subject: o.subject_name, baFirm: o.ba_firm || '', monthlyRecovery: num_(o.monthly_recovery).toLocaleString('en-IN'),
    claimRef: o.claim_ref ? 'claim ref ' + o.claim_ref : 'claim ref to be confirmed', undLink: appUrl_() + '?page=onb&id=' + o.onb_id, cta: 'Confirm deduction' });
}
/** HR changes the payroll (or the monthly amount) of a BA hire while onboarding is open. */
function onbSetPayroll_(ctx, id, a) {
  requireDocHr_(ctx);
  a = a || {};
  const reason = str_(a.reason, 300); if (!reason) throw new Error('Give a reason for the change.');
  let notifyRow = null, req = null;
  const out = withLock_(() => {
    const o = onbRow_(id); req = o.req_id ? findById_('Requests', o.req_id) : null;
    if (o.kind !== ONB_KIND.EMPLOYEE || !onbIsBaReq_(req)) throw new Error('Payroll is chosen only for hires against Business Associate requirements.');
    if (o.status === 'CANCELLED' || String(o.status).indexOf('COMPLETED') === 0) throw new Error('This onboarding is closed.');
    const f = onbPayrollFields_(a), before = onbPayroll_(o, req), patch = Object.assign({}, f, { payroll_by: ctx.email, payroll_at: now_(), updated_at: now_() });
    if (before === f.payroll && (f.payroll === 'BA' || (num_(o.monthly_recovery) === f.monthly_recovery && str_(o.claim_ref) === f.claim_ref))) throw new Error('Nothing has changed.');
    const items = J_(o.items, []);
    if (before === 'CRUX') recvCancelForOnb_(ctx, o, 'payroll changed – ' + reason);
    if (f.payroll === 'CRUX') {
      patch.rec_id = recvForOnb_(ctx, Object.assign({}, o, f), req, f.monthly_recovery, f.claim_ref).rec_id;
      const fi = items.find(i => i.key === 'FINANCE_CLAIM'); if (fi) Object.assign(fi, { status: 'PENDING', note: 'Reset: payroll / amount changed', by: ctx.email, at: now_() });
      patch.items = JSON.stringify(items); notifyRow = Object.assign({}, o, patch);
    } else patch.rec_id = '';
    writeRow_('Onboarding', o, patch);
    audit_(ctx, 'ONB_PAYROLL', 'Onboarding', id, o.req_id, 'payroll', before + (before === 'CRUX' ? ' ₹' + num_(o.monthly_recovery) : ''), f.payroll + (f.payroll === 'CRUX' ? ' ₹' + f.monthly_recovery : ''), reason);
    if (req) convSystem_(ctx, req, 'Payroll for ' + o.subject_name + ' (' + id + ') changed: ' + reason + '.' + onbPayrollNote_(f));
    onbRecalc_(ctx, id);
    if (before === 'CRUX' && f.payroll === 'BA' && req) notify_('RECEIVABLE_UPDATED', req, { internal: true, baFirm: o.ba_firm, recStatus: 'cancelled', comments: o.subject_name + ' is now paid directly by the BA – stop the salary deduction in BA claims (' + reason + ').' });
    return onbView_(ctx, findById_('Onboarding', id));
  });
  if (notifyRow) onbNotifyFinance_(notifyRow, req);
  return out;
}
function onbCancel_(ctx, id, reason) {
  requireDocHr_(ctx);
  reason = str_(reason, 500); if (!reason) throw new Error('Give a reason.');
  return withLock_(() => {
    const o = onbRow_(id);
    if (String(o.status).indexOf('COMPLETED') === 0) throw new Error('A completed onboarding cannot be cancelled.');
    if (onbPayroll_(o) === 'CRUX' && o.rec_id) { try { recvCancelForOnb_(ctx, o, 'onboarding cancelled – ' + reason); } catch (e) { reason += ' (salary recovery ' + o.rec_id + ' left open: ' + e.message + ')'; } }
    writeRow_('Onboarding', o, { status: 'CANCELLED', notes: (o.notes ? o.notes + ' | ' : '') + 'Cancelled: ' + reason, updated_at: now_() });
    audit_(ctx, 'ONB_CANCELLED', 'Onboarding', id, o.req_id, 'status', o.status, 'CANCELLED', reason);
    return onbView_(ctx, findById_('Onboarding', id));
  });
}

/* ---------------- item actions ---------------- */
function onbItemDef_(o, key) { const d = onbChecklist_(o.kind).find(x => x.key === key); if (!d) throw new Error('Checklist item not found.'); return d; }
function onbItemPatch_(ctx, id, key, fn, action, note) {
  return withLock_(() => {
    const o = onbRow_(id);
    if (o.status === 'CANCELLED') throw new Error('This onboarding was cancelled.');
    const def = onbItemDef_(o, key), items = J_(o.items, []);
    let it = items.find(i => i.key === key); if (!it) { it = { key: key, status: 'PENDING' }; items.push(it); }
    const before = it.status;
    fn(it, def, o);
    writeRow_('Onboarding', o, { items: JSON.stringify(items), updated_at: now_() });
    audit_(ctx, 'ONB_' + action, 'Onboarding', id, o.req_id, key, before, it.status, str_(note, 300));
    onbRecalc_(ctx, id);
    return onbView_(ctx, findById_('Onboarding', id));
  });
}
function onbRequireItemRole_(ctx, o, key) {
  const def = onbItemDef_(o, key);
  if (def.owner === 'FINANCE') { if (!has_(ctx, 'FINANCE') && !has_(ctx, 'ADMIN')) throw new Error('Only Finance can confirm "' + def.label + '".'); }
  else requireDocHr_(ctx);
}
function onbTick_(ctx, id, key, a) {
  onbRequireItemRole_(ctx, onbRow_(id), key);
  a = a || {};
  const note = str_(a.note, 500);
  return onbItemPatch_(ctx, id, key, (it, def, o) => {
    if (['manual', 'upload', 'ack'].indexOf(def.type) < 0) throw new Error('"' + def.label + '" is calculated by the system and cannot be ticked.');
    if (def.owner === 'ADMIN' && !has_(ctx, 'ADMIN')) throw new Error('Only Admin can complete "' + def.label + '".');
    if (key === 'HRMS_INFO' && !note) throw new Error('Enter the HRMS employee ID / reference.');
    if (def.owner === 'FINANCE' && !note) throw new Error('Note how the deduction is set up (claim / month it starts from).');
    if (def.type === 'upload' && !(it.files || []).length && !note) throw new Error('No file uploaded yet – add a note on where the documents are kept, or upload them.');
    if (def.type === 'ack' && !note) throw new Error('Note how the acknowledgement was received (e.g. signed paper copy dated …).');
    if (def.final) {
      const c = onbCompute_(o), open = c.items.filter(i => !i.final && i.mandatory && ONB_ITEM_OK_.indexOf(i.status) < 0);
      if (open.length) throw new Error('Complete these first: ' + open.map(i => i.label).join(', ') + '.');
    }
    Object.assign(it, { status: 'DONE', note: note || (def.type === 'upload' ? 'Verified by HR' : 'Done'), by: ctx.email, at: now_() });
  }, 'ITEM_DONE', note);
}
/** Counts for lists, worked out fresh from the checklist (the stored percentage can lag behind a change of rules). */
function onbTally_(o) {
  const c = onbCompute_(o), mand = c.items.filter(i => i.mandatory && i.status !== 'NA'), done = mand.filter(i => ONB_ITEM_OK_.indexOf(i.status) >= 0).length, nr = c.items.filter(i => i.nr).length;
  // an onboarding completed before a later change of the checklist stays completed until HR re-opens an item
  if (/^COMPLETED/.test(String(o.status)) && !/^COMPLETED/.test(c.status)) return { done: mand.length, total: mand.length, todo: 0, nr: nr, percent: 100, status: String(o.status) };
  return { done: done, total: mand.length, todo: mand.length - done, nr: nr, percent: c.percent, status: c.status };
}
/** HR settled the appointment-letter item without a CRUX Policy pack (issued outside the app, or not required): the pack steps are not chased. */
function onbPackSkipped_(o) { return J_(o.items, []).some(i => i.key === 'APPT_ISSUED' && (i.status === 'DONE' || i.status === 'NOT_REQUIRED')); }
var ONB_FROM_CRUX_ = { APPT_ISSUED: 'ticks itself when the CRUX Policy joining pack is e-mailed', SIGNED_ACCEPTANCE: 'ticks itself when they sign in CRUX Policy', POLICY_ACK_RECEIVED: 'ticks itself when they sign the policies in CRUX Policy' };
/**
 * Everything still open on one hire's checklist, as one form: per item whether it can be marked Done here, whether it can be marked
 * "Not required", and the one detail Done needs (only where the record needs it – e.g. the HRMS employee ID). The completion item comes last.
 */
function onbPendingForm_(ctx, id) {
  const o = onbRow_(id);
  if (!onbCanSee_(ctx, o)) throw new Error('Onboarding record not found or access denied.');
  const hr = isDocHr_(ctx), fin = has_(ctx, 'FINANCE') || has_(ctx, 'ADMIN'), adm = has_(ctx, 'ADMIN');
  if (!hr && !fin) throw new Error('Only HR can update the onboarding checklist.');
  const c = onbCompute_(o), ba = o.kind === ONB_KIND.EMPLOYEE && onbPayroll_(o) === 'BA';
  const cm = o.kind === ONB_KIND.EMPLOYEE && !ba && cruxMode_(o), cp = cm ? cruxPack_(o) : {}, sent = !!cp.sent_at;
  const mine = i => i.owner === 'FINANCE' ? fin : i.owner === 'ADMIN' ? adm : hr;
  const open = c.items.filter(i => i.mandatory && i.status !== 'NA' && ONB_ITEM_OK_.indexOf(i.status) < 0);
  const items = open.map(i => {
    const manual = ['manual', 'upload', 'ack'].indexOf(i.type) >= 0, can = mine(i);
    const ask = !can || !manual ? '' : i.key === 'HRMS_INFO' ? 'HRMS employee ID / reference' : i.owner === 'FINANCE' ? 'How the deduction is set up (claim / month it starts from)'
      : i.type === 'ack' ? 'How it was acknowledged (e.g. signed copy dated …)' : i.type === 'upload' && !(i.files || []).length ? 'Where the documents are kept' : '';
    const hint = i.final ? 'Comes last – mark it once everything above is done or not required.' : !manual ? (i.detail || 'Worked out by the app') + ' – mark "Not required" if it does not apply.'
      : cm && ONB_FROM_CRUX_[i.key] ? (sent ? 'Joining pack e-mailed (CRUX Policy) – ' + (CRUX_ST_LABEL_[cp.status] || 'waiting') + '. It ' + ONB_FROM_CRUX_[i.key] + '.' : 'It ' + ONB_FROM_CRUX_[i.key] + ' – or mark it here if it was done outside the app.')
      : i.status === 'SUBMITTED' ? 'Uploaded – check it and mark Done.' : i.status === 'EXCEPTION_REQUESTED' ? 'An exception was asked for earlier – "Not required" settles it.' : '';
    return { key: i.key, label: i.label, owner: i.owner, status: i.status, final: !!i.final, can_done: can && manual, can_nr: can && !i.final, ask: ask, hint: hint, files: (i.files || []).length };
  });
  const mand = c.items.filter(i => i.mandatory && i.status !== 'NA');
  return { onb_id: o.onb_id, subject_name: o.subject_name, designation: o.designation, kind: o.kind, status: c.status, status_label: ONB_ST_LABEL[c.status], percent: c.percent,
    done: mand.length - open.length, total: mand.length, not_required: c.items.filter(i => i.nr).length, items: items,
    pack: cm ? { sent: sent, skipped: !sent && onbPackSkipped_(o), status: sent ? CRUX_ST_LABEL_[cp.status] || '' : '' } : null };
}
/** Saves the form: a: { items: [{ key, action: 'DONE' | 'NR', note }] }. Everything is checked before anything is written; the completion item is applied last. */
function onbPendingSave_(ctx, id, a) {
  a = a || {};
  const list = (Array.isArray(a.items) ? a.items : []).filter(x => x && (x.action === 'DONE' || x.action === 'NR')).slice(0, 40);
  if (!list.length) throw new Error('Choose "Done" or "Not required" for at least one item.');
  return withLock_(() => {
    const o = onbRow_(id);
    if (o.status === 'CANCELLED') throw new Error('This onboarding was cancelled.');
    const f = onbPendingForm_(ctx, id), by = {}; f.items.forEach(i => by[i.key] = i);
    const seen = {}, plan = list.filter(x => !seen[x.key] && (seen[x.key] = true)).map(x => {
      const it = by[x.key], note = str_(x.note, 500);
      if (!it) throw new Error('An item in this window was already settled – close it and open it again.');
      if (x.action === 'NR' && !it.can_nr) throw new Error(it.final ? '"' + it.label + '" is the completion itself – it cannot be marked not required.' : '"' + it.label + '" is for ' + (it.owner === 'FINANCE' ? 'Finance' : 'Admin') + ' to settle.');
      if (x.action === 'DONE' && !it.can_done) throw new Error(it.owner === 'FINANCE' || it.owner === 'ADMIN' ? '"' + it.label + '" is for ' + (it.owner === 'FINANCE' ? 'Finance' : 'Admin') + ' to settle.' : '"' + it.label + '" is worked out by the app – mark it "Not required" if it does not apply.');
      if (x.action === 'DONE' && it.ask && !note) throw new Error('"' + it.label + '" – fill in: ' + it.ask + '.');
      return { key: x.key, action: x.action, note: note, final: it.final, label: it.label };
    });
    if (plan.some(x => x.final)) {
      const settled = plan.map(x => x.key), left = f.items.filter(i => !i.final && settled.indexOf(i.key) < 0);
      if (left.length) throw new Error('"' + plan.find(x => x.final).label + '" comes last – first settle: ' + left.map(i => i.label).join(', ') + '.');
    }
    const items = J_(o.items, []), get = k => { let s = items.find(i => i.key === k); if (!s) { s = { key: k, status: 'PENDING' }; items.push(s); } return s; };
    plan.filter(x => !x.final).concat(plan.filter(x => x.final)).forEach(x => {
      const s = get(x.key), before = s.status || 'PENDING';
      if (x.action === 'DONE') Object.assign(s, { status: 'DONE', note: x.note || 'Done', by: ctx.email, at: now_() });
      else Object.assign(s, { status: 'NOT_REQUIRED', note: x.note || 'Not required', by: ctx.email, at: now_(), exception: null });
      audit_(ctx, x.action === 'DONE' ? 'ONB_ITEM_DONE' : 'ONB_ITEM_NOT_REQUIRED', 'Onboarding', id, o.req_id, x.key, before, s.status, x.note);
    });
    writeRow_('Onboarding', o, { items: JSON.stringify(items), updated_at: now_() });
    onbRecalc_(ctx, id);
    return onbPendingForm_(ctx, id);
  });
}
function onbUntick_(ctx, id, key, reason) {
  onbRequireItemRole_(ctx, onbRow_(id), key);
  reason = str_(reason, 300); if (!reason) throw new Error('Give a reason.');
  return onbItemPatch_(ctx, id, key, (it, def) => {
    if (def.owner === 'ADMIN' && !has_(ctx, 'ADMIN')) throw new Error('Only Admin can change "' + def.label + '".');
    if (def.owner !== 'FINANCE' && !isDocHr_(ctx)) throw new Error('Only HR can reopen "' + def.label + '".');
    Object.assign(it, { status: (it.files || []).length ? 'SUBMITTED' : 'PENDING', note: 'Reopened: ' + reason, by: ctx.email, at: now_() });
  }, 'ITEM_REOPENED', reason);
}
function onbFolder_(o) { let base; try { base = folder_('06_HR_Documents'); } catch (e) { ensureFolders_(); base = folder_('06_HR_Documents'); } return childFolder_(childFolder_(base, 'Onboarding'), o.onb_id); }
function onbUpload_(ctx, id, key, file) {
  const o = onbRow_(id), v = onbView_(ctx, o), it = v.items.find(i => i.key === key);
  if (!onbCanSee_(ctx, o) || !it || !it.can.upload) throw new Error('You cannot upload to this item.');
  const meta = saveUpload_(onbFolder_(o), file, ctx, it.label);
  return onbItemPatch_(ctx, id, key, x => { x.files = (x.files || []).concat([meta]); if (x.status !== 'DONE') x.status = isDocHr_(ctx) ? (x.status || 'PENDING') : 'SUBMITTED'; x.at = now_(); }, 'UPLOAD', meta.name);
}
function onbAck_(ctx, id, key, typedName) {
  const o = onbRow_(id), v = onbView_(ctx, o), it = v.items.find(i => i.key === key);
  if (!it || !it.can.ack) throw new Error('Nothing to acknowledge here.');
  typedName = str_(typedName, 120); if (!typedName) throw new Error('Type your name to acknowledge.');
  return onbItemPatch_(ctx, id, key, x => Object.assign(x, { status: 'DONE', note: 'Acknowledged in the app by ' + typedName + ' (' + ctx.email + ')', by: ctx.email, at: now_() }), 'ACK', typedName);
}
function onbException_(ctx, id, key, reason) {
  requireDocHr_(ctx);
  reason = str_(reason, 500); if (reason.length < 10) throw new Error('Give a clear reason (at least 10 characters).');
  const v = onbView_(ctx, onbRow_(id)), it = v.items.find(i => i.key === key);
  if (!it || !it.can.exception) throw new Error('An exception cannot be requested for this item.');
  const out = onbItemPatch_(ctx, id, key, x => { x.exception = { status: 'REQUESTED', reason: reason, requested_by: ctx.email, at: now_() }; }, 'EXCEPTION_REQUESTED', reason);
  notify_('ONB_EXCEPTION', { req_id: out.req_id || '' }, { to: emails_(setting_('ADMIN_EMAILS')).join(','), internal: true, onbId: id, item: it.label, subject: out.subject_name, comments: reason,
    undLink: appUrl_() + '?page=onb&id=' + id, cta: 'Review exception' });
  return out;
}
function onbExceptionDecide_(ctx, id, key, approve, comment) {
  requireRole_(ctx, ['ADMIN']);
  comment = str_(comment, 500);
  if (!approve && !comment) throw new Error('Give a reason for rejecting the exception.');
  return onbItemPatch_(ctx, id, key, x => {
    if (!x.exception || x.exception.status !== 'REQUESTED') throw new Error('No exception is waiting for a decision.');
    if (x.exception.requested_by === ctx.email) throw new Error('The person who requested an exception cannot approve it.');
    x.exception = Object.assign({}, x.exception, { status: approve ? 'APPROVED' : 'REJECTED', decided_by: ctx.email, decided_at: now_(), comment: comment });
  }, approve ? 'EXCEPTION_APPROVED' : 'EXCEPTION_REJECTED', comment);
}
function onbDownload_(ctx, id, fileId) {
  const o = onbRow_(id); if (!onbCanSee_(ctx, o)) throw new Error('Access denied.');
  const f = J_(o.items, []).reduce((a, i) => a.concat(i.files || []), []).find(x => x.fileId === fileId);
  if (!f || (!isDocHr_(ctx) && f.by !== ctx.email)) throw new Error('File not found or access denied.');
  return streamFile_(fileId);
}
function onbStats_(ctx) {
  const rows = onbList_(ctx, {});
  return { total: rows.length, incomplete: rows.filter(r => ['COMPLETED', 'COMPLETED_WITH_EXCEPTIONS', 'CANCELLED'].indexOf(r.status) < 0).length,
    employee: rows.filter(r => r.kind === 'EMPLOYEE' && r.status.indexOf('COMPLETED') < 0 && r.status !== 'CANCELLED').length,
    ba: rows.filter(r => r.kind === 'BA' && r.status.indexOf('COMPLETED') < 0 && r.status !== 'CANCELLED').length,
    exceptions: readAll_('Onboarding').reduce((n, o) => n + J_(o.items, []).filter(i => i.exception && i.exception.status === 'REQUESTED').length, 0),
    my_actions: rows.reduce((n, r) => n + r.pending.filter(p => String(p.owner_email).toLowerCase() === ctx.email || (p.owner === 'FINANCE' && has_(ctx, 'FINANCE') && !isDocHr_(ctx))).length, 0),
    finance_pending: has_(ctx, 'FINANCE') || has_(ctx, 'ADMIN') ? rows.reduce((n, r) => n + r.pending.filter(p => p.owner === 'FINANCE').length, 0) : 0 };
}

/**
 * One-time move to the BA payroll model (04-Dec-2026, HR instruction): no BA hiring fee; for BA requirements HR chooses the
 * payroll at onboarding (Crux payroll → salary adjusted in BA claims and confirmed by Finance; paid by BA → nothing adjusted).
 * Adds payroll limits to the employee checklist, re-orders it, and replaces the undertaking wording if Admin never edited it.
 */
const BA_MODEL_ID = '2026-12-04-payroll';
function baModelMigrate_() {
  if (props_().getProperty('BA_MODEL') === BA_MODEL_ID) return null;
  const out = { checklist: 0, undertaking: 'kept' };
  withLock_(() => {
    const seed = {}; ONB_SEED.ONB_EMPLOYEE.forEach((x, i) => seed[x[0]] = { i: i + 1, extra: x[2] });
    readAll_('Lookup_Master').filter(r => r.category === 'ONB_EMPLOYEE' && seed[r.value]).forEach(r => {
      const ex = J_(r.extra, {}), sd = seed[r.value], patch = {};
      if (sd.extra.payroll && !ex.payroll) patch.extra = JSON.stringify(Object.assign(ex, { payroll: sd.extra.payroll }));
      if (num_(r.sort) !== sd.i) patch.sort = sd.i;
      if (Object.keys(patch).length) { writeRow_('Lookup_Master', r, patch); out.checklist++; }
    });
    const st = readAll_('Settings'), t = st.find(x => x.key === 'UND_TEMPLATE_SALARY_RECOVERY'), v = st.find(x => x.key === 'UND_TEMPLATE_SALARY_RECOVERY_VERSION');
    if (t && /^UNDERTAKING – SALARY RECOVERY THROUGH CLAIMS/.test(String(t.value)) && (!v || String(v.value) === '1')) {
      const d = DEFAULT_SETTINGS.find(x => x[0] === 'UND_TEMPLATE_SALARY_RECOVERY');
      writeRow_('Settings', t, { value: d[1], description: d[2], updated_by: 'ba-model', updated_at: now_() });
      if (v) writeRow_('Settings', v, { value: '2', updated_by: 'ba-model', updated_at: now_() });
      out.undertaking = 'replaced';
    }
    audit_({ email: 'system', user: { name: 'System' } }, 'BA_MODEL_MIGRATION', 'Settings', BA_MODEL_ID, '', 'ba_model', '', BA_MODEL_ID, JSON.stringify(out));
  });
  props_().setProperty('BA_MODEL', BA_MODEL_ID);
  return out;
}
