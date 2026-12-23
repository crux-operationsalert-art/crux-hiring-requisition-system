/**
 * MigrationService.gs — Storage, Ownership & Migration.
 * Copy → verify → switch, with the old location kept (marked LEGACY, warning-protected) and a rollback.
 * Runs in resumable batches (Apps Script 6-minute limit). Progress lives in a work spreadsheet in the destination.
 * Copies are owned by the account RUNNING this deployment: to give the HR account ownership, run the
 * migration from a deployment owned by the HR account (see SETUP_GUIDE §Migration).
 */
const MIG_BUDGET_MS_ = 270000;
const ID_COLS_ = { Requests: ['folder_id', 'pdf_file_id', 'jd_file_id', 'attachments'], BA_Undertakings: ['doc_file_id', 'signed_file_id'], JD_Library: ['file_id'] };

function migJob_() { return J_(props_().getProperty('MIG_JOB'), null); }
function migSave_(j) { if (j) props_().setProperty('MIG_JOB', JSON.stringify(j)); else props_().deleteProperty('MIG_JOB'); }
function migLog_(ctx, action, j, status, details, counts) {
  append_('Migration_Log', { mig_id: (j && j.id) || uid_('M'), at: now_(), actor: ctx ? ctx.email : 'system', action: action,
    source_root: j ? j.srcRoot : '', source_ss: j ? j.srcSs : '', dest_root: j ? j.destRoot || j.destFolderId : '', dest_ss: j ? j.newSs || '' : '',
    files_count: counts ? counts.files : '', records_count: counts ? counts.records : '', status: status, details: String(details || '').slice(0, 5000) });
  audit_(ctx, 'MIGRATION_' + action, 'Migration_Log', j ? j.id : '', '', 'status', '', status, String(details || '').slice(0, 300));
}

function storageInfo_(ctx) {
  requireRole_(ctx, ['ADMIN']);
  const p = props_(), root = folder_('ROOT'), ssFile = DriveApp.getFileById(ss_().getId());
  let ssOwner = ''; try { const o = ssFile.getOwner(); ssOwner = o ? o.getEmail() : 'Shared drive (organisation-owned)'; } catch (e) { ssOwner = 'unknown'; }
  const migs = readAll_('Migration_Log');
  return { runningAs: Session.getEffectiveUser().getEmail(), scriptId: ScriptApp.getScriptId(), appUrl: appUrl_(),
    root: { id: root.getId(), name: root.getName(), url: root.getUrl() }, ss: { id: ss_().getId(), name: ss_().getName(), url: ss_().getUrl(), owner: ssOwner },
    lastBackup: p.getProperty('LAST_BACKUP') || '', lastMigration: migs.length ? migs[migs.length - 1] : null,
    history: J_(p.getProperty('STORAGE_HISTORY'), []), job: migJob_(), backups: backupList_() };
}

function walk_(folder, cb, deadline) {
  const fi = folder.getFiles();
  while (fi.hasNext()) { if (deadline && Date.now() > deadline) throw new Error('TIME'); cb('file', fi.next(), folder); }
  const fo = folder.getFolders();
  while (fo.hasNext()) { const f = fo.next(); cb('folder', f, folder); walk_(f, cb, deadline); }
}

function recordCounts_(ss) {
  const o = {}; Object.keys(SCHEMA).forEach(t => { const sh = ss.getSheetByName(t); o[t] = sh ? Math.max(0, sh.getLastRow() - 1) : -1; }); return o;
}

function migCheck_(ctx, destFolderId) {
  requireRole_(ctx, ['ADMIN']);
  let f; try { f = DriveApp.getFolderById(String(destFolderId).trim()); } catch (e) { throw new Error('Folder not found or this account (' + Session.getEffectiveUser().getEmail() + ') has no access to it.'); }
  let canWrite = false;
  try { const t = f.createFile('crux_migration_write_test.txt', 'test'); t.setTrashed(true); canWrite = true; } catch (e) { canWrite = false; }
  let owner = ''; try { const o = f.getOwner(); owner = o ? o.getEmail() : ''; } catch (e) { owner = ''; }
  if (f.getId() === props_().getProperty('ROOT_ID')) throw new Error('Destination cannot be the active root folder.');
  return { id: f.getId(), name: f.getName(), url: f.getUrl(), owner: owner || 'Shared drive (organisation-owned)', canWrite: canWrite,
    runningAs: Session.getEffectiveUser().getEmail(),
    note: 'Copied files will be owned by ' + Session.getEffectiveUser().getEmail() + (owner && owner !== Session.getEffectiveUser().getEmail() ? '. To make ' + owner + ' the owner, run this migration from a deployment owned by ' + owner + '.' : '.') };
}

function migDryRun_(ctx, destFolderId) {
  const chk = migCheck_(ctx, destFolderId);
  if (!chk.canWrite) throw new Error('No write access to the destination folder.');
  const ssId = ss_().getId();
  let files = 0, folders = 0, bytes = 0;
  walk_(folder_('ROOT'), (t, x) => { if (t === 'folder') folders++; else if (x.getId() !== ssId) { files++; bytes += x.getSize(); } }, Date.now() + MIG_BUDGET_MS_);
  const rec = recordCounts_(ss_()), total = Object.keys(rec).reduce((a, k) => a + Math.max(0, rec[k]), 0);
  const j = migJob_();
  if (j && ['COPY', 'COPIED', 'VERIFIED'].indexOf(j.phase) >= 0) throw new Error('A migration is already in progress (' + j.phase + ').');
  const job = { id: uid_('M'), phase: 'DRY_RUN', destFolderId: chk.id, srcRoot: props_().getProperty('ROOT_ID'), srcSs: ssId,
    dry: { at: now_(), files: files, folders: folders, bytes: bytes, records: rec, totalRecords: total } };
  migSave_(job);
  migLog_(ctx, 'DRY_RUN', job, 'OK', JSON.stringify(job.dry), { files: files, records: total });
  return { check: chk, dry: job.dry };
}

function migStart_(ctx) {
  requireRole_(ctx, ['ADMIN']);
  const j = migJob_();
  if (!j || j.phase !== 'DRY_RUN') throw new Error('Run the dry-run first.');
  if (daysBetween_(j.dry.at) >= 1) throw new Error('Dry-run is older than a day – run it again.');
  const backupId = backupNow_(ctx, 'PRE-MIGRATION');
  withLock_(() => putSetting_(ctx, 'MAINTENANCE', 'TRUE'));
  const dest = DriveApp.getFolderById(j.destFolderId), src = DriveApp.getFolderById(j.srcRoot);
  const stamp = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyyMMdd_HHmm');
  const destRoot = dest.createFolder(src.getName().replace(/_\d{8}_\d{4}$/, '') + '_' + stamp);
  const work = SpreadsheetApp.create('MIGRATION_WORKFILE_' + j.id);
  DriveApp.getFileById(work.getId()).moveTo(destRoot);
  const sh = work.getSheets()[0].setName('Map');
  sh.getRange(1, 1, 2, 6).setValues([['type', 'src_id', 'dest_id', 'src_parent', 'name', 'status'], ['F', j.srcRoot, destRoot.getId(), '', src.getName(), 'PENDING']]);
  sh.getRange('A:F').setNumberFormat('@');
  Object.assign(j, { phase: 'COPY', destRoot: destRoot.getId(), workSs: work.getId(), startedAt: now_(), by: ctx.email, backupId: backupId, copied: 0 });
  migSave_(j);
  migLog_(ctx, 'START', j, 'RUNNING', 'Pre-migration backup ' + backupId + '; MAINTENANCE ON');
  return migStep_(ctx);
}

/** One resumable batch. The browser calls this repeatedly until phase = COPIED. */
function migStep_(ctx) {
  requireRole_(ctx, ['ADMIN']);
  const j = migJob_();
  if (!j || j.phase !== 'COPY') return { job: j, done: j && j.phase !== 'COPY' };
  const deadline = Date.now() + MIG_BUDGET_MS_;
  const sh = SpreadsheetApp.openById(j.workSs).getSheetByName('Map');
  const rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues() : [];
  const known = {}; rows.forEach(r => known[r[1]] = r);
  const add = []; let timeUp = false;
  const flush = () => { if (add.length) { sh.getRange(sh.getLastRow() + 1, 1, add.length, 6).setValues(add); add.length = 0; } };
  for (let i = 0; i < rows.length && !timeUp; i++) {
    const row = rows[i];
    if (row[0] !== 'F' || row[5] !== 'PENDING') continue;
    const s = DriveApp.getFolderById(row[1]), d = DriveApp.getFolderById(row[2]);
    const subs = s.getFolders();
    while (subs.hasNext()) {
      const sf = subs.next();
      if (known[sf.getId()]) continue;
      const nd = d.createFolder(sf.getName());
      const nr = ['F', sf.getId(), nd.getId(), row[1], sf.getName(), 'PENDING'];
      known[sf.getId()] = nr; add.push(nr); rows.push(nr);
    }
    const files = s.getFiles();
    while (files.hasNext()) {
      if (Date.now() > deadline) { timeUp = true; break; }
      const f = files.next();
      if (known[f.getId()] || f.getId() === j.srcSs) continue;
      const c = f.makeCopy(f.getName(), d);
      const nr = ['D', f.getId(), c.getId(), row[1], f.getName(), 'DONE'];
      known[f.getId()] = nr; add.push(nr); j.copied++;
      if (add.length >= 25) flush();
    }
    if (!timeUp) { flush(); const idx = findRow_(sh, row[1]); if (idx) sh.getRange(idx, 6).setValue('DONE'); row[5] = 'DONE'; }
  }
  flush();
  if (!timeUp && rows.every(r => r[0] !== 'F' || r[5] === 'DONE')) copyMasterAndRemap_(ctx, j, sh);
  migSave_(j);
  return { job: j, done: j.phase !== 'COPY' };
}

function findRow_(sh, srcId) {
  const v = sh.getRange(2, 2, sh.getLastRow() - 1, 1).getValues();
  for (let i = 0; i < v.length; i++) if (v[i][0] === srcId) return i + 2;
  return 0;
}

function copyMasterAndRemap_(ctx, j, mapSheet) {
  const map = {};
  mapSheet.getRange(2, 1, mapSheet.getLastRow() - 1, 3).getValues().forEach(r => { map[r[1]] = r[2]; });
  const srcFile = DriveApp.getFileById(j.srcSs);
  const masterParentId = srcFile.getParents().hasNext() ? srcFile.getParents().next().getId() : j.srcRoot;
  const destParent = DriveApp.getFolderById(map[masterParentId] || j.destRoot);
  j.srcCounts = recordCounts_(SpreadsheetApp.openById(j.srcSs)); // snapshot taken immediately before the copy
  const copy = srcFile.makeCopy(srcFile.getName(), destParent);
  map[j.srcSs] = copy.getId();
  mapSheet.appendRow(['S', j.srcSs, copy.getId(), masterParentId, srcFile.getName(), 'DONE']);
  const nss = SpreadsheetApp.openById(copy.getId());
  let replaced = 0;
  Object.keys(SCHEMA).forEach(t => {
    const sh = nss.getSheetByName(t);
    if (!sh || sh.getLastRow() < 2) return;
    const rng = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()), v = rng.getValues();
    let changed = false;
    for (let r = 1; r < v.length; r++) for (let c = 0; c < v[r].length; c++) {
      const cell = v[r][c];
      if (typeof cell !== 'string' || cell.length < 20) continue;
      const nv = cell.replace(/[-\w]{25,}/g, m => { if (map[m]) { replaced++; return map[m]; } return m; });
      if (nv !== cell) { v[r][c] = nv; changed = true; }
    }
    if (changed) rng.setValues(v.map((row, i) => i === 0 ? row : row.map(toCell_)));
  });
  j.newSs = copy.getId(); j.phase = 'COPIED'; j.replaced = replaced; j.copiedAt = now_();
  migLog_(ctx, 'COPY', j, 'OK', 'Files copied: ' + j.copied + '; ID references remapped: ' + replaced, { files: j.copied, records: '' });
}

function migVerify_(ctx) {
  requireRole_(ctx, ['ADMIN']);
  const j = migJob_();
  if (!j || ['COPIED', 'VERIFIED'].indexOf(j.phase) < 0) throw new Error('Nothing to verify – copy has not completed.');
  const checks = [], add = (name, exp, act) => checks.push({ name: name, expected: exp, actual: act, ok: String(exp) === String(act) });
  const deadline = Date.now() + MIG_BUDGET_MS_;
  let srcFiles = 0; walk_(DriveApp.getFolderById(j.srcRoot), (t, x) => { if (t === 'file' && x.getId() !== j.srcSs) srcFiles++; }, deadline);
  const destIds = {}; let destFiles = 0;
  walk_(DriveApp.getFolderById(j.destRoot), (t, x) => { destIds[x.getId()] = 1; if (t === 'file' && [j.workSs, j.newSs].indexOf(x.getId()) < 0) destFiles++; }, deadline);
  add('Files in source vs destination', srcFiles, destFiles);
  const ms = SpreadsheetApp.openById(j.workSs).getSheetByName('Map');
  const mrows = ms.getRange(2, 1, ms.getLastRow() - 1, 3).getValues();
  destIds[j.destRoot] = 1; // the root itself is not returned by walk_
  add('Mapped copies present in destination', mrows.length, mrows.filter(r => destIds[r[2]]).length);
  const a = j.srcCounts || recordCounts_(SpreadsheetApp.openById(j.srcSs)), b = recordCounts_(SpreadsheetApp.openById(j.newSs));
  Object.keys(a).forEach(t => add('Records: ' + t + ' (source at copy time)', a[t], b[t]));
  const oldIds = {}; mrows.forEach(r => oldIds[r[1]] = 1);
  const nss = SpreadsheetApp.openById(j.newSs);
  let stale = 0, broken = 0;
  Object.keys(ID_COLS_).forEach(t => {
    const sh = nss.getSheetByName(t); if (!sh || sh.getLastRow() < 2) return;
    const v = sh.getDataRange().getValues(), head = v[0];
    ID_COLS_[t].forEach(col => { const c = head.indexOf(col); if (c < 0) return;
      for (let r = 1; r < v.length; r++) (String(v[r][c]).match(/[-\w]{25,}/g) || []).forEach(id => { if (oldIds[id]) stale++; else if (!destIds[id]) broken++; }); });
  });
  add('References still pointing to old location', 0, stale);
  add('References to files missing in destination', 0, broken);
  const ok = checks.every(c => c.ok);
  j.phase = ok ? 'VERIFIED' : 'COPIED'; j.verify = { at: now_(), ok: ok };
  migSave_(j);
  migLog_(ctx, 'VERIFY', j, ok ? 'PASS' : 'FAIL', JSON.stringify(checks.filter(c => !c.ok)), { files: destFiles, records: Object.keys(b).reduce((s, k) => s + Math.max(0, b[k]), 0) });
  return { ok: ok, checks: checks, job: j };
}

function setLegacy_(ssId, legacy, note) {
  const ss = SpreadsheetApp.openById(ssId);
  const name = ss.getName().replace(/^\[(LEGACY|ROLLED-BACK)[^\]]*\]\s*/, '');
  ss.rename(legacy ? '[' + legacy + ' ' + today_() + '] ' + name : name);
  ss.getSheets().forEach(sh => {
    sh.getProtections(SpreadsheetApp.ProtectionType.SHEET).forEach(p => { if (String(p.getDescription()).indexOf('CRUX_LEGACY') === 0) p.remove(); });
    if (legacy) sh.protect().setDescription('CRUX_LEGACY ' + note).setWarningOnly(true);
  });
  const st = ss.getSheetByName('Settings'), v = st.getDataRange().getValues();
  const i = v.findIndex(r => r[0] === 'MAINTENANCE');
  if (i > 0) st.getRange(i + 1, 2).setValue(legacy ? 'TRUE' : 'FALSE'); else st.appendRow(['MAINTENANCE', legacy ? 'TRUE' : 'FALSE', 'Maintenance / legacy mode', 'system', now_()]);
}

function activate_(rootId, ssId) {
  props_().setProperty('ACTIVE_SS_ID', ssId);
  DB_.ss = null; DB_.cache = {};
  ensureFolders_(DriveApp.getFolderById(rootId));
}

function pushHistory_(entry) {
  const h = J_(props_().getProperty('STORAGE_HISTORY'), []);
  h.push(entry); props_().setProperty('STORAGE_HISTORY', JSON.stringify(h.slice(-10)));
}

function migSwitch_(ctx, confirm) {
  requireRole_(ctx, ['ADMIN']);
  const j = migJob_();
  if (!j || j.phase !== 'VERIFIED') throw new Error('Verification must pass before switching.');
  if (confirm !== 'SWITCH') throw new Error('Type SWITCH to confirm.');
  pushHistory_({ rootId: j.srcRoot, ssId: j.srcSs, at: now_(), by: ctx.email, reason: 'Migration ' + j.id });
  migLog_(ctx, 'SWITCH', j, 'OK', 'Old location kept as LEGACY (read-only warning). New root ' + j.destRoot);
  setLegacy_(j.srcSs, 'LEGACY', 'Migrated to ' + j.newSs);
  activate_(j.destRoot, j.newSs);
  withLock_(() => putSetting_(ctx, 'MAINTENANCE', 'FALSE'));
  migLog_(ctx, 'SWITCH', j, 'ACTIVE', 'This location became active storage on ' + now_());
  try { DriveApp.getFileById(j.workSs).moveTo(folder_('99_Backups_and_Migration')); } catch (e) { /* keep where it is */ }
  migSave_(null);
  return storageInfo_(ctx);
}

function migRollback_(ctx, confirm) {
  requireRole_(ctx, ['ADMIN']);
  if (confirm !== 'ROLLBACK') throw new Error('Type ROLLBACK to confirm.');
  const h = J_(props_().getProperty('STORAGE_HISTORY'), []);
  const prev = h.pop();
  if (!prev) throw new Error('No previous storage location recorded.');
  const curSs = ss_().getId(), curRoot = props_().getProperty('ROOT_ID');
  migLog_(ctx, 'ROLLBACK', { id: uid_('M'), srcRoot: curRoot, srcSs: curSs, destRoot: prev.rootId, newSs: prev.ssId }, 'OK',
    'Returning to ' + prev.ssId + '. Records created in the current location since the switch are NOT copied back.');
  setLegacy_(curSs, 'ROLLED-BACK', 'Rolled back to ' + prev.ssId);
  setLegacy_(prev.ssId, '', '');
  props_().setProperty('STORAGE_HISTORY', JSON.stringify(h));
  activate_(prev.rootId, prev.ssId);
  migLog_(ctx, 'ROLLBACK', { id: uid_('M'), srcRoot: curRoot, srcSs: curSs, destRoot: prev.rootId, newSs: prev.ssId }, 'ACTIVE', 'Rollback completed');
  return storageInfo_(ctx);
}

function migCancel_(ctx) {
  requireRole_(ctx, ['ADMIN']);
  const j = migJob_();
  migSave_(null);
  withLock_(() => putSetting_(ctx, 'MAINTENANCE', 'FALSE'));
  if (j) migLog_(ctx, 'CANCEL', j, 'CANCELLED', 'Partial copies (if any) left in ' + (j.destRoot || j.destFolderId) + ' – nothing deleted.');
  return storageInfo_(ctx);
}

/** Option A: point the app at an existing system folder + spreadsheet (e.g. restored or manually copied). */
function migAttach_(ctx, rootId, ssId) {
  requireRole_(ctx, ['ADMIN']);
  let ss, root;
  try { ss = SpreadsheetApp.openById(String(ssId || '').trim()); } catch (e) { throw new Error('Spreadsheet not found – check the ID and that this account can open it.'); }
  try { root = DriveApp.getFolderById(String(rootId || '').trim()); } catch (e) { throw new Error('Folder not found – check the ID and that this account can open it.'); }
  const missing = Object.keys(SCHEMA).filter(t => !ss.getSheetByName(t));
  if (missing.length) throw new Error('Spreadsheet is not a system database – missing tabs: ' + missing.join(', '));
  if (ss.getId() === ss_().getId()) throw new Error('That spreadsheet is already active.');
  pushHistory_({ rootId: props_().getProperty('ROOT_ID'), ssId: ss_().getId(), at: now_(), by: ctx.email, reason: 'Attach existing storage' });
  migLog_(ctx, 'ATTACH', { id: uid_('M'), srcRoot: props_().getProperty('ROOT_ID'), srcSs: ss_().getId(), destRoot: root.getId(), newSs: ss.getId() }, 'OK', 'Active storage changed');
  activate_(root.getId(), ss.getId());
  return storageInfo_(ctx);
}

/** Give another staff account editor access to the whole system (prerequisite for an HR-owned migration). */
function grantAccess_(ctx, email) {
  requireRole_(ctx, ['ADMIN']);
  email = String(email || '').toLowerCase().trim();
  if (!isEmail_(email) || !staffEligible_(email, email.split('@')[1])) throw new Error('Access can be granted only to ' + setting_('STAFF_DOMAINS') + ' accounts.');
  folder_('ROOT').addEditor(email);
  DriveApp.getFileById(ss_().getId()).addEditor(email);
  migLog_(ctx, 'GRANT_ACCESS', { id: uid_('M'), srcRoot: props_().getProperty('ROOT_ID'), srcSs: ss_().getId() }, 'OK', 'Editor access granted to ' + email);
  return storageInfo_(ctx);
}

/** Best-effort ownership transfer (works only within the same Google Workspace domain). Re-run until remaining=false. */
function transferOwnership_(ctx, email) {
  requireRole_(ctx, ['ADMIN']);
  email = String(email || '').toLowerCase().trim();
  if (!isEmail_(email) || !staffEligible_(email, email.split('@')[1])) throw new Error('Ownership can be transferred only to ' + setting_('STAFF_DOMAINS') + ' accounts.');
  const deadline = Date.now() + MIG_BUDGET_MS_; let moved = 0, failed = 0, lastErr = '', remaining = false;
  const tryOwn = x => { try { const o = x.getOwner(); if (o && o.getEmail().toLowerCase() === email) return; x.setOwner(email); moved++; } catch (e) { failed++; lastErr = String(e.message || e); } };
  try { tryOwn(folder_('ROOT')); walk_(folder_('ROOT'), (t, x) => tryOwn(x), deadline); } catch (e) { if (e.message === 'TIME') remaining = true; else throw e; }
  migLog_(ctx, 'OWNERSHIP', { id: uid_('M'), srcRoot: props_().getProperty('ROOT_ID'), srcSs: ss_().getId() }, failed ? 'PARTIAL' : 'OK',
    'To ' + email + ': transferred ' + moved + ', failed ' + failed + (lastErr ? ' (' + lastErr + ')' : '') + (remaining ? '; time limit reached – run again' : ''));
  return { moved: moved, failed: failed, remaining: remaining, error: lastErr,
    hint: failed ? 'Google only allows scripted ownership transfer inside the same Workspace domain. Otherwise use the copy migration from an HR-owned deployment.' : '' };
}
