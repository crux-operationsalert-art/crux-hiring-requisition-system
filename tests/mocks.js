/* In-memory mocks of the Apps Script services used by the backend (for local logic tests only). */
const crypto = require('crypto');
let SEQ = 0; const nid = p => (p || 'ID') + '_' + (++SEQ).toString(36).padStart(28, 'x');
const OWNER = 'operations.alert@cruxindia.co.in';
const state = { props: {}, cache: {}, ss: {}, drive: {}, mails: [], mailFail: false, triggers: [], now: null };

function mkFile(o) { const f = Object.assign({ id: nid('F'), trashed: false, owner: OWNER, parents: [], created: new Date(), editors: [] }, o); state.drive[f.id] = f; return f; }
function children(id, type) { return Object.values(state.drive).filter(x => !x.trashed && x.parents.indexOf(id) >= 0 && (type === 'folder' ? x.type === 'folder' : x.type !== 'folder')); }
function iter(list) { let i = 0; return { hasNext: () => i < list.length, next: () => list[i++] }; }

function wrapFile(f) {
  if (!f || f.trashed && false) throw new Error('not found');
  const w = {
    getId: () => f.id, getName: () => f.name, setName: n => { f.name = n; return w; }, getUrl: () => 'https://drive/' + f.id, getSize: () => (f.bytes || []).length,
    setTrashed: t => { f.trashed = t; }, isTrashed: () => f.trashed, getOwner: () => ({ getEmail: () => f.owner }), setOwner: e => { if (!/cruxindia\.co\.in$/.test(e)) throw new Error('Ownership transfer not permitted'); f.owner = e; },
    addEditor: e => { f.editors.push(e); return w; }, addViewer: e => { f.editors.push(e); return w; }, setSharing: () => w, getDateCreated: () => f.created,
    moveTo: folder => { f.parents = [folder.getId()]; return w; }, getParents: () => iter(f.parents.map(p => wrapFolder(state.drive[p]))),
    getBlob: () => blob(f.bytes || [], f.mime, f.name),
    makeCopy: (name, folder) => {
      const c = mkFile({ type: f.type, name: name, mime: f.mime, bytes: (f.bytes || []).slice(), parents: [folder.getId()], owner: OWNER });
      if (f.type === 'ss') { state.ss[c.id] = JSON.parse(JSON.stringify(state.ss[f.id])); state.ss[c.id].id = c.id; state.ss[c.id].name = name; }
      return wrapFile(c);
    },
    // folder API
    createFolder: n => wrapFolder(mkFile({ type: 'folder', name: n, parents: [f.id] })),
    getFoldersByName: n => iter(children(f.id, 'folder').filter(x => x.name === n).map(wrapFolder)),
    getFolders: () => iter(children(f.id, 'folder').map(wrapFolder)), getFiles: () => iter(children(f.id, 'file').map(wrapFile)),
    createFile: (b, content) => {
      if (typeof b === 'string') return wrapFile(mkFile({ type: 'file', name: b, bytes: Array.from(Buffer.from(String(content))), parents: [f.id] }));
      return wrapFile(mkFile({ type: 'file', name: b.getName(), mime: b.getContentType(), bytes: b.getBytes(), parents: [f.id] }));
    }
  };
  return w;
}
const wrapFolder = wrapFile;

function blob(bytes, mime, name) {
  const b = { getBytes: () => bytes, getContentType: () => mime, getName: () => name, setName: n => { name = n; return b; },
    getAs: m => blob(Array.from(Buffer.from('%PDF ' + Buffer.from(bytes).toString('utf8').length)), m, name) };
  return b;
}

const DriveApp = {
  Access: { PRIVATE: 'PRIVATE' }, Permission: { NONE: 'NONE' },
  getFolderById: id => { const f = state.drive[id]; if (!f || f.type !== 'folder' || f.trashed) throw new Error('No folder ' + id); return wrapFolder(f); },
  getFileById: id => { const f = state.drive[id]; if (!f || f.trashed) throw new Error('No file ' + id); return wrapFile(f); },
  getRootFolder: () => { let r = Object.values(state.drive).find(x => x.root); if (!r) r = mkFile({ type: 'folder', name: 'My Drive', root: true }); return wrapFolder(r); }
};

/* ---- Sheets ---- */
function wrapSheet(ssObj, name) {
  const sd = () => ssObj.sheets[name];
  const lastRow = () => { const d = sd().data; for (let i = d.length - 1; i >= 0; i--) if (d[i] && d[i].some(v => v !== '' && v !== null && v !== undefined)) return i + 1; return 0; };
  const lastCol = () => sd().data.reduce((m, r) => { let k = 0; (r || []).forEach((v, i) => { if (v !== '' && v !== undefined) k = i + 1; }); return Math.max(m, k); }, 0);
  const store = v => (typeof v === 'string' && v[0] === "'") ? v.slice(1) : v;
  const range = (r, c, nr, nc) => {
    if (typeof r === 'string') return { setNumberFormat: () => range, getValues: () => [] };
    nr = nr || 1; nc = nc || 1;
    const rg = {
      getValues: () => { const out = []; for (let i = 0; i < nr; i++) { const row = sd().data[r - 1 + i] || []; const o = []; for (let j = 0; j < nc; j++) o.push(row[c - 1 + j] === undefined ? '' : row[c - 1 + j]); out.push(o); } return out; },
      setValues: v => { if (v.length !== nr || v.some(x => x.length !== nc)) throw new Error('setValues dimension mismatch ' + v.length + 'x' + (v[0] || []).length + ' vs ' + nr + 'x' + nc);
        v.forEach((row, i) => { const d = sd().data; while (d.length < r + i) d.push([]); row.forEach((val, j) => { d[r - 1 + i][c - 1 + j] = store(val); }); }); return rg; },
      setValue: v => rg.setValues([[v]]), setNumberFormat: () => rg, setFontWeight: () => rg, setBackground: () => rg, setFontColor: () => rg
    };
    return rg;
  };
  const sh = {
    getName: () => name, setName: n => { ssObj.sheets[n] = sd(); delete ssObj.sheets[name]; name = n; return sh; },
    getRange: range, getLastRow: lastRow, getLastColumn: lastCol, getMaxRows: () => 1000, getMaxColumns: () => sd().maxCols,
    deleteColumns: (s, n) => { sd().maxCols -= n; }, setFrozenRows: () => sh,
    appendRow: row => { sd().data.splice(lastRow(), 0, row.map(store)); return sh; },
    getDataRange: () => range(1, 1, Math.max(1, lastRow()), Math.max(1, lastCol())),
    protect: () => { const p = { setDescription: d => { p.d = d; return p; }, setWarningOnly: () => p, getDescription: () => p.d, remove: () => { sd().prot = sd().prot.filter(x => x !== p); } }; sd().prot.push(p); return p; },
    getProtections: () => sd().prot.slice()
  };
  return sh;
}
function wrapSS(id) {
  const o = state.ss[id]; if (!o) throw new Error('No spreadsheet ' + id);
  const w = { getId: () => id, getName: () => o.name, rename: n => { o.name = n; state.drive[id].name = n; }, getUrl: () => 'https://sheets/' + id,
    getSheetByName: n => o.sheets[n] ? wrapSheet(o, n) : null, getSheets: () => Object.keys(o.sheets).map(n => wrapSheet(o, n)),
    insertSheet: n => { o.sheets[n] = { data: [], maxCols: 26, prot: [] }; return wrapSheet(o, n); }, deleteSheet: sh => { delete o.sheets[sh.getName()]; } };
  return w;
}
const SpreadsheetApp = { flush: () => { },
  ProtectionType: { SHEET: 'SHEET' },
  create: name => { const f = mkFile({ type: 'ss', name: name, parents: [DriveApp.getRootFolder().getId()] }); state.ss[f.id] = { id: f.id, name: name, sheets: { Sheet1: { data: [], maxCols: 26, prot: [] } } }; return wrapSS(f.id); },
  openById: id => { if (!state.drive[id] || state.drive[id].trashed) throw new Error('No spreadsheet ' + id); return wrapSS(id); }
};

/* ---- misc services ---- */
const pad = n => String(n).padStart(2, '0'), MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const Utilities = {
  getUuid: () => crypto.randomUUID(),
  formatDate: (d, tz, fmt) => { const x = new Date(new Date(d).getTime() + 330 * 60000);
    return fmt.replace(/yyyy|MMM|MM|dd|HH|mm|ss|u/g, t => ({ u: x.getUTCDay() === 0 ? 7 : x.getUTCDay(), yyyy: x.getUTCFullYear(), MMM: MON[x.getUTCMonth()], MM: pad(x.getUTCMonth() + 1), dd: pad(x.getUTCDate()), HH: pad(x.getUTCHours()), mm: pad(x.getUTCMinutes()), ss: pad(x.getUTCSeconds()) }[t])); },
  DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
  computeDigest: (alg, s) => Array.from(crypto.createHash('sha256').update(String(s), 'utf8').digest()).map(b => b > 127 ? b - 256 : b),
  base64Encode: b => Buffer.from(b.map(x => x & 0xff)).toString('base64'),
  base64Decode: s => Array.from(Buffer.from(s, 'base64')),
  newBlob: (data, mime, name) => blob(typeof data === 'string' ? Array.from(Buffer.from(data)) : data, mime, name)
};
const MimeType = { HTML: 'text/html', PDF: 'application/pdf' };
const PropertiesService = { getScriptProperties: () => ({ getProperty: k => state.props[k] === undefined ? null : state.props[k], setProperty: (k, v) => { state.props[k] = String(v); }, deleteProperty: k => { delete state.props[k]; },
  getProperties: () => Object.assign({}, state.props), setProperties: o => { Object.keys(o).forEach(k => state.props[k] = String(o[k])); } }) };
const CacheService = { getScriptCache: () => ({ get: k => state.cache[k] || null, put: (k, v) => { state.cache[k] = v; }, remove: k => { delete state.cache[k]; },
  getAll: ks => { const o = {}; ks.forEach(k => { if (state.cache[k] !== undefined) o[k] = state.cache[k]; }); return o; }, putAll: o => { Object.assign(state.cache, o); } }) };
const LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => { } }) };
const Session = { getActiveUser: () => ({ getEmail: () => state.activeUser === undefined ? OWNER : state.activeUser }), getEffectiveUser: () => ({ getEmail: () => OWNER }) };
const ScriptApp = { getProjectTriggers: () => state.triggers, deleteTrigger: t => { state.triggers = state.triggers.filter(x => x !== t); }, getScriptId: () => 'SCRIPT1', getOAuthToken: () => 'OAUTH-TOKEN',
  getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/TEST/exec' }),
  newTrigger: fn => { const t = { fn: fn, getHandlerFunction: () => fn, getUniqueId: () => 'T1' }; const c = { timeBased: () => c, everyDays: () => c, everyHours: () => c, everyMinutes: () => c, atHour: () => c, inTimezone: () => c, create: () => { state.triggers.push(t); return t; } }; return c; } };
const UrlFetchApp = { fetch: (url, opt) => { if (/mail-relay/.test(url)) { const b = JSON.parse(opt.payload); state.relay = (state.relay || []).concat([{ url, auth: (opt.headers || {}).Authorization, body: b }]);
    state.mails.push({ to: b.to, subject: b.subject, body: b.plain, opts: { htmlBody: b.html, name: b.name, from: 'hr@cruxindia.co.in' }, relay: true });
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ ok: true, id: 'R1' }) }; }
  if (/generativelanguage/.test(url)) { state.aiCalls = (state.aiCalls || []).concat([{ url, opt }]);
    const pr = JSON.parse(opt.payload).contents[0].parts[0].text;
    if (/"text"/.test(pr)) return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ text: 'We need more people to clear the growing case volume within TAT.' }) }] } }] }) };
    if (/"sal_min"/.test(pr)) return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ sal_min: 16234, sal_max: 21890, reason: 'Typical Mumbai range' }) }] } }] }) };
    const out = { role_summary: 'Handles back-office processing for verification cases.', responsibilities: '• Process files\n• Update MIS', qualifications: 'Graduate', min_experience: '1', essential_skills: 'MS Excel', bogus_field: '=HACK()' };
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }) }; }
  const tok = decodeURIComponent(url.split('id_token=')[1]);
  try { const claims = JSON.parse(Buffer.from(tok.split('.')[1], 'base64url').toString()); return { getResponseCode: () => 200, getContentText: () => JSON.stringify(claims) }; }
  catch (e) { return { getResponseCode: () => 400, getContentText: () => '{}' }; } } };
const GmailApp = { getAliases: () => [], createDraft: (to, subject, body, opts) => ({ send: () => { if (state.mailFail) throw new Error('Service invoked too many times: email'); const id = nid('M'); state.mails.push({ to, subject, body, opts }); return { getId: () => id, getThread: () => ({ getId: () => 'TH' + id }) }; } }) };
const HtmlService = { XFrameOptionsMode: { DEFAULT: 'D' }, createTemplateFromFile: () => ({ evaluate: () => ({ setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; } }) }), createHtmlOutputFromFile: () => ({ getContent: () => '' }) };

module.exports = { state, OWNER, globals: { DriveApp, SpreadsheetApp, Utilities, MimeType, PropertiesService, CacheService, LockService, Session, ScriptApp, UrlFetchApp, GmailApp, HtmlService } };
