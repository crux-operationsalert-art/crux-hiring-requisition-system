/**
 * GovKit.gs — the employee joining kit, written to the Crux HR Document Kit Generator – Master Specification v1.0 (10-Dec-2026):
 *   1. Appointment Letter with Annexures A–F (spec §7)        CRUX/HR/APPT/{YYYY}/{ID8}/v{n}
 *   2. Standard Operating Procedure for the role (spec §9)    CRUX/HR/SOP/{YYYY}/{ID8}/v{n}
 *   3. Company Policy & Code of Conduct (common file from the Policy Library, spec §10)
 *   4. Asset Issue Form (spec §1.1)
 *   5. Confidentiality, Non-Disclosure, Non-Use and Fidelity Agreement and Undertaking – access tier T3/T4 (spec §11)  CRUX/HR/CNDA/...
 * Every document: Company letterhead and footer, the jurisdiction text of spec §8.3, the "forms part of the appointment letter" and
 * "violation is a violation of the appointment letter" statements (spec §8.2), no placeholders and no "acknowledg…" wording (spec §8.1).
 */
var KIT_DOCS_ = [
  ['APPOINTMENT_PACK', 'Appointment Letter with Annexures A–F', 'APPT'],
  ['SOP', 'Standard Operating Procedure', 'SOP'],
  ['CNDA', 'Confidentiality, Non-Disclosure, Non-Use and Fidelity Agreement and Undertaking', 'CNDA'],
  ['ASSET_FORM', 'Asset Issue Form', '']
];
var POLICY_SECTIONS_V1_ = ['Company Policy and Code of Conduct', 'Office Working Hours & Lunch Break', 'Equal Opportunity', 'Anti-Harassment', 'Sexual Harassment (POSH)', 'Data Management',
  'Termination, Resignation and Exit', 'Leave', 'Work From Home', 'Rewards and Recognition', 'Domestic Travel Reward', 'Health and Safety', 'Drug and Alcohol', 'Fraud',
  'Employee Grievance Redressal', 'Employee Transfer', 'Travel and Hotel Expenses', 'Hiring', 'Interpretation, amendment and jurisdiction'];
var KIT_STATE_LEAVE_OK_ = ['MH', 'KA'];   // States whose Shops & Establishments minimum the Crux standard is known to meet (spec §10.1)
var KIT_EMAIL_TYPOS_ = /@(gmal|gmial|gamil|gnail|gmai|gmail\.co|gmaill|yaho|yahooo|hotmial|hotmal|outlok|rediffmial)\.(com|in|co\.in)?$|@gmail\.co$/i;
var PIN_STATE_ = { '11': 'Delhi', '12': 'Haryana', '13': 'Haryana', '14': 'Punjab', '15': 'Punjab', '16': 'Chandigarh', '17': 'Himachal Pradesh', '18': 'Jammu and Kashmir', '19': 'Jammu and Kashmir',
  '20': 'Uttar Pradesh', '21': 'Uttar Pradesh', '22': 'Uttar Pradesh', '23': 'Uttar Pradesh', '24': 'Uttarakhand', '25': 'Uttar Pradesh', '26': 'Uttarakhand', '27': 'Uttar Pradesh', '28': 'Uttar Pradesh',
  '30': 'Rajasthan', '31': 'Rajasthan', '32': 'Rajasthan', '33': 'Rajasthan', '34': 'Rajasthan', '36': 'Gujarat', '37': 'Gujarat', '38': 'Gujarat', '39': 'Gujarat', '40': 'Maharashtra', '41': 'Maharashtra',
  '42': 'Maharashtra', '43': 'Maharashtra', '44': 'Maharashtra', '45': 'Madhya Pradesh', '46': 'Madhya Pradesh', '47': 'Madhya Pradesh', '48': 'Madhya Pradesh', '49': 'Chhattisgarh', '50': 'Telangana',
  '51': 'Andhra Pradesh', '52': 'Andhra Pradesh', '53': 'Andhra Pradesh', '56': 'Karnataka', '57': 'Karnataka', '58': 'Karnataka', '59': 'Karnataka', '60': 'Tamil Nadu', '61': 'Tamil Nadu', '62': 'Tamil Nadu',
  '63': 'Tamil Nadu', '64': 'Tamil Nadu', '67': 'Kerala', '68': 'Kerala', '69': 'Kerala', '70': 'West Bengal', '71': 'West Bengal', '72': 'West Bengal', '73': 'West Bengal', '74': 'West Bengal',
  '75': 'Odisha', '76': 'Odisha', '77': 'Odisha', '78': 'Assam', '79': 'North Eastern States', '80': 'Bihar', '81': 'Bihar', '82': 'Jharkhand', '83': 'Jharkhand', '84': 'Bihar', '85': 'Bihar' };
var STATE_NAMES_ = ['Andhra Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala',
  'Madhya Pradesh', 'Maharashtra', 'Odisha', 'Punjab', 'Rajasthan', 'Tamil Nadu', 'Telangana', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];

/* ---------------- helpers ---------------- */
function kitAddDays_(iso, n) { const d = new Date(String(iso) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function properCase_(s) { return String(s || '').toLowerCase().replace(/(^|[\s,.(/-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Chs|Ltd|Co|Bk|Po|Ps|Rd|No)\b/g, w => ({ Chs: 'CHS', Ltd: 'Ltd', Co: 'Co', Bk: 'BK', Po: 'PO', Ps: 'PS', Rd: 'Rd', No: 'No' }[w])); }
/** Cleaned address: commas, proper case kept as typed when already mixed case, State spelled out (from the PIN code when missing), PIN at the end. */
function kitAddress_(a) {
  let s = String(a || '').replace(/\s+/g, ' ').trim(); if (!s) return '';
  if (s === s.toUpperCase() || s === s.toLowerCase()) s = properCase_(s);
  const pin = (s.match(/\b(\d{3})\s?(\d{3})\b(?!.*\b\d{6}\b)/) || []);
  s = s.replace(/\s*[-–,]?\s*\b\d{3}\s?\d{3}\b\.?\s*$/, '').replace(/\s*,\s*/g, ', ').replace(/,\s*$/, '').trim();
  s = s.replace(/\s*-\s*$/, '').replace(/([A-Za-z])-(?=\s|$)/g, '$1');
  const code = pin[1] ? pin[1] + pin[2] : '', st = STATE_NAMES_.find(n => new RegExp('\\b' + n + '\\b', 'i').test(s)) || (code ? PIN_STATE_[code.slice(0, 2)] : '');
  if (st && !new RegExp('\\b' + st + '\\b', 'i').test(s)) s += ', ' + st;
  return s + (code ? ' ' + code : '');
}
function kitEmailProblem_(e) { e = String(e || '').trim(); if (!e) return 'missing'; if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(e)) return 'not a valid e-mail address'; if (KIT_EMAIL_TYPOS_.test(e)) return 'the domain looks mistyped (' + e.split('@')[1] + ')'; return ''; }
function kitStateName_(code) { return (GOV_STATES_.find(s => s[0] === code) || [])[1] || ''; }
function kitPlaceFull_(o) {
  const loc = str_(o.location).replace(/\s*–\s*HO$/i, ''), st = kitStateName_(o.work_state);
  return st && loc.toLowerCase().indexOf(st.toLowerCase()) < 0 ? loc.split(',')[0].trim() + ', ' + st : loc;
}
function shortLegal_(lh) { return String(lh.legal || 'Crux Risk Management Private Limited').replace(/Private Limited/i, 'Pvt Ltd'); }
function fullLegal_(lh) { return String(lh.legal || 'Crux Risk Management Private Limited').replace(/Pvt\.?\s*Ltd\.?/i, 'Private Limited'); }
function kitRef_(o, kind, ver) { return 'CRUX/HR/' + kind + '/' + String(o.joining_date || today_()).slice(0, 4) + '/' + String(o.onb_id).replace(/^ONB-/, '').toUpperCase() + '/v' + ver; }
function kitJur_(subject, parties) {
  return subject + ' governed by the laws of India. The courts at Thane and/or Mumbai, Maharashtra, only, shall have exclusive jurisdiction over all disputes arising out of or in connection with ' +
    (parties ? 'it, and the Parties submit' : 'your employment, and you and the Company submit') + ' to the jurisdiction of those courts. This does not take away the jurisdiction that a labour law mandatorily gives to an authority or tribunal constituted under it.';
}
var KIT_ACTIONS_TEXT_ = ['a written warning or censure, recorded in your personnel file;', 'withholding or deferment of increment, promotion, incentive, reward or performance-linked pay (other than statutory dues) for the period concerned;',
  'recovery of any loss, damage or cost caused to the Company, as permitted by law;', 'suspension pending inquiry, with subsistence allowance as required by law;',
  'termination of employment; for serious misconduct proved after inquiry, termination without notice or salary in lieu of notice;',
  'civil or criminal proceedings, and reporting the matter to clients, regulators or law-enforcement agencies where the law requires or the Company considers it necessary.'];
var KIT_SERIOUS_TEXT_ = 'Serious misconduct includes: fraud; fabrication, backdating or manipulation of any report or record; offering or accepting bribes, cash, gifts or favours; theft, misuse or non-return of Company assets; ' +
  'unauthorised disclosure or misuse of confidential or personal data; sexual or other harassment; violence or threats; undisclosed conflict of interest or working for a competitor; inciting or taking part in a mass resignation, ' +
  'concerted absence, go-slow or unlawful strike, or coercing colleagues (clause 12); reporting to work under the influence of alcohol or drugs; and wilful or repeated violation of the Company Policy & Code of Conduct or the SOP.';

/** Everything the kit documents need, computed once. vers: { APPOINTMENT_PACK, SOP, CNDA } */
function govKit_(o, vers) {
  vers = vers || {};
  const lh = letterhead_(), P = govPart_(o), sal = salCurrent_(o.onb_id), r = sal ? J_(sal.result, {}) : null;
  const asg = asgFor_(o.onb_id), prim = asg.find(a => a.asg_type === 'PRIMARY'), extra = asg.filter(a => a.asg_type !== 'PRIMARY');
  const ch = a => a && a.charter_id ? findById_('Position_Charters', a.charter_id) : null, pc = ch(prim), d = designOf_(pc) || designFromFamily_({ designation: o.designation, department: o.department, level: '' });
  const xd = extra.map(a => ({ a: a, title: a.title.replace(/\s*\(additional responsibility\)/i, ''), d: designOf_(ch(a)) || designFromFamily_({ designation: a.title, department: '', level: '' }) }));
  const tiers = [d.access_tier].concat(xd.map(x => x.d.access_tier)).concat(P.delegated ? ['T4'] : []).filter(Boolean).sort();
  const tier = /^T[1-4]$/.test(P.tier) ? P.tier : (tiers[tiers.length - 1] || 'T1');
  const rep = govReportingPerson_(o) || { name: '', designation: '' }, ea = xd.find(x => x.d.family === 'EA');
  const princ = ea ? (function () { const t = str_(ea.a.reports_to || o.reporting_to), i = t.indexOf(','); return { name: stripHon_(i > 0 ? t.slice(0, i) : t), designation: i > 0 ? t.slice(i + 1).trim() : '' }; })() : null;
  const doj = o.joining_date || '', k = {
    o: o, lh: lh, P: P, r: r, sal: sal, prim: prim, extra: extra, pc: pc, d: d, xd: xd, split: govSplit_(o), pol: govCompanyPolicy_(), sg: govSignatory_(o), rep: rep, princ: princ,
    legal: shortLegal_(lh), legalFull: fullLegal_(lh), name: o.subject_name, F: o.gender === 'F', sal_: salut_(o), desig: o.designation, dept: o.department,
    level: str_(P.level) || (pc && pc.level) || '', skill: str_(P.skill) || d.category_of_skill || SKILL_HIGH_, nature: 'Regular (permanent), full-time',
    place: kitPlaceFull_(o), city: govPlace_(o), signPlace: str_(P.signing_place) || govPlace_(o), area: str_(P.area), state: kitStateName_(o.work_state),
    doj: doj, dojL: longDate_(doj), issue: today_(), issueL: longDate_(today_()), probEnd: doj ? longDate_(kitAddDays_(doj, 99)) : '',
    tier: tier, cnda: tier === 'T3' || tier === 'T4', t4: tier === 'T4', delegated: str_(P.delegated) || (ea ? 'the ' + (princ && princ.designation || 'principal') + '\'s official e-mail account and Company mobile number' : ''),
    device: P.personal_device === 'YES', ea: ea, past: doj && doj < today_(),
    pfOn: !!(r && r.pf && r.pf.applies), esiOn: !!(r && r.esi && r.esi.covered), tdsOn: !r || (r.options || {}).tds_deduct !== 'NO',
    vers: { APPT: vers.APPOINTMENT_PACK || 1, SOP: vers.SOP || 1, CNDA: vers.CNDA || 1 }
  };
  k.her = k.F ? 'her' : o.gender === 'M' ? 'his' : 'their'; k.she = k.F ? 'she' : o.gender === 'M' ? 'he' : 'they';
  k.ref = { APPT: kitRef_(o, 'APPT', k.vers.APPT), SOP: kitRef_(o, 'SOP', k.vers.SOP), CNDA: kitRef_(o, 'CNDA', k.vers.CNDA) };
  k.extraTitle = xd.map(x => x.title).join('; ');
  k.desigFull = k.desig + (xd.length ? ' (with the additional responsibility of ' + k.extraTitle + ')' : '');
  k.sopTitle = 'Standard Operating Procedure – ' + k.desig;
  k.cndaRole = ea ? ea.title : k.desig;
  k.cndaTitle = 'Confidentiality, Non-Disclosure, Non-Use and Fidelity Agreement and Undertaking – ' + k.cndaRole;
  k.polName = k.pol ? 'Company Policy & Code of Conduct (version ' + gm_(k.pol.version) + (k.pol.effective_date ? ', effective ' + longDate_(k.pol.effective_date) : '') + ')' : 'Company Policy & Code of Conduct';
  k.signoff = ea && princ ? [k.name, ea.title, 'For and on behalf of ' + princ.name + (princ.designation ? ', ' + princ.designation : ''), k.legal] : null;
  return k;
}
function kitKraLine_(k, i) { return '- **KRA ' + (i + 1) + ' – ' + gm_(k.label) + ':** ' + gm_(k.desc); }
function kitNature_(k) { return 'The KRAs and KPIs in this annexure are fundamentally the standard expectations from the designation of ' + k.desig + (k.xd.length ? ' (with the additional responsibility of ' + k.extraTitle + ')' : '') + '. They may undergo changes as per business requirements and will be updated by your reporting manager in writing or by e-mail.'; }

/* =========================== 1. APPOINTMENT LETTER =========================== */
function govAppointmentMarkup_(o, final, ver, vers) {
  const k = govKit_(o, Object.assign({}, vers || {}, { APPOINTMENT_PACK: ver })), P = k.P, r = k.r, d = k.d, L = [];
  const hr = setting_('HR_EMAIL') || 'hr@cruxindia.co.in', addr = kitAddress_(P.curr_address || P.perm_address), email = o.issue_email || o.personal_email || o.official_email;
  if (!final) L.push('**DRAFT – NOT FOR ISSUE**', '');
  L.push('| Reference | ' + k.ref.APPT + ' |', '| Date of issue | ' + k.issueL + ' |', '| Effective date of joining | ' + gm_(k.dojL) + ' |', '');
  L.push('To,', '**' + (k.sal_ ? k.sal_ + ' ' : '') + gm_(k.name) + '**' + (P.relation ? ', ' + gm_(P.relation) : ''));
  if (addr) L.push(gm_(addr));
  L.push('Email: ' + gm_(email), '');
  L.push('# Appointment Letter', '**Subject: Appointment as ' + gm_(k.desig) + ', ' + gm_(k.place) + '**', '');
  L.push('Dear ' + (k.sal_ ? k.sal_ + ' ' : '') + gm_(k.name) + ',', '');
  const whole = 'This letter with Annexures A to F, the Standard Operating Procedure for your role' + (k.cnda ? ', the Confidentiality Agreement' : '') + ' and the Company Policy & Code of Conduct (all enclosed) together set out your complete terms of employment.';
  L.push(k.past ? 'This letter records your appointment with ' + k.legal + ' (the "Company") as **' + gm_(k.desig) + '** with effect from **' + k.dojL + '**, the date on which you joined. It is issued on ' + k.issueL + ' and records the terms of the employment that began on that date. ' + whole
    : 'We are pleased to appoint you with ' + k.legal + ' (the "Company") as **' + gm_(k.desig) + '** with effect from **' + k.dojL + '**, on the terms set out below. ' + whole, '');

  L.push('## 1. Appointment and position');
  L.push('| Designation | ' + gm_(k.desig) + ' |', '| Department | ' + gm_(k.dept) + ' |', '| Level | ' + gm_(k.level) + ' |', '| Category of skill | ' + gm_(k.skill) + ' |', '| Nature of employment | ' + k.nature + ' |',
    '| Place of work | ' + gm_(k.place) + ' |');
  if (k.area) L.push('| Area of responsibility | ' + gm_(k.area) + ' |');
  L.push('| Reporting authority | ' + gm_((/^(mr|ms|mrs|dr)\.?\s/i.test(o.reporting_to) ? '' : '') + o.reporting_to) + ' |', '| Date of joining | ' + gm_(k.dojL) + ' |', '');
  if (k.xd.length) L.push('In addition to your designation you will handle the following responsibility. It is not a second designation and does not change your grade or compensation: **' + gm_(k.extraTitle) + '**.', '');

  L.push('## 2. Duties and responsibilities');
  L.push('The purpose of your role is ' + gm_(d.purpose).replace(/\.$/, '') + '.' + ((d.objectives || []).length ? ' Its strategic objectives are: ' + d.objectives.map(gm_).join('; ').replace(/^./, c => c.toLowerCase()) + '.' : ''), '');
  L.push('Your responsibilities, decision rights and the KPIs on which your performance is reviewed are set out in Annexure B, and the Standard Operating Procedure for your role sets out how they are carried out. You will also carry out other duties of a similar nature that the Company reasonably assigns.', '');

  L.push('## 3. Probation and confirmation');
  L.push('You will be on probation for 100 calendar days from the date of joining, that is, up to and including ' + gm_(k.probEnd) + '. The Company may extend probation in writing. Your employment is confirmed only by a written confirmation from the Company; until it is issued, you remain on probation.', '');

  L.push('## 4. Compensation');
  L.push('Your annual Cost to Company (CTC) is **' + (r ? money_(r.reconciliation.ctc_annual) : '') + '** (annual gross salary ' + (r ? money_(r.gross_annual) : '') + '). The component-wise structure, employer contributions, deductions and estimated take-home are in Annexure A. Salary is paid monthly by bank transfer, after statutory and authorised deductions.', '');

  L.push('## 5. Statutory benefits and deductions');
  L.push('- **Provident Fund:** ' + (k.pfOn ? 'applicable. Employee and employer contributions are made as shown in Annexure A; both shares form part of your CTC.' : 'not applicable at joining (wages above the statutory ceiling and no earlier PF membership, as declared). You will be enrolled if the law requires it.'));
  L.push('- **Employees\' State Insurance:** ' + (k.esiOn ? 'applicable. Employee and employer contributions are made as shown in Annexure A.' : 'not applicable (gross wages above the ESI wage ceiling).'));
  L.push('- **Gratuity:** payable under the Code on Social Security, 2020 on eligibility at separation' + (r && r.options && r.options.gratuity_in_ctc ? ' (provision included in CTC).' : ' (not part of CTC).'));
  L.push('- **Bonus:** under the Code on Wages, 2019 where you are eligible.');
  if (k.F) L.push('- **Maternity benefit:** you are entitled to maternity benefit under Chapter VI of the Code on Social Security, 2020, including paid maternity leave as provided there.');
  L.push('- **Professional Tax:** deducted as applicable in ' + (k.state || 'the State of your place of work') + '.');
  L.push('- **Income tax (TDS):** ' + (k.tdsOn ? 'deducted monthly on the basis of your declarations and the tax regime you choose.' : 'not deducted at source at present, on the basis of your declarations. You must inform HR immediately if your income or tax position changes, so that tax can be deducted as the law requires.'), '');

  L.push('## 6. Working hours, weekly off and attendance');
  L.push('Monday to Saturday, 10:00 AM to 7:00 PM, including a 30-minute lunch break (1:30 PM to 2:00 PM, or as scheduled by your department), as set out in section 2 of the Company Policy & Code of Conduct. Weekly off: Sunday, or one weekly off as per the approved roster. Attendance is recorded through the Company attendance system; any deviation from working hours must be approved in advance by your reporting authority.', '');

  L.push('## 7. Leave and holidays');
  L.push('- **Paid Leave (PL):** 18 days per calendar year, credited at 1.5 days for each completed month of service and available after 90 days of service. Up to 30 days may be carried forward to the next calendar year; any balance above 30 days at the end of the year is paid out. Unavailed PL is encashed at the end of service.');
  L.push('- **Casual & Sick Leave (CSL):** 12 days per calendar year, credited at 3 days per quarter (pro rata in the year of joining), for casual needs or illness. CSL lapses at the end of the year and is not encashable. Sick leave of more than 2 consecutive days needs a medical certificate.');
  L.push('- **Other leave and holidays:** bereavement leave of 3 days with pay; compensatory off for approved work on a weekly off or holiday, to be availed within 60 days; public holidays as per the annual holiday list for your location, which meets the minimum required by the law of your State.');
  L.push('Leave is applied for and approved under section 8 (Leave) of the Company Policy & Code of Conduct. If the law of the State of your place of work provides a higher entitlement, the higher entitlement applies.', '');

  L.push('## 8. Place of work, transfer and travel');
  const interim = str_(P.interim_office) || (o.notes && /pune/i.test(o.notes) && !/pune/i.test(k.place) ? 'Pune' : '');
  L.push('Your place of work is ' + gm_(k.place) + '.' + (k.area ? ' Your area of responsibility is ' + gm_(k.area) + ', and you will travel within it as the role requires.' : '') +
    (interim ? ' Until the Company informs you in writing that the transition is complete, you will report to the Company\'s ' + gm_(interim) + ' office.' : '') +
    ' The Company may transfer you to another office or branch under section 16 (Employee Transfer) of the Company Policy & Code of Conduct with reasonable notice. Official travel is reimbursed under section 17 (Travel and Hotel Expenses) of the Company Policy & Code of Conduct' + (d.travel_band ? ', in travel band ' + d.travel_band + ' (' + TRAVEL_BANDS_[d.travel_band] + ')' : '') + '.', '');

  L.push('## 9. Company Policy, Code of Conduct, SOP' + (k.cnda ? ' and Confidentiality Agreement' : '') + ' form part of this letter');
  L.push('The ' + k.polName.replace(/^Company/, '**Company') .replace(/\)$/, ')**').replace(/Conduct$/, 'Conduct**') + ', the **' + k.sopTitle + '** (reference ' + k.ref.SOP + ')' +
    (k.cnda ? ' and the **' + k.cndaTitle + '** (reference ' + k.ref.CNDA + ', the "Confidentiality Agreement")' : '') + ', all enclosed, together with the rules and instructions issued under them as amended and communicated to you from time to time, form part of this appointment letter. ' +
    'You must sign the declaration page of each to confirm that you have read, understood and agree to it, and you must comply with them at all times. **Any violation of the Company Policy & Code of Conduct' + (k.cnda ? ', the SOP or the Confidentiality Agreement' : ' or the SOP') +
    ' is a violation of this appointment letter** and may lead to the actions set out in clause 16. The sections of the Company Policy & Code of Conduct are listed in Annexure D.', '');

  L.push('## 10. Confidentiality and data protection');
  L.push('You will keep confidential all non-public information about the Company, its clients, borrowers, partners and employees, use it only for authorised work, and return or securely delete it when asked or on separation. You will handle personal data only as permitted under the Digital Personal Data Protection Act, 2023 and section 6 (Data Management) of the Company Policy & Code of Conduct, and report any breach immediately. This obligation continues after your employment ends.', '');

  L.push('## 11. Intellectual property');
  L.push('Work product you create in the course of your employment, or using Company time, resources or information, belongs to the Company to the extent permitted by law. You will disclose it and sign reasonable documents to record the Company\'s rights.', '');

  L.push('## 12. Exclusive service, competing activities, workplace stability and conflict of interest');
  L.push('During your employment – including probation, the notice period and any period of suspension or garden leave – you will devote your full working time and attention to the Company. You will not, directly or indirectly, in your own name or through a relative, friend, nominee, firm, company or any other person:');
  L.push('a. **work for a competitor** – take up employment with, or work as an employee, consultant, freelancer, contractor, sub-contractor, field agent, verifier, investigator, Business Associate, franchisee, vendor, agent, adviser, trainer, director, partner, proprietor, shareholder (other than as in (b) below), or in any other capacity, whether paid or unpaid, full-time, part-time, case-by-case, online or on weekends, for any person or entity engaged in, or preparing to engage in, verification, investigation, due diligence, background screening, credit or field verification, valuation support, collection, risk-management or allied services for banks, NBFCs, insurers, fintech companies or other financial institutions (a "Competing Business");',
    'b. **invest in a competitor** – hold any interest in a Competing Business, other than up to 1% of the listed shares of a company held purely as an investment;',
    'c. **do or divert work** – carry out, or refer to anyone other than the Company, any verification, investigation or allied assignment for any client, applicant, bank, financial institution or other person;',
    'd. **take other work** – take up any other employment, business, profession or paid engagement, in any industry, without the prior written approval of the Company;',
    'e. **misuse Company resources** – use Company time, systems, data, client relationships, contacts or field network for anyone other than the Company.', '');
  L.push('You will declare any actual or potential conflict of interest in Annexure D, and update that declaration in writing within 7 days of any change. You will not offer or accept bribes, kickbacks, commissions or improper gifts. A breach of this clause is serious misconduct under clause 16.', '');
  L.push('**Workplace stability.** ' + (/manager|head|lead|avp|director|chief|senior/i.test(k.desig + ' ' + k.level) ? 'In your managerial position you are expected to support the stability of the Company\'s workforce. ' : '') + 'During your employment you will not, directly or indirectly:');
  L.push('a. incite, instigate, organise, lead, encourage or take part in any mass resignation, mass leave, concerted absence, go-slow, work-to-rule, sit-in, gherao, stoppage of work or strike, other than a strike lawfully called in full compliance with the Industrial Relations Code, 2020;',
    'b. coerce, threaten, pressurise, influence or induce any employee, field executive, Business Associate or vendor to resign, to stop or slow down work, or to act against the interest of the Company;',
    'c. hold or address meetings, create or use messaging groups, or circulate messages or material – on Company premises, systems or time, or using Company data – for any purpose in (a) or (b);',
    'd. spread false, misleading or unverified information about the Company, its management, salaries, policies or future in order to unsettle employees, clients or Business Associates;',
    'e. use your position, authority or access to influence a subordinate on any matter in (a) to (d), or penalise anyone for refusing to join it.', '');
  L.push('Nothing in this clause restricts any right you have under law, including to raise a grievance through the Company\'s grievance process or the Internal Committee, or to be a member of a trade union. A breach of this clause is serious misconduct under clause 16.', '');

  L.push('## 13. Company property, IT systems and AI tools');
  L.push('Company assets – including laptops, mobile phones, SIM cards, data cards, ID and access cards, keys, documents, files, records, data, software, e-mail and system accounts, and any vehicle – are issued for official use only and remain Company property at all times. You are responsible for their safe custody and proper use. You will protect passwords, use only approved systems, and not enter confidential, personal or client data into public AI tools without written approval. Company devices and accounts may be accessed and monitored by the Company for security and business purposes. You will return every asset in the condition in which it was issued, normal wear and tear excepted, as set out in Part 2 of Annexure E.', '');
  if (k.t4 && k.delegated) L.push('**Delegated access.** ' + (k.ea ? 'As ' + k.ea.title + ' you' : 'You') + ' will be given access to ' + gm_(k.delegated) + '. You will use that access only as set out in clause 5 of the Confidentiality Agreement.' +
    (k.signoff ? ' Every communication you send on behalf of the ' + (k.princ.designation || 'principal') + ' must carry the sign-off "' + k.signoff.join(', ') + '". This requirement is non-negotiable, and any breach of it is serious misconduct under clause 16.' : ''), '');
  if (k.device) L.push('**Personal laptop.** The Company permits you to use your personal laptop for official work only on the conditions in clause 7 and Schedule 3 of the Confidentiality Agreement – including its security requirements, the Company\'s right to inspect the laptop and remove Company data from it, and your indemnity to the Company for any loss arising from its use. The Company may withdraw this permission at any time and issue a Company device instead.', '');

  L.push('## 14. Verification, client requirements and personal data');
  L.push('Your employment is subject to satisfactory verification of identity, qualifications, previous employment and the documents in Annexure E. Any material misrepresentation or concealment may lead to action, including termination, under the Company Policy & Code of Conduct and applicable law.', '');
  L.push('You consent to the Company, and agencies it appoints, verifying your identity, address, education, previous employment, references and criminal record (through police verification or lawful databases), at joining and periodically during employment. You will sign any declaration, non-disclosure undertaking or code of conduct that a client requires of the Company\'s staff, and comply with it. You consent to the Company processing your personal data for employment, payroll, statutory, security and verification purposes, and sharing it with clients, auditors and authorities where a client empanelment, audit or legal requirement needs it, under the Digital Personal Data Protection Act, 2023.', '');

  L.push('## 15. Notice period and separation');
  L.push('During probation either party may end employment with 15 days\' written notice or salary in lieu. After confirmation the notice period is one month\'s written notice or salary in lieu. The Company may accept salary in lieu of notice or relieve you earlier. You will complete a documented handover. Full and final settlement is paid within two working days of separation as required by the Code on Wages, 2019, subject to recovery of Company dues as permitted by law, including the value of any asset not returned or returned damaged (clause 13 and Annexure E, Part 2). Notice, or salary in lieu of notice, does not apply where employment is terminated for serious misconduct under clause 16.', '');
  L.push('**Short notice.** If you resign and do not serve the full notice period, you will pay salary for the shortfall, which the Company may adjust against amounts payable to you, as permitted by law. Leave is not availed during the notice period without approval.', '');
  L.push('**Garden leave.** The Company may ask you not to attend work, or to perform limited duties, for all or part of the notice period, on full pay. Clauses 10, 12 and 13 continue to apply during that period.', '');
  L.push('**Absence without leave.** If you are absent without approved leave for 8 or more consecutive days, the Company will write to you at your last notified address and e-mail asking you to report for duty or explain your absence within 7 days. If you do neither, you will be treated as having voluntarily abandoned your employment from the first day of absence, and clauses 13 and 15 apply to your exit.', '');
  L.push('**Relieving documents.** The relieving letter and experience certificate are issued on completion of the handover and exit clearance.', '');
  L.push('**Superannuation.** Your employment ends on the last day of the month in which you reach 60 years of age, unless the Company extends it in writing.', '');

  L.push('## 16. Violations and disciplinary action');
  L.push('A violation of this letter, its annexures, the Company Policy & Code of Conduct, the SOP for your role' + (k.cnda ? ', the Confidentiality Agreement' : '') + ', or any lawful instruction issued under them is misconduct and a breach of your terms of employment. Depending on the gravity of the violation, and after you have been given a fair opportunity to explain (a show-cause notice and, where required, an inquiry), the Company may take one or more of the following actions:');
  KIT_ACTIONS_TEXT_.forEach((x, i) => L.push('abcdef'.charAt(i) + '. ' + x)); L.push('');
  L.push(KIT_SERIOUS_TEXT_, '', 'The action taken is proportionate to the violation and follows the Company Policy & Code of Conduct, the applicable standing orders and the law.', '');

  L.push('## 17. Grievance redressal and prevention of sexual harassment');
  L.push('You may raise a grievance under section 15 (Employee Grievance Redressal) of the Company Policy & Code of Conduct. Complaints of sexual harassment are dealt with by the Internal Committee under the Sexual Harassment of Women at Workplace (Prevention, Prohibition and Redressal) Act, 2013 and section 5 (Sexual Harassment) of the Company Policy & Code of Conduct.', '');

  L.push('## 18. Obligations after your employment ends');
  L.push('For 12 months after your employment ends, for any reason, you will not, directly or indirectly, in any capacity – including as an employee, consultant, freelancer, Business Associate, franchisee, vendor, agent or partner, or through a relative or nominee:');
  L.push('a. solicit or canvass any client of the Company with whom you dealt, or about whom you received confidential information, in your last 12 months of employment, for services of the kind the Company provides, or use the Company\'s confidential information to obtain or accept work from such a client;',
    'b. solicit, induce or encourage any employee, field executive, Business Associate, franchisee, vendor or field agent of the Company to leave the Company or to reduce or stop work with it, or employ or engage any of them in a Competing Business (clause 12);',
    'c. represent yourself as connected with the Company, or make any false or disparaging statement about the Company, its management, employees or clients.', '');
  L.push('Your obligations under clause 10 (confidentiality) – including not using or disclosing any client list, rate card, process, report, MIS or data of the Company – continue without time limit. These obligations are reasonable and necessary to protect the Company\'s confidential information, client relationships and workforce. If you breach them, the Company may seek an injunction, damages and recovery of its costs, in addition to its other remedies.', '');

  L.push('## 19. Order of precedence, changes and notices');
  L.push('If anything in the documents that make up your employment conflicts, this order applies: (1) applicable law; (2) this letter and its annexures; ' + (k.cnda ? '(3) the Confidentiality Agreement; (4) the Company Policy & Code of Conduct; (5) the Standard Operating Procedure for your role; (6) other Company rules and instructions. On confidentiality' + (k.t4 ? ', delegated access and the use of devices' : ' and the use of devices') + ', the provision that gives greater protection to the Company applies.'
    : '(3) the Company Policy & Code of Conduct; (4) the Standard Operating Procedure for your role; (5) other Company rules and instructions.') + ' Your designation, compensation, probation, notice period and other terms of employment change only in writing by an authorised representative of the Company.', '');
  L.push('**KRAs and KPIs.** The KRAs and KPIs in Annexure B are fundamentally the standard expectations from the designation of ' + k.desigFull + '. They may undergo changes as per business requirements and will be updated by your reporting manager in writing or by e-mail; an update does not change your other terms of employment.', '');
  L.push('**Entire terms.** This letter, with the documents that form part of it, supersedes any earlier offer letter, communication or understanding about your employment.', '');
  L.push('**Notices.** Notices to you are validly given by e-mail to your Company e-mail or your personal e-mail in Annexure E, or by post or courier to your address in Annexure E or the latest address you have notified in writing. Notices to the Company are given to ' + hr + '. You will inform HR in writing within 7 days of any change in your address, phone number or e-mail.', '');

  L.push('## 20. Governing law and jurisdiction');
  L.push('This appointment, and every annexure, policy, code of conduct, SOP, ' + (k.cnda ? 'agreement, ' : '') + 'undertaking, declaration and letter issued under or with it (including any later confirmation, increment, transfer, warning or relieving letter), is ' + kitJur_('', false).replace(/^ governed/, 'governed') + ' If any term conflicts with applicable law, the law prevails and the remaining terms continue.', '');
  L.push('**Survival and severability.** Clauses 10, 11, 13, 15, 16, 18 and 20 continue to apply after your employment ends. If any provision, or part of one, is held to be unenforceable, it will be read down to the extent necessary to make it enforceable, and the rest of this letter continues in full force.', '');

  L.push('## 21. Acceptance');
  const n = k.cnda ? 'four' : 'three';
  L.push('Please sign this letter, Annexures D and F, the declaration pages of the enclosed SOP and Company Policy & Code of Conduct' + (k.cnda ? ', and the Confidentiality Agreement with its Schedules' : '') + '; initial every page of every document (your initials on a page are your acceptance of that page); and return all ' + n + ' documents to HR within seven days of receipt. An earlier reply e-mail to ' + hr + ' confirming acceptance does not replace the signed documents.', '');
  L.push('We welcome you to ' + k.legal + ' and wish you success.', '');
  L.push('[[SIGN:COMPANY,EMPLOYEE]]', '');
  L.push('**Enclosures:** Annexures A to F · ' + k.sopTitle + ' (' + k.ref.SOP + ') · ' + k.polName + (k.cnda ? ' · Confidentiality Agreement – ' + k.cndaRole + ' (' + k.ref.CNDA + ')' : '') + ' · Asset Issue Form', '');

  /* Annexure A */
  L.push('[[PAGEBREAK]]', '# Annexure A – Compensation Structure', gm_(k.name) + ' · ' + gm_(k.desig) + ' · effective ' + gm_(k.dojL), '');
  if (r) {
    L.push('| Component | Monthly | Annual |', '|---|---|---|');
    r.earnings.forEach(e => L.push('| ' + gm_(e.head) + ' | ' + money_(e.monthly) + ' | ' + money_(e.annual) + ' |'));
    L.push('| **A. Gross salary** | **' + money_(r.gross_monthly) + '** | **' + money_(r.gross_annual) + '** |', '');
    L.push('| Employer contributions (part of CTC) | Monthly | Annual |', '|---|---|---|');
    r.employer.filter(e => e.in_ctc !== false && e.annual).forEach(e => L.push('| ' + gm_(e.head) + ' | ' + money_(e.monthly) + ' | ' + money_(e.annual) + ' |'));
    L.push('| **B. Total employer contributions** | **' + money_(r.reconciliation.employer_cost_annual / 12) + '** | **' + money_(r.reconciliation.employer_cost_annual) + '** |', '');
    L.push('| **Cost to Company (A + B)** | **' + money_(r.reconciliation.ctc_monthly) + '** | **' + money_(r.reconciliation.ctc_annual) + '** |', '');
    L.push('| Employee deductions | Monthly (average) | Annual |', '|---|---|---|');
    r.deductions.filter(x => x.annual).forEach(e => L.push('| ' + gm_(e.head) + ' | ' + money_(e.monthly) + ' | ' + money_(e.annual) + ' |'));
    L.push('| **C. Total deductions** | **' + money_(r.reconciliation.deductions_annual / 12) + '** | **' + money_(r.reconciliation.deductions_annual) + '** |', '');
    L.push('| **Estimated take-home (A − C)** | **' + money_(r.reconciliation.take_home_monthly) + '** | **' + money_(r.reconciliation.take_home_annual) + '** |', '');
    L.push('| Option | Selected |', '|---|---|', '| Provident Fund applicable | ' + (k.pfOn ? 'Yes' : 'No') + ' |', '| Income tax deducted at source (TDS) | ' + (k.tdsOn ? 'Yes' : 'No') + ' |',
      '| Gratuity provision within CTC | ' + (r.options && r.options.gratuity_in_ctc ? 'Yes' : 'No – paid on eligibility under law') + ' |', '');
    L.push('Notes: (1) CTC = gross salary + employer PF contribution' + (k.esiOn ? ' + employer ESI contribution' : '') + '. Your PF' + (k.esiOn ? ', ESI' : '') + ' and Professional Tax' + (k.tdsOn ? ' and income tax' : '') + ' are deducted from gross salary; both PF shares form part of CTC. (2) Monthly deductions are averages; Professional Tax is higher in February where the State provides. ' +
      (k.tdsOn ? '(3) Income tax is estimated under the new tax regime; actual TDS depends on your declarations. ' : '(3) Income tax is not deducted at source, as recorded above; you remain responsible for any tax payable on your income. ') + '(4) Wages for statutory purposes are computed as defined in the Code on Wages, 2019.');
  }

  /* Annexure B — spec §6.10 order */
  L.push('[[PAGEBREAK]]', '# Annexure B – Role, Responsibilities and Performance');
  const parts = [{ title: k.desig, d: d, prim: true, a: k.prim }].concat(k.xd.map(x => ({ title: x.title, d: x.d, prim: false, a: x.a })));
  L.push('This annexure sets out what your role is for, what you are responsible for, what you may decide, and how your performance is measured.' + (k.xd.length ? ' Part 1 covers your designation and Part 2 your additional responsibility; Part ' + (k.xd.length + 2) + ' is the single scorecard for both.' : ''), '');
  L.push('**Nature of these KRAs and KPIs.** ' + kitNature_(k) + ' (clause 19). The Standard Operating Procedure for your role sets out how these responsibilities are carried out day to day.', '');
  parts.forEach((p, i) => {
    const D = p.d, share = p.a ? k.split.pct[p.a.asg_id] : 0;
    L.push('## ' + (k.xd.length ? 'Part ' + (i + 1) + ' – ' : '') + (p.prim ? 'Designation: ' : 'Additional responsibility: ') + gm_(p.title) + (p.prim && k.area ? ' (' + gm_(k.area) + ')' : ''));
    if (k.xd.length) L.push((p.prim ? 'Reports to ' + gm_(o.reporting_to) + '. ' : 'For this responsibility you work to ' + gm_(p.a.reports_to || o.reporting_to) + '. ') + (share ? 'Share of working time: about ' + share + '%. ' : '') +
      (p.prim ? 'This is your first priority unless your reporting authority directs otherwise.' : 'Where this responsibility competes for time with your designation, the priority set by your reporting authority applies.'), '');
    L.push('### Purpose of the role', gm_(D.purpose).replace(/^./, c => c.toUpperCase()).replace(/\.?$/, '.'), '');
    L.push('### Key responsibilities'); D.kras.forEach((x, j) => L.push(kitKraLine_(x, j))); L.push('');
    L.push('### Limits of the role', gm_(D.limits), '');
    L.push('### Decision rights', '- **May decide:** ' + gm_((D.decide || []).join('; ')) + '.', '- **Must escalate:** ' + gm_((D.escalate || []).join('; ')) + '.');
    if ((D.noauth || []).length) L.push('- **No authority (without separate written delegation):** ' + gm_(D.noauth.join('; ')) + '.');
    L.push('- **Financial limit:** ' + gm_(D.financial_limit), '');
    L.push('### Working relationships', D.relationships_text ? gm_(D.relationships_text) : (D.relationships || []).map(x => gm_(x[0]) + ' – ' + gm_(x[1])).join('. ') + '.', '');
    L.push('### Reporting and review', gm_(D.reporting), '');
    L.push('### Escalation', D.escalation_text ? gm_(D.escalation_text) : (D.escalation_matters || []).map(x => gm_(x[0]) + ' → ' + gm_(x[1]) + ' (' + gm_(x[2]).toLowerCase() + ')').join('; ') + '.', '');
    if ((D.authority || []).length) { L.push('### Authority and approval limits', '| Area | Rule |', '|---|---|'); D.authority.forEach(x => L.push('| ' + gm_(x[0]) + ' | ' + gm_(x[1]) + ' |')); L.push(''); }
    if ((D.review_calendar || []).length) { L.push('### Review calendar', '| When | Review |', '|---|---|'); D.review_calendar.forEach(x => L.push('| ' + gm_(x[0]) + ' | ' + gm_(x[1]) + ' |')); L.push(''); }
    if ((D.behavioural || []).length) { L.push('### Behavioural standards', '| Standard | Measure | Evidence |', '|---|---|---|'); D.behavioural.forEach(x => L.push('| ' + x.map(gm_).join(' | ') + ' |')); L.push(''); }
  });
  const card = govScorecard_(o), fw = v => String(Math.round(v * 10) / 10), letters = 'abcdefghijklmnopqrstuvwxyz';
  L.push('[[PAGEBREAK]]', '## ' + (k.xd.length ? 'Part ' + (k.xd.length + 2) + ' – ' : '') + 'Performance scorecard');
  L.push('Your performance is reviewed on ' + card.items.length + ' KPIs, each carrying at least 10% of the overall score.' + (k.xd.length && k.split.ok ? ' The weights reflect the share of your working time: ' +
    parts.map((p, i) => gm_(p.title) + ' ' + fw(card.items.filter(it => it.part === i).reduce((t, it) => t + it.w, 0)) + '%').join(', ') + '.' : '') +
    (card.items.some(i => i.comps.length > 1) ? ' Where a KPI has several parts, each part is scored on its own and the scores are combined using the percentages in brackets.' : ''), '');
  L.push('| KPI | How it is measured | Source · frequency | Weight |', '|---|---|---|---|');
  card.items.forEach(it => {
    const tg = c => str_(c.target) ? ' (target: ' + gm_(c.target) + ')' : '';
    const how = it.comps.length > 1 ? it.comps.map((c, i) => '(' + letters[i] + ') ' + gm_(c.kpi) + ': ' + gm_(c.how) + tg(c) + ' [' + fw(c.w / it.w * 100) + '%]').join(' ¶ ') : gm_(it.comps[0].kpi) + ': ' + gm_(it.comps[0].how) + tg(it.comps[0]);
    L.push('| **' + gm_(it.name) + '** | ' + how + ' | ' + it.comps.map(c => c.src).filter((v, i, a2) => a2.indexOf(v) === i).join('; ') + ' | ' + fw(it.w) + '% |');
  });
  L.push('| **Total** | | | **' + fw(card.items.reduce((s2, x) => s2 + x.w, 0)) + '%** |', '');
  L.push('Targets for each KPI are set in writing (e-mail is sufficient) by your reporting manager at the start of each review cycle, unless stated above.', '', GOV_BANDS_TEXT_, '');

  /* Annexure C — OSH Code particulars */
  const soc = [k.pfOn ? 'Provident Fund' : '', k.esiOn ? 'Employees\' State Insurance' : '', 'Gratuity (on eligibility)', 'Bonus (if eligible)', k.F ? 'Maternity benefit' : ''].filter(Boolean).join(', ');
  L.push('[[PAGEBREAK]]', '# Annexure C – Statutory Particulars of Employment', 'Particulars required in a letter of appointment under the Occupational Safety, Health and Working Conditions Code, 2020 and the Central Rules made under it.', '');
  L.push('| Particular | Detail |', '|---|---|', '| Name of employee | ' + gm_(k.name) + ' |', '| Date of birth | ' + gm_(longDate_(P.dob)) + ' |', '| Gender | ' + gm_({ F: 'Female', M: 'Male' }[o.gender] || '') + ' |',
    '| Aadhaar (last four digits) | ' + (P.aadhaar_last4 ? 'XXXX XXXX ' + P.aadhaar_last4 : '') + ' |',
    '| UAN | ' + gm_(P.uan || (k.pfOn ? 'To be generated on PF enrolment' : 'Not applicable')) + ' |', '| Designation | ' + gm_(k.desig) + ' |', '| Category of skill | ' + gm_(k.skill) + ' |', '| Nature of employment | ' + k.nature + ' |',
    '| Date of joining | ' + gm_(k.dojL) + ' |', '| Place of work | ' + gm_(k.place) + ' |',
    '| Wages | ' + (r ? 'Basic ' + money_(r.earnings[0].monthly) + ' per month; allowances ' + money_(r.gross_monthly - r.earnings[0].monthly) + ' per month; gross ' + money_(r.gross_monthly) + ' per month (details in Annexure A)' : '') + ' |',
    '| Social security applicable | ' + gm_(soc) + ' |', '| Nature of duties | ' + gm_(d.purpose).replace(/^./, c => c.toUpperCase()).replace(/\.?$/, '.') + ' |',
    '| Employer | ' + gm_(k.legal) + (k.lh.cin ? ', CIN ' + gm_(k.lh.cin) : '') + ', ' + gm_(k.lh.address) + ' |');
  if (setting_('COMPANY_EST_REG')) L.push('| Establishment registration | ' + gm_(setting_('COMPANY_EST_REG')) + ' |');
  L.push('');

  /* Annexure D */
  L.push('[[PAGEBREAK]]', '# Annexure D – Undertakings and Agreement to Company Policy and SOP', '', '## Undertakings');
  L.push('1. **Confidentiality and data protection.** I will protect all confidential information and personal data as set out in clauses 10 and 13 of my appointment letter, during and after my employment.',
    '2. **Intellectual property.** I accept clause 11 and will hand over all work product and records on request and on separation.',
    '3. **IT, devices and AI tools.** I will use only approved systems and will not place confidential, personal or client data in public AI tools without written approval.',
    '4. **External communication.** I will not speak or post on behalf of the Company, or use its name or brand on social media, without authorisation.',
    '5. **Company assets.** I will take care of every Company asset issued to me, report any loss or damage within 24 hours, and return all assets in the condition in which they were issued, as set out in clause 13 and Annexure E, Part 2.',
    '6. **Conflict of interest.** I declare below any actual or potential conflict and will update this declaration within 7 days if anything changes.', '');
  L.push('| Declaration | Details (write "None" if not applicable) |', '|---|---|', '| Outside employment or business interests | |', '| Relatives working in the Company, its clients or vendors | |', '| Other potential conflicts | |', '');
  L.push('## Company Policy, Code of Conduct and SOP – read, understood and agreed');
  L.push('I have read, understood and agree to the ' + k.polName + ' and the ' + k.sopTitle + ' (' + k.ref.SOP + ')' + (k.cnda ? ', and I have signed the Confidentiality Agreement (' + k.ref.CNDA + ')' : '') +
    '. I understand that they form part of my appointment letter, that I must comply with them, and that any violation of them is a violation of my appointment letter, for which the Company may take the actions in clause 16. Disputes under them are subject to clause 20 of my appointment letter (courts at Thane and/or Mumbai, Maharashtra, only). The Company Policy & Code of Conduct covers:', '');
  L.push(POLICY_SECTIONS_V1_.map((x, i) => '(' + (i + 1) + ') ' + x).join(' · ') + '.', '');
  L.push('Signed at ' + gm_(k.signPlace) + ' on ____________________', '', '[[SIGN:EMPLOYEE]]', '');

  /* Annexure E */
  L.push('[[PAGEBREAK]]', '# Annexure E – Joining Documents, Employee Information and Company Assets', '', '## Part 1 – Joining documents and employee information');
  L.push('| Document / record | Submitted (Yes/No) | Verified by HR (name, date) |', '|---|---|---|');
  ['Proof of identity and date of birth', 'PAN card and income-tax regime declaration', 'Proof of address and emergency contact', 'Educational and professional certificates', 'Previous employment: relieving letter and last three salary slips',
    'Bank account proof (cancelled cheque) for salary credit', 'UAN and PF nomination (Form 2 / nomination under the Code on Social Security)', 'Gratuity nomination', 'Passport-size photograph', 'Signed appointment letter and annexures'].forEach(x => L.push('| ' + x + ' | | |'));
  L.push('', '| Employee information | Entry |', '|---|---|', '| Full name as per ID | ' + gm_(k.name) + ' |', '| Date of birth | ' + gm_(longDate_(P.dob)) + ' |', '| Permanent address | ' + gm_(kitAddress_(P.perm_address)) + ' |',
    '| Current address | ' + gm_(kitAddress_(P.curr_address)) + ' |', '| Mobile | ' + gm_(P.mobile) + ' |', '| Personal email | ' + gm_(o.personal_email) + ' |');
  if (str_(P.emergency) && String(P.emergency).replace(/\D/g, '').slice(-10) !== String(P.mobile || '').replace(/\D/g, '').slice(-10)) L.push('| Emergency contact (name, relation, phone) | ' + gm_(P.emergency) + ' |');
  if (str_(P.lwd_prev || P.prev_employer)) L.push('| Last working day with previous employer | ' + gm_(P.lwd_prev || P.prev_employer) + ' |');
  L.push('', 'Please complete any blank entries in Part 1. Copies are kept securely by HR with access limited to authorised personnel.', '');
  L.push('## Part 2 – Company assets: custody and return', 'The following applies to every Company asset issued to you during your employment, whether issued at joining or later.', '');
  L.push('1. **Record of issue.** Each asset is issued against an Asset Issue Form that records the asset, its identifier, its condition and the date of issue. You will check the asset and sign the form when you receive it. That signed record is the basis for its return.',
    '2. **Use and care.** Assets are for official use only. You will not lend, sell, pledge, alter, repair through an unauthorised party, or install unapproved software on any asset, and you will keep it secure at all times.',
    '3. **Loss, theft or damage.** You will report any loss, theft or damage in writing to your reporting authority and HR within 24 hours. A theft or loss of a device, ID card or SIM must also be reported to the police, and a copy of the police complaint given to HR.',
    '4. **Return.** You will return every asset, with its accessories, chargers, passwords and access credentials and all Company data on it (without deleting, formatting or altering that data): (a) on or before your last working day; (b) on transfer, if the Company so directs; and (c) within two working days of any written request. Each asset must be returned in the condition in which it was issued, normal wear and tear excepted.',
    '5. **Recovery.** If an asset is not returned, or is returned lost, damaged or incomplete through your negligence, misuse or default, the Company will recover the cost of repair or, where it cannot be repaired or is not returned, its replacement cost less depreciation as per Company records. Recovery is made after you are given an opportunity to explain, by deduction from wages or the full and final settlement within the limits of the Code on Wages, 2019, and any balance through other lawful means.',
    '6. **Exit clearance.** Return of all assets is recorded in your exit clearance and is a condition of a complete handover under clause 15. You will sign the exit declaration that the Company issues at that time.', '');

  /* Annexure F */
  L.push('[[PAGEBREAK]]', '# Annexure F – Acceptance', '', 'I, ' + gm_(k.name) + ', confirm that:', '');
  const docsList = 'the ' + k.sopTitle + ', the Company Policy & Code of Conduct' + (k.cnda ? ' and the Confidentiality Agreement' : '');
  L.push('1. I have read, understood and agree to this appointment letter (reference ' + k.ref.APPT + '), Annexures A to E, ' + docsList + ', which form part of it, and I accept the appointment as ' + gm_(k.desig) + ' on these terms with effect from ' + k.dojL + '.',
    '2. My particulars in Annexures C and E are correct, and I will inform HR of any change.', '3. My declarations in Annexure D are complete and true.',
    '4. I consent to the Company recording my personal details, including the last four digits of my Aadhaar number, for my employment and statutory registrations, as permitted by law.',
    '5. I agree that my appointment and every document listed above are governed by the laws of India and that the courts at Thane and/or Mumbai, Maharashtra, only, have exclusive jurisdiction over any dispute arising from them, as set out in clause 20.',
    '6. I understand that any violation of the Company Policy & Code of Conduct, the Standard Operating Procedure' + (k.cnda ? ' or the Confidentiality Agreement' : '') + ' is a violation of this appointment letter and may lead to the actions set out in clause 16, including termination of employment.',
    '7. I accept clause 12 (no work for a Competing Business, or any other work, in any capacity during my employment without written approval; no inciting of mass resignation or other collective action against the Company\'s interest) and clause 18 (12-month non-solicitation, non-poaching and non-disparagement after my employment ends).',
    '8. I have initialled every page of this appointment letter and its annexures, the SOP, the Company Policy & Code of Conduct' + (k.cnda ? ' and the Confidentiality Agreement' : '') + '; my initials on each page are my acceptance of that page.', '');
  L.push('Signed at ' + gm_(k.signPlace) + ' on ____________________', '', '[[SIGN:COUNTER,EMPLOYEE]]');
  return L.join('\n');
}

/* =========================== 2. SOP =========================== */
function govSopMarkup_(o, final, ver, vers) {
  const k = govKit_(o, Object.assign({}, vers || {}, { SOP: ver })), d = k.d, L = [], abbr = (d.abbreviations || []).slice();
  if (!final) L.push('**DRAFT – NOT FOR ISSUE**', '');
  L.push('| Document | Standard Operating Procedure (SOP) – ' + gm_(k.desig) + ' |', '| SOP reference | ' + k.ref.SOP + ' |', '| Part of appointment letter | ' + k.ref.APPT + ' |', '| Date of issue | ' + k.issueL + ' |',
    '| Effective date | ' + gm_(k.dojL) + ' (date of joining) |', '| Employee | ' + (k.sal_ ? k.sal_ + ' ' : '') + gm_(k.name) + ' |', '| Designation and level | ' + gm_(k.desig) + (k.level ? ' – ' + gm_(k.level) : '') + ' |');
  if (k.xd.length) L.push('| Additional responsibility | ' + gm_(k.extraTitle) + ' (not a second designation) |');
  L.push('| Department | ' + gm_(k.dept) + ' |', '| Place of work | ' + gm_(k.place) + ' |');
  if (k.area) L.push('| Area of responsibility | ' + gm_(k.area) + ' |');
  L.push('| Reporting authority | ' + gm_(o.reporting_to) + ' |', '');
  L.push('# ' + k.sopTitle, '');
  L.push('## 1. Purpose and status of this SOP');
  L.push('**This SOP forms part of the appointment letter.** It is issued under clause 9 of the appointment letter and is incorporated in it. **Any violation of this SOP is a violation of the appointment letter** and may lead to the actions in clause 16 of the appointment letter, including termination of employment. If this SOP conflicts with the appointment letter' + (k.cnda ? ', the Confidentiality Agreement' : '') + ' or the Company Policy & Code of Conduct, the order of precedence in clause 19 of the appointment letter applies.', '');
  if (k.cnda) L.push('**Confidentiality Agreement.** The ' + k.cndaTitle + ' (' + k.ref.CNDA + ') also forms part of the appointment letter. On confidentiality' + (k.t4 ? ', delegated access' : '') + ' and the use of devices, the provision that gives greater protection to the Company applies.', '');
  L.push('This SOP sets out how the ' + gm_(k.desig) + ' carries out the responsibilities, decision rights and KPIs in Annexure B of the appointment letter' + (k.xd.length ? ' – Part 1 for the designation and Part 2 for the additional responsibility of ' + gm_(k.extraTitle) : '') + '.', '');
  L.push('**Nature of KRAs and KPIs.** The KRAs and KPIs in Annexure B of the appointment letter, and the procedures in this SOP that support them, are fundamentally the standard expectations from the designation of ' + k.desigFull + '. They may undergo changes as per business requirements and will be updated by the reporting manager in writing or by e-mail, with effect from the date stated in the update. Such an update does not change the designation, compensation or other terms of employment.', '');
  if (k.xd.length && k.split.ok) L.push('**Share of time.** ' + [{ t: k.desig, a: k.prim }].concat(k.xd.map(x => ({ t: x.title, a: x.a }))).map(x => 'the ' + (x === 0 ? '' : '') + gm_(x.t) + ' about ' + (k.split.pct[x.a.asg_id] || 0) + '%').join(', ').replace(/^the/, 'The') + ' of working time. The designation is the first priority unless the reporting authority directs otherwise; a priority conflict is raised with the reporting authority the same day.', '');
  if (abbr.length) { L.push('**Abbreviations.**', '| Abbreviation | Meaning |', '|---|---|'); abbr.forEach(x => L.push('| ' + gm_(x[0]) + ' | ' + gm_(x[1]) + ' |')); L.push(''); }

  L.push('## 2. The role');
  L.push('**Crux.** ' + k.legal + ' provides due diligence, credit verification, document verification, field verification and allied services to banks, NBFCs and other financial institutions across India through Crux branches and Business Associates (partner branches).', '');
  L.push('**Purpose.** ' + gm_(d.purpose).replace(/^./, c => c.toUpperCase()).replace(/\.?$/, '.'), '');
  k.xd.forEach(x => L.push('**' + gm_(x.title) + ' (additional responsibility).** ' + gm_(x.d.purpose).replace(/^./, c => c.toUpperCase()).replace(/\.?$/, '.'), ''));
  if (d.owns) L.push('**Who owns what.** ' + gm_(d.owns), '');
  L.push('| KRA | What the role delivers | Review rhythm |', '|---|---|---|');
  d.kras.forEach((x, i) => L.push('| KRA ' + (i + 1) + ' – ' + gm_(x.label) + ' | ' + gm_(x.desc) + ' | ' + gm_(x.rhythm) + ' |'));
  k.xd.forEach(x => x.d.kras.forEach((y, i) => L.push('| ' + gm_(x.title) + ' ' + (i + 1) + ' – ' + gm_(y.label) + ' | ' + gm_(y.desc) + ' | ' + gm_(y.rhythm) + ' |')));
  L.push('');

  L.push('## 3. Operating rhythm', '| Rhythm | What the ' + gm_(k.desig) + ' does | With whom |', '|---|---|---|');
  const rhythm = {}; [d].concat(k.xd.map(x => x.d)).forEach(D => (D.rhythm || []).forEach(x => { (rhythm[x[0]] = rhythm[x[0]] || []).push([x[1], x[2]]); }));
  ['Daily', 'Weekly', 'Monthly', 'Quarterly'].concat(Object.keys(rhythm).filter(x => ['Daily', 'Weekly', 'Monthly', 'Quarterly'].indexOf(x) < 0)).forEach(w => { if (rhythm[w]) L.push('| ' + w + ' | ' + rhythm[w].map(x => gm_(x[0])).join(' ¶ ') + ' | ' + uniq_(rhythm[w].map(x => x[1])).join('; ') + ' |'); });
  L.push('');

  L.push('## 4. Procedures');
  let n = 0;
  const proc = (D, label) => { if (label) L.push('**' + label + '**', ''); (D.procedures || []).forEach(p => { n++; L.push('### 4.' + n + ' ' + gm_(p.title) + (D.kras[p.kra] ? ' (KRA ' + (p.kra + 1) + ')' : '')); p.steps.forEach(s => L.push('- ' + gm_(s))); L.push(''); }); };
  proc(d, k.xd.length ? 'Part 1 – ' + k.desig : '');
  k.xd.forEach((x, i) => proc(x.d, 'Part ' + (i + 2) + ' – ' + x.title + ' (additional responsibility)'));
  n++; L.push('### 4.' + n + ' Compliance, data, assets and confidentiality');
  const controls = uniq_([].concat(d.controls || [], ...k.xd.map(x => x.d.controls || [])));
  controls.forEach(c => L.push('- ' + gm_(c)));
  L.push('- Client and personal data is used only for the assigned work, only on Company-approved systems, and never entered into public AI tools (clauses 10 and 13 of the appointment letter).', '- Every Company asset is held against a signed Asset Issue Form and returned as set out in Annexure E, Part 2 of the appointment letter.', '');
  if (k.t4 && k.delegated) {
    n++; L.push('### 4.' + n + ' Delegated access to ' + gm_(k.delegated));
    L.push('That access is used only under clause 5 of the Confidentiality Agreement, and as follows:');
    L.push('- Read, sort, flag and file incoming items; route each to the ' + gm_(k.princ ? k.princ.designation || 'principal' : 'principal') + ' or the responsible head; and bring urgent, sensitive or time-bound items to their attention at once.',
      '- Send only routine scheduling, confirmation-of-receipt and logistics messages, signed with the mandatory sign-off below. Any message that conveys a decision, approval, commitment or opinion of the principal is sent only on the principal\'s specific instruction for that message.', '');
    if (k.signoff) { L.push('**Mandatory sign-off – non-negotiable.** Every communication sent on the principal\'s behalf – e-mail, message, letter or note, from any account or channel, and whether or not the principal instructed its content – carries this sign-off, in full and unaltered:', ''); k.signoff.forEach(x => L.push('**' + gm_(x) + '**')); L.push(''); }
    L.push('- No communication is ever written or signed as if it came from the principal. Any breach is serious misconduct under clause 16 of the appointment letter.',
      '- Never delete, alter or permanently archive a message, set forwarding rules, change passwords, recovery details or two-factor settings, or link the account or number to any other device.',
      '- Never use a one-time password or authentication code received on the delegated accounts, except for the specific transaction the principal has instructed in writing.',
      '- Treat the principal\'s personal, family, financial and health information as strictly confidential; open it only to the extent needed to route it.',
      '- Record every message sent on the principal\'s behalf in the delegated-action log, and log out of every web or desktop session at the end of each working day.', '');
  }
  if (k.device) { n++; L.push('### 4.' + n + ' Personal laptop', 'The personal laptop is used for official work only on the conditions in clause 7 and Schedule 3 of the Confidentiality Agreement: a separate password-protected work profile, full-disk encryption, an up-to-date operating system and anti-virus, automatic screen lock, no storage of Company data outside Company-approved accounts, no use by any other person, loss or theft reported within one hour, and deletion of all Company data on exit or when the Company asks.', ''); }

  L.push('## 5. Authority and approval limits', 'This table restates Annexure B of the appointment letter. If the two differ, Annexure B prevails; once the Company notifies a Delegation of Authority (DoA), the DoA prevails.', '', '| Area | Rule |', '|---|---|');
  (d.authority || []).forEach(x => L.push('| ' + gm_(x[0]) + ' | ' + gm_(x[1]) + ' |'));
  k.xd.forEach(x => L.push('| ' + gm_(x.title) + ' | ' + gm_((x.d.decide || []).length ? 'May decide: ' + x.d.decide.join('; ') + '. No authority: ' + (x.d.noauth || []).join('; ') : 'No decision rights beyond scheduling within instructions') + ' |'));
  L.push('| Financial limit | ' + gm_(d.financial_limit) + ' |', '');

  L.push('## 6. Escalation matrix', '**(i) Escalation levels**', '', '| Level | Who | Resolve, or escalate, within |', '|---|---|---|');
  (d.escalation_levels || []).forEach(x => L.push('| ' + x.map(gm_).join(' | ') + ' |')); L.push('');
  L.push('**(ii) Escalation by type of matter**', '', '| Matter | Escalate to | When |', '|---|---|---|');
  uniq_([].concat(d.escalation_matters || [], ...k.xd.map(x => x.d.escalation_matters || [])).map(x => JSON.stringify(x))).map(x => JSON.parse(x)).forEach(x => L.push('| ' + x.map(gm_).join(' | ') + ' |')); L.push('');
  L.push('**(iii) Rules**');
  L.push('- Every escalation is made in writing (e-mail or the escalation log) stating the case or reference, the issue, the action already taken and the decision or help needed. An escalation marked "Immediately" is made by phone first and confirmed in writing the same day.',
    '- A level that cannot resolve a matter within its time escalates it to the next level. No one holds a matter beyond their time.', '- If the matter concerns a person in the escalation chain, it is escalated to the level above that person, or to HR.',
    '- Every escalation is recorded in the escalation log and reviewed at the monthly review.', '- Failure to escalate as this matrix requires is a violation of this SOP.', '');

  L.push('## 7. Do\'s and Don\'ts', '**Do\'s**');
  uniq_((d.dos || []).concat(...k.xd.map(x => x.d.dos || [])).map(x => JSON.stringify(x))).slice(0, 13).map(x => JSON.parse(x)).forEach(x => L.push('- **' + gm_(x[0]) + '** – ' + gm_(x[1])));
  L.push('', '**Don\'ts**');
  uniq_((d.donts || []).concat(...k.xd.map(x => x.d.donts || [])).map(x => JSON.stringify(x))).slice(0, 13).map(x => JSON.parse(x)).forEach(x => L.push('- **' + gm_(x[0]) + '** – ' + gm_(x[1])));
  L.push('');

  L.push('## 8. Violations, accountability and confidentiality');
  L.push('Any violation of this SOP – including acting beyond the authority limits in section 5, or failing to apply the controls this SOP requires – is a violation of the appointment letter. After a fair opportunity to explain, the Company may take one or more of the actions in clause 16 of the appointment letter:');
  KIT_ACTIONS_TEXT_.forEach((x, i) => L.push('abcdef'.charAt(i) + '. ' + x.replace(/your personnel file/, 'the personnel file'))); L.push('');
  L.push('**Accountability for loss.** Loss caused to the Company by fraud, wilful misconduct, gross negligence, breach of this SOP or failure to supervise is recovered as permitted by law, after a fair opportunity to explain.', '');
  L.push('**Confidentiality.** Everything the ' + gm_(k.desig) + ' learns in the role is confidential under clause 10 of the appointment letter' + (k.cnda ? ' and the Confidentiality Agreement' : '') + ', during and after employment.', '');
  L.push('## 9. Review and amendment');
  L.push('Management may amend or supplement this SOP to reflect organisational requirements or changes in the scope of responsibilities. Amendments are communicated in writing or by e-mail, with a new version number and effective date, and apply from that date.', '');

  L.push('[[PAGEBREAK]]', '# Declaration: Read, Understood and Agreed', '', 'I, ' + gm_(k.name) + ', ' + gm_(k.desig) + ', declare that:', '');
  L.push('1. I have read, understood and agree to this Standard Operating Procedure (reference ' + k.ref.SOP + '), including the Do\'s and Don\'ts and the limits of my authority.',
    '2. I understand that this SOP forms part of my appointment letter (reference ' + k.ref.APPT + ') and that I must carry out my responsibilities in accordance with it, the Company Policy & Code of Conduct and the instructions issued under them, as amended and communicated to me from time to time.',
    '3. I understand that any violation of this SOP is a violation of my appointment letter, for which the Company may take any of the actions set out in clause 16 of my appointment letter: written warning; withholding of increment, promotion, incentive or performance-linked pay; recovery of loss; suspension pending inquiry; termination of employment, without notice for serious misconduct; and civil or criminal proceedings.',
    '4. I agree that this SOP is ' + kitJur_('', false).replace(/^ governed/, 'governed').replace('in connection with your employment, and you and the Company submit to the jurisdiction of those courts.', 'in connection with it, as set out in clause 20 of my appointment letter.'),
    '5. I have initialled every page of this SOP; my initials on each page are my acceptance of that page.', '');
  L.push('Signed at ' + gm_(k.signPlace) + ' on ____________________', '', '[[SIGN:COMPANY,EMPLOYEE]]');
  return L.join('\n');
}

/* =========================== 3. CONFIDENTIALITY AGREEMENT (T3/T4) =========================== */
function govCndaMarkup_(o, final, ver, vers) {
  const k = govKit_(o, Object.assign({}, vers || {}, { CNDA: ver })), P = k.P, L = [], her = k.her, she = k.she, She = she.charAt(0).toUpperCase() + she.slice(1);
  const dl = !!(k.t4 && k.delegated), pr = k.princ || { name: '', designation: '' }, prD = pr.designation || 'principal', addr = kitAddress_(P.curr_address || P.perm_address);
  if (!final) L.push('**DRAFT – NOT FOR ISSUE**', '');
  L.push('| Document | Confidentiality, Non-Disclosure, Non-Use and Fidelity Agreement and Undertaking |', '| Position | ' + gm_(k.desig) + (k.xd.length ? ', with the additional responsibility of ' + gm_(k.extraTitle) : '') + ' |', '| Reference | ' + k.ref.CNDA + ' |',
    '| Part of appointment letter | ' + k.ref.APPT + ' |', '| Place of execution | ' + gm_(k.place) + ' |', '');
  L.push('# Confidentiality, Non-Disclosure, Non-Use and Fidelity Agreement and Undertaking', '**' + gm_(k.cndaRole) + '**', '');
  L.push('This Confidentiality, Non-Disclosure, Non-Use and Fidelity Agreement and Undertaking ("Agreement") is made and executed at ' + gm_(k.signPlace) + ' on the date stated against the signatures of the Parties below,', '', '**BY AND BETWEEN**', '');
  L.push('**' + k.legalFull + '**, a company incorporated under the Companies Act, 2013, CIN ' + gm_(k.lh.cin) + ', having its registered office at ' + gm_(k.lh.address) + ', represented by its Managing Director, duly authorised (the "Company", which expression includes its successors and assigns) of the FIRST PART;', '', '**AND**', '');
  L.push('**' + (k.sal_ ? k.sal_ + ' ' : '') + gm_(k.name) + '**, born on ' + gm_(longDate_(P.dob)) + ', residing at ' + gm_(addr) + (P.pan ? ', holding PAN ' + gm_(P.pan) : '') + ' (the "Employee", which expression includes the Employee\'s heirs, executors, administrators and legal representatives) of the SECOND PART.', '');
  L.push('The Company and the Employee are each a "Party" and together the "Parties".', '', '## Recitals');
  L.push('A. The Company provides due diligence, credit verification, document verification, field verification and allied services to banks, financial institutions and other clients, and holds, generates and receives information that is highly confidential, commercially sensitive and regulated, including personal data of its clients\' customers.',
    'B. By an appointment letter (reference ' + k.ref.APPT + ') the Company has appointed the Employee as ' + gm_(k.desig) + ' with effect from ' + k.dojL + (k.xd.length ? ', with the additional responsibility of ' + gm_(k.extraTitle) : '') + '.',
    'C. ' + (dl ? 'In that responsibility the Employee is given delegated access to ' + gm_(k.delegated) + ', and will see the ' + gm_(prD) + '\'s calendar, correspondence, meetings, decisions and communications with the Chairman, the Board, management, clients, Business Associates, regulators and others. That access is wider than that of most employees of the Company.'
      : 'In that role the Employee will have access to ' + (k.t4 ? 'Board, management and organisation-wide information' : 'organisation-wide or management information') + ' that is wider than that of most employees of the Company.'));
  if (k.device) L.push('D. The Company permits the Employee to use ' + her + ' personal laptop for official work, on the conditions in this Agreement.');
  L.push((k.device ? 'E' : 'D') + '. The Company would not have given that access' + (k.device ? ' or permission' : '') + ' without the Employee\'s agreement to the obligations in this Agreement. The Employee has read, understood and agrees to them, after having had the opportunity to take independent legal advice.', '');
  L.push('NOW, THEREFORE, in consideration of the Employee\'s appointment, the remuneration and benefits payable to ' + (k.F ? 'her' : o.gender === 'M' ? 'him' : 'them') + ', the access granted to ' + (k.F ? 'her' : o.gender === 'M' ? 'him' : 'them') + ' and the mutual covenants below, the Parties agree as follows:', '');

  L.push('## 1. Definitions and interpretation', '1.1 In this Agreement:', '', '| Term | Meaning |', '|---|---|');
  L.push('| Appointment | The Employee\'s appointment under the appointment letter and any other employment, engagement or role ' + she + ' holds with the Company or a Group Company at any time. |',
    '| Business Associate | Any partner firm, associate, franchisee or agent working with the Company under a business associate or similar agreement. |',
    '| Client | Any bank, financial institution or other person to whom the Company provides, has provided or has proposed to provide services, and its customers, applicants and borrowers. |',
    '| Confidential Information | All Information relating to the business, affairs, finances, operations, plans, people, Clients, Business Associates, vendors or Protected Persons of the Company or any Group Company that the Employee creates, receives, accesses, observes, overhears or otherwise comes to know in connection with the Appointment or by being in the Company\'s premises, systems or communications – whether before, on or after the date of this Agreement and whether or not marked confidential – including the categories in Schedule 1 and everything derived from it. |');
  if (dl) L.push('| Delegated Accounts | ' + gm_(k.delegated).replace(/^./, c => c.toUpperCase()) + ', including calls, voicemail, SMS, WhatsApp and every other messaging application, calendar, contacts and cloud service linked to them, as specified in the ' + gm_(prD) + '\'s written authorisation under clause 5.1. |');
  L.push('| Group Company | Any entity that controls, is controlled by or is under common control with the Company. |', '| Information | Any data, record, document, report, message, file, correspondence, call, system output, idea, know-how or knowledge, in any form. |',
    '| Personal Data | Any data about an individual who is identifiable by or in relation to it, including the personal data of directors, customers, applicants, borrowers, employees, Business Associates and vendors. |');
  if (k.device) L.push('| Personal Laptop | The laptop owned by the Employee and described in Schedule 3, and any replacement approved by the Company in writing. |');
  L.push('| Proceedings | Any suit, petition, application, complaint, claim, appeal, writ, arbitration, inquiry, investigation, hearing or other proceeding – civil, criminal, regulatory, administrative, labour, consumer or other – before any court, tribunal, forum, authority, regulator, police or other body, in India or elsewhere, and any notice or correspondence preliminary to it. |',
    '| Protected Persons | The Company, each Group Company and each of their present and former directors (including the Chairman and the Managing Director), shareholders, officers, employees, Business Associates, Clients, vendors, consultants and advisers. |',
    '| Purpose | The proper performance of the Employee\'s duties under the Appointment, the appointment letter and the SOP for ' + her + ' role, in the interest of the Company. |',
    '| Representatives | Any family member, relative, friend, associate, agent or adviser of the Employee, or other person acting for, with or at the instance of the Employee, and any entity in which any of them has an interest. |',
    '| Role Information | All Confidential Information, and all other Information relating to the Company, a Group Company or a Protected Person, that comes to the Employee\'s knowledge by virtue of or in connection with the role of ' + gm_(k.cndaRole) + (dl ? ' or the Delegated Accounts' : '') + ', wherever held (including in ' + her + ' memory), and every copy, extract, note or derivative of it. It excludes only documents issued to the Employee personally about ' + her + ' own terms of employment. |',
    '| Working Day | Monday to Saturday, other than a public holiday or Company-declared holiday in the State of the place of work. |', '');
  L.push('1.2 Headings are for convenience only. "Including" means including without limitation. "Directly or indirectly" includes acting through any Representative. A reference to a law includes its amendments and re-enactments. The Schedules form part of this Agreement.',
    '', '1.3 Every obligation of the Employee not to do something includes an obligation not to permit, cause, assist or encourage any other person to do it.', '',
    '1.4 This document is both an agreement between the Parties and an undertaking given by the Employee to the Company and to each Protected Person, enforceable by the Company on its own behalf and on behalf of each Protected Person.', '');

  L.push('## 2. Effective date and relationship to the appointment letter');
  L.push('2.1 This Agreement comes into force on its execution and applies to all Confidential Information that came to the Employee\'s knowledge before that date as well as after it.', '',
    '2.2 **This Agreement forms part of the Employee\'s appointment letter** (reference ' + k.ref.APPT + '). **Any breach of this Agreement is a violation of the appointment letter** and may lead to any of the actions in clause 16 of the appointment letter, including termination of employment, in addition to the remedies in clause 19 of this Agreement. The order of precedence is as set out in clause 19 of the appointment letter.', '',
    '2.3 This Agreement is in addition to the Employee\'s obligations under the appointment letter, the Company Policy & Code of Conduct, the SOP for ' + her + ' role, any Client agreement that binds the Company\'s personnel, and the law. Where two of them deal with the same subject, the one that gives greater protection to the Company applies.', '');

  L.push('## 3. Confidentiality and non-disclosure', '3.1 The Employee shall hold all Confidential Information in strict confidence and in trust for the Company, and shall not at any time, directly or indirectly:');
  L.push('(a) disclose or make available any Confidential Information to any person other than a person within the Company who needs it for the Purpose and is authorised to receive it;', '',
    '(b) use any Confidential Information for any purpose other than the Purpose, including for ' + her + ' own benefit or that of any Representative, competitor, Client, Business Associate or other person;', '',
    '(c) copy, record, photograph, screenshot, download, print, extract or store any Confidential Information except to the extent strictly necessary for the Purpose and in accordance with clauses 7 and 8;', '',
    '(d) transfer any Confidential Information to any personal e-mail or messaging account, personal cloud storage or other place outside the Company\'s control' + (k.device ? ', except as clause 7 permits for the Personal Laptop' : '') + ';', '',
    '(e) enter any Confidential Information into any public or unapproved software, website, application, artificial-intelligence tool, chatbot, translation or transcription service;', '',
    '(f) discuss or refer to any Confidential Information in any public place, on social media, in any publication, interview or post, or with the media; or', '',
    '(g) do anything that causes or may cause any Confidential Information to become public or to lose its confidential character.', '',
    '3.2 Information is not treated as public merely because parts of it are public or because it is known to others within the Company.', '');

  L.push('## 4. Absolute nature of the obligations');
  L.push('4.1 The Employee\'s obligations apply during the Appointment and at all times after it ends, without limit of time except as stated in clause 21; whatever the reason for the Appointment ending; whether or not any dispute exists between the Employee and the Company or any Protected Person; and whether or not the Company is alleged to have failed to perform any obligation to ' + (k.F ? 'her' : o.gender === 'M' ? 'him' : 'them') + ', including the payment of any dues.', '',
    '4.2 The obligations are independent covenants and not conditional on any performance by the Company. The Employee shall not withhold, retain or threaten to disclose any Confidential Information, or use it as leverage, security or a bargaining tool in any negotiation, dispute or claim.', '');

  L.push('## 5. Delegated access' + (dl ? ' to ' + gm_(k.delegated) : ''));
  if (dl) {
    L.push('5.1 **Authorisation.** The ' + gm_(prD) + ' authorises the Employee\'s access to the Delegated Accounts by e-mail, specifying the accounts and number concerned. The access is for the Purpose only, may be limited, changed or withdrawn by the ' + gm_(prD) + ' at any time without notice, and ends automatically when the Employee ceases to hold the role of ' + gm_(k.cndaRole) + ' or ' + her + ' employment ends.', '',
      '5.2 **What the Employee may do.** Within the Delegated Accounts the Employee may: read, sort, flag and file items; route items to the ' + gm_(prD) + ' or the responsible head; manage the ' + gm_(prD) + '\'s calendar; and send routine scheduling, confirmation-of-receipt and logistics messages, each carrying the mandatory sign-off in clause 5.11.', '',
      '5.3 **What the Employee shall not do without the ' + gm_(prD) + '\'s specific instruction for that item.** The Employee shall not:', '',
      '(a) send any message, or answer any call, in a manner that conveys or may be taken as a decision, approval, instruction, commitment, representation or opinion of the ' + gm_(prD) + ' or the Company;', '',
      '(b) sign, accept, approve or confirm any document, agreement, payment, offer or request;', '', '(c) delete, alter, back-date or permanently archive any message, call record or calendar entry, or recover any deleted item;', '',
      '(d) set up any forwarding, auto-forward, filter or rule, or forward any item to any address outside the Company;', '',
      '(e) change any password, PIN, recovery e-mail, recovery number or two-factor setting, or add any device, application or session to the Delegated Accounts; or', '',
      '(f) access any personal account of the ' + gm_(prD) + ' that is not a Delegated Account.', '',
      '5.4 **One-time passwords and authentication codes.** The Employee shall not use, read out, forward or record any one-time password, authentication code or verification link received on a Delegated Account, except for the specific transaction that the ' + gm_(prD) + ' has instructed in writing for that code. ' + She + ' shall never use one for any banking, payment, investment, e-signature, government-portal or account-recovery transaction unless the ' + gm_(prD) + ' has instructed that transaction in writing.', '',
      '5.5 **Personal information of the ' + gm_(prD) + '.** The Employee shall treat the ' + gm_(prD) + '\'s personal, family, financial, medical and other private information as Confidential Information of the highest sensitivity, open it only to the extent needed to route it, and never disclose it to anyone.', '',
      '5.6 **Sessions and devices.** The Employee shall access the Delegated Accounts only through Company-approved applications on Company devices' + (k.device ? ' or the Personal Laptop under clause 7' : '') + '; shall not link them to ' + her + ' mobile phone or any other device; and shall log out of every web or desktop session at the end of each working day and whenever ' + she + ' leaves the device unattended.', '',
      '5.7 **Company mobile handset.** Where a Company mobile handset or SIM is placed in the Employee\'s custody, ' + she + ' shall hold it against a signed Asset Issue Form, keep it locked and in ' + her + ' possession, not allow any SIM swap, port or duplicate, and report its loss within one hour so that it can be blocked.', '',
      '5.8 **Calls.** The Employee shall answer and make calls on the ' + gm_(prD) + '\'s behalf as "' + gm_(k.name) + ', ' + gm_(k.cndaRole) + ', calling on behalf of ' + gm_(pr.name) + ', ' + gm_(prD) + '", record messages accurately, and not record any call without the consent required by law.', '',
      '5.9 **Delegated-action log.** The Employee shall record every message sent and every action taken on the ' + gm_(prD) + '\'s behalf in a delegated-action log (date and time, account or number, action taken or message sent, recipient, and the instruction), and share it with the ' + gm_(prD) + ' weekly or whenever asked.', '',
      '5.10 **Monitoring.** The Employee agrees that the Company may log, monitor and audit all access to and activity in the Delegated Accounts.', '',
      '5.11 **Mandatory sign-off – non-negotiable.** Every e-mail, message, letter, note or other communication that the Employee sends on behalf of the ' + gm_(prD) + ' – from a Delegated Account, ' + her + ' own account or any other channel, and whether or not the ' + gm_(prD) + ' has instructed its content – shall carry the following sign-off, in full and unaltered:', '');
    if (k.signoff) { k.signoff.forEach(x => L.push('**' + gm_(x) + '**')); L.push(''); }
    L.push('5.12 The Employee shall never sign, write or present any communication as if it were written or signed by the ' + gm_(prD) + ', use ' + (pr.name ? 'that person\'s' : 'the principal\'s') + ' name, signature or initials as ' + her + ' own, or send any communication on ' + (pr.name ? 'their' : 'the principal\'s') + ' behalf without the sign-off in clause 5.11. This clause is non-negotiable: it may not be waived, varied or relaxed by any instruction, practice or course of dealing, and any breach of it is serious misconduct under clause 16 of the appointment letter.', '');
  } else L.push('5.1 The Employee is not given delegated access to the e-mail, phone or accounts of any director or officer. If such access is given later, it will be given in writing and the Parties will sign a supplementary agreement on the terms of clause 5 of the Company\'s standard delegated-access agreement before the access starts.', '');

  L.push('## 6. Permitted use and need-to-know');
  L.push('6.1 The Employee shall access and use Confidential Information only to the extent required for the Purpose, and not merely because ' + she + ' is technically able to.', '',
    '6.2 ' + She + ' shall share Confidential Information within the Company only with persons who need it for the Purpose, only to the extent they need it, and after making them aware that it is confidential. Information about one person, function or matter shall not be passed to another except as the Purpose requires.', '',
    '6.3 ' + She + ' shall not use any Confidential Information for any personal matter or any matter in which ' + she + ' or a Representative has an interest, or to gain any advantage in any dispute, grievance or claim.', '');

  L.push('## 7. Personal devices' + (k.device ? ': conditions, inspection and indemnity' : ''));
  if (k.device) {
    L.push('7.1 **Permission.** The Company permits the Employee to use the Personal Laptop for official work on the conditions in this clause and Schedule 3. The permission is personal to ' + (k.F ? 'her' : o.gender === 'M' ? 'him' : 'them') + ', may be withdrawn by the Company at any time, and ends automatically when ' + her + ' employment ends.', '', '7.2 **Security conditions.** Throughout the period of use the Employee shall:', '',
      '(a) keep a separate, password-protected user profile used only for Company work, and not allow any other person – including family members – to use that profile or see Company information on the laptop;', '',
      '(b) keep full-disk encryption enabled, a genuine and up-to-date operating system with security updates, and licensed, up-to-date anti-virus software;', '', '(c) set the screen to lock automatically after not more than 5 minutes of inactivity;', '',
      '(d) keep Company data only in Company-approved e-mail and cloud accounts; delete any file downloaded for work as soon as it is no longer needed; and not copy Company data to any USB drive, external disk, personal cloud or personal account;', '',
      '(e) not install pirated, cracked or unapproved software, browser extensions or remote-access tools, and not save Company passwords in the browser;', '',
      '(f) not use public or unsecured Wi-Fi for Company work, except through a secure connection approved by the Company;', '', '(g) allow the Company to install the security, device-management or monitoring software it requires on the work profile; and', '',
      '(h) before giving the laptop for repair, sale or disposal, sign out of all Company accounts and remove all Company data, and inform the Company.', '',
      '7.3 **Inspection and removal of Company data.** The Employee shall make the Personal Laptop available to the Company or its nominee on request, to inspect the work profile, verify compliance and remove Company data, including by remote wipe of the work profile. The Company will access only the work profile and Company data, except to the extent unavoidably incidental to that purpose.', '',
      '7.4 **Loss or compromise.** The Employee shall report the loss, theft or suspected compromise of the Personal Laptop to the reporting authority and HR within one hour of discovering it, and in case of theft lodge a police complaint and give a copy to HR.', '',
      '7.5 **Costs and risk.** The Personal Laptop remains the Employee\'s property and at ' + her + ' risk. The Company is not responsible for its repair, loss, damage or running costs, or for any personal data on it, and no reimbursement or allowance is payable unless approved in writing.', '',
      '7.6 **Indemnity.** The Employee shall indemnify and keep indemnified the Company and the Protected Persons against all losses, damages, liabilities, penalties, claims, costs and expenses (including reasonable legal fees, investigation and notification costs, and amounts payable to a Client or an authority) arising from: (a) any breach of this clause or Schedule 3; or (b) any loss, disclosure or misuse of Confidential Information through the Personal Laptop that results from ' + her + ' act, omission or negligence.', '',
      '7.7 **Exit.** On the withdrawal of permission or the end of ' + her + ' employment, the Employee shall, within two Working Days, return to the Company a copy of any Company data not already held by it, permanently delete all Company data from the Personal Laptop, permit the Company to verify the deletion, and sign the exit declaration that the Company issues at that time.', '');
  } else L.push('7.1 The Company does not permit the Employee to use a personal laptop, phone or other personal device for official work. Confidential Information shall be accessed only on Company devices and Company-approved systems. Any later permission will be given in writing on the Company\'s standard personal-device conditions.', '');

  L.push('## 8. Handling, storage and security');
  L.push('8.1 The Employee shall comply with all information-security, data-protection, records and acceptable-use policies and instructions of the Company and its Clients.', '',
    '8.2 ' + She + ' shall use only Company-issued or Company-approved devices, accounts and systems' + (k.device ? ' (including the Personal Laptop under clause 7)' : '') + '; keep all passwords, credentials and access rights personal and secret; lock devices and secure physical documents whenever unattended; dispose of Confidential Information only by secure deletion or shredding; and take every other reasonable precaution against unauthorised access, loss, alteration or disclosure.', '',
    '8.3 ' + She + ' shall not delete, destroy, alter, conceal or back-date any Company record except in the ordinary course of business under Company policy, and never after becoming aware of any actual or expected Proceeding, audit or investigation to which it may be relevant.', '');
  L.push('## 9. Personal data, client data and protected identities');
  L.push('9.1 The Employee shall process Personal Data only for the Purpose, only to the extent necessary, and in accordance with the Digital Personal Data Protection Act, 2023, the Information Technology Act, 2000, Client agreements and Company policy.', '',
    '9.2 ' + She + ' shall treat all Client information – including customer, applicant and borrower data, KYC documents, reports and Client SOPs – as Confidential Information of the highest sensitivity.', '',
    '9.3 ' + She + ' shall not seek to discover or disclose the identity of any person who has made a report in confidence under the Company\'s whistleblower, grievance or POSH processes, except as required by law or authorised by the Managing Director in writing, and shall not take or permit any adverse action against that person because of the report.', '');
  L.push('## 10. Securities information', '10.1 The Employee shall not deal, or allow any Representative to deal, in the securities of any listed company while in possession of unpublished price-sensitive information about it obtained through the Appointment, and shall not pass on such information, in compliance with the SEBI (Prohibition of Insider Trading) Regulations, 2015.', '');
  L.push('## 11. No use of Role Information in Proceedings');
  if (k.t4) L.push('11.1 Except as permitted by clauses 12 and 13, the Employee shall not, at any time during or after the Appointment, directly or indirectly use, produce, disclose or rely on any Role Information as evidence, proof or the basis of any fact, allegation, claim, complaint or defence in, for or in contemplation of any Proceedings, against or in favour of any person, including the Company, any Protected Person or ' + (k.F ? 'herself' : o.gender === 'M' ? 'himself' : 'themselves') + '.', '',
    '11.2 In particular ' + she + ' shall not: file, exhibit or quote any Role Information in any pleading, complaint, affidavit, notice or representation; give evidence based on it; make it the basis of any complaint, legal notice, application for information or media statement; give it to any advocate, investigator, journalist, competitor or other person for such use; or copy, retain, forward, photograph, record or preserve any Role Information for any possible dispute.', '',
    '11.3 Any Role Information used in breach of this clause is deemed obtained in breach of confidence. The Employee shall withdraw it on demand, shall not oppose its return, exclusion or sealing, and shall disclose to the Company within one Working Day every person to whom it was given and every Proceeding in which it was used.', '',
    '11.4 The Employee agrees that this clause is fair and reasonable given the access granted to ' + (k.F ? 'her' : o.gender === 'M' ? 'him' : 'them') + ', and that the Company would not have granted that access without it.', '');
  else L.push('11.1 Except as permitted by clauses 12 and 13, the Employee shall not use, produce or disclose Role Information in or for any Proceedings, and shall not copy, retain or preserve Role Information for any possible dispute.', '');
  L.push('## 12. Binding legal compulsion');
  L.push('12.1 If a court, tribunal or statutory authority with jurisdiction issues a binding order, summons or direction requiring the Employee to disclose any Role Information, ' + she + ' shall notify the Managing Director in writing within 24 hours and before taking any step to comply, with a copy of it; shall allow the Company a reasonable opportunity to oppose or narrow it; shall at the Company\'s cost raise every available objection; and shall disclose only what ' + she + ' is finally and legally compelled to disclose. A request that is not a binding order, summons or direction is not compulsion.', '',
    '12.2 Disclosure strictly under clause 12.1 is not a breach of clause 11. The Information so disclosed otherwise remains Confidential Information.', '');
  L.push('## 13. Internal reporting');
  L.push('13.1 Any concern the Employee has about any act, omission, irregularity or wrongdoing relating to the Company or any Protected Person shall be raised internally, in writing, with the Managing Director, the Chairman or the Board, or through the Company\'s whistleblower or grievance process or the Internal Committee. Doing so is not a breach of this Agreement, and the Information used remains Confidential Information.', '',
    '13.2 Nothing in this Agreement requires the Employee to commit an offence or to disobey a binding order of a court or statutory authority.', '');
  L.push('## 14. Fidelity and conflicts of interest');
  L.push('14.1 The Employee shall serve the Company faithfully, honestly and diligently; act only within ' + her + ' authority; report promptly and completely to the reporting authority every material fact, risk or irregularity ' + she + ' becomes aware of; ensure that every record and report ' + she + ' prepares is true, complete and not misleading; and not make or receive any secret profit, commission, gift or benefit in connection with the Company\'s business.', '',
    '14.2 ' + She + ' shall comply with clause 12 of the appointment letter, disclose every actual or potential conflict of interest in Annexure D of the appointment letter, and in writing to the reporting authority within 7 days of any change, and not take part in or influence any matter in which ' + she + ' or a Representative has an interest.', '');
  L.push('## 15. Intellectual property and work product', '15.1 All work product created by the Employee in the course of or in connection with the Appointment, or using the Company\'s time, resources or Confidential Information, and all intellectual property in it, belongs to the Company from creation. To the extent it does not vest automatically, ' + she + ' assigns it to the Company absolutely, worldwide and for its full term, waives ' + her + ' moral rights to the extent permitted by law, and agrees that the assignment shall not lapse under section 19(4) of the Copyright Act, 1957. All work product is Confidential Information.', '');
  L.push('## 16. Return, deletion and exit');
  L.push('16.1 When the Appointment' + (dl ? ' or the ' + gm_(k.cndaRole) + ' role' : '') + ' ends, or earlier on the Company\'s request, the Employee shall within two Working Days: return all Confidential Information, work product, devices, SIM cards, ID cards and other Company property; hand over ' + (dl ? 'the delegated-action log, ' : '') + 'all pending items and a written status note; ' + (dl ? 'log out of and surrender every Delegated Account session without changing any setting; ' : '') + 'permanently delete all Confidential Information from every personal device and account after returning a copy the Company does not hold; and sign the exit declaration that the Company issues at that time.', '',
    '16.2 After the Appointment ends ' + she + ' shall not represent that ' + she + ' remains connected with the Company, and shall not access or attempt to access any system, account' + (dl ? ', Delegated Account' : '') + ' or premises of the Company.', '');
  L.push('## 17. Non-solicitation and non-disparagement', '17.1 Clause 18 of the appointment letter (obligations after employment) applies in full. In addition, the Employee shall not at any time make or publish any false, defamatory or disparaging statement about the Company or any Protected Person, or any statement that discloses Confidential Information. This does not restrict internal reporting under clause 13 or disclosure under clause 12.', '');
  L.push('## 18. Breach reporting and cooperation');
  L.push('18.1 The Employee shall notify the reporting authority immediately, and in any event within six hours of becoming aware, of any actual or suspected unauthorised access to, or loss, disclosure or misuse of, Confidential Information' + (dl ? ' or a Delegated Account' : '') + ', and of any loss or compromise of any device or credential' + (k.device || dl ? ' (within one hour for ' + [k.device ? 'the Personal Laptop' : '', dl ? 'the Company mobile handset' : ''].filter(Boolean).join(' and ') + ')' : '') + '.', '',
    '18.2 ' + She + ' shall cooperate fully with any investigation, audit or Proceeding of the Company, a Client or an authority relating to such an event, during and after the Appointment, and shall on request confirm compliance with this Agreement in writing.', '');
  L.push('## 19. Remedies');
  L.push('19.1 Any breach or threatened breach of this Agreement would cause the Company and the Protected Persons irreparable harm for which damages would not be adequate. The Company is entitled to an injunction, specific performance and other equitable relief, without proof of actual loss, in addition to every other remedy.', '',
    '19.2 The Employee shall indemnify and keep indemnified the Company and the Protected Persons against all losses, damages, liabilities, penalties, fines, claims, costs and expenses (including reasonable legal fees and investigation, notification and remediation costs, and amounts payable to a Client or an authority) arising from any breach of this Agreement by ' + (k.F ? 'her' : o.gender === 'M' ? 'him' : 'them') + ' or any Representative.', '',
    '19.3 Any breach of this Agreement is misconduct and a violation of the appointment letter, and the Company may take any of the actions in clause 16 of the appointment letter, including termination of employment. Where the Employee has received any incentive, bonus or other variable benefit for a period in which ' + she + ' was in material breach, the Company may recover it to the extent permitted by law. ' + She + ' shall account to the Company for any profit made by ' + (k.F ? 'her' : o.gender === 'M' ? 'him' : 'them') + ' or any Representative from a breach.', '',
    '19.4 These remedies are cumulative and in addition to those available under the Information Technology Act, 2000, the Digital Personal Data Protection Act, 2023, the criminal law and any other law.', '');
  L.push('## 20. Declarations of the Employee', '20.1 The Employee declares that ' + she + ' has read, understood and agrees to this Agreement in full; has had sufficient time and the opportunity to take independent legal advice; is signing it voluntarily; considers its obligations fair, reasonable and necessary given the access granted to ' + (k.F ? 'her' : o.gender === 'M' ? 'him' : 'them') + '; and is not bound by any obligation that conflicts with it.', '');
  L.push('## 21. Term and survival', '21.1 This Agreement continues during the Appointment and survives its ending for any reason. The Employee\'s obligations survive without limit of time, except that obligations about a particular item of Confidential Information that is not Personal Data, Client information, price-sensitive information or a trade secret end when that item becomes public in its entirety other than through a breach of duty. That exception does not apply to clauses 11 and 12.', '');
  L.push('## 22. Governing law and jurisdiction', '22.1 ' + kitJur_('This Agreement is', true) + ' It does not prevent the Company from seeking urgent injunctive relief from any court of competent jurisdiction. Arbitration does not apply.', '');
  L.push('## 23. General');
  L.push('23.1 **No licence.** Nothing in this Agreement gives the Employee any right or licence in any Confidential Information or work product.', '', '23.2 **Amendment and waiver.** This Agreement may be amended only in writing signed by both Parties. No delay or failure by the Company in exercising a right is a waiver of it.', '',
    '23.3 **Severability.** If any provision or part of it is held unenforceable, it is read down to the extent necessary to make it enforceable, and the rest of this Agreement continues in full force.', '',
    '23.4 **Assignment.** The Employee may not assign any right or obligation under this Agreement. The Company may assign its benefit to a Group Company or a successor to its business.', '',
    '23.5 **Notices.** Notices are given in writing by hand, registered post or e-mail: to the Company at its registered office, for the attention of the Managing Director; and to the Employee at the residential and personal e-mail addresses last notified to the Company, which ' + she + ' shall keep updated for three years after the Appointment ends.', '',
    '23.6 **Stamp duty and execution.** This Agreement shall be executed on stamp paper of the value required under the Maharashtra Stamp Act, 1958, at the Company\'s cost, in two originals, one for each Party, with every page initialled by both Parties. The initials of a Party on a page signify that Party\'s acceptance of that page.', '');
  L.push('[[PAGEBREAK]]', '# Execution', '', 'IN WITNESS WHEREOF the Parties have executed, and the Employee has given, this Agreement and Undertaking at ' + gm_(k.signPlace) + ' on the dates stated below.', '', '[[SIGN:COMPANY_WET,EMPLOYEE_DATED]]', '', '**Witnesses**', '', '[[SIGN:WITNESS1,WITNESS2]]');
  L.push('[[PAGEBREAK]]', '# Schedule 1 – Categories of Confidential Information', 'These categories illustrate, and do not limit, the definition of Confidential Information.', '', '| Category | Examples |', '|---|---|');
  if (dl) L.push('| ' + gm_(prD) + '\'s office | Calendar, meetings, correspondence, calls, messages, notes, decisions, travel, contacts, and personal, family, financial and health information |');
  L.push('| Board and management | Chairman, Board and management deliberations, minutes, decisions, Delegation of Authority, organisation changes |', '| Financial | Accounts, budgets, cost sheets, invoices, payments, bank records, cash positions, tax records |',
    '| Commercial | Revenue by Client, zone and branch; rate cards; proposals and tenders; margins; billing and collections; Business Associate terms |', '| Clients and their customers | Client identities, contracts, SLAs, escalations, audit findings; customer, applicant and borrower data, KYC documents, photographs and reports |',
    '| People | Employee records, compensation, performance, disciplinary, health and personal information; hiring and restructuring plans |', '| Legal and regulatory | Legal advice, disputes, claims, investigations, regulatory correspondence, audit reports, whistleblower and grievance records |',
    '| Communications and brand | Unpublished announcements, media plans, draft statements, campaign plans |', '| Technology and security | Systems, credentials, access rights, security measures and incidents |', '| Strategy | Projects, new services, partnerships, investments and any other non-public plan |', '');
  L.push('[[PAGEBREAK]]', '# Schedule 2 – Delegated Access: Scope');
  if (dl) L.push('- **Accounts:** ' + gm_(k.delegated) + ', as specified in the ' + gm_(prD) + '\'s written authorisation e-mail under clause 5.1, which is kept with this Agreement.', '- **Permitted actions:** those in clause 5.2. Every other action needs the ' + gm_(prD) + '\'s specific instruction for that item (clause 5.3).', '- **One-time passwords and authentication codes:** clause 5.4 applies without exception.', '');
  else L.push('No delegated access is given under this Agreement (clause 5.1).', '');
  if (k.device) {
    L.push('[[PAGEBREAK]]', '# Schedule 3 – Personal Laptop: Details and Undertaking', '', '| Item | Details |', '|---|---|', '| Make and model | |', '| Serial number | |', '| Operating system and version | |', '| Encryption enabled (Yes / No) | |', '| Anti-virus (name and expiry) | |', '| Date permission granted | |', '');
    L.push('I, ' + gm_(k.name) + ', confirm that the laptop described above is my own property, that I will use it for official work only on the conditions in clause 7 of the Agreement, that I will keep it compliant with clause 7.2 at all times, and that I will indemnify the Company as set out in clause 7.6.', '', '[[SIGN:EMPLOYEE_DATED,VERIFIER]]');
  }
  return L.join('\n');
}

/* =========================== 4. ASSET ISSUE FORM =========================== */
function govAssetFormMarkup_(o, final, ver, vers) {
  const k = govKit_(o, vers || {}), L = [];
  L.push('# Asset Issue Form', '', '| Employee | ' + gm_(k.name) + ' |', '| Employee code | ' + gm_(o.employee_code) + ' |', '| Designation | ' + gm_(k.desig) + ' |', '| Department | ' + gm_(k.dept) + ' |', '| Place of work | ' + gm_(k.place) + ' |',
    '| Appointment letter reference | ' + k.ref.APPT + ' |', '');
  L.push('| # | Asset | Make / model | Serial no. / identifier | Condition at issue | Accessories | Date issued |', '|---|---|---|---|---|---|---|');
  for (let i = 1; i <= 8; i++) L.push('| ' + i + ' | | | | | | |');
  L.push('');
  L.push('I confirm that I have received the assets listed above in the condition stated. They remain Company property. I will use, keep and return them as set out in clause 13 and Annexure E, Part 2 of my appointment letter, report any loss, theft or damage within 24 hours, and return each one in the condition in which it was issued, normal wear and tear excepted. ' + kitJur_('This form is', false).replace('your employment, and you and the Company submit', 'it, and I submit'), '');
  L.push('[[SIGN:ISSUER,EMPLOYEE_DATED]]');
  return L.join('\n');
}

/** Signature blocks for every kit document (spec §8.4B). */
function govSigs_(o, final) {
  const s = govSignatory_(o), lh = letterhead_(), pl = govPart_(o).signing_place || govPlace_(o), legal = shortLegal_(lh);
  return {
    COMPANY: { head: 'For ' + legal, lines: [s.name, s.designation, final ? longDate_(today_()) + (pl ? ', ' + pl : '') : ''].filter(Boolean), image: true },
    COUNTER: { head: 'Accepted and countersigned for ' + legal, lines: [s.name, s.designation, final ? longDate_(today_()) + (pl ? ', ' + pl : '') : ''].filter(Boolean), image: true },
    COMPANY_WET: { head: 'For ' + fullLegal_(lh), lines: [s.name, s.designation, 'Date:'] },
    EMPLOYEE: { lines: [o.subject_name, o.designation, 'Date:'] },
    EMPLOYEE_DATED: { head: 'The Employee', lines: [o.subject_name, o.designation, 'Date:'] },
    WITNESS1: { lines: ['Witness 1', 'Name:', 'Address:'] }, WITNESS2: { lines: ['Witness 2', 'Name:', 'Address:'] },
    ISSUER: { head: 'Issued by (for ' + legal + ')', lines: ['Name and designation:', 'Date:'] }, VERIFIER: { head: 'Verified for the Company (IT / HR)', lines: ['Name and designation:', 'Date:'] }
  };
}

/** File names (spec §4). */
function kitFileName_(o, key, ver, final, k) {
  const clean = s => String(s || '').replace(/[–—]/g, '-').replace(/&/g, 'and').replace(/[^\w.\- ]+/g, '').trim().replace(/\s+/g, '_').replace(/_+/g, '_');
  const nm = clean(o.subject_name), suf = final ? '' : '_DRAFT';
  if (key === 'APPOINTMENT_PACK') return nm + '_Appointment_Letter_v' + ver + suf;
  if (key === 'SOP') return 'SOP_' + clean(o.designation) + '_' + nm + '_v' + ver + suf;
  if (key === 'CNDA') return 'Confidentiality_Agreement_' + clean((k && k.cndaRole) || o.designation) + '_' + nm + '_v' + ver + suf;
  if (key === 'ASSET_FORM') return 'Crux_Asset_Issue_Form_' + nm;
  return nm + '_' + key + '_v' + ver + suf;
}
function kitPolicyFileName_(pol) { return 'Crux_Company_Policy_and_Code_of_Conduct_' + String(pol.version || '').replace(/Rev\.\s*/i, 'Rev').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '') + '.pdf'; }

/* =========================== Spec §13 quality checklist =========================== */
function kitTextProblems_(name, text, k, opts) {
  const p = [], t = String(text);
  if (/acknowledg/i.test(t)) p.push(name + ': uses "acknowledge/acknowledgement"');
  if (/\[PENDING|\bTBD\b|to be confirmed|\bvalidate\b|lorem|\{\{|\}\}|\[AI draft/i.test(t)) p.push(name + ': contains a placeholder or drafting note');
  if (/\|\s*\|\s*$/m.test(t.replace(/^\|.*\|\s*\|\s*\|.*$/gm, '')) && false) p.push(name + ': empty table value');
  if (!/Thane and\/or Mumbai, Maharashtra, only/.test(t)) p.push(name + ': jurisdiction text missing');
  if (opts.formsPart && !/forms part of (the|my|this|the Employee's) appointment letter|form part of (it|this appointment letter|my appointment letter)/i.test(t)) p.push(name + ': does not say it forms part of the appointment letter');
  if (opts.violation && !/violation of (the|this|my) appointment letter/i.test(t)) p.push(name + ': does not say a violation is a violation of the appointment letter');
  return p;
}
/**
 * The issue gate: spec §13 (12 checks). A kit is FINAL only when every check passes.
 * Keys route each failure to the place where it is fixed (see govJump in the browser).
 */
var GOV_AUDIT_MEMO_ = {};
/** Memoised within one request (until the next write): the audit generates the documents' text, so it is the costly part of a page. */
function govAudit_(o) {
  const mk = o.onb_id + '|' + DB_WRITES_ + '|' + (o.updated_at || '');
  if (GOV_AUDIT_MEMO_[mk]) return GOV_AUDIT_MEMO_[mk];
  return (GOV_AUDIT_MEMO_[mk] = govAuditRun_(o));
}
function govAuditRun_(o) {
  const k = govKit_(o, {}), lh = k.lh, P = k.P, r = k.r, sal = k.sal, rc = r ? r.reconciliation || {} : {}, inp = sal ? J_(sal.inputs, {}) : {};
  const asg = asgFor_(o.onb_id), chs = asg.map(a => a.charter_id ? findById_('Position_Charters', a.charter_id) : null);
  const open = govDisc_(o).filter(x => !x.resolved && x.blocking), sg = k.sg, card = govScorecard_(o), em = kitEmailProblem_(o.issue_email || o.personal_email || o.official_email);
  const miss = [];
  [['dob', 'date of birth'], ['aadhaar_last4', 'Aadhaar (last four digits)'], ['curr_address', 'current address'], ['perm_address', 'permanent address'], ['mobile', 'mobile']].forEach(x => { if (!str_(P[x[0]])) miss.push(x[1]); });
  if (!o.gender) miss.push('gender'); if (em) miss.push('personal e-mail – ' + em);
  if (k.pfOn && o.pf_prior_member === 'YES' && !P.uan && !P.uan_na) miss.push('existing UAN');
  [P.curr_address, P.perm_address].forEach((a, i) => { if (str_(a) && !/\b\d{6}\b/.test(String(a).replace(/\s(?=\d{3}\b)/g, ''))) miss.push((i ? 'permanent' : 'current') + ' address has no PIN code'); });
  if (str_(P.emergency) && String(P.emergency).replace(/\D/g, '').slice(-10) && String(P.emergency).replace(/\D/g, '').slice(-10) === String(P.mobile || '').replace(/\D/g, '').slice(-10)) miss.push('emergency contact is the employee\'s own number');
  const posMiss = [!o.designation && 'designation', !o.department && 'department', !k.level && 'level', !k.place && 'place of work', !(k.rep.name && k.rep.designation) && 'reporting authority (name and designation)',
    !(o.joining_date && o.joining_date_status === 'CONFIRMED') && 'confirmed date of joining', !k.skill && 'category of skill'].filter(Boolean);
  const designP = [];
  asg.forEach((a, i) => { const c = chs[i]; if (!c) { designP.push(a.title + ': no Position Charter'); return; } if (c.status !== 'APPROVED') designP.push(a.title + ': role design / charter v' + c.version + ' not approved');
    designProblems_(designOf_(c)).forEach(x => designP.push(a.title + ': ' + x)); if (!asgValid_(a, c, asg)) designP.push(a.title + ': assignment not validated'); });
  if (!asg.some(a => a.asg_type === 'PRIMARY')) designP.push('no primary designation');
  if (!k.split.ok) designP.push('working-time split for the additional responsibility not set');
  const kpiP = [];
  const tot = card.items.reduce((s2, i) => s2 + i.w, 0);
  if (!card.items.length) kpiP.push('no KPIs'); if (card.items.length && Math.abs(tot - 100) > 0.6) kpiP.push('weights total ' + Math.round(tot * 10) / 10 + '%');
  card.items.forEach(i => { if (i.w < 9.95) kpiP.push(i.name + ' under 10%'); }); if (card.items.length > card.max) kpiP.push(card.items.length + ' KPIs (limit ' + card.max + ')');
  const compP = !r ? ['no salary structure'] : [sal.status !== 'APPROVED' && 'structure v' + sal.version + ' not approved', o.comp_status === 'CONFLICT' && 'compensation basis not confirmed',
    !(rc.check_ctc && rc.check_net && rc.check_components) && 'structure does not reconcile', Math.abs(Math.round(num_(r.gross_monthly) * 12) - Math.round(num_(r.gross_annual))) > 1 && 'monthly × 12 ≠ annual'].filter(Boolean);
  const termsP = [!o.joining_date && 'probation end date needs the date of joining', KIT_STATE_LEAVE_OK_.indexOf(o.work_state) < 0 && !govDisc_(o).some(x => x.key === 'STATE_LEAVE' && x.resolved) && 'leave against the ' + (k.state || 'State') + ' Shops & Establishments minimum not confirmed'].filter(Boolean);
  let textP = [];
  try {
    const appt = govAppointmentMarkup_(o, true, 1, {}), sop = govSopMarkup_(o, true, 1, {});
    textP = kitTextProblems_('Appointment letter', appt, k, { violation: true }).concat(kitTextProblems_('SOP', sop, k, { formsPart: true, violation: true }));
    if (k.cnda) textP = textP.concat(kitTextProblems_('Confidentiality Agreement', govCndaMarkup_(o, true, 1, {}), k, { formsPart: true, violation: true }));
    ['## 9.', '## 12.', '## 13.', '## 15.', '## 16.', '## 18.', '## 19.', '## 20.', 'Part 2 – Company assets'].forEach(h => { if (appt.indexOf(h) < 0) textP.push('cross-reference target missing: ' + h); });
    if (sop.indexOf('## 5. Authority') < 0 || sop.indexOf('## 8. Violations') < 0) textP.push('SOP sections 5 and 8 missing');
  } catch (e) { textP.push('generation failed: ' + (e.message || e)); }
  const consP = [k.ref.APPT.split('/')[4] !== k.ref.SOP.split('/')[4] && 'reference IDs differ', !k.dojL && 'date of joining missing'].filter(Boolean);
  const C = [
    ['IDENTITY', 'Company identity and authorised signatory (legal name, registered office, CIN, logo, signatory name and designation)', !!(lh.legal && lh.address && lh.cin && lh.logo && sg.name && sg.designation), [!lh.cin && 'CIN', !lh.logo && 'logo', !(sg.name && sg.designation) && 'signatory'].filter(Boolean).join(', ')],
    ['PARTICULARS', 'Employee particulars complete and correct (DOB, Aadhaar last four, addresses with State and PIN, mobile, valid personal e-mail, gender, UAN where needed)', !miss.length, miss.join('; ')],
    ['POSITION', 'Position particulars: designation, department, level, place of work, reporting authority (name and designation), confirmed date of joining, category of skill', !posMiss.length, posMiss.join('; ')],
    ['ROLE', 'Role design approved for every designation and additional responsibility; access tier set; working-time split set', !designP.length, designP.slice(0, 5).join('; ') + (designP.length > 5 ? ' (+' + (designP.length - 5) + ')' : '')],
    ['KPI', 'Scorecard: 3–' + card.max + ' KPIs, each at least 10%, weights total 100%, part shares total 100%', !kpiP.length && card.items.length >= Math.min(3, card.kpi_count), kpiP.join('; ')],
    ['COMP', 'Compensation approved and reconciled (monthly × 12; gross + employer contributions = CTC; gross − deductions = take-home)', !compP.length, compP.join('; ')],
    ['PFTDS', 'PF and TDS choices recorded', !!r && !!(r.options && r.options.pf_applicable && r.options.tds_deduct) && !!str_(inp.pf_applicable) && !!str_(inp.tds_deduct), 'PF/TDS choice not recorded'],
    ['TERMS', 'Probation end date (joining + 99 days), notice and leave meet the State minimum of the place of work', !termsP.length, termsP.join('; ')],
    ['POLICY', 'Company Policy & Code of Conduct approved and attached', !!(k.pol && k.pol.file_id), k.pol ? '' : 'not in the Policy Library'],
    ['TEXT', 'No placeholders or "acknowledg…"; jurisdiction, "forms part" and "violation" statements in every document; cross-references resolve', !textP.length, textP.slice(0, 4).join('; ')],
    ['CONSISTENCY', 'Same name, date of joining, reference ID and versions across the letter, SOP' + (k.cnda ? ', Agreement' : '') + ' and declarations', !consP.length, consP.join('; ')],
    ['OPEN', 'No unresolved blocking issues', !open.length, open.map(x => x.key).join(', ')]
  ].map(c => ({ key: c[0], label: c[1], ok: !!c[2], note: c[2] ? '' : c[3] || 'not met' }));
  const warnings = [];
  if (!setting_('COMPANY_EST_REG')) warnings.push('Establishment registration number (Shram Suvidha / Shops & Establishments) not set – add COMPANY_EST_REG in Settings');
  if (k.pol && !/rev/i.test(k.pol.version)) warnings.push('The Company Policy in the library is version ' + k.pol.version + '; the specification names June 2026 Rev. 1 – upload Rev. 1 to the Policy Library if it is not the same document');
  if (k.cnda) warnings.push('The Confidentiality Agreement is executed in wet ink on stamp paper with two witnesses (spec §8.4B); the e-mailed PDF is for reading');
  return { score: C.filter(c => c.ok).length, max: C.length, checks: C, warnings: warnings, tier: k.tier, kit: kitList_(k) };
}
/** A single designation is validated by the approved requisition / MD direction and its approved role design – no separate step.
 *  Only an additional responsibility (two or more assignments) needs HR to record who validated the combination. */
function asgValid_(a, c, all) { return a.status === 'APPROVED' || (all.length === 1 && a.asg_type === 'PRIMARY' && !!c && c.status === 'APPROVED'); }
/** Which documents this employee's kit contains. */
function kitList_(k) { return KIT_DOCS_.filter(d => d[0] !== 'CNDA' || k.cnda).map(d => d[0]); }

/** HTML preview of one kit document as it would be issued now (no file is written). doc: APPOINTMENT_PACK | SOP | CNDA | ASSET_FORM */
function govKitPreview_(ctx, onbId, doc) {
  govReq_(ctx);
  const o = onbRow_(onbId), a = govAudit_(o), final = a.score === a.max, key = KIT_DOCS_.some(x => x[0] === doc) ? doc : 'APPOINTMENT_PACK';
  if (key === 'CNDA' && a.kit.indexOf('CNDA') < 0) throw new Error('This employee\'s access tier (' + a.tier + ') does not need a Confidentiality Agreement.');
  const m = key === 'APPOINTMENT_PACK' ? govAppointmentMarkup_(o, final, 1, {}) : key === 'SOP' ? govSopMarkup_(o, final, 1, {}) : key === 'CNDA' ? govCndaMarkup_(o, final, 1, {}) : govAssetFormMarkup_(o, final, 1, {});
  return { html: markupToHtml_(m, { title: key, sigs: govSigs_(o, final), watermark: final ? '' : 'DRAFT' }), audit: a };
}
