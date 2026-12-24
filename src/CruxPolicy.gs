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
