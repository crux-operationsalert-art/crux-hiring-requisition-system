/**
 * JDPoster.gs — one-page Job Description in the Crux "We're hiring" design (A4, PDF).
 * Two modes:
 *   HIRING   – for posting a vacancy (who we are, what you'll do, the role, you'll fit if, how we hire, apply box)
 *   EMPLOYEE – the same page for a person who has joined (no hiring/apply blocks; reporting, place of work and KPIs instead)
 * Content comes from the JD Library row (poster JSON), else from the JD fields, else from the approved Position Charter.
 * Layout is table-based with inline styles so the Apps Script HTML-to-PDF converter renders it faithfully.
 */
var JD_BRAND_ = { navy: '#05247a', red: '#d7263d', ink: '#1d2433', muted: '#5b6475', panel: '#eef2fa', line: '#d9dfeb' };
var JD_DEFAULT_ABOUT_ = 'CRUX Risk Management is one of India\'s leading risk management agencies, in the business for over two decades. We work pan-India for nationalised banks, private banks and NBFCs, helping them lend with confidence. Join a growing team where your work protects the country\'s banking system, and where performance is noticed and rewarded.';
var JD_DEFAULT_STATS_ = [['Since 2005', 'verifying borrowers for India\'s lenders'], ['₹5,000 Cr+', 'risk validated for banks this year'], ['~85% of India', 'metro, non-metro, urban & rural'], ['98%', 'accuracy on what we deliver']];
var JD_DEFAULT_PROCESS_ = ['CV review', 'HR call', 'Short task', 'Final round'];
var JD_DEFAULT_FOOTER_ = 'CRUX is an equal opportunity employer. We never ask candidates for money at any stage of hiring; report any such request to {hr}. Selection is subject to document verification.';

function jdAbout_() { return setting_('JD_COMPANY_ABOUT') || JD_DEFAULT_ABOUT_; }
function jdStats_() { const s = J_(setting_('JD_COMPANY_STATS'), null); return Array.isArray(s) && s.length ? s : JD_DEFAULT_STATS_; }
function jdHrEmail_() { return emails_(setting_('HR_EMAIL'))[0] || 'hr@cruxindia.co.in'; }
function jdLines_(t) { return String(t || '').split(/\n|;\s(?=[A-Z])/).map(x => x.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim()).filter(Boolean); }
/** "Lead. Rest" or "Lead: Rest" or "Lead – Rest" → [lead, rest] */
function jdSentence_(t, max) { t = String(t || '').replace(/\s+/g, ' ').trim(); const m = t.match(/^(.{20,}?[.!?])(\s|$)/); let x = m ? m[1] : t; max = max || 220;
  if (x.length > max) { x = x.slice(0, max).replace(/\s+\S*$/, ''); x = x.replace(/[,;:–-]\s*$/, '') + '…'; } return x; }
function jdSplitLead_(line) {
  line = String(line).replace(/^KRA\s*\d+\s*[–-]\s*/i, '');
  const m = String(line).match(/^(.{3,80}?)(?:\.\s+|:\s+|\s[–-]\s)(.+)$/);
  return m ? [m[1].replace(/^KRA \d+\s*[–-]\s*/i, '').trim(), m[2].trim()] : ['', String(line).trim()];
}
/** Inline **bold** and <em>highlight</em> markers → safe HTML. */
function jdInline_(t) { return esc_(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }

/** Normalise a poster object (all fields optional). */
function jdPosterNorm_(p) {
  p = p || {};
  const arr = v => Array.isArray(v) ? v : jdLines_(v);
  return {
    title: str_(p.title, 120), eyebrow: str_(p.eyebrow, 120), hiring_tag: str_(p.hiring_tag, 80), place_short: str_(p.place_short, 80), tagline: str_(p.tagline, 260), tagline_em: str_(p.tagline_em, 80),
    duties: arr(p.duties).map(d => Array.isArray(d) ? [str_(d[0], 80), str_(d[1], 400)] : jdSplitLead_(d)).filter(d => d[1]).slice(0, 8),
    context_title: str_(p.context_title, 80), context_text: str_(p.context_text, 900), chips: arr(p.chips).map(x => str_(x, 40)).filter(Boolean).slice(0, 8),
    callout_title: str_(p.callout_title, 80), callout_text: str_(p.callout_text, 500),
    role: arr(p.role).map(r => Array.isArray(r) ? r : String(r).split('|').map(x => x.trim())).filter(r => r[0] && r[1]).map(r => [str_(r[0], 40), str_(r.slice(1).join(' | '), 200)]).slice(0, 9),
    fit_title: str_(p.fit_title, 60), fit: arr(p.fit).map(x => str_(x, 200)).filter(Boolean).slice(0, 7),
    process: arr(p.process).map(x => str_(x, 30)).filter(Boolean).slice(0, 5), apply_email: str_(p.apply_email, 120), apply_subject: str_(p.apply_subject, 120), footer: str_(p.footer, 400)
  };
}

/** Poster content from a JD Library row / requisition snapshot (uses the saved poster first, fills gaps from the JD fields). */
function jdPosterFromJd_(jd, req) {
  const saved = J_(jd && jd.poster, {}) || {}, j = jd || {};
  const intern = /intern/i.test((j.title || '') + ' ' + (j.seniority || '') + ' ' + (req ? req.employment_type : ''));
  const base = {
    title: j.title || (req && req.designation), eyebrow: [j.department || (req && req.department), intern ? 'Internship' : (req && req.employment_type) || ''].filter(Boolean).join(' · ').toUpperCase(),
    hiring_tag: 'WE\'RE HIRING' + (intern ? ' · INTERNSHIP' : ''), place_short: req ? [req.city, req.location].filter(Boolean)[0] || '' : '',
    tagline: j.role_summary ? jdSentence_(j.role_summary, 200) : '', duties: jdLines_(j.responsibilities),
    fit: jdLines_([j.qualifications, j.min_experience ? 'Experience: ' + j.min_experience : '', j.essential_skills].filter(Boolean).join('\n')),
    role: [req && req.reporting_to ? ['Reports to', req.reporting_to] : null, req && req.employment_type ? ['Employment', req.employment_type] : null,
      req && req.location ? ['Location', req.location] : null, j.exp_min || j.exp_max ? ['Experience', (num_(j.exp_min) || 0) + '–' + (num_(j.exp_max) || num_(j.exp_min)) + ' years'] : null].filter(Boolean),
    process: JD_DEFAULT_PROCESS_, apply_email: jdHrEmail_(), apply_subject: (j.title || (req && req.designation) || 'Application') + ' – Your Name'
  };
  const out = jdPosterNorm_(base), s = jdPosterNorm_(saved);
  Object.keys(s).forEach(k => { const v = s[k]; if (Array.isArray(v) ? v.length : v) out[k] = v; });
  return out;
}

/** Poster content for a person who has joined, from the approved Position Charter(s) and the onboarding record. */
function jdPosterFromCharter_(o) {
  const asg = asgFor_(o.onb_id), prim = asg.find(a => a.asg_type === 'PRIMARY'), extra = asg.filter(a => a.asg_type !== 'PRIMARY');
  const pc = prim && prim.charter_id ? findById_('Position_Charters', prim.charter_id) : null, d = pc ? J_(pc.content, {}) : {};
  const sec = (dd, no) => String(((dd.sections || []).find(s => s.no === no) || {}).body || '');
  const purpose = sec(d, '7').replace(/^Purpose:\s*/i, '').trim();
  const duties = jdLines_(sec(d, '8').replace(/\s*Indicative measures:[^\n]*/g, '')).map(jdSplitLead_);
  const card = govScorecard_(o), t = govTerms_(o);
  const ctxText = extra.map(a => { const c = a.charter_id ? findById_('Position_Charters', a.charter_id) : null, dd = c ? J_(c.content, {}) : {};
    return 'In addition to your designation you are responsible as ' + a.title.replace(/\s*\(additional responsibility\)/i, '') + ': ' + sec(dd, '7').replace(/^Purpose:\s*/i, '').replace(/^to\s/i, 'to ').trim(); }).join(' ');
  return jdPosterNorm_({
    title: o.designation, eyebrow: [o.department, pc ? pc.level : ''].filter(Boolean).join(' · ').toUpperCase(), place_short: govPlace_(o),
    tagline: purpose ? jdSentence_(purpose.charAt(0).toUpperCase() + purpose.slice(1), 200) : '', duties: duties,
    context_title: extra.length ? 'Additional responsibility' : '', context_text: jdSentence_(ctxText, 330), chips: [],
    role: [['Reports to', o.reporting_to], ['Department', o.department], ['Place of work', o.location], ['Working hours', String(t.hours || 'Monday to Saturday, 10:00 AM to 7:00 PM').split(/,? with /)[0]],
      ['Date of joining', o.joining_date ? longDate_(o.joining_date) : ''], ['Employment', 'Regular, full-time']].filter(r => r[1]),
    fit_title: 'How your performance is measured', fit: card.items.map(i => i.name + ' (' + Math.round(i.w * 10) / 10 + '%)')
  });
}

/** The page. mode: 'HIRING' | 'EMPLOYEE'. */
function jdPosterHtml_(p, mode) {
  p = jdPosterNorm_(p); const B = JD_BRAND_, lh = letterhead_(), hiring = mode !== 'EMPLOYEE', hr = jdHrEmail_();
  const logo = lh.logo ? '<img src="' + esc_(jdLogoSrc_()) + '" style="height:34px" alt="CRUX">' : '<b style="font-size:22px;color:' + B.navy + '">CRUX</b>';
  const h3 = t => '<div style="font-size:11pt;font-weight:bold;color:' + B.navy + ';letter-spacing:.4px;margin:12px 0 6px">' + esc_(t.toUpperCase()) + '</div>';
  const tagline = p.tagline ? esc_(p.tagline).replace(esc_(p.tagline_em), p.tagline_em ? '<span style="color:' + B.red + ';font-weight:bold">' + esc_(p.tagline_em) + '</span>' : esc_(p.tagline_em)) : '';
  const stats = jdStats_().slice(0, 4);
  let html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc_(p.title) + ' – Job Description</title><style>@page{size:A4;margin:12mm 13mm 10mm}' +
    'body{font-family:Arial,Helvetica,sans-serif;color:' + B.ink + ';font-size:9.6pt;line-height:1.42;margin:0}table{border-collapse:collapse}td{vertical-align:top}p{margin:0 0 6px}</style></head><body>';
  // header
  html += '<table style="width:100%"><tr><td style="width:55%">' + logo + '</td><td style="text-align:right;font-size:7.6pt;color:' + B.muted + '">' +
    (hiring && p.hiring_tag ? '<div style="color:' + B.red + ';font-weight:bold;letter-spacing:.6px">' + esc_(p.hiring_tag) + '</div>' : '<div style="color:' + B.navy + ';font-weight:bold;letter-spacing:.6px">JOB DESCRIPTION</div>') +
    '<div>' + esc_(lh.legal || 'Crux Risk Management Pvt Ltd') + '</div>' + (p.place_short ? '<div>' + esc_(p.place_short) + '</div>' : '') + '</td></tr></table>';
  html += (p.eyebrow ? '<div style="margin-top:12px;font-size:7.8pt;font-weight:bold;color:' + B.red + ';letter-spacing:1px">' + esc_(p.eyebrow) + '</div>' : '<div style="height:12px"></div>') +
    '<div style="font-size:24pt;font-weight:bold;color:' + B.navy + ';margin:2px 0 2px">' + esc_(p.title) + '</div>' + (tagline ? '<div style="font-size:11.5pt;margin-bottom:8px">' + tagline + '</div>' : '');
  // stats band
  html += '<table style="width:100%;border-top:3px solid ' + B.navy + ';border-bottom:1px solid ' + B.navy + ';margin:4px 0 10px"><tr>' + stats.map((s, i) => '<td style="width:25%;padding:7px 10px;' + (i ? 'border-left:1px solid ' + B.line : '') + '">' +
    '<div style="font-size:14pt;font-weight:bold;color:' + (i === 1 ? B.red : B.navy) + '">' + esc_(s[0]) + '</div><div style="font-size:6.8pt;color:' + B.muted + '">' + esc_(s[1]) + '</div></td>').join('') + '</tr></table>';
  // two columns
  let left = h3('Who we are') + '<p>' + esc_(jdAbout_()) + '</p>';
  if (p.duties.length) left += h3(hiring ? 'What you\'ll actually do' : 'What you are responsible for') + '<table style="width:100%">' + p.duties.map(d => '<tr><td style="width:12px;color:' + B.red + ';font-size:8pt;padding-top:2px">&#9670;</td><td style="padding:0 0 5px;border-bottom:1px dotted ' + B.line + '">' +
    (d[0] ? '<b style="color:' + B.navy + '">' + esc_(d[0]) + '.</b> ' : '') + jdInline_(d[1]) + '</td></tr>').join('') + '</table>';
  if (p.context_text) left += h3(p.context_title || 'More than the job') + '<p>' + jdInline_(p.context_text) + '</p>';
  if (p.chips.length) left += '<div style="margin:2px 0 8px">' + p.chips.map(c => '<span style="display:inline-block;border:1px solid ' + B.navy + ';color:' + B.navy + ';border-radius:9px;padding:1px 7px;margin:0 4px 4px 0;font-size:7.4pt;font-weight:bold">' + esc_(c) + '</span>').join('') + '</div>';
  if (p.callout_text) left += '<table style="width:100%;margin-top:4px"><tr><td style="border-left:3px solid ' + B.red + ';padding:5px 10px">' +
    (p.callout_title ? '<div style="color:' + B.red + ';font-weight:bold;font-size:10pt;margin-bottom:2px">' + esc_(p.callout_title) + '</div>' : '') + jdInline_(p.callout_text) + '</td></tr></table>';
  const box = (title, inner, dark) => '<table style="width:100%;margin-bottom:9px"><tr><td style="' + (dark ? 'border:2px solid ' + B.navy : 'border:1px solid ' + B.line + ';border-top:3px solid ' + B.navy) + ';color:' + B.ink + ';padding:7px 10px">' +
    '<div style="font-weight:bold;font-size:9pt;color:' + B.navy + ';margin-bottom:5px">' + esc_(title) + '</div>' + inner + '</td></tr></table>';
  let right = '';
  if (p.role.length) right += box(hiring ? 'THE ROLE' : 'YOUR ROLE', '<table style="width:100%">' + p.role.map(r => '<tr><td style="width:36%;color:' + B.muted + ';padding:2px 4px 3px 0;font-size:8pt;border-bottom:1px solid ' + B.line + '">' + esc_(r[0]) + '</td>' +
    '<td style="font-weight:bold;padding:2px 0 3px;font-size:8pt;border-bottom:1px solid ' + B.line + '">' + jdInline_(r[1]).replace(/\s*\/\/\s*/g, '<br>') + '</td></tr>').join('') + '</table>');
  if (p.fit.length) right += box((p.fit_title || (hiring ? 'You\'ll fit if you' : 'What we expect')).toUpperCase(), p.fit.map(f => '<div style="margin:0 0 4px 8px;text-indent:-8px;font-size:8pt">&bull; ' + jdInline_(f) + '</div>').join(''));
  if (hiring && p.process.length) right += box('HOW WE HIRE', '<table style="width:100%"><tr>' + p.process.map(s => '<td style="text-align:center;font-weight:bold;font-size:7.4pt;color:' + B.navy + ';padding:5px 2px;border:1px solid ' + B.line + '">' + esc_(s) + '</td>').join('') + '</tr></table>');
  if (hiring) right += box('Interested?', '<div style="font-size:8.5pt">Send your CV to</div><div style="font-size:11pt;font-weight:bold">' + esc_(p.apply_email || hr) + '</div>' +
    (p.apply_subject ? '<div style="font-size:7.4pt;color:' + B.muted + ';margin-top:3px">Subject: ' + esc_(p.apply_subject) + '</div>' : ''), true);
  else right += box('Questions?', '<div style="font-size:8pt">Your reporting authority or HR at <b>' + esc_(hr) + '</b>. This page summarises your role; your appointment letter and its annexures govern your terms of employment.</div>');
  html += '<table style="width:100%"><tr><td style="width:62%;padding-right:12px">' + left + '</td><td style="width:38%">' + right + '</td></tr></table>';
  html += '<div style="border-top:1px solid ' + B.line + ';margin-top:10px;padding-top:5px;font-size:6.8pt;color:' + B.muted + '">' +
    (hiring ? esc_((p.footer || JD_DEFAULT_FOOTER_).replace('{hr}', hr)) : 'Issued with your appointment letter. ' + esc_(lh.legal || '') + (lh.cin ? ' · CIN ' + esc_(lh.cin) : '') + (lh.address ? ' · ' + esc_(lh.address) : '')) + '</div>';
  return jdBg_(html + '</body></html>');
}
/** The Apps Script PDF converter ignores CSS backgrounds: add bgcolor attributes as well. */
function jdBg_(html) { return html.replace(/<td style="([^"]*?)background:(#[0-9a-fA-F]{3,6})/g, '<td bgcolor="$2" style="$1background-color:$2'); }
function jdLogoSrc_() { try { const b = logoBytes_(); if (b) return 'data:' + (b.getContentType ? b.getContentType() : 'image/png') + ';base64,' + Utilities.base64Encode(b.getBytes ? b.getBytes() : b); } catch (e) { console.error('logo', e); } return setting_('LOGO_URL'); }
/** PDF engine: HTML (Apps Script converter) or DOCS (import into Google Docs, export PDF). Setting JD_PDF_ENGINE. */
function jdPosterPdf_(p, mode, name, engine) { return jdHtmlToPdf_(jdPosterHtml_(p, mode), name, engine); }
function jdHtmlToPdf_(html, name, engine) {
  engine = engine || setting_('JD_PDF_ENGINE') || 'HTML'; // the HTML converter drops background colours, so the page uses borders and coloured text only
  if (engine === 'DOCS') {
    try {
      const boundary = 'crux' + Utilities.getUuid().replace(/-/g, ''), tok = ScriptApp.getOAuthToken();
      const payload = Utilities.newBlob('--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify({ name: name, mimeType: 'application/vnd.google-apps.document' }) + '\r\n--' + boundary +
        '\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n').getBytes().concat(Utilities.newBlob(html).getBytes()).concat(Utilities.newBlob('\r\n--' + boundary + '--').getBytes());
      const up = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true', { method: 'post', contentType: 'multipart/related; boundary=' + boundary, payload: payload, headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true });
      if (up.getResponseCode() !== 200) throw new Error('upload ' + up.getResponseCode());
      const id = JSON.parse(up.getContentText()).id;
      try { const ex = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '/export?mimeType=application/pdf', { headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true });
        if (ex.getResponseCode() !== 200) throw new Error('export ' + ex.getResponseCode()); return ex.getBlob().setName(name + '.pdf'); }
      finally { try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { /* ignore */ } }
    } catch (e) { console.error('JD via Docs failed, using HTML', e); }
  }
  return Utilities.newBlob(html, 'text/html', name + '.html').getAs('application/pdf').setName(name + '.pdf');
}
function jdFileName_(title, mode) { return 'JD_-_' + String(title || 'Role').replace(/[^\w&–-]+/g, '_').replace(/_+/g, '_') + (mode === 'EMPLOYEE' ? '_(role)' : '') + '_-_CRUX'; }

/** API: JD poster PDF for a JD Library entry or a requisition. a: { jd_id, version, req_id } */
function jdPoster_(ctx, a) {
  a = a || {};
  let jd = null, req = null;
  if (a.req_id) { req = findById_('Requests', a.req_id); if (!req) throw new Error('Requisition not found.');
    if (!isStaff_(ctx) && String(req.requester_sub) !== ctx.sub) throw new Error('Not allowed.');
    const snap = J_(req.jd_snapshot, {}) || {}, lib = req.jd_id ? readAll_('JD_Library').find(j => j.jd_id === req.jd_id && (req.jd_version ? num_(j.version) === num_(req.jd_version) : bool_(j.is_current))) : null;
    jd = Object.assign({}, lib || {}, Object.keys(snap).reduce((o, k) => { if (str_(snap[k])) o[k] = snap[k]; return o; }, {}), { poster: lib ? lib.poster : '' });
    if (!jd.title && !jd.role_summary && !jd.responsibilities) throw new Error('This requisition has no job description yet.');
  } else { jd = readAll_('JD_Library').find(j => j.jd_id === a.jd_id && (a.version ? num_(j.version) === num_(a.version) : bool_(j.is_current))); if (!jd) throw new Error('JD not found.'); }
  const p = jdPosterFromJd_(jd, req), name = jdFileName_(p.title, 'HIRING'), b = jdPosterPdf_(p, 'HIRING', name);
  return { name: name + '.pdf', mime: 'application/pdf', base64: Utilities.base64Encode(b.getBytes()) };
}
/** JD for an onboarding record: its requisition's JD if it has one, else built from the approved charter. */
function jdPosterForOnb_(o) {
  const req = o.req_id ? findById_('Requests', o.req_id) : null, snap = req ? J_(req.jd_snapshot, {}) || {} : {};
  const lib = req && req.jd_id ? readAll_('JD_Library').find(j => j.jd_id === req.jd_id && bool_(j.is_current)) : readAll_('JD_Library').find(j => bool_(j.is_current) && j.status === 'APPROVED' && charterKey_(j.designation || j.title) === charterKey_(o.designation));
  const fromCharter = jdPosterFromCharter_(o);
  if (!lib && !snap.responsibilities) return fromCharter;
  const p = jdPosterFromJd_(Object.assign({}, lib || {}, snap, { poster: lib ? lib.poster : '' }), req);
  // employee view: role facts and KPIs always from the record
  p.role = fromCharter.role; p.fit_title = fromCharter.fit_title; p.fit = fromCharter.fit.length ? fromCharter.fit : p.fit; p.title = o.designation;
  if (!p.duties.length) p.duties = fromCharter.duties;
  return p;
}

/* ---------------- the two reference JDs supplied by HR (Dec 2026) ---------------- */
var JD_REFERENCE_ = [
  { title: 'HR Talent Acquisition Intern', department: 'Human Resources', job_family: 'Human Resources', designation: 'HR Talent Acquisition Intern', seniority: 'Intern',
    role_summary: 'Find the people who protect India\'s loans.',
    poster: { title: 'HR Talent Acquisition Intern', eyebrow: 'TALENT ACQUISITION · INTERNSHIP WITH PPO', hiring_tag: 'WE\'RE HIRING · INTERNSHIP', place_short: 'FC Road, Pune',
      tagline: 'Find the people who protect India\'s loans.', tagline_em: 'India\'s loans.',
      duties: [['Own live openings', 'Take roles straight from hiring managers and stay with each one until the candidate walks in on Day 1.'],
        ['Source everywhere', 'Naukri, LinkedIn, Apna, referrals, campuses, walk-ins. Build a ready bench for the roles we hire every month.'],
        ['Hire across India', 'Field officers in towns you may never have heard of, analysts in metros, and the deadline still holds.'],
        ['Run the process', 'Screen on call, shortlist, line up interviews and close feedback the same day.'],
        ['Close the hire', 'Roll out offers, collect documents, start background checks and keep candidates warm till joining.'],
        ['Track the numbers', 'Keep the hiring tracker clean and share a weekly MIS: pipeline, time-to-hire, source mix, offer-to-join.']],
      context_title: 'More than an HR internship',
      context_text: 'You won\'t sit in an HR bubble. You\'ll spend time on the field with our verifiers, at the RCU desk where forged documents get caught, and with the teams that report to banks, bill clients, file GST and follow up on collections. You\'ll know exactly what the job is when you hire someone for it.',
      chips: ['Field visits', 'RCU / FCU desk', 'Client reporting & mitigation', 'Billing & GST', 'Collections', 'Leadership reviews'],
      callout_title: 'Your internship is your interview.',
      callout_text: 'Do well on joinings, speed and quality of hire, and you leave with a Pre-Placement Offer as **HR Executive – Talent Acquisition**. Incentives are paid for successful joinings during the internship.',
      role: [['Reports to', 'Head – HR'], ['Duration', '6 months, full-time'], ['Timings', 'Mon–Sat, 10 AM – 7 PM'], ['Location', 'Shreenath Plaza, Sud Nagar, Shivaji Nagar, FC Road, Pune 411004 // Work from office'],
        ['Stipend', 'Based on interview, plus performance incentives'], ['PPO', 'HR Executive – Talent Acquisition']],
      fit: ['Are doing or have just finished an MBA/PGDM in HR, or are a graduate who\'s serious about recruitment', 'Can talk to anyone, in English and Hindi (Marathi is a plus)',
        'Don\'t mind 60 calls a day and chasing a closure', 'Know your way around Excel or Google Sheets', 'Are a fresher or have an internship behind you. Both are welcome'],
      process: ['CV review', 'HR call', 'Short task', 'Final round'], apply_subject: 'HR Talent Acquisition Intern – Your Name' } },
  { title: 'HR Operations Intern', department: 'Human Resources', job_family: 'Human Resources', designation: 'HR Operations Intern', seniority: 'Intern',
    role_summary: 'Make sure a pan-India team is paid right, on time, every month.',
    poster: { title: 'HR Operations Intern', eyebrow: 'HR OPERATIONS · INTERNSHIP WITH PPO', hiring_tag: 'WE\'RE HIRING · INTERNSHIP', place_short: 'FC Road, Pune',
      tagline: 'Make sure a pan-India team is paid right, on time, every month.', tagline_em: 'paid right, on time,',
      duties: [['Own joining day', 'Documents, offer and appointment letters, ID cards, system access and induction, ready before the person arrives.'],
        ['Keep records spotless', 'Employee files and master data, probation and confirmation dates, nothing missing when someone asks.'],
        ['Feed payroll', 'Collect attendance and leave from branches across India and turn it into clean payroll inputs before the cut-off.'],
        ['Stay compliant', 'Support PF, ESIC, PT and LWF: enrolments, monthly data and registers that are ready for any audit.'],
        ['Handle exits properly', 'No-dues, exit interviews, full-and-final papers and relieving letters.'],
        ['Be the go-to person', 'Answer employee questions and publish the monthly HR MIS on headcount, joinings and attrition.']],
      context_title: 'More than an HR internship',
      context_text: 'You won\'t sit in an HR bubble. You\'ll spend time on the field with our verifiers, at the RCU desk where forged documents get caught, and with the teams that report to banks, bill clients, file GST and follow up on collections. You\'ll see how a pan-India business really runs, which no classroom can show you.',
      chips: ['Field visits', 'RCU / FCU desk', 'Client reporting & mitigation', 'Billing & GST', 'Collections', 'Leadership reviews'],
      callout_title: 'Your internship is your interview.',
      callout_text: 'Get the numbers right and the deadlines met, and you leave with a Pre-Placement Offer as **HR Operations Executive**. Incentives are paid for accuracy and on-time delivery during the internship.',
      role: [['Reports to', 'Head – HR'], ['Duration', '6 months, full-time'], ['Timings', 'Mon–Sat, 10 AM – 7 PM'], ['Location', 'Shreenath Plaza, Sud Nagar, Shivaji Nagar, FC Road, Pune 411004 // Work from office'],
        ['Stipend', 'Based on interview, plus performance incentives'], ['PPO', 'HR Operations Executive']],
      fit: ['Are doing or have just finished an MBA/PGDM in HR, or are a graduate who\'s serious about HR operations', 'Are quick in Excel: VLOOKUP, pivots, clean data',
        'Notice when one number doesn\'t match', 'Know a little about PF and ESIC, or want to learn fast', 'Can keep employee information strictly confidential'],
      process: ['CV review', 'HR call', 'Short task', 'Final round'], apply_subject: 'HR Operations Intern – Your Name',
      footer: 'CRUX is an equal opportunity employer. We never ask candidates for money at any stage of hiring; report any such request to {hr}. Selection is subject to document verification. Employee data is handled under company policy and the DPDP Act, 2023.' } }
];
/** Data fix: add the two reference JDs to the library (approved, with their page content); never duplicates. */
function jdSeedReference_(ctx) {
  const out = [];
  JD_REFERENCE_.forEach(r => {
    if (readAll_('JD_Library').some(j => bool_(j.is_current) && String(j.title).toLowerCase() === r.title.toLowerCase())) return;
    const p = r.poster, id = 'JD-' + uid_('').slice(0, 8);
    append_('JD_Library', { jd_id: id, version: 1, is_current: 'TRUE', status: 'APPROVED', title: r.title, department: r.department, job_family: r.job_family, designation: r.designation, seniority: r.seniority,
      exp_min: 0, exp_max: 1, role_summary: r.role_summary, responsibilities: p.duties.map(d => d[0] + '. ' + d[1]).join('\n'), qualifications: p.fit[0], min_experience: 'Fresher or one internship',
      pref_experience: '', essential_skills: p.fit.slice(1).join('\n'), preferred_skills: '', certifications: '', other_requirements: p.role.map(x => x[0] + ': ' + x[1].replace(' // ', ', ')).join('\n'),
      file_id: '', source: 'CRUX', created_by: ctx.email, created_at: now_(), notes: 'Reference JD supplied by HR, Dec 2026', poster: JSON.stringify(jdPosterNorm_(p)) });
    out.push(r.title + ' (' + id + ')');
  });
  return out.length ? 'Added ' + out.join(', ') : 'Reference JDs already in the library';
}

/** Data fix: save the one-page PDFs of the reference JDs in the JD library folder (ready to post). */
function jdSaveReferencePdfs_(ctx) {
  const f = folder_('02_Job_Description_Library'), out = [];
  readAll_('JD_Library').filter(j => bool_(j.is_current) && JD_REFERENCE_.some(r => r.title === j.title)).forEach(j => {
    const p = jdPosterFromJd_(j, null), name = jdFileName_(p.title, 'HIRING'); out.push(f.createFile(jdPosterPdf_(p, 'HIRING', name)).getId()); });
  return out.length + ' PDF(s) in 02_Job_Description_Library: ' + out.join(', ');
}

/** Data fix: render one reference JD with both PDF engines (for choosing the one that keeps the colours). */
function jdEngineSamples_(ctx) {
  const f = folder_('02_Job_Description_Library'), j = readAll_('JD_Library').find(x => bool_(x.is_current) && x.title === JD_REFERENCE_[0].title); if (!j) return 'no reference JD';
  const p = jdPosterFromJd_(j, null);
  return ['HTML', 'DOCS'].map(e => f.createFile(jdPosterPdf_(p, 'HIRING', 'ENGINE_TEST_' + e + '_' + jdFileName_(p.title, 'HIRING'), e)).getId()).join(', ');
}

/** Data fix: replace the earlier reference-JD PDFs and engine samples with the final layout. */
function jdRefreshReferencePdfs_(ctx) {
  const f = folder_('02_Job_Description_Library'), it = f.getFiles(); let n = 0;
  while (it.hasNext()) { const x = it.next(), nm = x.getName(); if (/^ENGINE_TEST_/.test(nm) || JD_REFERENCE_.some(r => nm === jdFileName_(r.title, 'HIRING') + '.pdf')) { x.setTrashed(true); n++; } }
  return 'Removed ' + n + ' old file(s). ' + jdSaveReferencePdfs_(ctx);
}

/** Data fix: every stored JD page carries the current company introduction – the reference PDFs in the library and the
 *  joining-kit JD pages not yet issued. A copy already e-mailed stays as the record of what was sent. */
function jdRefreshIntroAll_(ctx) {
  const ref = jdRefreshReferencePdfs_(ctx); let n = 0, kept = 0; const err = [];
  readAll_('HR_Documents').filter(d => d.doc_type === 'JOB_DESCRIPTION' && !d.superseded_by).forEach(d => {
    if (d.issued_at || d.status === 'ISSUED') { kept++; return; }
    try {
      const o = onbRow_(d.onb_id), html = jdPosterHtml_(jdPosterForOnb_(o), 'EMPLOYEE'), name = docFileNameGov_(o, 'JOB_DESCRIPTION', num_(d.version), d.status === 'FINAL');
      let old = null, parent = null; try { old = DriveApp.getFileById(d.pdf_file_id); const it = old.getParents(); parent = it.hasNext() ? it.next() : null; } catch (e) { old = null; }
      const id = (parent || govFolder_(o, 'Appointment & Employment')).createFile(jdHtmlToPdf_(html, name)).getId();
      writeRow_('HR_Documents', d, { body: html.slice(0, 45000), pdf_file_id: id, updated_at: now_(), history: docHist_(d, ctx, 'REFRESHED', d.status, d.status, 'Company introduction updated') });
      if (old) old.setTrashed(true);
      n++;
    } catch (e) { err.push(d.doc_id + ': ' + (e.message || e)); }
  });
  return ref + ' · ' + n + ' joining-kit JD page(s) refreshed' + (kept ? ', ' + kept + ' already-issued copy kept as sent' : '') + (err.length ? ' · errors: ' + err.join('; ') : '');
}

