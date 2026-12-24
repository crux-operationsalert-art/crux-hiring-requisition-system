/**
 * Database.gs — Google Sheets data access, locking, sanitising and audit logging.
 * All functions are private (trailing underscore) so the browser cannot call them directly.
 */
const DB_ = { ss: null, ssId: '', cache: {}, head: {}, pending: {}, dirty: {}, props: null, locked: false };
/* Speed: sheet reads are shared between requests through CacheService, keyed by a per-tab version that every
 * write bumps (Script Properties, so it never silently expires). Log tabs are written in one batch per request.
 * Large append-only logs are never cached. */
const NOCACHE_ = { Email_Log: 1, Migration_Log: 1 };   // Activity_Log is cached too (read on every request and hire page; above 1.5 MB it falls back to the sheet)
const BUFFER_ = { Activity_Log: 1, Conversation: 1, Email_Log: 1 };

function props_() { return PropertiesService.getScriptProperties(); }
function allProps_() { if (!DB_.props) DB_.props = props_().getProperties() || {}; return DB_.props; }

function ss_() {
  if (DB_.ss) return DB_.ss;
  const id = props_().getProperty('ACTIVE_SS_ID');
  if (!id) throw new Error('System not initialised. Admin must run setup() from the Apps Script editor.');
  DB_.ss = SpreadsheetApp.openById(id); DB_.ssId = id;
  return DB_.ss;
}
function ssKey_() { if (!DB_.ssId) { try { DB_.ssId = DB_.ss ? DB_.ss.getId() : (props_().getProperty('ACTIVE_SS_ID') || ''); } catch (e) { DB_.ssId = ''; } } return String(DB_.ssId).slice(-8); }

function sheet_(name) {
  let sh = ss_().getSheetByName(name);
  if (!sh && SELF_HEAL_TABS_.indexOf(name) >= 0 && SCHEMA[name]) { // governance tabs create themselves on first use
    sh = ss_().insertSheet(name); sh.getRange(1, 1, 1, SCHEMA[name].length).setValues([SCHEMA[name]]); sh.setFrozenRows(1);
  }
  if (!sh) throw new Error('Missing sheet tab: ' + name + '. Run setup() again.');
  return sh;
}
/** Tabs that may be created, and columns that may be appended, without running setup() (added in v3; data already there is untouched). */
var SELF_HEAL_TABS_ = ['Policy_Roles', 'Candidates', 'Staff', 'Staff_Cases', 'Position_Charters', 'Role_Assignments', 'Statutory_Rules', 'Salary_Structures', 'Doc_Packages', 'Policy_Library', 'Business_Metrics', 'Onboarding', 'HR_Documents'];

function headers_(name) {
  if (DB_.head[name] && DB_.head[name].length) return DB_.head[name];
  const sh = sheet_(name);
  let head = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String) : [];
  if (SELF_HEAL_TABS_.indexOf(name) >= 0 && SCHEMA[name]) {
    const add = SCHEMA[name].filter(h => head.indexOf(h) < 0);
    if (add.length) { sh.getRange(1, head.length + 1, 1, add.length).setValues([add]); head = head.concat(add); }
  }
  return (DB_.head[name] = head);
}

function readSheet_(name) {
  const sh = sheet_(name);
  const lastRow = sh.getLastRow(), lastCol = sh.getLastColumn();
  if (!lastCol) return { h: [], rows: [] };
  const values = sh.getRange(1, 1, Math.max(lastRow, 1), lastCol).getValues();
  const head = values[0].map(String), out = [];
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    if (row.every(v => v === '' || v === null)) continue;
    const o = { _row: r + 1 };
    head.forEach((h, i) => { o[h] = fromCell_(row[i]); });
    out.push(o);
  }
  return { h: head, rows: out };
}

function dataKey_(name, v) { return 'D:' + ssKey_() + ':' + name + ':' + v; }
function cacheGet_(name) {
  if (NOCACHE_[name] || DB_.dirty[name]) return null;
  const v = allProps_()['V:' + name]; if (!v) return null;
  try {
    const c = CacheService.getScriptCache(), k = dataKey_(name, v), n = Number(c.get(k));
    if (!n) return null;
    const keys = []; for (let i = 0; i < n; i++) keys.push(k + ':' + i);
    const got = c.getAll(keys) || {}; let s = '';
    for (let i = 0; i < n; i++) { if (got[keys[i]] === undefined || got[keys[i]] === null) return null; s += got[keys[i]]; }
    return JSON.parse(s);
  } catch (e) { return null; }
}
function cachePut_(name, pack) {
  if (NOCACHE_[name] || DB_.dirty[name]) return;
  const v = allProps_()['V:' + name]; if (!v) return;
  try {
    const s = JSON.stringify(pack); if (s.length > 1500000) return;
    const k = dataKey_(name, v), put = {}, size = 30000; let n = 0;
    for (let i = 0; i < s.length; i += size) put[k + ':' + (n++)] = s.slice(i, i + size);
    put[k] = String(n);
    CacheService.getScriptCache().putAll(put, 21600);
  } catch (e) { /* cache is best-effort */ }
}

/** Timing of sheet reads – switched on only by perfProbe() (editor) to see where a slow page spends its time. */
var PERF_ = { on: false, reads: [] };
/** Read every row of a tab as objects. Cached per execution and across requests; invalidated on write. */
function readAll_(name) {
  if (DB_.pending[name] && DB_.pending[name].length) flushPending_();
  if (DB_.cache[name]) return DB_.cache[name];
  const t0 = PERF_.on ? Date.now() : 0;
  // Inside the write lock always read the sheet itself: a cached copy can be one write behind (caused duplicate users).
  let pack = DB_.locked ? null : cacheGet_(name), src = 'cache';
  if (!pack) { pack = readSheet_(name); cachePut_(name, pack); src = 'sheet'; }
  if (PERF_.on) PERF_.reads.push({ name: name, src: src, ms: Date.now() - t0, rows: pack.rows.length });
  if (pack.h && pack.h.length) DB_.head[name] = pack.h;
  return (DB_.cache[name] = pack.rows);
}

function fromCell_(v) {
  if (v instanceof Date) { // defensive: a value Sheets auto-parsed as a date
    if (isNaN(v)) return '';
    const t = Utilities.formatDate(v, 'Asia/Kolkata', 'HH:mm:ss');
    return t === '00:00:00' ? Utilities.formatDate(v, 'Asia/Kolkata', 'yyyy-MM-dd') : v.toISOString();
  }
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'; // a cell Sheets turned into a checkbox value
  if (typeof v === 'string' && v.length > 1 && v[0] === "'" && /^[=+\-@]/.test(v[1])) return v.slice(1);
  return v;
}

/** Formula-injection protection: neutralise strings beginning with = + - @ (and tab/CR). */
function toCell_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (v instanceof Date) return v;
  if (typeof v === 'object') v = JSON.stringify(v);
  if (typeof v === 'number') return v;
  v = String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  if (/^[=+\-@\t\r]/.test(v)) return "'" + v;
  return v.length > 49000 ? v.slice(0, 49000) : v;
}

function rowFromObj_(head, obj) { return head.map(h => toCell_(obj[h])); }

function invalidate_(name) { delete DB_.cache[name]; DB_.dirty[name] = 1; if (name === 'Settings') delete DB_.cache._settings; }

/** Write rows at the end of a tab as plain text cells (keeps IDs, phone numbers and TRUE/FALSE exactly as written). */
function writeRows_(name, objs) {
  if (!objs.length) return;
  const head = headers_(name), sh = sheet_(name);
  if (!DB_.locked && objs.length === 1) { sh.appendRow(rowFromObj_(head, objs[0])); invalidate_(name); return; }
  const rg = sh.getRange(sh.getLastRow() + 1, 1, objs.length, head.length);
  rg.setNumberFormat('@');
  rg.setValues(objs.map(o => rowFromObj_(head, o)));
  invalidate_(name);
}

var DB_WRITES_ = 0;   // bumped on every write – lets per-request memos (e.g. the joining-kit audit) know the data changed
function append_(name, obj) {
  DB_WRITES_++;
  if (BUFFER_[name]) { (DB_.pending[name] = DB_.pending[name] || []).push(obj); return obj; }
  writeRows_(name, [obj]);
  return obj;
}

function appendMany_(name, objs) { writeRows_(name, objs || []); }

/** Write all buffered log rows (one sheet write per tab). Must run under the script lock. */
function flushPending_() {
  const names = Object.keys(DB_.pending).filter(n => DB_.pending[n].length);
  if (!names.length) return;
  if (!DB_.locked) { withLock_(() => 0); return; } // withLock_ flushes on release
  names.forEach(n => { const rows = DB_.pending[n]; DB_.pending[n] = []; writeRows_(n, rows); });
}

/** Publish this request's writes to other requests (bump the version of every changed tab). */
function commit_() {
  const names = Object.keys(DB_.dirty); if (!names.length) return;
  try { SpreadsheetApp.flush(); } catch (e) { }
  const upd = {}; names.forEach(n => upd['V:' + n] = Utilities.getUuid().slice(0, 8));
  try { props_().setProperties(upd); Object.assign(allProps_(), upd); } catch (e) { console.error('version bump failed', e); }
  DB_.dirty = {};
}

/** End of every request / job: write buffered rows and publish versions. */
function finish_() {
  try {
    if (Object.keys(DB_.pending).some(n => DB_.pending[n].length)) withLock_(() => 0);
    else commit_();
  } catch (e) { console.error('finish failed', e); }
}

function findBy_(name, field, value) {
  const v = String(value).toLowerCase();
  return readAll_(name).find(o => String(o[field]).toLowerCase() === v) || null;
}

function findById_(name, id) { return findBy_(name, KEYS[name], id); }

/** Patch a row object in place (must come from readAll_ so it carries _row). */
/** Delete whole rows (by their _row numbers) – used only by the duplicate-user merge. */
function deleteRows_(name, rowNums) {
  const sh = sheet_(name);
  rowNums.slice().sort((a, b) => b - a).forEach(r => sh.deleteRow(r));
  invalidate_(name);
}

function writeRow_(name, rowObj, patch) {
  DB_WRITES_++;
  const head = headers_(name);
  const merged = Object.assign({}, rowObj, patch);
  sheet_(name).getRange(rowObj._row, 1, 1, head.length).setValues([rowFromObj_(head, merged)]);
  invalidate_(name);
  return merged;
}

function updateById_(name, id, patch) {
  const row = findById_(name, id);
  if (!row) throw new Error(name + ' record not found: ' + id);
  return writeRow_(name, row, patch);
}

function updateWhere_(name, pred, patch) {
  let n = 0;
  readAll_(name).slice().forEach(o => { if (pred(o)) { writeRow_(name, o, patch); n++; } });
  return n;
}

function withLock_(fn) {
  if (DB_.locked) return fn(); // already inside the lock in this execution
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) throw new Error('System busy – please retry in a few seconds.');
  DB_.locked = true;
  DB_.cache = {}; // always read fresh data once we hold the lock
  DB_.props = null; // and fresh data versions – another execution may have written while we waited
  try { return fn(); } finally {
    try { Object.keys(DB_.pending).forEach(n => { const rows = DB_.pending[n]; DB_.pending[n] = []; if (rows.length) writeRows_(n, rows); }); commit_(); }
    finally { DB_.locked = false; lock.releaseLock(); }
  }
}

function now_() { return new Date().toISOString(); }
function today_() { return Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd'); }
function uid_(prefix) { return (prefix || '') + Utilities.getUuid().replace(/-/g, '').slice(0, 12).toUpperCase(); }
function J_(s, dflt) { if (s && typeof s === 'object') return s; try { return s ? JSON.parse(s) : dflt; } catch (e) { return dflt; } }
function num_(v) { const n = Number(String(v === undefined || v === null ? '' : v).replace(/[,₹\s]/g, '')); return isFinite(n) ? n : 0; }
function bool_(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }
function str_(v, max) { return String(v === undefined || v === null ? '' : v).trim().slice(0, max || 2000); }
function isEmail_(e) { return /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[A-Za-z]{2,}$/.test(String(e || '').trim()); }
function emails_(csv) { return String(csv || '').split(/[,;\s]+/).map(s => s.trim().toLowerCase()).filter(isEmail_); }
function daysBetween_(a, b) { return Math.floor((new Date(b || new Date()) - new Date(a)) / 86400000); }

/** Permanent audit trail. Never throws (audit failures are logged to Stackdriver). */
function audit_(ctx, action, entity, entityId, reqId, field, oldV, newV, details) {
  try {
    append_('Activity_Log', {
      log_id: uid_('L'), at: now_(), actor_email: ctx ? ctx.email : 'system', actor_sub: ctx ? ctx.sub : '',
      action: action, entity: entity, entity_id: entityId || '', req_id: reqId || '', field: field || '',
      old_value: oldV === undefined ? '' : (typeof oldV === 'object' ? JSON.stringify(oldV) : oldV),
      new_value: newV === undefined ? '' : (typeof newV === 'object' ? JSON.stringify(newV) : newV),
      details: details || ''
    });
  } catch (e) { console.error('audit failed', e); }
}

/** Audit every changed field between two objects. */
function auditDiff_(ctx, action, entity, id, reqId, before, after, fields) {
  (fields || Object.keys(after)).forEach(f => {
    if (f[0] === '_' || f === 'updated_at' || f === 'row_version') return;
    const o = before ? before[f] : '', n = after[f];
    if (String(o === undefined ? '' : o) !== String(n === undefined ? '' : n)) audit_(ctx, action, entity, id, reqId, f, o, n);
  });
}

// ---------- Settings ----------
function settings_() {
  if (DB_.cache._settings) return DB_.cache._settings;
  const m = {};
  readAll_('Settings').forEach(r => { m[r.key] = String(r.value === undefined ? '' : r.value); });
  return (DB_.cache._settings = m);
}
function setting_(k, dflt) { const v = settings_()[k]; return (v === undefined || v === '') ? (dflt === undefined ? '' : dflt) : v; }
function settingBool_(k) { return bool_(setting_(k, 'FALSE')); }

function putSetting_(ctx, key, value, description) {
  const row = findById_('Settings', key);
  if (row) {
    if (String(row.value) !== String(value)) audit_(ctx, 'SETTING_CHANGE', 'Settings', key, '', 'value', row.value, value);
    writeRow_('Settings', row, { value: value, updated_by: ctx ? ctx.email : 'system', updated_at: now_() });
  } else {
    append_('Settings', { key: key, value: value, description: description || '', updated_by: ctx ? ctx.email : 'system', updated_at: now_() });
    audit_(ctx, 'SETTING_CREATE', 'Settings', key, '', 'value', '', value);
  }
  delete DB_.cache._settings;
}

function lookups_(category) {
  return readAll_('Lookup_Master').filter(r => (!category || r.category === category) && bool_(r.active))
    .sort((a, b) => num_(a.sort) - num_(b.sort));
}
