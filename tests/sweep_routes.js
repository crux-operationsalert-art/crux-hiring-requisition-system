/* Sweep: call every API route with empty arguments as (a) a new requester, (b) HR, (c) Admin.
   Flags: routes a requester can use that change data; crude JS errors (TypeError etc.) shown to users. Usage: node tests/sweep_routes.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const M = require('./mocks');
const SRC = path.join(__dirname, '..', 'src');
const order = ['Config', 'Database', 'Auth', 'DriveService', 'RequestService', 'ApprovalService', 'UndertakingService', 'LifecycleService', 'ReceivableService', 'JDService', 'JDPoster', 'RateCardService',
  'EmailService', 'MailInService', 'NudgeService', 'GovSeeds', 'GovDocs', 'RoleDesign', 'GovKit', 'Banner', 'PeopleService', 'HireSync', 'Signatures', 'CandidateService', 'DigestService', 'StatutoryService', 'CharterService', 'GovernanceService', 'CruxPolicy', 'GovRollout', 'AdminService', 'MigrationService', 'BackupService', 'ReportService', 'AiService', 'DocSeeds', 'DocRender', 'DocCentreService', 'OnboardingService', 'ChargeService', 'Code'];
const code = order.map(f => fs.readFileSync(path.join(SRC, f + '.gs'), 'utf8')).join('\n') +
  '\nglobalThis.__x = { API_, govSignatory_, digestItems_, digestSend_, props_, processMailQueue_, staffRekey_, staffKey_, staffStatusOf_, staffLetterMarkup_, bannerSave_, reqSyncFromOnb_, roleFamily_, designFromFamily_, kitAddress_, kitEmailProblem_, kitFileName_, govScorecard_2: govScorecard_, govAppointmentMarkup_, govSopMarkup_, govCndaMarkup_, govAssetFormMarkup_, govSigs_, govKit_, designOf_, designProblems_, govAudit_ : govAudit_, api, setup, readAll_, DB_, withLock_, append_, now_, API_, findById_, settings_, writeRow_, queueJobs_, finish_, markupToDocx_, chargeStateOn_, salaryCompute_, statSeed_, govAudit_, onbRow_, govApplyPendingOptions_, govScorecard_, jdPosterHtml_, jdPosterForOnb_ };';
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

const routes = Object.keys(X.API_ || {});
const req2 = login('new.person@cruxindia.co.in', 'New Person');
const crude = /TypeError|ReferenceError|is not a function|Cannot read|undefined is not|of undefined|of null|is not defined|Unexpected token|JSON/;
const out = { reqOk: [], crude: [], richOk: [] };
const first = (t, k) => (rows(t)[0] || {})[k] || 'X';
const rich = { id: first('Requests', 'req_id'), req_id: first('Requests', 'req_id'), onb_id: first('Onboarding', 'onb_id'), onbId: first('Onboarding', 'onb_id'), cand_id: first('Candidates', 'cand_id'),
  jd_id: first('JD_Library', 'jd_id'), charter_id: first('Position_Charters', 'charter_id'), doc_id: first('HR_Documents', 'doc_id'), pkg_id: first('Doc_Packages', 'pkg_id'), key: 'staff', email: 'someone@cruxindia.co.in',
  text: 'x', reason: 'x', note: 'x', comments: 'x', decision: 'APPROVED', status: 'APPROVED', name: 'x', value: 'x', data: {}, profile: {}, t: 'x', c: { clause_key: 'X', text: 'x' }, rows: [{ scope: 'X', metric: 'm', value: 1 }],
  employee: { name: 'X', designation: 'Y' }, input: {}, design: {}, a: {}, file: { name: 'a.pdf', mime: 'application/pdf', base64: 'JVBERi0x' } };

const SKIP = ['auth.signOut'];
['requester', 'hr', 'admin'].forEach(role => {
  const tok = role === 'requester' ? req2 : role === 'hr' ? hr : admin;
  routes.filter(r => SKIP.indexOf(r) < 0).forEach(r => {
    fresh(); let res; try { res = JSON.parse(X.api(tok, r, {})); } catch (e) { res = { ok: false, error: 'THROWN ' + e.message }; } drain();
    if (role === 'requester' && res.ok && X.API_[r].w) out.reqOk.push(r);
    if (!res.ok && crude.test(res.error || '')) out.crude.push(role + ' ' + r + ' → ' + String(res.error).slice(0, 140));
  });
});
routes.filter(r => SKIP.indexOf(r) < 0 && X.API_[r].w).forEach(r => { fresh(); let res; try { res = JSON.parse(X.api(req2, r, JSON.parse(JSON.stringify(rich)))); } catch (e) { res = { ok: false, error: 'THROWN ' + e.message }; } drain();
  if (!res.ok) { out.errs = out.errs || {}; const k = String(res.error).slice(0, 70); (out.errs[k] = out.errs[k] || []).push(r); }
  if (res.ok) out.richOk.push(r); else if (crude.test(res.error || '')) out.crude.push('requester(rich) ' + r + ' → ' + String(res.error).slice(0, 140)); });
Object.keys(out.errs || {}).forEach(k => console.log(out.errs[k].length + '× ' + k + '  [' + out.errs[k].slice(0, 6).join(' ') + ']'));
console.log('Write routes a brand-new requester could call with real record ids:\n  ' + out.richOk.join(' '));
console.log('Write routes a brand-new requester can call successfully with no arguments:\n  ' + out.reqOk.join(' '));
console.log('\nCrude errors (' + out.crude.length + '):\n' + out.crude.join('\n'));
