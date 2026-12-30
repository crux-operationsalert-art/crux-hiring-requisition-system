/* In-memory mocks of the Apps Script services used by the backend (for local logic tests only). */
const crypto = require('crypto');
let SEQ = 0; const nid = p => (p || 'ID') + '_' + (++SEQ).toString(36).padStart(28, 'x');
const OWNER = 'operations.alert@cruxindia.co.in';
const state = { props: { MAIL_RELAY_URL: 'https://script.google.com/macros/s/mail-relay/exec' }, cache: {}, ss: {}, drive: {}, mails: [], mailFail: false, triggers: [], now: null };

function mkFile(o) { const f = Object.assign({ id: nid('F'), trashed: false, owner: OWNER, parents: [], created: new Date(), editors: [] }, o); state.drive[f.id] = f; return f; }
function children(id, type) { return Object.values(state.drive).filter(x => !x.trashed && x.parents.indexOf(id) >= 0 && (type === 'folder' ? x.type === 'folder' : x.type !== 'folder')); }
function iter(list) { let i = 0; return { hasNext: () => i < list.length, next: () => list[i++] }; }

function wrapFile(f) {
  if (!f || f.trashed && false) throw new Error('not found');
  const w = {
    getId: () => f.id, getName: () => f.name, setName: n => { f.name = n; return w; }, getUrl: () => 'https://drive/' + f.id, getSize: () => (f.bytes || []).length,
    setTrashed: t => { f.trashed = t; }, isTrashed: () => f.trashed, getSharingAccess: () => f.sharing || 'PRIVATE', getOwner: () => ({ getEmail: () => f.owner }), setOwner: e => { if (!/cruxindia\.co\.in$/.test(e)) throw new Error('Ownership transfer not permitted'); f.owner = e; },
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

/* Minimal ZIP writer (stored, no compression) so generated .docx files are real and can be opened by Word/LibreOffice in tests. */
const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xFFFFFFFF; for (const b of buf) c = CRC[(c ^ b) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zipStore(files) {
  const parts = [], central = []; let off = 0;
  files.forEach(f => { const name = Buffer.from(f.name), data = Buffer.from(f.data.map(x => x & 0xff)), crc = crc32(data);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0, 6); h.writeUInt16LE(0, 8); h.writeUInt32LE(0, 10); h.writeUInt32LE(crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(name.length, 26); h.writeUInt16LE(0, 28);
    parts.push(h, name, data);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0, 8); c.writeUInt16LE(0, 10); c.writeUInt32LE(0, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(0, 30); c.writeUInt32LE(0, 34); c.writeUInt32LE(0, 38); c.writeUInt32LE(off, 42);
    central.push(c, name); off += 30 + name.length + data.length; });
  const cd = Buffer.concat(central), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Array.from(Buffer.concat(parts.concat([cd, e])));
}
function blob(bytes, mime, name) {
  const b = { getBytes: () => bytes, getContentType: () => mime, getName: () => name, setName: n => { name = n; return b; }, setContentType: m => { mime = m; return b; }, getDataAsString: () => Buffer.from(bytes.map(x => x & 0xff)).toString('utf8'),
    getAs: m => blob(Array.from(Buffer.from('%PDF ' + Buffer.from(bytes).toString('utf8').length)), m, name), copyBlob: () => blob(bytes.slice(), mime, name) };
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
      setValue: v => rg.setValues([[v]]), setNumberFormat: () => rg, setFontWeight: () => rg, setBackground: () => rg, setFontColor: () => rg,
      clearContent: () => { const d = sd().data; for (let i = 0; i < nr; i++) { const row = d[r - 1 + i]; if (row) for (let j = 0; j < nc; j++) row[c - 1 + j] = ''; } return rg; }
    };
    return rg;
  };
  const sh = {
    getName: () => name, setName: n => { ssObj.sheets[n] = sd(); delete ssObj.sheets[name]; name = n; return sh; },
    getRange: range, getLastRow: lastRow, getLastColumn: lastCol, getMaxRows: () => 1000, getMaxColumns: () => sd().maxCols,
    deleteColumns: (s, n) => { sd().maxCols -= n; }, setFrozenRows: () => sh,
    appendRow: row => { sd().data.splice(lastRow(), 0, row.map(store)); return sh; },
    deleteRow: r => { sd().data.splice(r - 1, 1); return sh; },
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
  sleep: ms => { state.slept = (state.slept || 0) + ms; },
  zip: (blobs, name) => blob(zipStore(blobs.map(b => ({ name: b.getName(), data: b.getBytes() }))), 'application/zip', name),
  getUuid: () => crypto.randomUUID(),
  formatDate: (d, tz, fmt) => { const x = new Date(new Date(d).getTime() + 330 * 60000);
    const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], h12 = x.getUTCHours() % 12 || 12;
    return fmt.replace(/'([^']*)'|yyyy|EEE|MMM|MM|dd|HH|mm|ss|u|h|a/g, (t, lit) => lit !== undefined ? lit : ({ u: x.getUTCDay() === 0 ? 7 : x.getUTCDay(), yyyy: x.getUTCFullYear(), EEE: DAY[x.getUTCDay()], MMM: MON[x.getUTCMonth()], MM: pad(x.getUTCMonth() + 1), dd: pad(x.getUTCDate()), HH: pad(x.getUTCHours()), mm: pad(x.getUTCMinutes()), ss: pad(x.getUTCSeconds()), h: h12, a: x.getUTCHours() < 12 ? 'AM' : 'PM' }[t])); },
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
const resp = (code, bytes, mime) => ({ getResponseCode: () => code, getContentText: () => Buffer.from(bytes).toString('utf8'), getBlob: () => blob(Array.from(Buffer.from(bytes)), mime || 'application/octet-stream', 'x') });
/* CRUX Policy API stand-in (https://crux-policy.test/api). The key is checked but never stored in the call log. */
const CRUX_ROLES_ = [   // the live list's shape (25-Dec-2026): titles can carry two names
  { id: 'PC-016', title: 'Branch Manager', aliases: ['BM', 'Branch Head'], department: 'CH-003', department_name: 'Operations', reports_to: 'Regional Head', kras: 5, kpis: 5, processes: 45, book: 'role_PC-016', field: false },
  { id: 'PC-024', title: 'Senior Executive / Field Executive (Investigator)', aliases: ['FE', 'Field Officer'], department: 'CH-003', department_name: 'Operations', reports_to: 'Branch Manager', kras: 4, kpis: 8, processes: 3, book: 'role_PC-024', field: true },
  { id: 'PC-028', title: 'HR Executive / Admin & HR Executive', aliases: ['Human Resources Executive'], department: 'CH-005', department_name: 'Human Resources', reports_to: 'HR Manager', kras: 4, kpis: 9, processes: 5, book: 'role_PC-028', field: false },
  { id: 'PC-014', title: 'Zonal Head / Zonal Manager', aliases: [], department: 'CH-003', department_name: 'Operations', reports_to: 'National Head – Operations', kras: 5, kpis: 6, processes: 12, book: '', field: false }];
// CRUX Policy HR-042 as published (Standard requirements table) – state.cruxTermsRows replaces the rows in a test
const CRUX_HR042_ = () => ({ id: 'HR-042', title: 'Notice Period, Probation & Employment Terms Schedule', version: '1.0', updated_at: '2026-12-25T00:00:00Z', meta: { status: 'Version 1.0 – issued for adoption' },
  sections: [{ h: 'Purpose', blocks: [{ p: 'Sets the standard probation, confirmation and notice terms.' }] },
    { h: 'Standard requirements', blocks: state.cruxTermsBroken ? [{ p: 'Table moved.' }] : [{ t: { cols: ['Term', 'Staff and executives', 'Team leaders, managers and Branch Managers', 'AVP and above'],
      rows: state.cruxTermsRows || [['Probation', '90 days', '90 days', '90 days'], ['Probation extension', 'Once, up to 90 days, with written reasons', 'Once, up to 90 days, with written reasons', 'Once, up to 90 days, with written reasons'],
        ['Notice during probation (either side)', '15 days', '15 days', '30 days'], ['Notice after confirmation (either side)', '30 days', '90 days', '90 days']] } }, { b: ['The statutory minimum applies where longer.'] }] }] });
const CRUX_DOC_TITLES_ = { 'GOV-006': 'Code of Business Conduct, Gifts, Hospitality & Anti-Bribery Policy', 'HR-005': 'Attendance, Working Hours, Shifts, Leave & Holiday Policy', 'PC-016': 'Position Charter – Branch Manager', 'CH-003': 'Department Charter – Operations' };
function cruxMock_(url, opt) {
  const path = url.replace(/^https:\/\/crux-policy\.test\/api/, ''), method = String(opt.method || 'get').toUpperCase(), keyOk = (opt.headers || {})['x-api-key'] === (state.cruxKey || 'test-crux-key-0001');
  state.cruxCalls = (state.cruxCalls || []).concat([{ method: method, path: path, keyOk: keyOk, body: opt.payload ? JSON.parse(opt.payload) : null }]);
  const J = (code, o) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(o) });
  if (state.cruxDown) throw new Error('DNS error: crux-policy.test');
  if (!keyOk) return J(401, { error: 'invalid api key' });
  if (path === '/ping') return J(200, { roles_built: '2026-12-24T04:30:00Z', roles_hash: 'h-2412', documents_updated: '2026-12-20T10:00:00Z' });
  if (path === '/roles') return state.cruxRolesFail ? J(500, { error: 'roles not built' }) : J(200, { roles: state.cruxRoles || CRUX_ROLES_ });
  const rm = path.match(/^\/roles\/([^/?]+)$/);
  if (rm) { const r = (state.cruxRoles || CRUX_ROLES_).find(x => x.id === decodeURIComponent(rm[1])); if (!r) return J(404, { error: 'no such role' });
    return J(200, { id: r.id, title: r.title, department: r.department, department_name: r.department_name, reports_to: r.reports_to, purpose: 'Runs the ' + r.title + ' work to the Company standard.',
      status: 'Version 1.0 – issued for adoption', version: '1.0', updated_at: '2026-12-25T00:00:00Z', field: r.field, requirements: [],
      responsibilities: [{ text: 'Plan the day', chair: r.title }, { text: 'Report daily', chair: r.title }], kras: [{ n: 1, title: 'Business and TAT', desc: 'Cases closed within TAT', kpis: [1, 2] }, { n: 2, title: 'Quality', desc: 'Reports without rework', kpis: [3] }],
      kpis: [{ n: 1, text: 'Cases closed vs received' }, { n: 2, text: 'Cases within TAT %' }, { n: 3, text: 'Reports returned for rework %' }],
      processes: [{ doc: 'OPS-001', title: 'Case intake', steps: [], activities: [['Receive', 'R']] }, { doc: 'OPS-002', title: 'Field visit', steps: [], activities: [] }, { doc: 'OPS-003', title: 'Report', steps: [], activities: [] }],
      docs: { role: [r.id], forms: ['CHK-015', 'CHK-016'], related: [], approvals: [], processes: ['OPS-001'], department: [r.department] },
      courses: { induction: 'One Crux – the induction' }, joining: { courses: ['induction'], training: 'induction', sign_docs: ['GOV-006', 'HR-005', r.id, r.department].concat(state.cruxExtraDocs || []), instruments: ['I-HR-02', 'I-HR-03', 'I-HR-05'] }, book: r.book }); }
  const dm = path.match(/^\/documents\/([^/?]+)$/);
  if (dm) { const id = decodeURIComponent(dm[1]); state.cruxDocReads = (state.cruxDocReads || 0) + 1;
    if (id === 'HR-042') return J(200, CRUX_HR042_());
    if (id === 'HR-005') return J(200, { id: id, title: CRUX_DOC_TITLES_[id], owner: 'HR Head', version: '1.0', updated_at: '2026-12-24T18:12:32Z',
      meta: { category: 'L1 – Policy', status: 'Version 1.0 – issued for adoption', effective: 'From the date of adoption', department: 'Human Resources', classification: 'CONFIDENTIAL – INTERNAL' },
      sections: [{ h: 'Purpose', blocks: [{ p: 'Set working time, attendance, shifts, leave and holiday standards.' }] },
        { h: 'Process map and responsibilities (RACI)', blocks: [{ fig: 1, caption: 'Attendance, Leave and Payroll Workflow' }, { t: { cols: ['Activity', 'HR Head', 'Employees'], raci: true, rows: [['Maintain Daily Attendance', 'A', 'R']] } }] },
        { h: 'Working hours', blocks: [{ b: ['Monday to Saturday', '10:00 to 19:00', '60-minute lunch'] }, { odd: { x: 1 } }] }], html_url: 'https://crux-policy.test/api/documents/HR-005?format=html' });
    if (id === 'GOV-006') return J(200, { id: id, title: CRUX_DOC_TITLES_[id], version: (state.cruxDocVersion || {})[id] || '1.0', meta: { category: 'L0 – Code', classification: 'PUBLIC' },
      sections: [{ h: 'Our standards', blocks: [{ p: 'Act with integrity.' }, { b: ['Be honest', 'Protect client data'] }] }] });
    if ((state.cruxExtraDocs || []).indexOf(id) >= 0) return J(200, { id: id, title: 'Extra Policy ' + id, version: '1.0', meta: { category: 'L1 – Policy', classification: 'CONFIDENTIAL – INTERNAL' },
      sections: [{ h: 'Purpose', blocks: [{ p: 'The standard set by ' + id + '.' }] }] });
    return CRUX_DOC_TITLES_[id] ? J(200, { id: id, title: CRUX_DOC_TITLES_[id], version: '1.0', sections: [] }) : J(404, { error: 'Unknown route. See GET /v1/ping.' }); }
  if (path === '/books') { state.cruxBookLists = (state.cruxBookLists || 0) + 1; return J(200, { books: [
    { key: 'role_PC-016', title: 'Branch Manager – Role Book', kind: 'role', ref: 'PC-016', file: 'CRUX_Role_Book_PC-016.pdf', pages: 539, bytes: 3682260, built: '2026-12-25 14:45' },
    { key: 'client', title: 'Company Policies for Clients', kind: 'client', ref: null, file: 'CRUX_Company_Policies_for_Clients_V1.0.pdf', pages: 326, bytes: 2429151, built: '2026-12-25 14:45' },
    { key: 'dept_CH-003', title: 'Operations – Department Book', kind: 'department', ref: 'CH-003', file: 'CRUX_Department_Book_CH-003.pdf', pages: 507, bytes: 3303010, built: '2026-12-25 14:46' }] }); }
  const pm = path.match(/^\/departments\/([^/?]+)$/);
  if (pm) return decodeURIComponent(pm[1]) === 'CH-003' ? J(200, { id: 'CH-003', name: 'Operations', title: 'Department Charter – Operations', book: 'dept_CH-003', roles: [{ id: 'PC-016', title: 'Branch Manager' }] }) : J(404, { error: 'Unknown route. See GET /v1/ping.' });
  const bm = path.match(/^\/books\/([^/?]+)$/);
  if (bm) { const k = decodeURIComponent(bm[1]); return /^(role|dept)_|^client$/.test(k) ? J(200, { url: 'https://storage.test/books/' + k + '.pdf?token=signed', file: 'CRUX_Book_' + k + '.pdf', bytes: 3682260, pages: 539, built: '2026-12-25T00:00:00Z', expires_in: 600 }) : J(404, { error: 'no such book' }); }
  if (path === '/onboarding' && method === 'POST') { if (state.cruxPostFail) return J(500, { error: 'pack builder down' });
    const b = JSON.parse(opt.payload); state.cruxOnbN = (state.cruxOnbN || 0) + 1; const id = 'OB-' + state.cruxOnbN;
    (state.cruxOnb = state.cruxOnb || {})[id] = { status: 'sent', body: b };
    return J(200, { id: id, sign_url: 'https://crux-policy.test/sign/#t=' + id + '-tok', pack: 'S-000' + state.cruxOnbN, pack_id: state.cruxOnbN, pack_title: 'Joining documents – ' + b.designation, training: 'induction',
      items: [{ id: 'GOV-006', type: 'document', title: CRUX_DOC_TITLES_['GOV-006'], version: '1.0' }, { id: 'HR-005', type: 'document', title: CRUX_DOC_TITLES_['HR-005'], version: '1.0' },
        { id: 'I-HR-02', type: 'letter', title: 'Appointment Letter', version: '1.0' }, { id: 'I-HR-03', type: 'letter', title: 'Confidentiality Undertaking (Employee)', version: '1.0' }]
        .concat((state.cruxExtraDocs || []).map(x => ({ id: x, type: 'document', title: 'Extra Policy ' + x, version: '1.0' }))),
      status_url: 'https://crux-policy.test/api/onboarding/' + id }); }
  const om = path.match(/^\/onboarding\/([^/?]+)$/);
  if (om) { const x = (state.cruxOnb || {})[decodeURIComponent(om[1])]; if (!x) return J(404, { error: 'no such onboarding' });
    return J(200, { id: om[1], status: x.status, opened_at: x.opened_at || null, signed_at: x.signed_at || null, training_passed: !!x.training_passed, superseded_by: null, created_by: 'HRMS (API)' }); }
  return J(404, { error: 'Unknown route. See GET /v1/ping.' });
}
const UrlFetchApp = { fetch: (url, opt) => { opt = opt || {};
  if (/^https:\/\/crux-policy\.test\/api/.test(url)) return cruxMock_(url, opt);
  // link checks from the e-mail window (v7.9)
  if (/^https:\/\/crux-policy\.test\/sign/.test(url)) { state.signSiteFetches = (state.signSiteFetches || []).concat([url]); return { getResponseCode: () => state.signDown ? 503 : 200, getContentText: () => '<html>sign</html>', getHeaders: () => ({}) }; }
  if (/^https:\/\/links\.test\//.test(url)) { state.linkFetches = (state.linkFetches || []).concat([url]);
    const L = { '/ok': [200], '/gone': [404], '/private': [403], '/moved': [301, 'https://links.test/ok'], '/google-login': [302, 'https://accounts.google.com/ServiceLogin?continue=x'] }[url.replace(/^https:\/\/links\.test/, '').split('?')[0]] || [404];
    return { getResponseCode: () => L[0], getContentText: () => '', getHeaders: () => (L[1] ? { Location: L[1] } : {}) }; }
  if (/github\.io\/.*\.png$/.test(url)) { state.logoFetches = (state.logoFetches || 0) + 1; return resp(200, require('fs').readFileSync(require('path').join(__dirname, '..', 'docs', 'assets', 'crux-logo.png')), 'image/png'); }
  if (/upload\/drive\/v3\/files/.test(url)) { if (state.driveConvertFail) return resp(500, Buffer.from('err')); const id = nid('GDOC'); state.converted = (state.converted || []).concat([{ id: id, bytes: opt.payload.length }]); mkFile({ id: id, type: 'file', name: 'tmp', parents: [] }); state.drive[id] = Object.assign(state.drive[id] || {}, { id: id, type: 'file', trashed: false, parents: [], name: 'tmp' }); return resp(200, Buffer.from(JSON.stringify({ id: id }))); }
  if (/drive\/v3\/files\/[^/]+\/export/.test(url)) return resp(200, Buffer.from('%PDF-1.4 converted'), 'application/pdf');
  if (/docs\.google\.com\/spreadsheets\/d\/.*export\?format=xlsx/.test(url)) return resp(200, Buffer.from('PK-xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  if (/mail-relay/.test(url) && /"action":"ping"/.test(opt.payload)) return { getResponseCode: () => 200, getContentText: () => JSON.stringify(state.relayOld || state.relayV2 ? { ok: false, error: 'Missing recipient or subject' } : { ok: true, version: 3, attachments: true, sender: 'hr@cruxindia.co.in' }) };
  if (/mail-relay/.test(url) && state.relayFail && /"attachments"/.test(opt.payload)) return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ ok: false, error: 'Simulated Gmail failure' }) };
  if (/mail-relay/.test(url) && /"action":"(inbox|ack)"/.test(opt.payload)) { const b = JSON.parse(opt.payload); state.acked = state.acked || [];
    if (state.relayOld) return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ ok: false, error: 'Missing recipient or subject' }) };
    if (b.action === 'ack') { state.acked = state.acked.concat(b.ids); return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ ok: true }) }; }
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ ok: true, messages: (state.inbox || []).filter(m => state.acked.indexOf(m.id) < 0) }) }; }
  if (/mail-relay/.test(url) && state.mailFail) return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ ok: false, error: 'Service invoked too many times: email' }) };
  if (/mail-relay/.test(url)) { const b = JSON.parse(opt.payload); state.relay = (state.relay || []).concat([{ url, auth: (opt.headers || {}).Authorization, body: b }]);
    const ro = { htmlBody: b.html, name: b.name, from: 'hr@cruxindia.co.in', cc: b.cc || undefined, bcc: b.bcc || undefined, replyTo: b.replyTo, sentFolder: 'hr@cruxindia.co.in',
      attachments: (b.attachments || []).map(a => ({ name: a.name, getName: () => a.name })), inlineImages: (b.inline || []).length ? b.inline.reduce((m, a) => (m[a.cid] = a, m), {}) : undefined };
    state.mails.push({ to: b.to, subject: b.subject, body: b.plain, opts: ro, relay: true }); state.appMails = (state.appMails || []).concat([{ to: b.to, subject: b.subject, body: b.plain, opts: ro }]);
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ ok: true, id: 'R1' }) }; }
  if (/generativelanguage/.test(url) && state.aiFailSeq && state.aiFailSeq.length) { state.aiCalls = (state.aiCalls || []).concat([{ url, opt, failed: true }]); const c = state.aiFailSeq.shift(); return { getResponseCode: () => c, getContentText: () => '{"error":' + c + '}' }; }
  if (/generativelanguage/.test(url)) { state.aiCalls = (state.aiCalls || []).concat([{ url, opt }]);
    const pr = JSON.parse(opt.payload).contents[0].parts[0].text; state.lastPrompt = pr;
    if (state.aiNext) { const o = state.aiNext; state.aiNext = null; if (o.code) return { getResponseCode: () => o.code, getContentText: () => 'err' }; return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }] }) }; }
    if (/"text"/.test(pr)) return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ text: 'We need more people to clear the growing case volume within TAT.' }) }] } }] }) };
    if (/"sal_min"/.test(pr)) return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ sal_min: 16234, sal_max: 21890, reason: 'Typical Mumbai range' }) }] } }] }) };
    const out = { role_summary: 'Handles back-office processing for verification cases.', responsibilities: '• Process files\n• Update MIS', qualifications: 'Graduate', min_experience: '1', essential_skills: 'MS Excel', bogus_field: '=HACK()' };
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }) }; }
  const tok = decodeURIComponent(url.split('id_token=')[1]);
  try { const claims = JSON.parse(Buffer.from(tok.split('.')[1], 'base64url').toString()); return { getResponseCode: () => 200, getContentText: () => JSON.stringify(claims) }; }
  catch (e) { return { getResponseCode: () => 400, getContentText: () => '{}' }; } } };
const GmailApp = { getAliases: () => (state.aliases !== undefined ? state.aliases : ['hr@cruxindia.co.in']), sendEmail: (to, subject, body, opts) => { if (state.mailFail) throw new Error('Service invoked too many times: email'); state.appMails = (state.appMails || []).concat([{ to: to, subject: subject, body: body, opts: opts || {} }]); state.mails.push({ to: to, subject: subject, body: body, opts: Object.assign({}, opts || {}, { from: OWNER }), app: true }); }, createDraft: (to, subject, body, opts) => ({ send: () => { if (state.mailFail) throw new Error('Service invoked too many times: email'); const id = nid('M'); state.mails.push({ to, subject, body, opts: Object.assign({}, opts || {}, { from: (opts && opts.from) || OWNER }) }); state.appMails = (state.appMails || []).concat([{ to: to, subject: subject, body: body, opts: Object.assign({}, opts || {}, { from: (opts && opts.from) || OWNER }) }]); return { getId: () => id, getThread: () => ({ getId: () => 'TH' + id }) }; } }) };
const HtmlService = { XFrameOptionsMode: { DEFAULT: 'D' }, createTemplateFromFile: () => ({ evaluate: () => ({ setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; } }) }), createHtmlOutputFromFile: () => ({ getContent: () => '' }) };

UrlFetchApp.fetchAll = reqs => reqs.map(r => UrlFetchApp.fetch(r.url, r));
module.exports = { state, OWNER, globals: { DriveApp, SpreadsheetApp, Utilities, MimeType, PropertiesService, CacheService, LockService, Session, ScriptApp, UrlFetchApp, GmailApp, HtmlService } };
