/**
 * ApprovalService.gs — Department Head and Finance decisions, HR return-for-clarification.
 * Rule: Finance is an approval gate ONLY for TRACKS.COMPANY. BA tracks go Dept Head → BA undertaking.
 */
const DECISIONS_ = { APPROVE: 'APPROVED', REJECT: 'REJECTED', RETURN: 'RETURNED' };

function recordApproval_(ctx, r, stage, decision, comments, data) {
  append_('Approvals', { appr_id: uid_('A'), req_id: r.req_id, cycle: r.cycle, stage: stage, decision: decision,
    approver_email: ctx.email, approver_sub: ctx.sub, approver_name: ctx.user.name, comments: comments, data: data || {}, at: now_() });
  audit_(ctx, 'APPROVAL', 'Approvals', r.req_id, r.req_id, stage, '', decision, comments);
  convAdd_(ctx, r, 'DECISION', ({ DEPT_HEAD: 'Department Head', FINANCE: 'Finance', HR_REVIEW: 'HR review', BA_UNDERTAKING: 'BA undertaking' }[stage] || stage) +
    ': ' + decision + (comments ? '\n' + comments : ''), 'ALL');
}

function setStatus_(ctx, r, to, patch, note) { return transition_(ctx, r, to, patch, note); }

function deptDecide_(ctx, id, decision, comments) {
  comments = str_(comments, 2000);
  const d = DECISIONS_[decision];
  if (!d) throw new Error('Invalid decision.');
  if (d !== 'APPROVED' && !comments) throw new Error('Comments are required when rejecting or returning.');
  let und = null;
  const r = withLock_(() => {
    const r0 = findById_('Requests', id);
    if (!r0) throw new Error('Requisition not found.');
    if (r0.status !== ST.PENDING_DEPT_HEAD) throw new Error('This requisition is not awaiting Department Head approval.');
    if (String(r0.dept_head_email).toLowerCase() !== ctx.email) throw new Error('You are not the routed approver for this requisition.');
    if (String(r0.requester_sub) === ctx.sub || String(r0.requester_email).toLowerCase() === ctx.email) throw new Error('Self-approval is not allowed.');
    recordApproval_(ctx, r0, 'DEPT_HEAD', d, comments);
    const patch = { dept_head_decision: d, dept_head_by: ctx.user.name + ' <' + ctx.email + '>', dept_head_at: now_() };
    if (d === 'REJECTED') return setStatus_(ctx, r0, ST.REJECTED, Object.assign(patch, { closed_at: now_(), closure_outcome: 'Rejected by Department Head' }));
    if (d === 'RETURNED') return setStatus_(ctx, r0, ST.RETURNED, patch, 'Returned by Department Head');
    if (r0.track === TRACKS.COMPANY) return setStatus_(ctx, r0, ST.PENDING_FINANCE, patch);
    // BA tracks: no Finance gate – generate undertaking
    const r1 = writeRow_('Requests', r0, patch);
    und = createUndertaking_(ctx, r1);
    return setStatus_(ctx, findById_('Requests', id), ST.PENDING_BA_UNDERTAKING, { und_id: und.und_id, und_status: 'PENDING' });
  });
  const r2 = refreshDocs_(r);
  const next = d === 'APPROVED' ? (r.track === TRACKS.COMPANY ? 'Sent to Finance for budget approval.' : 'BA undertaking has been sent for acceptance.') :
    d === 'RETURNED' ? 'Returned to requester for clarification.' : 'Requisition closed.';
  notify_('DH_DECISION', r2, { decision: d, comments: comments, nextStep: next });
  if (d === 'RETURNED') notify_('CLARIFICATION', r2, { comments: comments });
  if (d === 'APPROVED' && r.track === TRACKS.COMPANY) notify_('FIN_PENDING', r2, {});
  if (und) { renderUndertakingDoc_(und.und_id); notify_('BA_UND_REQUIRED', r2, { undLink: und.link, baEmail: und.ba_email }); }
  return fullView_(ctx, findById_('Requests', id));
}

function finDecide_(ctx, id, decision, data) {
  requireRole_(ctx, ['FINANCE']);
  data = data || {};
  const d = DECISIONS_[decision], comments = str_(data.comments, 2000);
  if (!d) throw new Error('Invalid decision.');
  if (d !== 'APPROVED' && !comments) throw new Error('Comments are required when rejecting or returning.');
  const r = withLock_(() => {
    const r0 = findById_('Requests', id);
    if (!r0) throw new Error('Requisition not found.');
    if (r0.track !== TRACKS.COMPANY) throw new Error('Finance approval does not apply to BA requests.');
    if (r0.status !== ST.PENDING_FINANCE) throw new Error('This requisition is not awaiting Finance approval.');
    if (String(r0.requester_sub) === ctx.sub) throw new Error('Self-approval is not allowed.');
    const patch = { fin_decision: d, fin_by: ctx.user.name + ' <' + ctx.email + '>', fin_at: now_(), fin_conditions: comments };
    if (d === 'APPROVED') {
      ['fin_ctc_min', 'fin_ctc_max', 'fin_budget_monthly', 'fin_budget_annual', 'fin_recruit_cost'].forEach(k => patch[k] = num_(data[k]));
      patch.fin_cost_centre = str_(data.fin_cost_centre, 200) || str_(r0.cost_centre, 200) || (r0.department + ' budget');
      if (!patch.fin_ctc_min) patch.fin_ctc_min = num_(r0.ctc_min);
      if (!patch.fin_ctc_max) patch.fin_ctc_max = num_(r0.ctc_max);
      if (!patch.fin_ctc_min || !patch.fin_ctc_max || patch.fin_ctc_min > patch.fin_ctc_max) throw new Error('Enter a valid approved CTC range.');
      if (!patch.fin_budget_annual) patch.fin_budget_annual = num_(r0.total_annual_cost) || patch.fin_ctc_max * Math.max(1, num_(r0.positions));
      if (!patch.fin_budget_monthly) patch.fin_budget_monthly = Math.round(patch.fin_budget_annual / 12);
    }
    recordApproval_(ctx, r0, 'FINANCE', d, comments, d === 'APPROVED' ? { ctc: [patch.fin_ctc_min, patch.fin_ctc_max], budget: patch.fin_budget_annual, cost_centre: patch.fin_cost_centre } : {});
    if (d === 'REJECTED') return setStatus_(ctx, r0, ST.REJECTED, Object.assign(patch, { closed_at: now_(), closure_outcome: 'Rejected by Finance' }));
    if (d === 'RETURNED') return setStatus_(ctx, r0, ST.RETURNED, patch, 'Returned by Finance');
    return setStatus_(ctx, r0, ST.APPROVED, Object.assign(patch, { hr_received_at: now_() }), 'All approvals complete – ready to source');
  });
  const r2 = refreshDocs_(r);
  notify_('FIN_DECISION', r2, { decision: d, comments: comments, nextStep: d === 'APPROVED' ? 'HR will now begin recruitment.' : d === 'RETURNED' ? 'Returned to requester for clarification.' : 'Requisition closed.' });
  if (d === 'APPROVED') notify_('HR_READY', r2, {});
  if (d === 'RETURNED') notify_('CLARIFICATION', r2, { comments: comments });
  return fullView_(ctx, findById_('Requests', id));
}

/** HR returns an incomplete submission at any pre-approval stage. */
function hrReturn_(ctx, id, comments) {
  requireRole_(ctx, ['HR', 'ADMIN']);
  comments = str_(comments, 2000);
  if (!comments) throw new Error('Explain what is missing.');
  const r = withLock_(() => {
    const r0 = findById_('Requests', id);
    if (!r0 || OPEN_PRE_APPROVAL.indexOf(r0.status) < 0) throw new Error('Only requisitions pending approval can be returned.');
    recordApproval_(ctx, r0, 'HR_REVIEW', 'RETURNED', comments);
    return setStatus_(ctx, findById_('Requests', id), ST.RETURNED, { hr_checks: Object.assign(J_(r0.hr_checks, {}), { complete: false, returned_on: now_() }) }, 'Returned by HR – incomplete');
  });
  notify_('CLARIFICATION', refreshDocs_(r), { comments: comments });
  return fullView_(ctx, findById_('Requests', id));
}
