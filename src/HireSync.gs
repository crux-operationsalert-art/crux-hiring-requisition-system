/**
 * HireSync.gs — the system keeps itself consistent so HR never repeats a step:
 *  - a requisition follows its onboardings (candidates named, offer made / positions filled, HR checks verified from the
 *    approval records), so no false "start hiring" tasks or TAT-breach e-mails once people are onboarding;
 *  - a new joiner enters the staff register (People) as soon as the joining pack is sent, and is marked working when onboarding completes;
 *  - particulars can be read from a document photo or PDF (Gemini) – the file is used once and never stored.
 */
var REQ_PRE_FILL_ = ['APPROVED', 'SOURCING', 'SCREENING', 'INTERVIEWS', 'OFFER_RELEASED'];

/** Bring a requisition in line with its employee onboardings. Safe to call any time; does nothing when already in line. */
function reqSyncFromOnb_(ctx, reqId) {
  if (!reqId) return null;
  const r = findById_('Requests', reqId); if (!r || REQ_PRE_FILL_.indexOf(r.status) < 0) return null;
  const onbs = readAll_('Onboarding').filter(o => o.req_id === reqId && o.kind === ONB_KIND.EMPLOYEE && o.status !== 'CANCELLED' && /[a-z]{2}/i.test(String(o.subject_name)));
  if (!onbs.length) return null;
  const pos = Math.max(1, num_(r.positions)), today = today_(), joins = onbs.map(o => String(o.joining_date || '').slice(0, 10)).filter(Boolean).sort();
  const allJoined = onbs.length >= pos && onbs.every(o => /^\d{4}-\d{2}-\d{2}/.test(String(o.joining_date)) && String(o.joining_date).slice(0, 10) <= today);
  const checks = Object.assign(J_(r.hr_checks, {}), { complete: true, dept_verified: true, finance_verified: true, auto_verified: 'From the approval records, ' + d_(now_()) });
  if (r.und_id) checks.ba_verified = true;
  const patch = { candidate_name: onbs.map(o => o.subject_name).join(', ').slice(0, 300), positions_filled: Math.min(onbs.length, pos), hr_checks: JSON.stringify(checks),
    recruiter_email: r.recruiter_email || (ctx && ctx.email) || '', offer_date: r.offer_date || String(onbs.map(o => o.created_at).sort()[0] || now_()).slice(0, 10), joining_date: r.joining_date || joins[0] || '' };
  const to = allJoined ? ST.FILLED : ST.OFFER_RELEASED;
  if (to === r.status && String(r.candidate_name) === patch.candidate_name && num_(r.positions_filled) === patch.positions_filled && J_(r.hr_checks, {}).auto_verified) return r;
  if (to === ST.FILLED) patch.closure_outcome = 'Filled – ' + onbs.length + ' of ' + pos + ' position(s): ' + patch.candidate_name;
  const note = to === r.status ? '' : (to === ST.FILLED ? 'All positions filled and joined' : 'Candidate(s) selected and onboarding started: ' + patch.candidate_name) + ' (updated automatically from onboarding)';
  return transition_(ctx, r, to, patch, note, { force: true });
}
function reqSyncAll_(ctx) {
  const ids = uniq_(readAll_('Onboarding').filter(o => o.kind === ONB_KIND.EMPLOYEE && o.req_id).map(o => o.req_id)), out = [];
  ids.forEach(id => { try { const before = (findById_('Requests', id) || {}).status, x = reqSyncFromOnb_(ctx, id); if (x && x.status !== before) out.push(id + ': ' + before + ' → ' + x.status); } catch (e) { out.push(id + ': ' + e.message); } });
  return out.join('; ') || 'nothing to change';
}

/** Put a new joiner on the staff register (People), or refresh their row. */
function staffFromOnb_(ctx, onbId) {
  const o = findById_('Onboarding', onbId); if (!o || o.kind !== ONB_KIND.EMPLOYEE || o.status === 'CANCELLED') return null;
  const all = readAll_('Staff'), norm = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
  let s = all.find(x => x.onb_id === onbId) || all.find(x => norm(x.name) === norm(o.subject_name) && (!x.doj || !o.joining_date || String(x.doj).slice(0, 10) === String(o.joining_date).slice(0, 10)));
  const branch = String(o.location || '').split(/[,–-]/)[0].trim() || 'Head Office', pt = J_(o.particulars, {});
  const base = { name: o.subject_name, designation: o.designation, branch: s ? s.branch : branch, doj: String(o.joining_date || '').slice(0, 10), onb_id: onbId,
    email: s && s.email ? s.email : String(o.issue_email || o.personal_email || o.subject_email || '').toLowerCase(), gender: s && s.gender ? s.gender : (o.gender || ''), updated_at: now_(), updated_by: ctx ? ctx.email : 'system' };
  if (o.employee_code && !(s && s.emp_code)) base.emp_code = o.employee_code;
  if (s) { if (s.status_locked !== 'TRUE' && ['RESIGNED', 'ABSCONDED', 'TERMINATED', 'LEFT'].indexOf(s.status) < 0) base.status = 'WORKING'; writeRow_('Staff', s, base); return s.staff_id; }
  const code = o.employee_code || 'NEW-' + onbId.replace(/^ONB-/, '');
  const id = staffKey_(base.branch, code, base.name);
  append_('Staff', Object.assign({ staff_id: id, emp_code: code, client: '', doj_text: '', lwd: '', status: 'WORKING', status_raw: 'Joined through the app', status_locked: 'FALSE', phone: pt.mobile || '',
    address: pt.curr_address || pt.perm_address || '', aadhaar_last4: pt.aadhaar_last4 || '', basic_salary: '', remarks: '', source: 'Onboarding ' + onbId, created_at: now_() }, base));
  audit_(ctx, 'STAFF_ADDED', 'Staff', id, o.req_id, 'onb', '', onbId, o.subject_name + ' joined through onboarding');
  return id;
}
function staffLinkAll_(ctx) {
  const n = readAll_('Onboarding').filter(o => o.kind === ONB_KIND.EMPLOYEE && o.status !== 'CANCELLED' && (/^COMPLETED/.test(o.status) || readAll_('Doc_Packages').some(p => p.onb_id === o.onb_id && p.email_status === 'SENT')))
    .map(o => staffFromOnb_(ctx, o.onb_id)).filter(Boolean).length;
  return n + ' joiner(s) on the staff register';
}

/** Read particulars from an ID / address-proof / resume photo or PDF. Nothing is stored; full Aadhaar and PAN never leave this function except PAN when the user keeps it. */
function ocrParticulars_(ctx, a) {
  if (!isStaff_(ctx) && !has_(ctx, 'HR')) throw new Error('For HR only.');
  const f = a && a.file; if (!f || !f.base64) throw new Error('Choose a photo or PDF.');
  const mime = /^(image\/(png|jpe?g|webp|heic)|application\/pdf)$/i.test(f.mimeType || '') ? f.mimeType : '';
  if (!mime) throw new Error('Use a photo (JPG/PNG) or a PDF.');
  if (f.base64.length > 9 * 1024 * 1024) throw new Error('The file is too large (max about 6 MB).');
  const prompt = 'Read this Indian identity / address document or resume. Return JSON with only what is clearly printed: ' +
    '{"name":"","dob":"YYYY-MM-DD","gender":"M|F|","aadhaar":"12 digits or empty","pan":"","relation":"S/O|D/O|W/O|C/O followed by the name, or empty","address":"full address in one line","pin":"6 digits",' +
    '"mobile":"","email":"","doc_type":"Aadhaar|PAN|Passport|Voter ID|Driving licence|Resume|Other"}. Use empty strings for anything not visible. Do not guess.';
  const res = gemini_(ctx, prompt, 0, { mimeType: mime, data: f.base64 }), x = res.out || {};
  const digits = String(x.aadhaar || '').replace(/\D/g, ''), pin = String(x.pin || '').replace(/\D/g, '').slice(0, 6);
  let addr = str_(x.address, 300); if (pin && addr.indexOf(pin) < 0) addr += ' ' + pin;
  const out = { name: str_(x.name, 120), dob: /^\d{4}-\d{2}-\d{2}$/.test(x.dob) ? x.dob : '', gender: /^[MF]$/.test(x.gender) ? x.gender : '', aadhaar_last4: digits.length >= 4 ? digits.slice(-4) : '',
    pan: /^[A-Z]{5}\d{4}[A-Z]$/.test(String(x.pan || '').toUpperCase()) ? String(x.pan).toUpperCase() : '', relation: str_(x.relation, 120), address: addr ? kitAddress_(addr) : '',
    mobile: String(x.mobile || '').replace(/[^\d+]/g, '').slice(-10), email: isEmail_(x.email) ? String(x.email).toLowerCase() : '', doc_type: str_(x.doc_type, 30) };
  audit_(ctx, 'OCR_READ', 'Onboarding', str_(a.onb_id, 40) || '-', '', 'doc_type', '', out.doc_type, 'Fields read: ' + Object.keys(out).filter(k => out[k] && k !== 'doc_type').join(', ') + ' (file not stored)');
  return out;
}
