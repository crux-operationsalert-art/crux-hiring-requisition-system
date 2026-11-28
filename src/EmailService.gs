/**
 * EmailService.gs — notifications, templates, Email_Log, retry, reminders.
 * Mail is sent from the deploying account (or a verified send-as alias). Approvals happen in-app only;
 * emails carry a link to the authenticated screen, never an approve button.
 */
function emailCfg_(event) {
  const base = EMAIL_EVENTS[event];
  if (!base) throw new Error('Unknown email event ' + event);
  const o = J_(setting_('EMAIL_TPL_' + event), {});
  return { event: event, enabled: o.enabled === undefined ? true : !!o.enabled, to: o.to || base.to, cc: o.cc || '',
    subject: o.subject || base.subject, action: o.action || base.action, defaults: base };
}

function recipients_(tokens, r, extra) {
  const out = [], add = l => emails_(l).forEach(e => { if (out.indexOf(e) < 0) out.push(e); });
  String(tokens).split(',').map(s => s.trim()).forEach(t => {
    if (t === 'REQUESTER') add(r.requester_email);
    else if (t === 'HR') add(setting_('HR_EMAIL'));
    else if (t === 'DEPT_HEAD') add(r.dept_head_email);
    else if (t === 'FINANCE') add(setting_('FINANCE_EMAILS'));
    else if (t === 'ADMIN') add(setting_('ADMIN_EMAILS'));
    else if (t === 'RECRUITER') add(r.recruiter_email);
    else if (t === 'BA') add(extra.baEmail || (r.und_id && (findById_('BA_Undertakings', r.und_id) || {}).ba_email) || '');
    else if (t === 'APPROVER' || t === 'SELF' || t === 'OWNER' || t === 'PARTICIPANTS') add(extra.to || '');
    else if (t === 'ESCALATION') String(extra.escalate || '').split(',').map(x => x.trim()).filter(Boolean).forEach(x => {
      if (x === 'ESCALATION') add(setting_('ESCALATION_APPROVER')); else recipients_(x, r, {}).forEach(e => add(e)); });
    else add(t); // literal address
  });
  return out;
}

/** Queue a notification (sent by the background job within about a minute). Never throws into the business transaction. */
function notify_(event, r, extra) {
  extra = extra || {};
  try {
    const c = emailCfg_(event);
    const link = extra.undLink || (appUrl_() + (r.req_id ? '?page=req&id=' + encodeURIComponent(r.req_id) : ''));
    const m = Object.assign({ reqId: r.req_id || '', designation: r.designation || '', requester: (r.requester_name || '') + (r.requester_email ? ' (' + r.requester_email + ')' : ''),
      status: ST_LABEL[r.status] || r.status || '', link: link, comments: extra.comments || '', decision: extra.decision || '' }, extra);
    const subject = fill_(c.subject, m), action = fill_(c.action, m);
    const to = recipients_(c.to, r, extra);
    if (settingBool_('EMAIL_ALWAYS_REQUESTER') && r.requester_email && !extra.internal && to.indexOf(String(r.requester_email).toLowerCase()) < 0)
      to.push(String(r.requester_email).toLowerCase());
    if (extra.excludeEmail) { const i = to.indexOf(extra.excludeEmail); if (i >= 0) to.splice(i, 1); }
    const cc = emails_(c.cc + ',' + setting_('EMAIL_GLOBAL_CC')).filter(e => to.indexOf(e) < 0);
    if (!to.length) return logEmail_(event, r.req_id, [], cc, subject, 'SKIPPED', 'No valid recipient', null);
    const rows = r.req_id ? [['Requisition', m.reqId + (m.designation ? ' – ' + m.designation : '')], ['Raised by', m.requester], ['Current status', m.status]] : [];
    if (m.comments && action.indexOf(m.comments) < 0) rows.push(['Comments', m.comments]);
    const html = emailHtml_(action, rows, link, extra.cta || (r.req_id ? 'Open requisition' : 'Open the app'), signer_());
    const plain = action + '\n\n' + rows.map(x => x[0] + ': ' + x[1]).join('\n') + '\n\nOpen: ' + link + '\n\n' + signaturePlain_(signer_());
    const payload = { to: to, cc: cc, subject: subject, html: html, plain: plain };
    if (!c.enabled) return logEmail_(event, r.req_id, to, cc, subject, 'DISABLED_TYPE', 'Notification type disabled', payload);
    if (!(settingBool_('EMAIL_ENABLED') && settingBool_('HR_EMAIL_CONFIRMED')))
      return logEmail_(event, r.req_id, to, cc, subject, 'HELD', 'Outbound email off (confirm HR address and enable EMAIL_ENABLED)', payload);
    logEmail_(event, r.req_id, to, cc, subject, 'QUEUED', '', payload);
    enqueue_('MAIL', '');
    return 'QUEUED';
  } catch (e) { console.error('notify failed', event, e); }
}

/** Who signs the email: the HR person who acted, otherwise the default HR signatory from Settings. */
function signer_() {
  const ctx = DB_.actor, d = { name: setting_('SIGNATURE_NAME', 'Crux India HR'), designation: setting_('SIGNATURE_DESIGNATION', 'Human Resources') };
  if (ctx && (has_(ctx, 'HR')) && ctx.user && str_(ctx.user.name) && str_(ctx.user.designation)) return { name: str_(ctx.user.name), designation: str_(ctx.user.designation) };
  return d;
}
function signatureHtml_(sg) {
  const co = companyInfo_(), mob = setting_('SIGNATURE_MOBILE'), mail = setting_('HR_EMAIL');
  return '<table cellpadding="0" cellspacing="0" style="font-family:Arial,sans-serif;margin-top:22px;border-collapse:collapse"><tr>' +
    '<td style="padding-right:22px;vertical-align:top;font-size:15px;color:#111">Thank you,<br>Regards,<br><br>' +
    '<div style="font-size:24px;font-weight:bold;color:#1f2a5a;margin-bottom:4px">' + esc_(sg.name) + '</div>' +
    '<div style="font-size:16px;font-weight:bold;color:#111;margin-bottom:16px">' + esc_(sg.designation) + '</div>' +
    (mob ? '<div style="font-size:14px;color:#333;margin-bottom:4px"><b style="color:#1f2a5a">Mobile:</b> ' + esc_(mob) + '</div>' : '') +
    '<div style="font-size:14px;color:#333"><b style="color:#1f2a5a">Email:</b> <a href="mailto:' + esc_(mail) + '" style="color:#1a8ce0;text-decoration:none">' + esc_(mail) + '</a></div></td>' +
    '<td style="border-left:2px solid #b30000;padding-left:22px;vertical-align:top">' +
    (co.logo_url ? '<img src="' + esc_(co.logo_url) + '" alt="' + esc_(co.name) + '" width="220" style="display:block;margin-bottom:12px">' : '') +
    (co.website ? '<div style="margin-bottom:8px"><a href="' + esc_(co.website) + '" style="color:#1a8ce0;font-weight:bold;font-size:15px;text-decoration:none">' + esc_(co.website.replace(/^https?:\/\//, '').replace(/^(?!www\.)/, 'www.')) + '</a></div>' : '') +
    '<div style="font-weight:bold;color:#1f2a5a;font-size:15px;margin-bottom:3px">' + esc_(setting_('COMPANY_LEGAL_NAME', co.name)) + '</div>' +
    '<div style="color:#555;font-size:13px;line-height:1.5;max-width:300px">' + esc_(co.address || '') + '</div></td></tr></table>';
}
function signaturePlain_(sg) {
  const co = companyInfo_();
  return 'Thank you,\nRegards,\n' + sg.name + '\n' + sg.designation + '\nMobile: ' + setting_('SIGNATURE_MOBILE') + '\nEmail: ' + setting_('HR_EMAIL') + '\n' +
    (co.website || '') + '\n' + setting_('COMPANY_LEGAL_NAME', co.name) + '\n' + (co.address || '');
}
function emailHtml_(action, rows, link, cta, sg) {
  return '<div style="font-family:Arial,sans-serif;font-size:14px;color:#0f1f3d;max-width:640px">' +
    '<p style="margin:0 0 12px">Hello,</p><p style="font-size:15px;margin:0 0 14px;white-space:pre-wrap">' + linkify_(action) + '</p>' +
    (rows.length ? '<table style="border-collapse:collapse;width:100%;margin:0 0 16px">' + rows.map(x => '<tr><td style="padding:7px 10px;background:#f1f5fb;border:1px solid #dfe6f1;width:32%;color:#5b6b85">' + esc_(x[0]) +
      '</td><td style="padding:7px 10px;border:1px solid #dfe6f1;white-space:pre-wrap">' + linkify_(x[1]) + '</td></tr>').join('') + '</table>' : '') +
    (link ? '<p style="margin:0 0 6px"><a href="' + esc_(link) + '" style="background:#05247a;color:#fff;padding:11px 18px;text-decoration:none;border-radius:6px;display:inline-block;font-weight:bold">' + esc_(cta) + '</a></p>' : '') +
    '<p style="color:#8a94a6;font-size:12px;margin:8px 0 0">Sign in with your Google account to act. Just reply to this email to reach HR.</p>' +
    signatureHtml_(sg) + '</div>';
}

function linkify_(s) {
  return esc_(s).replace(/(https:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
}

/** Background job: send every queued email (from hr@ through the relay when configured). */
function processMailQueue_() {
  const rows = tailRows_('Email_Log', 300).filter(e => e.status === 'QUEUED');
  let sent = 0;
  rows.forEach(e => {
    const p = J_(e.payload, null);
    if (!p) return withLock_(() => writeRow_('Email_Log', e, { status: 'FAILED', error: 'Payload missing' }));
    sendLogged_(e.event, e.req_id, p, num_(e.attempts) + 1, e); sent++;
  });
  return sent;
}

/** Last n data rows of a large tab, read directly (no full-sheet read). */
function tailRows_(name, n) {
  flushPending_();
  const sh = sheet_(name), last = sh.getLastRow(), head = headers_(name);
  if (last < 2) return [];
  const start = Math.max(2, last - n + 1), vals = sh.getRange(start, 1, last - start + 1, head.length).getValues();
  return vals.map((row, i) => { const o = { _row: start + i }; head.forEach((h, j) => o[h] = fromCell_(row[j])); return o; });
}

/** Send through the hr@ mail relay (installer/mail-relay.gs). The relay trusts this app's Google identity (same Workspace domain). */
function relaySend_(p, opts) {
  const url = setting_('MAIL_RELAY_URL') || props_().getProperty('MAIL_RELAY_URL') || ''; if (!url) return null;
  const res = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', muteHttpExceptions: true, followRedirects: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    payload: JSON.stringify({ token: ScriptApp.getOAuthToken(), secret: props_().getProperty('MAIL_RELAY_SECRET') || '', to: p.to.join(','), cc: (p.cc || []).join(','), subject: p.subject, html: p.html, plain: p.plain, name: opts.name }) });
  const o = J_(res.getContentText(), {});
  if (res.getResponseCode() !== 200 || !o.ok) throw new Error('Relay: ' + (o.error || ('HTTP ' + res.getResponseCode())));
  return o;
}

function sendLogged_(event, reqId, p, attempts, existingRow) {
  const opts = { htmlBody: p.html, name: setting_('EMAIL_SENDER_NAME', APP.NAME) };
  if (p.cc && p.cc.length) opts.cc = p.cc.join(',');
  let relayErr = '';
  try {
    const o = relaySend_(p, opts);
    if (o) return logEmail_(event, reqId, p.to, p.cc, p.subject, 'SENT', '', p, o.id || 'relay', '', attempts, existingRow, 'from ' + setting_('HR_EMAIL'));
  } catch (e) { relayErr = String(e.message || e).slice(0, 200); }
  try {
    const alias = String(setting_('EMAIL_FROM_ALIAS')).toLowerCase(), me = String(Session.getEffectiveUser().getEmail()).toLowerCase();
    if (alias && alias !== me) {
      if (GmailApp.getAliases().map(a => String(a).toLowerCase()).indexOf(alias) >= 0) opts.from = alias;
      else opts.replyTo = alias; // alias not verified: sent by the deploying account, replies go to HR
    }
    const msg = GmailApp.createDraft(p.to.join(','), p.subject, p.plain, opts).send();
    return logEmail_(event, reqId, p.to, p.cc, p.subject, 'SENT', relayErr ? 'Relay failed, sent directly: ' + relayErr : '', p, msg.getId(), msg.getThread().getId(), attempts, existingRow);
  } catch (e) {
    return logEmail_(event, reqId, p.to, p.cc, p.subject, attempts >= 3 ? 'FAILED' : 'QUEUED', String(e.message || e).slice(0, 500), p, '', '', attempts, existingRow);
  }
}

function logEmail_(event, reqId, to, cc, subject, status, error, payload, msgId, threadId, attempts, existingRow) {
  const rec = { at: now_(), event: event, req_id: reqId || '', to: (to || []).join(','), cc: (cc || []).join(','), subject: subject,
    status: status, error: error || '', message_id: msgId || '', thread_id: threadId || '', attempts: attempts || 0, payload: payload || '' };
  try {
    if (reqId && status !== 'SKIPPED' && status !== 'QUEUED') { const rr = findById_('Requests', reqId); if (rr) convAdd_(null, rr, 'EMAIL', (status === 'SENT' ? 'Email sent' : 'Email ' + status) + ': "' + subject + '" → ' + (to || []).join(', ') + (error ? ' (' + error + ')' : ''), 'ALL'); }
    if (existingRow) withLock_(() => writeRow_('Email_Log', existingRow, rec));
    else append_('Email_Log', Object.assign({ email_id: uid_('E') }, rec));
  } catch (e) { console.error('email log failed', e); }
  return status;
}

function emailLog_(ctx, f) {
  requireRole_(ctx, ['HR', 'ADMIN']);
  f = f || {};
  return readAll_('Email_Log').filter(e => (!f.status || e.status === f.status) && (!f.req_id || e.req_id === f.req_id))
    .slice(-300).reverse().map(e => ({ email_id: e.email_id, at: e.at, event: e.event, req_id: e.req_id, to: e.to, cc: e.cc, subject: e.subject, status: e.status, error: e.error, attempts: e.attempts, thread_id: e.thread_id }));
}

function emailRetry_(ctx, emailId) {
  requireRole_(ctx, ['HR', 'ADMIN']);
  const row = findById_('Email_Log', emailId);
  if (!row) throw new Error('Log entry not found.');
  if (['FAILED', 'HELD', 'DISABLED_TYPE'].indexOf(row.status) < 0) throw new Error('Only failed or held emails can be retried.');
  if (!(settingBool_('EMAIL_ENABLED') && settingBool_('HR_EMAIL_CONFIRMED'))) throw new Error('Outbound email is switched off.');
  const p = J_(row.payload, null);
  if (!p) throw new Error('Original message content not available.');
  audit_(ctx, 'EMAIL_RETRY', 'Email_Log', emailId, row.req_id);
  withLock_(() => writeRow_('Email_Log', findById_('Email_Log', emailId), { status: 'QUEUED', error: '' }));
  enqueue_('MAIL', '');
  return 'QUEUED';
}

function emailTest_(ctx, to) {
  requireRole_(ctx, ['HR', 'ADMIN']);
  const target = to && isEmail_(to) ? to : ctx.email;
  if (!(settingBool_('EMAIL_ENABLED') && settingBool_('HR_EMAIL_CONFIRMED'))) throw new Error('Outbound email is off. Confirm HR_EMAIL and set EMAIL_ENABLED=TRUE first.');
  notify_('TEST', { status: 'TEST' }, { to: target });
  const status = processMailQueue_() ? 'SENT' : 'QUEUED';
  return { to: target, status: status };
}

function templatesGet_(ctx) {
  requireRole_(ctx, ['HR', 'ADMIN']);
  return Object.keys(EMAIL_EVENTS).map(k => { const c = emailCfg_(k); return { event: k, enabled: c.enabled, to: c.to, cc: c.cc, subject: c.subject, action: c.action }; });
}

function templateSave_(ctx, event, t) {
  requireRole_(ctx, ['HR', 'ADMIN']);
  if (!EMAIL_EVENTS[event]) throw new Error('Unknown event.');
  const ok = ['REQUESTER', 'HR', 'DEPT_HEAD', 'FINANCE', 'ADMIN', 'RECRUITER', 'BA', 'APPROVER', 'SELF'];
  const to = String(t.to || '').split(',').map(s => s.trim()).filter(Boolean);
  to.forEach(x => { if (ok.indexOf(x) < 0 && !isEmail_(x)) throw new Error('Invalid recipient: ' + x); });
  if (event === 'FIN_PENDING' || event === 'FIN_INFO_BA') { /* recipients fixed to Finance list */ }
  const val = { enabled: !!t.enabled, to: to.join(','), cc: emails_(t.cc).join(','), subject: str_(t.subject, 200), action: str_(t.action, 1000) };
  withLock_(() => putSetting_(ctx, 'EMAIL_TPL_' + event, JSON.stringify(val), 'Email template override'));
  return templatesGet_(ctx);
}

