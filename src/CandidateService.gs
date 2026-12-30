/**
 * Candidates and interviews (v5.8) – part of the hire page, not a separate tab.
 * Add candidate → schedule a round → e-mail the interviewer and the candidate from the tool's e-mail window (checked and changed
 * there, sent from hr@, with the résumé and a calendar invitation attached – no Gmail drafts) → record feedback (checklist, rating,
 * result, comments) → select → start onboarding. The requisition status follows silently (Finding candidates → Shortlisting → Interviews).
 */
var CAND_ROUNDS_ = [
  ['HR', 'HR screening', 30, ['Contact details and identity confirmed', 'Current and expected salary noted', 'Notice period / earliest joining noted', 'Location / relocation agreed', 'Communication is clear', 'Résumé checked – gaps explained']],
  ['FUNCTIONAL', 'Functional / technical', 45, ['Knows the work of this role', 'Relevant experience verified with examples', 'Problem solving', 'Systems / tools the role needs', 'Fits the KRAs of the role']],
  ['MANAGER', 'Reporting manager', 45, ['Ownership and reliability', 'Fits the team and branch', 'Can meet the targets of the role', 'Salary within the approved budget', 'Joining date agreed']],
  ['FINAL', 'Final (leadership)', 30, ['Values and integrity', 'Long-term fit', 'Approves the offer']]
];
var CAND_STAGE_ = { NEW: 'New', SCREENING: 'HR screening', INTERVIEW: 'Interviews', SELECTED: 'Selected', REJECTED: 'Not selected', ON_HOLD: 'On hold', WITHDRAWN: 'Withdrew', JOINED: 'Onboarding started' };
var CAND_OPEN_ = ['NEW', 'SCREENING', 'INTERVIEW', 'ON_HOLD'];

function candReq_(ctx, reqId) {
  govReq_(ctx);
  const r = findById_('Requests', reqId); if (!r) throw new Error('Requisition not found.');
  if (RECRUITMENT_STATUSES.indexOf(r.status) < 0) throw new Error('Candidates can be added once the requisition is approved.');
  return r;
}
function candRoundDef_(type) { const d = CAND_ROUNDS_.find(x => x[0] === type) || CAND_ROUNDS_[0]; return { type: d[0], label: d[1], minutes: d[2], checklist: d[3] }; }
function candHr_() { return emails_(setting_('HR_EMAIL'))[0] || hrAddr_(); }
/** An interview e-mail – to the interviewer or the candidate – as the e-mail window shows it (sent from hr@ by the tool). */
function candMailParts_(c, rd, r, who, i) {
  const when = rd.at ? new Date(rd.at + ':00+05:30') : null, nice = when ? Utilities.formatDate(when, 'Asia/Kolkata', 'EEE, dd MMM yyyy, h:mm a') + ' IST' : 'time to be confirmed';
  const role = r.designation + (r.location ? ', ' + r.location : ''), where = rd.mode + (rd.place ? ' – ' + rd.place : ''), mins = num_(rd.minutes || 30), sg = signer_();
  const lc = t => /^[A-Z]{2,}\b/.test(String(t)) ? String(t) : String(t).charAt(0).toLowerCase() + String(t).slice(1);   // "HR screening" stays, "Reporting manager" → "reporting manager"
  let to = '', subject = '', text = '';
  if (who === 'INTERVIEWER') {
    to = rd.interviewer_email || ''; subject = 'Interview: ' + c.name + ' – ' + r.designation + ' – ' + nice;
    text = 'Dear ' + (rd.interviewer_name || 'Sir/Madam') + ',\n\nPlease take the ' + lc(rd.label) + ' interview of ' + c.name + ' for ' + role + ' (' + r.req_id + ').\n\n' +
      'When: ' + nice + ' (' + mins + ' minutes)\nMode: ' + where + '\nCandidate: ' + c.name + (c.mobile ? ', mobile ' + c.mobile : '') + (c.email ? ', ' + c.email : '') + '\n' + (c.resume_file_id ? 'Résumé: attached\n' : '') +
      '\nPoints to check:\n' + candRoundDef_(rd.type).checklist.map(x => '- ' + x).join('\n') + '\n\nAfter the interview, please reply to this e-mail with: rating out of 5, strengths, concerns, and your recommendation (select / next round / not selected).';
  } else {
    to = c.email || ''; subject = 'Interview for ' + r.designation + ' at Crux – ' + nice;
    text = 'Dear ' + c.name + ',\n\nThank you for your interest in the ' + r.designation + ' role at Crux.\n\nYour ' + lc(rd.label) + ' interview is scheduled:\nWhen: ' + nice + '\nMode: ' + where + '\n\nPlease reply to confirm. Keep your updated résumé and a photo ID ready.';
  }
  const atts = [], base = String(c.name).replace(/[^\w]+/g, '_');
  if (who === 'INTERVIEWER' && c.resume_file_id) { let nm = 'Resume_' + base; try { nm = DriveApp.getFileById(c.resume_file_id).getName(); } catch (e) { /* name only */ }
    atts.push({ ref: 'resume', label: 'Résumé of ' + c.name, name: nm, blob: () => DriveApp.getFileById(c.resume_file_id).getBlob().setName(nm) }); }
  if (when) atts.push({ ref: 'invite', label: 'Calendar invitation – adds the interview to their calendar' + (num_(rd.seq) ? ' (updates the earlier entry)' : ''), name: 'Interview_' + base + '.ics',
    blob: () => Utilities.newBlob(candIcs_(c, rd, r, i), 'text/calendar', 'Interview_' + base + '.ics') });
  return { to: to ? [to.toLowerCase()] : [], subject: subject, html: '<div style="font-family:Arial,sans-serif;font-size:14px;color:#1d2433">' + esc_(text).replace(/\n/g, '<br>') + '</div>' + signatureHtml_(sg),
    plain: text + '\n\n' + signaturePlain_(sg), attachments: atts };
}
/** The calendar invitation (iCalendar, RFC 5545): one entry per interview round; a reschedule sends the same entry with a higher sequence. */
function candIcs_(c, rd, r, i) {
  const hr = candHr_(), start = new Date(rd.at + ':00+05:30'), end = new Date(start.getTime() + num_(rd.minutes || 30) * 60000), z = d => d.toISOString().replace(/\.\d{3}Z$/, 'Z').replace(/[-:]/g, '');
  const t = v => String(v || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const fold = line => { const out = []; let cur = '', n = 0; for (const ch of line) { const b = encodeURIComponent(ch).replace(/%[0-9A-F]{2}/g, 'x').length; if (n + b > 73) { out.push(cur); cur = ' ' + ch; n = 1 + b; } else { cur += ch; n += b; } } out.push(cur); return out.join('\r\n'); };
  const who = [[rd.interviewer_name || rd.interviewer_email, rd.interviewer_email], [c.name, c.email]].filter(x => isEmail_(x[1]));
  const lines = ['BEGIN:VCALENDAR', 'PRODID:-//Crux India//HR tool//EN', 'VERSION:2.0', 'CALSCALE:GREGORIAN', 'METHOD:REQUEST', 'BEGIN:VEVENT',
    'UID:crux-' + c.cand_id + '-' + num_(i) + '@' + (hr.split('@')[1] || 'cruxindia.co.in'), 'SEQUENCE:' + num_(rd.seq), 'DTSTAMP:' + z(new Date()), 'DTSTART:' + z(start), 'DTEND:' + z(end),
    'SUMMARY:' + t('Interview: ' + c.name + ' – ' + r.designation + ' (' + rd.label + ')'), 'LOCATION:' + t(rd.place || rd.mode),
    'DESCRIPTION:' + t(r.req_id + ' · ' + r.designation + (r.location ? ', ' + r.location : '') + '\nMode: ' + rd.mode + (rd.place ? ' – ' + rd.place : '') + '\nCandidate: ' + c.name + (c.mobile ? ', ' + c.mobile : '')),
    'ORGANIZER;CN=' + t(setting_('EMAIL_SENDER_NAME', 'Crux India HR')) + ':mailto:' + hr]
    .concat(who.map(x => 'ATTENDEE;CN=' + t(x[0]) + ';ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:' + x[1]))
    .concat(['STATUS:CONFIRMED', 'TRANSP:OPAQUE', 'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:Interview in 30 minutes', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR']);
  return lines.map(fold).join('\r\n') + '\r\n';
}
/** The scheduled round an interview e-mail is about. a: { cand_id, i, who: INTERVIEWER | CANDIDATE } */
function candMailRound_(ctx, a) {
  const c = findById_('Candidates', a.cand_id); if (!c) throw new Error('Candidate not found.');
  const r = candReq_(ctx, c.req_id), rounds = J_(c.rounds, []), i = num_(a.i), rd = rounds[i];
  if (!rd || rd.status !== 'SCHEDULED') throw new Error('Choose the scheduled interview.');
  return { c: c, r: r, i: i, rd: Object.assign(candRoundDef_(rd.type), rd), who: a.who === 'CANDIDATE' ? 'CANDIDATE' : 'INTERVIEWER' };
}
function candMailPreview_(ctx, a) {
  const x = candMailRound_(ctx, a), m = candMailParts_(x.c, x.rd, x.r, x.who, x.i), rt = hrRoute_(), last = (x.rd.mails || []).filter(z => z.who === x.who).pop();
  if (x.who === 'INTERVIEWER' && !m.to.length && x.rd.type === 'HR') m.to = [candHr_()];
  return { from: hrAddr_(), route_ok: rt.ok, route_note: rt.ok ? '' : rt.note, to: m.to, cc: [], bcc: [], reply_to: hrAddr_(), subject: m.subject, body: m.plain, html: m.html,
    attachments: m.attachments.map(z => ({ ref: z.ref, label: z.label, name: z.name })),
    note: [!m.to.length ? 'No e-mail address on record – type it in To.' : '', last ? 'Already e-mailed to ' + last.to + ' on ' + d_(last.at) + (last.for_at !== x.rd.at ? ' – for the earlier time. Send again with the new time; the invitation updates the same calendar entry.' : '.') : ''].filter(Boolean).join(' ') };
}
/** Send an interview e-mail from hr@ with HR's changes from the e-mail window; recorded on the round and in the e-mail log. */
function candMailSend_(ctx, a) {
  const x = candMailRound_(ctx, a), m = candMailParts_(x.c, x.rd, x.r, x.who, x.i);
  const comp = mailCompose_({ to: m.to, cc: [], bcc: [], subject: m.subject, html: m.html, plain: m.plain, attachments: m.attachments }, a.compose);
  if (!comp.to.length) throw new Error('Give the e-mail address to send to.');
  const sent = hrSend_(comp.to, comp.subject, comp.plain, { html: comp.html, cc: comp.cc, bcc: comp.bcc, attachments: comp.attachments });
  withLock_(() => {
    const c = findById_('Candidates', a.cand_id), rounds = J_(c.rounds, []), rd = rounds[x.i], h = J_(c.history, []);
    if (rd) rd.mails = (rd.mails || []).concat([{ who: x.who, to: comp.to.join(', '), at: now_(), by: ctx.email, for_at: rd.at, seq: num_(rd.seq) }]).slice(-12);
    h.push({ at: now_(), by: ctx.email, action: 'INVITE_SENT', note: x.rd.label + ' – e-mail to the ' + (x.who === 'CANDIDATE' ? 'candidate' : 'interviewer') + ' (' + comp.to.join(', ') + ')' + (comp.changes.length ? ' · ' + comp.changes.join('; ') : '') });
    writeRow_('Candidates', c, { rounds: JSON.stringify(rounds), history: JSON.stringify(h), updated_at: now_() });
    append_('Email_Log', { email_id: uid_('E'), at: now_(), event: 'CAND_INVITE', req_id: c.req_id, to: comp.to.join(','), cc: comp.cc.join(','), subject: comp.subject, status: 'SENT', error: '', message_id: sent.id || '', thread_id: sent.thread || '', attempts: 1,
      payload: JSON.stringify({ cand: c.cand_id, round: x.i, who: x.who, from: sent.from + ' (' + sent.via + ')', attached: comp.kept, changes: comp.changes }) });
    audit_(ctx, 'CAND_INVITE_SENT', 'Candidates', c.cand_id, c.req_id, 'email', '', comp.to.join(', '), x.rd.label + ' – ' + (x.who === 'CANDIDATE' ? 'candidate' : 'interviewer') + (comp.changes.length ? ' · changed in the e-mail window: ' + comp.changes.join('; ') : ''));
  });
  return candList_(ctx, x.c.req_id);
}
function candView_(c, r) {
  const rounds = J_(c.rounds, []), last = rounds[rounds.length - 1], due = rounds.find(x => x.status === 'SCHEDULED');
  const next = c.stage === 'SELECTED' ? 'Start onboarding' : c.stage === 'JOINED' ? 'Onboarding started' : CAND_OPEN_.indexOf(c.stage) < 0 ? '' :
    due ? (due.at && due.at <= nowLocal_() ? 'Record feedback – ' + due.label : due.label + ' on ' + candNice_(due.at)) : !rounds.length ? 'Schedule HR screening' : last && last.result === 'NEXT' ? 'Schedule the next round' : c.stage === 'ON_HOLD' ? 'On hold' : 'Schedule a round';
  return { cand_id: c.cand_id, req_id: c.req_id, name: c.name, mobile: c.mobile, email: c.email, source: c.source, resume: !!c.resume_file_id, resume_file_id: c.resume_file_id || '', stage: c.stage, stage_label: CAND_STAGE_[c.stage] || c.stage,
    reason: c.reason || '', notes: c.notes || '', onb_id: c.onb_id || '', next: next, created_at: c.created_at,
    rounds: rounds.map((x, i) => { const last = w => (x.mails || []).filter(m => m.who === w).pop() || null, mk = m => m ? { to: m.to, at: m.at, current: m.for_at === x.at } : null;
      return Object.assign({ i: i }, x, { mailed: { INTERVIEWER: mk(last('INTERVIEWER')), CANDIDATE: mk(last('CANDIDATE')) }, can_mail: { INTERVIEWER: !!(x.interviewer_email || x.type === 'HR'), CANDIDATE: true } }); }) };
}
function nowLocal_() { return Utilities.formatDate(new Date(), 'Asia/Kolkata', "yyyy-MM-dd'T'HH:mm"); }
function candNice_(at) { if (!at) return 'date to be fixed'; try { return Utilities.formatDate(new Date(at + ':00+05:30'), 'Asia/Kolkata', 'dd MMM, h:mm a'); } catch (e) { return at; } }

function candList_(ctx, reqId) {
  const r = candReq_(ctx, reqId), list = readAll_('Candidates').filter(c => c.req_id === reqId).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const people = uniq_([r.recruiter_email, r.dept_head_email, r.requester_email, candHr_()].map(e => String(e || '').toLowerCase()).filter(isEmail_));
  return { req_id: reqId, designation: r.designation, location: r.location, candidates: list.map(c => candView_(c, r)),
    rounds: CAND_ROUNDS_.map(x => ({ type: x[0], label: x[1], minutes: x[2], checklist: x[3] })), interviewers: people.map(e => ({ email: e, name: nudgeName_(e) })), hr: candHr_(),
    counts: CAND_OPEN_.concat(['SELECTED', 'REJECTED']).reduce((o, k) => (o[k] = list.filter(c => c.stage === k).length, o), {}) };
}
function candSummary_(reqId) {
  const list = readAll_('Candidates').filter(c => c.req_id === reqId); if (!list.length) return '';
  const sch = list.reduce((n, c) => n + J_(c.rounds, []).filter(x => x.status === 'SCHEDULED').length, 0), sel = list.filter(c => c.stage === 'SELECTED' || c.stage === 'JOINED').length;
  return list.length + ' candidate' + (list.length > 1 ? 's' : '') + (sch ? ' · ' + sch + ' interview' + (sch > 1 ? 's' : '') + ' scheduled' : '') + (sel ? ' · ' + sel + ' selected' : '');
}
/** Requisition status follows the candidates, silently (no e-mail), only forward and only where the workflow allows. */
function candReqAdvance_(ctx, reqId, target) {
  const path = ['APPROVED', 'SOURCING', 'SCREENING', 'INTERVIEWS'];
  try {
    let r = findById_('Requests', reqId);
    while (path.indexOf(r.status) >= 0 && path.indexOf(r.status) < path.indexOf(target)) {
      const nx = path[path.indexOf(r.status) + 1]; if (allowedNext_(r).indexOf(nx) < 0) break;
      r = transition_(ctx, r, nx, {}, 'Moved automatically – candidates are in ' + (ST_LABEL[nx] || nx).toLowerCase());
    }
  } catch (e) { console.warn('requisition status not advanced: ' + e.message); }
}

function candAdd_(ctx, a) { return candCreate_(ctx, candReq_(ctx, a.req_id), a, {}) || candList_(ctx, a.req_id); }
/** Create a candidate. x: { stage, source, note } (requester's reference / final pick). Returns { duplicate } when HR must confirm, else nothing. */
function candCreate_(ctx, r, a, x) {
  const name = stripHon_(str_(a.name, 120)), mobile = String(a.mobile || '').replace(/[^\d+]/g, '').slice(-13), email = str_(a.email, 120).toLowerCase();
  if (!/[a-z]{2}/i.test(name)) throw new Error('Enter the candidate\'s full name.');
  if (!mobile && !email) throw new Error('Give a mobile number or an e-mail.');
  if (mobile && mobile.replace(/\D/g, '').length < 10) throw new Error('Mobile number looks short.');
  if (email && !isEmail_(email)) throw new Error('E-mail is not valid.');
  const dup = readAll_('Candidates').filter(c => (mobile && c.mobile && String(c.mobile).slice(-10) === mobile.slice(-10)) || (email && c.email === email));
  if (dup.some(c => c.req_id === r.req_id)) throw new Error(name + ' is already on this requisition.');
  if (dup.length && !a.force) return { duplicate: dup.map(c => ({ name: c.name, req_id: c.req_id, stage: CAND_STAGE_[c.stage] || c.stage })) };
  let resume = '';
  if (a.file && a.file.base64) resume = saveUpload_(childFolder_(reqFolder_(r), 'Candidates'), Object.assign({}, a.file, { name: name.replace(/[^\w]+/g, '_') + '_resume_' + (a.file.name || '') }), ctx, 'Résumé').fileId;
  const src = x.source || str_(a.source, 60), stage = x.stage || 'NEW';
  withLock_(() => {
    append_('Candidates', { cand_id: uid_('CAN-'), req_id: r.req_id, name: name, mobile: mobile, email: email, source: src, resume_file_id: resume, stage: stage, rounds: '[]',
      notes: [x.note, str_(a.notes, 1000)].filter(Boolean).join(' · '), reason: '', onb_id: '', created_by: ctx.email, created_at: now_(), updated_at: now_(),
      history: JSON.stringify([{ at: now_(), by: ctx.email, action: stage === 'SELECTED' ? 'SELECTED' : 'ADDED', note: (src ? 'Source: ' + src : '') + (dup.length ? ' · also applied for ' + uniq_(dup.map(c => c.req_id)).join(', ') : '') }]) });
    if (stage === 'SELECTED') { const req = findById_('Requests', r.req_id), names = readAll_('Candidates').filter(c => c.req_id === r.req_id && (c.stage === 'SELECTED' || c.stage === 'JOINED')).map(c => c.name).concat([name]);
      writeRow_('Requests', req, { candidate_name: uniq_(names).join(', '), updated_at: now_() }); }
  });
  audit_(ctx, 'CANDIDATE_ADDED', 'Candidates', r.req_id, r.req_id, 'name', '', name, src);
  candReqAdvance_(ctx, r.req_id, 'SCREENING');
}
/** The requester (or the department head who approved) may share people they know once the requirement and cost are approved:
 *  REFERENCE – HR screens and interviews as usual; FINAL – already chosen by them, HR verifies and starts onboarding (no sourcing / interviews). */
function candShareOk_(ctx, r) {
  if (!r) throw new Error('Requisition not found.');
  const mine = isOwner_(ctx, r) || String(r.requester_email).toLowerCase() === ctx.email || String(r.dept_head_email).toLowerCase() === ctx.email;
  if (!mine && !isStaff_(ctx)) throw new Error('Only the requester or the approving head can share candidates for this requisition.');
  if (['APPROVED', 'SOURCING', 'SCREENING', 'INTERVIEWS', 'OFFER_RELEASED'].indexOf(r.status) < 0) throw new Error(r.status === 'FILLED' ? 'All positions are filled.' : 'You can share candidates once the requirement and cost are approved.');
}
function candShare_(ctx, a) {
  const r = findById_('Requests', a.req_id); candShareOk_(ctx, r);
  const kind = a.kind === 'FINAL' ? 'FINAL' : 'REFERENCE', who = (ctx.user && ctx.user.name) || ctx.email;
  if (kind === 'FINAL' && !str_(a.notes)) throw new Error('Add a line on how you selected them (interviewed by whom, agreed salary / joining date if known).');
  const dup = candCreate_(ctx, r, a, kind === 'FINAL' ? { stage: 'SELECTED', source: 'Final pick – ' + who, note: 'Selected by ' + who + ' – HR to verify and start onboarding' } : { source: 'Reference – ' + who });
  if (dup) return dup;
  const name = stripHon_(str_(a.name, 120));
  convAdd_(ctx, r, 'NOTE', kind === 'FINAL' ? who + ' has shared the final selected candidate: ' + name + '. HR: verify the documents and start onboarding – no sourcing or interviews needed.' + (a.notes ? '\nNote: ' + str_(a.notes, 500) : '')
    : who + ' has shared a reference: ' + name + '. HR: screen and schedule interviews from the hire page.' + (a.notes ? '\nNote: ' + str_(a.notes, 500) : ''), 'ALL');
  return candMine_(ctx, a.req_id);
}
/** What the requester sees: only the people they shared, with where each stands. */
function candMine_(ctx, reqId) {
  const r = findById_('Requests', reqId); candShareOk_(ctx, r);
  return { req_id: reqId, open: Math.max(0, num_(r.positions) - readAll_('Candidates').filter(c => c.req_id === reqId && (c.stage === 'SELECTED' || c.stage === 'JOINED')).length),
    shared: readAll_('Candidates').filter(c => c.req_id === reqId && c.created_by === ctx.email).map(c => ({ name: c.name, source: c.source, stage: c.stage, stage_label: CAND_STAGE_[c.stage] || c.stage, at: c.created_at })) };
}
/** a: { cand_id, action, ... } – schedule | feedback | round (NO_SHOW / CANCELLED / reschedule) | stage (REJECTED / ON_HOLD / WITHDRAWN / back to NEW) | select | notes | resume */
function candUpdate_(ctx, a) {
  const c0 = findById_('Candidates', a.cand_id); if (!c0) throw new Error('Candidate not found.');
  const r = candReq_(ctx, c0.req_id); let advance = '';
  const res = withLock_(() => {
    const c = findById_('Candidates', a.cand_id), rounds = J_(c.rounds, []), h = J_(c.history, []), patch = { updated_at: now_() }, log = (action, note) => h.push({ at: now_(), by: ctx.email, action: action, note: note || '' });
    if (a.action === 'schedule') {
      if (CAND_OPEN_.indexOf(c.stage) < 0) throw new Error('This candidate is ' + (CAND_STAGE_[c.stage] || c.stage).toLowerCase() + ' – reopen first.');
      if (rounds.some(x => x.status === 'SCHEDULED')) throw new Error('A round is already scheduled – record its feedback, or mark it no-show / cancelled first.');
      const d = candRoundDef_(a.type), at = str_(a.at, 16), iv = str_(a.interviewer_email, 120).toLowerCase();
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at)) throw new Error('Choose the date and time.');
      if (d.type !== 'HR' && !isEmail_(iv)) throw new Error('Give the interviewer\'s e-mail.');
      if (iv && !isEmail_(iv)) throw new Error('Interviewer e-mail is not valid.');
      const rd = { type: d.type, label: d.label, at: at, minutes: num_(a.minutes) || d.minutes, mode: ['In person', 'Phone', 'Video call'].indexOf(a.mode) >= 0 ? a.mode : 'In person', place: str_(a.place, 200),
        interviewer_email: iv, interviewer_name: str_(a.interviewer_name, 80) || (iv ? nudgeName_(iv) : ''), status: 'SCHEDULED', by: ctx.email, created_at: now_() };
      rounds.push(rd); patch.stage = d.type === 'HR' ? 'SCREENING' : 'INTERVIEW'; advance = d.type === 'HR' ? 'SCREENING' : 'INTERVIEWS';
      log('SCHEDULED', d.label + ' on ' + candNice_(at) + (iv ? ' with ' + iv : ''));
      // let internal interviewers open the résumé (Crux accounts only, view only)
      if (c.resume_file_id && iv && mailInternal_(iv)) try { DriveApp.getFileById(c.resume_file_id).setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { console.warn('résumé sharing', e.message); }
    } else if (a.action === 'feedback') {
      const rd = rounds[num_(a.i)]; if (!rd || rd.status !== 'SCHEDULED') throw new Error('Choose the scheduled round.');
      const result = ['NEXT', 'SELECT', 'REJECT', 'HOLD'].indexOf(a.result) >= 0 ? a.result : ''; if (!result) throw new Error('Choose the result.');
      if (result === 'REJECT' && !str_(a.comments)) throw new Error('Add a comment – why not selected.');
      const def = candRoundDef_(rd.type);
      Object.assign(rd, { status: 'DONE', checklist: def.checklist.map((x, k) => ({ item: x, ok: !!(a.checks || [])[k] })), rating: Math.max(0, Math.min(5, num_(a.rating))), result: result, comments: str_(a.comments, 1500), feedback_by: ctx.email, feedback_at: now_() });
      patch.stage = { NEXT: 'INTERVIEW', SELECT: 'SELECTED', REJECT: 'REJECTED', HOLD: 'ON_HOLD' }[result];
      if (result === 'REJECT') patch.reason = rd.label + ': ' + str_(a.comments, 300);
      if (result === 'NEXT' && rd.type === 'HR') patch.stage = 'INTERVIEW';
      log('FEEDBACK', rd.label + ' – ' + { NEXT: 'move to next round', SELECT: 'selected', REJECT: 'not selected', HOLD: 'on hold' }[result] + (rd.rating ? ' · ' + rd.rating + '/5' : ''));
    } else if (a.action === 'round') {
      const rd = rounds[num_(a.i)]; if (!rd || rd.status !== 'SCHEDULED') throw new Error('Choose the scheduled round.');
      if (a.status === 'RESCHEDULE') { const at = str_(a.at, 16); if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at)) throw new Error('Choose the new date and time.'); log('RESCHEDULED', rd.label + ': ' + candNice_(rd.at) + ' → ' + candNice_(at)); rd.at = at; rd.seq = num_(rd.seq) + 1; }
      else if (a.status === 'NO_SHOW' || a.status === 'CANCELLED') { rd.status = a.status; rd.comments = str_(a.comments, 500); log(a.status, rd.label + (rd.comments ? ' – ' + rd.comments : '')); }
      else throw new Error('Unknown change.');
    } else if (a.action === 'stage') {
      const to = ['REJECTED', 'ON_HOLD', 'WITHDRAWN', 'NEW'].indexOf(a.stage) >= 0 ? a.stage : ''; if (!to) throw new Error('Unknown stage.');
      if (to !== 'NEW' && !str_(a.reason)) throw new Error('Add the reason.');
      if (to !== 'NEW') rounds.filter(x => x.status === 'SCHEDULED').forEach(x => { x.status = 'CANCELLED'; x.comments = 'Candidate ' + CAND_STAGE_[to].toLowerCase(); });
      patch.stage = to === 'NEW' ? (rounds.some(x => x.status === 'DONE') ? 'INTERVIEW' : 'NEW') : to; patch.reason = to === 'NEW' ? '' : str_(a.reason, 300); log(to === 'NEW' ? 'REOPENED' : to, a.reason);
    } else if (a.action === 'select') {
      if (['REJECTED', 'WITHDRAWN', 'JOINED'].indexOf(c.stage) >= 0) throw new Error('Reopen the candidate first.');
      rounds.filter(x => x.status === 'SCHEDULED').forEach(x => { x.status = 'CANCELLED'; x.comments = 'Selected without this round'; });
      patch.stage = 'SELECTED'; log('SELECTED', str_(a.note, 300));
    } else if (a.action === 'notes') { patch.notes = str_(a.notes, 1000); }
    else throw new Error('Unknown action.');
    patch.rounds = JSON.stringify(rounds); patch.history = JSON.stringify(h);
    writeRow_('Candidates', c, patch);
    if (patch.stage === 'SELECTED') {   // the requisition lists the selected names (used by onboarding and reports)
      const req = findById_('Requests', c.req_id), names = readAll_('Candidates').filter(x => x.req_id === c.req_id && (x.stage === 'SELECTED' || x.stage === 'JOINED' || x.cand_id === c.cand_id)).map(x => x.name);
      writeRow_('Requests', req, { candidate_name: uniq_(names).join(', '), updated_at: now_() });
    }
    audit_(ctx, 'CANDIDATE_' + String(a.action).toUpperCase(), 'Candidates', c.cand_id, c.req_id, 'stage', c.stage, patch.stage || c.stage, (h[h.length - 1] || {}).note || '');
    return true;
  });
  if (advance) candReqAdvance_(ctx, r.req_id, advance);
  return candList_(ctx, r.req_id);
}
function candResume_(ctx, candId) {
  const c = findById_('Candidates', candId); if (!c || !c.resume_file_id) throw new Error('No résumé on file.'); candReq_(ctx, c.req_id);
  return streamFile_(c.resume_file_id);
}
/** Onboarding started for a candidate → the candidate shows "Onboarding started". */
function candLinkOnb_(candId, onbId) {
  const c = candId && findById_('Candidates', candId); if (!c) return;
  const h = J_(c.history, []); h.push({ at: now_(), by: (DB_.actor || {}).email || '', action: 'ONBOARDING', note: onbId });
  writeRow_('Candidates', c, { stage: 'JOINED', onb_id: onbId, updated_at: now_(), history: JSON.stringify(h) });
}
/** Digest items: feedback still to record after an interview, and interviews today / tomorrow – to the recruiter (else HR). */
function candDigestItems_() {
  const out = [], now = nowLocal_(), soon = Utilities.formatDate(new Date(Date.now() + 36 * 36e5), 'Asia/Kolkata', "yyyy-MM-dd'T'HH:mm");
  readAll_('Candidates').forEach(c => {
    const r = findById_('Requests', c.req_id); if (!r || ['CLOSED_UNFILLED', 'REJECTED', 'CANCELLED'].indexOf(r.status) >= 0) return;
    const to = [r.recruiter_email, candHr_()].filter(isEmail_)[0], link = appUrl_() + '?page=req&id=' + encodeURIComponent(r.req_id);
    if (/^(Reference|Final pick) – /.test(c.source || '') && ((c.stage === 'NEW' && !J_(c.rounds, []).length) || (c.stage === 'SELECTED' && /^Final pick/.test(c.source) && !c.onb_id)))
      out.push({ email: to, item: { kind: 'SHARED', action: c.stage === 'SELECTED' ? 'Start onboarding' : 'Screen candidate', req_id: r.req_id, what: c.name + ' – ' + (c.stage === 'SELECTED' ? 'final pick shared by the requester' : 'reference shared by the requester') + ' (' + r.designation + ')', when: 'shared ' + d_(c.created_at), link: link } });
    J_(c.rounds, []).filter(x => x.status === 'SCHEDULED').forEach(x => {
      if (x.at && x.at <= now) out.push({ email: to, item: { kind: 'FEEDBACK', action: 'Record feedback', req_id: r.req_id, what: c.name + ' – ' + x.label + ' (' + r.designation + ')', when: 'interview was ' + candNice_(x.at) + (x.interviewer_email ? ' with ' + x.interviewer_email : ''), link: link } });
      else if (x.at && x.at <= soon) out.push({ email: to, item: { kind: 'INTERVIEW', action: 'See interview', req_id: r.req_id, what: c.name + ' – ' + x.label + ' (' + r.designation + ')', when: candNice_(x.at) + (x.interviewer_email ? ' with ' + x.interviewer_email : ''), link: link } });
    });
  });
  return out;
}
