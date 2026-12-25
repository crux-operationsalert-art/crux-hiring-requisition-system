/* v2.0 acceptance tests: HR Document Centre, onboarding (HRMS Onboarding Status), BA charge control, Accounts MIS,
   role/permission isolation. Runs the real backend on in-memory mocks.  Usage: node tests/run_tests_v2.js [--keep-docx DIR] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const M = require('./mocks');
const SRC = path.join(__dirname, '..', 'src');
const order = ['Config', 'Database', 'Auth', 'DriveService', 'RequestService', 'ApprovalService', 'UndertakingService', 'LifecycleService', 'ReceivableService', 'JDService', 'JDPoster', 'RateCardService',
  'EmailService', 'MailInService', 'NudgeService', 'GovDocs', 'HireCommon', 'Banner', 'PeopleService', 'HireSync', 'Signatures', 'CandidateService', 'DigestService', 'StatutoryService', 'GovernanceService', 'CruxPolicy', 'GovRollout', 'AdminService', 'MigrationService', 'BackupService', 'ReportService', 'AiService', 'DocSeeds', 'DocRender', 'DocCentreService', 'OnboardingService', 'ChargeService', 'Code'];
const code = order.map(f => fs.readFileSync(path.join(SRC, f + '.gs'), 'utf8')).join('\n') +
  '\nglobalThis.__x = { digestItems_, api, setup, readAll_, DB_, withLock_, append_, now_, API_, findById_, settings_, writeRow_, queueJobs_, finish_, markupToDocx_, chargeStateOn_ };';
const ctx = vm.createContext(Object.assign({ console: { log() { }, error() { }, warn() { } }, Buffer, URL }, M.globals));
vm.runInContext(code, ctx);
const X = ctx.__x, S = M.state; require('./cov')(X);
let pass = 0, failN = 0; const results = [];
process.on('uncaughtException', e => { console.log(results.join('\n')); console.log('\nABORTED:', e.stack); process.exit(1); });
function ok(name, cond, info) { (cond ? pass++ : failN++); results.push((cond ? 'PASS ' : 'FAIL ') + name + (cond || !info ? '' : '  → ' + info)); }
function fresh() { Object.assign(X.DB_, { cache: {}, ss: null, ssId: '', head: {}, pending: {}, dirty: {}, props: null, locked: false, actor: null }); }
function drain() { fresh(); if (S.props.JOBS) { X.queueJobs_(); X.finish_(); } }
function call(tok, m, a) { fresh(); const r = JSON.parse(X.api(tok, m, JSON.parse(JSON.stringify(a || {})))); drain(); if (!r.ok) { const e = new Error(r.error); throw e; } return r.data; }
function err(tok, m, a) { try { call(tok, m, a); return ''; } catch (e) { return e.message; } }
const rows = t => { fresh(); return X.readAll_(t); };
const CID = 'test-client.apps.googleusercontent.com'; let subN = 100; const SUBS = {}; // a Google account keeps the same ID (sub) on every sign-in
function login(email, name) {
  const nonce = call('', 'auth.start').nonce;
  const claims = { aud: CID, iss: 'accounts.google.com', exp: Math.floor(Date.now() / 1000) + 3600, email_verified: 'true', sub: SUBS[email.toLowerCase()] || (SUBS[email.toLowerCase()] = String(++subN)), email: email, name: name || email, nonce: nonce };
  return call('', 'auth.signIn', { idToken: 'h.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.s' }).token;
}
const day = n => { const d = new Date(Date.now() + 330 * 60000 + n * 86400000); return d.toISOString().slice(0, 10); };
const TODAY = day(0);

/* ---------- setup ---------- */
{ const putFile = (id, name, bytes, mime) => { S.drive[id] = { id: id, type: 'file', name: name, bytes: bytes, mime: mime, trashed: false, owner: M.OWNER, parents: [], created: new Date(), editors: [] }; };
  putFile('1W2ryxQZSFG_Q9G9E5QY4SXQd1WEABRNu', 'cases.json', Array.from(fs.readFileSync(path.join(__dirname, 'fixtures', 'gov_cases_test.json'))), 'application/json');
  putFile('1nqW26jwvpKsV5AUgoYVnkMRNUdFY21y-', 'policy.pdf', Array.from(Buffer.from('%PDF policy')), 'application/pdf'); }
S.props.GIS_CLIENT_ID = CID; S.props.GEMINI_API_KEY = 'TEST-KEY'; S.props.DOC_LIB_AUDITED = '2026-12-04'; S.props.DATA_FIXES_DONE = '2026-12-05-a,2026-12-05-b,2026-12-05-c,2026-12-09-e,2026-12-09-f,2026-12-09-g,2026-12-09-h,2026-12-10-i,2026-12-10-j,2026-12-10-k,2026-12-10-l,2026-12-10-m,2026-12-10-n,2026-12-15-o'; // lifecycle gates are tested on PROPOSED rows; the audit itself is tested at the end
X.setup();
const admin = login('operations.alert@cruxindia.co.in', 'Ops Admin');
const set = (k, v) => call(admin, 'admin.settingSave', { key: k, value: v });
set('FINANCE_EMAILS', 'finance@cruxindia.co.in');
set('BA_HIRING_FEE_ENABLED', 'TRUE'); // charge control / MIS / invoices are tested with fees switched on; the default payroll model is the P-series
call(admin, 'admin.lookupSave', { row: { category: 'ROUTING', value: 'Operations', parent: '*', label: 'dh.ops@cruxindia.co.in' } });
call(admin, 'admin.lookupSave', { row: { category: 'ROUTING', value: 'Business Associates', parent: '*', label: 'dh.ba@cruxindia.co.in' } });
call(admin, 'rate.save', { rate: { category: 'Executive', grade_slab: 'Slab A – Entry / Executive', fee: 15000, tax_name: 'GST', tax_pct: 18, effective_from: '2026-01-01', payment_terms: 'Payable on joining' } });
const hr = login('hr@cruxindia.co.in', 'HR Team'), fin = login('finance@cruxindia.co.in', 'Finance'), dh = login('dh.ops@cruxindia.co.in', 'Ops Head'), dhba = login('dh.ba@cruxindia.co.in', 'BA Head');
const prof = { name: 'Pune BM', mobile: '9822012345', city: 'Pune', state: 'Maharashtra', employee_code: 'CRX101', designation: 'Branch Manager', department: 'Operations', location: 'Pune – HO', zone: 'West', reporting_manager_email: 'zonal.west@cruxindia.co.in' };
const bm = login('branch.pune@cruxindia.co.in', 'Pune BM'); call(bm, 'me.saveProfile', { profile: Object.assign({ user_type: 'CRUX_BM' }, prof) });
const bm2 = login('branch.nagpur@cruxindia.co.in', 'Nagpur BM'); call(bm2, 'me.saveProfile', { profile: Object.assign({ user_type: 'CRUX_BM' }, prof, { name: 'Nagpur BM', location: 'Nagpur' }) });
const ba = login('ba.partner@gmail.com', 'BA Partner');
call(ba, 'me.saveProfile', { profile: { user_type: 'BA_PARTNER', name: 'BA Partner', mobile: '9876543210', city: 'Nagpur', state: 'Maharashtra', ba_firm: 'Sai Associates', designation: 'Proprietor', ba_location: 'Nagpur Unit 2', address: '12 MG Road, Nagpur 440001' } });
const ba2 = login('other.ba@gmail.com', 'Other BA');
call(ba, 'me.saveProfile', { profile: { user_type: 'BA_PARTNER', name: 'BA Partner', mobile: '9876543210', ba_firm: 'Sai Associates', ba_location: 'Nagpur Unit 2', designation: 'Proprietor', address: '12 MG Road, Nagpur 440001', gstin: '27ABCDE1234F1Z5' } });
call(ba2, 'me.saveProfile', { profile: { user_type: 'BA_PARTNER', name: 'Other BA', mobile: '9876500001', ba_firm: 'Other Firm', ba_location: 'Pune', address: 'Pune' } });

ok('S1. setup() seeds 24 PROPOSED starter templates (Employee and BA libraries separate; the joining documents CRUX Policy makes are not seeded)', rows('Doc_Templates').length === 24 && rows('Doc_Templates').every(t => t.status === 'PROPOSED') &&
  rows('Doc_Templates').filter(t => t.library === 'BA').length === 11 && rows('Doc_Templates').filter(t => t.library === 'EMPLOYEE').length === 13 &&
  !rows('Doc_Templates').some(t => ['APPOINTMENT_LETTER', 'COMP_ANNEXURE', 'KRA_KPI', 'POLICY_ACK', 'CODE_OF_CONDUCT_ACK'].indexOf(t.doc_type) >= 0));
ok('S2. setup() seeds PROPOSED clause library and both onboarding checklists (employee checklist = ticks only: no document or upload items)', rows('Doc_Clauses').length === 25 && rows('Doc_Clauses').every(c => c.status === 'PROPOSED') &&
  rows('Lookup_Master').filter(l => l.category === 'ONB_EMPLOYEE').length === 10 && rows('Lookup_Master').filter(l => l.category === 'ONB_BA').length === 13 &&
  rows('Lookup_Master').filter(l => l.category === 'ONB_EMPLOYEE').every(l => ['system', 'manual'].indexOf(JSON.parse(l.extra).type) >= 0));
const reqBefore = rows('Requests').length; X.setup();
ok('S3. setup() is idempotent (no duplicate templates, clauses or checklist rows)', rows('Doc_Templates').length === 24 && rows('Doc_Clauses').length === 25 && rows('Lookup_Master').filter(l => /^ONB_/.test(l.category)).length === 23 && rows('Requests').length === reqBefore);
ok('S4. Signatory not configured → Admin warning (letterhead missing list)', call(hr, 'doc.types').letterhead.some(x => /signatory name/.test(x)));

/* ---------- roles & access ---------- */
ok('R1. Branch requester cannot open the Document Centre', /HR and Admin only/.test(err(bm, 'doc.list')) && /HR and Admin only/.test(err(bm, 'tpl.list')));
ok('R2. Finance and BA users cannot open the Document Centre', /HR and Admin only/.test(err(fin, 'doc.types')) && /HR and Admin only/.test(err(ba, 'doc.create', { doc_type: 'JD' })));
ok('R3. DOC_APPROVER role cannot be given to a Gmail account', /can only be given/.test(err(admin, 'admin.userUpdate', { key: 'ba.partner@gmail.com', patch: { roles: ['DOC_APPROVER'] } })));
call(admin, 'admin.userAdd', { email: 'approver@cruxindia.co.in', roles: ['DOC_APPROVER'], name: 'Doc Approver' });
const appr = login('approver@cruxindia.co.in', 'Doc Approver');
ok('R4. Admin grants DOC_APPROVER to a staff account; listed as authorised approver', call(appr, 'me.get').me.roles.indexOf('DOC_APPROVER') >= 0 && call(hr, 'doc.types').approvers.some(a => a.email === 'approver@cruxindia.co.in'));
ok('R5. Approver role alone gives no HR powers', /HR and Admin only/.test(err(appr, 'doc.create', { doc_type: 'JD' })) && /HR and Admin only/.test(err(appr, 'onb.create', { kind: 'EMPLOYEE' })));

/* ---------- templates & clauses ---------- */
ok('T1. HR cannot edit templates or clauses (Admin only)', /permission/.test(err(hr, 'tpl.save', { t: { doc_type: 'JD', body: 'x' } })) && /permission/.test(err(hr, 'clause.save', { c: { clause_key: 'X', text: 'y' } })));
ok('T2. Unknown placeholder rejected in a template', /Unknown placeholder/.test(err(admin, 'tpl.save', { t: { doc_type: 'JD', body: '# JD {{emp.salary_secret}}', fields: '' } })));
ok('T3. Template approval is blocked until its clauses are approved', /Approve clause/.test(err(admin, 'tpl.approve', { id: 'TPL-OFFER_LETTER-v1' })));
const t2 = call(admin, 'tpl.save', { t: { doc_type: 'JD', body: rows('Doc_Templates').find(t => t.doc_type === 'JD').body + '\n\nUpdated', fields: 'role.designation,role.department,role.location,role.reporting_to,role.employment_type' } });
ok('T4. Admin edit creates version 2 (PROPOSED); version 1 kept, no longer current', t2.version === 2 && t2.status === 'PROPOSED' && rows('Doc_Templates').filter(t => t.doc_type === 'JD').length === 2 && call(hr, 'tpl.history', { doc_type: 'JD' }).length === 2);

/* ---------- requisitions for onboarding ---------- */
const draft = { track: 'COMPANY', request_type: 'New position', designation: 'Operations Executive', positions: 1, department: 'Operations', location: 'Pune – HO', zone: 'West', employment_type: 'Permanent',
  work_arrangement: 'On-site', target_join_date: day(40), priority: 'High', reason: 'Workload increase', justification: 'Volumes up 40% since October in Pune', manpower_plan: 'Yes',
  jd_snapshot: { role_summary: 'Process cases', responsibilities: 'Do things' }, sal_min: 20000, sal_max: 25000, checklist: { confirm: true }, reporting_to: 'Branch Manager' };
function companyReq(tok, offer) {
  let r = call(tok, 'req.submit', { id: call(tok, 'req.saveDraft', { data: draft }).req_id });
  call(dh, 'appr.dept', { id: r.req_id, decision: 'APPROVE' }); r = call(fin, 'appr.fin', { id: r.req_id, decision: 'APPROVE', data: {} });
  if (offer) { call(hr, 'hr.update', { id: r.req_id, patch: { recruiter_email: 'hr@cruxindia.co.in', status: 'SOURCING', hr_checks: { complete: true, dept_verified: true, finance_verified: true } } });
    call(hr, 'hr.update', { id: r.req_id, patch: { status: 'INTERVIEWS' } }); r = call(hr, 'hr.update', { id: r.req_id, patch: { status: 'OFFER_RELEASED', offer_date: TODAY, candidate_name: 'Anil Kumar' } }); }
  return r.req_id;
}
const reqA = companyReq(bm, true), reqPending = call(bm, 'req.submit', { id: call(bm, 'req.saveDraft', { data: draft }).req_id }).req_id;

/* ---------- onboarding (employee) ---------- */
ok('O1. Employee onboarding needs an approved requisition', /must be approved/.test(err(hr, 'onb.create', { kind: 'EMPLOYEE', req_id: reqPending, subject_name: 'X' })));
let onb = call(hr, 'onb.create', { kind: 'EMPLOYEE', req_id: reqA });
ok('O2. Onboarding created from requisition; candidate name pre-filled', onb.subject_name === 'Anil Kumar' && onb.kind === 'EMPLOYEE' && onb.designation === 'Operations Executive');
ok('O3. Duplicate onboarding for the same candidate is refused; position cap enforced', /already exists/.test(err(hr, 'onb.create', { kind: 'EMPLOYEE', req_id: reqA, subject_name: 'anil kumar' })) &&
  /already have an onboarding/.test(err(hr, 'onb.create', { kind: 'EMPLOYEE', req_id: reqA, subject_name: 'Second Person' })));
ok('O4. Parent status is calculated: In progress with % and pending items with owners', onb.status === 'IN_PROGRESS' && onb.percent > 0 && onb.percent < 30 && onb.pending.some(p => p.label === 'Offer acceptance' && p.owner === 'HR') &&
  onb.items.find(i => i.key === 'REQ_APPROVED').status === 'DONE' && onb.items.find(i => i.key === 'CANDIDATE_SELECTED').status === 'DONE');
const reqS = companyReq(bm, false), sBefore = rows('Requests').find(r => r.req_id === reqS).status, onbS = call(hr, 'onb.create', { kind: 'EMPLOYEE', req_id: reqS, subject_name: 'Seema Rao' }), rS = rows('Requests').find(r => r.req_id === reqS);
ok('O5. Starting onboarding on an approved requisition moves it to "Offer made" by itself: candidate named, HR checks verified from the approval records, no "start hiring" task left',
  sBefore === 'APPROVED' && rS.status === 'OFFER_RELEASED' && rS.candidate_name === 'Seema Rao' && JSON.parse(rS.hr_checks).auto_verified && JSON.parse(rS.hr_checks).dept_verified &&
  JSON.stringify(call(hr, 'req.queue', {})).indexOf('Start hiring for ' + reqS) < 0);
X.withLock_(() => { X.writeRow_('Onboarding', rows('Onboarding').find(o => o.onb_id === onbS.onb_id), { status: 'CANCELLED' }); X.writeRow_('Requests', rows('Requests').find(r => r.req_id === reqS), { status: 'CANCELLED' }); }); X.finish_();
const gE = call(hr, 'gov.employee', { id: onb.onb_id }), gD = gE.readiness.decisions.map(d => d.key + ':' + d.type), gP = call(hr, 'gov.preflight', { id: onb.onb_id });
ok('O2b. A requisition hire gets the joining record: the form asks for joining date, compensation and gender (no terms or role-design questions); the pack comes from CRUX Policy, so without the link nothing can be sent',
  gE.readiness.crux === true && ['JOINING_DATE_MISSING:date_input', 'COMP_MISSING:comp', 'GENDER:choice'].every(k => gD.indexOf(k) >= 0) && !gD.some(k => /^(TERMS|CHARTER_APPROVAL|ASG_VALIDATE|TIME_SPLIT):/.test(k)) &&
  gE.record.hiring_source === 'REQUISITION' && gP.missing.some(m => /CRUX Policy link is not set up/.test(m)) && !('assignments' in gE), gD.join(','));
const gF = call(hr, 'gov.finalise', { id: onb.onb_id, evidence: 'TEST offer letter', decisions: [{ key: 'JOINING_DATE_MISSING', value: day(10) }, { key: 'COMP_MISSING', value: 'CTC', amount: 360000 }, { key: 'GENDER', value: 'M' }, { key: 'WORK_STATE', value: 'MH' }] });
const gE2 = call(hr, 'gov.employee', { id: onb.onb_id }), gD2 = gE2.readiness.decisions.map(d => d.key);
ok('O2c. Answering the form records the details and creates the salary structure; no HR-tool letters are generated; sending waits for the CRUX Policy link',
  gE2.record.comp_amount == 360000 && !!gE2.salary && !gE2.documents.length && gD2.indexOf('JOINING_DATE_MISSING') < 0 && gD2.indexOf('COMP_MISSING') < 0 && gF.status === 'BLOCKED' &&
  /unknown|not allowed|Unknown/i.test(err(hr, 'gov.build', { id: onb.onb_id, audience: 'EMPLOYEE' })), gD2.join(',') + ' ' + gF.status);
ok('O5. System items cannot be ticked; final HR verification blocked while items pending', /calculated by the system/.test(err(hr, 'onb.tick', { id: onb.onb_id, key: 'REQ_APPROVED' })) &&
  /Complete these first/.test(err(hr, 'onb.tick', { id: onb.onb_id, key: 'HR_VERIFICATION', note: 'ok' })));
ok('O6. There is no API to set the onboarding status directly', !Object.keys(X.API_).some(k => /^onb\.(set|status|complete)/.test(k)));
ok('O7. Branch requester sees their onboarding (statuses only, no document ids or HR notes)', (() => { const v = call(bm, 'onb.get', { id: onb.onb_id }); return v.items.every(i => !i.doc_id && !i.note) && !v.documents && call(bm, 'onb.list').filter(x => x.status !== 'CANCELLED').length === 1; })());
ok('O8. Another branch cannot see it (cross-location isolation)', call(bm2, 'onb.list').length === 0 && /access denied/.test(err(bm2, 'onb.get', { id: onb.onb_id })));
ok('O9. BA user cannot see employee onboarding', call(ba, 'onb.list').length === 0 && /access denied/.test(err(ba, 'onb.get', { id: onb.onb_id })));

/* ---------- documents (employee) ---------- */
const pack = call(hr, 'doc.pack', { onb_id: onb.onb_id, doc_types: ['JD', 'ROLES_RESP', 'OFFER_LETTER', 'KRA_KPI', 'APPOINTMENT_LETTER', 'COMP_ANNEXURE', 'POLICY_ACK', 'CODE_OF_CONDUCT_ACK'] });
ok('D1. Document pack creates the 3 drafts still made here in one go; the 5 joining documents CRUX Policy makes are refused with the reason', pack.created.length === 3 && pack.skipped.length === 5 &&
  pack.skipped.every(x => /no longer made here – new joiners get their appointment letter/.test(x)) && call(hr, 'doc.types').types.every(t => ['APPOINTMENT_LETTER', 'COMP_ANNEXURE', 'KRA_KPI', 'POLICY_ACK', 'CODE_OF_CONDUCT_ACK'].indexOf(t.key) < 0), JSON.stringify(pack.skipped));
const docOf = t => rows('HR_Documents').find(d => d.onb_id === onb.onb_id && d.doc_type === t && ['SUPERSEDED', 'VOIDED'].indexOf(d.status) < 0);
let offer = call(hr, 'doc.get', { id: docOf('OFFER_LETTER').doc_id });
ok('D2. Verified data pre-filled from the requisition (designation, location, candidate)', offer.fields['role.designation'] === 'Operations Executive' && offer.fields['role.location'] === 'Pune – HO' && offer.fields['emp.name'] === 'Anil Kumar' && offer.status === 'DRAFT');
const jdDoc = call(hr, 'doc.get', { id: docOf('JD').doc_id });
if (jdDoc.status === 'DRAFT') {
  S.aiNext = { text: String(jdDoc.body) + '\n\nWe look forward to working with you.' };
  const imp = call(hr, 'doc.improve', { id: jdDoc.doc_id, key: 'body' });
  ok('V5. AI language polish of a draft keeps every placeholder, clause and number; recorded in history', /look forward to working with you/.test(imp.body) && JSON.stringify(imp.history || []).indexOf('AI_IMPROVE') >= 0);
  S.aiNext = { text: String(imp.body) + ' 99' };
  ok('V5b. If the AI changes a number or a placeholder its version is thrown away', /changed protected parts/.test(err(hr, 'doc.improve', { id: jdDoc.doc_id, key: 'body' })) &&
    call(hr, 'doc.get', { id: jdDoc.doc_id }).body === imp.body);
  ok('V5c. Only some fields may be rewritten', /cannot be rewritten/.test(err(hr, 'doc.improve', { id: jdDoc.doc_id, key: 'terms.gross_monthly' })));
} else ok('V5. (JD document is not a draft in this run)', false, jdDoc.status);
ok('D3. Same document type twice in one onboarding is refused', /already exists/.test(err(hr, 'doc.create', { doc_type: 'OFFER_LETTER', onb_id: onb.onb_id })));
ok('D4. Missing information listed before generation (salary, joining date, address…)', ['Gross salary per month (₹)', 'Employee address', 'Offer valid till'].every(m => offer.missing.indexOf(m) >= 0));
ok('D5. Submit is blocked while information is missing', /Fill these before submitting/.test(err(hr, 'doc.submit', { id: offer.doc_id, reviewer: 'approver@cruxindia.co.in' })));
ok('D6. Field validation: negative salary and offer validity after joining are rejected', /cannot be negative/.test(err(hr, 'doc.save', { id: offer.doc_id, p: { fields: { 'terms.gross_monthly': -5 } } })) &&
  /on or before the date of joining/.test(err(hr, 'doc.save', { id: offer.doc_id, p: { fields: { 'terms.joining_date': day(20), 'terms.offer_valid_till': day(25) } } })));
ok('D7. Locked clause / signature markers cannot be removed or added by editing the text', /locked parts cannot be removed/.test(err(hr, 'doc.save', { id: offer.doc_id, p: { body: offer.body.replace('[[CLAUSE:OFFER_CONDITIONS]]', 'We can withdraw anytime.') } })) &&
  /only be added through the template/.test(err(hr, 'doc.save', { id: offer.doc_id, p: { body: offer.body + '\n[[CLAUSE:BA_INDEMNITY]]' } })) &&
  /locked parts/.test(err(hr, 'doc.save', { id: offer.doc_id, p: { body: offer.body.replace('[[SIGN:COMPANY,CANDIDATE]]', '') } })));
offer = call(hr, 'doc.save', { id: offer.doc_id, p: { fields: { 'emp.address': 'Flat 4, Baner, Pune 411045', 'emp.email': 'anil@example.com', 'terms.gross_monthly': 22000, 'terms.ctc_annual': 290000, 'terms.joining_date': day(20), 'terms.offer_valid_till': day(10), 'role.employment_type': 'Permanent' } } });
ok('D8. Field edits are audited (old → new)', rows('Activity_Log').some(l => l.action === 'DOC_FIELD' && l.entity_id === offer.doc_id && l.field === 'terms.gross_monthly' && /22000/.test(l.new_value)));
ok('D9. Body edit cannot change salary: it is a placeholder resolved from the fields form', (() => { const p = call(hr, 'doc.preview', { id: offer.doc_id }); return /22,000/.test(p.html) && /Anil Kumar/.test(p.html) && /DRAFT/.test(p.html) && !p.missing.length; })());

// AI
let kra = call(hr, 'doc.get', { id: docOf('ROLES_RESP').doc_id });
call(hr, 'doc.save', { id: kra.doc_id, p: { fields: { 'terms.review_period': 'Apr 2027 – Mar 2028', 'emp.email': 'anil@example.com' } } });
S.aiNext = { text: '| KRA | KPI (measurable) | Target / measure | Weightage % |\n| Case processing | Cases closed within TAT | 95% within 48 h | 40 |\n| Quality | Audit error rate | < 2% | 30 |\nIncentive of ₹ 5,000 per month on target\n| Reporting | Daily MIS on time | 100% | 30 |', missing_info: ['Confirm TAT target with Ops'] };
const aiRes = call(hr, 'doc.ai', { id: kra.doc_id, section: 'responsibilities' });
ok('A1. Gemini drafts the responsibilities section through the backend', /Case processing/.test(aiRes.view.fields['ai.responsibilities']) && aiRes.missing_info.length === 1 && aiRes.view.ai_used === 'responsibilities');
ok('A2. AI output with an amount is filtered (AI never sets money)', aiRes.removed === 1 && !/5,000/.test(aiRes.view.fields['ai.responsibilities']));
ok('A3. No personal data in the AI prompt (no candidate name, email, address or salary)', !/Anil|anil@example|Baner|22000|290000/.test(S.lastPrompt) && /Operations Executive/.test(S.lastPrompt));
ok('A4. API key is never returned to the browser', !JSON.stringify(call(hr, 'doc.get', { id: kra.doc_id })).includes('TEST-KEY') && !JSON.stringify(call(admin, 'admin.settings')).includes('TEST-KEY'));
S.aiNext = { text: 'Rewritten {{emp.name}} text that drops the review period placeholder' };
ok('A5. "Improve language" that changes placeholders/numbers is discarded', /discarded/.test(err(hr, 'doc.improve', { id: kra.doc_id, key: 'ai.responsibilities' })));
S.aiFailSeq = [503, 503, 503]; // persistently unavailable (retries exhausted)
ok('A6. Gemini unavailable → clear error, document unchanged, HR can still write it', /did not respond.*write this section yourself/.test(err(hr, 'doc.ai', { id: docOf('JD').doc_id, section: 'jd' })));
call(admin, 'admin.settingSave', { key: 'AI_ENABLED', value: 'FALSE' });
ok('A7. Admin AI switch is respected', /switched off/.test(err(hr, 'doc.ai', { id: docOf('JD').doc_id, section: 'jd' })));
call(admin, 'admin.settingSave', { key: 'AI_ENABLED', value: 'TRUE' });

// review & approval
ok('W1. Only authorised approvers can be chosen; self-review blocked', /authorised approver/.test(err(hr, 'doc.submit', { id: offer.doc_id, reviewer: 'dh.ops@cruxindia.co.in' })) &&
  (call(admin, 'admin.userUpdate', { key: 'hr@cruxindia.co.in', patch: { roles: ['DOC_APPROVER'] } }), /cannot review your own/.test(err(hr, 'doc.submit', { id: offer.doc_id, reviewer: 'hr@cruxindia.co.in' }))));
offer = call(hr, 'doc.submit', { id: offer.doc_id, reviewer: 'approver@cruxindia.co.in' });
ok('W2. Submitted → approver emailed; HR can no longer edit', offer.status === 'SUBMITTED' && S.mails.some(m => /for your approval/.test(m.subject) && /approver@/.test(m.to)) && /Only drafts/.test(err(hr, 'doc.save', { id: offer.doc_id, p: { fields: { 'terms.gross_monthly': 99999 } } })));
ok('W3. Approver sees only documents assigned to them', call(appr, 'doc.list').length === 1 && /access denied/.test(err(appr, 'doc.get', { id: docOf('JD').doc_id })));
ok('W4. Creator / HR cannot approve their own document; non-approvers cannot decide', /authorised approver|created/.test(err(hr, 'doc.decide', { id: offer.doc_id, decision: 'APPROVE' })) && /authorised approver/.test(err(bm, 'doc.decide', { id: offer.doc_id, decision: 'APPROVE' })));
ok('W5. Request changes needs a reason; returns the draft to HR', /reason/.test(err(appr, 'doc.decide', { id: offer.doc_id, decision: 'CHANGES' })) && call(appr, 'doc.decide', { id: offer.doc_id, decision: 'CHANGES', comments: 'Correct the address format' }).status === 'CHANGES_REQUESTED');
call(hr, 'doc.save', { id: offer.doc_id, p: { fields: { 'emp.address': 'Flat 4, Baner Road, Pune 411045' } } });
call(hr, 'doc.submit', { id: offer.doc_id, reviewer: 'approver@cruxindia.co.in' });
offer = call(appr, 'doc.decide', { id: offer.doc_id, decision: 'APPROVE', comments: 'OK' });
ok('W6. Approver approves → Approved for issue (approval recorded with name and date)', offer.status === 'APPROVED' && offer.approved_by === 'approver@cruxindia.co.in' && !!offer.approved_at);

// issue gates
ok('I1. Issue blocked: template and clauses not approved, signatory not configured', (() => { const e = err(hr, 'doc.issue', { id: offer.doc_id }); return /not approved by Admin/.test(e) && /Clause OFFER_CONDITIONS/.test(e) && /signatory name/.test(e); })());
['OFFER_CONDITIONS', 'BACKGROUND_VERIFICATION', 'TRANSFERABILITY', 'STATUTORY_BENEFITS', 'PROBATION', 'NOTICE_PERIOD', 'CONFIDENTIALITY', 'DATA_PROTECTION', 'CODE_OF_CONDUCT', 'TERMINATION', 'GOVERNING_LAW', 'POLICY_ACKNOWLEDGEMENT'].forEach(k => call(admin, 'clause.approve', { key: k }));
['OFFER_LETTER', 'JD', 'ROLES_RESP'].forEach(t => call(admin, 'tpl.approve', { id: rows('Doc_Templates').find(x => x.doc_type === t && x.is_current === 'TRUE').tpl_id }));
ok('I2. Still blocked until the authorised signatory is configured', /signatory/.test(err(hr, 'doc.issue', { id: offer.doc_id })));
set('DOC_SIGNATORY_NAME', 'Authorised Signatory Test'); set('DOC_SIGNATORY_DESIGNATION', 'Head – HR');
offer = call(hr, 'doc.issue', { id: offer.doc_id });
ok('I3. Issue → DOCX + PDF stored privately; status Pending signature', offer.status === 'PENDING_SIGNATURE' && offer.has_pdf && offer.has_docx && rows('HR_Documents').find(d => d.doc_id === offer.doc_id).pdf_file_id);
const dx = call(hr, 'doc.download', { id: offer.doc_id, kind: 'docx' });
const docxBuf = Buffer.from(dx.base64, 'base64'), docxTxt = docxBuf.toString('latin1');
ok('I4. DOCX: letterhead logo in header, footer with registered office and Page X of Y, no DRAFT mark', docxTxt.indexOf('word/media/logo.png') >= 0 && /NUMPAGES/.test(docxTxt) && /Surya Sadan/.test(docxTxt) && /Crux Risk Management/.test(docxTxt) && !/DRAFT/.test(docxTxt) && /Anil Kumar/.test(docxTxt) && /22,000/.test(docxTxt));
const keep = process.argv.indexOf('--keep-docx'); if (keep > 0) { fs.mkdirSync(process.argv[keep + 1], { recursive: true }); fs.writeFileSync(path.join(process.argv[keep + 1], 'offer_letter_test.docx'), docxBuf); }
ok('I5. Clause versions frozen at issue', JSON.parse(rows('HR_Documents').find(d => d.doc_id === offer.doc_id).clause_versions).OFFER_CONDITIONS === 1);
ok('I6. Issued document cannot be edited', /Only drafts/.test(err(hr, 'doc.save', { id: offer.doc_id, p: { title: 'x' } })));

// signatures → receipt → HRMS → completed
ok('G1. Receipt before all signatures is refused', /Record all signatures/.test(err(hr, 'doc.receive', { id: offer.doc_id, date: TODAY })));
ok('G2. Signature dates: not in the future, not before issue', /future/.test(err(hr, 'doc.sign', { id: offer.doc_id, s: { party: 'COMPANY', date: day(2) } })) && /before the issue date/.test(err(hr, 'doc.sign', { id: offer.doc_id, s: { party: 'COMPANY', date: day(-3) } })));
offer = call(hr, 'doc.sign', { id: offer.doc_id, s: { party: 'COMPANY', name: 'Authorised Signatory Test', date: TODAY } });
ok('G3. One of two signatures → Partially signed', offer.status === 'PARTIALLY_SIGNED' && offer.company_sign_status === 'SIGNED' && offer.party_sign_status === 'PENDING');
offer = call(hr, 'doc.sign', { id: offer.doc_id, s: { party: 'CANDIDATE', name: 'Anil Kumar', date: TODAY, place: 'Pune' } });
ok('G4. All mandatory signatures → Fully executed', offer.status === 'FULLY_EXECUTED');
ok('G5. Cannot complete before HRMS upload; HRMS needs a reference', /after the HRMS upload/.test(err(hr, 'doc.verify', { id: offer.doc_id, confirm: true })) &&
  /after the signed copy is received/.test(err(hr, 'doc.hrms', { id: offer.doc_id, date: TODAY, hrms_ref: 'X' })));
offer = call(hr, 'doc.receive', { id: offer.doc_id, date: TODAY, file: { name: 'signed.pdf', mimeType: 'application/pdf', base64: Buffer.from('%PDF signed').toString('base64') } });
ok('G6. Signed copy received (scan stored)', offer.status === 'RECEIVED' && offer.has_signed);
ok('G7. HRMS upload needs a reference', /HRMS reference/.test(err(hr, 'doc.hrms', { id: offer.doc_id, date: TODAY })));
offer = call(hr, 'doc.hrms', { id: offer.doc_id, date: TODAY, hrms_ref: 'HRMS-EMP-1001' });
ok('G8. Verification needs explicit confirmation', /Tick the confirmation/.test(err(hr, 'doc.verify', { id: offer.doc_id })));
offer = call(hr, 'doc.verify', { id: offer.doc_id, confirm: true, note: 'Checked in HRMS' });
ok('G9. Completed only after received + HRMS + verification; timeline has every step', offer.status === 'COMPLETED' && ['CREATED', 'SUBMITTED', 'CHANGES_REQUESTED', 'APPROVED', 'ISSUED', 'SIGNATURE', 'RECEIVED', 'UPLOADED_HRMS', 'VERIFIED'].every(a => offer.history.some(h => h.action === a)));

// JD (no signatories) path
let jd = call(hr, 'doc.get', { id: docOf('JD').doc_id });
S.aiNext = { text: '## Role summary\nProcesses verification cases.\n## Key responsibilities\n- Process cases\n- Update MIS' };
call(hr, 'doc.ai', { id: jd.doc_id, section: 'jd' });
call(hr, 'doc.submit', { id: jd.doc_id, reviewer: 'approver@cruxindia.co.in' }); call(appr, 'doc.decide', { id: jd.doc_id, decision: 'APPROVE' });
jd = call(hr, 'doc.issue', { id: jd.doc_id });
ok('G10. Document without signature blocks: Issued → straight to HRMS upload', jd.status === 'ISSUED' && jd.can.hrms && !jd.can.sign);
call(hr, 'doc.hrms', { id: jd.doc_id, date: TODAY, hrms_ref: 'HRMS-JD-9' }); jd = call(hr, 'doc.verify', { id: jd.doc_id, confirm: true });
ok('G11. JD completed', jd.status === 'COMPLETED');

// revision & void
ok('V1. Drafts are edited directly, not revised', /Edit the draft directly/.test(err(hr, 'doc.revise', { id: docOf('ROLES_RESP').doc_id, reason: 'x' })));
const rev = call(hr, 'doc.revise', { id: offer.doc_id, reason: 'Joining date moved' });
ok('V2. Revision creates v2 draft; completed v1 kept with superseded link and history', rev.version === 2 && rev.status === 'DRAFT' && rev.versions.length === 2 &&
  rows('HR_Documents').find(d => d.doc_id === offer.doc_id).status === 'COMPLETED' && rows('HR_Documents').find(d => d.doc_id === offer.doc_id).superseded_by === rev.doc_id);
ok('V3. Only one revision per version', /newer version already exists/.test(err(hr, 'doc.revise', { id: offer.doc_id, reason: 'again' })));
ok('V4. Void needs a reason', /reason/.test(err(hr, 'doc.void', { id: rev.doc_id })) && call(hr, 'doc.void', { id: rev.doc_id, reason: 'Revision not needed' }).status === 'VOIDED');
S.driveConvertFail = true;
const pdfFallback = call(hr, 'doc.download', { id: docOf('ROLES_RESP').doc_id, kind: 'draft-pdf' }); S.driveConvertFail = false;
ok('V5. If Drive conversion fails, a PDF is still produced (HTML route)', /pdf/.test(pdfFallback.name) && pdfFallback.base64.length > 0);
ok('V6. Every lifecycle step is in the audit log', ['DOC_CREATED', 'DOC_SUBMITTED', 'DOC_APPROVED', 'DOC_ISSUED', 'DOC_SIGNATURE', 'DOC_RECEIVED', 'DOC_UPLOADED_HRMS', 'DOC_VERIFIED', 'DOC_REVISION', 'DOC_VOIDED', 'DOC_AI_DRAFT'].every(a => rows('Activity_Log').some(l => l.action === a)));

// onboarding roll-up
onb = call(hr, 'onb.get', { id: onb.onb_id });
ok('O10. Onboarding is a checklist only: nothing can be uploaded (no upload items for employees)', /cannot upload/.test(err(bm, 'onb.upload', { id: onb.onb_id, key: 'JOINING_DOCS_RECEIVED', file: { name: 'pan.pdf', mimeType: 'application/pdf', base64: Buffer.from('%PDF').toString('base64') } })) &&
  /cannot upload/.test(err(hr, 'onb.upload', { id: onb.onb_id, key: 'JOINING_DOCS_RECEIVED', file: { name: 'pan.pdf', mimeType: 'application/pdf', base64: 'JVBERg==' } })) && !onb.items.some(i => i.type === 'doc' || i.type === 'upload'));
const onbX = call(hr, 'onb.create', { kind: 'EMPLOYEE', req_id: companyReq(bm, false), subject_name: 'Dropped Candidate' });
ok('V6. Cancelling an onboarding needs a reason; HR only', /Give a reason/.test(err(hr, 'onb.cancel', { id: onbX.onb_id, reason: '' })) && /HR and Admin/.test(err(bm, 'onb.cancel', { id: onbX.onb_id, reason: 'x' })));
const oc = call(hr, 'onb.cancel', { id: onbX.onb_id, reason: 'Candidate took another offer' });
ok('V6b. HR cancels an onboarding: status Cancelled, reason kept, audited', oc.status === 'CANCELLED' && rows('Activity_Log').some(l => l.action === 'ONB_CANCELLED' && l.entity_id === onbX.onb_id && /another offer/.test(l.details)));
ok('O11. HR ticks "Joining documents received" with a note', call(hr, 'onb.tick', { id: onb.onb_id, key: 'JOINING_DOCS_RECEIVED', note: 'Originals seen; copies with HR' }).items.find(i => i.key === 'JOINING_DOCS_RECEIVED').status === 'DONE');
ok('O12. Branch cannot tick anything', /HR and Admin only/.test(err(bm, 'onb.tick', { id: onb.onb_id, key: 'OFFER_ACCEPTED' })));
ok('O13. Exception needs a reason (≥10 chars) and Admin approval by another person', /clear reason/.test(err(hr, 'onb.exception', { id: onb.onb_id, key: 'POLICY_ACK_RECEIVED', reason: 'skip' })) &&
  call(hr, 'onb.exception', { id: onb.onb_id, key: 'POLICY_ACK_RECEIVED', reason: 'Policy to be acknowledged at induction next week' }).items.find(i => i.key === 'POLICY_ACK_RECEIVED').status === 'EXCEPTION_REQUESTED' &&
  S.mails.some(m => /Onboarding exception/.test(m.subject) && /operations\.alert/.test(m.to)) && /permission/.test(err(hr, 'onb.exceptionDecide', { id: onb.onb_id, key: 'POLICY_ACK_RECEIVED', approve: true })));
call(admin, 'onb.exceptionDecide', { id: onb.onb_id, key: 'POLICY_ACK_RECEIVED', approve: true, comment: 'Approved by Ops head' });
['OFFER_ACCEPTED', 'APPT_ISSUED'].forEach(k => call(hr, 'onb.tick', { id: onb.onb_id, key: k, note: 'Verified' }));
call(hr, 'onb.tick', { id: onb.onb_id, key: 'HRMS_INFO', note: 'HRMS-EMP-1001' });
onb = call(hr, 'onb.get', { id: onb.onb_id });
ok('O14. Still in progress while the signed acceptance is not received', onb.status === 'IN_PROGRESS' && onb.pending.some(p => p.label === 'Signed appointment letter / acceptance received'));
call(hr, 'onb.tick', { id: onb.onb_id, key: 'SIGNED_ACCEPTANCE', note: 'Signed copy received' });
// complete the remaining document quickly
['ROLES_RESP'].forEach(t => {
  const d = docOf(t);
  call(hr, 'doc.save', { id: d.doc_id, p: { fields: { 'emp.address': 'Baner, Pune', 'role.reporting_to': 'Branch Manager, Pune' } } });
  call(hr, 'doc.submit', { id: d.doc_id, reviewer: 'approver@cruxindia.co.in' }); call(appr, 'doc.decide', { id: d.doc_id, decision: 'APPROVE' });
  const iss = call(hr, 'doc.issue', { id: d.doc_id });
  iss.parties.forEach(p => call(hr, 'doc.sign', { id: d.doc_id, s: { party: p, name: 'x', date: TODAY } }));
  call(hr, 'doc.receive', { id: d.doc_id, date: TODAY }); call(hr, 'doc.hrms', { id: d.doc_id, date: TODAY, hrms_ref: 'H-' + t }); call(hr, 'doc.verify', { id: d.doc_id, confirm: true });
});
ok('O15. A joining document CRUX Policy now makes cannot be created here, even directly', /no longer made here/.test(err(hr, 'doc.create', { doc_type: 'COMP_ANNEXURE', onb_id: onb.onb_id })) &&
  docOf('ROLES_RESP').status === 'COMPLETED');
fresh(); X.withLock_(() => X.append_('HR_Documents', Object.assign({}, rows('HR_Documents').find(d => d.doc_id === docOf('ROLES_RESP').doc_id), { _row: undefined, doc_id: 'DOC-OLDAPPT', root_id: 'DOC-OLDAPPT', doc_type: 'APPOINTMENT_LETTER', title: 'Appointment Letter', status: 'ISSUED', superseded_by: '' }))); X.finish_();
ok('O15b. An appointment letter issued earlier from the HR tool stays on record (opens, downloads) but is not revised here', call(hr, 'doc.get', { id: 'DOC-OLDAPPT' }).status === 'ISSUED' &&
  /no longer made here – the copy issued stays on record/.test(err(hr, 'doc.revise', { id: 'DOC-OLDAPPT', reason: 'Joining date moved' })));
onb = call(hr, 'onb.get', { id: onb.onb_id });
ok('O16. Only final HR verification pending', onb.pending.length === 1 && onb.pending[0].label === 'HR verification');
onb = call(hr, 'onb.tick', { id: onb.onb_id, key: 'HR_VERIFICATION', note: 'All good' });
ok('O17. HRMS Onboarding Status = Completed with approved exceptions (100%)', onb.status === 'COMPLETED_WITH_EXCEPTIONS' && onb.percent === 100 && !!rows('Onboarding').find(o => o.onb_id === onb.onb_id).completed_at);
onb = call(hr, 'onb.untick', { id: onb.onb_id, key: 'OFFER_ACCEPTED', reason: 'Candidate retracted acceptance email' });
ok('O18. Re-opening an item automatically resets the final verification and the parent status', onb.status === 'IN_PROGRESS' && onb.items.find(i => i.key === 'HR_VERIFICATION').status === 'PENDING');
ok('O19. Branch user sees the updated status and pending owner', call(bm, 'onb.get', { id: onb.onb_id }).pending.some(p => p.label === 'Offer acceptance' && p.owner === 'HR'));

// 25-Dec: one window for what is pending – Done / Not required, only the detail Done needs; checked before anything is written; completion last
const pf0 = call(hr, 'onb.pending', { id: onb.onb_id }), itemsBefore = rows('Onboarding').find(o => o.onb_id === onb.onb_id).items;
ok('W1. The pending window lists only what is open (here: offer acceptance, then HR verification last) with Done / Not required, and counts fresh',
  pf0.items.map(i => i.key).join() === 'OFFER_ACCEPTED,HR_VERIFICATION' && pf0.items[0].can_done && pf0.items[0].can_nr && !pf0.items[1].can_nr && pf0.items[1].final && pf0.done === pf0.total - 2 && pf0.total >= 8, JSON.stringify(pf0.items));
ok('W2. The completion item comes last: saved alone it is refused with what is left, and nothing is written', /comes last – first settle: Offer acceptance/.test(err(hr, 'onb.pendingSave', { id: onb.onb_id, items: [{ key: 'HR_VERIFICATION', action: 'DONE' }] })) &&
  rows('Onboarding').find(o => o.onb_id === onb.onb_id).items === itemsBefore && /cannot be marked not required/.test(err(hr, 'onb.pendingSave', { id: onb.onb_id, items: [{ key: 'HR_VERIFICATION', action: 'NR' }] })) &&
  /at least one/.test(err(hr, 'onb.pendingSave', { id: onb.onb_id, items: [] })) && /Only HR/.test(err(bm, 'onb.pending', { id: onb.onb_id })) && /permission|HR/.test(err(bm, 'onb.pendingSave', { id: onb.onb_id, items: [{ key: 'OFFER_ACCEPTED', action: 'NR' }] })));
const pf1 = call(hr, 'onb.pendingSave', { id: onb.onb_id, items: [{ key: 'HR_VERIFICATION', action: 'DONE', note: 'Checked' }, { key: 'OFFER_ACCEPTED', action: 'NR', note: 'MD-directed – no offer was made' }] });
onb = call(hr, 'onb.get', { id: onb.onb_id });
const offIt = onb.items.find(i => i.key === 'OFFER_ACCEPTED');
ok('W3. Not required + completion in one save: the item is settled with who/why, it leaves the count, the onboarding completes; both audited',
  !pf1.items.length && pf1.not_required === 1 && /^COMPLETED/.test(onb.status) && onb.percent === 100 && offIt.status === 'NA' && offIt.nr && /Not required – MD-directed – no offer was made \(hr/.test(offIt.detail) &&
  rows('Activity_Log').some(l => l.action === 'ONB_ITEM_NOT_REQUIRED' && l.field === 'OFFER_ACCEPTED' && /no offer/.test(l.details)) && rows('Activity_Log').some(l => l.action === 'ONB_ITEM_DONE' && l.field === 'HR_VERIFICATION'), JSON.stringify(offIt));
onb = call(hr, 'onb.untick', { id: onb.onb_id, key: 'OFFER_ACCEPTED', reason: 'Offer letter found after all' });
ok('W4. A "not required" item can be re-opened (with a reason): it counts again and the completion resets', onb.status === 'IN_PROGRESS' && onb.items.find(i => i.key === 'OFFER_ACCEPTED').status === 'PENDING' &&
  onb.items.find(i => i.key === 'HR_VERIFICATION').status === 'PENDING' && call(hr, 'onb.pending', { id: onb.onb_id }).items.length === 2);
call(hr, 'onb.untick', { id: onb.onb_id, key: 'HRMS_INFO', reason: 'Wrong ID' });
const w5a = err(hr, 'onb.pendingSave', { id: onb.onb_id, items: [{ key: 'HRMS_INFO', action: 'DONE' }] }), w5b = call(hr, 'onb.pending', { id: onb.onb_id }).items.find(i => i.key === 'HRMS_INFO') || {};
const w5c = call(hr, 'onb.pendingSave', { id: onb.onb_id, items: [{ key: 'HRMS_INFO', action: 'DONE', note: 'EMP-1042' }, { key: 'OFFER_ACCEPTED', action: 'DONE' }, { key: 'HR_VERIFICATION', action: 'DONE' }] });
ok('W5. Done needs only the detail the record needs: the HRMS item asks for the employee ID; with it the onboarding completes again', /HRMS employee ID/.test(w5a) && w5b.ask === 'HRMS employee ID / reference' &&
  w5c.items.length === 0 && call(hr, 'onb.get', { id: onb.onb_id }).items.find(i => i.key === 'HRMS_INFO').note === 'EMP-1042', w5a + ' | ' + JSON.stringify(w5b) + ' | ' + JSON.stringify(w5c.items));

/* ---------- BA onboarding & BA charges ---------- */
const assistDraft = Object.assign({}, draft, { track: 'BA_ASSIST', department: 'Business Associates', sal_min: '', sal_max: '', justification: 'Need recruiters support for field staff',
  ba_details: { ba_firm: 'Sai Associates', ba_code: 'BA-SAI', ba_contact_name: 'BA Partner', ba_signatory_email: 'ba.partner@gmail.com', ba_location: 'Nagpur Unit 2', employer: 'Sai Associates',
    offer_by: 'BA / employing entity', payroll_by: 'BA / employing entity', support: ['Sourcing'], grade_slab: 'Slab A – Entry / Executive' } });
const tokenOf = id => S.mails.filter(x => x.subject.indexOf('[' + id + '] BA undertaking required') === 0).pop().body.match(/t=([a-f0-9]{64})/)[1];
function assistFilled(joining, cand) {
  const r = call(ba, 'req.submit', { id: call(ba, 'req.saveDraft', { data: Object.assign({}, assistDraft, { positions: 1 }) }).req_id });
  call(dhba, 'appr.dept', { id: r.req_id, decision: 'APPROVE' }); call(ba, 'und.accept', { t: tokenOf(r.req_id), name: 'BA Partner' });
  call(hr, 'hr.update', { id: r.req_id, patch: { recruiter_email: 'hr@cruxindia.co.in', status: 'SOURCING', hr_checks: { complete: true, dept_verified: true, ba_verified: true } } });
  call(hr, 'hr.update', { id: r.req_id, patch: { status: 'INTERVIEWS' } }); call(hr, 'hr.update', { id: r.req_id, patch: { status: 'OFFER_RELEASED', offer_date: TODAY, candidate_name: cand } });
  if (joining) call(hr, 'hr.update', { id: r.req_id, patch: { status: 'FILLED', joining_date: joining, candidate_name: cand } });
  return r.req_id;
}
const recOf = id => rows('BA_Receivables').find(x => x.req_id === id);
const reqBA1 = assistFilled(day(-10), 'Ravi Patil');
ok('C1. Before any pause: filled BA hiring fee is DUE (₹15,000 + 18%)', recOf(reqBA1).status === 'DUE' && Number(recOf(reqBA1).total) === 17700);
ok('C2. Only Admin can pause; Finance/HR can view status', /permission/.test(err(fin, 'charge.save', { state: 'PAUSED', wef: TODAY, reason: 'Festive offer to BAs', authorised_by: 'MD' })) &&
  /permission/.test(err(hr, 'charge.save', { state: 'PAUSED', wef: TODAY, reason: 'Festive offer to BAs', authorised_by: 'MD' })) && call(fin, 'charge.view').state === 'ACTIVE' && /permission/.test(err(ba, 'charge.view')));
ok('C3. Pause needs reason and approver', /reason/.test(err(admin, 'charge.save', { state: 'PAUSED', wef: TODAY, reason: 'x', authorised_by: 'MD' })) && /who approved/.test(err(admin, 'charge.save', { state: 'PAUSED', wef: TODAY, reason: 'Management decision for Q4', authorised_by: '' })));
ok('C4. Back-dated WEF needs explicit retro authorisation', /in the past/.test(err(admin, 'charge.save', { state: 'PAUSED', wef: day(-5), reason: 'Management decision for Q4', authorised_by: 'MD email 28-Nov' })));
let cc = call(admin, 'charge.save', { state: 'PAUSED', wef: day(-5), reason: 'Management decision for Q4 (back-dating approved by MD)', authorised_by: 'MD email 28-Nov', retro_authorised: true });
ok('C5. Paused WEF recorded with maker, approver and BACK-DATED audit; Finance/HR emailed', cc.state === 'PAUSED' && cc.history[0].retro_authorised === 'TRUE' && cc.history[0].created_by === 'operations.alert@cruxindia.co.in' &&
  rows('Activity_Log').some(l => l.action === 'CHARGE_PAUSE' && /BACK-DATED/.test(l.details)) && S.mails.some(m => /hiring charges PAUSED/.test(m.subject) && /finance@/.test(m.to)));
ok('C6. Charges accrued before the pause are kept (joining before WEF stays DUE)', recOf(reqBA1).status === 'DUE');
const reqBA2 = assistFilled(day(-2), 'Sunil More');
ok('C7. Placement inside the paused period → not charged (EXCLUDED_PAUSED)', recOf(reqBA2).status === 'EXCLUDED_PAUSED' && /paused/.test(recOf(reqBA2).notes));
ok('C8. Finance cannot adjust an excluded fee', /paused/.test(err(fin, 'recv.update', { id: recOf(reqBA2).rec_id, p: { action: 'ADJUST', amount: 100, claim_ref: 'C1' } })));
ok('C9. Contradictory / overlapping entries refused', /already paused/.test(err(admin, 'charge.save', { state: 'PAUSED', wef: day(3), reason: 'Second pause attempt here', authorised_by: 'MD' })) &&
  /must be after the last change/.test(err(admin, 'charge.save', { state: 'ACTIVE', wef: day(-6), reason: 'Resume before pause attempt', authorised_by: 'MD', retro_authorised: true })));
cc = call(admin, 'charge.save', { state: 'ACTIVE', wef: day(7), reason: 'Pause window ends as decided', authorised_by: 'MD email 28-Nov' });
ok('C10. Resume scheduled for a future WEF (still paused today; periods listed)', cc.state === 'PAUSED' && cc.scheduled.length === 1 && cc.periods.length === 2 && cc.periods[0].to === day(6));
const reqBA3 = assistFilled(day(10), 'Kiran Rao');
ok('C11. Placement after the resume WEF → chargeable (DUE)', recOf(reqBA3).status === 'DUE');
ok('C12. Effective entries cannot be cancelled', /already in effect/.test(err(admin, 'charge.cancel', { id: cc.history.find(h => h.state === 'PAUSED').cc_id, reason: 'oops' })));

// MIS & invoice-ready statements
let mis = call(fin, 'charge.mis', { filters: { from: day(-30), to: day(30) } });
const cls = id => mis.rows.find(r => r.req_id === id).class;
ok('M1. MIS classes: eligible / excluded due to pause', cls(reqBA1) === 'ELIGIBLE' && cls(reqBA2) === 'EXCLUDED_PAUSE' && cls(reqBA3) === 'ELIGIBLE' && mis.totals.eligible === 35400 && mis.totals.excluded === 17700);
ok('M2. MIS rows carry Accounts columns (BA, location, req, candidate, date, rate, period)', (() => { const r = mis.rows.find(x => x.req_id === reqBA2); return r.ba_firm === 'Sai Associates' && r.location === 'Pune – HO' && r.candidate === 'Sunil More' && r.rate === 15000 && /Paused/.test(r.period) && r.total === 0; })());
ok('M3. BA-wise, location-wise and period-wise MIS', mis.by_ba.length === 1 && mis.by_ba[0].records === 3 && mis.by_location.length === 1 && mis.by_period.length >= 1);
ok('M4. HR can view MIS but cannot create invoice drafts; requesters and BAs cannot see MIS', !!call(hr, 'charge.mis') && /permission/.test(err(hr, 'inv.create', { ba: 'BA-SAI', period_from: day(-30), period_to: day(30) })) && /permission/.test(err(bm, 'charge.mis')) && /permission/.test(err(ba, 'charge.mis')));
let inv = call(fin, 'inv.create', { ba: 'BA-SAI', period_from: day(-30), period_to: day(30) });
ok('I-1. Invoice-ready draft includes only eligible records (not the paused one)', inv.status === 'DRAFT' && inv.rec_ids.length === 2 && inv.total === 35400 && inv.rec_ids.indexOf(recOf(reqBA2).rec_id) < 0 && !!inv.pdf_file_id);
ok('I-2. Duplicate invoice drafts impossible (records already in a draft)', /No eligible/.test(err(fin, 'inv.create', { ba: 'BA-SAI', period_from: day(-30), period_to: day(30) })) && call(fin, 'charge.mis').rows.find(r => r.req_id === reqBA1).class === 'PENDING_VERIFICATION');
ok('I-3. Claim adjustment blocked while in an invoice draft', /invoice-ready statement/.test(err(fin, 'recv.update', { id: recOf(reqBA1).rec_id, p: { action: 'ADJUST', amount: 100, claim_ref: 'C1' } })));
ok('I-4. Maker cannot verify own draft (Accounts authorisation kept)', /Another Finance/.test(err(fin, 'inv.verify', { id: inv.inv_id })));
inv = call(admin, 'inv.verify', { id: inv.inv_id, note: 'Checked against joining reports' });
ok('I-5. Issue needs the accounting-system invoice number (tool never numbers invoices)', /invoice number/.test(err(fin, 'inv.issue', { id: inv.inv_id, invoice_date: TODAY })));
inv = call(fin, 'inv.issue', { id: inv.inv_id, invoice_ref: 'CRX/BA/2026/101', invoice_date: TODAY });
ok('I-6. Issued: receivables marked invoiced; MIS shows Already invoiced', inv.status === 'ISSUED' && recOf(reqBA1).status === 'INVOICED' && call(fin, 'charge.mis').rows.find(r => r.req_id === reqBA3).class === 'INVOICED');
ok('I-7. Issued invoices cannot be voided (credit-note process instead)', /credit note/.test(err(fin, 'inv.void', { id: inv.inv_id, reason: 'x' })));
const pdf = call(fin, 'inv.pdf', { id: inv.inv_id });
ok('I-8. Invoice-ready statement PDF downloadable', pdf.base64.length > 0 && /pdf/i.test(pdf.mime));
const reqBA4 = assistFilled(day(-20), 'Kiran Rao');
const inv2 = call(fin, 'inv.create', { ba: 'BA-SAI', period_from: day(-40), period_to: day(30) });
ok('V2. A new filled BA hire can be put in a fresh invoice draft', inv2.status === 'DRAFT' && inv2.rec_ids.indexOf(recOf(reqBA4).rec_id) >= 0);
ok('V2b. Voiding needs a reason', /Give a reason/.test(err(fin, 'inv.void', { id: inv2.inv_id, reason: '' })));
const vd = call(fin, 'inv.void', { id: inv2.inv_id, reason: 'Wrong period chosen' });
ok('V3. Void frees its records for the next draft; voiding twice is refused', vd.status === 'VOID' && !recOf(reqBA4).invoice_id && /Already void/.test(err(fin, 'inv.void', { id: inv2.inv_id, reason: 'again' })) &&
  call(fin, 'inv.create', { ba: 'BA-SAI', period_from: day(-40), period_to: day(30) }).rec_ids.indexOf(recOf(reqBA4).rec_id) >= 0);
// cancelling the scheduled resume puts reqBA3 (already invoiced) inside a pause → never silently changed; flagged
cc = call(admin, 'charge.cancel', { id: cc.scheduled[0].cc_id, reason: 'Pause extended by management' });
mis = call(fin, 'charge.mis');
ok('C13. Cancelling the scheduled resume keeps the invoiced record unchanged but flags it for adjustment', recOf(reqBA3).status === 'INVOICED' && /adjustment/.test(mis.rows.find(r => r.req_id === reqBA3).remarks) && cc.scheduled.length === 0 && cc.history.some(h => h.status === 'CANCELLED'));
const xl = call(fin, 'charge.xlsx', { filters: {} });
ok('M5. Excel export (MIS, by BA, by location, by period); temp sheet removed', /\.xlsx$/.test(xl.name) && xl.base64.length > 0 && Object.values(S.drive).filter(f => /^Accounts_MIS_/.test(f.name || '') && !f.trashed).length === 0);

// BA onboarding, documents shared with the BA
let bon = call(hr, 'onb.create', { kind: 'BA', req_id: reqBA1 });
ok('B1. BA onboarding prefilled from the BA requisition/profile', bon.kind === 'BA' && bon.ba_firm === 'Sai Associates' && bon.subject_email === 'ba.partner@gmail.com');
ok('B2. One active BA onboarding per BA', /already exists/.test(err(hr, 'onb.create', { kind: 'BA', subject_email: 'ba.partner@gmail.com', ba_firm: 'Sai Associates' })));
ok('B3. Employee documents cannot be added to BA onboarding (separate libraries)', /employee document/.test(err(hr, 'doc.create', { doc_type: 'OFFER_LETTER', onb_id: bon.onb_id })));
ok('B4. BA sees own BA onboarding; other BA does not', call(ba, 'onb.list').length === 1 && call(ba2, 'onb.list').length === 0 && /access denied/.test(err(ba2, 'onb.get', { id: bon.onb_id })));
const kycUp = err(ba, 'onb.upload', { id: bon.onb_id, key: 'BA_KYC', file: { name: 'gst.pdf', mimeType: 'application/pdf', base64: 'JVBERg==' } }); bon = call(hr, 'onb.tick', { id: bon.onb_id, key: 'BA_KYC', note: 'PAN, GST, cheque seen' });
ok('B5. KYC is not uploaded – HR ticks "received"; BA acknowledges SOP in the app', /cannot upload/.test(kycUp) && bon.items.find(i => i.key === 'BA_KYC').status === 'DONE' && call(ba, 'onb.ack', { id: bon.onb_id, key: 'BA_SOP_ACK', name: 'BA Partner' }).items.find(i => i.key === 'BA_SOP_ACK').status === 'DONE');
ok('B6. BA cannot tick HR items, cannot read other BA files', /HR and Admin only/.test(err(ba, 'onb.tick', { id: bon.onb_id, key: 'BA_VERIFICATION' })) && /access denied/i.test(err(ba2, 'onb.get', { id: bon.onb_id })));
ok('B7. Final approval is Admin-only', (() => { const e = err(hr, 'onb.tick', { id: bon.onb_id, key: 'BA_FINAL_APPROVAL', note: 'x' }); return /Only Admin/.test(e); })());
let agr = call(hr, 'doc.create', { doc_type: 'BA_AGREEMENT', onb_id: bon.onb_id });
ok('B8. BA agreement pre-filled from the BA profile (firm, address, signatory)', agr.fields['ba.firm'] === 'Sai Associates' && /MG Road/.test(agr.fields['ba.address']) && agr.fields['ba.signatory_name'] === 'BA Partner' && agr.fields['ba.signatory_designation'] === 'Proprietor' && agr.fields['ba.gstin'] === '27ABCDE1234F1Z5' && agr.library === 'BA');
const fee = call(hr, 'doc.create', { doc_type: 'BA_COMMERCIAL_ANNEXURE', onb_id: bon.onb_id });
ok('B9. Commercial annexure fee table comes from the Finance-approved rate card (not typed or AI)', /15,000/.test(call(hr, 'doc.preview', { id: fee.doc_id }).html) && /Slab A/.test(call(hr, 'doc.preview', { id: fee.doc_id }).html));
ok('B10. BA agreement wording avoids employment terms', !/appoint|salary|your employment|employer/i.test(call(hr, 'doc.preview', { id: agr.doc_id }).html.replace(/<[^>]+>/g, ' ').replace(/Crux India – Hiring Requisitions/g, '')));
ok('B11. Nothing is visible to the BA before issue', call(ba, 'doc.party').length === 0 && /access denied/.test(err(ba, 'doc.download', { id: fee.doc_id, kind: 'party' })));
call(hr, 'doc.save', { id: fee.doc_id, p: { fields: { 'ba.code': 'BA-SAI', 'ba.commencement_date': day(1) } } });
call(admin, 'clause.approve', { key: 'BA_PAYMENT_TERMS' }); call(admin, 'tpl.approve', { id: rows('Doc_Templates').find(x => x.doc_type === 'BA_COMMERCIAL_ANNEXURE' && x.is_current === 'TRUE').tpl_id });
call(hr, 'doc.submit', { id: fee.doc_id, reviewer: 'approver@cruxindia.co.in' }); call(appr, 'doc.decide', { id: fee.doc_id, decision: 'APPROVE' }); call(hr, 'doc.issue', { id: fee.doc_id });
ok('B12. Issued + shared BA document visible and downloadable by that BA only', call(ba, 'doc.party').length === 1 && !!call(ba, 'doc.download', { id: fee.doc_id, kind: 'party' }).base64 &&
  call(ba2, 'doc.party').length === 0 && /access denied/.test(err(ba2, 'doc.download', { id: fee.doc_id, kind: 'party' })));
ok('B13. BA cannot download through HR routes', /access denied/.test(err(ba, 'doc.download', { id: fee.doc_id, kind: 'pdf' })) && /access denied/.test(err(ba, 'doc.get', { id: fee.doc_id })));
ok('B14. Employee documents never appear to a BA', call(ba, 'doc.party').every(d => !/Offer|Appointment/.test(d.title)));

if (keep > 0) { const dir = process.argv[keep + 1];
  fs.writeFileSync(path.join(dir, 'ba_agreement_draft.docx'), Buffer.from(call(hr, 'doc.download', { id: agr.doc_id, kind: 'draft-docx' }).base64, 'base64'));
  fs.writeFileSync(path.join(dir, 'roles_resp.docx'), Buffer.from(call(hr, 'doc.download', { id: docOf('ROLES_RESP').doc_id, kind: 'docx' }).base64, 'base64'));
  fs.writeFileSync(path.join(dir, 'invoice_statement.html'), ctx.markupToHtml_ ? '' : ''); }
// dashboards & regression
ok('X1. Dashboard counters for HR and approver', call(hr, 'doc.stats').to_issue >= 0 && call(appr, 'doc.stats').review_mine === 0 && call(hr, 'onb.stats').total === 4);
ok('X2. Existing APIs unchanged (requisition list, receivables, reports still work)', call(bm, 'req.listMine').length >= 2 && call(fin, 'recv.list').length >= 3 && !!call(hr, 'report.dashboard', {}));
ok('X3. No new record deletes: requisitions only grew', rows('Requests').length >= reqBefore);

// library audit (04-Dec-2026): approves untouched system rows once; Admin-edited rows are left alone
delete S.props.DOC_LIB_AUDITED; fresh(); X.setup();
const curT = rows('Doc_Templates').filter(t => t.is_current === 'TRUE'), curC = rows('Doc_Clauses').filter(c => c.is_current === 'TRUE');
ok('L1. Library audit approves every untouched current template and clause', curT.filter(t => t.created_by !== 'operations.alert@cruxindia.co.in').every(t => t.status === 'APPROVED') && curC.every(c => c.status === 'APPROVED') && curC.length === 25);
ok('L2. Admin-edited template (JD v2) is not touched by the audit', curT.find(t => t.doc_type === 'JD').created_by === 'operations.alert@cruxindia.co.in' && !/Library audit/.test(curT.find(t => t.doc_type === 'JD').notes || '') && curT.find(t => t.doc_type === 'JD').version == 2);
ok('L3. Audit is recorded and runs only once', rows('Activity_Log').filter(l => l.action === 'DOC_LIBRARY_AUDIT').length === 1 && (fresh(), X.setup(), rows('Activity_Log').filter(l => l.action === 'DOC_LIBRARY_AUDIT').length === 1));
ok('L4. The template list no longer offers the joining documents CRUX Policy makes', call(hr, 'tpl.list', { library: 'EMPLOYEE' }).every(t => ['APPOINTMENT_LETTER', 'COMP_ANNEXURE', 'KRA_KPI', 'POLICY_ACK', 'CODE_OF_CONDUCT_ACK'].indexOf(t.doc_type) < 0) &&
  call(hr, 'tpl.list', { library: 'EMPLOYEE' }).some(t => t.doc_type === 'OFFER_LETTER'));
ok('L5. No hard-coded commercial terms left in BA clauses (notice and non-solicit periods are fields)', /\{\{ba\.notice_days\}\}/.test(curC.find(c => /^BA_TERMINATION/.test(c.clause_key)).text) && !/12 months|30 days/.test(curC.filter(c => /^BA_/.test(c.clause_key)).map(c => c.text).join(' ')));

/* ---------- P-series: current BA policy (04-Dec-2026) – no hiring fee; payroll chosen at onboarding; Finance only for Crux payroll, at the end ---------- */
set('BA_HIRING_FEE_ENABLED', 'FALSE');
ok('P1. With hiring fees off, a fee-based BA request cannot be sent', /not in use/.test(err(ba, 'req.submit', { id: call(ba, 'req.saveDraft', { data: assistDraft }).req_id })) && call(ba, 'me.get').lookups.BA_FEE === false);
const baReqDraft = Object.assign({}, draft, { track: 'BA_DEPLOY', department: 'Business Associates', positions: 3, justification: 'Nagpur BA unit needs three field verifiers',
  ba_details: { ba_firm: 'Sai Associates', ba_code: 'BA-SAI', ba_location: 'Nagpur Unit 2', deploy_start: day(20), ba_signatory_name: 'BA Partner', ba_signatory_email: 'ba.partner@gmail.com' } });
const finMails = () => S.mails.filter(m => /finance@/.test(m.to)).length;
let pr = call(ba, 'req.submit', { id: call(ba, 'req.saveDraft', { data: baReqDraft }).req_id }); const reqP = pr.req_id;
ok('P2. BA requirement is sent without any monthly recovery amount (decided at onboarding)', pr.status === 'PENDING_DEPT_HEAD' && pr.track === 'BA_DEPLOY');
call(dhba, 'appr.dept', { id: reqP, decision: 'APPROVE' });
const undP = call(ba, 'und.view', { t: tokenOf(reqP) });
ok('P3. Undertaking states no fee and both payroll options', /No fee is charged/.test(undP.terms_text) && /Crux India payroll/.test(undP.terms_text) && /Paid directly by us/.test(undP.terms_text) && !/Rs \d/.test(undP.terms_text));
const fm0 = finMails();
call(ba, 'und.accept', { t: tokenOf(reqP), name: 'BA Partner' });
ok('P4. BA acceptance → Approved with no Finance approval, no receivable and no Finance email', call(hr, 'req.get', { id: reqP }).status === 'APPROVED' && !rows('BA_Receivables').some(x => x.req_id === reqP) && finMails() === fm0 &&
  !rows('Approvals').some(a => a.req_id === reqP && a.stage === 'FINANCE'));
call(hr, 'hr.update', { id: reqP, patch: { recruiter_email: 'hr@cruxindia.co.in', status: 'SOURCING', hr_checks: { complete: true, dept_verified: true, ba_verified: true } } });
call(hr, 'hr.update', { id: reqP, patch: { status: 'INTERVIEWS' } }); call(hr, 'hr.update', { id: reqP, patch: { status: 'OFFER_RELEASED', offer_date: TODAY, candidate_name: 'Sample Candidate P' } });
ok('P5. Onboarding a BA hire needs the payroll choice', /Choose the payroll/.test(err(hr, 'onb.create', { kind: 'EMPLOYEE', req_id: reqP, subject_name: 'Paid By BA' })) &&
  /monthly amount/.test(err(hr, 'onb.create', { kind: 'EMPLOYEE', req_id: reqP, subject_name: 'Crux Pay', payroll: 'CRUX' })));
const fm1 = finMails();
const oBA = call(hr, 'onb.create', { kind: 'EMPLOYEE', req_id: reqP, subject_name: 'Paid By BA', payroll: 'BA' });
const na = k => oBA.items.find(i => i.key === k).status === 'NA';
ok('P6. Paid by the BA: no receivable, no Finance email; Crux offer/appointment/compensation/HRMS and Finance items not applicable', oBA.payroll === 'BA' && !oBA.rec_id && finMails() === fm1 &&
  !rows('BA_Receivables').some(x => x.onb_id === oBA.onb_id) && ['APPT_ISSUED', 'SIGNED_ACCEPTANCE', 'HRMS_INFO', 'FINANCE_CLAIM', 'OFFER_ACCEPTED'].every(na) && !na('JOINING_DOCS_RECEIVED') && !na('POLICY_ACK_RECEIVED'));
ok('P7. Finance cannot see a BA-paid onboarding', /access denied/.test(err(fin, 'onb.get', { id: oBA.onb_id })) && !call(fin, 'onb.list', {}).some(x => x.onb_id === oBA.onb_id));
const jBA = call(hr, 'journey.get', { onb: oBA.onb_id });
ok('P6b. A hire paid by the BA: no joining pack from Crux – the hire page goes from Selected straight to the onboarding checklist; the joining-pack calls refuse it',
  jBA.steps.map(x => x.key).join(',') === 'REQUEST,APPROVALS,RECRUITMENT,START,ONBOARDING' && /paid by a BA|BA/.test(err(hr, 'gov.preflight', { id: oBA.onb_id })), jBA.steps.map(x => x.key).join(','));
const oCX = call(hr, 'onb.create', { kind: 'EMPLOYEE', req_id: reqP, subject_name: 'Crux Pay', payroll: 'CRUX', monthly_recovery: 28500, claim_ref: 'CLM-NGP' });
const recCX = rows('BA_Receivables').find(x => x.onb_id === oCX.onb_id);
ok('P8. Crux payroll: per-person salary recovery created and Finance emailed to confirm the deduction', recCX && recCX.type === 'SALARY_RECOVERY' && Number(recCX.total) === 28500 && recCX.status === 'COMMITTED' && oCX.rec_id === recCX.rec_id &&
  S.mails.some(m => /finance@/.test(m.to) && /confirm claim deduction/.test(m.subject) && /28,500/.test(m.body)));
const fiItem = oCX.items.find(i => i.key === 'FINANCE_CLAIM');
ok('P9. "Finance confirms salary deduction" is pending with Finance; HR cannot tick it', fiItem.status === 'PENDING' && fiItem.owner === 'FINANCE' && /Only Finance/.test(err(hr, 'onb.tick', { id: oCX.onb_id, key: 'FINANCE_CLAIM', note: 'x' })));
ok('P10. Final HR verification is blocked until Finance has confirmed', /Finance confirms/.test(err(hr, 'onb.tick', { id: oCX.onb_id, key: 'HR_VERIFICATION', note: 'ok' })));
ok('P11. Finance sees the record, its dashboard counts it, and must note how the deduction is set up', call(fin, 'onb.get', { id: oCX.onb_id }).items.find(i => i.key === 'FINANCE_CLAIM').can.tick &&
  call(fin, 'onb.stats').my_actions >= 1 && /deduction is set up/.test(err(fin, 'onb.tick', { id: oCX.onb_id, key: 'FINANCE_CLAIM' })));
const afterFin = call(fin, 'onb.tick', { id: oCX.onb_id, key: 'FINANCE_CLAIM', note: 'Deduct from Jan-2027 claim, CLM-NGP' });
ok('P12. Finance confirmation recorded and audited; Finance sees no HR-only data', afterFin.items.find(i => i.key === 'FINANCE_CLAIM').status === 'DONE' && rows('Activity_Log').some(l => l.action === 'ONB_ITEM_DONE' && l.field === 'FINANCE_CLAIM') &&
  !afterFin.documents && afterFin.notes === '');
call(hr, 'hr.update', { id: reqP, patch: { status: 'FILLED', joining_date: day(-2), candidate_name: 'Crux Pay, Paid By BA', positions_filled: 2 } });
const recFilled = rows('BA_Receivables').find(x => x.onb_id === oCX.onb_id);
ok('P13. On joining the per-person recovery starts (1 person, not all positions)', recFilled.status === 'RECOVERING' && Number(recFilled.total) === 28500 && Number(recFilled.positions) === 1 && recFilled.due_from === day(-2));
ok('P14. Changing payroll needs a reason; Crux → BA cancels the recovery and tells Finance to stop', /reason/.test(err(hr, 'onb.payroll', { id: oCX.onb_id, payroll: 'BA' })) &&
  call(hr, 'onb.payroll', { id: oCX.onb_id, payroll: 'BA', reason: 'BA decided to pay directly' }).payroll === 'BA' && rows('BA_Receivables').find(x => x.rec_id === recFilled.rec_id).status === 'CANCELLED' &&
  S.mails.some(m => /finance@/.test(m.to) && /stop the salary deduction/.test(m.body)));
const back = call(hr, 'onb.payroll', { id: oCX.onb_id, payroll: 'CRUX', monthly_recovery: 30000, reason: 'Back on Crux payroll' });
ok('P15. BA → Crux creates a new recovery and resets the Finance confirmation', back.payroll === 'CRUX' && back.items.find(i => i.key === 'FINANCE_CLAIM').status === 'PENDING' &&
  rows('BA_Receivables').filter(x => x.onb_id === oCX.onb_id && x.status !== 'CANCELLED').length === 1 && Number(rows('BA_Receivables').find(x => x.rec_id === back.rec_id).total) === 30000);
ok('P16. Branch / BA users never see the claim amount', call(ba, 'onb.list', {}).every(x => x.monthly_recovery === '' || x.monthly_recovery === undefined));
ok('P17. Company-track onboarding is unaffected (payroll = company, Finance item not applicable)', (() => { const o = rows('Onboarding').find(x => x.kind === 'EMPLOYEE' && x.req_id === reqA); const v = call(hr, 'onb.get', { id: o.onb_id });
  return v.payroll === 'COMPANY' && v.items.find(i => i.key === 'FINANCE_CLAIM').status === 'NA' && v.items.find(i => i.key === 'APPT_ISSUED').status !== 'NA'; })());

/* ---------- N-series: HR corrects the number of positions (04-Dec-2026) ---------- */
const nReq = call(bm, 'req.submit', { id: call(bm, 'req.saveDraft', { data: draft }).req_id }).req_id;
ok('N1. Branch user cannot change positions; reason required', /permission/i.test(err(bm, 'hr.positions', { id: nReq, positions: 2, reason: 'need two' })) && /reason/.test(err(hr, 'hr.positions', { id: nReq, positions: 2 })));
let nv = call(hr, 'hr.positions', { id: nReq, positions: 2, reason: 'Requirement is 2, sent as 1 by mistake' });
ok('N2. Before approval HR changes 1 → 2 directly; cost recalculated; approver and requester emailed; audited', nv.positions == 2 && Number(rows('Requests').find(x => x.req_id === nReq).total_annual_cost) > 0 &&
  S.mails.some(m => m.subject.indexOf('[' + nReq + '] Number of positions changed: 1 → 2') === 0 && /dh\.ops@/.test(m.to) && /branch\.pune@/.test(m.to)) && rows('Activity_Log').some(l => l.req_id === nReq && l.action === 'POSITIONS_CHANGED'));
const costOne = Number(rows('Requests').find(x => x.req_id === reqPending).total_annual_cost), costTwo = Number(rows('Requests').find(x => x.req_id === nReq).total_annual_cost);
ok('N3. Yearly cost doubles with the positions', costTwo === costOne * 2 || Math.abs(costTwo - 2 * costOne) < 2, costOne + ' / ' + costTwo);
call(dh, 'appr.dept', { id: nReq, decision: 'APPROVE' });
ok('N4. After approval an increase needs evidence of the approvers\' agreement', /already approved for 2/.test(err(hr, 'hr.positions', { id: nReq, positions: 3, reason: 'One more needed' })) &&
  /confirmation/.test(err(hr, 'hr.positions', { id: nReq, positions: 3, reason: 'One more needed', channel: 'WhatsApp', note: 'Ops Head OK at 3 pm' })));
nv = call(hr, 'hr.positions', { id: nReq, positions: 3, reason: 'One more needed', channel: 'WhatsApp', note: 'Ops Head OK on WhatsApp at 3 pm', confirm: true });
ok('N5. Increase with evidence recorded in the thread; Finance (pending) emailed', nv.positions == 3 && nv.conversation.some(m => /2 → 3/.test(m.text) && /WhatsApp/.test(m.text)) && S.mails.some(m => /2 → 3/.test(m.subject) && /finance@/.test(m.to)));
nv = call(hr, 'hr.positions', { id: nReq, positions: 2, reason: 'Back to two after review' });
ok('N6. A decrease after approval needs no evidence', nv.positions == 2);
const nBA = call(ba, 'req.submit', { id: call(ba, 'req.saveDraft', { data: Object.assign({}, baReqDraft, { positions: 1 }) }).req_id }).req_id; call(dhba, 'appr.dept', { id: nBA, decision: 'APPROVE' });
const oldTok = tokenOf(nBA), oldUnd = rows('Requests').find(x => x.req_id === nBA).und_id;
call(hr, 'hr.positions', { id: nBA, positions: 2, reason: 'BA needs two', channel: 'Email', note: 'BA head mail 4-Dec', confirm: true });
ok('N8. Waiting for the BA: undertaking re-issued for the new number; old link no longer works', rows('BA_Undertakings').find(u => u.und_id === oldUnd).status === 'SUPERSEDED' && tokenOf(nBA) !== oldTok &&
  /Positions: 2/.test(call(ba, 'und.view', { t: tokenOf(nBA) }).terms_text) && !!err(ba, 'und.accept', { t: oldTok, name: 'BA Partner' }));
ok('N7. Closed requisitions cannot be changed', /closed/.test(err(hr, 'hr.positions', { id: reqP, positions: 5, reason: 'test closed requisition' })));

/* ---------- D-series: duplicate users (04-Dec-2026) ---------- */
{ // D1: an execution that waited for the lock must not see a copy of Users from before another execution's write
  fresh(); X.readAll_('Users'); const stale = Object.assign({}, X.DB_, { cache: {} });
  fresh(); X.withLock_(() => X.append_('Users', { user_id: '987654321', email: 'race@cruxindia.co.in', name: 'Race', roles: 'REQUESTER', status: 'ACTIVE', created_at: X.now_() })); X.finish_();
  Object.assign(X.DB_, stale, { cache: {}, locked: false });
  const seen = X.withLock_(() => X.readAll_('Users').some(u => u.email === 'race@cruxindia.co.in'));
  ok('U1. Inside the lock the latest Users data is read (stale cached copy caused duplicate sign-up rows)', seen);
}
fresh(); X.withLock_(() => X.append_('Users', { user_id: 'OLD-ID-1', email: 'Dup.User@cruxindia.co.in', name: 'Dup User', roles: 'REQUESTER,HR', status: 'ACTIVE', created_at: X.now_() })); X.finish_();
const dupTok = login('dup.user@cruxindia.co.in', 'Dup User');
const dupRows = rows('Users').filter(u => String(u.email).toLowerCase() === 'dup.user@cruxindia.co.in');
ok('U2. Sign-in with an email that already has a row re-links that row – no second row, roles kept', dupRows.length === 1 && dupRows[0].user_id === SUBS['dup.user@cruxindia.co.in'] && /HR/.test(dupRows[0].roles) &&
  rows('Activity_Log').some(l => l.action === 'USER_REBOUND'));
// existing duplicates in the sheet (as found on live): same email twice, roles on one row, requests on the other ID
fresh(); X.withLock_(() => { X.append_('Users', { user_id: '555000111', email: 'twice@cruxindia.co.in', name: 'Twice', roles: 'REQUESTER', status: 'ACTIVE', profile_complete: 'TRUE', designation: 'Branch Manager', created_at: '2026-12-01T05:00:00Z', last_login: '2026-12-04T10:00:00Z' });
  X.append_('Users', { user_id: '', email: 'TWICE@cruxindia.co.in', name: 'Twice', roles: 'REQUESTER,FINANCE', status: 'ACTIVE', mobile: '9800000000', created_at: '2026-11-30T05:00:00Z', notes: 'Invited' });
  X.append_('Users', { user_id: '555000999', email: 'twice@cruxindia.co.in', name: 'Twice', roles: 'REQUESTER', status: 'ACTIVE', created_at: '2026-12-02T05:00:00Z', last_login: '2026-12-02T06:00:00Z' });
  const r = X.readAll_('Requests')[0]; X.writeRow_('Requests', r, { requester_sub: '555000999' }); }); X.finish_();
const reqMoved = rows('Requests')[0].req_id;
ok('U3. Only Admin can merge duplicates', /permission/i.test(err(hr, 'admin.usersDedupe')));
const dd = call(admin, 'admin.usersDedupe');
const tw = rows('Users').filter(u => String(u.email).toLowerCase() === 'twice@cruxindia.co.in');
ok('U4. Merge keeps one row (the one signed in last), unions roles, fills blanks, re-points requests', tw.length === 1 && tw[0].user_id === '555000111' && /FINANCE/.test(tw[0].roles) &&
  String(tw[0].mobile) === '9800000000' && tw[0].designation === 'Branch Manager' && tw[0].created_at === '2026-11-30T05:00:00Z' && rows('Requests').find(r => r.req_id === reqMoved).requester_sub === '555000111' &&
  dd.merged.some(m => m.email === 'twice@cruxindia.co.in' && m.removed === 2));
ok('U5. Every email now appears once in Users; merge is audited and safe to re-run', (() => { const e = rows('Users').map(u => String(u.email).toLowerCase()); return e.length === new Set(e).size; })() &&
  rows('Activity_Log').some(l => l.action === 'USER_MERGED') && call(admin, 'admin.usersDedupe').merged.length === 0);
fresh(); X.withLock_(() => X.append_('Users', { user_id: '', email: 'hr@cruxindia.co.in', name: 'HR dup', roles: 'REQUESTER', status: 'ACTIVE', created_at: X.now_() })); X.finish_();
fresh(); X.setup();
ok('U6. setup() also merges duplicates', rows('Users').filter(u => String(u.email).toLowerCase() === 'hr@cruxindia.co.in').length === 1);

/* ---------- V-series: who can see what (05-Dec-2026 privacy review) ---------- */
const vReq = call(bm, 'req.submit', { id: call(bm, 'req.saveDraft', { data: Object.assign({}, draft, { justification: 'Privacy test request for Pune' }) }).req_id }).req_id;
call(hr, 'conv.post', { id: vReq, text: 'Please confirm the budget line' });
const lastConvMail = S.mails.filter(m => m.subject.indexOf('[' + vReq + ']') === 0).pop();
ok('V1. While with the Department Head, Finance cannot open the request and is not emailed about it', /access denied/i.test(err(fin, 'req.get', { id: vReq })) &&
  !call(fin, 'req.list', {}).some(x => x.req_id === vReq) && lastConvMail && !/finance@/.test(lastConvMail.to));
ok('V2. Another user cannot open or list it', /access denied/i.test(err(ba, 'req.get', { id: vReq })) && !call(ba, 'req.list', {}).some(x => x.req_id === vReq));
call(hr, 'hr.update', { id: vReq, patch: { hr_remarks: 'Internal: candidate pipeline weak' } });
ok('V3. HR-internal remarks are not sent to the requester or approver; HR sees them', call(bm, 'req.get', { id: vReq }).hr_remarks === '' && call(dh, 'req.get', { id: vReq }).hr_remarks === '' &&
  call(hr, 'req.get', { id: vReq }).hr_remarks === 'Internal: candidate pipeline weak');
call(dh, 'appr.dept', { id: vReq, decision: 'APPROVE' });
ok('V4. Once it reaches Finance, Finance can open it; the Department Head who approved keeps access', !!call(fin, 'req.get', { id: vReq }).req_id && !!call(dh, 'req.get', { id: vReq }).req_id);
fresh(); X.withLock_(() => X.append_('Users', { user_id: '', email: 'not.yet@cruxindia.co.in', name: 'Not Yet', roles: 'REQUESTER', status: 'ACTIVE', created_at: X.now_() })); X.finish_();
const routeBefore = S.mails.filter(m => /not\.yet@/.test(m.to)).length;
call(admin, 'admin.routingSave', { department: 'Legal', head: 'not.yet@cruxindia.co.in' }); call(admin, 'admin.routingSave', { department: 'Compliance', head: 'not.yet@cruxindia.co.in' });
ok('V5. Saving several departments for the same person sends at most one invite a day', S.mails.filter(m => /not\.yet@/.test(m.to)).length - routeBefore <= 1);
const vReq2 = call(bm, 'req.submit', { id: call(bm, 'req.saveDraft', { data: Object.assign({}, draft, { department: 'Legal', justification: 'Legal team needs one more person' }) }).req_id }).req_id;
ok('V6. HR is warned when the approver has never signed in', call(hr, 'req.get', { id: vReq2 }).approver_not_active === 'not.yet@cruxindia.co.in' && !call(bm, 'req.get', { id: vReq2 }).approver_not_active);

/* ---------- M-series: managers see only their department / team (05-Dec-2026) ---------- */
call(admin, 'admin.lookupSave', { row: { category: 'ROUTING', value: 'Sales', parent: '*', label: 'head.sales@cruxindia.co.in' } });
const hs = login('head.sales@cruxindia.co.in', 'Sales Head'); call(hs, 'me.saveProfile', { profile: Object.assign({ user_type: 'CRUX_BM' }, prof, { name: 'Sales Head', department: 'Sales', reporting_manager_email: 'md@cruxindia.co.in' }) });
const sx = login('exec.sales@cruxindia.co.in', 'Sales Exec'); call(sx, 'me.saveProfile', { profile: Object.assign({ user_type: 'CRUX_BM' }, prof, { name: 'Sales Exec', department: 'Sales', reporting_manager_email: 'head.sales@cruxindia.co.in' }) });
const tm = login('team.member@cruxindia.co.in', 'Team Member'); call(tm, 'me.saveProfile', { profile: Object.assign({ user_type: 'CRUX_BM' }, prof, { name: 'Team Member', department: 'Operations', reporting_manager_email: 'head.sales@cruxindia.co.in' }) });
const salesReq = call(sx, 'req.submit', { id: call(sx, 'req.saveDraft', { data: Object.assign({}, draft, { department: 'Sales', justification: 'Sales team needs a new executive' }) }).req_id }).req_id;
const opsReq = call(bm, 'req.submit', { id: call(bm, 'req.saveDraft', { data: Object.assign({}, draft, { justification: 'Ops request for visibility test' }) }).req_id }).req_id;
const teamReq = call(tm, 'req.submit', { id: call(tm, 'req.saveDraft', { data: Object.assign({}, draft, { justification: 'Raised by a Sales Head team member in Operations' }) }).req_id }).req_id;
ok('M1. A Department Head sees requests of the department they head', !!call(hs, 'req.get', { id: salesReq }).req_id && call(hs, 'req.list', {}).some(x => x.req_id === salesReq));
ok('M2. …and of their own team, even in another department', !!call(hs, 'req.get', { id: teamReq }).req_id);
ok('M3. …but not other departments requests', /access denied/i.test(err(hs, 'req.get', { id: opsReq })) && !call(hs, 'req.list', {}).some(x => x.req_id === opsReq) &&
  /access denied/i.test(err(dh, 'req.get', { id: salesReq })) && !call(dh, 'report.dashboard', { scope: 'all' }).cards.some(() => false));
ok('M4. Another manager / branch user sees neither', /access denied/i.test(err(bm2, 'req.get', { id: salesReq })) && /access denied/i.test(err(sx, 'req.get', { id: opsReq })));
ok('M5. HR and tool Admin see all', [salesReq, opsReq, teamReq].every(id => !!call(hr, 'req.get', { id: id }).req_id && !!call(admin, 'req.get', { id: id }).req_id));
ok('M6. Only Admin deletes users; a user with requests cannot be deleted', /permission/i.test(err(hr, 'admin.userDelete', { key: 'nobody@x.com', reason: 'test' })) &&
  /suspend the account/.test(err(admin, 'admin.userDelete', { key: 'exec.sales@cruxindia.co.in', reason: 'test' })));
fresh(); X.withLock_(() => X.append_('Users', { user_id: '', email: 'mistake@gmail.com', name: 'Mistake', roles: 'REQUESTER', status: 'ACTIVE', created_at: X.now_() })); X.finish_();
ok('M7. An unused user created by mistake is deleted and audited', call(admin, 'admin.userDelete', { key: 'mistake@gmail.com', reason: 'Created by mistake' }).deleted === 'mistake@gmail.com' &&
  !rows('Users').some(u => u.email === 'mistake@gmail.com') && rows('Activity_Log').some(l => l.action === 'USER_DELETED'));
// one-time data correction (05-Dec): signatory, Manish not a tool admin, remove the mistaken Yahoo ID
fresh(); X.withLock_(() => { X.append_('Users', { user_id: '999001', email: 'manish.s@cruxindia.co.in', name: 'Manish', roles: 'REQUESTER,ADMIN', status: 'ACTIVE', created_at: X.now_() });
  X.append_('Users', { user_id: '999002', email: 'shantanu.suravase@yahoo.com', name: 'Shantanu (Yahoo)', roles: 'REQUESTER', status: 'ACTIVE', created_at: X.now_() }); }); X.finish_();
const sh = login('shantanu.suravase@cruxindia.co.in', 'Shantanu Suravase'); call(sh, 'me.saveProfile', { profile: Object.assign({ user_type: 'CRUX_BM' }, prof, { name: 'Shantanu Suravase', department: 'HR', reporting_manager_email: 'md@cruxindia.co.in' }) });
const shReq = call(sh, 'req.submit', { id: call(sh, 'req.saveDraft', { data: Object.assign({}, draft, { department: 'HR', justification: 'HR head own request raised before the head was set' }) }).req_id });
const shWasPending = shReq.status === 'PENDING_DEPT_HEAD';
delete S.props.DATA_FIXES_DONE; call(hr, 'me.get'); call(hr, 'me.get');
ok('M8. Data correction applied once on the first request after deployment (the 18-Dec fix makes HR – Shantanu Suravase – the authorised signatory)', X.settings_().DOC_SIGNATORY_NAME === 'Shantanu Suravase' && X.settings_().DOC_SIGNATORY_DESIGNATION === 'AVP Human Resources and Business Intelligence' &&
  !/ADMIN/.test(rows('Users').find(u => u.email === 'manish.s@cruxindia.co.in').roles) && !rows('Users').some(u => u.email === 'shantanu.suravase@yahoo.com') &&
  new Set(rows('Activity_Log').filter(l => l.action === 'DATA_FIX').map(l => (l.entity_id || l.record_id || l.new_value))).size === 21 && rows('Activity_Log').some(l => l.action === 'REMIND_ALL'));
const headOf = d => (rows('Lookup_Master').find(x => x.category === 'ROUTING' && x.value === d && (!x.parent || x.parent === '*') && String(x.active).toUpperCase() === 'TRUE') || {}).label;
ok('H1. Data correction: PMO and Business Intelligence departments added; Manish heads Operations, Administration, PMO; Shantanu heads HR and BI',
  ['PMO', 'Business Intelligence'].every(d => rows('Lookup_Master').some(x => x.category === 'DEPARTMENT' && x.value === d)) &&
  ['Operations', 'Administration', 'PMO'].every(d => headOf(d) === 'manish.s@cruxindia.co.in') && ['HR', 'Business Intelligence'].every(d => headOf(d) === 'shantanu.suravase@cruxindia.co.in'));
const shAfter = rows('Requests').find(r => r.req_id === shReq.req_id);
ok('H2. A request an HOD raised for their own department that was waiting for approval moves on (approval not needed, recorded)', shWasPending && shAfter.status === 'PENDING_FINANCE' &&
  /Head of HR/.test(shAfter.dept_head_by) && rows('Activity_Log').some(l => l.action === 'HOD_BYPASS' && l.entity_id === shReq.req_id));
const mn = login('manish.s@cruxindia.co.in', 'Manish'); call(mn, 'me.saveProfile', { profile: Object.assign({ user_type: 'CRUX_BM' }, prof, { name: 'Manish S', department: 'Operations', reporting_manager_email: 'md@cruxindia.co.in' }) });
const adx = login('admin.exec@cruxindia.co.in', 'Admin Exec'); call(adx, 'me.saveProfile', { profile: Object.assign({ user_type: 'CRUX_BM' }, prof, { name: 'Admin Exec', department: 'Administration', reporting_manager_email: 'someone.else@cruxindia.co.in' }) });
const admReq = call(adx, 'req.submit', { id: call(adx, 'req.saveDraft', { data: Object.assign({}, draft, { department: 'Administration', justification: 'Front office needs a receptionist for the head office' }) }).req_id });
const pmoReq = call(adx, 'req.submit', { id: call(adx, 'req.saveDraft', { data: Object.assign({}, draft, { department: 'PMO', justification: 'PMO needs an analyst for project tracking' }) }).req_id });
ok('H3. A person heading several departments approves and sees requests of each of them', admReq.dept_head_email === 'manish.s@cruxindia.co.in' && pmoReq.dept_head_email === 'manish.s@cruxindia.co.in' &&
  [admReq.req_id, pmoReq.req_id].every(id => call(mn, 'req.list', {}).some(x => x.req_id === id)) && !!call(mn, 'req.get', { id: admReq.req_id }).req_id);
const mnReq = call(mn, 'req.submit', { id: call(mn, 'req.saveDraft', { data: Object.assign({}, draft, { department: 'Administration', justification: 'CAO own request for Administration' }) }).req_id });
ok('H4. HOD own request for any department they head needs no Department Head approval', mnReq.status === 'PENDING_FINANCE' && mnReq.dept_head_decision === 'APPROVED');
const mnOther = call(mn, 'req.submit', { id: call(mn, 'req.saveDraft', { data: Object.assign({}, draft, { department: 'Sales', justification: 'Request for a department he does not head' }) }).req_id });
ok('H5. …but a request for a department they do not head still goes to that department\'s Head', mnOther.status === 'PENDING_DEPT_HEAD' && mnOther.dept_head_email !== 'manish.s@cruxindia.co.in');
const asg = call(admin, 'admin.routingAssign', { head: 'new.head@cruxindia.co.in', name: 'New Head', departments: ['IT', 'Customer Support'] });
const asg2 = call(admin, 'admin.routingAssign', { head: 'new.head@cruxindia.co.in', departments: ['IT'] });
ok('H6. Admin sets all departments of one person in one go; unticked ones are released', (asg.heads.find(x => x.email === 'new.head@cruxindia.co.in') || {}).departments.sort().join() === 'Customer Support,IT' &&
  (asg2.heads.find(x => x.email === 'new.head@cruxindia.co.in') || {}).departments.join() === 'IT' && headOf('Customer Support') !== 'new.head@cruxindia.co.in' &&
  /permission/i.test(err(hr, 'admin.routingAssign', { head: 'x@cruxindia.co.in', departments: ['IT'] })) && /Unknown department/.test(err(admin, 'admin.routingAssign', { head: 'x@cruxindia.co.in', departments: ['Nope'] })));
const nm = login('new.joiner@cruxindia.co.in', 'New Joiner'); call(nm, 'me.saveProfile', { profile: Object.assign({ user_type: 'CRUX_BM' }, prof, { name: 'New Joiner', department: 'IT', reporting_manager: 'Rahul Mehta', reporting_manager_email: 'rahul.mehta@cruxindia.co.in' }) });
const rm = rows('Users').find(u => u.email === 'rahul.mehta@cruxindia.co.in');
ok('H7. A reporting manager given at signup gets a profile with their name and appears in the people list for everyone at Crux', rm && rm.name === 'Rahul Mehta' && !rm.user_id &&
  call(sx, 'me.get').lookups.PEOPLE.some(p => p.value === 'rahul.mehta@cruxindia.co.in' && /Rahul Mehta/.test(p.label)) && call(ba, 'me.get').lookups.PEOPLE.length === 0);

/* ---------- R-series: detailed emails and replies by email (05-Dec-2026) ---------- */
call(admin, 'admin.settingSave', { key: 'MAIL_RELAY_URL', value: 'https://script.google.com/macros/s/mail-relay/exec' });
const rq = call(bm, 'req.submit', { id: call(bm, 'req.saveDraft', { data: Object.assign({}, draft, { justification: 'Case volume in Pune has grown 40% since October and TAT is slipping' }) }).req_id });
const dhMail = S.mails.filter(m => m.subject.indexOf('[' + rq.req_id + '] Your approval is needed') === 0).pop();
const dhHtml = dhMail && dhMail.opts.htmlBody || '';
ok('E1. Approval email carries the details needed to decide (why, role, pay, yearly cost, due by) and Approve / Send back / Reject reply buttons',
  /Why needed/.test(dhHtml) && /Case volume in Pune/.test(dhHtml) && /Monthly gross per person/.test(dhHtml) && /Total yearly cost/.test(dhHtml) && /Action due by/.test(dhHtml) &&
  /mailto:hr@cruxindia\.co\.in\?subject=Re%3A%20%5B/.test(dhHtml) && />Approve<\/a>/.test(dhHtml) && />Send back<\/a>/.test(dhHtml) && />Reject<\/a>/.test(dhHtml) && /reply to this email with "Approved"/.test(dhMail.body));
const auth = (who) => 'mx.google.com; dkim=pass header.i=@cruxindia.co.in header.s=google; spf=pass (google.com: domain of ' + who + ' designates x as permitted sender) smtp.mailfrom=' + who + '; dmarc=pass (p=NONE) header.from=cruxindia.co.in';
const msg = (id, from, req, text, extra) => Object.assign({ id: id, threadId: 'T' + id, from: from, to: 'hr@cruxindia.co.in', cc: '', date: new Date().toISOString(), subject: 'Re: [' + req + '] Department Head approval required – Operations Executive',
  plain: text + '\n\nOn Sat, 5 Dec 2026 at 17:00, Crux India HR Requisitions <hr@cruxindia.co.in> wrote:\n> Please review and approve', html: '<div>' + text + '</div>', auth: auth(from.replace(/.*</, '').replace('>', '')) }, extra || {});
call(admin, 'admin.settingSave', { key: 'AI_ENABLED', value: 'FALSE' });
// someone who is not the approver says "Approved" → not a decision
S.inbox = [msg('M1', 'Pune BM <branch.pune@cruxindia.co.in>', rq.req_id, 'Approved')];
let mi = call(hr, 'admin.mailIn', { run: true });
ok('E2. "Approved" from someone who is not the pending approver is only added to the conversation; HR is told', rows('Requests').find(r => r.req_id === rq.req_id).status === 'PENDING_DEPT_HEAD' &&
  rows('Conversation').some(c => c.req_id === rq.req_id && /\[Email reply\] Approved/.test(c.text)) && S.mails.some(m => /Email reply needs HR attention/.test(m.subject)) && S.acked.indexOf('M1') >= 0);
// spoofed: fails the sender checks
S.inbox = [msg('M2', 'Approver <' + rq.dept_head_email + '>', rq.req_id, 'Approved', { auth: 'mx.google.com; dkim=fail; spf=fail smtp.mailfrom=dh.ops@cruxindia.co.in; dmarc=fail' })];
call(hr, 'admin.mailIn', { run: true });
ok('E3. A reply that fails Google sender checks is never treated as an approval', rows('Requests').find(r => r.req_id === rq.req_id).status === 'PENDING_DEPT_HEAD' &&
  rows('Activity_Log').some(l => l.action === 'EMAIL_REPLY' && l.field === 'NEEDS_HR' && /sender checks/.test(l.details)));
// the real approver replies "Approved – please close by month end"
S.inbox = [msg('M3', 'Approver <' + rq.dept_head_email + '>', rq.req_id, 'Approved\nPlease close this by month end.')];
mi = call(hr, 'admin.mailIn', { run: true });
const rqA = rows('Requests').find(r => r.req_id === rq.req_id), apA = rows('Approvals').filter(a => a.req_id === rq.req_id && a.stage === 'DEPT_HEAD').pop();
ok('E4. The pending approver\'s "Approved" reply is recorded as their decision, the request moves to Finance, the email is saved as a PDF in the request folder, and they get a confirmation',
  rqA.status === 'PENDING_FINANCE' && /by email reply/.test(rqA.dept_head_by) && apA && apA.approver_email === rq.dept_head_email && /Decided by replying to the email/.test(apA.comments) && /close this by month end/.test(apA.comments) &&
  !!JSON.parse(apA.data).evidence_file_id && Object.values(S.drive).some(f => /_Email_reply_/.test(f.name || '')) &&
  S.mails.some(m => m.subject.indexOf('[' + rq.req_id + '] Recorded from your email reply: Approved') === 0 && m.to.indexOf(rq.dept_head_email) >= 0) && S.mails.some(m => m.subject.indexOf('[' + rq.req_id + '] Finance budget approval required') === 0));
const finMail = S.mails.filter(m => m.subject.indexOf('[' + rq.req_id + '] Finance budget approval required') === 0).pop().opts.htmlBody;
if (process.env.DUMP) { require('fs').writeFileSync('/tmp/mail_dh.html', dhHtml); require('fs').writeFileSync('/tmp/mail_fin.html', finMail); }
ok('E5. Finance email shows CTC, employer cost, total yearly cost, cost centre and who approved', /Yearly CTC per person/.test(finMail) && /Total yearly cost/.test(finMail) && /Department Head approval/.test(finMail) && /by email reply/.test(finMail) && />Approve<\/a>/.test(finMail));
// Finance replies with figures through AI
call(admin, 'admin.settingSave', { key: 'AI_ENABLED', value: 'TRUE' });
S.aiNext = { intent: 'APPROVE_WITH_CHANGES', confidence: 0.92, comments: 'Approved at max 3.2 lakh, cost centre OPS-PUNE', summary: 'Approves with a lower cap', finance: { ctc_min: 250000, ctc_max: 320000, budget_annual: null, cost_centre: 'OPS-PUNE' }, changes: [] };
S.inbox = [Object.assign(msg('M4', 'Finance <finance@cruxindia.co.in>', rq.req_id, 'Ok approved but cap it at 3.2 lakh per year, book to OPS-PUNE'), { subject: 'Re: [' + rq.req_id + '] Finance budget approval required – Operations Executive', auth: auth('finance@cruxindia.co.in') })];
call(hr, 'admin.mailIn', { run: true });
const rqF = rows('Requests').find(r => r.req_id === rq.req_id);
ok('E6. Finance approves by email with figures: AI reads the approved CTC and cost centre, request is Approved', rqF.status === 'APPROVED' && Number(rqF.fin_ctc_max) === 320000 && rqF.fin_cost_centre === 'OPS-PUNE' && /by email reply/.test(rqF.fin_by) && /Recorded by|Decided by replying/.test(rows('Approvals').filter(a => a.req_id === rq.req_id && a.stage === 'FINANCE').pop().comments));
// 23-Dec: the requester shares a reference / the final pick once the requirement and cost are approved – saves HR's sourcing and interviews
const rv = call(bm, 'req.get', { id: rq.req_id });
const sh1 = call(bm, 'cand.share', { req_id: rq.req_id, kind: 'FINAL', name: 'Mr. Rakesh Final', mobile: '9811122233', email: 'rakesh.final@example.com', notes: 'Interviewed by me and the zonal head on 20-Dec; agreed 3 LPA' });
const sh2 = call(bm, 'cand.share', { req_id: rq.req_id, kind: 'REFERENCE', name: 'Sunita Reference', mobile: '9822233344' });
ok('RF1. Approved requisition: the requester can share candidates – the final pick goes straight to "Selected", a reference to HR screening; they see only their own, with status', rv.can_share_cand === true &&
  sh2.shared.length === 2 && sh2.shared.some(x => x.name === 'Rakesh Final' && x.stage === 'SELECTED') && sh2.shared.some(x => x.name === 'Sunita Reference' && x.stage === 'NEW'));
const hcl = call(hr, 'cand.list', { req_id: rq.req_id }), rk = hcl.candidates.find(c => c.name === 'Rakesh Final');
ok('RF2. HR sees both on the hire page – the final pick ready for "Start onboarding" (no sourcing / interviews), with the requester\'s note; HR is told in the request conversation', rk && rk.next === 'Start onboarding' && /Interviewed by me/.test(rk.notes) && /^Final pick – /.test(rk.source) &&
  rows('Conversation').some(m => m.req_id === rq.req_id && /final selected candidate: Rakesh Final/.test(m.text)) && /Rakesh Final/.test(rows('Requests').find(r => r.req_id === rq.req_id).candidate_name));
ok('RF3. A final pick needs a line on how they were selected; others cannot share', /how you selected/.test(err(bm, 'cand.share', { req_id: rq.req_id, kind: 'FINAL', name: 'No Note', mobile: '9000000001' })) &&
  /Only the requester/.test(err(bm2, 'cand.share', { req_id: rq.req_id, name: 'X Y', mobile: '9000000002' })) && /not found or access denied/.test(err(bm2, 'req.get', { id: rq.req_id })));
const di = X.digestItems_();
ok('RF4. HR\'s daily e-mail lists shared candidates under their own heading with "Start onboarding" / "Screen candidate" buttons', Object.keys(di).some(e => di[e].some(x => x.kind === 'SHARED' && x.action === 'Start onboarding' && /Rakesh Final/.test(x.what))) && Object.keys(di).some(e => di[e].some(x => x.kind === 'SHARED' && x.action === 'Screen candidate')));
// unclear reply from the approver of another request
const rq2 = call(bm, 'req.submit', { id: call(bm, 'req.saveDraft', { data: Object.assign({}, draft, { justification: 'Second request to test unclear email replies' }) }).req_id });
ok('RF5. Before the requirement and cost are approved, candidates cannot be shared yet', /once the requirement and cost are approved/.test(err(bm, 'cand.share', { req_id: rq2.req_id, name: 'Too Early', mobile: '9000000003' })) && call(bm, 'req.get', { id: rq2.req_id }).can_share_cand === false);
S.aiNext = { intent: 'QUESTION', confidence: 0.9, comments: 'Is this budgeted?', summary: 'Asks a question', finance: {}, changes: [] };
S.inbox = [msg('M5', 'Approver <' + rq.dept_head_email + '>', rq2.req_id, 'Is this budgeted in the annual plan?')];
call(hr, 'admin.mailIn', { run: true });
ok('E7. A question by email is added to the conversation and sent to the participants; nothing is decided', rows('Requests').find(r => r.req_id === rq2.req_id).status === 'PENDING_DEPT_HEAD' &&
  rows('Conversation').some(c => c.req_id === rq2.req_id && /budgeted in the annual plan/.test(c.text)) && S.mails.some(m => m.subject.indexOf('[' + rq2.req_id + '] New message from ') === 0));
S.inbox = [msg('M6', 'Approver <' + rq.dept_head_email + '>', rq2.req_id, 'Send back\nAdd the Q4 case volume numbers to the justification.')];
call(admin, 'admin.settingSave', { key: 'AI_ENABLED', value: 'FALSE' });
call(hr, 'admin.mailIn', { run: true });
ok('E8. "Send back" by email returns it to the requester with the note', rows('Requests').find(r => r.req_id === rq2.req_id).status === 'RETURNED' &&
  S.mails.some(m => m.subject.indexOf('[' + rq2.req_id + '] Clarification requested') === 0 && /Q4 case volume/.test(m.body)));
S.inbox = [msg('M7', 'Approver <' + rq.dept_head_email + '>', rq2.req_id, 'Approved'), msg('M8', 'Auto <dh.ops@cruxindia.co.in>', rq2.req_id, 'I am on leave', { from: 'Approver <' + rq.dept_head_email + '>', subject: 'Automatic reply: [' + rq2.req_id + '] x' })];
const logN = rows('Activity_Log').filter(l => l.action === 'EMAIL_REPLY').length; call(hr, 'admin.mailIn', { run: true }); call(hr, 'admin.mailIn', { run: true });
ok('E9. Each reply is read once; out-of-office replies are ignored; a late "Approved" after it was sent back changes nothing', rows('Activity_Log').filter(l => l.action === 'EMAIL_REPLY').length === logN + 2 &&
  rows('Requests').find(r => r.req_id === rq2.req_id).status === 'RETURNED' && rows('Activity_Log').some(l => l.action === 'EMAIL_REPLY' && /Automatic reply/.test(l.details)));
S.relayOld = true; mi = call(admin, 'admin.mailIn', { run: true }); S.relayOld = false;
ok('E10. If the hr@ relay is still the old version, Admin sees a clear message; only Admin/HR can see reply status', /old version/.test(mi.status) && /permission/i.test(err(bm, 'admin.mailIn', {})));
const baMail = S.mails.filter(m => /ba\.partner@gmail\.com/.test(m.to)).pop();
ok('E11. Emails that go outside Crux (BA) carry no cost figures or reply buttons', !baMail || (!/Total yearly cost|Yearly CTC/.test(baMail.opts.htmlBody || '') && !/Decide by email/.test(baMail.opts.htmlBody || '') && /Monthly gross per person/.test(baMail.opts.htmlBody || '')));

/* ---------- N-series: reminders and ask-for-details buttons (05-Dec-2026) ---------- */
const nq = call(bm, 'req.submit', { id: call(bm, 'req.saveDraft', { data: Object.assign({}, draft, { justification: 'Request to test reminders and follow-ups' }) }).req_id });
const nAppr = login(nq.dept_head_email, 'Approver');
const vReqr = call(bm, 'req.get', { id: nq.req_id }), vAppr = call(nAppr, 'req.get', { id: nq.req_id }), vHr = call(hr, 'req.get', { id: nq.req_id });
const kinds = v => (v.nudges || []).map(o => o.kind).sort().join();
ok('F1. Buttons differ by person: requester can remind the approver and ask HR; approver can ask the requester for details and ask HR; HR can remind and ask for details',
  kinds(vReqr) === 'ASK_HR,REMIND' && /Remind .* to approve/.test(vReqr.nudges.find(o => o.kind === 'REMIND').label) && kinds(vHr) === 'ASK_DETAILS,REMIND' && /ASK_DETAILS/.test(kinds(vAppr)) && !/REMIND/.test(kinds(vAppr)));
const before = S.mails.length;
call(bm, 'req.nudge', { id: nq.req_id, kind: 'REMIND', note: 'Joining planned for 1 Jan' });
const nmAll = S.mails.slice(before).filter(m => m.subject.indexOf('[' + nq.req_id + '] Reminder from Pune BM') === 0), nm1 = nmAll.find(m => m.to.indexOf(nq.dept_head_email) >= 0), nmR = nmAll.find(m => m.to.indexOf('branch.pune@cruxindia.co.in') >= 0);
ok('F2b. Decision buttons go only to the approver – the requester\'s copy has none', !!nmR && !/Decide by email|>Approve<\/a>/.test(nmR.opts.htmlBody) && nm1.to.indexOf('branch.pune@cruxindia.co.in') < 0);
ok('F2. Requester\'s reminder goes to the approver with the details and Approve / Send back / Reject buttons, and shows in the conversation', !!nm1 && nm1.to.indexOf(nq.dept_head_email) >= 0 &&
  /Joining planned for 1 Jan/.test(nm1.body) && />Approve<\/a>/.test(nm1.opts.htmlBody) && /Why needed/.test(nm1.opts.htmlBody) && rows('Conversation').some(c => c.req_id === nq.req_id && c.kind === 'NUDGE' && /Reminder sent/.test(c.text)));
ok('F3. A second reminder within 2 hours is held back; a question needs text; an unrelated user gets nothing', /last 2 hours/.test(err(bm, 'req.nudge', { id: nq.req_id, kind: 'REMIND' })) &&
  /write what you need/.test(err(nAppr, 'req.nudge', { id: nq.req_id, kind: 'ASK_DETAILS', note: '' })) && /access denied/i.test(err(bm2, 'req.nudge', { id: nq.req_id, kind: 'REMIND' })));
call(nAppr, 'req.nudge', { id: nq.req_id, kind: 'ASK_DETAILS', note: 'Which branch will this person sit in?' });
ok('F4. Approver asks the requester for details by email; the reply comes back into the requisition', S.mails.some(m => m.subject.indexOf('[' + nq.req_id + '] Details needed by ') === 0 && /branch\.pune@/.test(m.to) && /Which branch/.test(m.body) && /Just reply to this email/.test(m.body)));
const dry = call(hr, 'admin.remindAll', { dryRun: true }), mailsB = S.mails.length, all = call(hr, 'admin.remindAll', {});
ok('F5. HR sends reminders to everyone with a pending action (preview first); each email goes to the person it is pending with', dry.count > 0 && dry.count === all.count && dry.items.some(x => x.req_id === nq.req_id) &&
  S.mails.slice(mailsB).some(m => /^Your pending items/.test(m.subject) && m.to.indexOf(nq.dept_head_email) >= 0 && m.body.indexOf(nq.req_id) >= 0) &&
  (() => { const tos = S.mails.slice(mailsB).filter(m => /^Your pending items/.test(m.subject)).map(m => m.to); return tos.length === new Set(tos).size; })() &&
  /permission/i.test(err(bm, 'admin.remindAll', {})));
// migration of an existing (pre-04-Dec) install
fresh(); const stU = X.readAll_('Settings').find(x => x.key === 'UND_TEMPLATE_SALARY_RECOVERY'), stV = X.readAll_('Settings').find(x => x.key === 'UND_TEMPLATE_SALARY_RECOVERY_VERSION');
X.writeRow_('Settings', stU, { value: 'UNDERTAKING – SALARY RECOVERY THROUGH CLAIMS\n\nold wording' }); X.writeRow_('Settings', stV, { value: '1' });
const lm = X.readAll_('Lookup_Master').find(x => x.category === 'ONB_EMPLOYEE' && x.value === 'APPT_ISSUED'); X.writeRow_('Lookup_Master', lm, { extra: JSON.stringify({ type: 'manual', owner: 'HR', mandatory: true, applies: '*' }) }); X.finish_();
delete S.props.BA_MODEL; fresh(); X.setup();
ok('P18. Migration on an existing install: old undertaking wording replaced, checklist rows get payroll limits, runs once', /No fee is charged/.test(X.settings_().UND_TEMPLATE_SALARY_RECOVERY) &&
  X.settings_().UND_TEMPLATE_SALARY_RECOVERY_VERSION === '2' && /CRUX/.test(rows('Lookup_Master').find(x => x.category === 'ONB_EMPLOYEE' && x.value === 'APPT_ISSUED').extra) &&
  rows('Activity_Log').filter(l => l.action === 'BA_MODEL_MIGRATION').length === 2 && (fresh(), X.setup(), rows('Activity_Log').filter(l => l.action === 'BA_MODEL_MIGRATION').length === 2));

// ---- v6 route coverage: invoice remarks and void, clause library, AI language polish, onboarding cancel ----
const rem = call(fin, 'inv.remark', { id: inv.inv_id, text: 'Credit note CN/12 raised in the accounts system' });
ok('V1. Finance adds a remark to an issued invoice (dated, signed); HR cannot; empty remark refused', /CN\/12/.test(rem.remarks) && /finance@cruxindia.co.in/.test(rem.remarks) &&
  /permission/.test(err(hr, 'inv.remark', { id: inv.inv_id, text: 'x' })) && /Enter the remark/.test(err(fin, 'inv.remark', { id: inv.inv_id, text: '' })));
const cl = call(admin, 'clause.save', { c: { clause_key: 'remote work', title: 'Remote work', text: 'Remote work needs written approval from the reporting manager.', library: 'EMPLOYEE' } });
ok('V4. Admin adds a clause: key normalised, saved as PROPOSED (needs approval); markers inside a clause refused; HR cannot', /^REMOTE_WORK/.test(cl.clause_key) && cl.status === 'PROPOSED' &&
  /cannot contain other clause/.test(err(admin, 'clause.save', { c: { clause_key: 'X', text: 'See [[CLAUSE:OTHER]]' } })) && /permission/.test(err(hr, 'clause.save', { c: { clause_key: 'Y', text: 'z' } })) &&
  /required/.test(err(admin, 'clause.save', { c: { clause_key: '', text: '' } })));
const cl2 = call(admin, 'clause.save', { c: { clause_key: 'REMOTE_WORK', text: 'Remote work needs prior written approval from the reporting manager and HR.' } });
ok('V4b. Editing a clause makes version 2 (version 1 kept)', cl2.version == 2 && rows('Doc_Clauses').filter(c => /^REMOTE_WORK@/.test(c.clause_key)).length === 2);

ok('MAIL-FROM-HR. Not one e-mail in this run was sent from the app account operations.alert@ (all go from hr@)', !(S.mails || []).some(m => (m.opts || {}).from === 'operations.alert@cruxindia.co.in'));
console.log(results.join('\n'));
console.log('\n' + pass + ' passed, ' + failN + ' failed');
process.exit(failN ? 1 : 0);
