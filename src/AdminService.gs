/**
 * AdminService.gs — settings, users & roles, master data, approval routing, undertaking templates, audit.
 */
const BOOL_KEYS_ = ['HR_EMAIL_CONFIRMED', 'EMAIL_ENABLED', 'STAFF_REQUIRE_HD', 'FINANCE_NOTIFY_BA_INFO', 'REQUIRE_SIGNUP_APPROVAL', 'MAINTENANCE', 'EMAIL_ALWAYS_REQUESTER', 'AI_ENABLED', 'TAT_EXCLUDE_SUNDAY'];
const EMAIL_KEYS_ = ['HR_EMAIL', 'ADMIN_EMAILS', 'FINANCE_EMAILS', 'ESCALATION_APPROVER', 'EMAIL_GLOBAL_CC', 'EMAIL_FROM_ALIAS'];
const NUM_KEYS_ = ['AI_DAILY_LIMIT', 'TAT_DUE_SOON_PCT', 'REMINDER_DAYS', 'ARCHIVE_AFTER_DAYS', 'BACKUP_KEEP', 'UNDERTAKING_LINK_DAYS', 'STAT_BASIC_PCT', 'STAT_PF_PCT',
  'STAT_PF_WAGE_CAP', 'STAT_ESIC_PCT', 'STAT_ESIC_LIMIT', 'STAT_GRATUITY_PCT'];
const HR_EDITABLE_ = ['REMINDER_DAYS', 'EMAIL_GLOBAL_CC', 'COMPANY_ADDRESS', 'COMPANY_PHONE'];
const HIDDEN_KEYS_ = /^(EMAIL_TPL_|UND_TEMPLATE_)/;

function settingsGet_(ctx) {
  requireRole_(ctx, ['HR', 'ADMIN']);
  const admin = has_(ctx, 'ADMIN');
  return {
    rows: readAll_('Settings').filter(s => !HIDDEN_KEYS_.test(s.key) && (admin || HR_EDITABLE_.indexOf(s.key) >= 0))
      .map(s => ({ key: s.key, value: s.value, description: s.description, updated_by: s.updated_by, updated_at: s.updated_at,
        type: BOOL_KEYS_.indexOf(s.key) >= 0 ? 'bool' : NUM_KEYS_.indexOf(s.key) >= 0 ? 'num' : 'text' })),
    warnings: setupWarnings_()
  };
}

function setupWarnings_() {
  const w = [], hr = String(setting_('HR_EMAIL')).toLowerCase();
  if (!settingBool_('HR_EMAIL_CONFIRMED')) w.push('HR email not confirmed. Supplied: hr@cruxinida.co.in (latest) vs HR@crusindia.co.in (old form). Both differ from the company domain cruxindia.co.in – confirm the correct mailbox, update HR_EMAIL, then set HR_EMAIL_CONFIRMED=TRUE. Outbound email stays off until then.');
  if (hr && !staffEligible_(hr, hr.split('@')[1])) w.push('HR_EMAIL domain is not in STAFF_DOMAINS, so that account will not receive the HR role.');
  if (!emails_(setting_('FINANCE_EMAILS')).length) w.push('FINANCE_EMAILS is empty – company-hiring requests will wait at Finance with no approver.');
  if (!lookups_('ROUTING').length) w.push('No Department Head routing configured – all requests go to ESCALATION_APPROVER.');
  if (!readAll_('BA_Rate_Card').some(r => bool_(r.active))) w.push('BA rate card is empty – BA hiring-assistance requests cannot be submitted.');
  if (!clientId_()) w.push('GIS_CLIENT_ID missing – Google sign-in will not work.');
  if (!settingBool_('EMAIL_ENABLED')) w.push('Outbound email is OFF (EMAIL_ENABLED=FALSE). Notifications are logged as HELD and can be retried later.');
  if (settingBool_('MAINTENANCE')) w.push('MAINTENANCE mode is ON – requesters cannot submit.');
  return w;
}

function settingSave_(ctx, key, value) {
  key = str_(key, 80);
  const known = DEFAULT_SETTINGS.map(s => s[0]).concat(['MAINTENANCE']);
  if (known.indexOf(key) < 0 || HIDDEN_KEYS_.test(key)) throw new Error('Unknown setting.');
  if (!has_(ctx, 'ADMIN') && !(has_(ctx, 'HR') && HR_EDITABLE_.indexOf(key) >= 0)) throw new Error('Only Admin can change this setting.');
  value = str_(value, 2000);
  if (BOOL_KEYS_.indexOf(key) >= 0) { value = String(value).toUpperCase(); if (['TRUE', 'FALSE'].indexOf(value) < 0) throw new Error('Use TRUE or FALSE.'); }
  if (NUM_KEYS_.indexOf(key) >= 0 && (value === '' || isNaN(Number(value)) || Number(value) < 0)) throw new Error('Enter a non-negative number.');
  if (EMAIL_KEYS_.indexOf(key) >= 0 && value) {
    const parts = value.split(/[,;\s]+/).filter(Boolean);
    parts.forEach(e => { if (!isEmail_(e)) throw new Error('Invalid email: ' + e); });
    if (['HR_EMAIL', 'ADMIN_EMAILS', 'FINANCE_EMAILS'].indexOf(key) >= 0) parts.forEach(e => { if (!staffEligible_(e.toLowerCase(), e.split('@')[1].toLowerCase())) throw new Error(e + ' is not in STAFF_DOMAINS (' + setting_('STAFF_DOMAINS') + ').'); });
    value = parts.map(e => e.toLowerCase()).join(',');
  }
  if (key === 'ADMIN_EMAILS' && emails_(value).indexOf(ctx.email) < 0 && !String(ctx.user.roles).match(/ADMIN/)) throw new Error('You cannot remove your own admin access here.');
  if (key === 'EMAIL_ENABLED' && value === 'TRUE' && !settingBool_('HR_EMAIL_CONFIRMED')) throw new Error('Confirm the HR email address first (HR_EMAIL_CONFIRMED=TRUE).');
  return withLock_(() => {
    if (key === 'HR_EMAIL' && value !== setting_('HR_EMAIL')) { putSetting_(ctx, 'HR_EMAIL_CONFIRMED', 'FALSE'); putSetting_(ctx, 'EMAIL_ENABLED', 'FALSE'); }
    if (key === 'HR_EMAIL_CONFIRMED' && value === 'FALSE') putSetting_(ctx, 'EMAIL_ENABLED', 'FALSE');
    if (key === 'GIS_CLIENT_ID') props_().setProperty('GIS_CLIENT_ID', value);
    putSetting_(ctx, key, value);
    return settingsGet_(ctx);
  });
}

// ---------- users & roles ----------
function usersList_(ctx) {
  requireRole_(ctx, ['HR', 'ADMIN']);
  return readAll_('Users').map(u => {
    const o = {}; SCHEMA.Users.forEach(k => o[k] = u[k]);
    o.effective_roles = effectiveRoles_(u, '');
    return o;
  });
}

function userUpdate_(ctx, key, p) {
  requireRole_(ctx, ['HR', 'ADMIN']);
  return withLock_(() => {
    const u = readAll_('Users').find(x => (x.user_id && x.user_id === key) || String(x.email).toLowerCase() === String(key).toLowerCase());
    if (!u) throw new Error('User not found.');
    const patch = {};
    if (p.status !== undefined) {
      if (['ACTIVE', 'PENDING', 'INACTIVE'].indexOf(p.status) < 0) throw new Error('Invalid status.');
      if (u.user_id === ctx.sub && p.status !== 'ACTIVE') throw new Error('You cannot deactivate yourself.');
      if (!has_(ctx, 'ADMIN') && /HR|FINANCE|ADMIN/.test(u.roles)) throw new Error('Only Admin can change staff accounts.');
      patch.status = p.status;
    }
    if (p.roles !== undefined) {
      requireRole_(ctx, ['ADMIN']);
      const roles = (Array.isArray(p.roles) ? p.roles : String(p.roles).split(',')).map(r => String(r).trim().toUpperCase()).filter(r => ROLES[r]);
      if (roles.some(r => PRIVILEGED.indexOf(r) >= 0) && !staffEligible_(String(u.email).toLowerCase(), String(u.email).split('@')[1].toLowerCase()))
        throw new Error('HR/Finance/Admin roles can only be given to ' + setting_('STAFF_DOMAINS') + ' accounts.');
      if (u.user_id === ctx.sub && roles.indexOf('ADMIN') < 0 && emails_(setting_('ADMIN_EMAILS')).indexOf(ctx.email) < 0) throw new Error('You cannot remove your own Admin role.');
      patch.roles = Array.from(new Set(['REQUESTER'].concat(roles))).join(',');
    }
    if (p.user_type !== undefined) { requireRole_(ctx, ['ADMIN']); if ([USER_TYPES.CRUX, USER_TYPES.BA, USER_TYPES.STAFF].indexOf(p.user_type) < 0) throw new Error('Invalid type.'); patch.user_type = p.user_type; }
    if (p.notes !== undefined) patch.notes = str_(p.notes, 500);
    auditDiff_(ctx, 'USER_ADMIN', 'Users', u.user_id || u.email, '', u, patch);
    writeRow_('Users', u, patch);
    return usersList_(ctx);
  });
}

/** Pre-register a staff account by email; bound to the Google account on its first sign-in. */
function userAdd_(ctx, email, roles, name) {
  requireRole_(ctx, ['ADMIN']);
  email = String(email || '').trim().toLowerCase();
  if (!isEmail_(email)) throw new Error('Invalid email.');
  withLock_(() => {
    if (readAll_('Users').some(u => String(u.email).toLowerCase() === email)) throw new Error('User already exists – edit the existing row.');
    append_('Users', { user_id: '', email: email, name: str_(name, 120) || email, roles: 'REQUESTER', status: 'ACTIVE', profile_complete: 'FALSE', created_at: now_(), notes: 'Pre-registered by ' + ctx.email });
    audit_(ctx, 'USER_PREREGISTERED', 'Users', email, '', '', '', email);
  });
  return roles && roles.length ? userUpdate_(ctx, email, { roles: roles }) : usersList_(ctx);
}

// ---------- master data ----------
/** Dropdown data for the UI (routing emails are not exposed to requesters). */
function lookupsPublic_(ctx) {
  const g = {};
  lookups_().forEach(r => { if (r.category === 'ROUTING') return; (g[r.category] = g[r.category] || []).push({ value: r.value, label: r.label, parent: r.parent }); });
  g.GRADE_SLAB_RATES = rateList_(ctx, false).map(r => ({ grade_slab: r.grade_slab, ba_code: r.ba_code, fee: r.fee, tax_pct: r.tax_pct, tax_name: r.tax_name, rate_id: r.rate_id, version: r.version }));
  g.HR_USERS = !isStaff_(ctx) ? [] : readAll_('Users').filter(u => /HR|ADMIN/.test(effectiveRoles_(u, '').join(','))).map(u => ({ value: String(u.email).toLowerCase(), label: u.name }));
  g.COMPANY = companyInfo_();
  g.AI = settingBool_('AI_ENABLED') && !!props_().getProperty('GEMINI_API_KEY');
  g.STAT = { basic: num_(setting_('STAT_BASIC_PCT', 50)), pf: num_(setting_('STAT_PF_PCT', 12)), pfCap: num_(setting_('STAT_PF_WAGE_CAP', 15000)),
    esic: num_(setting_('STAT_ESIC_PCT', 3.25)), esicLimit: num_(setting_('STAT_ESIC_LIMIT', 21000)), gratuity: num_(setting_('STAT_GRATUITY_PCT', 4.81)) };
  return g;
}

function lookupsAdmin_(ctx) {
  requireRole_(ctx, ['ADMIN']);
  return readAll_('Lookup_Master').map(r => ({ category: r.category, value: r.value, label: r.label, parent: r.parent, extra: r.extra, sort: r.sort, active: bool_(r.active) }));
}

function lookupSave_(ctx, row, original) {
  requireRole_(ctx, ['ADMIN']);
  const n = { category: str_(row.category, 60).toUpperCase().replace(/[^A-Z_]/g, ''), value: str_(row.value, 200), label: str_(row.label, 200) || str_(row.value, 200),
    parent: str_(row.parent, 200), extra: str_(row.extra, 300), sort: num_(row.sort), active: row.active === false || row.active === 'FALSE' ? 'FALSE' : 'TRUE' };
  if (!n.category || !n.value) throw new Error('Category and value are required.');
  if (n.category === 'ROUTING') {
    n.label = n.label.toLowerCase(); n.extra = n.extra.toLowerCase();
    if (!isEmail_(n.label)) throw new Error('Routing: primary Department Head email is required (label column).');
    if (n.extra && !isEmail_(n.extra)) throw new Error('Routing: alternate approver email is invalid.');
    if (n.extra && n.extra === n.label) throw new Error('Alternate approver must differ from the primary.');
    if (!n.parent) n.parent = '*';
  }
  return withLock_(() => {
    const o = original || n;
    const cur = readAll_('Lookup_Master').find(r => r.category === o.category && r.value === o.value && String(r.parent || '') === String(o.parent || ''));
    if (cur) { auditDiff_(ctx, 'LOOKUP_CHANGE', 'Lookup_Master', n.category + ':' + n.value, '', cur, n); writeRow_('Lookup_Master', cur, n); }
    else { append_('Lookup_Master', n); audit_(ctx, 'LOOKUP_ADD', 'Lookup_Master', n.category + ':' + n.value, '', '', '', JSON.stringify(n)); }
    return lookupsAdmin_(ctx);
  });
}

// ---------- undertaking templates ----------
function undTemplatesGet_(ctx) {
  requireRole_(ctx, ['ADMIN']);
  return ['SALARY_RECOVERY', 'HIRING_ASSIST'].map(t => ({ type: t, text: setting_('UND_TEMPLATE_' + t), version: setting_('UND_TEMPLATE_' + t + '_VERSION', '1') }));
}
function undTemplateSave_(ctx, type, text) {
  requireRole_(ctx, ['ADMIN']);
  if (['SALARY_RECOVERY', 'HIRING_ASSIST'].indexOf(type) < 0) throw new Error('Unknown template.');
  text = str_(text, 20000);
  if (text.length < 50) throw new Error('Template text is too short.');
  withLock_(() => {
    const k = 'UND_TEMPLATE_' + type;
    putSetting_(ctx, k, text);
    putSetting_(ctx, k + '_VERSION', String(num_(setting_(k + '_VERSION', '1')) + 1));
  });
  return undTemplatesGet_(ctx);
}

// ---------- audit ----------
function auditList_(ctx, f) {
  requireRole_(ctx, ['ADMIN']);
  f = f || {};
  const q = String(f.q || '').toLowerCase();
  return readAll_('Activity_Log').filter(l => (!f.req_id || l.req_id === f.req_id) && (!f.action || l.action === f.action) &&
      (!q || [l.actor_email, l.action, l.entity_id, l.field, l.new_value, l.details].join(' ').toLowerCase().indexOf(q) >= 0))
    .slice(-500).reverse().map(l => { const o = {}; SCHEMA.Activity_Log.forEach(k => o[k] = String(l[k]).slice(0, 300)); return o; });
}

/** Public company details for header, footer, Help page and emails. */
function companyInfo_() {
  const o = {};
  ['COMPANY_NAME', 'COMPANY_TAGLINE', 'COMPANY_HO', 'COMPANY_ADDRESS', 'COMPANY_PHONE', 'COMPANY_WEBSITE', 'LOGO_URL', 'LOGO_WHITE_URL', 'HR_EMAIL']
    .forEach(k => o[k.replace('COMPANY_', '').toLowerCase()] = setting_(k));
  return o;
}
