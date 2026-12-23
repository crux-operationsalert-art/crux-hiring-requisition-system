/**
 * NudgeService.gs — reminders and "ask for details / update" from a requisition.
 * The options depend on who is looking and where the requisition is:
 *   • Requester / Department Head / HR → remind the person the action is pending with (approver, Finance, BA, recruiter)
 *   • HR / approvers / Finance / recruiter → ask the requester for details
 *   • Requester / approvers / Finance → ask HR for an update or a question
 * Every nudge is emailed (approval reminders carry the reply buttons), added to the conversation and audited.
 * Replies to these emails come back into the requisition through MailInService.
 */
const NUDGE_GAP_HOURS_ = 2;

/** What the action pending with the stage owner is, in plain words. */
function pendingText_(r) {
  switch (r.status) {
    case ST.PENDING_DEPT_HEAD: return 'Your approval' + (firstApprovalRole_(r) === 'Reporting manager' ? ' as reporting manager' : '') + ' is pending.';
    case ST.PENDING_FINANCE: return 'Finance budget approval is pending with you.';
    case ST.PENDING_BA_UNDERTAKING: return 'Your acceptance of the BA undertaking is pending.';
    case ST.RETURNED: return 'This requisition was sent back to you – please update and resubmit it, or cancel it if it is no longer needed.';
    case ST.ON_HOLD: return 'This requisition is on hold – please decide whether to resume or close it.';
    default: return STAGE_OWNER[r.status] === 'RECRUITER' ? 'Recruitment is in progress (' + (ST_LABEL[r.status] || r.status) + ') – please update the status, candidates and dates in the app.' : 'An action is pending with you.';
  }
}

function nudgeName_(email) {
  const u = readAll_('Users').find(x => String(x.email).toLowerCase() === String(email).toLowerCase());
  return u && u.name && u.name !== String(email).split('@')[0] ? u.name : email;
}

/** The buttons this person gets on this requisition. */
function nudgeOptions_(ctx, r) {
  if (!r || r.status === ST.DRAFT || TERMINAL.indexOf(r.status) >= 0) return [];
  const out = [], me = ctx.email, owner = stageOwner_(r, r.status), to = owner.emails.filter(e => e !== me);
  const isReq = isOwner_(ctx, r), staff = isStaff_(ctx), isDh = String(r.dept_head_email).toLowerCase() === me || headedDepts_(me).indexOf(String(r.department).toLowerCase()) >= 0;
  const isFin = has_(ctx, 'FINANCE') && financeInvolved_(r), isRec = String(r.recruiter_email).toLowerCase() === me;
  const names = to.map(nudgeName_).join(', ');
  if (to.length && (isReq || staff || isDh || (isFin && r.status === ST.RETURNED))) {
    const label = r.status === ST.PENDING_DEPT_HEAD ? 'Remind ' + names + ' to approve'
      : r.status === ST.PENDING_FINANCE ? 'Remind Finance (' + names + ') to approve the budget'
      : r.status === ST.PENDING_BA_UNDERTAKING ? 'Remind the BA (' + names + ') to accept the undertaking'
      : r.status === ST.RETURNED ? 'Remind ' + names + ' to update and resubmit'
      : r.status === ST.ON_HOLD ? 'Ask HR to resume or close'
      : 'Ask ' + (r.recruiter_email ? 'the recruiter (' + names + ')' : 'HR') + ' for a recruitment update';
    if (!(r.status === ST.RETURNED && isReq)) out.push({ kind: 'REMIND', label: label, to: to, toLabel: owner.role + ': ' + names, note: false });
  }
  if (!isReq && (staff || isDh || isFin || isRec) && String(r.requester_email).toLowerCase() !== me)
    out.push({ kind: 'ASK_DETAILS', label: 'Ask ' + (r.requester_name || 'the requester') + ' for details', to: emails_(r.requester_email), toLabel: 'Requester: ' + (r.requester_name || r.requester_email), note: true });
  if (!staff && (isReq || isDh || isFin))
    out.push({ kind: 'ASK_HR', label: 'Ask HR for an update / question', to: emails_(r.recruiter_email && STAGE_OWNER[r.status] === 'RECRUITER' ? r.recruiter_email + ',' + setting_('HR_EMAIL') : setting_('HR_EMAIL')), toLabel: 'HR', note: true });
  return out;
}

/** Send one nudge. kind = REMIND | ASK_DETAILS | ASK_HR; note is required for questions. */
function nudge_(ctx, id, kind, note) {
  note = str_(note, 2000);
  const r = getReq_(ctx, id), opt = nudgeOptions_(ctx, r).find(o => o.kind === kind);
  if (!opt) throw new Error('This option is not available to you at this stage.');
  if (opt.note && !note) throw new Error('Please write what you need.');
  const recent = tailRows_('Activity_Log', 600).some(l => l.action === 'NUDGE' && l.req_id === r.req_id && l.actor_email === ctx.email && l.field === kind &&
    (Date.now() - new Date(l.at).getTime()) < NUDGE_GAP_HOURS_ * 36e5);
  if (recent && kind === 'REMIND') throw new Error('You sent a reminder for this in the last ' + NUDGE_GAP_HOURS_ + ' hours. Please wait a little before sending another.');
  const who = ctx.user.name + ' (' + roleLabel_(ctx, r) + ')';
  if (kind === 'REMIND' && r.status === ST.PENDING_BA_UNDERTAKING && (isStaff_(ctx) || isOwner_(ctx, r))) {
    undResend_(ctx, r.req_id); // a fresh, valid link is the useful reminder for a BA
  } else {
    const days = Math.max(0, Math.floor((Date.now() - new Date(r.status_since || r.updated_at).getTime()) / 864e5));
    const action = kind === 'REMIND' ? who + ' sent you a reminder.\n' + pendingText_(r) + '\nWaiting since ' + d_(r.status_since) + ' (' + days + ' day' + (days === 1 ? '' : 's') + ').' + (note ? '\nNote: ' + note : '')
      : kind === 'ASK_DETAILS' ? who + ' needs more details on this requisition:\n' + note + '\n\nJust reply to this email – your reply is added to the requisition.'
      : who + ' has a question / wants an update:\n' + note + '\n\nReply to this email or answer in the requisition\'s conversation.';
    notify_('NUDGE', r, { to: opt.to.join(','), kind: kind, nudgeTitle: kind === 'REMIND' ? 'Reminder from ' + ctx.user.name + ': ' + (ST_LABEL[r.status] || r.status) : kind === 'ASK_DETAILS' ? 'Details needed by ' + ctx.user.name : 'Question / update request from ' + ctx.user.name,
      nudgeAction: action, comments: note, internal: kind === 'ASK_HR' });
  }
  convAdd_(ctx, r, 'NUDGE', (kind === 'REMIND' ? 'Reminder sent to ' + opt.toLabel : kind === 'ASK_DETAILS' ? 'Asked ' + opt.toLabel + ' for details' : 'Asked HR') + (note ? ':\n' + note : ''), 'ALL');
  audit_(ctx, 'NUDGE', 'Requests', r.req_id, r.req_id, kind, '', opt.to.join(','), note.slice(0, 200));
  return { sent: opt.to, label: opt.label, conv: convList_(ctx, findById_('Requests', r.req_id)) };
}

/** HR / Admin: remind everyone – ONE e-mail per person listing everything pending with them (not one per requisition). */
function remindAll_(ctx, dryRun) {
  requireRole_(ctx, ['HR', 'ADMIN']);
  const per = digestItems_(), out = [];
  Object.keys(per).forEach(e => per[e].forEach(x => { if (!out.some(o => o.req_id === x.req_id && o.to === e)) out.push({ req_id: x.req_id, designation: x.what, status: x.kind, to: e, role: x.role }); }));
  readAll_('Requests').filter(r => r.status === ST.PENDING_BA_UNDERTAKING).forEach(r => out.push({ req_id: r.req_id, designation: r.designation, status: 'BA undertaking – fresh signing link', to: 'BA', role: 'BA' }));
  if (!dryRun) {
    // the button reminds everyone with anything pending, urgent or not
    Object.keys(per).forEach(e => per[e].forEach(x => { if (x.kind === 'PENDING') x.kind = 'DUE_SOON'; }));
    readAll_('Requests').filter(r => r.status === ST.PENDING_BA_UNDERTAKING).forEach(r => { try { undResend_(ctx, r.req_id); } catch (e) { console.warn(e.message); } });
    const sent = digestSendFrom_(ctx, per);
    readAll_('Requests').filter(r => out.some(o => o.req_id === r.req_id)).forEach(r => convAdd_(ctx, r, 'NUDGE', 'Reminder digest sent by HR to ' + uniq_(out.filter(o => o.req_id === r.req_id).map(o => nudgeName_(o.to))).join(', '), 'ALL'));
    audit_(ctx, 'REMIND_ALL', 'Requests', '', '', 'people', '', String(sent.length), sent.map(x => x.to).join(', ').slice(0, 900));
    return { count: out.length, people: sent.length, items: out, dryRun: false };
  }
  return { count: out.length, people: Object.keys(per).length, items: out, dryRun: true };
}
