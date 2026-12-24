/**
 * CruxPolicy.gs — the link to CRUX Policy, the company's policy system.
 *
 * CRUX Policy is the source of every role's KRAs and KPIs, and it makes the joining pack (role documents, appointment
 * letter, confidentiality undertaking, conflict-of-interest declaration; training comes first).
 *
 * Address: the setting CRUX_POLICY_API_URL.
 * Key: only the Script property CRUX_API_KEY. Admin pastes it once in Admin › Settings › CRUX Policy link; it is never
 * sent back to a browser and never written to a sheet, a log or an e-mail. (The editor's Script properties page is
 * read-only once a project has more than 50 properties, so the key cannot be added there.)
 */
var CRUX_KEY_PROP_ = 'CRUX_API_KEY', CRUX_META_PROP_ = 'CRUX_LINK';
/** Where new joining packs come from until Admin chooses (Admin › Settings › CRUX Policy link). */
var CRUX_SOURCE_DEFAULT_ = 'HR_TOOL';
function cruxSource_() { return String(setting_('JOINING_KIT_SOURCE', CRUX_SOURCE_DEFAULT_)).toUpperCase() === 'CRUX_POLICY' ? 'CRUX_POLICY' : 'HR_TOOL'; }

function cruxUrl_() { return String(setting_('CRUX_POLICY_API_URL') || allProps_()['CRUX_API_URL'] || '').trim().replace(/\/+$/, ''); }
function cruxKey_() { return String(allProps_()[CRUX_KEY_PROP_] || '').trim(); }
function cruxReady_() { return !!(cruxUrl_() && cruxKey_()); }
/** Link status kept in one Script property: when the key was saved and by whom, the last test, the last roles sync. */
function cruxMeta_() { return J_(allProps_()[CRUX_META_PROP_] || '', {}) || {}; }
function cruxMetaPut_(patch) {
  const m = Object.assign(cruxMeta_(), patch);
  props_().setProperty(CRUX_META_PROP_, JSON.stringify(m)); DB_.props = null;
  return m;
}

/** One request to CRUX Policy. path: '/ping', '/roles/PC-024', '/onboarding', … Errors are plain language and never carry the key. */
function cruxCall_(method, path, body) {
  const base = cruxUrl_(), key = cruxKey_();
  if (!base || !key) throw new Error('CRUX Policy is not connected yet – Admin adds its address and key in Admin › Settings › CRUX Policy link.');
  const o = { method: String(method || 'get').toLowerCase(), muteHttpExceptions: true, followRedirects: true, headers: { 'x-api-key': key, Accept: 'application/json' } };
  if (body !== undefined && body !== null) { o.contentType = 'application/json'; o.payload = JSON.stringify(body); }
  let res;
  try { res = UrlFetchApp.fetch(base + path, o); } catch (e) { throw new Error('CRUX Policy could not be reached: ' + String(e.message || e).split(key).join('…').slice(0, 200)); }
  const code = res.getResponseCode(), data = J_(String(res.getContentText() || ''), null);
  const why = data && (data.error || data.message) ? ': ' + String(data.error || data.message).slice(0, 200) : '';
  if (code === 401 || code === 403) throw new Error('CRUX Policy did not accept the key (HTTP ' + code + why + '). Paste the current key in Admin › Settings › CRUX Policy link.');
  if (code === 404) { const e = new Error('CRUX Policy has no ' + path.replace(/^\//, '').replace(/\?.*$/, '') + ' (HTTP 404' + why + ').'); e.code = 404; throw e; }
  if (code < 200 || code >= 300) throw new Error('CRUX Policy answered HTTP ' + code + why + '.');
  if (!data || typeof data !== 'object') throw new Error('CRUX Policy did not answer with data – check the API address.');
  return data;
}

/** What Admin › Settings shows. Never includes the key. */
function cruxStatus_(ctx) {
  requireRole_(ctx, ['HR', 'ADMIN']);
  const m = cruxMeta_();
  return { url: cruxUrl_(), key_set: !!cruxKey_(), key_saved_at: m.key_saved_at || '', key_saved_by: m.key_saved_by || '', test: m.test || null,
    roles: { count: num_(m.roles_count), synced_at: m.roles_synced_at || '', hash: m.roles_hash || '' }, source: cruxSource_(), can_edit: has_(ctx, 'ADMIN') };
}

/** Admin saves the address and/or the key, then the link is tested. a: { url, key } – a blank key keeps the saved one. */
function cruxConnect_(ctx, a) {
  requireRole_(ctx, ['ADMIN']);
  a = a || {};
  const hasUrl = a.url !== undefined && a.url !== null, url = String(hasUrl ? a.url : '').trim().replace(/\/+$/, ''), key = String(a.key || '').trim();
  if (hasUrl && url && !/^https:\/\/[^\s"'<>]+$/i.test(url)) throw new Error('The API address must start with https:// and have no spaces.');
  if (key && (/\s/.test(key) || key.length < 12 || key.length > 500)) throw new Error('That does not look like the API key – paste it again, without spaces.');
  if (!hasUrl && !key) throw new Error('Nothing to save.');
  withLock_(() => {
    if (hasUrl && url !== String(setting_('CRUX_POLICY_API_URL') || '')) putSetting_(ctx, 'CRUX_POLICY_API_URL', url, CRUX_URL_DESC_);
    if (key) {
      props_().setProperty(CRUX_KEY_PROP_, key); DB_.props = null;
      cruxMetaPut_({ key_saved_at: now_(), key_saved_by: ctx.email });
      audit_(ctx, 'CRUX_KEY_SAVED', 'System', 'CRUX_POLICY', '', 'api_key', '', '(hidden)', 'CRUX Policy API key saved in Script properties (not shown anywhere)');
    }
  });
  return cruxTest_(ctx);
}
var CRUX_URL_DESC_ = 'Address of the CRUX Policy API (set in Admin › Settings › CRUX Policy link). The key is kept in Script properties, never here.';

/** Ping CRUX Policy and refresh the roles list. Never throws for a failed link – the result says what failed. */
function cruxTest_(ctx) {
  requireRole_(ctx, ['HR', 'ADMIN']);
  const t0 = Date.now(), out = { at: now_(), by: ctx.email, ok: false };
  try {
    const p = cruxCall_('get', '/ping');
    out.ping = { roles_built: p.roles_built === undefined ? '' : p.roles_built, roles_hash: p.roles_hash || '', documents_updated: p.documents_updated || '' };
    out.ms = Date.now() - t0;
    try { out.roles = cruxSyncRoles_(ctx, p.roles_hash).count; out.ok = true; }
    catch (e) { out.note = 'The link works, but the roles list could not be read: ' + String(e.message || e).slice(0, 250); }
  } catch (e) { out.note = String(e.message || e).slice(0, 300); }
  cruxMetaPut_({ test: out });
  audit_(ctx, 'CRUX_TEST', 'System', 'CRUX_POLICY', '', 'link', '', out.ok ? 'OK' : 'FAILED', out.ok ? out.roles + ' roles' : out.note);
  return cruxStatus_(ctx);
}

/** Copy CRUX Policy's roles list into the Policy_Roles tab (replaced as a whole; CRUX Policy stays the source). */
function cruxSyncRoles_(ctx, hash) {
  const d = cruxCall_('get', '/roles'), list = Array.isArray(d.roles) ? d.roles : Array.isArray(d) ? d : null;
  if (!list) throw new Error('CRUX Policy returned no roles list.');
  const at = now_(), js = v => (v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)).slice(0, 45000);
  const rows = list.filter(r => r && r.id).map(r => ({ role_id: String(r.id), title: js(r.title), aliases: js(r.aliases), department: js(r.department), department_name: js(r.department_name),
    reports_to: js(r.reports_to), kras: js(r.kras), kpis: js(r.kpis), processes: js(r.processes), book: js(r.book), field: js(r.field), synced_at: at, roles_hash: js(hash || d.roles_hash) }));
  withLock_(() => {
    const head = headers_('Policy_Roles'), sh = sheet_('Policy_Roles'), last = sh.getLastRow();
    if (last > 1) sh.getRange(2, 1, last - 1, Math.max(1, sh.getLastColumn())).clearContent();
    if (rows.length) { const rg = sh.getRange(2, 1, rows.length, head.length); rg.setNumberFormat('@'); rg.setValues(rows.map(o => rowFromObj_(head, o))); }
    invalidate_('Policy_Roles'); DB_WRITES_++;
  });
  cruxMetaPut_({ roles_synced_at: at, roles_hash: hash || d.roles_hash || '', roles_count: rows.length });
  return { count: rows.length };
}

/* ======================= A hire's role and joining pack from CRUX Policy ======================= */
function cruxPack_(o) { return J_(o && o.crux_pack, {}) || {}; }
function cruxLegacySent_(onbId) {
  return readAll_('Doc_Packages').some(p => p.onb_id === onbId && p.audience === 'EMPLOYEE' && p.email_status === 'SENT' && (J_(p.readiness, {}) || {}).source !== 'CRUX_POLICY');
}
/**
 * The pack comes from CRUX Policy when the link is set up, Admin has not switched JOINING_KIT_SOURCE back to HR_TOOL,
 * the hire is a Company employee (not paid by a BA) and no HR-tool joining kit was already e-mailed to them
 * (those hires finish on the kit they received). A hire whose CRUX pack went out stays on CRUX Policy.
 */
function cruxMode_(o) {
  if (!o || o.kind !== ONB_KIND.EMPLOYEE || o.payroll === 'BA') return false;
  if (cruxPack_(o).sent_at) return true;
  if (cruxSource_() !== 'CRUX_POLICY' || !cruxReady_()) return false;
  return !cruxLegacySent_(o.onb_id);
}

function cruxRoles_() { try { return readAll_('Policy_Roles'); } catch (e) { return []; } }
function cruxNorm_(s) { return String(s || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); }
function cruxAliases_(r) { const a = J_(r.aliases, null); return (Array.isArray(a) ? a : String(r.aliases || '').split(/[,;]/)).map(cruxNorm_).filter(Boolean); }
/** The CRUX Policy role for a designation: exact title, then an alias; otherwise the closest title, offered only as a suggestion. */
function cruxRoleMatch_(designation) {
  const roles = cruxRoles_(), d = cruxNorm_(designation);
  if (!d || !roles.length) return null;
  let r = roles.find(x => cruxNorm_(x.title) === d); if (r) return { role_id: r.role_id, title: r.title, how: 'title' };
  r = roles.find(x => cruxAliases_(x).indexOf(d) >= 0); if (r) return { role_id: r.role_id, title: r.title, how: 'alias' };
  const dw = d.split(' ').filter(w => w.length > 1);
  const score = x => { const tw = cruxNorm_(x.title).split(' ').filter(w => w.length > 1); return dw.filter(w => tw.indexOf(w) >= 0).length / Math.max(dw.length, tw.length, 1); };
  const best = roles.map(x => ({ x: x, s: score(x) })).sort((a, b) => b.s - a.s)[0];
  return best && best.s >= 0.5 ? { role_id: best.x.role_id, title: best.x.title, how: 'similar', score: Math.round(best.s * 100) / 100 } : null;
}
/** The role this hire's pack uses: HR's choice, else an exact title or alias match (a "similar" match waits for HR). */
function cruxRoleFor_(o) {
  if (o.crux_role_id) {
    const r = cruxRoles_().find(x => x.role_id === o.crux_role_id);
    return { role_id: o.crux_role_id, title: r ? r.title : ((cruxPack_(o).role || {}).title || o.crux_role_id), department: r ? r.department_name || r.department : '', how: 'chosen', missing: !r };
  }
  const m = cruxRoleMatch_(o.designation);
  if (!m || m.how === 'similar') return null;
  const r = cruxRoles_().find(x => x.role_id === m.role_id) || {};
  return Object.assign(m, { department: r.department_name || r.department || '' });
}
/** Full role from CRUX Policy (purpose, KRAs, KPIs, what is signed at joining). Cached for six hours per roles version. */
function cruxRoleDetail_(roleId) {
  const key = 'CRUXROLE:' + roleId + ':' + String(cruxMeta_().roles_hash || '').slice(0, 40), c = CacheService.getScriptCache();
  const hit = c.get(key); if (hit) return J_(hit, null);
  const d = cruxCall_('get', '/roles/' + encodeURIComponent(roleId)), role = d.role && typeof d.role === 'object' ? d.role : d;
  try { const s = JSON.stringify(role); if (s.length < 95000) c.put(key, s, 21600); } catch (e) { /* not cached */ }
  return role;
}
function cruxText_(x) { return typeof x === 'string' ? x : x && typeof x === 'object' ? String(x.title || x.name || x.text || x.label || x.id || '') : String(x === undefined || x === null ? '' : x); }
/** The role as the browser shows it: read-only, exactly as CRUX Policy gives it. */
function cruxRoleView_(d) {
  d = d || {}; const arr = v => Array.isArray(v) ? v : [], j = d.joining || {};
  return { id: str_(d.id, 40), title: str_(d.title, 200), department: str_(d.department_name || d.department, 120), reports_to: cruxText_(d.reports_to).slice(0, 120), purpose: str_(d.purpose, 3000),
    responsibilities: arr(d.responsibilities).slice(0, 60).map(x => cruxText_(x).slice(0, 600)),
    kras: arr(d.kras).slice(0, 30).map((k, i) => ({ n: k && k.n !== undefined ? k.n : i + 1, title: str_(k && k.title, 300), desc: str_(k && k.desc, 1500), kpis: arr(k && k.kpis).slice(0, 30) })),
    kpis: arr(d.kpis).slice(0, 80).map((k, i) => ({ n: k && k.n !== undefined ? k.n : i + 1, text: cruxText_(k).slice(0, 800) })),
    joining: { sign_docs: arr(j.sign_docs).map(cruxText_).filter(Boolean), instruments: arr(j.instruments).map(cruxText_).filter(Boolean), training: arr(j.training).map(cruxText_).filter(Boolean), courses: arr(j.courses).map(cruxText_).filter(Boolean) } };
}

/** Step 6 on the hire page: the role, a suggestion when the designation has no exact match, the list to choose from, and the KRAs/KPIs. */
function cruxRoleGet_(ctx, a) {
  govReq_(ctx);
  const o = onbRow_(a.id), cur = cruxRoleFor_(o), sug = cur ? null : cruxRoleMatch_(o.designation), pk = cruxPack_(o);
  const out = { mode: cruxMode_(o), designation: o.designation, current: cur, suggestion: sug, detail: null, error: '', sent: !!pk.sent_at,
    options: cruxRoles_().map(r => ({ role_id: r.role_id, title: r.title, department: r.department_name || r.department })).sort((x, y) => String(x.title).localeCompare(String(y.title))) };
  if (pk.sent_at && pk.role && (!cur || pk.role.id === cur.role_id)) { out.detail = pk.role; out.snapshot_at = pk.sent_at; }
  else if (cur && !cur.missing) { try { out.detail = cruxRoleView_(cruxRoleDetail_(cur.role_id)); } catch (e) { out.error = String(e.message || e); } }
  return out;
}
/** HR picks (or confirms) the CRUX Policy role for this hire. After the pack went out a reason is needed – the pack is then sent again. */
function cruxRoleSet_(ctx, a) {
  govReq_(ctx);
  const id = str_(a.role_id, 40), why = str_(a.reason, 300);
  withLock_(() => {
    const o = onbRow_(a.id), r = cruxRoles_().find(x => x.role_id === id);
    if (!r) throw new Error('That role is not in the CRUX Policy list – refresh the list in Admin › Settings › CRUX Policy link.');
    const pk = cruxPack_(o);
    if (pk.sent_at && (pk.role || {}).id !== id && !why) throw new Error('The joining pack already went out with ' + ((pk.role || {}).title || 'another role') + '. Give the reason for the change – the pack then has to be sent again.');
    writeRow_('Onboarding', o, { crux_role_id: id, updated_at: now_() });
    audit_(ctx, 'CRUX_ROLE_SET', 'Onboarding', o.onb_id, o.req_id, 'crux_role', o.crux_role_id || '', id + ' – ' + r.title, why || 'CRUX Policy role for the designation "' + o.designation + '"');
  });
  return cruxRoleGet_(ctx, { id: a.id });
}

/* ---------------- Readiness: what the pack needs (the same shape as the HR-tool kit's readiness, so the joining-details form works unchanged) ---------------- */
function cruxChecks_(o) {
  const P = govPart_(o), em = kitEmailProblem_(o.issue_email || o.personal_email || o.official_email), role = cruxRoleFor_(o);
  const sal = salCurrent_(o.onb_id), r = sal ? J_(sal.result, null) : null, rc = r ? r.reconciliation || {} : {}, inp = sal ? J_(sal.inputs, {}) : {};
  const sg = govSignatory_(o), open = govDisc_(o).filter(x => !x.resolved && x.blocking);
  const pin = a => /\b\d{6}\b/.test(String(a || '').replace(/\s(?=\d{3}\b)/g, ''));
  const partM = [em && 'personal e-mail – ' + em, !str_(P.mobile) && 'mobile', !str_(P.curr_address) && 'current address', str_(P.curr_address) && !pin(P.curr_address) && 'current address has no PIN code'].filter(Boolean);
  const posM = [!govPlace_(o) && 'place of work', !(o.joining_date && o.joining_date_status === 'CONFIRMED') && 'confirmed date of joining'].filter(Boolean);
  const compP = !r ? ['no salary structure'] : [sal.status !== 'APPROVED' && 'structure v' + sal.version + ' not approved', o.comp_status === 'CONFLICT' && 'compensation basis not confirmed',
    !(rc.check_ctc && rc.check_net && rc.check_components) && 'structure does not reconcile', Math.abs(Math.round(num_(r.gross_monthly) * 12) - Math.round(num_(r.gross_annual))) > 1 && 'monthly × 12 ≠ annual'].filter(Boolean);
  const sug = role ? null : cruxRoleMatch_(o.designation);
  const C = [
    ['ROLE', 'Role in CRUX Policy (its KRAs and KPIs go into the pack)', !!(role && !role.missing), !role ? (sug ? 'confirm the suggested role ' + sug.title : 'no CRUX Policy role matches "' + o.designation + '" – choose one') : 'role ' + role.role_id + ' is no longer in CRUX Policy – choose again'],
    ['PARTICULARS', 'Employee details for the pack (personal e-mail, mobile, current address with PIN)', !partM.length, partM.join('; ')],
    ['POSITION', 'Place of work and confirmed date of joining', !posM.length, posM.join('; ')],
    ['COMP', 'Salary approved and reconciled', !compP.length, compP.join('; ')],
    ['PFTDS', 'PF and TDS choices recorded', !!r && !!(r.options && r.options.pf_applicable && r.options.tds_deduct) && !!str_(inp.pf_applicable) && !!str_(inp.tds_deduct), 'PF/TDS choice not recorded'],
    ['SIGNATORY', 'Company representative named in the pack (name and designation)', !!(sg.name && sg.designation), 'choose who signs for the Company'],
    ['OPEN', 'No unresolved blocking issues', !open.length, open.map(x => x.key).join(', ')]
  ].map(c => ({ key: c[0], label: c[1], ok: !!c[2], note: c[2] ? '' : c[3] || 'not met' }));
  return { score: C.filter(c => c.ok).length, max: C.length, checks: C, warnings: [], tier: '', kit: ['CRUX_PACK'], crux: true };
}
function cruxReadiness_(o) {
  const audit = cruxChecks_(o), fail = k => audit.checks.some(c => c.key === k && !c.ok), note = k => (audit.checks.find(c => c.key === k) || {}).note || '';
  const recipient = o.issue_email || o.personal_email || '';
  const sal = salCurrent_(o.onb_id), inp = sal ? J_(sal.inputs, {}) : {};
  const decisions = govDisc_(o).filter(d => !d.resolved && d.blocking).map(d => govDecisionFor_(o, d));
  const salOpt = sal ? { key: 'SAL_OPTIONS', type: 'sal_options', text: 'Provident Fund and TDS for this employee.', pf: str_(inp.pf_applicable).toUpperCase() || ((J_(sal.result, {}).pf || {}).applies ? 'YES' : 'NO'),
    tds: str_(inp.tds_deduct).toUpperCase() || 'YES', pf_mandatory: !(J_(sal.result, {}).pf || {}).above_ceiling } : null;
  if (salOpt && (!str_(inp.pf_applicable) || !str_(inp.tds_deduct))) decisions.push(salOpt);
  const P = govPart_(o), pn = note('PARTICULARS');
  const partD = { key: 'PARTICULARS', type: 'particulars', crux: true, text: 'Employee details. The pack needs the mobile and the current address (with PIN); the rest is for the HR record and optional.', values: P, need_uan: o.pf_prior_member === 'YES' };
  if (fail('PARTICULARS') && /mobile|current address/.test(pn)) decisions.push(partD);
  if (/personal e-mail/.test(pn) && !decisions.some(d => /EMAIL|ISSUE_TO/.test(d.key))) decisions.push({ key: 'ISSUE_TO', type: 'email', text: 'Personal e-mail – the pack link goes here: ' + pn.split('; ').filter(x => /^personal e-mail/.test(x)).join('').replace(/^personal e-mail – /, '') + ' (' + (o.issue_email || o.personal_email || 'none') + '). Type the correct address.', options: o.official_email ? [{ value: o.official_email, label: 'Official email ' + o.official_email }] : [] });
  const sg = govSignatory_(o), rp = govReportingPerson_(o), hs = govHrSignatory_();
  const sigD = { key: 'SIGNATORY', type: 'signatory', text: 'Company representative named in the CRUX Policy pack.', value: sg.fallback_from ? 'HR' : /^SIG-/.test(sg.id || '') ? sg.id : sg.source || '', current: sg.name ? sg.name + ', ' + sg.designation : '',
    options: [rp && rp.designation ? { value: 'REPORTING', label: rp.name + ', ' + rp.designation, note: 'Reporting authority' } : null, hs && (!rp || hs.name !== rp.name) ? { value: 'HR', label: hs.name + ', ' + hs.designation, note: 'HR authorised signatory' } : null]
      .concat(sigLib_().map(x => ({ value: x.id, label: x.name + ', ' + x.designation, note: 'Saved signatory' }))).filter(Boolean) };
  if (fail('SIGNATORY')) decisions.push(sigD);
  if (sal && sal.status !== 'APPROVED') decisions.push({ key: 'SAL_APPROVE', type: 'sal_approve', text: 'Approve the salary structure (Payroll/HR).', sal_id: sal.sal_id });
  if (!(o.joining_date && o.joining_date_status === 'CONFIRMED') && !decisions.some(d => /JOINING_DATE/.test(d.key))) decisions.push({ key: 'POSITION', type: 'position', text: 'Date of joining for the pack.', need: ['joining'], department: o.department || '', joining_date: String(o.joining_date || '').slice(0, 10) });
  if (!recipient && !decisions.some(d => d.key === 'PERSONAL_EMAIL_MISSING' || d.key === 'ISSUE_TO')) decisions.push({ key: 'ISSUE_TO', type: 'email', text: 'E-mail address to send the pack link to.', options: o.official_email ? [{ value: o.official_email, label: 'Official email ' + o.official_email }] : [] });
  const review = [salOpt && decisions.indexOf(salOpt) < 0 ? salOpt : null, decisions.indexOf(sigD) < 0 ? sigD : null, decisions.indexOf(partD) < 0 ? partD : null].filter(Boolean);
  const todo = [];
  if (fail('ROLE')) todo.push({ key: 'ROLE', text: 'Role in CRUX Policy – ' + note('ROLE'), action: 'Choose the role' });
  if (/place of work/.test(note('POSITION'))) todo.push({ key: 'POSITION', text: 'Place of work is not on the record', action: 'Open the record' });
  const fails = audit.checks.filter(c => !c.ok).map(c => c.label.split(' (')[0] + (c.note ? ' – ' + c.note : ''));
  return { crux: true, audit: audit, per_document: { CRUX_PACK: fails }, ready: fails.length ? [] : ['CRUX_PACK'], not_ready: fails.length ? ['CRUX_PACK'] : [],
    send_blockers: (recipient ? [] : ['Recipient email not recorded']).concat(fails), decisions: decisions, todo: todo, review: review, recipient: recipient,
    policies_available: [], policies_missing: [], warnings: govDisc_(o).filter(d => !d.resolved && !d.blocking).map(d => d.key + ': ' + d.text) };
}

/* ---------------- The pack: fields, the e-mail with the personal link, sending, signing status ---------------- */
var CRUX_ST_LABEL_ = { sent: 'link sent – not opened yet', opened: 'opened – not signed yet', signed: 'signed', revoked: 'link withdrawn in CRUX Policy' };
/** Working days, office hours and lunch from the standard terms text ("Monday to Saturday, 10:00 AM to 7:00 PM, including a 30-minute lunch break"). */
function cruxHours_(t) {
  const s = String(t.hours || ''), tm = s.match(/(\d{1,2}[:.]\d{2}\s*[AP]M)\s*(?:to|–|-)\s*(\d{1,2}[:.]\d{2}\s*[AP]M)/i), days = s.match(/^([A-Za-z]+day\s+to\s+[A-Za-z]+day)/i), lunch = s.match(/(\d+)[- ]minute/i);
  return { work_days: days ? days[1] : 'Monday to Saturday', office_start: tm ? tm[1].toUpperCase() : '10:00 AM', office_end: tm ? tm[2].toUpperCase() : '7:00 PM', lunch: lunch ? lunch[1] + ' minutes' : '30 minutes' };
}
/** What CRUX Policy prints in the pack – from this hire's confirmed joining details, standard terms and approved salary structure. */
function cruxFields_(o) {
  const sal = salCurrent_(o.onb_id), r = sal ? J_(sal.result, {}) || {} : {}, P = govPart_(o), sg = govSignatory_(o), t = Object.assign({}, GOV_STANDARD_TERMS_, govTerms_(o)), hrs = cruxHours_(t);
  const earn = re => Math.round(num_(((r.earnings || []).find(x => re.test(x.head)) || {}).monthly));
  const basic = earn(/^Basic/i), hra = earn(/House Rent|\bHRA\b/i), gross = Math.round(num_(r.gross_monthly));
  const erPf = Math.round((r.employer || []).filter(x => /Employer PF|EPF admin/i.test(x.head)).reduce((a, x) => a + num_(x.monthly), 0));
  const clip = (s, re) => String(s || '').replace(re, '').trim();
  return { emp_code: str_(o.employee_code, 40), emp_addr: str_(P.curr_address, 300), location: kitPlaceFull_(o) || govPlace_(o), join_date: longDate_(o.joining_date), letter_date: longDate_(today_()),
    ref: govRef_(o, num_(cruxPack_(o).version) + 1),
    probation: clip(t.probation, /\s*from the date of joining\s*$/i), probation_notice: clip(t.notice_probation, /\s*or salary in lieu\s*$/i), notice: clip(t.notice_confirmed, /\s*or salary in lieu\s*$/i),
    work_days: hrs.work_days, office_start: hrs.office_start, office_end: hrs.office_end, lunch: hrs.lunch,
    basic: basic, hra: hra, other: Math.max(0, gross - basic - hra), gross: gross, employer_pf: erPf, ctc: Math.round(num_((r.reconciliation || {}).ctc_annual)),
    co_rep: str_(sg.name, 120), co_rep_role: str_(sg.designation, 120) };
}
/** The same field labels HR sees before sending – so what CRUX Policy prints is checked by a person first. */
var CRUX_FIELD_LABELS_ = [['emp_code', 'Employee code'], ['emp_addr', 'Address in the letter'], ['location', 'Place of work'], ['join_date', 'Date of joining'], ['letter_date', 'Letter date'], ['ref', 'Reference'],
  ['probation', 'Probation'], ['probation_notice', 'Notice during probation'], ['notice', 'Notice after confirmation'], ['work_days', 'Working days'], ['office_start', 'Office starts'], ['office_end', 'Office ends'], ['lunch', 'Lunch'],
  ['basic', 'Basic (₹ a month)'], ['hra', 'HRA (₹ a month)'], ['other', 'Other allowances (₹ a month)'], ['gross', 'Gross (₹ a month)'], ['employer_pf', 'Employer PF (₹ a month)'], ['ctc', 'CTC (₹ a year)'],
  ['co_rep', 'Signs for the Company'], ['co_rep_role', 'Their designation']];
function cruxHash_(roleId, name, contact, fields) {
  const f = Object.assign({}, fields); delete f.letter_date; delete f.ref;   // a new day or the next version number alone is no reason for a new link
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify([roleId, name, contact, f])).map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join('').slice(0, 24);
}
/** What the hire page and the form may show about the pack. The personal link is shown to HR (to re-share it), never logged. */
function cruxPackView_(o) {
  const p = cruxPack_(o);
  return p.id || p.sent_at ? { id: p.id || '', status: p.status || '', status_label: CRUX_ST_LABEL_[p.status] || p.status || '', sign_url: p.sign_url || '', pack_title: p.pack_title || '', training: p.training === undefined ? null : p.training,
    items: (p.items || []).map(x => ({ type: x.type || '', title: x.title || '', version: x.version || '' })), sent_at: p.sent_at || '', sent_to: p.sent_to || '', opened_at: p.opened_at || '', signed_at: p.signed_at || '',
    training_passed: p.training_passed === undefined ? null : p.training_passed, version: num_(p.version) || 1, role_id: p.role_id || '', role_title: (p.role || {}).title || '', created_at: p.created_at || '', checked_at: p.checked_at || '',
    previous: (p.previous || []).length, last_error: p.last_error || '' } : null;
}

function cruxPreflight_(ctx, onbId) {
  govReq_(ctx);
  const o = onbRow_(onbId), rd = cruxReadiness_(o), route = hrRoute_(), pk = cruxPack_(o), role = cruxRoleFor_(o);
  const rq = o.req_id ? findById_('Requests', o.req_id) : null;
  const cc = docCc_(rd.recipient, [setting_('ONB_ISSUE_CC'), bool_(setting_('ONB_ISSUE_CC_REPORTING', 'TRUE')) ? o.reporting_to_email : '', rq && rq.requester_email, rq && rq.dept_head_email, rq && rq.recruiter_email].filter(Boolean).join(','));
  const missing = [].concat(rd.send_blockers, !route.ok ? [route.note] : [], !cruxReady_() ? ['The CRUX Policy link is not set up (Admin › Settings › CRUX Policy link)'] : []);
  let fields = null; try { fields = rd.audit.score === rd.audit.max ? cruxFields_(o) : null; } catch (e) { fields = null; }
  return { crux: true, employee: o.subject_name, recipient: rd.recipient, cc: cc.filter((v, i, a) => v && a.indexOf(v) === i), sender: route.ok ? route.from : '', sent_via: route.via, from_ok: route.ok, from_note: route.note || '',
    relay_ready: route.ok, relay_note: route.note || '', app_sender: { from: Session.getEffectiveUser().getEmail(), name: setting_('EMAIL_SENDER_NAME', 'Crux India HR'), reply_to: hrAddr_() },
    package: pk.sent_at ? { version: num_(pk.version) || 1, status: 'FINAL', email_status: 'SENT', sent_at: pk.sent_at } : null, pack: cruxPackView_(o),
    role: role, fields: fields ? CRUX_FIELD_LABELS_.map(l => ({ key: l[0], label: l[1], value: fields[l[0]] })) : null,
    attached: ['No attachments – the e-mail carries the employee\'s personal link to the joining pack in CRUX Policy (training first, then the documents to sign online)'], excluded: [],
    audit: rd.audit, decisions: rd.decisions, review: rd.review, todo: rd.todo, missing: missing, policies_missing: [], warnings: rd.warnings,
    status: missing.length ? 'BLOCKED' : pk.sent_at ? 'ALREADY_SENT' : 'READY', need_build: false };
}

/** The welcome e-mail with the personal link. link: the real link, or null for the preview (the link is created when HR sends). */
function cruxMail_(o, link, pk, role) {
  const hr = emails_(setting_('HR_EMAIL'))[0] || 'hr@cruxindia.co.in', sal = salut_(o), dojL = longDate_(o.joining_date), place = kitPlaceFull_(o) || govPlace_(o), company = setting_('COMPANY_NAME') || 'Crux';
  const past = !!o.joining_date && String(o.joining_date).slice(0, 10) <= today_(), again = num_(pk.version) > 1 && !!link;
  const rows = [['Designation', o.designation], ['Department', o.department], ['Place of work', place], ['Reporting authority', o.reporting_to], ['Date of joining', dojL], ['HR contact', hr]].filter(r => r[1]);
  const items = (pk.items || []).map(x => x.title).filter(Boolean), rv = pk.role || role || {}, signDocs = items.length ? items : ((rv.joining || {}).sign_docs || []);
  const training = pk.training !== undefined && pk.training !== null ? !!pk.training : ((rv.joining || {}).training || []).length > 0;
  const subject = (again ? 'Updated: ' : '') + 'Welcome to ' + company + ' – your joining pack';
  const intro = (past ? 'Welcome aboard! Further to your joining on ' + dojL + ', your joining pack as ' + o.designation + ' is ready.' : 'We are delighted to confirm your appointment as ' + o.designation + '. Your joining pack is ready.') +
    ' It is in CRUX Policy, the Company\'s policy system, where you read and sign your documents online.';
  const steps = ['Open your personal link below. It is meant only for you – please do not forward it.', training ? 'Complete the short training first – the documents open once it is done.' : '',
    'Read each document and sign it online' + (signDocs.length ? ': ' + signDocs.join(', ') + '.' : '.'), 'Please finish within seven days of receiving this e-mail.', 'For any question, reply to this e-mail – it reaches HR.'].filter(Boolean);
  const earlier = again ? 'This replaces the link we sent earlier – please use only the link in this e-mail.' : '';
  const href = link || '#', btnNote = link ? 'If the button does not open, copy this link into your browser: ' + link : 'Your personal link is created when HR sends this e-mail.';
  const html = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#0f1f3d;max-width:640px"><p>Dear ' + esc_((sal ? sal + ' ' : '') + o.subject_name) + ',</p><p>' + esc_(intro) + '</p>' + (earlier ? '<p><b>' + esc_(earlier) + '</b></p>' : '') +
    '<table style="border-collapse:collapse;width:100%;margin:6px 0 14px">' + rows.map(r => '<tr><td style="padding:7px 10px;background:#f1f5fb;border:1px solid #dfe6f1;width:34%;color:#5b6b85">' + esc_(r[0]) + '</td><td style="padding:7px 10px;border:1px solid #dfe6f1">' + esc_(r[1]) + '</td></tr>').join('') + '</table>' +
    '<p style="margin:18px 0 6px"><a href="' + esc_(href) + '" style="display:inline-block;background:#0b2a5b;color:#ffffff;padding:11px 20px;border-radius:6px;text-decoration:none;font-weight:bold">Open my joining pack</a></p>' +
    '<p style="margin:0 0 14px;font-size:12px;color:#5b6b85">' + esc_(btnNote) + '</p>' +
    '<p style="margin:0 0 4px"><b>What to do</b></p><ol style="margin:0 0 12px">' + steps.map(x => '<li>' + esc_(x) + '</li>').join('') + '</ol><p>We look forward to working with you.</p></div>' + signatureHtml_(signer_());
  const plain = 'Dear ' + (sal ? sal + ' ' : '') + o.subject_name + ',\n\n' + intro + '\n\n' + (earlier ? earlier + '\n\n' : '') + rows.map(r => r[0] + ': ' + r[1]).join('\n') +
    '\n\nYour joining pack: ' + (link || '[your personal link – created when HR sends this e-mail]') + '\n\nWhat to do:\n' + steps.map((x, i) => (i + 1) + '. ' + x).join('\n') + '\n\nWe look forward to working with you.\n\n' + signaturePlain_(signer_());
  return { subject: subject, html: html, plain: plain };
}
function cruxMailPreview_(ctx, onbId) {
  const pf = cruxPreflight_(ctx, onbId); if (pf.status === 'BLOCKED') throw new Error('Not ready to send: ' + pf.missing.join('; '));
  const o = onbRow_(onbId), pk = cruxPack_(o), role = cruxRoleFor_(o);
  let rv = null; try { rv = role ? cruxRoleView_(cruxRoleDetail_(role.role_id)) : null; } catch (e) { rv = null; }
  const keep = pk.id && pk.fields_hash === cruxHash_(role.role_id, o.subject_name, pf.recipient, cruxFields_(o)) && pk.status !== 'revoked';
  const mail = cruxMail_(o, keep ? pk.sign_url : null, keep ? pk : { version: num_(pk.version) + (pk.sent_at ? 1 : 0) }, rv);
  return { from: hrAddr_(), route_ok: pf.from_ok, route_note: pf.from_ok ? '' : pf.from_note, to: pf.recipient, cc: pf.cc, bcc: [], reply_to: emails_(setting_('HR_EMAIL'))[0] || hrAddr_(), subject: mail.subject, body: mail.plain, html: mail.html,
    attachments: [], already_sent: pf.status === 'ALREADY_SENT', note: keep ? 'The same personal link as before is sent again.' : pk.sent_at ? 'The joining details changed since the last pack, so CRUX Policy makes a new pack and link when you click Send. The e-mail tells the employee to use only the new link.' : 'CRUX Policy makes the pack and the personal link when you click Send.' };
}

/**
 * One click: CRUX Policy makes the pack (POST /onboarding) and the welcome e-mail with the personal link goes from the HR mailbox.
 * Safe against double clicks and retries: the pack is made once per set of joining details and reused when only the e-mail failed.
 */
function cruxSend_(ctx, onbId, a) {
  govReq_(ctx); a = a || {};
  const pf = cruxPreflight_(ctx, onbId);
  if (pf.status === 'BLOCKED') throw new Error('Not ready to send: ' + pf.missing.join('; '));
  if (pf.status === 'ALREADY_SENT' && !str_(a.resend_reason)) throw new Error('The joining pack was already sent on ' + d_(pf.package.sent_at) + '. Give a reason to send it again.');
  if (!pf.from_ok) throw new Error(pf.from_note);
  const lock = LockService.getScriptLock(); if (!lock.tryLock(30000)) throw new Error('Another send is in progress – try again in a moment.');
  try {
    DB_.cache = {}; const o0 = onbRow_(onbId), p0 = cruxPack_(o0);
    if (p0.sending_at && Date.now() - new Date(p0.sending_at).getTime() < 120000) throw new Error('This pack is being sent right now.');
    writeRow_('Onboarding', o0, { crux_pack: JSON.stringify(Object.assign({}, p0, { sending_at: now_() })) }); finish_();
  } finally { lock.releaseLock(); }
  const o = onbRow_(onbId), role = cruxRoleFor_(o), to = pf.recipient, fields = cruxFields_(o), hash = cruxHash_(role.role_id, o.subject_name, to, fields);
  const cc = a.cc_exact !== undefined ? emails_(str_(a.cc_exact, 2000)).filter(e => e !== to) : pf.cc;
  let pk = cruxPack_(o);
  try {
    if (!pk.id || pk.fields_hash !== hash || pk.status === 'revoked') {
      const res = cruxCall_('post', '/onboarding', { designation: role.role_id, name: o.subject_name, contact: to, fields: fields });
      if (!res.id || !res.sign_url) throw new Error('CRUX Policy did not return a signing link.');
      let snap = null; try { snap = cruxRoleView_(cruxRoleDetail_(role.role_id)); } catch (e) { snap = { id: role.role_id, title: role.title }; }
      pk = Object.assign({}, pk, { id: String(res.id), sign_url: String(res.sign_url), pack: res.pack || '', pack_title: str_(res.pack_title, 300), training: res.training === undefined ? null : res.training,
        items: (Array.isArray(res.items) ? res.items : []).slice(0, 60).map(x => ({ type: str_(x.type, 40), id: str_(x.id, 60), title: str_(x.title, 300), version: str_(x.version, 20) })), status_url: str_(res.status_url, 500),
        fields_hash: hash, fields: fields, role: snap, role_id: role.role_id, status: 'sent', opened_at: '', signed_at: '', training_passed: null, created_at: now_(), created_by: ctx.email, version: num_(pk.version) + 1,
        previous: pk.id ? (pk.previous || []).concat([{ id: pk.id, sent_at: pk.sent_at || '', replaced_at: now_() }]) : (pk.previous || []), sent_at: pk.sent_at || '' });
      withLock_(() => {   // keep the pack id at once: if only the e-mail fails, the retry reuses this pack
        const o2 = onbRow_(onbId); writeRow_('Onboarding', o2, { crux_pack: JSON.stringify(Object.assign({}, pk, { sending_at: cruxPack_(o2).sending_at || '' })) });
        audit_(ctx, 'CRUX_PACK_CREATED', 'Onboarding', onbId, o.req_id, 'crux_pack', '', pk.id, (pk.pack_title || 'Joining pack') + ' for role ' + role.role_id + ' (' + pk.items.length + ' items)');
      });
    }
    const mail = cruxMail_(o, pk.sign_url, pk, pk.role);
    const sent = hrSend_(to, mail.subject, mail.plain, { html: mail.html, cc: cc, name: setting_('EMAIL_SENDER_NAME', 'Crux India HR') }), from = sent.from + ' (' + sent.via + ')';
    withLock_(() => {
      const o2 = onbRow_(onbId), cur = cruxPack_(o2), h = (cur.history || []).concat([{ at: now_(), by: ctx.email, action: a.resend_reason ? 'RESENT' : 'SENT', note: str_(a.resend_reason, 300) + ' · pack ' + cur.id + ' · from ' + from }]).slice(-30);
      writeRow_('Onboarding', o2, { crux_pack: JSON.stringify(Object.assign({}, cur, { sent_at: now_(), sent_by: ctx.email, sent_to: to, sent_cc: cc.join(','), sent_from: from, email_ref: sent.id || '', sending_at: '', last_error: '', history: h })), stage_docs_issued: 'ISSUED', updated_at: now_() });
      const ver = readAll_('Doc_Packages').filter(p => p.onb_id === onbId && p.audience === 'EMPLOYEE').reduce((m, p) => Math.max(m, num_(p.version)), 0) + 1;
      append_('Doc_Packages', { pkg_id: uid_('PKG'), onb_id: onbId, audience: 'EMPLOYEE', version: ver, doc_ids: '[]', zip_file_id: '', folder_id: '', status: 'FINAL',
        readiness: JSON.stringify({ source: 'CRUX_POLICY', crux_id: cur.id, pack_title: cur.pack_title, role_id: cur.role_id, items: cur.items }), email_to: to, email_cc: cc.join(','), email_from: from, email_status: 'SENT',
        email_ref: sent.id || '', email_error: '', sent_at: now_(), send_key: uid_('SK'), created_by: ctx.email, created_at: now_(), history: JSON.stringify([{ at: now_(), by: ctx.email, action: a.resend_reason ? 'RESENT' : 'SENT', note: 'CRUX Policy pack ' + cur.id + (a.resend_reason ? ' – ' + str_(a.resend_reason, 300) : '') }]) });
      audit_(ctx, a.resend_reason ? 'CRUX_PACK_RESENT' : 'CRUX_PACK_SENT', 'Onboarding', onbId, o.req_id, 'email', '', to, 'CRUX Policy pack ' + cur.id + ' (role ' + cur.role_id + ') from ' + from + (a.resend_reason ? ' – reason: ' + str_(a.resend_reason, 300) : ''));
      append_('Email_Log', { email_id: uid_('E'), at: now_(), event: 'ONB_CRUX_PACK', req_id: o.req_id, to: to, cc: cc.join(','), subject: mail.subject, status: 'SENT', error: '', message_id: sent.id || '', thread_id: '', attempts: 1, payload: JSON.stringify({ crux: cur.id, from: from }) });
    });
    try { withLock_(() => { staffFromOnb_(ctx, onbId); reqSyncFromOnb_(ctx, o.req_id); }); } catch (e3) { console.error('sync after send', e3); }
    try { onbRecalc_(ctx, onbId); } catch (e4) { console.error('checklist after send', e4); }
    return cruxPreflight_(ctx, onbId);
  } catch (e) {
    const msg = String(e.message || e).slice(0, 300);
    withLock_(() => { const o2 = onbRow_(onbId); writeRow_('Onboarding', o2, { crux_pack: JSON.stringify(Object.assign({}, cruxPack_(o2), { sending_at: '', last_error: msg })) });
      audit_(ctx, 'CRUX_PACK_SEND_FAILED', 'Onboarding', onbId, o.req_id, 'email', '', 'FAILED', msg); });
    throw new Error('Sending failed – nothing was e-mailed. You can retry safely. (' + msg + ')');
  }
}

/** Where the employee is in CRUX Policy (sent → opened → signed). Saved only when something changed; the checklist follows. */
function cruxStatusSave_(ctx, onbId, d) {
  const o = onbRow_(onbId), pk = cruxPack_(o), st = String(d.status || pk.status || '').toLowerCase();
  const nx = { status: st, opened_at: d.opened_at || pk.opened_at || '', signed_at: d.signed_at || pk.signed_at || '', training_passed: d.training_passed === undefined ? pk.training_passed === true : d.training_passed === true };
  const was = { status: pk.status || '', opened_at: pk.opened_at || '', signed_at: pk.signed_at || '', training_passed: pk.training_passed === true };
  const changed = Object.keys(nx).some(k => String(nx[k]) !== String(was[k]));
  if (changed) {
    withLock_(() => { const o2 = onbRow_(onbId); writeRow_('Onboarding', o2, { crux_pack: JSON.stringify(Object.assign({}, cruxPack_(o2), nx, { checked_at: now_() })), updated_at: now_() });
      audit_(ctx, 'CRUX_PACK_STATUS', 'Onboarding', onbId, o.req_id, 'status', pk.status || '', st, (CRUX_ST_LABEL_[st] || st) + (nx.signed_at ? ' – signed ' + nx.signed_at : '') + (nx.training_passed ? ' – training passed' : '')); });
    try { onbRecalc_(ctx, onbId); } catch (e) { console.error('checklist after status', e); }
  }
  return Object.assign({ changed: changed, checked_at: now_(), status_label: CRUX_ST_LABEL_[st] || st }, nx);
}
function cruxPackStatus_(ctx, a) {
  govReq_(ctx);
  const o = onbRow_(a.id), pk = cruxPack_(o);
  if (!pk.id) throw new Error('No joining pack has been made in CRUX Policy for this hire yet.');
  return cruxStatusSave_(ctx, o.onb_id, cruxCall_('get', '/onboarding/' + encodeURIComponent(pk.id)));
}
/** Daily: refresh the roles list and the signing status of open packs (sent in the last 60 days, not signed or withdrawn). */
function cruxDaily_() {
  if (!cruxReady_()) return 'not connected';
  const sys = { email: 'system', sub: '', user: { name: 'System' }, roles: ['HR', 'ADMIN'] }, out = [];
  try { cruxTest_(sys); out.push('roles ' + num_(cruxMeta_().roles_count)); } catch (e) { out.push('roles: ' + e.message); }
  readAll_('Onboarding').filter(o => { const p = cruxPack_(o); return p.id && p.sent_at && ['signed', 'revoked'].indexOf(p.status) < 0 && Date.now() - new Date(p.sent_at).getTime() < 60 * 864e5; }).slice(0, 40).forEach(o => {
    try { const r = cruxStatusSave_(sys, o.onb_id, cruxCall_('get', '/onboarding/' + encodeURIComponent(cruxPack_(o).id))); if (r.changed) out.push(o.subject_name + ': ' + r.status); } catch (e) { out.push(o.subject_name + ': ' + e.message); }
  });
  return out.join('; ');
}

/* ---------------- Editor-only checks of the live link (owner runs them in the Apps Script editor; nothing secret is logged) ---------------- */
/** Shape of a JSON value for the log: keys and array lengths, short strings – never whole documents. */
function cruxShape_(v, depth) {
  depth = depth || 0;
  if (Array.isArray(v)) return '[' + v.length + (v.length && depth < 2 ? ' × ' + cruxShape_(v[0], depth + 1) : '') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).slice(0, 30).map(k => k + (depth < 2 ? ':' + cruxShape_(v[k], depth + 1) : '')).join(', ') + '}';
  if (typeof v === 'string') return JSON.stringify(v.length > 60 ? v.slice(0, 57) + '…' : v);
  return String(v);
}
/** Read-only: what the live CRUX Policy API answers – ping, roles, one role in full, departments, books, sync, and any self-description. */
function cruxProbe() {
  assertOwner_();
  const say = (k, v) => console.log(k + ': ' + String(v).slice(0, 1800));
  say('address set', !!cruxUrl_()); say('key set', !!cruxKey_());
  if (!cruxReady_()) return 'not connected';
  const get = p => { try { return { ok: true, d: cruxCall_('get', p) }; } catch (e) { return { ok: false, e: String(e.message || e).slice(0, 200) }; } };
  const ping = get('/ping');
  if (ping.ok) { const b = ping.d.books || {}; const p2 = Object.assign({}, ping.d); delete p2.books;
    say('GET /ping', JSON.stringify(p2)); say('books in ping', Object.keys(b).length + ' – ' + Object.keys(b).slice(0, 8).join(', ') + ' … ' + Object.keys(b).slice(-3).join(', ')); } else say('GET /ping', 'ERROR ' + ping.e);
  const roles = get('/roles');
  if (roles.ok) {
    const list = roles.d.roles || [];
    say('GET /roles', list.length + ' roles; keys of one: ' + Object.keys(list[0] || {}).join(', '));
    const pick = list.find(r => /^branch manager$/i.test(r.title)) || list[0];
    const r1 = get('/roles/' + encodeURIComponent(pick.id));
    if (r1.ok) { const d = r1.d; say('GET /roles/' + pick.id + ' keys', Object.keys(d).join(', '));
      ['purpose', 'reports_to', 'requirements', 'responsibilities', 'kras', 'kpis', 'processes', 'joining', 'docs', 'book'].forEach(k => say('  ' + k, cruxShape_(d[k]).slice(0, 600)));
      say('  joining (full)', JSON.stringify(d.joining || {}).slice(0, 1800));
      Object.keys(d.docs || {}).forEach(k => say('  docs.' + k, JSON.stringify((d.docs || {})[k]).slice(0, 900)));
      say('  processes[0]', JSON.stringify((d.processes || [])[0] || null).slice(0, 900));
      const docId = ((d.docs || {}).role || [])[0];
      const did = docId && typeof docId === 'object' ? docId.id || docId.doc : docId;
      if (did) { const dd = get('/documents/' + encodeURIComponent(did)); say('GET /documents/' + did, dd.ok ? cruxShape_(dd.d).slice(0, 900) : 'ERROR ' + dd.e);
        const dh = get('/documents/' + encodeURIComponent(did) + '?format=html'); say('GET /documents/' + did + '?format=html', dh.ok ? cruxShape_(dh.d).slice(0, 600) : 'ERROR ' + dh.e); }
      const bk = d.book ? get('/books/' + encodeURIComponent(d.book)) : null; if (bk) say('GET /books/' + d.book, bk.ok ? cruxShape_(bk.d).slice(0, 400) : 'ERROR ' + bk.e);
    } else say('GET /roles/' + pick.id, 'ERROR ' + r1.e);
  } else say('GET /roles', 'ERROR ' + roles.e);
  const deps = get('/departments'); say('GET /departments', deps.ok ? cruxShape_(deps.d).slice(0, 900) : 'ERROR ' + deps.e);
  if (deps.ok) { const dl = deps.d.departments || deps.d; const d0 = Array.isArray(dl) ? dl[0] : null;
    if (d0 && d0.id) { const dd = get('/departments/' + encodeURIComponent(d0.id)); say('GET /departments/' + d0.id, dd.ok ? cruxShape_(dd.d).slice(0, 900) : 'ERROR ' + dd.e); } }
  const books = get('/books'); say('GET /books', books.ok ? cruxShape_(books.d).slice(0, 900) : 'ERROR ' + books.e);
  ['', '/', '/help', '/docs', '/openapi.json', '/endpoints', '/schema', '/onboarding', '/documents', '/signing', '/sign', '/letters', '/templates', '/forms', '/employees', '/webhooks', '/hooks'].forEach(p => {
    const r = get(p); say('GET ' + (p || '(base)'), r.ok ? cruxShape_(r.d).slice(0, 900) : 'ERROR ' + r.e);
  });
  return 'done';
}
/**
 * Owner-only, editor: proves the HR tool → CRUX Policy direction with ONE clearly marked TEST pack whose contact is the HR
 * mailbox, then reads its status back. The HR tool e-mails nothing; the test pack can be deleted in CRUX Policy afterwards.
 * Distinct test amounts (12,345 basic …) show on the signing page whether CRUX Policy prints them as monthly or yearly.
 */
function cruxSendTest() {
  assertOwner_();
  if (!cruxReady_()) throw new Error('Connect CRUX Policy first (Admin › Settings › CRUX Policy link).');
  const roles = cruxRoles_().length ? cruxRoles_() : ((cruxCall_('get', '/roles') || {}).roles || []).map(r => ({ role_id: r.id, title: r.title }));
  const r = roles.find(x => /branch manager/i.test(x.title)) || roles[0];
  if (!r) throw new Error('CRUX Policy has no roles.');
  const t = Object.assign({}, GOV_STANDARD_TERMS_), hrs = cruxHours_(t), clip = (s, re) => String(s || '').replace(re, '').trim();
  const fields = { emp_code: 'TEST-0001', emp_addr: 'TEST address – HR tool link check, Thane 400601', location: 'Thane, Maharashtra', join_date: longDate_(today_()), letter_date: longDate_(today_()),
    ref: 'CRUX/HR/APPT/TEST/LINK-CHECK', probation: clip(t.probation, /\s*from the date of joining\s*$/i), probation_notice: clip(t.notice_probation, /\s*or salary in lieu\s*$/i),
    notice: clip(t.notice_confirmed, /\s*or salary in lieu\s*$/i), work_days: hrs.work_days, office_start: hrs.office_start, office_end: hrs.office_end, lunch: hrs.lunch,
    basic: 12345, hra: 2345, other: 3456, gross: 18146, employer_pf: 1481, ctc: 235524, co_rep: 'TEST signatory', co_rep_role: 'TEST designation' };
  const res = cruxCall_('post', '/onboarding', { designation: r.role_id, name: 'TEST – HR tool link check (ignore)', contact: hrAddr_(), fields: fields });
  const st = res.id ? cruxCall_('get', '/onboarding/' + encodeURIComponent(res.id)) : null;
  const out = ['sent → CRUX Policy: role ' + r.role_id + ' ' + r.title + ', contact ' + hrAddr_(), 'answer: ' + cruxShape_(res), 'items: ' + JSON.stringify(res.items || []).slice(0, 1500), 'sign_url: ' + (res.sign_url || ''), 'status back: ' + cruxShape_(st)];
  audit_(null, 'CRUX_LINK_TEST_PACK', 'System', 'CRUX_POLICY', '', 'onboarding', '', String(res.id || ''), 'TEST pack for ' + hrAddr_() + ' (link check from the editor)');
  finish_();
  console.log(out.join('\n'));
  return out.join('\n');
}
/** Read-only, editor: titles of the documents a role signs at joining, its instruments and forms, and which HR instruments exist (I-HR-01 … I-HR-30). */
function cruxProbeDocs() {
  assertOwner_();
  if (!cruxReady_()) return 'not connected';
  const base = cruxUrl_(), key = cruxKey_();
  const fetchAll = ids => UrlFetchApp.fetchAll(ids.map(id => ({ url: base + '/documents/' + encodeURIComponent(id), method: 'get', muteHttpExceptions: true, headers: { 'x-api-key': key, Accept: 'application/json' } })))
    .map((r, i) => { const d = J_(r.getContentText(), null); return { id: ids[i], code: r.getResponseCode(), title: d && d.title || '', cat: d && d.meta && d.meta.category || '', status: d && d.meta && d.meta.status || '', sections: d && Array.isArray(d.sections) ? d.sections.length : 0 }; });
  const role = cruxCall_('get', '/roles/PC-016'), j = role.joining || {}, docs = role.docs || {};
  const say = (k, list) => list.forEach(x => console.log(k + ' ' + x.id + ' [' + x.code + '] ' + x.title + (x.cat ? ' · ' + x.cat : '') + (x.status ? ' · ' + x.status : '') + ' · ' + x.sections + ' sections'));
  say('sign_doc', fetchAll(j.sign_docs || []));
  say('instrument', fetchAll(j.instruments || []));
  say('form', fetchAll(docs.forms || []));
  const hr = []; for (let i = 1; i <= 30; i++) hr.push('I-HR-' + (i < 10 ? '0' : '') + i);
  say('HR instrument', fetchAll(hr).filter(x => x.code === 200));
  const other = ['I-GOV-01', 'I-GOV-02', 'I-OPS-01', 'I-FIN-01', 'I-IT-01', 'I-LRC-01', 'I-BA-01', 'I-CON-01'];
  say('other instrument', fetchAll(other).filter(x => x.code === 200));
  console.log('courses: ' + JSON.stringify(role.courses || {}));
  return 'done';
}
/** Read-only, editor: what CRUX Policy's HR policies say about probation, notice, working hours and lunch (the appointment letter's terms). */
/** Editor only: prints CRUX Policy's notice/probation schedule (HR-042) in full, one log line per section, so its values are read exactly. */
function cruxProbeDoc() {
  assertOwner_();
  if (!cruxReady_()) return 'not connected';
  ['HR-042'].forEach(id => {
    const d = cruxCall_('get', '/documents/' + id);
    console.log(id + ' ' + (d.title || '') + ' v' + (d.version || '') + ' ' + JSON.stringify(d.meta || {}).slice(0, 600));
    (d.sections || []).forEach(s => console.log('## ' + (s.h || '') + '\n' + JSON.stringify(s.blocks || []).slice(0, 7000)));
  });
  return 'done';
}
function cruxProbeTerms() {
  assertOwner_();
  if (!cruxReady_()) return 'not connected';
  const base = cruxUrl_(), key = cruxKey_(), ids = [];
  for (let i = 1; i <= 45; i++) ids.push('HR-' + (i < 10 ? '00' : '0') + i);
  const res = UrlFetchApp.fetchAll(ids.map(id => ({ url: base + '/documents/' + id, method: 'get', muteHttpExceptions: true, headers: { 'x-api-key': key, Accept: 'application/json' } })));
  const re = /probation|notice period|days' (written )?notice|lunch|working hours|confirmation of employment|10:00|19:00|7:00 PM/i;
  res.forEach((r, i) => {
    if (r.getResponseCode() !== 200) return;
    const d = J_(r.getContentText(), null); if (!d) return;
    const text = [];
    const walk = v => { if (typeof v === 'string') text.push(v); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.keys(v).forEach(k => walk(v[k])); };
    walk(d.sections || []);
    const hits = text.join(' ').split(/(?<=[.;])\s+/).filter(x => re.test(x)).slice(0, 8);
    console.log(ids[i] + ' ' + (d.title || '') + (hits.length ? '\n   • ' + hits.map(h => h.slice(0, 300)).join('\n   • ') : ''));
  });
  return 'done';
}
