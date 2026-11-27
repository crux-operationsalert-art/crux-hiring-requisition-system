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

/** Fire-and-forget notification. Never throws into the business transaction. */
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
    const rows = [['Requisition ID', m.reqId], ['Designation', m.designation], ['Requester', m.requester], ['Current status', m.status], ['Action required', action]];
    if (m.comments && action.indexOf(m.comments) < 0) rows.push(['Comments', m.comments]);
    const co = companyInfo_();
    const html = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#0f1f3d;max-width:620px;border:1px solid #e3e8f2;border-radius:10px;overflow:hidden">' +
      '<div style="padding:14px 18px;border-bottom:3px solid #05247a">' + (co.logo_url ? '<img src="' + esc_(co.logo_url) + '" alt="' + esc_(co.name) + '" height="34" style="vertical-align:middle">' : '<b>' + esc_(co.name) + '</b>') +
      '<span style="float:right;color:#5b6b85;font-size:12px;line-height:34px">Hiring Requisitions</span></div><div style="padding:6px 18px 2px">' +
      '<table style="border-collapse:collapse;width:100%;margin:12px 0">' + rows.map(x => '<tr><td style="padding:6px 8px;background:#f1f5fb;border:1px solid #dfe6f1;width:35%"><b>' + esc_(x[0]) + '</b></td><td style="padding:6px 8px;border:1px solid #dfe6f1;white-space:pre-wrap">' + linkify_(x[1]) + '</td></tr>').join('') + '</table>' +
      (link ? '<p><a href="' + esc_(link) + '" style="background:#1d4ed8;color:#fff;padding:10px 16px;text-decoration:none;border-radius:4px">Open in Hiring Requisition System</a></p>' : '') +
      '<p style="color:#666;font-size:12px">Sign in with your Google account to act. Reply to this email to reach Crux HR (' + esc_(co.hr_email) + ').</p></div>' +
      '<div style="background:#f5f7fb;padding:10px 18px;font-size:11px;color:#5b6b85">' + esc_(co.name) + ' · ' + esc_(co.tagline) + ' · ' + esc_(co.ho) + (co.website ? ' · ' + esc_(co.website) : '') + '</div></div>';
    const plain = rows.map(x => x[0] + ': ' + x[1]).join('\n') + '\n\nOpen: ' + link;
    const payload = { to: to, cc: cc, subject: subject, html: html, plain: plain };
    if (!c.enabled) return logEmail_(event, r.req_id, to, cc, subject, 'DISABLED_TYPE', 'Notification type disabled', payload);
    if (!(settingBool_('EMAIL_ENABLED') && settingBool_('HR_EMAIL_CONFIRMED')))
      return logEmail_(event, r.req_id, to, cc, subject, 'HELD', 'Outbound email off (confirm HR address and enable EMAIL_ENABLED)', payload);
    return sendLogged_(event, r.req_id, payload, 1);
  } catch (e) { console.error('notify failed', event, e); }
}

function linkify_(s) {
  return esc_(s).replace(/(https:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
}

function sendLogged_(event, reqId, p, attempts, existingRow) {
  try {
    const opts = { htmlBody: p.html, name: setting_('EMAIL_SENDER_NAME', APP.NAME) };
    if (p.cc && p.cc.length) opts.cc = p.cc.join(',');
    const alias = String(setting_('EMAIL_FROM_ALIAS')).toLowerCase(), me = String(Session.getEffectiveUser().getEmail()).toLowerCase();
    if (alias && alias !== me) {
      if (GmailApp.getAliases().map(a => String(a).toLowerCase()).indexOf(alias) >= 0) opts.from = alias;
      else opts.replyTo = alias; // alias not yet verified: send from the deploying account, replies go to HR
    }
    const msg = GmailApp.createDraft(p.to.join(','), p.subject, p.plain, opts).send();
    return logEmail_(event, reqId, p.to, p.cc, p.subject, 'SENT', '', p, msg.getId(), msg.getThread().getId(), attempts, existingRow);
  } catch (e) {
    return logEmail_(event, reqId, p.to, p.cc, p.subject, 'FAILED', String(e.message || e).slice(0, 500), p, '', '', attempts, existingRow);
  }
}

function logEmail_(event, reqId, to, cc, subject, status, error, payload, msgId, threadId, attempts, existingRow) {
  const rec = { at: now_(), event: event, req_id: reqId || '', to: (to || []).join(','), cc: (cc || []).join(','), subject: subject,
    status: status, error: error || '', message_id: msgId || '', thread_id: threadId || '', attempts: attempts || 0, payload: payload || '' };
  try {
    if (reqId && status !== 'SKIPPED') { const rr = findById_('Requests', reqId); if (rr) convAdd_(null, rr, 'EMAIL', (status === 'SENT' ? 'Email sent' : 'Email ' + status) + ': "' + subject + '" → ' + (to || []).join(', ') + (error ? ' (' + error + ')' : ''), 'ALL'); }
    if (existingRow) withLock_(() => writeRow_('Email_Log', findById_('Email_Log', existingRow.email_id), rec));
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
  return sendLogged_(row.event, row.req_id, p, num_(row.attempts) + 1, row);
}

function emailTest_(ctx, to) {
  requireRole_(ctx, ['HR', 'ADMIN']);
  const target = to && isEmail_(to) ? to : ctx.email;
  if (!(settingBool_('EMAIL_ENABLED') && settingBool_('HR_EMAIL_CONFIRMED'))) throw new Error('Outbound email is off. Confirm HR_EMAIL and set EMAIL_ENABLED=TRUE first.');
  const status = notify_('TEST', { status: 'TEST' }, { to: target });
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

