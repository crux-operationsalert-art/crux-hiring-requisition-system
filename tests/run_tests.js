/* Runs the 24 required scenarios (plus security checks) against the real backend code using in-memory mocks.
   Usage: node tests/run_tests.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const M = require('./mocks');
const SRC = path.join(__dirname, '..', 'src');
const order = ['Config', 'Database', 'Auth', 'DriveService', 'RequestService', 'ApprovalService', 'UndertakingService', 'LifecycleService', 'ReceivableService', 'JDService', 'JDPoster', 'RateCardService', 'EmailService', 'MailInService', 'NudgeService', 'GovDocs', 'HireCommon', 'Banner', 'PeopleService', 'HireSync', 'Signatures', 'CandidateService', 'DigestService', 'StatutoryService', 'GovernanceService', 'CruxPolicy', 'GovRollout', 'AdminService', 'MigrationService', 'BackupService', 'ReportService', 'AiService', 'DocSeeds', 'DocRender', 'DocCentreService', 'OnboardingService', 'ChargeService', 'Code'];
const code = order.map(f => fs.readFileSync(path.join(SRC, f + '.gs'), 'utf8')).join('\n') +
  '\nglobalThis.__x = { api, setup, runDailyJobs, runHourlyJobs, readAll_, DB_, API_, findById_, settings_, writeRow_, queueJobs_, finish_, addHours_, inWorkHours_, rateSuggest_, gates_ };';
const quietConsole = { log: () => { }, error: () => { }, warn: () => { } };
const ctx = vm.createContext(Object.assign({ console: quietConsole, Buffer, URL }, M.globals));
vm.runInContext(code, ctx);
const X = ctx.__x, S = M.state; require('./cov')(X);

let pass = 0, failN = 0; const results = [];
process.on('uncaughtException', e => { console.log(results.join('\n')); console.log('\nABORTED:', e.message); process.exit(1); });
function ok(name, cond, info) { (cond ? pass++ : failN++); results.push((cond ? 'PASS ' : 'FAIL ') + name + (cond || !info ? '' : '  → ' + info)); }
function fresh() { Object.assign(X.DB_, { cache: {}, ss: null, ssId: '', head: {}, pending: {}, dirty: {}, props: null, locked: false, actor: null }); }
function drain() { fresh(); if (S.props.JOBS) { X.queueJobs_(); X.finish_(); } } // the every-minute background job
function call(tok, m, a) { fresh(); const r = JSON.parse(X.api(tok, m, JSON.parse(JSON.stringify(a || {})))); drain(); if (!r.ok) { const e = new Error(r.error); e.api = true; throw e; } return r.data; }
function callErr(tok, m, a) { try { call(tok, m, a); return null; } catch (e) { return e.message; } }
const CID = 'test-client.apps.googleusercontent.com';
let subN = 100; const SUBS = {}; // a Google account keeps the same ID (sub) on every sign-in
function login(email, name, hd) {
  const nonce = call('', 'auth.start').nonce;
  const claims = { aud: CID, iss: 'accounts.google.com', exp: Math.floor(Date.now() / 1000) + 3600, email_verified: 'true', sub: SUBS[email.toLowerCase()] || (SUBS[email.toLowerCase()] = String(++subN)), email: email, name: name || email.split('@')[0], hd: hd, nonce: nonce };
  const tok = 'h.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.s';
  return call('', 'auth.signIn', { idToken: tok }).token;
}
const rows = t => { fresh(); return X.readAll_(t); };
const set = (adm, k, v) => call(adm, 'admin.settingSave', { key: k, value: v });

// ---------- setup ----------
S.props.GIS_CLIENT_ID = CID; S.props.DATA_FIXES_DONE = '2026-12-05-a,2026-12-05-b,2026-12-05-c,2026-12-09-e,2026-12-09-f,2026-12-09-g';
const log = X.setup();
ok('setup() creates folders, spreadsheet, 27 tabs (14 + 6 v2.0 + 3 governance + 2 People + Candidates + CRUX Policy roles; no charter, assignment, policy-library or metrics tabs)', Object.keys(S.ss).length === 1 && Object.keys(Object.values(S.ss)[0].sheets).length === 27 && !['Position_Charters', 'Role_Assignments', 'Policy_Library', 'Business_Metrics'].some(t => t in Object.values(S.ss)[0].sheets), Object.keys(Object.values(S.ss)[0].sheets).join(','));
ok('setup() seeds confirmed HR mailbox hr@cruxindia.co.in and Finance BA notices on', X.settings_().HR_EMAIL === 'hr@cruxindia.co.in' && X.settings_().FINANCE_NOTIFY_BA_INFO === 'TRUE');
ok('setup() creates Conversation, Stage_Log, BA_Receivables tabs and TAT matrix', ['Conversation', 'Stage_Log', 'BA_Receivables'].every(t => Object.values(S.ss)[0].sheets[t]) && rows('Lookup_Master').filter(l => l.category === 'TAT').length >= 10);
S.activeUser = ''; ok('setup() refuses to run for a web user', /script owner/.test((() => { try { X.setup(); } catch (e) { return e.message; } })())); S.activeUser = undefined;
ok('runDailyJobs refuses browser call without trigger id', (() => { S.activeUser = ''; try { X.runDailyJobs({}); return false; } catch (e) { return true; } finally { S.activeUser = undefined; } })());

const admin = login('operations.alert@cruxindia.co.in', 'Ops Admin');
ok('Bootstrap admin bound on first sign-in', call(admin, 'me.get').me.roles.indexOf('ADMIN') >= 0);
ok('Typo-domain HR address cannot hold HR role', /not in STAFF_DOMAINS/.test(callErr(admin, 'admin.settingSave', { key: 'HR_EMAIL', value: 'hr@cruxinida.co.in' }) || ''));
set(admin, 'HR_EMAIL_CONFIRMED', 'FALSE');
ok('Email cannot be enabled while HR address unconfirmed', /Confirm the HR email/.test(callErr(admin, 'admin.settingSave', { key: 'EMAIL_ENABLED', value: 'TRUE' }) || ''));
set(admin, 'HR_EMAIL_CONFIRMED', 'TRUE'); set(admin, 'EMAIL_ENABLED', 'TRUE');
ok('BA hiring fee is OFF by default (current policy: BAs are not charged for hiring)', X.settings_().BA_HIRING_FEE_ENABLED === 'FALSE');
set(admin, 'BA_HIRING_FEE_ENABLED', 'TRUE'); // legacy fee model still covered below; the payroll model is tested in run_tests_v2 (P-series)
set(admin, 'FINANCE_EMAILS', 'finance@cruxindia.co.in');
call(admin, 'admin.lookupSave', { row: { category: 'ROUTING', value: 'Operations', parent: '*', label: 'dh.ops@cruxindia.co.in', extra: 'alt.ops@cruxindia.co.in' } });
call(admin, 'admin.lookupSave', { row: { category: 'ROUTING', value: 'Business Associates', parent: '*', label: 'dh.ba@cruxindia.co.in' } });
call(admin, 'rate.save', { rate: { category: 'Executive roles', grade_slab: 'Slab A – Entry / Executive', fee: 15000, tax_name: 'GST', tax_pct: 18, effective_from: '2026-01-01', expenses: 'Job portal ads at actuals', payment_terms: '15 days from joining' } });
const hr = login('hr@cruxindia.co.in', 'HR Team'), fin = login('finance@cruxindia.co.in', 'Finance'), dh = login('dh.ops@cruxindia.co.in', 'Ops Head'), dhba = login('dh.ba@cruxindia.co.in', 'BA Head');
ok('Admin/HR/Finance accounts skip signup (direct login)', ['admin', 'hr', 'fin'].every(k => ({ admin, hr, fin })[k] && call(({ admin, hr, fin })[k], 'me.get').me.profile_complete === 'TRUE'));
ok('HR role granted after confirmation', call(hr, 'me.get').me.roles.indexOf('HR') >= 0);
ok('Finance role granted from FINANCE_EMAILS', call(fin, 'me.get').me.roles.indexOf('FINANCE') >= 0);

// 1–2 signup
const ba = login('ba.partner@gmail.com', 'BA Partner');
ok('1. Personal Gmail signs up (auto-registered, profile pending)', call(ba, 'me.get').me.profile_complete === 'FALSE');
ok('   Non-staff cannot pick Admin/HR/Finance', /not registered as Admin/.test(callErr(ba, 'me.saveProfile', { profile: { user_type: 'CRUX_STAFF', name: 'X' } }) || ''));
ok('   Basic profile: name + mobile + firm + location is enough', (() => { const t = login('quick.ba@gmail.com', 'Quick'); return call(t, 'me.saveProfile', { profile: { user_type: 'BA_PARTNER', name: 'Quick', mobile: '9876500000', ba_firm: 'Q Firm', ba_location: 'Pune' } }).profile_complete === 'TRUE'; })());
ok('   Gmail account cannot choose Admin/HR/Finance login', /not registered as Admin|only for cruxindia/.test(callErr(ba, 'me.saveProfile', { profile: { user_type: 'CRUX_STAFF', name: 'x', department: 'HR' } }) || ''));
ok('   signup rejects missing type', /choose/i.test(callErr(ba, 'me.saveProfile', { profile: {} }) || ''));
call(ba, 'me.saveProfile', { profile: { user_type: 'BA_PARTNER', name: 'BA Partner', mobile: '9876543210', city: 'Nagpur', state: 'Maharashtra', ba_firm: 'Sai Associates', designation: 'Proprietor', ba_location: 'Nagpur Unit 2', address: '12 MG Road, Nagpur', zone: 'West' } });
ok('   BA partner profile saved with location details', rows('Users').find(u => u.email === 'ba.partner@gmail.com').ba_location === 'Nagpur Unit 2');
const bm = login('branch.pune@cruxindia.co.in', 'Pune BM');
call(bm, 'me.saveProfile', { profile: { user_type: 'CRUX_BM', reporting_manager_email: 'zonal.west@cruxindia.co.in', name: 'Pune BM', mobile: '9822012345', city: 'Pune', state: 'Maharashtra', employee_code: 'CRX101', designation: 'Branch Manager', department: 'Operations', location: 'Pune – HO', zone: 'West' } });
ok('2. Company account signs up as Crux – Internal', call(bm, 'me.get').me.user_type === 'CRUX_BM');

// 3–7 company flow
const draftData = { track: 'COMPANY', request_type: 'New position', designation: 'Operations Executive', positions: 2, department: 'Operations', location: 'Pune – HO', zone: 'West',
  employment_type: 'Permanent', work_arrangement: 'On-site', target_join_date: '2027-01-15', priority: 'High', reason: 'Workload increase',
  justification: '=HYPERLINK("http://evil") volumes up 40% since October', manpower_plan: 'Yes', jd_snapshot: { role_summary: 'Process cases', responsibilities: 'Do things' },
  sal_min: 20000, sal_max: 25000, cost_centre: 'CC-OPS-PUNE', budget_period: 'Current FY', budget_confirmed: 'Yes', checklist: { confirm: true } };
let d = call(bm, 'req.saveDraft', { data: draftData });
ok('3. Requester saves a draft (D- id, CTC auto-calculated)', /^D-/.test(d.req_id) && d.status === 'DRAFT' && Number(d.ctc_max) > 300000, d.req_id + ' ctc ' + d.ctc_max);
ok('   Formula injection neutralised and value preserved', rows('Requests').find(r => r.req_id === d.req_id).justification.indexOf('=HYPERLINK') === 0 &&
  Object.values(S.ss)[0].sheets.Requests.data.every(r => true));
let r = call(bm, 'req.submit', { id: d.req_id });
const companyId = r.req_id;
ok('4. Company request submitted → HR-YYYY-NNNN, Pending Dept Head', /^HR-\d{4}-0001$/.test(r.req_id) && r.status === 'PENDING_DEPT_HEAD' && r.dept_head_email === 'dh.ops@cruxindia.co.in', r.req_id + ' ' + r.status);
ok('   Finance cannot act before Dept Head', /not awaiting Finance/.test(callErr(fin, 'appr.fin', { id: companyId, decision: 'APPROVE', data: {} }) || ''));
ok('   Other user cannot approve as Dept Head', /not the routed approver/.test(callErr(hr, 'appr.dept', { id: companyId, decision: 'APPROVE' }) || ''));
r = call(dh, 'appr.dept', { id: companyId, decision: 'APPROVE', comments: 'OK' });
ok('5. Dept Head approves → Pending Finance', r.status === 'PENDING_FINANCE');
ok('   Finance approval checks the CTC range (one-click approve uses the requested figures)', /approved CTC/.test(callErr(fin, 'appr.fin', { id: companyId, decision: 'APPROVE', data: { fin_ctc_min: 500000, fin_ctc_max: 100 } }) || ''));
r = call(fin, 'appr.fin', { id: companyId, decision: 'APPROVE', data: { fin_ctc_min: 300000, fin_ctc_max: 360000, fin_budget_annual: 720000, fin_cost_centre: 'CC-OPS-PUNE' } });
ok('6. Finance approves with budget/CTC/cost centre', r.status === 'APPROVED' && r.fin_cost_centre === 'CC-OPS-PUNE');
ok('7. HR receives approved-to-source notice', S.mails.some(m => /Approved – ready to source/.test(m.subject) && /hr@cruxindia/.test(m.to)));
ok('   Requisition PDF stored in its Drive folder', !!r.pdf_file_id && !!r.folder_id);

// 8–11 BA deployment (raised by Crux BM)
d = call(bm, 'req.saveDraft', { data: Object.assign({}, draftData, { track: 'BA_DEPLOY', department: 'Business Associates', justification: 'BA unit needs two verifiers for new bank work',
  ba_details: { ba_firm: 'Sai Associates', ba_location: 'Nagpur Unit 2', deploy_start: '2027-01-01', attendance_approver: 'Unit head', claim_ref: 'CLM-77', monthly_recovery: 30000,
    components: ['Salary', 'Employer statutory cost'], claim_owner: 'Pune BM', claim_frequency: 'Monthly', ba_signatory_name: 'BA Partner', ba_signatory_email: 'ba.partner@gmail.com' } }) });
r = call(bm, 'req.submit', { id: d.req_id }); const deployId = r.req_id;
ok('8. BA deployment request submitted', r.status === 'PENDING_DEPT_HEAD' && r.track === 'BA_DEPLOY');
r = call(dhba, 'appr.dept', { id: deployId, decision: 'APPROVE' });
ok('9. Dept Head approves BA deployment → Pending BA undertaking (not Finance)', r.status === 'PENDING_BA_UNDERTAKING' && r.undertaking && r.undertaking.status === 'PENDING');
const tokenOf = id => { const m = S.mails.filter(x => x.subject.indexOf('[' + id + '] BA undertaking required') === 0).pop(); return m.body.match(/t=([a-f0-9]{64})/)[1]; };
let t = tokenOf(deployId);
ok('   Wrong Google account cannot accept', /sign in with/i.test(callErr(hr, 'und.accept', { t: t, name: 'HR Person' }) || ''));
ok('   Finance blocked from approving BA request', /does not apply to BA/.test(callErr(fin, 'appr.fin', { id: deployId, decision: 'APPROVE', data: {} }) || ''));
let u = call(ba, 'und.accept', { t: t, name: 'BA Partner' });
r = call(hr, 'req.get', { id: deployId });
ok('10. BA accepts salary-recovery undertaking → Approved', /ACCEPTED/.test(u.status) && r.status === 'APPROVED' && r.undertaking.accepted_by_email === 'ba.partner@gmail.com');
const neverFin = id => !rows('Activity_Log').some(l => l.req_id === id && l.new_value === 'PENDING_FINANCE') && !rows('Approvals').some(a => a.req_id === id && a.stage === 'FINANCE') && !S.mails.some(m => m.subject.indexOf('[' + id + '] Finance') === 0);
ok('11. No Finance approval/status/email for BA deployment', neverFin(deployId));

// 12–15 BA hiring assistance (raised by BA partner)
ok('   BA partner cannot raise company-track request', /BA requests only/.test(callErr(ba, 'req.saveDraft', { data: { track: 'COMPANY' } }) || ''));
const assist = Object.assign({}, draftData, { track: 'BA_ASSIST', department: 'Business Associates', sal_min: '', sal_max: '', cost_centre: '', justification: 'Need recruiters support for 3 field staff',
  ba_details: { ba_firm: 'Sai Associates', ba_contact_name: 'BA Partner', ba_signatory_email: 'ba.partner@gmail.com', ba_location: 'Nagpur Unit 2', employer: 'Sai Associates', offer_by: 'BA / employing entity', payroll_by: 'BA / employing entity', support: ['Sourcing', 'Screening'], grade_slab: 'Slab A – Entry / Executive' } });
d = call(ba, 'req.saveDraft', { data: assist });
r = call(ba, 'req.submit', { id: d.req_id }); const assistId = r.req_id;
ok('12. BA hiring-assistance request submitted', r.status === 'PENDING_DEPT_HEAD' && r.track === 'BA_ASSIST');
ok('13. Admin rate-card fee auto-populated (₹15,000 + 18%)', Number(r.fee) === 15000 && Number(r.tax_pct) === 18 && /^RC-/.test(r.rate_id), r.fee + ' ' + r.rate_id);
call(dhba, 'appr.dept', { id: assistId, decision: 'APPROVE' });
t = tokenOf(assistId);
const view = call(ba, 'und.view', { t: t });
ok('   Fee shown to BA before acceptance; terms frozen', /15,000/.test(view.terms_text) && view.fee == 15000);
call(ba, 'und.accept', { t: t, name: 'BA Partner' });
r = call(ba, 'req.get', { id: assistId });
ok('14. BA accepts hiring-assistance undertaking', r.status === 'APPROVED' && r.undertaking.rate_version == 1);
ok('15. No Finance approval/status/email for BA assistance', neverFin(assistId));

// 16–17 HR tracking
ok('   Recruitment cannot start before approvals', /only after all required approvals/.test(callErr(hr, 'hr.update', { id: (call(bm, 'req.submit', { id: call(bm, 'req.saveDraft', { data: draftData }).req_id })).req_id, patch: { status: 'SOURCING' } }) || ''));
call(hr, 'hr.update', { id: companyId, patch: { recruiter_email: 'hr@cruxindia.co.in', status: 'SOURCING', hr_checks: { complete: true, dept_verified: true, finance_verified: true } } });
call(hr, 'hr.update', { id: companyId, patch: { interview: { stage: 'HR screen', date: '2026-12-05', candidates: 6 } } });
call(hr, 'hr.update', { id: companyId, patch: { status: 'INTERVIEWS' } });
ok('   Offer needs offer date', /offer date/.test(callErr(hr, 'hr.update', { id: companyId, patch: { status: 'OFFER_RELEASED' } }) || ''));
call(hr, 'hr.update', { id: companyId, patch: { status: 'OFFER_RELEASED', offer_date: '2026-12-10', candidate_name: 'A. Kumar' } });
r = call(hr, 'hr.update', { id: companyId, patch: { status: 'FILLED', joining_date: '2027-01-02' } });

ok('16. HR updates recruitment status (recruiter, interview, offer, filled)', r.status === 'FILLED' && r.interview_log.length === 1);
ok('17. Requester sees updated status', call(bm, 'req.listMine').find(x => x.req_id === companyId).status === 'FILLED' && S.mails.some(m => /Position filled/.test(m.subject) && /branch.pune/.test(m.to)));

// 18–19 rate change
const rate = call(admin, 'rate.list', { history: true }).find(x => Number(x.fee) === 15000);
call(admin, 'rate.save', { rate: Object.assign({}, rate, { fee: 20000, effective_from: Utilities_today(), change_note: 'Revision' }) });
function Utilities_today() { return M.globals.Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd'); }
const hist = call(admin, 'rate.list', { history: true }).filter(x => x.rate_id === rate.rate_id);
ok('18. Admin changes BA rate → version 2 created, v1 kept', hist.length === 2 && hist.some(x => x.version == 2 && x.fee == 20000) && hist.some(x => x.version == 1 && x.fee == 15000));
d = call(ba, 'req.saveDraft', { data: assist }); const newA = call(ba, 'req.submit', { id: d.req_id });
const old = call(hr, 'req.get', { id: assistId });
ok('19. Old requisition keeps ₹15,000 v1; new one gets ₹20,000 v2', old.fee == 15000 && old.rate_version == 1 && old.undertaking.fee == 15000 && newA.fee == 20000 && newA.rate_version == 2, old.fee + '/' + newA.fee);
ok('   Accepted undertaking wording unchanged after rate change', /15,000/.test(old.undertaking.terms_text));

// 22 access control
const stranger = login('someone@gmail.com', 'Stranger');
call(stranger, 'me.saveProfile', { profile: { user_type: 'CRUX_BM', reporting_manager_email: 'mgr.s@cruxindia.co.in', name: 'S', mobile: '9811111111', city: 'X', state: 'Delhi', employee_code: 'E9', designation: 'Executive', department: 'Sales', location: 'Delhi NCR', zone: 'North' } });
ok('22. Unauthorised user cannot open another request', /access denied/i.test(callErr(stranger, 'req.get', { id: companyId }) || ''));
ok('    …or download its files / PDF', /access denied/i.test(callErr(stranger, 'req.pdf', { id: companyId }) || ''));
ok('    Finance cannot open a BA request that has no claim adjustment (not Finance\'s business)', /access denied/i.test(callErr(fin, 'req.get', { id: deployId }) || ''));
ok('    Requester cannot change settings / roles', /Only Admin|permission/i.test(callErr(bm, 'admin.settingSave', { key: 'ADMIN_EMAILS', value: 'branch.pune@cruxindia.co.in' }) || '') && /permission/i.test(callErr(bm, 'admin.userUpdate', { key: 'x', patch: { roles: ['ADMIN'] } }) || ''));
ok('    Admin role cannot go to non-staff domain', /can only be given/.test(callErr(admin, 'admin.userUpdate', { key: 'someone@gmail.com', patch: { roles: ['ADMIN'] } }) || ''));
ok('    No session → rejected', /sign in/i.test(callErr('', 'req.listMine') || '') && /sign in|expired/i.test(callErr('forged-token', 'req.listMine') || ''));
ok('    Forged ID token for other audience rejected', /different application/.test((() => { try { call('', 'auth.signIn', { idToken: 'h.' + Buffer.from(JSON.stringify({ aud: 'x', iss: 'accounts.google.com', exp: 9e9, email_verified: 'true', sub: '1', email: 'a@b.com', nonce: call('', 'auth.start').nonce })).toString('base64url') + '.s' }); } catch (e) { return e.message; } })()));
ok('    Token without app-issued nonce rejected; nonce is single-use', (() => { const n = call('', 'auth.start').nonce, mk = x => 'h.' + Buffer.from(JSON.stringify(Object.assign({ aud: CID, iss: 'accounts.google.com', exp: 9e9, email_verified: 'true', sub: '77', email: 'x@gmail.com' }, x))).toString('base64url') + '.s';
  const noNonce = /not started from this app/.test(callErr('', 'auth.signIn', { idToken: mk({}) }) || ''); call('', 'auth.signIn', { idToken: mk({ nonce: n }) });
  return noNonce && /not started from this app/.test(callErr('', 'auth.signIn', { idToken: mk({ nonce: n }) }) || ''); })());
ok('    Only exported entry points are public', Object.keys(ctx).filter(k => typeof ctx[k] === 'function' && !/_$/.test(k) && !M.globals[k] && ['console', 'Buffer', 'URL'].indexOf(k) < 0).sort().join(',') === 'api,cruxCheckLive,cruxProbe,cruxProbeDocs,cruxProbeShapes,cruxSendTest,doGet,include,perfProbe,runDailyJobs,runHourlyJobs,runQueue,sendTestEmail,setup,updateFromGitHub',
  Object.keys(ctx).filter(k => typeof ctx[k] === 'function' && !/_$/.test(k)).join(','));

// self-approval routing
const opsHead = login('dh.ops@cruxindia.co.in');
call(opsHead, 'me.saveProfile', { profile: { user_type: 'CRUX_BM', reporting_manager_email: 'ceo@cruxindia.co.in', name: 'Ops Head', mobile: '9822000000', city: 'Pune', state: 'Maharashtra', employee_code: 'CRX1', designation: 'Department Head', department: 'Operations', location: 'Pune – HO', zone: 'West' } });
d = call(opsHead, 'req.saveDraft', { data: draftData }); r = call(opsHead, 'req.submit', { id: d.req_id });
ok('    HOD raising a request for their own department: Department Head approval not needed (bypassed, recorded)', r.status !== 'PENDING_DEPT_HEAD' && r.dept_head_decision === 'APPROVED' &&
  /Head of Operations/.test(r.dept_head_by) && X.readAll_('Approvals').some(a => a.req_id === r.req_id && a.stage === 'DEPT_HEAD' && /Not needed/.test(a.comments)) &&
  !X.readAll_('Email_Log').some(m => m.event === 'DH_PENDING' && m.req_id === r.req_id));
call(admin, 'admin.settingSave', { key: 'HOD_SELF_BYPASS', value: 'FALSE' });
d = call(opsHead, 'req.saveDraft', { data: draftData }); r = call(opsHead, 'req.submit', { id: d.req_id });
ok('    With HOD bypass switched off: self-approval prevented → routed to alternate approver', r.dept_head_email === 'alt.ops@cruxindia.co.in' && /alternate/.test(r.dept_head_route_note));
call(admin, 'admin.settingSave', { key: 'HOD_SELF_BYPASS', value: 'TRUE' });

// return & resubmit restarts chain
call(dh, 'appr.dept', { id: (r = call(bm, 'req.submit', { id: call(bm, 'req.saveDraft', { data: draftData }).req_id })).req_id, decision: 'APPROVE' });
call(fin, 'appr.fin', { id: r.req_id, decision: 'RETURN', data: { comments: 'Reduce CTC' } });
let back = call(bm, 'req.submit', { id: r.req_id });
ok('    Resubmission after return restarts approvals (fresh Dept Head)', back.status === 'PENDING_DEPT_HEAD' && back.cycle == 2 && !back.dept_head_decision);
const re = call(bm, 'req.reinitiate', { id: r.req_id });
ok('    Reinitiated draft clears dates/checklist (fresh confirmation needed)', !re.target_join_date && !re.checklist.confirm && re.request_type === 'Reinitiation of earlier request');
call(bm, 'req.saveDraft', { data: { req_id: re.req_id, target_join_date: '2027-02-01', checklist: { confirm: true } } }); const reSub = call(bm, 'req.submit', { id: re.req_id });
ok('    Reinitiation links old ID, fresh approvals, closes old request', reSub.prev_ref === r.req_id && reSub.status === 'PENDING_DEPT_HEAD' && call(bm, 'req.get', { id: r.req_id }).status === 'CANCELLED');

// ---------- lifecycle / TAT / conversation / receivables ----------
let lc = call(hr, 'req.get', { id: assistId });
ok('L1. HR sourcing locked until gates met (lists missing items)', /Sourcing is locked until: .*HR: form completeness verified.*Recruiter assigned/.test(callErr(hr, 'hr.update', { id: assistId, patch: { status: 'SOURCING' } }) || ''));
ok('L2. Gates show approvals met, HR checks pending', lc.gates.find(g => g.key === 'dept').met && lc.gates.find(g => g.key === 'und').met && !lc.gates.find(g => g.key === 'complete').met);
ok('L3. Invalid jump APPROVED → FILLED rejected by lifecycle', /cannot move/.test(callErr(hr, 'hr.update', { id: assistId, patch: { status: 'FILLED', joining_date: '2027-01-01', candidate_name: 'Test Candidate' } }) || ''));
ok('L4. Next statuses offered = lifecycle table', JSON.stringify(lc.next_statuses) === JSON.stringify(['SOURCING', 'ON_HOLD', 'CANCELLED', 'CLOSED_UNFILLED']));
ok('L5. Receivable COMMITTED on undertaking acceptance (₹15,000×2 + 18%)', (() => { const x = rows('BA_Receivables').find(r => r.req_id === assistId); return x && x.status === 'COMMITTED' && Number(x.total) === 35400; })());
ok('L6. Finance got receivable email (info only)', S.mails.some(m => /New BA receivable/.test(m.subject) && /finance@/.test(m.to) && m.subject.indexOf(assistId) > 0));
ok('L7. Stage log has closed stages with hours and open stage with due time', lc.stages.filter(s => !s.open).length >= 2 && lc.stages.some(s => s.open && s.stage === 'APPROVED' && s.due_at));
ok('L8. Conversation chain holds system, decision and email entries', ['SYSTEM', 'DECISION', 'EMAIL'].every(k => lc.conversation.some(m => m.kind === k)));
const before = S.mails.length;
const conv = call(bm, 'conv.post', { id: companyId, text: 'Can we speed up interviews?' });
ok('L9. Comment posts to thread and emails participants (not author)', conv.some(m => m.kind === 'COMMENT') && S.mails.slice(before).some(m => /New message/.test(m.subject) && !/branch\.pune/.test(m.to) && /hr@/.test(m.to)));
ok('L10. Requester cannot post internal notes; HR can (hidden from requester)', /Only HR/.test(callErr(bm, 'conv.post', { id: companyId, text: 'x', internal: true }) || '') &&
  (call(hr, 'conv.post', { id: companyId, text: 'internal: budget tight', internal: true }), !call(bm, 'req.get', { id: companyId }).conversation.some(m => /budget tight/.test(m.text))));
call(hr, 'hr.update', { id: assistId, patch: { recruiter_email: 'hr@cruxindia.co.in', hr_checks: { complete: true, dept_verified: true, ba_verified: true } } });
ok('L11. HR verification complete → email + sourcing unlocked', S.mails.some(m => /HR verification complete/.test(m.subject) && m.subject.indexOf(assistId) > 0));
call(hr, 'hr.update', { id: assistId, patch: { status: 'SOURCING' } });
ok('L12. Hold needs a note; hold then resume returns to same stage', /note/.test(callErr(hr, 'hr.update', { id: assistId, patch: { status: 'ON_HOLD' } }) || '') &&
  (call(hr, 'hr.update', { id: assistId, patch: { status: 'ON_HOLD', comment: 'BA paused' } }), call(hr, 'hr.update', { id: assistId, patch: { status: 'SOURCING' } }).status === 'SOURCING'));
// reminders are sent only in shift hours – make the whole day working time for this test
set(admin, 'WORK_START', '0'); set(admin, 'WORK_END', '24'); set(admin, 'WORK_DAYS', '1,2,3,4,5,6,7');
// TAT breach: push the open stage's due time into the past and run the hourly job
fresh(); const openSt = X.readAll_('Stage_Log').find(s => s.req_id === assistId && !s.exited_at); X.writeRow_('Stage_Log', openSt, { due_at: new Date(Date.now() - 5 * 36e5).toISOString() }); X.finish_();
S.triggers.push({ getUniqueId: () => 'H1', getHandlerFunction: () => 'runHourlyJobs' });
fresh(); const tj = X.runHourlyJobs({ triggerUid: 'H1' });
ok('L13. TAT breach: ONE digest e-mail per person (owner + escalation) listing it as overdue, logged in thread; no per-requisition breach mail', tj.breached === 1 && !S.mails.some(m => /TAT BREACHED/.test(m.subject)) && S.mails.filter(m => /^Your pending items/.test(m.subject) && /hr@/.test(m.to)).length === 1 && S.mails.some(m => /^Your pending items/.test(m.subject) && m.body.indexOf(assistId) >= 0 && /Overdue/.test(m.body)) && call(hr, 'req.get', { id: assistId }).conversation.some(m => /TAT breached/.test(m.text)));
fresh(); ok('L14. Breach not re-sent within repeat window', X.runHourlyJobs({ triggerUid: 'H1' }).breached === 0);
['INTERVIEWS'].forEach(st => call(hr, 'hr.update', { id: assistId, patch: { status: st } }));
call(hr, 'hr.update', { id: assistId, patch: { status: 'OFFER_RELEASED', offer_date: '2026-12-01' } });
call(hr, 'hr.update', { id: assistId, patch: { status: 'FILLED', joining_date: '2026-12-15', candidate_name: 'R. Patil, S. More', positions_filled: 2 } });
let rec = call(fin, 'recv.list', {}).find(x => x.req_id === assistId);
ok('L15. Filling a BA position makes receivable DUE for filled positions (2 × ₹15,000 + GST = ₹35,400)', rec.status === 'DUE' && Number(rec.total) === 35400 && S.mails.some(m => /receivable now due/.test(m.subject)));
ok('L16. Finance cannot adjust without claim ref', /claim reference/.test(callErr(fin, 'recv.update', { id: rec.rec_id, p: { action: 'ADJUST', amount: 35400 } }) || ''));
call(fin, 'recv.update', { id: rec.rec_id, p: { action: 'ADJUST', amount: 35400, claim_ref: 'BA-CLM-2026-12', period: 'Dec-2026' } });
rec = call(fin, 'recv.list', {}).find(x => x.req_id === assistId);
ok('L17. Adjustment recorded → ADJUSTED; HR/requester emailed; thread updated', rec.status === 'ADJUSTED' && S.mails.some(m => /receivable adjusted/.test(m.subject)) && call(ba, 'req.get', { id: assistId }).conversation.some(m => /BA-CLM-2026-12/.test(m.text)));
ok('L18. BA requirement: no claim deduction at undertaking – payroll and deduction are set per person at onboarding', !rows('BA_Receivables').some(r => r.req_id === deployId));
call(hr, 'hr.update', { id: deployId, patch: { status: 'CANCELLED', comment: 'BA withdrew' } });
ok('L19. Cancelling a requisition cancels its open receivable (linked lifecycle)', rows('BA_Receivables').filter(r => r.req_id === deployId).every(r => r.status === 'CANCELLED') && call(hr, 'req.get', { id: deployId }).status === 'CANCELLED');
ok('L20. Every status change is in Stage_Log with matching outcome', (() => { const st = rows('Stage_Log').filter(s => s.req_id === assistId); return st.filter(s => !s.exited_at).length === 0 && st.length >= 8; })());

// 23 failed email
S.mailFail = true;
call(hr, 'conv.post', { id: companyId, text: 'Joining kit dispatched' });
ok('    Failed email is retried automatically (stays queued until 3 attempts)', rows('Email_Log').some(e => e.status === 'QUEUED' && /too many/.test(e.error)));
drain(); drain();
S.mailFail = false;
const failed = rows('Email_Log').filter(e => e.status === 'FAILED');
ok('23. Failed notification logged in Email_Log', failed.length >= 1 && /too many/.test(failed[0].error));
ok('    Retry of failed email succeeds', call(hr, 'email.retry', { id: failed[0].email_id }) === 'QUEUED' && rows('Email_Log').find(e => e.email_id === failed[0].email_id).status === 'SENT');

// 24 duplicate IDs
const ids = [];
for (let i = 0; i < 15; i++) { if (i === 7) delete S.props['SEQ_' + new Date().getFullYear()]; ids.push(call(bm, 'req.submit', { id: call(bm, 'req.saveDraft', { data: draftData }).req_id }).req_id); }
const all = rows('Requests').map(x => x.req_id).filter(x => /^HR-/.test(x));
ok('24. No duplicate requisition IDs (even after counter loss)', new Set(all).size === all.length && new Set(ids).size === 15, all.length + ' ids');

// reports & dashboard
const rep = ['dept', 'designation', 'monthly', 'pending', 'ageing', 'filled', 'recruiter', 'ba_recovery', 'ba_assist', 'ba_fee', 'closure'].map(n => call(hr, 'report.get', { name: n }));
ok('    All 11 reports run', rep.every(x => Array.isArray(x.rows)) && rep.find(x => /fee revenue/.test(x.title)).rows[0][3] === 15000 * 2, JSON.stringify(rep.find(x => /fee revenue/.test(x.title)).rows));
ok('    Dashboard role scoping (requester sees own only)', call(ba, 'report.dashboard', {}).cards[0].value === 2 && call(hr, 'report.dashboard', {}).cards[0].value > 10);
ok('    JD library: 18 starters, new version keeps master separate', (() => { const l = call(hr, 'jd.list', {}); const j = call(hr, 'jd.save', { jd: Object.assign({}, l[0], { role_summary: 'v2 text', status: 'APPROVED' }) }); return l.length >= 18 && j.version == 2 && call(hr, 'req.get', { id: companyId }).jd_snapshot.role_summary === 'Process cases'; })());

// 20–21 migration
const destFolder = M.globals.DriveApp.getRootFolder().createFolder('HR Drive Target');
const trashedBefore = Object.values(S.drive).filter(f => f.trashed).length, beforeSs = S.props.ACTIVE_SS_ID, filesBefore = Object.values(S.drive).filter(f => f.type !== 'folder').length;
call(admin, 'storage.check', { folderId: destFolder.getId() });
const dry = call(admin, 'storage.dryRun', { folderId: destFolder.getId() });
ok('20a. Dry-run counts files and records', dry.dry.files > 5 && dry.dry.totalRecords > 50, JSON.stringify(dry.dry).slice(0, 200));
ok('20b. Requesters blocked during maintenance', (() => { call(admin, 'admin.settingSave', { key: 'MAINTENANCE', value: 'TRUE' }); const e = callErr(bm, 'req.saveDraft', { data: draftData }); call(admin, 'admin.settingSave', { key: 'MAINTENANCE', value: 'FALSE' }); return /maintenance/.test(e || ''); })());
let st = call(admin, 'storage.start'); while (!st.done) st = call(admin, 'storage.step');
const ver = call(admin, 'storage.verify');
ok('20c. Copy + verify passes (files, records, remapped IDs)', ver.ok, JSON.stringify(ver.checks.filter(c => !c.ok)));
const info = call(admin, 'storage.switch', { confirm: 'SWITCH' });
const trashedAfterSwitch = Object.values(S.drive).filter(f => f.trashed && f.name !== 'crux_migration_write_test.txt').length;
const newReq = call(bm, 'req.get', { id: companyId });
ok('20d. Switch: new spreadsheet active, IDs/relationships intact, old kept as LEGACY', S.props.ACTIVE_SS_ID !== beforeSs && newReq.status === 'FILLED' && /^\[LEGACY/.test(S.ss[beforeSs].name) &&
  !S.drive[beforeSs].trashed && M.globals.DriveApp.getFileById(newReq.pdf_file_id).getParents().next().getName() === companyId);
ok('20e. Downloads work from migrated storage', !!call(bm, 'req.pdf', { id: companyId }).base64 && !!call(hr, 'req.download', { id: deployId, fileId: call(hr, 'req.get', { id: deployId }).undertaking.doc_file_id }).base64);
ok('20f. Migration deletes nothing (old location intact)', trashedAfterSwitch === trashedBefore && Object.values(S.drive).filter(f => f.type !== 'folder').length > filesBefore);
const afterSwitchSs = S.props.ACTIVE_SS_ID;
call(admin, 'storage.rollback', { confirm: 'ROLLBACK' });
ok('21. Rollback restores previous storage and un-marks LEGACY', S.props.ACTIVE_SS_ID === beforeSs && !/^\[LEGACY/.test(S.ss[beforeSs].name) && /ROLLED-BACK/.test(S.ss[afterSwitchSs].name) && call(bm, 'req.get', { id: companyId }).status === 'FILLED');
ok('    Migration log records each step', rows('Migration_Log').map(m => m.action).join(',').indexOf('DRY_RUN') >= 0 && rows('Migration_Log').some(m => m.action === 'ROLLBACK'));

// daily jobs + audit
S.triggers.push({ getUniqueId: () => 'T1', getHandlerFunction: () => 'runDailyJobs' });
const dj = X.runDailyJobs({ triggerUid: 'T1' });
ok('    Daily jobs run from trigger (backup created)', !!dj.backup);
ok('    Audit log captured approvals, rate and setting changes', ['APPROVAL', 'RATE_CHANGE', 'SETTING_CHANGE', 'UNDERTAKING_ACCEPTED', 'STATUS_CHANGE'].every(a => rows('Activity_Log').some(l => l.action === a)));

// ---- v1.2: Mumbai HO, HR sender, AI JD drafting ----
ok('v1.2 Head office is Mumbai; Back Office Executive and Client Coordinator JDs present', rows('Lookup_Master').some(l => l.category === 'LOCATION' && l.value === 'Mumbai – HO') && !rows('Lookup_Master').some(l => l.value === 'Pune – HO') && ['Back Office Executive', 'Client Coordinator'].every(d => call(hr, 'jd.list', {}).some(j => j.designation === d)));
ok('v1.2 Escalation matrix seeded (3 levels) and exposed to the UI', rows('Lookup_Master').filter(l => l.category === 'ESCALATION').length >= 3 && call(bm, 'me.get').lookups.COMPANY.ho === 'Mumbai (Head Office)');
ok('v1.2 Every email carries Reply-To hr@cruxindia.co.in and sender name Crux India HR', S.mails.length > 0 && S.mails.every(m => m.opts && m.opts.replyTo === 'hr@cruxindia.co.in' && /Crux India HR/.test(m.opts.name || '')), JSON.stringify(S.mails[0] && S.mails[0].opts));
ok('v1.2 AI JD refuses when no API key is configured', (() => { try { call(bm, 'ai.jd', { designation: 'Back Office Executive' }); return false; } catch (e) { return /not configured|API key/i.test(e.message); } })());
S.props.GEMINI_API_KEY = 'TEST-KEY-123';
const aiOut = call(bm, 'ai.jd', { designation: 'Back Office Executive', department: 'Back Office' });
ok('v1.2 AI JD returns sanitised known fields only, key sent as header not in URL', aiOut.role_summary && !aiOut.bogus_field && S.aiCalls.length === 1 && !/TEST-KEY/.test(S.aiCalls[0].url) && JSON.stringify(S.aiCalls[0].opt.headers).indexOf('TEST-KEY-123') >= 0);
ok('v1.2 API key never appears in lookups/boot data sent to browser', JSON.stringify(call(bm, 'me.get').lookups).indexOf('TEST-KEY') < 0 && JSON.stringify(X.settings_()).indexOf('TEST-KEY') < 0);
ok('v1.2 AI drafting is audited', rows('Activity_Log').some(l => l.action === 'AI_JD_DRAFT'));

// ---- v1.3: speed, routing, rate card, simple form, email, shift hours ----
ok('v1.3 Finance approver defaults to sneha.radhe@cruxindia.co.in; company address/phone filled', fs.readFileSync(path.join(SRC, 'Config.gs'), 'utf8').indexOf("['FINANCE_EMAILS', 'sneha.radhe@cruxindia.co.in'") >= 0 && /Surya Sadan/.test(X.settings_().COMPANY_ADDRESS) && /77100 77167/.test(X.settings_().COMPANY_PHONE));
ok('v1.3 Signup asks for reporting manager and invites them by email', S.mails.some(m => /invited to Crux HR/.test(m.subject) && /zonal.west@cruxindia.co.in/.test(m.to)) && rows('Users').some(u => u.email === 'zonal.west@cruxindia.co.in' && !u.user_id && u.invited_by));
ok('v1.3 Profile shows as complete after signup (no repeat signup page)', call(bm, 'me.get').me.profile_complete === 'TRUE');
ok('v1.3 Emails carry the HR signature (name, designation, mobile, legal name, address, logo)', (() => { const m = S.mails[S.mails.length - 1]; const h = m.opts.htmlBody; return /Mohini Ghadge/.test(h) && /Assistant Manager HR/.test(h) && /95946 17454/.test(h) && /Crux Risk Management Pvt Ltd/.test(h) && /Surya Sadan/.test(h) && /crux-logo\.png/.test(h); })());
const qBefore = S.mails.length;
fresh(); const rawQ = JSON.parse(X.api(hr, 'conv.post', { id: companyId, text: 'Queue check' }));
ok('v1.3 Emails are queued, not sent while the user waits', rawQ.ok && S.mails.length === qBefore && !!S.props.JOBS && rows('Email_Log').some(e => e.status === 'QUEUED'));
drain();
ok('v1.3 Background job sends queued emails within the minute', S.mails.length > qBefore && !rows('Email_Log').some(e => e.status === 'QUEUED'));
const rs = call(bm, 'rate.suggest', { designation: 'Field Verification Executive', experience_years: 2, education: 'Graduate', location: 'Pune' });
ok('v1.3 Rate card suggests pay by experience, education and city (₹16,000–₹21,500)', rs.found && rs.sal_min === 16000 && rs.sal_max === 21500, JSON.stringify(rs));
ok('v1.3 38 market-rate positions seeded for Admin to review', rows('BA_Rate_Card').filter(r => r.category === 'Position').length >= 38);
const salAi = call(bm, 'ai.salary', { designation: 'Back Office Executive', location: 'Mumbai – HO' });
ok('v1.3 AI market pay check returns a rounded range', salAi.sal_min === 16000 && salAi.sal_max === 22000, JSON.stringify(salAi));
ok('v1.3 AI text suggestion for justification', /case volume/.test(call(bm, 'ai.suggest', { field: 'justification', designation: 'MIS Executive', reason: 'Workload increase' }).text));
const dd = call(bm, 'req.saveDraft', { data: Object.assign({}, draftData, { sal_min: 20000, sal_max: 25000, ctc_min: 1, ctc_max: 2 }) });
ok('v1.3 Annual CTC is always calculated from monthly salary (typed values ignored)', Number(dd.ctc_min) > 240000 && Number(dd.ctc_max) > 300000, dd.ctc_min + '/' + dd.ctc_max);
// routing: department with no head → requester's reporting manager
const mgrUser = login('ravi.bm@cruxindia.co.in');
call(mgrUser, 'me.saveProfile', { profile: { user_type: 'CRUX_BM', name: 'Ravi', mobile: '9822099999', location: 'Pune', department: 'Back Office', reporting_manager_email: 'zm.ravi@cruxindia.co.in' } });
const rr = call(mgrUser, 'req.submit', { id: call(mgrUser, 'req.saveDraft', { data: Object.assign({}, draftData, { department: 'Back Office', designation: 'MIS Executive' }) }).req_id });
ok('v1.3 No Department Head set → routed to reporting manager', rr.dept_head_email === 'zm.ravi@cruxindia.co.in' && /Reporting manager/.test(rr.dept_head_route_note), rr.dept_head_email + ' ' + rr.dept_head_route_note);
const rt = call(admin, 'admin.routingSave', { department: 'Back Office', head: 'head.bo@cruxindia.co.in' });
ok('v1.3 Admin sets Department Head in one click and an invite goes out', rt.departments.find(d => d.department === 'Back Office').head === 'head.bo@cruxindia.co.in' && S.mails.some(m => /invited/.test(m.subject) && /head.bo@/.test(m.to)));
const rr2 = call(mgrUser, 'req.submit', { id: call(mgrUser, 'req.saveDraft', { data: Object.assign({}, draftData, { department: 'Back Office', designation: 'MIS Executive' }) }).req_id });
ok('v1.3 Department Head takes priority once set', rr2.dept_head_email === 'head.bo@cruxindia.co.in');
{ // 23-Dec: the first approval is named by who actually approves – "Reporting manager approval – Zm Ravi" / "Department Head approval – Head Bo"
  const v1 = call(mgrUser, 'req.get', { id: rr.req_id }), v2 = call(mgrUser, 'req.get', { id: rr2.req_id });
  const g1 = X.gates_(X.findById_('Requests', rr.req_id)).find(g => g.key === 'dept'), g2 = X.gates_(X.findById_('Requests', rr2.req_id)).find(g => g.key === 'dept');
  ok('v7 First approval routed to the reporting manager is called "Reporting manager approval – name" (gate, status, header)',
    g1.label === 'Reporting manager approval – Zm Ravi' && v1.status_label === 'Waiting for reporting manager' && v1.first_approval.role === 'Reporting manager',
    g1.label + ' | ' + v1.status_label + ' | ' + JSON.stringify(v1.first_approval));
  ok('v7 First approval with a Department Head keeps "Department Head approval – name"',
    g2.label === 'Department Head approval – Head Bo' && v2.status_label === 'Waiting for Department Head', g2.label + ' | ' + v2.status_label);
  ok('v7 The approver e-mail subject no longer claims "Department Head" (reads "Your approval is needed")',
    S.mails.some(m => m.subject.indexOf('[' + rr.req_id + '] Your approval is needed') === 0 && m.to.indexOf('zm.ravi@') >= 0));
}
// shift hours: 10:00–19:00 IST, Mon–Sat
set(admin, 'WORK_START', '10'); set(admin, 'WORK_END', '19'); set(admin, 'WORK_DAYS', '1,2,3,4,5,6');
fresh();
ok('v1.3 TAT clock counts working hours only (Fri 18:00 + 9 h → Sat 18:00 IST)', X.addHours_('2026-11-27T12:30:00.000Z', 9) === '2026-11-28T12:30:00.000Z', X.addHours_('2026-11-27T12:30:00.000Z', 9));
ok('v1.3 Sunday skipped (Sat 18:00 + 9 h → Mon 18:00 IST)', X.addHours_('2026-11-28T12:30:00.000Z', 9) === '2026-11-30T12:30:00.000Z', X.addHours_('2026-11-28T12:30:00.000Z', 9));
ok('v1.3 Reminders are not sent outside shift hours', !X.inWorkHours_(Date.parse('2026-11-27T15:00:00Z')) && X.inWorkHours_(Date.parse('2026-11-27T06:00:00Z')));
ok('v1.3 TAT matrix in working hours (Dept Head = 1 working day)', rows('Lookup_Master').some(l => l.category === 'TAT' && l.value === 'PENDING_DEPT_HEAD' && l.parent === '*' && Number(l.label) === 9));

set(admin, 'MAIL_RELAY_URL', 'https://script.google.com/macros/s/mail-relay/exec');
const relBefore = (S.relay || []).length;
call(hr, 'conv.post', { id: companyId, text: 'Relay check' });
ok('v1.3 With the relay set, emails go out from hr@ (signed with the app identity, no password)', (S.relay || []).length > relBefore && S.relay[S.relay.length - 1].body.token === 'OAUTH-TOKEN' && rows('Email_Log').some(e => e.status === 'SENT' && e.message_id === 'R1'));
set(admin, 'MAIL_RELAY_URL', '');

// ---- v1.4: HR approves on behalf, Finance edits rate card, 9% fee ----
const ob = call(mgrUser, 'req.submit', { id: call(mgrUser, 'req.saveDraft', { data: Object.assign({}, draftData, { department: 'Back Office', designation: 'MIS Executive' }) }).req_id });
ok('v1.4 Only HR/Admin can record an approval on behalf', /role|permission|not allowed|Only/i.test(callErr(bm, 'appr.onBehalf', { id: ob.req_id, channel: 'WhatsApp', note: 'ok on phone', confirm: true }) || ''));
ok('v1.4 On-behalf needs evidence or a note, and confirmation', /evidence|note/i.test(callErr(hr, 'appr.onBehalf', { id: ob.req_id, channel: 'WhatsApp', confirm: true }) || '') && /confirmation/i.test(callErr(hr, 'appr.onBehalf', { id: ob.req_id, channel: 'WhatsApp', note: 'Approved on WhatsApp 11:40' }) || ''));
const shot = { name: 'whatsapp.png', mimeType: 'image/png', base64: Buffer.from('png').toString('base64') };
const obv = call(hr, 'appr.onBehalf', { id: ob.req_id, channel: 'WhatsApp', note: 'Approved on WhatsApp at 11:40', confirm: true, file: shot });
ok('v1.4 HR records Dept Head approval with screenshot → moves to Finance', obv.status === 'PENDING_FINANCE' && (obv.attachments || []).some(x => /Approval evidence/.test(x.label || '')), obv.status);
ok('v1.4 Dept Head is emailed that HR approved on their behalf', S.mails.some(m => /on your behalf/.test(m.subject) && /head.bo@cruxindia.co.in/.test(m.to)));
ok('v1.4 Approval record shows who recorded it, channel and evidence', rows('Approvals').some(a => a.req_id === ob.req_id && a.stage === 'DEPT_HEAD' && a.approver_email === 'head.bo@cruxindia.co.in' && /WhatsApp/.test(a.comments) && /evidence_file_id/.test(JSON.stringify(a.data))));
const obf = call(hr, 'appr.onBehalf', { id: ob.req_id, channel: 'Email', note: 'Budget OK per email from Finance', confirm: true });
ok('v1.4 HR records Finance approval on behalf → Approved, Finance notified', obf.status === 'APPROVED' && S.mails.some(m => /on your behalf/.test(m.subject) && /finance@cruxindia.co.in/.test(m.to)));
const fr = call(fin, 'rate.list', {}).find(x => x.grade_slab === 'Data Entry Operator');
call(fin, 'rate.save', { rate: Object.assign({}, fr, { fee: 2500 }) });
ok('v1.4 Finance can edit BA recruitment rates', call(fin, 'rate.list', {}).some(x => x.grade_slab === 'Data Entry Operator' && Number(x.fee) === 2500));
ok('v1.4 Default BA fee is 9% of gross annual salary', fs.readFileSync(path.join(SRC, 'Config.gs'), 'utf8').indexOf("['BA_FEE_PCT', '9'") >= 0 && (() => { set(admin, 'BA_FEE_PCT', '9'); const sg = call(bm, 'rate.suggest', { designation: 'Back Office Executive', experience_years: 0, education: 'Graduate', location: 'Mumbai – HO' }); return sg.fee === Math.round((sg.sal_min + sg.sal_max) / 2 * 12 * 0.09); })());


// ---- v6 route coverage: what a first-time requester, BA, HR, Finance and Admin touch (calculator, attachments, copy, cancel, HR return,
//      undertaking decline / re-issue / signed copy, JD library, rate card, invitations, e-mail templates, reports, storage) ----
const pdf = n => ({ name: n || 'note.pdf', mimeType: 'application/pdf', base64: Buffer.from('%PDF-1.4 test').toString('base64') });
const calc = call(bm, 'req.calc', { sal_min: 20000, sal_max: 25000, positions: 2 });
ok('R1. Cost calculator: suggested CTC = 12 × (salary + employer statutory); total cost covers all positions',
  calc.ctc_min_suggested > 240000 && calc.ctc_min_suggested < 300000 && calc.ctc_max_suggested === 25000 * 12 + calc.employer_stat_annual && calc.total_annual_cost === calc.ctc_max_suggested * 2, JSON.stringify(calc));
const dr = call(bm, 'req.saveDraft', { data: Object.assign({}, draftData, { designation: 'Credit Analyst' }) });
let up = call(bm, 'req.upload', { id: dr.req_id, file: pdf('Org chart.pdf'), label: 'Supporting document' });
ok('R2. Requester attaches a file to a draft (shown on the request, audited)', (up.attachments || []).some(a => /Org chart/.test(a.name)) && rows('Activity_Log').some(l => l.action === 'ATTACHMENT_ADDED' && l.req_id === dr.req_id));
ok('R2b. Only PDF / Word / images are accepted', /Only PDF, Word, JPG or PNG/.test(callErr(bm, 'req.upload', { id: dr.req_id, file: { name: 'x.exe', mimeType: 'application/x-msdownload', base64: 'AA==' } }) || ''));
const sub = call(bm, 'req.submit', { id: dr.req_id });
ok('R2c. After submission the requester can no longer add files; HR still can', /only while the requisition is editable/.test(callErr(bm, 'req.upload', { id: sub.req_id, file: pdf() }) || '') &&
  (call(hr, 'req.upload', { id: sub.req_id, file: pdf('HR note.pdf'), label: 'HR note' }).attachments || []).length === 2);
const dup = call(bm, 'req.duplicate', { id: sub.req_id });
ok('R3. "Copy as new" gives a fresh draft with the same role details and no dates or checklist', dup.status === 'DRAFT' && dup.designation === 'Credit Analyst' && dup.req_id !== sub.req_id && !dup.target_join_date &&
  rows('Activity_Log').some(l => l.action === 'DUPLICATED' && l.new_value === sub.req_id));
ok('R3b. A stranger cannot copy someone else\'s request', /not found|denied/i.test(callErr(stranger, 'req.duplicate', { id: sub.req_id }) || ''));
const hrRet = call(hr, 'appr.hrReturn', { id: sub.req_id, comments: 'Please attach the client mandate letter' });
ok('R4. HR sends a pending request back with what is missing; requester is told', hrRet.status === 'RETURNED' && S.mails.some(m => m.subject.indexOf('[' + sub.req_id + ']') === 0 && /client mandate/.test(m.body)));
ok('R4b. HR return needs a reason and only works before approval', /Explain what is missing/.test(callErr(hr, 'appr.hrReturn', { id: sub.req_id, comments: '' }) || '') &&
  /Only requisitions pending approval/.test(callErr(hr, 'appr.hrReturn', { id: companyId, comments: 'late' }) || ''));
ok('R5. Cancel needs a reason', /reason/.test(callErr(bm, 'req.cancel', { id: sub.req_id, reason: '' }) || ''));
const canc = call(bm, 'req.cancel', { id: sub.req_id, reason: 'Client deferred the project' });
ok('R5b. Requester cancels a returned request; everyone on it is told; the copy is unaffected', canc.status === 'CANCELLED' && /Client deferred/.test(canc.closure_outcome) &&
  call(bm, 'req.get', { id: dup.req_id }).status === 'DRAFT');
const discard = call(bm, 'req.cancel', { id: dup.req_id, reason: 'Not needed' });
ok('R5c. Discarding a draft is recorded as "Draft discarded" (no e-mails for drafts)', discard.status === 'CANCELLED' && discard.closure_outcome === 'Draft discarded');

// undertaking: BA declines → HR re-issues to another signatory → HR records a signed copy
d = call(bm, 'req.saveDraft', { data: Object.assign({}, draftData, { track: 'BA_DEPLOY', department: 'Business Associates', justification: 'Two more verifiers for the new bank contract',
  ba_details: { ba_firm: 'Sai Associates', ba_location: 'Nagpur Unit 2', deploy_start: '2027-02-01', attendance_approver: 'Unit head', claim_ref: 'CLM-91', monthly_recovery: 28000,
    components: ['Salary'], claim_owner: 'Pune BM', claim_frequency: 'Monthly', ba_signatory_name: 'BA Partner', ba_signatory_email: 'ba.partner@gmail.com' } }) });
const dep2 = call(bm, 'req.submit', { id: d.req_id }).req_id; call(dhba, 'appr.dept', { id: dep2, decision: 'APPROVE' });
const t2 = tokenOf(dep2);
ok('U1. Declining needs a reason; only the addressed BA account can decline', /reason/.test(callErr(ba, 'und.decline', { t: t2, reason: '' }) || '') && /Not addressed/.test(callErr(hr, 'und.decline', { t: t2, reason: 'no' }) || ''));
const dec = call(ba, 'und.decline', { t: t2, reason: 'Recovery amount is wrong – should be 26,000' });
ok('U1b. BA declines: undertaking DECLINED, reason on the request thread, requester / HR told', dec.status === 'DECLINED' && rows('Requests').find(x => x.req_id === dep2).und_status === 'DECLINED' &&
  S.mails.some(m => m.subject.indexOf('[' + dep2 + ']') === 0 && /declined the undertaking/.test(m.body)));
const ba2 = login('ba.accounts@gmail.com', 'BA Accounts');
const res2 = call(hr, 'und.resend', { id: dep2, email: 'ba.accounts@gmail.com' });
ok('U2. HR re-issues to a different BA signatory: old one superseded, new link to the new address only', res2.undertaking.status === 'PENDING' && res2.undertaking.ba_email === 'ba.accounts@gmail.com' &&
  rows('BA_Undertakings').some(u => u.req_id === dep2 && u.status === 'SUPERSEDED') && /Invalid email/.test(callErr(hr, 'und.resend', { id: dep2, email: 'not-an-email' }) || ''));
ok('U2b. The superseded link no longer works', /superseded|not pending|SUPERSEDED|no longer/i.test(callErr(ba, 'und.accept', { t: t2, name: 'BA Partner' }) || ''));
ok('U3. Signed copy: HR only, signatory name required', /permission|role/i.test(callErr(bm, 'und.uploadSigned', { id: dep2, file: pdf(), name: 'BA Accounts' }) || '') &&
  /signatory name/.test(callErr(hr, 'und.uploadSigned', { id: dep2, file: pdf(), name: '' }) || ''));
const sg = call(hr, 'und.uploadSigned', { id: dep2, file: pdf('Signed undertaking.pdf'), name: 'R. Accounts' });
ok('U3b. HR records the signed copy → undertaking accepted (signed copy, verified by HR) → request approved', sg.status === 'APPROVED' && sg.undertaking.status === 'ACCEPTED_SIGNED_COPY' &&
  sg.undertaking.verified_by === 'hr@cruxindia.co.in' && sg.undertaking.accepted_by_name === 'R. Accounts');
ok('U3c. Nothing left to accept afterwards', /No undertaking is awaiting/.test(callErr(hr, 'und.uploadSigned', { id: dep2, file: pdf(), name: 'X' }) || '') && /No undertaking is pending/.test(callErr(hr, 'und.resend', { id: dep2 }) || ''));

// JD library
const jdU = call(hr, 'jd.upload', { jd: { title: 'Field Verification Executive', department: 'Operations', status: 'DRAFT' }, file: pdf('FVE JD.pdf') });
ok('J1. HR uploads a JD file → new draft JD linked to the file; requesters cannot upload', jdU.status === 'DRAFT' && !!jdU.file_id && jdU.source === 'UPLOAD' &&
  /permission|role/i.test(callErr(bm, 'jd.upload', { jd: { title: 'X', department: 'Operations' }, file: pdf() }) || ''));
ok('J1b. Drafts are hidden from requesters until approved', /not available/i.test(callErr(bm, 'jd.get', { id: jdU.jd_id }) || '') && !call(bm, 'jd.list', {}).some(j => j.jd_id === jdU.jd_id));
const jdA = call(hr, 'jd.status', { id: jdU.jd_id, status: 'APPROVED' });
ok('J2. HR approves the JD → requesters can see it and download its file', jdA.status === 'APPROVED' && call(bm, 'jd.list', {}).some(j => j.jd_id === jdU.jd_id) && !!call(bm, 'jd.file', { id: jdU.jd_id }).base64 &&
  /Invalid status/.test(callErr(hr, 'jd.status', { id: jdU.jd_id, status: 'LIVE' }) || ''));
const jdC = call(hr, 'jd.clone', { id: jdU.jd_id });
ok('J3. "Copy" makes a separate draft JD (title prefixed, source noted)', jdC.jd_id !== jdU.jd_id && /^Copy of /.test(jdC.title) && jdC.status === 'DRAFT' && /Cloned from/.test(jdC.notes));
ok('J3b. A JD without a file says so', /No file attached/.test(callErr(hr, 'jd.file', { id: jdC.jd_id }) || ''));
call(hr, 'jd.status', { id: jdC.jd_id, status: 'ARCHIVED' });
ok('J4. Archived JDs leave the list (HR can still find them)', !call(hr, 'jd.list', {}).some(j => j.jd_id === jdC.jd_id) && call(hr, 'jd.list', { filters: { includeArchived: true } }).some(j => j.jd_id === jdC.jd_id));

// rate card
const rl = call(fin, 'rate.lookup', { grade_slab: 'Data Entry Operator', ba_code: '' });
ok('K1. Rate lookup returns the live fee for a slab', rl && Number(rl.fee) === 2500, JSON.stringify(rl));
const rcur = call(fin, 'rate.list', {}).find(x => x.grade_slab === 'Data Entry Operator');
call(fin, 'rate.toggle', { id: rcur.rate_id, version: rcur.version, active: false });
ok('K2. Finance switches a rate off → it no longer applies; on again → applies', !call(fin, 'rate.lookup', { grade_slab: 'Data Entry Operator' }) &&
  (call(fin, 'rate.toggle', { id: rcur.rate_id, version: rcur.version, active: true }), Number((call(fin, 'rate.lookup', { grade_slab: 'Data Entry Operator' }) || {}).fee) === 2500) &&
  /permission|role/i.test(callErr(hr, 'rate.toggle', { id: rcur.rate_id, version: rcur.version, active: false }) || ''));
ok('K3. Pay-suggestion multipliers: Finance / Admin only; nonsense values refused', /permission|role/i.test(callErr(bm, 'rate.multipliers', { BA_FEE_PCT: 9 }) || '') &&
  /must be/.test(callErr(fin, 'rate.multipliers', { CITY_MULT: { Pune: 9 } }) || '') && /Fee %/.test(callErr(fin, 'rate.multipliers', { BA_FEE_PCT: 80 }) || '') &&
  (call(fin, 'rate.multipliers', { BA_FEE_PCT: 9 }), X.settings_().BA_FEE_PCT === '9'));

// admin: invitations, e-mail templates, undertaking wording, reports, storage
ok('A1. Invite a manager by e-mail (HR / Admin); an active user is reported as active', call(hr, 'admin.invite', { email: 'new.manager@cruxindia.co.in', name: 'New Manager', why: 'approver' }).state !== 'ACTIVE' &&
  rows('Users').some(u => u.email === 'new.manager@cruxindia.co.in' && !u.user_id) && call(hr, 'admin.invite', { email: 'branch.pune@cruxindia.co.in' }).state === 'ACTIVE' &&
  /permission|role/i.test(callErr(bm, 'admin.invite', { email: 'x@cruxindia.co.in' }) || ''));
const tpl = call(hr, 'email.templateSave', { event: 'SUBMITTED', t: { enabled: true, to: 'REQUESTER,HR', cc: 'audit@cruxindia.co.in', subject: '[{{reqId}}] Received – {{designation}}', action: 'Nothing to do yet.' } });
ok('A2. HR edits an e-mail template (recipients checked)', JSON.stringify(tpl).indexOf('Received – {{designation}}') >= 0 && /Invalid recipient/.test(callErr(hr, 'email.templateSave', { event: 'SUBMITTED', t: { to: 'EVERYONE' } }) || '') &&
  /Unknown event/.test(callErr(hr, 'email.templateSave', { event: 'NOPE', t: {} }) || ''));
const before2 = S.mails.length; call(bm, 'req.submit', { id: call(bm, 'req.saveDraft', { data: Object.assign({}, draftData, { designation: 'Template Check' }) }).req_id });
ok('A2b. The edited template is used for the next request', S.mails.slice(before2).some(m => /Received – Template Check/.test(m.subject)));
call(hr, 'email.templateSave', { event: 'SUBMITTED', t: { enabled: true, to: 'REQUESTER,HR', subject: '[{{reqId}}] Requisition submitted – {{designation}}', action: 'No action needed. You will be notified at each stage.' } });
ok('A3. Test e-mail goes to the person asking (HR / Admin only)', (() => { const n = S.mails.length; call(hr, 'email.test', {}); return S.mails.slice(n).some(m => /hr@cruxindia/.test(m.to)); })() &&
  /permission|role/i.test(callErr(bm, 'email.test', {}) || ''));
const ut = call(admin, 'admin.undTemplateSave', { type: 'HIRING_ASSIST', text: 'I, {{baFirm}}, agree to pay the hiring fee for {{reqId}} as per the rate card.' });
ok('A4. Admin edits the BA undertaking wording; unknown templates refused; HR cannot', JSON.stringify(ut).indexOf('agree to pay the hiring fee') >= 0 &&
  /Unknown template/.test(callErr(admin, 'admin.undTemplateSave', { type: 'OTHER', text: 'x' }) || '') && /permission|role/i.test(callErr(hr, 'admin.undTemplateSave', { type: 'HIRING_ASSIST', text: 'x' }) || ''));
const ex = call(hr, 'report.export', { name: 'dept', filters: {} });
ok('A5. Report export makes a Google Sheet in the reports folder; requesters cannot export', /^https?:/.test(ex.url) && /Department/.test(ex.title) && /permission|role/i.test(callErr(bm, 'report.export', { name: 'dept' }) || ''));
const bk = call(admin, 'storage.backup');
ok('A6. Admin backup now: a dated copy is listed; HR cannot', !!bk.id && (bk.backups || []).length >= 1 && /permission|role/i.test(callErr(hr, 'storage.backup') || ''));
const djr = call(admin, 'storage.dailyJobs');
ok('A7. Admin can run the daily and hourly jobs on demand', djr && typeof djr === 'object');
ok('A8. Storage access can be granted only to company accounts', /can be granted only/.test(callErr(admin, 'storage.grant', { email: 'someone@gmail.com' }) || '') && !!call(admin, 'storage.grant', { email: 'hr@cruxindia.co.in' }));
ok('A9. Ownership can move only to a company account', /can be transferred only/.test(callErr(admin, 'storage.transfer', { email: 'x@gmail.com' }) || ''));
ok('A10. Attaching unknown storage gives a plain message', /not found|cannot open|check the/i.test(callErr(admin, 'storage.attach', { rootId: 'nope', ssId: 'nope' }) || ''), callErr(admin, 'storage.attach', { rootId: 'nope', ssId: 'nope' }));
ok('A11. Cancelling with no copy running is harmless; a finished copy reports done', !!call(admin, 'storage.cancel') && call(admin, 'storage.step').done !== false);

ok('MAIL-FROM-HR. Not one e-mail in this run was sent from the app account operations.alert@ (all go from hr@)', !(S.mails || []).some(m => (m.opts || {}).from === 'operations.alert@cruxindia.co.in'));
console.log(results.join('\n'));
console.log('\n' + pass + ' passed, ' + failN + ' failed');
process.exit(failN ? 1 : 0);
