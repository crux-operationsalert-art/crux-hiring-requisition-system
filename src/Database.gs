/**
 * Database.gs — Google Sheets data access, locking, sanitising and audit logging.
 * All functions are private (trailing underscore) so the browser cannot call them directly.
 */
const DB_ = { ss: null, cache: {} };

function props_() { return PropertiesService.getScriptProperties(); }

function ss_() {
  if (DB_.ss) return DB_.ss;
  const id = props_().getProperty('ACTIVE_SS_ID');
  if (!id) throw new Error('System not initialised. Admin must run setup() from the Apps Script editor.');
  DB_.ss = SpreadsheetApp.openById(id);
  return DB_.ss;
}

function sheet_(name) {
  const sh = ss_().getSheetByName(name);
  if (!sh) throw new Error('Missing sheet tab: ' + name + '. Run setup() again.');
  return sh;
}

function headers_(name) {
  const sh = sheet_(name);
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
}

/** Read every row of a tab as objects. Cached per execution; invalidated on write. */
function readAll_(name) {
  if (DB_.cache[name]) return DB_.cache[name];
  const sh = sheet_(name);
  const lastRow = sh.getLastRow(), lastCol = sh.getLastColumn();
  if (lastRow < 2) return (DB_.cache[name] = []);
  const values = sh.getRange(1, 1, lastRow, lastCol).getValues();
  const head = values[0].map(String);
  const out = [];
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    if (row.every(v => v === '' || v === null)) continue;
    const o = { _row: r + 1 };
    head.forEach((h, i) => { o[h] = fromCell_(row[i]); });
    out.push(o);
  }
  return (DB_.cache[name] = out);
}

function fromCell_(v) {
  if (v instanceof Date) { // defensive: a value Sheets auto-parsed as a date
    if (isNaN(v)) return '';
    const t = Utilities.formatDate(v, 'Asia/Kolkata', 'HH:mm:ss');
    return t === '00:00:00' ? Utilities.formatDate(v, 'Asia/Kolkata', 'yyyy-MM-dd') : v.toISOString();
  }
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

function invalidate_(name) { delete DB_.cache[name]; }

function append_(name, obj) {
  const head = headers_(name);
  sheet_(name).appendRow(rowFromObj_(head, obj));
  invalidate_(name);
  return obj;
}

function appendMany_(name, objs) {
  if (!objs.length) return;
  const head = headers_(name), sh = sheet_(name);
  sh.getRange(sh.getLastRow() + 1, 1, objs.length, head.length).setValues(objs.map(o => rowFromObj_(head, o)));
  invalidate_(name);
}

function findBy_(name, field, value) {
  const v = String(value).toLowerCase();
  return readAll_(name).find(o => String(o[field]).toLowerCase() === v) || null;
}

function findById_(name, id) { return findBy_(name, KEYS[name], id); }

/** Patch a row object in place (must come from readAll_ so it carries _row). */
function writeRow_(name, rowObj, patch) {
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
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) throw new Error('System busy – please retry in a few seconds.');
  DB_.cache = {}; // always read fresh data once we hold the lock (never nest withLock_)
  try { return fn(); } finally { lock.releaseLock(); }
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
