/* Local UI test server: runs the real backend on in-memory mocks and serves the real frontend with a
   google.script.run shim. Usage: node tests/ui_server.js 8765   (then open http://localhost:8765/?as=bm) */
const fs = require('fs'), path = require('path'), vm = require('vm'), http = require('http');
const M = require('./mocks');
const SRC = path.join(__dirname, '..', 'src');
const order = ['Config', 'Database', 'Auth', 'DriveService', 'RequestService', 'ApprovalService', 'UndertakingService', 'LifecycleService', 'ReceivableService', 'JDService', 'JDPoster', 'RateCardService', 'EmailService', 'MailInService', 'NudgeService', 'GovDocs', 'HireCommon', 'Banner', 'PeopleService', 'HireSync', 'Signatures', 'CandidateService', 'DigestService', 'StatutoryService', 'GovernanceService', 'CruxPolicy', 'GovRollout', 'AdminService', 'MigrationService', 'BackupService', 'ReportService', 'AiService', 'DocSeeds', 'DocRender', 'DocCentreService', 'OnboardingService', 'ChargeService', 'Code'];
const ctx = vm.createContext(Object.assign({ console: { log() { }, error() { }, warn() { } }, Buffer, URL }, M.globals));
vm.runInContext(order.map(f => fs.readFileSync(path.join(SRC, f + '.gs'), 'utf8')).join('\n') + '\nglobalThis.__x = { api, setup, DB_, queueJobs_, finish_, withLock_, append_, TEMPLATE_SEED };', ctx);
const X = ctx.__x, S = M.state, CID = 'test-client'; require('./cov')(X);
const fresh = () => Object.assign(X.DB_, { cache: {}, ss: null, ssId: '', head: {}, pending: {}, dirty: {}, props: null, locked: false, actor: null });
const api = (tok, m, a) => { fresh(); const out = X.api(tok, m, JSON.parse(JSON.stringify(a || {}))); fresh(); if (S.props.JOBS) { X.queueJobs_(); X.finish_(); } return out; };
const call = (tok, m, a) => { const r = JSON.parse(api(tok, m, a)); if (!r.ok) throw new Error(m + ': ' + r.error); return r.data; };
let n = 500; const T = {};
function login(key, email, name) {
  const c = { aud: CID, iss: 'accounts.google.com', exp: 9e9, email_verified: 'true', sub: String(++n), email: email, name: name, nonce: call('', 'auth.start').nonce };
  T[key] = call('', 'auth.signIn', { idToken: 'h.' + Buffer.from(JSON.stringify(c)).toString('base64url') + '.s' }).token;
}
if (process.argv.indexOf('--gov') > 0) { const put = (id, name, bytes, mime) => { S.drive[id] = { id: id, type: 'file', name: name, bytes: bytes, mime: mime, trashed: false, owner: M.OWNER, parents: [], created: new Date(), editors: [] }; };
  put('1W2ryxQZSFG_Q9G9E5QY4SXQd1WEABRNu', 'cases.json', Array.from(fs.readFileSync(path.join(__dirname, 'fixtures', 'gov_cases_test.json'))), 'application/json');
  put('1nqW26jwvpKsV5AUgoYVnkMRNUdFY21y-', 'policy.pdf', Array.from(Buffer.from('%PDF policy')), 'application/pdf'); }
S.props.GIS_CLIENT_ID = CID; S.props.GEMINI_API_KEY = 'TEST-KEY'; S.props.DATA_FIXES_DONE = '2026-12-05-a,2026-12-05-b,2026-12-05-c' + (process.argv.indexOf('--gov') > 0 ? '' : ',2026-12-09-e,2026-12-09-f,2026-12-09-g'); X.setup();
login('admin', 'operations.alert@cruxindia.co.in', 'Ops Admin');
const A = T.admin, set = (k, v) => call(A, 'admin.settingSave', { key: k, value: v });
set('HR_EMAIL', 'hr@cruxindia.co.in'); if (process.argv.indexOf('--gov') > 0) { set('MAIL_RELAY_URL', 'https://script.google.com/macros/s/mail-relay/exec'); set('DOC_SIGNATORY_NAME', 'Test Signatory'); set('DOC_SIGNATORY_DESIGNATION', 'Head – HR (test)');
  X.withLock_(() => [['PUNE:T-1', 'T-1', 'Test Staff One', 'Pune', 'Back Office Executive', 'WORKING', 'F'], ['PUNE:T-2', 'T-2', 'Test Staff Two', 'Pune', 'Field Executive', 'WORKING', 'M'], ['PUNE:T-3', 'T-3', 'Test Staff Left', 'Pune', 'Field Executive', 'RESIGNED', 'M']]
    .forEach(r => X.append_('Staff', { staff_id: r[0], emp_code: r[1], name: r[2], branch: r[3], designation: r[4], status: r[5], gender: r[6], doj: '2024-03-01', lwd: r[5] === 'RESIGNED' ? '2026-06-30' : '', created_at: new Date().toISOString() }))); X.finish_(); } set('HR_EMAIL_CONFIRMED', 'TRUE'); set('EMAIL_ENABLED', 'TRUE'); set('FINANCE_EMAILS', 'finance@cruxindia.co.in');
call(A, 'admin.lookupSave', { row: { category: 'ROUTING', value: 'Operations', parent: '*', label: 'dh.ops@cruxindia.co.in', extra: 'alt.ops@cruxindia.co.in' } });
call(A, 'admin.lookupSave', { row: { category: 'ROUTING', value: 'Business Associates', parent: '*', label: 'dh.ops@cruxindia.co.in' } });
call(A, 'rate.save', { rate: { category: 'Executive', grade_slab: 'Slab A – Entry / Executive', fee: 15000, tax_pct: 18, effective_from: '2026-01-01', expenses: 'Ads at actuals', payment_terms: '15 days' } });
login('hr', 'hr@cruxindia.co.in', 'HR Team'); login('fin', 'finance@cruxindia.co.in', 'Finance Team'); login('dh', 'dh.ops@cruxindia.co.in', 'Ops Head');
login('bm', 'branch.pune@cruxindia.co.in', 'Pune BM'); login('ba', 'ba.partner@gmail.com', 'Nagpur BA Partner'); login('newbie', 'new.user@gmail.com', 'New User');
const prof = { name: 'X', mobile: '9822012345', city: 'Pune', state: 'Maharashtra', employee_code: 'C1', designation: 'Branch Manager', department: 'Operations', location: 'Pune', zone: 'West', reporting_manager_email: 'zonal.west@cruxindia.co.in' };
['admin', 'hr', 'fin', 'dh', 'bm'].forEach(k => call(T[k], 'me.saveProfile', { profile: Object.assign({ user_type: ['admin', 'hr', 'fin'].indexOf(k) >= 0 ? 'CRUX_STAFF' : 'CRUX_BM' }, prof, { name: k.toUpperCase() + ' User' }) }));
call(T.ba, 'me.saveProfile', { profile: { user_type: 'BA_PARTNER', name: 'Nagpur BA Partner', mobile: '9876543210', city: 'Nagpur', state: 'Maharashtra', ba_firm: 'Nagpur Branch BA', designation: 'Proprietor', ba_location: 'Nagpur Unit 2', address: 'MG Road' } });

/* ---- optional v2.0 demo data (node tests/ui_server.js 8765 --v2): realistic TEST records only, no live personal data ---- */
if (process.argv.indexOf('--v2') > 0) {
  const day = n => new Date(Date.now() + 330 * 60000 + n * 86400000).toISOString().slice(0, 10), TODAY = day(0);
  set('DOC_SIGNATORY_NAME', 'Authorised Signatory'); set('DOC_SIGNATORY_DESIGNATION', 'Head – Human Resources'); set('FINANCE_EMAILS', 'finance@cruxindia.co.in');
  call(A, 'admin.lookupSave', { row: { category: 'ROUTING', value: 'Business Associates', parent: '*', label: 'dh.ops@cruxindia.co.in' } });
  call(A, 'admin.userAdd', { email: 'approver@cruxindia.co.in', roles: ['DOC_APPROVER'], name: 'Operations Head' }); login('appr', 'approver@cruxindia.co.in', 'Operations Head');
  call(T.appr, 'me.saveProfile', { profile: { user_type: 'CRUX_STAFF', name: 'Operations Head', designation: 'Head – Operations', department: 'Operations' } });
  call(T.ba, 'me.saveProfile', { profile: { user_type: 'BA_PARTNER', name: 'Nagpur BA Partner', mobile: '9876543210', ba_firm: 'Nagpur Branch BA', ba_location: 'Nagpur Unit 2', designation: 'Proprietor', address: '12 MG Road, Nagpur 440001', gstin: '27ABCDE1234F1Z5' } });
  fresh(); const ids = X.DB_ && ctx; // keep linter quiet
  const clauses = call(A, 'clause.list'); clauses.slice(0, 18).forEach(c => call(A, 'clause.approve', { key: c.clause_key }));
  call(A, 'tpl.list', { library: 'EMPLOYEE' }).concat(call(A, 'tpl.list', { library: 'BA' })).forEach(t => { try { call(A, 'tpl.approve', { id: t.tpl_id }); } catch (e) { } });
  const draft = { track: 'COMPANY', request_type: 'New position', designation: 'Operations Executive', positions: 2, department: 'Operations', location: 'Pune', zone: 'West', employment_type: 'Permanent', work_arrangement: 'On-site',
    target_join_date: day(30), priority: 'High', reason: 'Workload increase', justification: 'Case volumes up 40% since October', manpower_plan: 'Yes', jd_snapshot: { role_summary: 'Process verification cases', responsibilities: 'Process cases within TAT' }, sal_min: 20000, sal_max: 25000, checklist: { confirm: true }, reporting_to: 'Branch Manager' };
  let r = call(T.bm, 'req.submit', { id: call(T.bm, 'req.saveDraft', { data: draft }).req_id }); call(T.dh, 'appr.dept', { id: r.req_id, decision: 'APPROVE' }); call(T.fin, 'appr.fin', { id: r.req_id, decision: 'APPROVE', data: {} });
  call(T.hr, 'hr.update', { id: r.req_id, patch: { recruiter_email: 'hr@cruxindia.co.in', status: 'SOURCING', hr_checks: { complete: true, dept_verified: true, finance_verified: true } } });
  call(T.hr, 'hr.update', { id: r.req_id, patch: { status: 'INTERVIEWS' } }); call(T.hr, 'hr.update', { id: r.req_id, patch: { status: 'OFFER_RELEASED', offer_date: TODAY, candidate_name: 'Sample Candidate A' } });
  const onb = call(T.hr, 'onb.create', { kind: 'EMPLOYEE', req_id: r.req_id, subject_email: 'candidate.a@example.com' });
  call(T.hr, 'doc.pack', { onb_id: onb.onb_id, doc_types: ['JD', 'ROLES_RESP', 'OFFER_LETTER'] });
  fresh(); const docs = X.readAll_ ? null : null;
  const list = call(T.hr, 'doc.list', { filters: { onb_id: onb.onb_id } }), byType = t => { const x = list.find(d => d.doc_type === t); if (!x) console.log('MISSING', t, list.map(d => d.doc_type).join(',')); return x ? x.doc_id : ''; };
  const terms = { 'emp.address': 'Flat 4, Baner Road, Pune 411045', 'terms.gross_monthly': 22000, 'terms.ctc_annual': 290000, 'terms.joining_date': day(15), 'terms.offer_valid_till': day(7), 'terms.probation_months': 6, 'terms.notice_days': 30,
    'role.shift': '10 AM – 7 PM, Monday to Saturday', 'terms.review_period': 'FY 2026-27', 'comp.components': [['Basic', 11000], ['House rent allowance', 4400], ['Special allowance', 6600]] };
  const jd = byType('JD'); call(T.hr, 'doc.save', { id: jd, p: { fields: { 'ai.jd': '## Role summary\nProcesses residence and office verification cases for bank and NBFC clients within agreed TAT.\n\n## Key responsibilities\n- Process assigned cases within TAT\n- Update case status in the system\n- Coordinate with field executives\n- Flag discrepancies to the team leader\n\n## Qualifications\nGraduate in any discipline\n\n## Skills\nMS Excel, attention to detail, communication' } } });
  call(T.hr, 'doc.submit', { id: jd, reviewer: 'approver@cruxindia.co.in' }); call(T.appr, 'doc.decide', { id: jd, decision: 'APPROVE' }); call(T.hr, 'doc.issue', { id: jd }); call(T.hr, 'doc.hrms', { id: jd, date: TODAY, hrms_ref: 'HRMS-JD-201' }); call(T.hr, 'doc.verify', { id: jd, confirm: true });
  const of = byType('OFFER_LETTER'); call(T.hr, 'doc.save', { id: of, p: { fields: terms } }); call(T.hr, 'doc.submit', { id: of, reviewer: 'approver@cruxindia.co.in' }); call(T.appr, 'doc.decide', { id: of, decision: 'APPROVE', comments: 'Approved as per budget' }); call(T.hr, 'doc.issue', { id: of });
  call(T.hr, 'doc.sign', { id: of, s: { party: 'COMPANY', name: 'Authorised Signatory', date: TODAY, place: 'Thane' } });
  const kra = byType('ROLES_RESP'); call(T.hr, 'doc.save', { id: kra, p: { fields: { 'emp.address': terms['emp.address'], 'role.reporting_to': 'Branch Manager, Pune', 'ai.responsibilities': '## Responsibilities\n- Process assigned verification cases within TAT\n- Update case status in the system the same day\n- Flag discrepancies to the team leader\n- Submit the daily MIS on time' } } });
  call(T.hr, 'doc.submit', { id: kra, reviewer: 'approver@cruxindia.co.in' });
  call(T.hr, 'onb.tick', { id: onb.onb_id, key: 'OFFER_ACCEPTED', note: 'Accepted by email ' + TODAY });
  const tokenOf = id => S.mails.filter(x => x.subject.indexOf('[' + id + '] BA undertaking required') === 0).pop().body.match(/t=([a-f0-9]{64})/)[1];
  const FEE = process.argv.indexOf('--fee') > 0; let b1 = '';
  if (FEE) {
  // BA hiring charges (legacy fee model – shown only while BA_HIRING_FEE_ENABLED is TRUE)
  set('BA_HIRING_FEE_ENABLED', 'TRUE');
  const assist = Object.assign({}, draft, { track: 'BA_ASSIST', department: 'Business Associates', location: 'Nagpur', positions: 1, sal_min: '', sal_max: '', justification: 'Need recruiters support for field staff',
    ba_details: { ba_firm: 'Nagpur Branch BA', ba_code: 'BA-NGP', ba_contact_name: 'Nagpur BA Partner', ba_signatory_email: 'ba.partner@gmail.com', ba_location: 'Nagpur Unit 2', employer: 'Nagpur Branch BA', offer_by: 'BA / employing entity', payroll_by: 'BA / employing entity', support: ['Sourcing'], grade_slab: 'Slab A – Entry / Executive' } });
  const fill = (j, c) => { const q = call(T.ba, 'req.submit', { id: call(T.ba, 'req.saveDraft', { data: assist }).req_id }); call(T.dh, 'appr.dept', { id: q.req_id, decision: 'APPROVE' }); call(T.ba, 'und.accept', { t: tokenOf(q.req_id), name: 'Nagpur BA Partner' });
    call(T.hr, 'hr.update', { id: q.req_id, patch: { recruiter_email: 'hr@cruxindia.co.in', status: 'SOURCING', hr_checks: { complete: true, dept_verified: true, ba_verified: true } } }); call(T.hr, 'hr.update', { id: q.req_id, patch: { status: 'INTERVIEWS' } });
    call(T.hr, 'hr.update', { id: q.req_id, patch: { status: 'OFFER_RELEASED', offer_date: TODAY, candidate_name: c } }); call(T.hr, 'hr.update', { id: q.req_id, patch: { status: 'FILLED', joining_date: j, candidate_name: c } }); return q.req_id; };
  b1 = fill(day(-12), 'Sample Candidate B');
  call(A, 'charge.save', { state: 'PAUSED', wef: day(-5), reason: 'Management decision: no hiring charges to BAs during the year-end drive', authorised_by: 'MD – email of 28-Nov-2026', retro_authorised: true });
  fill(day(-2), 'Sample Candidate C');
  call(A, 'charge.save', { state: 'ACTIVE', wef: day(10), reason: 'Year-end drive ends; charges resume as per rate card', authorised_by: 'MD – email of 28-Nov-2026' });
  fill(day(-11), 'Sample Candidate D');
  call(T.fin, 'inv.create', { ba: 'BA-NGP', period_from: day(-30), period_to: day(-10) });
  }
  // current policy: no hiring fee; BA requirement → payroll chosen at onboarding
  set('BA_HIRING_FEE_ENABLED', 'FALSE');
  const baReq = Object.assign({}, draft, { track: 'BA_DEPLOY', department: 'Business Associates', location: 'Nagpur', positions: 2, justification: 'Nagpur BA unit needs two field verifiers for new bank work',
    ba_details: { ba_firm: 'Nagpur Branch BA', ba_code: 'BA-NGP', ba_location: 'Nagpur Unit 2', deploy_start: day(20), ba_signatory_name: 'Nagpur BA Partner', ba_signatory_email: 'ba.partner@gmail.com' } });
  const pq = call(T.ba, 'req.submit', { id: call(T.ba, 'req.saveDraft', { data: baReq }).req_id }); call(T.dh, 'appr.dept', { id: pq.req_id, decision: 'APPROVE' }); call(T.ba, 'und.accept', { t: tokenOf(pq.req_id), name: 'Nagpur BA Partner' });
  call(T.hr, 'hr.update', { id: pq.req_id, patch: { recruiter_email: 'hr@cruxindia.co.in', status: 'SOURCING', hr_checks: { complete: true, dept_verified: true, ba_verified: true } } });
  call(T.hr, 'hr.update', { id: pq.req_id, patch: { status: 'INTERVIEWS' } }); call(T.hr, 'hr.update', { id: pq.req_id, patch: { status: 'OFFER_RELEASED', offer_date: TODAY, candidate_name: 'Sample Candidate E, Sample Candidate F' } });
  const ocx = call(T.hr, 'onb.create', { kind: 'EMPLOYEE', req_id: pq.req_id, subject_name: 'Sample Candidate E', payroll: 'CRUX', monthly_recovery: 24800, claim_ref: 'CLM-NGP-01' });
  const oba = call(T.hr, 'onb.create', { kind: 'EMPLOYEE', req_id: pq.req_id, subject_name: 'Sample Candidate F', payroll: 'BA' });
  const bon = call(T.hr, 'onb.create', { kind: 'BA', req_id: b1 || pq.req_id });
  const draftOffer = call(T.hr, 'doc.create', { doc_type: 'OFFER_LETTER', onb_id: ocx.onb_id }); call(T.hr, 'doc.save', { id: draftOffer.doc_id, p: { fields: terms } });
  call(T.hr, 'onb.tick', { id: bon.onb_id, key: 'BA_KYC', note: 'PAN, GST certificate and cancelled cheque seen' });
  const fee = call(T.hr, 'doc.create', { doc_type: 'BA_COMMERCIAL_ANNEXURE', onb_id: bon.onb_id }); call(T.hr, 'doc.save', { id: fee.doc_id, p: { fields: { 'ba.code': 'BA-NGP', 'ba.commencement_date': day(1) } } });
  call(T.hr, 'doc.submit', { id: fee.doc_id, reviewer: 'approver@cruxindia.co.in' }); call(T.appr, 'doc.decide', { id: fee.doc_id, decision: 'APPROVE' }); call(T.hr, 'doc.issue', { id: fee.doc_id });
  const agr = call(T.hr, 'doc.create', { doc_type: 'BA_AGREEMENT', onb_id: bon.onb_id });
  call(T.hr, 'doc.save', { id: agr.doc_id, p: { fields: { 'ba.territory': 'Nagpur and Wardha districts', 'ba.commencement_date': day(1), 'ba.term_months': 12,
    'ai.scope': '## Services\n- Residence and office verification visits in the territory\n- Document collection and pickup\n- Tele-verification support during peak volumes\n\n## Deliverables\n- Verification reports in the Crux format within TAT\n- Daily MIS of cases handled\n\n## Out of scope\n- Any decision on loan approval' } } });
  if (process.argv.indexOf('--dup') > 0) { X.withLock_(() => X.append_('Users', { user_id: '', email: 'Branch.Pune@cruxindia.co.in', name: 'Pune duplicate', roles: 'REQUESTER', status: 'ACTIVE', created_at: new Date().toISOString() })); X.finish_(); }
  global.__DEMO = { reqba: pq.req_id, onbcx: ocx.onb_id, onbba: oba.onb_id, onb: onb.onb_id, bon: bon.onb_id, offer: of, kra: kra, appt: draftOffer.doc_id, agr: agr.doc_id, fee: fee.doc_id, req: r.req_id };
}
/* ---- --gov: a hire whose HR-tool joining kit was e-mailed before 25-Dec-2026 (the kit itself is gone; its sent package stays on record) ---- */
if (process.argv.indexOf('--gov') > 0) {
  const lg = call(T.hr, 'gov.mdDirect', { requesting_authority: 'Mr. Virendra Pal, Managing Director', override_reason: 'Joined before the switch', employee: { name: 'Test Legacy Kit', designation: 'Branch Manager', department: 'Operations',
    location: 'Nagpur, Maharashtra', personal_email: 'legacy.kit@example.com', joining_date: '2026-12-01', comp_basis: 'CTC', comp_amount: 360000, state: 'MH', gender: 'F' } });
  X.withLock_(() => X.append_('Doc_Packages', { pkg_id: 'PKG-LEGACY1', onb_id: lg.record.onb_id, audience: 'EMPLOYEE', version: 2, doc_ids: '[]', status: 'ISSUED', readiness: JSON.stringify({ score: 12, max: 12 }),
    email_to: 'legacy.kit@example.com', email_status: 'SENT', email_from: 'hr@cruxindia.co.in', sent_at: '2026-12-02T10:00:00.000Z', created_at: '2026-12-02T09:00:00.000Z' })); X.finish_();
  global.__DEMO = Object.assign(global.__DEMO || {}, { legacy: lg.record.onb_id });
}
/* ---- optional CRUX Policy demo (node tests/ui_server.js 8768 --gov --crux): the link on the mock CRUX Policy, a Branch Manager ready to send ---- */
if (process.argv.indexOf('--crux') > 0) {
  call(A, 'crux.connect', { url: 'https://crux-policy.test/api', key: 'test-crux-key-0001' });
  // the approved appointment-letter template, as on the live sheet (the joining e-mail attaches a copy to print and sign)
  X.withLock_(() => X.append_('Doc_Templates', { tpl_id: 'TPL-APPOINTMENT_LETTER-v2', version: 2, library: 'EMPLOYEE', doc_type: 'APPOINTMENT_LETTER', name: 'Letter of Appointment', body: X.TEMPLATE_SEED.APPOINTMENT_LETTER[0],
    fields: X.TEMPLATE_SEED.APPOINTMENT_LETTER[1], signatories: '', ai_sections: '', status: 'APPROVED', is_current: 'TRUE', created_by: 'test', created_at: new Date().toISOString() })); X.finish_();
  const e = call(T.hr, 'gov.mdDirect', { requesting_authority: 'Mr. Virendra Pal, Managing Director', override_reason: 'Branch opening', employee: { name: 'Test Crux Hire', designation: 'Branch Manager', department: 'Operations',
    location: 'Pune, Maharashtra', personal_email: 'crux.hire.personal@example.com', joining_date: '2027-01-05', comp_basis: 'CTC', comp_amount: 420000, state: 'MH', gender: 'M', reporting_to: 'Test Zonal Manager, Zonal Manager – West', reporting_to_email: 'zm.test@cruxindia.co.in' } });
  call(T.hr, 'gov.finalise', { id: e.record.onb_id, evidence: 'TEST', decisions: [{ key: 'PARTICULARS', value: { mobile: '9876543210', curr_address: 'Flat 2, Lane 5, Kothrud, Pune 411038' } }], pf_applicable: 'YES', tds_deduct: 'YES', approve_salary: true });
  global.__DEMO = Object.assign(global.__DEMO || {}, { crux: e.record.onb_id });
}
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
const shim = `<script>window.google = { script: { run: (function () { function mk(ok, ko) { return { withSuccessHandler: f => mk(f, ko), withFailureHandler: f => mk(ok, f),
  api: (t, m, a) => fetch('/api', { method: 'POST', body: JSON.stringify({ t: t, m: m, a: a }) }).then(r => r.text()).then(s => ok && ok(s)).catch(e => ko && ko(e)) }; } return mk(); })() } };</script>`;
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (req.method === 'POST' && u.pathname === '/api') { let b = ''; req.on('data', c => b += c); req.on('end', () => { const p = JSON.parse(b); res.end(api(p.t, p.m, p.a)); }); return; }
  if (u.pathname === '/mails') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify(S.mails)); }
  if (u.pathname === '/token') return res.end(T[u.searchParams.get('as')] || '');
  if (u.pathname === '/demo') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify(global.__DEMO || {})); }
  const boot = JSON.stringify({ clientId: CID, appName: 'Crux', ready: true, page: u.searchParams.get('page') || '', id: u.searchParams.get('id') || '', t: u.searchParams.get('t') || '' });
  const tok = T[u.searchParams.get('as')] || '';
  let html = read('Index.html').replace("<?!= include('CSS'); ?>", read('CSS.html')).replace('<script src="https://accounts.google.com/gsi/client" async defer></script>', '')
    .replace('<?!= boot ?>', boot).replace("<?!= include('JavaScript'); ?>", shim + `<script>try{sessionStorage.setItem('crux_tok', ${JSON.stringify(tok)})}catch(e){}</script>` + read('JavaScript.html')).replace("<?!= include('JavaScriptHR'); ?>", read('JavaScriptHR.html')).replace("<?!= include('JavaScriptGov'); ?>", read('JavaScriptGov.html'));
  res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(html);
}).listen(Number(process.argv[2] || 8765), () => console.log('UI test server ready'));
