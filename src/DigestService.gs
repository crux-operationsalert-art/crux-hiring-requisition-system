/**
 * Reminder digest (v5.8): ONE e-mail per person with everything pending with them, instead of one e-mail per requisition.
 * The hourly TAT scan keeps the stage log up to date (due soon / breached / escalations) and, once a working day,
 * sends the digest. HR's "Remind everyone" button sends the same digest immediately.
 */
/** What the button in the digest says, per stage. */
var DIGEST_ACTION_ = { PENDING_DEPT_HEAD: 'Approve or return', PENDING_FINANCE: 'Approve or return', RETURNED: 'Edit and resubmit', DRAFT: 'Complete and submit',
  APPROVED: 'Start hiring', SOURCING: 'Add candidates', SCREENING: 'Shortlist candidates', INTERVIEWS: 'Update interviews', OFFER_RELEASED: 'Confirm joining' };
function digestItems_() {
  const now = new Date(), pct = num_(setting_('TAT_DUE_SOON_PCT', 25)) / 100, per = {};
  const add = (email, item) => { email = String(email || '').toLowerCase().trim(); if (!email || !isEmail_(email)) return; (per[email] = per[email] || []).push(item); };
  readAll_('Stage_Log').filter(s => !s.exited_at).forEach(s => {
    const r = findById_('Requests', s.req_id); if (!r || r.status !== s.stage || r.status === ST.DRAFT || TERMINAL.indexOf(r.status) >= 0) return;
    if (r.status === ST.PENDING_BA_UNDERTAKING) return;   // the BA gets a fresh signing link instead (remindAll_)
    const owner = stageOwner_(r, s.stage); if (!owner.emails.length) return;
    const due = s.due_at ? new Date(s.due_at) : null, tat = num_(s.tat_hours), left = due ? (due - now) / 36e5 : null;
    const kind = left !== null && left <= 0 ? 'OVERDUE' : left !== null && left <= tat * pct ? 'DUE_SOON' : 'PENDING';
    const item = { kind: kind, req_id: r.req_id, what: (ST_LABEL[s.stage] || s.stage) + ' – ' + (r.designation || '') + (r.location ? ', ' + r.location : ''),
      when: kind === 'OVERDUE' ? 'overdue ' + Math.max(1, Math.round(-left / 24)) + ' day(s) (due ' + d_(s.due_at) + ')' : due ? 'due ' + d_(s.due_at) : 'waiting since ' + d_(r.status_since || r.updated_at),
      link: appUrl_() + '?page=req&id=' + encodeURIComponent(r.req_id), role: owner.role, action: DIGEST_ACTION_[s.stage] || 'Open' };
    owner.emails.forEach(e => add(e, item));
    if (kind === 'OVERDUE') recipients_('ESCALATION', r, { escalate: tatHours_(s.stage, r.priority).escalate }).filter(e => owner.emails.indexOf(e) < 0)
      .forEach(e => add(e, Object.assign({}, item, { kind: 'ESCALATED', role: owner.role + ' (' + owner.emails.join(', ') + ')' })));
  });
  try { candDigestItems_().forEach(x => add(x.email, x.item)); } catch (e) { console.error('candidate digest items', e); }
  return per;
}
/** One e-mail per person. dryRun: only report. */
function digestSend_(ctx, dryRun) { return digestSendFrom_(ctx, digestItems_(), dryRun); }
function digestSendFrom_(ctx, per, dryRun) {
  const out = [], order = { OVERDUE: 0, ESCALATED: 1, DUE_SOON: 2, SHARED: 3, FEEDBACK: 4, INTERVIEW: 5, PENDING: 6 };
  const head = { OVERDUE: 'Overdue – please act today', ESCALATED: 'Overdue with someone you supervise', DUE_SOON: 'Due soon', SHARED: 'Candidates shared by requesters – no sourcing needed', FEEDBACK: 'Interview feedback to record', INTERVIEW: 'Interviews coming up', PENDING: 'Also waiting with you' };
  const c = emailCfg_('TAT_BREACH'), on = settingBool_('EMAIL_ENABLED') && settingBool_('HR_EMAIL_CONFIRMED');
  Object.keys(per).sort().forEach(email => {
    const items = per[email].sort((a, b) => order[a.kind] - order[b.kind]); if (!items.some(x => x.kind !== 'PENDING')) return; // nothing urgent → no e-mail
    const n = items.length, over = items.filter(x => x.kind === 'OVERDUE' || x.kind === 'ESCALATED').length;
    const subject = 'Your pending items – ' + n + ' item' + (n > 1 ? 's' : '') + (over ? ' (' + over + ' overdue)' : '') + ' – ' + Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd MMM yyyy');
    const groups = Object.keys(head).filter(k => items.some(x => x.kind === k));
    const plain = 'Hello,\n\nHere is everything pending with you today, in one e-mail.\n\n' + groups.map(k => head[k] + ':\n' + items.filter(x => x.kind === k).map((x, i) => (i + 1) + '. ' + (x.req_id ? x.req_id + ' – ' : '') + x.what + ' – ' + x.when + '\n   ' + (x.action || 'Open') + ': ' + x.link).join('\n')).join('\n\n') + '\n\n' + signaturePlain_(signer_());
    const html = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#0f1f3d;max-width:680px"><p>Hello,</p><p>Here is everything pending with you today, in one e-mail.</p>' +
      groups.map(k => '<p style="margin:16px 0 6px;font-weight:bold;color:' + (k === 'OVERDUE' || k === 'ESCALATED' ? '#b3261e' : '#05247a') + '">' + esc_(head[k]) + '</p><table style="border-collapse:collapse;width:100%">' +
        items.filter(x => x.kind === k).map(x => '<tr><td style="padding:7px 10px;border:1px solid #dfe6f1;width:22%;background:#f6f8fb">' + esc_(x.req_id || '') + '</td><td style="padding:7px 10px;border:1px solid #dfe6f1">' + esc_(x.what) +
          '<div style="color:#5b6b85;font-size:12px">' + esc_(x.when) + (x.kind === 'ESCALATED' ? ' · with ' + esc_(x.role) : '') + '</div></td><td style="padding:7px 10px;border:1px solid #dfe6f1;width:150px;text-align:center">' +
          '<a href="' + esc_(x.link) + '" style="display:inline-block;background:' + (k === 'OVERDUE' ? '#b3261e' : '#05247a') + ';color:#ffffff;text-decoration:none;font-weight:bold;font-size:13px;padding:8px 12px;border-radius:6px">' + esc_((k === 'ESCALATED' ? 'Follow up' : x.action || 'Open')) + ' &rarr;</a></td></tr>').join('') + '</table>').join('') +
      signatureHtml_(signer_()) + '</div>';
    out.push({ to: email, items: n, overdue: over });
    if (dryRun) return;
    const payload = { to: [email], cc: [], subject: subject, html: html, plain: plain };
    if (!c.enabled) logEmail_('DIGEST', '', [email], [], subject, 'DISABLED_TYPE', 'Notification type disabled', payload);
    else if (!on) logEmail_('DIGEST', '', [email], [], subject, 'HELD', 'Outbound email off', payload);
    else { logEmail_('DIGEST', '', [email], [], subject, 'QUEUED', '', payload); enqueue_('MAIL', ''); }
  });
  if (!dryRun) audit_(ctx, 'DIGEST_SENT', 'Email', '', '', 'people', '', String(out.length), out.map(x => x.to + ' (' + x.items + ')').join(', ').slice(0, 900));
  return out;
}
/** Hourly: once per working day (first run in shift hours), send the digest. */
function digestDaily_() {
  if (!inWorkHours_(Date.now())) return { skipped: 'outside working hours' };
  const day = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
  if (props_().getProperty('DIGEST_DAY') === day) return { skipped: 'already sent today' };
  props_().setProperty('DIGEST_DAY', day);
  return { sent: digestSend_(null, false).length };
}
