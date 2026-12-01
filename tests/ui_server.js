/* Local UI test server: runs the real backend on in-memory mocks and serves the real frontend with a
   google.script.run shim. Usage: node tests/ui_server.js 8765   (then open http://localhost:8765/?as=bm) */
const fs = require('fs'), path = require('path'), vm = require('vm'), http = require('http');
const M = require('./mocks');
const SRC = path.join(__dirname, '..', 'src');
const order = ['Config', 'Database', 'Auth', 'DriveService', 'RequestService', 'ApprovalService', 'UndertakingService', 'LifecycleService', 'ReceivableService', 'JDService', 'RateCardService', 'EmailService', 'AdminService', 'MigrationService', 'BackupService', 'ReportService', 'AiService', 'DocSeeds', 'DocRender', 'DocCentreService', 'OnboardingService', 'ChargeService', 'Code'];
const ctx = vm.createContext(Object.assign({ console: { log() { }, error() { }, warn() { } }, Buffer, URL }, M.globals));
vm.runInContext(order.map(f => fs.readFileSync(path.join(SRC, f + '.gs'), 'utf8')).join('\n') + '\nglobalThis.__x = { api, setup, DB_, queueJobs_, finish_ };', ctx);
const X = ctx.__x, S = M.state, CID = 'test-client';
const fresh = () => Object.assign(X.DB_, { cache: {}, ss: null, ssId: '', head: {}, pending: {}, dirty: {}, props: null, locked: false, actor: null });
const api = (tok, m, a) => { fresh(); const out = X.api(tok, m, JSON.parse(JSON.stringify(a || {}))); fresh(); if (S.props.JOBS) { X.queueJobs_(); X.finish_(); } return out; };
const call = (tok, m, a) => { const r = JSON.parse(api(tok, m, a)); if (!r.ok) throw new Error(m + ': ' + r.error); return r.data; };
let n = 500; const T = {};
function login(key, email, name) {
  const c = { aud: CID, iss: 'accounts.google.com', exp: 9e9, email_verified: 'true', sub: String(++n), email: email, name: name, nonce: call('', 'auth.start').nonce };
  T[key] = call('', 'auth.signIn', { idToken: 'h.' + Buffer.from(JSON.stringify(c)).toString('base64url') + '.s' }).token;
}
S.props.GIS_CLIENT_ID = CID; S.props.GEMINI_API_KEY = 'TEST-KEY'; X.setup();
login('admin', 'operations.alert@cruxindia.co.in', 'Ops Admin');
const A = T.admin, set = (k, v) => call(A, 'admin.settingSave', { key: k, value: v });
set('HR_EMAIL', 'hr@cruxindia.co.in'); set('HR_EMAIL_CONFIRMED', 'TRUE'); set('EMAIL_ENABLED', 'TRUE'); set('FINANCE_EMAILS', 'finance@cruxindia.co.in');
call(A, 'admin.lookupSave', { row: { category: 'ROUTING', value: 'Operations', parent: '*', label: 'dh.ops@cruxindia.co.in', extra: 'alt.ops@cruxindia.co.in' } });
call(A, 'admin.lookupSave', { row: { category: 'ROUTING', value: 'Business Associates', parent: '*', label: 'dh.ops@cruxindia.co.in' } });
call(A, 'rate.save', { rate: { category: 'Executive', grade_slab: 'Slab A – Entry / Executive', fee: 15000, tax_pct: 18, effective_from: '2026-01-01', expenses: 'Ads at actuals', payment_terms: '15 days' } });
login('hr', 'hr@cruxindia.co.in', 'HR Team'); login('fin', 'finance@cruxindia.co.in', 'Finance Team'); login('dh', 'dh.ops@cruxindia.co.in', 'Ops Head');
login('bm', 'branch.pune@cruxindia.co.in', 'Pune BM'); login('ba', 'ba.partner@gmail.com', 'Sai Partner'); login('newbie', 'new.user@gmail.com', 'New User');
const prof = { name: 'X', mobile: '9822012345', city: 'Pune', state: 'Maharashtra', employee_code: 'C1', designation: 'Branch Manager', department: 'Operations', location: 'Pune', zone: 'West', reporting_manager_email: 'zonal.west@cruxindia.co.in' };
['admin', 'hr', 'fin', 'dh', 'bm'].forEach(k => call(T[k], 'me.saveProfile', { profile: Object.assign({ user_type: ['admin', 'hr', 'fin'].indexOf(k) >= 0 ? 'CRUX_STAFF' : 'CRUX_BM' }, prof, { name: k.toUpperCase() + ' User' }) }));
call(T.ba, 'me.saveProfile', { profile: { user_type: 'BA_PARTNER', name: 'Sai Partner', mobile: '9876543210', city: 'Nagpur', state: 'Maharashtra', ba_firm: 'Sai Associates', designation: 'Proprietor', ba_location: 'Nagpur Unit 2', address: 'MG Road' } });

const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
const shim = `<script>window.google = { script: { run: (function () { function mk(ok, ko) { return { withSuccessHandler: f => mk(f, ko), withFailureHandler: f => mk(ok, f),
  api: (t, m, a) => fetch('/api', { method: 'POST', body: JSON.stringify({ t: t, m: m, a: a }) }).then(r => r.text()).then(s => ok && ok(s)).catch(e => ko && ko(e)) }; } return mk(); })() } };</script>`;
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (req.method === 'POST' && u.pathname === '/api') { let b = ''; req.on('data', c => b += c); req.on('end', () => { const p = JSON.parse(b); res.end(api(p.t, p.m, p.a)); }); return; }
  if (u.pathname === '/mails') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify(S.mails)); }
  if (u.pathname === '/token') return res.end(T[u.searchParams.get('as')] || '');
  const boot = JSON.stringify({ clientId: CID, appName: 'Crux', ready: true, page: u.searchParams.get('page') || '', id: u.searchParams.get('id') || '', t: u.searchParams.get('t') || '' });
  const tok = T[u.searchParams.get('as')] || '';
  let html = read('Index.html').replace("<?!= include('CSS'); ?>", read('CSS.html')).replace('<script src="https://accounts.google.com/gsi/client" async defer></script>', '')
    .replace('<?!= boot ?>', boot).replace("<?!= include('JavaScript'); ?>", shim + `<script>try{sessionStorage.setItem('crux_tok', ${JSON.stringify(tok)})}catch(e){}</script>` + read('JavaScript.html'));
  res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(html);
}).listen(Number(process.argv[2] || 8765), () => console.log('UI test server ready'));
