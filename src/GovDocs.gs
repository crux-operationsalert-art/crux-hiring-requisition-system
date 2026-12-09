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
  ['INTERNAL_FILE', 'INTERNAL', 'Internal HR File – override, payroll validation, decisions and audit trail']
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

/* ---------------- the employee document ---------------- */
function govAppointmentMarkup_(o, final, ver) {
  const t0 = govTerms_(o), t = {}; Object.keys(t0).forEach(k => { t[k] = final && t0.confirmed_by && typeof t0[k] === 'string' ? t0[k].replace(/\s*\(proposed\)/gi, '') : t0[k]; });
  const lh = letterhead_(), legal = lh.legal || 'Crux Risk Management Private Limited', issue = longDate_(today_()), doj = longDate_(o.joining_date);
  const sal = salCurrent_(o.onb_id), r = sal ? J_(sal.result, {}) : null, inp = sal ? J_(sal.inputs, {}) : {};
  const asg = asgFor_(o.onb_id), prim = asg.find(a => a.asg_type === 'PRIMARY'), extra = asg.filter(a => a.asg_type !== 'PRIMARY');
  const pc = prim && prim.charter_id ? findById_('Position_Charters', prim.charter_id) : null, pol = govCompanyPolicy_();
  const past = o.joining_date && o.joining_date < today_(), F = o.gender === 'F', name = o.subject_name, sal_ = salut_(o);
  const pfOn = r && r.pf && r.pf.applies, esiOn = r && r.esi && r.esi.covered, tdsOn = !r || (r.options || {}).tds_deduct !== 'NO';
  const basisWord = { CTC: 'annual Cost to Company (CTC)', GROSS: 'annual gross salary', NET: 'annual take-home' }[o.comp_basis] || 'annual compensation';
  const L = [];
  if (!final) L.push('**DRAFT – NOT FOR ISSUE.** Items marked [PENDING] must be completed and the document must pass the 10-point audit before issue.', '');
  L.push('| Reference | ' + govRef_(o, ver) + ' |', '| Date of issue | ' + issue + ' |', '| Effective date of joining | ' + pend_(doj, 'effective joining date', final) + ' |', '');
  L.push('To,', '**' + (sal_ ? sal_ + ' ' : '') + name + '**', 'Email: ' + pend_(o.personal_email || o.official_email, 'email', final), '');
  L.push('# Appointment Letter', '**Subject: Appointment as ' + o.designation + ', ' + (o.location || '') + '**', '');
  L.push('Dear ' + (sal_ ? sal_ + ' ' : '') + name + ',', '');
  L.push(past ? 'This letter records your appointment with ' + legal + ' (the "Company") as **' + o.designation + '** with effect from **' + pend_(doj, 'joining date', final) + '**, the date on which you joined. It is issued on ' + issue +
    ' and records the terms of the employment that commenced on that date; it is not back-dated. The terms below, with Annexures A to F, form your complete terms of employment.'
    : 'We are pleased to appoint you with ' + legal + ' (the "Company") as **' + o.designation + '** with effect from **' + pend_(doj, 'joining date', final) + '**, on the terms below. Annexures A to F form part of this letter.', '');
  L.push('## 1. Appointment and position');
  L.push('| Designation | ' + gm_(o.designation) + ' |', '| Department | ' + gm_(o.department) + ' |', '| Level | ' + gm_(pc ? pc.level : '') + ' |', '| Category of skill | Highly skilled (managerial / professional) |',
    '| Nature of employment | Regular (permanent), full-time' + (o.employment_type && !/full/i.test(o.employment_type) ? ' – ' + gm_(o.employment_type) : '') + ' |', '| Place of work | ' + gm_(o.location) + ' |',
    '| Reporting authority | ' + pend_(o.reporting_to, 'reporting authority', final) + ' |', '| Date of joining | ' + pend_(doj, 'joining date', final) + ' |', '');
  if (extra.length) L.push('In addition to your designation you are assigned the following responsibility, which does not create a second designation or change your grade or compensation: **' + extra.map(a => a.title).join('; ') + '** (Schedule in Annexure B).', '');
  L.push('## 2. Duties and responsibilities');
  L.push(gm_(charterSec_(pc, 7)) || 'Your role purpose, responsibilities, decision rights and KPIs are set out in Annexure B.', '');
  L.push('Your detailed responsibilities, decision rights, KRAs/KPIs and review mechanism are set out in Annexure B, drawn from the Company\'s approved Position Charter for your designation. You will also carry out other duties of a similar nature that the Company reasonably assigns.', '');
  L.push('## 3. Probation and confirmation');
  L.push('You will be on probation for ' + pend_(t.probation, 'probation period', final) + '. The Company may extend probation in writing. Your employment is confirmed only by a written confirmation from the Company.', '');
  L.push('## 4. Compensation');
  L.push('Your ' + basisWord + ' is **' + (o.comp_basis === 'CONFLICT' || !o.comp_amount ? pend_('', 'compensation basis and amount', final) : money_(o.comp_amount)) + '**' + (r ? ' (annual gross salary ' + money_(r.gross_annual) + '; CTC ' + money_(r.reconciliation.ctc_annual) + ')' : '') +
    '. The component-wise structure, employer contributions, deductions and estimated take-home are in Annexure A. Salary is paid monthly by bank transfer, before the expiry of the seventh day of the following month as required by the Code on Wages, 2019, after statutory and authorised deductions.', '');
  L.push('## 5. Statutory benefits and deductions');
  L.push('- **Provident Fund:** ' + (pfOn ? 'applicable. Employee and employer contributions are made as shown in Annexure A; both shares form part of your CTC.' : 'not applicable at joining (wages above the statutory ceiling and no earlier PF membership, as declared). You will be enrolled if the law requires it.'));
  L.push('- **Employees\' State Insurance:** ' + (esiOn ? 'applicable.' : 'not applicable (gross wages above the ESI wage ceiling).'));
  L.push('- **Gratuity:** payable under the Code on Social Security, 2020 on eligibility at separation' + (r && r.options && r.options.gratuity_in_ctc ? ' (provision included in CTC)' : ' (not part of CTC)') + '.');
  L.push('- **Bonus:** under the Code on Wages, 2019 where you are eligible.');
  if (F) L.push('- **Maternity benefit:** you are entitled to maternity benefit under Chapter VI of the Code on Social Security, 2020, including paid maternity leave as provided there.');
  L.push('- **Professional Tax:** deducted as applicable in ' + ({ KA: 'Karnataka', MH: 'Maharashtra' }[o.work_state] || 'the State of work') + '.');
  L.push('- **Income tax (TDS):** ' + (tdsOn ? 'deducted monthly on the basis of your declarations and the regime you choose.' : 'not deducted at present on the basis of your declarations; you must inform HR immediately if your tax position changes.'), '');
  L.push('## 6. Working hours, weekly off and attendance');
  L.push((t.hours || 'Monday to Saturday, 10:00 AM to 7:00 PM') + ', with a lunch break, as set out in the Company Policy (Office Working Hours & Lunch Break). Weekly off: ' + (t.weekly_off || 'Sunday') + '. Attendance is recorded as per Company process; any deviation from working hours must be approved by your reporting authority.', '');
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
  L.push('Company assets, devices, systems and accounts are for official use. You will protect passwords, use only approved systems, and not enter confidential, personal or client data into public AI tools without written approval. All assets are returned on separation.', '');
  L.push('## 14. Verification of documents');
  L.push('Your employment is subject to satisfactory verification of identity, qualifications, previous employment and the documents in Annexure E. Any material misrepresentation or concealment may lead to action, including termination, under the Company Policy and applicable law.', '');
  L.push('## 15. Notice period and separation');
  L.push('During probation either party may end employment with ' + pend_(t.notice_probation, 'notice during probation', final) + '. After confirmation the notice period is ' + pend_(t.notice_confirmed, 'notice after confirmation', final) +
    '. The Company may accept salary in lieu of notice or relieve you earlier. You will complete a documented handover. Full and final settlement is paid within two working days of separation as required by the Code on Wages, 2019, subject to recovery of Company dues as permitted by law.', '');
  L.push('## 16. Conduct and disciplinary action');
  L.push('Misconduct, fraud, negligence or violation of Company policies may lead to disciplinary action, including termination, after a fair process under the Company Policy and applicable standing orders.', '');
  L.push('## 17. Grievance redressal and prevention of sexual harassment');
  L.push('You may raise a grievance under the Employee Grievance Redressal Policy. Complaints of sexual harassment are dealt with by the Internal Committee under the Sexual Harassment of Women at Workplace (Prevention, Prohibition and Redressal) Act, 2013 and the POSH Policy.', '');
  L.push('## 18. Non-solicitation');
  L.push('During your employment, and afterwards, you will not use the Company\'s confidential information to solicit its clients or employees. No restraint on your right to take up any lawful profession after separation is intended or imposed.', '');
  L.push('## 19. Order of precedence and changes');
  L.push(DOC_PRECEDENCE_TEXT, '');
  L.push('## 20. Governing law and jurisdiction');
  L.push('This appointment is governed by the laws of India. Subject to any mandatory forum under labour law, courts having jurisdiction over your place of work will have jurisdiction. If any term conflicts with applicable law, the law prevails and the remaining terms continue.', '');
  L.push('## 21. Acceptance');
  L.push('Please sign every page of this letter and its annexures and return a copy to HR within seven days, or confirm by reply email to ' + gm_(setting_('HR_EMAIL') || 'hr@cruxindia.co.in') + ' that you accept these terms.', '');
  L.push('We welcome you to ' + legal + ' and wish you success.', '');
  L.push('[[SIGN:COMPANY,EMPLOYEE]]', '');
  L.push('**Enclosures:** Annexure A – Compensation Structure · Annexure B – Role, Responsibilities and Performance · Annexure C – Statutory Particulars of Employment · Annexure D – Undertakings and Policy Acknowledgement · Annexure E – Joining Documents and Nominations · Annexure F – Acceptance of Appointment · Company Policy' + (pol ? ' (v' + gm_(pol.version) + ')' : ''));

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
    L.push('Notes: (1) CTC = gross salary + employer PF contribution (and employer ESI where applicable); your PF, Professional Tax and income tax are deducted from gross salary – both PF shares form part of CTC. (2) Monthly deductions are averages; Professional Tax is higher in February where the State provides. (3) Income tax is an estimate under the new regime; actual TDS depends on your declarations. (4) Wages for statutory purposes are computed as defined in the Code on Wages, 2019.');
  }
  L.push('[[ACK:EMPLOYEE]]');

  /* Annexure B */
  L.push('[[PAGEBREAK]]', '# Annexure B – Role, Responsibilities and Performance', 'Drawn from the approved Position Charter' + (pc ? ' (' + pc.charter_id + ', version ' + pc.version + (pc.effective_date ? ', effective ' + longDate_(pc.effective_date) : '') + ')' : '') + '. ' + KPI_BANDS_TEXT, '');
  const block = (a, label) => {
    const c = a.charter_id ? findById_('Position_Charters', a.charter_id) : null, d = c ? J_(c.content, {}) : {};
    L.push('## ' + label + ': ' + gm_(a.title));
    L.push('| Item | Detail |', '|---|---|', '| Reports to (for this portfolio) | ' + gm_(a.reports_to || o.reporting_to || '') + ' |', '| Charter | ' + (c ? gm_(c.charter_id + ' v' + c.version) : '—') + ' |',
      '| Time share and priority | ' + gm_(a.time_share && (a.time_share.validated || a.time_share.proposal) ? (a.time_share.validated || a.time_share.proposal) + (a.time_share_status === 'VALIDATED' ? ' (validated)' : '') : (a.asg_type === 'PRIMARY' ? 'Primary – first priority unless the reporting authority directs otherwise' : '')) + ' |', '');
    (d.sections || []).filter(s => ['3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '14', '15', '16', '19'].indexOf(s.no) >= 0 && str_(s.body)).forEach(s => {
      L.push('### ' + s.no + '. ' + s.title); String(s.body).split('\n').filter(x => x.trim()).forEach(x => L.push(/^\d+\.\s/.test(x.trim()) ? x.trim() : x.trim())); L.push('');
    });
    const kp = (d.annexures || []).filter(x => x.kpis).reduce((acc, x) => acc.concat(x.kpis), []);
    if (kp.length) {
      L.push('### KRA / KPI scorecard', '| KRA – KPI | How it is measured | Source · frequency | Weight % | Target |', '|---|---|---|---|---|');
      kp.forEach(k => L.push('| ' + ['**' + gm_(k.kra) + '** – ' + gm_(k.kpi), k.formula, gm_(k.source) + ' · ' + gm_(k.frequency), k.weight_proposed || k.weight || '', kpiTarget_(k, a.title)].map(x => String(x).replace(/\|/g, '/')).join(' | ') + ' |'));
      L.push('');
    }
    (d.annexures || []).filter(x => x.behavioural).forEach(x => { L.push('### Behavioural standards', '| Standard | Measure | Evidence |', '|---|---|---|'); x.behavioural.forEach(b => L.push('| ' + b.map(gm_).join(' | ') + ' |')); L.push(''); });
    (d.annexures || []).filter(x => x.rows && /authority/i.test(x.title)).forEach(x => { L.push('### ' + gm_(x.title)); x.rows.forEach((row, i) => { L.push('| ' + row.map(gm_).join(' | ') + ' |'); if (!i) L.push('|' + row.map(() => '---').join('|') + '|'); }); L.push(''); });
    (d.annexures || []).filter(x => x.rows && /review|calendar/i.test(x.title)).forEach(x => { L.push('### ' + gm_(x.title)); x.rows.forEach((row, i) => { L.push('| ' + row.map(gm_).join(' | ') + ' |'); if (!i) L.push('|' + row.map(() => '---').join('|') + '|'); }); L.push(''); });
  };
  if (prim) block(prim, 'Primary designation'); else L.push(final ? '' : '[PENDING: Position Charter]');
  extra.forEach(a => block(a, 'Additional responsibility schedule (designation unchanged)'));
  if (extra.length) L.push('### Consolidated performance view', 'Each portfolio is scored on its own KPIs. The overall rating is the average of the portfolio scores weighted by the time/priority split above; where portfolios compete for time, the priority rule set by the reporting authority applies.', '');
  L.push('[[ACK:EMPLOYEE]]');

  /* Annexure C */
  const soc = [pfOn ? 'Provident Fund' : '', esiOn ? 'ESI' : '', 'Gratuity (on eligibility)', 'Bonus (if eligible)', F ? 'Maternity benefit' : ''].filter(Boolean).join(', ');
  L.push('[[PAGEBREAK]]', '# Annexure C – Statutory Particulars of Employment', 'Particulars required in a letter of appointment under the Occupational Safety, Health and Working Conditions Code, 2020 and the Central Rules, 2026.', '');
  L.push('| Particular | Detail |', '|---|---|', '| Name of employee | ' + gm_(name) + ' |', '| Date of birth | (to be completed by the employee) |', '| Gender | ' + gm_({ F: 'Female', M: 'Male' }[o.gender] || '(to be completed)') + ' |',
    '| Aadhaar (last four digits, given with consent) | (to be completed by the employee) |', '| UAN / ESI IP number | ' + gm_(o.pf_prior_member === 'YES' ? '(existing UAN – to be completed)' : '(allotted after enrolment, where applicable)') + ' |',
    '| Designation | ' + gm_(o.designation) + ' |', '| Category of skill | Highly skilled |', '| Nature of employment | Regular (permanent), full-time |', '| Date of joining | ' + pend_(doj, 'joining date', final) + ' |',
    '| Place of work | ' + gm_(o.location) + ' |', '| Wages | ' + (r ? 'Basic ' + money_(r.earnings[0].monthly) + ' per month; allowances ' + money_(r.gross_monthly - r.earnings[0].monthly) + ' per month; gross ' + money_(r.gross_monthly) + ' per month (details in Annexure A)' : pend_('', 'wages', final)) + ' |',
    '| Social security applicable | ' + gm_(soc) + ' |', '| Nature of duties | ' + gm_((charterSec_(pc, 7) || o.designation).slice(0, 300)) + ' |',
    '| Employer | ' + gm_(legal) + (lh.cin ? ', CIN ' + gm_(lh.cin) : '') + ', ' + gm_(lh.address) + ' |');
  if (setting_('COMPANY_EST_REG')) L.push('| Establishment registration | ' + gm_(setting_('COMPANY_EST_REG')) + ' |');
  L.push('');
  L.push('Consent: I consent to the Company recording my Aadhaar details for the purposes of my employment and statutory registrations, in accordance with law.', '[[ACK:EMPLOYEE]]');

  /* Annexure D */
  L.push('[[PAGEBREAK]]', '# Annexure D – Undertakings and Policy Acknowledgement', '');
  L.push('## Undertakings', '1. **Confidentiality and data protection.** I will protect all confidential information and personal data as set out in clauses 10 and 13 of my appointment letter, during and after my employment.',
    '2. **Intellectual property.** I accept clause 11 and will hand over all work product and records on request and on separation.', '3. **IT, devices and AI tools.** I will use only approved systems and will not place confidential, personal or client data in public AI tools without written approval.',
    '4. **External communication.** I will not speak or post on behalf of the Company, or use its name or brand on social media, without authorisation.', '5. **Conflict of interest.** I declare below any actual or potential conflict and will update this declaration if anything changes.', '');
  L.push('| Declaration | Details (write "None" if not applicable) |', '|---|---|', '| Outside employment or business interests | |', '| Relatives working in the Company, its clients or vendors | |', '| Other potential conflicts | |', '');
  L.push('## Company Policy acknowledgement', 'I have received the Company Policy' + (pol ? ' (version ' + gm_(pol.version) + ', effective ' + longDate_(pol.effective_date) + ')' : '') + ', which covers the following, and I will comply with it:', '');
  COMPANY_POLICY_SECTIONS_.forEach((s, i) => L.push((i + 1) + '. ' + s));
  L.push('', '[[ACK:EMPLOYEE]]');

  /* Annexure E */
  L.push('[[PAGEBREAK]]', '# Annexure E – Joining Documents, Nominations and Employee Information', '');
  L.push('| Document / record | Submitted (Yes/No) | Verified by HR (name, date) |', '|---|---|---|');
  ['Proof of identity and date of birth', 'PAN card and income-tax regime declaration', 'Proof of address and emergency contact', 'Educational and professional certificates', 'Previous employment: relieving letter and last three salary slips',
    'Bank account proof (cancelled cheque) for salary credit', 'UAN and PF nomination (Form 2 / nomination under the Code on Social Security)', 'Gratuity nomination', 'Passport-size photograph', 'Signed appointment letter and annexures']
    .forEach(x => L.push('| ' + x + ' | | |'));
  L.push('', '| Employee information | Entry |', '|---|---|', '| Full name as per ID | |', '| Date of birth | |', '| Permanent address | |', '| Current address | |', '| Mobile | |',
    '| Personal email | ' + gm_(o.personal_email) + ' |', '| Emergency contact (name, relation, phone) | |', '| Previous employer and last working day | |', '');
  L.push('| Company asset / access issued | Identifier | Issued on | Employee initials |', '|---|---|---|---|', '| Laptop / device | | | |', '| ID / access card | | | |', '| Email and system accounts | ' + gm_(o.official_email) + ' | | |', '');
  L.push('Copies are kept securely by HR with access limited to authorised personnel.', '[[ACK:EMPLOYEE]]');

  /* Annexure F */
  L.push('[[PAGEBREAK]]', '# Annexure F – Acceptance of Appointment', '');
  L.push('I, ' + name + ', have read and understood this appointment letter (reference ' + govRef_(o, ver) + ') and Annexures A to E, and the Company Policy. I accept the appointment as ' + o.designation + ' on these terms with effect from ' + pend_(doj, 'joining date', final) + '.', '');
  L.push('[[SIGN:EMPLOYEE]]');
  return L.join('\n');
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
  const terms = govTerms_(o), open = govDisc_(o).filter(d => !d.resolved && d.blocking), pol = govCompanyPolicy_();
  const kpisOk = chs.filter(Boolean).every(c => (J_(c.content, {}).annexures || []).filter(x => x.kpis).reduce((a, x) => a.concat(x.kpis), []).every(k => str_(k.formula) && str_(k.source) && str_(k.frequency)));
  const C = [
    ['Company identity: legal name, registered address, CIN, logo and authorised signatory', !!(lh.legal && lh.address && lh.cin && lh.logo && lh.signName && lh.signDesig), [!lh.cin && 'CIN', !lh.logo && 'logo', !(lh.signName && lh.signDesig) && 'signatory'].filter(Boolean).join(', ')],
    ['Reference number, date of issue and effective date of joining (distinct; joining date confirmed)', o.joining_date_status === 'CONFIRMED' && !!o.joining_date, o.joining_date ? '' : 'joining date not confirmed'],
    ['Employee and position particulars: name, designation, department, place of work, reporting authority, recipient email', !!(o.subject_name && o.designation && o.department && o.location && o.reporting_to && (o.personal_email || o.official_email)),
      [!o.reporting_to && 'reporting authority', !(o.personal_email || o.official_email) && 'email'].filter(Boolean).join(', ')],
    ['OSH Rule 6 particulars: skill category, nature of employment, wages, social security, nature of duties' + (o.gender === 'F' ? ', maternity benefit' : ''), !!r && !!prim, !r ? 'no salary structure' : !prim ? 'no designation' : ''],
    ['Compensation basis confirmed; structure approved by Payroll/HR; reconciliation checks pass', !!r && sal.status === 'APPROVED' && o.comp_status !== 'CONFLICT' && rc.check_ctc && rc.check_net && rc.check_components,
      !r ? 'no structure' : sal.status !== 'APPROVED' ? 'structure v' + sal.version + ' not approved' : o.comp_status === 'CONFLICT' ? 'basis not confirmed' : ''],
    ['Employment terms confirmed: probation, notice, hours, leave (consistent with Company Policy)', !!(terms.confirmed_by && terms.probation && terms.notice_probation && terms.notice_confirmed), terms.confirmed_by ? '' : 'terms not confirmed'],
    ['Role: approved Position Charter(s); KPIs with formula, source and frequency; assignments validated', !!prim && chs.every(c => c && c.status === 'APPROVED') && kpisOk && asg.every(a => a.status === 'APPROVED'),
      !prim ? 'no primary designation' : chs.some(c => !c || c.status !== 'APPROVED') ? 'charter not approved' : !kpisOk ? 'KPI definition incomplete' : asg.some(a => a.status !== 'APPROVED') ? 'assignment not validated' : ''],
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
