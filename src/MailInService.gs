/**
 * MailInService.gs — replies to the app's emails.
 * Emails go out from hr@ through the mail relay; replies land in hr@'s inbox. Every few minutes the app asks the relay
 * for new replies whose subject carries a requisition number ([HR-2026-0004]), reads them (Gemini when AI is on,
 * simple keyword rules otherwise) and:
 *   • records an approval / rejection / send-back when the reply is from the person whose approval is pending, the email
 *     passes Google's authenticity checks and the meaning is clear — the email itself is saved as a PDF in the
 *     requisition folder as evidence and the sender gets a confirmation;
 *   • otherwise adds the reply to the requisition's conversation (HR is told when it needs a person to look at it).
 * The app never edits a requisition's details from an email: requested changes are sent back to the requester
 * (or noted for HR); Finance may state approved figures in an approval reply.
 */
const MAIL_IN_DECISIONS_ = { APPROVE: 'APPROVE', APPROVE_WITH_CHANGES: 'APPROVE', REJECT: 'REJECT', RETURN: 'RETURN' };
const MAIL_IN_LABEL_ = { APPROVE: 'Approved', REJECT: 'Rejected', RETURN: 'Sent back for changes' };

function mailInCtx_() { return { email: 'system', sub: 'mail-in', name: 'Email reply reader', user: { name: 'Email reply reader' }, roles: ['SYSTEM'], active: true }; }

/** Called from the minute queue: polls at most every MAIL_IN_MINUTES (default 5). */
function mailInTick_() {
  if (!bool_(setting_('MAIL_REPLIES_ENABLED', 'TRUE'))) return null;
  const last = num_(props_().getProperty('MAIL_IN_LAST')), every = Math.max(2, num_(setting_('MAIL_IN_MINUTES', 5))) * 60000;
  if (Date.now() - last < every) return null;
  props_().setProperty('MAIL_IN_LAST', String(Date.now()));
  try { return mailInPoll_(); } catch (e) { props_().setProperty('MAIL_IN_STATUS', 'Error ' + now_() + ': ' + String(e.message || e).slice(0, 300)); console.error('mail-in', e); return null; }
}

/** Ask the relay (running as hr@) for unread replies, process them, then tell the relay which ones are done. */
function mailInPoll_() {
  const url = setting_('MAIL_RELAY_URL') || props_().getProperty('MAIL_RELAY_URL') || '';
  if (!url) { props_().setProperty('MAIL_IN_STATUS', 'Not set up: MAIL_RELAY_URL is empty'); return { processed: 0 }; }
  const post = body => {
    const res = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', muteHttpExceptions: true, followRedirects: true,
      payload: JSON.stringify(Object.assign({ token: ScriptApp.getOAuthToken(), secret: props_().getProperty('MAIL_RELAY_SECRET') || '' }, body)) });
    return J_(res.getContentText(), {});
  };
  const o = post({ action: 'inbox', max: 20 });
  if (!o.ok) {
    const msg = /Missing recipient/.test(o.error || '') ? 'The mail relay on hr@ is the old version – update it (installer/mail-relay.gs) to read replies' : (o.error || 'no answer');
    props_().setProperty('MAIL_IN_STATUS', 'Relay: ' + msg + ' (' + now_() + ')'); return { processed: 0, error: msg };
  }
  const seen = J_(props_().getProperty('MAIL_IN_SEEN'), []), done = [], out = [];
  (o.messages || []).forEach(m => {
    if (seen.indexOf(m.id) >= 0) { done.push(m.id); return; }
    let res;
    try { res = mailInProcess_(m); } catch (e) { res = { action: 'ERROR', note: String(e.message || e).slice(0, 300) }; console.error('mail-in message', e); }
    if (res.action === 'ERROR' && num_(m.retry) < 2) return; // leave unread: the relay offers it again next time
    done.push(m.id); seen.push(m.id); out.push(res);
  });
  props_().setProperty('MAIL_IN_SEEN', JSON.stringify(seen.slice(-500)));
  if (done.length) post({ action: 'ack', ids: done });
  props_().setProperty('MAIL_IN_STATUS', 'OK ' + now_() + ' – ' + out.length + ' new repl' + (out.length === 1 ? 'y' : 'ies') + ' read');
  return { processed: out.length, results: out };
}

/** Read one reply. m = { id, threadId, from, to, cc, date, subject, plain, html, auth, autoSubmitted, attachments } */
function mailInProcess_(m) {
  const ctx = mailInCtx_(), sender = mailAddr_(m.from), subject = String(m.subject || '');
  const idm = subject.match(/\[(HR-\d{4}-\d{3,})\]/), log = (action, note, reqId, extra) => {
    audit_(ctx, 'EMAIL_REPLY', 'Requests', reqId || '', reqId || '', action, sender, subject.slice(0, 150), (note || '') + (extra ? ' ' + JSON.stringify(extra) : ''));
    return Object.assign({ id: m.id, from: sender, req_id: reqId || '', action: action, note: note || '' }, extra || {}); };
  const own = emails_(setting_('HR_EMAIL') + ',' + Session.getEffectiveUser().getEmail());
  if (!sender || own.indexOf(sender) >= 0) return log('IGNORED', 'Sent by the app / HR mailbox itself');
  if (m.autoSubmitted || /^(auto|automatic reply|out of office|undeliverable|delivery status)/i.test(subject.replace(/^(re|fw|fwd):\s*/i, '')))
    return log('IGNORED', 'Automatic reply (out of office / bounce)', idm && idm[1]);
  if (!idm) return log('IGNORED', 'No requisition number in the subject');
  const r = findById_('Requests', idm[1]);
  if (!r) return log('IGNORED', 'Requisition not found', idm[1]);
  const text = mailStripQuoted_(m.plain || ''), authOk = mailAuthOk_(m.auth || '', sender);
  if (!text) return log('IGNORED', 'Empty reply', r.req_id);
  // who is this, and what could they decide right now?
  const user = readAll_('Users').find(u => String(u.email).toLowerCase() === sender) || null;
  const stage = r.status === ST.PENDING_DEPT_HEAD ? 'DEPT' : r.status === ST.PENDING_FINANCE ? 'FIN' : '';
  const canDecide = stage === 'DEPT' ? String(r.dept_head_email).toLowerCase() === sender && sender !== String(r.requester_email).toLowerCase()
    : stage === 'FIN' ? emails_(setting_('FINANCE_EMAILS')).indexOf(sender) >= 0 && sender !== String(r.requester_email).toLowerCase() : false;
  const role = canDecide ? (stage === 'DEPT' ? 'Department Head (approval pending with them)' : 'Finance (approval pending with them)')
    : sender === String(r.requester_email).toLowerCase() ? 'Requester' : user && /HR|ADMIN/.test(effectiveRoles_(user, '').join(',')) ? 'HR' : 'Other';
  const ai = mailClassify_(r, stage, role, text);
  const decision = MAIL_IN_DECISIONS_[ai.intent] || '';
  const clear = decision && num_(ai.confidence) >= num_(setting_('MAIL_IN_MIN_CONFIDENCE', 0.75));
  const name = (user && user.name) || sender;
  if (canDecide && decision && clear && authOk && bool_(setting_('MAIL_REPLY_ACTIONS', 'TRUE'))) {
    const comments = str_(ai.comments || (decision === 'APPROVE' ? '' : text), 2000) || (decision !== 'APPROVE' ? text.slice(0, 2000) : '');
    const evId = mailEvidencePdf_(r, m, text, ai, MAIL_IN_LABEL_[decision]);
    const proxy = { email: sender, channel: 'email reply', file_id: evId, note: 'Reply of ' + d_(m.date || now_()) + (ai.summary ? ' – ' + str_(ai.summary, 300) : ''), byEmail: true, name: name };
    try {
      if (stage === 'DEPT') deptDecide_(ctx, r.req_id, decision, comments, proxy);
      else {
        const f = ai.finance || {}, data = { comments: comments };
        if (decision === 'APPROVE') { if (num_(f.ctc_min)) data.fin_ctc_min = num_(f.ctc_min); if (num_(f.ctc_max)) data.fin_ctc_max = num_(f.ctc_max);
          if (num_(f.budget_annual)) data.fin_budget_annual = num_(f.budget_annual); if (str_(f.cost_centre)) data.fin_cost_centre = str_(f.cost_centre, 200); }
        finDecide_(ctx, r.req_id, decision, data, proxy);
      }
    } catch (e) {
      convAdd_(mailPseudoCtx_(sender, name), r, 'COMMENT', '[Email reply] ' + text.slice(0, 3000), 'ALL');
      notify_('EMAIL_REPLY_HR', r, { to: setting_('HR_EMAIL'), sender: name + ' <' + sender + '>', comments: text.slice(0, 1500), reason: 'The reply looked like "' + MAIL_IN_LABEL_[decision] + '" but could not be recorded: ' + e.message, internal: true });
      return log('NEEDS_HR', 'Could not record: ' + e.message, r.req_id, { intent: ai.intent });
    }
    const changes = (ai.changes || []).filter(c => c && c.label).map(c => '• ' + str_(c.label, 80) + ': ' + str_(c.value, 200)).join('\n');
    if (changes) {
      convAdd_(ctx, r, 'COMMENT', 'Changes suggested by ' + name + ' in the email reply (please apply if needed):\n' + changes, 'ALL');
      notify_('EMAIL_REPLY_HR', r, { to: setting_('HR_EMAIL'), sender: name + ' <' + sender + '>', comments: changes, reason: name + ' ' + MAIL_IN_LABEL_[decision].toLowerCase() + ' by email and suggested these changes. Please review and apply them in the app if they are needed.', internal: true });
    }
    notify_('EMAIL_ACTION_DONE', findById_('Requests', r.req_id), { to: sender, decision: MAIL_IN_LABEL_[decision], comments: comments || '(no note)', stage: stage === 'DEPT' ? 'Department Head approval' : 'Finance approval', internal: true });
    return log('DECIDED', MAIL_IN_LABEL_[decision] + ' by email reply', r.req_id, { intent: ai.intent, confidence: ai.confidence, evidence: evId, by: ai.by });
  }
  // not a decision we can take: keep it in the conversation and tell the right people
  const why = !canDecide && decision ? (stage ? name + ' is not the person whose approval is pending' : 'No approval is pending on this requisition (' + (ST_LABEL[r.status] || r.status) + ')')
    : canDecide && decision && !authOk ? 'The email did not pass Google\'s sender checks, so it was not treated as an approval'
    : canDecide && decision && !clear ? 'The meaning of the reply was not clear enough to act on' : '';
  const viewer = user && user.user_id ? ctxFromUser_(user, '') : null;
  const known = viewer ? canView_(viewer, r) : (role !== 'Other');
  convAdd_(mailPseudoCtx_(sender, name, role), r, 'COMMENT', '[Email reply' + (known ? '' : ' – sender not on this requisition') + '] ' + text.slice(0, 3000), known ? 'ALL' : 'INTERNAL');
  const toList = known ? participants_(r, false).filter(e => e !== sender).join(',') : setting_('HR_EMAIL');
  notify_('COMMENT', r, { to: toList, internal: !known, excludeEmail: sender, author: name + ' (by email)', comments: text.slice(0, 2000) });
  if (why) notify_('EMAIL_REPLY_HR', r, { to: setting_('HR_EMAIL'), sender: name + ' <' + sender + '>', comments: text.slice(0, 1500), reason: why + '. It has been added to the conversation.', internal: true });
  if (canDecide && ai.intent === 'UNCLEAR')
    notify_('EMAIL_REPLY_UNCLEAR', r, { to: sender, comments: text.slice(0, 1000), internal: true });
  return log(why ? 'NEEDS_HR' : 'COMMENT', why || 'Added to the conversation', r.req_id, { intent: ai.intent, confidence: ai.confidence, by: ai.by });
}

function mailPseudoCtx_(email, name, role) {
  const u = readAll_('Users').find(x => String(x.email).toLowerCase() === email);
  if (u && u.user_id) return ctxFromUser_(u, '');
  return { email: email, sub: '', name: name, user: { name: name + (role && role !== 'Other' ? '' : ' (by email)') }, roles: [], active: true };
}

function mailAddr_(s) { const m = String(s || '').match(/<([^>]+)>/); return String(m ? m[1] : s || '').trim().toLowerCase(); }

/** Keep only what the person wrote: drop quoted history, signatures' separators and forwarded blocks. */
function mailStripQuoted_(plain) {
  const lines = String(plain || '').replace(/\r/g, '').split('\n'), out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*>/.test(l)) break;
    if (/^\s*On .{5,200}wrote:\s*$/i.test(l) || /^\s*On .{5,200}$/i.test(l) && /wrote:\s*$/i.test(lines[i + 1] || '')) break;
    if (/^\s*-{2,}\s*(Original Message|Forwarded message)/i.test(l) || /^\s*(From|Sent|De|Von):\s.+/i.test(l) && /^\s*(Sent|To|Date|Subject):/i.test(lines[i + 1] || '')) break;
    if (/^\s*_{5,}\s*$/.test(l)) break;
    out.push(l);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 6000);
}

/**
 * Google's checks on the incoming email. Fails on any explicit SPF/DKIM/DMARC failure; passes when DKIM or SPF passes for
 * the sender's domain; mail inside the company domain without an Authentication-Results header is internal and passes.
 */
function mailAuthOk_(auth, sender) {
  const a = String(auth || '').toLowerCase(), dom = sender.split('@')[1] || '';
  if (/dmarc=fail|spf=fail|dkim=fail|spf=softfail/.test(a)) return false;
  if (new RegExp('dkim=pass[^;]*header\\.(i|d)=@?' + dom.replace(/\./g, '\\.')).test(a)) return true;
  if (new RegExp('spf=pass[^;]*@' + dom.replace(/\./g, '\\.')).test(a)) return true;
  if (/dmarc=pass/.test(a) && a.indexOf(dom) >= 0) return true;
  const internal = emails_(setting_('HR_EMAIL'))[0] || '';
  return !a.trim() && !!dom && internal.split('@')[1] === dom;
}

/** Work out what the reply means. Gemini when AI is on (JSON answer); keyword rules otherwise or if AI fails. */
function mailClassify_(r, stage, role, text) {
  const rules = mailRules_(text);
  if (settingBool_('AI_ENABLED') && props_().getProperty('GEMINI_API_KEY')) {
    try {
      const prompt = aiContext_() + '\n\nYou read email replies to the Crux hiring-requisition system and work out what the sender wants. Answer ONLY JSON:\n' +
        '{"intent":"APPROVE|APPROVE_WITH_CHANGES|REJECT|RETURN|COMMENT|QUESTION|UNCLEAR","confidence":0-1,"comments":"the note to record, in the sender\'s words, trimmed",' +
        '"summary":"one line","finance":{"ctc_min":number|null,"ctc_max":number|null,"budget_annual":number|null,"cost_centre":string|null},"changes":[{"field":"","label":"","value":""}]}\n' +
        'Rules: APPROVE only if the sender clearly approves (e.g. "approved", "ok go ahead", "yes approve"). APPROVE_WITH_CHANGES = approves but asks for a change or condition. ' +
        'RETURN = wants it sent back to the requester for changes or more information before deciding. REJECT = clearly says no / not required. ' +
        'COMMENT = information or a remark with no decision. QUESTION = asks something. UNCLEAR = cannot tell. Fill "finance" only with figures the sender explicitly states (yearly rupees; "25k per month" = 300000 per year). ' +
        'List in "changes" any change to the requisition the sender asks for (positions, salary, location, designation, dates…). Never invent anything. If unsure, lower the confidence.\n\n' +
        'Requisition: ' + JSON.stringify({ id: r.req_id, designation: r.designation, department: r.department, location: r.location, positions: r.positions,
          ctc_per_person_yearly: [num_(r.ctc_min), num_(r.ctc_max)], total_yearly_cost: num_(r.total_annual_cost), cost_centre: r.cost_centre, status: ST_LABEL[r.status] }) +
        '\nPending step: ' + (stage === 'DEPT' ? 'Department Head approval' : stage === 'FIN' ? 'Finance budget approval' : 'none (no approval pending)') +
        '\nSender role: ' + role + '\n\nReply text (quoted history removed):\n"""\n' + text.slice(0, 4000) + '\n"""';
      const o = gemini_(mailInCtx_(), prompt, 0).out || {};
      const intent = String(o.intent || '').toUpperCase();
      if (['APPROVE', 'APPROVE_WITH_CHANGES', 'REJECT', 'RETURN', 'COMMENT', 'QUESTION', 'UNCLEAR'].indexOf(intent) >= 0) {
        // a plain one-word answer the rules are sure about wins over a hesitant model
        if (rules.intent !== 'COMMENT' && rules.sure && MAIL_IN_DECISIONS_[intent] !== MAIL_IN_DECISIONS_[rules.intent]) return Object.assign(rules, { by: 'rules (AI disagreed: ' + intent + ')' });
        return { intent: intent, confidence: num_(o.confidence), comments: str_(o.comments, 2000), summary: str_(o.summary, 300), finance: o.finance || {}, changes: Array.isArray(o.changes) ? o.changes.slice(0, 10) : [], by: 'AI' };
      }
    } catch (e) { console.error('mail-in AI', e); }
  }
  return rules;
}

function mailRules_(text) {
  const first = String(text || '').split('\n').map(s => s.trim()).filter(Boolean)[0] || '', rest = String(text || '').replace(first, '').trim();
  const t = first.toLowerCase().replace(/[^\w\s'-]/g, ' ').replace(/\s+/g, ' ').trim();
  const res = (intent, sure) => ({ intent: intent, confidence: sure ? 0.95 : 0.6, sure: sure, comments: rest.slice(0, 2000), summary: first.slice(0, 200), finance: {}, changes: [], by: 'rules' });
  if (/\b(not approved|don'?t approve|do not approve|disapprove)/.test(t)) return res('REJECT', true);
  if (/^(rejected?|declined?|not required|no need)\b/.test(t)) return res('REJECT', true);
  if (/^(send(ing)? (it )?back|sent back|return(ed)?|needs? (changes|correction)|please (revise|correct|change|modify))\b/.test(t)) return res('RETURN', true);
  if (/^(approved?|i approve|ok(ay)?[ ,]*(approved?|go ahead)|yes[ ,]*(approved?|go ahead)?|go ahead|approval granted|approved with)\b/.test(t)) return res('APPROVE', t.split(' ').length <= 6);
  return res('COMMENT', false);
}

/** Save the email as a PDF in the requisition folder (evidence of the decision). */
function mailEvidencePdf_(r, m, text, ai, label) {
  try {
    const row = (k, v) => '<tr><td style="padding:5px 8px;background:#f1f5fb;border:1px solid #dfe6f1;width:24%;color:#5b6b85">' + esc_(k) + '</td><td style="padding:5px 8px;border:1px solid #dfe6f1">' + esc_(v || '') + '</td></tr>';
    const html = '<div style="font-family:Arial,sans-serif;font-size:12px;color:#0f1f3d"><h2 style="margin:0 0 6px">Email reply – evidence for ' + esc_(r.req_id) + '</h2>' +
      '<p style="color:#5b6b85;margin:0 0 10px">Saved automatically by the Crux Hiring Requisitions app on ' + esc_(d_(now_())) + ' IST.</p>' +
      '<table style="border-collapse:collapse;width:100%;margin-bottom:12px">' + row('From', m.from) + row('To', m.to) + row('Cc', m.cc) + row('Date', d_(m.date || '')) + row('Subject', m.subject) +
      row('Message ID', m.id) + row('Sender checks', mailAuthOk_(m.auth || '', mailAddr_(m.from)) ? 'Passed (' + (String(m.auth || '').match(/(spf|dkim|dmarc)=\w+/gi) || ['internal mail']).join(', ') + ')' : 'Not passed') +
      row('Read as', label + ' (' + (ai.by || '') + (ai.confidence ? ', confidence ' + Math.round(num_(ai.confidence) * 100) + '%' : '') + ')') + row('Note recorded', ai.comments || '') + '</table>' +
      '<h3 style="margin:8px 0 4px">What the sender wrote</h3><div style="white-space:pre-wrap;border:1px solid #dfe6f1;padding:8px">' + esc_(text) + '</div>' +
      '<h3 style="margin:12px 0 4px">Full email as received</h3>' +
      (m.html ? '<div style="border:1px solid #dfe6f1;padding:8px">' + String(m.html).replace(/<script[\s\S]*?<\/script>/gi, '').slice(0, 60000) + '</div>'
        : '<div style="white-space:pre-wrap;border:1px solid #dfe6f1;padding:8px">' + esc_(String(m.plain || '').slice(0, 20000)) + '</div>') + '</div>';
    const id = htmlToPdf_(html, r.req_id + '_Email_reply_' + Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyyMMdd_HHmm') + '_' + mailAddr_(m.from).split('@')[0], reqFolder_(r));
    return id;
  } catch (e) { console.error('evidence pdf', e); return ''; }
}

/** Admin / HR: status of reply reading, the latest replies read, and a "check now" button. */
function mailInStatus_(ctx, runNow) {
  requireRole_(ctx, ['ADMIN', 'HR']);
  let run = null;
  if (runNow) { props_().setProperty('MAIL_IN_LAST', '0'); run = mailInTick_(); }
  const recent = tailRows_('Activity_Log', 400).filter(l => l.action === 'EMAIL_REPLY').slice(-30).reverse()
    .map(l => ({ at: l.at, req_id: l.req_id, from: l.old_value, subject: l.new_value, result: l.field, note: String(l.details || '').slice(0, 300) }));
  return { enabled: bool_(setting_('MAIL_REPLIES_ENABLED', 'TRUE')), actions: bool_(setting_('MAIL_REPLY_ACTIONS', 'TRUE')), status: props_().getProperty('MAIL_IN_STATUS') || 'Not checked yet',
    every: num_(setting_('MAIL_IN_MINUTES', 5)), recent: recent, run: run };
}
