/**
 * DriveService.gs — folder structure, private file storage, PDFs and secure (server-streamed) downloads.
 */

function folder_(name) {
  const id = props_().getProperty(name === 'ROOT' ? 'ROOT_ID' : 'F_' + name);
  if (!id) throw new Error('Drive folder not configured: ' + name + '. Run setup().');
  return DriveApp.getFolderById(id);
}

function childFolder_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

/** Create (or re-find) root + standard subfolders under a given parent; store IDs in Script Properties. */
function ensureFolders_(rootFolder) {
  const p = props_();
  let root = rootFolder;
  if (!root) {
    const rid = p.getProperty('ROOT_ID');
    try { root = rid ? DriveApp.getFolderById(rid) : null; } catch (e) { root = null; }
    if (!root) root = DriveApp.getRootFolder().createFolder(APP.ROOT_FOLDER);
  }
  try { root.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (e) { /* shared drives manage sharing centrally */ }
  p.setProperty('ROOT_ID', root.getId());
  APP.SUBFOLDERS.forEach(n => p.setProperty('F_' + n, childFolder_(root, n).getId()));
  return root;
}

function reqFolder_(req) {
  if (req.folder_id) { try { return DriveApp.getFolderById(req.folder_id); } catch (e) { /* recreate below */ } }
  const yearF = childFolder_(folder_('01_Job_Requisitions'), String(new Date().getFullYear()));
  return yearF.createFolder(req.req_id);
}

/** Validate and store a browser upload {name, mimeType, base64}. Returns attachment metadata. */
function saveUpload_(folder, file, ctx, label) {
  if (!file || !file.base64) throw new Error('No file received.');
  const mime = String(file.mimeType || '');
  if (APP.UPLOAD_TYPES.indexOf(mime) < 0) throw new Error('Only PDF, Word, JPG or PNG files are allowed.');
  const bytes = Utilities.base64Decode(file.base64);
  if (bytes.length > APP.MAX_UPLOAD_MB * 1024 * 1024) throw new Error('File exceeds ' + APP.MAX_UPLOAD_MB + ' MB.');
  const safeName = str_(file.name, 120).replace(/[\\/:*?"<>|]/g, '_') || 'upload';
  const f = folder.createFile(Utilities.newBlob(bytes, mime, safeName));
  return { fileId: f.getId(), name: safeName, mime: mime, size: bytes.length, label: str_(label, 80), by: ctx.email, at: now_() };
}

function streamFile_(fileId) {
  const f = DriveApp.getFileById(fileId), b = f.getBlob();
  return { name: f.getName(), mime: b.getContentType(), base64: Utilities.base64Encode(b.getBytes()) };
}

function esc_(s) {
  return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Simple printable HTML document. sections: [{title, rows:[[label, value]], note, na}] */
function docHtml_(title, subtitle, sections) {
  let h = '<html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;font-size:10pt;color:#0f1f3d}' +
    'h1{font-size:15pt;color:#0b2a5b;margin:0}h2{font-size:11pt;background:#0b2a5b;color:#fff;padding:4px 6px;margin:14px 0 4px}' +
    'table{border-collapse:collapse;width:100%}td{border:1px solid #c9d3e3;padding:4px 6px;vertical-align:top}' +
    'td.l{width:34%;background:#f1f5fb;font-weight:bold}.na{color:#777;font-style:italic}.sub{color:#555}</style></head><body>';
  h += '<h1>' + esc_(title) + '</h1><div class="sub">' + esc_(subtitle) + '</div>';
  sections.forEach(s => {
    h += '<h2>' + esc_(s.title) + '</h2>';
    if (s.na) { h += '<div class="na">' + esc_(s.na) + '</div>'; return; }
    if (s.note) h += '<div class="sub">' + esc_(s.note) + '</div>';
    if (s.pre) { h += '<div style="white-space:pre-wrap;border:1px solid #c9d3e3;padding:8px">' + esc_(s.pre) + '</div>'; }
    if (s.rows) h += '<table>' + s.rows.map(r => '<tr><td class="l">' + esc_(r[0]) + '</td><td style="white-space:pre-wrap">' + esc_(r[1]) + '</td></tr>').join('') + '</table>';
  });
  return h + '<p class="sub">Generated ' + esc_(Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd-MMM-yyyy HH:mm')) + ' IST by ' + esc_(APP.NAME) + '</p></body></html>';
}

function htmlToPdf_(html, name, folder, replaceId) {
  const blob = Utilities.newBlob(html, MimeType.HTML, name + '.html').getAs(MimeType.PDF).setName(name + '.pdf');
  if (replaceId) { try { DriveApp.getFileById(replaceId).setTrashed(true); } catch (e) { /* ignore */ } }
  return folder.createFile(blob).getId();
}

function inr_(n) { return n === '' || n === undefined || n === null ? '' : '₹ ' + Number(n).toLocaleString('en-IN'); }
function d_(iso) { return iso ? Utilities.formatDate(new Date(iso), 'Asia/Kolkata', 'dd-MMM-yyyy HH:mm') : ''; }

/** Requisition record PDF mirroring HR-FRM-TA-001 sections A–K. */
function requisitionHtml_(r) {
  const ba = J_(r.ba_details, {}), jd = J_(r.jd_snapshot, {}), hr = J_(r.hr_checks, {});
  const isBA = r.track !== TRACKS.COMPANY;
  const appr = readAll_('Approvals').filter(a => a.req_id === r.req_id)
    .map(a => [d_(a.at) + ' – ' + a.stage + ' (cycle ' + a.cycle + ')', a.decision + ' by ' + a.approver_name + ' <' + a.approver_email + '>' + (a.comments ? '\n' + a.comments : '')]);
  return docHtml_('Job Requisition ' + (r.req_id || ''), APP.FORM_ID + ' · Status: ' + (ST_LABEL[r.status] || r.status), [
    { title: 'A. Request type and ownership', rows: [['Request type', r.request_type], ['Hiring track', TRACK_LABEL[r.track]],
      ['Previous reference', r.prev_ref], ['Requester', r.requester_name + ' <' + r.requester_email + '> ' + (r.requester_phone || '')],
      ['Requester type', r.requester_type === USER_TYPES.BA ? 'Business Associate / Partner' : 'Crux India'], ['Submitted', d_(r.submitted_at)]] },
    { title: 'B. Position details', rows: [['Designation', r.designation], ['Positions', r.positions], ['Department', r.department],
      ['Location / city', r.location + ' / ' + r.city + ' (' + r.zone + ')'], ['Reporting to', r.reporting_to], ['Employment type', r.employment_type],
      ['Work arrangement / shift', r.work_arrangement + ' / ' + r.shift], ['Target joining', r.target_join_date], ['Priority / required by', r.priority + ' / ' + r.required_by]] },
    { title: 'C. Business justification', rows: [['Reason', r.reason], ['Incumbent / vacancy date', (r.incumbent_name || '') + ' ' + (r.vacancy_date || '')],
      ['Justification and impact', r.justification], ['In approved manpower plan', r.manpower_plan + ' ' + (r.manpower_ref || '')]] },
    { title: 'D. Job profile and selection plan', rows: [['JD source', (jd.title || '') + (r.jd_id ? ' (' + r.jd_id + ' v' + r.jd_version + ', customised copy)' : '')],
      ['Role summary', jd.role_summary], ['Key responsibilities', jd.responsibilities], ['Qualification', jd.qualifications],
      ['Experience (min / preferred)', (jd.min_experience || '') + ' / ' + (jd.pref_experience || '')], ['Essential skills', jd.essential_skills],
      ['Preferred skills / certifications', [jd.preferred_skills, jd.certifications].filter(Boolean).join('\n')], ['Other requirements', jd.other_requirements],
      ['Interview panel', r.interview_panel], ['Assessment stages', r.assessment_stages], ['JD file attached', r.jd_file_id ? 'Yes' : 'No']] },
    { title: 'E. Compensation and budget', rows: [['Monthly gross (min–max)', inr_(r.sal_min) + ' – ' + inr_(r.sal_max)], ['Annual CTC (min–max)', inr_(r.ctc_min) + ' – ' + inr_(r.ctc_max)],
      ['Variable pay / allowances (annual)', inr_(r.variable_pay) + ' / ' + inr_(r.allowances)], ['Employer statutory (monthly / annual, est.)', inr_(r.employer_stat_monthly) + ' / ' + inr_(r.employer_stat_annual)],
      ['One-time recruitment cost', inr_(r.recruit_cost)], ['Total annual employment cost', inr_(r.total_annual_cost)], ['Cost centre', r.cost_centre],
      ['Budget period', r.budget_period], ['Budget availability confirmed', r.budget_confirmed]] },
    { title: 'F. Department Head confirmation', rows: [['Routed to', r.dept_head_email + (r.dept_head_route_note ? ' (' + r.dept_head_route_note + ')' : '')],
      ['Decision', r.dept_head_decision], ['By / date', r.dept_head_by + ' ' + d_(r.dept_head_at)]] },
    isBA ? { title: 'G. Finance approval', na: 'Not applicable – BA request. Finance approval is not required.' } :
      { title: 'G. Finance approval', rows: [['Decision', r.fin_decision], ['Approved CTC range', inr_(r.fin_ctc_min) + ' – ' + inr_(r.fin_ctc_max)],
        ['Approved budget (monthly / annual)', inr_(r.fin_budget_monthly) + ' / ' + inr_(r.fin_budget_annual)], ['Cost centre / funding', r.fin_cost_centre],
        ['Approved recruitment cost', inr_(r.fin_recruit_cost)], ['Conditions', r.fin_conditions], ['By / date', r.fin_by + ' ' + d_(r.fin_at)]] },
    r.track === TRACKS.BA_DEPLOY ? { title: 'H. Company employee deployed at BA location', rows: [['BA firm / location', ba.ba_firm + ' / ' + ba.ba_location],
      ['Deployment', (ba.deploy_start || '') + ' to ' + (ba.deploy_end || '')], ['BA reporting contact / attendance approver', (ba.ba_reporting_contact || '') + ' / ' + (ba.attendance_approver || '')],
      ['Claim reference / project code', ba.claim_ref], ['Expected monthly recovery', inr_(ba.monthly_recovery)], ['Recoverable components', (ba.components || []).join(', ')],
      ['Claim owner / frequency', (ba.claim_owner || '') + ' / ' + (ba.claim_frequency || '')], ['Undertaking', (r.und_id || '') + ' ' + (r.und_status || '')]] }
      : { title: 'H. Company employee deployed at BA location', na: 'Not applicable for this hiring track.' },
    r.track === TRACKS.BA_ASSIST ? { title: 'I. BA-location hiring assistance', rows: [['BA contact', (ba.ba_contact_name || '') + ' – ' + (ba.ba_contact_designation || '') + ' <' + (ba.ba_signatory_email || '') + '>'],
      ['BA firm / location', ba.ba_firm + ' / ' + ba.ba_location], ['Intended employing entity', ba.employer], ['Offer issued by / payroll by', (ba.offer_by || '') + ' / ' + (ba.payroll_by || '')],
      ['HR support requested', (ba.support || []).join(', ')], ['Position', ba.grade_slab || r.designation], ['One-time fee per position', inr_(r.fee) + ' + ' + r.tax_name + ' ' + r.tax_pct + '%'],
      ['Rate card', r.rate_id + ' v' + r.rate_version], ['Undertaking', (r.und_id || '') + ' ' + (r.und_status || '')]] }
      : { title: 'I. BA-location hiring assistance', na: 'Not applicable for this hiring track.' },
    { title: 'J. HR review and tracking', rows: [['Date received', d_(r.hr_received_at)], ['Checks', Object.keys(hr).filter(k => hr[k] === true).join(', ')],
      ['Recruiter', r.recruiter_email], ['Sourcing plan', r.sourcing_plan], ['Status', ST_LABEL[r.status]], ['Offer / joining', (r.offer_date || '') + ' / ' + (r.joining_date || '')],
      ['Closure outcome', (r.closure_outcome || '') + ' ' + d_(r.closed_at)]] },
    { title: 'Approval history', rows: appr.length ? appr : [['–', 'No decisions yet']] }
  ]);
}

function jdHtml_(r) {
  const jd = J_(r.jd_snapshot, {});
  return docHtml_('Job Description – ' + r.designation, 'Snapshot for requisition ' + r.req_id + (r.jd_id ? ' · based on ' + r.jd_id + ' v' + r.jd_version : ''), [
    { title: 'Role', rows: [['Title', jd.title || r.designation], ['Department', r.department], ['Location', r.location]] },
    { title: 'Role summary', pre: jd.role_summary || '' }, { title: 'Key responsibilities', pre: jd.responsibilities || '' },
    { title: 'Requirements', rows: [['Qualifications', jd.qualifications], ['Minimum experience', jd.min_experience], ['Preferred experience', jd.pref_experience],
      ['Essential skills', jd.essential_skills], ['Preferred skills', jd.preferred_skills], ['Certifications', jd.certifications], ['Other', jd.other_requirements]] }]);
}
