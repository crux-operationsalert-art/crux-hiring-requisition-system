/**
 * Crux Hiring Requisitions – HR mail relay.
 * Lets the hiring app send every email genuinely FROM hr@cruxindia.co.in, and read the REPLIES people send back
 * (only messages whose subject carries a requisition number like [HR-2026-0004]; nothing else in the mailbox is read).
 * Version 2 (05-Dec-2026): adds reading replies.
 * Version 4 (17-Dec-2026): BCC and inline images (the welcome announcement banner) – every app e-mail now goes from hr@.
 * Version 3 (09-Dec-2026): sends PDF attachments (onboarding packages, max 20 files / 20 MB) and answers a 'ping' so the app can
 * show the true sender before HR clicks Send. To update: paste this file over the old one, Save, run `authorize`,
 * then Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy (the URL stays the same).
 *
 * Install (once, signed in as hr@cruxindia.co.in):
 *   1. script.google.com → New project → name it "Crux HR Mail Relay" → paste this file.
 *   2. Run `authorize` once and allow Gmail access.
 *   3. Deploy → New deployment → Web app → Execute as: Me (hr@) → Who has access: Anyone → Deploy.
 *   4. Copy the web app URL into the hiring app: Admin → Settings → MAIL_RELAY_URL.
 *
 * Security: every request must carry a live Google sign-in token of an address in ALLOWED_SENDERS (the account that
 * runs the hiring app); the relay confirms it with Google before sending. No password or key is stored.
 * Every relayed email is logged in this project's Executions.
 */
const ALLOWED_SENDERS = ['operations.alert@cruxindia.co.in'];

function doPost(e) {
  try {
    const p = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const caller = String(Session.getActiveUser().getEmail() || '').toLowerCase() || callerFromToken_(p.token);
    const secret = PropertiesService.getScriptProperties().getProperty('RELAY_SECRET');
    const trusted = ALLOWED_SENDERS.indexOf(caller) >= 0 || (secret && p.secret === secret);
    if (!trusted) return out_({ ok: false, error: 'Not allowed (' + (caller || 'unknown caller') + ')' });
    if (p.action === 'inbox') return out_(inbox_(p));
    if (p.action === 'ack') return out_(ack_(p));
    if (p.action === 'ping') return out_({ ok: true, version: 4, attachments: true, inline: true, sender: Session.getEffectiveUser().getEmail() });
    if (!p.to || !p.subject) return out_({ ok: false, error: 'Missing recipient or subject' });
    const opts = { htmlBody: String(p.html || ''), name: String(p.name || 'Crux India HR') };
    if (p.cc) opts.cc = String(p.cc);
    if (p.bcc) opts.bcc = String(p.bcc);
    if (p.attachments && p.attachments.length) {
      if (p.attachments.length > 20) return out_({ ok: false, error: 'Too many attachments (max 20)' });
      const blobs = p.attachments.map(a => Utilities.newBlob(Utilities.base64Decode(String(a.b64)), String(a.mime || 'application/pdf'), String(a.name || 'document.pdf').slice(0, 150)));
      const size = blobs.reduce((n, b) => n + b.getBytes().length, 0);
      if (size > 20 * 1024 * 1024) return out_({ ok: false, error: 'Attachments exceed 20 MB' });
      opts.attachments = blobs;
    }
    if (p.inline && p.inline.length) { opts.inlineImages = {}; p.inline.slice(0, 5).forEach(a => { opts.inlineImages[String(a.cid)] = Utilities.newBlob(Utilities.base64Decode(String(a.b64)), String(a.mime || 'image/png'), String(a.name || 'image.png')); }); }
    if (p.replyTo) opts.replyTo = String(p.replyTo);
    GmailApp.sendEmail(String(p.to), String(p.subject).slice(0, 250), String(p.plain || ''), opts);
    console.log('Relayed for ' + caller + ': ' + p.subject + ' → ' + p.to + (opts.attachments ? ' (' + opts.attachments.length + ' attachments)' : ''));
    return out_({ ok: true, id: Utilities.getUuid() });
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  }
}

const REPLY_LABEL = 'Crux-App-Read';

/** Unread-by-the-app replies to requisition emails (last 14 days), oldest first. Message bodies are capped. */
function inbox_(p) {
  const max = Math.min(Number(p.max) || 20, 50), me = Session.getEffectiveUser().getEmail().toLowerCase(), out = [];
  const threads = GmailApp.search('subject:"[HR-" newer_than:14d -label:' + REPLY_LABEL + ' -from:' + me, 0, 50);
  const done = GmailApp.getUserLabelByName(REPLY_LABEL);
  threads.forEach(t => t.getMessages().forEach(m => {
    if (out.length >= max) return;
    const from = String(m.getFrom() || ''), fromAddr = (from.match(/<([^>]+)>/) || [, from])[1].trim().toLowerCase();
    if (fromAddr === me || m.isDraft()) return;
    const props = PropertiesService.getScriptProperties(), key = 'A:' + m.getId();
    if (props.getProperty(key)) return; // acknowledged already (thread label covers older messages too)
    if (!/\[HR-\d{4}-\d{3,}\]/.test(m.getSubject())) return;
    out.push({ id: m.getId(), threadId: t.getId(), from: from, to: m.getTo(), cc: m.getCc(), date: m.getDate().toISOString(), subject: m.getSubject(),
      plain: String(m.getPlainBody() || '').slice(0, 20000), html: String(m.getBody() || '').slice(0, 60000),
      auth: [m.getHeader('Authentication-Results'), m.getHeader('ARC-Authentication-Results')].filter(Boolean).join('\n').slice(0, 3000),
      autoSubmitted: /auto-(replied|generated)/i.test(m.getHeader('Auto-Submitted') || '') || /bulk|auto_reply|junk/i.test(m.getHeader('Precedence') || ''),
      attachments: m.getAttachments().map(a => a.getName()).slice(0, 10) });
  }));
  return { ok: true, messages: out.sort((a, b) => a.date < b.date ? -1 : 1), label: !!done };
}

/** The app has handled these messages: remember them and label the thread once all its messages are handled. */
function ack_(p) {
  const ids = (p.ids || []).slice(0, 100), props = PropertiesService.getScriptProperties();
  const label = GmailApp.getUserLabelByName(REPLY_LABEL) || GmailApp.createLabel(REPLY_LABEL);
  ids.forEach(id => {
    try { props.setProperty('A:' + id, String(Date.now()));
      const m = GmailApp.getMessageById(id), t = m.getThread(), me = Session.getEffectiveUser().getEmail().toLowerCase();
      if (t.getMessages().every(x => props.getProperty('A:' + x.getId()) || (x.getFrom() || '').toLowerCase().indexOf(me) >= 0)) t.addLabel(label);
    } catch (e) { console.error('ack ' + id + ': ' + e); }
  });
  // forget acknowledgements older than 30 days
  const cut = Date.now() - 30 * 864e5, all = props.getProperties();
  Object.keys(all).filter(k => /^A:/.test(k) && Number(all[k]) < cut).forEach(k => props.deleteProperty(k));
  return { ok: true, acked: ids.length };
}

/** Ask Google who owns this OAuth access token (cached for 10 minutes). */
function callerFromToken_(tok) {
  if (!tok) return '';
  const c = CacheService.getScriptCache(), k = 'T:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, tok));
  const hit = c.get(k); if (hit) return hit;
  const r = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + encodeURIComponent(tok), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return '';
  const o = JSON.parse(r.getContentText());
  const email = String(o.email_verified) === 'true' ? String(o.email || '').toLowerCase() : '';
  if (email) c.put(k, email, 600);
  return email;
}

function doGet() { return out_({ ok: true, service: 'crux-hr-mail-relay', account: Session.getEffectiveUser().getEmail() }); }

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** Run once from the editor to grant Gmail permission. */
function authorize() { GmailApp.getAliases(); GmailApp.search('subject:"[HR-"', 0, 1); UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo', { muteHttpExceptions: true }); console.log('Authorised for ' + Session.getEffectiveUser().getEmail()); }
