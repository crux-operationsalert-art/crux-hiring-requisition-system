/**
 * LifecycleService.gs — the one place a requisition changes status.
 * transition_() validates against ALLOWED, then in the same locked write:
 *   • closes the current stage in Stage_Log (hours taken, TAT breached?) and opens the next with owner + due time
 *   • sets pending_with / stage_due_at / fill_target_at on the requisition
 *   • cascades linked lifecycles: BA undertaking (superseded), BA receivable (due / cancelled)
 *   • posts a SYSTEM entry to the requisition's conversation thread and the audit log
 * Callers send the step's email after releasing the lock.
 */

// ---------- TAT ----------
function tatHours_(stage, priority) {
  const rows = lookups_('TAT').filter(t => t.value === stage);
  const row = rows.find(t => String(t.parent).toLowerCase() === String(priority || '').toLowerCase()) || rows.find(t => !t.parent || t.parent === '*');
  return row ? { hours: num_(row.label), escalate: String(row.extra || '') } : { hours: 0, escalate: '' };
}
/** Working-time clock: TAT hours count only inside shift hours (default 10:00–19:00 IST, Monday–Saturday). */
function workCfg_() {
  const days = String(setting_('WORK_DAYS', '1,2,3,4,5,6')).split(',').map(Number).filter(n => n >= 0 && n <= 7).map(n => n % 7);
  return { start: num_(setting_('WORK_START', 10)), end: num_(setting_('WORK_END', 19)), days: days.length ? days : [1, 2, 3, 4, 5, 6] };
}
function inWorkHours_(t, cfg) {
  cfg = cfg || workCfg_();
  const d = new Date(t + 19800000), h = d.getUTCHours() + d.getUTCMinutes() / 60; // IST = UTC+5:30
  return cfg.days.indexOf(d.getUTCDay()) >= 0 && h >= cfg.start && h < cfg.end;
}
function addHours_(fromIso, hours) {
  const cfg = workCfg_(), step = 900000; // 15 minutes
  let t = new Date(fromIso).getTime(), left = hours * 4, guard = 0;
  while (left > 0 && guard++ < 20000) { if (inWorkHours_(t, cfg)) left--; t += step; }
  while (!inWorkHours_(t - 1, cfg) && guard++ < 20000) t -= step; // end exactly when the last working slot ends
  return new Date(t).toISOString();
}
function hoursBetween_(a, b) { return Math.round((new Date(b || new Date()) - new Date(a)) / 36e5 * 10) / 10; }

/** Resolve the owner of a stage to a label + email list. */
function stageOwner_(r, stage) {
  const role = STAGE_OWNER[stage];
  if (role === 'DEPT_HEAD') return { role: firstApprovalRole_(r), emails: emails_(r.dept_head_email) };
  if (role === 'FINANCE') return { role: 'Finance', emails: emails_(setting_('FINANCE_EMAILS')) };
  if (role === 'BA') { const u = r.und_id ? findById_('BA_Undertakings', r.und_id) : null; return { role: 'BA signatory', emails: emails_(u ? u.ba_email : (J_(r.ba_details, {}).ba_signatory_email || '')) }; }
  if (role === 'REQUESTER') return { role: 'Requester', emails: emails_(r.requester_email) };
  if (role === 'RECRUITER') return r.recruiter_email ? { role: 'Recruiter', emails: emails_(r.recruiter_email) } : { role: 'HR (recruiter not assigned)', emails: emails_(setting_('HR_EMAIL')) };
  if (role === 'HR') return { role: 'HR', emails: emails_(setting_('HR_EMAIL')) };
  return { role: '', emails: [] };
}

function stageClose_(r, outcome) {
  const open = readAll_('Stage_Log').filter(s => s.req_id === r.req_id && !s.exited_at);
  open.forEach(s => {
    const now = now_();
    writeRow_('Stage_Log', s, { exited_at: now, hours_taken: hoursBetween_(s.entered_at, now), outcome: outcome,
      breached: s.due_at && now > s.due_at ? 'TRUE' : (bool_(s.breached) ? 'TRUE' : 'FALSE') });
  });
}
function stageOpen_(r, stage) {
  if (TERMINAL.indexOf(stage) >= 0 || stage === ST.DRAFT) return { due: '', owner: { role: '', emails: [] } };
  const t = stage === ST.ON_HOLD ? { hours: 0 } : tatHours_(stage, r.priority), owner = stageOwner_(r, stage), now = now_();
  let due = t.hours ? addHours_(now, t.hours) : '';
  if (stage === ST.OFFER_RELEASED && r.joining_date) { const jd = r.joining_date + 'T18:00:00+05:30'; if (new Date(jd) > new Date()) due = new Date(jd).toISOString(); }
  append_('Stage_Log', { stage_id: uid_('G'), req_id: r.req_id, cycle: r.cycle, stage: stage, owner: owner.role, owner_email: owner.emails.join(','),
    entered_at: now, due_at: due, tat_hours: t.hours || '', exited_at: '', hours_taken: '', breached: 'FALSE', due_soon_sent: '', breach_sent_at: '', escalations: 0, outcome: '' });
  return { due: due, owner: owner };
}

// ---------- transition ----------
function allowedNext_(r) {
  const base = (ALLOWED[r.status] || []).slice();
  if (r.status === ST.ON_HOLD) { const from = J_(r.hr_checks, {}).hold_from; if (from) base.unshift(from); }
  return base;
}

/** The first approval in the words people use: "Reporting manager" when the request was routed to (or will go to) the requester's manager,
 *  otherwise "Department Head" (or the alternate / escalation approver named in the route note). */
function firstApprovalRole_(r) {
  const note = String(r.dept_head_route_note || '');
  if (/^Reporting manager/i.test(note)) return 'Reporting manager';
  if (/^Alternate|alternate approver/i.test(note)) return 'Alternate approver';
  if (/escalation approver/i.test(note)) return 'Escalation approver';
  if (note) return 'Department Head';
  if ([ST.DRAFT, ST.RETURNED].indexOf(r.status) >= 0 || !r.dept_head_email) {
    try { const na = nextApprover_(r); if (na && /^Reporting manager/i.test(na.note)) return 'Reporting manager'; } catch (e) { /* fall through */ }
  }
  return setting_('APPROVAL_ROUTE', 'DEPT_HEAD_FIRST') === 'MANAGER_FIRST' && !note && !r.dept_head_email ? 'Reporting manager' : 'Department Head';
}
/** { role, name, email, label: "Reporting manager approval – Virendra Pal" } for the request's first approval. */
function firstApproval_(r) {
  let email = '', name = '', role = firstApprovalRole_(r);
  try { const na = [ST.DRAFT, ST.RETURNED, ST.PENDING_DEPT_HEAD].indexOf(r.status) >= 0 ? nextApprover_(r) : null;
    if (na && na.email) { email = na.email; name = na.name; if (/^Reporting manager/i.test(na.note)) role = 'Reporting manager'; } } catch (e) { /* keep defaults */ }
  if (!email) email = String(r.dept_head_email || '').toLowerCase();
  if (!name && email) name = pendingNice_('x: ' + email).slice(3);
  return { role: role, name: name, email: email, label: role + ' approval' + (name ? ' – ' + name : '') };
}

/** HR may start sourcing only when every approval and requirement is in place. */
function gates_(r) {
  const hr = J_(r.hr_checks, {}), isCo = r.track === TRACKS.COMPANY, u = r.und_id ? findById_('BA_Undertakings', r.und_id) : null;
  const g = [
    { key: 'dept', label: firstApproval_(r).label, met: r.dept_head_decision === 'APPROVED' },
    isCo ? { key: 'fin', label: 'Finance budget approval', met: r.fin_decision === 'APPROVED' }
      : { key: 'und', label: 'BA undertaking accepted', met: !!u && /^ACCEPTED/.test(u.status) },
    { key: 'jd', label: 'Job description on record', met: !!(J_(r.jd_snapshot, {}).role_summary || r.jd_file_id) },
    { key: 'complete', label: 'HR: form completeness verified', met: !!hr.complete },
    { key: 'dept_verified', label: 'HR: ' + (firstApprovalRole_(r) === 'Department Head' ? 'Department Head' : firstApprovalRole_(r).toLowerCase()) + ' approval verified', met: !!hr.dept_verified },
    isCo ? { key: 'finance_verified', label: 'HR: Finance approval verified', met: !!hr.finance_verified }
      : { key: 'ba_verified', label: 'HR: BA undertaking / claim controls verified', met: !!hr.ba_verified },
    { key: 'recruiter', label: 'Recruiter assigned', met: !!r.recruiter_email }
  ];
  return g;
}

/**
 * The only function that writes requisition.status. Must be called inside withLock_.
 * opts: { note, force (skip ALLOWED – used for draft submission bookkeeping) }
 */
function transition_(ctx, r, to, patch, note, opts) {
  opts = opts || {};
  const from = r.status;
  if (from === to) return writeRow_('Requests', r, Object.assign({ updated_at: now_() }, patch || {}));
  if (!opts.force && allowedNext_(r).indexOf(to) < 0)
    throw new Error('Status cannot move from "' + (ST_LABEL[from] || from) + '" to "' + (ST_LABEL[to] || to) + '".');
  if (from === ST.APPROVED && to === ST.SOURCING) {
    const miss = gates_(Object.assign({}, r, patch || {})).filter(x => !x.met).map(x => x.label);
    if (miss.length) throw new Error('Sourcing is locked until: ' + miss.join('; ') + '.');
  }
  const merged = Object.assign({}, r, patch || {}, { status: to });
  stageClose_(r, to);
  const open = stageOpen_(merged, to);
  const p = Object.assign({}, patch || {}, { status: to, status_since: now_(), updated_at: now_(), row_version: num_(r.row_version) + 1,
    stage_due_at: open.due, pending_with: open.owner.role ? open.owner.role + (open.owner.emails.length ? ': ' + open.owner.emails.join(', ') : '') : '' });
  if (to === ST.APPROVED && !r.fill_target_at) {
    const d = lookups_('TAT_FILL').find(t => t.value === r.priority);
    if (d) p.fill_target_at = addHours_(now_(), num_(d.label) * 24);
  }
  if (TERMINAL.indexOf(to) >= 0 && !p.closed_at) p.closed_at = now_();
  if (to === ST.ON_HOLD) p.hr_checks = Object.assign(J_(r.hr_checks, {}), J_(p.hr_checks, {}), { hold_from: from });
  // linked lifecycles
  if ([ST.CANCELLED, ST.REJECTED, ST.RETURNED].indexOf(to) >= 0 && r.und_id) {
    const u = findById_('BA_Undertakings', r.und_id);
    if (u && ['PENDING', 'DECLINED'].indexOf(u.status) >= 0) { writeRow_('BA_Undertakings', u, { status: 'SUPERSEDED' }); p.und_status = 'SUPERSEDED'; }
  }
  const out = writeRow_('Requests', findById_('Requests', r.req_id), p);
  recvOnStatus_(ctx, out, to);
  audit_(ctx, 'STATUS_CHANGE', 'Requests', r.req_id, r.req_id, 'status', from, to, note || '');
  convSystem_(ctx, out, (ST_LABEL[from] || from) + ' → ' + (ST_LABEL[to] || to) + (note ? ' — ' + note : '') +
    (p.pending_with ? '\nNow with ' + p.pending_with + (open.due ? ', due ' + d_(open.due) + ' IST' : '') : ''));
  return out;
}

// ---------- conversation ----------
function roleLabel_(ctx, r) {
  if (!ctx) return 'System';
  if (r && String(r.requester_sub) === ctx.sub) return 'Requester';
  if (r && String(r.dept_head_email).toLowerCase() === ctx.email) return 'Department Head';
  if (has_(ctx, 'HR')) return 'HR'; if (has_(ctx, 'FINANCE')) return 'Finance'; if (has_(ctx, 'ADMIN')) return 'Admin';
  return ctx.user && ctx.user.user_type === USER_TYPES.BA ? 'BA' : 'User';
}
function convAdd_(ctx, r, kind, text, visibility, ref) {
  try {
    append_('Conversation', { msg_id: uid_('C'), req_id: r.req_id, at: now_(), author_email: ctx ? ctx.email : 'system',
      author_name: ctx ? (ctx.user && ctx.user.name || ctx.email) : 'System', author_role: roleLabel_(ctx, r), kind: kind,
      visibility: visibility || 'ALL', text: String(text || '').slice(0, 5000), ref: ref || '' });
  } catch (e) { console.error('conv add failed', e); }
}
function convSystem_(ctx, r, text) { convAdd_(ctx, r, 'SYSTEM', text, 'ALL'); }

function convList_(ctx, r) {
  const internalOk = isStaff_(ctx) || (has_(ctx, 'FINANCE') && financeInvolved_(r));
  const ids = [r.req_id].concat(readAll_('Activity_Log').filter(l => l.action === 'ID_ASSIGNED' && l.new_value === r.req_id).map(l => l.old_value));
  return readAll_('Conversation').filter(m => ids.indexOf(m.req_id) >= 0 && (m.visibility !== 'INTERNAL' || internalOk))
    .map(m => ({ at: m.at, author: m.author_name, email: m.author_email, role: m.author_role, kind: m.kind, internal: m.visibility === 'INTERNAL', text: m.text }));
}

function participants_(r, internalOnly) {
  const list = [r.dept_head_email, r.recruiter_email, setting_('HR_EMAIL')];
  if (!internalOnly) list.push(r.requester_email);
  if (financeInvolved_(r)) list.push(setting_('FINANCE_EMAILS')); // Finance only once the request concerns Finance
  return emails_(list.join(','));
}

function convPost_(ctx, id, text, internal) {
  text = str_(text, 4000);
  if (!text) throw new Error('Type a message.');
  if (internal && !(isStaff_(ctx) || has_(ctx, 'FINANCE'))) throw new Error('Only HR/Finance can post internal notes.');
  const r = getReq_(ctx, id);
  if (r.status === ST.DRAFT) throw new Error('Submit the requisition before starting a conversation.');
  convAdd_(ctx, r, 'COMMENT', text, internal ? 'INTERNAL' : 'ALL');
  audit_(ctx, 'COMMENT', 'Conversation', id, id, '', '', '', (internal ? '[internal] ' : '') + text.slice(0, 200));
  const to = participants_(r, internal).filter(e => e !== ctx.email).join(',');
  notify_('COMMENT', r, { to: to, internal: internal, excludeEmail: ctx.email, author: ctx.user.name + ' (' + roleLabel_(ctx, r) + ')', comments: (internal ? '[Internal note] ' : '') + text });
  return convList_(ctx, r);
}

// ---------- TAT scan (hourly trigger) ----------
function tatScan_() {
  if (!inWorkHours_(Date.now())) return { skipped: 'outside working hours' }; // reminders go out only during shift hours
  const pct = num_(setting_('TAT_DUE_SOON_PCT', 25)) / 100, repeatH = Math.max(1, num_(setting_('REMINDER_DAYS', 1))) * 24;
  const out = { dueSoon: 0, breached: 0, escalated: 0 };
  readAll_('Stage_Log').filter(s => !s.exited_at && s.due_at).forEach(s => {
    const r = findById_('Requests', s.req_id); if (!r || r.status !== s.stage) return;
    const now = new Date(), due = new Date(s.due_at), tat = num_(s.tat_hours), left = (due - now) / 36e5;
    const owner = stageOwner_(r, s.stage), esc = tatHours_(s.stage, r.priority).escalate;
    const base = { stage: ST_LABEL[s.stage], due: d_(s.due_at), tat: tat, owner: owner.role + ' ' + owner.emails.join(', '), to: owner.emails.join(','), escalate: esc };
    // No e-mail per requisition any more: the stage log is updated here and each person gets ONE digest a day (digestDaily_).
    if (left > 0 && left <= tat * pct && !s.due_soon_sent) {
      withLock_(() => writeRow_('Stage_Log', findById_('Stage_Log', s.stage_id), { due_soon_sent: now_() })); out.dueSoon++;
    } else if (left <= 0 && (!s.breach_sent_at || hoursBetween_(s.breach_sent_at) >= repeatH)) {
      const first = !s.breach_sent_at;
      withLock_(() => writeRow_('Stage_Log', findById_('Stage_Log', s.stage_id), { breached: 'TRUE', breach_sent_at: now_(), escalations: num_(s.escalations) + 1 }));
      convSystem_(null, r, (first ? 'TAT breached' : 'TAT escalation #' + (num_(s.escalations) + 1)) + ' at stage ' + ST_LABEL[s.stage] + ' (owner ' + owner.role + ', overdue ' + Math.round(-left) + ' h).');
      first ? out.breached++ : out.escalated++;
    }
  });
  return out;
}

function stagesView_(r) {
  return readAll_('Stage_Log').filter(s => s.req_id === r.req_id).map(s => {
    const end = s.exited_at || now_(), taken = hoursBetween_(s.entered_at, end);
    return { stage: s.stage, label: ST_LABEL[s.stage] || s.stage, cycle: s.cycle, owner: s.owner, owner_email: s.owner_email, entered_at: s.entered_at, due_at: s.due_at,
      tat_hours: s.tat_hours, exited_at: s.exited_at, hours_taken: taken, open: !s.exited_at,
      breached: bool_(s.breached) || (!!s.due_at && end > s.due_at), outcome: s.outcome, escalations: s.escalations };
  });
}
function tatState_(r) {
  if (!r.stage_due_at || TERMINAL.indexOf(r.status) >= 0 || r.status === ST.DRAFT || r.status === ST.ON_HOLD) return '';
  const left = (new Date(r.stage_due_at) - new Date()) / 36e5;
  if (left < 0) return 'OVERDUE';
  const t = tatHours_(r.status, r.priority).hours;
  return t && left <= t * num_(setting_('TAT_DUE_SOON_PCT', 25)) / 100 ? 'DUE_SOON' : 'ON_TIME';
}
