/**
 * AdminService.gs — settings, users & roles, master data, approval routing, undertaking templates, audit.
 */
const BOOL_KEYS_ = ['SAL_EPF_ADMIN_EDLI', 'SAL_LWF', 'SAL_GRATUITY_IN_CTC', 'HR_EMAIL_CONFIRMED', 'EMAIL_ENABLED', 'STAFF_REQUIRE_HD', 'FINANCE_NOTIFY_BA_INFO', 'REQUIRE_SIGNUP_APPROVAL', 'MAINTENANCE', 'EMAIL_ALWAYS_REQUESTER', 'AI_ENABLED', 'TAT_EXCLUDE_SUNDAY'];
const EMAIL_KEYS_ = ['HR_EMAIL', 'ADMIN_EMAILS', 'FINANCE_EMAILS', 'ESCALATION_APPROVER', 'EMAIL_GLOBAL_CC', 'EMAIL_FROM_ALIAS', 'DOC_APPROVERS'];
const NUM_KEYS_ = ['AI_DAILY_LIMIT', 'AI_RETRIES', 'DOC_AI_DAILY_LIMIT', 'TAT_DUE_SOON_PCT', 'REMINDER_DAYS', 'ARCHIVE_AFTER_DAYS', 'BACKUP_KEEP', 'UNDERTAKING_LINK_DAYS', 'STAT_BASIC_PCT', 'STAT_PF_PCT',
  'STAT_PF_WAGE_CAP', 'STAT_ESIC_PCT', 'STAT_ESIC_LIMIT', 'STAT_GRATUITY_PCT', 'WORK_START', 'WORK_END', 'BA_FEE_PCT'];
const HR_EDITABLE_ = ['REMINDER_DAYS', 'EMAIL_GLOBAL_CC', 'COMPANY_ADDRESS', 'COMPANY_PHONE', 'COMPANY_EMAIL', 'SIGNATURE_NAME', 'SIGNATURE_DESIGNATION', 'SIGNATURE_MOBILE'];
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
  if (!lookups_('ROUTING').length) w.push('No Department Heads set yet – requests go to each requester\'s reporting manager (Admin → Approvers to set them).');
  if (!readAll_('BA_Rate_Card').some(r => bool_(r.active))) w.push('BA rate card is empty – BA hiring-assistance requests cannot be submitted.');
  if (!clientId_()) w.push('GIS_CLIENT_ID missing – Google sign-in will not work.');
  if (!settingBool_('EMAIL_ENABLED')) w.push('Outbound email is OFF (EMAIL_ENABLED=FALSE). Notifications are logged as HELD and can be retried later.');
  if (settingBool_('MAINTENANCE')) w.push('MAINTENANCE mode is ON – requesters cannot submit.');
  if (!setting_('DOC_SIGNATORY_NAME') || !setting_('DOC_SIGNATORY_DESIGNATION')) w.push('HR documents cannot be issued until DOC_SIGNATORY_NAME and DOC_SIGNATORY_DESIGNATION (authorised signatory) are filled.');
  if (readAll_('Doc_Templates').some(t => bool_(t.is_current) && t.status !== 'APPROVED')) w.push('Some HR document templates / clauses are still PROPOSED – review and approve them in HR Document Centre → Templates / Clause library.');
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
  if ((key === 'WORK_START' || key === 'WORK_END') && Number(value) > 24) throw new Error('Hour must be 0–24.');
  if (key === 'WORK_DAYS' && !/^[1-7](,[1-7])*$/.test(String(value).replace(/\s/g, ''))) throw new Error('Use day numbers 1–7 separated by commas (1 = Monday).');
  if (['EXP_MULT', 'QUAL_MULT', 'CITY_MULT'].indexOf(key) >= 0 && (!J_(value, null) || typeof J_(value, null) !== 'object')) throw new Error('Enter valid JSON, e.g. {"Graduate":1}.');
  if (key === 'JOINING_KIT_SOURCE' && ['CRUX_POLICY', 'HR_TOOL'].indexOf(String(value).toUpperCase().trim()) < 0) throw new Error('Use CRUX_POLICY or HR_TOOL.');
  if (key === 'JOINING_KIT_SOURCE') value = String(value).toUpperCase().trim();
  if (key === 'CRUX_POLICY_API_URL' && value && !/^https:\/\/[^\s"'<>]+$/i.test(value.trim())) throw new Error('The API address must start with https:// and have no spaces.');
  if (key === 'APPROVAL_ROUTE' && ['DEPT_HEAD_FIRST', 'MANAGER_FIRST'].indexOf(String(value)) < 0) throw new Error('Use DEPT_HEAD_FIRST or MANAGER_FIRST.');
  if (EMAIL_KEYS_.indexOf(key) >= 0 && value) {
    const parts = value.split(/[,;\s]+/).filter(Boolean);
    parts.forEach(e => { if (!isEmail_(e)) throw new Error('Invalid email: ' + e); });
    if (['HR_EMAIL', 'ADMIN_EMAILS', 'FINANCE_EMAILS', 'DOC_APPROVERS'].indexOf(key) >= 0) parts.forEach(e => { if (!staffEligible_(e.toLowerCase(), e.split('@')[1].toLowerCase())) throw new Error(e + ' is not in STAFF_DOMAINS (' + setting_('STAFF_DOMAINS') + ').'); });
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
  // Position pay bands (for instant salary suggestions). Not sent to Business Associates – they get a server-side suggestion.
  g.RATES = ctx.user.user_type === USER_TYPES.BA && !isStaff_(ctx) ? [] : rateList_(ctx, false).filter(r => !r.ba_code && num_(r.sal_max))
    .map(r => ({ p: r.grade_slab, d: r.department, e: num_(r.exp_base), a: num_(r.sal_min), b: num_(r.sal_max), f: num_(r.fee) }));
  g.MULT = { exp: J_(setting_('EXP_MULT'), {}), qual: J_(setting_('QUAL_MULT'), {}), city: J_(setting_('CITY_MULT'), {}), feePct: num_(setting_('BA_FEE_PCT', 9)) };
  g.WORK = { start: num_(setting_('WORK_START', 10)), end: num_(setting_('WORK_END', 19)) };
  g.HR_USERS = !isStaff_(ctx) ? [] : readAll_('Users').filter(u => /HR|ADMIN/.test(effectiveRoles_(u, '').join(','))).map(u => ({ value: String(u.email).toLowerCase(), label: u.name }));
  // Crux people directory for "pick a person" fields (reporting manager, approvers). Not sent to Business Associates.
  g.PEOPLE = ctx.user.user_type === USER_TYPES.BA && !isStaff_(ctx) ? [] : readAll_('Users')
    .filter(u => isEmail_(u.email) && String(u.status).toUpperCase() !== 'INACTIVE' && u.user_type !== USER_TYPES.BA)
    .map(u => ({ value: String(u.email).toLowerCase(), label: (u.name || String(u.email).split('@')[0]) + (u.designation ? ' – ' + u.designation : '') }))
    .sort((a, b) => a.label.localeCompare(b.label));
  g.COMPANY = companyInfo_();
  g.AI = settingBool_('AI_ENABLED') && !!props_().getProperty('GEMINI_API_KEY');
  g.STAT = { basic: num_(setting_('STAT_BASIC_PCT', 50)), pf: num_(setting_('STAT_PF_PCT', 12)), pfCap: num_(setting_('STAT_PF_WAGE_CAP', 15000)),
    esic: num_(setting_('STAT_ESIC_PCT', 3.25)), esicLimit: num_(setting_('STAT_ESIC_LIMIT', 21000)), gratuity: num_(setting_('STAT_GRATUITY_PCT', 4.81)) };
  g.BA_FEE = settingBool_('BA_HIRING_FEE_ENABLED');
  try { const cs = chargeStateOn_(today_()); g.CHARGE = { state: cs.state, since: cs.entry ? String(cs.entry.wef).slice(0, 10) : '' }; } catch (e) { g.CHARGE = { state: 'ACTIVE' }; }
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
  ['COMPANY_NAME', 'COMPANY_TAGLINE', 'COMPANY_HO', 'COMPANY_ADDRESS', 'COMPANY_PHONE', 'COMPANY_EMAIL', 'COMPANY_LEGAL_NAME', 'COMPANY_WEBSITE', 'LOGO_URL', 'LOGO_WHITE_URL', 'HR_EMAIL', 'SIGNATURE_MOBILE']
    .forEach(k => o[k.replace('COMPANY_', '').toLowerCase()] = setting_(k));
  return o;
}

/* ---------- Approvers (Department Heads) & invitations ---------- */
function routingList_(ctx) {
  requireRole_(ctx, ['ADMIN', 'HR']);
  const users = readAll_('Users'), reg = e => { const u = users.find(x => String(x.email).toLowerCase() === e); return !e ? '' : !u ? 'NOT_INVITED' : u.user_id ? 'ACTIVE' : 'INVITED'; };
  const routes = lookups_('ROUTING');
  return { route: setting_('APPROVAL_ROUTE', 'DEPT_HEAD_FIRST'), escalation: setting_('ESCALATION_APPROVER'), finance: setting_('FINANCE_EMAILS'),
    departments: lookups_('DEPARTMENT').map(d => { const r = routes.find(x => String(x.value).toLowerCase() === String(d.value).toLowerCase() && (!x.parent || x.parent === '*')) || {};
      const head = String(r.label || '').toLowerCase(), alt = String(r.extra || '').toLowerCase();
      return { department: d.value, head: head, head_state: reg(head), alt: alt, alt_state: reg(alt) }; }),
    heads: Object.values(routes.filter(x => (!x.parent || x.parent === '*') && x.label).reduce((o, x) => { const e = String(x.label).toLowerCase(), u = users.find(y => String(y.email).toLowerCase() === e) || {};
      (o[e] = o[e] || { email: e, name: u.name || e, state: reg(e), departments: [] }).departments.push(x.value); return o; }, {})),
    managers: users.filter(u => u.reporting_manager_email).map(u => ({ user: u.name + ' <' + u.email + '>', manager: String(u.reporting_manager_email).toLowerCase(), state: reg(String(u.reporting_manager_email).toLowerCase()) })) };
}

function routingSave_(ctx, a) {
  requireRole_(ctx, ['ADMIN']);
  const dept = str_(a.department, 200), head = str_(a.head, 200).toLowerCase(), alt = str_(a.alt, 200).toLowerCase();
  if (!dept) throw new Error('Department is required.');
  if (head && !isEmail_(head)) throw new Error('Department Head email is not valid.');
  if (alt && !isEmail_(alt)) throw new Error('Alternate approver email is not valid.');
  if (alt && alt === head) throw new Error('Alternate approver must be a different person.');
  withLock_(() => routeSet_(ctx, dept, head, alt));
  if (a.invite !== false) [head, alt].filter(Boolean).forEach(e => userInvite_(ctx, e, '', 'Department Head approver for ' + dept));
  return routingList_(ctx);
}

/** Set every department one person heads in one go (a person can head several departments). Unticked departments they headed lose their Head. */
function routingAssign_(ctx, a) {
  requireRole_(ctx, ['ADMIN']);
  const head = str_(a.head, 200).toLowerCase(), name = str_(a.name, 120);
  if (!isEmail_(head)) throw new Error('Choose the person (email).');
  const valid = lookups_('DEPARTMENT').map(d => String(d.value));
  const want = (Array.isArray(a.departments) ? a.departments : String(a.departments || '').split(',')).map(x => String(x).trim()).filter(Boolean);
  const bad = want.filter(d => valid.map(v => v.toLowerCase()).indexOf(d.toLowerCase()) < 0);
  if (bad.length) throw new Error('Unknown department: ' + bad.join(', ') + '. Add it under Master data first.');
  withLock_(() => {
    want.forEach(d => routeSet_(ctx, d, head));
    lookups_('ROUTING').filter(x => String(x.label).toLowerCase() === head && (!x.parent || x.parent === '*') && want.map(w => w.toLowerCase()).indexOf(String(x.value).toLowerCase()) < 0)
      .forEach(x => routeSet_(ctx, x.value, ''));
  });
  if (want.length && a.invite !== false) userInvite_(ctx, head, name, 'Department Head approver for ' + want.join(', '));
  return routingList_(ctx);
}

/** Register an email (bound on first Google sign-in) and email an invitation if they are not using the tool yet. */
function userInvite_(ctx, email, name, why, force) {
  email = String(email || '').trim().toLowerCase();
  if (!isEmail_(email)) throw new Error('Invalid email: ' + email);
  const existing = readAll_('Users').find(u => String(u.email).toLowerCase() === email);
  // a manager profile created earlier with only the email gets the real name once someone gives it
  if (existing && !existing.user_id && str_(name, 120) && String(existing.name || '') === email.split('@')[0])
    withLock_(() => writeRow_('Users', readAll_('Users').find(u => String(u.email).toLowerCase() === email), { name: str_(name, 120) }));
  if (existing && existing.user_id) return 'ACTIVE'; // already uses the tool
  if (existing && !force && existing.invited_at && (Date.now() - new Date(existing.invited_at).getTime()) < 24 * 3600 * 1000) return 'INVITED'; // one invite a day is enough
  if (!existing) withLock_(() => {
    if (readAll_('Users').some(u => String(u.email).toLowerCase() === email)) return;
    append_('Users', { user_id: '', email: email, name: str_(name, 120) || email.split('@')[0], roles: 'REQUESTER', status: 'ACTIVE', user_type: staffEligible_(email, email.split('@')[1]) ? USER_TYPES.CRUX : '',
      profile_complete: 'FALSE', created_at: now_(), invited_by: ctx ? ctx.email : 'system', invited_at: now_(), notes: 'Invited: ' + str_(why, 200) });
    audit_(ctx, 'USER_INVITED', 'Users', email, '', '', '', email, why);
  });
  else withLock_(() => writeRow_('Users', readAll_('Users').find(u => String(u.email).toLowerCase() === email), { invited_by: ctx ? ctx.email : 'system', invited_at: now_() }));
  notify_('INVITE', {}, { to: email, inviter: ctx ? ctx.name || ctx.email : 'Crux HR', inviteRole: why || 'a user', cta: 'Sign in to Crux Hiring' });
  return 'INVITED';
}
function inviteApi_(ctx, a) { requireRole_(ctx, ['ADMIN', 'HR']); return { state: userInvite_(ctx, a.email, a.name, a.why || 'a user of the hiring requisition system', true) }; }


/**
 * Merge duplicate user rows (same email). Keeps the row the person signs in with (latest login), merges roles and
 * blank profile fields from the other rows, re-points their requisitions / approvals, then deletes the extra rows.
 * Runs from setup() and from Administration → Users ("Merge duplicate users"). Safe to run any time.
 */
function usersDedupe_(ctx) {
  if (!ctx) { let who = ''; try { who = Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail(); } catch (e) { /* no user */ }
    ctx = { email: 'system', sub: '', user: { name: 'System' }, trigger: who ? { email: who, sub: '', user: { name: 'Apps Script editor (setup) – ' + who } } : null }; }
  return withLock_(() => {
    const all = readAll_('Users'), groups = {};
    all.forEach(u => { const e = String(u.email || '').trim().toLowerCase(); if (e) (groups[e] = groups[e] || []).push(u); });
    const del = [], out = [];
    Object.keys(groups).filter(e => groups[e].length > 1).forEach(e => {
      const rows = groups[e].slice().sort((a, b) => (b.user_id ? 1 : 0) - (a.user_id ? 1 : 0) || String(b.last_login || '').localeCompare(String(a.last_login || '')) ||
        (bool_(b.profile_complete) ? 1 : 0) - (bool_(a.profile_complete) ? 1 : 0) || String(a.created_at || '').localeCompare(String(b.created_at || '')));
      const keep = rows[0], others = rows.slice(1), patch = {};
      const roles = {}; rows.forEach(r => String(r.roles || '').split(/[,\s]+/).filter(Boolean).forEach(x => roles[x.toUpperCase()] = 1));
      patch.roles = Object.keys(roles).join(',');
      SCHEMA.Users.forEach(k => { if (['user_id', 'email', 'roles', 'status', 'notes', 'created_at', 'last_login'].indexOf(k) >= 0) return;
        if (keep[k] === '' || keep[k] === undefined || keep[k] === null) { const src = others.find(o => o[k] !== '' && o[k] !== undefined && o[k] !== null); if (src) patch[k] = src[k]; } });
      if (others.some(o => bool_(o.profile_complete))) patch.profile_complete = 'TRUE';
      if (String(keep.status).toUpperCase() !== 'ACTIVE' && others.some(o => String(o.status).toUpperCase() === 'ACTIVE')) patch.status = 'ACTIVE';
      patch.created_at = rows.map(r => r.created_at).filter(Boolean).sort()[0] || keep.created_at;
      patch.notes = (keep.notes ? keep.notes + ' | ' : '') + 'Merged ' + others.length + ' duplicate row(s) on ' + today_();
      writeRow_('Users', keep, patch);
      const oldSubs = others.map(o => String(o.user_id || '')).filter(x => x && x !== String(keep.user_id));
      if (oldSubs.length && keep.user_id) {
        readAll_('Requests').filter(r => oldSubs.indexOf(String(r.requester_sub)) >= 0).forEach(r => writeRow_('Requests', r, { requester_sub: keep.user_id }));
        readAll_('Approvals').filter(r => oldSubs.indexOf(String(r.approver_sub)) >= 0).forEach(r => writeRow_('Approvals', r, { approver_sub: keep.user_id }));
      }
      others.forEach(o => del.push(o._row));
      audit_(ctx, 'USER_MERGED', 'Users', keep.user_id || e, '', 'rows', String(rows.length), '1', e + ' – roles ' + patch.roles);
      out.push({ email: e, removed: others.length, roles: patch.roles });
    });
    if (del.length) deleteRows_('Users', del);
    return out;
  });
}

/** Delete a user created by mistake – only if they have never raised, approved or owned anything. Admin only; audited. */
function userDelete_(ctx, key, reason) {
  requireRole_(ctx, ['ADMIN']);
  reason = str_(reason, 300); if (!reason) throw new Error('Give a reason for deleting the user.');
  return withLock_(() => {
    const k = String(key || '').trim().toLowerCase(), u = readAll_('Users').find(x => String(x.email).toLowerCase() === k || (x.user_id && String(x.user_id) === k));
    if (!u) throw new Error('User not found.');
    if (String(u.email).toLowerCase() === ctx.email) throw new Error('You cannot delete your own account.');
    const e = String(u.email).toLowerCase(), sub = String(u.user_id || '');
    const used = readAll_('Requests').some(r => String(r.requester_email).toLowerCase() === e || (sub && String(r.requester_sub) === sub)) ||
      readAll_('Approvals').some(a => String(a.approver_email).toLowerCase() === e) ||
      readAll_('Onboarding').some(o => String(o.subject_email || '').toLowerCase() === e);
    if (used) throw new Error('This user has requisitions, approvals or onboarding records – suspend the account instead of deleting it.');
    deleteRows_('Users', [u._row]);
    audit_(ctx, 'USER_DELETED', 'Users', sub || e, '', 'email', e, '', reason);
    return { deleted: e };
  });
}

/**
 * One-time data corrections agreed with HR (applied once, audited): run from setup() and, so they apply as soon as a new
 * version is live, on the first signed-in request after deployment.
 */
const DATA_FIXES_ = [
  { id: '2026-12-05-a', note: 'HR instruction 05-Dec-2026', run: ctx => {
    const out = [], users = () => readAll_('Users'), set = (k, v) => { const r = readAll_('Settings').find(x => x.key === k);
      if (r && String(r.value) !== v) { writeRow_('Settings', r, { value: v, updated_by: 'data-fix', updated_at: now_() }); out.push(k + ' set'); } };
    set('DOC_SIGNATORY_NAME', 'Shantanu Suravase');
    set('DOC_SIGNATORY_DESIGNATION', 'AVP Human Resources and Business Intelligence');
    const m = users().find(u => String(u.email).toLowerCase() === 'manish.s@cruxindia.co.in');
    if (m && /ADMIN/.test(String(m.roles))) { const roles = String(m.roles).split(',').filter(x => x.trim() && x.trim() !== 'ADMIN').join(',') || 'REQUESTER';
      writeRow_('Users', m, { roles: roles }); audit_(ctx, 'USER_ADMIN', 'Users', m.user_id || m.email, '', 'roles', m.roles, roles, 'Not a tool Admin – heads the Administration department (HR instruction)'); out.push('manish.s: ADMIN removed'); }
    const y = users().find(u => String(u.email).toLowerCase() === 'shantanu.suravase@yahoo.com');
    if (y) { const sub = String(y.user_id || ''), used = readAll_('Requests').some(r => String(r.requester_email).toLowerCase() === 'shantanu.suravase@yahoo.com' || (sub && String(r.requester_sub) === sub));
      if (!used) { deleteRows_('Users', [y._row]); audit_(ctx, 'USER_DELETED', 'Users', sub || y.email, '', 'email', y.email, '', 'Second ID created by mistake (HR instruction)'); out.push('shantanu.suravase@yahoo.com deleted'); } }
    return out.join('; ') || 'nothing to change';
  } },
  { id: '2026-12-05-b', note: 'HR instruction 05-Dec-2026 (department heads; HOD own requests need no HOD approval)', run: ctx => {
    const out = [];
    ['PMO', 'Business Intelligence'].forEach(d => { if (!readAll_('Lookup_Master').some(x => x.category === 'DEPARTMENT' && String(x.value).toLowerCase() === d.toLowerCase())) {
      append_('Lookup_Master', { category: 'DEPARTMENT', value: d, label: d, parent: '', extra: '', sort: 50, active: 'TRUE' }); out.push('department ' + d + ' added'); } });
    [['Operations', 'manish.s@cruxindia.co.in'], ['Administration', 'manish.s@cruxindia.co.in'], ['PMO', 'manish.s@cruxindia.co.in'],
     ['HR', 'shantanu.suravase@cruxindia.co.in'], ['Business Intelligence', 'shantanu.suravase@cruxindia.co.in']].forEach(x => { if (routeSet_(ctx, x[0], x[1])) out.push(x[0] + ' head = ' + x[1]); });
    readAll_('Requests').filter(r => r.status === ST.PENDING_DEPT_HEAD && isHeadOf_(r.requester_email, r.department)).forEach(r => {
      const o = hodBypass_(ctx, r); DATA_FIX_AFTER_.push(() => hodBypassNotify_(findById_('Requests', o.r.req_id), o.und)); out.push(r.req_id + ': HOD approval not needed (requester heads ' + r.department + ')'); });
    return out.join('; ') || 'nothing to change';
  } },
  { id: '2026-12-05-c', note: 'HR instruction 05-Dec-2026: send reminders to everyone with a pending action', run: ctx => {
    DATA_FIX_AFTER_.push(() => { const hr = Object.assign({}, ctx, { email: 'system', sub: 'system', user: { name: 'Crux India HR' }, roles: ['HR'], active: true });
      const res = remindAll_(hr); console.log('Reminders sent: ' + res.count); });
    return 'reminders queued for every requisition with a pending action';
  } },
  { id: '2026-12-09-e', note: 'HR governance v3: statutory rules master, Position Charter Library drafts, the first two MD-directed direct requirements (from the private seed file), Company Policy, CIN and the approvals instructed on 09-Dec-2026',
    run: ctx => govFirstCases_(ctx) },
  { id: '2026-12-09-f', note: 'Salary structures simplified to company practice (no EPF admin/EDLI, no Labour Welfare Fund): draft structures recalculated as new versions',
    run: ctx => govRecalcSalaries_(ctx) },
  { id: '2026-12-09-g', note: 'Onboarding is a checklist only (no uploads, no documents generated): employee and BA checklists switched to "received / done" ticks',
    run: ctx => onbChecklistTicksOnly_(ctx) },
  { id: '2026-12-09-h', note: 'PF/TDS choices made in the issue dialog were saved as a draft structure and did not reach the letter: those drafts now replace the approved structure (same pay, new option)',
    run: ctx => govApplyPendingOptions_(ctx) },
  { id: '2026-12-10-i', note: 'JD Library: the two reference JDs supplied by HR (HR Talent Acquisition Intern, HR Operations Intern) with their one-page layout', run: ctx => jdSeedReference_(ctx) },
  { id: '2026-12-10-j', note: 'Every employee onboarding record joins the governed flow (role assignment and charter, standard terms, decisions for missing details)', run: ctx => govInitAll_(ctx) },
  { id: '2026-12-10-k', note: 'One-page PDFs of the reference JDs saved to 02_Job_Description_Library', run: ctx => jdSaveReferencePdfs_(ctx) },
  { id: '2026-12-10-l', note: 'JD PDF engine comparison samples (HTML converter vs Google Docs import)', run: ctx => jdEngineSamples_(ctx) },
  { id: '2026-12-10-m', note: 'Reference JD PDFs regenerated in the final layout (old copies and engine samples removed)', run: ctx => jdRefreshReferencePdfs_(ctx) },
  { id: '2026-12-10-n', note: 'Letter clauses: exclusive jurisdiction Thane and/or Mumbai; policy acknowledgement covers Policies, SOPs and Code of Conduct (HR instruction)', run: ctx => clauseApplyHrWording_(ctx) },
  { id: '2026-12-15-o', note: 'Joining kit spec v1.0: authorised signatory Virendra Pal, Managing Director; role designs drafted for charters that only had placeholder KPIs; old "(proposed)" terms replaced by the spec terms', run: ctx => kitSpecMigrate_(ctx) },
  { id: '2026-12-16-p', note: 'Requisitions follow their onboardings (candidates, offer / filled, HR checks verified from approvals) – stops false TAT reminders; joiners whose kit was sent are added to the staff register', run: ctx => reqSyncAll_(ctx) + ' · ' + staffLinkAll_(ctx) },
  { id: '2026-12-16-q', note: 'Staff register: one key per person (employee codes are shared within branches); void letters/exits opened on a shared code (they could land on the wrong person)', run: ctx => staffRekey_(ctx) },
  { id: '2026-12-18-r', note: 'HR signs every document by default (HR instruction 18-Dec): authorised signatory Shantanu Suravase, AVP Human Resources and Business Intelligence', run: ctx => hrSignatoryDefault_(ctx) },
  { id: '2026-12-22-s', note: 'People with an exit in progress: status follows the last working day (Serving notice → Resigned / Terminated once it has passed)', run: ctx => staffSyncExits_(ctx) },
  { id: '2026-12-23-t', note: 'New company introduction on every stored JD page (reference JD PDFs re-made; joining-kit JD pages not yet issued re-made)', run: ctx => jdRefreshIntroAll_(ctx) },
  { id: '2026-12-23-u', note: 'Requests waiting for their first approval name the approver by role ("Reporting manager: …" when it went to the manager)', run: ctx => firstApprovalPendingFix_(ctx) }
];
function firstApprovalPendingFix_(ctx) {
  let n = 0;
  readAll_('Requests').filter(r => r.status === ST.PENDING_DEPT_HEAD && r.dept_head_email).forEach(r => {
    const own = stageOwner_(r, ST.PENDING_DEPT_HEAD), pw = own.role + (own.emails.length ? ': ' + own.emails.join(', ') : '');
    if (pw !== r.pending_with) { writeRow_('Requests', r, { pending_with: pw }); n++; }
  });
  return n + ' request(s) updated';
}
function hrSignatoryDefault_(ctx) {
  if (!setting_('DOC_SIGNATORY_NAME')) return 'no signatory configured yet – set it in Settings';
  if (/shantanu/i.test(setting_('DOC_SIGNATORY_NAME'))) return 'already HR';
  const old = setting_('DOC_SIGNATORY_NAME') + ', ' + setting_('DOC_SIGNATORY_DESIGNATION');
  const set = (k, v) => { const r = readAll_('Settings').find(x => x.key === k); if (r) writeRow_('Settings', r, { value: v, updated_by: 'data-fix', updated_at: now_() }); else append_('Settings', { key: k, value: v, updated_by: 'data-fix', updated_at: now_() }); };
  set('DOC_SIGNATORY_NAME', 'Shantanu Suravase'); set('DOC_SIGNATORY_DESIGNATION', 'AVP Human Resources and Business Intelligence');
  audit_(ctx, 'SETTING_CHANGED', 'Settings', 'DOC_SIGNATORY_NAME', '', 'signatory', old, 'Shantanu Suravase, AVP Human Resources and Business Intelligence', 'HR signs all documents unless another signatory is chosen');
  return 'signatory set to HR (was ' + old + ')';
}
function kitSpecMigrate_(ctx) {
  const out = [];
  if (!/virendra/i.test(setting_('DOC_SIGNATORY_NAME'))) {
    const old = setting_('DOC_SIGNATORY_NAME') + ', ' + setting_('DOC_SIGNATORY_DESIGNATION');
    const set = (k, v) => { const r = readAll_('Settings').find(x => x.key === k); if (r) writeRow_('Settings', r, { value: v, updated_by: 'data-fix', updated_at: now_() }); else append_('Settings', { key: k, value: v, updated_by: 'data-fix', updated_at: now_() }); };
    set('DOC_SIGNATORY_NAME', 'Virendra Pal'); set('DOC_SIGNATORY_DESIGNATION', 'Managing Director');
    audit_(ctx, 'SETTING_CHANGED', 'Settings', 'DOC_SIGNATORY_NAME', '', 'signatory', old, 'Virendra Pal, Managing Director', 'Master Specification v1.0 §2: authorised signatory');
    out.push('signatory set (was ' + old + ')');
  }
  readAll_('Position_Charters').filter(c => [CHARTER_ST.DRAFT, CHARTER_ST.IN_REVIEW].indexOf(c.status) >= 0 && !(J_(c.content, {}).design)).forEach(c => {
    const kp = (J_(c.content, {}).annexures || []).filter(x => x.kpis).reduce((a, x) => a.concat(x.kpis), []);
    if (!kp.length || kp.every(k => /on-time, accurate delivery/.test(k.kpi))) { try { designDraft_(ctx, c.charter_id, false); out.push('role design drafted: ' + c.designation); } catch (e) { out.push(c.designation + ' failed: ' + e.message); } }
  });
  let n = 0;
  readAll_('Onboarding').filter(o => /\(proposed\)/.test(o.terms || '')).forEach(o => { writeRow_('Onboarding', o, { terms: JSON.stringify(GOV_STANDARD_TERMS_) }); n++; });
  out.push(n + ' record(s) moved to the spec terms (HR still confirms them)');
  return out.join('; ');
}
function govApplyPendingOptions_(ctx) {
  const out = [], by = {};
  readAll_('Salary_Structures').forEach(s => { (by[s.onb_id] = by[s.onb_id] || []).push(s); });
  Object.keys(by).forEach(id => {
    const list = by[id].sort((a, b) => num_(b.version) - num_(a.version)), last = list[0], appr = list.find(s => s.status === 'APPROVED');
    if (!last || !appr || last === appr || last.status !== 'DRAFT' || num_(last.version) < num_(appr.version)) return;
    const li = J_(last.inputs, {}), ai = J_(appr.inputs, {});
    if (last.basis !== appr.basis || num_(last.amount) !== num_(appr.amount) || !(li.tds_deduct || li.pf_applicable)) return;
    if (String(li.tds_deduct || '') === String(ai.tds_deduct || '') && String(li.pf_applicable || '') === String(ai.pf_applicable || '')) return;
    writeRow_('Salary_Structures', appr, { status: 'SUPERSEDED', superseded_by: last.sal_id });
    writeRow_('Salary_Structures', last, { status: 'APPROVED', approved_by: 'Data fix 2026-12-09-h (choice made by ' + last.created_by + ')', approved_at: now_() });
    out.push(last.employee_name + ' v' + last.version + ' (TDS ' + (li.tds_deduct || '-') + ', PF ' + (li.pf_applicable || '-') + ')');
  });
  return out.length + ' structure(s): ' + out.join('; ');
}
/** Deactivate document/upload checklist rows, add the tick rows and re-order to ONB_SEED. Existing ticks are kept. */
function onbChecklistTicksOnly_(ctx) {
  const rows = readAll_('Lookup_Master'), out = [];
  ['ONB_EMPLOYEE', 'ONB_BA'].forEach(cat => {
    const want = ONB_SEED[cat], keys = want.map(x => x[0]);
    rows.filter(r => r.category === cat).forEach(r => {
      const i = keys.indexOf(r.value);
      if (i < 0) { if (bool_(r.active)) { writeRow_('Lookup_Master', r, { active: 'FALSE' }); out.push(cat + ' ' + r.value + ' off'); } return; }
      writeRow_('Lookup_Master', r, { label: want[i][1], extra: JSON.stringify(Object.assign({ mandatory: true, applies: '*' }, want[i][2])), sort: i + 1, active: 'TRUE' });
    });
    want.forEach((x, i) => { if (!rows.some(r => r.category === cat && r.value === x[0])) { append_('Lookup_Master', { category: cat, value: x[0], label: x[1], parent: '', extra: JSON.stringify(Object.assign({ mandatory: true, applies: '*' }, x[2])), sort: i + 1, active: 'TRUE' }); out.push(cat + ' ' + x[0] + ' added'); } });
  });
  DATA_FIX_AFTER_.push(() => readAll_('Onboarding').filter(o => o.status !== 'CANCELLED').forEach(o => { try { onbRecalc_(ctx, o.onb_id); } catch (e) { console.error('recalc', o.onb_id, e); } }));
  return out.length + ' checklist change(s): ' + out.join(', ');
}
var DATA_FIX_AFTER_ = [];
/** Set the Head of a department (all zones row), keeping its back-up approver. Call inside the lock. Returns true if it changed. */
function routeSet_(ctx, dept, head, alt) {
  head = String(head || '').toLowerCase();
  const row = readAll_('Lookup_Master').find(x => x.category === 'ROUTING' && String(x.value).toLowerCase() === String(dept).toLowerCase() && (!x.parent || x.parent === '*'));
  const newAlt = alt === undefined ? (row ? String(row.extra || '').toLowerCase() : '') : String(alt || '').toLowerCase();
  const fixedAlt = newAlt === head ? '' : newAlt;
  if (row) {
    if (String(row.label).toLowerCase() === head && String(row.extra || '').toLowerCase() === fixedAlt && bool_(row.active) === !!head) return false;
    audit_(ctx, 'ROUTING_CHANGE', 'Lookup_Master', 'ROUTING:' + dept, '', 'approver', row.label + ' / ' + row.extra, head + ' / ' + fixedAlt);
    writeRow_('Lookup_Master', row, { label: head, extra: fixedAlt, active: head ? 'TRUE' : 'FALSE' }); return true;
  }
  if (!head) return false;
  append_('Lookup_Master', { category: 'ROUTING', value: dept, label: head, parent: '*', extra: fixedAlt, sort: 0, active: 'TRUE' });
  audit_(ctx, 'ROUTING_CHANGE', 'Lookup_Master', 'ROUTING:' + dept, '', 'approver', '', head + ' / ' + fixedAlt); return true;
}
function runDataFixes_(ctx) {
  if (!ctx) { let who = ''; try { who = Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail(); } catch (e) { /* no user */ }
    ctx = { email: 'system', sub: '', user: { name: 'System' }, trigger: who ? { email: who, sub: '', user: { name: 'Apps Script editor (setup) – ' + who } } : null }; }
  const done = String(props_().getProperty('DATA_FIXES_DONE') || '').split(',').filter(Boolean), log = [];
  DATA_FIXES_.filter(f => done.indexOf(f.id) < 0).forEach(f => {
    const res = withLock_(() => f.run(ctx));
    audit_(ctx, 'DATA_FIX', 'Settings', f.id, '', 'fix', '', f.id, f.note + ': ' + res);
    done.push(f.id); props_().setProperty('DATA_FIXES_DONE', done.join(','));
    log.push(f.id + ': ' + res);
    DATA_FIX_AFTER_.splice(0).forEach(fn => { try { fn(); } catch (e) { console.error('data fix follow-up: ' + e); } });
  });
  return log;
}


/**
 * Owner-only, run from the Apps Script editor: how long the busiest pages take on the server and where the time goes
 * (sheet reads, shared-cache reads, everything else). Reads only – it opens the same views a user opens.
 */
function perfProbe() {
  assertOwner_();
  const me = String(Session.getEffectiveUser().getEmail()).toLowerCase();
  const u = findBy_('Users', 'email', me); if (!u) throw new Error('The script owner is not a user of the tool.');
  const ctx = ctxFromUser_(u, me.split('@')[1] || '');
  const reqs = readAll_('Requests').filter(r => r.status && r.status !== 'DRAFT');
  const appr = reqs.filter(r => ['APPROVED', 'SOURCING', 'SCREENING', 'INTERVIEWS'].indexOf(r.status) >= 0).slice(-1)[0] || reqs.slice(-1)[0];
  const ret = reqs.filter(r => r.status === 'RETURNED' || /^PENDING/.test(r.status)).slice(-1)[0] || appr;
  const onb = readAll_('Onboarding').filter(o => o.status !== 'CANCELLED' && o.kind === ONB_KIND.EMPLOYEE && o.payroll !== 'BA').slice(-1)[0];
  const runs = [['report.dashboard', {}], ['req.queue', {}], ['hiring.list', {}], ['staff.list', {}], ['req.get', { id: ret.req_id }],
    ['journey.get', { req: ret.req_id, with_data: true }], ['journey.get', { req: appr.req_id, with_data: true }], ['cand.list', { req_id: appr.req_id }],
    onb ? ['journey.get', { onb: onb.onb_id, with_data: true }] : null, onb ? ['gov.employee', { id: onb.onb_id }] : null, onb ? ['onb.get', { id: onb.onb_id }] : null].filter(Boolean);
  const out = [];
  runs.forEach(run => {
    const m = run[0], a = run[1]; if (!API_[m]) return;
    ['first', 'again'].forEach(pass => {
      DB_.cache = {}; DB_.head = {}; DB_.props = null; PERF_.reads = []; PERF_.on = true;   // as a new request: memory empty, shared cache as it is
      const t0 = Date.now(); let err = '';
      try { API_[m].fn(ctx, JSON.parse(JSON.stringify(a))); } catch (e) { err = String(e.message || e); }
      PERF_.on = false;
      const ms = Date.now() - t0, sh = PERF_.reads.filter(x => x.src === 'sheet'), ca = PERF_.reads.filter(x => x.src === 'cache');
      const sum = l => l.reduce((t, x) => t + x.ms, 0), top = l => l.slice().sort((x, y) => y.ms - x.ms).slice(0, 5).map(x => x.name + ' ' + x.ms + 'ms/' + x.rows + 'r').join(', ');
      out.push(m + ' ' + JSON.stringify(a).replace(/"with_data":true/, 'data') + ' [' + pass + '] ' + ms + ' ms | sheet ' + sh.length + ' = ' + sum(sh) + ' ms (' + top(sh) + ') | cache ' + ca.length + ' = ' + sum(ca) + ' ms (' + top(ca) + ') | other ' + (ms - sum(sh) - sum(ca)) + ' ms' + (err ? ' | ERROR ' + err : ''));
    });
  });
  out.forEach(l => console.log(l));
  return out.join('\n');
}
