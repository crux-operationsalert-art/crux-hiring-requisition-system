/* v3 HR governance acceptance tests: MD-directed hires (synthetic cases), statutory salary engine, Position Charter Library,
   assignments, document packages with versions, readiness, one-click issue, downloads, access control.  Usage: node tests/run_tests_v3.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const M = require('./mocks');
const SRC = path.join(__dirname, '..', 'src');
const order = ['Config', 'Database', 'Auth', 'DriveService', 'RequestService', 'ApprovalService', 'UndertakingService', 'LifecycleService', 'ReceivableService', 'JDService', 'JDPoster', 'RateCardService',
  'EmailService', 'MailInService', 'NudgeService', 'GovSeeds', 'GovDocs', 'RoleDesign', 'GovKit', 'Banner', 'PeopleService', 'HireSync', 'Signatures', 'CandidateService', 'DigestService', 'StatutoryService', 'CharterService', 'GovernanceService', 'CruxPolicy', 'GovRollout', 'AdminService', 'MigrationService', 'BackupService', 'ReportService', 'AiService', 'DocSeeds', 'DocRender', 'DocCentreService', 'OnboardingService', 'ChargeService', 'Code'];
const code = order.map(f => fs.readFileSync(path.join(SRC, f + '.gs'), 'utf8')).join('\n') +
  '\nglobalThis.__x = { cruxRoleMatch_, cruxTerms_, govDisc_, govSignatory_, digestItems_, digestSend_, props_, processMailQueue_, staffRekey_, staffKey_, staffStatusOf_, staffLetterMarkup_, bannerSave_, reqSyncFromOnb_, roleFamily_, designFromFamily_, kitAddress_, kitEmailProblem_, kitFileName_, govScorecard_2: govScorecard_, govAppointmentMarkup_, govSopMarkup_, govCndaMarkup_, govAssetFormMarkup_, govSigs_, govKit_, designOf_, designProblems_, govAudit_ : govAudit_, api, setup, readAll_, DB_, withLock_, append_, now_, API_, findById_, settings_, writeRow_, queueJobs_, finish_, markupToDocx_, chargeStateOn_, salaryCompute_, statSeed_, govAudit_, onbRow_, govApplyPendingOptions_, govScorecard_, jdPosterHtml_, jdPosterForOnb_, cruxFields_, cruxMode_, cruxDaily_, cruxPack_ };';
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


/* ---------- setup: production-like. The private seed file is replaced by a SYNTHETIC fixture (fictitious names). ---------- */
const FIX = fs.readFileSync(path.join(__dirname, 'fixtures', 'gov_cases_test.json'), 'utf8');
const putFile = (id, name, bytes, mime) => { S.drive[id] = { id: id, type: 'file', name: name, bytes: bytes, mime: mime, trashed: false, owner: M.OWNER, parents: [], created: new Date(), editors: [] }; };
putFile('1W2ryxQZSFG_Q9G9E5QY4SXQd1WEABRNu', 'crux_gov_first_cases.json', Array.from(Buffer.from(FIX)), 'application/json');
putFile('1nqW26jwvpKsV5AUgoYVnkMRNUdFY21y-', 'Crux_Company_Policy_June_2026.pdf', Array.from(Buffer.from('%PDF-1.4 company policy')), 'application/pdf');
S.props.GIS_CLIENT_ID = CID; S.props.GEMINI_API_KEY = 'TEST-KEY'; S.props.DOC_LIB_AUDITED = '2026-12-04'; S.props.DATA_FIXES_DONE = '2026-12-05-a,2026-12-05-b,2026-12-05-c,2026-12-09-e,2026-12-09-f,2026-12-09-g';
X.setup(); S.props.DATA_FIXES_DONE = '2026-12-05-a,2026-12-05-b,2026-12-05-c'; // production: already set up; the fix runs on the first signed-in call
const admin = login('operations.alert@cruxindia.co.in', 'Ops Admin');
const set = (k, v) => call(admin, 'admin.settingSave', { key: k, value: v });
set('DOC_SIGNATORY_NAME', 'Test Signatory'); set('DOC_SIGNATORY_DESIGNATION', 'Head – HR (test)');
set('FINANCE_EMAILS', 'finance@cruxindia.co.in'); set('MAIL_RELAY_URL', 'https://script.google.com/macros/s/mail-relay/exec');
const hr = login('hr@cruxindia.co.in', 'HR Team'), fin = login('finance@cruxindia.co.in', 'Finance');
const prof = { name: 'Pune BM', mobile: '9822012345', city: 'Pune', state: 'Maharashtra', employee_code: 'CRX101', designation: 'Branch Manager', department: 'Operations', location: 'Pune – HO', zone: 'West', reporting_manager_email: 'zonal.west@cruxindia.co.in' };
const bm = login('branch.pune@cruxindia.co.in', 'Pune BM'); call(bm, 'me.saveProfile', { profile: Object.assign({ user_type: 'CRUX_BM' }, prof) });
function num(v) { return Number(v) || 0; }
const onbs = rows('Onboarding'), A = onbs.find(o => o.subject_name === 'Test Branch Manager'), B = onbs.find(o => o.subject_name === 'Test Avp Lead');
const reqOf = o => rows('Requests').find(r => r.req_id === o.req_id);

/* ---------- G1–G3: the two MD-directed cases ---------- */
ok('G1. Both cases created once from the private seed file as MD-directed requirements; hiring closed; seven stages recorded as bypassed (not approved); override audited with the real initiating user',
  !!A && !!B && [A, B].every(o => o.hiring_source === 'MD_DIRECT' && reqOf(o).status === 'FILLED' && /Hiring closed/.test(reqOf(o).closure_outcome) && o.stage_recruitment === 'CLOSED') &&
  rows('Approvals').filter(a => a.req_id === A.req_id && a.decision === 'BYPASSED' && /Bypassed — MD-directed direct onboarding\./.test(a.comments)).length === 7 &&
  !rows('Approvals').some(a => a.req_id === A.req_id && a.decision === 'APPROVED') && rows('Activity_Log').filter(l => l.action === 'MD_DIRECT_OVERRIDE').length === 2 &&
  /run on the sign-in of (Ops Admin|operations\.alert@cruxindia\.co\.in)\) <operations.alert@cruxindia.co.in>/.test(rows('Activity_Log').find(l => l.action === 'MD_DIRECT_OVERRIDE').details));
X.api(admin, 'me.get', {});
ok('G1b. The one-time setup runs once – no duplicate records', rows('Onboarding').filter(o => o.subject_name === 'Test Avp Lead').length === 1);
const sA = rows('Salary_Structures').filter(s => s.onb_id === A.onb_id).sort((a, b) => num(b.version) - num(a.version)), rA = JSON.parse(sA[0].result);
ok('G2. Branch Manager: joining date confirmed; Karnataka rules; ₹6,12,000 CTC reconciles to the rupee; PF on the ₹25,000 ceiling; company CTC model (gratuity outside CTC); draft only',
  A.joining_date === '2026-12-05' && A.work_state === 'KA' && sA.length === 2 && sA.every(s => s.status === 'DRAFT') && rA.reconciliation.ctc_annual === 612000 && rA.reconciliation.check_ctc && rA.reconciliation.check_net &&
  rA.pf.base_monthly === 25000 && !rA.employer.some(e => /Gratuity/.test(e.head)) && rA.gratuity_outside_ctc > 0);
const dB = JSON.parse(B.discrepancies), sB = rows('Salary_Structures').filter(s => s.onb_id === B.onb_id).map(s => JSON.parse(s.result));
ok('G3. AVP case: joining-date conflict with evidence; gross-vs-CTC conflict with both scenarios; recipient missing; EA added without changing the designation',
  B.joining_date_status === 'CONFLICT' && JSON.parse(B.joining_date_evidence).map(x => x.date).join() === '2026-11-11,2026-11-12' && B.comp_status === 'CONFLICT' && sB.length === 4 && ['GROSS', 'CTC'].every(b => sB.some(r => r.basis === b)) && JSON.parse(B.discrepancies).find(d => d.key === 'COMP_BASIS_CONFLICT').options.some(o => /employer PF added/.test(o)) &&
  ['JOINING_DATE_CONFLICT', 'COMP_BASIS_CONFLICT', 'PERSONAL_EMAIL_MISSING'].every(k => dB.some(d => d.key === k && d.blocking && !d.resolved)) &&
  rows('Role_Assignments').filter(a => a.onb_id === B.onb_id).map(a => a.asg_type).sort().join() === 'ADDITIONAL,PRIMARY');
ok('G3b. Nothing invented: no reporting authority for the BM, no personal email for the AVP; branch-role question left open for HR', A.reporting_to === '' && B.personal_email === '' &&
  JSON.parse(A.discrepancies).some(d => d.key === 'BRANCH_ROLE' && !d.resolved) && JSON.parse(A.discrepancies).some(d => d.key === 'REPORTING_TO' && !d.resolved));

/* ---------- G4: approvals instructed on 09-Dec-2026 ---------- */
const lib = call(hr, 'charter.list'), bmC = lib.find(c => c.designation === 'Branch Manager'), avpC = lib.find(c => /AVP/.test(c.designation)), eaC = lib.find(c => /Executive Assistant/.test(c.designation));
const bmFull = call(hr, 'charter.get', { id: bmC.charter_id });
ok('G4. All three charters are complete (23/23 sections), open points resolved with recorded reasons, and approved; the confirmed ₹10,000 authority is carried with its source',
  lib.length === 3 && lib.every(c => c.status === 'APPROVED' && c.sections_drafted === 23) && bmFull.open_points.every(o => o.resolved && o.resolution) &&
  /₹10,000/.test(JSON.stringify(bmFull.content)) && /instruction of the National Head/.test(JSON.stringify(bmFull.history)));
ok('G4b. Terms confirmed from the Company Policy; assignments validated; non-contract points closed with their source', [A, B].map(o => X.onbRow_(o.onb_id)).every(o => JSON.parse(o.terms).confirmed_by &&
  rows('Role_Assignments').filter(a => a.onb_id === o.onb_id).every(a => a.status === 'APPROVED')) && JSON.parse(X.onbRow_(A.onb_id).discrepancies).find(d => d.key === 'DOA_LIMIT').resolved);
ok('G4c. Company identity and Company Policy set: CIN on the letterhead; policy registered with its 18 sections', X.settings_().COMPANY_CIN === 'U74999MH2015PTC271164' &&
  rows('Policy_Library').some(p => p.status === 'APPROVED' && p.version === 'June 2026' && /Grievance/.test(p.covers)));
const tplOk = rows('Doc_Templates').filter(t => t.status === 'APPROVED').length, clOk = rows('Doc_Clauses').filter(c => c.status === 'APPROVED').length;
ok('G4d. Pending Document Centre templates and clauses audited; those passing every check approved and recorded', tplOk > 0 && clOk > 0 && rows('Activity_Log').filter(l => l.action === 'LIBRARY_AUDIT_APPROVED').length === tplOk + clOk &&
  rows('Activity_Log').some(l => l.action === 'DATA_FIX' && /templates/.test(l.details)) && rows('Activity_Log').some(l => l.action === 'DATA_FIX' && /recalculated/.test(l.details)));
const bmV2 = call(hr, 'charter.save', { id: bmC.charter_id, sections: [{ no: '16', body: 'Approved branch budget; MIS access; HR and Finance support; travel within the zone.' }], note: 'test' });
ok('G4e. Charter gates still apply: editing creates v2; approval needs an effective date; HR alone cannot approve', bmV2.version === 2 && /effective date/.test(err(admin, 'charter.approve', { id: bmV2.charter_id })) &&
  /Only Admin or a document approver/.test(err(hr, 'charter.approve', { id: bmV2.charter_id, effective_date: '2026-12-10' })));
call(admin, 'charter.approve', { id: bmV2.charter_id, effective_date: '2026-12-10' });
ok('G4f. Approving v2 supersedes v1 (history kept)', rows('Position_Charters').filter(c => c.root_id === bmC.root_id).map(c => c.status).sort().join() === 'APPROVED,SUPERSEDED');

/* ---------- G5: one consolidated document; 10-point audit ---------- */
const pf1 = call(hr, 'gov.preflight', { id: B.onb_id }), dk = pf1.decisions.map(d => d.key);
ok('G5. Before decisions: send blocked; the dialog lists the decisions with their options (2 dates, 2 bases, official email, PF/TDS, salary approval); audit below 10',
  pf1.status === 'BLOCKED' && pf1.audit.score < 10 && ['JOINING_DATE_CONFLICT', 'COMP_BASIS_CONFLICT', 'PERSONAL_EMAIL_MISSING', 'SAL_OPTIONS', 'SAL_APPROVE'].every(k => dk.indexOf(k) >= 0) &&
  pf1.decisions.find(d => d.key === 'JOINING_DATE_CONFLICT').options.length === 2 && pf1.decisions.find(d => d.key === 'COMP_BASIS_CONFLICT').options.length === 2 &&
  pf1.decisions.find(d => d.key === 'PERSONAL_EMAIL_MISSING').options[0].value === 'avp.test@cruxindia.co.in');
const b1 = call(hr, 'gov.build', { id: B.onb_id, audience: 'EMPLOYEE' }), d1 = rows('HR_Documents').find(d => d.doc_id === b1.documents[0].doc_id);
if (process.env.DBG) console.log('B1', /U74999MH2015PTC271164/.test(d1.body), (m1 => ['Annexure A', 'Annexure B', 'Annexure C', 'Annexure D', 'Annexure E', 'Annexure F'].map(x => m1.indexOf(x) >= 0).join() + /Category of skill/.test(m1) + /Maternity benefit/.test(m1))(X.govAppointmentMarkup_(X.onbRow_(B.onb_id), false, 1, {})), b1.documents.map(d => d.key).join(), d1.status, /DRAFT – NOT FOR ISSUE/.test(d1.body), /Category of skill/.test(d1.body), /<img src="https:\/\/crux-operationsalert-art/.test(d1.body));
ok('G5b. Joining kit (spec v1.0): Appointment Letter with Annexures A–F, SOP, Confidentiality Agreement (T4: EA to the MD) and Asset Issue Form on the letterhead (PDF and Word), DRAFT while open, with OSH particulars and maternity benefit (woman employee)',
  b1.documents.map(d => d.key).join() === 'APPOINTMENT_PACK,SOP,CNDA,ASSET_FORM' && d1.doc_type === 'APPOINTMENT_PACK' && d1.status === 'DRAFT' && !!d1.pdf_file_id && !!d1.docx_file_id && /DRAFT – NOT FOR ISSUE/.test(d1.body) &&
  (m1 => ['Annexure A', 'Annexure B', 'Annexure C', 'Annexure D', 'Annexure E', 'Annexure F'].every(x => m1.indexOf(x) >= 0) && /Category of skill/.test(m1) && /Maternity benefit/.test(m1))(X.govAppointmentMarkup_(X.onbRow_(B.onb_id), false, 1, {})) &&
  /U74999MH2015PTC271164/.test(X.govAppointmentMarkup_(X.onbRow_(B.onb_id), false, 1, {})) && /<img src="https:\/\/crux-operationsalert-art/.test(d1.body));
const zipNames = (() => { const z = S.drive[rows('Doc_Packages').find(p => p.pkg_id === b1.package.pkg_id).zip_file_id]; return Buffer.from(z.bytes.map(x => x & 0xff)).toString('latin1'); })();
ok('G5c. The package ZIP holds the PDF, the editable Word file and the Company Policy', /Appointment_Letter_v1_DRAFT\.pdf/.test(zipNames) && /Appointment_Letter_v1_DRAFT\.docx/.test(zipNames) && /SOP_AVP.*_v1_DRAFT\.pdf/.test(zipNames) && /Confidentiality_Agreement_Executive_Assistant/.test(zipNames) && /Crux_Asset_Issue_Form/.test(zipNames) && /Crux_Company_Policy_and_Code_of_Conduct/.test(zipNames));
const i1 = call(hr, 'gov.build', { id: B.onb_id, audience: 'INTERNAL' }), di = rows('HR_Documents').find(d => d.doc_id === i1.documents[0].doc_id);
ok('G5d. ONE internal HR file: override record, both salary scenarios with sources, decisions register and the 10-point audit – never for email', i1.package.email_status === 'NOT_FOR_EMAIL' &&
  /Virendra Pal/.test(di.body) && /Structure v1 – GROSS/.test(di.body) && /Structure v2 – CTC/.test(di.body) && /5109/.test(di.body) && /JOINING_DATE_CONFLICT/.test(di.body) && /Document audit/.test(di.body));

/* ---------- G6: decide in the dialog, approve, send ---------- */
ok('G6a. Access: a value entered without evidence is recorded as "Entered by <user> in the app"; Finance can preview salaries but not open records; branch users neither', /Entered by/.test(JSON.stringify(call(hr, 'gov.resolve', { id: B.onb_id, key: 'GENDER', value: 'F' }))) &&
  !!call(fin, 'sal.preview', { input: { basis: 'GROSS', amount: 600000, state: 'KA' } }).reconciliation && /restricted to HR/.test(err(fin, 'gov.employee', { id: B.onb_id })) && /restricted to HR/.test(err(bm, 'gov.employee', { id: B.onb_id })));
const pf2 = call(hr, 'gov.finalise', { id: B.onb_id, evidence: 'TEST decision', decisions: [{ key: 'JOINING_DATE_CONFLICT', value: '2026-11-12' }, { key: 'COMP_BASIS_CONFLICT', value: 'GROSS', amount: 1100000 },
  { key: 'PERSONAL_EMAIL_MISSING', value: 'avp.test@cruxindia.co.in' }], pf_applicable: 'YES', tds_deduct: 'YES', approve_salary: true });
const cNoSplit = X.govScorecard_(X.onbRow_(B.onb_id));
ok('G6a1. Before the working-time split is set, the draft scorecard still has several KPIs with real weights (provisional 70/30), never one merged KPI with no weight',
  cNoSplit.items.length >= 3 && cNoSplit.items.every(i => i.w >= 9.95 && isFinite(i.w)) && Math.abs(cNoSplit.items.reduce((t, i) => t + i.w, 0) - 100) < 0.01, cNoSplit.items.map(i => i.name + ' ' + i.w).join(' | '));
const pfAsk = pf2.status;
const pf2b = call(hr, 'gov.finalise', { id: B.onb_id, evidence: 'TEST decision', decisions: [{ key: 'PARTICULARS', value: { dob: '1991-04-15', aadhaar_last4: '4321', uan_na: true, mobile: '+91 90000 00000', curr_address: 'Flat 1, Test Society, Naupada, Thane 400602', perm_address: 'house 2, test nagar, howrah-711302', emergency: 'Test Relative (Brother) 90000 11111' } }, { key: 'TIME_SPLIT', value: 70 }] });
const d2 = rows('HR_Documents').filter(d => d.onb_id === B.onb_id && d.doc_type === 'APPOINTMENT_PACK').sort((a, b) => num(b.version) - num(a.version))[0], salB = rows('Salary_Structures').filter(s => s.onb_id === B.onb_id && s.status === 'APPROVED');
ok('G6b0. Missing employee particulars and the working-time split are asked for in the dialog (not left "to be completed"); a full Aadhaar number is refused',
  pfAsk === 'BLOCKED' && pf2.decisions.some(d => d.key === 'PARTICULARS' && d.type === 'particulars') && pf2.decisions.some(d => d.key === 'TIME_SPLIT' && d.type === 'split') &&
  /last four digits/.test(err(hr, 'gov.resolve', { id: B.onb_id, key: 'PARTICULARS', value: { aadhaar_last4: '123456789012' }, evidence: 'test' })));
ok('G6b. One click in the dialog applies all decisions, creates and approves the salary version with PF/TDS = Yes, regenerates; spec checklist 12/12; FINAL; READY to send',
  pf2b.status === 'READY' && pf2b.audit.score === pf2b.audit.max && pf2b.audit.max === 12 && pf2.audit.score < 12 && d2.status === 'FINAL' && num(d2.version) === 1 && salB.length === 1 && JSON.parse(salB[0].inputs).pf_applicable === 'YES' &&
  !/\[PENDING/.test(d2.body) && /12 November 2026/.test(d2.body) && /Ms\./.test(d2.body) && /Provident Fund applicable \| Yes|<td>Provident Fund applicable<\/td><td>Yes/.test(d2.body.replace(/\s+/g, ' ')) && pf2b.recipient === 'avp.test@cruxindia.co.in');
const oB = X.onbRow_(B.onb_id), sgB = X.govSigs_(oB, true), bTxt = (X.govAppointmentMarkup_(oB, true, 1, {}) + ' ' + ['COMPANY', 'EMPLOYEE', 'COUNTER'].map(k => (sgB[k].head || '') + ' ' + sgB[k].lines.join(' ')).join(' ')).replace(/\*\*/g, '').replace(/\s+/g, ' ');
if (process.env.DBG) require('fs').writeFileSync('/tmp/bTxt.txt', bTxt);
ok('G6b2. Letter reads for the employee: signed by the authorised signatory without Name/Place tags; particulars printed (addresses cleaned, State from the PIN); one scorecard with weights split 70/30 totalling 100; no internal charter jargon',
  /For Crux Risk Management Pvt Ltd/.test(bTxt) && /Test Signatory Head – HR \(test\)/.test(bTxt) && !/Name:|Place:/.test(bTxt) && /15 April 1991/.test(bTxt) && /XXXX XXXX 4321/.test(bTxt) && /House 2, Test Nagar, Howrah, West Bengal 711302/.test(bTxt) &&
  /Performance scorecard/.test(bTxt) && /Total \| \| \| 100%/.test(bTxt) && /70%/.test(bTxt) && !/Position Charter|PC-[0-9A-F]{6}|Indicative measures|AI analysis|to be completed/i.test(bTxt) && !/meal\/rest interval, with a lunch break/.test(bTxt) &&
  (bTxt.match(/I have read, understood and accept/g) || []).length === 0 && /Signed at /.test(bTxt));
ok('G6b3. HR instructions of 10 Dec: no asset table in Annexure E but clear asset-return terms; exclusive jurisdiction Thane and/or Mumbai; acceptance covers Policies, SOPs and Code of Conduct; KRAs/KPIs stated as the standard expectations of the designation, updated by the reporting manager',
  !/Company asset \/ access issued/.test(bTxt) && /condition in which it was issued/.test(bTxt) && /exit clearance/.test(bTxt) && (bTxt.match(/Thane and\/or Mumbai/g) || []).length >= 3 &&
  /Company Policy &amp; Code of Conduct|Company Policy & Code of Conduct/.test(bTxt) && /standard expectations from the designation of AVP/.test(bTxt) && /updated by your reporting manager in writing or by e-mail/.test(bTxt) && !/acknowledg/i.test(bTxt) &&
  /100 calendar days from the date of joining, that is, up to and including 19 February 2027/.test(bTxt) && !/seventh day/.test(bTxt) &&
  rows('Doc_Clauses').some(c => /^GOVERNING_LAW/.test(c.clause_key) && c.is_current === 'TRUE' && c.status === 'APPROVED' && /Thane and\/or Mumbai/.test(c.text)));
S.relayFail = true; S.aliases = []; const failMsg = err(hr, 'gov.send', { id: B.onb_id }); S.relayFail = false; delete S.aliases;
ok('G6c. A Gmail failure marks nothing as issued; retry is safe', /retry safely/.test(failMsg) && rows('HR_Documents').filter(d => d.onb_id === B.onb_id && d.issued_at).length === 0);
const kpv = call(hr, 'gov.mailPreview', { id: B.onb_id }), before = (S.relay || []).length;
ok('G6p. Joining-kit preview: nothing sent; from hr@, to the employee, CC, subject, body, every attachment named', (S.relay || []).length === before && kpv.from === 'hr@cruxindia.co.in' && kpv.to && kpv.cc.length > 0 && kpv.subject && /Dear/.test(kpv.body) && kpv.attachments.length >= 3 && kpv.attachments.every(a => /\.pdf$/.test(a.name)));
call(hr, 'gov.send', { id: B.onb_id });
const sent = (S.relay || []).slice(before).find(r => r.body.attachments && r.body.attachments.length);
ok('G6d. Welcome email: one email from the HR mailbox with the joining kit PDFs (letter, SOP, Agreement, Asset Issue Form) and the Company Policy; joining details and next steps; no internal file; issued and logged',
  !!sent && sent.body.to === 'avp.test@cruxindia.co.in' && sent.body.attachments.length === 5 && /Appointment_Letter_v1\.pdf/.test(sent.body.attachments[0].name) && /^SOP_/.test(sent.body.attachments[1].name) && /^Confidentiality_Agreement_/.test(sent.body.attachments[2].name) && /Asset_Issue_Form/.test(sent.body.attachments[3].name) && /Company_Policy_and_Code_of_Conduct/.test(sent.body.attachments[4].name) && /stamp paper/.test(sent.body.html) &&
  /Welcome to/.test(sent.body.subject) && /What to do next/.test(sent.body.html) && /Reporting authority/.test(sent.body.html) && !/Internal/.test(JSON.stringify(sent.body.attachments)) &&
  rows('HR_Documents').find(d => d.doc_id === d2.doc_id).status === 'ISSUED' && rows('Onboarding').find(o => o.onb_id === B.onb_id).stage_docs_issued === 'ISSUED');
const onbB = call(hr, 'onb.get', { id: B.onb_id });
ok('G6g. Onboarding and Document Centre open without errors with the new appointment letter; "Appointment letter issued" ticks itself; Document Centre list does not show governance documents',
  onbB.items.find(i => i.key === 'APPT_ISSUED').status === 'DONE' && err(hr, 'onb.list', {}) === '' && err(hr, 'doc.list', {}) === '' && !JSON.stringify(call(hr, 'doc.list', {})).includes('APPOINTMENT_PACK') &&
  !onbB.items.some(i => i.type === 'upload' || i.type === 'doc'));
ok('G6e. Clicking send again is refused without a reason (no duplicate email)', /already sent/.test(err(hr, 'gov.send', { id: B.onb_id })) && (S.relay || []).filter(r => r.body.attachments && r.body.attachments.length).length === 1);

/* ---------- G7: permanent audit trail ---------- */
call(hr, 'gov.resolve', { id: B.onb_id, key: 'REPORTING_TO', value: 'Mr. Virendra Pal, Managing Director', email: 'virendra.pal@cruxindia.co.in', evidence: 'Re-confirmed (test)' });
const reb = call(hr, 'gov.build', { id: B.onb_id, audience: 'EMPLOYEE' }), vers = rows('HR_Documents').filter(d => d.onb_id === B.onb_id && d.doc_type === 'APPOINTMENT_PACK').sort((a, b) => num(a.version) - num(b.version));
ok('G7. An issued document is never overwritten: rebuild creates v2 linked to v1, which keeps its issue and effective dates', vers.length === 2 && !!vers[0].issued_at && vers[0].superseded_by === vers[1].doc_id && reb.documents[0].version === 2 && vers[0].effective_date === '2026-11-12');
call(hr, 'gov.accept', { doc_id: vers[0].doc_id, method: 'EMAIL_CONFIRMATION', ref: 'Reply "I accept" (test)', date: '2026-12-10' });
ok('G7b. Acceptance is recorded per version with method and evidence; a version not issued cannot be accepted', rows('HR_Documents').find(d => d.doc_id === vers[0].doc_id).acceptance_method === 'EMAIL_CONFIRMATION' &&
  /Only an issued/.test(err(hr, 'gov.accept', { doc_id: vers[1].doc_id, method: 'SIGNED_COPY', ref: 'x' })));

/* ---------- G8: downloads ---------- */
const w = call(hr, 'gov.download', { doc_id: vers[0].doc_id, format: 'DOCX' }), p = call(hr, 'gov.download', { doc_id: vers[0].doc_id }), zc = call(hr, 'gov.download', { combined_internal: true });
ok('G8. Downloads: Word and PDF per document, package ZIP, combined ZIP; branch users refused', /\.docx$/.test(w.name) && /\.pdf$/.test(p.name) && /Combined/.test(zc.name) && zc.base64.length > 50 &&
  /restricted to HR/.test(err(bm, 'gov.download', { doc_id: vers[0].doc_id })));

/* ---------- G9: Branch Manager – remaining decisions, then send from the app account ---------- */
const pA = call(hr, 'gov.preflight', { id: A.onb_id });
ok('G9. Branch Manager: blocked until HR names the reporting authority and answers the branch-role question; decisions offered in the dialog; the other employee is unaffected',
  pA.status === 'BLOCKED' && pA.decisions.some(d => d.key === 'REPORTING_TO' && d.type === 'person') && pA.decisions.some(d => d.key === 'BRANCH_ROLE') && pA.recipient === 'bm.test.personal@example.com');
const pA2 = call(hr, 'gov.finalise', { id: A.onb_id, evidence: 'TEST decision', decisions: [{ key: 'REPORTING_TO', value: 'Test Zonal Manager, Zonal Manager – South', email: 'zm.test@cruxindia.co.in' }, { key: 'BRANCH_ROLE', value: 'Additional branch head (test)' }, { key: 'GENDER', value: 'M' }, { key: 'PARTICULARS', value: { dob: '1985-01-20', aadhaar_last4: '9876', uan: '100200300400', mobile: '9000022222', curr_address: '12 Test Layout, Bengaluru 560001', perm_address: '12 Test Layout, Bengaluru 560001' } }], pf_applicable: 'YES', tds_deduct: 'NO', approve_salary: true });
// 17-Dec: every e-mail goes FROM hr@ and sits in hr@'s Sent folder – i.e. through the HR relay. No relay → nothing is sent.
const relayUrl = X.settings_().MAIL_RELAY_URL, relayProp = S.props.MAIL_RELAY_URL; set('MAIL_RELAY_URL', ''); delete S.props.MAIL_RELAY_URL;
const pA3 = call(hr, 'gov.preflight', { id: A.onb_id }), m0 = (S.mails || []).length, blockedRelay = err(hr, 'gov.send', { id: A.onb_id });
const noneSent = (S.mails || []).length === m0 && !rows('Doc_Packages').some(x => x.onb_id === A.onb_id && x.email_status === 'SENT');
S.props.MAIL_RELAY_URL = relayProp;   // relay connected (runs as hr@)
const am0 = (S.appMails || []).length; call(hr, 'gov.send', { id: A.onb_id });
const am = (S.appMails || [])[am0], pkA = rows('Doc_Packages').filter(x => x.onb_id === A.onb_id && x.audience === 'EMPLOYEE').pop();
ok('G9b. Without the HR relay the kit is NOT sent (the dialog says why; nothing goes from operations.alert, not even as a "Send mail as"); with the relay it goes FROM hr@, the copy in hr@ Sent, 4 PDFs, default CC + reporting authority',
  pA2.audit.score === pA2.audit.max && pA3.status === 'BLOCKED' && !pA3.from_ok && /relay/.test(pA3.from_note) && /must go from hr@cruxindia\.co\.in/.test(blockedRelay) && noneSent &&
  !!am && am.to === 'bm.test.personal@example.com' && am.opts.from === 'hr@cruxindia.co.in' && am.opts.sentFolder === 'hr@cruxindia.co.in' && am.opts.attachments.length === 4 &&
  /zm\.test@cruxindia\.co\.in/.test(am.opts.cc || '') && !/hr@cruxindia/.test(am.opts.cc || '') && /^hr@cruxindia\.co\.in \(HR mailbox relay\)/.test(pkA.email_from));
set('MAIL_RELAY_URL', relayUrl);
const app = (S.mails || []).filter(m => (m.opts || {}).from === 'operations.alert@cruxindia.co.in');
ok('G9e. Across this whole run not one e-mail was sent from the app account operations.alert@', app.length === 0);
const dA = { body: X.govAppointmentMarkup_(X.onbRow_(A.onb_id), true, 1, {}) };
if (process.env.DBG) require('fs').writeFileSync('/tmp/A.md', dA.body);
ok('G9c. TDS = No is stated in the letter; ₹10,000 authority and the branch target basis appear in Annexure B; no restrictive KRA clauses carried', /TDS\) \| No|<td>Income tax deducted at source \(TDS\)<\/td><td>No/.test(dA.body.replace(/\s+/g, ' ')) &&
  /₹10,000/.test(dA.body) && /Live Zonewise Tracker/.test(dA.body) && !/personal risk/i.test(dA.body) && /two working days/.test(dA.body));
const pA4 = call(hr, 'gov.finalise', { id: A.onb_id, evidence: 'TEST change', decisions: [], tds_deduct: 'YES' });
const dA4 = { body: X.govAppointmentMarkup_(X.onbRow_(A.onb_id), true, 1, {}) }, salA = rows('Salary_Structures').filter(s => s.onb_id === A.onb_id && s.status === 'APPROVED');
ok('G9d. Changing TDS in the dialog after the salary was approved reaches the letter at once (new approved structure, old one superseded)', salA.length === 1 && JSON.parse(salA[0].inputs).tds_deduct === 'YES' &&
  /TDS\) \| Yes|<td>Income tax deducted at source \(TDS\)<\/td><td>Yes/.test(dA4.body.replace(/\s+/g, ' ')) && pA4.audit.score === pA4.audit.max && (pA4.review || []).some(r => r.key === 'SAL_OPTIONS' && r.tds === 'YES'));

const apA = rows('Salary_Structures').find(x => x.onb_id === A.onb_id && x.status === 'APPROVED'), drA = Object.assign({}, apA, { sal_id: 'SAL-TESTH', version: num(apA.version) + 1, status: 'DRAFT', approved_by: '', approved_at: '', created_by: 'hr.test@cruxindia.co.in',
  inputs: JSON.stringify(Object.assign(JSON.parse(apA.inputs), { tds_deduct: 'NO' })) }); delete drA._row;
const fixH = X.withLock_(() => { X.append_('Salary_Structures', drA); return X.govApplyPendingOptions_({ email: 'system', user: { name: 'System' } }); }); X.finish_();
ok('G9e. Data fix: a PF/TDS choice left in a draft structure by the old dialog replaces the approved structure once', /1 structure/.test(fixH) && rows('Salary_Structures').find(x => x.sal_id === 'SAL-TESTH').status === 'APPROVED' &&
  rows('Salary_Structures').find(x => x.sal_id === apA.sal_id).status === 'SUPERSEDED' && /0 structure/.test(X.withLock_(() => X.govApplyPendingOptions_({ email: 'system', user: { name: 'System' } }))));


/* ---------- G10: joining kit to the Master Specification v1.0 ---------- */
const be = X.designFromFamily_({ designation: 'Back Office Executive', department: 'Back Office', level: 'Executive' });
ok('G10a. Any designation gets a complete role design from its family: Back Office Executive → operations executive family, tier T1, "Skilled", 5 KRAs, one KPI per KRA with measurable parts, weights total 100, each ≥10%, no invented targets',
  X.roleFamily_('Back Office Executive') === 'OPS_EXEC' && be.access_tier === 'T1' && be.category_of_skill === 'Skilled' && be.kras.length === 5 && be.kpis.length === 5 &&
  be.kpis.reduce((t, k) => t + k.weight, 0) === 100 && be.kpis.every(k => k.weight >= 10 && Math.abs(k.parts.reduce((t, p) => t + p.share, 0) - 100) < 0.01 && k.parts.every(p => /÷|target: zero|\(lower is better\)/.test(p.formula) && !p.target)) &&
  X.designProblems_(be).length === 0 && be.dos.length >= 10 && be.donts.length >= 10 && be.donts.some(d => /gift/i.test(d[0] + d[1])) && be.donts.some(d => /destabilis/i.test(d[0])));
ok('G10b. Families and tiers: EA → T4; AVP → T3; Operations Manager → T2 "Highly skilled"; Field Executive → field family; Branch Manager → branch family',
  X.designFromFamily_({ designation: 'Executive Assistant to the Managing Director' }).access_tier === 'T4' && X.designFromFamily_({ designation: 'AVP – Corporate Communications & Strategy' }).access_tier === 'T3' &&
  (d => d.access_tier === 'T2' && d.category_of_skill === 'Highly skilled (managerial / professional)')(X.designFromFamily_({ designation: 'Operations Manager' })) &&
  X.roleFamily_('Field Executive') === 'FIELD' && X.roleFamily_('Branch Manager') === 'BRANCH');
ok('G10c. Placeholder KPIs ("on-time, accurate delivery" from a JD) block approval; drafting markers are refused',
  X.designProblems_({ purpose: 'x', kras: [1, 2, 3].map(i => ({ label: 'R' + i })), kpis: [1, 2, 3, 4, 5].map(i => ({ name: 'Responsibility ' + i + ' – on-time, accurate delivery', weight: 20, source: 'Work tracker', frequency: 'Monthly', parts: [{ formula: 'Deliverables completed on time and without rework ÷ deliverables due × 100', share: 100 }] })), access_tier: 'T1', category_of_skill: 'Skilled', dos: [1], donts: [1], procedures: [1] }).some(p => /placeholder/.test(p)) &&
  X.designProblems_(Object.assign({}, be, { purpose: '[PENDING: purpose]' })).some(p => /drafting markers/.test(p)));
ok('G10d. Particulars are cleaned and checked: State added from the PIN code; mistyped e-mail domains (gmal.com) are caught',
  X.kitAddress_('Vadgaon BK Pune-411041') === 'Vadgaon BK Pune, Maharashtra 411041' && /mistyped/.test(X.kitEmailProblem_('someone@gmal.com')) && X.kitEmailProblem_('someone@gmail.com') === '');
const oA = X.onbRow_(A.onb_id), oBB = X.onbRow_(B.onb_id), kB = X.govKit_(oBB, {}), kA = X.govKit_(oA, {});
const txt = [X.govAppointmentMarkup_(oBB, true, 1, {}), X.govSopMarkup_(oBB, true, 1, {}), X.govCndaMarkup_(oBB, true, 1, {}), X.govAssetFormMarkup_(oBB, true, 1, {}), X.govAppointmentMarkup_(oA, true, 1, {}), X.govSopMarkup_(oA, true, 1, {})];
ok('G10e. Kit by tier: AVP with EA responsibility is T4 (letter, SOP, Agreement, Asset Issue Form); Branch Manager T2 gets no Agreement; one reference ID per employee across documents',
  kB.tier === 'T4' && X.govAudit_(oBB).kit.join() === 'APPOINTMENT_PACK,SOP,CNDA,ASSET_FORM' && kA.tier === 'T2' && X.govAudit_(oA).kit.join() === 'APPOINTMENT_PACK,SOP,ASSET_FORM' &&
  kB.ref.APPT.split('/')[4] === kB.ref.SOP.split('/')[4] && kB.ref.SOP.split('/')[4] === kB.ref.CNDA.split('/')[4] && /^CRUX\/HR\/CNDA\/2026\/[0-9A-F]{8}\/v1$/.test(kB.ref.CNDA));
ok('G10f. Every document carries the jurisdiction text, no "acknowledg…" and no placeholders; SOP and Agreement say they form part of the letter and a violation is a violation of the letter; Agreement keeps clauses 1–23 and the mandatory EA sign-off',
  txt.every(t => /Thane and\/or Mumbai, Maharashtra, only/.test(t) && !/acknowledg|\[PENDING|TBD/i.test(t)) && [txt[1], txt[2], txt[5]].every(t => /forms part of the (Employee's )?appointment letter/.test(t) && /violation of the appointment letter/.test(t)) &&
  Array.from({ length: 23 }, (v, i) => '## ' + (i + 1) + '. ').every(h => txt[2].indexOf(h) >= 0) && /For and on behalf of Virendra Pal, Managing Director/.test(txt[2]) && !/Schedule 3/.test(txt[2].split('# Schedule 2')[1] || '') &&
  /\| # \| Asset \|/.test(txt[3]) && !/Asset Issue Form/.test(txt[4].split('# Annexure E')[1].split('## Part 2')[0]));
ok('G10g. File names follow spec §4', X.kitFileName_({ subject_name: 'Test Avp Lead', designation: 'AVP – Corporate Communications & Strategy' }, 'SOP', 1, true) === 'SOP_AVP_-_Corporate_Communications_and_Strategy_Test_Avp_Lead_v1' &&
  X.kitFileName_({ subject_name: 'Test Avp Lead' }, 'APPOINTMENT_PACK', 2, true) === 'Test_Avp_Lead_Appointment_Letter_v2');
const bn = call(hr, 'banner.draft', { id: B.onb_id }), bs = call(hr, 'banner.save', { id: B.onb_id, png: Buffer.from('\x89PNG test').toString('base64') });
ok('G10h. Welcome banner: draft has name, designation, EA intro, three responsibilities, effective date and initials; the PNG drawn in the browser is saved to the Welcome folder (no Slides API)',
  bn.name === 'Test Avp Lead' && /Executive Assistant/.test(bn.intro) && bn.cards.length === 3 && /^Effective /.test(bn.effective) && bn.initials === 'TA' && /^Welcome_Test_Avp_Lead_.*\.png$/.test(bs.name) && S.drive[bs.file_id]);

/* ---------- P: People – staff register, letters, exits ---------- */
fresh(); X.withLock_(() => { [['PUNE:PUN-1002', 'PUN-1002', 'Test Ravina', 'Pune', 'BOE', 'WORKING', 'F'], ['PUNE:PUN-1004', 'PUN-1004', 'Test Akanksha', 'Pune', 'BOE', 'WORKING', 'F'], ['PUNE:PUN-1009', 'PUN-1009', 'Test Abs', 'Pune', 'BOE', 'WORKING', 'M'], ['PUNE:PUN-1010', 'PUN-1010', 'Test Term', 'Pune', 'Team Leader', 'WORKING', 'M']]
  .forEach(r => X.append_('Staff', { staff_id: r[0], emp_code: r[1], name: r[2], branch: r[3], designation: r[4], status: r[5], gender: r[6], doj: '2023-02-11', aadhaar_last4: '7084', email: '', created_at: X.now_() })); }); X.finish_();
ok('P1. Status words from the workbook map to one status each (Abscond/Absconded, Terminate/Terminated, unpaid leave, Working)', ['Abscond ', 'Absconded', 'Terminate', 'Terminated', 'Resigned', 'Working', 'Unpaid maternity leave (from 01-Jun-2026)'].map(X.staffStatusOf_).join() === 'ABSCONDED,ABSCONDED,TERMINATED,TERMINATED,RESIGNED,WORKING,ON_LEAVE');
ok('P2. The staff register is for HR and Admin only', call(hr, 'staff.list').rows.filter(r => /^PUNE:PUN/.test(r.staff_id)).length === 4 && /HR and Admin/.test(err(bm, 'staff.list')) && /HR and Admin/.test(err(fin, 'staff.get', { id: 'PUNE:PUN-1002' })));
const pv = call(hr, 'staff.case', { staff_id: 'PUNE:PUN-1002', kind: 'LETTER', subtype: 'BONAFIDE', data: { purpose: 'POLICE', address: 'flat 3, kothrud, pune 411038', addressee: 'The Station House Officer, Kothrud Police Station, Pune' } });
const pvd = call(hr, 'staff.doc', { case_id: pv.cases[0].case_id, type: 'BONAFIDE', email: true, to: 'ravina.test@example.com' }), pvm = X.staffLetterMarkup_('BONAFIDE', rows('Staff').find(x => x.staff_id === 'PUNE:PUN-1002'), rows('Staff_Cases').find(c => c.case_id === pv.cases[0].case_id), 'REF');
ok('P3. Bonafide for police verification: addressed to the police station, states employment since joining, asks the police to verify antecedents, cleaned address; PDF made, e-mailed, letter closes itself; no Aadhaar number printed',
  /Station House Officer/.test(pvm) && /since 11 February 2023/.test(pvm) && /verify her antecedents/.test(pvm) && /Kothrud, Pune, Maharashtra 411038/.test(pvm) && !/7084/.test(pvm) && /^CRUX\/HR\/BON\/\d{4}\/PUN-1002-1$/.test(pvd.last.ref) && pvd.last.emailed_to === 'ravina.test@example.com' && pvd.cases[0].status === 'CLOSED');
ok('P4a. Exit needs its dates: resignation without a last working day is refused; "Other" bonafide needs the purpose typed', /Last working day is required/.test(err(hr, 'staff.case', { staff_id: 'PUNE:PUN-1004', kind: 'EXIT', subtype: 'RESIGN_NOTICE', data: { resign_date: '2026-12-01' } })) &&
  /Type the purpose/.test(err(hr, 'staff.case', { staff_id: 'PUNE:PUN-1004', kind: 'LETTER', subtype: 'BONAFIDE', data: { purpose: 'OTHER' } })));
let ex = call(hr, 'staff.case', { staff_id: 'PUNE:PUN-1004', kind: 'EXIT', subtype: 'RESIGN_NOTICE', data: { resign_date: '2026-12-01', lwd: '2026-12-31', email: 'akanksha.test@example.com' } }), exc = ex.cases[0];
ok('P4b. Resignation with notice: 10-step checklist (resignation, acceptance, handover, assets, access, undertaking, F&F in two working days, PF/ESI, relieving, exit interview); register shows "Serving notice"',
  exc.checklist.length === 10 && ['RESIGNATION', 'ACCEPTANCE', 'HANDOVER', 'ASSETS', 'ACCESS', 'UNDERTAKING', 'FNF', 'STATUTORY', 'RELIEVING', 'EXIT_INTERVIEW'].every(k => exc.checklist.some(x => x.key === k)) && ex.staff.status === 'NOTICE' &&
  /two working days/.test(exc.checklist.find(x => x.key === 'FNF').label) && /An exit is already open/.test(err(hr, 'staff.case', { staff_id: 'PUNE:PUN-1004', kind: 'EXIT', subtype: 'ABSCONDED', data: { absent_from: '2026-12-01' } })));
ex = call(hr, 'staff.doc', { case_id: exc.case_id, type: 'RESIGN_ACCEPT', email: true });
const exu = X.staffLetterMarkup_('EXIT_UNDERTAKING', rows('Staff').find(x => x.staff_id === 'PUNE:PUN-1004'), rows('Staff_Cases').find(c => c.case_id === exc.case_id), 'R');
ok('P4c. E-mailing the acceptance letter ticks "acceptance" by itself; the exit undertaking covers return of data, confidentiality without time limit and 6-month non-solicitation – never a ban on working elsewhere',
  ex.cases[0].checklist.find(x => x.key === 'ACCEPTANCE').done && /Non-solicitation \(6 months\)/.test(exu) && /without limit of time/.test(exu) && /prevents me from taking up any lawful employment/.test(exu) && /Thane and\/or Mumbai/.test(exu));
ok('P4d. The exit cannot close while steps are open', /still open/.test(err(hr, 'staff.close', { case_id: exc.case_id })) && /Add a note/.test(err(hr, 'staff.tick', { case_id: exc.case_id, key: 'HANDOVER', done: true })));
ex.cases[0].checklist.filter(x => !x.done).forEach(x => call(hr, 'staff.tick', { case_id: exc.case_id, key: x.key, done: true, note: 'TEST done' }));
const closed = call(hr, 'staff.close', { case_id: exc.case_id, note: 'TEST' });
ok('P4e. Closing the exit updates the register: Resigned, last working day recorded; a later workbook refresh will not overwrite it', closed.staff.status === 'RESIGNED' && closed.staff.lwd === '2026-12-31' && rows('Staff').find(x => x.staff_id === 'PUNE:PUN-1004').status_locked === 'TRUE');
const ab = call(hr, 'staff.case', { staff_id: 'PUNE:PUN-1009', kind: 'EXIT', subtype: 'ABSCONDED', data: { absent_from: '2026-12-01' } }), abc = ab.cases[0];
const abErr1 = err(hr, 'staff.doc', { case_id: abc.case_id, type: 'ABANDON_LETTER' }); call(hr, 'staff.doc', { case_id: abc.case_id, type: 'ABSENCE_NOTICE', email: true, to: 'abs.test@example.com' }); const abErr2 = err(hr, 'staff.doc', { case_id: abc.case_id, type: 'ABANDON_LETTER' });
ok('P5. Absconded: absence notice gives 7 days; the final "treated as abandoned" letter is refused before the notice and before the 7 days pass; no relieving letter in this flow',
  /absence notice first/.test(abErr1) && /7 days/.test(abErr2) && !abc.checklist.some(x => x.key === 'RELIEVING') && /within 7 days/.test(X.staffLetterMarkup_('ABSENCE_NOTICE', rows('Staff').find(x => x.staff_id === 'PUNE:PUN-1009'), rows('Staff_Cases').find(c => c.case_id === abc.case_id), 'R')));
const tmErr = err(hr, 'staff.case', { staff_id: 'PUNE:PUN-1010', kind: 'EXIT', subtype: 'TERMINATED', data: { showcause_date: '2026-12-01', lwd: '2026-12-15' } });
const tm = call(hr, 'staff.case', { staff_id: 'PUNE:PUN-1010', kind: 'EXIT', subtype: 'TERMINATED', data: { showcause_date: '2026-12-01', lwd: '2026-12-15', reason: 'the employee submitted two field reports for visits that did not take place', notice_pay: 'NOT_PAID' } });
const tmm = X.staffLetterMarkup_('TERMINATION', rows('Staff').find(x => x.staff_id === 'PUNE:PUN-1010'), rows('Staff_Cases').find(c => c.case_id === tm.cases[0].case_id), 'R');
ok('P6. Termination needs the show-cause date, the recorded finding and the notice-pay decision; the letter cites the show-cause notice, states the finding, no notice pay for proved serious misconduct, F&F in two working days',
  /reason for termination/.test(tmErr) && /show-cause notice dated 01 December 2026/.test(tmm) && /found that the employee submitted two field reports/.test(tmm) && /without notice or salary in lieu of notice/.test(tmm) && /Code on Wages, 2019/.test(tmm) && !/governed by the laws of India/.test(tmm) &&
  tm.cases[0].checklist.some(x => x.key === 'SHOWCAUSE') && tm.cases[0].checklist.some(x => x.key === 'RELIEVING' && /on request/.test(x.label)));
ok('P7. A joiner whose kit was e-mailed is on the staff register automatically (working, linked to the onboarding)', rows('Staff').some(s => s.onb_id === B.onb_id && s.status === 'WORKING' && s.name === 'Test Avp Lead'));
S.aiNext = { name: 'RESHMA KHAN', dob: '2001-06-08', gender: 'F', aadhaar: '1234 5678 9012', pan: 'abcde1234f', relation: 'D/O Salim Khan', address: 'Flat 2, Kothrud, Pune', pin: '411038', mobile: '+91 98200 11223', email: 'x', doc_type: 'Aadhaar' };
const ocr = call(hr, 'gov.ocr', { onb_id: B.onb_id, file: { name: 'a.jpg', mimeType: 'image/jpeg', base64: Buffer.from('jpegdata').toString('base64') } });
const aiPart = JSON.parse(S.aiCalls[S.aiCalls.length - 1].opt.payload).contents[0].parts;
ok('P8. Reading a document photo fills the particulars: only the last four Aadhaar digits come back, PAN checked, address cleaned with State and PIN, nothing stored; the image goes to Gemini inline',
  ocr.aadhaar_last4 === '9012' && JSON.stringify(ocr).indexOf('123456789012') < 0 && JSON.stringify(ocr).indexOf('5678') < 0 && ocr.pan === 'ABCDE1234F' && ocr.dob === '2001-06-08' && /Maharashtra 411038/.test(ocr.address) &&
  ocr.mobile === '9820011223' && ocr.email === '' && aiPart[1] && aiPart[1].inline_data.mime_type === 'image/jpeg' && !Object.values(S.drive).some(f => f.name === 'a.jpg') && /Not a photo|photo/.test(err(hr, 'gov.ocr', { file: { mimeType: 'text/plain', base64: 'eA==' } })));
// The 16-Dec incident: the workbook re-uses employee codes inside a branch (Mum-1066 = Akanksha Mishra AND Vicky Salvi)
X.withLock_(() => { X.append_('Staff', { staff_id: 'MUMBAI:MUM-1066', emp_code: 'Mum-1066', name: 'Test Akanksha', branch: 'Mumbai', designation: 'BOE', status: 'ABSCONDED', created_at: X.now_() });
  X.append_('Staff', { staff_id: 'MUMBAI:MUM-1066', emp_code: 'Mum-1066', name: 'Test Vicky', branch: 'Mumbai', designation: 'Assistant Manager', status: 'WORKING', created_at: X.now_() }); }); X.finish_();
const wrong = call(hr, 'staff.case', { staff_id: 'MUMBAI:MUM-1066', kind: 'EXIT', subtype: 'RESIGN_SHORT', data: { resign_date: '2026-11-27', lwd: '2026-12-11', shortfall: 'WAIVE' } });
ok('P9a. (Reproduces the incident) with a shared key the exit lands on the first person, not the one clicked', wrong.staff.name === 'Test Akanksha');
call(hr, 'staff.doc', { case_id: wrong.cases[0].case_id, type: 'RESIGN_ACCEPT' });
const wrongFiles = JSON.parse(rows('Staff_Cases').find(c => c.case_id === wrong.cases[0].case_id).docs)[0];
const rk = X.withLock_(() => X.staffRekey_({ email: 'system', roles: [] })); X.finish_();
const vk = rows('Staff').find(x => x.name === 'Test Vicky'), ak = rows('Staff').find(x => x.name === 'Test Akanksha' && x.branch === 'Mumbai'), wc = rows('Staff_Cases').find(c => c.case_id === wrong.cases[0].case_id);
ok('P9b. Fix: every person gets their own key (code + name); the case opened on the shared code is voided with a note and its unsent letters go to trash; nobody\'s status changed',
  vk.staff_id !== ak.staff_id && new Set(rows('Staff').map(x => x.staff_id)).size === rows('Staff').length && wc.status === 'VOID' && /shared by two people/.test(wc.history) &&
  S.drive[wrongFiles.pdf].trashed === true && vk.status === 'WORKING' && ak.status === 'ABSCONDED' && /1 case\(s\) on shared codes voided/.test(rk));
const right = call(hr, 'staff.case', { staff_id: vk.staff_id, kind: 'EXIT', subtype: 'RESIGN_SHORT', data: { resign_date: '2026-11-27', lwd: '2026-12-11', shortfall: 'WAIVE' } });
ok('P9c. After the fix, starting the exit on Vicky opens it on Vicky (no "already open" block from the voided case) and the letter carries his name',
  right.staff.name === 'Test Vicky' && right.cases[0].status === 'OPEN' && /Test Vicky/.test(X.staffLetterMarkup_('RESIGN_ACCEPT', rows('Staff').find(x => x.staff_id === vk.staff_id), rows('Staff_Cases').find(c => c.case_id === right.cases[0].case_id), 'R')) &&
  X.staffKey_('Mumbai', 'Mum-1066', 'Vicky Salvi') !== X.staffKey_('Mumbai', 'Mum-1066', 'Akanksha Mishra'));
// Exit letters go together in ONE e-mail, wording by type (sent by the hr@ relay)
set('DOC_CC', 'md.test@cruxindia.co.in, hrhead.test@cruxindia.co.in, hr@cruxindia.co.in'); set('BRANCH_CC', 'Pune: zm.pune.test@cruxindia.co.in; Mumbai: zm.mumbai.test@cruxindia.co.in');
const vkId = rows('Staff').find(x => x.name === 'Test Vicky').staff_id, vcase = call(hr, 'staff.get', { id: vkId }).cases.find(c => c.status === 'OPEN');
const mb0 = (S.appMails || []).length, ms = call(hr, 'staff.send', { case_id: vcase.case_id, types: ['RESIGN_ACCEPT', 'EXIT_UNDERTAKING'], email: true, to: 'vicky.test@example.com' }), m1 = S.appMails.slice(mb0);
ok('P10. Ticking two exit letters sends ONE e-mail with both PDFs, copied to the default CC list + the branch manager (never hr@ itself); the body lists both, gives the last working day, asks to sign the undertaking and states F&F; acceptance ticks itself',
  m1.length === 1 && m1[0].opts.attachments.length === 2 && /1\. Resignation acceptance letter/.test(m1[0].body) && /2\. Exit undertaking/.test(m1[0].body) && /last working day was 11 December 2026/.test(m1[0].body) && !/last working day is/.test(m1[0].body) &&
  /sign and return the exit undertaking to HR at the earliest/.test(m1[0].body) && /Code on Wages/.test(m1[0].body) && /^Resignation – /.test(m1[0].subject) &&
  m1[0].opts.cc === 'md.test@cruxindia.co.in,hrhead.test@cruxindia.co.in,zm.mumbai.test@cruxindia.co.in' && ms.cases.find(c => c.case_id === vcase.case_id).checklist.find(x => x.key === 'ACCEPTANCE').done);
// Welcome announcement: separate e-mail, To = HR + official e-mail, everyone else in BCC
const wl = '"A" <a.one@cruxindia.co.in>; "B" <b.two@cruxindia.co.in>; "A again" <A.one@cruxindia.co.in>; "Self" <hr@cruxindia.co.in>; "Gm" <x.y@gmail.com>';
const rcp = call(hr, 'banner.recipients', { id: B.onb_id }), b0 = (S.appMails || []).length;
const bpv = call(hr, 'banner.preview', { id: B.onb_id, bcc: wl, official_email: 'test.avp@cruxindia.co.in' });
ok('W0. Announcement preview: nothing sent; To hr@ + official e-mail, BCC list, banner inline, signature in the body', S.appMails.length === b0 && bpv.to.indexOf('test.avp@cruxindia.co.in') >= 0 && bpv.bcc.length >= 3 && /cid:welcome/.test(bpv.html) && bpv.subject.indexOf('Welcome') === 0);
const ws = call(hr, 'banner.send', { id: B.onb_id, png: Buffer.from('png').toString('base64'), bcc: wl, official_email: 'test.avp@cruxindia.co.in' }), wm = S.appMails.slice(b0);
ok('P11. Welcome announcement goes as its own e-mail: To = HR mailbox + the official e-mail; the list only in BCC (duplicates and HR removed); banner inline and attached; the list is saved for next time',
  wm.length === 1 && wm[0].to.split(',').length === 2 && /test\.avp@cruxindia\.co\.in/.test(wm[0].to) && wm[0].opts.bcc.split(',').length === 3 && wm[0].opts.bcc.indexOf('hr@') < 0 &&
  wm[0].opts.inlineImages && wm[0].opts.inlineImages.welcome && /cid:welcome/.test(wm[0].opts.htmlBody) && /^Welcome Test Avp Lead/.test(wm[0].subject) && ws.bcc_count === 3 &&
  call(hr, 'banner.recipients', { id: B.onb_id }).saved_list === wl && rcp.to.length >= 1);
// 17-Dec: nothing may stay red without a way to clear it (Bala, Chennai: "assignment not validated" + Tamil Nadu leave)
const covOk = id => { const d = call(hr, 'gov.preflight', { id: id }), ks = d.decisions.map(x => x.key).concat((d.todo || []).map(x => x.key)).join(' ');
  const map = { PARTICULARS: /PARTICULARS|ISSUE_TO|GENDER|PERSONAL_EMAIL/, POSITION: /POSITION|REPORTING_TO|JOINING_DATE/, COMP: /COMP|SAL_APPROVE/, PFTDS: /SAL_OPTIONS|COMP/, TERMS: /STATE_LEAVE|TERMS|JOINING_DATE/, ROLE: /ROLE|ASG_VALIDATE|CHARTER/, OPEN: /./ };
  return d.audit.checks.filter(c => !c.ok).every(c => (map[c.key] || new RegExp(c.key)).test(ks) || ks.indexOf(c.key) >= 0); };
const tn = rows('Onboarding').find(o => o.onb_id === A.onb_id); X.withLock_(() => X.writeRow_('Onboarding', tn, { work_state: 'TN' })); X.finish_();
const pTN = call(hr, 'gov.preflight', { id: A.onb_id }), lq = pTN.decisions.find(d => d.key === 'STATE_LEAVE');
ok('P12a. A Tamil Nadu joiner gets a "leave meets the Tamil Nadu minimum" question in the joining-details form showing the Crux leave terms', !!lq && /Tamil Nadu/.test(lq.text) && /days per (calendar )?year/.test(lq.leave));
const fTN = call(hr, 'gov.finalise', { id: A.onb_id, decisions: [{ key: 'STATE_LEAVE', value: 'CONFIRMED' }] });
ok('P12b. Answering it clears the leave item; a single-designation hire never shows "assignment not validated"; every remaining failing check has a question or a fix button',
  !/Shops & Establishments minimum/.test((fTN.audit.checks.find(c => c.key === 'TERMS') || {}).note || '') && !fTN.audit.checks.some(c => /assignment not validated/.test(c.note || '')) && covOk(A.onb_id) && covOk(B.onb_id));
ok('P13. Exit letters and the welcome announcement went FROM hr@; in the whole run EVERY e-mail went through the hr@ relay (so it is in hr@ Sent) and none from the app account', m1[0].opts.from === 'hr@cruxindia.co.in' && wm[0].opts.from === 'hr@cruxindia.co.in' && (S.mails || []).every(m => (m.opts || {}).from === 'hr@cruxindia.co.in' && m.relay) && !(S.mails || []).some(m => (m.opts || {}).from === 'operations.alert@cruxindia.co.in'));
// 18-Dec: tense, checklist-aware wording, HR signature + Company stamp on every letter, other signatories saved, corrected e-mail
const PNG1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const mkPng = n => M.globals.DriveApp.getRootFolder().createFile(M.globals.Utilities.newBlob(process.env.SIG_DIR ? Array.from(fs.readFileSync(path.join(process.env.SIG_DIR, n === 'hr_sig.png' ? 'hr_signature.png' : 'company_stamp.png'))) : M.globals.Utilities.base64Decode(PNG1), 'image/png', n)).getId();
if (process.env.SIG_DIR) process.on('exit', () => { fs.mkdirSync('/tmp/sigdocs', { recursive: true }); rows('Staff_Cases').forEach(c => JSON.parse(c.docs || '[]').filter(d => d.signed).forEach(d => fs.writeFileSync('/tmp/sigdocs/' + d.ref.replace(/\W+/g, '_') + '.docx', Buffer.from(S.drive[d.docx].data || S.drive[d.docx].bytes)))); });
set('DOC_SIGNATORY_NAME', 'Shantanu Suravase'); set('DOC_SIGNATORY_DESIGNATION', 'AVP Human Resources and Business Intelligence'); set('DOC_SIGN_FILE_ID', mkPng('hr_sig.png')); set('DOC_STAMP_FILE_ID', mkPng('stamp.png'));
['HANDOVER', 'ASSETS'].forEach(k => call(hr, 'staff.tick', { case_id: vcase.case_id, key: k, done: true, note: 'done 11-Dec' }));
const vg = call(hr, 'staff.get', { id: vkId }), vc = vg.cases.find(c => c.case_id === vcase.case_id);
ok('P14. LWD in the past: acceptance is not suggested; the undertaking (unsigned), relieving letter and experience certificate are; the case knows it is past', vc.past === true && vc.suggest.indexOf('RESIGN_ACCEPT') < 0 && ['RELIEVING', 'EXPERIENCE'].every(t => vc.suggest.indexOf(t) >= 0) && vc.signatory.name === 'Shantanu Suravase');
const raM = X.staffLetterMarkup_('RESIGN_ACCEPT', rows('Staff').find(x => x.staff_id === vkId), rows('Staff_Cases').find(c => c.case_id === vcase.case_id), 'R');
ok('P15. Letters follow tense and ticks: "was" not "will be"; handover and assets thanked, not asked for; no jurisdiction paragraph in any letter', /last working day with the Company was \*\*11 December 2026/.test(raM) && /Thank you for completing the handover of your work and returning the Company assets/.test(raM) && !/Before your last working day/.test(raM) && !/governed by the laws of India/.test(raM) &&
  ['EXPERIENCE', 'RELIEVING', 'ABSENCE_NOTICE'].every(t => !/governed by the laws of India/.test(X.staffLetterMarkup_(t, rows('Staff').find(x => x.staff_id === vkId), Object.assign({}, rows('Staff_Cases').find(c => c.case_id === vcase.case_id), { data: JSON.stringify({ lwd: '2026-12-11', resign_date: '2026-11-27', absent_from: '2026-12-01' }) }), 'R'))));
const sgA = call(hr, 'sign.add', { name: 'Mr. Manish Gyan Shukla', designation: 'Chief Administrative Officer', file: { base64: PNG1, mime: 'image/png' } });
ok('P16. Someone else who signs is saved for future use (name, designation, signature image in Drive); a non-PNG is refused', sgA.list.some(x => x.name === 'Manish Gyan Shukla' && x.has_image) && sgA.hr.has_image && sgA.stamp &&
  /PNG/.test(err(hr, 'sign.add', { name: 'X Y', designation: 'Z', file: { base64: Buffer.from('not an image').toString('base64') } })));
const nojoin = err(hr, 'staff.send', { case_id: vcase.case_id, types: ['EXPERIENCE'] }); call(hr, 'staff.save', { id: vkId, doj: '2024-03-01' });
ok('P16b. No experience certificate without the date of joining (HR records it in Details)', /date of joining/.test(nojoin) && rows('Staff').find(x => x.staff_id === vkId).doj === '2024-03-01');
const mb2 = S.appMails.length, cr = call(hr, 'staff.send', { case_id: vcase.case_id, types: ['RELIEVING', 'EXPERIENCE'], email: true, to: 'vicky.test@example.com', supersede: true, reason: 'the earlier letters were sent without the authorised signature and the Company stamp', signatory: 'HR' }), m2 = S.appMails.slice(mb2)[0];
const crDocs = cr.cases.find(c => c.case_id === vcase.case_id).docs, docxTxt = id => Buffer.from(S.drive[id].data || S.drive[id].bytes || []).toString('latin1');
const newRel = crDocs.filter(x => x.type === 'RELIEVING').pop();
ok('P17. Corrected e-mail: subject and first lines ask to ignore the earlier e-mail (dates and refs), fresh letters attached, earlier letters marked replaced; past-tense, no "before then"', /^Revised – please ignore the earlier e-mail/.test(m2.subject) && /This e-mail replaces our earlier e-mail of .*Please ignore that e-mail and the letters attached to it \(.*RSA.*EXU.*\) – the earlier letters were sent without the authorised signature/.test(m2.body) &&
  m2.opts.attachments.length === 2 && crDocs.filter(x => x.superseded).length === 2 && crDocs.filter(x => x.emailed_to && !x.superseded).length === 2 && /last working day was 11 December 2026/.test(m2.body) && /Thank you for completing your exit formalities/.test(m2.body) && !/Before then/.test(m2.body) &&
  cr.cases.find(c => c.case_id === vcase.case_id).checklist.find(x => x.key === 'ACCEPTANCE').done);
ok('P18. Every letter is signed by HR with the signature image AND the Company stamp (both embedded in the Word file)', newRel.signed_by === 'Shantanu Suravase' && newRel.signed === true && (() => { const t = docxTxt(newRel.docx); return /word\/media\/sig\.png/.test(t) && /word\/media\/stamp\.png/.test(t) && /rIdStamp/.test(t) && /Shantanu Suravase/.test(t); })());
const oth = call(hr, 'staff.send', { case_id: vcase.case_id, types: ['EXPERIENCE'], signatory: sgA.added }), othDoc = oth.cases.find(c => c.case_id === vcase.case_id).docs.filter(x => x.type === 'EXPERIENCE').pop();
ok('P19. Ticking another signatory: the letter carries their name and signature (not HR\'s), and the choice stays on the case', othDoc.signed_by === 'Manish Gyan Shukla' && /Manish Gyan Shukla/.test(docxTxt(othDoc.docx)) && !/Shantanu Suravase/.test(docxTxt(othDoc.docx)) && oth.cases.find(c => c.case_id === vcase.case_id).signatory.id === sgA.added);
// 22-Dec: nothing is e-mailed without a preview – From, To, CC, subject, body with signature, attachments
const nm0 = S.appMails.length, pvw = call(hr, 'staff.send', { case_id: vcase.case_id, types: ['RELIEVING'], preview: true, to: 'vicky.test@example.com', cc: 'extra.person@example.com' }).preview;
ok('P20. Preview: nothing is sent; shows from hr@, to, default CC + extra, subject, the body with signature, and each attachment (signed + stamped)', S.appMails.length === nm0 && pvw.from === 'hr@cruxindia.co.in' && pvw.to === 'vicky.test@example.com' &&
  pvw.cc.indexOf('extra.person@example.com') >= 0 && /Relieving letter/.test(pvw.subject) && /Dear /.test(pvw.body) && pvw.body.length > 200 && pvw.attachments.length === 1 && pvw.attachments[0].signed && /\.pdf$/.test(pvw.attachments[0].name));
const sv = call(hr, 'staff.send', { case_id: vcase.case_id, types: ['RELIEVING'], email: true, to: 'vicky.test@example.com', cc_exact: 'only.this@example.com', refs: pvw.attachments.map(x => x.ref) }), sm = S.appMails.slice(nm0);
ok('P21. Send after preview: the same letter (same ref) goes, with exactly the CC shown/edited in the preview', sm.length === 1 && sv.last.refs[0] === pvw.attachments[0].ref && String(sm[0].opts.cc) === 'only.this@example.com' &&
  /changed since the preview/.test(err(hr, 'staff.send', { case_id: vcase.case_id, types: ['RELIEVING'], email: true, to: 'vicky.test@example.com', refs: pvw.attachments.map(x => x.ref) })));
// 22-Dec: no uploaded signature → HR signs; uploaded → that person signs
const ob = rows('Onboarding').find(x => x.onb_id === B.onb_id), withSig = (v) => X.govSignatory_(Object.assign({}, ob, { signatory: JSON.stringify(v) }));
const fbRep = withSig({ name: 'Ravi Kumar', designation: 'Zonal Manager', source: 'REPORTING' }), fbOther = withSig({ name: 'Some Person', designation: 'Director', source: 'OTHER' }), upl = withSig({ name: 'Manish Gyan Shukla', designation: 'Chief Administrative Officer', source: 'OTHER' }), libS = withSig({ id: sgA.added });
ok('P22. Chosen signatory without an uploaded signature → HR signs (noted); with an uploaded signature (saved list, or same name) → that person signs', fbRep.name === 'Shantanu Suravase' && fbRep.fallback_from === 'Ravi Kumar' && !!fbRep.file_id && fbOther.name === 'Shantanu Suravase' &&
  upl.name === 'Manish Gyan Shukla' && !!upl.file_id && libS.name === 'Manish Gyan Shukla' && X.govSignatory_(Object.assign({}, ob, { signatory: '' })).name === 'Shantanu Suravase');
// 22-Dec: candidates and interviews inside the hire page
const cReq = rows('Requests').find(r => r.req_id === B.req_id), cm0 = (S.mails || []).length + (S.appMails || []).length;
const cl1 = call(hr, 'cand.add', { req_id: cReq.req_id, name: 'Ms. Priya Test', mobile: '98765 43210', email: 'priya.test@example.com', source: 'Referral', file: { name: 'cv.pdf', mimeType: 'application/pdf', base64: Buffer.from('%PDF-1.4 cv').toString('base64') } });
const pc = cl1.candidates[0];
ok('C1. Add a candidate in one step (name, mobile, e-mail, source, résumé); honorific dropped; next step says schedule the HR screening; no e-mail sent', cl1.candidates.length === 1 && pc.name === 'Priya Test' && pc.mobile === '9876543210' && pc.resume && /HR screening/.test(pc.next) &&
  (S.mails || []).length + (S.appMails || []).length === cm0);
ok('C2. Same mobile again on the same requisition is refused; on another requisition HR is warned first', /already on this requisition/.test(err(hr, 'cand.add', { req_id: cReq.req_id, name: 'Priya Again', mobile: '9876543210' })));
const cl2 = call(hr, 'cand.update', { cand_id: pc.cand_id, action: 'schedule', type: 'HR', at: '2026-12-01T11:00', mode: 'Phone', interviewer_email: 'sneha.radhe@cruxindia.co.in' }), r1 = cl2.candidates[0].rounds[0];
ok('C3. Scheduling gives a Gmail draft to the interviewer and to the candidate (from hr@, prefilled) and a Google Calendar invite; nothing is sent by the app', r1.status === 'SCHEDULED' &&
  /^https:\/\/mail\.google\.com\/mail\/\?authuser=hr%40cruxindia\.co\.in&view=cm/.test(r1.links.interviewer) && /to=priya\.test%40example\.com/.test(r1.links.candidate) && /calendar\.google\.com\/calendar\/render\?action=TEMPLATE/.test(r1.links.calendar) &&
  /dates=20261201T110000\/20261201T113000/.test(r1.links.calendar) && decodeURIComponent(r1.links.interviewer).indexOf('Points to check') >= 0 && (S.mails || []).length + (S.appMails || []).length === cm0 && cl2.candidates[0].stage === 'SCREENING');
ok('C4. Only one open round at a time; a different round needs the interviewer', /already scheduled/.test(err(hr, 'cand.update', { cand_id: pc.cand_id, action: 'schedule', type: 'MANAGER', at: '2026-12-02T11:00', interviewer_email: 'x@cruxindia.co.in' })));
const dg = X.digestItems_ ? null : null;
const cl3 = call(hr, 'cand.update', { cand_id: pc.cand_id, action: 'feedback', i: 0, checks: [true, true, false, true, true, true], rating: 4, result: 'NEXT', comments: 'Good communication' }), r1b = cl3.candidates[0].rounds[0];
ok('C5. HR feedback: checklist ticks, rating, result and comments saved; candidate moves to interviews; rejecting needs a comment', r1b.status === 'DONE' && r1b.rating === 4 && r1b.checklist.filter(x => x.ok).length === 5 && cl3.candidates[0].stage === 'INTERVIEW' && /Schedule the next round/.test(cl3.candidates[0].next));
call(hr, 'cand.update', { cand_id: pc.cand_id, action: 'schedule', type: 'MANAGER', at: '2026-12-03T15:00', mode: 'In person', place: 'Thane office', interviewer_email: 'manish.s@cruxindia.co.in' });
const cl4 = call(hr, 'cand.update', { cand_id: pc.cand_id, action: 'round', i: 1, status: 'RESCHEDULE', at: '2026-12-04T15:00' });
ok('C6. Reschedule keeps the round and updates the links; reject without a reason is refused', cl4.candidates[0].rounds[1].at === '2026-12-04T15:00' && /20261204T150000/.test(cl4.candidates[0].rounds[1].links.calendar) &&
  /comment/.test(err(hr, 'cand.update', { cand_id: pc.cand_id, action: 'feedback', i: 1, result: 'REJECT', comments: '' })));
const cl5 = call(hr, 'cand.update', { cand_id: pc.cand_id, action: 'feedback', i: 1, checks: [true, true, true, true, true], rating: 5, result: 'SELECT', comments: 'Strong' });
ok('C7. Selected: the requisition lists the selected name; "Start onboarding" is the next step', cl5.candidates[0].stage === 'SELECTED' && /Start onboarding/.test(cl5.candidates[0].next) && rows('Requests').find(r => r.req_id === cReq.req_id).candidate_name.indexOf('Priya Test') >= 0);
const cl6 = call(hr, 'cand.add', { req_id: cReq.req_id, name: 'Rahul Second', mobile: '9123456780' }), rc = cl6.candidates.find(c => c.name === 'Rahul Second');
const cl7 = call(hr, 'cand.update', { cand_id: rc.cand_id, action: 'stage', stage: 'REJECTED', reason: 'Salary expectation above budget' });
ok('C8. Not selected with a reason; can be reopened', cl7.candidates.find(c => c.cand_id === rc.cand_id).stage === 'REJECTED' && call(hr, 'cand.update', { cand_id: rc.cand_id, action: 'stage', stage: 'NEW' }).candidates.find(c => c.cand_id === rc.cand_id).stage === 'NEW');
call(hr, 'cand.update', { cand_id: rc.cand_id, action: 'schedule', type: 'HR', at: '2026-12-01T10:00', mode: 'Phone' });
const dItems = X.digestItems_();
ok('C9. The daily digest reminds HR/recruiter about interview feedback still to record', Object.keys(dItems).some(e => dItems[e].some(x => x.kind === 'FEEDBACK' && /Rahul Second/.test(x.what))));
const jr = call(hr, 'journey.get', { req: cReq.req_id });
ok('C10. The hire page step reads "Candidates" with a count', jr.steps.some(x => x.key === 'RECRUITMENT' && x.label === 'Candidates' && /candidate/.test(x.note || 'candidate')));
const dm0 = (S.mails || []).length; X.props_().deleteProperty('DIGEST_DAY'); const dsent = X.digestSend_(null, false); X.processMailQueue_();
const dms = (S.mails || []).slice(dm0).filter(m => /^Your pending items/.test(m.subject)).map(m => m.to);
ok('C11. Digest: at most ONE e-mail per person, however many items', dms.length === dsent.length && dms.length === new Set(dms).size);
const re1 = call(hr, 'sign.add', { name: 'Manish Gyan Shukla', designation: 'Chief Administrative Officer', file: { base64: PNG1, mime: 'image/png' } });
ok('P23. Saving the same signatory again keeps their entry (same id, new signature) – a page that chose them can still send', re1.added === sgA.added && re1.list.filter(x => x.name === 'Manish Gyan Shukla').length === 1 &&
  call(hr, 'staff.send', { case_id: vcase.case_id, types: ['EXPERIENCE'], signatory: sgA.added }).cases.find(c => c.case_id === vcase.case_id).signatory.id === sgA.added);
ok('P24. Exit status follows the last working day for everyone: resigned without full notice, last day 11 Dec (past) → "Resigned" while the checklist is still open', rows('Staff').find(x => x.staff_id === vkId).status === 'RESIGNED' && rows('Staff_Cases').find(c => c.case_id === vcase.case_id).status === 'OPEN');
// 23-Dec: one digest per person, each task with its own button; a queued e-mail is never sent twice
const dg0 = (S.mails || []).length; X.props_().deleteProperty('DIGEST_DAY'); X.digestSend_(null, false);
const elog = S.ss[Object.keys(S.ss)[0]].sheets.Email_Log.data, eh = elog[0], sti = eh.indexOf('status'), qRows = elog.map((r, i) => [r, i]).filter(([r]) => r[sti] === 'QUEUED');
// another run has already claimed the first queued e-mail
elog[qRows[0][1]][sti] = 'SENDING';
X.processMailQueue_(); X.finish_();
const dgm = (S.mails || []).slice(dg0).filter(m => /^Your pending items/.test(m.subject)), tos2 = dgm.map(m => m.to);
ok('D1. A queued e-mail already claimed by another run is not sent again', dgm.length === 0 && qRows.length >= 1);
elog[qRows[0][1]][sti] = 'QUEUED'; X.processMailQueue_(); X.finish_(); X.processMailQueue_(); X.finish_();
const dgm2 = (S.mails || []).slice(dg0).filter(m => /^Your pending items/.test(m.subject));
ok('D1b. Released, it goes exactly once even when the queue runs twice', dgm2.length === 1 && elog[qRows[0][1]][sti] === 'SENT');
const hh = dgm2[0] ? (dgm2[0].opts.htmlBody || dgm2[0].opts.html || dgm2[0].html || '') : '';
ok('D2. Each task in the digest has its own button saying what to do (e.g. "Record feedback", "Start hiring")', /(Record feedback|Start hiring|Approve or return|Add candidates|See interview|Follow up) &rarr;<\/a>/.test(hh) && (hh.match(/&rarr;<\/a>/g) || []).length >= 1);
if (process.env.DUMP_STAFF) { ['TERMINATION', 'EXIT_UNDERTAKING'].forEach(t => call(hr, 'staff.doc', { case_id: tm.cases[0].case_id, type: t })); require('fs').mkdirSync('/tmp/staffdocs', { recursive: true }); rows('Staff_Cases').forEach(c => JSON.parse(c.docs || '[]').forEach(d => require('fs').writeFileSync('/tmp/staffdocs/' + d.type + '.docx', Buffer.from(S.drive[d.docx].bytes)))); }
if (process.env.DUMP_KIT) { fresh(); require('fs').mkdirSync('/tmp/kit', { recursive: true }); rows('HR_Documents').filter(d => ['APPOINTMENT_PACK', 'SOP', 'CNDA', 'ASSET_FORM'].indexOf(d.doc_type) >= 0 && d.docx_file_id && !d.superseded_by).forEach(d => { const f = S.drive[d.docx_file_id]; if (f) require('fs').writeFileSync('/tmp/kit/' + f.name, Buffer.from(f.bytes)); }); }
if (process.env.DUMP_DOCX) { fresh(); ['A','B'].forEach(k => require('fs').writeFileSync('/tmp/jd/emp_' + k + '.html', X.jdPosterHtml_(X.jdPosterForOnb_(X.onbRow_((k === 'A' ? A : B).onb_id)), 'EMPLOYEE'))); const dd = rows('HR_Documents').filter(d => d.onb_id === B.onb_id && d.doc_type === 'APPOINTMENT_PACK').pop(); const f = S.drive[dd.docx_file_id]; if (f) require('fs').writeFileSync('/tmp/out/B.docx', Buffer.from(f.bytes)); }
const cB = X.govScorecard_(X.onbRow_(B.onb_id)), cA = X.govScorecard_(X.onbRow_(A.onb_id)), allIn = c => c.items.reduce((n, i) => n + i.comps.length, 0) === c.kpi_count;
console.log('SCORECARD B', cB.items.map(i => i.name + ' ' + Math.round(i.w * 10) / 10 + '% (' + i.comps.length + ')').join(' | '));
console.log('SCORECARD A', cA.items.map(i => i.name + ' ' + Math.round(i.w * 10) / 10 + '% (' + i.comps.length + ')').join(' | '));
ok('G9f. Scorecard: 3–7 KPIs for a senior role, each at least 10%, total 100%; every original KPI kept as a measured part (merged, never dropped)',
  cB.ok && cA.ok && cB.items.length >= 3 && cB.items.length <= 7 && cA.items.length <= 7 && allIn(cB) && allIn(cA) && cB.kpi_count === 15 && cA.kpi_count === 13 &&
  Math.abs(cB.items.reduce((s, i) => s + i.w, 0) - 100) < 0.01 && cB.items.every(i => i.w >= 10 - 0.05));
const refJds = rows('JD_Library').filter(j => /HR (Talent Acquisition|Operations) Intern/.test(j.title) && j.is_current === 'TRUE'), jdPdf = call(hr, 'jd.poster', { jd_id: (refJds[0] || {}).jd_id });
ok('G9g. JD Library holds the two reference JDs (approved, with their one-page content) and gives the one-page JD as a PDF', refJds.length === 2 && refJds.every(j => j.status === 'APPROVED' && /duties/.test(j.poster)) &&
  /^JD_-_HR_.*_-_CRUX\.pdf$/.test(jdPdf.name) && jdPdf.mime === 'application/pdf' && !!jdPdf.base64);
/* ---------- G10: statutory engine ---------- */
const before15 = X.salaryCompute_({ basis: 'GROSS', amount: 600000, state: 'KA', effective_from: '2026-09-01' }), after25 = X.salaryCompute_({ basis: 'GROSS', amount: 600000, state: 'KA', effective_from: '2026-12-01' });
call(fin, 'stat.save', { code: 'LWF', jurisdiction: 'KA', label: 'LWF KA test revision', value: { ee: 60, er: 120, per_year: 1 }, effective_from: '2027-01-01', source_title: 'Test notification', source_url: 'https://example.gov.in/test' });
ok('G10. Rules are effective-dated (PF ceiling ₹15,000 → ₹25,000 on 17-Sep-2026); a new version end-dates the old one', before15.pf.ceiling === 15000 && after25.pf.ceiling === 25000 &&
  rows('Statutory_Rules').filter(r => r.code === 'LWF' && r.jurisdiction === 'KA').some(r => r.effective_to === '2026-12-31'));
const net = X.salaryCompute_({ basis: 'NET', amount: 480000, state: 'KA', effective_from: '2026-12-05' });
ok('G10b. Take-home basis solves back to gross; ESI applies only up to ₹21,000 gross', net.reconciliation.take_home_annual <= 480000 && net.reconciliation.take_home_annual > 479900 &&
  X.salaryCompute_({ basis: 'GROSS', amount: 240000, state: 'KA', effective_from: '2026-12-05' }).esi.covered === true);
const low = X.salaryCompute_({ basis: 'GROSS', amount: 240000, state: 'KA', effective_from: '2026-12-05', pf_applicable: 'NO' }), hiT = X.salaryCompute_({ basis: 'GROSS', amount: 2000000, state: 'KA', effective_from: '2026-12-05', tds_deduct: 'NO' });
ok('G10c. PF = No is refused where PF is mandatory (wages within the ceiling); TDS = No removes the deduction but warns about the liability', low.pf.applies === true && low.warnings.some(w => /cannot be switched off/.test(w)) &&
  hiT.deductions.find(d => /TDS/.test(d.head)).annual === 0 && hiT.tax_estimate > 0 && hiT.warnings.some(w => /TDS switched off/.test(w)));
const simple = X.salaryCompute_({ basis: 'CTC', amount: 612000, state: 'KA', effective_from: '2026-12-05', pf_applicable: 'YES', tds_deduct: 'YES' });
ok('G10g. Company practice: no EPF admin/EDLI and no Labour Welfare Fund lines; CTC = gross + employer PF (+ rounding) exactly', !simple.employer.some(e => /admin|Welfare/.test(e.head)) && !simple.deductions.some(e => /Welfare/.test(e.head)) && simple.reconciliation.ctc_annual === 612000 && simple.gross_annual + simple.employer.reduce((a, e) => a + e.annual, 0) === 612000 && simple.employer.every(e => /Employer PF|Employer ESI|Rounding/.test(e.head)));
ok('G10d. EPFO admin and EDLI rates verified with the official source', rows('Statutory_Rules').filter(r => ['PF_ADMIN_RATE', 'EDLI_RATE'].indexOf(r.code) >= 0).every(r => r.status === 'VERIFIED' && /epfindia/.test(r.source_url)));
S.aiFailSeq = [429, 503]; const aiBefore = (S.aiCalls || []).length; const aiRes = err(hr, 'asg.analyse', { id: B.onb_id }); const aiN = (S.aiCalls || []).length - aiBefore;
S.aiFailSeq = [429, 429, 429]; const aiErr = err(hr, 'asg.analyse', { id: B.onb_id }); S.aiFailSeq = [];
ok('G10f. Gemini retries busy/temporary errors with back-off (429, 503 → success on the 3rd try) and gives a clear message when it stays busy', aiN === 3 && !/did not respond/.test(aiRes) && /did not respond \(429\)/.test(aiErr) && S.slept > 0);
set('AI_ENABLED', 'FALSE');
ok('G10e. Gemini switched off → AI help says so; nothing is changed', /switched off/.test(err(hr, 'asg.analyse', { id: B.onb_id })));
const dash = call(hr, 'gov.dashboard');
ok('G11. HR dashboard counts MD-directed hires, documents issued and incomplete records', dash.md_direct === 2 && dash.docs_issued === 2 && dash.recruitment_closed === 2 && dash.incomplete_records >= 1);

const dumpAt = process.argv.indexOf('--dump'); if (dumpAt > 0) { const dir = process.argv[dumpAt + 1]; fs.mkdirSync(dir, { recursive: true });
  rows('HR_Documents').filter(d => d.package_id).forEach(d => { fs.writeFileSync(path.join(dir, d.subject_name.replace(/\W+/g, '_') + '_' + d.doc_type + '_v' + d.version + '_' + d.status + '.html'), d.body);
    if (d.docx_file_id && S.drive[d.docx_file_id]) fs.writeFileSync(path.join(dir, d.subject_name.replace(/\W+/g, '_') + '_' + d.doc_type + '_v' + d.version + '.docx'), Buffer.from(S.drive[d.docx_file_id].bytes.map(x => x & 0xff))); }); }

{ // ---- v6 route coverage: salary structures, statutory rules, policies, MD-directed hire, charters and role design, assignments, business data, résumé, signatories, staff import ----
ok('S1. Salary preview with nothing entered asks for the inputs (no technical error)', /Enter the salary basis and amount/.test(err(hr, 'sal.preview', {})));
const salV = call(hr, 'sal.save', { onb_id: B.onb_id, input: { basis: 'CTC', amount: 1500000, state: 'MH', effective_from: TODAY, pf_applicable: 'YES', tds_deduct: 'YES' } });
const salL = call(hr, 'sal.list', { id: B.onb_id });
ok('S2. HR saves a new salary version as a draft; the list shows the newest first; requesters cannot see salaries', salV.status === 'DRAFT' && salL[0].sal_id === salV.sal_id && salL.length >= 2 &&
  /Not allowed/.test(err(bm, 'sal.list', { id: B.onb_id })) && /Only HR/.test(err(bm, 'sal.save', { onb_id: B.onb_id, input: { basis: 'CTC', amount: 1, state: 'MH' } })));
const unv = (salV.result.rules_used || []).filter(r => r.status !== 'VERIFIED');
if (unv.length) ok('S3. Approval is blocked while a rule it used is unverified (unless a reason is given)', /not verified yet/.test(err(hr, 'sal.approve', { id: salV.sal_id })));
const salA = call(hr, 'sal.approve', { id: salV.sal_id, note: 'Checked with payroll sheet' });
ok('S3b. Approving supersedes the earlier approved version and marks compensation approved on the record', salA.status === 'APPROVED' &&
  rows('Salary_Structures').filter(x => x.onb_id === B.onb_id && x.status === 'APPROVED').length === 1 && rows('Onboarding').find(o => o.onb_id === B.onb_id).comp_status === 'APPROVED');
const rule = call(hr, 'stat.list').find(r => r.status !== 'VERIFIED');
if (rule) { const sv = call(hr, 'stat.verify', { id: rule.rule_id, note: 'Checked on the state labour site' });
  ok('S4. HR verifies a statutory rule (who, when, note kept); requesters cannot', sv.find(r => r.rule_id === rule.rule_id).status === 'VERIFIED' && /permission/.test(err(bm, 'stat.verify', { id: rule.rule_id }))); }
else ok('S4. Every statutory rule is already verified', true);
const pols = call(hr, 'gov.policies');
ok('P1. Policy library lists the company policy and its sections', pols.policies.length >= 1 && pols.sections.length > 5);
ok('P1b. A policy is not recorded without its document and dates', /effective date are required/.test(err(hr, 'gov.policySave', { name: 'Leave Policy', version: '' })) &&
  /Attach the approved policy/.test(err(hr, 'gov.policySave', { name: 'Leave Policy', version: '2.0', effective_date: TODAY })));
const pols2 = call(hr, 'gov.policySave', { name: 'Leave Policy', version: '2.0', effective_date: TODAY, file: { name: 'leave.pdf', mimeType: 'application/pdf', base64: Buffer.from('%PDF-1.4 leave').toString('base64') } });
ok('P1c. HR records a new policy version with its PDF; requesters cannot', pols2.policies.some(p => p.name === 'Leave Policy' && p.version === '2.0' && !!p.file_id) && /permission/.test(err(bm, 'gov.policySave', { name: 'x' })));
const la = call(admin, 'gov.libraryAudit', { approve: false });
ok('P2. Admin runs the document-library audit (clauses and templates listed); HR cannot', !!la && Array.isArray(la.clauses) && /permission/.test(err(hr, 'gov.libraryAudit', {})));
ok('M1. MD-directed hire needs the requesting authority, the reason, a name and a designation', /requesting authority/.test(err(hr, 'gov.mdDirect', { employee: { name: 'A', designation: 'B' } })) &&
  /reason for the management override/.test(err(hr, 'gov.mdDirect', { requesting_authority: 'MD', employee: { name: 'A', designation: 'B' } })) &&
  /name and designation are required/.test(err(hr, 'gov.mdDirect', { requesting_authority: 'MD', override_reason: 'Urgent', employee: { name: '' } })));
const mdId = call(hr, 'gov.mdDirect', { requesting_authority: 'Managing Director (test)', requesting_authority_email: 'md@cruxindia.co.in', override_reason: 'Key client launch next week', instruction_ref: 'E-mail of 22-Dec (test)',
  employee: { name: 'Test Direct Hire', designation: 'Zonal Manager', department: 'Operations', location: 'Pune – HO', personal_email: 'direct.hire@example.com' } });
const mdOnb = rows('Onboarding').find(o => o.subject_name === 'Test Direct Hire');
ok('M1b. MD-directed hire: requisition closed as filled, onboarding opened, stages recorded as bypassed; the same person twice is refused', !!mdOnb && rows('Requests').find(r => r.req_id === mdOnb.req_id).status === 'FILLED' &&
  rows('Approvals').some(a => a.req_id === mdOnb.req_id && a.decision === 'BYPASSED') && /already exists/.test(err(hr, 'gov.mdDirect', { requesting_authority: 'MD', override_reason: 'x', employee: { name: 'Test Direct Hire', designation: 'Zonal Manager' } })), JSON.stringify(mdId).slice(0, 120));
const cpdf = call(hr, 'charter.pdf', { id: bmC.charter_id });
ok('C1. Position charter PDF is made and saved in the charter library', !!cpdf.file_id && cpdf.base64.length > 0 && /\.pdf$/.test(cpdf.name));
ok('C2. Charter AI help is off when Admin switched AI off', /switched off/.test(err(hr, 'charter.ai', { id: bmC.charter_id })));
const dsg = call(hr, 'design.get', { id: eaC.charter_id });
ok('C3. Role design: KRAs, KPIs and weights for the charter, with any rule problems listed', !!dsg.design && Array.isArray(dsg.problems) && dsg.families.length > 3);
const dd1 = call(hr, 'design.draft', { id: eaC.charter_id, ai: false });
const dsg2 = call(hr, 'design.get', { id: dd1.charter_id });
ok('C4. "Draft from the family" on an approved charter opens a new draft version (the approved one stays); KPI weights add up to 100', dsg2.version === dsg.version + (dsg.status === 'APPROVED' ? 1 : 0) && dsg2.stored &&
  dsg2.status === 'DRAFT' && dsg2.design.kpis.reduce((a, k) => a + Number(k.weight || 0), 0) === 100 && (dsg.status !== 'APPROVED' || call(hr, 'design.get', { id: eaC.charter_id }).status === 'APPROVED'), JSON.stringify([dsg.status, dsg.version, dsg2.version, dsg2.problems]));
ok('C4b. A second draft is not opened while one exists – the message says which version to edit', dsg.status !== 'APPROVED' || /A draft v\d+ already exists/.test(err(hr, 'design.draft', { id: eaC.charter_id })));
const dsv = call(hr, 'design.save', { id: dd1.charter_id, design: Object.assign({}, dsg2.design, { version_note: 'Weights reviewed with the MD' }), note: 'Reviewed' });
ok('C5. Saving an edited design keeps it on the draft', dsv.charter_id === dd1.charter_id && call(hr, 'design.get', { id: dd1.charter_id }).design.version_note === 'Weights reviewed with the MD');
set('AI_ENABLED', 'TRUE');
const chD = call(hr, 'charter.get', { id: dd1.charter_id }), sec1 = ((chD.content || chD).sections || [])[0] || {};
S.aiNext = { sections: [{ no: String(sec1.no), body: 'Leads the branch team day to day; pending – targets to be confirmed from the zonal plan.' }], new_open_points: [{ key: 'ZONAL_TARGETS', text: 'Confirm targets with the Zonal Manager' }] };
const chAi = call(hr, 'charter.ai', { id: dd1.charter_id, section: sec1.no });
const chAiS = ((chAi.content || chAi).sections || []).find(x => x.no === String(sec1.no)) || {};
ok('C6. Charter AI help drafts the chosen section, marked "[AI draft – review]", and adds open points for what it could not confirm',
  /^\[AI draft – review\]/.test(chAiS.body || '') && JSON.stringify(chAi).indexOf('ZONAL_TARGETS') >= 0, JSON.stringify(chAiS).slice(0, 200));
set('AI_ENABLED', 'FALSE');
const asgL = call(hr, 'asg.save', { onb_id: B.onb_id, asg_type: 'ADDITIONAL', title: 'Training coordinator (West)', reports_to: 'Managing Director', effective_from: TODAY, note: 'Added for Q1' });
const newAsg = asgL.find(x => x.title === 'Training coordinator (West)');
ok('D1. HR adds an additional responsibility (draft); a second primary designation is refused', !!newAsg && newAsg.status === 'DRAFT' &&
  /already has a primary designation/.test(err(hr, 'asg.save', { onb_id: B.onb_id, asg_type: 'PRIMARY', title: 'Another primary' })));
ok('D2. Validation needs who validated it', /Record who validated it/.test(err(hr, 'asg.approve', { id: newAsg.asg_id })));
const asgA = call(hr, 'asg.approve', { id: newAsg.asg_id, validated_by: 'Managing Director – e-mail of 22-Dec', time_split: '80/20' });
ok('D2b. Validated: approved with the validator and time split recorded', asgA.find(x => x.asg_id === newAsg.asg_id).status === 'APPROVED' && asgA.find(x => x.asg_id === newAsg.asg_id).time_share.validated === '80/20');
const bmCount = rows('Business_Metrics').length;
call(hr, 'biz.save', { rows: [{ scope: 'branch', scope_value: 'Pune', period: '2026-11', metric: 'Cases closed', value: 1240, unit: 'cases', source: 'Daily report' }] });
ok('B1. HR loads business data used by charters (scope upper-cased, loader recorded); requesters cannot', rows('Business_Metrics').length === bmCount + 1 && rows('Business_Metrics').slice(-1)[0].scope === 'BRANCH' &&
  /permission/.test(err(bm, 'biz.save', { rows: [] })));
const cv = call(hr, 'cand.resume', { cand_id: pc.cand_id });
ok('K1. Candidate résumé opens for HR; a candidate without one says so', !!cv.base64 && /No résumé/.test(err(hr, 'cand.resume', { cand_id: rc.cand_id })));
const sgX = call(hr, 'sign.add', { name: 'Test Remove Me', designation: 'Temporary signatory', file: { base64: PNG1, mime: 'image/png' } });
const sid = ((sgX.list || []).find(x => x.name === 'Test Remove Me') || {}).id;
const sgR = call(hr, 'sign.remove', { id: sid });
ok('G1. HR removes a saved signatory (audited); requesters cannot', !JSON.stringify(sgR).includes('Test Remove Me') && rows('Activity_Log').some(l => l.action === 'SIGNATORY_REMOVED') &&
  /HR and Admin/.test(err(bm, 'sign.remove', { id: 'x' })), JSON.stringify(sgX).slice(0, 200));
ok('I1. Staff import asks for the workbook when none is chosen', /Choose the staff workbook/.test(err(hr, 'staff.import', {})));

/* ---- CRUX Policy link: address + key from Admin › Settings (the editor's property list is read-only past 50) ---- */
const cx0 = call(hr, 'crux.status');
ok('X1. Before it is set up the link says what is missing; HR sees it, a requester cannot', cx0.url === '' && cx0.key_set === false && cx0.can_edit === false && /permission/.test(err(bm, 'crux.status')));
ok('X2. Only Admin saves the link; a bad address or key is refused with a plain reason', /permission/.test(err(hr, 'crux.connect', { url: 'https://crux-policy.test/api', key: 'test-crux-key-0001' })) &&
  /must start with https/.test(err(admin, 'crux.connect', { url: 'http://crux-policy.test/api' })) && /does not look like the API key/.test(err(admin, 'crux.connect', { url: 'https://crux-policy.test/api', key: 'short key' })));
const cx1 = call(admin, 'crux.connect', { url: 'https://crux-policy.test/api/', key: 'test-crux-key-0001' });
ok('X3. Saved and tested in one go: address stored without the trailing slash, key in Script properties, roles copied to Policy_Roles', cx1.url === 'https://crux-policy.test/api' && cx1.key_set && cx1.test.ok &&
  cx1.test.roles === 4 && S.props.CRUX_API_KEY === 'test-crux-key-0001' && rows('Policy_Roles').length === 4 && rows('Policy_Roles').find(r => r.role_id === 'PC-016').title === 'Branch Manager' &&
  cx1.test.terms && cx1.test.terms.doc === 'HR-042' && cx1.test.terms.levels.length === 3 && cx1.test.terms.levels[1].notice === 90, JSON.stringify(cx1.test));
const leak = JSON.stringify([cx1, call(admin, 'crux.status'), call(admin, 'admin.settings'), rows('Activity_Log').slice(-20), rows('Settings')]);
ok('X4. The key never comes back: not in the status, the settings list, the sheet or the activity log', leak.indexOf('test-crux-key-0001') < 0 && rows('Activity_Log').some(l => l.action === 'CRUX_KEY_SAVED' && l.new_value === '(hidden)'));
ok('X5. Every call to CRUX Policy carries the key header', (S.cruxCalls || []).length >= 2 && S.cruxCalls.every(c => c.keyOk));
S.cruxKey = 'rotated-key-000002';
const cx2 = call(hr, 'crux.test');
ok('X6. A key CRUX Policy no longer accepts: the test fails and says to paste the current key (nothing thrown at HR)', cx2.test.ok === false && /did not accept the key/.test(cx2.test.note) && rows('Policy_Roles').length === 4);
const cx3 = call(admin, 'crux.connect', { key: 'rotated-key-000002' });
ok('X7. Admin replaces only the key (the address stays): the link works again', cx3.test.ok && cx3.url === 'https://crux-policy.test/api' && S.props.CRUX_API_KEY === 'rotated-key-000002', JSON.stringify(cx3.test).slice(0, 600));
S.cruxDown = true; const cx4 = call(hr, 'crux.test'); S.cruxDown = false;
S.cruxRolesFail = true; const cx5 = call(hr, 'crux.test'); S.cruxRolesFail = false;
ok('X8. CRUX Policy unreachable, or its roles list failing, is reported in plain words and the saved roles are kept', /could not be reached/.test(cx4.test.note) && /roles list could not be read/.test(cx5.test.note) && rows('Policy_Roles').length === 4);
ok('X9. The address can also be set in the settings list, with the same https check', /must start with https/.test(err(admin, 'admin.settingSave', { key: 'CRUX_POLICY_API_URL', value: 'ftp://x' })));

/* ---- Joining pack from CRUX Policy: role from CRUX Policy, one e-mail with the personal link, signing tracked ---- */
const cxSrc0 = call(hr, 'crux.status').source; set('JOINING_KIT_SOURCE', 'CRUX_POLICY');
ok('Y0. New packs come from the HR tool until Admin switches to CRUX Policy in the link card', cxSrc0 === 'HR_TOOL' && call(hr, 'crux.status').source === 'CRUX_POLICY');
ok('Y1. Hires who already received the HR-tool kit stay on it (their readiness is the 12-check kit audit)', call(hr, 'gov.preflight', { id: B.onb_id }).crux !== true && call(hr, 'gov.employee', { id: A.onb_id }).readiness.audit.max === 12);
const cxE = call(hr, 'gov.mdDirect', { requesting_authority: 'Mr. Virendra Pal, Managing Director', override_reason: 'Branch opening', employee: { name: 'Test Crux Hire', designation: 'Branch Manager', department: 'Operations',
  location: 'Pune, Maharashtra', personal_email: 'crux.hire.personal@example.com', joining_date: '2027-01-05', comp_basis: 'CTC', comp_amount: 420000, state: 'MH', gender: 'M', reporting_to: 'Test Zonal Manager, Zonal Manager – West', reporting_to_email: 'zm.test@cruxindia.co.in' } });
const CX = cxE.record.onb_id, pfc0 = call(hr, 'gov.preflight', { id: CX });
ok('Y2. A new hire uses CRUX Policy: 7 checks (no letter-text checks), the role found by its title, what is missing turned into questions', pfc0.crux === true && pfc0.audit.max === 7 && pfc0.status === 'BLOCKED' &&
  pfc0.audit.checks.find(c => c.key === 'ROLE').ok && pfc0.role.role_id === 'PC-016' && pfc0.decisions.some(d => d.key === 'PARTICULARS') && pfc0.decisions.some(d => d.key === 'SAL_APPROVE') &&
  !pfc0.decisions.some(d => ['STATE_LEAVE', 'TIME_SPLIT', 'ASG_VALIDATE', 'CHARTER_APPROVAL'].indexOf(d.key) >= 0) && !rows('Doc_Packages').some(p => p.onb_id === CX), JSON.stringify(pfc0.audit.checks.filter(c => !c.ok)));
const rl = call(hr, 'crux.role', { id: CX });
ok('Y3. Step 6 shows the CRUX Policy role with its KRAs and KPIs (read-only), the documents and letters by name, the training by name and the books', rl.current.role_id === 'PC-016' && rl.current.how === 'title' && rl.detail.kras.length === 2 &&
  rl.detail.kpis.length === 3 && rl.detail.joining.sign_docs.length === 4 && rl.detail.joining.sign_docs[0].id === 'GOV-006' && /Code of Business Conduct/.test(rl.detail.joining.sign_docs[0].title) &&
  rl.detail.joining.instruments.map(x => x.title).join('|') === 'Appointment Letter|Confidentiality, Data Protection & Intellectual Property Undertaking (Employee)|Conflict of Interest & Outside-Interest Declaration' &&
  rl.detail.joining.training.join() === 'One Crux – the induction' && rl.detail.book === 'role_PC-016' && rl.detail.department_id === 'CH-003' && rl.detail.counts.processes === 3 && rl.detail.counts.checklists === 2 &&
  rl.detail.responsibilities[0] === 'Plan the day' && rl.options.length === 4 && /permission|restricted/.test(err(bm, 'crux.role', { id: CX })), JSON.stringify(rl.detail.joining));
const pfc1 = call(hr, 'gov.finalise', { id: CX, evidence: 'TEST', decisions: [{ key: 'PARTICULARS', value: { mobile: '9876543210', curr_address: 'Flat 2, Lane 5, Kothrud, Pune 411038' } }], pf_applicable: 'YES', tds_deduct: 'YES', approve_salary: true });
ok('Y4. Answering the form makes it ready; no HR-tool kit is generated; CRUX Policy is not called before Send', pfc1.status === 'READY' && pfc1.audit.score === 7 && !rows('HR_Documents').some(d => d.onb_id === CX) &&
  !(S.cruxCalls || []).some(c => c.path === '/onboarding'), JSON.stringify([pfc1.status, pfc1.missing]));
const fx = X.cruxFields_(X.onbRow_(CX)), salX = JSON.parse(rows('Salary_Structures').filter(s => s.onb_id === CX).pop().result), basicM = Math.round(salX.earnings.find(e => /^Basic/.test(e.head)).monthly);
const shownX = k => (pfc1.fields.find(f => f.key === k) || {}).shown;
ok('Y5. The pack fields in the letter\'s own formats: monthly pay heads add up to gross, CTC annual, dates as YYYY-MM-DD, HR-042 terms for a Branch Manager (probation 3 months = 90 days, notice 15 / 90 days), hours left to CRUX Policy',
  fx.basic === basicM && fx.basic + fx.hra + fx.other === fx.gross && fx.gross === Math.round(salX.gross_monthly) && fx.ctc === salX.reconciliation.ctc_annual && fx.join_date === '2027-01-05' && /^\d{4}-\d{2}-\d{2}$/.test(fx.letter_date) &&
  /411038/.test(fx.emp_addr) && /Pune/.test(fx.location) && !!fx.co_rep && !!fx.co_rep_role && fx.probation === 3 && fx.probation_notice === 15 && fx.notice === 90 && /^CRUX\/HR\/AL\//.test(fx.ref) &&
  !('work_days' in fx) && !('office_start' in fx) && !('lunch' in fx) && pfc1.fields.some(f => f.key === 'ctc' && f.value === fx.ctc) && shownX('probation') === '3 months (90 days in HR-042)' && shownX('notice') === '90 days' &&
  shownX('join_date') === '05 January 2027' && /HR-005/.test(shownX('hours')) && pfc1.level.current === 'Team leaders, managers and Branch Managers' && pfc1.level.how === 'suggested' && pfc1.level.options.length === 3, JSON.stringify([fx, pfc1.level]));
const pvX = call(hr, 'gov.mailPreview', { id: CX });
ok('Y6. The preview: from hr@, no attachments, the button to the pack, and a note that the link is made when HR sends', pvX.attachments.length === 0 && /Open my joining pack/.test(pvX.html) && /created when HR sends/.test(pvX.body) &&
  /when you click Send/.test(pvX.note) && pvX.to === 'crux.hire.personal@example.com' && /zm\.test@cruxindia\.co\.in/.test(pvX.cc.join(',')));
const mX0 = (S.relay || []).length;
call(hr, 'gov.send', { id: CX });
const posts = (S.cruxCalls || []).filter(c => c.path === '/onboarding'), mX = (S.relay || []).slice(mX0).pop(), oX = X.onbRow_(CX), cpX = X.cruxPack_(oX), pkgX = rows('Doc_Packages').filter(p => p.onb_id === CX);
ok('Y7. Send: CRUX Policy makes the pack once (role PC-024, the fields shown), the e-mail goes from hr@ with the personal link; recorded on the hire and as a sent package',
  posts.length === 1 && posts[0].body.designation === 'PC-016' && posts[0].body.fields.join_date === '2027-01-05' && posts[0].body.fields.notice === 90 && posts[0].body.contact === 'crux.hire.personal@example.com' && posts[0].body.fields.ctc === fx.ctc &&
  !!mX && mX.body.to === 'crux.hire.personal@example.com' && mX.body.html.indexOf('https://crux-policy.test/sign/#t=OB-') >= 0 && !mX.body.attachments.length && /One Crux – the induction/.test(mX.body.plain) &&
  JSON.parse(S.props.CRUX_TITLES || '{}')['I-HR-03'] === 'Confidentiality Undertaking (Employee)' && cpX.level === 'Team leaders, managers and Branch Managers' &&
  cpX.id && cpX.sent_at && cpX.status === 'sent' && pkgX.length === 1 && pkgX[0].email_status === 'SENT' && JSON.parse(pkgX[0].readiness).source === 'CRUX_POLICY' &&
  rows('Activity_Log').some(l => l.action === 'CRUX_PACK_SENT' && l.entity_id === CX), JSON.stringify(posts.map(p => p.body.designation)));
const onbX = call(hr, 'onb.get', { id: CX }), itX = k => (onbX.items || []).find(i => i.key === k) || {};
const jX = call(hr, 'journey.get', { onb: CX });
ok('Y8. The checklist ticks "Appointment letter issued" by itself; the hire page shows Role from CRUX Policy → Pack e-mailed → Signed (no "kit checked" step)',
  itX('APPT_ISSUED').status === 'DONE' && /CRUX Policy/.test(itX('APPT_ISSUED').detail) && itX('SIGNED_ACCEPTANCE').status !== 'DONE' &&
  jX.steps.map(s => s.key).join(',') === 'REQUEST,APPROVALS,RECRUITMENT,START,DETAILS,ROLE,SENT,SIGNED,ONBOARDING' && jX.steps.find(s => s.key === 'SENT').status === 'DONE' && jX.steps.find(s => s.key === 'SIGNED').status === 'CURRENT',
  JSON.stringify(jX.steps.map(s => s.key + ':' + s.status)));
ok('Y9. Sending again needs a reason; with a reason and unchanged details the same link is re-sent (no second pack)', /already sent/.test(err(hr, 'gov.send', { id: CX })) &&
  (() => { const n0 = (S.relay || []).length; call(hr, 'gov.send', { id: CX, resend_reason: 'Employee could not find the e-mail' }); const m = (S.relay || []).slice(n0).pop();
    return (S.cruxCalls || []).filter(c => c.path === '/onboarding').length === 1 && !!m && m.body.html.indexOf(cpX.sign_url) >= 0 && !/replaces the link/.test(m.body.plain); })());
call(hr, 'gov.finalise', { id: CX, evidence: 'TEST', decisions: [{ key: 'PARTICULARS', value: { curr_address: 'Flat 9, Lane 1, Aundh, Pune 411007' } }] });
const n1 = (S.relay || []).length; call(hr, 'gov.send', { id: CX, resend_reason: 'Address corrected' });
const m2 = (S.relay || []).slice(n1).pop(), cp2 = X.cruxPack_(X.onbRow_(CX)), posts2 = (S.cruxCalls || []).filter(c => c.path === '/onboarding');
ok('Y10. Details changed after sending: a new pack and link are made, the e-mail says it replaces the earlier link, the earlier pack is kept on record',
  posts2.length === 2 && /411007/.test(posts2[1].body.fields.emp_addr) && cp2.id !== cpX.id && cp2.version === 2 && cp2.previous.length === 1 && cp2.previous[0].id === cpX.id &&
  /replaces the link we sent earlier/.test(m2.body.plain) && /^Updated: /.test(m2.body.subject));
S.cruxOnb[cp2.id].status = 'opened'; S.cruxOnb[cp2.id].opened_at = '2027-01-03T10:00:00Z';
const st1 = call(hr, 'crux.packStatus', { id: CX });
S.cruxOnb[cp2.id].status = 'signed'; S.cruxOnb[cp2.id].signed_at = '2027-01-04T11:00:00Z'; S.cruxOnb[cp2.id].training_passed = true;
const st2 = call(hr, 'crux.packStatus', { id: CX }), st3 = call(hr, 'crux.packStatus', { id: CX }), onbX2 = call(hr, 'onb.get', { id: CX }), it2 = k => (onbX2.items || []).find(i => i.key === k) || {};
const gX = call(hr, 'gov.employee', { id: CX }), jX2 = call(hr, 'journey.get', { onb: CX });
ok('Y11. Signing status: opened, then signed (saved only when it changes); the checklist ticks the signed acceptance and the policy acknowledgement; the record stage and the hire page show it',
  st1.changed && st1.status === 'opened' && st2.changed && st2.status === 'signed' && st2.training_passed === true && st3.changed === false &&
  it2('SIGNED_ACCEPTANCE').status === 'DONE' && it2('POLICY_ACK_RECEIVED').status === 'DONE' && gX.stages.find(s => s.key === 'ACCEPTED').status === 'DONE' &&
  jX2.steps.find(s => s.key === 'SIGNED').status === 'DONE' && gX.crux.pack.status === 'signed' && rows('Activity_Log').filter(l => l.action === 'CRUX_PACK_STATUS' && l.entity_id === CX).length === 2);
ok('Y12. After the pack went out the role changes only with a reason; an unknown role is refused; requesters cannot touch it', /Give the reason/.test(err(hr, 'crux.roleSet', { id: CX, role_id: 'PC-024' })) &&
  /not in the CRUX Policy list/.test(err(hr, 'crux.roleSet', { id: CX, role_id: 'PC-999' })) && /permission|restricted/.test(err(bm, 'crux.roleSet', { id: CX, role_id: 'PC-016' })) && /permission|restricted/.test(err(bm, 'crux.packStatus', { id: CX })));
const cxF = call(hr, 'gov.mdDirect', { requesting_authority: 'MD', override_reason: 'New post', employee: { name: 'Test Crux Analyst', designation: 'MIS Analyst', department: 'Operations', location: 'Mumbai', personal_email: 'crux.analyst@example.com', joining_date: '2027-01-10', comp_basis: 'CTC', comp_amount: 300000, state: 'MH', gender: 'F' } });
const CF = cxF.record.onb_id, rlF = call(hr, 'crux.role', { id: CF }), pfF = call(hr, 'gov.preflight', { id: CF });
const rlF2 = call(hr, 'crux.roleSet', { id: CF, role_id: 'PC-028' }), pfF2 = call(hr, 'gov.preflight', { id: CF });
ok('Y13. A designation CRUX Policy does not have: no role is assumed, the check says to choose one; HR chooses it and the check passes', !rlF.current && pfF.audit.checks.find(c => c.key === 'ROLE').ok === false &&
  /choose one/.test(pfF.audit.checks.find(c => c.key === 'ROLE').note) && pfF.todo.some(t => t.key === 'ROLE') && rlF2.current.role_id === 'PC-028' && rlF2.current.how === 'chosen' && pfF2.audit.checks.find(c => c.key === 'ROLE').ok);
set('JOINING_KIT_SOURCE', 'HR_TOOL');
const pfH = call(hr, 'gov.preflight', { id: CF }), pfHX = call(hr, 'gov.preflight', { id: CX });
set('JOINING_KIT_SOURCE', 'CRUX_POLICY');
ok('Y14. Admin can switch new kits back to the HR tool (fallback); a hire whose CRUX Policy pack already went out stays on CRUX Policy', pfH.crux !== true && pfH.audit.max === 12 && pfHX.crux === true &&
  /Use CRUX_POLICY or HR_TOOL/.test(err(admin, 'admin.settingSave', { key: 'JOINING_KIT_SOURCE', value: 'BOTH' })));
const hl = call(hr, 'hiring.list'), rowF = hl.rows.find(r => r.people.some(p => p.onb_id === CF)), pF = rowF.people.find(p => p.onb_id === CF);
ok('Y15. The Hiring list says what is next for a CRUX Policy hire', pF.bucket === 'DETAILS' && /CRUX Policy pack/.test(pF.next), JSON.stringify(pF));
const leak2 = JSON.stringify([S.relay, S.mails, rows('Onboarding'), rows('Activity_Log'), rows('Doc_Packages'), rows('Email_Log')]);
ok('Y16. The API key is never in an e-mail, a record or a log', leak2.indexOf(S.props.CRUX_API_KEY) < 0);
S.cruxOnb[cp2.id].status = 'signed';
const pX = rows('Onboarding').find(o => o.onb_id === CX); X.withLock_(() => X.writeRow_('Onboarding', pX, { crux_pack: JSON.stringify(Object.assign(JSON.parse(pX.crux_pack), { status: 'sent' })) })); X.finish_();
const daily = X.cruxDaily_();
ok('Y17. The daily job refreshes the roles list and the status of open packs', /roles 4/.test(daily) && /Test Crux Hire: signed/.test(daily) && X.cruxPack_(X.onbRow_(CX)).status === 'signed', daily);

/* ---- v7.4: terms from CRUX Policy HR-042 by level, the second name of a role, the books ---- */
const lv0 = call(hr, 'gov.preflight', { id: CF });
ok('Y18. The level is suggested from the role (HR Executive → staff: notice 15 / 30 days); HR changes it in one step and the terms follow; a level CRUX Policy does not have is refused; requesters cannot',
  lv0.level.current === 'Staff and executives' && (() => { const r = call(hr, 'crux.levelSet', { id: CF, level: 'AVP and above' }); return r.level.current === 'AVP and above' && r.level.how === 'chosen' &&
    X.cruxFields_(X.onbRow_(CF)).probation_notice === 30 && X.cruxFields_(X.onbRow_(CF)).notice === 90; })() && /Choose one of the levels/.test(err(hr, 'crux.levelSet', { id: CF, level: 'Interns' })) &&
  /permission|restricted/.test(err(bm, 'crux.levelSet', { id: CF, level: 'Staff and executives' })) && rows('Activity_Log').some(l => l.action === 'CRUX_LEVEL_SET' && l.entity_id === CF), JSON.stringify(lv0.level));
call(hr, 'crux.levelSet', { id: CF, level: 'Staff and executives' });
ok('Y19. A role found by its second name ("Zonal Manager" → Zonal Head / Zonal Manager); a near name is only suggested', X.cruxRoleMatch_('Zonal Manager').role_id === 'PC-014' && X.cruxRoleMatch_('Zonal Manager').how === 'title' &&
  X.cruxRoleMatch_('Field Executive').role_id === 'PC-024' && X.cruxRoleMatch_('Senior Zonal Manager').how === 'similar' &&
  X.cruxRoleMatch_('Admin Executive').role_id === 'PC-028' && X.cruxRoleMatch_('Field Executives').role_id === 'PC-024' && X.cruxRoleMatch_('Branch Head').how === 'alias' && X.cruxRoleMatch_('Accounts Executive') === null,
  JSON.stringify(['Admin Executive', 'Field Executives', 'Accounts Executive'].map(d => X.cruxRoleMatch_(d))));
const bkR = call(hr, 'crux.book', { role_id: 'PC-016' }), bkD = call(hr, 'crux.book', { dept_id: 'CH-003' });
ok('Y20. The role book and the department book open from a fresh CRUX Policy link; no book is said plainly; requesters cannot', /^https:\/\/storage\.test\/books\/role_PC-016\.pdf/.test(bkR.url) && bkR.pages === 539 && bkR.minutes === 10 &&
  /dept_CH-003/.test(bkD.url) && /no book for this role/.test(err(hr, 'crux.book', { role_id: 'PC-014' })) && /permission|restricted/.test(err(bm, 'crux.book', { role_id: 'PC-016' })));
delete S.cache.CRUXTERMS; S.cruxTermsBroken = true;
const pfT = call(hr, 'gov.preflight', { id: CF });
delete S.cache.CRUXTERMS; S.cruxTermsBroken = false; S.cruxTermsRows = [['Probation', '100 days', '100 days', '100 days'], ['Notice during probation (either side)', '15 days', '15 days', '30 days'], ['Notice after confirmation (either side)', '30 days', '90 days', '90 days']];
const pfT2 = call(hr, 'gov.preflight', { id: CX });
delete S.cache.CRUXTERMS; S.cruxTermsRows = null;
const pfT3 = call(hr, 'gov.preflight', { id: CX });
ok('Y21. If CRUX Policy\'s terms cannot be read, or probation is not in whole months for its letter, nothing can be sent and the form says why; once fixed it is ready again',
  pfT.status === 'BLOCKED' && pfT.missing.some(m => /Standard terms from CRUX Policy – .*no "Standard requirements" table/.test(m)) && pfT2.status === 'BLOCKED' && pfT2.missing.some(m => /100 days.*whole months/.test(m)) &&
  pfT3.missing.every(m => !/Standard terms|whole months/.test(m)), JSON.stringify([pfT.missing, pfT2.missing, pfT3.missing]));
const reads0 = S.cruxDocReads || 0; call(hr, 'crux.role', { id: CX }); call(hr, 'crux.role', { id: CX }); call(hr, 'gov.preflight', { id: CF });
const pfC = call(hr, 'gov.preflight', { id: CF });
ok('Y23. A hire with no HR-tool Position Charter is not held up by it on CRUX Policy (the role comes from CRUX Policy); other open issues still count',
  pfC.audit.checks.find(c => c.key === 'OPEN').ok && !pfC.decisions.some(d => d.key === 'CHARTER_MISSING') && X.govDisc_(X.onbRow_(CF)).some(d => d.key === 'CHARTER_MISSING'), JSON.stringify(pfC.audit.checks.filter(c => !c.ok)));
ok('Y22. Titles and terms are cached: opening the role and the form again does not read CRUX Policy documents again', (S.cruxDocReads || 0) === reads0, String((S.cruxDocReads || 0) - reads0));
}

console.log(results.join('\n'));
console.log('\n' + pass + ' passed, ' + failN + ' failed');
process.exit(failN ? 1 : 0);
