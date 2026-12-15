/**
 * CharterService.gs — Position Charter Library (one approved charter per designation, versioned) and
 * employee Role Assignments (primary designation + additional/temporary/project responsibilities, versioned).
 *
 * Library → Standard Position Charter (by designation, versioned) → Employee Assignment / KRA Addendum (per employee, versioned).
 * Approving a new charter version supersedes the previous APPROVED version; every assignment records the charter
 * version it was issued against, so the employee record always shows which version applies.
 */
const CHARTER_ST = { DRAFT: 'DRAFT', IN_REVIEW: 'IN_REVIEW', APPROVED: 'APPROVED', SUPERSEDED: 'SUPERSEDED', WITHDRAWN: 'WITHDRAWN' };
function govHr_(ctx) { if (!(isStaff_(ctx) || has_(ctx, 'DOC_APPROVER'))) throw new Error('The HR governance library is for HR, Admin and document approvers.'); }
function canApproveCharter_(ctx) { return has_(ctx, 'ADMIN') || has_(ctx, 'DOC_APPROVER'); }

function charterKey_(designation) { return String(designation || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }

/** Seed the three source-based drafts once (idempotent by designation). */
function charterSeed_(ctx) {
  const have = readAll_('Position_Charters'), out = [];
  [seedBranchManager_(), seedAvpCcs_(), seedEaSchedule_()].forEach(d => {
    if (have.some(c => charterKey_(c.designation) === charterKey_(d.designation))) return;
    const id = 'PC-' + uid_('').slice(0, 8);
    append_('Position_Charters', { charter_id: id, root_id: id, designation: d.designation, department: d.department, level: d.level, version: 1, status: CHARTER_ST.DRAFT,
      effective_date: '', content: JSON.stringify(d), open_points: JSON.stringify(d.open_points || []), sources: JSON.stringify(d.sources || []), created_by: ctx ? ctx.email : 'system',
      created_at: now_(), updated_at: now_(), approved_by: '', approved_at: '', superseded_by: '', history: JSON.stringify([{ at: now_(), by: ctx ? ctx.email : 'system', action: 'SEEDED', note: (d.sources || []).join('; ') }]) });
    out.push(id);
  });
  if (out.length && ctx) audit_(ctx, 'CHARTER_SEEDED', 'Position_Charters', out.join(','), '', 'count', '', String(out.length));
  return out;
}

function charterView_(c, full) {
  const d = J_(c.content, {});
  const v = { charter_id: c.charter_id, root_id: c.root_id, designation: c.designation, department: c.department, level: c.level, version: num_(c.version), status: c.status,
    effective_date: c.effective_date, approved_by: c.approved_by, approved_at: c.approved_at, created_at: c.created_at, updated_at: c.updated_at, kind: d.kind || 'POSITION',
    open_points: J_(c.open_points, []), sources: J_(c.sources, []), sections_drafted: (d.sections || []).filter(s => s.status === 'DRAFTED').length, sections_total: (d.sections || []).length };
  if (full) { v.content = d; v.history = J_(c.history, []); }
  return v;
}
function charterList_(ctx) {
  govHr_(ctx); charterSeed_(ctx);
  const all = readAll_('Position_Charters');
  const byRoot = {}; all.forEach(c => (byRoot[c.root_id] = byRoot[c.root_id] || []).push(c));
  return Object.keys(byRoot).map(k => {
    const vs = byRoot[k].sort((a, b) => num_(b.version) - num_(a.version)), cur = vs.find(x => x.status === CHARTER_ST.APPROVED) || vs[0];
    return Object.assign(charterView_(cur), { latest_version: num_(vs[0].version), latest_status: vs[0].status, versions: vs.map(x => ({ id: x.charter_id, version: num_(x.version), status: x.status, effective_date: x.effective_date })),
      assigned: readAll_('Role_Assignments').filter(a => a.status !== 'ENDED' && vs.some(x => x.charter_id === a.charter_id)).length });
  }).sort((a, b) => a.designation.localeCompare(b.designation));
}
function charterGet_(ctx, id) { govHr_(ctx); const c = findById_('Position_Charters', id); if (!c) throw new Error('Charter not found.'); return charterView_(c, true); }

/** Edit a DRAFT/IN_REVIEW version; editing an APPROVED charter creates the next DRAFT version (the approved one stays in force). */
function charterSave_(ctx, id, patch) {
  govHr_(ctx);
  return withLock_(() => {
    let c = findById_('Position_Charters', id); if (!c) throw new Error('Charter not found.');
    if (c.status === CHARTER_ST.APPROVED || c.status === CHARTER_ST.SUPERSEDED) {
      const open = readAll_('Position_Charters').find(x => x.root_id === c.root_id && [CHARTER_ST.DRAFT, CHARTER_ST.IN_REVIEW].indexOf(x.status) >= 0);
      if (open) throw new Error('A draft v' + open.version + ' already exists – edit that one.');
      const nid = 'PC-' + uid_('').slice(0, 8), maxV = Math.max.apply(null, readAll_('Position_Charters').filter(x => x.root_id === c.root_id).map(x => num_(x.version)));
      append_('Position_Charters', Object.assign({}, c, { _row: undefined, charter_id: nid, version: maxV + 1, status: CHARTER_ST.DRAFT, effective_date: '', approved_by: '', approved_at: '', superseded_by: '',
        created_by: ctx.email, created_at: now_(), updated_at: now_(), history: JSON.stringify([{ at: now_(), by: ctx.email, action: 'NEW_VERSION_FROM', note: c.charter_id + ' v' + c.version }]) }));
      c = findById_('Position_Charters', nid);
    }
    const d = J_(c.content, {});
    if (patch.sections) patch.sections.forEach(p => { const s = (d.sections || []).find(x => x.no === String(p.no)); if (s) { s.body = str_(p.body, 20000); s.status = s.body ? 'DRAFTED' : 'TO_DRAFT'; } });
    if (patch.annexures) d.annexures = patch.annexures;
    if (patch.design) d.design = designClean_(patch.design);
    if (patch.open_points) d.open_points = patch.open_points.map(o => ({ key: str_(o.key, 40), text: str_(o.text, 1000), resolved: !!o.resolved, resolution: str_(o.resolution, 1000) }));
    ['designation', 'department', 'level'].forEach(k => { if (patch[k]) d[k] = str_(patch[k], 200); });
    const h = J_(c.history, []); h.push({ at: now_(), by: ctx.email, action: 'EDITED', note: str_(patch.note, 300) });
    const r = writeRow_('Position_Charters', c, { content: JSON.stringify(d), open_points: JSON.stringify(d.open_points || []), designation: d.designation, department: d.department, level: d.level,
      updated_at: now_(), status: c.status === CHARTER_ST.IN_REVIEW ? CHARTER_ST.DRAFT : c.status, history: JSON.stringify(h) });
    audit_(ctx, 'CHARTER_EDITED', 'Position_Charters', r.charter_id, '', 'version', '', String(r.version), str_(patch.note, 200));
    return charterView_(r, true);
  });
}

/** Approve a version: every section drafted, every open point resolved (or explicitly carried with a reason), effective date given. */
function charterApprove_(ctx, id, a) {
  if (!canApproveCharter_(ctx)) throw new Error('Only Admin or a document approver can approve a Position Charter.');
  const eff = str_(a && a.effective_date, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(eff)) throw new Error('Give the effective date (YYYY-MM-DD).');
  return withLock_(() => {
    const c = findById_('Position_Charters', id); if (!c) throw new Error('Charter not found.');
    if ([CHARTER_ST.DRAFT, CHARTER_ST.IN_REVIEW].indexOf(c.status) < 0) throw new Error('Only a draft can be approved.');
    const d = J_(c.content, {}), missing = (d.sections || []).filter(s => !str_(s.body)), open = (d.open_points || []).filter(o => !o.resolved);
    if (missing.length) throw new Error('These sections are empty: ' + missing.map(s => s.no + '. ' + s.title).join('; '));
    const dp = designProblems_(designOf_(c)); if (dp.length) throw new Error('The role design is not ready: ' + dp.slice(0, 4).join(' ') + (dp.length > 4 ? ' (+' + (dp.length - 4) + ' more)' : ''));
    if (open.length && !str_(a.carry_reason)) throw new Error(open.length + ' open point(s) are unresolved: ' + open.map(o => o.key).join(', ') + '. Resolve them, or give a reason to carry them into the approved version.');
    readAll_('Position_Charters').filter(x => x.root_id === c.root_id && x.status === CHARTER_ST.APPROVED).forEach(x => writeRow_('Position_Charters', x, { status: CHARTER_ST.SUPERSEDED, superseded_by: c.charter_id }));
    const h = J_(c.history, []); h.push({ at: now_(), by: ctx.email, action: 'APPROVED', note: 'Effective ' + eff + (open.length ? '; open points carried: ' + str_(a.carry_reason, 300) : str_(a.carry_reason) ? '; ' + str_(a.carry_reason, 300) : '') });
    const r = writeRow_('Position_Charters', c, { status: CHARTER_ST.APPROVED, effective_date: eff, approved_by: ctx.user.name + ' <' + ctx.email + '>', approved_at: now_(), history: JSON.stringify(h) });
    audit_(ctx, 'CHARTER_APPROVED', 'Position_Charters', id, '', 'status', c.status, 'APPROVED', c.designation + ' v' + c.version + ' effective ' + eff);
    return charterView_(r, true);
  });
}
function charterCurrent_(designation) {
  const k = charterKey_(designation), vs = readAll_('Position_Charters').filter(c => charterKey_(c.designation) === k).sort((a, b) => num_(b.version) - num_(a.version));
  return vs.find(c => c.status === CHARTER_ST.APPROVED) || vs[0] || null;
}

/** Business data the generator may use for a scope (e.g. branch=Bengaluru). Returns rows actually loaded – never invented. */
function bizMetrics_(scope, value) {
  const v = String(value || '').toLowerCase();
  return readAll_('Business_Metrics').filter(m => String(m.scope).toUpperCase() === String(scope).toUpperCase() && (!v || String(m.scope_value).toLowerCase() === v || String(m.scope_value).toLowerCase().indexOf(v) >= 0))
    .map(m => ({ period: m.period, metric: m.metric, value: m.value, unit: m.unit, source: m.source }));
}
function bizMetricsSave_(ctx, rows) {
  requireRole_(ctx, ['HR', 'ADMIN']);
  return withLock_(() => { (rows || []).slice(0, 500).forEach(r => append_('Business_Metrics', { metric_id: uid_('BM'), scope: str_(r.scope, 20).toUpperCase(), scope_value: str_(r.scope_value, 80),
    period: str_(r.period, 20), metric: str_(r.metric, 80), value: r.value, unit: str_(r.unit, 20), source: str_(r.source, 200), loaded_by: ctx.email, loaded_at: now_(), notes: str_(r.notes, 300) }));
    audit_(ctx, 'BIZ_METRICS_LOADED', 'Business_Metrics', '', '', 'rows', '', String((rows || []).length)); return readAll_('Business_Metrics').length; });
}

/**
 * Gemini drafting for one charter section (or all empty ones). Draft only; never overwrites an approved version.
 * Duplicate calls for the same charter version + section + inputs return the cached answer.
 */
function charterAi_(ctx, id, sectionNo) {
  govHr_(ctx);
  if (!settingBool_('AI_ENABLED')) throw new Error('AI help is switched off by Admin.');
  const c = findById_('Position_Charters', id); if (!c) throw new Error('Charter not found.');
  if (c.status === CHARTER_ST.APPROVED) throw new Error('This version is approved. Edit it to create a new draft version first.');
  const d = J_(c.content, {}), targets = (d.sections || []).filter(s => sectionNo ? s.no === String(sectionNo) : !str_(s.body));
  if (!targets.length) throw new Error('Nothing to draft – all sections have text. Pick one section to redraft.');
  const metrics = /branch/i.test(c.designation) ? bizMetrics_('BRANCH', '') : bizMetrics_('COMPANY', '');
  const key = 'CHAI:' + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, c.charter_id + ':' + c.version + ':' + targets.map(t => t.no).join(',') + ':' + JSON.stringify(metrics).length + ':' + String(c.updated_at)));
  const cache = CacheService.getScriptCache(), hit = cache.get(key);
  let out = hit ? J_(hit, null) : null;
  if (!out) {
    const prompt = aiContext_() + '\n\nYou are drafting sections of a formal Position Charter for the designation "' + c.designation + '" (' + c.level + ', ' + c.department + ').\n' +
      'Write each requested section in formal, specific language for THIS position only. Rules: use only facts given below; never invent numeric targets, financial limits, names, addresses or legal terms; ' +
      'where a number or authority is not given, write "pending – to be confirmed from <named source>"; do not copy restrictive post-employment clauses; keep the CAO-style structure (who, what, how measured, decision rights, escalation).\n' +
      'Precedence: ' + DOC_PRECEDENCE_TEXT + '\nExisting sections (for consistency):\n' + (d.sections || []).filter(s => s.body).map(s => s.no + '. ' + s.title + ': ' + s.body.slice(0, 600)).join('\n') +
      '\nOpen points: ' + JSON.stringify(d.open_points || []) + '\nBusiness data available (use only these numbers; if empty, no numbers): ' + JSON.stringify(metrics.slice(0, 60)) +
      '\nDraft these sections: ' + targets.map(t => t.no + '. ' + t.title).join('; ') + '\nAnswer ONLY JSON: {"sections":[{"no":"<number>","body":"<text>"}],"new_open_points":[{"key":"","text":""}]}';
    out = gemini_(ctx, prompt, 0.3).out || {};
    cache.put(key, JSON.stringify(out), 21600);
  }
  const patch = { sections: (out.sections || []).filter(s => targets.some(t => t.no === String(s.no))).map(s => ({ no: String(s.no), body: '[AI draft – review] ' + str_(s.body, 20000) })), note: 'AI draft for section(s) ' + targets.map(t => t.no).join(',') };
  if (Array.isArray(out.new_open_points) && out.new_open_points.length) patch.open_points = (d.open_points || []).concat(out.new_open_points.map(o => ({ key: str_(o.key, 40) || 'AI_' + uid_('').slice(0, 4), text: str_(o.text, 1000) })));
  return charterSave_(ctx, id, patch);
}

/* ---------------- Rendering ---------------- */
function esc2_(s) { return esc_(String(s === undefined || s === null ? '' : s)); }
function paraHtml_(t) { return String(t || '').split('\n').filter(x => x.trim()).map(x => '<p>' + esc2_(x) + '</p>').join(''); }
function tableHtml_(rows, head) { if (!rows || !rows.length) return ''; return '<table class="t">' + rows.map((r, i) => '<tr>' + r.map(c => (i === 0 && head !== false ? '<th>' : '<td>') + esc2_(c) + (i === 0 && head !== false ? '</th>' : '</td>')).join('') + '</tr>').join('') + '</table>'; }
function kpiTableHtml_(kpis) {
  return tableHtml_([['KRA', 'KPI', 'Formula', 'Data source', 'Frequency', 'Weight', 'Baseline', 'Target', 'Scoring bands']].concat((kpis || []).map(k => [k.kra, k.kpi, k.formula, k.source, k.frequency, k.weight_proposed === '' ? '' : k.weight_proposed + '%', k.baseline, k.target, k.bands])));
}
var GOV_CSS_ = '<style>body{font-family:Arial,sans-serif;font-size:10.5pt;color:#0f1f3d;line-height:1.45}h1{font-size:17pt;margin:0 0 4px}h2{font-size:12.5pt;margin:16px 0 6px;color:#05247a;border-bottom:1px solid #dfe6f1;padding-bottom:3px}' +
  'h3{font-size:11pt;margin:10px 0 4px}p{margin:0 0 6px}.meta{color:#5b6b85;font-size:9pt}.t{border-collapse:collapse;width:100%;margin:6px 0 10px}.t td,.t th{border:1px solid #c9d4e6;padding:4px 6px;font-size:9pt;vertical-align:top;text-align:left}' +
  '.t th{background:#eef3fb}.flag{background:#fff6e0;border:1px solid #f0c36d;padding:6px 8px;margin:6px 0;font-size:9pt}.draft{color:#b3261e;font-weight:bold}.sig td{height:42px}</style>';
function govHeader_(title, sub, ref, status) {
  const co = typeof companyInfo_ === 'function' ? companyInfo_() : {};
  return '<div class="meta">' + esc2_(co.legal_name || setting_('COMPANY_LEGAL_NAME', 'Crux Risk Management Private Limited')) + (co.cin ? ' | CIN: ' + esc2_(co.cin) : '') + (co.address ? ' | ' + esc2_(co.address) : '') + '</div>' +
    '<h1>' + esc2_(title) + '</h1>' + (sub ? '<div class="meta">' + esc2_(sub) + '</div>' : '') +
    '<table class="t"><tr><td>Reference</td><td>' + esc2_(ref) + '</td><td>Status</td><td>' + (status === 'APPROVED' || status === 'FINAL' ? esc2_(status) : '<span class="draft">' + esc2_(status || 'DRAFT') + ' – not for issue</span>') + '</td></tr></table>';
}
function charterHtml_(c) {
  const d = J_(c.content, {});
  let h = GOV_CSS_ + govHeader_(d.kind === 'ADDITIONAL_RESPONSIBILITY' ? 'Additional Responsibility Schedule' : 'Position Charter', d.designation + ' · ' + d.level + ' · ' + d.department,
    c.charter_id + ' · Version ' + c.version + (c.effective_date ? ' · Effective ' + c.effective_date : ''), c.status);
  const open = (d.open_points || []).filter(o => !o.resolved);
  if (open.length) h += '<div class="flag"><b>Open points (must be resolved or carried with a reason before approval):</b><br>' + open.map(o => esc2_(o.key + ': ' + o.text)).join('<br>') + '</div>';
  (d.sections || []).forEach(s => { h += '<h2>' + esc2_(s.no + '. ' + s.title) + '</h2>' + (s.body ? paraHtml_(s.body) : '<p class="draft">To be drafted.</p>'); });
  (d.annexures || []).forEach(a => {
    h += '<h2>' + esc2_(a.title) + '</h2>';
    if (a.rows) h += tableHtml_(a.rows);
    if (a.kpis) h += kpiTableHtml_(a.kpis);
    if (a.behavioural) h += '<h3>Behavioural standards</h3>' + tableHtml_([['Area', 'Indicator', 'How assessed']].concat(a.behavioural));
    if (a.text) h += paraHtml_(a.text);
  });
  h += '<h2>Sources</h2>' + paraHtml_((d.sources || []).join('\n'));
  return h;
}
function charterPdf_(ctx, id) {
  govHr_(ctx);
  const c = findById_('Position_Charters', id); if (!c) throw new Error('Charter not found.');
  let f; try { f = childFolder_(childFolder_(folder_('06_HR_Documents'), 'Position_Charter_Library'), charterKey_(c.designation).replace(/ /g, '_')); } catch (e) { ensureFolders_(); f = childFolder_(childFolder_(folder_('06_HR_Documents'), 'Position_Charter_Library'), charterKey_(c.designation).replace(/ /g, '_')); }
  const fid = htmlToPdf_(charterHtml_(c), c.charter_id + '_v' + c.version + '_' + c.status, f);
  audit_(ctx, 'CHARTER_PDF', 'Position_Charters', id, '', 'file', '', fid);
  return { file_id: fid, mime: 'application/pdf', base64: Utilities.base64Encode(DriveApp.getFileById(fid).getBlob().getBytes()), name: c.charter_id + '_v' + c.version + '.pdf' };
}

/* ---------------- Role assignments (employee-specific) ---------------- */
const ASG_TYPES = ['PRIMARY', 'ADDITIONAL', 'TEMPORARY', 'PROJECT'];
function asgView_(a) { return Object.assign({}, a, { _row: undefined, version: num_(a.version), portfolio: J_(a.portfolio, {}), time_share: J_(a.time_share, {}), history: J_(a.history, []) }); }
function asgFor_(onbId) { return readAll_('Role_Assignments').filter(a => a.onb_id === onbId && a.status !== 'SUPERSEDED').map(asgView_); }

/** Create or revise an assignment. A revision keeps the earlier version (SUPERSEDED) with its dates. */
function asgSave_(ctx, a) {
  govHr_(ctx);
  const o = onbRow_(a.onb_id), type = ASG_TYPES.indexOf(String(a.asg_type)) >= 0 ? a.asg_type : 'ADDITIONAL';
  const ch = a.charter_id ? findById_('Position_Charters', a.charter_id) : null;
  if (a.charter_id && !ch) throw new Error('Charter not found.');
  return withLock_(() => {
    const prev = a.asg_id ? findById_('Role_Assignments', a.asg_id) : null;
    if (type === 'PRIMARY' && !prev && readAll_('Role_Assignments').some(x => x.onb_id === o.onb_id && x.asg_type === 'PRIMARY' && x.status !== 'SUPERSEDED' && x.status !== 'ENDED'))
      throw new Error('This employee already has a primary designation. Revise it, or add an additional responsibility.');
    const row = { asg_id: 'ASG-' + uid_('').slice(0, 8), root_id: prev ? prev.root_id : '', version: prev ? num_(prev.version) + 1 : 1, onb_id: o.onb_id, employee_name: o.subject_name,
      asg_type: type, title: str_(a.title, 200) || (ch ? ch.designation : ''), charter_id: ch ? ch.charter_id : '', charter_version: ch ? ch.version : '', reports_to: str_(a.reports_to, 200),
      portfolio: JSON.stringify(a.portfolio || {}), time_share: JSON.stringify(a.time_share || {}), time_share_status: a.time_share && Object.keys(a.time_share).length ? 'PROPOSED' : '',
      effective_from: str_(a.effective_from, 10), effective_to: str_(a.effective_to, 10), status: 'DRAFT', created_by: ctx.email, created_at: now_(), approved_by: '', approved_at: '',
      history: JSON.stringify([{ at: now_(), by: ctx.email, action: prev ? 'REVISED' : 'CREATED', note: str_(a.note, 300) }]) };
    row.root_id = row.root_id || row.asg_id;
    if (prev) writeRow_('Role_Assignments', prev, { status: 'SUPERSEDED', effective_to: row.effective_from || today_() });
    append_('Role_Assignments', row);
    audit_(ctx, prev ? 'ASSIGNMENT_REVISED' : 'ASSIGNMENT_CREATED', 'Role_Assignments', row.asg_id, o.req_id, 'asg_type', prev ? prev.version : '', type + ' v' + row.version, row.title);
    return asgFor_(o.onb_id);
  });
}
/** Reporting authority / MD validates the assignment (and the time split, if proposed). */
function asgApprove_(ctx, asgId, a) {
  govHr_(ctx);
  return withLock_(() => {
    const r = findById_('Role_Assignments', asgId); if (!r) throw new Error('Assignment not found.');
    const by = str_(a && a.validated_by, 200); if (!by) throw new Error('Record who validated it (e.g. "Mr. Virendra Pal, MD – email of 10-Dec-2026").');
    const h = J_(r.history, []); h.push({ at: now_(), by: ctx.email, action: 'VALIDATED', note: by + (a.evidence ? ' · ' + str_(a.evidence, 300) : '') });
    const ts = J_(r.time_share, {}); if (str_(a.time_split)) ts.validated = str_(a.time_split, 300);
    writeRow_('Role_Assignments', r, { status: 'APPROVED', approved_by: by, approved_at: now_(), time_share: JSON.stringify(ts), time_share_status: ts.validated ? 'VALIDATED' : (r.time_share_status ? 'PROPOSED – not validated' : ''), history: JSON.stringify(h) });
    audit_(ctx, 'ASSIGNMENT_VALIDATED', 'Role_Assignments', asgId, '', 'status', r.status, 'APPROVED', by);
    return asgFor_(r.onb_id);
  });
}

/** Gemini: propose a consolidated view across an employee's assignments (overlaps, conflicts, workload, time split). Draft only. */
function asgAnalyse_(ctx, onbId) {
  govHr_(ctx);
  if (!settingBool_('AI_ENABLED')) throw new Error('AI help is switched off by Admin.');
  const o = onbRow_(onbId), list = asgFor_(onbId);
  if (list.length < 1) throw new Error('Add the primary designation and any additional responsibilities first.');
  const prompt = aiContext_() + '\n\nAnalyse the combined responsibilities of one employee. Do not create new designations. Identify overlaps, dependencies, conflicting expectations, workload risks, ' +
    'and propose (as an editable recommendation for the Managing Director/reporting authority to validate) a time allocation and a priority rule between portfolios. Distinguish primary, additional, shared and support accountability, decision authority and escalation. ' +
    'Use only the data given; no personal data.\nEmployee: ' + o.designation + ' · ' + o.department + '\nAssignments: ' + JSON.stringify(list.map(a => ({ type: a.asg_type, title: a.title, reports_to: a.reports_to, portfolio: a.portfolio }))).slice(0, 12000) +
    '\nAnswer ONLY JSON: {"overlaps":[""],"conflicts":[""],"workload_risks":[""],"time_split":[{"portfolio":"","percent":0,"rationale":""}],"priority_rule":"","accountability":[{"area":"","type":"PRIMARY|ADDITIONAL|SHARED|SUPPORT","decision_authority":"","escalation":""}]}';
  const out = gemini_(ctx, prompt, 0.3).out || {};
  audit_(ctx, 'ASSIGNMENT_AI_ANALYSIS', 'Onboarding', onbId, o.req_id, 'ai', '', 'proposal', JSON.stringify(out.time_split || []).slice(0, 300));
  return out;
}

/** Employee-specific addendum HTML: KRA scorecard across all assignments + additional responsibility schedules + authority matrix. */
