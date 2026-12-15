/**
 * Auth.gs — Google Identity Services ID-token verification, server sessions, roles and signup.
 * Identity key = Google account "sub" (immutable). Email from the browser is never trusted.
 */

function clientId_() { return props_().getProperty('GIS_CLIENT_ID') || setting_('GIS_CLIENT_ID'); }

/** Verify a GIS ID token with Google's tokeninfo endpoint. Returns verified claims. */
function verifyIdToken_(idToken) {
  if (!idToken || String(idToken).split('.').length !== 3) throw new Error('Invalid sign-in token.');
  const cid = clientId_();
  if (!cid) throw new Error('Google Sign-In is not configured (GIS_CLIENT_ID missing).');
  const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken),
    { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('Google sign-in could not be verified. Please sign in again.');
  const c = JSON.parse(res.getContentText());
  if (c.aud !== cid) throw new Error('Sign-in token was issued for a different application.');
  if (['accounts.google.com', 'https://accounts.google.com'].indexOf(c.iss) < 0) throw new Error('Untrusted token issuer.');
  if (Number(c.exp) * 1000 < Date.now()) throw new Error('Sign-in expired. Please sign in again.');
  if (String(c.email_verified) !== 'true') throw new Error('Your Google account email is not verified.');
  const cache = CacheService.getScriptCache();
  if (!c.nonce || !/^[a-f0-9]{32,64}$/.test(c.nonce) || !cache.get('N:' + c.nonce)) throw new Error('Sign-in request expired or was not started from this app. Please try again.');
  cache.remove('N:' + c.nonce); // one-time use
  return { sub: String(c.sub), email: String(c.email).toLowerCase(), name: c.name || c.email, picture: c.picture || '', hd: c.hd || '' };
}

/** Roles granted by Settings (bootstrap admins, finance list, confirmed HR mailbox). */
function settingRoles_(email) {
  const r = [];
  if (emails_(setting_('ADMIN_EMAILS')).indexOf(email) >= 0) r.push('ADMIN');
  if (emails_(setting_('FINANCE_EMAILS')).indexOf(email) >= 0) r.push('FINANCE');
  if (settingBool_('HR_EMAIL_CONFIRMED') && emails_(setting_('HR_EMAIL')).indexOf(email) >= 0) r.push('HR');
  if (emails_(setting_('DOC_APPROVERS')).indexOf(email) >= 0) r.push('DOC_APPROVER');
  return r;
}

/** A privileged role is only effective for staff-domain accounts (and Workspace hd when required). */
function staffEligible_(email, hd) {
  const dom = email.split('@')[1];
  const domains = String(setting_('STAFF_DOMAINS')).toLowerCase().split(/[,;\s]+/).filter(Boolean);
  if (domains.indexOf(dom) < 0) return false;
  if (settingBool_('STAFF_REQUIRE_HD') && hd !== dom) return false;
  return true;
}

function effectiveRoles_(user, hd) {
  const set = {};
  String(user.roles || '').split(',').map(s => s.trim().toUpperCase()).filter(Boolean).forEach(r => set[r] = 1);
  settingRoles_(user.email).forEach(r => set[r] = 1);
  set.REQUESTER = 1;
  const eligible = staffEligible_(user.email, hd);
  return Object.keys(set).filter(r => r === 'REQUESTER' || (PRIVILEGED.indexOf(r) >= 0 && eligible));
}

/** Public: start a sign-in – issues a one-time nonce (10 min) that must come back inside the Google ID token. */
function authStart_() {
  const n = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  CacheService.getScriptCache().put('N:' + n, '1', 600);
  return { nonce: n, loginUrl: setting_('LOGIN_PAGE_URL', 'https://crux-operationsalert-art.github.io/crux-hiring-requisition-system/login.html') };
}

/** Public: exchange a Google ID token for a server session. */
function authSignIn_(idToken) {
  const c = verifyIdToken_(idToken);
  let user = withLock_(() => {
    let u = findBy_('Users', 'user_id', c.sub);
    if (!u) {
      const same = readAll_('Users').filter(x => String(x.email).trim().toLowerCase() === c.email);
      const pre = same.find(x => !x.user_id) || same[0];
      if (pre) { // one row per email: bind an invited / pre-registered row, or re-bind a row whose stored ID no longer matches
        u = writeRow_('Users', pre, { user_id: c.sub, email: c.email, name: pre.name || c.name, picture: c.picture, last_login: now_() });
        audit_({ email: c.email, sub: c.sub }, pre.user_id ? 'USER_REBOUND' : 'USER_BOUND', 'Users', c.sub, '', 'user_id', pre.user_id || '', c.sub, pre.user_id ? 'Existing account re-linked to this Google sign-in (no duplicate created)' : 'Pre-registered account bound on first sign-in');
      } else {
        u = append_('Users', {
          user_id: c.sub, email: c.email, name: c.name, picture: c.picture, user_type: '', roles: 'REQUESTER',
          status: settingBool_('REQUIRE_SIGNUP_APPROVAL') ? 'PENDING' : 'ACTIVE', profile_complete: 'FALSE',
          created_at: now_(), last_login: now_()
        });
        audit_({ email: c.email, sub: c.sub }, 'USER_REGISTERED', 'Users', c.sub, '', '', '', c.email);
        u = findBy_('Users', 'user_id', c.sub);
      }
    } else {
      if (String(u.email).toLowerCase() !== c.email) audit_({ email: c.email, sub: c.sub }, 'EMAIL_CHANGED', 'Users', c.sub, '', 'email', u.email, c.email);
      u = writeRow_('Users', u, { email: c.email, picture: c.picture, last_login: now_() });
    }
    return u;
  });
  if (String(user.status).toUpperCase() === 'INACTIVE') throw new Error('Your account has been deactivated. Contact HR.');
  // Direct login: accounts that already hold Admin / HR / Finance skip the "Who are you?" signup step.
  if (String(user.profile_complete).toUpperCase() !== 'TRUE' && effectiveRoles_(user, c.hd).some(r => PRIVILEGED.indexOf(r) >= 0)) {
    user = withLock_(() => {
      const u = findBy_('Users', 'user_id', c.sub);
      audit_({ email: c.email, sub: c.sub }, 'STAFF_DIRECT_LOGIN', 'Users', c.sub, '', 'user_type', u.user_type, USER_TYPES.STAFF, 'Admin/HR/Finance account – signup step skipped');
      return writeRow_('Users', u, { user_type: u.user_type || USER_TYPES.STAFF, name: u.name || c.name, profile_complete: 'TRUE', status: 'ACTIVE' });
    });
  }
  const token = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put('S:' + token, JSON.stringify({ sub: c.sub, hd: c.hd }), APP.SESSION_HOURS * 3600);
  return { token: token, me: meView_(ctxFromUser_(user, c.hd)) };
}

function ctxFromUser_(u, hd) {
  return { sub: String(u.user_id), email: String(u.email).toLowerCase(), name: u.name, hd: hd || '', user: u,
    roles: effectiveRoles_(u, hd), active: String(u.status).toUpperCase() === 'ACTIVE' };
}

/** Resolve the caller from the session token. Roles/status are re-read every call (revocation is immediate). */
function requireSession_(token) {
  if (!token) throw new Error('AUTH: Please sign in.');
  const raw = CacheService.getScriptCache().get('S:' + token);
  if (!raw) throw new Error('AUTH: Session expired. Please sign in again.');
  const s = JSON.parse(raw);
  const u = findBy_('Users', 'user_id', s.sub);
  if (!u || String(u.status).toUpperCase() === 'INACTIVE') throw new Error('AUTH: Account not active.');
  return ctxFromUser_(u, s.hd);
}

function authSignOut_(token) { if (token) CacheService.getScriptCache().remove('S:' + token); return true; }

function has_(ctx, role) { return !!(ctx && ctx.roles && ctx.roles.indexOf(role) >= 0); }
function isStaff_(ctx) { return has_(ctx, 'HR') || has_(ctx, 'ADMIN'); }
function requireRole_(ctx, roles) {
  if (!roles.some(r => has_(ctx, r))) throw new Error('You do not have permission for this action.');
}
function requireActive_(ctx) {
  if (!ctx.active) throw new Error('Your account is awaiting activation by HR/Admin.');
  if (String(ctx.user.profile_complete).toUpperCase() !== 'TRUE') throw new Error('Please complete your profile first.');
}

function meView_(ctx) {
  const u = ctx.user, out = {};
  SCHEMA.Users.forEach(k => { if (k !== 'notes') out[k] = u[k]; });
  out.roles = ctx.roles;
  out.profile_complete = String(u.profile_complete).toUpperCase() === 'TRUE' ? 'TRUE' : 'FALSE';
  out.status = String(u.status || '').toUpperCase();
  out.isDeptHead = readAll_('Lookup_Master').some(r => r.category === 'ROUTING' && bool_(r.active) &&
    (String(r.label).toLowerCase() === ctx.email || String(r.extra).toLowerCase() === ctx.email)) ||
    readAll_('Users').some(x => String(x.reporting_manager_email).toLowerCase() === ctx.email) ||
    String(setting_('ESCALATION_APPROVER')).toLowerCase() === ctx.email;
  return out;
}

/**
 * Signup / profile. Two account types chosen on the signup screen:
 *  CRUX_BM   – "Crux – Internal" (all Crux employees)
 *  BA_PARTNER – "Business Associate / Partner"
 */
/* Kept deliberately short: name + mobile + where you are. Everything else is optional or captured per request. */
const PROFILE_FIELDS_ = {
  common: ['name', 'mobile'],
  CRUX_BM: ['location', 'department', 'designation', 'reporting_manager', 'reporting_manager_email'],
  BA_PARTNER: ['ba_firm', 'ba_location', 'designation', 'address', 'gstin'],
  CRUX_STAFF: ['department', 'designation']
};
const PROFILE_REQUIRED_ = {
  common: ['name', 'mobile'],
  CRUX_BM: ['location', 'reporting_manager_email'],
  BA_PARTNER: ['ba_firm', 'ba_location'],
  CRUX_STAFF: []
};

function saveProfile_(ctx, p) {
  const type = String(p.user_type || ctx.user.user_type || '');
  if ([USER_TYPES.CRUX, USER_TYPES.BA, USER_TYPES.STAFF].indexOf(type) < 0) throw new Error('Please choose "Business Associate / Partner", "Crux – Internal" or "Admin / HR / Finance".');
  if (type === USER_TYPES.STAFF && !ctx.roles.some(r => PRIVILEGED.indexOf(r) >= 0)) throw new Error('Your email is not registered as Admin, HR or Finance. Ask the Admin to add it, or choose "Crux – Internal".');
  if (ctx.user.user_type && ctx.user.user_type !== type && !has_(ctx, 'ADMIN') && String(ctx.user.profile_complete).toUpperCase() === 'TRUE')
    throw new Error('Account type can only be changed by Admin.');
  const patch = { user_type: type };
  PROFILE_FIELDS_.common.concat(PROFILE_FIELDS_[type]).forEach(f => { if (p[f] !== undefined) patch[f] = str_(p[f], 300); });
  const req = type === USER_TYPES.STAFF ? ['name'] : PROFILE_REQUIRED_.common.concat(PROFILE_REQUIRED_[type]);
  const missing = req.filter(f => !patch[f]);
  if (missing.length) throw new Error('Please complete: ' + missing.join(', ').replace(/_/g, ' '));
  if (patch.mobile && !/^[6-9]\d{9}$/.test(patch.mobile.replace(/\D/g, '').slice(-10))) throw new Error('Enter a valid 10-digit mobile number.');
  if (patch.reporting_manager_email !== undefined) {
    patch.reporting_manager_email = patch.reporting_manager_email.toLowerCase();
    if (patch.reporting_manager_email && !isEmail_(patch.reporting_manager_email)) throw new Error("Enter your reporting manager's email address.");
    if (patch.gstin) { patch.gstin = patch.gstin.toUpperCase().replace(/\s/g, ''); if (!/^\d{2}[A-Z0-9]{13}$/.test(patch.gstin)) throw new Error('GSTIN should be 15 characters (e.g. 27ABCDE1234F1Z5).'); }
    if (patch.reporting_manager_email === ctx.email) throw new Error('Your reporting manager must be someone else.');
  }
  patch.profile_complete = 'TRUE';
  const me = withLock_(() => {
    const u = findBy_('Users', 'user_id', ctx.sub);
    auditDiff_(ctx, u.profile_complete === 'TRUE' ? 'PROFILE_UPDATE' : 'SIGNUP', 'Users', ctx.sub, '', u, patch);
    writeRow_('Users', u, patch);
    return meView_(ctxFromUser_(findBy_('Users', 'user_id', ctx.sub), ctx.hd));
  });
  // invite the reporting manager if they are not using the tool yet
  if (patch.reporting_manager_email) try { me.manager_state = userInvite_(ctx, patch.reporting_manager_email, patch.reporting_manager || '', 'reporting manager (approver) for ' + (patch.name || ctx.name)); } catch (e) { console.error(e); }
  return me;
}
