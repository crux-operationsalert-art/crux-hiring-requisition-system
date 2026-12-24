/**
 * RequestService.gs — drafts, validation, submission & routing, visibility, suggestions, HR tracking.
 */
const EDITABLE_ = ['track', 'request_type', 'prev_ref', 'designation', 'positions', 'department', 'location', 'city', 'zone',
  'reporting_to', 'employment_type', 'work_arrangement', 'shift', 'target_join_date', 'priority', 'required_by', 'reason',
  'incumbent_name', 'vacancy_date', 'justification', 'manpower_plan', 'manpower_ref', 'jd_id', 'jd_version', 'jd_snapshot',
  'interview_panel', 'assessment_stages', 'sal_min', 'sal_max', 'ctc_min', 'ctc_max', 'variable_pay', 'allowances',
  'recruit_cost', 'cost_centre', 'budget_period', 'budget_confirmed', 'ba_details', 'checklist', 'special_instructions',
  'experience_years', 'education', 'pay_source'];
const NUMERIC_ = ['positions', 'sal_min', 'sal_max', 'ctc_min', 'ctc_max', 'variable_pay', 'allowances', 'recruit_cost', 'experience_years'];
const JD_FIELDS_ = ['title', 'role_summary', 'responsibilities', 'qualifications', 'min_experience', 'pref_experience',
  'essential_skills', 'preferred_skills', 'certifications', 'other_requirements'];
const BA_FIELDS_ = {
  BA_DEPLOY: ['ba_firm', 'ba_code', 'ba_location', 'deploy_start', 'deploy_end', 'ba_reporting_contact', 'attendance_approver',
    'claim_ref', 'monthly_recovery', 'components', 'components_other', 'claim_owner', 'claim_frequency', 'ba_signatory_name', 'ba_signatory_email'],
  BA_ASSIST: ['ba_firm', 'ba_code', 'ba_contact_name', 'ba_contact_designation', 'ba_signatory_email', 'ba_location', 'employer',
    'offer_by', 'payroll_by', 'support', 'support_other', 'grade_slab']
};
const REQUEST_TYPES_ = ['New position', 'Replacement', 'Additional headcount', 'Reinitiation of earlier request'];

// ---------- cost estimate (Admin-editable statutory rates; an estimate only) ----------
function statMonthly_(gross) {
  gross = num_(gross); if (!gross) return 0;
  const basic = gross * num_(setting_('STAT_BASIC_PCT', 50)) / 100;
  const pf = Math.min(basic, num_(setting_('STAT_PF_WAGE_CAP', 15000))) * num_(setting_('STAT_PF_PCT', 12)) / 100;
  const esic = gross <= num_(setting_('STAT_ESIC_LIMIT', 21000)) ? gross * num_(setting_('STAT_ESIC_PCT', 3.25)) / 100 : 0;
  const grat = basic * num_(setting_('STAT_GRATUITY_PCT', 4.81)) / 100;
  return Math.round(pf + esic + grat);
}
function calcCost_(d) {
  const sMin = num_(d.sal_min), sMax = num_(d.sal_max) || sMin, varPay = num_(d.variable_pay), allw = num_(d.allowances);
  const statMin = statMonthly_(sMin), statMax = statMonthly_(sMax);
  const ctcMin = sMin ? sMin * 12 + statMin * 12 + varPay + allw : 0, ctcMax = sMax ? sMax * 12 + statMax * 12 + varPay + allw : 0;
  const ctcUse = ctcMax || num_(d.ctc_max);
  return { employer_stat_monthly: statMax, employer_stat_annual: statMax * 12, ctc_min_suggested: ctcMin, ctc_max_suggested: ctcMax,
    total_annual_cost: Math.round(ctcUse * Math.max(1, num_(d.positions)) + num_(d.recruit_cost)) };
}

// ---------- visibility ----------
function isOwner_(ctx, r) { return String(r.requester_sub) === ctx.sub; }
/** Finance sees a requisition only once it concerns Finance: a company request at / after the budget stage, or a BA request with a claim adjustment. */
function financeInvolved_(r) {
  if (r.track === TRACKS.COMPANY) return r.status === ST.PENDING_FINANCE || !!r.fin_decision;
  return readAll_('BA_Receivables').some(x => x.req_id === r.req_id && x.status !== 'CANCELLED');
}
/** Approvers keep access to what they approved / were asked to approve – nobody else outside HR/Admin. */
function wasApprover_(ctx, r) {
  return readAll_('Approvals').some(a => a.req_id === r.req_id && String(a.approver_email).toLowerCase() === ctx.email);
}
/** Departments this person heads (Admin → Approvers: Department Head column). */
function headedDepts_(email) {
  email = String(email || '').toLowerCase();
  return lookups_('ROUTING').filter(x => String(x.label).toLowerCase() === email).map(x => String(x.value).toLowerCase());
}
/** Everyone reporting to this person, directly or further down (by the reporting manager in each profile). */
function teamEmails_(email) {
  email = String(email || '').toLowerCase();
  const users = readAll_('Users'), out = {}; let frontier = [email];
  for (let depth = 0; depth < 6 && frontier.length; depth++) {
    const next = users.filter(u => frontier.indexOf(String(u.reporting_manager_email || '').toLowerCase()) >= 0).map(u => String(u.email).toLowerCase()).filter(e => e && !out[e] && e !== email);
    next.forEach(e => out[e] = 1); frontier = next;
  }
  return Object.keys(out);
}
/**
 * Who can see a requisition (05-Dec-2026 rule): HR and tool Admin see all; a manager / Department Head sees only
 * requests of the department they head and of their own team; anyone sees their own; an approver sees what is (or was)
 * routed to them; Finance sees what reaches Finance; the BA sees its own BA request. Nobody else.
 */
function canView_(ctx, r) {
  if (isOwner_(ctx, r)) return true;
  if (r.status === ST.DRAFT) return false;
  if (isStaff_(ctx)) return true;
  if (String(r.dept_head_email).toLowerCase() === ctx.email) return true;
  if (headedDepts_(ctx.email).indexOf(String(r.department || '').toLowerCase()) >= 0) return true;
  if (teamEmails_(ctx.email).indexOf(String(r.requester_email || '').toLowerCase()) >= 0) return true;
  if (has_(ctx, 'FINANCE') && financeInvolved_(r)) return true;
  if (String(J_(r.ba_details, {}).ba_signatory_email).toLowerCase() === ctx.email) return true;
  return wasApprover_(ctx, r);
}
/** HR-internal fields are removed for everyone outside HR / Admin; budget detail only for Finance, the requester and the approver. */
const HR_INTERNAL_FIELDS_ = ['hr_remarks', 'hr_checks', 'sourcing_plan', 'hr_target_date'];
const FIN_DETAIL_FIELDS_ = ['fin_ctc_min', 'fin_ctc_max', 'fin_budget_monthly', 'fin_budget_annual', 'fin_cost_centre', 'fin_recruit_cost', 'fin_conditions'];
function getReq_(ctx, id) {
  const r = findById_('Requests', id);
  if (!r || !canView_(ctx, r)) throw new Error('Requisition not found or access denied.');
  return r;
}

/** Display name: a profile name that is only an e-mail or "first.last" reads as "First Last". */
function niceName_(n) { n = String(n || '').trim(); if (/\s/.test(n) && n.indexOf('@') < 0) return n; const b = n.split('@')[0];
  return /[._]/.test(b) || n.indexOf('@') > 0 ? b.split(/[._]+/).filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : n; }
/** "Department Head: a@x.co, b@y.co" → "Department Head: Virendra Pal, …" – names from the user list (the e-mail's name part when none is known). */
function pendingNice_(s) {
  s = String(s || ''); const m = s.match(/^([^:@]+):\s*(.+)$/); if (!m) return s;
  const users = readAll_('Users');
  const nm = e => { e = String(e).trim(); if (!isEmail_(e)) return e; const u = users.find(x => String(x.email).toLowerCase() === e.toLowerCase()), n = u ? String(u.name || '').trim() : '';
    return niceName_(n && n.toLowerCase() !== e.split('@')[0].toLowerCase() && !isEmail_(n) ? n : e); };
  return m[1] + ': ' + m[2].split(/,\s*/).map(nm).join(', ');
}
/** Status words for one request: "Waiting for reporting manager" instead of the generic Department Head label when that is the route. */
function statusLabel_(r) {
  if (r.status === ST.PENDING_DEPT_HEAD) { const role = firstApprovalRole_(r); return 'Waiting for ' + (role === 'Department Head' ? 'Department Head' : role.toLowerCase()); }
  return ST_LABEL[r.status] || r.status;
}
function summary_(r) {
  return { req_id: r.req_id, status: r.status, status_label: statusLabel_(r), track: r.track, designation: r.designation,
    positions: r.positions, department: r.department, location: r.location, zone: r.zone, requester_name: niceName_(r.requester_name || r.requester_email),
    requester_email: r.requester_email, submitted_at: r.submitted_at, created_at: r.created_at, updated_at: r.updated_at,
    status_since: r.status_since, dept_head_email: r.dept_head_email, recruiter_email: r.recruiter_email, priority: r.priority,
    und_status: r.und_status, request_type: r.request_type, prev_ref: r.prev_ref, archived: r.archived,
    days_in_status: r.status_since ? daysBetween_(r.status_since) : '', pending_with: r.pending_with, pending_with_name: pendingNice_(r.pending_with), stage_due_at: r.stage_due_at, tat_state: tatState_(r) };
}

function fullView_(ctx, r) {
  const v = {};
  SCHEMA.Requests.forEach(k => v[k] = r[k]);
  ['jd_snapshot', 'ba_details', 'hr_checks', 'interview_log', 'attachments', 'checklist'].forEach(k => v[k] = J_(r[k], k === 'interview_log' || k === 'attachments' ? [] : {}));
  v.status_label = statusLabel_(r); v.track_label = TRACK_LABEL[r.track]; v.first_approval = firstApproval_(r);
  if (!isStaff_(ctx)) HR_INTERNAL_FIELDS_.forEach(k => { if (k in v) v[k] = k === 'hr_checks' ? {} : ''; });
  if (!isStaff_(ctx) && !isOwner_(ctx, r) && String(r.dept_head_email).toLowerCase() !== ctx.email) v.interview_log = [];
  if (!isStaff_(ctx) && !has_(ctx, 'FINANCE') && !isOwner_(ctx, r) && String(r.dept_head_email).toLowerCase() !== ctx.email) FIN_DETAIL_FIELDS_.forEach(k => { if (k in v) v[k] = ''; });
  if (isStaff_(ctx)) { const ap = r.status === ST.PENDING_DEPT_HEAD ? String(r.dept_head_email).toLowerCase() : '';
    const au = ap ? readAll_('Users').find(u => String(u.email).toLowerCase() === ap) : null;
    v.approver_not_active = !!ap && (!au || !au.user_id) ? ap : ''; }
  const seeFin = isStaff_(ctx) || has_(ctx, 'FINANCE') || isOwner_(ctx, r) || String(r.dept_head_email).toLowerCase() === ctx.email;
  try { v.nudges = nudgeOptions_(ctx, r).map(o => ({ kind: o.kind, label: o.label, toLabel: o.toLabel, note: o.note })); } catch (e) { v.nudges = []; }
  try { candShareOk_(ctx, r); v.can_share_cand = !isStaff_(ctx) || isOwner_(ctx, r); } catch (e) { v.can_share_cand = false; }
  if (v.can_share_cand) try { v.cand_mine = candMine_(ctx, r.req_id); } catch (e) { /* the card loads it itself */ }
  v.approvals = readAll_('Approvals').filter(a => a.req_id === r.req_id).map(a => ({ stage: a.stage, decision: a.decision, cycle: a.cycle,
    approver_name: a.approver_name, approver_email: a.approver_email, comments: a.comments, at: a.at, data: seeFin ? J_(a.data, {}) : {} }));
  const u = r.und_id ? findById_('BA_Undertakings', r.und_id) : null;
  v.undertaking = u ? { und_id: u.und_id, type: u.type, status: u.status, ba_email: u.ba_email, ba_name: u.ba_name, terms_text: u.terms_text,
    accepted_by_email: u.accepted_by_email, accepted_by_name: u.accepted_by_name, accepted_at: u.accepted_at, fee: u.fee,
    rate_id: u.rate_id, rate_version: u.rate_version, sent_at: u.sent_at, token_expires: u.token_expires, signed_file_id: u.signed_file_id,
    doc_file_id: u.doc_file_id, verified_by: u.verified_by, decline_reason: u.decline_reason } : null;
  v.activity = (isOwner_(ctx, r) || isStaff_(ctx)) ? readAll_('Activity_Log').filter(l => l.req_id === r.req_id)
    .slice(-60).reverse().map(l => ({ at: l.at, actor: l.actor_email, action: l.action, field: l.field, old_value: String(l.old_value).slice(0, 200), new_value: String(l.new_value).slice(0, 200), details: l.details })) : [];
  v.conversation = r.status === ST.DRAFT ? [] : convList_(ctx, r);
  v.stages = stagesView_(r);
  v.next_approver = nextApprover_(r);
  v.pending_with_name = pendingNice_(r.pending_with);
  v.requester_name = niceName_(r.requester_name || r.requester_email);
  v.gates = gates_(r);
  v.next_statuses = allowedNext_(r);
  v.tat_state = tatState_(r);
  v.receivables = (isStaff_(ctx) || has_(ctx, 'FINANCE') || isOwner_(ctx, r)) ? readAll_('BA_Receivables').filter(x => x.req_id === r.req_id)
    .map(x => ({ rec_id: x.rec_id, type: x.type, frequency: x.frequency, total: x.total, status: x.status, adjusted_total: x.adjusted_total, notes: x.notes, due_from: x.due_from })) : [];
  const editable = isOwner_(ctx, r) && [ST.DRAFT, ST.RETURNED].indexOf(r.status) >= 0;
  v.can = {
    edit: editable, submit: editable,
    cancel: (isOwner_(ctx, r) && [ST.DRAFT, ST.RETURNED].concat(OPEN_PRE_APPROVAL).indexOf(r.status) >= 0) || (isStaff_(ctx) && TERMINAL.indexOf(r.status) < 0 && r.status !== ST.DRAFT),
    deptDecide: r.status === ST.PENDING_DEPT_HEAD && String(r.dept_head_email).toLowerCase() === ctx.email && !isOwner_(ctx, r),
    finDecide: r.status === ST.PENDING_FINANCE && r.track === TRACKS.COMPANY && has_(ctx, 'FINANCE') && !isOwner_(ctx, r),
    hr: isStaff_(ctx) && r.status !== ST.DRAFT,
    reinitiate: (isOwner_(ctx, r) || isStaff_(ctx)) && r.status !== ST.DRAFT,
    duplicate: isOwner_(ctx, r) || isStaff_(ctx),
    onBehalf: (has_(ctx, 'HR') || has_(ctx, 'ADMIN')) && !isOwner_(ctx, r) && [ST.PENDING_DEPT_HEAD, ST.PENDING_FINANCE, ST.PENDING_BA_UNDERTAKING].indexOf(r.status) >= 0
  };
  if (v.can.onBehalf) v.on_behalf_default = r.status === ST.PENDING_DEPT_HEAD ? r.dept_head_email : r.status === ST.PENDING_FINANCE ? (emails_(setting_('FINANCE_EMAILS'))[0] || '') : (J_(r.ba_details, {}).ba_signatory_email || '');
  return v;
}

// ---------- list ----------
function listMine_(ctx) {
  return readAll_('Requests').filter(r => isOwner_(ctx, r)).map(summary_).sort((a, b) => String(b.updated_at).localeCompare(a.updated_at));
}

function applyFilters_(rows, f) {
  f = f || {};
  const has = (v, q) => !q || String(v || '').toLowerCase().indexOf(String(q).toLowerCase()) >= 0;
  return rows.filter(r => (!f.from || String(r.submitted_at || r.created_at) >= f.from) &&
    (!f.to || String(r.submitted_at || r.created_at).slice(0, 10) <= f.to) &&
    (!f.department || r.department === f.department) && (!f.track || r.track === f.track) &&
    (!f.status || (f.status === 'OPEN' ? TERMINAL.indexOf(r.status) < 0 : r.status === f.status)) &&
    (!f.location || r.location === f.location) && (!f.tat || tatState_(r) === f.tat) && has(r.requester_email + ' ' + r.requester_name, f.requester) &&
    has(r.designation, f.designation) && has(r.recruiter_email, f.recruiter) && has(r.req_id, f.q));
}

/** Role-scoped list for HR / Finance / Admin / Department Heads. */
function listScoped_(ctx, filters) {
  const rows = readAll_('Requests').filter(r => r.status !== ST.DRAFT && canView_(ctx, r));
  return applyFilters_(rows, filters).map(summary_).sort((a, b) => String(b.submitted_at).localeCompare(a.submitted_at));
}

function myQueue_(ctx) {
  const all = readAll_('Requests');
  return {
    deptHead: all.filter(r => r.status === ST.PENDING_DEPT_HEAD && String(r.dept_head_email).toLowerCase() === ctx.email && !isOwner_(ctx, r)).map(summary_),
    finance: has_(ctx, 'FINANCE') ? all.filter(r => r.status === ST.PENDING_FINANCE && r.track === TRACKS.COMPANY && !isOwner_(ctx, r)).map(summary_) : [],
    returned: all.filter(r => isOwner_(ctx, r) && r.status === ST.RETURNED).map(summary_),
    drafts: all.filter(r => isOwner_(ctx, r) && r.status === ST.DRAFT).map(summary_),
    hr: isStaff_(ctx) ? all.filter(r => r.status === ST.APPROVED || (r.recruiter_email && String(r.recruiter_email).toLowerCase() === ctx.email && [ST.SOURCING, ST.SCREENING, ST.INTERVIEWS, ST.OFFER_RELEASED].indexOf(r.status) >= 0)).map(summary_) : [],
    ba: all.filter(r => r.status === ST.PENDING_BA_UNDERTAKING && String(J_(r.ba_details, {}).ba_signatory_email).toLowerCase() === ctx.email).map(summary_)
  };
}

// ---------- drafts ----------
function cleanInput_(ctx, d, track) {
  const out = {};
  EDITABLE_.forEach(k => { if (d[k] !== undefined) out[k] = d[k]; });
  NUMERIC_.forEach(k => { if (out[k] !== undefined) out[k] = out[k] === '' ? '' : num_(out[k]); });
  ['justification', 'special_instructions', 'interview_panel'].forEach(k => { if (out[k] !== undefined) out[k] = str_(out[k], 4000); });
  Object.keys(out).forEach(k => { if (typeof out[k] === 'string' && ['justification', 'special_instructions', 'interview_panel'].indexOf(k) < 0) out[k] = str_(out[k], 500); });
  if (d.jd_snapshot !== undefined) { const s = J_(d.jd_snapshot, {}), c = {}; JD_FIELDS_.forEach(k => c[k] = str_(s[k], 6000)); out.jd_snapshot = c; }
  if (d.ba_details !== undefined) {
    const s = J_(d.ba_details, {}), c = {};
    (BA_FIELDS_[track] || []).forEach(k => { c[k] = Array.isArray(s[k]) ? s[k].map(x => str_(x, 100)).slice(0, 10) : str_(s[k], 500); });
    if (c.monthly_recovery !== undefined) c.monthly_recovery = num_(c.monthly_recovery);
    if (c.ba_signatory_email) c.ba_signatory_email = c.ba_signatory_email.toLowerCase();
    out.ba_details = c;
  }
  if (d.checklist !== undefined) out.checklist = J_(d.checklist, {});
  if (out.assessment_stages !== undefined && Array.isArray(out.assessment_stages)) out.assessment_stages = out.assessment_stages.join(', ');
  return out;
}

function saveDraft_(ctx, d) {
  if (String(ctx.user.profile_complete).toUpperCase() !== 'TRUE') throw new Error('Please complete your profile first.');
  return withLock_(() => {
    const track = d.track || (d.req_id ? (findById_('Requests', d.req_id) || {}).track : '');
    if (ctx.user.user_type === USER_TYPES.BA && track === TRACKS.COMPANY) throw new Error('Business Associates can raise BA requests only.');
    if (track && !TRACKS[track]) throw new Error('Invalid hiring track.');
    const input = cleanInput_(ctx, d, track);
    Object.assign(input, calcCostFields_(input, d.req_id ? findById_('Requests', d.req_id) : {}));
    let r;
    if (d.req_id) {
      r = findById_('Requests', d.req_id);
      if (!r || !isOwner_(ctx, r)) throw new Error('Requisition not found.');
      if ([ST.DRAFT, ST.RETURNED].indexOf(r.status) < 0) throw new Error('This requisition can no longer be edited.');
      if (d.row_version !== undefined && num_(d.row_version) !== num_(r.row_version)) throw new Error('This requisition was changed elsewhere. Reload and try again.');
      const patch = Object.assign(input, { updated_at: now_(), row_version: num_(r.row_version) + 1 });
      auditDiff_(ctx, 'EDIT', 'Requests', r.req_id, r.req_id, r, patch, Object.keys(patch).filter(k => ['jd_snapshot', 'ba_details', 'checklist'].indexOf(k) < 0));
      r = writeRow_('Requests', r, patch);
    } else {
      const u = ctx.user;
      r = Object.assign({ req_id: 'D-' + uid_(''), status: ST.DRAFT, requester_sub: ctx.sub, requester_email: ctx.email,
        requester_name: u.name, requester_type: u.user_type, requester_phone: u.mobile, created_at: now_(), updated_at: now_(),
        status_since: now_(), cycle: 0, department: u.department, location: u.location || u.ba_location, city: u.city, zone: u.zone,
        row_version: 1, archived: 'FALSE' }, input);
      append_('Requests', r);
      audit_(ctx, 'DRAFT_CREATED', 'Requests', r.req_id, r.req_id);
      r = findById_('Requests', r.req_id);
    }
    return fullView_(ctx, r);
  });
}

function calcCostFields_(input, existing) {
  const m = Object.assign({}, existing || {}, input), c = calcCost_(m);
  // Annual CTC is always calculated from the monthly gross (+ employer PF/ESIC/gratuity + variable pay) – never typed.
  return { employer_stat_monthly: c.employer_stat_monthly, employer_stat_annual: c.employer_stat_annual, total_annual_cost: c.total_annual_cost,
    ctc_min: c.ctc_min_suggested || '', ctc_max: c.ctc_max_suggested || '' };
}

// ---------- validation ----------
function validateForSubmit_(ctx, r) {
  const e = [], ba = J_(r.ba_details, {}), jd = J_(r.jd_snapshot, {}), need = (k, label) => { if (!str_(r[k])) e.push(label); };
  if (!TRACKS[r.track]) e.push('Who will employ this person');
  if (r.requester_type === USER_TYPES.BA && r.track === TRACKS.COMPANY) e.push('Business Associates can raise BA requests only');
  if (REQUEST_TYPES_.indexOf(r.request_type) < 0) e.push('Type of request');
  if (r.request_type === 'Reinitiation of earlier request') need('prev_ref', 'Earlier requisition number');
  need('designation', 'Position'); need('department', 'Department'); need('location', 'Work location');
  need('target_join_date', 'Needed by (date)'); need('priority', 'How urgent'); need('reason', 'Reason');
  const pos = num_(r.positions); if (pos < 1 || pos > 500 || Math.floor(pos) !== pos) e.push('How many people (1–500)');
  if (str_(r.justification).length < 15) e.push('Why you need this person (a sentence or two)');
  if (r.reason === 'Replacement' || r.request_type === 'Replacement') need('incumbent_name', 'Name of the person leaving');
  if (!r.jd_file_id && (!str_(jd.role_summary) || !str_(jd.responsibilities))) e.push('Job description (what they will do and main tasks)');
  if (r.track === TRACKS.COMPANY || r.track === TRACKS.BA_DEPLOY) {
    if (!num_(r.sal_min) || !num_(r.sal_max)) e.push('Monthly salary range');
    if (num_(r.sal_min) > num_(r.sal_max)) e.push('Minimum salary must not be more than maximum');
  }
  if (r.track === TRACKS.BA_DEPLOY) {
    ['ba_firm', 'ba_location', 'deploy_start', 'ba_signatory_name'].forEach(k => { if (!str_(ba[k])) e.push('BA details: ' + ({ ba_firm: 'BA firm', ba_location: 'BA location', deploy_start: 'required-from date', ba_signatory_name: 'BA signatory name' })[k]); });
    // payroll (Crux / paid by BA) and the monthly claim adjustment are decided by HR at onboarding, not here
    if (!isEmail_(ba.ba_signatory_email)) e.push('BA details: BA signatory email');
  }
  if (r.track === TRACKS.BA_ASSIST && !settingBool_('BA_HIRING_FEE_ENABLED')) e.push('BA hiring assistance with a fee is not in use – choose "Business Associate requirement" in step 1');
  if (r.track === TRACKS.BA_ASSIST) {
    ['ba_firm', 'ba_contact_name', 'ba_location'].forEach(k => { if (!str_(ba[k])) e.push('BA details: ' + ({ ba_firm: 'BA firm', ba_contact_name: 'BA contact name', ba_location: 'BA location' })[k]); });
    if (!isEmail_(ba.ba_signatory_email)) e.push('BA details: BA contact email');
    if (num_(r.sal_min) > num_(r.sal_max) && num_(r.sal_max)) e.push('Minimum salary must not be more than maximum');
    if (!baFee_(r)) e.push('Expected monthly salary (the hiring fee is worked out from it)');
  }
  const ck = J_(r.checklist, {});
  if (!ck.confirm) e.push('Tick "I confirm the details are correct"');
  return e;
}

/** First approver: Department Head (Admin → Approvers) and/or the requester's reporting manager; never the requester. */
function routeDeptHead_(r) {
  const req = String(r.requester_email).toLowerCase();
  const routes = lookups_('ROUTING').filter(x => String(x.value).toLowerCase() === String(r.department).toLowerCase());
  const row = routes.find(x => x.parent && String(x.parent).toLowerCase() === String(r.zone).toLowerCase()) || routes.find(x => !x.parent || x.parent === '*');
  const u = readAll_('Users').find(x => String(x.email).toLowerCase() === req) || {};
  const mgr = String(u.reporting_manager_email || '').toLowerCase(), esc = String(setting_('ESCALATION_APPROVER')).toLowerCase();
  const head = row ? String(row.label).toLowerCase() : '', alt = row ? String(row.extra).toLowerCase() : '';
  const order = setting_('APPROVAL_ROUTE', 'DEPT_HEAD_FIRST') === 'MANAGER_FIRST'
    ? [[mgr, 'Reporting manager'], [head, 'Department Head'], [alt, 'Alternate approver']]
    : [[head, 'Department Head'], [alt, 'Routed to alternate approver – requester is the Department Head'], [mgr, 'Reporting manager (no Department Head set for ' + r.department + ')']];
  for (let i = 0; i < order.length; i++) if (isEmail_(order[i][0]) && order[i][0] !== req) return { email: order[i][0], note: i === 0 && order[i][1] === 'Department Head' ? '' : order[i][1] };
  if (isEmail_(esc) && esc !== req) return { email: esc, note: 'No Department Head or reporting manager on record – escalation approver' };
  throw new Error('No approver found for "' + r.department + '". Add your reporting manager in My profile, or ask Admin to set the Department Head.');
}

/** Who approves this request next (named), so nobody has to guess: the routed approver while pending, else who it will go to on (re)submit. */
function nextApprover_(r) {
  try {
    let email = '', note = '';
    if (r.status === ST.PENDING_DEPT_HEAD) { email = String(r.dept_head_email).toLowerCase(); note = r.dept_head_route_note || 'Department Head'; }
    else if ([ST.DRAFT, ST.RETURNED].indexOf(r.status) >= 0) {
      const hod = bool_(setting_('HOD_SELF_BYPASS', 'TRUE')) && isHeadOf_(r.requester_email, r.department);
      if (hod) return { email: '', name: '', note: 'You head ' + r.department + ' – your own approval is recorded automatically' };
      const rt = routeDeptHead_(r); email = rt.email; note = rt.note || 'Department Head';
    } else return null;
    const users = readAll_('Users'), u = users.find(x => String(x.email).toLowerCase() === email) || {};
    const req = users.find(x => String(x.email).toLowerCase() === String(r.requester_email).toLowerCase()) || {};
    const pretty = n => /\s/.test(String(n || '').trim()) ? String(n).trim() : String(n || email.split('@')[0]).split(/[._-]+/).filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    const name = String(req.reporting_manager_email || '').toLowerCase() === email && /\s/.test(String(req.reporting_manager || '')) ? req.reporting_manager : pretty(u.name);
    return { email: email, name: name, note: note };
  } catch (e) { return { email: '', name: '', note: String(e.message || e) }; }
}

function nextReqId_() {
  const year = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy'), key = 'SEQ_' + year, re = new RegExp('^HR-' + year + '-(\\d+)$');
  let max = num_(props_().getProperty(key));
  readAll_('Requests').forEach(r => { const m = String(r.req_id).match(re); if (m) max = Math.max(max, num_(m[1])); });
  const n = max + 1;
  props_().setProperty(key, String(n));
  return 'HR-' + year + '-' + ('000' + n).slice(-Math.max(4, String(n).length));
}

function submit_(ctx, id) {
  requireActive_(ctx);
  let bypass = null;
  const res = withLock_(() => {
    let r = findById_('Requests', id);
    if (!r || !isOwner_(ctx, r)) throw new Error('Requisition not found.');
    if ([ST.DRAFT, ST.RETURNED].indexOf(r.status) < 0) throw new Error('Only drafts or returned requisitions can be submitted.');
    if (settingBool_('MAINTENANCE')) throw new Error('System is in maintenance (data migration). Please try later.');
    const fill = {}; [['employment_type', 'Permanent'], ['work_arrangement', 'On-site'], ['shift', 'General (10 AM – 7 PM)']].forEach(x => { if (!str_(r[x[0]])) fill[x[0]] = x[1]; });
    if (Object.keys(fill).length) r = writeRow_('Requests', r, fill);
    const errs = validateForSubmit_(ctx, r);
    if (errs.length) throw new Error('Please complete: \n• ' + errs.join('\n• '));
    const patch = { updated_at: now_(), status_since: now_(), submitted_at: now_(), cycle: num_(r.cycle) + 1, row_version: num_(r.row_version) + 1,
      dept_head_decision: '', dept_head_by: '', dept_head_at: '', fin_decision: '', fin_by: '', fin_at: '', fin_ctc_min: '', fin_ctc_max: '',
      fin_budget_monthly: '', fin_budget_annual: '', fin_cost_centre: '', fin_recruit_cost: '', fin_conditions: '', hr_checks: {}, fill_target_at: '' };
    if (r.status === ST.DRAFT) {
      const newId = nextReqId_();
      audit_(ctx, 'ID_ASSIGNED', 'Requests', newId, newId, 'req_id', r.req_id, newId);
      patch.req_id = newId;
      if (r.folder_id) { try { DriveApp.getFolderById(r.folder_id).setName(newId); } catch (e) { /* folder recreated later */ } }
    }
    // supersede any undertaking from an earlier cycle – never carried forward
    if (r.und_id) { const u = findById_('BA_Undertakings', r.und_id); if (u && u.status !== 'SUPERSEDED') writeRow_('BA_Undertakings', u, { status: 'SUPERSEDED' }); patch.und_id = ''; patch.und_status = ''; }
    if (r.track === TRACKS.BA_ASSIST) {
      const rate = baFee_(r);
      Object.assign(patch, { rate_id: rate.rate_id, rate_version: rate.version, fee: rate.fee, tax_name: rate.tax_name, tax_pct: rate.tax_pct });
    } else Object.assign(patch, { rate_id: '', rate_version: '', fee: '', tax_name: '', tax_pct: '' });
    const hod = bool_(setting_('HOD_SELF_BYPASS', 'TRUE')) && isHeadOf_(r.requester_email, r.department);
    const route = hod ? { email: String(r.requester_email).toLowerCase(), note: '' } : routeDeptHead_(r);
    Object.assign(patch, { dept_head_email: route.email, dept_head_route_note: route.note, recruiter_email: r.status === ST.RETURNED ? r.recruiter_email : '' });
    const from = r.status;
    r = writeRow_('Requests', r, patch);
    r = transition_(ctx, r, ST.PENDING_DEPT_HEAD, {}, (from === ST.RETURNED ? 'Resubmitted (cycle ' + patch.cycle + ') – all approvals restart' : 'Submitted') + (route.note ? '; ' + route.note : ''));
    if (hod) { const o = hodBypass_(ctx, r); r = o.r; bypass = { und: o.und }; }
    // a reinitiation closes the earlier open request it replaces (approvals are not carried forward)
    if (r.prev_ref && r.prev_ref !== r.req_id) {
      const old = findById_('Requests', r.prev_ref);
      if (old && isOwner_(ctx, old) && TERMINAL.indexOf(old.status) < 0 && old.status !== ST.DRAFT) {
        transition_(ctx, old, ST.CANCELLED, { closure_outcome: 'Superseded by ' + r.req_id }, 'Superseded by reinitiation ' + r.req_id);
        r = findById_('Requests', r.req_id);
      }
    }
    return r;
  });
  const r = refreshDocs_(res, true);
  notify_('SUBMITTED', r, {});
  if (bypass) hodBypassNotify_(r, bypass.und); else notify_('DH_PENDING', r, {});
  flushRecvMail_(r);
  return fullView_(ctx, r);
}

/** Queue the requisition PDF (and JD snapshot) – generated in the background within a minute. */
function refreshDocs_(r, withJd) {
  try { if (r && r.req_id) enqueue_('DOCS', r.req_id + '|' + (withJd ? 1 : 0)); } catch (e) { console.error(e); }
  return r;
}
/** (Re)generate the requisition PDF (and JD snapshot) in the requisition's Drive folder now. */
function refreshDocsNow_(r, withJd) {
  try {
    const f = reqFolder_(r), patch = { folder_id: f.getId() };
    patch.pdf_file_id = htmlToPdf_(requisitionHtml_(r), r.req_id + '_Requisition', f, r.pdf_file_id);
    if (withJd) htmlToPdf_(jdHtml_(r), r.req_id + '_JD_Snapshot_c' + r.cycle, f);
    return withLock_(() => writeRow_('Requests', findById_('Requests', r.req_id), patch)); // called outside other locks only
  } catch (e) { console.error('refreshDocs failed', e); return r; }
}

function cancel_(ctx, id, reason) {
  reason = str_(reason, 1000);
  if (!reason) throw new Error('Please give a reason.');
  const r = withLock_(() => {
    const r0 = getReq_(ctx, id), v = fullView_(ctx, r0);
    if (!v.can.cancel) throw new Error('You cannot cancel this requisition at its current stage.');
    if (r0.status === ST.DRAFT) return transition_(ctx, r0, ST.CANCELLED, { closure_outcome: 'Draft discarded' }, reason);
    return transition_(ctx, r0, ST.CANCELLED, { closure_outcome: 'Cancelled: ' + reason }, reason);
  });
  if (r.submitted_at) { notify_('CANCELLED_HOLD', refreshDocs_(r), { status: 'cancelled', comments: reason }); flushRecvMail_(r); }
  return fullView_(ctx, r);
}

function copyAsDraft_(ctx, id, reinit) {
  const src = getReq_(ctx, id);
  if (!(isOwner_(ctx, src) || isStaff_(ctx))) throw new Error('Access denied.');
  if (reinit && src.status === ST.DRAFT) throw new Error('Drafts cannot be reinitiated – edit the draft instead.');
  const d = {};
  EDITABLE_.forEach(k => d[k] = src[k]);
  ['target_join_date', 'required_by', 'vacancy_date'].forEach(k => d[k] = '');
  d.checklist = {};
  d.request_type = reinit ? 'Reinitiation of earlier request' : src.request_type;
  d.prev_ref = reinit ? src.req_id : '';
  if (ctx.user.user_type === USER_TYPES.BA && d.track === TRACKS.COMPANY) d.track = '';
  const v = saveDraft_(ctx, d);
  audit_(ctx, reinit ? 'REINITIATED' : 'DUPLICATED', 'Requests', v.req_id, v.req_id, 'source', '', src.req_id);
  return v;
}

// ---------- suggestions ----------
function suggest_(ctx, designation, department) {
  const q = String(designation || '').toLowerCase().trim(), dep = String(department || '').toLowerCase();
  const jds = jdList_(ctx, {}).map(j => {
    const t = String(j.designation || j.title).toLowerCase();
    let s = 0;
    if (q && t === q) s += 3; else if (q && (t.indexOf(q) >= 0 || q.indexOf(t) >= 0)) s += 2;
    else if (q && q.split(/\s+/).some(w => w.length > 2 && t.indexOf(w) >= 0)) s += 1;
    if (dep && String(j.department).toLowerCase() === dep) s += 1;
    if (j.status === 'APPROVED') s += 0.5;
    return { jd: j, s: s };
  }).filter(x => x.s >= 1).sort((a, b) => b.s - a.s).slice(0, 4).map(x => x.jd);
  const similar = readAll_('Requests').filter(r => r.status !== ST.DRAFT && (isOwner_(ctx, r) || isStaff_(ctx)) &&
      (q && String(r.designation).toLowerCase() === q || (!q && dep && String(r.department).toLowerCase() === dep)))
    .sort((a, b) => String(b.submitted_at).localeCompare(a.submitted_at)).slice(0, 5)
    .map(r => ({ req_id: r.req_id, designation: r.designation, department: r.department, location: r.location, status: ST_LABEL[r.status],
      sal_min: r.sal_min, sal_max: r.sal_max, ctc_min: r.ctc_min, ctc_max: r.ctc_max, jd_id: r.jd_id, submitted_at: r.submitted_at }));
  return { jds: jds, similar: similar };
}

// ---------- files ----------
function uploadAttachment_(ctx, id, file, label) {
  return withLock_(() => {
    const r = getReq_(ctx, id);
    const ownerEditable = isOwner_(ctx, r) && [ST.DRAFT, ST.RETURNED].indexOf(r.status) >= 0;
    if (!ownerEditable && !isStaff_(ctx)) throw new Error('Attachments can be added only while the requisition is editable.');
    const f = reqFolder_(r), meta = saveUpload_(f, file, ctx, label), list = J_(r.attachments, []);
    list.push(meta);
    const patch = { attachments: list, folder_id: f.getId(), updated_at: now_() };
    if (label === 'JD') patch.jd_file_id = meta.fileId;
    writeRow_('Requests', r, patch);
    audit_(ctx, 'ATTACHMENT_ADDED', 'Requests', id, id, 'attachments', '', meta.name + ' (' + meta.fileId + ')');
    return fullView_(ctx, findById_('Requests', id));
  });
}

function downloadFile_(ctx, id, fileId) {
  const r = getReq_(ctx, id), u = r.und_id ? findById_('BA_Undertakings', r.und_id) : null;
  const seeEvidence = isStaff_(ctx) || has_(ctx, 'FINANCE') || isOwner_(ctx, r) || String(r.dept_head_email).toLowerCase() === ctx.email;
  const evidence = seeEvidence ? readAll_('Approvals').filter(a => a.req_id === r.req_id).map(a => J_(a.data, {}).evidence_file_id) : [];
  const allowed = J_(r.attachments, []).map(a => a.fileId).concat([r.pdf_file_id, r.jd_file_id, u && u.doc_file_id, u && u.signed_file_id]).concat(evidence).filter(Boolean);
  if (allowed.indexOf(fileId) < 0) throw new Error('File not linked to this requisition.');
  return streamFile_(fileId);
}

function downloadPdf_(ctx, id) {
  let r = getReq_(ctx, id);
  if (r.status === ST.DRAFT) {
    const blob = Utilities.newBlob(requisitionHtml_(r), MimeType.HTML, 'x.html').getAs(MimeType.PDF);
    return { name: r.req_id + '_Draft.pdf', mime: 'application/pdf', base64: Utilities.base64Encode(blob.getBytes()) };
  }
  r = refreshDocsNow_(r);
  return streamFile_(r.pdf_file_id);
}

// ---------- HR tracking ----------
const HR_FIELDS_ = ['recruiter_email', 'sourcing_plan', 'hr_target_date', 'hr_remarks', 'candidate_name', 'offer_date', 'joining_date', 'closure_outcome', 'positions_filled'];

function hrUpdate_(ctx, id, p) {
  requireRole_(ctx, ['HR', 'ADMIN']);
  const events = [];
  const r = withLock_(() => {
    const r0 = getReq_(ctx, id);
    if (r0.status === ST.DRAFT) throw new Error('Draft requisitions cannot be tracked.');
    if (p.row_version !== undefined && num_(p.row_version) !== num_(r0.row_version)) throw new Error('Changed by someone else – reload and retry.');
    const patch = { updated_at: now_(), row_version: num_(r0.row_version) + 1 };
    HR_FIELDS_.forEach(k => { if (p[k] !== undefined) patch[k] = str_(p[k], 2000); });
    if (patch.recruiter_email !== undefined && patch.recruiter_email) {
      patch.recruiter_email = patch.recruiter_email.toLowerCase();
      const rec = readAll_('Users').find(u => String(u.email).toLowerCase() === patch.recruiter_email);
      if (!rec || effectiveRoles_(rec, '').indexOf('HR') < 0 && effectiveRoles_(rec, '').indexOf('ADMIN') < 0) throw new Error('Recruiter must be an HR user.');
      if (patch.recruiter_email !== String(r0.recruiter_email).toLowerCase()) events.push(['RECRUITER_ASSIGNED', { recruiter: patch.recruiter_email }]);
    }
    if (p.hr_checks) { const c = J_(r0.hr_checks, {}); ['complete', 'dept_verified', 'finance_verified', 'ba_verified'].forEach(k => { if (p.hr_checks[k] !== undefined) c[k] = !!p.hr_checks[k]; }); patch.hr_checks = c; }
    if (p.interview) {
      const log = J_(r0.interview_log, []);
      log.push({ stage: str_(p.interview.stage, 80), date: str_(p.interview.date, 20), candidates: num_(p.interview.candidates), notes: str_(p.interview.notes, 500), by: ctx.email, at: now_() });
      patch.interview_log = log;
    }
    // recruiter change re-points the open stage (pending-with / TAT owner)
    if (patch.recruiter_email && patch.recruiter_email !== String(r0.recruiter_email).toLowerCase() && STAGE_OWNER[r0.status] === 'RECRUITER') {
      readAll_('Stage_Log').filter(x => x.req_id === id && !x.exited_at).forEach(x => writeRow_('Stage_Log', x, { owner: 'Recruiter', owner_email: patch.recruiter_email }));
      patch.pending_with = 'Recruiter: ' + patch.recruiter_email;
    }
    const before = gates_(r0).every(g => g.met), after = gates_(Object.assign({}, r0, patch)).every(g => g.met);
    if (!before && after && RECRUITMENT_STATUSES.indexOf(r0.status) >= 0) { events.push(['HR_VERIFIED', {}]); convSystem_(ctx, r0, 'HR verification complete – all approvals and requirements received. Sourcing unlocked.'); }
    if (patch.candidate_name !== undefined && str_(patch.candidate_name) && !/[a-z]{2}/i.test(patch.candidate_name)) throw new Error('"Selected candidate(s)" takes names (separate several with commas), not a number. Use "Positions filled" for the count.');
    if (patch.positions_filled !== undefined) { patch.positions_filled = patch.positions_filled === '' ? '' : Math.min(num_(r0.positions), Math.max(0, num_(patch.positions_filled))); }
    let r1 = null;
    if (p.status && p.status !== r0.status) {
      const to = p.status, from = r0.status, note = str_(p.comment, 500), back = RECRUITMENT_STATUSES.indexOf(to) >= 0 && RECRUITMENT_STATUSES.indexOf(to) < RECRUITMENT_STATUSES.indexOf(from);
      if (OPEN_PRE_APPROVAL.indexOf(from) >= 0 && to !== ST.ON_HOLD && to !== ST.CANCELLED) throw new Error('Recruitment can start only after all required approvals' + (r0.track !== TRACKS.COMPANY ? ' and the BA undertaking' : '') + ' are complete.');
      if ((back || to === ST.CLOSED_UNFILLED || to === ST.ON_HOLD || to === ST.CANCELLED) && !note) throw new Error('Add a status change note explaining why.');
      if (to === ST.OFFER_RELEASED && !(patch.offer_date || r0.offer_date)) throw new Error('Enter the offer date.');
      if (to === ST.FILLED && !(patch.joining_date || r0.joining_date)) throw new Error('Enter the joining date.');
      if (to === ST.FILLED && !(patch.candidate_name || r0.candidate_name)) throw new Error('Enter the selected candidate name(s).');
      if (to === ST.FILLED || to === ST.CLOSED_UNFILLED) { if (!patch.closure_outcome && !r0.closure_outcome) patch.closure_outcome = ST_LABEL[to] + (note ? ': ' + note : ''); }
      auditDiff_(ctx, 'HR_UPDATE', 'Requests', id, id, r0, patch, HR_FIELDS_.filter(k => patch[k] !== undefined));
      r1 = transition_(ctx, r0, to, patch, note);
      if (to === ST.ON_HOLD) events.push(['CANCELLED_HOLD', { status: 'put on hold', comments: note }]);
      else if (to === ST.CANCELLED) events.push(['CANCELLED_HOLD', { status: 'cancelled', comments: note }]);
      else if (to === ST.OFFER_RELEASED) events.push(['OFFER_RELEASED', { offerDate: patch.offer_date || r0.offer_date }]);
      else if (to === ST.FILLED) events.push(['FILLED', { joiningDate: patch.joining_date || r0.joining_date }]);
      else events.push(['STATUS_CHANGED', { comments: note }]);
      return r1;
    }
    auditDiff_(ctx, 'HR_UPDATE', 'Requests', id, id, r0, patch, HR_FIELDS_.filter(k => patch[k] !== undefined));
    return writeRow_('Requests', r0, patch);
  });
  events.forEach(ev => notify_(ev[0], r, ev[1]));
  flushRecvMail_(r);
  return fullView_(ctx, r);
}
