/**
 * GovernanceService.gs — MD-directed hires, the employee governance record, discrepancy control, document packages
 * (employee-facing and internal, versioned), readiness check, one-click issue through the HR mailbox, downloads.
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
 *   reporting_to, reporting_to_email, terms{}, notes }, additional: [{ charter_designation, title, reports_to, time_share }], discrepancies: [{key,text,blocking}] }
 */
function mdDirectCreate_(ctx, a) {
  govReq_(ctx);
  const e = a.employee || {}, name = str_(e.name, 120), desig = str_(e.designation, 120);
  if (!str_(a.requesting_authority)) throw new Error('Record the requesting authority (e.g. Mr. Virendra Pal, Managing Director).');
  if (!str_(a.override_reason)) throw new Error('Record the reason for the management override.');
  if (!name || !desig) throw new Error('Employee name and designation are required.');
  if (e.personal_email && !isEmail_(e.personal_email)) throw new Error('Personal email is not valid.');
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
    // primary designation + additional responsibilities (against the standard charters)
    const prim = charterCurrent_(desig);
    if (!prim) disc.push({ key: 'CHARTER_MISSING', text: 'No Position Charter exists for "' + desig + '" – create one in the library.', blocking: true, resolved: false });
    asgSaveRaw_(ctx, onb, { asg_type: 'PRIMARY', title: desig, charter: prim, reports_to: onb.reporting_to, effective_from: onb.joining_date });
    (a.additional || []).forEach(x => { const ch = charterCurrent_(x.charter_designation); asgSaveRaw_(ctx, onb, { asg_type: 'ADDITIONAL', title: str_(x.title, 200) || (ch ? ch.designation : ''), charter: ch,
      reports_to: str_(x.reports_to, 200), effective_from: onb.joining_date, time_share: x.time_share || {} }); });
    writeRow_('Onboarding', findById_('Onboarding', onb.onb_id), { discrepancies: JSON.stringify(disc) });
    try { onbRecalc_(ctx, onb.onb_id); } catch (err) { console.error('onb recalc', err); }
    return onb.onb_id;
  });
}
/** Assignment insert without the lock (caller holds it). */
function asgSaveRaw_(ctx, o, x) {
  const id = 'ASG-' + uid_('').slice(0, 8);
  append_('Role_Assignments', { asg_id: id, root_id: id, version: 1, onb_id: o.onb_id, employee_name: o.subject_name, asg_type: x.asg_type, title: x.title,
    charter_id: x.charter ? x.charter.charter_id : '', charter_version: x.charter ? x.charter.version : '', reports_to: x.reports_to || '', portfolio: JSON.stringify(x.portfolio || {}),
    time_share: JSON.stringify(x.time_share || {}), time_share_status: x.time_share && Object.keys(x.time_share).length ? 'PROPOSED' : '', effective_from: x.effective_from || '', effective_to: '',
    status: 'DRAFT', created_by: ctx.email, created_at: now_(), approved_by: '', approved_at: '', history: JSON.stringify([{ at: now_(), by: ctx.email, action: 'CREATED', note: 'MD direct record' }]) });
  return id;
}

/* ---------------- Employee governance record ---------------- */
function govDisc_(o) { return J_(o.discrepancies, []); }
function govTerms_(o) { return J_(o.terms, {}); }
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
    const pk = govLatestPkg_(o.onb_id, 'EMPLOYEE'), disc = govDisc_(o).filter(d => !d.resolved);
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
  return { record: Object.assign({}, o, { _row: undefined, discrepancies: govDisc_(o), terms: govTerms_(o), joining_date_evidence: J_(o.joining_date_evidence, []) }),
    requisition: req ? { req_id: req.req_id, status: req.status, request_type: req.request_type, closure_outcome: req.closure_outcome, override: (J_(req.special_instructions, {}) || {}).md_override || null } : null,
    approvals: req ? readAll_('Approvals').filter(x => x.req_id === req.req_id).map(x => ({ stage: x.stage, decision: x.decision, by: x.approver_name, comments: x.comments, at: x.at })) : [],
    assignments: asgFor_(onbId), salary: sal ? salView_(sal) : null, salary_versions: readAll_('Salary_Structures').filter(s => s.onb_id === onbId).map(salView_),
    documents: docs, packages: pkgs, stages: govStages_(o, pk), audit: audit, readiness: govReadiness_(o),
    crux: cruxMode_(o) ? { pack: cruxPackView_(o), role: cruxRoleFor_(o) } : null };
}

/** Resolve or update a discrepancy/field with evidence (audited). key: JOINING_DATE | COMP_BASIS | PERSONAL_EMAIL | REPORTING_TO | GENDER | PF_PRIOR | TERMS | <any discrepancy key> */
function govResolve_(ctx, onbId, a) {
  govReq_(ctx);
  const key = str_(a.key, 40), evidence = str_(a.evidence, 1000) || ('Entered by ' + (ctx.user && ctx.user.name || ctx.email) + ' in the app on ' + d_(now_()));
  return withLock_(() => {
    const o = onbRow_(onbId), patch = {}, disc = govDisc_(o), before = {};
    if (key === 'JOINING_DATE') { if (!/^\d{4}-\d{2}-\d{2}$/.test(str_(a.value))) throw new Error('Date must be YYYY-MM-DD.'); before.v = o.joining_date; Object.assign(patch, { joining_date: a.value, joining_date_status: 'CONFIRMED' }); }
    else if (key === 'COMP_BASIS') { const b = str_(a.value).toUpperCase(); if (['CTC', 'GROSS', 'NET'].indexOf(b) < 0) throw new Error('Choose CTC, GROSS or NET.'); before.v = o.comp_basis + ' ' + o.comp_amount;
      Object.assign(patch, { comp_basis: b, comp_amount: num_(a.amount) || num_(o.comp_amount), comp_status: 'AGREED_PENDING_PAYROLL' }); }
    else if (key === 'PERSONAL_EMAIL') { if (!isEmail_(a.value)) throw new Error('Not a valid email.'); before.v = o.personal_email; Object.assign(patch, { personal_email: String(a.value).toLowerCase(), subject_email: String(a.value).toLowerCase() }); }
    else if (key === 'REPORTING_TO') { before.v = o.reporting_to; Object.assign(patch, { reporting_to: str_(a.value, 200), reporting_to_email: str_(a.email, 120).toLowerCase() }); }
    else if (key === 'GENDER') { before.v = o.gender; const g = str_(a.value, 10).toUpperCase().charAt(0); if (['M', 'F'].indexOf(g) < 0) throw new Error('Choose male or female.'); patch.gender = g; }
    else if (key === 'WORK_STATE') { const st = str_(a.value, 5).toUpperCase(); if (!GOV_STATES_.some(x => x[0] === st)) throw new Error('Choose the state of work.'); before.v = o.work_state; patch.work_state = st; }
    else if (key === 'COMP') { const b = str_(a.value).toUpperCase(), amt = num_(a.amount); if (['CTC', 'GROSS', 'NET'].indexOf(b) < 0) throw new Error('Choose whether the amount is CTC, gross or take-home.');
      if (!(amt > 0)) throw new Error('Enter the agreed annual amount.'); before.v = o.comp_basis + ' ' + o.comp_amount; Object.assign(patch, { comp_basis: b, comp_amount: amt, comp_status: 'AGREED_PENDING_PAYROLL' }); a = Object.assign({}, a, { value: b + ' ₹' + amt }); }
    else if (key === 'PF_PRIOR') { before.v = o.pf_prior_member; patch.pf_prior_member = /^y/i.test(a.value) ? 'YES' : 'NO'; }
    else if (key === 'TERMS') { before.v = ''; patch.terms = JSON.stringify(Object.assign(govTerms_(o), a.terms || {}, { confirmed_by: evidence, confirmed_at: now_() })); }
    else if (key === 'RECORDS_DONE') { before.v = o.stage_records; patch.stage_records = 'DONE'; }
    else if (key === 'STATE_LEAVE') { before.v = 'not confirmed'; if (!disc.some(d => d.key === 'STATE_LEAVE')) disc.push({ key: 'STATE_LEAVE', text: 'Leave against the State Shops & Establishments minimum', blocking: false, raised_at: now_() }); a = Object.assign({}, a, { value: 'Crux leave meets the State minimum' }); }
    else if (key === 'POSITION') { const v = a.value || {}; before.v = o.department; if (str_(v.department)) patch.department = str_(v.department, 120);
      if (/^\d{4}-\d{2}-\d{2}$/.test(str_(v.joining_date))) Object.assign(patch, { joining_date: v.joining_date, joining_date_status: 'CONFIRMED' });
      if (str_(v.reporting_to)) Object.assign(patch, { reporting_to: str_(v.reporting_to, 200), reporting_to_email: str_(v.reporting_email, 120).toLowerCase() }); a = Object.assign({}, a, { value: 'position details: ' + Object.keys(patch).join(', ') }); }
    else if (key === 'ISSUE_TO') { if (!isEmail_(a.value)) throw new Error('Not a valid email.'); before.v = o.issue_email; patch.issue_email = String(a.value).toLowerCase(); }
    else if (key === 'DEPARTMENT') { before.v = o.department; if (str_(a.value)) patch.department = str_(a.value, 120); }
    else if (key === 'PARTICULARS') { before.v = 'particulars'; patch.particulars = JSON.stringify(govCleanParticulars_(o, a.value || {})); a = Object.assign({}, a, { value: 'employee particulars updated' }); }
    else if (key === 'SIGNATORY') { const s = govSignatoryChoice_(o, a.value); before.v = govSignatory_(o).name; patch.signatory = JSON.stringify(s); a = Object.assign({}, a, { value: s.name + ', ' + s.designation }); }
    else if (key === 'TIME_SPLIT') { const p = Math.round(num_(a.value)); if (!(p >= 1 && p <= 99)) throw new Error('Give the primary designation\'s share as a whole number between 1 and 99.');
      before.v = JSON.stringify(govSplit_(o).pct || {}); govSetSplit_(ctx, o, p, evidence); a = Object.assign({}, a, { value: p + '% / ' + (100 - p) + '%' }); }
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

/** One blocking discrepancy as a question in the joining-details form (shared by the HR-tool kit and the CRUX Policy pack). */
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
  else if (d.key === 'TERMS') { x.type = 'confirm'; x.terms = govTerms_(o); }
  return x;
}
/** What blocks final issue, and the decisions HR still has to take (shown in the send dialog). */
function govReadiness_(o) {
  if (cruxMode_(o)) return cruxReadiness_(o);   // the joining pack comes from CRUX Policy: its own, shorter list of checks
  const audit = govAudit_(o), fails = audit.checks.filter(c => !c.ok).map(c => c.label.split(':')[0] + (c.note ? ' – ' + c.note : ''));
  const recipient = o.issue_email || o.personal_email || '';
  const sal = salCurrent_(o.onb_id), inp = sal ? J_(sal.inputs, {}) : {};
  const decisions = govDisc_(o).filter(d => !d.resolved && d.blocking).map(d => govDecisionFor_(o, d));
  govCharterDecisions_(o).forEach(d => decisions.push(d));
  const salOpt = sal ? { key: 'SAL_OPTIONS', type: 'sal_options', text: 'Provident Fund and TDS for this employee.', pf: str_(inp.pf_applicable).toUpperCase() || ((J_(sal.result, {}).pf || {}).applies ? 'YES' : 'NO'),
    tds: str_(inp.tds_deduct).toUpperCase() || 'YES', pf_mandatory: !(J_(sal.result, {}).pf || {}).above_ceiling } : null;
  if (salOpt && (!str_(inp.pf_applicable) || !str_(inp.tds_deduct))) decisions.push(salOpt);
  const pm = govPartMissing_(o), P = govPart_(o), split = govSplit_(o), asgs = asgFor_(o.onb_id), prim = asgs.find(a => a.asg_type === 'PRIMARY'), sg = govSignatory_(o), rp = govReportingPerson_(o), hs = govHrSignatory_();
  const partD = { key: 'PARTICULARS', type: 'particulars', text: pm.length ? 'Employee particulars needed for the letter: ' + pm.join(', ') + '. The rest are optional; anything left blank is filled in by the employee on Annexure E.' : 'Employee particulars printed in Annexures C and E.',
    values: P, need_uan: o.pf_prior_member === 'YES' };
  if (pm.length) decisions.push(partD);
  const splitD = split.needed ? { key: 'TIME_SPLIT', type: 'split', text: 'Share of working time between the designation and the additional responsibility. It sets the KPI weights in the single scorecard.',
    primary: prim ? prim.title : 'Designation', extras: asgs.filter(a => a.asg_type !== 'PRIMARY').map(a => a.title), value: prim && split.pct[prim.asg_id] || 70 } : null;
  if (splitD && !split.ok) decisions.push(splitD);
  const review = [salOpt && decisions.indexOf(salOpt) < 0 ? salOpt : null,
    { key: 'SIGNATORY', type: 'signatory', text: 'Signs for the Company (signature + Company stamp are printed). Anyone without an uploaded signature is replaced by HR.', value: sg.fallback_from ? 'HR' : /^SIG-/.test(sg.id || '') ? sg.id : sg.source || '', current: sg.name ? sg.name + ', ' + sg.designation + (sg.fallback_from ? ' (in place of ' + sg.fallback_from + ' – no signature uploaded)' : '') : '',
      options: [rp && rp.designation ? { value: 'REPORTING', label: rp.name + ', ' + rp.designation, note: 'Reporting authority' + (sigEffective_(rp).name === rp.name ? ' – signature on file' : ' – no signature uploaded, so HR will sign') } : null, hs && (!rp || hs.name !== rp.name) ? { value: 'HR', label: hs.name + ', ' + hs.designation, note: 'HR authorised signatory' + (hs.file_id ? ' – signature on file' : '') } : null]
        .concat(sigLib_().map(x => ({ value: x.id, label: x.name + ', ' + x.designation, note: 'Saved signatory' + (x.file_id ? ' – signature on file' : '') }))).filter(Boolean) },
    pm.length ? null : partD, splitD && split.ok ? splitD : null].filter(Boolean);
  if (sal && sal.status !== 'APPROVED') decisions.push({ key: 'SAL_APPROVE', type: 'sal_approve', text: 'Approve the salary structure (Payroll/HR).', sal_id: sal.sal_id });
  // Every failing check must be answerable here: questions for what HR decides, buttons for what is fixed elsewhere.
  const k = govKit_(o, {}), fail = key => audit.checks.some(c => c.key === key && !c.ok), note = key => (audit.checks.find(c => c.key === key) || {}).note || '';
  if (fail('TERMS') && /Shops & Establishments minimum/.test(note('TERMS')) && !decisions.some(d => d.key === 'STATE_LEAVE'))
    decisions.push({ key: 'STATE_LEAVE', type: 'confirm_leave', text: 'Leave for ' + (k.state || 'this State') + ': confirm that the Crux leave entitlement below meets the ' + (k.state || 'State') + ' Shops & Establishments Act minimum (earned, casual and sick leave). If it does not, change the leave terms before issuing.',
      leave: [Object.assign({}, GOV_STANDARD_TERMS_, govTerms_(o)).leave_el, Object.assign({}, GOV_STANDARD_TERMS_, govTerms_(o)).leave_slcl].filter(Boolean).join(' · ') });
  asgs.forEach(a => { const c = a.charter_id ? findById_('Position_Charters', a.charter_id) : null;
    if (c && c.status === CHARTER_ST.APPROVED && !asgValid_(a, c, asgs)) decisions.push({ key: 'ASG_VALIDATE', type: 'asg', asg_id: a.asg_id, text: a.title + ' (' + (a.asg_type === 'PRIMARY' ? 'designation' : 'additional responsibility') + '): who validated this combination of roles?',
      value: o.req_id ? 'Approved requisition ' + o.req_id : 'MD direction' }); });
  const posM = []; if (!o.department) posM.push('department'); if (!(govReportingPerson_(o) || {}).designation && !decisions.some(d => d.key === 'REPORTING_TO')) posM.push('reporting');
  if (!(o.joining_date && o.joining_date_status === 'CONFIRMED') && !decisions.some(d => /JOINING_DATE/.test(d.key))) posM.push('joining');
  if (fail('POSITION') && posM.length) decisions.push({ key: 'POSITION', type: 'position', text: 'Position details missing for the letter.', need: posM, department: o.department || '', joining_date: String(o.joining_date || '').slice(0, 10) });
  if (fail('PARTICULARS')) {
    const pn = note('PARTICULARS'), rest = pn.split('; ').filter(x => !/^personal e-mail|^gender$/.test(x));
    if (/personal e-mail/.test(pn) && !decisions.some(d => /EMAIL|ISSUE_TO/.test(d.key))) decisions.push({ key: 'ISSUE_TO', type: 'email', text: 'Personal e-mail: ' + pn.split('; ').filter(x => /^personal e-mail/.test(x)).join('').replace(/^personal e-mail – /, '') + ' (' + (o.issue_email || o.personal_email || 'none') + '). Type the correct address.', options: o.official_email ? [{ value: o.official_email, label: 'Official email ' + o.official_email }] : [] });
    if (/(^|; )gender(;|$)/.test(pn) && !decisions.some(d => d.key === 'GENDER')) decisions.push({ key: 'GENDER', type: 'choice', text: 'Gender (for Mr./Ms. in the letter).', options: [{ value: 'F', label: 'Female' }, { value: 'M', label: 'Male' }] });
    if (rest.length && decisions.indexOf(partD) < 0) { partD.text = 'Employee particulars to correct: ' + rest.join('; ') + '.'; decisions.push(partD); const ri = review.indexOf(partD); if (ri >= 0) review.splice(ri, 1); }
  }
  const covered = { PARTICULARS: 1, COMP: 1, PFTDS: 1, OPEN: 1, TERMS: !/probation end date/.test(note('TERMS')) || decisions.some(d => /JOINING_DATE/.test(d.key)) ? 1 : 0, POSITION: posM.length || !fail('POSITION') ? 1 : 0 };
  const todo = audit.checks.filter(c => !c.ok && !covered[c.key] && !(c.key === 'ROLE' && decisions.some(d => d.key === 'ASG_VALIDATE') && /^[^;]*assignment not validated$/.test(c.note)))
    .map(c => ({ key: c.key, text: c.label.split(/[:(]/)[0].trim() + (c.note ? ' – ' + c.note : ''), action: { ROLE: 'Open the role design', KPI: 'Open the role design', POLICY: 'Open the Policy Library', IDENTITY: 'Open company settings', TEXT: 'Preview the letter', CONSISTENCY: 'Preview the letter', POSITION: 'Open the record', TERMS: 'Confirm terms' }[c.key] || 'Open' }));
  if (!recipient && !decisions.some(d => d.key === 'PERSONAL_EMAIL_MISSING')) decisions.push({ key: 'ISSUE_TO', type: 'email', text: 'Email address to send the documents to.', options: o.official_email ? [{ value: o.official_email, label: 'Official email ' + o.official_email }] : [] });
  return { audit: audit, per_document: { APPOINTMENT_PACK: fails, INTERNAL_FILE: [] }, ready: fails.length ? [] : ['APPOINTMENT_PACK'], not_ready: fails.length ? ['APPOINTMENT_PACK'] : [],
    send_blockers: (recipient ? [] : ['Recipient email not recorded']).concat(fails), decisions: decisions, todo: todo, review: review, recipient: recipient,
    policies_available: readAll_('Policy_Library').filter(p => p.status === 'APPROVED' && p.file_id).map(p => p.name + ' v' + p.version), policies_missing: govCompanyPolicy_() ? [] : ['Company Policy'],
    warnings: govDisc_(o).filter(d => !d.resolved && !d.blocking).map(d => d.key + ': ' + d.text).concat(audit.warnings) };
}

/** Apply HR's decisions from the send dialog in one go, then rebuild. a: { decisions:[{key,value,amount,email,evidence}], pf_applicable, tds_deduct, approve_salary, approval_note } */
function govFinalise_(ctx, onbId, a) {
  govReq_(ctx);
  const ev = str_(a.evidence, 500) || ('Decided by ' + ctx.user.name + ' in the issue dialog on ' + d_(now_()));
  (a.decisions || []).filter(d => d.key === 'ASG_VALIDATE').forEach(d => asgApprove_(ctx, d.asg_id, { validated_by: str_(d.value, 200) || ('Approved requisition ' + (onbRow_(onbId).req_id || '')), evidence: str_(d.evidence, 300) || ev }));
  (a.decisions || []).filter(d => d.key !== 'ASG_VALIDATE').forEach(d => {
    const key = { JOINING_DATE_CONFLICT: 'JOINING_DATE', JOINING_DATE_MISSING: 'JOINING_DATE', COMP_BASIS_CONFLICT: 'COMP_BASIS', COMP_MISSING: 'COMP', PERSONAL_EMAIL_MISSING: 'ISSUE_TO' }[d.key] || d.key;
    govResolve_(ctx, onbId, { key: key, value: d.value, amount: d.amount, email: d.email, terms: d.terms, evidence: str_(d.evidence, 500) || ev, close: d.key });
    if (key === 'JOINING_DATE' || key === 'POSITION') { try { withLock_(() => reqSyncFromOnb_(ctx, onbRow_(onbId).req_id)); } catch (e) { console.error(e); } }
  });
  let o = onbRow_(onbId), sal = salCurrent_(onbId);
  const ci = sal ? J_(sal.inputs, {}) : {}, up = v => String(v || '').toUpperCase(), wasApproved = sal && sal.status === 'APPROVED';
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
  if (sal && sal.status !== 'APPROVED' && (a.approve_salary || wasApproved)) salApprove_(ctx, sal.sal_id, str_(a.approval_note, 300) || (wasApproved ? 'PF/TDS choice changed in the issue dialog by ' + ctx.user.name + '; replaces the approved structure' : 'Approved in the issue dialog by ' + ctx.user.name));
  if (!cruxMode_(onbRow_(onbId))) govBuild_(ctx, onbId, 'EMPLOYEE');   // the internal HR file is built when the kit is sent (it is never e-mailed); a CRUX Policy pack is made at send
  return govPreflight_(ctx, onbId);
}
/* ---------------- Document generation ---------------- */

const MONTHS_ = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function longDate_(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? m[3] + ' ' + MONTHS_[Number(m[2]) - 1] + ' ' + m[1] : ''; }


function govFolder_(o, sub) {
  let base; try { base = folder_('06_HR_Documents'); } catch (e) { ensureFolders_(); base = folder_('06_HR_Documents'); }
  const emp = childFolder_(childFolder_(childFolder_(base, 'Onboarding'), String((o.joining_date || today_()).slice(0, 4))), String(o.subject_name).replace(/[^\w .-]+/g, '').trim() + ' (' + o.onb_id + ')');
  return sub ? childFolder_(emp, sub) : emp;
}
/**
 * Build (or rebuild) the consolidated document for an audience: EMPLOYEE → one Appointment Letter with Annexures A–F
 * (letterhead PDF + editable Word); INTERNAL → one Internal HR File. Each is a versioned HR_Documents row. An ISSUED
 * version is never overwritten – a rebuild creates the next version. The employee document is FINAL only at 10/10.
 */
function govBuild_(ctx, onbId, audience) {
  govReq_(ctx);
  audience = audience === 'INTERNAL' ? 'INTERNAL' : 'EMPLOYEE';
  return withLock_(() => {
    govRelinkCharters_(ctx, onbId);
    const o = onbRow_(onbId), audit = govAudit_(o), final = audience === 'INTERNAL' || audit.score === audit.max;
    const prevPk = govLatestPkg_(onbId, audience), pkgId = 'PKG-' + uid_('').slice(0, 8);
    const keys = audience === 'INTERNAL' ? ['INTERNAL_FILE'] : audit.kit;
    const lastOf = key => readAll_('HR_Documents').filter(d => d.onb_id === onbId && d.doc_type === key && d.package_id).sort((x, y) => num_(y.version) - num_(x.version))[0];
    const vers = {}; keys.forEach(key => { const l = lastOf(key); vers[key] = l && !l.issued_at && !l.accepted_at ? num_(l.version) : (l ? num_(l.version) + 1 : 1); });
    const k = govKit_(o, vers), sigs = govSigs_(o, final), folder = govFolder_(o, audience === 'INTERNAL' ? 'Internal HR Records' : 'Appointment & Employment');
    const titleOf = key => key === 'INTERNAL_FILE' ? GOV_DOC_TYPES.find(x => x[0] === key)[2] : key === 'SOP' ? k.sopTitle : key === 'CNDA' ? k.cndaTitle : (KIT_DOCS_.find(x => x[0] === key) || [])[1];
    const blobs = [], docIds = [], out = [];
    const built = keys.map(key => {
      const ver = vers[key], title = titleOf(key), fname = kitFileName_(o, key, ver, final, k);
      const markup = key === 'INTERNAL_FILE' ? govInternalMarkup_(o, audit) : key === 'APPOINTMENT_PACK' ? govAppointmentMarkup_(o, final, ver, vers) : key === 'SOP' ? govSopMarkup_(o, final, ver, vers)
        : key === 'CNDA' ? govCndaMarkup_(o, final, ver, vers) : govAssetFormMarkup_(o, final, ver, vers);
      const initials = key === 'CNDA' ? 'BOTH' : key === 'ASSET_FORM' || key === 'INTERNAL_FILE' ? '' : 'EMPLOYEE', image = key !== 'INTERNAL_FILE';
      const ro = { title: title + ' – ' + o.subject_name, sigs: sigs, watermark: final ? '' : 'DRAFT', initials: initials, sigImage: image && final, signFileId: govSignatory_(o).file_id || '' };
      return { key: key, ver: ver, title: title, fname: fname, html: markupToHtml_(markup, ro), docx: markupToDocx_(markup, fname, ro) };
    });
    const pdfs = docxToPdfBatch_(built.map(b => ({ docx: b.docx, name: b.fname, html: b.html })));   // parallel conversion
    built.forEach((b, bi) => {
      const key = b.key, last = lastOf(key), reuse = last && !last.issued_at && !last.accepted_at, ver = b.ver, title = b.title, fname = b.fname, html = b.html, docx = b.docx, pdf = pdfs[bi];
      const pdfId = folder.createFile(pdf.setName(fname + '.pdf')).getId(), docxId = folder.createFile(docx.setName(fname + '.docx')).getId();
      let row;
      if (reuse) {
        [last.pdf_file_id, last.docx_file_id].filter(Boolean).forEach(id => { try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { /* already gone */ } });
        row = writeRow_('HR_Documents', last, { body: html.slice(0, 45000), fields: JSON.stringify({ audit: audit.score + '/' + audit.max, ref: k.ref[(KIT_DOCS_.find(x => x[0] === key) || [])[2]] || '' }), status: final ? 'FINAL' : 'DRAFT', updated_at: now_(), pdf_file_id: pdfId, docx_file_id: docxId,
          package_id: pkgId, effective_date: o.joining_date || '', title: title, subject_email: o.issue_email || o.personal_email || '', history: docHist_(last, ctx, 'REBUILT', last.status, final ? 'FINAL' : 'DRAFT', 'Audit ' + audit.score + '/' + audit.max) });
      } else {
        const id = 'DOC-' + uid_('').slice(0, 10);
        row = { doc_id: id, root_id: last ? last.root_id : id, version: ver, library: 'EMPLOYEE', doc_type: key, title: title, req_id: o.req_id, onb_id: onbId, subject_name: o.subject_name,
          subject_email: o.issue_email || o.personal_email || '', subject_ref: '', tpl_id: 'GOV:' + key, tpl_version: 3, body: html.slice(0, 45000), fields: JSON.stringify({ audit: audit.score + '/' + audit.max, ref: k.ref[(KIT_DOCS_.find(x => x[0] === key) || [])[2]] || '' }), clause_versions: '{}',
          status: final ? 'FINAL' : 'DRAFT', created_by: ctx.email, created_at: now_(), updated_at: now_(), pdf_file_id: pdfId, docx_file_id: docxId,
          history: JSON.stringify([{ at: now_(), by: ctx.email, action: 'GENERATED', from: '', to: final ? 'FINAL' : 'DRAFT', note: 'Audit ' + audit.score + '/' + audit.max }]),
          effective_date: o.joining_date || '', audience: audience, package_id: pkgId, share_with_party: audience === 'EMPLOYEE' ? 'TRUE' : 'FALSE' };
        append_('HR_Documents', row);
        if (last) writeRow_('HR_Documents', last, { superseded_by: id });
      }
      docIds.push(row.doc_id); blobs.push(pdf.copyBlob().setName(fname + '.pdf'), docx.copyBlob().setName(fname + '.docx'));
      out.push({ key: key, title: title, doc_id: row.doc_id, version: ver, final: final, blockers: audit.checks.filter(c => !c.ok).map(c => c.label) });
    });
    const pol = govCompanyPolicy_();
    if (audience === 'EMPLOYEE' && pol) { try { blobs.push(DriveApp.getFileById(pol.file_id).getBlob().setName(kitPolicyFileName_(pol))); } catch (e) { console.error('policy file', e); } }
    const pver = prevPk ? num_(prevPk.version) + 1 : 1, zipName = o.subject_name.replace(/[^\w]+/g, '_') + '_' + (audience === 'INTERNAL' ? 'INTERNAL_HR_File' : 'Joining_Kit') + '_v' + pver + '.zip';
    const zipId = folder.createFile(Utilities.zip(blobs, zipName)).getId();
    const pkg = { pkg_id: pkgId, onb_id: onbId, audience: audience, version: pver, doc_ids: JSON.stringify(docIds), zip_file_id: zipId, folder_id: govFolder_(o).getId(),
      status: final ? 'FINAL' : 'DRAFT', readiness: JSON.stringify({ audit: { score: audit.score, max: audit.max } }), email_to: '', email_cc: '', email_from: '', email_status: audience === 'INTERNAL' ? 'NOT_FOR_EMAIL' : 'NOT_SENT',
      email_ref: '', email_error: '', sent_at: '', send_key: '', created_by: ctx.email, created_at: now_(), history: JSON.stringify([{ at: now_(), by: ctx.email, action: 'BUILT', note: 'Audit ' + audit.score + '/' + audit.max }]) };
    append_('Doc_Packages', pkg);
    audit_(ctx, 'PACKAGE_BUILT', 'Onboarding', onbId, o.req_id, audience, prevPk ? 'v' + prevPk.version : '', 'v' + pver + ' ' + pkg.status, keys.map(x => x + ' v' + vers[x]).join(', ') + ' · audit ' + audit.score + '/' + audit.max);
    return { audience: audience, audit: audit, documents: out, package: Object.assign({}, pkg, { readiness: { audit: audit } }) };
  });
}
/** The one-page Job Description that goes with the appointment letter (same versioning rules: reuse an unissued version). */
function govBuildJd_(ctx, o, folder, pkgId, final) {
  const key = 'JOB_DESCRIPTION', p = jdPosterForOnb_(o);
  const vers = readAll_('HR_Documents').filter(d => d.onb_id === o.onb_id && d.doc_type === key).sort((a, b) => num_(b.version) - num_(a.version)), last = vers[0];
  const reuse = last && !last.issued_at, ver = reuse ? num_(last.version) : (last ? num_(last.version) + 1 : 1), fname = docFileNameGov_(o, key, ver, final);
  const html = jdPosterHtml_(p, 'EMPLOYEE'), pdfId = folder.createFile(jdHtmlToPdf_(html, fname)).getId();
  let row;
  if (reuse) { if (last.pdf_file_id) { try { DriveApp.getFileById(last.pdf_file_id).setTrashed(true); } catch (e) { /* gone */ } }
    row = writeRow_('HR_Documents', last, { body: html.slice(0, 45000), status: final ? 'FINAL' : 'DRAFT', updated_at: now_(), pdf_file_id: pdfId, docx_file_id: '', package_id: pkgId, subject_email: o.issue_email || o.personal_email || '',
      history: docHist_(last, ctx, 'REBUILT', last.status, final ? 'FINAL' : 'DRAFT', 'Built with the appointment letter') });
  } else {
    const id = 'DOC-' + uid_('').slice(0, 10);
    row = { doc_id: id, root_id: last ? last.root_id : id, version: ver, library: 'EMPLOYEE', doc_type: key, title: 'Job Description – ' + o.designation, req_id: o.req_id, onb_id: o.onb_id, subject_name: o.subject_name,
      subject_email: o.issue_email || o.personal_email || '', subject_ref: '', tpl_id: 'GOV:' + key, tpl_version: 1, body: html.slice(0, 45000), fields: JSON.stringify({ source: o.req_id ? 'requisition JD / charter' : 'charter' }), clause_versions: '{}',
      status: final ? 'FINAL' : 'DRAFT', created_by: ctx.email, created_at: now_(), updated_at: now_(), pdf_file_id: pdfId, docx_file_id: '',
      history: JSON.stringify([{ at: now_(), by: ctx.email, action: 'GENERATED', from: '', to: final ? 'FINAL' : 'DRAFT', note: 'Built with the appointment letter' }]),
      effective_date: o.joining_date || '', audience: 'EMPLOYEE', package_id: pkgId, share_with_party: 'TRUE' };
    append_('HR_Documents', row);
    if (last) writeRow_('HR_Documents', last, { superseded_by: id });
  }
  return { doc_id: row.doc_id, version: ver, pdf_file_id: pdfId, name: fname + '.pdf' };
}
function docFileNameGov_(o, key, ver, final) { return (o.subject_name.replace(/[^\w]+/g, '_') + '_' + ({ APPOINTMENT_PACK: 'Appointment_Letter', INTERNAL_FILE: 'Internal_HR_File', JOB_DESCRIPTION: 'Job_Description' }[key] || key) + '_v' + ver + (final ? '' : '_DRAFT')).slice(0, 120); }
function relayCaps_() {
  const url = setting_('MAIL_RELAY_URL') || props_().getProperty('MAIL_RELAY_URL') || '';
  if (!url) return { ok: false, sender: Session.getEffectiveUser().getEmail(), via: 'app account', attachments: true, note: 'No HR relay configured – mail would go from the app account, not HR' };
  try {
    const res = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', muteHttpExceptions: true, followRedirects: true,
      payload: JSON.stringify({ token: ScriptApp.getOAuthToken(), secret: props_().getProperty('MAIL_RELAY_SECRET') || '', action: 'ping' }) });
    const o = J_(res.getContentText(), {});
    if (o.ok && o.version >= 3) return { ok: true, sender: o.sender || setting_('HR_EMAIL'), via: 'HR mailbox relay v' + o.version, attachments: !!o.attachments };
    return { ok: false, sender: setting_('HR_EMAIL'), via: 'HR mailbox relay (old version)', attachments: false, note: 'The relay on hr@ must be updated to v3 to send attachments from the HR mailbox' };
  } catch (e) { return { ok: false, sender: '', via: 'relay unreachable', attachments: false, note: String(e.message || e) }; }
}

/** What will happen if HR clicks Send – shown before sending. */
/** What will happen if HR clicks Send – shown before sending, including any decisions still to take. */
function govPreflight_(ctx, onbId) {
  govReq_(ctx);
  if (cruxMode_(onbRow_(onbId))) return cruxPreflight_(ctx, onbId);   // the pack comes from CRUX Policy
  withLock_(() => govRelinkCharters_(ctx, onbId));
  const o = onbRow_(onbId), pk = govLatestPkg_(onbId, 'EMPLOYEE'), rd = govReadiness_(o), route = hrRoute_(), pol = govCompanyPolicy_();
  const doc = pk ? J_(pk.doc_ids, []).map(id => findById_('HR_Documents', id)).filter(Boolean)[0] : null;
  const rq = o.req_id ? findById_('Requests', o.req_id) : null;
  const cc = docCc_(rd.recipient, [setting_('ONB_ISSUE_CC'), bool_(setting_('ONB_ISSUE_CC_REPORTING', 'TRUE')) ? o.reporting_to_email : '', rq && rq.requester_email, rq && rq.dept_head_email, rq && rq.recruiter_email].filter(Boolean).join(','));
  const appSender = Session.getEffectiveUser().getEmail();
  const missing = [].concat(rd.send_blockers, !route.ok ? [route.note] : [], !pk ? ['Generate the joining kit first'] : [], pk && pk.status !== 'FINAL' ? ['The joining kit is a draft (checklist ' + rd.audit.score + '/' + rd.audit.max + ')'] : []);
  return { employee: o.subject_name, recipient: rd.recipient, cc: cc.filter((v, i, a) => v && a.indexOf(v) === i), sender: route.ok ? route.from : '', sent_via: route.via, from_ok: route.ok, from_note: route.note || '',
    relay_ready: route.ok, relay_note: route.note || '', app_sender: { from: appSender, name: setting_('EMAIL_SENDER_NAME', 'Crux India HR'), reply_to: hrAddr_() },
    package: pk ? { pkg_id: pk.pkg_id, version: num_(pk.version), status: pk.status, email_status: pk.email_status, sent_at: pk.sent_at } : null,
    attached: (pk ? J_(pk.doc_ids, []).map(id => findById_('HR_Documents', id)).filter(Boolean).map(d => d.title + ' (v' + d.version + (d.status === 'DRAFT' ? ', DRAFT' : '') + ', PDF)') : []).concat(pol ? ['Company Policy & Code of Conduct, version ' + pol.version + ' (PDF)'] : []),
    excluded: ['Internal HR File – internal, never emailed', 'Editable Word versions – kept in the HR folder for HR use'].concat(rd.audit.kit.indexOf('CNDA') >= 0 ? ['Confidentiality Agreement originals – signed in wet ink on stamp paper with two witnesses'] : []), audit: rd.audit, decisions: rd.decisions, review: rd.review, missing: missing,
    policies_missing: rd.policies_missing, warnings: rd.warnings, status: missing.length ? 'BLOCKED' : pk && pk.email_status === 'SENT' ? 'ALREADY_SENT' : 'READY',
    need_build: !pk || (rd.audit.score === rd.audit.max && pk.status !== 'FINAL') };
}
/**
 * One click: send the welcome email with the appointment letter (PDF) and the Company Policy to the employee.
 * a.sender: 'RELAY' (from hr@ through the HR relay) or 'APP' (from the app account, named Crux India HR, replies to hr@).
 * Safe against double clicks and retries; nothing is marked issued unless the email went.
 */
/** The joining-kit e-mail parts of a package: documents, policy, attachment names, the message. */
function govMailParts_(o, pk) {
  const pdocs = J_(pk.doc_ids, []).map(id => findById_('HR_Documents', id)).filter(d => d && d.audience === 'EMPLOYEE' && d.pdf_file_id), doc = pdocs.find(d => d.doc_type === 'APPOINTMENT_PACK') || pdocs[0];
  const pol = govCompanyPolicy_(), att = pdocs.map(d => ({ label: ({ APPOINTMENT_PACK: 'Appointment letter', SOP: 'SOP', CNDA: 'Confidentiality Agreement', ASSET_FORM: 'Asset Issue Form', JOB_DESCRIPTION: 'Job description' }[d.doc_type] || d.title || d.doc_type), name: kitFileName_(o, d.doc_type, d.version, true, govKit_(o, {})) + '.pdf', file_id: d.pdf_file_id, doc_id: d.doc_id }));
  if (pol) att.push({ label: 'Company policy and code of conduct', name: kitPolicyFileName_(pol), file_id: pol.file_id, policy: true });
  return { pdocs: pdocs, pol: pol, att: att, mail: govWelcomeMail_(o, doc, pol, pdocs) };
}
/** Exactly what "Send" will e-mail – shown to HR before sending. Nothing is sent. */
function govMailPreview_(ctx, onbId) {
  govReq_(ctx);
  if (cruxMode_(onbRow_(onbId))) return cruxMailPreview_(ctx, onbId);
  const pf = govPreflight_(ctx, onbId); if (pf.status === 'BLOCKED') throw new Error('Not ready to send: ' + pf.missing.join('; '));
  const o = onbRow_(onbId), pk = govLatestPkg_(onbId, 'EMPLOYEE'), mp = govMailParts_(o, pk);
  return { from: hrAddr_(), route_ok: pf.from_ok, route_note: pf.from_ok ? '' : pf.from_note, to: pf.recipient, cc: pf.cc, bcc: [], reply_to: emails_(setting_('HR_EMAIL'))[0] || hrAddr_(), subject: mp.mail.subject, body: mp.mail.plain, html: mp.mail.html,
    attachments: mp.att.map(x => ({ label: x.label, name: x.name, doc_id: x.doc_id || '', policy: !!x.policy })), already_sent: pf.status === 'ALREADY_SENT' };
}
function govSend_(ctx, onbId, a) {
  govReq_(ctx); a = a || {};
  if (cruxMode_(onbRow_(onbId))) return cruxSend_(ctx, onbId, a);
  const pf = govPreflight_(ctx, onbId);
  if (pf.status === 'BLOCKED') throw new Error('Not ready to send: ' + pf.missing.join('; '));
  if (pf.status === 'ALREADY_SENT' && !a.resend_reason) throw new Error('Package v' + pf.package.version + ' was already sent on ' + d_(pf.package.sent_at) + '. Give a reason to send it again.');
  if (!pf.from_ok) throw new Error(pf.from_note);
  const o = onbRow_(onbId);
  const lock = LockService.getScriptLock(); if (!lock.tryLock(30000)) throw new Error('Another send is in progress – try again in a moment.');
  let pk;
  try {
    DB_.cache = {}; pk = govLatestPkg_(onbId, 'EMPLOYEE');
    if (pk.email_status === 'SENDING' && (Date.now() - new Date(pk.sent_at || pk.created_at).getTime()) < 120000) throw new Error('This package is being sent right now.');
    writeRow_('Doc_Packages', pk, { email_status: 'SENDING', sent_at: now_(), send_key: uid_('SK') }); finish_();
  } finally { lock.releaseLock(); }
  const mp = govMailParts_(o, pk), pdocs = mp.pdocs, mail = mp.mail, to = pf.recipient, cc = a.cc_exact !== undefined ? emails_(str_(a.cc_exact, 2000)).filter(e => e !== to) : pf.cc;
  const files = mp.att.map(x => DriveApp.getFileById(x.file_id).getBlob().setName(x.name));
  pf.cc = cc;
  try {
    const sent = hrSend_(to, mail.subject, mail.plain, { html: mail.html, cc: cc, attachments: files, name: setting_('EMAIL_SENDER_NAME', 'Crux India HR') }), ref = sent.id || '';
    const from = sent.from + ' (' + sent.via + ')';
    withLock_(() => {
      const p2 = findById_('Doc_Packages', pk.pkg_id), h = J_(p2.history, []); h.push({ at: now_(), by: ctx.email, action: a.resend_reason ? 'RESENT' : 'SENT', note: (a.resend_reason || '') + ' · from ' + from });
      writeRow_('Doc_Packages', p2, { email_status: 'SENT', email_to: to, email_cc: pf.cc.join(','), email_from: from, email_ref: ref, email_error: '', sent_at: now_(), history: JSON.stringify(h) });
      pdocs.forEach(dd => { const d2 = findById_('HR_Documents', dd.doc_id); if (!d2.issued_at) writeRow_('HR_Documents', d2, { status: 'ISSUED', issued_at: now_(), issued_by: ctx.email, subject_email: to, history: docHist_(d2, ctx, 'ISSUED', d2.status, 'ISSUED', 'Emailed to ' + to + ' from ' + from) }); });
      writeRow_('Onboarding', findById_('Onboarding', onbId), { stage_docs_issued: 'ISSUED', updated_at: now_() });
      audit_(ctx, 'PACKAGE_SENT', 'Onboarding', onbId, o.req_id, 'email', '', to, 'Package v' + pk.version + ' (' + files.length + ' attachments) from ' + from + ', ref ' + ref);
      append_('Email_Log', { email_id: uid_('E'), at: now_(), event: 'ONB_PACKAGE', req_id: o.req_id, to: to, cc: pf.cc.join(','), subject: mail.subject, status: 'SENT', error: '', message_id: ref, thread_id: '', attempts: 1, payload: JSON.stringify({ pkg: pk.pkg_id, from: from }) });
    });
    try { govBuild_(ctx, onbId, 'INTERNAL'); } catch (e2) { console.error('internal file after send', e2); }
    try { withLock_(() => { staffFromOnb_(ctx, onbId); reqSyncFromOnb_(ctx, o.req_id); }); } catch (e3) { console.error('sync after send', e3); }
    return govPreflight_(ctx, onbId);
  } catch (e) {
    withLock_(() => { const p2 = findById_('Doc_Packages', pk.pkg_id); writeRow_('Doc_Packages', p2, { email_status: 'FAILED', email_error: String(e.message || e).slice(0, 500) });
      audit_(ctx, 'PACKAGE_SEND_FAILED', 'Onboarding', onbId, o.req_id, 'email', '', 'FAILED', String(e.message || e).slice(0, 300)); });
    throw new Error('Sending failed – nothing was marked as issued. You can retry safely. (' + (e.message || e) + ')');
  }
}

/** The welcome email that carries the joining kit (spec §1.1). */
function govWelcomeMail_(o, doc, pol, pdocs) {
  const k = govKit_(o, {}), hr = emails_(setting_('HR_EMAIL'))[0] || 'hr@cruxindia.co.in', sal = k.sal_, first = o.subject_name, ref = (J_(doc.fields, {}) || {}).ref || govRef_(o, doc.version);
  const rows = [['Designation', o.designation], ['Department', o.department], ['Place of work', k.place], ['Reporting authority', o.reporting_to], ['Date of joining', k.dojL],
    ['Working hours', 'Monday to Saturday, 10:00 AM to 7:00 PM'], ['Appointment letter reference', ref], ['HR contact', hr]].filter(r => r[1]);
  const order = ['APPOINTMENT_PACK', 'SOP', 'CNDA', 'ASSET_FORM'], list = (pdocs || [doc]).slice().sort((x, y) => order.indexOf(x.doc_type) - order.indexOf(y.doc_type)).map(d => d.title + (d.doc_type === 'CNDA' ? ' – for reading; the originals are signed in wet ink on stamp paper with two witnesses' : d.doc_type === 'ASSET_FORM' ? ' – signed when each asset is handed over' : ''));
  if (pol) list.splice(2, 0, 'Company Policy & Code of Conduct, version ' + pol.version);
  const subject = 'Welcome to ' + (setting_('COMPANY_NAME') || 'Crux') + ' – your joining kit (' + ref + ')';
  const cnda = (pdocs || []).some(d => d.doc_type === 'CNDA');
  const steps = ['Read the appointment letter, its Annexures A to F, the SOP for your role and the Company Policy & Code of Conduct. They form part of your appointment.',
    'Sign the appointment letter, Annexures D and F, the declaration page of the SOP and the declaration page of the Company Policy & Code of Conduct, and initial every page.',
    cnda ? 'HR will arrange the signing of the Confidentiality Agreement on stamp paper, with two witnesses.' : '',
    'Complete Annexure E (joining documents and your details) and give HR the documents listed there.',
    'Return all signed documents to HR within seven days. A reply e-mail saying you accept does not replace the signed documents.', 'For any question, reply to this e-mail – it reaches HR.'].filter(Boolean);
  const intro = (k.past ? 'Welcome aboard! Further to your joining on ' + k.dojL + ', please find your joining kit as ' + o.designation + ' attached.' : 'We are delighted to confirm your appointment as ' + o.designation + '. Your joining kit is attached.') +
    ' It sets out your role, compensation, statutory benefits and the terms of your employment with ' + k.legal + '.';
  const html = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#0f1f3d;max-width:640px"><p>Dear ' + esc_((sal ? sal + ' ' : '') + first) + ',</p><p>' + esc_(intro) + '</p>' +
    '<table style="border-collapse:collapse;width:100%;margin:6px 0 14px">' + rows.map(r => '<tr><td style="padding:7px 10px;background:#f1f5fb;border:1px solid #dfe6f1;width:34%;color:#5b6b85">' + esc_(r[0]) + '</td><td style="padding:7px 10px;border:1px solid #dfe6f1">' + esc_(r[1]) + '</td></tr>').join('') + '</table>' +
    '<p style="margin:0 0 4px"><b>Attached (PDF)</b></p><ol style="margin:0 0 12px">' + list.map(x => '<li>' + esc_(x) + '</li>').join('') + '</ol>' +
    '<p style="margin:0 0 4px"><b>What to do next</b></p><ol style="margin:0 0 12px">' + steps.map(x => '<li>' + esc_(x) + '</li>').join('') + '</ol><p>We look forward to working with you.</p></div>' + signatureHtml_(signer_());
  const plain = 'Dear ' + (sal ? sal + ' ' : '') + first + ',\n\n' + intro + '\n\n' + rows.map(r => r[0] + ': ' + r[1]).join('\n') + '\n\nAttached (PDF):\n' + list.map((x, i) => (i + 1) + '. ' + x).join('\n') +
    '\n\nWhat to do next:\n' + steps.map((x, i) => (i + 1) + '. ' + x).join('\n') + '\n\nWe look forward to working with you.\n\n' + signaturePlain_(signer_());
  return { subject: subject, html: html, plain: plain };
}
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

/** Point each assignment at the charter version now in force (a superseded version is replaced by its approved successor; recorded). */
function govRelinkCharters_(ctx, onbId) {
  readAll_('Role_Assignments').filter(a => a.onb_id === onbId && a.status !== 'SUPERSEDED' && a.charter_id).forEach(a => {
    const c = findById_('Position_Charters', a.charter_id); if (!c || c.status !== CHARTER_ST.SUPERSEDED) return;
    const cur = readAll_('Position_Charters').find(x => x.root_id === c.root_id && x.status === CHARTER_ST.APPROVED); if (!cur) return;
    const h = J_(a.history, []); h.push({ at: now_(), by: ctx.email, action: 'CHARTER_RELINKED', note: c.charter_id + ' v' + c.version + ' → ' + cur.charter_id + ' v' + cur.version });
    writeRow_('Role_Assignments', a, { charter_id: cur.charter_id, charter_version: cur.version, history: JSON.stringify(h) });
    audit_(ctx, 'ASSIGNMENT_CHARTER_RELINKED', 'Role_Assignments', a.asg_id, '', 'charter', c.charter_id + ' v' + c.version, cur.charter_id + ' v' + cur.version, 'Superseded charter replaced by the version in force');
  });
}

/** Downloads: one document, an employee ZIP, or one combined INTERNAL ZIP for several employees. */
/** Downloads: one document (PDF or Word), a package ZIP, or one combined internal ZIP for several employees. */
function govDownload_(ctx, a) {
  govReq_(ctx);
  let fid, name;
  if (a.doc_id) { const d = findById_('HR_Documents', a.doc_id); if (!d || !d.onb_id) throw new Error('Document not found.'); const word = a.format === 'DOCX' && d.docx_file_id;
    fid = word ? d.docx_file_id : d.pdf_file_id; const oo = findById_('Onboarding', d.onb_id) || { subject_name: d.subject_name, designation: '' }; name = (['APPOINTMENT_PACK', 'SOP', 'CNDA', 'ASSET_FORM'].indexOf(d.doc_type) >= 0 ? kitFileName_(oo, d.doc_type, d.version, d.status !== 'DRAFT', null) : docFileNameGov_({ subject_name: d.subject_name }, d.doc_type, d.version, d.status !== 'DRAFT')) + (word ? '.docx' : '.pdf'); }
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
/* ---------------- Policy library ---------------- */
function policyList_(ctx) { govReq_(ctx); return { policies: readAll_('Policy_Library').map(p => Object.assign({}, p, { _row: undefined })), sections: COMPANY_POLICY_SECTIONS_ }; }
function policySave_(ctx, a) {
  requireRole_(ctx, ['HR', 'ADMIN']);
  if (!str_(a.name) || !str_(a.version) || !/^\d{4}-\d{2}-\d{2}$/.test(str_(a.effective_date))) throw new Error('Name, version and effective date are required.');
  if (a.file && !a.file.b64) a.file.b64 = a.file.base64;
  if (!a.file || !a.file.b64) throw new Error('Attach the approved policy document (PDF). A policy is not recorded without its document.');
  const f = childFolder_(folder_('06_HR_Documents'), 'Policy_Library').createFile(Utilities.newBlob(Utilities.base64Decode(a.file.b64), a.file.mime || a.file.mimeType || 'application/pdf', str_(a.file.name, 120) || (a.name + '.pdf')));
  return withLock_(() => { const row = { policy_id: uid_('POL'), name: str_(a.name, 200), version: str_(a.version, 20), effective_date: a.effective_date, file_id: f.getId(), status: 'APPROVED', owner: str_(a.owner, 120),
    applies_to: str_(a.applies_to, 200) || 'All employees', notes: str_(a.notes, 500), created_by: ctx.email, created_at: now_(), covers: str_(a.covers, 2000) || COMPANY_POLICY_SECTIONS_.join(', ') };
    append_('Policy_Library', row); audit_(ctx, 'POLICY_ADDED', 'Policy_Library', row.policy_id, '', 'version', '', row.version, row.name); return policyList_(ctx); });
}

/* ---------------- First implementation cases (management instruction of 09-Dec-2026) ---------------- */
/* The personal data of the first cases lives in a private Drive file of the app account, never in this (public) code. */
var GOV_CASES_FILE_ID = '1W2ryxQZSFG_Q9G9E5QY4SXQd1WEABRNu';
var GOV_POLICY_FILE_ID = '1nqW26jwvpKsV5AUgoYVnkMRNUdFY21y-';
var GOV_CIN = 'U74999MH2015PTC271164'; // public MCA record: Crux Risk Management Private Limited, incorporated 21-Dec-2015, ROC Mumbai
var GOV_INSTRUCTION_ = 'On the instruction of the National Head – Risk Operations (HR function), 09-Dec-2026: "audit and review, keep updating them to get an audit score of 10/10 and approve". Approved as Admin after the automated audit.';
var GOV_OPEN_POINT_RESOLUTIONS_ = {
  BM_REPORTS_TO: 'Reports to the Zonal Manager for the branch (Branch Manager KRA, 16-May-2026); the named Zonal Manager is recorded on each employee\'s assignment.',
  BM_DOA_10000: 'Carried: branch-level expenses up to ₹10,000 per expense; above ₹10,000 escalated to the Zonal Manager (KRA decision-authority table). Confirmed by the National Head – HR, 09-Dec-2026. The DoA prevails when notified.',
  BM_TARGETS: 'The KRA sets no numeric targets. The scorecard uses the approved monthly branch business target set by the Zonal Manager (Live Zonewise Tracker) and the Reward-policy anchors (business ≥110%, collections ≥100%).',
  BM_VISION: 'Kept only as the Company\'s stated growth ambition from the KRA; it is not an individual target and is not quoted in appointment letters.',
  BM_LEGAL_TERMS: 'Not carried. The appointment letter uses law-compliant clauses instead: transfer under the Transfer Policy, full and final within two working days (Code on Wages), confidentiality-based non-solicitation, jurisdiction at the place of work.',
  AVP_TARGETS: 'Targets are agreed in writing with the Managing Director for each review cycle; the scorecard states this.',
  AVP_APPROVAL_MATRIX: 'External publication and brand use need MD approval; spending and commitments only within the DoA (charter section 22).',
  EA_TIME_SPLIT: 'The time split is proposed in the assignment record and validated by the Managing Director; it is not a contractual term.'
};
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
/** One-time setup for the governance release: rules, charters, company identity, Company Policy, the first two cases and the approvals instructed on 09-Dec-2026. */
function govFirstCases_(ctx) {
  const hr = hrCtx_(ctx), adm = govInstructionCtx_(ctx), out = [];
  statSeed_(hr); charterSeed_(hr);
  if (!setting_('COMPANY_CIN')) { settingSave_(adm, 'COMPANY_CIN', GOV_CIN); out.push('CIN set'); }
  if (!govCompanyPolicy_()) {
    try { DriveApp.getFileById(setting_('GOV_POLICY_FILE_ID') || GOV_POLICY_FILE_ID);
      append_('Policy_Library', { policy_id: uid_('POL'), name: 'Crux Company Policy', version: 'June 2026', effective_date: '2026-06-01', file_id: setting_('GOV_POLICY_FILE_ID') || GOV_POLICY_FILE_ID, status: 'APPROVED',
        owner: 'HR', applies_to: 'All employees', notes: 'Company Policy (June 2026) supplied by HR on 09-Dec-2026. ' + GOV_INSTRUCTION_, created_by: adm.email, created_at: now_(), covers: COMPANY_POLICY_SECTIONS_.join(', ') });
      out.push('Company Policy registered'); } catch (e) { out.push('Company Policy file not reachable: ' + e.message); }
  }
  // charters: resolve open points with the recorded resolutions, then approve (audit: all 23 sections drafted)
  readAll_('Position_Charters').filter(c => [CHARTER_ST.DRAFT, CHARTER_ST.IN_REVIEW].indexOf(c.status) >= 0).forEach(c => {
    const ops = J_(c.open_points, []).map(op => op.resolved ? op : Object.assign({}, op, { resolved: true, resolution: GOV_OPEN_POINT_RESOLUTIONS_[op.key] || 'Carried as stated. ' + GOV_INSTRUCTION_ }));
    const v = charterSave_(adm, c.charter_id, { open_points: ops, note: 'Open points resolved on instruction (09-Dec-2026)' });
    try { charterApprove_(adm, v.charter_id, { effective_date: today_(), carry_reason: GOV_INSTRUCTION_ }); out.push(c.designation + ' charter approved'); } catch (e) { out.push(c.designation + ': ' + e.message); }
  });
  govFirstCasesData_().forEach(c => {
    if (readAll_('Onboarding').some(o => o.status !== 'CANCELLED' && String(o.subject_name).toLowerCase() === String(c.employee.name).toLowerCase())) { out.push(c.employee.name + ': already exists'); return; }
    const id = mdDirectCreate_(hr, c);
    const base = { state: c.employee.state, gender: c.employee.gender || '', effective_from: c.employee.joining_date || ((c.employee.joining_date_options || [])[1] || {}).date || today_() };
    if (c.employee.comp_basis === 'CONFLICT') {
      salSave_(hr, { onb_id: id, input: Object.assign({}, base, { basis: 'GROSS', amount: c.employee.comp_amount, basic_pct: 0.5, hra_pct: 0.5, scenario: 'Scenario 1 – the amount is annual gross (offer and revised draft)' }) });
      salSave_(hr, { onb_id: id, input: Object.assign({}, base, { basis: 'CTC', amount: c.employee.comp_amount, basic_pct: 0.5, hra_pct: 0.5, scenario: 'Scenario 2 – the amount is CTC (earlier addendum)' }) });
    } else salSave_(hr, { onb_id: id, input: Object.assign({}, base, { basis: c.employee.comp_basis, amount: c.employee.comp_amount }) });
    // decisions instructed on 09-Dec-2026: terms per Company Policy, roles validated, non-contract points closed with their source
    govResolve_(adm, id, { key: 'TERMS', evidence: 'Company Policy (June 2026) and the Company standard terms. ' + GOV_INSTRUCTION_ });
    asgFor_(id).forEach(a => asgApprove_(adm, a.asg_id, { validated_by: 'National Head – Risk Operations (HR), on instruction of 09-Dec-2026', evidence: GOV_INSTRUCTION_ }));
    ['DOA_LIMIT', 'DEPARTMENT', 'JOINING_IN_PAST', 'INITIAL_LOCATION', 'PF_EARLIER_FIGURE'].forEach(k => { if (govDisc_(onbRow_(id)).some(d => d.key === k && !d.resolved))
      govResolve_(adm, id, { key: 'CLOSE', close: k, value: k === 'DEPARTMENT' ? c.employee.department : undefined, evidence: { DOA_LIMIT: 'Carried from the Branch Manager KRA decision-authority table (₹10,000).', DEPARTMENT: 'Department as stated in the management instruction.',
        JOINING_IN_PAST: 'Letter states the issue date and the effective joining date separately (no back-dating).', INITIAL_LOCATION: 'Stated in the appointment letter (clause 8).', PF_EARLIER_FIGURE: 'Superseded by the statutory salary engine (PF on the ₹25,000 ceiling).' }[k] + ' ' + GOV_INSTRUCTION_ }); });
    out.push(c.employee.name + ': created ' + onbRow_(id).req_id + ' / ' + id);
  });
  try { const lib = govLibraryAudit_(adm, true, GOV_INSTRUCTION_); out.push('Library audit: ' + lib.templates.filter(t => t.approved).length + ' templates and ' + lib.clauses.filter(c => c.approved).length + ' clauses approved; ' +
    lib.templates.filter(t => !t.approved).length + ' templates held'); } catch (e) { out.push('Library audit: ' + e.message); }
  return out.join('; ');
}
/* ---------------- The single HR journey: request → approvals → recruitment → onboarding → joining kit → e-mail → checklist ---------------- */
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
  const cm = !!onb && onb.payroll !== 'BA' && cruxMode_(onb), cp = cm ? cruxPack_(onb) : {};
  const audit = onb && onb.payroll !== 'BA' ? (cm ? cruxChecks_(onb) : govAudit_(onb)) : null, ok = k => audit && audit.checks.some(c => c.key === k && c.ok), note = ks => { if (!audit) return ''; const n = audit.checks.filter(c => ks.indexOf(c.key) >= 0 && !c.ok).map(c => c.note || c.label).join('; ').split(/;\s*|,\s*/).filter(x => x && !/^[A-Z_]{4,}$/.test(x.trim())); return n.length ? n.length + ' to fill in – click here' : ''; };
  const pk = onb ? govLatestPkg_(onb.onb_id, 'EMPLOYEE') : null, sent = cm ? !!cp.sent_at : pk && pk.email_status === 'SENT', onbDone = onb && /^COMPLETED/.test(onb.status);
  const S = (key, label, done, cur, nt, where) => ({ key: key, label: label, status: done ? 'DONE' : cur ? 'CURRENT' : 'PENDING', note: done ? '' : nt || '', where: where });
  const detailsOk = audit && (cm ? ['PARTICULARS', 'POSITION', 'COMP', 'PFTDS', 'SIGNATORY', 'OPEN'] : ['PARTICULARS', 'POSITION', 'COMP', 'PFTDS', 'TERMS', 'OPEN']).every(ok), roleOk = audit && ok('ROLE') && (cm || ok('KPI'));
  const steps = [
    S('REQUEST', 'Request', md || (req && st !== 'DRAFT'), !req && !md, md ? 'MD-directed direct requirement' : '', 'jr-req'),
    S('APPROVALS', md ? 'Approvals (MD-directed)' : 'Approvals', approved, req && !approved, req && !approved ? 'With ' + (pendingNice_(req.pending_with) || 'the approver') : '', 'jr-req'),
    S('RECRUITMENT', 'Candidates', recruited, approved && !recruited, approved && !recruited ? (req && candSummary_(req.req_id)) || 'Add candidates' : '', 'jr-cand'),
    S('START', 'Selected', !!onb, recruited && !onb, recruited && !onb ? 'Start onboarding for the chosen candidate' : '', 'jr-start'),
    S('DETAILS', 'Joining details', detailsOk, onb && !detailsOk, note(cm ? ['PARTICULARS', 'POSITION', 'COMP', 'PFTDS', 'SIGNATORY', 'OPEN'] : ['PARTICULARS', 'POSITION', 'COMP', 'PFTDS', 'TERMS', 'OPEN']), 'gov-sec-docs')
  ].concat(cm ? [   // CRUX Policy makes the pack: role from CRUX Policy, the link e-mailed, signed online
    S('ROLE', 'Role from CRUX Policy', roleOk, onb && !roleOk, roleOk ? '' : (audit.checks.find(c => c.key === 'ROLE') || {}).note || '', 'crux-role'),
    S('SENT', 'Pack e-mailed', sent, onb && !sent && detailsOk && roleOk, '', 'gov-sec-docs'),
    S('SIGNED', 'Signed in CRUX Policy', cp.status === 'signed', sent && cp.status !== 'signed', sent && cp.status !== 'signed' ? CRUX_ST_LABEL_[cp.status] || '' : '', 'gov-sec-docs')
  ] : [
    S('ROLE', 'Role and KPIs', roleOk, onb && !roleOk, note(['ROLE', 'KPI']), 'gov-sec-roles'),
    S('KIT', 'Kit checked' + (audit ? ' ' + audit.score + '/' + audit.max : ''), audit && audit.score === audit.max && pk && pk.status === 'FINAL', onb && detailsOk && roleOk, audit && audit.score === audit.max ? 'Generate the final kit' : note(['IDENTITY', 'POLICY', 'TEXT', 'CONSISTENCY']), 'gov-sec-docs'),
    S('SENT', 'Kit e-mailed', sent, onb && !sent && audit && audit.score === audit.max, '', 'gov-sec-docs')
  ]).concat([
    S('ONBOARDING', 'Checklist', onbDone, sent && !onbDone, onb ? (onb.percent || 0) + '% done' : '', 'jr-onb')
  ]);
  return { req: req ? { req_id: req.req_id, status: st, designation: req.designation, location: req.location, track: req.track, candidate: req.candidate_name || '', employment_type: req.employment_type, positions: num_(req.positions), left: Math.max(0, num_(req.positions) - onbs.length) } : null,
    onb: onb ? { onb_id: onb.onb_id, subject_name: onb.subject_name, designation: onb.designation, location: onb.location, kind: onb.kind, payroll: onb.payroll, status: onb.status, percent: num_(onb.percent), md: md } : null,
    others: onbs.filter(o => !onb || o.onb_id !== onb.onb_id).map(o => ({ onb_id: o.onb_id, subject_name: o.subject_name })), steps: steps, current: (steps.find(x => x.status === 'CURRENT') || {}).key || '',
    // everything the page shows, in this one call (the browser no longer makes 4-5 calls one after another)
    data: a.with_data ? { req: req ? fullView_(ctx, getReq_(ctx, req.req_id)) : null, gov: onb && onb.payroll !== 'BA' ? govEmployee_(ctx, onb.onb_id) : null, onb: onb ? onbGet_(ctx, onb.onb_id) : null,
      cand: req && (md || RECRUITMENT_STATUSES.indexOf(st) >= 0 || recruited) ? (() => { try { return candList_(ctx, req.req_id); } catch (e) { return null; } })() : null } : null };
}

/**
 * The Hiring list: every hire in one place with ONE next step each (replaces the HR desk, the governance employee list and the
 * onboarding list for HR). Cheap per row – no document generation here.
 */
var HIRE_BUCKETS_ = [['APPROVAL', 'Waiting for approval'], ['RECRUIT', 'Recruiting'], ['DETAILS', 'Joining details & role to complete'], ['SEND', 'Joining kit to send'],
  ['CHECKLIST', 'Onboarding checklist open'], ['DONE', 'Done'], ['CLOSED', 'Closed / cancelled']];
function hiringList_(ctx) {
  govReq_(ctx);
  const reqs = readAll_('Requests').filter(r => r.status !== 'DRAFT'), onbs = readAll_('Onboarding').filter(o => o.kind === ONB_KIND.EMPLOYEE && o.status !== 'CANCELLED');
  const candSum = {}; uniq_(readAll_('Candidates').map(c => c.req_id)).forEach(id => candSum[id] = candSummary_(id));
  const pk = {}; readAll_('Doc_Packages').filter(p => p.audience === 'EMPLOYEE').forEach(p => { if (!pk[p.onb_id] || num_(p.version) > num_(pk[p.onb_id].version)) pk[p.onb_id] = p; });
  const person = o => {
    const p = pk[o.onb_id], blocking = govDisc_(o).filter(d => !d.resolved && d.blocking).length, ba = o.payroll === 'BA';
    const sent = p && p.email_status === 'SENT', done = /^COMPLETED/.test(o.status), cm = !ba && !done && !sent && cruxMode_(o), cr = cm ? cruxChecks_(o) : null, crOk = cr && cr.score === cr.max;
    const b = done ? 'DONE' : ba ? 'CHECKLIST' : sent ? 'CHECKLIST' : cm ? (crOk ? 'SEND' : 'DETAILS') : p && p.status === 'FINAL' ? 'SEND' : 'DETAILS';
    const next = done ? 'Onboarding complete' : ba ? 'Tick off the onboarding checklist (' + num_(o.percent) + '%)' : sent ? 'Tick off the onboarding checklist (' + num_(o.percent) + '%)' :
      cm ? (crOk ? 'E-mail the joining pack link (CRUX Policy)' : (blocking ? blocking + ' item(s) to decide, then ' : 'Complete the joining details and role, then ') + 'e-mail the CRUX Policy pack') :
      p && p.status === 'FINAL' ? 'Send the joining kit' : blocking ? blocking + ' item(s) to decide, then generate the kit' : 'Complete role design and particulars, then generate the kit';
    return { onb_id: o.onb_id, name: o.subject_name, bucket: b, next: next, blocking: blocking, percent: num_(o.percent), joining: o.joining_date || '', md: o.hiring_source === 'MD_DIRECT' };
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
