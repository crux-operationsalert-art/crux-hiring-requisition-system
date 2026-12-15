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
  ['JOB_DESCRIPTION', 'EMPLOYEE', 'Job Description']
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
  ['mobile', 'perm_address', 'curr_address', 'emergency', 'prev_employer'].forEach(k => { if (v[k] !== undefined) out[k] = str_(v[k], 300); });
  if (out.mobile && !/^\+?[\d][\d\s-]{7,16}$/.test(out.mobile)) throw new Error('The mobile number looks wrong.');
  return out;
}
/** Particulars the letter needs that HR has not recorded yet. */
function govPartMissing_(o) {
  const p = govPart_(o);
  return [!p.dob && 'date of birth', !p.aadhaar_last4 && 'Aadhaar (last four digits)', o.pf_prior_member === 'YES' && !p.uan && !p.uan_na && 'existing UAN'].filter(Boolean);
}
function stripHon_(n) { return String(n || '').replace(/^(mr|ms|mrs|dr|shri|smt)\.?\s+/i, '').trim(); }
function govReportingPerson_(o) { const t = str_(o.reporting_to); if (!t) return null; const i = t.indexOf(','); return { name: stripHon_(i > 0 ? t.slice(0, i) : t), designation: i > 0 ? t.slice(i + 1).trim() : '', email: o.reporting_to_email || '', source: 'REPORTING' }; }
function govHrSignatory_() { const lh = letterhead_(); return lh.signName ? { name: stripHon_(lh.signName), designation: lh.signDesig || '', source: 'HR' } : null; }
/** Who signs for the Company: the choice recorded for this employee, else the reporting authority, else the HR authorised signatory. */
function govSignatory_(o) { const s = J_(o.signatory, {}); if (s && s.name) return s; const r = govReportingPerson_(o); return r && r.designation ? r : (govHrSignatory_() || { name: '', designation: '' }); }
function govSignatoryChoice_(o, v) {
  if (v === 'REPORTING') { const r = govReportingPerson_(o); if (!r || !r.designation) throw new Error('Record the reporting authority as "Name, Designation" first.'); return r; }
  if (v === 'HR') { const r = govHrSignatory_(); if (!r) throw new Error('No HR authorised signatory in Settings.'); return r; }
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
  const comps = [];
  parts.forEach((a, pi) => {
    const c = a.charter_id ? findById_('Position_Charters', a.charter_id) : null, d = c ? J_(c.content, {}) : {}, k = (d.annexures || []).filter(x => x.kpis).reduce((acc, x) => acc.concat(x.kpis), []);
    if (!k.length) return;
    // until HR sets the working-time split, the draft uses a provisional 70% / 30% so every KPI still shows a weight
    const prov = a.asg_type === 'PRIMARY' ? 70 : 30 / Math.max(1, parts.length - 1);
    const share = parts.length > 1 ? (split.ok ? (split.pct[a.asg_id] || 0) : prov) : 100, title = a.title.replace(/\s*\(additional responsibility\)/i, '');
    let w = k.map(x => num_(x.weight_proposed || x.weight)), tot = w.reduce((s, v) => s + v, 0); if (!tot) { w = k.map(() => 100 / k.length); tot = 100; }
    k.forEach((x, j) => comps.push({ part: pi, kra: a === prim ? x.kra : title, kpi: x.kpi, how: x.formula, src: gm_(x.source) + ' · ' + gm_(x.frequency), w: w[j] / tot * share, target: kpiTarget_(x, a.title) }));
  });
  const fits = list => list.length <= max && list.every(i => i.w >= 9.95);
  let items = comps.map(c => ({ part: c.part, name: c.kpi, kra: c.kra, comps: [c], w: c.w }));
  if (!fits(items)) {
    items = [];
    comps.forEach(c => { let it = items.find(i => i.part === c.part && i.kra === c.kra); if (!it) items.push(it = { part: c.part, name: c.kra, kra: c.kra, comps: [], w: 0 }); it.comps.push(c); it.w += c.w; });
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
function govAppointmentMarkup_(o, final, ver) {
  const t0 = govTerms_(o), t = {}; Object.keys(t0).forEach(k => { t[k] = final && t0.confirmed_by && typeof t0[k] === 'string' ? t0[k].replace(/\s*\(proposed\)/gi, '') : t0[k]; });
  const lh = letterhead_(), legal = lh.legal || 'Crux Risk Management Private Limited', issue = longDate_(today_()), doj = longDate_(o.joining_date), P = govPart_(o);
  const sal = salCurrent_(o.onb_id), r = sal ? J_(sal.result, {}) : null;
  const asg = asgFor_(o.onb_id), prim = asg.find(a => a.asg_type === 'PRIMARY'), extra = asg.filter(a => a.asg_type !== 'PRIMARY');
  const pc = prim && prim.charter_id ? findById_('Position_Charters', prim.charter_id) : null, pol = govCompanyPolicy_(), split = govSplit_(o);
  const past = o.joining_date && o.joining_date < today_(), F = o.gender === 'F', name = o.subject_name, sal_ = salut_(o), place = govPlace_(o);
  const pfOn = r && r.pf && r.pf.applies, esiOn = r && r.esi && r.esi.covered, tdsOn = !r || (r.options || {}).tds_deduct !== 'NO';
  const basisWord = { CTC: 'annual Cost to Company (CTC)', GROSS: 'annual gross salary', NET: 'annual take-home' }[o.comp_basis] || 'annual compensation';
  const probation = String(t.probation || '').split(';')[0].trim(), hours = String(t.hours || 'Monday to Saturday, 10:00 AM to 7:00 PM');
  const L = [];
  if (!final) L.push('**DRAFT – NOT FOR ISSUE.** Items marked [PENDING] must be completed and the document must pass the 10-point audit before issue.', '');
  L.push('| Reference | ' + govRef_(o, ver) + ' |', '| Date of issue | ' + issue + ' |', '| Effective date of joining | ' + pend_(doj, 'effective joining date', final) + ' |', '');
  L.push('To,', '**' + (sal_ ? sal_ + ' ' : '') + name + '**');
  if (P.curr_address || P.perm_address) L.push(gm_(P.curr_address || P.perm_address));
  L.push('Email: ' + pend_(o.issue_email || o.personal_email || o.official_email, 'email', final), '');
  L.push('# Appointment Letter', '**Subject: Appointment as ' + o.designation + ', ' + (o.location || '') + '**', '');
  L.push('Dear ' + (sal_ ? sal_ + ' ' : '') + name + ',', '');
  L.push(past ? 'This letter records your appointment with ' + legal + ' (the "Company") as **' + o.designation + '** with effect from **' + pend_(doj, 'joining date', final) + '**, the date on which you joined. It is issued on ' + issue +
    ' and records the terms of the employment that began on that date. The terms below, with Annexures A to F, are your complete terms of employment.'
    : 'We are pleased to appoint you with ' + legal + ' (the "Company") as **' + o.designation + '** with effect from **' + pend_(doj, 'joining date', final) + '**, on the terms below. Annexures A to F form part of this letter.', '');
  L.push('## 1. Appointment and position');
  L.push('| Designation | ' + gm_(o.designation) + ' |', '| Department | ' + gm_(o.department) + ' |', '| Level | ' + gm_(pc ? pc.level : '') + ' |', '| Category of skill | Highly skilled (managerial / professional) |',
    '| Nature of employment | Regular (permanent), full-time' + (o.employment_type && !/full/i.test(o.employment_type) ? ' – ' + gm_(o.employment_type) : '') + ' |', '| Place of work | ' + gm_(o.location) + ' |',
    '| Reporting authority | ' + pend_(o.reporting_to, 'reporting authority', final) + ' |', '| Date of joining | ' + pend_(doj, 'joining date', final) + ' |', '');
  if (extra.length) L.push('In addition to your designation you will handle the following responsibility. It is not a second designation and does not change your grade or compensation: **' + extra.map(a => a.title.replace(/\s*\(additional responsibility\)/i, '')).join('; ') + '**.', '');
  L.push('## 2. Duties and responsibilities');
  const purpose = cleanSection_('7', charterSec_(pc, 7), {}).join(' ');
  if (purpose) L.push('The purpose of your role is ' + purpose.replace(/^to\s/i, 'to ').replace(/\.$/, '') + '.', '');
  L.push('Your responsibilities, decision rights and the KPIs on which your performance is reviewed are set out in Annexure B. They are the standard expectations of the designation of ' + o.designation + ', may change as business requirements change, and will be updated in writing by your reporting manager. You will also carry out other duties of a similar nature that the Company reasonably assigns.', '');
  L.push('## 3. Probation and confirmation');
  L.push('You will be on probation for ' + pend_(probation, 'probation period', final) + '. The Company may extend probation in writing. Your employment is confirmed only by a written confirmation from the Company.', '');
  L.push('## 4. Compensation');
  const others = r ? [o.comp_basis !== 'GROSS' ? 'annual gross salary ' + money_(r.gross_annual) : '', o.comp_basis !== 'CTC' ? 'annual CTC ' + money_(r.reconciliation.ctc_annual) : ''].filter(Boolean).join('; ') : '';
  L.push('Your ' + basisWord + ' is **' + (o.comp_basis === 'CONFLICT' || !o.comp_amount ? pend_('', 'compensation basis and amount', final) : money_(o.comp_amount)) + '**' + (others ? ' (' + others + ')' : '') +
    '. The component-wise structure, employer contributions, deductions and estimated take-home are in Annexure A. Salary is paid monthly by bank transfer, before the expiry of the seventh day of the following month as required by the Code on Wages, 2019, after statutory and authorised deductions.', '');
  L.push('## 5. Statutory benefits and deductions');
  L.push('- **Provident Fund:** ' + (pfOn ? 'applicable. Employee and employer contributions are made as shown in Annexure A; both shares form part of your CTC.' : 'not applicable at joining (wages above the statutory ceiling and no earlier PF membership, as declared). You will be enrolled if the law requires it.'));
  L.push('- **Employees\' State Insurance:** ' + (esiOn ? 'applicable.' : 'not applicable (gross wages above the ESI wage ceiling).'));
  L.push('- **Gratuity:** payable under the Code on Social Security, 2020 on eligibility at separation' + (r && r.options && r.options.gratuity_in_ctc ? ' (provision included in CTC)' : ' (not part of CTC)') + '.');
  L.push('- **Bonus:** under the Code on Wages, 2019 where you are eligible.');
  if (F) L.push('- **Maternity benefit:** you are entitled to maternity benefit under Chapter VI of the Code on Social Security, 2020, including paid maternity leave as provided there.');
  L.push('- **Professional Tax:** deducted as applicable in ' + ({ KA: 'Karnataka', MH: 'Maharashtra' }[o.work_state] || 'the State of work') + '.');
  L.push('- **Income tax (TDS):** ' + (tdsOn ? 'deducted monthly on the basis of your declarations and the tax regime you choose.' : 'not deducted at source at present, on the basis of your declarations. You must inform HR immediately if your income or tax position changes, so that tax can be deducted as the law requires.'), '');
  L.push('## 6. Working hours, weekly off and attendance');
  L.push(hours.replace(/\.$/, '') + (/(lunch|meal|rest)/i.test(hours) ? '' : ', with a lunch break') + ', as set out in the Company Policy (Office Working Hours & Lunch Break). Weekly off: ' + (t.weekly_off || 'Sunday') + '. Attendance is recorded as per Company process; any deviation from working hours must be approved by your reporting authority.', '');
  L.push('## 7. Leave and holidays');
  L.push('- Paid Leave: ' + (t.leave_el || '15 days per year; carry-forward up to 45 days; unavailed leave encashable at the end of service') + '.');
  L.push('- Casual Leave: ' + (t.leave_slcl || '7 days per year') + '.');
  L.push('- Bereavement leave: 3 days with pay; compensatory off for approved work on weekly offs or holidays; public holidays as per the annual holiday list for your location.', 'Leave is applied for and approved under the Leave Policy. Nothing in this letter reduces any leave entitlement provided by law.', '');
  L.push('## 8. Place of work, transfer and travel');
  L.push('Your place of work is ' + gm_(o.location) + (o.notes && /pune/i.test(o.notes) ? ' (initial reporting from the Pune office during the transition, as instructed by Management)' : '') + '. The Company may transfer you to another office or branch under the Employee Transfer Policy with reasonable notice. Official travel is reimbursed under the Travel Policy.', '');
  L.push('## 9. Company policies and code of conduct');
  L.push('You will follow the Company Policy' + (pol ? ' (version ' + gm_(pol.version) + ', effective ' + longDate_(pol.effective_date) + ', enclosed)' : '') + ' and the rules, SOPs and instructions issued under it, as amended from time to time. The Company Policy forms part of your terms of employment. Its sections are listed in Annexure D.', '');
  L.push('## 10. Confidentiality and data protection');
  L.push('You will keep confidential all non-public information about the Company, its clients, borrowers, partners and employees, use it only for authorised work, and return or securely delete it when asked or on separation. You will handle personal data only as permitted under the Digital Personal Data Protection Act, 2023 and the Data Management Policy, and report any breach immediately. This obligation continues after your employment ends.', '');
  L.push('## 11. Intellectual property');
  L.push('Work product you create in the course of your employment, or using Company time, resources or information, belongs to the Company to the extent permitted by law. You will disclose it and sign reasonable documents to record the Company\'s rights.', '');
  L.push('## 12. Conflict of interest and outside engagement');
  L.push('You will work exclusively for the Company and will not take up other employment, business or paid engagement without written approval. You will declare any actual or potential conflict of interest (Annexure D) and will not offer or accept bribes, kickbacks or improper gifts.', '');
  L.push('## 13. Company property, IT systems and AI tools');
  L.push('Company assets, devices, systems and accounts are for official use. You will protect passwords, use only approved systems, and not enter confidential, personal or client data into public AI tools without written approval.', '');
  L.push('Assets issued to you – for example a laptop or other device, ID or access card, SIM, data card, documents, files, tools and any other Company property – are recorded by HR/Administration when they are handed over and remain the property of the Company. You will:');
  L.push('- keep them safe and in good working order, use them only for official work and as per Company policy, and not lend, transfer, alter, repair or install unapproved software on them;');
  L.push('- report any loss, theft or damage to your reporting manager and HR immediately, in writing (and to the police where theft is involved);');
  L.push('- return every asset, with its accessories, data, passwords and access, in the condition in which it was issued (normal wear and tear excepted) whenever the Company asks, on transfer, and in any case on or before your last working day.');
  L.push('Your no-dues clearance and full and final settlement are completed only after all assets are returned. The cost of an asset that is not returned, or that is lost or damaged through your negligence or default, may be recovered from you, including by deduction from wages where the Code on Wages, 2019 permits and after you have been given an opportunity to explain.', '');
  L.push('## 14. Verification of documents');
  L.push('Your employment is subject to satisfactory verification of identity, qualifications, previous employment and the documents in Annexure E. Any material misrepresentation or concealment may lead to action, including termination, under the Company Policy and applicable law.', '');
  L.push('## 15. Notice period and separation');
  L.push('During probation either party may end employment with ' + pend_(t.notice_probation, 'notice during probation', final) + '. After confirmation the notice period is ' + pend_(String(t.notice_confirmed || '').replace(/^One/, 'one'), 'notice after confirmation', final) +
    '. The Company may accept salary in lieu of notice or relieve you earlier. You will complete a documented handover. Full and final settlement is paid within two working days of separation as required by the Code on Wages, 2019, subject to recovery of Company dues as permitted by law.', '');
  L.push('## 16. Conduct and disciplinary action');
  L.push('Misconduct, fraud, negligence or violation of Company policies may lead to disciplinary action, including termination, after a fair process under the Company Policy and applicable standing orders.', '');
  L.push('## 17. Grievance redressal and prevention of sexual harassment');
  L.push('You may raise a grievance under the Employee Grievance Redressal Policy. Complaints of sexual harassment are dealt with by the Internal Committee under the Sexual Harassment of Women at Workplace (Prevention, Prohibition and Redressal) Act, 2013 and the POSH Policy.', '');
  L.push('## 18. Non-solicitation');
  L.push('During your employment, and afterwards, you will not use the Company\'s confidential information to solicit its clients or employees. No restraint on your right to take up any lawful profession after separation is intended or imposed.', '');
  L.push('## 19. Order of precedence and changes');
  L.push(GOV_PRECEDENCE_TEXT_, '');
  L.push('## 20. Governing law and jurisdiction');
  L.push(GOV_JURISDICTION_TEXT_.replace('This document is', 'This appointment, its annexures and the Company Policies, SOPs and Code of Conduct as they apply to you are').replace('in connection with it.', 'in connection with them.') + ' If any term conflicts with applicable law, the law prevails and the remaining terms continue.', '');
  L.push('## 21. Acceptance');
  L.push('Please sign this letter and Annexure F, initial the other pages, and return a copy to HR within seven days, or confirm by reply email to ' + gm_(setting_('HR_EMAIL') || 'hr@cruxindia.co.in') + ' that you accept these terms.', '');
  L.push('**Enclosures:** Annexure A – Compensation Structure · Annexure B – Role, Responsibilities and Performance · Annexure C – Statutory Particulars of Employment · Annexure D – Undertakings and Policy Acknowledgement · Annexure E – Joining Documents and Employee Information · Annexure F – Acceptance · Company Policy' + (pol ? ' (version ' + gm_(pol.version) + ')' : ''), '');
  L.push('We welcome you to ' + legal + ' and wish you success.', '');
  L.push('[[SIGN:COMPANY,EMPLOYEE]]', '');

  /* Annexure A */
  L.push('[[PAGEBREAK]]', '# Annexure A – Compensation Structure', name + ' · ' + o.designation + ' · effective ' + pend_(doj, 'joining date', final), '');
  if (!r) L.push(final ? '' : '[PENDING: salary structure]');
  else {
    L.push('| Component | Monthly | Annual |', '|---|---|---|');
    r.earnings.forEach(e => L.push('| ' + gm_(e.head) + ' | ' + money_(e.monthly) + ' | ' + money_(e.annual) + ' |'));
    L.push('| **A. Gross salary** | **' + money_(r.gross_monthly) + '** | **' + money_(r.gross_annual) + '** |', '');
    L.push('| Employer contributions (part of CTC) | Monthly | Annual |', '|---|---|---|');
    r.employer.filter(x => x.annual).forEach(e => L.push('| ' + gm_(e.head) + ' | ' + money_(e.monthly) + ' | ' + money_(e.annual) + ' |'));
    L.push('| **B. Total employer contributions** | **' + money_(r.reconciliation.employer_cost_annual / 12) + '** | **' + money_(r.reconciliation.employer_cost_annual) + '** |', '');
    L.push('| **Cost to Company (A + B)** | **' + money_(r.reconciliation.ctc_monthly) + '** | **' + money_(r.reconciliation.ctc_annual) + '** |', '');
    L.push('| Employee deductions | Monthly (average) | Annual |', '|---|---|---|');
    r.deductions.filter(x => x.annual).forEach(e => L.push('| ' + gm_(e.head) + ' | ' + money_(e.monthly) + ' | ' + money_(e.annual) + ' |'));
    L.push('| **C. Total deductions** | **' + money_(r.reconciliation.deductions_annual / 12) + '** | **' + money_(r.reconciliation.deductions_annual) + '** |', '');
    L.push('| **Estimated take-home (A − C)** | **' + money_(r.reconciliation.take_home_monthly) + '** | **' + money_(r.reconciliation.take_home_annual) + '** |', '');
    L.push('| Option | Selected |', '|---|---|', '| Provident Fund applicable | ' + (pfOn ? 'Yes' : 'No') + ' |', '| Income tax deducted at source (TDS) | ' + (tdsOn ? 'Yes' : 'No') + ' |',
      '| Gratuity provision within CTC | ' + (r.options && r.options.gratuity_in_ctc ? 'Yes' : 'No – paid on eligibility under law') + ' |', '');
    L.push('Notes: (1) CTC = gross salary + employer PF contribution' + (esiOn ? ' + employer ESI contribution' : '') + '. Your PF and Professional Tax' + (tdsOn ? ' and income tax' : '') + ' are deducted from gross salary; both PF shares form part of CTC. (2) Monthly deductions are averages; Professional Tax is higher in February where the State provides. ' +
      (tdsOn ? '(3) Income tax is estimated under the new tax regime; actual TDS depends on your declarations. ' : '(3) Income tax is not deducted at source, as recorded above; you remain responsible for any tax payable on your income. ') + '(4) Wages for statutory purposes are computed as defined in the Code on Wages, 2019.');
  }

  /* Annexure B */
  L.push('[[PAGEBREAK]]', '# Annexure B – Role, Responsibilities and Performance');
  L.push('The responsibilities, KRAs and KPIs in this annexure are fundamentally the standard expectations of the designation of **' + o.designation + '**' + (extra.length ? ' and of the additional responsibility named below' : '') + '. They may change as business requirements change and will be updated in writing by your reporting manager; such an update does not change your designation, salary or other terms of employment.', '');
  L.push('This annexure sets out what your role is for, what you are responsible for, what you may decide, and how your performance is measured.' + (extra.length ? ' Part 1 covers your designation and Part 2 your additional responsibility; Part ' + (extra.length + 2) + ' is the single scorecard for both.' : ''), '');
  const kpisOf = a => { const c = a.charter_id ? findById_('Position_Charters', a.charter_id) : null, d = c ? J_(c.content, {}) : {}; return { d: d, k: (d.annexures || []).filter(x => x.kpis).reduce((acc, x) => acc.concat(x.kpis), []) }; };
  const parts = (prim ? [prim] : []).concat(extra);
  parts.forEach((a, i) => {
    const d = kpisOf(a).d, share = split.pct[a.asg_id];
    L.push('## ' + (extra.length ? 'Part ' + (i + 1) + ' – ' : '') + (a === prim ? 'Designation: ' : 'Additional responsibility: ') + gm_(a.title.replace(/\s*\(additional responsibility\)/i, '')));
    if (extra.length) L.push((a === prim ? 'Reports to ' : 'For this responsibility you work to ') + gm_(a.reports_to || o.reporting_to || 'your reporting authority') + '. ' + (share ? 'Share of working time: about ' + share + '%. ' : '') +
      (a === prim ? 'This is your first priority unless your reporting authority directs otherwise.' : 'Where this responsibility competes for time with your designation, the priority set by your reporting authority applies.'), '');
    GOV_SECTIONS_.forEach(sx => { const s = (d.sections || []).find(z => z.no === sx[0]); if (!s || !str_(s.body)) return; const lines = cleanSection_(sx[0], s.body, d); if (!lines.length) return;
      L.push('### ' + sx[1]); lines.forEach(x => L.push(x)); L.push(''); });
    (d.annexures || []).filter(x => x.rows && /authority/i.test(x.title)).forEach(x => { L.push('### Authority and approval limits'); x.rows.forEach((row, j) => { L.push('| ' + row.map(gm_).join(' | ') + ' |'); if (!j) L.push('|' + row.map(() => '---').join('|') + '|'); }); L.push(''); });
    (d.annexures || []).filter(x => x.rows && /review|calendar/i.test(x.title)).forEach(x => { L.push('### Review calendar'); x.rows.forEach((row, j) => { L.push('| ' + row.map(gm_).join(' | ') + ' |'); if (!j) L.push('|' + row.map(() => '---').join('|') + '|'); }); L.push(''); });
    (d.annexures || []).filter(x => x.behavioural).forEach(x => { L.push('### Behavioural standards', '| Standard | Measure | Evidence |', '|---|---|---|'); x.behavioural.forEach(b => L.push('| ' + b.map(gm_).join(' | ') + ' |')); L.push(''); });
  });
  if (!prim) L.push(final ? '' : '[PENDING: designation]');
  const card = govScorecard_(o);
  if (card.items.length) {
    const fw = v => String(Math.round(v * 10) / 10), letters = 'abcdefghijklmnopqrstuvwxyz';
    L.push('[[PAGEBREAK]]', '## ' + (extra.length ? 'Part ' + (extra.length + 2) + ' – ' : '') + 'Performance scorecard');
    L.push('Your performance is reviewed on ' + card.items.length + ' KPIs, each carrying at least 10% of the overall score.' + (extra.length ? ' The weights reflect the share of your working time: ' +
      parts.map(a => gm_(a.title.replace(/\s*\(additional responsibility\)/i, '')) + ' ' + Math.round(card.items.filter(i => i.part === parts.indexOf(a)).reduce((t, i) => t + i.w, 0) * 10) / 10 + '%').join(', ') + '.' +
      (split.ok ? '' : ' ' + pend_('', 'working-time split (the weights shown use a provisional 70% / 30%)', final)) : '') +
      (card.items.some(i => i.comps.length > 1) ? ' Where a KPI has several parts, each part is scored on its own and the scores are combined using the percentages in brackets.' : ''), '');
    L.push('| KPI | How it is measured | Source · frequency | Weight |', '|---|---|---|---|');
    card.items.forEach(it => {
      const multi = it.comps.length > 1, tgt = c => c.target && c.target !== GOV_DEFAULT_TARGET_ && String(c.how).toLowerCase().indexOf(String(c.target).toLowerCase()) < 0 ? ' (target: ' + gm_(c.target) + ')' : '';
      const how = multi ? it.comps.map((c, i) => '(' + letters[i] + ') ' + gm_(c.kpi) + ': ' + gm_(c.how) + tgt(c) + ' [' + fw(c.w / it.w * 100) + '%]').join(' ¶ ') : gm_(it.comps[0].how) + tgt(it.comps[0]);
      const src = it.comps.map(c => c.src).filter((v, i, a2) => a2.indexOf(v) === i).join('; ');
      L.push('| **' + gm_(it.name) + '**' + (multi ? '' : (it.name === it.comps[0].kpi ? '' : ' – ' + gm_(it.comps[0].kpi))) + ' | ' + how + ' | ' + src + ' | ' + fw(it.w) + '% |');
    });
    L.push('| **Total** | | | **' + fw(card.items.reduce((s2, x) => s2 + x.w, 0)) + '%** |', '');
    L.push('Targets for each KPI are set in writing by your reporting authority at the start of each review cycle, unless stated above.', '');
    L.push(GOV_BANDS_TEXT_, '');
  }

  /* Annexure C */
  const soc = [pfOn ? 'Provident Fund' : '', esiOn ? 'ESI' : '', 'Gratuity (on eligibility)', 'Bonus (if eligible)', F ? 'Maternity benefit' : ''].filter(Boolean).join(', ');
  L.push('[[PAGEBREAK]]', '# Annexure C – Statutory Particulars of Employment', 'Particulars required in a letter of appointment under the Occupational Safety, Health and Working Conditions Code, 2020 and the Central Rules made under it.', '');
  L.push('| Particular | Detail |', '|---|---|', '| Name of employee | ' + gm_(name) + ' |', '| Date of birth | ' + pend_(longDate_(P.dob), 'date of birth', final) + ' |', '| Gender | ' + pend_({ F: 'Female', M: 'Male' }[o.gender], 'gender', final) + ' |',
    '| Aadhaar (last four digits) | ' + pend_(P.aadhaar_last4 ? 'XXXX XXXX ' + P.aadhaar_last4 : '', 'Aadhaar last four digits', final) + ' |',
    '| UAN | ' + gm_(P.uan || (o.pf_prior_member === 'YES' ? (P.uan_na ? 'Existing UAN to be linked at joining' : pend_('', 'existing UAN', final)) : pfOn ? 'New UAN to be generated on PF enrolment' : 'Not applicable')) + ' |',
    '| Designation | ' + gm_(o.designation) + ' |', '| Category of skill | Highly skilled |', '| Nature of employment | Regular (permanent), full-time |', '| Date of joining | ' + pend_(doj, 'joining date', final) + ' |',
    '| Place of work | ' + gm_(o.location) + ' |', '| Wages | ' + (r ? 'Basic ' + money_(r.earnings[0].monthly) + ' per month; allowances ' + money_(r.gross_monthly - r.earnings[0].monthly) + ' per month; gross ' + money_(r.gross_monthly) + ' per month (details in Annexure A)' : pend_('', 'wages', final)) + ' |',
    '| Social security applicable | ' + gm_(soc) + ' |', '| Nature of duties | ' + gm_(purpose ? purpose.charAt(0).toUpperCase() + purpose.slice(1) : o.designation).slice(0, 300) + ' |',
    '| Employer | ' + gm_(legal) + (lh.cin ? ', CIN ' + gm_(lh.cin) : '') + ', ' + gm_(lh.address) + ' |');
  if (setting_('COMPANY_EST_REG')) L.push('| Establishment registration | ' + gm_(setting_('COMPANY_EST_REG')) + ' |');
  L.push('');

  /* Annexure D */
  L.push('[[PAGEBREAK]]', '# Annexure D – Undertakings and Policy Acknowledgement', '');
  L.push('## Undertakings', '1. **Confidentiality and data protection.** I will protect all confidential information and personal data as set out in clauses 10 and 13 of my appointment letter, during and after my employment.',
    '2. **Intellectual property.** I accept clause 11 and will hand over all work product and records on request and on separation.', '3. **IT, devices and AI tools.** I will use only approved systems and will not place confidential, personal or client data in public AI tools without written approval.',
    '4. **External communication.** I will not speak or post on behalf of the Company, or use its name or brand on social media, without authorisation.', '5. **Company assets.** I will take care of every Company asset issued to me, use it only for official work, report any loss or damage at once, and return it with its accessories, data and access in the condition in which it was issued whenever asked and on or before my last working day, as set out in clause 13.',
    '6. **Conflict of interest.** I declare below any actual or potential conflict and will update this declaration if anything changes.', '');
  L.push('| Declaration | Details (write "None" if not applicable) |', '|---|---|', '| Outside employment or business interests | |', '| Relatives working in the Company, its clients or vendors | |', '| Other potential conflicts | |', '');
  L.push('## Company Policy acknowledgement', 'I have received the Company Policy' + (pol ? ' (version ' + gm_(pol.version) + ', effective ' + longDate_(pol.effective_date) + ')' : '') + ', which covers the following, and I will comply with it:', '');
  L.push(COMPANY_POLICY_SECTIONS_.map((x, i) => (i + 1) + '. ' + x).join(' · '), '');
  L.push('I also accept the Company SOPs and the Code of Conduct, and I understand that the Company Policies, SOPs and Code of Conduct may be amended from time to time and that the latest version communicated by the Company applies to me. ' + GOV_JURISDICTION_TEXT_.replace('This document', 'This acknowledgement'), '');

  /* Annexure E */
  L.push('[[PAGEBREAK]]', '# Annexure E – Joining Documents and Employee Information', '');
  L.push('| Document / record | Submitted (Yes/No) | Verified by HR (name, date) |', '|---|---|---|');
  ['Proof of identity and date of birth', 'PAN card and income-tax regime declaration', 'Proof of address and emergency contact', 'Educational and professional certificates', 'Previous employment: relieving letter and last three salary slips',
    'Bank account proof (cancelled cheque) for salary credit', 'UAN and PF nomination (Form 2 / nomination under the Code on Social Security)', 'Gratuity nomination', 'Passport-size photograph', 'Signed appointment letter and annexures']
    .forEach(x => L.push('| ' + x + ' | | |'));
  L.push('', '| Employee information | Entry |', '|---|---|', '| Full name as per ID | ' + gm_(name) + ' |', '| Date of birth | ' + gm_(longDate_(P.dob)) + ' |', '| Permanent address | ' + gm_(P.perm_address) + ' |', '| Current address | ' + gm_(P.curr_address) + ' |', '| Mobile | ' + gm_(P.mobile) + ' |',
    '| Personal email | ' + gm_(o.personal_email) + ' |', '| Emergency contact (name, relation, phone) | ' + gm_(P.emergency) + ' |', '| Previous employer and last working day | ' + gm_(P.prev_employer) + ' |', '');
  L.push('Company assets (laptop, ID card, SIM and the like) are recorded by HR/Administration on the asset register when they are handed over; you acknowledge each one at that time. Clause 13 of the appointment letter sets out your responsibilities for them.', '');
  L.push('Please complete any blank entries. Copies are kept securely by HR with access limited to authorised personnel.');

  /* Annexure F */
  L.push('[[PAGEBREAK]]', '# Annexure F – Acceptance', '');
  L.push('I, ' + name + ', confirm that:', '');
  L.push('1. I have read and understood this appointment letter (reference ' + govRef_(o, ver) + '), Annexures A to E and the Company Policy, and I accept the appointment as ' + o.designation + ' on these terms with effect from ' + pend_(doj, 'joining date', final) + '.',
    '2. My particulars in Annexures C and E are correct, and I will inform HR of any change.', '3. My declarations in Annexure D are complete and true.',
    '4. I consent to the Company recording my personal details, including the last four digits of my Aadhaar number, for my employment and statutory registrations, as permitted by law.',
    '5. I accept the Company Policies, SOPs and Code of Conduct as amended from time to time, and the exclusive jurisdiction of the courts at Thane and/or Mumbai, Maharashtra, as set out in clause 20.', '');
  L.push('Signed at ' + (place || '____________') + ' on ____________________', '');
  L.push('[[SIGN:EMPLOYEE]]');
  return L.join('\n');
}
/** Signature captions for the appointment letter: the details themselves, without "Name:/Date:/Place:" labels. */
function govSigs_(o, final) {
  const s = govSignatory_(o), lh = letterhead_(), pl = govPlace_(o);
  return { COMPANY: { head: 'For ' + (lh.legal || lh.brand), lines: [s.name, s.designation, final ? longDate_(today_()) + (pl ? ', ' + pl : '') : ''].filter(Boolean) },
    EMPLOYEE: { lines: [o.subject_name, o.designation].filter(Boolean) } };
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

/* ---------------- 10-point audit ---------------- */
function govAudit_(o) {
  const lh = letterhead_(), sal = salCurrent_(o.onb_id), r = sal ? J_(sal.result, {}) : null, inp = sal ? J_(sal.inputs, {}) : {}, rc = r ? r.reconciliation || {} : {};
  const asg = asgFor_(o.onb_id), prim = asg.find(a => a.asg_type === 'PRIMARY'), chs = asg.map(a => a.charter_id ? findById_('Position_Charters', a.charter_id) : null);
  const terms = govTerms_(o), open = govDisc_(o).filter(d => !d.resolved && d.blocking), pol = govCompanyPolicy_(), sg = govSignatory_(o), pm = govPartMissing_(o), split = govSplit_(o);
  const kpisOk = chs.filter(Boolean).every(c => (J_(c.content, {}).annexures || []).filter(x => x.kpis).reduce((a, x) => a.concat(x.kpis), []).every(k => str_(k.formula) && str_(k.source) && str_(k.frequency)));
  const C = [
    ['Company identity: legal name, registered address, CIN, logo and the person signing for the Company', !!(lh.legal && lh.address && lh.cin && lh.logo && sg.name && sg.designation), [!lh.cin && 'CIN', !lh.logo && 'logo', !(sg.name && sg.designation) && 'signatory'].filter(Boolean).join(', ')],
    ['Reference number, date of issue and effective date of joining (distinct; joining date confirmed)', o.joining_date_status === 'CONFIRMED' && !!o.joining_date, o.joining_date ? '' : 'joining date not confirmed'],
    ['Employee and position particulars: name, date of birth, Aadhaar (last four digits), designation, department, place of work, reporting authority, recipient email', !!(o.subject_name && o.designation && o.department && o.location && o.reporting_to && (o.personal_email || o.official_email)) && !pm.length,
      [!o.reporting_to && 'reporting authority', !(o.personal_email || o.official_email) && 'email'].concat(pm).filter(Boolean).join(', ')],
    ['OSH Rule 6 particulars: skill category, nature of employment, wages, social security, nature of duties' + (o.gender === 'F' ? ', maternity benefit' : ''), !!r && !!prim, !r ? 'no salary structure' : !prim ? 'no designation' : ''],
    ['Compensation basis confirmed; structure approved by Payroll/HR; reconciliation checks pass', !!r && sal.status === 'APPROVED' && o.comp_status !== 'CONFLICT' && rc.check_ctc && rc.check_net && rc.check_components,
      !r ? 'no structure' : sal.status !== 'APPROVED' ? 'structure v' + sal.version + ' not approved' : o.comp_status === 'CONFLICT' ? 'basis not confirmed' : ''],
    ['Employment terms confirmed: probation, notice, hours, leave (consistent with Company Policy)', !!(terms.confirmed_by && terms.probation && terms.notice_probation && terms.notice_confirmed), terms.confirmed_by ? '' : 'terms not confirmed'],
    ['Role: approved Position Charter(s); KPIs with formula, source and frequency; assignments validated; working-time split set for an additional responsibility', !!prim && chs.every(c => c && c.status === 'APPROVED') && kpisOk && asg.every(a => a.status === 'APPROVED') && split.ok,
      !prim ? 'no primary designation' : chs.some(c => !c || c.status !== 'APPROVED') ? 'charter not approved' : !kpisOk ? 'KPI definition incomplete' : asg.some(a => a.status !== 'APPROVED') ? 'assignment not validated' : !split.ok ? 'working-time split not set' : ''],
    ['Statutory benefits and deductions declared with explicit PF and TDS choices', !!r && !!(r.options && r.options.pf_applicable && r.options.tds_deduct) && !!str_(inp.pf_applicable) && !!str_(inp.tds_deduct), 'PF/TDS choice not recorded'],
    ['Legal protections and policies: Company Policy approved and enclosed; confidentiality, DPDP, IP, conflict of interest, precedence, governing law; no post-employment non-compete', !!pol, pol ? '' : 'Company Policy not in the Policy Library'],
    ['No unresolved placeholders and no blocking open issues', !open.length, open.map(d => d.key).join(', ')]
  ].map((c, i) => ({ key: ['IDENTITY', 'DATES', 'PARTICULARS', 'OSH', 'COMP', 'TERMS', 'ROLE', 'PFTDS', 'POLICY', 'OPEN'][i], label: c[0], ok: !!c[1], note: c[1] ? '' : c[2] || 'not met' }));
  return { score: C.filter(c => c.ok).length, max: 10, checks: C, warnings: !setting_('COMPANY_EST_REG') ? ['Establishment registration number (Shram Suvidha / Shops & Establishments) not set – add COMPANY_EST_REG in Settings'] : [] };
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
