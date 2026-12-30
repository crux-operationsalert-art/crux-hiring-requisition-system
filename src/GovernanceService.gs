/**
 * GovernanceService.gs — MD-directed hires, the employee record, discrepancy control, the joining-details form (shared with the
 * CRUX Policy pack, which every new joiner receives since 25-Dec-2026), the hire journey and the Hiring list. HR-tool joining kits
 * e-mailed before that date stay on record: their documents can be viewed, downloaded and marked as accepted.
 *
 * Distinct stages on every employee record: recruitment closed → documents issued → onboarding completed → statutory &
 * HR records completed. Recruitment approval may be bypassed (MD direction); statutory compliance, compensation
 * validation, consent, identity verification and contractual acceptance are never bypassed.
 */
const MD_BYPASS_TEXT = 'Bypassed — MD-directed direct onboarding.';
const MD_BYPASS_STAGES = ['REQUISITION', 'DEPT_HEAD', 'FINANCE', 'HR_SCREENING', 'SHORTLISTING', 'INTERVIEW', 'OFFER_APPROVAL'];


function govCan_(ctx) { return isStaff_(ctx) || has_(ctx, 'DOC_APPROVER'); }
function govReq_(ctx) { if (!govCan_(ctx)) throw new Error('Employee governance records are restricted to HR, Admin and document approvers.'); }
/** Context for the one-time data correction: HR rights, but the record names the real signed-in person whose call ran it. */
function hrCtx_(base) { if (base && base.trigger) base = Object.assign({}, base, { email: base.trigger.email, sub: base.trigger.sub, user: base.trigger.user });
  const who = base && base.user && base.user.name ? base.user.name : 'unknown user';
  return Object.assign({}, base || {}, { email: (base && base.email) || 'system', sub: (base && base.sub) || 'system', user: { name: 'Data correction 2026-12-09-e (run on the sign-in of ' + who + ')' }, roles: ['HR'], active: true }); }

/* ---------------- MD-directed direct requirement ---------------- */
/**
 * a: { requesting_authority, requesting_authority_email, override_reason, instruction_ref, employee: { name, designation, department, location, state,
 *   gender, employment_type, joining_date | joining_date_options[{date,source}], comp_basis(CTC|GROSS|CONFLICT), comp_amount, personal_email, official_email,
 *   reporting_to, reporting_to_email, notes }, discrepancies: [{key,text,blocking}] }
 */
function mdDirectCreate_(ctx, a) {
  govReq_(ctx);
  const e = a.employee || {}, name = str_(e.name, 120), desig = str_(e.designation, 120);
  if (!str_(a.requesting_authority)) throw new Error('Record the requesting authority (e.g. Mr. Virendra Pal, Managing Director).');
  if (!str_(a.override_reason)) throw new Error('Record the reason for the management override.');
  if (!name || !desig) throw new Error('Employee name and designation are required.');
  if (e.personal_email && !isEmail_(e.personal_email)) throw new Error('Personal email is not valid.');
  if (num_(e.comp_amount) > 0 && str_(e.comp_basis).toUpperCase() !== 'CONFLICT') e.comp_amount = govAnnual_(e.comp_amount, e.comp_per || 'YEAR');
  return withLock_(() => {
    const dup = readAll_('Onboarding').find(o => o.status !== 'CANCELLED' && String(o.subject_name).toLowerCase() === name.toLowerCase() && String(o.designation).toLowerCase() === desig.toLowerCase());
    if (dup) throw new Error('A record already exists for ' + name + ' (' + dup.onb_id + '). Not created again.');
    const reqId = nextReqId_(), now = now_(), initiator = ctx.user.name + ' <' + ctx.email + '>';
    const override = { requesting_authority: str_(a.requesting_authority, 200), requesting_authority_email: str_(a.requesting_authority_email, 120), initiated_by: initiator, initiated_at: now,
      reason: str_(a.override_reason, 1000), instruction_ref: str_(a.instruction_ref, 1000), stages_bypassed: MD_BYPASS_STAGES };
    const req = { req_id: reqId, status: ST.FILLED, track: TRACKS.COMPANY, request_type: 'MD_DIRECT', requester_sub: '', requester_email: override.requesting_authority_email, requester_name: override.requesting_authority,
      created_at: now, submitted_at: now, updated_at: now, status_since: now, cycle: 1, designation: desig, positions: 1, department: str_(e.department, 120), location: str_(e.location, 120),
      employment_type: str_(e.employment_type, 40) || 'Full-time', reason: 'MD direct requirement', justification: override.reason, candidate_name: name,
      joining_date: e.joining_date || '', closure_outcome: 'Hiring closed – MD-directed direct onboarding', closed_at: now, positions_filled: 1, row_version: 1, pending_with: '',
      special_instructions: JSON.stringify({ md_override: override }), archived: '' };
    append_('Requests', req);
    MD_BYPASS_STAGES.forEach(stg => append_('Approvals', { appr_id: uid_('A'), req_id: reqId, cycle: 1, stage: stg, decision: 'BYPASSED', approver_email: '', approver_sub: '',
      approver_name: 'Not applicable – ' + override.requesting_authority, comments: MD_BYPASS_TEXT + ' Requesting authority: ' + override.requesting_authority + '. Recorded by ' + initiator + '.',
      data: JSON.stringify({ md_override: true, reason: override.reason, instruction_ref: override.instruction_ref }), at: now }));
    const disc = (a.discrepancies || []).map(d => ({ key: str_(d.key, 40), text: str_(d.text, 1500), blocking: d.blocking !== false, evidence: d.evidence || [], options: d.options || [], resolved: false }));
    const onb = { onb_id: 'ONB-' + uid_('').slice(0, 8), kind: ONB_KIND.EMPLOYEE, req_id: reqId, subject_name: name, subject_email: str_(e.personal_email || e.official_email, 120).toLowerCase(),
      subject_ref: '', employment_type: req.employment_type, designation: desig, department: req.department, location: req.location, owner_email: ctx.email, requester_sub: '',
      items: '[]', percent: 0, status: 'NOT_STARTED', created_by: ctx.email, created_at: now, updated_at: now, notes: str_(e.notes, 1000), payroll: 'COMPANY',
      hiring_source: 'MD_DIRECT', requesting_authority: override.requesting_authority, override_reason: override.reason, instruction_ref: override.instruction_ref,
      reporting_to: str_(e.reporting_to, 200), reporting_to_email: str_(e.reporting_to_email, 120).toLowerCase(), official_email: str_(e.official_email, 120).toLowerCase(),
      personal_email: str_(e.personal_email, 120).toLowerCase(), gender: str_(e.gender, 10), work_state: str_(e.state, 5).toUpperCase(),
      joining_date: e.joining_date || '', joining_date_status: e.joining_date ? 'CONFIRMED' : 'CONFLICT', joining_date_evidence: JSON.stringify(e.joining_date_options || []),
      comp_basis: str_(e.comp_basis, 10).toUpperCase(), comp_amount: num_(e.comp_amount), comp_status: str_(e.comp_basis).toUpperCase() === 'CONFLICT' ? 'CONFLICT' : 'AGREED_PENDING_PAYROLL',
      pf_prior_member: '', employee_code: '', discrepancies: JSON.stringify(disc), stage_recruitment: 'CLOSED', stage_docs_issued: 'PENDING', stage_onboarding: 'PENDING', stage_records: 'PENDING',
      terms: JSON.stringify(e.terms || {}) };
    append_('Onboarding', onb);
    audit_(ctx, 'MD_DIRECT_OVERRIDE', 'Requests', reqId, reqId, 'stages_bypassed', '', MD_BYPASS_STAGES.join(','),
      JSON.stringify({ requesting_authority: override.requesting_authority, initiated_by: initiator, at: now, employee: name, designation: desig, location: req.location, reason: override.reason, instruction_ref: override.instruction_ref }).slice(0, 1500));
    audit_(ctx, 'HIRING_CLOSED', 'Requests', reqId, reqId, 'status', '', ST.FILLED, 'MD-directed direct onboarding – ' + onb.onb_id);
    convSystem_(ctx, req, 'MD-directed direct requirement recorded. Requesting authority: ' + override.requesting_authority + '. Approval stages ' + MD_BYPASS_STAGES.join(', ') + ': ' + MD_BYPASS_TEXT + ' Hiring closed; onboarding ' + onb.onb_id + ' opened.');
    try { onbRecalc_(ctx, onb.onb_id); } catch (err) { console.error('onb recalc', err); }
    return onb.onb_id;
  });
}
/* ---------------- Employee governance record ---------------- */
function govDisc_(o) { return J_(o.discrepancies, []); }
function govStages_(o, pk) {
  const docs = readAll_('HR_Documents').filter(d => d.onb_id === o.onb_id && d.audience === 'EMPLOYEE' && d.doc_type !== 'JOB_DESCRIPTION');
  const issued = docs.filter(d => d.issued_at), accepted = docs.filter(d => d.accepted_at);
  const sentPk = readAll_('Doc_Packages').filter(p => p.onb_id === o.onb_id && p.audience === 'EMPLOYEE' && p.email_status === 'SENT').sort((a, b) => num_(b.version) - num_(a.version))[0];
  pk = sentPk || pk;
  const cp = cruxPack_(o), acc = cp.sent_at ? { key: 'ACCEPTED', label: 'Employee acceptance recorded', status: cp.status === 'signed' ? 'DONE' : cp.status === 'opened' ? 'PARTIAL' : 'PENDING', note: cp.status === 'signed' ? 'Signed in CRUX Policy' : CRUX_ST_LABEL_[cp.status] || '' } : null;
  return [
    { key: 'RECRUITMENT', label: 'Recruitment closed', status: o.stage_recruitment === 'CLOSED' ? 'DONE' : 'PENDING' },
    { key: 'DOCS_ISSUED', label: 'Onboarding documents issued', status: pk && pk.email_status === 'SENT' ? 'DONE' : issued.length ? 'PARTIAL' : 'PENDING', note: pk && pk.sent_at ? 'Sent ' + d_(pk.sent_at) : '' },
    acc || { key: 'ACCEPTED', label: 'Employee acceptance recorded', status: issued.length && accepted.length === issued.length ? 'DONE' : accepted.length ? 'PARTIAL' : 'PENDING', note: accepted.length + '/' + issued.length },
    { key: 'ONBOARDING', label: 'Onboarding completed', status: ['COMPLETED', 'COMPLETED_WITH_EXCEPTIONS'].indexOf(o.status) >= 0 ? 'DONE' : num_(o.percent) ? 'PARTIAL' : 'PENDING', note: num_(o.percent) + '%' },
    { key: 'RECORDS', label: 'Statutory & HR records completed', status: o.stage_records === 'DONE' ? 'DONE' : 'PENDING' }
  ];
}
function govLatestPkg_(onbId, audience) { return readAll_('Doc_Packages').filter(p => p.onb_id === onbId && p.audience === audience).sort((a, b) => num_(b.version) - num_(a.version))[0] || null; }

function govEmployees_(ctx) {
  govReq_(ctx);
  return readAll_('Onboarding').filter(o => o.kind === ONB_KIND.EMPLOYEE && o.status !== 'CANCELLED').map(o => {
    const pk = govLatestPkg_(o.onb_id, 'EMPLOYEE'), disc = cruxDisc_(o).filter(d => !d.resolved);
    return { onb_id: o.onb_id, req_id: o.req_id, name: o.subject_name, designation: o.designation, location: o.location, hiring_source: o.hiring_source || 'REQUISITION',
      joining_date: o.joining_date, open_issues: disc.length, blocking: disc.filter(d => d.blocking).length, stages: govStages_(o, pk), package_status: pk ? pk.status : '', email_status: pk ? pk.email_status : '' };
  });
}
function govDashboard_(ctx) {
  govReq_(ctx);
  const reqs = readAll_('Requests'), emps = govEmployees_(ctx), st = k => emps.filter(e => (e.stages.find(s => s.key === k) || {}).status === 'DONE').length;
  return { open_requisitions: reqs.filter(r => OPEN_PRE_APPROVAL.concat([ST.APPROVED, ST.SOURCING, ST.SCREENING, ST.INTERVIEWS, ST.OFFER_RELEASED]).indexOf(r.status) >= 0).length,
    pending_approvals: reqs.filter(r => OPEN_PRE_APPROVAL.indexOf(r.status) >= 0).length, md_direct: emps.filter(e => e.hiring_source === 'MD_DIRECT').length,
    recruitment_closed: st('RECRUITMENT'), docs_pending: emps.filter(e => (e.stages[1] || {}).status !== 'DONE').length,
    docs_generated: readAll_('Doc_Packages').filter(p => p.audience === 'EMPLOYEE').map(p => p.onb_id).filter((v, i, a) => a.indexOf(v) === i).length,
    docs_issued: st('DOCS_ISSUED'), acceptance_pending: emps.filter(e => (e.stages[1] || {}).status === 'DONE' && (e.stages[2] || {}).status !== 'DONE').length,
    onboarding_completed: st('ONBOARDING'), incomplete_records: emps.filter(e => e.open_issues || (e.stages[4] || {}).status !== 'DONE').length, employees: emps };
}

function govEmployee_(ctx, onbId) {
  govReq_(ctx);
  const o = onbRow_(onbId), req = o.req_id ? findById_('Requests', o.req_id) : null;
  const docs = readAll_('HR_Documents').filter(d => d.onb_id === onbId && d.package_id).map(d => ({ doc_id: d.doc_id, root_id: d.root_id, version: num_(d.version), type: d.doc_type, title: d.title,
    audience: d.audience, status: d.status, effective_date: d.effective_date, issued_at: d.issued_at, accepted_at: d.accepted_at, accepted_by: d.accepted_by, acceptance_method: d.acceptance_method,
    pdf_file_id: d.pdf_file_id, docx_file_id: d.docx_file_id, audit: (J_(d.fields, {}) || {}).audit || '', superseded_by: d.superseded_by, package_id: d.package_id }));
  const pkgs = readAll_('Doc_Packages').filter(p => p.onb_id === onbId).sort((a, b) => num_(b.version) - num_(a.version)).map(p => Object.assign({}, p, { _row: undefined, readiness: J_(p.readiness, {}), history: J_(p.history, []) }));
  const sal = salCurrent_(onbId), pk = govLatestPkg_(onbId, 'EMPLOYEE');
  const audit = readAll_('Activity_Log').filter(l => l.entity_id === onbId || (o.req_id && l.req_id === o.req_id) || docs.some(d => d.doc_id === l.entity_id)).slice(-200).reverse()
    .map(l => ({ at: l.at, by: l.actor_email, action: l.action, field: l.field, from: l.old_value, to: l.new_value, details: String(l.details || '').slice(0, 300) }));
  return { record: Object.assign({}, o, { _row: undefined, discrepancies: cruxDisc_(o), joining_date_evidence: J_(o.joining_date_evidence, []) }),
    requisition: req ? { req_id: req.req_id, status: req.status, request_type: req.request_type, closure_outcome: req.closure_outcome, override: (J_(req.special_instructions, {}) || {}).md_override || null } : null,
    approvals: req ? readAll_('Approvals').filter(x => x.req_id === req.req_id).map(x => ({ stage: x.stage, decision: x.decision, by: x.approver_name, comments: x.comments, at: x.at })) : [],
    salary: sal ? salView_(sal) : null, salary_versions: readAll_('Salary_Structures').filter(s => s.onb_id === onbId).map(salView_),
    documents: docs, packages: pkgs, stages: govStages_(o, pk), audit: audit, readiness: govReadiness_(o),
    crux: cruxMode_(o) ? { pack: cruxPackView_(o), role: cruxRoleFor_(o), skipped: !cruxPack_(o).sent_at && onbPackSkipped_(o) } : null, legacy: govLegacy_(o) };
}

/** Resolve or update a discrepancy/field with evidence (audited). key: JOINING_DATE | COMP_BASIS | PERSONAL_EMAIL | REPORTING_TO | GENDER | PF_PRIOR | <any discrepancy key> */
function govResolve_(ctx, onbId, a) {
  govReq_(ctx);
  const key = str_(a.key, 40), evidence = str_(a.evidence, 1000) || ('Entered by ' + (ctx.user && ctx.user.name || ctx.email) + ' in the app on ' + d_(now_()));
  return withLock_(() => {
    const o = onbRow_(onbId), patch = {}, disc = govDisc_(o), before = {};
    if (key === 'JOINING_DATE') { if (!/^\d{4}-\d{2}-\d{2}$/.test(str_(a.value))) throw new Error('Date must be YYYY-MM-DD.'); before.v = o.joining_date; Object.assign(patch, { joining_date: a.value, joining_date_status: 'CONFIRMED' }); }
    else if (key === 'COMP_BASIS') { const b = str_(a.value).toUpperCase(); if (['CTC', 'GROSS', 'NET'].indexOf(b) < 0) throw new Error('Choose CTC, GROSS or NET.'); before.v = o.comp_basis + ' ' + o.comp_amount;
      Object.assign(patch, { comp_basis: b, comp_amount: num_(a.amount) ? govAnnual_(a.amount, a.per) : num_(o.comp_amount), comp_status: 'AGREED_PENDING_PAYROLL' }); }
    else if (key === 'PERSONAL_EMAIL') { if (!isEmail_(a.value)) throw new Error('Not a valid email.'); before.v = o.personal_email; Object.assign(patch, { personal_email: String(a.value).toLowerCase(), subject_email: String(a.value).toLowerCase() }); }
    else if (key === 'REPORTING_TO') { before.v = o.reporting_to; Object.assign(patch, { reporting_to: str_(a.value, 200), reporting_to_email: str_(a.email, 120).toLowerCase() }); }
    else if (key === 'GENDER') { before.v = o.gender; const g = str_(a.value, 10).toUpperCase().charAt(0); if (['M', 'F'].indexOf(g) < 0) throw new Error('Choose male or female.'); patch.gender = g; }
    else if (key === 'WORK_STATE') { const st = str_(a.value, 5).toUpperCase(); if (!GOV_STATES_.some(x => x[0] === st)) throw new Error('Choose the state of work.'); before.v = o.work_state; patch.work_state = st; }
    else if (key === 'COMP') { const b = str_(a.value).toUpperCase(); if (['CTC', 'GROSS', 'NET'].indexOf(b) < 0) throw new Error('Choose whether the amount is CTC, gross or take-home.');
      const amt = govAnnual_(a.amount, a.per); before.v = o.comp_basis + ' ' + o.comp_amount; Object.assign(patch, { comp_basis: b, comp_amount: amt, comp_status: 'AGREED_PENDING_PAYROLL' }); a = Object.assign({}, a, { value: b + ' ₹' + amt + ' a year' }); }
    else if (key === 'PF_PRIOR') { before.v = o.pf_prior_member; patch.pf_prior_member = /^y/i.test(a.value) ? 'YES' : 'NO'; }
    else if (key === 'RECORDS_DONE') { before.v = o.stage_records; patch.stage_records = 'DONE'; }
    else if (key === 'POSITION') { const v = a.value || {}; before.v = o.department; if (str_(v.department)) patch.department = str_(v.department, 120);
      if (/^\d{4}-\d{2}-\d{2}$/.test(str_(v.joining_date))) Object.assign(patch, { joining_date: v.joining_date, joining_date_status: 'CONFIRMED' });
      if (str_(v.reporting_to)) Object.assign(patch, { reporting_to: str_(v.reporting_to, 200), reporting_to_email: str_(v.reporting_email, 120).toLowerCase() }); a = Object.assign({}, a, { value: 'position details: ' + Object.keys(patch).join(', ') }); }
    else if (key === 'ISSUE_TO') { if (!isEmail_(a.value)) throw new Error('Not a valid email.'); before.v = o.issue_email; patch.issue_email = String(a.value).toLowerCase(); }
    else if (key === 'DEPARTMENT') { before.v = o.department; if (str_(a.value)) patch.department = str_(a.value, 120); }
    else if (key === 'PARTICULARS') { before.v = 'particulars'; patch.particulars = JSON.stringify(govCleanParticulars_(o, a.value || {})); a = Object.assign({}, a, { value: 'employee particulars updated' }); }
    else if (key === 'SIGNATORY') { const s = govSignatoryChoice_(o, a.value); before.v = govSignatory_(o).name; patch.signatory = JSON.stringify(s); a = Object.assign({}, a, { value: s.name + ', ' + s.designation }); }
    disc.forEach(d => { if (d.key === key || (d.fields || []).indexOf(key) >= 0 || (key === 'JOINING_DATE' && d.key === 'JOINING_DATE_CONFLICT') || (key === 'COMP_BASIS' && d.key === 'COMP_BASIS_CONFLICT')
      || ((key === 'PERSONAL_EMAIL' || key === 'ISSUE_TO') && d.key === 'PERSONAL_EMAIL_MISSING') || (a.close && d.key === a.close)) { d.resolved = true; d.resolution = (a.value !== undefined ? String(a.value) + ' – ' : '') + evidence; d.resolved_by = ctx.email; d.resolved_at = now_(); } });
    patch.discrepancies = JSON.stringify(disc); patch.updated_at = now_();
    writeRow_('Onboarding', o, patch);
    if (key === 'JOINING_DATE') { try { reqSyncFromOnb_(ctx, o.req_id); } catch (e) { console.error('req sync', e); } }
    if (key === 'COMP' || (key === 'WORK_STATE' && !salCurrent_(onbId))) { try { if (num_(onbRow_(onbId).comp_amount)) govSalFromRecord_(ctx, onbId); } catch (e) { console.error('salary', e); } }
    audit_(ctx, 'GOV_RESOLVED', 'Onboarding', onbId, o.req_id, key, String(before.v === undefined ? '' : before.v).slice(0, 200), String(a.value === undefined ? 'resolved' : a.value).slice(0, 200), evidence);
    return govEmployee_(ctx, onbId);
  });
}

/**
 * The agreed salary is kept as a yearly figure. One given "a month" is multiplied by 12. A yearly figure under ₹36,000 (₹3,000 a month) is refused:
 * it is almost always a monthly salary typed into a yearly box (25-Dec: ₹10,000 a month saved as ₹10,000 a year gave a ₹929 gross).
 */
var SAL_MIN_ANNUAL_ = 36000;
function govAnnual_(amount, per) {
  const amt = Math.round(num_(amount)), monthly = String(per || '').toUpperCase() === 'MONTH';
  if (!(amt > 0)) throw new Error('Enter the amount.');
  const annual = monthly ? amt * 12 : amt, f = n => Number(n).toLocaleString('en-IN');
  if (annual < SAL_MIN_ANNUAL_) throw new Error('₹' + f(amt) + ' a ' + (monthly ? 'month' : 'year') + ' is only ₹' + f(Math.round(annual / 12)) + ' a month – ' + (monthly ? 'check the amount.' : 'if ₹' + f(amt) + ' is the monthly figure, choose "a month".'));
  return annual;
}
/**
 * HR changes a hire's agreed salary: the amount, what it is (take-home, gross or CTC) and whether it is a month or a year. It is saved as a new
 * salary-structure version (earlier versions kept; PF/TDS choices carried over), the record's agreed salary is updated, open salary questions are
 * closed, and – when asked – it is approved at once. a: { id, basis, amount, per: 'MONTH' | 'YEAR', effective_from, reason, approve }
 */
function govSalaryChange_(ctx, a) {
  requireRole_(ctx, ['HR', 'ADMIN', 'FINANCE']);
  a = a || {};
  const o0 = onbRow_(a.id), basis = str_(a.basis, 10).toUpperCase();
  if (o0.status === 'CANCELLED') throw new Error('This onboarding was cancelled.');
  if (['NET', 'GROSS', 'CTC'].indexOf(basis) < 0) throw new Error('Choose whether the amount is take-home, gross or CTC.');
  if (['MONTH', 'YEAR'].indexOf(String(a.per || '').toUpperCase()) < 0) throw new Error('Choose whether the amount is a month or a year.');
  const annual = govAnnual_(a.amount, a.per), reason = str_(a.reason, 300), had = num_(o0.comp_amount) > 0;
  if (had && !reason) throw new Error('Give the reason for the change – it goes in the history.');
  const eff = /^\d{4}-\d{2}-\d{2}$/.test(str_(a.effective_from)) ? a.effective_from : (o0.joining_date || today_());
  return withLock_(() => {
    const o = onbRow_(a.id), cur = salCurrent_(o.onb_id), before = had ? o.comp_basis + ' ₹' + num_(o.comp_amount) + ' a year' : '';
    const input = Object.assign({}, cur ? J_(cur.inputs, {}) : {}, { basis: basis, amount: annual, state: o.work_state || 'MH', gender: o.gender, effective_from: eff, pf_prior_member: o.pf_prior_member || '' });
    delete input.scenario;
    const chk = salaryCompute_(input), rc = chk.reconciliation || {}; // checked before anything is written
    if (a.approve && !(rc.check_ctc && rc.check_components)) throw new Error('The new structure does not reconcile – save it without "Approve now" and check it in the salary structure.');
    const sv = salSave_(ctx, { onb_id: o.onb_id, input: input });
    const disc = govDisc_(o), stamp = basis + ' ₹' + annual + ' a year – changed by ' + (ctx.user && ctx.user.name || ctx.email) + ' on ' + d_(now_()) + (reason ? ' (' + reason + ')' : '');
    disc.forEach(d => { if (!d.resolved && (d.key === 'COMP_MISSING' || d.key === 'COMP_BASIS_CONFLICT')) Object.assign(d, { resolved: true, resolution: stamp, resolved_by: ctx.email, resolved_at: now_() }); });
    writeRow_('Onboarding', o, { comp_basis: basis, comp_amount: annual, comp_status: 'AGREED_PENDING_PAYROLL', discrepancies: JSON.stringify(disc), updated_at: now_() });
    audit_(ctx, 'COMP_CHANGED', 'Onboarding', o.onb_id, o.req_id, 'comp', before, basis + ' ₹' + annual + ' a year', reason || 'Salary recorded');
    if (a.approve) salApprove_(ctx, sv.sal_id, reason || 'Approved when the salary was entered by ' + (ctx.user && ctx.user.name || ctx.email));
    const cm = cruxMode_(onbRow_(o.onb_id));
    return Object.assign(govEmployee_(ctx, o.onb_id), { pack_sent: cm && !!cruxPack_(onbRow_(o.onb_id)).sent_at });
  });
}

/** One blocking discrepancy as a question in the joining-details form. */
function govDecisionFor_(o, d) {
  const x = { key: d.key, text: d.text, type: 'text' };
  if (d.key === 'JOINING_DATE_CONFLICT') { x.type = 'date'; x.options = J_(o.joining_date_evidence, []).map(e => ({ value: e.date, label: longDate_(e.date), note: e.source })); }
  else if (d.key === 'COMP_BASIS_CONFLICT') { x.type = 'basis'; x.options = readAll_('Salary_Structures').filter(s => s.onb_id === o.onb_id).map(s => { const r = J_(s.result, {}), rc = r.reconciliation || {};
    return { value: s.basis, label: '₹' + Number(s.amount).toLocaleString('en-IN') + ' is ' + (s.basis === 'GROSS' ? 'annual gross' : 'annual CTC'), note: 'CTC ' + money_(rc.ctc_annual) + ' · gross ' + money_(r.gross_annual) + ' · take-home ' + money_(rc.take_home_monthly) + '/month' }; })
    .filter((v, i, a) => a.findIndex(z => z.value === v.value) === i); }
  else if (d.key === 'PERSONAL_EMAIL_MISSING') { x.type = 'email'; x.options = o.official_email ? [{ value: o.official_email, label: 'Use the official email ' + o.official_email + ' (employee has joined)' }] : []; }
  else if (d.key === 'REPORTING_TO') x.type = 'person';
  else if (d.key === 'JOINING_DATE_MISSING') x.type = 'date_input';
  else if (d.key === 'COMP_MISSING') x.type = 'comp';
  else if (d.key === 'GENDER') { x.type = 'choice'; x.options = [{ value: 'F', label: 'Female' }, { value: 'M', label: 'Male' }]; }
  else if (d.key === 'WORK_STATE') { x.type = 'choice'; x.options = GOV_STATES_.map(s => ({ value: s[0], label: s[1] })); }
  return x;
}
/** What blocks the joining pack, and the decisions HR still has to take (shown in the joining-details form). A hire whose HR-tool kit
 *  was already e-mailed has nothing left to send (null). */
function govReadiness_(o) { return cruxMode_(o) ? cruxReadiness_(o) : null; }
/** A hire whose HR-tool joining kit was e-mailed before new joiners moved to CRUX Policy (25-Dec-2026): what was sent, for the record. */
function govLegacy_(o) {
  if (!o || o.kind !== ONB_KIND.EMPLOYEE || o.payroll === 'BA' || cruxMode_(o)) return null;
  const pk = readAll_('Doc_Packages').filter(p => p.onb_id === o.onb_id && p.audience === 'EMPLOYEE' && p.email_status === 'SENT').sort((a, b) => num_(b.version) - num_(a.version))[0];
  return pk ? { pkg_id: pk.pkg_id, version: num_(pk.version), sent_at: pk.sent_at, sent_to: pk.email_to, sent_from: pk.email_from } : null;
}
/** HR chooses to send a CRUX Policy pack to a hire whose HR-tool kit already went (for example to correct it): the hire moves to CRUX Policy. */
function govToCrux_(ctx, a) {
  govReq_(ctx); a = a || {};
  const why = str_(a.reason, 300); if (!why) throw new Error('Give the reason for sending the CRUX Policy pack.');
  withLock_(() => {
    const o = onbRow_(a.id), lg = govLegacy_(o); if (!lg) throw new Error('This hire is already on CRUX Policy.');
    writeRow_('Onboarding', o, { crux_pack: JSON.stringify(Object.assign({}, cruxPack_(o), { opt_in: now_(), opt_in_by: ctx.email, opt_in_reason: why })), updated_at: now_() });
    audit_(ctx, 'MOVED_TO_CRUX', 'Onboarding', o.onb_id, o.req_id, 'joining_pack', 'HR-tool kit v' + lg.version, 'CRUX Policy', why);
  });
  return govEmployee_(ctx, a.id);
}

/** Apply HR's answers from the joining-details form in one go. a: { decisions:[{key,value,amount,email,evidence}], pf_applicable, tds_deduct, approve_salary, approval_note } */
function govFinalise_(ctx, onbId, a) {
  govReq_(ctx);
  if (!cruxMode_(onbRow_(onbId))) throw new Error('This hire\'s joining kit was already e-mailed from the HR tool – it stays on record. Use "Send the CRUX Policy pack instead" to send a new one.');
  const ev = str_(a.evidence, 500) || ('Decided by ' + ctx.user.name + ' in the issue dialog on ' + d_(now_()));
  (a.decisions || []).forEach(d => {
    const key = { JOINING_DATE_CONFLICT: 'JOINING_DATE', JOINING_DATE_MISSING: 'JOINING_DATE', COMP_BASIS_CONFLICT: 'COMP_BASIS', COMP_MISSING: 'COMP', PERSONAL_EMAIL_MISSING: 'ISSUE_TO' }[d.key] || d.key;
    govResolve_(ctx, onbId, { key: key, value: d.value, amount: d.amount, per: d.per, email: d.email, evidence: str_(d.evidence, 500) || ev, close: d.key });
    if (key === 'JOINING_DATE' || key === 'POSITION') { try { withLock_(() => reqSyncFromOnb_(ctx, onbRow_(onbId).req_id)); } catch (e) { console.error(e); } }
  });
  let o = onbRow_(onbId), sal = salCurrent_(onbId);
  const n0 = salLatest_(onbId), ci = sal ? J_(sal.inputs, {}) : {}, up = v => String(v || '').toUpperCase();
  const wasApproved = sal && sal.status === 'APPROVED' && (!n0 || n0.sal_id === sal.sal_id); // a newer salary still waiting for approval is not approved by a PF/TDS change
  if (sal && ((a.pf_applicable && up(a.pf_applicable) !== up(ci.pf_applicable)) || (a.tds_deduct && up(a.tds_deduct) !== up(ci.tds_deduct)) || (o.comp_basis && o.comp_basis !== 'CONFLICT' && o.comp_basis !== sal.basis))) {
    const base = readAll_('Salary_Structures').filter(s => s.onb_id === onbId && s.basis === o.comp_basis).sort((x, y) => num_(y.version) - num_(x.version))[0] || sal;
    const inp = Object.assign({}, J_(base.inputs, {}), { basis: o.comp_basis, amount: num_(o.comp_amount) || num_(base.amount), state: o.work_state, gender: o.gender,
      effective_from: o.joining_date || J_(base.inputs, {}).effective_from, pf_prior_member: o.pf_prior_member || '' });
    if (a.pf_applicable) inp.pf_applicable = String(a.pf_applicable).toUpperCase(); if (a.tds_deduct) inp.tds_deduct = String(a.tds_deduct).toUpperCase();
    delete inp.scenario;
    salSave_(ctx, { onb_id: onbId, input: inp }); sal = salCurrent_(onbId);
    sal = readAll_('Salary_Structures').filter(s => s.onb_id === onbId).sort((x, y) => num_(y.version) - num_(x.version))[0];
  }
  // A PF/TDS choice made here must reach the letter: the new structure replaces an approved one at once (same pay, new option), otherwise it is approved only when HR ticks approval.
  const newest = salLatest_(onbId); if (a.approve_salary && newest && newest.status === 'DRAFT') sal = newest; // a salary changed after approval: approve the newest version
  if (sal && sal.status !== 'APPROVED' && (a.approve_salary || wasApproved)) salApprove_(ctx, sal.sal_id, str_(a.approval_note, 300) || (wasApproved ? 'PF/TDS choice changed in the joining-details form by ' + ctx.user.name + '; replaces the approved structure' : 'Approved in the joining-details form by ' + ctx.user.name));
  return govPreflight_(ctx, onbId);
}
/* ---------------- Dates, folders, file names ---------------- */

const MONTHS_ = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function longDate_(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? m[3] + ' ' + MONTHS_[Number(m[2]) - 1] + ' ' + m[1] : ''; }


function govFolder_(o, sub) {
  let base; try { base = folder_('06_HR_Documents'); } catch (e) { ensureFolders_(); base = folder_('06_HR_Documents'); }
  const emp = childFolder_(childFolder_(childFolder_(base, 'Onboarding'), String((o.joining_date || today_()).slice(0, 4))), String(o.subject_name).replace(/[^\w .-]+/g, '').trim() + ' (' + o.onb_id + ')');
  return sub ? childFolder_(emp, sub) : emp;
}
function docFileNameGov_(o, key, ver, final) { return (o.subject_name.replace(/[^\w]+/g, '_') + '_' + ({ APPOINTMENT_PACK: 'Appointment_Letter', INTERNAL_FILE: 'Internal_HR_File', JOB_DESCRIPTION: 'Job_Description' }[key] || key) + '_v' + ver + (final ? '' : '_DRAFT')).slice(0, 120); }
/** What happens when HR clicks Send – shown before sending, with any decisions still to take. The pack comes from CRUX Policy. */
function govPreflight_(ctx, onbId) {
  govReq_(ctx);
  const o = onbRow_(onbId);
  if (!cruxMode_(o)) throw new Error(govLegacy_(o) ? 'This hire\'s joining kit was already e-mailed from the HR tool – it stays on record. Use "Send the CRUX Policy pack instead" to send a new one.' : 'Joining packs are for Company employees; a BA\'s employee gets the onboarding checklist only.');
  return cruxPreflight_(ctx, onbId);
}
/** Exactly what "Send" will e-mail – shown to HR before sending. Nothing is sent. */
function govMailPreview_(ctx, onbId) { govPreflight_(ctx, onbId); return cruxMailPreview_(ctx, onbId); }
function govSend_(ctx, onbId, a) { govPreflight_(ctx, onbId); return cruxSend_(ctx, onbId, a || {}); }
function govAccept_(ctx, docId, a) {
  govReq_(ctx);
  const method = str_(a.method, 40), ref = str_(a.ref, 500);
  if (['SIGNED_COPY', 'EMAIL_CONFIRMATION', 'IN_PERSON', 'E_SIGN'].indexOf(method) < 0) throw new Error('Choose how it was accepted.');
  if (!ref) throw new Error('Record the evidence (file name, email date, witness).');
  return withLock_(() => {
    const d = findById_('HR_Documents', docId); if (!d) throw new Error('Document not found.');
    if (!d.issued_at) throw new Error('Only an issued document can be accepted.');
    writeRow_('HR_Documents', d, { accepted_at: str_(a.date, 10) || today_(), accepted_by: d.subject_name, acceptance_method: method, acceptance_ref: ref, history: docHist_(d, ctx, 'ACCEPTED', d.status, d.status, method + ': ' + ref) });
    audit_(ctx, 'DOC_ACCEPTED', 'HR_Documents', docId, d.req_id, 'accepted_at', '', str_(a.date, 10) || today_(), method + ' – ' + ref);
    return govEmployee_(ctx, d.onb_id);
  });
}

/** Downloads: one document (PDF or Word), a package ZIP, or one combined internal ZIP for several employees. */
function govDownload_(ctx, a) {
  govReq_(ctx);
  let fid, name;
  if (a.doc_id) { const d = findById_('HR_Documents', a.doc_id); if (!d || !d.onb_id) throw new Error('Document not found.'); const word = a.format === 'DOCX' && d.docx_file_id;
    fid = word ? d.docx_file_id : d.pdf_file_id; const oo = findById_('Onboarding', d.onb_id) || { subject_name: d.subject_name, designation: '' }; name = docFileNameGov_({ subject_name: oo.subject_name || d.subject_name }, d.doc_type, d.version, d.status !== 'DRAFT') + (word ? '.docx' : '.pdf'); }
  else if (a.pkg_id) { const p = findById_('Doc_Packages', a.pkg_id); if (!p) throw new Error('Package not found.'); fid = p.zip_file_id; name = DriveApp.getFileById(fid).getName(); }
  else if (a.combined_internal) {
    const ids = (a.onb_ids && a.onb_ids.length ? a.onb_ids : readAll_('Onboarding').filter(o => o.hiring_source === 'MD_DIRECT').map(o => o.onb_id)), blobs = [];
    ids.forEach(id => { const o = onbRow_(id); [govLatestPkg_(id, 'INTERNAL'), govLatestPkg_(id, 'EMPLOYEE')].filter(Boolean).forEach(p => J_(p.doc_ids, []).forEach(did => { const d = findById_('HR_Documents', did);
      if (d && d.pdf_file_id) blobs.push(DriveApp.getFileById(d.pdf_file_id).getBlob().setName(o.subject_name.replace(/[^\w]+/g, '_') + '/' + docFileNameGov_(o, d.doc_type, d.version, d.status !== 'DRAFT') + '.pdf')); })); });
    if (!blobs.length) throw new Error('Nothing to download yet – generate the documents first.');
    name = 'Crux_HR_Combined_' + today_() + '.zip';
    fid = childFolder_(childFolder_(folder_('06_HR_Documents'), 'Onboarding'), 'Combined_Internal').createFile(Utilities.zip(blobs, name)).getId();
  } else throw new Error('Nothing selected.');
  audit_(ctx, 'GOV_DOWNLOAD', 'HR_Documents', a.doc_id || a.pkg_id || 'COMBINED', '', 'file', '', name);
  const b = DriveApp.getFileById(fid).getBlob();
  return { name: name, mime: b.getContentType(), base64: Utilities.base64Encode(b.getBytes()) };
}
/* ---------------- First implementation cases (management instruction of 09-Dec-2026) ---------------- */
/* The personal data of the first cases lives in a private Drive file of the app account, never in this (public) code. */
var GOV_CASES_FILE_ID = '1W2ryxQZSFG_Q9G9E5QY4SXQd1WEABRNu';
var GOV_CIN = 'U74999MH2015PTC271164'; // public MCA record: Crux Risk Management Private Limited, incorporated 21-Dec-2015, ROC Mumbai
var GOV_INSTRUCTION_ = 'On the instruction of the National Head – Risk Operations (HR function), 09-Dec-2026: "audit and review, keep updating them to get an audit score of 10/10 and approve". Approved as Admin after the automated audit.';
/** Recalculate every not-yet-approved salary structure of MD-directed records with the current engine (new versions; history kept). */
function govRecalcSalaries_(ctx) {
  const hr = hrCtx_(ctx), out = [];
  readAll_('Onboarding').filter(o => o.hiring_source === 'MD_DIRECT' && o.status !== 'CANCELLED').forEach(o => {
    const all = readAll_('Salary_Structures').filter(s => s.onb_id === o.onb_id).sort((a, b) => num_(b.version) - num_(a.version));
    if (all.some(s => s.status === 'APPROVED')) { out.push(o.subject_name + ': approved structure kept'); return; }
    const latestByBasis = {}; all.forEach(s => { if (!latestByBasis[s.basis]) latestByBasis[s.basis] = s; });
    const opts = [];
    Object.keys(latestByBasis).reverse().forEach(b => { const s = latestByBasis[b], inp = J_(s.inputs, {}); delete inp.lwf_applies; delete inp.epf_admin;
      const v = salSave_(hr, { onb_id: o.onb_id, input: inp }), r = salaryCompute_(inp);
      opts.push(b === 'GROSS' ? 'Annual gross ₹' + Number(inp.amount).toLocaleString('en-IN') + ' → CTC ' + money_(r.reconciliation.ctc_annual) + ' (employer PF added; company CTC model)' : 'CTC ₹' + Number(inp.amount).toLocaleString('en-IN') + ' → annual gross ' + money_(r.gross_annual)); });
    const disc = govDisc_(o); let ch = false;
    disc.forEach(d => { if (d.key === 'COMP_BASIS_CONFLICT' && !d.resolved && opts.length) { d.options = opts; ch = true; } });
    if (ch) writeRow_('Onboarding', findById_('Onboarding', o.onb_id), { discrepancies: JSON.stringify(disc) });
    out.push(o.subject_name + ': ' + Object.keys(latestByBasis).length + ' structure(s) recalculated');
  });
  return out.join('; ');
}
function govInstructionCtx_(ctx) { const c = hrCtx_(ctx); c.roles = ['HR', 'ADMIN']; return c; }
function govFirstCasesData_() {
  const id = setting_('GOV_CASES_FILE_ID') || GOV_CASES_FILE_ID;
  return J_(DriveApp.getFileById(id).getBlob().getDataAsString(), {}).cases || [];
}
/** One-time setup of 09-Dec-2026: statutory rules, the Company's CIN, the first two MD-directed cases and the decisions instructed that day. */
function govFirstCases_(ctx) {
  const hr = hrCtx_(ctx), adm = govInstructionCtx_(ctx), out = [];
  statSeed_(hr);
  if (!setting_('COMPANY_CIN')) { settingSave_(adm, 'COMPANY_CIN', GOV_CIN); out.push('CIN set'); }
  govFirstCasesData_().forEach(c => {
    if (readAll_('Onboarding').some(o => o.status !== 'CANCELLED' && String(o.subject_name).toLowerCase() === String(c.employee.name).toLowerCase())) { out.push(c.employee.name + ': already exists'); return; }
    const id = mdDirectCreate_(hr, c);
    const base = { state: c.employee.state, gender: c.employee.gender || '', effective_from: c.employee.joining_date || ((c.employee.joining_date_options || [])[1] || {}).date || today_() };
    if (c.employee.comp_basis === 'CONFLICT') {
      salSave_(hr, { onb_id: id, input: Object.assign({}, base, { basis: 'GROSS', amount: c.employee.comp_amount, basic_pct: 0.5, hra_pct: 0.5, scenario: 'Scenario 1 – the amount is annual gross (offer and revised draft)' }) });
      salSave_(hr, { onb_id: id, input: Object.assign({}, base, { basis: 'CTC', amount: c.employee.comp_amount, basic_pct: 0.5, hra_pct: 0.5, scenario: 'Scenario 2 – the amount is CTC (earlier addendum)' }) });
    } else salSave_(hr, { onb_id: id, input: Object.assign({}, base, { basis: c.employee.comp_basis, amount: c.employee.comp_amount }) });
    // decisions instructed on 09-Dec-2026: non-contract points closed with their source
    ['DOA_LIMIT', 'DEPARTMENT', 'JOINING_IN_PAST', 'INITIAL_LOCATION', 'PF_EARLIER_FIGURE'].forEach(k => { if (govDisc_(onbRow_(id)).some(d => d.key === k && !d.resolved))
      govResolve_(adm, id, { key: 'CLOSE', close: k, value: k === 'DEPARTMENT' ? c.employee.department : undefined, evidence: { DOA_LIMIT: 'Carried from the Branch Manager KRA decision-authority table (₹10,000).', DEPARTMENT: 'Department as stated in the management instruction.',
        JOINING_IN_PAST: 'Letter states the issue date and the effective joining date separately (no back-dating).', INITIAL_LOCATION: 'Stated in the appointment letter (clause 8).', PF_EARLIER_FIGURE: 'Superseded by the statutory salary engine (PF on the ₹25,000 ceiling).' }[k] + ' ' + GOV_INSTRUCTION_ }); });
    out.push(c.employee.name + ': created ' + onbRow_(id).req_id + ' / ' + id);
  });
  try { const lib = govLibraryAudit_(adm, true, GOV_INSTRUCTION_); out.push('Library audit: ' + lib.templates.filter(t => t.approved).length + ' templates and ' + lib.clauses.filter(c => c.approved).length + ' clauses approved; ' +
    lib.templates.filter(t => !t.approved).length + ' templates held'); } catch (e) { out.push('Library audit: ' + e.message); }
  return out.join('; ');
}
/* ---------------- The single HR journey: request → approvals → recruitment → onboarding → joining pack (CRUX Policy) → signed → checklist ---------------- */
/** a: { req } or { onb }. Returns the steps with their status and where each is handled. */
function journeyGet_(ctx, a) {
  govReq_(ctx);
  let req = a.req ? findById_('Requests', a.req) : null, onb = a.onb ? findById_('Onboarding', a.onb) : null;
  if (a.onb && !onb) throw new Error('Onboarding record not found.');
  if (!req && !onb) throw new Error('Nothing to show.');
  if (onb && !req && onb.req_id) req = findById_('Requests', onb.req_id);
  const onbs = req ? readAll_('Onboarding').filter(o => o.req_id === req.req_id && o.kind === ONB_KIND.EMPLOYEE && o.status !== 'CANCELLED') : [];
  if (!onb && onbs.length === 1) onb = onbs[0];
  const md = onb && onb.hiring_source === 'MD_DIRECT', st = req ? req.status : '';
  const approved = md || RECRUITMENT_STATUSES.indexOf(st) >= 0, recruited = md || ['OFFER_RELEASED', 'FILLED'].indexOf(st) >= 0 || !!onb;
  const ba = !!onb && onb.payroll === 'BA', cm = !!onb && !ba && cruxMode_(onb), cp = cm ? cruxPack_(onb) : {}, lg = onb && !ba && !cm ? govLegacy_(onb) : null;
  const audit = cm ? cruxChecks_(onb) : null, ok = k => audit && audit.checks.some(c => c.key === k && c.ok), note = ks => { if (!audit) return ''; const n = audit.checks.filter(c => ks.indexOf(c.key) >= 0 && !c.ok).map(c => c.note || c.label).join('; ').split(/;\s*|,\s*/).filter(x => x && !/^[A-Z_]{4,}$/.test(x.trim())); return n.length ? n.length + ' to fill in – click here' : ''; };
  const t = onb ? onbTally_(onb) : null, sent = cm ? !!cp.sent_at : !!lg, onbDone = !!t && /^COMPLETED/.test(t.status), DK = ['PARTICULARS', 'POSITION', 'COMP', 'PFTDS', 'SIGNATORY', 'OPEN'];   // counted fresh from the checklist
  const S = (key, label, done, cur, nt, where) => ({ key: key, label: label, status: done ? 'DONE' : cur ? 'CURRENT' : 'PENDING', note: done ? '' : nt || '', where: where });
  const detailsOk = !!lg || (audit && DK.every(ok)), roleOk = !!lg || (audit && ok('ROLE'));
  const skip = cm && !sent && !onbDone && onbPackSkipped_(onb), quiet = cm && !sent && (onbDone || skip);   // completed, or the letter settled on the checklist without a pack: nothing to chase
  const steps = [
    S('REQUEST', 'Request', md || (req && st !== 'DRAFT'), !req && !md, md ? 'MD-directed direct requirement' : '', 'jr-req'),
    S('APPROVALS', md ? 'Approvals (MD-directed)' : 'Approvals', approved, req && !approved, req && !approved ? 'With ' + (pendingNice_(req.pending_with) || 'the approver') : '', 'jr-req'),
    S('RECRUITMENT', 'Candidates', recruited, approved && !recruited, approved && !recruited ? (req && candSummary_(req.req_id)) || 'Add candidates' : '', 'jr-cand'),
    S('START', 'Selected', !!onb, recruited && !onb, recruited && !onb ? 'Start onboarding for the chosen candidate' : '', 'jr-start')
  ].concat(ba ? [] : lg ? [   // HR-tool kit e-mailed before 25-Dec-2026: on record
    S('DETAILS', 'Joining details', true, false, '', 'gov-sec-docs'),
    S('SENT', 'Kit e-mailed (HR tool)', true, false, '', 'gov-sec-docs')
  ] : [   // CRUX Policy makes the pack: role from CRUX Policy, the link e-mailed, signed online
    S('DETAILS', 'Joining details', detailsOk, onb && !detailsOk && !quiet, quiet ? '' : note(DK), 'gov-sec-docs'),
    S('ROLE', 'Role from CRUX Policy', roleOk, onb && !roleOk && !quiet, quiet || roleOk || !audit ? '' : (audit.checks.find(c => c.key === 'ROLE') || {}).note || '', 'crux-role'),
    S('SENT', 'Pack e-mailed', sent, onb && !sent && detailsOk && roleOk && !quiet, quiet ? (onbDone ? 'not sent – onboarding was completed without it' : 'not needed – settled on the checklist') : '', 'gov-sec-docs'),
    S('SIGNED', 'Signed in CRUX Policy', cp.status === 'signed', sent && cp.status !== 'signed', sent && cp.status !== 'signed' ? CRUX_ST_LABEL_[cp.status] || '' : '', 'gov-sec-docs')
  ]).concat([
    S('ONBOARDING', 'Checklist', onbDone, onb && !onbDone && (ba || sent || skip), t ? t.done + ' of ' + t.total + ' done' : '', 'jr-onb')
  ]);
  return { req: req ? { req_id: req.req_id, status: st, designation: req.designation, location: req.location, track: req.track, candidate: req.candidate_name || '', employment_type: req.employment_type, positions: num_(req.positions), left: Math.max(0, num_(req.positions) - onbs.length) } : null,
    onb: onb ? { onb_id: onb.onb_id, subject_name: onb.subject_name, designation: onb.designation, location: onb.location, kind: onb.kind, payroll: onb.payroll, status: t.status, percent: t.percent, md: md,
      todo: t.todo, done: t.done, total: t.total } : null,
    others: onbs.filter(o => !onb || o.onb_id !== onb.onb_id).map(o => ({ onb_id: o.onb_id, subject_name: o.subject_name })), steps: steps, current: (steps.find(x => x.status === 'CURRENT') || {}).key || '',
    // everything the page shows, in this one call (the browser no longer makes 4-5 calls one after another)
    data: a.with_data ? { req: req ? fullView_(ctx, getReq_(ctx, req.req_id)) : null, gov: onb && onb.payroll !== 'BA' ? govEmployee_(ctx, onb.onb_id) : null, onb: onb ? onbGet_(ctx, onb.onb_id) : null,
      cand: req && (md || RECRUITMENT_STATUSES.indexOf(st) >= 0 || recruited) ? (() => { try { return candList_(ctx, req.req_id); } catch (e) { return null; } })() : null } : null };
}

/**
 * The Hiring list: every hire in one place with ONE next step each (replaces the HR desk, the governance employee list and the
 * onboarding list for HR). Cheap per row – no document generation here.
 */
var HIRE_BUCKETS_ = [['APPROVAL', 'Waiting for approval'], ['RECRUIT', 'Recruiting'], ['DETAILS', 'Joining details & role to complete'], ['SEND', 'Joining pack to send'],
  ['CHECKLIST', 'Onboarding checklist open'], ['DONE', 'Done'], ['CLOSED', 'Closed / cancelled']];
function hiringList_(ctx) {
  govReq_(ctx);
  const reqs = readAll_('Requests').filter(r => r.status !== 'DRAFT'), onbs = readAll_('Onboarding').filter(o => o.kind === ONB_KIND.EMPLOYEE && o.status !== 'CANCELLED');
  const candSum = {}; uniq_(readAll_('Candidates').map(c => c.req_id)).forEach(id => candSum[id] = candSummary_(id));
  const person = o => {
    const blocking = cruxDisc_(o).filter(d => !d.resolved && d.blocking).length, ba = o.payroll === 'BA', cm = !ba && cruxMode_(o);
    const t = onbTally_(o), done = /^COMPLETED/.test(t.status);   // counted fresh from the checklist
    const sent = cm ? !!cruxPack_(o).sent_at : !ba, skip = cm && !sent && onbPackSkipped_(o), cr = cm && !done && !sent && !skip ? cruxChecks_(o) : null, crOk = cr && cr.score === cr.max;   // not on CRUX Policy = HR-tool kit already e-mailed
    const b = done ? 'DONE' : ba || sent || skip ? 'CHECKLIST' : crOk ? 'SEND' : 'DETAILS';
    const next = done ? 'Onboarding complete' : ba || sent || skip ? 'Checklist: ' + t.todo + ' to do (' + t.done + ' of ' + t.total + ' done)' :
      crOk ? 'E-mail the joining pack link (CRUX Policy)' : (blocking ? blocking + ' item(s) to decide, then ' : 'Complete the joining details and role, then ') + 'e-mail the CRUX Policy pack';
    return { onb_id: o.onb_id, name: o.subject_name, bucket: b, next: next, blocking: blocking, percent: t.percent, todo: t.todo, done: t.done, total: t.total, joining: o.joining_date || '', md: o.hiring_source === 'MD_DIRECT' };
  };
  const out = reqs.map(r => {
    const ps = onbs.filter(o => o.req_id === r.req_id).map(person), closed = ['CANCELLED', 'REJECTED', 'CLOSED_UNFILLED'].indexOf(r.status) >= 0;
    const approved = RECRUITMENT_STATUSES.indexOf(r.status) >= 0 && !closed, left = Math.max(0, num_(r.positions) - ps.length);
    const order = HIRE_BUCKETS_.map(x => x[0]);
    let bucket = closed ? 'CLOSED' : !approved ? (r.status === 'ON_HOLD' ? 'RECRUIT' : 'APPROVAL') : ps.length ? ps.map(x => x.bucket).sort((a, b) => order.indexOf(a) - order.indexOf(b))[0] : 'RECRUIT';
    if (approved && left > 0 && bucket === 'DONE' && r.status !== 'FILLED') bucket = 'RECRUIT';
    const next = closed ? ST_LABEL[r.status] : !approved ? statusLabel_(r) + (r.pending_with ? ' – ' + pendingNice_(r.pending_with).replace(/^[^:]+:\s*/, '') : '') :
      left > 0 && !ps.length ? (candSum[r.req_id] ? 'Recruiting – ' + candSum[r.req_id] : 'Recruiting – add candidates and schedule interviews') + ' (' + left + ' to fill)' : ps.length ? ps.map(x => x.name + ': ' + x.next).join(' · ') + (left > 0 && r.status !== 'FILLED' ? ' · ' + left + ' more to fill' : '') : 'Done';
    return { req_id: r.req_id, designation: r.designation, department: r.department, location: r.location, status: r.status, status_label: statusLabel_(r), positions: num_(r.positions), left: left,
      requester: r.requester_name || r.requester_email, submitted_at: r.submitted_at, people: ps, bucket: bucket, next: next, md: ps.some(x => x.md), tat: closed ? '' : tatState_(r) };
  }).filter(x => x.bucket !== 'CLOSED' || (Date.now() - new Date(x.submitted_at || 0).getTime()) < 120 * 864e5);
  const order = HIRE_BUCKETS_.map(x => x[0]);
  out.sort((a, b) => order.indexOf(a.bucket) - order.indexOf(b.bucket) || String(b.submitted_at).localeCompare(String(a.submitted_at)));
  return { buckets: HIRE_BUCKETS_.map(x => ({ key: x[0], label: x[1], n: out.filter(r => r.bucket === x[0]).length })), rows: out };
}
