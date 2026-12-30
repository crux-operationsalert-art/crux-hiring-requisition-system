/**
 * EmailService.gs — notifications, templates, Email_Log, retry, reminders.
 * Mail is sent from hr@ (relay) or the deploying account. Approvals happen in the app, or by replying to the email
 * (MailInService.gs reads replies, checks the sender and saves the email as evidence). Buttons open a ready reply.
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
    const external = to.concat(cc).some(e => !mailInternal_(e));
    const rows = r.req_id ? mailDetails_(event, r, m, external) : [];
    if (m.comments && action.indexOf(m.comments) < 0 && !rows.some(x => x[1] === m.comments)) rows.push(['Comments', m.comments]);
    let buttons = r.req_id && !external ? mailButtons_(event, r, subject, extra) : [];
    // Decision buttons go ONLY to the people who can decide; everyone else (requester, copies) gets an information copy.
    if (buttons.length) {
      const deciders = mailDeciders_(r, extra), dTo = to.filter(e => deciders.indexOf(e) >= 0), others = to.filter(e => deciders.indexOf(e) < 0).concat(cc);
      if (!dTo.length) buttons = [];
      else if (others.length) {
        const pendingWith = dTo.join(', '), infoAction = 'For your information: ' + (r.req_id ? 'requisition ' + r.req_id + ' is waiting for a decision from ' + pendingWith + '. ' : '') + 'No action is needed from you.';
        const iHtml = emailHtml_(infoAction, rows, link, extra.cta || 'Open requisition', signer_(), []);
        const iPayload = { to: others.filter(e => cc.indexOf(e) < 0), cc: others.filter(e => cc.indexOf(e) >= 0), subject: subject, html: iHtml, plain: infoAction + '\n\n' + rows.map(x => x[0] + ': ' + x[1]).join('\n') + '\n\nOpen: ' + link + '\n\n' + signaturePlain_(signer_()) };
        if (!iPayload.to.length) { iPayload.to = iPayload.cc; iPayload.cc = []; }
        if (c.enabled && settingBool_('EMAIL_ENABLED') && settingBool_('HR_EMAIL_CONFIRMED')) { logEmail_(event + '_INFO', r.req_id, iPayload.to, iPayload.cc, subject, 'QUEUED', '', iPayload); enqueue_('MAIL', ''); }
        to.splice(0, to.length); dTo.forEach(e => to.push(e)); cc.splice(0, cc.length);
      }
    }
    const html = emailHtml_(action, rows, link, extra.cta || (r.req_id ? 'Open requisition' : 'Open the app'), signer_(), buttons);
    const plain = action + '\n\n' + rows.map(x => x[0] + ': ' + x[1]).join('\n') + '\n\nOpen: ' + link +
      (buttons.length ? '\n\nYou can also reply to this email with "Approved", "Send back" or "Reject" and add your note – the app reads replies and records them.' : '') + '\n\n' + signaturePlain_(signer_());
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
/** Company mailbox (internal) or not (BA / outside) – outside recipients never get cost figures or reply buttons. */
function mailInternal_(e) {
  const dom = String(e || '').split('@')[1] || '', home = (emails_(setting_('HR_EMAIL'))[0] || '').split('@')[1] || '';
  const staff = String(setting_('STAFF_DOMAINS')).toLowerCase().split(/[,;\s]+/).filter(Boolean);
  return !!dom && (dom === home || staff.indexOf(dom) >= 0);
}

/** The details table of each email: only what that email's reader needs to act or stay informed. */
function mailDetails_(event, r, m, external) {
  const rows = [], add = (k, v) => { if (v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== '–') rows.push([k, String(v)]); };
  const amt = v => num_(v) ? inr_(num_(v)) : '';
  const money = (a, b) => a || b ? (num_(a) && num_(b) && num_(a) !== num_(b) ? inr_(num_(a)) + ' – ' + inr_(num_(b)) : inr_(num_(b) || num_(a))) : '';
  const isCo = r.track === TRACKS.COMPANY, pos = Math.max(1, num_(r.positions)), when = v => v ? d_(v).slice(0, 11) : '';
  const short = (v, n) => { v = String(v || '').replace(/\s+/g, ' ').trim(); return v.length > n ? v.slice(0, n - 1) + '…' : v; };
  const ba = J_(r.ba_details, {});
  add('Requisition', m.reqId + (m.designation ? ' – ' + m.designation : ''));
  add('Department / location', [r.department, [r.location, r.zone].filter(Boolean).join(', ')].filter(Boolean).join(' · '));
  add('Positions', pos + (num_(r.positions_filled) ? ' (' + num_(r.positions_filled) + ' filled)' : ''));
  add('Type', [TRACK_LABEL[r.track], r.request_type, r.reason].filter(Boolean).join(' · ') + (r.incumbent_name ? ' (replacing ' + r.incumbent_name + ')' : ''));
  if (!isCo && (ba.ba_firm || r.ba_firm)) add('Business Associate', ba.ba_firm || r.ba_firm);
  add('Raised by', m.requester);
  add('Priority', [r.priority, r.required_by ? 'needed by ' + when(r.required_by) : ''].filter(Boolean).join(' · '));
  const role = () => add('Role', [r.employment_type, r.work_arrangement, r.shift, r.experience_years !== '' && r.experience_years !== undefined ? r.experience_years + ' yrs experience' : '', r.education].filter(Boolean).join(' · '));
  const why = () => add('Why needed', short(r.justification, 420));
  const pay = () => add('Monthly gross per person', money(r.sal_min, r.sal_max));
  const costs = () => { if (external || !isCo) return; add('Yearly CTC per person', money(r.ctc_min, r.ctc_max)); add('Total yearly cost (' + pos + ' position' + (pos > 1 ? 's' : '') + ')', amt(r.total_annual_cost)); };
  const due = () => { if (r.stage_due_at && OPEN_PRE_APPROVAL.concat([ST.APPROVED, ST.SOURCING]).indexOf(r.status) >= 0) add('Action due by', d_(r.stage_due_at) + ' IST'); };
  const status = () => add('Current status', m.status + (r.pending_with ? ' – with ' + pendingNice_(r.pending_with) : ''));
  const dh = () => add(firstApprovalRole_(r) + ' approval', r.dept_head_decision ? r.dept_head_decision + ' – ' + r.dept_head_by + (r.dept_head_at ? ' on ' + when(r.dept_head_at) : '') : '');
  const fin = () => { if (external || !isCo || !r.fin_decision) return; add('Finance approval', r.fin_decision + ' – ' + r.fin_by + (r.fin_at ? ' on ' + when(r.fin_at) : ''));
    if (r.fin_decision === 'APPROVED') { add('Approved CTC per person (yearly)', money(r.fin_ctc_min, r.fin_ctc_max)); add('Approved yearly budget', amt(r.fin_budget_annual)); add('Cost centre', r.fin_cost_centre); add('Finance conditions', r.fin_conditions); } };
  switch (event) {
    case 'SUBMITTED': role(); pay(); costs(); status(); add('Next step', r.status === ST.PENDING_DEPT_HEAD ? firstApproval_(r).label + ' (' + r.dept_head_email + ')' : r.dept_head_route_note || ''); due(); break;
    case 'DH_PENDING': why(); role(); pay(); costs(); add('Routing note', r.dept_head_route_note); due(); break;
    case 'FIN_PENDING': why(); role(); pay(); if (!external) { add('Yearly CTC per person', money(r.ctc_min, r.ctc_max)); add('Employer PF / ESIC etc. per person (yearly, included in CTC)', amt(r.employer_stat_annual));
      add('Recruitment cost', amt(r.recruit_cost)); add('Total yearly cost (' + pos + ' position' + (pos > 1 ? 's' : '') + ')', amt(r.total_annual_cost)); add('Proposed cost centre', r.cost_centre); add('Budget period', r.budget_period); }
      dh(); due(); break;
    case 'DH_DECISION': dh(); status(); add('Next step', m.nextStep); break;
    case 'FIN_DECISION': dh(); fin(); status(); add('Next step', m.nextStep); break;
    case 'BA_UND_REQUIRED': pay(); status(); break;
    case 'BA_UND_ACCEPTED': status(); add('Next step', 'HR starts recruitment'); break;
    case 'HR_READY': case 'HR_VERIFIED': role(); pay(); dh(); fin(); add('Fill target', r.fill_target_at ? when(r.fill_target_at) : ''); add('Recruiter', r.recruiter_email || 'not assigned yet'); status(); break;
    case 'CLARIFICATION': add('Sent back by', [r.fin_decision === 'RETURNED' ? r.fin_by : '', r.dept_head_decision === 'RETURNED' ? r.dept_head_by : ''].filter(Boolean).join(', ') || 'HR'); status(); break;
    case 'RECRUITER_ASSIGNED': add('Recruiter', r.recruiter_email); add('HR target date', r.hr_target_date ? when(r.hr_target_date) : ''); add('Fill target', r.fill_target_at ? when(r.fill_target_at) : ''); status(); break;
    case 'STATUS_CHANGED': status(); add('Recruiter', r.recruiter_email); add('Candidate', r.candidate_name); break;
    case 'OFFER_RELEASED': add('Candidate', r.candidate_name); add('Offer date', when(r.offer_date)); add('Expected joining', when(r.joining_date)); status(); break;
    case 'FILLED': add('Candidate', r.candidate_name); add('Joining date', when(r.joining_date)); status(); break;
    case 'CANCELLED_HOLD': status(); add('Reason / outcome', r.closure_outcome || m.comments); break;
    case 'NUDGE': if (m.kind !== 'REMIND') { status(); break; } // falls through for reminders
    case 'REMINDER': case 'TAT_DUE_SOON': case 'TAT_BREACH': why(); pay(); costs(); status(); add('Waiting since', d_(r.status_since)); due(); break;
    case 'POSITIONS_CHANGED': role(); pay(); costs(); status(); break;
    case 'ON_BEHALF': case 'EMAIL_ACTION_DONE': status(); add('Next step', r.status === ST.PENDING_FINANCE ? 'Finance budget approval' : r.status === ST.PENDING_BA_UNDERTAKING ? 'BA undertaking' : r.status === ST.APPROVED ? 'HR starts recruitment' : ''); break;
    case 'EMAIL_REPLY_HR': case 'EMAIL_REPLY_UNCLEAR': status(); break;
    default: status();
  }
  return rows;
}

/** Reply buttons (open a ready reply to HR) for the person whose approval is pending. Approval also works in the app. */
/** Who may decide the pending stage (they alone receive decision buttons). */
function mailDeciders_(r, extra) {
  const out = [];
  if (r.status === ST.PENDING_DEPT_HEAD) recipients_('DEPT_HEAD', r, extra || {}).forEach(e => out.push(e));
  if (r.status === ST.PENDING_FINANCE) recipients_('FINANCE', r, extra || {}).forEach(e => out.push(e));
  emails_(setting_('ESCALATION_APPROVER')).forEach(e => { if ((extra || {}).escalate && out.indexOf(e) < 0) out.push(e); });
  return out.filter(Boolean);
}
function mailButtons_(event, r, subject, extra) {
  const pend = (event === 'DH_PENDING' && r.status === ST.PENDING_DEPT_HEAD) || (event === 'FIN_PENDING' && r.status === ST.PENDING_FINANCE) ||
    ((['REMINDER', 'TAT_DUE_SOON', 'TAT_BREACH'].indexOf(event) >= 0 || (event === 'NUDGE' && extra.kind === 'REMIND')) && [ST.PENDING_DEPT_HEAD, ST.PENDING_FINANCE].indexOf(r.status) >= 0);
  if (!pend || !bool_(setting_('MAIL_REPLIES_ENABLED', 'TRUE')) || !bool_(setting_('MAIL_REPLY_ACTIONS', 'TRUE'))) return [];
  const to = emails_(setting_('HR_EMAIL'))[0]; if (!to) return [];
  const subj = 'Re: ' + subject.replace(/^Re:\s*/i, ''), fin = r.status === ST.PENDING_FINANCE;
  const mk = (label, first, hint, color) => ({ label: label, color: color,
    href: 'mailto:' + to + '?subject=' + encodeURIComponent(subj) + '&body=' + encodeURIComponent(first + '\n\n' + hint + '\n\n') });
  return [mk('Approve', 'Approved', fin ? 'Note (optional – you may write the approved CTC range, yearly budget or cost centre if different):' : 'Note (optional):', '#0a7a3b'),
    mk('Send back', 'Send back', 'What should the requester change or explain?', '#b26a00'),
    mk('Reject', 'Rejected', 'Reason:', '#b3261e')];
}

function emailHtml_(action, rows, link, cta, sg, buttons) {
  return '<div style="font-family:Arial,sans-serif;font-size:14px;color:#0f1f3d;max-width:640px">' +
    '<p style="margin:0 0 12px">Hello,</p><p style="font-size:15px;margin:0 0 14px;white-space:pre-wrap">' + linkify_(action) + '</p>' +
    (rows.length ? '<table style="border-collapse:collapse;width:100%;margin:0 0 16px">' + rows.map(x => '<tr><td style="padding:7px 10px;background:#f1f5fb;border:1px solid #dfe6f1;width:32%;color:#5b6b85">' + esc_(x[0]) +
      '</td><td style="padding:7px 10px;border:1px solid #dfe6f1;white-space:pre-wrap">' + linkify_(x[1]) + '</td></tr>').join('') + '</table>' : '') +
    (buttons && buttons.length ? '<p style="margin:0 0 4px;font-weight:bold">Decide by email:</p><p style="margin:0 0 6px">' + buttons.map(b => '<a href="' + esc_(b.href) + '" style="background:' + b.color +
      ';color:#fff;padding:10px 16px;text-decoration:none;border-radius:6px;display:inline-block;font-weight:bold;margin:0 8px 6px 0">' + esc_(b.label) + '</a>').join('') + '</p>' +
      '<p style="color:#5b6b85;font-size:12px;margin:0 0 14px">Each button opens a reply to HR – add a note if you like and send. You can also simply reply with "Approved", "Send back" or "Reject". Replies are read within a few minutes, recorded with the email saved as evidence, and you get a confirmation.</p>' : '') +
    (link ? '<p style="margin:0 0 6px"><a href="' + esc_(link) + '" style="background:#05247a;color:#fff;padding:11px 18px;text-decoration:none;border-radius:6px;display:inline-block;font-weight:bold">' + esc_(cta) + '</a></p>' : '') +
    '<p style="color:#8a94a6;font-size:12px;margin:8px 0 0">' + (buttons && buttons.length ? 'Or open the requisition and sign in with your Google account. ' : 'Sign in with your Google account to act. ') + 'Replies to this email reach HR and are added to the requisition.</p>' +
    signatureHtml_(sg) + '</div>';
}

function linkify_(s) {
  return esc_(s).replace(/(https:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
}

/** Background job: send every queued email (from hr@ through the relay when configured). */
function processMailQueue_() {
  const canHr = hrRoute_().ok, rows = tailRows_('Email_Log', 300).filter(e => e.status === 'QUEUED' || (canHr && e.status === HR_HELD_ && /^Not sent – E-mail must go from/.test(e.error)));
  let sent = 0;
  rows.forEach(e => {
    const p = J_(e.payload, null);
    if (!p) return withLock_(() => writeRow_('Email_Log', e, { status: 'FAILED', error: 'Payload missing' }));
    if (!mailClaim_(e)) return;   // another run (hourly job / every-minute queue) already took this e-mail – never send it twice
    sendLogged_(e.event, e.req_id, p, num_(e.attempts) + 1, e); sent++;
  });
  return sent;
}
/** Claim one queued e-mail for this run: under the script lock, re-read its status straight from the sheet and mark it SENDING.
 *  Two runs reading the queue at the same moment used to send the same e-mail twice (seen 22–23 Dec: every digest arrived twice). */
function mailClaim_(e) {
  return withLock_(() => {
    const sh = sheet_('Email_Log'), col = headers_('Email_Log').indexOf('status') + 1; if (col < 1 || !e._row) return true;
    const cur = String(sh.getRange(e._row, col, 1, 1).getValues()[0][0]);
    if (cur !== String(e.status)) return false;
    sh.getRange(e._row, col, 1, 1).setValues([['SENDING']]); SpreadsheetApp.flush(); e.status = 'SENDING';
    return true;
  });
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
/* ------------------------------------------------------------------------------------------------------------------
 * ONE sender for every e-mail of the app: always FROM the HR mailbox (hr@cruxindia.co.in), never from the account that
 * runs the app. Two ways, tried in order:
 *   1. the HR mail relay (installer/mail-relay.gs, runs as hr@) when MAIL_RELAY_URL is set;
 *   2. only if Admin sets MAIL_ALLOW_ALIAS = TRUE: GmailApp with from: hr@… (verified "Send mail as"; the copy then sits in the app account's Sent folder).
 * If neither is available the mail is NOT sent (status HELD – it goes out by itself once a route exists).
 * Only an Admin setting MAIL_FROM_HR_ONLY = FALSE allows the old fallback to the app account.
 * ------------------------------------------------------------------------------------------------------------------ */
var HR_HELD_ = 'HELD';
function hrAddr_() { return (emails_(setting_('EMAIL_FROM_ALIAS'))[0] || emails_(setting_('HR_EMAIL'))[0] || 'hr@cruxindia.co.in').toLowerCase(); }
function relayUrl_() { return setting_('MAIL_RELAY_URL') || props_().getProperty('MAIL_RELAY_URL') || ''; }
function hrAliasOk_() { if (String(setting_('MAIL_ALLOW_ALIAS')).toUpperCase() !== 'TRUE') return false; try { const a = hrAddr_(); return GmailApp.getAliases().map(x => String(x).toLowerCase()).indexOf(a) >= 0; } catch (e) { return false; } }
/** How mail would go out now: { ok, via, from, note }. */
/** Default CC on every document e-mail (Settings → DOC_CC), plus the people in the hierarchy passed in. Never the recipient or hr@ itself. */
function docCc_(to, extra) {
  const not = [].concat(to || []).map(x => String(x).toLowerCase()).concat([hrAddr_()]);
  const base = emails_(setting_('DOC_CC') || props_().getProperty('DOC_CC') || '');
  return uniq_(base.concat(emails_([].concat(extra || []).filter(Boolean).join(',')))).filter(x => isEmail_(x) && not.indexOf(x) < 0);
}
/** Branch → manager(s) for CC on staff letters (Settings → BRANCH_CC, e.g. "Pune: a@x; Chennai: b@x, c@x"). */
function branchCc_(branch) {
  const b = String(branch || '').toLowerCase().replace(/[^a-z]/g, ''); if (!b) return [];
  return String(setting_('BRANCH_CC') || props_().getProperty('BRANCH_CC') || '').split(/;|\n/).map(x => x.split(':')).filter(x => x.length > 1 && String(x[0]).toLowerCase().replace(/[^a-z]/g, '') === b)
    .reduce((a, x) => a.concat(emails_(x.slice(1).join(':'))), []);
}
function hrRoute_() {
  const hr = hrAddr_(), me = String(Session.getEffectiveUser().getEmail() || '').toLowerCase();
  if (me === hr) return { ok: true, via: 'app account is the HR mailbox', from: hr };
  if (relayUrl_()) return { ok: true, via: 'HR mailbox relay', from: hr };
  if (hrAliasOk_()) return { ok: true, via: 'verified "Send mail as" ' + hr, from: hr };
  if (String(setting_('MAIL_FROM_HR_ONLY')).toUpperCase() === 'FALSE') return { ok: true, via: 'app account (fallback allowed by Admin)', from: me, fallback: true };
  return { ok: false, via: 'none', from: '', note: 'E-mail must go from ' + hr + ' (and sit in its Sent folder), but the HR mail relay is not connected yet. Install the relay under ' + hr + ' and put its URL in Settings → MAIL_RELAY_URL. Nothing is sent from ' + me + '.' };
}
/**
 * Send one e-mail from the HR mailbox. o: { cc, bcc, html, name, replyTo, attachments: [Blob], inline: { cid: Blob } }.
 * Returns { via, from, id, thread }. Throws (nothing sent) when no HR route exists.
 */
function hrSend_(to, subject, plain, o) {
  o = o || {};
  const hr = hrAddr_(), name = o.name || setting_('EMAIL_SENDER_NAME', 'Crux India HR'), me = String(Session.getEffectiveUser().getEmail() || '').toLowerCase();
  const toS = [].concat(to).join(','), ccS = [].concat(o.cc || []).filter(Boolean).join(','), bccS = [].concat(o.bcc || []).filter(Boolean).join(',');
  let relayErr = '';
  const url = me === hr ? '' : relayUrl_();
  if (url) {
    try {
      const b64 = b => ({ name: b.getName(), mime: b.getContentType() || 'application/pdf', b64: Utilities.base64Encode(b.getBytes()) });
      const res = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', muteHttpExceptions: true, followRedirects: true,
        payload: JSON.stringify({ token: ScriptApp.getOAuthToken(), secret: props_().getProperty('MAIL_RELAY_SECRET') || '', to: toS, cc: ccS, bcc: bccS, subject: subject, html: o.html || '', plain: plain, name: name, replyTo: o.replyTo || hr,
          attachments: (o.attachments || []).map(b64), inline: Object.keys(o.inline || {}).map(k => Object.assign({ cid: k }, b64(o.inline[k]))) }) });
      const r = J_(res.getContentText(), {});
      if (res.getResponseCode() === 200 && r.ok) return { via: 'HR mailbox relay', from: hr, id: r.id || 'relay', thread: '' };
      relayErr = r.error || ('HTTP ' + res.getResponseCode());
    } catch (e) { relayErr = String(e.message || e); }
  }
  const opts = { name: name, replyTo: o.replyTo || hr };
  if (o.html) opts.htmlBody = o.html; if (ccS) opts.cc = ccS; if (bccS) opts.bcc = bccS;
  if (o.attachments && o.attachments.length) opts.attachments = o.attachments; if (o.inline) opts.inlineImages = o.inline;
  if (me === hr || hrAliasOk_()) { if (me !== hr) opts.from = hr; const m = GmailApp.createDraft(toS, subject, plain, opts).send(); return { via: me === hr ? 'HR mailbox' : 'Send mail as ' + hr, from: hr, id: m.getId(), thread: m.getThread().getId() }; }
  if (String(setting_('MAIL_FROM_HR_ONLY')).toUpperCase() === 'FALSE') { const m = GmailApp.createDraft(toS, subject, plain, opts).send(); return { via: 'app account (fallback)', from: me, id: m.getId(), thread: m.getThread().getId() }; }
  if (relayErr) throw new Error('HR relay could not send (will retry): ' + relayErr);
  const err = new Error('Not sent – ' + hrRoute_().note);
  err.held = true; throw err;
}
/** Kept for older callers: the relay with no attachments. */
function relaySend_(p, opts) { if (!relayUrl_()) return null; return hrSend_(p.to, p.subject, p.plain, { cc: p.cc, html: p.html, name: opts && opts.name }); }

function sendLogged_(event, reqId, p, attempts, existingRow) {
  try {
    const r = hrSend_(p.to, p.subject, p.plain, { cc: p.cc, html: p.html, name: setting_('EMAIL_SENDER_NAME', APP.NAME) });
    return logEmail_(event, reqId, p.to, p.cc, p.subject, 'SENT', '', p, r.id, r.thread, attempts, existingRow, 'from ' + r.from + ' (' + r.via + ')');
  } catch (e) {
    if (e.held) return logEmail_(event, reqId, p.to, p.cc, p.subject, HR_HELD_, String(e.message || e).slice(0, 500), p, '', '', Math.max(0, (attempts || 1) - 1), existingRow);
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


/* ------------------------------------------------------------------------------------------------------------------
 * The e-mail window (v7.9): every e-mail HR sends is checked and changed inside the tool before it goes.
 * The server makes the e-mail; HR may change To / CC / BCC, the subject and the message, untick attachments and add files.
 * mailCompose_ applies those changes – checked first, so nothing is sent or written when something is wrong.
 * ------------------------------------------------------------------------------------------------------------------ */
var MAIL_ATT_MAX_ = 20; // files in one e-mail (the hr@ relay's limit)
var MAIL_PACK_TOKEN_ = '[[personal-link]]';
var MAIL_UP_MAX_ = 10 * 1024 * 1024, MAIL_UP_TOTAL_ = 15 * 1024 * 1024, MAIL_RCPT_MAX_ = 500;
var MAIL_UP_BLOCK_ = /\.(exe|bat|cmd|com|scr|pif|msi|msp|jar|js|jse|vbs|vbe|wsf|wsh|ps1|psm1|hta|cpl|lnk|reg|dll|apk|app|dmg|iso|sh|bin)$/i;

/** A message written in the e-mail window made safe to send: no scripts, frames, forms, event handlers or script links. */
function mailClean_(html) {
  let s = String(html || '').replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/<(script|style|iframe|object|embed|form|textarea|select|button|frameset|applet|svg|math|template|noscript|title|head)\b[\s\S]*?<\/\1\s*>/gi, '');
  s = s.replace(/<\/?(script|style|iframe|object|embed|form|textarea|select|button|frameset|frame|applet|svg|math|template|noscript|input|meta|link|base|html|body|head|title)\b[^>]*>/gi, '');
  s = s.replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  s = s.replace(/\s(href|src|action|formaction|xlink:href)\s*=\s*("|')\s*(javascript|vbscript|data(?!:image\/(?:png|jpe?g|gif);base64,))[\s\S]*?\2/gi, ' $1="#"');
  s = s.replace(/\s(href|src)\s*=\s*(javascript|vbscript|data):[^\s>]*/gi, ' $1="#"');
  s = s.replace(/\sstyle\s*=\s*("[^"]*(expression\(|javascript:|behavior:|-moz-binding)[^"]*"|'[^']*(expression\(|javascript:|behavior:|-moz-binding)[^']*')/gi, '');
  return s.trim();
}
/** The plain-text part of a message (for mail apps that do not show HTML). */
function mailText_(html) {
  const ent = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ', apos: "'" };
  let s = String(html || '').replace(/\r/g, '');
  s = s.replace(/<a\b[^>]*href\s*=\s*"([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (m, u, t) => { const tt = t.replace(/<[^>]+>/g, '').trim(); return /^mailto:/i.test(u) || !u || u === '#' || tt === u ? tt : tt + ' (' + u + ')'; });
  s = s.replace(/<br\s*\/?>/gi, '\n').replace(/<li[^>]*>/gi, '\n• ').replace(/<\/li>/gi, '').replace(/<\/(p|div|tr|h[1-6]|table|ol|ul|blockquote)>/gi, '\n').replace(/<td[^>]*>/gi, ' ').replace(/<[^>]+>/g, '');
  s = s.replace(/&(amp|lt|gt|quot|#39|nbsp|apos);/g, (m, k) => ent[k]).replace(/&#(\d+);/g, (m, n) => String.fromCharCode(Number(n)));
  return s.split('\n').map(x => x.replace(/[ \t]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
/** Addresses typed in a To / CC / BCC box: the valid ones, and what could not be read as an address. */
function mailAddrList_(v) {
  const parts = String(Array.isArray(v) ? v.join(',') : v === undefined || v === null ? '' : v).split(/[,;\s]+/).map(x => x.trim().replace(/^<|>$/g, '')).filter(Boolean);
  return { ok: uniq_(parts.filter(isEmail_).map(x => x.toLowerCase())), bad: parts.filter(x => !isEmail_(x)) };
}
/**
 * HR's changes from the e-mail window applied to a generated e-mail. Checked before anything is sent.
 * gen: { to, cc, bcc, subject, html, plain, attachments: [{ ref, name, label, blob: () => Blob }] }
 * c (from the window; absent → the e-mail as generated): { to, cc, bcc, subject, html, keep: [refs], uploads: [{ name, mime, b64 }] }
 * rules: { singleTo, tokens: [{ token, label }] (must stay in the message), minAttach: n, attachLabel }
 * → { to, cc, bcc, subject, html, plain, attachments: [Blob], kept: [refs], changes: [text], edited }
 */
function mailCompose_(gen, c, rules) {
  rules = rules || {};
  const gAtt = gen.attachments || [], gTo = [].concat(gen.to || []).map(x => String(x).toLowerCase()), gCc = [].concat(gen.cc || []), gBcc = [].concat(gen.bcc || []);
  if (!c) return { to: gTo, cc: gCc, bcc: gBcc, subject: gen.subject, html: gen.html, plain: gen.plain || mailText_(gen.html), attachments: gAtt.map(a => a.blob()), kept: gAtt.map(a => a.ref), changes: [], edited: false };
  const T = mailAddrList_(c.to), C = mailAddrList_(c.cc), B = mailAddrList_(c.bcc);
  const bad = T.bad.concat(C.bad, B.bad); if (bad.length) throw new Error('Not an e-mail address: ' + bad.slice(0, 5).join(', ') + ' – correct it or remove it.');
  if (!T.ok.length) throw new Error('Give at least one To address.');
  if (rules.singleTo && T.ok.length > 1) throw new Error(rules.singleToNote || 'This e-mail goes to one address only.');
  const to = T.ok, cc = C.ok.filter(x => to.indexOf(x) < 0), bcc = B.ok.filter(x => to.indexOf(x) < 0 && cc.indexOf(x) < 0);
  if (to.length + cc.length + bcc.length > MAIL_RCPT_MAX_) throw new Error('Too many recipients (' + (to.length + cc.length + bcc.length) + ') – at most ' + MAIL_RCPT_MAX_ + ' in one e-mail.');
  const typo = to.concat(cc).map(x => [x, kitEmailProblem_(x)]).find(x => x[1]); if (typo) throw new Error(typo[0] + ': ' + typo[1] + '.');
  const subject = str_(c.subject, 400).replace(/[\r\n]+/g, ' ');
  if (!subject) throw new Error('Write a subject.'); if (subject.length > 250) throw new Error('The subject is too long (at most 250 characters).');
  const html = mailClean_(c.html === undefined ? gen.html : String(c.html).slice(0, 500000)), plain = mailText_(html);
  if (!plain.replace(/\s/g, '') && !/<img\b/i.test(html)) throw new Error('The message is empty.');
  (rules.tokens || []).forEach(t => { if (html.indexOf(t.token) < 0) throw new Error('The e-mail must keep ' + t.label + '. Put it back, or click "Reset to the original".'); });
  // attachments: the generated ones HR kept ticked, then the files HR added
  const keep = Array.isArray(c.keep) ? c.keep.map(String) : gAtt.map(a => a.ref), kept = gAtt.filter(a => keep.indexOf(String(a.ref)) >= 0);
  const upIn = Array.isArray(c.uploads) ? c.uploads : [];
  if (upIn.length > 10) throw new Error('At most 10 added files in one e-mail (' + upIn.length + ' added) – remove some.');
  const ups = upIn.map(u => {
    const name = str_(u.name, 150).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_') || 'attachment';
    if (MAIL_UP_BLOCK_.test(name)) throw new Error(name + ': this kind of file cannot be attached (programs and scripts are blocked).');
    if (!/^[A-Za-z0-9+/=\s]+$/.test(String(u.b64 || '').slice(0, 400))) throw new Error(name + ': the file could not be read – add it again.');
    const bytes = Utilities.base64Decode(String(u.b64 || '').replace(/\s/g, ''));
    if (!bytes.length) throw new Error(name + ' is empty.'); if (bytes.length > MAIL_UP_MAX_) throw new Error(name + ' is larger than 10 MB.');
    return Utilities.newBlob(bytes, str_(u.mime, 120) || 'application/octet-stream', name);
  });
  const total = ups.reduce((n, b) => n + b.getBytes().length, 0); if (total > MAIL_UP_TOTAL_) throw new Error('Added files come to ' + Math.round(total / 1048576) + ' MB – at most 15 MB in all.');
  if (rules.minAttach && kept.length < rules.minAttach) throw new Error(rules.attachLabel || 'Tick at least one attachment.');
  const changes = [];
  const same = (a, b) => a.slice().sort().join(',') === b.slice().sort().join(',');
  if (!same(to, gTo)) changes.push('To: ' + gTo.join(', ') + ' → ' + to.join(', '));
  if (!same(cc, gCc.map(x => String(x).toLowerCase()))) changes.push('CC changed (' + cc.length + ')');
  if (!same(bcc, gBcc.map(x => String(x).toLowerCase()))) changes.push('BCC ' + (gBcc.length ? 'changed' : 'added') + ' (' + bcc.length + ')');
  if (subject !== String(gen.subject || '')) changes.push('subject changed');
  if (mailText_(html).replace(/\s+/g, ' ') !== mailText_(gen.html).replace(/\s+/g, ' ')) changes.push('message edited');
  const dropped = gAtt.filter(a => kept.indexOf(a) < 0); if (dropped.length) changes.push('not attached: ' + dropped.map(a => a.name).join(', '));
  if (ups.length) changes.push('added: ' + ups.map(b => b.getName() + ' (' + Math.max(1, Math.round(b.getBytes().length / 1024)) + ' KB)').join(', '));
  if (kept.length + ups.length > MAIL_ATT_MAX_) throw new Error('Too many attachments (' + (kept.length + ups.length) + ') – at most ' + MAIL_ATT_MAX_ + ' in one e-mail. Untick or remove something.');
  const blobs = kept.map(a => a.blob()).concat(ups), all = blobs.reduce((n, b) => n + b.getBytes().length, 0);
  if (all > 20 * 1024 * 1024) throw new Error('Attachments come to ' + (all / 1048576).toFixed(1) + ' MB – at most 20 MB in one e-mail. Untick or remove something.');
  return { to: to, cc: cc, bcc: bcc, subject: subject, html: html, plain: plain, attachments: blobs, kept: kept.map(a => a.ref), changes: changes, edited: changes.length > 0 };
}

/**
 * Check the links and pictures of a message from the server (Check / Check all in the e-mail window). items: [{ url }] – at most 15.
 * Web links are fetched; Google Drive files are checked by their sharing; the joining-pack link is checked through CRUX Policy
 * (the pack exists and is live, the signing site answers) – the employee's own link is never opened.
 */
function mailCheckLinks_(ctx, a) {
  if (!govCan_(ctx) && !isStaff_(ctx)) throw new Error('You do not have permission for this action.');
  a = a || {};
  const items = (Array.isArray(a.urls) ? a.urls : []).slice(0, 15).map(u => str_(u && u.url !== undefined ? u.url : u, 2000)).filter(Boolean);
  return { checked_at: now_(), results: items.map(url => { try { return Object.assign({}, mailCheckOne_(ctx, url, a), { url: url }); } catch (e) { return { url: url, ok: false, note: 'Could not be checked – ' + String(e.message || e).slice(0, 150) }; } }) };
}
function mailCheckOne_(ctx, url, a) {
  if (url === MAIL_PACK_TOKEN_ || (a.pack_url && url === a.pack_url)) return a.onb_id ? cruxLinkCheck_(ctx, a.onb_id) : { ok: null, note: 'Filled in when the e-mail goes' };
  if (/^mailto:/i.test(url)) { const e = decodeURIComponent(url.slice(7).split('?')[0]); return isEmail_(e) ? { ok: true, note: 'E-mail address – opens a new e-mail to ' + e } : { ok: false, note: 'Not a valid e-mail address' }; }
  if (/^tel:/i.test(url)) return { ok: true, note: 'Phone number' };
  if (/^(cid:|data:image\/)/i.test(url)) return { ok: true, note: 'Picture inside the e-mail' };
  if (url === '#' || !url) return { ok: false, note: 'Empty link – it goes nowhere' };
  if (!/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(url)) return { ok: false, note: 'Not a web address (it must start with https://)' };
  const drive = url.match(/^https:\/\/(?:drive|docs)\.google\.com\/.*?(?:\/d\/|[?&]id=)([A-Za-z0-9_-]{20,})/);
  if (drive) {
    let f; try { f = DriveApp.getFileById(drive[1]); } catch (e) { return { ok: false, note: 'This Google Drive file cannot be found, or the app has no access to check it' }; }
    if (f.isTrashed && f.isTrashed()) return { ok: false, note: 'The Drive file is in the bin' };
    let acc = ''; try { acc = String(f.getSharingAccess()); } catch (e) { acc = ''; }
    return /ANYONE/.test(acc) ? { ok: true, note: 'Google Drive – anyone with the link can open it' } : /DOMAIN/.test(acc) ? { ok: true, note: 'Google Drive – opens for people signed in with a company account only', warn: true }
      : { ok: false, note: 'Google Drive – private: only people it is shared with can open it. Share it, or attach the file instead.' };
  }
  let u = url, code = 0;
  for (let hop = 0; hop < 5; hop++) {
    const res = UrlFetchApp.fetch(u, { method: 'get', muteHttpExceptions: true, followRedirects: false, validateHttpsCertificates: true, headers: { 'User-Agent': 'Crux-HR-link-check/1.0' } });
    code = res.getResponseCode();
    if (code >= 300 && code < 400) { const hd = res.getHeaders ? res.getHeaders() : {}, loc = hd.Location || hd.location || '';
      if (!loc) break; if (/accounts\.google\.com\/(ServiceLogin|v3\/signin|signin)/.test(loc)) return { ok: false, code: code, note: 'Asks for a Google sign-in – the recipient may not be able to open it' };
      u = /^https?:/i.test(loc) ? loc : u.replace(/^(https?:\/\/[^/]+).*$/, '$1') + (loc.charAt(0) === '/' ? '' : '/') + loc; continue; }
    break;
  }
  return code >= 200 && code < 300 ? { ok: true, code: code, note: 'Works (' + code + ')' + (u !== url ? ' – goes on to ' + u.replace(/^https?:\/\//, '').slice(0, 60) : '') }
    : code === 401 || code === 403 ? { ok: false, code: code, note: 'Needs a sign-in or permission (' + code + ') – the recipient may not be able to open it' }
    : code === 404 || code === 410 ? { ok: false, code: code, note: 'Not found (' + code + ') – the link is broken' }
    : { ok: false, code: code, note: code ? 'Did not work (' + code + ')' : 'No answer' };
}
