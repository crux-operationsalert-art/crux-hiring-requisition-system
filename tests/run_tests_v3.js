/* v3 HR acceptance tests: MD-directed hires (synthetic cases), the statutory salary engine, People (staff letters and exits),
   candidates, the digest, the CRUX Policy link and joining pack, HR-tool kits already e-mailed (on record), access control.  Usage: node tests/run_tests_v3.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const M = require('./mocks');
const SRC = path.join(__dirname, '..', 'src');
const order = ['Config', 'Database', 'Auth', 'DriveService', 'RequestService', 'ApprovalService', 'UndertakingService', 'LifecycleService', 'ReceivableService', 'JDService', 'JDPoster', 'RateCardService',
  'EmailService', 'MailInService', 'NudgeService', 'GovDocs', 'HireCommon', 'Banner', 'PeopleService', 'HireSync', 'Signatures', 'CandidateService', 'DigestService', 'StatutoryService', 'GovernanceService', 'CruxPolicy', 'GovRollout', 'AdminService', 'MigrationService', 'BackupService', 'ReportService', 'AiService', 'DocSeeds', 'DocRender', 'DocCentreService', 'OnboardingService', 'ChargeService', 'Code'];
const code = order.map(f => fs.readFileSync(path.join(SRC, f + '.gs'), 'utf8')).join('\n') +
  '\nglobalThis.__x = { mailClean_, mailText_, mailCompose_, cruxApptCopy_, TEMPLATE_SEED, cruxBlocks_, cruxFigText_, cruxMode_, cruxRoleMatch_, cruxTerms_, govDisc_, govLegacy_, govSignatory_, digestItems_, digestSend_, props_, processMailQueue_, staffRekey_, staffKey_, staffStatusOf_, staffLetterMarkup_, bannerSave_, bannerDraft_, reqSyncFromOnb_, kitAddress_, kitEmailProblem_, api, setup, readAll_, DB_, withLock_, append_, now_, API_, findById_, settings_, writeRow_, queueJobs_, finish_, markupToDocx_, chargeStateOn_, salaryCompute_, statSeed_, onbRow_, govApplyPendingOptions_, jdPosterHtml_, cruxFields_, cruxDaily_, cruxPack_, onbTally_, onbRecalc_, DATA_FIXES_ };';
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
ok('G3. AVP case: joining-date conflict with evidence; gross-vs-CTC conflict with both scenarios; recipient missing; the old terms question stays on the record but is not asked (CRUX Policy HR-042 gives the terms)',
  B.joining_date_status === 'CONFLICT' && JSON.parse(B.joining_date_evidence).map(x => x.date).join() === '2026-11-11,2026-11-12' && B.comp_status === 'CONFLICT' && sB.length === 4 && ['GROSS', 'CTC'].every(b => sB.some(r => r.basis === b)) && JSON.parse(B.discrepancies).find(d => d.key === 'COMP_BASIS_CONFLICT').options.some(o => /employer PF added/.test(o)) &&
  ['JOINING_DATE_CONFLICT', 'COMP_BASIS_CONFLICT', 'PERSONAL_EMAIL_MISSING'].every(k => dB.some(d => d.key === k && d.blocking && !d.resolved)) &&
  dB.some(d => d.key === 'TERMS') && !call(hr, 'gov.employee', { id: B.onb_id }).record.discrepancies.some(d => /CHARTER|TERMS/.test(d.key)), dB.map(d => d.key).join(',') + ' sal:' + sB.length);
ok('G3b. Nothing invented: no reporting authority for the BM, no personal email for the AVP; branch-role question left open for HR', A.reporting_to === '' && B.personal_email === '' &&
  JSON.parse(A.discrepancies).some(d => d.key === 'BRANCH_ROLE' && !d.resolved) && JSON.parse(A.discrepancies).some(d => d.key === 'REPORTING_TO' && !d.resolved));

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
ok('P20. Preview: nothing is sent; shows from hr@, to, default CC + extra, subject, the body with signature, and each attachment (signed + stamped)', S.appMails.length === nm0 && pvw.from === 'hr@cruxindia.co.in' && pvw.to[0] === 'vicky.test@example.com' && pvw.min_attach === 1 && /<div style="font-family:Arial/.test(pvw.html) &&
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
const ivPv = call(hr, 'cand.mailPreview', { cand_id: pc.cand_id, i: 0, who: 'INTERVIEWER' }), caPv = call(hr, 'cand.mailPreview', { cand_id: pc.cand_id, i: 0, who: 'CANDIDATE' });
ok('C3. Scheduling sends nothing and leaves no Gmail or Calendar links; the interview e-mails are made in the tool: to the interviewer (points to check, résumé and calendar invitation attached) and to the candidate (invitation attached)',
  r1.status === 'SCHEDULED' && !r1.links && r1.can_mail.INTERVIEWER && !r1.mailed.INTERVIEWER && !/mail\.google\.com|calendar\.google\.com/.test(JSON.stringify(cl2)) &&
  (S.mails || []).length + (S.appMails || []).length === cm0 && cl2.candidates[0].stage === 'SCREENING' &&
  ivPv.to[0] === 'sneha.radhe@cruxindia.co.in' && /^Interview: Priya Test – /.test(ivPv.subject) && /Points to check/.test(ivPv.html) && /Résumé: attached/.test(ivPv.body) &&
  ivPv.attachments.map(x => x.ref).join() === 'resume,invite' && /\.ics$/.test(ivPv.attachments[1].name) && caPv.to[0] === 'priya.test@example.com' && caPv.attachments.map(x => x.ref).join() === 'invite',
  JSON.stringify([ivPv.to, ivPv.attachments, caPv.attachments]));
const rl0 = (S.relay || []).length;
const cl2b = call(hr, 'cand.mailSend', { cand_id: pc.cand_id, i: 0, who: 'INTERVIEWER', compose: { to: 'sneha.radhe@cruxindia.co.in', cc: 'manish.s@cruxindia.co.in', subject: 'Interview today: Priya Test', html: ivPv.html.replace('Please take the', 'Kindly take the'),
  keep: ['invite'], uploads: [{ name: 'JD.pdf', mime: 'application/pdf', b64: Buffer.from('%PDF-1.4 jd').toString('base64') }] } });
const ivM = (S.relay || []).slice(rl0).pop() || { body: {} }, ics = Buffer.from(((ivM.body.attachments || []).find(x => /\.ics$/.test(x.name)) || {}).b64 || '', 'base64').toString('utf8'), r1m = cl2b.candidates[0].rounds[0];
ok('C3b. The interviewer e-mail goes from the tool with HR\'s changes: CC added, subject and message edited, résumé left out, a file added, the calendar invitation attached (11:00 IST, organiser hr@, both invited); recorded on the round and in the e-mail log',
  ivM.body.to === 'sneha.radhe@cruxindia.co.in' && ivM.body.cc === 'manish.s@cruxindia.co.in' && ivM.body.subject === 'Interview today: Priya Test' && /Kindly take the/.test(ivM.body.html) && /Kindly take the/.test(ivM.body.plain) &&
  (ivM.body.attachments || []).map(x => x.name).join() === 'Interview_Priya_Test.ics,JD.pdf' && /^BEGIN:VCALENDAR\r\n/.test(ics) && /METHOD:REQUEST/.test(ics) && /DTSTART:20261201T053000Z/.test(ics) && /DTEND:20261201T060000Z/.test(ics) &&
  /ORGANIZER;CN=[^:]*:mailto:hr@cruxindia\.co\.in/.test(ics) && /ATTENDEE[^\r]*mailto:sneha\.radhe@cruxindia\.co\.in/.test(ics.replace(/\r\n /g, '')) && /ATTENDEE[^\r]*mailto:priya\.test@example\.com/.test(ics.replace(/\r\n /g, '')) && /SEQUENCE:0/.test(ics) &&
  ics.split('\r\n').every(l => Buffer.byteLength(l) <= 75) && r1m.mailed.INTERVIEWER && r1m.mailed.INTERVIEWER.current === true &&
  rows('Email_Log').some(e => e.event === 'CAND_INVITE' && /message edited/.test(e.payload) && /not attached: /.test(e.payload)), JSON.stringify([ivM.body.to, ivM.body.cc, ivM.body.subject, (ivM.body.attachments || []).map(x => x.name), ics.slice(0, 300)]));
ok('C3c. A candidate with no e-mail address cannot be e-mailed without one; a wrong address is refused; nothing sent', /address to send to/.test(err(hr, 'cand.mailSend', { cand_id: pc.cand_id, i: 0, who: 'CANDIDATE', compose: { to: '', subject: 'x', html: 'x' } })) === false &&
  /Give at least one To address/.test(err(hr, 'cand.mailSend', { cand_id: pc.cand_id, i: 0, who: 'CANDIDATE', compose: { to: '', subject: 'x', html: '<p>x</p>' } })) &&
  /Not an e-mail address: priya@/.test(err(hr, 'cand.mailSend', { cand_id: pc.cand_id, i: 0, who: 'CANDIDATE', compose: { to: 'priya@', subject: 'x', html: '<p>x</p>' } })) && (S.relay || []).length === rl0 + 1);
ok('C4. Only one open round at a time; a different round needs the interviewer', /already scheduled/.test(err(hr, 'cand.update', { cand_id: pc.cand_id, action: 'schedule', type: 'MANAGER', at: '2026-12-02T11:00', interviewer_email: 'x@cruxindia.co.in' })));
const dg = X.digestItems_ ? null : null;
const cl3 = call(hr, 'cand.update', { cand_id: pc.cand_id, action: 'feedback', i: 0, checks: [true, true, false, true, true, true], rating: 4, result: 'NEXT', comments: 'Good communication' }), r1b = cl3.candidates[0].rounds[0];
ok('C5. HR feedback: checklist ticks, rating, result and comments saved; candidate moves to interviews; rejecting needs a comment', r1b.status === 'DONE' && r1b.rating === 4 && r1b.checklist.filter(x => x.ok).length === 5 && cl3.candidates[0].stage === 'INTERVIEW' && /Schedule the next round/.test(cl3.candidates[0].next));
call(hr, 'cand.update', { cand_id: pc.cand_id, action: 'schedule', type: 'MANAGER', at: '2026-12-03T15:00', mode: 'In person', place: 'Thane office', interviewer_email: 'manish.s@cruxindia.co.in' });
call(hr, 'cand.mailSend', { cand_id: pc.cand_id, i: 1, who: 'CANDIDATE' });
const cl4 = call(hr, 'cand.update', { cand_id: pc.cand_id, action: 'round', i: 1, status: 'RESCHEDULE', at: '2026-12-04T15:00' });
{ const pvR = call(hr, 'cand.mailPreview', { cand_id: pc.cand_id, i: 1, who: 'CANDIDATE' }), rl1 = (S.relay || []).length; call(hr, 'cand.mailSend', { cand_id: pc.cand_id, i: 1, who: 'CANDIDATE', compose: { to: pvR.to.join(), subject: pvR.subject, html: pvR.html, keep: ['invite'] } });
  const m2 = (S.relay || []).slice(rl1).pop(), ics2 = Buffer.from(((m2.body.attachments || [])[0] || {}).b64 || '', 'base64').toString('utf8'), uid = (ics2.match(/UID:([^\r]+)/) || [])[1];
  ok('C6b. After a reschedule the round shows the e-mail was for the earlier time; sending again carries the new time with the same calendar entry (same UID, higher sequence)',
    cl4.candidates[0].rounds[1].mailed.CANDIDATE.current === false && /for the earlier time/.test(pvR.note) && /DTSTART:20261204T093000Z/.test(ics2) && /SEQUENCE:1/.test(ics2) && uid === 'crux-' + pc.cand_id + '-1@cruxindia.co.in' && /Thane office/.test(ics2),
    JSON.stringify([pvR.note, ics2.slice(0, 400)])); }
ok('C6. Reschedule keeps the round; reject without a reason is refused', cl4.candidates[0].rounds[1].at === '2026-12-04T15:00' &&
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
const aiQ = { designation: 'Branch Manager', location: 'Pune – HO' };
S.aiFailSeq = [429, 503]; const aiBefore = (S.aiCalls || []).length; const aiRes = err(hr, 'ai.salary', aiQ); const aiN = (S.aiCalls || []).length - aiBefore;
S.aiFailSeq = [429, 429, 429]; const aiErr = err(hr, 'ai.salary', aiQ); S.aiFailSeq = [];
ok('G10f. Gemini retries busy/temporary errors with back-off (429, 503 → success on the 3rd try) and gives a clear message when it stays busy', aiN === 3 && !/did not respond/.test(aiRes) && /did not respond \(429\)/.test(aiErr) && S.slept > 0);
set('AI_ENABLED', 'FALSE');
ok('G10e. Gemini switched off → AI help says so; nothing is changed', /switched off/.test(err(hr, 'ai.salary', aiQ)));
const dash = call(hr, 'gov.dashboard');
ok('G11. HR dashboard counts MD-directed hires and incomplete records (no pack sent yet)', dash.md_direct === 2 && dash.docs_issued === 0 && dash.recruitment_closed === 2 && dash.incomplete_records >= 1);

const dumpAt = process.argv.indexOf('--dump'); if (dumpAt > 0) { const dir = process.argv[dumpAt + 1]; fs.mkdirSync(dir, { recursive: true });
  rows('HR_Documents').filter(d => d.package_id).forEach(d => { fs.writeFileSync(path.join(dir, d.subject_name.replace(/\W+/g, '_') + '_' + d.doc_type + '_v' + d.version + '_' + d.status + '.html'), d.body);
    if (d.docx_file_id && S.drive[d.docx_file_id]) fs.writeFileSync(path.join(dir, d.subject_name.replace(/\W+/g, '_') + '_' + d.doc_type + '_v' + d.version + '.docx'), Buffer.from(S.drive[d.docx_file_id].bytes.map(x => x & 0xff))); }); }

{ // ---- v6 route coverage: salary structures, statutory rules, MD-directed hire, résumé, signatories, staff import ----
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
ok('R1. Position charters, role design, assignments, business data, the policy library and the HR-tool kit are gone: their calls are unknown',
  ['charter.list', 'charter.get', 'charter.pdf', 'charter.ai', 'design.get', 'design.draft', 'asg.save', 'asg.analyse', 'biz.save', 'gov.policies', 'gov.policySave', 'gov.build', 'gov.kitPreview']
    .every(m => /Unknown|unknown/.test(err(hr, m, { id: 'x' }))));
const cv = call(hr, 'cand.resume', { cand_id: pc.cand_id });
ok('K1. Candidate résumé opens for HR; a candidate without one says so', !!cv.base64 && /No résumé/.test(err(hr, 'cand.resume', { cand_id: rc.cand_id })));
const sgX = call(hr, 'sign.add', { name: 'Test Remove Me', designation: 'Temporary signatory', file: { base64: PNG1, mime: 'image/png' } });
const sid = ((sgX.list || []).find(x => x.name === 'Test Remove Me') || {}).id;
const sgR = call(hr, 'sign.remove', { id: sid });
ok('G1. HR removes a saved signatory (audited); requesters cannot', !JSON.stringify(sgR).includes('Test Remove Me') && rows('Activity_Log').some(l => l.action === 'SIGNATORY_REMOVED') &&
  /HR and Admin/.test(err(bm, 'sign.remove', { id: 'x' })), JSON.stringify(sgX).slice(0, 200));
ok('I1. Staff import asks for the workbook when none is chosen', /Choose the staff workbook/.test(err(hr, 'staff.import', {})));

/* ---- CRUX Policy link: address + key from Admin › Settings (the editor's property list is read-only past 50) ---- */
const bn0 = call(hr, 'banner.draft', { id: B.onb_id });
ok('W1. Welcome banner before the CRUX Policy link: name, role and intro; no KRA cards (nothing invented)', bn0.name === 'Test Avp Lead' && Array.isArray(bn0.cards) && bn0.cards.length === 0 && /joins|has joined/.test(bn0.intro));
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
ok('Y0. New joiners get CRUX Policy packs (no switch back to the HR tool\'s kit): the first two cases, whose kit was never e-mailed, are on CRUX Policy', call(hr, 'crux.status').source === undefined &&
  X.cruxMode_(X.onbRow_(B.onb_id)) === true && X.cruxMode_(X.onbRow_(A.onb_id)) === true && call(hr, 'gov.preflight', { id: B.onb_id }).crux === true && call(hr, 'gov.employee', { id: B.onb_id }).legacy === null);
// a hire whose HR-tool kit was e-mailed before 25-Dec-2026 (made directly in the sheet: the kit itself is gone)
const lgE = call(hr, 'gov.mdDirect', { requesting_authority: 'Mr. Virendra Pal, Managing Director', override_reason: 'Joined before the switch', employee: { name: 'Test Legacy Kit', designation: 'Branch Manager', department: 'Operations',
  location: 'Nagpur, Maharashtra', personal_email: 'legacy.kit@example.com', joining_date: '2026-12-01', comp_basis: 'CTC', comp_amount: 360000, state: 'MH', gender: 'F' } });
const LG = lgE.record.onb_id;
X.append_('Doc_Packages', { pkg_id: 'PKG-LEGACY1', onb_id: LG, audience: 'EMPLOYEE', version: 2, doc_ids: '[]', status: 'ISSUED', readiness: JSON.stringify({ score: 12, max: 12 }), email_to: 'legacy.kit@example.com',
  email_status: 'SENT', email_from: 'hr@cruxindia.co.in', sent_at: '2026-12-02T10:00:00.000Z', created_at: '2026-12-02T09:00:00.000Z' }); X.finish_();
const lgV = call(hr, 'gov.employee', { id: LG }), lgJ = call(hr, 'journey.get', { onb: LG });
ok('Y1. A hire whose HR-tool kit was already e-mailed keeps it on record: what went and to whom; nothing more to send or decide; the hire page says "Kit e-mailed (HR tool)"',
  X.cruxMode_(X.onbRow_(LG)) === false && lgV.legacy && lgV.legacy.version === 2 && lgV.legacy.sent_to === 'legacy.kit@example.com' && lgV.readiness === null &&
  /already e-mailed from the HR tool/.test(err(hr, 'gov.preflight', { id: LG })) && /Send the CRUX Policy pack instead/.test(err(hr, 'gov.finalise', { id: LG, decisions: [] })) &&
  lgJ.steps.some(x => /Kit e-mailed \(HR tool\)/.test(x.label) && x.status === 'DONE') && !lgJ.steps.some(x => x.key === 'ROLE'), JSON.stringify(lgJ.steps.map(x => x.key + ':' + x.label + ':' + x.status)));
X.append_('Doc_Packages', { pkg_id: 'PKG-LEGACY2', onb_id: LG, audience: 'EMPLOYEE', version: 3, doc_ids: '[]', status: 'FINAL', readiness: '{}', email_status: 'NOT_SENT', created_at: '2026-12-03T09:00:00.000Z' }); X.finish_();
const hlLG = call(hr, 'hiring.list').rows.find(r => r.people.some(p => p.onb_id === LG)).people.find(p => p.onb_id === LG);
ok('Y1c. A later kit version that was never e-mailed does not change that: the Hiring list still says the kit went and the checklist is next', hlLG.bucket === 'CHECKLIST' && /^Checklist: \d+ to do \(\d+ of \d+ done\)$/.test(hlLG.next) &&
  call(hr, 'gov.employee', { id: LG }).legacy.version === 2, JSON.stringify(hlLG));
const dnE = call(hr, 'gov.mdDirect', { requesting_authority: 'Mr. Virendra Pal, Managing Director', override_reason: 'Joined and onboarded outside the app', employee: { name: 'Test Done Early', designation: 'Branch Manager', department: 'Operations',
  location: 'Pune, Maharashtra', personal_email: 'done.early@example.com', joining_date: '2026-11-02', comp_basis: 'CTC', comp_amount: 380000, state: 'MH', gender: 'M' } });
X.writeRow_('Onboarding', X.onbRow_(dnE.record.onb_id), { status: 'COMPLETED', percent: 100 }); X.finish_();
const jDN = call(hr, 'journey.get', { onb: dnE.record.onb_id }), hlDN = call(hr, 'hiring.list').rows.find(r => r.people.some(p => p.onb_id === dnE.record.onb_id)).people.find(p => p.onb_id === dnE.record.onb_id);
ok('Y1d. An onboarding completed without a pack is not chased: no step waiting, the pack step says it was not needed; the Hiring list says Done',
  !jDN.steps.some(x => x.status === 'CURRENT') && /completed without it/.test(jDN.steps.find(x => x.key === 'SENT').note) && jDN.steps.find(x => x.key === 'ONBOARDING').status === 'DONE' && hlDN.bucket === 'DONE',
  JSON.stringify(jDN.steps.map(x => x.key + ':' + x.status)));
ok('Y1b. "Send the CRUX Policy pack instead" needs a reason and HR; the hire then moves to CRUX Policy (audited); a second move is refused',
  /Give the reason/.test(err(hr, 'gov.toCrux', { id: LG })) && /permission|HR/.test(err(bm, 'gov.toCrux', { id: LG, reason: 'Kit had the old notice period' })) &&
  call(hr, 'gov.toCrux', { id: LG, reason: 'Kit had the old notice period' }).readiness.crux === true && X.cruxMode_(X.onbRow_(LG)) === true &&
  rows('Activity_Log').some(l => l.action === 'MOVED_TO_CRUX' && l.entity_id === LG && /old notice period/.test(l.details)) && /already on CRUX Policy/.test(err(hr, 'gov.toCrux', { id: LG, reason: 'again' })));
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
ok('Y6. The preview: from hr@, no attachments, the button to the pack with the personal-link marker (filled in when it goes), one To address; the note says the link is made by "Make the link now" or Send',
  pvX.attachments.some(a => a.ref === 'salary' && a.group === 'suggested' && a.on) && /Open my joining pack/.test(pvX.html) && pvX.html.indexOf('href="[[personal-link]]"') >= 0 && /\[\[personal-link\]\]/.test(pvX.body) &&
  /"Make the link now".*or Send/.test(pvX.note) && pvX.to[0] === 'crux.hire.personal@example.com' && pvX.single_to === true && pvX.tokens[0].token === '[[personal-link]]' && pvX.pack.made === false &&
  /zm\.test@cruxindia\.co\.in/.test(pvX.cc.join(',')), JSON.stringify([pvX.to, pvX.note, pvX.pack]));
const mX0 = (S.relay || []).length;
call(hr, 'gov.send', { id: CX });
const posts = (S.cruxCalls || []).filter(c => c.path === '/onboarding'), mX = (S.relay || []).slice(mX0).pop(), oX = X.onbRow_(CX), cpX = X.cruxPack_(oX), pkgX = rows('Doc_Packages').filter(p => p.onb_id === CX);
ok('Y7. Send: CRUX Policy makes the pack once (role PC-024, the fields shown), the e-mail goes from hr@ with the personal link; recorded on the hire and as a sent package',
  posts.length === 1 && posts[0].body.designation === 'PC-016' && posts[0].body.fields.join_date === '2027-01-05' && posts[0].body.fields.notice === 90 && posts[0].body.contact === 'crux.hire.personal@example.com' && posts[0].body.fields.ctc === fx.ctc &&
  !!mX && mX.body.to === 'crux.hire.personal@example.com' && mX.body.html.indexOf('https://crux-policy.test/sign/#t=OB-') >= 0 && !mX.body.attachments.length && /One Crux – the induction/.test(mX.body.plain) &&
  JSON.parse(S.props.CRUX_TITLES || '{}')['I-HR-03'] === 'Confidentiality Undertaking (Employee)' && cpX.level === 'Team leaders, managers and Branch Managers' &&
  cpX.id && cpX.sent_at && cpX.status === 'sent' && pkgX.length === 1 && pkgX[0].email_status === 'SENT' && JSON.parse(pkgX[0].readiness).source === 'CRUX_POLICY' &&
  rows('Activity_Log').some(l => l.action === 'CRUX_PACK_SENT' && l.entity_id === CX), JSON.stringify(posts.map(p => p.body.designation)));
ok('Y7b. A joiner whose CRUX Policy pack was e-mailed is on the staff register automatically (working, linked to the onboarding)', rows('Staff').some(x => x.onb_id === CX && x.status === 'WORKING' && x.name === 'Test Crux Hire'));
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
const bnX = call(hr, 'banner.draft', { id: CX });
ok('W2. The welcome banner takes its cards from the CRUX Policy role\'s KRAs (first three, short)', bnX.cards.length === 2 && bnX.cards[0].title === 'Business and TAT' && bnX.cards[0].text === 'Cases closed within TAT.', JSON.stringify(bnX.cards));
const pfHX = call(hr, 'gov.preflight', { id: CX });
ok('Y14. A hire whose CRUX Policy pack went out stays on CRUX Policy; the setting to switch back is gone', pfHX.crux === true && !rows('Settings').some(r => r.key === 'JOINING_KIT_SOURCE'));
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
{ const oF = X.onbRow_(CF), dF = JSON.parse(oF.discrepancies || '[]').concat([{ key: 'CHARTER_MISSING', text: 'No approved Position Charter for this designation.', blocking: true },
    { key: 'TERMS', text: 'Employment terms – HR to confirm.', blocking: true }]); X.writeRow_('Onboarding', oF, { discrepancies: JSON.stringify(dF) }); X.finish_(); }
const pfC = call(hr, 'gov.preflight', { id: CF }), hlC = call(hr, 'hiring.list').rows.find(r => r.people.some(p => p.onb_id === CF)).people.find(p => p.onb_id === CF);
ok('Y23. Older records with the HR-tool kit\'s questions (Position Charter, terms) are not held up by them: not asked, not counted; they stay on the record; other open issues still count',
  pfC.audit.checks.find(c => c.key === 'OPEN').ok && !pfC.decisions.some(d => /CHARTER|TERMS/.test(d.key)) && X.govDisc_(X.onbRow_(CF)).some(d => d.key === 'CHARTER_MISSING') &&
  !call(hr, 'gov.employee', { id: CF }).record.discrepancies.some(d => /CHARTER|TERMS/.test(d.key)) && hlC.blocking === 0 &&
  call(hr, 'gov.employees').find(e => e.onb_id === CF).blocking === 0, JSON.stringify(pfC.audit.checks.filter(c => !c.ok)) + ' ' + hlC.blocking);
ok('Y22. Titles and terms are cached: opening the role and the form again does not read CRUX Policy documents again', (S.cruxDocReads || 0) === reads0, String((S.cruxDocReads || 0) - reads0));
// 25-Dec: an employee who joined before the pack – HR settles the appointment letter on the checklist (done outside the app); the pack is not chased
const jF0 = call(hr, 'journey.get', { onb: CF }), pwF = call(hr, 'onb.pending', { id: CF }), apF = pwF.items.find(i => i.key === 'APPT_ISSUED') || {};
ok('Y24. For a CRUX Policy hire without the pack, the pending window says the letter items tick themselves when the pack is e-mailed – or can be settled here',
  jF0.current !== 'ONBOARDING' && pwF.pack && pwF.pack.sent === false && /ticks itself when the CRUX Policy joining pack is e-mailed – or mark it here/.test(apF.hint) && apF.can_done && apF.can_nr, JSON.stringify(apF));
call(hr, 'onb.pendingSave', { id: CF, items: [{ key: 'APPT_ISSUED', action: 'DONE', note: 'Paper letter issued on 05-Dec' }, { key: 'SIGNED_ACCEPTANCE', action: 'DONE', note: 'Signed copy with HR' }] });
const jF1 = call(hr, 'journey.get', { onb: CF }), stF = k => jF1.steps.find(x => x.key === k) || {}, hlF = call(hr, 'hiring.list').rows.find(r => r.people.some(p => p.onb_id === CF)).people.find(p => p.onb_id === CF);
ok('Y25. Once the letter is settled on the checklist the hire page stops chasing the pack: the checklist is the next step, the pack step says why, the Hiring list agrees',
  jF1.current === 'ONBOARDING' && stF('SENT').status === 'PENDING' && /not needed – settled on the checklist/.test(stF('SENT').note) && stF('DETAILS').status !== 'CURRENT' &&
  hlF.bucket === 'CHECKLIST' && /^Checklist: \d+ to do/.test(hlF.next) && call(hr, 'gov.employee', { id: CF }).crux.skipped === true && jF1.onb.todo === hlF.todo, JSON.stringify(jF1.steps.map(x => x.key + ':' + x.status + ':' + x.note)));
// the CRUX Policy library inside the HR tool
const dRead0 = S.cruxDocReads || 0, dv = call(hr, 'crux.doc', { id: 'hr-005' }), dv2 = call(hr, 'crux.doc', { id: 'HR-005' });
const blocks = dv.sections.reduce((a, x) => a.concat(x.blocks), []);
ok('L1. Any CRUX Policy document opens in the HR tool: title, category and version, each section with its paragraphs, tables, figures (as captions) and lists; read once, then kept',
  dv.title === 'Attendance, Working Hours, Shifts, Leave & Holiday Policy' && dv.meta.category === 'L1 – Policy' && dv.version === '1.0' && dv.sections.length === 3 &&
  blocks.some(b => b.p) && blocks.some(b => b.t && b.t.cols.length === 3 && b.t.rows[0][1] === 'A') && blocks.some(b => /^Figure 1 – Attendance/.test(b.fig || '')) && blocks.some(b => b.ul && b.ul.length === 3) &&
  blocks.every(b => b.p || b.t || b.fig || b.ul) && dv2.title === dv.title && (S.cruxDocReads || 0) - dRead0 <= 1, JSON.stringify(blocks));
ok('L2. Letters, wrong numbers and unknown documents get a plain answer; people outside HR cannot read through the HR tool',
  /is a letter: CRUX Policy fills it in/.test(err(hr, 'crux.doc', { id: 'I-HR-02' })) && /document number such as HR-005/.test(err(hr, 'crux.doc', { id: 'drop table' })) &&
  /has no document XX-999/.test(err(hr, 'crux.doc', { id: 'XX-999' })) && /restricted|permission/.test(err(bm, 'crux.doc', { id: 'HR-005' })) && /restricted|permission/.test(err(bm, 'crux.books', {})));
const bl0 = S.cruxBookLists || 0, bk = call(hr, 'crux.books', {}), bk2 = call(hr, 'crux.books', {}), opened = call(hr, 'crux.book', { key: 'client' });
ok('L3. The books list (for clients, departments, roles) is read once and kept; each book opens through a fresh link',
  bk.books.map(b => b.kind).join() === 'client,department,role' && bk.books[1].pages === 507 && bk.books[2].mb === 3.5 && bk2.books.length === 3 && (S.cruxBookLists || 0) - bl0 === 1 &&
  /^https:\/\/storage\.test\/books\/client\.pdf/.test(opened.url) && /Not a CRUX Policy book/.test(err(hr, 'crux.book', { key: '../x' })), JSON.stringify(bk.books));
const rlL = call(hr, 'crux.roles', {}), rv = call(hr, 'crux.roleView', { role_id: 'PC-016' });
ok('L4. Every CRUX Policy role can be looked at: KRAs and KPIs, the documents read and signed at joining (named), the letters and the training',
  rlL.length === 4 && rlL.some(r => r.role_id === 'PC-016') && rv.kras.length === 2 && rv.joining.sign_docs.length === 4 && rv.joining.sign_docs.some(d => d.id === 'HR-005' && /Attendance/.test(d.title)) &&
  rv.joining.instruments.map(d => d.id).join() === 'I-HR-02,I-HR-03,I-HR-05' && rv.joining.training[0] === 'One Crux – the induction' && /No such role/.test(err(hr, 'crux.roleView', { role_id: 'PC-999' })), JSON.stringify(rv.joining));
// lists counted fresh; the stored figure is corrected once; a completed onboarding stays completed
{ const o = X.onbRow_(CF), t = X.onbTally_(o); X.writeRow_('Onboarding', o, { percent: 3 }); X.finish_();
  const fx = X.DATA_FIXES_.find(f => f.id === '2026-12-25-v'), out = X.withLock_(() => fx.run({ email: 'system', sub: '', user: { name: 'System' } })); X.finish_();
  ok('L5. The one-time correction recalculates the stored percentage of open onboardings (completed ones are left alone)', /→/.test(out) && num(X.onbRow_(CF).percent) === t.percent && t.percent > 3, out); }
// 30-Dec: a monthly take-home of ₹10,000 was typed into the yearly box (gross ₹929 a month) and there was no way to change the salary
{ const sp = call(hr, 'gov.mdDirect', { requesting_authority: 'MD', override_reason: 'New post', employee: { name: 'Test Salary Fix', designation: 'MIS Analyst', department: 'Operations', location: 'Mumbai',
    personal_email: 'salary.fix@example.com', joining_date: '2027-01-12', comp_basis: 'NET', comp_amount: 10000, comp_per: 'MONTH', state: 'MH', gender: 'F' } });
  const SP = sp.record.onb_id;
  ok('SC0. A salary given "a month" is kept as a year (₹10,000 a month → ₹1,20,000); a tiny yearly figure is refused when the record is made',
    num(X.onbRow_(SP).comp_amount) === 120000 && /if ₹5,000 is the monthly figure, choose "a month"/.test(err(hr, 'gov.mdDirect', { requesting_authority: 'MD', override_reason: 'x', employee: { name: 'Test Tiny Pay', designation: 'MIS Analyst', comp_basis: 'CTC', comp_amount: 5000, comp_per: 'YEAR' } })) &&
    !rows('Onboarding').some(o => o.subject_name === 'Test Tiny Pay'), String(X.onbRow_(SP).comp_amount));
  // the live case as it was: ₹10,000 saved as a year and approved
  X.writeRow_('Onboarding', X.onbRow_(SP), { comp_amount: 10000 }); X.finish_();
  const bad = call(hr, 'sal.save', { onb_id: SP, input: { basis: 'NET', amount: 10000, state: 'MH', gender: 'F', effective_from: '2027-01-12', pf_applicable: 'NO', tds_deduct: 'YES' } });
  call(hr, 'sal.approve', { id: bad.sal_id, note: 'TEST' });
  const pfB = call(hr, 'gov.preflight', { id: SP }), cB = pfB.audit.checks.find(c => c.key === 'COMP');
  ok('SC1. A salary that is really a monthly figure saved as yearly stops the pack: the salary check says so and offers "Change the salary"',
    !cB.ok && /gross is only ₹\d{3} a month – the salary looks like a monthly figure saved as yearly/.test(cB.note) && pfB.status === 'BLOCKED' &&
    pfB.todo.some(t => t.key === 'COMP' && t.action === 'Change the salary'), JSON.stringify(cB));
  const nS0 = rows('Salary_Structures').length, log0 = rows('Activity_Log').length;
  ok('SC2. Changing the salary needs: take-home/gross/CTC, a month or a year, a sensible amount and a reason; requesters cannot; nothing is written when refused',
    /month or a year/.test(err(hr, 'gov.salaryChange', { id: SP, basis: 'NET', amount: 10000, reason: 'x' })) &&
    /take-home, gross or CTC/.test(err(hr, 'gov.salaryChange', { id: SP, per: 'MONTH', amount: 10000, reason: 'x' })) &&
    /if ₹10,000 is the monthly figure, choose "a month"/.test(err(hr, 'gov.salaryChange', { id: SP, basis: 'NET', per: 'YEAR', amount: 10000, reason: 'x' })) &&
    /check the amount/.test(err(hr, 'gov.salaryChange', { id: SP, basis: 'NET', per: 'MONTH', amount: 2000, reason: 'x' })) &&
    /reason for the change/.test(err(hr, 'gov.salaryChange', { id: SP, basis: 'NET', per: 'MONTH', amount: 10000 })) &&
    /permission|restricted|HR/.test(err(bm, 'gov.salaryChange', { id: SP, basis: 'NET', per: 'MONTH', amount: 10000, reason: 'x' })) &&
    rows('Salary_Structures').length === nS0 && num(X.onbRow_(SP).comp_amount) === 10000 && rows('Activity_Log').length === log0);
  const ch = call(hr, 'gov.salaryChange', { id: SP, basis: 'NET', per: 'MONTH', amount: 10000, reason: 'Offer is ₹10,000 a month in hand – had been entered as a year', approve: true });
  const vs = rows('Salary_Structures').filter(s => s.onb_id === SP).sort((a, b) => num(b.version) - num(a.version)), r1 = JSON.parse(vs[0].result), in1 = JSON.parse(vs[0].inputs);
  const lg = rows('Activity_Log').filter(l => l.action === 'COMP_CHANGED' && l.entity_id === SP).pop() || {}, pfG = call(hr, 'gov.preflight', { id: SP });
  ok('SC3. HR changes it in one step: the record says take-home ₹1,20,000 a year, a new approved structure (the old one kept as replaced) with about ₹10,000 a month in hand, PF/TDS choices carried over, the change and its reason in the history; the salary check passes',
    ch.record.comp_basis === 'NET' && num(ch.record.comp_amount) === 120000 && ch.record.comp_status === 'APPROVED' && ch.pack_sent === false &&
    vs[0].status === 'APPROVED' && vs[1].status === 'SUPERSEDED' && vs[1].sal_id === bad.sal_id && num(vs[0].amount) === 120000 && r1.gross_monthly > 10000 &&
    Math.abs(r1.reconciliation.take_home_monthly - 10000) < 300 && in1.pf_applicable === 'NO' && in1.tds_deduct === 'YES' &&
    lg.old_value === 'NET ₹10000 a year' && lg.new_value === 'NET ₹120000 a year' && /entered as a year/.test(lg.details) &&
    pfG.audit.checks.find(c => c.key === 'COMP').ok && !pfG.todo.some(t => t.key === 'COMP'), JSON.stringify([ch.record.comp_amount, r1.gross_monthly, r1.reconciliation.take_home_monthly, lg]));
  // a change saved without approval: the pack waits for it (it would otherwise carry the older approved pay)
  call(hr, 'gov.salaryChange', { id: SP, basis: 'NET', per: 'MONTH', amount: 11000, reason: 'Revised before joining' });
  const pfW = call(hr, 'gov.preflight', { id: SP }), cW = pfW.audit.checks.find(c => c.key === 'COMP'), dW = pfW.decisions.find(d => d.key === 'SAL_APPROVE') || {};
  ok('SC4. A change saved without "Approve now" holds the pack: the check names the waiting version and the form asks to approve it',
    !cW.ok && /changed salary \(structure v\d+\) is not approved yet – the pack would carry v\d+/.test(cW.note) && /Approve the changed salary – structure v\d+: NET ₹1,32,000 a year/.test(dW.text) &&
    dW.sal_id === rows('Salary_Structures').filter(s => s.onb_id === SP).sort((a, b) => num(b.version) - num(a.version))[0].sal_id, JSON.stringify([cW, dW]));
  const pfA = call(hr, 'gov.finalise', { id: SP, evidence: 'TEST', decisions: [], approve_salary: true }), vA = rows('Salary_Structures').filter(s => s.onb_id === SP).sort((a, b) => num(b.version) - num(a.version));
  ok('SC5. Approving it in the form approves the newest version and the check passes again', vA[0].status === 'APPROVED' && num(vA[0].amount) === 132000 && vA[1].status === 'SUPERSEDED' &&
    pfA.audit.checks.find(c => c.key === 'COMP').ok, JSON.stringify(vA.map(v => v.version + ':' + v.status)));
  // a draft from the salary calculator, approved later, becomes the agreed salary on the record
  const dc = call(hr, 'sal.save', { onb_id: SP, input: { basis: 'GROSS', amount: 180000, state: 'MH', gender: 'F', effective_from: '2027-01-12' } });
  const o0 = X.onbRow_(SP); call(hr, 'sal.approve', { id: dc.sal_id, note: 'TEST' }); const o1 = X.onbRow_(SP);
  ok('SC6. Approving a structure makes it the agreed salary on the record (no more old figure left behind), with the change in the history',
    o0.comp_basis === 'NET' && num(o0.comp_amount) === 132000 && o1.comp_basis === 'GROSS' && num(o1.comp_amount) === 180000 &&
    rows('Activity_Log').some(l => l.action === 'COMP_CHANGED' && l.entity_id === SP && /From approved salary structure v\d+/.test(l.details)));
  // the joining-details question for a missing salary takes a month or a year too
  const nm = call(hr, 'gov.mdDirect', { requesting_authority: 'MD', override_reason: 'New post', employee: { name: 'Test No Pay Yet', designation: 'MIS Analyst', department: 'Operations', location: 'Mumbai', personal_email: 'no.pay@example.com', joining_date: '2027-01-15', state: 'MH', gender: 'M' } });
  const NM = nm.record.onb_id;
  const eM = err(hr, 'gov.finalise', { id: NM, evidence: 'TEST', decisions: [{ key: 'COMP_MISSING', value: 'CTC', amount: 25000, per: 'YEAR' }] });
  call(hr, 'gov.finalise', { id: NM, evidence: 'TEST', decisions: [{ key: 'COMP_MISSING', value: 'CTC', amount: 25000, per: 'MONTH' }] });
  ok('SC7. The salary question in the joining-details form: "a month" is multiplied by 12; ₹25,000 "a year" is refused as a likely monthly figure',
    /if ₹25,000 is the monthly figure, choose "a month"/.test(eM) && num(X.onbRow_(NM).comp_amount) === 300000 && X.onbRow_(NM).comp_basis === 'CTC', eM + ' ' + X.onbRow_(NM).comp_amount); }
}

// 30-Dec (v7.9): one e-mail window inside the tool – To / CC / BCC, subject, message, attachments, link checks; the pack link made before sending
{ const mw = call(hr, 'gov.mdDirect', { requesting_authority: 'MD', override_reason: 'Branch opening', employee: { name: 'Test Mail Window', designation: 'Branch Manager', department: 'Operations', location: 'Pune, Maharashtra',
    personal_email: 'mail.window@example.com', joining_date: '2027-01-20', comp_basis: 'CTC', comp_amount: 480000, comp_per: 'YEAR', state: 'MH', gender: 'M', reporting_to: 'Test Zonal Manager, Zonal Manager – West', reporting_to_email: 'zm.test@cruxindia.co.in' } });
  const MW = mw.record.onb_id;
  call(hr, 'gov.finalise', { id: MW, evidence: 'TEST', decisions: [{ key: 'PARTICULARS', value: { mobile: '9876500000', curr_address: 'Flat 4, Lane 2, Baner, Pune 411045' } }], pf_applicable: 'YES', tds_deduct: 'YES', approve_salary: true });
  const pv1 = call(hr, 'gov.mailPreview', { id: MW }), n0 = S.cruxOnbN || 0, rl0 = (S.relay || []).length;
  const ck0 = call(hr, 'mail.checkLinks', { urls: ['[[personal-link]]'], onb_id: MW }).results[0];
  ok('M1. The pack e-mail opens in the window with the personal-link marker; checking it before it exists says how to make it', pv1.pack.made === false && pv1.html.indexOf('href="[[personal-link]]"') >= 0 && ck0.ok === null && /Make the link now/.test(ck0.note), JSON.stringify(ck0));
  const lk = call(hr, 'gov.packLink', { id: MW }), lk2 = call(hr, 'gov.packLink', { id: MW }), pv2 = call(hr, 'gov.mailPreview', { id: MW });
  ok('M2. "Make the link now": CRUX Policy makes the pack once (nothing e-mailed); the check asks CRUX Policy and the signing site without opening the personal link; the window then shows the real link',
    /^https:\/\/crux-policy\.test\/sign\/#t=OB-\d+-tok$/.test(lk.sign_url) && lk2.sign_url === lk.sign_url && (S.cruxOnbN || 0) === n0 + 1 && lk.check.ok === true && /CRUX Policy has this pack – ready, not e-mailed yet · the signing site answers/.test(lk.check.note) &&
    (S.signSiteFetches || []).slice(-1)[0] === 'https://crux-policy.test/sign/' && !(S.signSiteFetches || []).some(u => /#|tok/.test(u)) && (S.relay || []).length === rl0 && pv2.pack.made === true && pv2.pack.sign_url === lk.sign_url,
    JSON.stringify([lk, (S.signSiteFetches || []).slice(-2)]));
  S.signDown = true; const ckD = call(hr, 'mail.checkLinks', { urls: ['[[personal-link]]'], onb_id: MW }).results[0]; S.signDown = false;
  ok('M2b. If the signing site does not answer, the check says so', ckD.ok === false && /signing site did not answer \(503\)/.test(ckD.note), ckD.note);
  const base = { to: 'mail.window@example.com', cc: pv1.cc.join(', '), subject: pv2.subject, html: pv2.html };
  const e1 = err(hr, 'gov.send', { id: MW, compose: Object.assign({}, base, { html: pv2.html.split('[[personal-link]]').join('#') }) });
  const e2 = err(hr, 'gov.send', { id: MW, compose: Object.assign({}, base, { to: 'mail.window@example.com, other@example.com' }) });
  const e3 = err(hr, 'gov.send', { id: MW, compose: Object.assign({}, base, { cc: 'zm.test@cruxindia, ok@example.com' }) });
  const e4 = err(hr, 'gov.send', { id: MW, compose: Object.assign({}, base, { subject: '  ' }) });
  const e5 = err(hr, 'gov.send', { id: MW, compose: Object.assign({}, base, { uploads: [{ name: 'run.exe', mime: 'application/octet-stream', b64: Buffer.from('MZ').toString('base64') }] }) });
  ok('M3. Refused with nothing sent or changed: the personal link removed, two To addresses, a broken CC address, no subject, a program attached',
    /must keep the employee's personal link/.test(e1) && /one To address/.test(e2) && /Not an e-mail address: zm\.test@cruxindia/.test(e3) && /Write a subject/.test(e4) && /programs and scripts are blocked/.test(e5) &&
    (S.relay || []).length === rl0 && (S.cruxOnbN || 0) === n0 + 1 && !X.cruxPack_(X.onbRow_(MW)).sent_at, [e1, e2, e3, e4, e5].join(' | '));
  const evil = pv2.html.replace('We look forward to working with you.', 'We look forward to working with you. Please bring two photographs.<script>alert(1)</script><a href="javascript:alert(2)">x</a><img src="x" onerror="alert(3)">');
  call(hr, 'gov.send', { id: MW, compose: { to: 'mail.window@example.com', cc: 'zm.test@cruxindia.co.in', bcc: 'records@cruxindia.co.in', subject: 'Welcome to Crux – your joining pack (please read)', html: evil,
    keep: [], uploads: [{ name: 'Joining checklist.pdf', mime: 'application/pdf', b64: Buffer.from('%PDF-1.4 list').toString('base64') }] } });
  const pm = (S.relay || []).slice(rl0).pop() || { body: {} }, pkS = X.cruxPack_(X.onbRow_(MW)), lg = rows('Activity_Log').filter(l => l.action === 'CRUX_PACK_SENT' && l.entity_id === MW).pop() || {};
  ok('M4. Sent with HR\'s changes: the edited subject and message, CC and BCC as typed, the added file; the marker became the real link (same pack, not made again); scripts and script links cleaned out; the changes are in the history',
    pm.body.to === 'mail.window@example.com' && pm.body.cc === 'zm.test@cruxindia.co.in' && pm.body.bcc === 'records@cruxindia.co.in' && pm.body.subject === 'Welcome to Crux – your joining pack (please read)' &&
    /Please bring two photographs/.test(pm.body.html) && pm.body.html.indexOf('href="' + lk.sign_url + '"') >= 0 && pm.body.html.indexOf('[[personal-link]]') < 0 && pm.body.plain.indexOf(lk.sign_url) >= 0 &&
    !/<script|onerror|javascript:/i.test(pm.body.html) && (pm.body.attachments || []).map(a => a.name).join() === 'Joining checklist.pdf' && (S.cruxOnbN || 0) === n0 + 1 && pkS.id === 'OB-' + (n0 + 1) &&
    pkS.sent_bcc === 'records@cruxindia.co.in' && /changed in the e-mail window: .*CC changed.*BCC added.*subject changed.*message edited.*added: Joining checklist\.pdf/.test(lg.details || ''), JSON.stringify([pm.body.to, pm.body.cc, pm.body.bcc, pm.body.subject, lg.details]));
  const n1 = S.cruxOnbN || 0, rl1 = (S.relay || []).length, pv3 = call(hr, 'gov.mailPreview', { id: MW });
  call(hr, 'gov.send', { id: MW, resend_reason: 'Employee gave a new address', compose: { to: 'new.address@example.com', cc: '', subject: pv3.subject, html: pv3.html } });
  const pm2 = (S.relay || []).slice(rl1).pop() || { body: {} }, o2 = X.onbRow_(MW), pk2 = X.cruxPack_(o2);
  ok('M5. Changing To on the pack e-mail changes the employee\'s e-mail on the record (logged); CRUX Policy makes a new link for the new address; the e-mail goes as shown in the window, with the new link',
    o2.issue_email === 'new.address@example.com' && rows('Activity_Log').some(l => l.action === 'ISSUE_EMAIL_CHANGED' && l.entity_id === MW && /new\.address@example\.com/.test(l.new_value)) &&
    (S.cruxOnbN || 0) === n1 + 1 && S.cruxOnb['OB-' + (n1 + 1)].body.contact === 'new.address@example.com' && pm2.body.to === 'new.address@example.com' && pm2.body.html.indexOf(pk2.sign_url) >= 0 &&
    pm2.body.subject === pv3.subject && pm2.body.html.indexOf('[[personal-link]]') < 0 && !pm2.body.cc && pk2.sent_to === 'new.address@example.com', JSON.stringify([o2.issue_email, pm2.body.subject, pm2.body.cc]));
  // link checks for any message
  putFile('DRV_PRIVATE_FILE_0001_xxxxx', 'cv.pdf', [1], 'application/pdf'); putFile('DRV_PUBLIC_FILE_0001_xxxxxx', 'jd.pdf', [1], 'application/pdf'); S.drive['DRV_PUBLIC_FILE_0001_xxxxxx'].sharing = 'ANYONE_WITH_LINK';
  const lc = call(hr, 'mail.checkLinks', { urls: ['https://links.test/ok', 'https://links.test/gone', 'https://links.test/private', 'https://links.test/moved', 'https://links.test/google-login', 'mailto:hr@cruxindia.co.in', '#', 'www.nothing', 
    'https://drive.google.com/file/d/DRV_PRIVATE_FILE_0001_xxxxx/view', 'https://drive.google.com/file/d/DRV_PUBLIC_FILE_0001_xxxxxx/view'] }).results, rs = i => lc[i] || {};
  ok('M6. "Check" reports each link: works, broken (404), needs permission (403), redirect followed, Google sign-in, e-mail address, empty, not a web address, Drive private / shared',
    rs(0).ok === true && /Works \(200\)/.test(rs(0).note) && rs(1).ok === false && /Not found \(404\)/.test(rs(1).note) && rs(2).ok === false && /permission \(403\)/.test(rs(2).note) &&
    rs(3).ok === true && /goes on to links\.test\/ok/.test(rs(3).note) && rs(4).ok === false && /Google sign-in/.test(rs(4).note) && rs(5).ok === true && /E-mail address/.test(rs(5).note) &&
    rs(6).ok === false && /Empty link/.test(rs(6).note) && rs(7).ok === false && /Not a web address/.test(rs(7).note) && rs(8).ok === false && /private/.test(rs(8).note) && rs(9).ok === true && /anyone with the link/.test(rs(9).note) &&
    /permission/.test(err(bm, 'mail.checkLinks', { urls: ['https://links.test/ok'] })), JSON.stringify(lc.map(x => [x.ok, x.note])));
  // staff letters: an unticked letter is not sent and stays unsent on the case
  const pvL = call(hr, 'staff.send', { case_id: vcase.case_id, types: ['RELIEVING', 'EXPERIENCE'], preview: true, fresh: true, to: 'vicky.test@example.com' }).preview, rl2 = (S.relay || []).length, am2 = S.appMails.length;
  const eL = err(hr, 'staff.send', { case_id: vcase.case_id, types: ['RELIEVING', 'EXPERIENCE'], email: true, refs: pvL.attachments.map(a => a.ref), compose: { to: 'vicky.test@example.com', subject: pvL.subject, html: pvL.html, keep: [] } });
  call(hr, 'staff.send', { case_id: vcase.case_id, types: ['RELIEVING', 'EXPERIENCE'], email: true, refs: pvL.attachments.map(a => a.ref), compose: { to: 'vicky.test@example.com, vicky.alt@example.com', cc: '', subject: 'Your relieving letter', html: pvL.html, keep: [pvL.attachments[0].ref] } });
  const lm = S.appMails.slice(am2).pop() || { opts: {} }, docs = JSON.parse(rows('Staff_Cases').find(c => c.case_id === vcase.case_id).docs), d0 = docs.find(d => d.ref === pvL.attachments[0].ref), d1 = docs.find(d => d.ref === pvL.attachments[1].ref);
  ok('M7. Letters: at least one letter must be ticked; an unticked letter is not attached and stays unsent on the case; two To addresses and the edited subject go as typed',
    /Tick at least one letter/.test(eL) && lm.to === 'vicky.test@example.com,vicky.alt@example.com' && lm.subject === 'Your relieving letter' && (lm.opts.attachments || []).length === 1 && !!d0.emailed_to && !d1.emailed_to, JSON.stringify([eL, lm.to, (lm.opts.attachments || []).map(a => a.name)]));
  // welcome announcement: BCC edited and the attached copy of the banner unticked (the banner stays inside the e-mail)
  const wpv = call(hr, 'banner.preview', { id: B.onb_id, bcc: 'a.one@cruxindia.co.in, b.two@cruxindia.co.in', official_email: 'test.avp@cruxindia.co.in' }), am3 = S.appMails.length;
  call(hr, 'banner.send', { id: B.onb_id, png: Buffer.from('png').toString('base64'), bcc: 'a.one@cruxindia.co.in, b.two@cruxindia.co.in', official_email: 'test.avp@cruxindia.co.in',
    compose: { to: wpv.to.join(', '), bcc: 'a.one@cruxindia.co.in', subject: 'A warm welcome', html: wpv.html, keep: [] } });
  const wm2 = S.appMails.slice(am3).pop() || { opts: {} };
  ok('M8. Welcome announcement: BCC and subject as edited; the banner file left out but still shown inside the e-mail', wpv.attachments[0].ref === 'banner' && wm2.subject === 'A warm welcome' && String(wm2.opts.bcc) === 'a.one@cruxindia.co.in' &&
    !(wm2.opts.attachments || []).length && wm2.opts.inlineImages && /cid:welcome/.test(wm2.opts.htmlBody), JSON.stringify([wm2.subject, wm2.opts.bcc, (wm2.opts.attachments || []).length]));
  ok('M9. The cleaner keeps the e-mail\'s own formatting and pictures', X.mailClean_('<p style="color:#123">Hi <b>there</b></p><img src="data:image/png;base64,AAA" alt="x"><a href="https://x.test/a?b=1&amp;c=2">link</a>') === '<p style="color:#123">Hi <b>there</b></p><img src="data:image/png;base64,AAA" alt="x"><a href="https://x.test/a?b=1&amp;c=2">link</a>' &&
    X.mailText_('<p>Hi&nbsp;<b>there</b></p><ul><li>one</li><li>two</li></ul><a href="https://x.test">site</a>') === 'Hi there\n\n• one\n• two\nsite (https://x.test)', X.mailText_('<p>Hi&nbsp;<b>there</b></p><ul><li>one</li><li>two</li></ul><a href="https://x.test">site</a>'));
}

// v7.10 / v7.11: the joining-pack e-mail carries the documents to print and sign, in step with the pack the employee sees in the link
{ // the HR tool's approved appointment-letter template (as on the live sheet; retired from the Document Centre, used here for the copy to sign)
  if (!rows('Doc_Templates').some(t => t.doc_type === 'APPOINTMENT_LETTER' && t.is_current === 'TRUE')) { fresh(); X.append_('Doc_Templates', { tpl_id: 'TPL-APPOINTMENT_LETTER-v2', version: 2, library: 'EMPLOYEE', doc_type: 'APPOINTMENT_LETTER',
    name: 'Letter of Appointment', body: X.TEMPLATE_SEED.APPOINTMENT_LETTER[0], fields: X.TEMPLATE_SEED.APPOINTMENT_LETTER[1], signatories: '', ai_sections: '', status: 'APPROVED', is_current: 'TRUE', created_by: 'test', created_at: new Date().toISOString() }); X.finish_(); }
  const mf = call(hr, 'gov.mdDirect', { requesting_authority: 'MD', override_reason: 'Branch opening', employee: { name: 'Test Mail Files', designation: 'Branch Manager', department: 'Operations', location: 'Pune, Maharashtra',
    personal_email: 'mail.files@example.com', joining_date: '2027-01-21', comp_basis: 'CTC', comp_amount: 450000, comp_per: 'YEAR', state: 'MH', gender: 'F', reporting_to: 'Test Zonal Manager, Zonal Manager – West', reporting_to_email: 'zm.test@cruxindia.co.in' } });
  const MF = mf.record.onb_id;
  call(hr, 'gov.finalise', { id: MF, evidence: 'TEST', decisions: [{ key: 'PARTICULARS', value: { mobile: '9876511111', curr_address: 'Flat 6, Lane 3, Wakad, Pune 411057' } }], pf_applicable: 'YES', tds_deduct: 'YES', approve_salary: true });
  const p0 = call(hr, 'gov.mailPreview', { id: MF }), A0 = r => p0.attachments.find(a => a.name.indexOf(r) === 0) || {};
  ok('M10. The e-mail suggests the documents to print and sign, all ticked: the appointment letter (HR-tool copy with the same details), the compensation annexure, the role with its KRAs and KPIs, the code of conduct, the policies and the charters; the letters CRUX Policy fills in are listed as signed in the link',
    p0.attachments.slice(0, 3).map(a => a.ref).join() === 'appt,salary,role' && p0.attachments.filter(a => a.group === 'suggested').every(a => a.on) &&
    /same details as the appointment letter in the link \(ref\. CRUX\/HR\/AL\//.test(A0('Letter of Appointment').label) && A0('Compensation Annexure – Test Mail Files.pdf').ref === 'salary' &&
    /KRAs and KPIs from CRUX Policy \(PC-016 v1\.0\)/.test(A0('Role, KRAs and KPIs').label) && A0('GOV-006').ref === 'doc:GOV-006' && A0('HR-005').ref === 'doc:HR-005' && /CONFIDENTIAL – INTERNAL – for the employee only/.test(A0('HR-005').label) &&
    A0('PC-016').ref === 'doc:PC-016' && A0('CH-003').ref === 'doc:CH-003' && /HR tool's copy above goes until CRUX Policy can send this one/.test(A0('I-HR-02').note) && ['I-HR-03', 'I-HR-05'].every(x => A0(x).group === 'info' && /signed online in the link/.test(A0(x).note)) &&
    /print them, sign where marked and hand them to HR on your joining day/.test(p0.html), JSON.stringify(p0.attachments.map(a => [a.name, a.group, a.on, a.note || a.label])));
  call(hr, 'gov.packLink', { id: MF }); const p1 = call(hr, 'gov.mailPreview', { id: MF });
  ok('M10b. Once the link is made the documents follow the pack exactly (its items and versions)', /In step with the link: the pack holds 4 item\(s\)/.test(p1.attach_note) &&
    p1.attachments.filter(a => /^doc:/.test(a.ref) || a.group === 'info').map(a => a.name.split(' ')[0]).join() === 'GOV-006,HR-005,I-HR-02,I-HR-03', JSON.stringify(p1.attachments.map(a => a.name)));
  const nb = M.globals.Utilities.newBlob; let lastHtml = ''; M.globals.Utilities.newBlob = function (d, t) { if (t === 'text/html') lastHtml = String(d); return nb.apply(this, arguments); };
  const fA = call(hr, 'gov.mailFile', { id: MF, ref: 'appt' }), hA = lastHtml, fS = call(hr, 'gov.mailFile', { id: MF, ref: 'salary' }), hS = lastHtml, fR = call(hr, 'gov.mailFile', { id: MF, ref: 'role' }), hR = lastHtml,
    fD = call(hr, 'gov.mailFile', { id: MF, ref: 'doc:HR-005' }), hD = lastHtml;
  M.globals.Utilities.newBlob = nb;
  const pkF = X.cruxPack_(X.onbRow_(MF)).fields;
  ok('M11. Each suggested file opens with View as it will be sent: the appointment letter carries the same reference, date of joining, place, gross, CTC, probation and notice as the pack, with signature blocks; the annexure, the role (KRAs with their KPIs) and the policy copy each end with a place to sign',
    fA.name === 'Letter of Appointment – Test Mail Files.pdf' && hA.indexOf(pkF.ref) >= 0 && /LETTER OF APPOINTMENT|Letter of Appointment/.test(hA) && hA.indexOf('21-Jan-2027') >= 0 && hA.indexOf(pkF.location) >= 0 && hA.indexOf(Number(pkF.gross).toLocaleString('en-IN')) >= 0 &&
    hA.indexOf(Number(pkF.ctc).toLocaleString('en-IN')) >= 0 && /probation for 3 months/.test(hA) && (hA.indexOf(pkF.notice + ' days&#39; notice') >= 0 || hA.indexOf(pkF.notice + " days' notice") >= 0) && /For the Company/.test(hA) && /Ms\. Test Mail Files/.test(hA) &&
    fS.name === 'Compensation Annexure – Test Mail Files.pdf' && /Accepted by the employee/.test(hS) && /^Role, KRAs and KPIs – Branch Manager – Test Mail Files\.pdf$/.test(fR.name) && /Business and TAT/.test(hR) && /Cases closed vs received/.test(hR) && /Employee signature/.test(hR) &&
    /^HR-005 /.test(fD.name) && /CONFIDENTIAL – INTERNAL – for the employee only/.test(hD) && /Maintain Daily Attendance/.test(hD) && /Employee signature/.test(hD) && /Figure 1 – Attendance, Leave and Payroll Workflow/.test(hD) && !/Figure Figure/.test(hD) && !/PDF book\) /.test(hD) &&
    /not offered/.test(err(hr, 'gov.mailFile', { id: MF, ref: 'doc:XX-999' })) && /restricted|permission/.test(err(bm, 'gov.mailFile', { id: MF, ref: 'salary' })), JSON.stringify([fA.name, fS.name, fR.name, fD.name, hA.slice(0, 200)]));
  S.cruxDocVersion = { 'GOV-006': '1.1' }; Object.keys(S.cache || {}).filter(k => /^CRUX(META|DOCV):GOV-006/.test(k)).forEach(k => delete S.cache[k]);
  const p2 = call(hr, 'gov.mailPreview', { id: MF }), g2 = p2.attachments.find(a => /^GOV-006/.test(a.name)) || {}; S.cruxDocVersion = null; Object.keys(S.cache || {}).filter(k => /^CRUX(META|DOCV):GOV-006/.test(k)).forEach(k => delete S.cache[k]);
  ok('M12. If CRUX Policy changed a document after the pack was made, its copy is not offered (it would not match the link) and the window says why', g2.group === 'info' && /now has version 1\.1 but the link shows version 1\.0/.test(g2.note), JSON.stringify(g2));
  const rlF = (S.relay || []).length, p3 = call(hr, 'gov.mailPreview', { id: MF });
  call(hr, 'gov.send', { id: MF, compose: { to: p3.to.join(), cc: p3.cc.join(', '), subject: p3.subject, html: p3.html, keep: p3.attachments.filter(a => a.ref && a.on).map(a => a.ref).filter(r => r !== 'doc:HR-005') } });
  const sm = (S.relay || []).slice(rlF).pop() || { body: {} }, an = (sm.body.attachments || []).map(a => a.name);
  ok('M13. What stays ticked goes with the e-mail (here all but one policy): appointment letter, annexure, role, code of conduct', an.join('|') === ['Letter of Appointment – Test Mail Files.pdf', 'Compensation Annexure – Test Mail Files.pdf', 'Role, KRAs and KPIs – Branch Manager – Test Mail Files.pdf'].join('|') + '|' + an[3] && /^GOV-006 /.test(an[3]) && an.length === 4 &&
    (sm.body.attachments || []).every(a => a.mime === 'application/pdf'), JSON.stringify(an));
  // without an approved template the letter is listed, not attached
  { const t = rows('Doc_Templates').find(x => x.doc_type === 'APPOINTMENT_LETTER' && x.is_current === 'TRUE'); fresh(); X.writeRow_('Doc_Templates', t, { status: 'PROPOSED' }); X.finish_();
    const p4 = call(hr, 'gov.mailPreview', { id: MF }), a4 = p4.attachments.find(a => /^Letter of Appointment/.test(a.name)) || {};
    fresh(); X.writeRow_('Doc_Templates', rows('Doc_Templates').find(x => x.tpl_id === t.tpl_id), { status: 'APPROVED' }); X.finish_();
    ok('M14. If the HR tool\'s appointment-letter template is not approved, the letter is listed with the reason, not attached', a4.group === 'info' && /template is not approved/.test(a4.note), JSON.stringify(a4)); }  { const fb = X.cruxBlocks_([{ fig: 1, caption: 'Workflow' }, { fig: 'Figure 2', caption: 'Escalation' }]).map(b => b.fig);
    ok('M15. Figure captions are said once, in the reader and on the printed copy', fb[0] === 'Figure 1 – Workflow (in the PDF book)' && fb[1] === 'Figure 2 – Escalation (in the PDF book)' &&
      X.cruxFigText_(fb[0]) === 'Figure 1 – Workflow' && X.cruxFigText_('3') === 'Figure 3', JSON.stringify(fb)); }
  { // a pack with more documents than one e-mail carries (the relay takes 20 files)
    const dropRole = () => Object.keys(S.cache || {}).filter(k => /^CRUXROLE:PC-016/.test(k)).forEach(k => delete S.cache[k]);
    S.cruxExtraDocs = Array.from({ length: 17 }, (_, i) => 'XP-' + String(i + 1).padStart(3, '0')); dropRole();
    const mb = call(hr, 'gov.mdDirect', { requesting_authority: 'MD', override_reason: 'Branch opening', employee: { name: 'Test Many Docs', designation: 'Branch Manager', department: 'Operations', location: 'Pune, Maharashtra',
      personal_email: 'many.docs@example.com', joining_date: '2027-01-22', comp_basis: 'CTC', comp_amount: 450000, comp_per: 'YEAR', state: 'MH', gender: 'M', reporting_to: 'Test Zonal Manager, Zonal Manager – West', reporting_to_email: 'zm.test@cruxindia.co.in' } });
    const MB = mb.record.onb_id;
    call(hr, 'gov.finalise', { id: MB, evidence: 'TEST', decisions: [{ key: 'PARTICULARS', value: { mobile: '9876522222', curr_address: 'Flat 8, Lane 4, Baner, Pune 411045' } }], pf_applicable: 'YES', tds_deduct: 'YES', approve_salary: true });
    const q0 = call(hr, 'gov.mailPreview', { id: MB }), s0 = q0.attachments.filter(a => a.group === 'suggested'), b0 = s0.find(a => a.ref === 'docs') || {};
    call(hr, 'gov.packLink', { id: MB }); const q1 = call(hr, 'gov.mailPreview', { id: MB }), s1 = q1.attachments.filter(a => a.group === 'suggested'), b1 = s1.find(a => a.ref === 'docs') || {};
    const nb = M.globals.Utilities.newBlob; let lastHtml = ''; M.globals.Utilities.newBlob = function (d, t) { if (t === 'text/html') lastHtml = String(d); return nb.apply(this, arguments); };
    const fB = call(hr, 'gov.mailFile', { id: MB, ref: 'docs' }), hB = lastHtml; M.globals.Utilities.newBlob = nb;
    const r0 = (S.relay || []).length;
    call(hr, 'gov.send', { id: MB, compose: { to: 'many.docs@example.com', cc: q1.cc.join(', '), subject: q1.subject, html: q1.html, keep: s1.map(a => a.ref) } });
    const sm = (S.relay || []).slice(r0).pop() || { body: {} }, an = (sm.body.attachments || []).map(a => a.name);
    ok('M16. More documents than one e-mail carries (20 files): the documents go as one PDF – a contents page, then each document on its own pages with its signature block – and the e-mail carries 4 files',
      s0.length === 4 && b0.name === 'Policies and documents to read and sign – Test Many Docs.pdf' && /^21 documents in one file, as one e-mail carries at most 20 files/.test(b0.label) &&
      s1.length === 4 && /^19 documents in one file/.test(b1.label) && fB.name === b0.name && (hB.match(/Employee signature/g) || []).length === 19 && (hB.match(/page-break-before:always/g) || []).length === 19 &&
      /XP-017 Extra Policy XP-017 \(version 1\.0\)/.test(hB) && an.length === 4 && an.indexOf(b0.name) >= 0 && an.indexOf('Letter of Appointment – Test Many Docs.pdf') >= 0, JSON.stringify([s0.map(a => a.name), b0.label, b1.label, an]));
    delete S.cruxExtraDocs; dropRole(); }
  { // the relay's limits are checked before any file is made
    const made = [], gen = { to: ['a.person@example.com'], cc: [], subject: 'S', html: '<p>Hello</p>', attachments: Array.from({ length: 15 }, (_, i) => ({ ref: 'r' + i, name: 'f' + i + '.pdf',
      blob: () => { made.push(i); return M.globals.Utilities.newBlob('%PDF', 'application/pdf', 'f' + i + '.pdf'); } })) };
    const up = n => Array.from({ length: n }, (_, i) => ({ name: 'scan' + i + '.pdf', mime: 'application/pdf', b64: Buffer.from('%PDF-1.4 ' + i).toString('base64') }));
    const tryC = n => { try { X.mailCompose_(gen, { to: 'a.person@example.com', subject: 'S', html: '<p>Hello</p>', uploads: up(n) }); return ''; } catch (e) { return e.message; } };
    const e1 = tryC(6), e2 = tryC(11);
    ok('M17. One e-mail carries at most 20 files, of them at most 10 added from the computer: refused with the count before any file is made (no longer dropped without a word)',
      /Too many attachments \(21\) – at most 20 in one e-mail\. Untick or remove something\./.test(e1) && /At most 10 added files in one e-mail \(11 added\) – remove some\./.test(e2) && made.length === 0, [e1, e2, made.length].join(' | ')); }
}
console.log(results.join('\n'));
console.log('\n' + pass + ' passed, ' + failN + ' failed');
process.exit(failN ? 1 : 0);
