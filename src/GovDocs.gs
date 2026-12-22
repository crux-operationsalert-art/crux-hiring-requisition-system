/**
 * GovDocs.gs — the consolidated employment document (one Appointment Letter with Annexures A–F) and the consolidated
 * internal HR file, written in DocRender markup so they get the Company letterhead, logo, CIN, page numbers, an editable
 * Word file and a PDF. Plus the 10-point document audit: a document is FINAL only at 10/10.
 *
 * Structure follows Indian practice and the OSH Code (Central) Rules 2026, Rule 6 (appointment letter particulars: designation,
 * skill category, nature of employment, date of joining, wages, social security, nature of duties, maternity benefit for women),
 * the Code on Wages (wage payment by the 7th; full and final within two working days of separation), the Code on Social Security
 * (PF, ESI, gratuity, maternity), the DPDP Act 2023, and the Company Policy (June 2026).
 */
var GOV_DOC_TYPES = [
  ['APPOINTMENT_PACK', 'EMPLOYEE', 'Appointment Letter with Annexures A–F'],
  ['INTERNAL_FILE', 'INTERNAL', 'Internal HR File – override, payroll validation, decisions and audit trail'],
  ['JOB_DESCRIPTION', 'EMPLOYEE', 'Job Description'],
  ['SOP', 'EMPLOYEE', 'Standard Operating Procedure'],
  ['CNDA', 'EMPLOYEE', 'Confidentiality, Non-Disclosure, Non-Use and Fidelity Agreement and Undertaking'],
  ['ASSET_FORM', 'EMPLOYEE', 'Asset Issue Form']
];
var COMPANY_POLICY_SECTIONS_ = ['Code of Conduct and Company Policy', 'Office Working Hours & Lunch Break', 'Equal Opportunity', 'Anti-Harassment', 'Sexual Harassment (POSH)', 'Data Management',
  'Termination, Resignation and Exit', 'Leave', 'Work From Home', 'Rewards and Recognition', 'Domestic Travel Reward', 'Health and Safety', 'Drug and Alcohol', 'Fraud',
  'Employee Grievance Redressal', 'Employee Transfer', 'Travel', 'Hiring'];
var KPI_BANDS_TEXT = 'Scoring bands (unless a KPI states otherwise): 5 – Outstanding (≥110% of target, or the "lower is better" equivalent); 4 – Exceeds (100–109%); 3 – Meets (90–99%); ' +
  '2 – Needs improvement (75–89%); 1 – Unsatisfactory (<75%). Anchors follow the Company Reward policy (business ≥110%, collections ≥100%). The overall score is the weight-averaged KPI score.';

function gm_(v) { return String(v === undefined || v === null ? '' : v).replace(/\|/g, '/').replace(/\n+/g, ' ').trim(); }
function money_(n) { const v = Math.round(Number(n || 0) * 100) / 100; return '₹ ' + v.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: v % 1 ? 2 : 0 }); }
function salut_(o) { return o.gender === 'F' ? 'Ms.' : o.gender === 'M' ? 'Mr.' : ''; }
function pend_(v, label, final) { return str_(v) ? gm_(v) : (final ? '—' : '[PENDING: ' + label + ']'); }
function govCompanyPolicy_() { return readAll_('Policy_Library').filter(p => p.status === 'APPROVED' && p.file_id).sort((a, b) => String(b.effective_date).localeCompare(String(a.effective_date)))[0] || null; }
function govRef_(o, ver) { return 'CRUX/HR/APPT/' + String(o.joining_date || today_()).slice(0, 4) + '/' + String(o.onb_id).replace('ONB-', '') + '/v' + ver; }
function charterSec_(c, n) { const d = c ? J_(c.content, {}) : {}; return ((d.sections || []).find(x => x.no === String(n)) || {}).body || ''; }
function kpiTarget_(k, desig) {
  if (str_(k.target) && !/^pending/i.test(k.target)) return k.target;
  if (/revenue vs target/i.test(k.kpi)) return 'Approved monthly branch business target (set by the Zonal Manager; Live Zonewise Tracker)';
  if (/DSO/i.test(k.kpi)) return 'Within the DSO norm notified by Finance for the branch';
  if (/aged receivables/i.test(k.kpi)) return 'Collections ≥100% of billing due (Reward policy); nil avoidable aged receivables';
  if (/budget variance/i.test(k.kpi)) return 'Expenditure within approved budget (variance ≤ 0%)';
  if (/reconciliation/i.test(k.kpi)) return 'Reconciled and signed off by the due date every month';
  if (/confidential/i.test(k.kpi)) return 'Zero breaches';
  if (/attrition/i.test(k.kpi)) return 'Zero regrettable exits';
  return 'As notified in writing by the reporting authority for the review cycle';
}

/* ---------------- employee particulars, signatory, time split ---------------- */
function govPart_(o) { return J_(o.particulars, {}) || {}; }
function govAge_(dob, on) { const a = String(dob).split('-').map(Number), b = String(on || today_()).split('-').map(Number); let y = b[0] - a[0]; if (b[1] < a[1] || (b[1] === a[1] && b[2] < a[2])) y--; return y; }
function govCleanParticulars_(o, v) {
  const out = Object.assign({}, govPart_(o)); v = v || {};
  if (v.dob !== undefined) { const d = str_(v.dob); if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('Date of birth must be YYYY-MM-DD.');
    if (d) { const age = govAge_(d, o.joining_date); if (age < 18 || age > 75) throw new Error('Date of birth gives an age of ' + age + ' at joining – check it.'); } out.dob = d; }
  if (v.aadhaar_last4 !== undefined) { const x = String(v.aadhaar_last4).replace(/\s/g, ''); if (x && !/^\d{4}$/.test(x)) throw new Error('Enter only the last four digits of the Aadhaar number – the full number is never recorded.'); out.aadhaar_last4 = x; }
  if (v.uan !== undefined) { const x = String(v.uan).replace(/\s/g, ''); if (x && !/^\d{12}$/.test(x)) throw new Error('UAN is a 12-digit number.'); out.uan = x; }
  if (v.uan_na !== undefined) out.uan_na = v.uan_na === true || v.uan_na === 'true';
  ['mobile', 'perm_address', 'curr_address', 'emergency', 'prev_employer', 'lwd_prev', 'relation', 'pan', 'level', 'area', 'delegated', 'signing_place', 'interim_office', 'skill'].forEach(k => { if (v[k] !== undefined) out[k] = str_(v[k], 300); });
  if (v.personal_device !== undefined) out.personal_device = v.personal_device === 'YES' || v.personal_device === true ? 'YES' : 'NO';
  if (v.tier !== undefined) out.tier = /^T[1-4]$/.test(v.tier) ? v.tier : '';
  if (out.pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(String(out.pan).toUpperCase())) throw new Error('PAN must look like ABCDE1234F.'); if (out.pan) out.pan = String(out.pan).toUpperCase();
  ['curr_address', 'perm_address'].forEach(k => { if (out[k]) out[k] = kitAddress_(out[k]); });
  if (out.mobile && !/^\+?[\d][\d\s-]{7,16}$/.test(out.mobile)) throw new Error('The mobile number looks wrong.');
  return out;
}
/** Particulars the letter needs that HR has not recorded yet. */
function govPartMissing_(o) {
  const p = govPart_(o);
  return [!p.dob && 'date of birth', !p.aadhaar_last4 && 'Aadhaar (last four digits)', !str_(p.curr_address) && 'current address', !str_(p.perm_address) && 'permanent address', !str_(p.mobile) && 'mobile',
    o.pf_prior_member === 'YES' && !p.uan && !p.uan_na && 'existing UAN'].filter(Boolean);
}
function stripHon_(n) { return String(n || '').replace(/^(mr|ms|mrs|dr|shri|smt)\.?\s+/i, '').trim(); }
function govReportingPerson_(o) { const t = str_(o.reporting_to); if (!t) return null; const i = t.indexOf(','); return { name: stripHon_(i > 0 ? t.slice(0, i) : t), designation: i > 0 ? t.slice(i + 1).trim() : '', email: o.reporting_to_email || '', source: 'REPORTING' }; }
function govHrSignatory_() { const lh = letterhead_(); return lh.signName ? { id: 'HR', name: stripHon_(lh.signName), designation: lh.signDesig || '', file_id: setting_('DOC_SIGN_FILE_ID') || '', source: 'HR' } : null; }
/** Who signs for the Company: the choice recorded for this employee, else the reporting authority, else the HR authorised signatory. */
/** Spec §2: the Company signs through its authorised signatory (Settings). A choice recorded for the employee (with a designation) wins; the reporting authority is the last fallback. */
function govSignatory_(o) { return sigEffective_(govSignatoryChosen_(o)); }
function govSignatoryChosen_(o) { const s = J_(o.signatory, {}); if (s && s.source === 'HR') { const h0 = govHrSignatory_(); if (h0) return h0; } if (s && s.id && s.id !== 'HR') { const l = sigById_(s.id); if (l) return l; } if (s && s.name && s.designation) return s; const h = govHrSignatory_(); if (h && h.designation) return h; const r = govReportingPerson_(o); return r && r.designation ? r : { name: '', designation: '' }; }
function govSignatoryChoice_(o, v) {
  if (v === 'REPORTING') { const r = govReportingPerson_(o); if (!r || !r.designation) throw new Error('Record the reporting authority as "Name, Designation" first.'); return r; }
  if (v === 'HR') { const r = govHrSignatory_(); if (!r) throw new Error('No HR authorised signatory in Settings.'); return r; }
  if (typeof v === 'string' && /^SIG-/.test(v)) { const l = sigById_(v); if (!l) throw new Error('That saved signatory is no longer in the list.'); return l; }
  if (v && typeof v === 'object' && str_(v.name) && str_(v.designation)) return { name: stripHon_(str_(v.name, 120)), designation: str_(v.designation, 120), source: 'OTHER' };
  throw new Error('Choose who signs for the Company.');
}
function govPlace_(o) { return str_(o.location).split(',')[0].trim(); }
/** Share of working time per assignment (needed only when there is an additional responsibility). */
function govSplit_(o) {
  const asg = asgFor_(o.onb_id), extra = asg.filter(a => a.asg_type !== 'PRIMARY'), pct = {};
  asg.forEach(a => { const v = num_((a.time_share || {}).pct); if (v) pct[a.asg_id] = v; });
  if (!extra.length) { asg.forEach(a => { pct[a.asg_id] = 100; }); return { needed: false, ok: true, pct: pct }; }
  return { needed: true, ok: asg.every(a => pct[a.asg_id] > 0) && Math.abs(asg.reduce((s, a) => s + (pct[a.asg_id] || 0), 0) - 100) < 0.6, pct: pct };
}
function govSetSplit_(ctx, o, p, ev) {
  const rows = readAll_('Role_Assignments').filter(a => a.onb_id === o.onb_id && a.status !== 'SUPERSEDED'), ex = rows.filter(a => a.asg_type !== 'PRIMARY');
  if (!ex.length) throw new Error('There is no additional responsibility to split time with.');
  const each = Math.round((100 - p) / ex.length * 10) / 10;
  rows.forEach(r => { const ts = J_(r.time_share, {}) || {}, v = r.asg_type === 'PRIMARY' ? p : each;
    Object.assign(ts, { pct: v, validated: v + '% of working time', validated_by: ctx.email, validated_evidence: ev, validated_at: now_() });
    writeRow_('Role_Assignments', r, { time_share: JSON.stringify(ts), time_share_status: 'VALIDATED' }); });
}

/* ---------------- KPI scorecard: 3–7 KPIs, each at least 10% – KPIs are merged, never dropped ---------------- */
var GOV_DEFAULT_TARGET_ = 'As notified in writing by the reporting authority for the review cycle';
/**
 * Builds the employee's single scorecard. Every KPI from every approved charter is kept as a measured part ("component").
 * 1. If the KPIs already fit (count within the limit and each at least 10%), they are used as they are.
 * 2. Otherwise KPIs of the same KRA are combined into one KPI.
 * 3. While a KPI is under 10% or there are too many, the smallest is combined with the most related one
 *    (shared words in the name, then the same portfolio, then the neighbour, then the smaller weight).
 * Limits: managers / senior roles up to 7 KPIs, individual contributors up to 5.
 */
function govScorecard_(o) {
  const asg = asgFor_(o.onb_id), prim = asg.find(a => a.asg_type === 'PRIMARY'), extra = asg.filter(a => a.asg_type !== 'PRIMARY'), parts = (prim ? [prim] : []).concat(extra), split = govSplit_(o);
  const pc = prim && prim.charter_id ? findById_('Position_Charters', prim.charter_id) : null;
  const senior = /manager|head|lead|avp|\bvp\b|vice president|director|chief|senior management|\bzm\b/i.test(((pc && pc.level) || '') + ' ' + (o.designation || '')), max = senior ? 7 : 5;
  const comps = [], start = [];
  parts.forEach((a, pi) => {
    const c = a.charter_id ? findById_('Position_Charters', a.charter_id) : null, d = designOf_(c);
    if (!d || !(d.kpis || []).length) return;
    // until HR sets the working-time split, the draft uses a provisional 70% / 30% so every KPI still shows a weight
    const prov = a.asg_type === 'PRIMARY' ? 70 : 30 / Math.max(1, parts.length - 1);
    const share = parts.length > 1 ? (split.ok ? (split.pct[a.asg_id] || 0) : prov) : 100, title = a.title.replace(/\s*\(additional responsibility\)/i, '');
    const tot = d.kpis.reduce((s2, k) => s2 + num_(k.weight), 0) || 100;
    const mine = d.kpis.map(k => {
      const ps = (k.parts || []).length ? k.parts : [{ name: k.name, formula: '', share: 100 }], pt = ps.reduce((s2, x) => s2 + num_(x.share), 0) || 100, kw = num_(k.weight) / tot * share;
      const cs = ps.map(x => ({ part: pi, kra: k.name, kpi: x.name || k.name, how: x.formula, src: gm_(k.source) + ' · ' + gm_(k.frequency), w: kw * num_(x.share) / pt, target: x.target || '' }));
      cs.forEach(c2 => comps.push(c2));
      return { part: pi, name: k.name, kra: k.name, comps: cs, w: kw };
    });
    // an additional responsibility whose KPIs would fall under 10% becomes ONE KPI named after it (each measure kept as a part)
    if (a !== prim && mine.some(i => i.w < 9.95)) start.push({ part: pi, name: title, kra: title, comps: mine.reduce((acc, i) => acc.concat(i.comps), []), w: mine.reduce((s2, i) => s2 + i.w, 0) });
    else mine.forEach(i => start.push(i));
  });
  const fits = list => list.length <= max && list.every(i => i.w >= 9.95);
  let items = start;
  if (!fits(items)) {
    const words = t => String(t).toLowerCase().split(/[^a-z]+/).filter(x => x.length > 3 && ['and', 'with', 'support', 'management'].indexOf(x) < 0);
    const rel = (a, b) => words(a.name).filter(x => words(b.name).indexOf(x) >= 0).length;
    let guard = 50;
    while (items.length > 1 && !fits(items) && guard--) {
      let si = 0; items.forEach((it, i) => { if (it.w < items[si].w) si = i; });
      const s = items[si];
      let best = -1, bestKey = null;
      const better = (x, y) => { for (let n = 0; n < x.length; n++) if (x[n] !== y[n]) return x[n] > y[n]; return false; };
      items.forEach((t, i) => { if (i === si) return; const key = [rel(s, t), t.part === s.part ? 1 : 0, -Math.abs(i - si) + (i < si ? 0.1 : 0), -t.w];
        if (!bestKey || better(key, bestKey)) { best = i; bestKey = key; } });
      const t = items[best], first = best < si ? t : s, second = best < si ? s : t;
      const merged = { part: t.part, name: first.name + ' and ' + second.name.charAt(0).toLowerCase() + second.name.slice(1), kra: t.kra, comps: first.comps.concat(second.comps), w: s.w + t.w };
      items.splice(Math.max(si, best), 1); items.splice(Math.min(si, best), 1, merged);
    }
  }
  return { items: items, max: max, senior: senior, kpi_count: comps.length, ok: items.length >= Math.min(3, comps.length) && items.length <= max && items.every(i => i.w >= 9.95) };
}

/* ---------------- the employee document ---------------- */
var GOV_SECTIONS_ = [['7', 'Purpose of the role'], ['8', 'Key responsibilities'], ['9', 'Limits of the role'], ['10', 'Decision rights'], ['11', 'Working relationships'], ['14', 'Reporting and review'], ['19', 'Escalation']];
var GOV_BANDS_TEXT_ = 'Each KPI is scored from 1 to 5 against its target: 5 – Outstanding (110% of target or more); 4 – Exceeds (100–109%); 3 – Meets (90–99%); 2 – Needs improvement (75–89%); 1 – Unsatisfactory (below 75%). ' +
  'Where a lower figure is better, the same bands apply the other way round. Your overall score is the weighted average of the KPI scores, using the weights above.';
var GOV_JURISDICTION_TEXT_ = 'This document is governed by the laws of India. Subject only to any forum that labour law makes mandatory, the courts at Thane and/or Mumbai, Maharashtra alone shall have exclusive jurisdiction over any matter arising out of or in connection with it.';
var GOV_PRECEDENCE_TEXT_ = 'If anything in the documents that make up your employment conflicts, this order applies: (1) applicable law; (2) this letter and its annexures; (3) Company policies and SOPs. ' +
  'Your designation, compensation, probation, notice period and other terms of employment change only in writing by an authorised representative of the Company. The responsibilities and KPIs in Annexure B may be updated in writing as the role develops; such an update does not change your terms of employment.';
function cleanSection_(no, body, d) {
  let b = String(body || '').replace(/^Purpose:\s*/i, '').replace(/\s*Indicative measures:[^\n]*/g, '').replace(/^(\d+)\.(\S)/gm, '$1. $2');
  const nine = String(((d.sections || []).find(s => s.no === '9') || {}).body || '').trim();
  if (no === '10' && nine && b.indexOf(nine) >= 0) b = b.replace(nine, '').trim();
  b = b.replace(/\b(?:the limits in |in )?section 9\b/gi, 'the limits of the role above').replace(/\(?Annexure\s*[–-]\s*KPI matrix\)?/gi, '');
  let lines = b.split('\n').map(x => x.trim()).filter(Boolean);
  if (no === '7') lines = lines.map(x => x.charAt(0).toUpperCase() + x.slice(1));
  else if (lines.length > 1) lines = lines.map(x => /^\d+\.\s/.test(x) || /^-\s/.test(x) ? x : '- ' + x.replace(/^(KRA \d+ – [^:]{3,80}):/, '**$1:**').replace(/^(May decide|Requires prior written approval|No authority[^:]*|Financial limit):/, '**$1:**'));
  return lines;
}
/* ---------------- the internal HR file ---------------- */
function govInternalMarkup_(o, audit) {
  const req = o.req_id ? findById_('Requests', o.req_id) : null, ov = req ? (J_(req.special_instructions, {}) || {}).md_override || {} : {};
  const L = ['**INTERNAL – HR ONLY. Never sent to the employee.**', '', '# Internal HR File', gm_(o.subject_name) + ' · ' + gm_(o.designation) + ' · ' + o.onb_id + ' · prepared ' + longDate_(today_()), ''];
  L.push('## 1. Recruitment and management override', '| Item | Record |', '|---|---|', '| Requisition | ' + gm_(o.req_id) + ' |', '| Hiring source | ' + gm_(o.hiring_source || 'Requisition') + ' |',
    '| Requesting authority | ' + gm_(ov.requesting_authority || o.requesting_authority) + ' |', '| Initiated in the system by | ' + gm_(ov.initiated_by || o.created_by) + ' |', '| Recorded at | ' + gm_(d_(ov.initiated_at || o.created_at)) + ' |',
    '| Reason | ' + gm_(ov.reason || o.override_reason) + ' |', '| Instruction reference | ' + gm_(ov.instruction_ref || o.instruction_ref || 'None attached') + ' |', '| Hiring closure | ' + gm_(req ? req.closure_outcome + ' on ' + d_(req.closed_at) : '') + ' |', '');
  const ap = req ? readAll_('Approvals').filter(x => x.req_id === req.req_id) : [];
  if (ap.length) { L.push('| Stage | Decision | Note |', '|---|---|---|'); ap.forEach(a => L.push('| ' + gm_(a.stage) + ' | ' + gm_(a.decision) + ' | ' + gm_(a.comments).slice(0, 160) + ' |')); L.push(''); }
  L.push('Recruitment approval may be bypassed on management direction. Statutory compliance, compensation validation, consent, identity verification and contractual acceptance are never bypassed.', '');
  L.push('## 2. Decisions and discrepancies', '| Item | Issue | Blocking | Resolution |', '|---|---|---|---|');
  govDisc_(o).forEach(d => L.push('| ' + gm_(d.key) + ' | ' + gm_(d.text).slice(0, 220) + ' | ' + (d.blocking ? 'Yes' : 'No') + ' | ' + gm_(d.resolved ? d.resolution + ' (' + d.resolved_by + ', ' + d_(d.resolved_at) + ')' : 'OPEN') + ' |'));
  L.push('');
  L.push('## 3. Payroll calculation and statutory validation');
  readAll_('Salary_Structures').filter(s => s.onb_id === o.onb_id).sort((a, b) => num_(a.version) - num_(b.version)).forEach(s => {
    const r = J_(s.result, {}), rc = r.reconciliation || {}, inp = J_(s.inputs, {});
    L.push('### Structure v' + s.version + ' – ' + gm_(s.basis) + ' ' + money_(s.amount) + ' – ' + gm_(s.status) + (inp.scenario ? ' – ' + gm_(inp.scenario) : ''));
    L.push('| Item | Annual |', '|---|---|', '| Gross | ' + money_(r.gross_annual) + ' |', '| Employer contributions | ' + money_(rc.employer_cost_annual) + ' |', '| CTC | ' + money_(rc.ctc_annual) + ' |', '| Deductions | ' + money_(rc.deductions_annual) + ' |',
      '| Take-home | ' + money_(rc.take_home_annual) + ' |', '| Statutory wages (Code on Wages) | ' + money_((r.statutory_wages || {}).annual) + ' |', '| Checks | CTC ' + (rc.check_ctc ? 'OK' : 'FAIL') + ' · take-home ' + (rc.check_net ? 'OK' : 'FAIL') + ' · components ' + (rc.check_components ? 'OK' : 'FAIL') + ' |',
      '| Approved by | ' + gm_(s.approved_by ? s.approved_by + ', ' + d_(s.approved_at) : '—') + ' |', '');
    if ((r.rules_used || []).length) { L.push('| Rule | Jurisdiction | Value | From | Status | Source |', '|---|---|---|---|---|---|'); r.rules_used.forEach(x => L.push('| ' + [x.code, x.jurisdiction, JSON.stringify(x.value).slice(0, 60), x.from, x.status, x.source].map(gm_).join(' | ') + ' |')); L.push(''); }
    (r.warnings || []).forEach(w => L.push('- Warning: ' + gm_(w))); (r.assumptions || []).forEach(w => L.push('- Assumption: ' + gm_(w))); L.push('');
  });
  L.push('## 4. Roles and assignments', '| Type | Title | Charter | Status | Validated by |', '|---|---|---|---|---|');
  asgFor_(o.onb_id).forEach(a => L.push('| ' + [a.asg_type, a.title, a.charter_id ? a.charter_id + ' v' + a.charter_version : '—', a.status, a.approved_by].map(gm_).join(' | ') + ' |'));
  L.push('');
  if (audit) { L.push('## 5. Document audit – appointment letter: ' + audit.score + '/10', '| # | Check | Result | Note |', '|---|---|---|---|'); audit.checks.forEach((c, i) => L.push('| ' + (i + 1) + ' | ' + gm_(c.label) + ' | ' + (c.ok ? 'Pass' : 'Fail') + ' | ' + gm_(c.note) + ' |')); L.push(''); }
  L.push('## 6. HR master data and onboarding checklist', '| Field | Value |', '|---|---|', '| Employee code | ' + gm_(o.employee_code || 'Pending') + ' |', '| Official email | ' + gm_(o.official_email || 'Pending') + ' |', '| Personal email | ' + gm_(o.personal_email || 'Pending') + ' |',
    '| Reporting authority | ' + gm_(o.reporting_to || 'Pending') + ' |', '| Work state | ' + gm_(o.work_state) + ' |', '| PF membership history | ' + gm_(o.pf_prior_member || 'Pending') + ' |', '| Onboarding progress | ' + num_(o.percent) + '% |', '| Statutory & HR records | ' + gm_(o.stage_records || 'Pending') + ' |', '');
  const log = readAll_('Activity_Log').filter(l => l.entity_id === o.onb_id || (o.req_id && l.req_id === o.req_id)).slice(-60);
  L.push('## 7. Audit trail (latest 60 entries)', '| When | Who | Action | Change |', '|---|---|---|---|');
  log.forEach(l => L.push('| ' + gm_(d_(l.at)) + ' | ' + gm_(l.actor_email) + ' | ' + gm_(l.action) + ' | ' + gm_((l.field || '') + ': ' + String(l.old_value || '').slice(0, 40) + ' → ' + String(l.new_value || '').slice(0, 40)) + ' |'));
  return L.join('\n');
}

/* ---------------- Document library audit (templates and clauses awaiting approval) ---------------- */
function tplAuditChecks_(t) {
  const b = String(t.body || ''), lines = b.split('\n');
  const unknown = (b.match(/\{\{([\w.]+)\}\}/g) || []).map(x => x.slice(2, -2)).filter(k => !DOC_FIELDS[k] && !/^(doc|company|signatory|table|ai)\./.test(k));
  const clauses = (b.match(/\[\[CLAUSE:(\w+)\]\]/g) || []).map(m => m.slice(9, -2)), missingClause = clauses.filter(k => !clauseCurrent_(k));
  const tables = []; let cur = null; lines.forEach(l => { if (/^\|.*\|$/.test(l.trim())) { if (/^\|[\s:\-|]+\|$/.test(l.trim())) return; (cur = cur || []).push(l.trim().split('|').length); } else if (cur) { tables.push(cur); cur = null; } }); if (cur) tables.push(cur);
  const C = [
    ['Body present and substantive', b.trim().length >= 200],
    ['Document title present', /^#\s+\S/m.test(b)],
    ['All placeholders are known fields', !unknown.length, unknown.join(', ')],
    ['All referenced clauses exist', !missingClause.length, missingClause.join(', ')],
    ['Signature or acknowledgement block present (letters and agreements)', /\[\[(SIGN|ACK):/.test(b) || /CHECKLIST|REGISTER|NOTE|FORM$/i.test(t.doc_type)],
    ['No drafting markers (TODO, TBD, XXX, lorem)', !/\b(TODO|TBD|XXX|lorem ipsum)\b/i.test(b)],
    ['Bold markers balanced', ((b.match(/\*\*/g) || []).length % 2) === 0],
    ['No empty headings', !lines.some(l => /^#{1,3}\s*$/.test(l.trim()))],
    ['Tables well formed (same number of columns in each row)', tables.every(tb => tb.every(n => n === tb[0]))],
    ['Issued on the Company letterhead with legal identity', !!(letterhead_().legal && letterhead_().address)]
  ];
  return C.map(c => ({ label: c[0], ok: !!c[1], note: c[1] ? '' : c[2] || '' }));
}
function clauseAuditChecks_(c) {
  const x = String(c.text || '');
  return [['Text present', x.trim().length >= 40], ['No drafting markers', !/\b(TODO|TBD|XXX|lorem ipsum)\b/i.test(x)], ['Bold markers balanced', ((x.match(/\*\*/g) || []).length % 2) === 0],
    ['Placeholders known', !(x.match(/\{\{([\w.]+)\}\}/g) || []).map(k => k.slice(2, -2)).some(k => !DOC_FIELDS[k] && !/^(doc|company|signatory|table|ai)\./.test(k))]].map(z => ({ label: z[0], ok: !!z[1] }));
}
/** Audit every PROPOSED template/clause; with approve=true approve each one that passes every check (clauses first). */
function govLibraryAudit_(ctx, approve, note) {
  requireRole_(ctx, ['ADMIN']);
  const out = { clauses: [], templates: [] };
  const keys = {}; readAll_('Doc_Clauses').forEach(c => keys[String(c.clause_key).split('@')[0]] = 1);
  Object.keys(keys).forEach(k => { const c = clauseCurrent_(k); if (!c || c.status === 'APPROVED') return; const ch = clauseAuditChecks_(c), pass = ch.every(z => z.ok);
    if (approve && pass) { clauseApprove_(ctx, k); audit_(ctx, 'LIBRARY_AUDIT_APPROVED', 'Doc_Clauses', k, '', 'audit', '', ch.length + '/' + ch.length, str_(note, 300)); }
    out.clauses.push({ key: k, score: ch.filter(z => z.ok).length + '/' + ch.length, approved: approve && pass, failed: ch.filter(z => !z.ok).map(z => z.label) }); });
  readAll_('Doc_Templates').filter(t => bool_(t.is_current) && t.status !== 'APPROVED').forEach(t => { const ch = tplAuditChecks_(t), pass = ch.every(z => z.ok);
    let ok = false; if (approve && pass) { try { tplApprove_(ctx, t.tpl_id); ok = true; audit_(ctx, 'LIBRARY_AUDIT_APPROVED', 'Doc_Templates', t.tpl_id, '', 'audit', '', '10/10', str_(note, 300)); } catch (e) { ch.push({ label: e.message, ok: false }); } }
    out.templates.push({ tpl_id: t.tpl_id, doc_type: t.doc_type, score: ch.filter(z => z.ok).length + '/10', approved: ok, failed: ch.filter(z => !z.ok).map(z => z.label + (z.note ? ' (' + z.note + ')' : '')) }); });
  return out;
}
