/**
 * GovDocs.gs — what the hire flow knows about an employee for documents: the particulars (cleaned and checked), the reporting
 * authority, who signs for the Company, the place of work and the reference numbers; the labels of the HR-tool joining-kit
 * documents issued before 25-Dec-2026 (kept on record); and the audit of the document library (templates and clauses).
 */
var GOV_DOC_TYPES = [
  ['APPOINTMENT_PACK', 'EMPLOYEE', 'Appointment Letter with Annexures A–F'],
  ['INTERNAL_FILE', 'INTERNAL', 'Internal HR File – override, payroll validation, decisions and audit trail'],
  ['JOB_DESCRIPTION', 'EMPLOYEE', 'Job Description'],
  ['SOP', 'EMPLOYEE', 'Standard Operating Procedure'],
  ['CNDA', 'EMPLOYEE', 'Confidentiality, Non-Disclosure, Non-Use and Fidelity Agreement and Undertaking'],
  ['ASSET_FORM', 'EMPLOYEE', 'Asset Issue Form']
];

function gm_(v) { return String(v === undefined || v === null ? '' : v).replace(/\|/g, '/').replace(/\n+/g, ' ').trim(); }
function money_(n) { const v = Math.round(Number(n || 0) * 100) / 100; return '₹ ' + v.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: v % 1 ? 2 : 0 }); }
function salut_(o) { return o.gender === 'F' ? 'Ms.' : o.gender === 'M' ? 'Mr.' : ''; }
function govRef_(o, ver) { return 'CRUX/HR/APPT/' + String(o.joining_date || today_()).slice(0, 4) + '/' + String(o.onb_id).replace('ONB-', '') + '/v' + ver; }
function govPart_(o) { return J_(o.particulars, {}) || {}; }
function govAge_(dob, on) { const a = String(dob).split('-').map(Number), b = String(on || today_()).split('-').map(Number); let y = b[0] - a[0]; if (b[1] < a[1] || (b[1] === a[1] && b[2] < a[2])) y--; return y; }
function govCleanParticulars_(o, v) {
  const out = Object.assign({}, govPart_(o)); v = v || {};
  if (v.dob !== undefined) { const d = str_(v.dob); if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('Date of birth must be YYYY-MM-DD.');
    if (d) { const age = govAge_(d, o.joining_date); if (age < 18 || age > 75) throw new Error('Date of birth gives an age of ' + age + ' at joining – check it.'); } out.dob = d; }
  if (v.aadhaar_last4 !== undefined) { const x = String(v.aadhaar_last4).replace(/\s/g, ''); if (x && !/^\d{4}$/.test(x)) throw new Error('Enter only the last four digits of the Aadhaar number – the full number is never recorded.'); out.aadhaar_last4 = x; }
  if (v.uan !== undefined) { const x = String(v.uan).replace(/\s/g, ''); if (x && !/^\d{12}$/.test(x)) throw new Error('UAN is a 12-digit number.'); out.uan = x; }
  if (v.uan_na !== undefined) out.uan_na = v.uan_na === true || v.uan_na === 'true';
  ['mobile', 'perm_address', 'curr_address', 'emergency', 'prev_employer', 'lwd_prev', 'relation', 'pan', 'level', 'area', 'delegated', 'signing_place', 'interim_office', 'skill'].forEach(k => { if (v[k] !== undefined) out[k] = str_(v[k], 300); });
  if (v.personal_device !== undefined) out.personal_device = v.personal_device === 'YES' || v.personal_device === true ? 'YES' : 'NO';
  if (v.tier !== undefined) out.tier = /^T[1-4]$/.test(v.tier) ? v.tier : '';
  if (out.pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(String(out.pan).toUpperCase())) throw new Error('PAN must look like ABCDE1234F.'); if (out.pan) out.pan = String(out.pan).toUpperCase();
  ['curr_address', 'perm_address'].forEach(k => { if (out[k]) out[k] = kitAddress_(out[k]); });
  if (out.mobile && !/^\+?[\d][\d\s-]{7,16}$/.test(out.mobile)) throw new Error('The mobile number looks wrong.');
  return out;
}
function stripHon_(n) { return String(n || '').replace(/^(mr|ms|mrs|dr|shri|smt)\.?\s+/i, '').trim(); }
function govReportingPerson_(o) { const t = str_(o.reporting_to); if (!t) return null; const i = t.indexOf(','); return { name: stripHon_(i > 0 ? t.slice(0, i) : t), designation: i > 0 ? t.slice(i + 1).trim() : '', email: o.reporting_to_email || '', source: 'REPORTING' }; }
function govHrSignatory_() { const lh = letterhead_(); return lh.signName ? { id: 'HR', name: stripHon_(lh.signName), designation: lh.signDesig || '', file_id: setting_('DOC_SIGN_FILE_ID') || '', source: 'HR' } : null; }
function govSignatory_(o) { return sigEffective_(govSignatoryChosen_(o)); }
function govSignatoryChosen_(o) { const s = J_(o.signatory, {}); if (s && s.source === 'HR') { const h0 = govHrSignatory_(); if (h0) return h0; } if (s && s.id && s.id !== 'HR') { const l = sigById_(s.id); if (l) return l; } if (s && s.name && s.designation) return s; const h = govHrSignatory_(); if (h && h.designation) return h; const r = govReportingPerson_(o); return r && r.designation ? r : { name: '', designation: '' }; }
function govSignatoryChoice_(o, v) {
  if (v === 'REPORTING') { const r = govReportingPerson_(o); if (!r || !r.designation) throw new Error('Record the reporting authority as "Name, Designation" first.'); return r; }
  if (v === 'HR') { const r = govHrSignatory_(); if (!r) throw new Error('No HR authorised signatory in Settings.'); return r; }
  if (typeof v === 'string' && /^SIG-/.test(v)) { const l = sigById_(v); if (!l) throw new Error('That saved signatory is no longer in the list.'); return l; }
  if (v && typeof v === 'object' && str_(v.name) && str_(v.designation)) return { name: stripHon_(str_(v.name, 120)), designation: str_(v.designation, 120), source: 'OTHER' };
  throw new Error('Choose who signs for the Company.');
}
function govPlace_(o) { return str_(o.location).split(',')[0].trim(); }

/* ---------------- Document library audit (templates and clauses awaiting approval) ---------------- */
function tplAuditChecks_(t) {
  const b = String(t.body || ''), lines = b.split('\n');
  const unknown = (b.match(/\{\{([\w.]+)\}\}/g) || []).map(x => x.slice(2, -2)).filter(k => !DOC_FIELDS[k] && !/^(doc|company|signatory|table|ai)\./.test(k));
  const clauses = (b.match(/\[\[CLAUSE:(\w+)\]\]/g) || []).map(m => m.slice(9, -2)), missingClause = clauses.filter(k => !clauseCurrent_(k));
  const tables = []; let cur = null; lines.forEach(l => { if (/^\|.*\|$/.test(l.trim())) { if (/^\|[\s:\-|]+\|$/.test(l.trim())) return; (cur = cur || []).push(l.trim().split('|').length); } else if (cur) { tables.push(cur); cur = null; } }); if (cur) tables.push(cur);
  const C = [
    ['Body present and substantive', b.trim().length >= 200],
    ['Document title present', /^#\s+\S/m.test(b)],
    ['All placeholders are known fields', !unknown.length, unknown.join(', ')],
    ['All referenced clauses exist', !missingClause.length, missingClause.join(', ')],
    ['Signature or acknowledgement block present (letters and agreements)', /\[\[(SIGN|ACK):/.test(b) || /CHECKLIST|REGISTER|NOTE|FORM$/i.test(t.doc_type)],
    ['No drafting markers (TODO, TBD, XXX, lorem)', !/\b(TODO|TBD|XXX|lorem ipsum)\b/i.test(b)],
    ['Bold markers balanced', ((b.match(/\*\*/g) || []).length % 2) === 0],
    ['No empty headings', !lines.some(l => /^#{1,3}\s*$/.test(l.trim()))],
    ['Tables well formed (same number of columns in each row)', tables.every(tb => tb.every(n => n === tb[0]))],
    ['Issued on the Company letterhead with legal identity', !!(letterhead_().legal && letterhead_().address)]
  ];
  return C.map(c => ({ label: c[0], ok: !!c[1], note: c[1] ? '' : c[2] || '' }));
}
function clauseAuditChecks_(c) {
  const x = String(c.text || '');
  return [['Text present', x.trim().length >= 40], ['No drafting markers', !/\b(TODO|TBD|XXX|lorem ipsum)\b/i.test(x)], ['Bold markers balanced', ((x.match(/\*\*/g) || []).length % 2) === 0],
    ['Placeholders known', !(x.match(/\{\{([\w.]+)\}\}/g) || []).map(k => k.slice(2, -2)).some(k => !DOC_FIELDS[k] && !/^(doc|company|signatory|table|ai)\./.test(k))]].map(z => ({ label: z[0], ok: !!z[1] }));
}
/** Audit every PROPOSED template/clause; with approve=true approve each one that passes every check (clauses first). */
function govLibraryAudit_(ctx, approve, note) {
  requireRole_(ctx, ['ADMIN']);
  const out = { clauses: [], templates: [] };
  const keys = {}; readAll_('Doc_Clauses').forEach(c => keys[String(c.clause_key).split('@')[0]] = 1);
  Object.keys(keys).forEach(k => { const c = clauseCurrent_(k); if (!c || c.status === 'APPROVED') return; const ch = clauseAuditChecks_(c), pass = ch.every(z => z.ok);
    if (approve && pass) { clauseApprove_(ctx, k); audit_(ctx, 'LIBRARY_AUDIT_APPROVED', 'Doc_Clauses', k, '', 'audit', '', ch.length + '/' + ch.length, str_(note, 300)); }
    out.clauses.push({ key: k, score: ch.filter(z => z.ok).length + '/' + ch.length, approved: approve && pass, failed: ch.filter(z => !z.ok).map(z => z.label) }); });
  readAll_('Doc_Templates').filter(t => bool_(t.is_current) && t.status !== 'APPROVED').forEach(t => { const ch = tplAuditChecks_(t), pass = ch.every(z => z.ok);
    let ok = false; if (approve && pass) { try { tplApprove_(ctx, t.tpl_id); ok = true; audit_(ctx, 'LIBRARY_AUDIT_APPROVED', 'Doc_Templates', t.tpl_id, '', 'audit', '', '10/10', str_(note, 300)); } catch (e) { ch.push({ label: e.message, ok: false }); } }
    out.templates.push({ tpl_id: t.tpl_id, doc_type: t.doc_type, score: ch.filter(z => z.ok).length + '/10', approved: ok, failed: ch.filter(z => !z.ok).map(z => z.label + (z.note ? ' (' + z.note + ')' : '')) }); });
  return out;
}
