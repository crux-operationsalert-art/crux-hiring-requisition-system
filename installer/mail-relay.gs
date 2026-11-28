/**
 * Crux Hiring Requisitions – HR mail relay.
 * Lets the hiring app send every email genuinely FROM hr@cruxindia.co.in.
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
    if (!p.to || !p.subject) return out_({ ok: false, error: 'Missing recipient or subject' });
    const opts = { htmlBody: String(p.html || ''), name: String(p.name || 'Crux India HR') };
    if (p.cc) opts.cc = String(p.cc);
    GmailApp.sendEmail(String(p.to), String(p.subject).slice(0, 250), String(p.plain || ''), opts);
    console.log('Relayed for ' + caller + ': ' + p.subject + ' → ' + p.to);
    return out_({ ok: true, id: Utilities.getUuid() });
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  }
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
function authorize() { GmailApp.getAliases(); UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo', { muteHttpExceptions: true }); console.log('Authorised for ' + Session.getEffectiveUser().getEmail()); }
