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
    roles: { count: num_(m.roles_count), synced_at: m.roles_synced_at || '', hash: m.roles_hash || '' }, can_edit: has_(ctx, 'ADMIN') };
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
    try { const t = cruxTerms_(true); out.terms = { doc: t.doc, version: t.version, levels: t.levels }; }
    catch (e) { out.terms_note = String(e.message || e).slice(0, 250); }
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
 * New joiners get their pack from CRUX Policy (HR's decision, 25-Dec-2026): every Company employee (not one paid by a BA)
 * whose HR-tool joining kit was not already e-mailed – those hires keep the kit they received, unless HR sends them a CRUX
 * Policy pack instead. Without the CRUX Policy link nothing can be sent (the form says so).
 */
function cruxMode_(o) {
  if (!o || o.kind !== ONB_KIND.EMPLOYEE || o.payroll === 'BA') return false;
  const pk = cruxPack_(o); if (pk.sent_at || pk.opt_in) return true;   // opt_in: HR chose a CRUX Policy pack for a hire whose HR-tool kit had gone
  return !cruxLegacySent_(o.onb_id);
}

function cruxRoles_() { try { return readAll_('Policy_Roles'); } catch (e) { return []; } }
function cruxNorm_(s) { return String(s || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); }
function cruxAliases_(r) { const a = J_(r.aliases, null); return (Array.isArray(a) ? a : String(r.aliases || '').split(/[,;]/)).map(cruxNorm_).filter(Boolean); }
/** A CRUX Policy title can carry two names ("Zonal Head / Zonal Manager"): each one matches on its own. */
function cruxTitleParts_(title) { return [cruxNorm_(title)].concat(String(title || '').split(/\s+\/\s+/).map(cruxNorm_)).filter((v, i, a) => v && a.indexOf(v) === i); }
/** The CRUX Policy role for a designation: exact title, then an alias; otherwise the closest title, offered only as a suggestion. */
function cruxRoleMatch_(designation) {
  const roles = cruxRoles_(), d = cruxNorm_(designation);
  if (!d || !roles.length) return null;
  let r = roles.find(x => cruxTitleParts_(x.title).indexOf(d) >= 0); if (r) return { role_id: r.role_id, title: r.title, how: 'title' };
  r = roles.find(x => cruxAliases_(x).indexOf(d) >= 0); if (r) return { role_id: r.role_id, title: r.title, how: 'alias' };
  // words compared on their stem; the words most titles share (executive, manager, head …) count for little, so "Branch Head" is nearer Branch Manager than Accounts Head
  const stem = w => w.replace(/(ies|y)$/, 'i').replace(/(?<!s)s$/, ''), GEN = /^(executive|manager|head|officer|senior|junior|assistant|associate|deputy|lead|avp|vp|chief)$/, STOP = /^(and|of|the|for|in)$/;
  const words = t => t.split(' ').filter(w => w.length > 1 && !STOP.test(w)).map(w => ({ w: stem(w), k: GEN.test(w) ? 0.3 : 1 }));
  const dw = words(d), wsum = a => a.reduce((n, x) => n + x.k, 0);
  const score = x => Math.max.apply(null, cruxTitleParts_(x.title).map(p => { const tw = words(p), tws = tw.map(y => y.w);
    return wsum(dw.filter(x2 => tws.indexOf(x2.w) >= 0)) / Math.max(wsum(dw), wsum(tw), 0.001); }).concat([0]));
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
  // the process maps and checklists stay in CRUX Policy (and in the role book); the pages need only their number
  const lite = Object.assign({}, role, { processes: undefined, docs: undefined, steps: undefined, checks: undefined,
    processes_count: Array.isArray(role.processes) ? role.processes.length : num_(role.processes), forms_count: Array.isArray((role.docs || {}).forms) ? role.docs.forms.length : 0 });
  try { const s = JSON.stringify(lite); if (s.length < 95000) c.put(key, s, 21600); } catch (e) { /* not cached */ }
  return JSON.parse(JSON.stringify(lite));
}
function cruxText_(x) { return typeof x === 'string' ? x : x && typeof x === 'object' ? String(x.title || x.name || x.text || x.label || x.id || '') : String(x === undefined || x === null ? '' : x); }
/** Titles of CRUX Policy documents and letters. Documents: GET /documents/{id} (cached six hours). Letters (I-…) have no document route:
 *  their titles are learned from the packs CRUX Policy makes; the three joining letters are known from the first pack. */
var CRUX_KNOWN_TITLES_ = { 'I-HR-02': 'Appointment Letter', 'I-HR-03': 'Confidentiality, Data Protection & Intellectual Property Undertaking (Employee)', 'I-HR-05': 'Conflict of Interest & Outside-Interest Declaration' };
var CRUX_TITLES_PROP_ = 'CRUX_TITLES';
function cruxRememberTitles_(items) {
  const add = {}; (items || []).forEach(x => { if (x && x.id && x.title) add[String(x.id).slice(0, 40)] = String(x.title).slice(0, 140); });
  if (!Object.keys(add).length) return;
  try {
    const t = Object.assign(J_(props_().getProperty(CRUX_TITLES_PROP_) || '', {}) || {}, add);
    let keys = Object.keys(t); while (keys.length && JSON.stringify(keys.reduce((m, k) => (m[k] = t[k], m), {})).length > 8000) keys = keys.slice(1);   // a property holds 9 KB
    props_().setProperty(CRUX_TITLES_PROP_, JSON.stringify(keys.reduce((m, k) => (m[k] = t[k], m), {}))); DB_.props = null;
  } catch (e) { console.error('titles not kept', e); }
}
function cruxDocTitles_(ids) {
  const c = CacheService.getScriptCache(), known = Object.assign({}, CRUX_KNOWN_TITLES_, J_(props_().getProperty(CRUX_TITLES_PROP_) || '', {}) || {}), out = {}, need = [];
  (ids || []).filter(Boolean).forEach(id => { const hit = known[id] || c.get('CRUXDOC:' + id); if (hit) out[id] = hit; else if (!/^I-/.test(id) && need.indexOf(id) < 0) need.push(id); });
  if (need.length && cruxReady_()) try {
    const base = cruxUrl_(), key = cruxKey_();
    UrlFetchApp.fetchAll(need.slice(0, 30).map(id => ({ url: base + '/documents/' + encodeURIComponent(id), method: 'get', muteHttpExceptions: true, headers: { 'x-api-key': key, Accept: 'application/json' } })))
      .forEach((r, n) => { const d = r.getResponseCode() === 200 ? J_(r.getContentText(), null) : null; if (d && d.title) { out[need[n]] = str_(d.title, 300); c.put('CRUXDOC:' + need[n], out[need[n]], 21600); } });
  } catch (e) { /* the ids are shown instead */ }
  return out;
}
/** The role as the browser shows it: read-only, exactly as CRUX Policy gives it (documents and letters with their titles, the training by name). */
function cruxRoleView_(d) {
  d = d || {}; const arr = v => Array.isArray(v) ? v : [], j = d.joining || {};
  const cmap = d.courses && typeof d.courses === 'object' && !Array.isArray(d.courses) ? d.courses : {};
  const course = k => str_(cmap[k] === undefined ? k : cruxText_(cmap[k]), 200);
  const ids = v => arr(v).map(cruxText_).map(x => str_(x, 60)).filter(Boolean);
  const signIds = ids(j.sign_docs), instIds = ids(j.instruments), T = cruxDocTitles_(signIds.concat(instIds)), doc = id => ({ id: id, title: T[id] || '' });
  const training = (Array.isArray(j.training) ? j.training : j.training ? [j.training] : []).map(cruxText_).filter(Boolean);
  return { id: str_(d.id, 40), title: str_(d.title, 200), department: str_(d.department_name || d.department, 120), department_id: str_(d.department, 40), reports_to: cruxText_(d.reports_to).slice(0, 120), purpose: str_(d.purpose, 3000),
    status: str_(d.status, 120), version: str_(d.version, 20), updated_at: str_(d.updated_at, 40), book: str_(d.book, 80),
    responsibilities: arr(d.responsibilities).slice(0, 60).map(x => cruxText_(x).slice(0, 600)),
    kras: arr(d.kras).slice(0, 30).map((k, i) => ({ n: k && k.n !== undefined ? k.n : i + 1, title: str_(k && k.title, 300), desc: str_(k && k.desc, 1500), kpis: arr(k && k.kpis).slice(0, 30) })),
    kpis: arr(d.kpis).slice(0, 80).map((k, i) => ({ n: k && k.n !== undefined ? k.n : i + 1, text: cruxText_(k).slice(0, 800) })),
    joining: { sign_docs: signIds.map(doc), instruments: instIds.map(doc), training: training.map(course), courses: ids(j.courses).map(course) },
    counts: { processes: num_(d.processes_count) || arr(d.processes).length, checklists: num_(d.forms_count) || arr((d.docs || {}).forms).length } };
}
/** A title for the e-mail and the page, whichever shape the snapshot has (older packs kept plain titles). */
function cruxDocName_(x) { return typeof x === 'string' ? x : x ? String(x.title || x.id || '') : ''; }

/** Step 6 on the hire page: the role, a suggestion when the designation has no exact match, the list to choose from, and the KRAs/KPIs. */
function cruxRoleGet_(ctx, a) {
  govReq_(ctx);
  const o = onbRow_(a.id), cur = cruxRoleFor_(o), sug = cur ? null : cruxRoleMatch_(o.designation), pk = cruxPack_(o);
  const out = { mode: cruxMode_(o), ready: cruxReady_(), designation: o.designation, current: cur, suggestion: sug, detail: null, error: '', sent: !!pk.sent_at,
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

/** A fresh link to a CRUX Policy book (PDF): the role book (role_id) or the department book (dept_id). CRUX Policy's links last ten minutes. */
function cruxBook_(ctx, a) {
  govReq_(ctx); a = a || {};
  let key = '', what = a.key ? 'book' : a.role_id ? 'role' : 'department';
  if (a.key) { key = str_(a.key, 80); if (!/^[A-Za-z0-9_.-]+$/.test(key)) throw new Error('Not a CRUX Policy book.'); }
  else if (a.role_id) key = str_(cruxRoleDetail_(str_(a.role_id, 40)).book, 80);
  else if (a.dept_id) key = str_((cruxCall_('get', '/departments/' + encodeURIComponent(str_(a.dept_id, 40))) || {}).book, 80);
  if (!key) throw new Error('CRUX Policy has no book for this ' + what + '.');
  const b = cruxCall_('get', '/books/' + encodeURIComponent(key));
  if (!/^https:\/\//i.test(String(b.url || ''))) throw new Error('CRUX Policy did not return a link to the book.');
  return { url: String(b.url), file: str_(b.file, 200), pages: num_(b.pages), mb: Math.round(num_(b.bytes) / 104857.6) / 10, minutes: Math.round((num_(b.expires_in) || 600) / 60) };
}

/* ---------------- The CRUX Policy library inside the HR tool (read-only): any document by its number, the books, a role's joining set ---------------- */
var CRUX_DOC_ID_RE_ = /^[A-Z]{1,6}-[0-9]{1,4}[A-Z]?$/;
/** Plain blocks for the in-app reader, whatever block types CRUX Policy uses: p (paragraph), t (table), fig (figure caption), lists. */
function cruxBlocks_(blocks) {
  const out = [];
  (Array.isArray(blocks) ? blocks : blocks ? [blocks] : []).slice(0, 400).forEach(b => {
    if (b === null || b === undefined || b === '') return;
    if (typeof b !== 'object') return out.push({ p: String(b).slice(0, 6000) });
    if (typeof b.p === 'string') return out.push({ p: b.p.slice(0, 6000) });
    if (b.t && typeof b.t === 'object') return out.push({ t: { cols: (Array.isArray(b.t.cols) ? b.t.cols : []).slice(0, 12).map(x => cruxText_(x).slice(0, 300)),
      rows: (Array.isArray(b.t.rows) ? b.t.rows : []).slice(0, 300).map(r => (Array.isArray(r) ? r : [r]).slice(0, 12).map(x => cruxText_(x).slice(0, 2000))) } });
    if (b.fig !== undefined) { const fn = cruxText_(b.fig).trim().slice(0, 20); return out.push({ fig: (/^fig(ure)?\b/i.test(fn) ? fn : 'Figure ' + fn) + (b.caption ? ' – ' + cruxText_(b.caption).slice(0, 300) : '') + ' (in the PDF book)' }); }
    const list = ['ol', 'ul', 'b', 'list', 'items', 'bullets'].map(k => b[k]).find(v => Array.isArray(v));
    if (list) return out.push({ ul: list.slice(0, 300).map(x => cruxText_(x).slice(0, 3000)).filter(Boolean), ol: Array.isArray(b.ol) });
    const txt = typeof b.text === 'string' ? b.text : typeof b.note === 'string' ? b.note : cruxText_(b);
    if (txt) out.push({ p: String(txt).slice(0, 6000) });
  });
  return out;
}
/** One CRUX Policy document for the in-app reader – always the version CRUX Policy has now (kept six hours). */
function cruxDocRead_(ctx, a) {
  govReq_(ctx);
  const id = String((a || {}).id || '').trim().toUpperCase();
  if (/^I-/.test(id)) throw new Error(id + ' is a letter: CRUX Policy fills it in for each employee, who signs it online – it has no reading copy. Its fields are in the joining-details form.');
  if (!CRUX_DOC_ID_RE_.test(id)) throw new Error('Enter a document number such as HR-005 or GOV-006.');
  const c = CacheService.getScriptCache(), key = 'CRUXDOCV:' + id, hit = J_(c.get(key) || '', null);
  if (hit && hit.id) return hit;
  let d;
  try { d = cruxCall_('get', '/documents/' + encodeURIComponent(id)); } catch (e) { if (e.code === 404) throw new Error('CRUX Policy has no document ' + id + '.'); throw e; }
  const m = d.meta && typeof d.meta === 'object' ? d.meta : {};
  const out = { id: str_(d.id || id, 40), title: str_(d.title, 300), version: str_(d.version, 20), owner: str_(d.owner || m.owner, 120), updated_at: str_(d.updated_at, 40),
    meta: { category: str_(m.category, 120), status: str_(m.status, 160), effective: str_(m.effective, 160), department: str_(m.department, 120), classification: str_(m.classification, 120), approver: str_(m.approver, 200), review: str_(m.review, 200) },
    sections: (Array.isArray(d.sections) ? d.sections : []).slice(0, 80).map(x => ({ h: cruxText_(x && (x.h !== undefined ? x.h : x.title)).slice(0, 300), blocks: cruxBlocks_(x && (x.blocks || x.content || x.text)) })) };
  try { const txt = JSON.stringify(out); if (txt.length < 95000) c.put(key, txt, 21600); } catch (e) { /* too large to keep – read again next time */ }
  return out;
}
/** The books CRUX Policy builds (PDF): for clients, per department and per role. Kept one hour; each opens through a link valid for ten minutes. */
function cruxBooks_(ctx) {
  govReq_(ctx);
  const c = CacheService.getScriptCache(), hit = J_(c.get('CRUXBOOKS') || '', null); if (hit && hit.books) return hit;
  const b = cruxCall_('get', '/books'), list = Array.isArray(b) ? b : Array.isArray(b.books) ? b.books : [], order = ['client', 'department', 'role'];
  const out = { at: now_(), books: list.slice(0, 400).map(x => ({ key: str_(x && x.key, 80), title: str_(x && x.title, 200), kind: str_(x && x.kind, 30), ref: str_(x && x.ref, 40),
    pages: num_(x && x.pages), mb: Math.round(num_(x && x.bytes) / 104857.6) / 10, built: str_(x && x.built, 40) })).filter(x => x.key)
    .sort((p, q) => (order.indexOf(p.kind) + 9) % 9 - (order.indexOf(q.kind) + 9) % 9 || p.title.localeCompare(q.title)) };
  try { c.put('CRUXBOOKS', JSON.stringify(out), 3600); } catch (e) { /* read again next time */ }
  return out;
}
/** Every CRUX Policy role (from the roles list the link keeps in the sheet), for the library's role picker. */
function cruxRoleList_(ctx) {
  govReq_(ctx);
  return cruxRoles_().filter(r => r.role_id).map(r => ({ role_id: r.role_id, title: r.title, department: r.department_name || r.department })).sort((x, y) => String(x.title).localeCompare(String(y.title)));
}
/** One role as the library shows it: KRAs and KPIs, what is read and signed at joining, the training and the books. */
function cruxRoleInfo_(ctx, a) {
  govReq_(ctx);
  const id = str_((a || {}).role_id, 40);
  if (!cruxRoles_().some(r => r.role_id === id)) throw new Error('No such role in CRUX Policy – Admin › Settings › CRUX Policy link › Test the link refreshes the roles list.');
  return cruxRoleView_(cruxRoleDetail_(id));
}

/** Open issues on the record that still matter. Questions that belonged to the HR tool's own joining kit (retired 25-Dec-2026) no longer count:
 *  the role, KRAs and KPIs come from CRUX Policy (no Position Charter), the probation and notice terms from its HR-042 (no TERMS question), and the
 *  state-leave and time-split questions went with the kit's letters. They stay on the record as they were – only the counts and the forms leave them out. */
var CRUX_SKIP_DISC_ = ['CHARTER_MISSING', 'CHARTER_APPROVAL', 'TERMS', 'STATE_LEAVE', 'TIME_SPLIT', 'ASG_VALIDATE'];
function cruxDisc_(o) { return govDisc_(o).filter(d => CRUX_SKIP_DISC_.indexOf(d.key) < 0); }
/* ---------------- Readiness: what the pack needs (the same shape as the HR-tool kit's readiness, so the joining-details form works unchanged) ---------------- */
function cruxChecks_(o) {
  const P = govPart_(o), em = kitEmailProblem_(o.issue_email || o.personal_email || o.official_email), role = cruxRoleFor_(o);
  const sal = salCurrent_(o.onb_id), r = sal ? J_(sal.result, null) : null, rc = r ? r.reconciliation || {} : {}, inp = sal ? J_(sal.inputs, {}) : {};
  const sg = govSignatory_(o), open = cruxDisc_(o).filter(x => !x.resolved && x.blocking);
  const pin = a => /\b\d{6}\b/.test(String(a || '').replace(/\s(?=\d{3}\b)/g, ''));
  const partM = [em && 'personal e-mail – ' + em, !str_(P.mobile) && 'mobile', !str_(P.curr_address) && 'current address', str_(P.curr_address) && !pin(P.curr_address) && 'current address has no PIN code'].filter(Boolean);
  const posM = [!govPlace_(o) && 'place of work', !(o.joining_date && o.joining_date_status === 'CONFIRMED') && 'confirmed date of joining'].filter(Boolean);
  const newer = sal ? salLatest_(o.onb_id) : null, waiting = newer && newer.status === 'DRAFT' && num_(newer.version) > num_(sal.version) ? newer : null;
  const compP = !r ? ['no salary structure'] : [sal.status !== 'APPROVED' && 'structure v' + sal.version + ' not approved', o.comp_status === 'CONFLICT' && 'compensation basis not confirmed',
    waiting && 'the changed salary (structure v' + waiting.version + ') is not approved yet – the pack would carry v' + sal.version,
    !(rc.check_ctc && rc.check_net && rc.check_components) && 'structure does not reconcile', Math.abs(Math.round(num_(r.gross_monthly) * 12) - Math.round(num_(r.gross_annual))) > 1 && 'monthly × 12 ≠ annual',
    num_(r.gross_monthly) > 0 && num_(r.gross_monthly) * 12 < SAL_MIN_ANNUAL_ && 'gross is only ₹' + Math.round(num_(r.gross_monthly)).toLocaleString('en-IN') + ' a month – the salary looks like a monthly figure saved as yearly; change the salary'].filter(Boolean);
  const sug = role ? null : cruxRoleMatch_(o.designation), ready = cruxReady_();
  const C = [
    ['ROLE', 'Role in CRUX Policy (its KRAs and KPIs go into the pack)', !!(role && !role.missing), !ready ? 'the CRUX Policy link is not set up yet (Admin › Settings › CRUX Policy link)' :
      !role ? (sug ? 'confirm the suggested role ' + sug.title : 'no CRUX Policy role matches "' + o.designation + '" – choose one') : 'role ' + role.role_id + ' is no longer in CRUX Policy – choose again'],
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
  const decisions = cruxDisc_(o).filter(d => !d.resolved && d.blocking).map(d => govDecisionFor_(o, d));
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
  const latest = sal ? salLatest_(o.onb_id) : null;
  if (sal && sal.status !== 'APPROVED') decisions.push({ key: 'SAL_APPROVE', type: 'sal_approve', text: 'Approve the salary structure (Payroll/HR).', sal_id: sal.sal_id });
  else if (latest && latest.status === 'DRAFT' && num_(latest.version) > num_(sal.version)) decisions.push({ key: 'SAL_APPROVE', type: 'sal_approve', sal_id: latest.sal_id,
    text: 'Approve the changed salary – structure v' + latest.version + ': ' + latest.basis + ' ₹' + num_(latest.amount).toLocaleString('en-IN') + ' a year (Payroll/HR). Until then the pack cannot be sent.' });
  if (!(o.joining_date && o.joining_date_status === 'CONFIRMED') && !decisions.some(d => /JOINING_DATE/.test(d.key))) decisions.push({ key: 'POSITION', type: 'position', text: 'Date of joining for the pack.', need: ['joining'], department: o.department || '', joining_date: String(o.joining_date || '').slice(0, 10) });
  if (!recipient && !decisions.some(d => d.key === 'PERSONAL_EMAIL_MISSING' || d.key === 'ISSUE_TO')) decisions.push({ key: 'ISSUE_TO', type: 'email', text: 'E-mail address to send the pack link to.', options: o.official_email ? [{ value: o.official_email, label: 'Official email ' + o.official_email }] : [] });
  const review = [salOpt && decisions.indexOf(salOpt) < 0 ? salOpt : null, decisions.indexOf(sigD) < 0 ? sigD : null, decisions.indexOf(partD) < 0 ? partD : null].filter(Boolean);
  const todo = [];
  if (fail('ROLE')) todo.push({ key: 'ROLE', text: 'Role in CRUX Policy – ' + note('ROLE'), action: cruxReady_() ? 'Choose the role' : '' });
  if (/place of work/.test(note('POSITION'))) todo.push({ key: 'POSITION', text: 'Place of work is not on the record', action: 'Open the record' });
  if (fail('COMP') && /saved as yearly/.test(note('COMP'))) todo.push({ key: 'COMP', text: 'Salary – ' + note('COMP').split('; ').filter(x => /saved as yearly/.test(x)).join(''), action: 'Change the salary' });
  const fails = audit.checks.filter(c => !c.ok).map(c => c.label.split(' (')[0] + (c.note ? ' – ' + c.note : ''));
  return { crux: true, audit: audit, per_document: { CRUX_PACK: fails }, ready: fails.length ? [] : ['CRUX_PACK'], not_ready: fails.length ? ['CRUX_PACK'] : [],
    send_blockers: (recipient ? [] : ['Recipient email not recorded']).concat(fails), decisions: decisions, todo: todo, review: review, recipient: recipient,
    policies_available: [], policies_missing: [], warnings: cruxDisc_(o).filter(d => !d.resolved && !d.blocking).map(d => d.key + ': ' + d.text) };
}

/* ---------------- Standard terms from CRUX Policy: HR-042 sets probation and notice by level ---------------- */
var CRUX_TERMS_DOC_ = 'HR-042';
/** HR-042's "Standard requirements" table, read from CRUX Policy (cached six hours; fresh=true reads it again): each level with probation and notice in days. */
function cruxTerms_(fresh) {
  const c = CacheService.getScriptCache(), hit = fresh ? null : J_(c.get('CRUXTERMS') || '', null); if (hit && hit.levels) return hit;
  const d = cruxCall_('get', '/documents/' + CRUX_TERMS_DOC_), name = CRUX_TERMS_DOC_ + (d.title ? ' (' + str_(d.title, 120) + ')' : '');
  const sec = (d.sections || []).find(x => /standard requirements/i.test(String(x && x.h || ''))) || {};
  const tb = ((sec.blocks || []).find(b => b && b.t && Array.isArray(b.t.rows)) || {}).t;
  if (!tb) throw new Error('CRUX Policy ' + name + ' has no "Standard requirements" table, so probation and notice cannot be read.');
  const row = re => (tb.rows.find(r => re.test(String((r || [])[0] || ''))) || []).slice(1);
  const days = v => { const m = /(\d+)\s*days?/i.exec(String(v || '')); return m ? Number(m[1]) : 0; };
  const pr = row(/^probation$/i), np = row(/notice during probation/i), nc = row(/notice after confirmation/i);
  const levels = (tb.cols || []).slice(1).map((label, i) => ({ label: str_(label, 120), probation: days(pr[i]), probation_notice: days(np[i]), notice: days(nc[i]) }));
  if (!levels.length || levels.some(l => !l.label || !l.probation || !l.probation_notice || !l.notice)) throw new Error('CRUX Policy ' + name + ': probation and notice could not be read in days for every level.');
  const out = { doc: CRUX_TERMS_DOC_, title: str_(d.title, 200), version: str_(d.version, 20), updated_at: str_(d.updated_at, 40), levels: levels };
  c.put('CRUXTERMS', JSON.stringify(out), 21600); return out;
}
/** A first guess of the HR-042 level from the role's title; HR confirms or changes it in the send form. */
function cruxLevelGuess_(terms, title) {
  const t = String(title || '').toLowerCase(), L = terms.levels, pick = re => L.find(l => re.test(l.label.toLowerCase()));
  const top = pick(/avp|above/), mid = pick(/manager|leader/), base = pick(/staff|executive/) || L[0];
  if (top && (/\b(avp|vp|vice president|chief|chairman|director|company secretary)\b/.test(t) || /national head|\bhead\s*[–-]/.test(t))) return top;
  if (mid && /\b(manager|team leader|leader|head|supervisor)\b/.test(t)) return mid;
  return base;
}
/** This hire's level: chosen by HR, or guessed from the CRUX Policy role. */
function cruxLevelFor_(o, terms) {
  terms = terms || cruxTerms_(); const pk = cruxPack_(o), role = cruxRoleFor_(o);
  const chosen = pk.level ? terms.levels.find(l => l.label === pk.level) : null;
  return Object.assign({}, chosen || cruxLevelGuess_(terms, role ? role.title : o.designation), { how: chosen ? 'chosen' : 'suggested' });
}
function cruxLevelSet_(ctx, a) {
  govReq_(ctx); a = a || {};
  const terms = cruxTerms_(), lv = terms.levels.find(l => l.label === str_(a.level, 120));
  if (!lv) throw new Error('Choose one of the levels in CRUX Policy ' + terms.doc + '.');
  withLock_(() => {
    const o = onbRow_(a.id), pk = cruxPack_(o); if (pk.level === lv.label) return;
    writeRow_('Onboarding', o, { crux_pack: JSON.stringify(Object.assign({}, pk, { level: lv.label })), updated_at: now_() });
    audit_(ctx, 'CRUX_LEVEL_SET', 'Onboarding', o.onb_id, o.req_id, 'level', pk.level || '', lv.label, 'Level for probation and notice (CRUX Policy ' + terms.doc + ')');
  });
  return cruxPreflight_(ctx, a.id);
}

/* ---------------- The pack: fields, the e-mail with the personal link, sending, signing status ---------------- */
var CRUX_ST_LABEL_ = { sent: 'link sent – not opened yet', opened: 'opened – not signed yet', signed: 'signed', revoked: 'link withdrawn in CRUX Policy' };
/**
 * What CRUX Policy prints in the pack: this hire's confirmed joining details, the approved salary structure and HR-042's terms for the hire's level.
 * Formats follow CRUX Policy's appointment letter: dates as YYYY-MM-DD, probation in months, notice in days, pay as plain numbers.
 * Working days, office hours and lunch are not sent: the letter prints CRUX Policy's own standard (HR-005).
 */
function cruxFields_(o) {
  const sal = salCurrent_(o.onb_id), r = sal ? J_(sal.result, {}) || {} : {}, P = govPart_(o), sg = govSignatory_(o), lv = cruxLevelFor_(o);
  const earn = re => Math.round(num_(((r.earnings || []).find(x => re.test(x.head)) || {}).monthly));
  const basic = earn(/^Basic/i), hra = earn(/House Rent|\bHRA\b/i), gross = Math.round(num_(r.gross_monthly));
  const erPf = Math.round((r.employer || []).filter(x => /Employer PF|EPF admin/i.test(x.head)).reduce((a, x) => a + num_(x.monthly), 0));
  const iso = v => (/^(\d{4}-\d{2}-\d{2})/.exec(String(v || '')) || [])[1] || '';
  if (lv.probation % 30) throw new Error('CRUX Policy ' + CRUX_TERMS_DOC_ + ' sets probation at ' + lv.probation + ' days, but its appointment letter counts probation in whole months – CRUX Policy has to change the letter first.');
  return { emp_code: str_(o.employee_code, 40), emp_addr: str_(P.curr_address, 300), location: kitPlaceFull_(o) || govPlace_(o), join_date: iso(o.joining_date), letter_date: today_(),
    ref: govRef_(o, num_(cruxPack_(o).version) + 1).replace('/APPT/', '/AL/'),
    probation: lv.probation / 30, probation_notice: lv.probation_notice, notice: lv.notice,
    basic: basic, hra: hra, other: Math.max(0, gross - basic - hra), gross: gross, employer_pf: erPf, ctc: Math.round(num_((r.reconciliation || {}).ctc_annual)),
    co_rep: str_(sg.name, 120), co_rep_role: str_(sg.designation, 120) };
}
/** The same field labels HR sees before sending – so what CRUX Policy prints is checked by a person first. */
var CRUX_FIELD_LABELS_ = [['emp_code', 'Employee code'], ['emp_addr', 'Address in the letter'], ['location', 'Place of work'], ['join_date', 'Date of joining'], ['letter_date', 'Letter date'], ['ref', 'Reference'],
  ['probation', 'Probation'], ['probation_notice', 'Notice during probation'], ['notice', 'Notice after confirmation'],
  ['basic', 'Basic (₹ a month)'], ['hra', 'HRA (₹ a month)'], ['other', 'Other allowances (₹ a month)'], ['gross', 'Gross (₹ a month)'], ['employer_pf', 'Employer PF (₹ a month)'], ['ctc', 'CTC (₹ a year)'],
  ['co_rep', 'Signs for the Company'], ['co_rep_role', 'Their designation']];
/** The fields as HR reads them in the form (the raw value goes to CRUX Policy; "shown" is how the letter reads). */
function cruxFieldsShown_(f, lv) {
  const shown = { join_date: longDate_(f.join_date), letter_date: longDate_(f.letter_date) + ' (the day the pack is made)', probation: f.probation + ' months (' + lv.probation + ' days in ' + CRUX_TERMS_DOC_ + ')',
    probation_notice: f.probation_notice + ' days', notice: f.notice + ' days' };
  return CRUX_FIELD_LABELS_.map(l => ({ key: l[0], label: l[1], value: f[l[0]], shown: shown[l[0]] }))
    .concat([{ key: 'hours', label: 'Working days, office hours and lunch', value: '', shown: 'CRUX Policy\'s standard (HR-005)' }]);
}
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
  const linkSaid = rd.audit.checks.some(c => c.key === 'ROLE' && !c.ok && /link is not set up/.test(c.note));   // the role check already says so
  const missing = [].concat(rd.send_blockers, !route.ok ? [route.note] : [], !cruxReady_() && !linkSaid ? ['The CRUX Policy link is not set up (Admin › Settings › CRUX Policy link)'] : []);
  let terms = null, lv = null; if (cruxReady_()) try { terms = cruxTerms_(); lv = cruxLevelFor_(o, terms); } catch (e) { missing.push('Standard terms from CRUX Policy – ' + String(e.message || e).slice(0, 300)); }
  let fields = null; if (lv && rd.audit.score === rd.audit.max) try { fields = cruxFields_(o); } catch (e) { missing.push(String(e.message || e).slice(0, 300)); }
  return { crux: true, employee: o.subject_name, recipient: rd.recipient, cc: cc.filter((v, i, a) => v && a.indexOf(v) === i), sender: route.ok ? route.from : '', sent_via: route.via, from_ok: route.ok, from_note: route.note || '',
    relay_ready: route.ok, relay_note: route.note || '', app_sender: { from: Session.getEffectiveUser().getEmail(), name: setting_('EMAIL_SENDER_NAME', 'Crux India HR'), reply_to: hrAddr_() },
    package: pk.sent_at ? { version: num_(pk.version) || 1, status: 'FINAL', email_status: 'SENT', sent_at: pk.sent_at } : null, pack: cruxPackView_(o),
    role: role, fields: fields ? cruxFieldsShown_(fields, lv) : null,
    level: lv ? { current: lv.label, how: lv.how, doc: terms.doc, version: terms.version, options: terms.levels.map(l => ({ label: l.label, text: 'probation ' + l.probation + ' days · notice ' + l.probation_notice + ' days in probation, ' + l.notice + ' days after' })) } : null,
    attached: ['The employee\'s personal link to the joining pack in CRUX Policy (training first, then the documents to sign online), and copies to print and sign (appointment letter, compensation annexure, role with KRAs and KPIs, code of conduct and policies) – you review them in the e-mail'], excluded: [],
    audit: rd.audit, decisions: rd.decisions, review: rd.review, todo: rd.todo, missing: missing, policies_missing: [], warnings: rd.warnings,
    status: missing.length ? 'BLOCKED' : pk.sent_at ? 'ALREADY_SENT' : 'READY', need_build: false };
}

/** The welcome e-mail with the personal link. link: the real link, or null for the preview (the link is created when HR sends). */
function cruxMail_(o, link, pk, role, opts) {
  opts = opts || {};
  const hr = emails_(setting_('HR_EMAIL'))[0] || 'hr@cruxindia.co.in', sal = salut_(o), dojL = longDate_(o.joining_date), place = kitPlaceFull_(o) || govPlace_(o), company = setting_('COMPANY_NAME') || 'Crux';
  const past = !!o.joining_date && String(o.joining_date).slice(0, 10) <= today_(), again = !!link && (pk.again !== undefined ? !!pk.again : (pk.previous || []).some(p => p.sent_at));
  const rows = [['Designation', o.designation], ['Department', o.department], ['Place of work', place], ['Reporting authority', o.reporting_to], ['Date of joining', dojL], ['HR contact', hr]].filter(r => r[1]);
  const items = (pk.items || []).map(x => x.title).filter(Boolean), rv = pk.role || role || {}, rj = rv.joining || {};
  const signDocs = items.length ? items : (rj.sign_docs || []).concat(rj.instruments || []).map(cruxDocName_).filter(Boolean);
  const course = [].concat(rj.training || []).map(cruxDocName_).filter(Boolean)[0] || '';
  const training = pk.training !== undefined && pk.training !== null ? !!pk.training : !!course;
  const subject = (again ? 'Updated: ' : '') + 'Welcome to ' + company + ' – your joining pack';
  const intro = (past ? 'Welcome aboard! Further to your joining on ' + dojL + ', your joining pack as ' + o.designation + ' is ready.' : 'We are delighted to confirm your appointment as ' + o.designation + '. Your joining pack is ready.') +
    ' It is in CRUX Policy, the Company\'s policy system, where you read and sign your documents online.';
  const steps = ['Open your personal link below. It is meant only for you – please do not forward it.', training ? 'Complete the short training first' + (course ? ' (' + course + ')' : '') + ' – you can sign once you have passed it.' : '',
    'Read each document and sign it online' + (signDocs.length ? ': ' + signDocs.join(', ') + '.' : '.'),
    opts.copies ? 'Copies of your appointment letter, salary structure, role and these documents are attached to this e-mail: please print them, sign where marked and hand them to HR on your joining day.' : '',
    'Please finish within seven days of receiving this e-mail.', 'For any question, reply to this e-mail – it reaches HR.'].filter(Boolean);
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
  const o = onbRow_(onbId), pp = cruxPreviewParts_(o, pf), pk = pp.pk, keep = pp.keep, mail = pp.mail;
  return { from: hrAddr_(), route_ok: pf.from_ok, route_note: pf.from_ok ? '' : pf.from_note, to: [pf.recipient], cc: pf.cc, bcc: [], reply_to: emails_(setting_('HR_EMAIL'))[0] || hrAddr_(), subject: mail.subject, body: mail.plain, html: mail.html,
    attachments: cruxMailFiles_(ctx, o, pk, keep, pp.rv).map(a => ({ ref: a.ref || '', name: a.name, label: a.label || '', group: a.group, on: a.on !== false, note: a.note || '' })),
    attach_note: keep ? 'In step with the link: the pack holds ' + (pk.items || []).length + ' item(s), made ' + d_(pk.created_at) + '.' : 'Until the link is made these follow the role\'s joining set in CRUX Policy; the exact list is fixed when the link is made.',
    already_sent: pf.status === 'ALREADY_SENT', single_to: true, onb_id: onbId,
    tokens: [{ token: MAIL_PACK_TOKEN_, label: 'the employee\'s personal link ("Open my joining pack")' }],
    pack: { made: !!keep, sign_url: keep ? pk.sign_url : '', made_at: keep ? pk.created_at || '' : '', sent_before: !!pk.sent_at },
    note: (keep ? (pk.sent_at ? 'The same personal link as before is sent again.' : 'The personal link was made in CRUX Policy on ' + d_(pk.created_at) + ' – the same link goes in this e-mail.') : pk.sent_at ? 'The joining details changed since the last pack, so CRUX Policy makes a new pack and link (when you click "Make the link now" or Send). The e-mail tells the employee to use only the new link.' : 'CRUX Policy makes the pack and the personal link when you click "Make the link now" (to check it first) or Send.') +
'' };
}
/** The joining-pack e-mail as the e-mail window shows it: the personal link as a marker (filled in when it goes). */
function cruxPreviewParts_(o, pf) {
  const pk = cruxPack_(o), role = cruxRoleFor_(o); let rv = null;
  try { rv = role ? cruxRoleView_(cruxRoleDetail_(role.role_id)) : null; } catch (e) { rv = null; }
  const keep = cruxPackLive_(o, pk, role, pf.recipient);
  return { pk: pk, role: role, rv: rv, keep: keep, mail: cruxMail_(o, MAIL_PACK_TOKEN_, keep ? pk : { version: num_(pk.version) + 1, again: !!pk.sent_at || (pk.previous || []).some(p => p.sent_at) }, rv, { copies: true }) };
}
/* ---------------- The joining-pack e-mail's attachments, in step with the pack (v7.10 / v7.11) ---------------- */
function cruxFileName_(id, title, ver) { return (String(id || '') + ' ' + String(title || '')).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() + (ver ? ' v' + ver : '') + '.pdf'; }
/** A document's version and classification (small, kept six hours): enough to name its copy and check it matches the pack. */
function cruxDocMeta_(ctx, id) {
  const c = CacheService.getScriptCache(), key = 'CRUXMETA:' + id, hit = J_(c.get(key) || '', null); if (hit && hit.id) return hit;
  const d = cruxDocRead_(ctx, { id: id }), out = { id: d.id, title: d.title, version: d.version, classification: (d.meta || {}).classification || '' };
  try { c.put(key, JSON.stringify(out), 21600); } catch (e) { /* asked again next time */ }
  return out;
}
/**
 * The documents the joining-pack e-mail carries for the employee to print, sign and hand over – in step with the pack in the link:
 * the appointment letter (the HR tool's copy, filled with exactly the details sent to CRUX Policy, until CRUX Policy can send its own),
 * the compensation annexure (the approved salary structure), the role with its KRAs and KPIs (CRUX Policy's role, as in the pack) and a
 * copy of every document of the pack (code of conduct, policies, charters) in the pack's version. Each is suggested and ticked; HR reviews
 * (View) and unticks what should not go. The letters CRUX Policy fills in (undertakings, declarations) are listed as signed in the link.
 * → [{ ref, name, label, group: 'suggested' | 'info', on, note, blob }]
 */
function cruxMailFiles_(ctx, o, pk, keep, rv) {
  let out = []; const sal = salCurrent_(o.onb_id), nm = String(o.subject_name).replace(/[\\/:*?"<>|]+/g, ' ').trim(); pk = pk || {};
  let f = null; try { f = keep && pk.fields && pk.fields.ref ? pk.fields : cruxFields_(o); } catch (e) { f = null; }
  if (f) {
    const ap = cruxApptCopy_(o, f);
    if (ap.error) out.push({ group: 'info', name: 'Letter of Appointment (copy to sign)', note: 'Not attached – ' + ap.error });
    else out.push({ ref: 'appt', group: 'suggested', on: true, name: 'Letter of Appointment – ' + nm + '.pdf',
      label: 'To print and sign – the HR tool\'s letter with the same details as the appointment letter in the link (ref. ' + f.ref + '; wording from the HR tool\'s approved template), until CRUX Policy can send its own',
      blob: () => cruxApptPdf_(o, f) });
  }
  if (sal && sal.status === 'APPROVED') out.push({ ref: 'salary', group: 'suggested', on: true, name: 'Compensation Annexure – ' + nm + '.pdf',
    label: 'Salary structure – the same approved figures as the appointment letter (structure v' + num_(sal.version) + ')', blob: () => salPdf_(o, sal) });
  const role = keep && pk.role && (pk.role.kras || pk.role.responsibilities) ? pk.role : rv;
  if (role && ((role.kras || []).length || (role.responsibilities || []).length)) out.push({ ref: 'role', group: 'suggested', on: true,
    name: ('Role, KRAs and KPIs – ' + (role.title || o.designation) + ' – ' + nm).replace(/[\\/:*?"<>|]+/g, ' ') + '.pdf',
    label: 'To read and sign – the role\'s purpose, responsibilities, KRAs and KPIs from CRUX Policy (' + (role.id || '') + (role.version ? ' v' + role.version : '') + ')', blob: () => cruxRolePdf_(o, role) });
  const rj = (rv && rv.joining) || ((pk.role || {}).joining) || {};
  const items = keep && (pk.items || []).length ? pk.items.map(x => ({ id: x.id, title: x.title, type: x.type, version: x.version }))
    : (rj.sign_docs || []).map(x => ({ id: x && x.id || x, title: x && x.title || '', type: 'document' })).concat((rj.instruments || []).map(x => ({ id: x && x.id || x, title: x && x.title || '', type: 'letter' })));
  items.forEach(x => {
    const id = String(x.id || '').trim().toUpperCase(), title = x.title || id; if (!id) return;
    if (x.type === 'letter' || /^I-/.test(id)) return out.push({ group: 'info', name: id + ' ' + title, note: id === 'I-HR-02' && out.some(a => a.ref === 'appt')
      ? 'Filled in and signed online in the link – the HR tool\'s copy above goes until CRUX Policy can send this one' : 'Filled in and signed online in the link – CRUX Policy cannot send a filled copy yet' });
    let m = null; try { m = cruxDocMeta_(ctx, id); } catch (e) { return out.push({ group: 'info', name: id + ' ' + title, note: 'Read in the link – CRUX Policy could not be asked for a copy just now' }); }
    const dn = id + ' ' + (m.title || title);
    if (keep && x.version && m.version && String(x.version) !== String(m.version)) return out.push({ group: 'info', name: dn, note: 'CRUX Policy now has version ' + m.version + ' but the link shows version ' + x.version + ' – a copy would not match, so none is attached' });
    out.push({ ref: 'doc:' + id, group: 'suggested', on: true, name: cruxFileName_(id, m.title || title, m.version),
      label: 'Copy to read and sign – the same version as in the link (v' + (m.version || '?') + (m.classification ? ', ' + m.classification + ' – for the employee only' : '') + ')', blob: () => cruxDocPdf_(ctx, id, o) });
  });
  // more copies than one e-mail carries (MAIL_ATT_MAX_ files): the documents go together as one PDF, each still with its own signature block
  const docs = out.filter(a => a.ref && a.ref.indexOf('doc:') === 0);
  if (out.filter(a => a.group === 'suggested').length > MAIL_ATT_MAX_ && docs.length > 1) {
    const ids = docs.map(a => a.ref.slice(4)), at = out.indexOf(docs[0]);
    out = out.filter(a => docs.indexOf(a) < 0);
    out.splice(at, 0, { ref: 'docs', group: 'suggested', on: true, name: ('Policies and documents to read and sign – ' + nm).replace(/[\\/:*?"<>|]+/g, ' ') + '.pdf',
      label: docs.length + ' documents in one file, as one e-mail carries at most ' + MAIL_ATT_MAX_ + ' files – the same versions as in the link, each with its own signature block (' + ids.join(', ') + ')',
      blob: () => cruxDocsPdf_(ctx, ids, o, nm) });
  }
  return out;
}
/** The appointment letter from the HR tool's approved template and clauses, filled with the details sent to CRUX Policy (same reference and date). */
function cruxApptCopy_(o, f) {
  const tpl = tplCurrent_('APPOINTMENT_LETTER');
  if (!tpl) return { error: 'the HR tool has no appointment-letter template' };
  if (tpl.status !== 'APPROVED') return { error: 'the HR tool\'s appointment-letter template is not approved' };
  const sl = salut_(o), fields = { 'emp.name': (sl ? sl + ' ' : '') + o.subject_name, 'emp.address': f.emp_addr, 'role.designation': o.designation, 'role.department': o.department, 'role.location': f.location,
    'role.shift': 'as set out in the Company\'s Attendance, Working Hours, Shifts, Leave & Holiday Policy (HR-005)', 'terms.joining_date': f.join_date, 'terms.gross_monthly': f.gross, 'terms.ctc_annual': f.ctc,
    'terms.probation_months': f.probation, 'terms.notice_days': f.notice };
  const doc = { doc_id: f.ref, version: 1, issued_at: f.letter_date, body: tpl.body, fields: JSON.stringify(fields), clause_versions: '{}' }, r = docResolve_(doc, true);
  if (r.missing.length) return { error: 'missing ' + r.missing.join(', ') };
  if (r.proposed.length) return { error: 'clauses not approved yet: ' + r.proposed.join(', ') };
  return { doc: doc, markup: r.markup };
}
function cruxApptPdf_(o, f) {
  const ap = cruxApptCopy_(o, f); if (ap.error) throw new Error('Appointment letter copy: ' + ap.error);
  const html = markupToHtml_(ap.markup, { title: 'Letter of Appointment – ' + o.subject_name, sigs: { COMPANY: { name: f.co_rep, designation: f.co_rep_role }, EMPLOYEE: { name: o.subject_name } } });
  return Utilities.newBlob(html, 'text/html', 'appointment.html').getAs('application/pdf').setName('Letter of Appointment – ' + String(o.subject_name).replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.pdf');
}
/** The employee's signature block for a document copy that is printed, signed and handed over. */
function cruxAckHtml_(o, what) {
  return '<div style="margin-top:28px;page-break-inside:avoid"><p><i>I have read and understood ' + esc_(what) + ' and agree to follow it.</i></p>' +
    '<table style="width:100%;border:0"><tr><td style="border:0;width:50%;padding:36px 24px 0 0;vertical-align:bottom"><div style="border-top:1px solid #1d2433;width:80%;margin-bottom:4px"></div><b>Employee signature</b><br>' + esc_(o.subject_name) + '</td>' +
    '<td style="border:0;width:50%;padding:36px 0 0;vertical-align:bottom">Employee code: ' + esc_(o.employee_code || '') + '<br><br>Date: ____________</td></tr></table></div>';
}
/** The role from CRUX Policy – purpose, responsibilities, KRAs with their KPIs – as a page to read and sign. */
function cruxRolePdf_(o, rv) {
  const lh = letterhead_(), kpiText = n => ((rv.kpis || []).find(k => String(k.n) === String(n)) || {}).text || ('KPI ' + n);
  const html = '<html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;font-size:10.5pt;color:#1d2433;margin:28px}h1{font-size:15pt;color:#0b2a5b;margin:2px 0 8px}h2{font-size:12pt;color:#0b2a5b;margin:16px 0 6px}' +
    'table{border-collapse:collapse;width:100%;margin:6px 0}td,th{border:1px solid #dfe6f1;padding:5px 7px;text-align:left;vertical-align:top}th{background:#f1f5fb}.muted{color:#5b6b85;font-size:9pt}</style></head><body>' +
    '<div class="muted">' + esc_(fullLegal_(lh)) + ' · from CRUX Policy, role ' + esc_(rv.id || '') + (rv.version ? ' version ' + esc_(rv.version) : '') + '</div><h1>Role, responsibilities, KRAs and KPIs</h1>' +
    '<table><tr><td style="width:30%">Employee</td><td>' + esc_(o.subject_name) + '</td></tr><tr><td>Role</td><td>' + esc_(rv.title || o.designation) + '</td></tr><tr><td>Department</td><td>' + esc_(rv.department || o.department || '') + '</td></tr>' +
    (rv.reports_to ? '<tr><td>Reports to</td><td>' + esc_(rv.reports_to) + '</td></tr>' : '') + '</table>' +
    (rv.purpose ? '<h2>Purpose of the role</h2><p>' + esc_(rv.purpose) + '</p>' : '') +
    ((rv.responsibilities || []).length ? '<h2>Responsibilities</h2><ul>' + rv.responsibilities.map(x => '<li>' + esc_(x) + '</li>').join('') + '</ul>' : '') +
    ((rv.kras || []).length ? '<h2>Key result areas (KRAs) and how they are measured (KPIs)</h2><table><tr><th style="width:6%">#</th><th style="width:34%">KRA</th><th>KPIs</th></tr>' +
      rv.kras.map(k => '<tr><td>' + esc_(k.n) + '</td><td><b>' + esc_(k.title) + '</b>' + (k.desc ? '<br>' + esc_(k.desc) : '') + '</td><td>' + (k.kpis || []).map(n => esc_(kpiText(n))).join('<br>') + '</td></tr>').join('') + '</table>' : '') +
    cruxAckHtml_(o, 'my role, responsibilities, KRAs and KPIs') + '</body></html>';
  return Utilities.newBlob(html, 'text/html', 'role.html').getAs('application/pdf').setName(('Role, KRAs and KPIs – ' + (rv.title || o.designation) + ' – ' + o.subject_name).replace(/[\\/:*?"<>|]+/g, ' ') + '.pdf');
}
/** A figure caption for the printed copy: "Figure 1 – caption", said once (the reader's blocks already carry "Figure" and "(in the PDF book)"). */
function cruxFigText_(f) { let t = String(f === undefined || f === null ? '' : f).trim().replace(/\s*\(in the PDF book\)\s*$/i, ''); if (!/^figure\b/i.test(t)) t = 'Figure ' + t; return t; }
var CRUX_DOC_CSS_ = 'body{font-family:Arial,sans-serif;font-size:10.5pt;color:#1d2433;margin:28px}h1{font-size:16pt;color:#0b2a5b;margin:2px 0 8px}h2{font-size:12pt;color:#0b2a5b;margin:16px 0 6px}' +
  'table{border-collapse:collapse;width:100%;margin:6px 0}td,th{border:1px solid #dfe6f1;padding:5px 7px;text-align:left;vertical-align:top}th{background:#f1f5fb}.muted{color:#5b6b85;font-size:9pt}';
/** A CRUX Policy document's printable body – its sections, tables and lists, with the employee's signature block. */
function cruxDocHtml_(ctx, id, o) {
  const d = cruxDocRead_(ctx, { id: id }), m = d.meta || {};
  const table = t => '<table>' + ((t.cols || []).length ? '<tr>' + t.cols.map(c => '<th>' + esc_(c) + '</th>').join('') + '</tr>' : '') + (t.rows || []).map(r => '<tr>' + [].concat(r).map(c => '<td>' + esc_(c) + '</td>').join('') + '</tr>').join('') + '</table>';
  const block = b => b.p ? '<p>' + esc_(b.p) + '</p>' : b.ul ? '<ul>' + b.ul.map(x => '<li>' + esc_(x) + '</li>').join('') + '</ul>' : b.t ? table(b.t) : b.fig ? '<p class="muted">' + esc_(cruxFigText_(b.fig)) + (b.caption ? ' – ' + esc_(b.caption) : '') + ' – the picture is in CRUX Policy</p>' : '';
  const body = '<div class="muted">CRUX Policy · ' + esc_(d.id) + ' · version ' + esc_(d.version) + (m.classification ? ' · ' + esc_(m.classification) + ' – for the employee only' : '') + '</div><h1>' + esc_(d.title) + '</h1>' +
    '<p class="muted">Copy to read and sign. The same version is in CRUX Policy, through your personal link.</p>' +
    (d.sections || []).map(x => (x.h ? '<h2>' + esc_(x.h) + '</h2>' : '') + (x.blocks || []).map(block).join('')).join('') + (o ? cruxAckHtml_(o, 'this document (' + d.id + ' ' + d.title + ', version ' + d.version + ')') : '');
  return { d: d, body: body };
}
/** A CRUX Policy document as a copy to read and sign. */
function cruxDocPdf_(ctx, id, o) {
  const x = cruxDocHtml_(ctx, id, o);
  return Utilities.newBlob('<html><head><meta charset="utf-8"><style>' + CRUX_DOC_CSS_ + '</style></head><body>' + x.body + '</body></html>', 'text/html', 'doc.html')
    .getAs('application/pdf').setName(cruxFileName_(x.d.id, x.d.title, x.d.version));
}
/** Several CRUX Policy documents in one PDF (when one e-mail cannot carry a file each): a contents page, then each document on its own pages with its signature block. */
function cruxDocsPdf_(ctx, ids, o, nm) {
  const parts = ids.map(id => cruxDocHtml_(ctx, id, o));
  const html = '<html><head><meta charset="utf-8"><style>' + CRUX_DOC_CSS_ + '</style></head><body><div class="muted">CRUX Policy</div><h1>Policies and documents to read and sign</h1>' +
    '<p>' + esc_(o.subject_name) + ' – ' + parts.length + ' documents, the same versions as in CRUX Policy through your personal link. Each has its own signature block.</p><ol>' +
    parts.map(x => '<li>' + esc_(x.d.id + ' ' + x.d.title) + ' (version ' + esc_(x.d.version) + ')</li>').join('') + '</ol>' +
    parts.map(x => '<div style="page-break-before:always">' + x.body + '</div>').join('') + '</body></html>';
  return Utilities.newBlob(html, 'text/html', 'docs.html').getAs('application/pdf').setName(('Policies and documents to read and sign – ' + nm).replace(/[\\/:*?"<>|]+/g, ' ') + '.pdf');
}
/** "View" on a suggested attachment in the e-mail window: made the same way as when the e-mail goes. a: { id, ref } */
function cruxMailFile_(ctx, a) {
  govReq_(ctx); a = a || {};
  const o = onbRow_(a.id), pf = cruxPreflight_(ctx, a.id), pp = cruxPreviewParts_(o, pf);
  const f = cruxMailFiles_(ctx, o, pp.pk, pp.keep, pp.rv).find(x => x.ref && x.ref === str_(a.ref, 80)); if (!f) throw new Error('That attachment is not offered for this e-mail.');
  const b = f.blob(); return { name: b.getName(), mime: b.getContentType() || 'application/pdf', base64: Utilities.base64Encode(b.getBytes()) };
}
/** The pack already made in CRUX Policy is the one to send: same role, name, address and details, and not withdrawn. */
function cruxPackLive_(o, pk, role, to) { return !!(pk && pk.id && role && pk.fields_hash === cruxHash_(role.role_id, o.subject_name, to, cruxFields_(o)) && pk.status !== 'revoked'); }
/** The joining pack goes to one address: changing it in the e-mail window changes the employee's e-mail on the record (and so the pack's contact). */
function cruxRecipientSet_(ctx, onbId, to) {
  to = String(to || '').trim().toLowerCase(); const prob = kitEmailProblem_(to); if (prob) throw new Error('The employee\'s e-mail ' + (to ? to + ' ' : '') + 'is ' + prob + '.');
  const o = onbRow_(onbId), was = String(o.issue_email || o.personal_email || '').toLowerCase(); if (to === was) return false;
  withLock_(() => { writeRow_('Onboarding', onbRow_(onbId), { issue_email: to, updated_at: now_() });
    audit_(ctx, 'ISSUE_EMAIL_CHANGED', 'Onboarding', onbId, o.req_id, 'issue_email', was, to, 'Changed in the joining-pack e-mail window'); });
  return true;
}
/**
 * The pack and its personal link in CRUX Policy (POST /onboarding), made once per set of joining details and reused –
 * by "Make the link now" (so HR checks it before sending) and by Send. Nothing is e-mailed here.
 */
function cruxPackEnsure_(ctx, onbId) {
  const lock = LockService.getScriptLock(); if (!lock.tryLock(30000)) throw new Error('Busy – try again in a moment.');
  try {
    DB_.cache = {}; const o0 = onbRow_(onbId), p0 = cruxPack_(o0), r0 = cruxRoleFor_(o0);
    if (cruxPackLive_(o0, p0, r0, o0.issue_email || o0.personal_email)) return p0;
    if (p0.making_at && Date.now() - new Date(p0.making_at).getTime() < 90000) throw new Error('The personal link is being made right now – try again in a moment.');
    writeRow_('Onboarding', o0, { crux_pack: JSON.stringify(Object.assign({}, p0, { making_at: now_() })) }); finish_();
  } finally { lock.releaseLock(); }
  const o = onbRow_(onbId), role = cruxRoleFor_(o), to = o.issue_email || o.personal_email, fields = cruxFields_(o), hash = cruxHash_(role.role_id, o.subject_name, to, fields);
  let pk = cruxPack_(o);
  try {
    const res = cruxCall_('post', '/onboarding', { designation: role.role_id, name: o.subject_name, contact: to, fields: fields });
    if (!res.id || !res.sign_url) throw new Error('CRUX Policy did not return a signing link.');
    cruxRememberTitles_(res.items);
    let snap = null; try { snap = cruxRoleView_(cruxRoleDetail_(role.role_id)); } catch (e) { snap = { id: role.role_id, title: role.title }; }
    pk = Object.assign({}, pk, { id: String(res.id), sign_url: String(res.sign_url), pack: res.pack || '', pack_title: str_(res.pack_title, 300), training: res.training === undefined ? null : res.training,
      items: (Array.isArray(res.items) ? res.items : []).slice(0, 60).map(x => ({ type: str_(x.type, 40), id: str_(x.id, 60), title: str_(x.title, 300), version: str_(x.version, 20) })), status_url: str_(res.status_url, 500),
      fields_hash: hash, fields: fields, level: cruxLevelFor_(o).label, role: snap, role_id: role.role_id, status: 'sent', opened_at: '', signed_at: '', training_passed: null, created_at: now_(), created_by: ctx.email, version: num_(pk.version) + 1,
      previous: pk.id ? (pk.previous || []).concat([{ id: pk.id, sent_at: pk.sent_at || '', replaced_at: now_() }]) : (pk.previous || []), sent_at: pk.sent_at || '', making_at: '' });
    withLock_(() => {   // keep the pack id at once: if only the e-mail fails, the retry reuses this pack
      const o2 = onbRow_(onbId); writeRow_('Onboarding', o2, { crux_pack: JSON.stringify(Object.assign({}, pk, { sending_at: cruxPack_(o2).sending_at || '' })) });
      audit_(ctx, 'CRUX_PACK_CREATED', 'Onboarding', onbId, o.req_id, 'crux_pack', '', pk.id, (pk.pack_title || 'Joining pack') + ' for role ' + role.role_id + ' (' + pk.items.length + ' items)');
    });
    return cruxPack_(onbRow_(onbId));
  } catch (e) {
    try { withLock_(() => { const o2 = onbRow_(onbId); writeRow_('Onboarding', o2, { crux_pack: JSON.stringify(Object.assign({}, cruxPack_(o2), { making_at: '' })) }); }); } catch (e2) { console.error(e2); }
    throw e;
  }
}
/** "Make the link now" in the e-mail window: the pack is made in CRUX Policy (not e-mailed) and checked, so HR sees the real link before sending. a: { id, to } */
function cruxPackLink_(ctx, a) {
  govReq_(ctx); a = a || {};
  if (!cruxMode_(onbRow_(a.id))) throw new Error('This hire\'s joining kit came from the HR tool – there is no CRUX Policy link.');
  const pf = cruxPreflight_(ctx, a.id); if (pf.status === 'BLOCKED') throw new Error('Not ready: ' + pf.missing.join('; '));
  if (str_(a.to)) { const T = mailAddrList_(a.to); if (T.bad.length || T.ok.length !== 1) throw new Error('The joining pack goes to one e-mail address – correct To first.'); cruxRecipientSet_(ctx, a.id, T.ok[0]); }
  const pk = cruxPackEnsure_(ctx, a.id);
  return { sign_url: pk.sign_url, made_at: pk.created_at, pack_title: pk.pack_title || '', check: Object.assign({ url: pk.sign_url }, cruxLinkCheck_(ctx, a.id)) };
}
/** Is the personal link working? Asked of CRUX Policy (the pack exists and is not withdrawn or replaced) and the signing site – the link itself is not opened. */
function cruxLinkCheck_(ctx, onbId) {
  const o = onbRow_(onbId), pk = cruxPack_(o), role = cruxRoleFor_(o);
  if (!cruxPackLive_(o, pk, role, o.issue_email || o.personal_email)) return { ok: null, kind: 'pack', note: 'Not made yet – CRUX Policy makes it when you send. Click "Make the link now" to check it first.' };
  let st; try { st = cruxCall_('get', '/onboarding/' + encodeURIComponent(pk.id)); } catch (e) { return { ok: false, kind: 'pack', note: 'CRUX Policy did not answer – ' + String(e.message || e).slice(0, 120) }; }
  const status = String(st.status || '').toLowerCase(), live = ['revoked', 'withdrawn', 'expired', 'deleted'].indexOf(status) < 0 && !st.superseded_by;
  const site = cruxSignSite_(pk.sign_url); let code = 0;
  if (site) { try { code = UrlFetchApp.fetch(site, { method: 'get', muteHttpExceptions: true, followRedirects: true }).getResponseCode(); } catch (e) { code = 0; } }
  const siteOk = code >= 200 && code < 400, mailed = (pk.history || []).some(x => /SENT/.test(x.action) && String(x.note || '').indexOf('pack ' + pk.id) >= 0);
  return { ok: live && siteOk, kind: 'pack', url: pk.sign_url, status: status, code: code,
    note: (live ? 'CRUX Policy has this pack – ' + (status === 'sent' && !mailed ? 'ready, not e-mailed yet' : CRUX_ST_LABEL_[status] || status || 'live') : 'CRUX Policy says this link is ' + (st.superseded_by ? 'replaced by a newer pack' : status)) + ' · the signing site ' + (siteOk ? 'answers' : 'did not answer' + (code ? ' (' + code + ')' : '')) };
}
/** The signing site without the personal part of the link (a token after # never reaches the server; one in the path or query is left out). */
function cruxSignSite_(u) {
  const base = String(u || '').split('#')[0], m = base.match(/^(https?:\/\/[^\/?#]+)(\/[^?]*)?/); if (!m) return '';
  const path = m[2] || '/'; return /[A-Za-z0-9_-]{20,}/.test(path) || base.indexOf('?') >= 0 ? m[1] + '/' : m[1] + path;
}

/**
 * One click: CRUX Policy makes the pack (POST /onboarding) and the welcome e-mail with the personal link goes from the HR mailbox.
 * Safe against double clicks and retries: the pack is made once per set of joining details and reused when only the e-mail failed.
 */
function cruxSend_(ctx, onbId, a) {
  govReq_(ctx); a = a || {};
  let pf = cruxPreflight_(ctx, onbId);
  if (pf.status === 'BLOCKED') throw new Error('Not ready to send: ' + pf.missing.join('; '));
  if (pf.status === 'ALREADY_SENT' && !str_(a.resend_reason)) throw new Error('The joining pack was already sent on ' + d_(pf.package.sent_at) + '. Give a reason to send it again.');
  if (!pf.from_ok) throw new Error(pf.from_note);
  // HR's changes from the e-mail window: checked before anything is written or made in CRUX Policy
  let comp = null;
  if (a.compose) {
    const pp = cruxPreviewParts_(onbRow_(onbId), pf);
    const files = cruxMailFiles_(ctx, onbRow_(onbId), pp.pk, pp.keep, pp.rv).filter(f => f.ref);
    comp = mailCompose_({ to: [pf.recipient], cc: pf.cc, bcc: [], subject: pp.mail.subject, html: pp.mail.html, attachments: files }, a.compose,
      { singleTo: true, singleToNote: 'The joining pack goes to the employee only – one To address. Put others in CC.', tokens: [{ token: MAIL_PACK_TOKEN_, label: 'the employee\'s personal link ("Open my joining pack")' }] });
    if (comp.to[0] !== String(pf.recipient || '').toLowerCase()) { cruxRecipientSet_(ctx, onbId, comp.to[0]); pf = cruxPreflight_(ctx, onbId); if (pf.status === 'BLOCKED') throw new Error('Not ready to send: ' + pf.missing.join('; ')); }
  }
  const lock = LockService.getScriptLock(); if (!lock.tryLock(30000)) throw new Error('Another send is in progress – try again in a moment.');
  try {
    DB_.cache = {}; const o0 = onbRow_(onbId), p0 = cruxPack_(o0);
    if (p0.sending_at && Date.now() - new Date(p0.sending_at).getTime() < 120000) throw new Error('This pack is being sent right now.');
    writeRow_('Onboarding', o0, { crux_pack: JSON.stringify(Object.assign({}, p0, { sending_at: now_() })) }); finish_();
  } finally { lock.releaseLock(); }
  const o = onbRow_(onbId), to = pf.recipient;
  const cc = comp ? comp.cc : a.cc_exact !== undefined ? emails_(str_(a.cc_exact, 2000)).filter(e => e !== to) : pf.cc, bcc = comp ? comp.bcc : [];
  try {
    const pk = cruxPackEnsure_(ctx, onbId), mail = cruxMail_(o, pk.sign_url, pk, pk.role);
    let subject = mail.subject, html = mail.html, plain = mail.plain;
    if (comp) { html = comp.html.split(MAIL_PACK_TOKEN_).join(esc_(pk.sign_url)); plain = mailText_(html); subject = comp.subject; }
    const sent = hrSend_(to, subject, plain, { html: html, cc: cc, bcc: bcc, attachments: comp ? comp.attachments : [], name: setting_('EMAIL_SENDER_NAME', 'Crux India HR') }), from = sent.from + ' (' + sent.via + ')';
    const edits = comp && comp.changes.length ? ' · changed in the e-mail window: ' + comp.changes.join('; ') : '';
    withLock_(() => {
      const o2 = onbRow_(onbId), cur = cruxPack_(o2), h = (cur.history || []).concat([{ at: now_(), by: ctx.email, action: a.resend_reason ? 'RESENT' : 'SENT', note: str_(a.resend_reason, 300) + ' · pack ' + cur.id + ' · from ' + from + edits.slice(0, 400) }]).slice(-30);
      writeRow_('Onboarding', o2, { crux_pack: JSON.stringify(Object.assign({}, cur, { sent_at: now_(), sent_by: ctx.email, sent_to: to, sent_cc: cc.join(','), sent_bcc: bcc.join(','), sent_from: from, email_ref: sent.id || '', sending_at: '', last_error: '', history: h })), stage_docs_issued: 'ISSUED', updated_at: now_() });
      const ver = readAll_('Doc_Packages').filter(p => p.onb_id === onbId && p.audience === 'EMPLOYEE').reduce((m, p) => Math.max(m, num_(p.version)), 0) + 1;
      append_('Doc_Packages', { pkg_id: uid_('PKG'), onb_id: onbId, audience: 'EMPLOYEE', version: ver, doc_ids: '[]', zip_file_id: '', folder_id: '', status: 'FINAL',
        readiness: JSON.stringify({ source: 'CRUX_POLICY', crux_id: cur.id, pack_title: cur.pack_title, role_id: cur.role_id, items: cur.items }), email_to: to, email_cc: cc.join(','), email_from: from, email_status: 'SENT',
        email_ref: sent.id || '', email_error: '', sent_at: now_(), send_key: uid_('SK'), created_by: ctx.email, created_at: now_(), history: JSON.stringify([{ at: now_(), by: ctx.email, action: a.resend_reason ? 'RESENT' : 'SENT', note: 'CRUX Policy pack ' + cur.id + (a.resend_reason ? ' – ' + str_(a.resend_reason, 300) : '') + edits.slice(0, 400) }]) });
      audit_(ctx, a.resend_reason ? 'CRUX_PACK_RESENT' : 'CRUX_PACK_SENT', 'Onboarding', onbId, o.req_id, 'email', '', to, 'CRUX Policy pack ' + cur.id + ' (role ' + cur.role_id + ') from ' + from + (a.resend_reason ? ' – reason: ' + str_(a.resend_reason, 300) : '') + edits.slice(0, 600));
      append_('Email_Log', { email_id: uid_('E'), at: now_(), event: 'ONB_CRUX_PACK', req_id: o.req_id, to: to, cc: cc.join(','), subject: subject, status: 'SENT', error: '', message_id: sent.id || '', thread_id: '', attempts: 1, payload: JSON.stringify({ crux: cur.id, from: from, bcc: bcc.length, changes: comp ? comp.changes : [] }) });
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
/** Read-only, editor: runs the pages' own CRUX Policy code against the live link – HR-042 terms, three roles as the role card shows them,
 *  the books and the role matching for designations in use. Makes no pack and changes no record; book links are not printed. */
function cruxCheckLive() {
  assertOwner_();
  if (!cruxReady_()) return 'not connected';
  const sys = { email: 'system', sub: '', user: { name: 'System' }, roles: ['HR', 'ADMIN'] }, say = (k, v) => console.log(k + ': ' + String(v).slice(0, 1500));
  const t = cruxTerms_(true); say('terms ' + t.doc + ' v' + t.version, t.levels.map(l => l.label + ' = ' + l.probation + 'd / ' + l.probation_notice + 'd / ' + l.notice + 'd').join(' | '));
  ['PC-016', 'PC-025', 'PC-012'].forEach(id => { try {
    const v = cruxRoleView_(cruxRoleDetail_(id)), j = v.joining;
    say(id + ' ' + v.title, 'level ' + cruxLevelGuess_(t, v.title).label + ' · ' + v.status + ' · dept ' + v.department_id + ' ' + v.department + ' · book ' + v.book + ' · ' + v.counts.processes + ' processes, ' + v.counts.checklists + ' checklists · KRAs ' + v.kras.length + ', KPIs ' + v.kpis.length);
    say('  training', j.training.join(', ')); say('  documents', j.sign_docs.map(x => x.id + ' ' + (x.title || '(no title)')).join(' | ')); say('  letters', j.instruments.map(x => x.id + ' ' + (x.title || '(no title)')).join(' | '));
  } catch (e) { say(id, 'ERROR ' + e.message); } });
  [{ role_id: 'PC-016' }, { dept_id: (cruxRoleDetail_('PC-016') || {}).department }].forEach(a => { try { const b = cruxBook_(sys, a); say('book ' + JSON.stringify(a), b.file + ' · ' + b.pages + ' pages · ' + b.mb + ' MB · link ' + b.minutes + ' min'); } catch (e) { say('book ' + JSON.stringify(a), 'ERROR ' + e.message); } });
  ['Branch Manager', 'Zonal Manager', 'Branch Head', 'Back Office Executive', 'BOE', 'Admin Executive', 'Talent Acquisition Executive', 'Client Servicing Executive', 'AVP – Corporate Communication & Strategies']
    .forEach(d => { const m = cruxRoleMatch_(d); say('match "' + d + '"', m ? m.role_id + ' ' + m.title + ' (' + m.how + (m.score ? ' ' + m.score : '') + ')' : 'none'); });
  return 'done';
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
  const lv = cruxLevelGuess_(cruxTerms_(), r.title);
  const fields = { emp_code: 'TEST-0001', emp_addr: 'TEST address – HR tool link check, Thane 400601', location: 'Thane, Maharashtra', join_date: today_(), letter_date: today_(),
    ref: 'CRUX/HR/AL/TEST/LINK-CHECK', probation: lv.probation / 30, probation_notice: lv.probation_notice, notice: lv.notice,
    basic: 12345, hra: 2345, other: 3456, gross: 18146, employer_pf: 1481, ctc: 235524, co_rep: 'TEST signatory', co_rep_role: 'TEST designation' };
  const res = cruxCall_('post', '/onboarding', { designation: r.role_id, name: 'TEST – HR tool link check (ignore)', contact: hrAddr_(), fields: fields });
  cruxRememberTitles_(res.items);
  const st = res.id ? cruxCall_('get', '/onboarding/' + encodeURIComponent(res.id)) : null;
  const out = ['sent → CRUX Policy: role ' + r.role_id + ' ' + r.title + ', contact ' + hrAddr_(), 'answer: ' + cruxShape_(res), 'items: ' + JSON.stringify(res.items || []).slice(0, 1500), 'sign_url: ' + (res.sign_url || ''), 'status back: ' + cruxShape_(st)];
  audit_(null, 'CRUX_LINK_TEST_PACK', 'System', 'CRUX_POLICY', '', 'onboarding', '', String(res.id || ''), 'TEST pack for ' + hrAddr_() + ' (link check from the editor)');
  finish_();
  console.log(out.join('\n'));
  return out.join('\n');
}
/** Read-only, editor: the shapes of a CRUX Policy document, of the books list and of a role (for the in-app document viewer). Logs no key. */
function cruxProbeShapes() {
  assertOwner_();
  if (!cruxReady_()) return 'not connected';
  const say = (k, v) => console.log(k + ': ' + String(v).slice(0, 1800)), tryGet = p => { try { return cruxCall_('get', p); } catch (e) { return { error: String(e.message || e).slice(0, 300) }; } };
  const d = tryGet('/documents/HR-005');
  say('document HR-005', cruxShape_(d)); say('meta', JSON.stringify(d.meta || {}).slice(0, 700));
  (d.sections || []).slice(0, 3).forEach((x, i) => say('section ' + i, JSON.stringify(x).slice(0, 900)));
  Object.keys(d).filter(k => ['sections', 'meta'].indexOf(k) < 0).forEach(k => say('field ' + k, JSON.stringify(d[k]).slice(0, 300)));
  const h = tryGet('/documents/HR-005?format=html'); say('html', cruxShape_(h)); say('html sample', JSON.stringify(h).slice(0, 500));
  const pc = tryGet('/documents/PC-016'); say('document PC-016', cruxShape_(pc)); say('PC-016 section 0', JSON.stringify((pc.sections || [])[0] || null).slice(0, 700));
  const b = tryGet('/books'); say('books', cruxShape_(b));
  const list = Array.isArray(b) ? b : (b.books || b.items || b.data || []); say('books count', list.length); say('books sample', JSON.stringify(list.slice(0, 4)).slice(0, 1200));
  const r = tryGet('/roles/PC-016'); say('role joining', JSON.stringify(r.joining || {}).slice(0, 900)); say('role docs', JSON.stringify(r.docs || {}).slice(0, 700));
  return 'done';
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
