/**
 * UndertakingService.gs — BA undertakings (salary recovery / hiring assistance).
 * Secure request-specific link: random token (only its SHA-256 hash is stored) + Google sign-in
 * whose verified email must match the addressed BA signatory. Terms are frozen at generation.
 */
function sha256Hex_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}
// Public link used in emails. getService().getUrl() can return the editor-only /dev link (from triggers) or the
// domain-only /a/macros/<domain>/ link; both show "Sorry, unable to open the file" to most people. Always hand out /macros/s/…/exec.
const DEFAULT_APP_URL = 'https://script.google.com/macros/s/AKfycbyUWfEpgWa_7cWDK0qWhN292kRG5-rhGKEctsKcROz4XQgHGRBKiOsaHn-a9XoOC8rodA/exec';
function cleanAppUrl_(u) {
  u = String(u || '').trim(); if (!u) return '';
  return u.replace(/\/a\/macros\/[^/]+\/s\//, '/macros/s/').replace(/\/u\/\d+\//, '/').replace(/[?#].*$/, '');
}
function appUrl_() {
  const set = cleanAppUrl_(setting_('APP_URL'));
  if (set && /\/exec$/.test(set)) return set;
  let live = ''; try { live = cleanAppUrl_(ScriptApp.getService().getUrl()); } catch (e) {}
  return (live && /\/exec$/.test(live)) ? live : DEFAULT_APP_URL;
}
function fill_(tpl, m) { return String(tpl).replace(/\{\{(\w+)\}\}/g, (x, k) => (m[k] === undefined || m[k] === '' || m[k] === null) ? '—' : String(m[k])); }

function undTerms_(r) {
  const ba = J_(r.ba_details, {}), isDeploy = r.track === TRACKS.BA_DEPLOY;
  const key = isDeploy ? 'UND_TEMPLATE_SALARY_RECOVERY' : 'UND_TEMPLATE_HIRING_ASSIST';
  const rate = r.rate_id ? readAll_('BA_Rate_Card').find(x => x.rate_id === r.rate_id && num_(x.version) === num_(r.rate_version)) : null;
  const comps = (ba.components || []).concat(ba.components_other ? [ba.components_other] : []);
  const text = fill_(setting_(key), {
    reqId: r.req_id, designation: r.designation, positions: r.positions, baFirm: ba.ba_firm, baLocation: ba.ba_location,
    deployStart: ba.deploy_start, deployEnd: ba.deploy_end || 'until further notice', components: comps.map(c => ' - ' + c).join('\n'),
    monthlyRecovery: num_(ba.monthly_recovery).toLocaleString('en-IN'), claimRef: ba.claim_ref, claimFrequency: ba.claim_frequency,
    claimOwner: ba.claim_owner, attendanceApprover: ba.attendance_approver, gradeSlab: ba.grade_slab || r.designation, employer: ba.employer || ba.ba_firm,
    offerBy: ba.offer_by, payrollBy: ba.payroll_by, support: (ba.support || []).concat(ba.support_other ? [ba.support_other] : []).join(', '),
    fee: num_(r.fee).toLocaleString('en-IN'), feeWords: 'Rupees ' + num_(r.fee).toLocaleString('en-IN') + ' only', taxName: r.tax_name || 'GST',
    taxPct: r.tax_pct, expenses: rate ? rate.expenses : '', paymentTerms: rate ? rate.payment_terms : '', rateId: r.rate_id, rateVersion: r.rate_version
  });
  return { type: isDeploy ? 'SALARY_RECOVERY' : 'HIRING_ASSIST', text: text, version: setting_(key + '_VERSION', '1') };
}

/** Called inside a lock by deptDecide_/undResend_. Returns {und_id, link, ba_email}. */
function createUndertaking_(ctx, r, overrideEmail) {
  const ba = J_(r.ba_details, {}), t = undTerms_(r);
  const email = String(overrideEmail || ba.ba_signatory_email || '').toLowerCase();
  if (!isEmail_(email)) throw new Error('A valid BA signatory email is required.');
  const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  const exp = new Date(Date.now() + num_(setting_('UNDERTAKING_LINK_DAYS', 14)) * 86400000).toISOString();
  const u = { und_id: uid_('U'), req_id: r.req_id, type: t.type, template_version: t.version, ba_email: email,
    ba_name: ba.ba_signatory_name || ba.ba_contact_name || ba.ba_firm, token_hash: sha256Hex_(token), token_expires: exp, status: 'PENDING',
    terms_text: t.text, rate_id: r.rate_id, rate_version: r.rate_version, fee: r.fee, tax_pct: r.tax_pct, created_at: now_(), sent_at: now_() };
  append_('BA_Undertakings', u);
  audit_(ctx, 'UNDERTAKING_CREATED', 'BA_Undertakings', u.und_id, r.req_id, 'ba_email', '', email, t.type + ' template v' + t.version);
  convSystem_(ctx, r, 'BA undertaking ' + u.und_id + ' (' + t.type.replace('_', ' ').toLowerCase() + ') issued to ' + email + '; link valid until ' + d_(exp) + ' IST.');
  return { und_id: u.und_id, ba_email: email, link: appUrl_() + '?page=und&t=' + token };
}

function renderUndertakingDoc_(undId) { try { enqueue_('UND', undId); } catch (e) { console.error(e); } }
function renderUndertakingDocNow_(undId) {
  try {
    const u = findById_('BA_Undertakings', undId), r = findById_('Requests', u.req_id);
    const accepted = u.accepted_at ? [['Accepted by', u.accepted_by_name + ' <' + u.accepted_by_email + '>'], ['Google account ID', u.accepted_by_sub],
      ['Accepted at', d_(u.accepted_at) + ' IST'], ['Verified by', u.verified_by || 'Self-service acceptance via secure link']] : [['Status', u.status]];
    const html = docHtml_('BA Undertaking ' + u.und_id, 'Requisition ' + u.req_id + ' · ' + (u.type === 'SALARY_RECOVERY' ? 'Salary recovery through claims' : 'Recruitment assistance charges'), [
      { title: 'Terms', pre: u.terms_text },
      { title: 'Reference', rows: [['Addressed to', u.ba_name + ' <' + u.ba_email + '>'], ['Template version', u.template_version],
        ['Rate card', u.rate_id ? u.rate_id + ' v' + u.rate_version + ' – fee ₹' + num_(u.fee).toLocaleString('en-IN') + ' + tax ' + u.tax_pct + '%' : 'Not applicable']] },
      { title: 'Acceptance record', rows: accepted }]);
    const f = childFolder_(folder_('03_BA_Undertakings'), u.req_id);
    const id = htmlToPdf_(html, u.und_id + (u.accepted_at ? '_ACCEPTED' : '_ISSUED'), f, u.doc_file_id);
    withLock_(() => writeRow_('BA_Undertakings', findById_('BA_Undertakings', undId), { doc_file_id: id }));
    if (r) refreshDocs_(r);
  } catch (e) { console.error('renderUndertakingDoc failed', e); }
}

function undByToken_(token) {
  if (!token || !/^[a-f0-9]{64}$/.test(String(token))) throw new Error('Invalid or incomplete undertaking link.');
  const u = findBy_('BA_Undertakings', 'token_hash', sha256Hex_(String(token)));
  if (!u) throw new Error('This undertaking link is not valid.');
  return u;
}
function mask_(e) { const p = String(e).split('@'); return p[0].slice(0, 2) + '***@' + p[1]; }

/** Restricted BA view: only this undertaking + a minimal summary of its requisition. */
function undView_(ctx, token) {
  const u = undByToken_(token), r = findById_('Requests', u.req_id) || {};
  const match = String(u.ba_email).toLowerCase() === ctx.email;
  const base = { und_id: u.und_id, status: u.status, addressed_to: match ? u.ba_email : mask_(u.ba_email), email_matches: match,
    signed_in_as: ctx.email, expired: new Date(u.token_expires) < new Date() };
  if (!match) return base;
  return Object.assign(base, { type: u.type, terms_text: u.terms_text, req_id: u.req_id, designation: r.designation, positions: r.positions,
    location: r.location, requester_name: r.requester_name, fee: u.fee, tax_pct: u.tax_pct, rate_id: u.rate_id, rate_version: u.rate_version,
    accepted_at: u.accepted_at, accepted_by_name: u.accepted_by_name });
}

function completeUndertaking_(ctx, u, acceptPatch, note) {
  const r0 = findById_('Requests', u.req_id);
  if (!r0 || r0.status !== ST.PENDING_BA_UNDERTAKING || r0.und_id !== u.und_id) throw new Error('This undertaking is no longer awaiting acceptance.');
  writeRow_('BA_Undertakings', u, acceptPatch);
  append_('Approvals', { appr_id: uid_('A'), req_id: r0.req_id, cycle: r0.cycle, stage: 'BA_UNDERTAKING', decision: 'ACCEPTED',
    approver_email: ctx.email, approver_sub: ctx.sub, approver_name: acceptPatch.accepted_by_name, comments: note, data: { und_id: u.und_id, rate_id: u.rate_id, rate_version: u.rate_version, fee: u.fee }, at: now_() });
  audit_(ctx, 'UNDERTAKING_ACCEPTED', 'BA_Undertakings', u.und_id, r0.req_id, 'status', 'PENDING', acceptPatch.status, note);
  recvCreate_(ctx, r0, Object.assign({}, u, acceptPatch));
  return setStatus_(ctx, findById_('Requests', u.req_id), ST.APPROVED, { und_status: acceptPatch.status, hr_received_at: now_() }, 'BA undertaking accepted – ready to source');
}

function afterAcceptance_(r, undId) {
  renderUndertakingDoc_(undId);
  notify_('BA_UND_ACCEPTED', r, {});
  notify_('HR_READY', r, {});
  const rec = readAll_('BA_Receivables').filter(x => x.req_id === r.req_id).pop();
  if (rec && settingBool_('FINANCE_NOTIFY_BA_INFO')) notify_('FIN_INFO_BA', r, recvMail_(rec));
}

function undAccept_(ctx, token, typedName) {
  typedName = str_(typedName, 120);
  if (typedName.length < 3) throw new Error('Type your full name to accept.');
  const res = withLock_(() => {
    const u = undByToken_(token);
    if (String(u.ba_email).toLowerCase() !== ctx.email) throw new Error('Please sign in with ' + mask_(u.ba_email) + ' to accept this undertaking.');
    if (u.status !== 'PENDING') throw new Error('This undertaking is ' + u.status.toLowerCase() + '.');
    if (new Date(u.token_expires) < new Date()) throw new Error('This link has expired. Ask Crux HR to resend it.');
    const r = completeUndertaking_(ctx, u, { status: 'ACCEPTED', accepted_by_email: ctx.email, accepted_by_sub: ctx.sub,
      accepted_by_name: typedName, accepted_at: now_() }, 'Accepted via secure link by ' + typedName + ' (Google account verified)');
    return { r: r, und: u.und_id };
  });
  afterAcceptance_(res.r, res.und);
  return undView_(ctx, token);
}

function undDecline_(ctx, token, reason) {
  reason = str_(reason, 1000);
  if (!reason) throw new Error('Please give a reason.');
  const r = withLock_(() => {
    const u = undByToken_(token);
    if (String(u.ba_email).toLowerCase() !== ctx.email) throw new Error('Not addressed to your account.');
    if (u.status !== 'PENDING') throw new Error('This undertaking is ' + u.status.toLowerCase() + '.');
    writeRow_('BA_Undertakings', u, { status: 'DECLINED', decline_reason: reason });
    audit_(ctx, 'UNDERTAKING_DECLINED', 'BA_Undertakings', u.und_id, u.req_id, 'status', 'PENDING', 'DECLINED', reason);
    const r0 = findById_('Requests', u.req_id);
    convAdd_(ctx, r0, 'DECISION', 'BA undertaking DECLINED by ' + ctx.email + ': ' + reason, 'ALL');
    return writeRow_('Requests', r0, { und_status: 'DECLINED', updated_at: now_() });
  });
  notify_('CLARIFICATION', r, { comments: 'BA declined the undertaking: ' + reason + '. HR or the requester may revise and resend, or cancel.' });
  return undView_(ctx, token);
}

/** HR/Admin (or the requester) re-issues the undertaking, optionally to a different signatory email. */
function undResend_(ctx, reqId, newEmail) {
  let out;
  const r = withLock_(() => {
    const r0 = getReq_(ctx, reqId);
    if (!(isStaff_(ctx) || isOwner_(ctx, r0))) throw new Error('Access denied.');
    if (r0.status !== ST.PENDING_BA_UNDERTAKING) throw new Error('No undertaking is pending for this requisition.');
    if (newEmail && !isEmail_(newEmail)) throw new Error('Invalid email.');
    const old = r0.und_id ? findById_('BA_Undertakings', r0.und_id) : null;
    if (old && old.status === 'PENDING' || old && old.status === 'DECLINED') writeRow_('BA_Undertakings', old, { status: 'SUPERSEDED' });
    if (newEmail) { const ba = J_(r0.ba_details, {}); ba.ba_signatory_email = newEmail.toLowerCase(); writeRow_('Requests', findById_('Requests', reqId), { ba_details: ba }); audit_(ctx, 'EDIT', 'Requests', reqId, reqId, 'ba_signatory_email', old ? old.ba_email : '', newEmail); }
    out = createUndertaking_(ctx, findById_('Requests', reqId), newEmail);
    convSystem_(ctx, findById_('Requests', reqId), 'Undertaking re-issued to ' + out.ba_email + ' (' + out.und_id + ').');
    return writeRow_('Requests', findById_('Requests', reqId), { und_id: out.und_id, und_status: 'PENDING', updated_at: now_() });
  });
  renderUndertakingDoc_(out.und_id);
  notify_('BA_UND_REQUIRED', r, { undLink: out.link, baEmail: out.ba_email });
  return fullView_(ctx, findById_('Requests', reqId));
}

/** HR uploads an authorised signed undertaking received offline and verifies it. */
function undUploadSigned_(ctx, reqId, file, signatoryName) {
  requireRole_(ctx, ['HR', 'ADMIN']);
  signatoryName = str_(signatoryName, 120);
  if (!signatoryName) throw new Error('Enter the BA signatory name shown on the signed undertaking.');
  const res = withLock_(() => {
    const r0 = getReq_(ctx, reqId);
    const u = r0.und_id ? findById_('BA_Undertakings', r0.und_id) : null;
    if (!u || ['PENDING', 'DECLINED'].indexOf(u.status) < 0) throw new Error('No undertaking is awaiting acceptance.');
    const meta = saveUpload_(childFolder_(folder_('03_BA_Undertakings'), r0.req_id), file, ctx, 'Signed undertaking');
    const r = completeUndertaking_(ctx, u, { status: 'ACCEPTED_SIGNED_COPY', signed_file_id: meta.fileId, accepted_by_email: u.ba_email,
      accepted_by_name: signatoryName, accepted_at: now_(), verified_by: ctx.email, verified_at: now_() }, 'Signed copy uploaded and verified by HR ' + ctx.email);
    return { r: r, und: u.und_id };
  });
  afterAcceptance_(res.r, res.und);
  return fullView_(ctx, findById_('Requests', reqId));
}
