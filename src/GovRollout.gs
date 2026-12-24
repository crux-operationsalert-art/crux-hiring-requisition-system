/**
 * GovRollout.gs — every employee hire gets the same joining record: reporting authority, joining date, compensation, gender,
 * State of work and e-mail (missing ones become questions in the joining-details form) and a first salary structure.
 * The joining pack itself – role, KRAs and KPIs, letters and policies – comes from CRUX Policy (CruxPolicy.gs).
 */
var GOV_STATES_ = [['MH', 'Maharashtra'], ['KA', 'Karnataka'], ['TN', 'Tamil Nadu'], ['TG', 'Telangana'], ['AP', 'Andhra Pradesh'], ['GJ', 'Gujarat'], ['DL', 'Delhi'], ['WB', 'West Bengal'], ['UP', 'Uttar Pradesh'], ['RJ', 'Rajasthan'], ['MP', 'Madhya Pradesh'], ['KL', 'Kerala'], ['HR', 'Haryana'], ['PB', 'Punjab'], ['OR', 'Odisha'], ['BR', 'Bihar'], ['AS', 'Assam'], ['GA', 'Goa'], ['CG', 'Chhattisgarh'], ['JH', 'Jharkhand'], ['UK', 'Uttarakhand']];
function govStateFromText_(t) { t = String(t || '').toLowerCase(); const hit = GOV_STATES_.find(s => t.indexOf(s[1].toLowerCase()) >= 0); if (hit) return hit[0];
  const city = { pune: 'MH', mumbai: 'MH', thane: 'MH', nagpur: 'MH', nashik: 'MH', bengaluru: 'KA', bangalore: 'KA', mysuru: 'KA', chennai: 'TN', hyderabad: 'TG', ahmedabad: 'GJ', surat: 'GJ', delhi: 'DL', kolkata: 'WB', lucknow: 'UP', jaipur: 'RJ', indore: 'MP', bhopal: 'MP', kochi: 'KL', gurugram: 'HR', chandigarh: 'PB', bhubaneswar: 'OR', patna: 'BR', guwahati: 'AS' };
  const k = Object.keys(city).find(c => t.indexOf(c) >= 0); return k ? city[k] : ''; }

/** Give an employee onboarding record what the joining flow needs (idempotent): reporting authority, joining date, compensation,
 *  gender, State of work and e-mail – each missing one becomes a question in the joining-details form – and a first salary structure.
 *  The role, KRAs and KPIs come from CRUX Policy. Caller holds the lock. a: optional { joining_date, comp_basis, comp_amount, gender, personal_email } */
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
  if (!o.stage_recruitment) Object.assign(patch, { stage_recruitment: 'CLOSED', stage_docs_issued: 'PENDING', stage_onboarding: 'PENDING', stage_records: 'PENDING' });
  const m = Object.assign({}, o, patch);
  if (!m.joining_date) add('JOINING_DATE_MISSING', 'Date of joining is not recorded.');
  if (!num_(m.comp_amount)) add('COMP_MISSING', 'Agreed compensation (amount and whether it is CTC, gross or take-home) is not recorded.');
  if (!m.reporting_to) add('REPORTING_TO', 'Reporting authority (name, designation and email) is not recorded.');
  if (!m.gender) add('GENDER', 'Gender is needed for the statutory particulars and the salutation.');
  if (!m.work_state) add('WORK_STATE', 'State of work is needed for Professional Tax and the statutory rules.');
  if (!(m.personal_email || m.official_email)) add('PERSONAL_EMAIL_MISSING', 'No email address to send the joining pack to.');
  patch.discrepancies = JSON.stringify(disc);
  writeRow_('Onboarding', o, patch);
  if (num_(m.comp_amount) && !salCurrent_(onbId)) { try { govSalFromRecord_(ctx, onbId); } catch (e) { console.error('salary from record', e); } }
  audit_(ctx, 'GOV_RECORD_INITIALISED', 'Onboarding', onbId, o.req_id, 'hiring_source', '', patch.hiring_source, disc.filter(d => !d.resolved).map(d => d.key).join(', '));
  return onbId;
}
/** A first salary structure from the record (DRAFT – approved in the send dialog). */
function govSalFromRecord_(ctx, onbId) {
  const o = onbRow_(onbId); if (!num_(o.comp_amount) || ['CTC', 'GROSS', 'NET'].indexOf(o.comp_basis) < 0) return null;
  return salSave_(ctx, { onb_id: onbId, input: { basis: o.comp_basis, amount: num_(o.comp_amount), state: o.work_state, gender: o.gender, effective_from: o.joining_date || today_(), pf_prior_member: o.pf_prior_member || '' } });
}
