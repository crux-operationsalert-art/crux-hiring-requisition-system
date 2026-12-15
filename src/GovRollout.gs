/**
 * GovRollout.gs — the governed employee record for EVERY employee hire, not only MD-directed ones.
 * When onboarding starts from a requisition, the record gets what Neha's and Mahendra's records got:
 * reporting authority, joining date, compensation, the standard terms (proposed until HR confirms), a primary role assignment
 * against the Position Charter for the designation (a draft charter is built from the JD when none exists), a salary structure,
 * and the same 10-point audit, appointment letter, one-page JD and send dialog.
 */
var GOV_STANDARD_TERMS_ = {
  probation: '100 calendar days from the date of joining', notice_probation: '15 days\' written notice or salary in lieu', notice_confirmed: 'One month\'s written notice or salary in lieu',
  hours: 'Monday to Saturday, 10:00 AM to 7:00 PM, including a 30-minute lunch break', weekly_off: 'Sunday, or one weekly off as per the approved roster',
  leave_el: 'Paid Leave 18 days per calendar year (1.5 per month after 90 days; carry forward up to 30; excess paid out; encashed at the end of service)', leave_slcl: 'Casual & Sick Leave 12 days per calendar year (3 per quarter; lapses)',
  source: 'Crux HR Document Kit Generator – Master Specification v1.0 (10-Dec-2026)'
};
var GOV_STATES_ = [['MH', 'Maharashtra'], ['KA', 'Karnataka'], ['TN', 'Tamil Nadu'], ['TG', 'Telangana'], ['AP', 'Andhra Pradesh'], ['GJ', 'Gujarat'], ['DL', 'Delhi'], ['WB', 'West Bengal'], ['UP', 'Uttar Pradesh'], ['RJ', 'Rajasthan'], ['MP', 'Madhya Pradesh'], ['KL', 'Kerala'], ['HR', 'Haryana'], ['PB', 'Punjab'], ['OR', 'Odisha'], ['BR', 'Bihar'], ['AS', 'Assam'], ['GA', 'Goa'], ['CG', 'Chhattisgarh'], ['JH', 'Jharkhand'], ['UK', 'Uttarakhand']];
function govStateFromText_(t) { t = String(t || '').toLowerCase(); const hit = GOV_STATES_.find(s => t.indexOf(s[1].toLowerCase()) >= 0); if (hit) return hit[0];
  const city = { pune: 'MH', mumbai: 'MH', thane: 'MH', nagpur: 'MH', nashik: 'MH', bengaluru: 'KA', bangalore: 'KA', mysuru: 'KA', chennai: 'TN', hyderabad: 'TG', ahmedabad: 'GJ', surat: 'GJ', delhi: 'DL', kolkata: 'WB', lucknow: 'UP', jaipur: 'RJ', indore: 'MP', bhopal: 'MP', kochi: 'KL', gurugram: 'HR', chandigarh: 'PB', bhubaneswar: 'OR', patna: 'BR', guwahati: 'AS' };
  const k = Object.keys(city).find(c => t.indexOf(c) >= 0); return k ? city[k] : ''; }

/** Draft Position Charter built from a JD (library entry or requisition snapshot). Generic text is marked for review; approval stays with Admin / document approver. */
function charterFromJd_(ctx, designation, department, jd, req) {
  const p = jdPosterFromJd_(jd || {}, req), intern = /intern/i.test(designation + ' ' + (jd && jd.seniority || '')), rep = (req && req.reporting_to) || (p.role.find(r => /reports/i.test(r[0])) || [])[1] || 'the reporting authority named in the appointment letter';
  const duties = p.duties.length ? p.duties : jdLines_(jd && jd.responsibilities).map(jdSplitLead_);
  const kras = duties.map((d, i) => 'KRA ' + (i + 1) + ' – ' + (d[0] || ('Responsibility ' + (i + 1))) + ': ' + d[1]);
  const specific = {
    '3': 'Designation: ' + designation + '. Department: ' + (department || '—') + '. Reports to: ' + rep + '. Base location: as per the appointment documents.',
    '4': jd && jd.role_summary ? String(jd.role_summary) : 'The position supports the ' + (department || 'Company') + ' function as described in the job description.',
    '5': (jd && jd.seniority) || (intern ? 'Intern' : 'As per the Company grade structure'),
    '6': 'Solid line to ' + rep + '. Works with the functions named in the job description for authorised work.',
    '7': 'Purpose: ' + (p.tagline || (jd && jd.role_summary) || ('to carry out the responsibilities of ' + designation + ' set out below')),
    '8': kras.join('\n'),
    '9': 'Without specific written authorisation the position holder does not approve expenditure, make commitments or representations on behalf of the Company, sign documents for the Company, or share confidential, personal or client data outside authorised work.',
    '10': 'May decide: how to plan and carry out assigned work within the approved process and timelines.\nRequires prior approval: anything outside the assigned scope, any external communication on behalf of the Company, and any deviation from an approved process.\nFinancial limit: none delegated.',
    '11': rep + ' – reporting authority. HR – people matters and records. Other functions – as needed for the responsibilities above.',
    '12': 'Directly accountable for the responsibilities and KPIs in this charter; shared accountability with the functions that own the underlying information.',
    '13': 'KPIs are listed in the KPI annexure. Weights are proposals until approved; targets are agreed in writing with the reporting authority for each review cycle.',
    '14': 'Agreed progress updates to the reporting authority; monthly review' + (intern ? ' and an end-of-internship review that decides any Pre-Placement Offer.' : ' and a formal review at the end of probation.'),
    '15': 'Operates through the trackers, registers and systems named against each KPI.',
    '16': 'Access to the systems, data and tools needed for the responsibilities, as authorised by the reporting authority.',
    '19': 'Delays, risks, errors or sensitive matters → reporting authority immediately; people or conduct matters → HR; unresolved matters → the next level of management.'
  };
  const w = kras.length ? Math.floor(100 / kras.length) : 0;
  const kpis = duties.map((d, i) => ({ kra: d[0] || ('Responsibility ' + (i + 1)), kpi: (d[0] || 'Responsibility ' + (i + 1)) + ' – on-time, accurate delivery', measures: d[1],
    formula: 'Deliverables completed on time and without rework ÷ deliverables due × 100', source: 'Work tracker reviewed with the reporting authority', owner: designation, frequency: 'Monthly',
    weight_proposed: i === kras.length - 1 ? 100 - w * (kras.length - 1) : w, baseline: 'Pending – first review cycle', target: 'Pending – to be agreed with the reporting authority', threshold: 'Pending',
    bands: 'Proposed bands to be approved before scoring', evidence: 'Work tracker' }));
  const doc = charterDoc_(designation, department || '', (jd && jd.seniority) || (intern ? 'Intern' : ''), specific,
    [{ title: 'KPI and performance measurement matrix', kpis: kpis, behavioural: [['Integrity & confidentiality', 'Zero confidentiality breach', 'Incident register'], ['Ownership & follow-through', 'Open items closed by agreed dates', 'Work tracker']] }],
    [{ key: 'KPI_REVIEW', text: 'KPIs were drafted from the job description with a standard on-time/accuracy measure. Replace them with the role\'s real measures (use "AI draft" on section 13 if helpful) before approval.' }],
    ['Job description' + (jd && jd.jd_id ? ' ' + jd.jd_id + ' v' + jd.version : '') + (req ? ' / requisition ' + req.req_id : '')]);
  const id = 'PC-' + uid_('').slice(0, 8);
  append_('Position_Charters', { charter_id: id, root_id: id, designation: designation, department: department || '', level: doc.level, version: 1, status: CHARTER_ST.DRAFT, effective_date: '',
    content: JSON.stringify(doc), open_points: JSON.stringify(doc.open_points), sources: JSON.stringify(doc.sources), created_by: ctx.email, created_at: now_(), updated_at: now_(), approved_by: '', approved_at: '', superseded_by: '',
    history: JSON.stringify([{ at: now_(), by: ctx.email, action: 'DRAFTED_FROM_JD', note: doc.sources.join('; ') }]) });
  audit_(ctx, 'CHARTER_DRAFTED_FROM_JD', 'Position_Charters', id, req ? req.req_id : '', 'designation', '', designation, doc.sources.join('; '));
  return findById_('Position_Charters', id);
}

/** Give an employee onboarding record everything the governed flow needs (idempotent). Caller holds the lock. a: optional { joining_date, comp_basis, comp_amount, gender, personal_email } */
function govInitOnb_(ctx, onbId, a) {
  a = a || {};
  const o = onbRow_(onbId); if (o.kind !== ONB_KIND.EMPLOYEE || o.payroll === 'BA') return null;
  const req = o.req_id ? findById_('Requests', o.req_id) : null, disc = govDisc_(o), has = k => disc.some(d => d.key === k), add = (k, text) => { if (!has(k)) disc.push({ key: k, text: text, blocking: true, resolved: false }); };
  const patch = { hiring_source: o.hiring_source || 'REQUISITION' };
  if (!o.reporting_to && req && req.reporting_to) patch.reporting_to = req.reporting_to;
  if (!o.personal_email && (a.personal_email || o.subject_email)) patch.personal_email = String(a.personal_email || o.subject_email).toLowerCase();
  if (!o.joining_date && /^\d{4}-\d{2}-\d{2}$/.test(str_(a.joining_date))) Object.assign(patch, { joining_date: a.joining_date, joining_date_status: 'CONFIRMED' });
  if (!o.comp_amount && num_(a.comp_amount) > 0 && ['CTC', 'GROSS', 'NET'].indexOf(str_(a.comp_basis).toUpperCase()) >= 0) Object.assign(patch, { comp_basis: str_(a.comp_basis).toUpperCase(), comp_amount: num_(a.comp_amount), comp_status: 'AGREED_PENDING_PAYROLL' });
  if (!o.gender && /^[MF]$/.test(str_(a.gender).toUpperCase())) patch.gender = str_(a.gender).toUpperCase();
  if (!o.work_state) { const st = govStateFromText_([o.location, req && req.city, req && req.location].join(' ')); if (st) patch.work_state = st; }
  if (!str_(o.terms) || o.terms === '{}') patch.terms = JSON.stringify(GOV_STANDARD_TERMS_);
  if (!o.stage_recruitment) Object.assign(patch, { stage_recruitment: 'CLOSED', stage_docs_issued: 'PENDING', stage_onboarding: 'PENDING', stage_records: 'PENDING' });
  const m = Object.assign({}, o, patch);
  if (!m.joining_date) add('JOINING_DATE_MISSING', 'Date of joining is not recorded.');
  if (!num_(m.comp_amount)) add('COMP_MISSING', 'Agreed compensation (amount and whether it is CTC, gross or take-home) is not recorded.');
  if (!m.reporting_to) add('REPORTING_TO', 'Reporting authority (name, designation and email) is not recorded.');
  if (!m.gender) add('GENDER', 'Gender is needed for the statutory particulars (OSH Code) and maternity-benefit clause.');
  if (!m.work_state) add('WORK_STATE', 'State of work is needed for Professional Tax and the statutory rules.');
  if (!(m.personal_email || m.official_email)) add('PERSONAL_EMAIL_MISSING', 'No email address to send the documents to.');
  add('TERMS', 'Confirm the standard terms (probation, notice, hours, leave) for this employee, or change them.');
  patch.discrepancies = JSON.stringify(disc);
  writeRow_('Onboarding', o, patch);
  if (!asgFor_(onbId).some(x => x.asg_type === 'PRIMARY')) {
    let ch = charterCurrent_(o.designation);
    if (!ch) {
      const snap = req ? J_(req.jd_snapshot, {}) || {} : {}, lib = req && req.jd_id ? readAll_('JD_Library').find(j => j.jd_id === req.jd_id && bool_(j.is_current))
        : readAll_('JD_Library').find(j => bool_(j.is_current) && j.status !== 'ARCHIVED' && charterKey_(j.designation || j.title) === charterKey_(o.designation));
      ch = charterFromJd_(ctx, o.designation, o.department, Object.assign({}, lib || {}, Object.keys(snap).reduce((x, k) => { if (str_(snap[k])) x[k] = snap[k]; return x; }, {}), { poster: lib ? lib.poster : '' }), req);
    }
    asgSaveRaw_(ctx, onbRow_(onbId), { asg_type: 'PRIMARY', title: o.designation, charter: ch, reports_to: m.reporting_to, effective_from: m.joining_date });
  }
  if (num_(m.comp_amount) && !salCurrent_(onbId)) { try { govSalFromRecord_(ctx, onbId); } catch (e) { console.error('salary from record', e); } }
  audit_(ctx, 'GOV_RECORD_INITIALISED', 'Onboarding', onbId, o.req_id, 'hiring_source', '', patch.hiring_source, disc.filter(d => !d.resolved).map(d => d.key).join(', '));
  return onbId;
}
/** A first salary structure from the record (DRAFT – approved in the send dialog). */
function govSalFromRecord_(ctx, onbId) {
  const o = onbRow_(onbId); if (!num_(o.comp_amount) || ['CTC', 'GROSS', 'NET'].indexOf(o.comp_basis) < 0) return null;
  return salSave_(ctx, { onb_id: onbId, input: { basis: o.comp_basis, amount: num_(o.comp_amount), state: o.work_state, gender: o.gender, effective_from: o.joining_date || today_(), pf_prior_member: o.pf_prior_member || '' } });
}
/** Data fix: bring every existing employee onboarding record into the governed flow. */
function govInitAll_(ctx) {
  const out = [];
  readAll_('Onboarding').filter(o => o.kind === ONB_KIND.EMPLOYEE && o.status !== 'CANCELLED' && o.payroll !== 'BA' && !asgFor_(o.onb_id).some(x => x.asg_type === 'PRIMARY'))
    .forEach(o => { try { govInitOnb_(ctx, o.onb_id); out.push(o.subject_name + ' (' + o.onb_id + ')'); } catch (e) { out.push(o.onb_id + ' failed: ' + (e.message || e)); } });
  return out.length + ' record(s): ' + out.join('; ');
}
/** Readiness decision for the charter of each assignment (computed, never stored). */
function govCharterDecisions_(o) {
  return asgFor_(o.onb_id).map(a => { const c = a.charter_id ? findById_('Position_Charters', a.charter_id) : null;
    if (c && c.status === CHARTER_ST.APPROVED) return null;
    return { key: 'CHARTER_APPROVAL', type: 'charter', charter_id: c ? c.charter_id : '', text: c ? 'The Position Charter for ' + a.title + ' (v' + c.version + ', ' + c.status + ') must be reviewed and approved in the Position Charter Library before the letter can be issued. It sets the responsibilities and KPIs printed in Annexure B.'
      : 'No Position Charter is linked for ' + a.title + '.' };
  }).filter(Boolean);
}
