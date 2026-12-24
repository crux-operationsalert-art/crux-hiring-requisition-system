/**
 * BackupService.gs — spreadsheet backups, automatic archiving, daily scheduled jobs.
 */
function backupNow_(ctx, label) {
  if (ctx) requireRole_(ctx, ['ADMIN']);
  label = String(label || 'MANUAL').replace(/[^A-Z0-9-]/gi, '').toUpperCase();
  const name = 'BACKUP_' + Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyyMMdd_HHmmss') + '_' + label + '_' + ss_().getName();
  const copy = DriveApp.getFileById(ss_().getId()).makeCopy(name, folder_('99_Backups_and_Migration'));
  props_().setProperty('LAST_BACKUP', now_());
  audit_(ctx, 'BACKUP', 'Spreadsheet', copy.getId(), '', '', '', name);
  if (label === 'DAILY') pruneBackups_();
  return copy.getId();
}

/** Keeps the newest BACKUP_KEEP daily backups (older DAILY copies go to Drive trash – recoverable for 30 days). Manual / pre-migration backups are never removed. */
function pruneBackups_() {
  const keep = Math.max(5, num_(setting_('BACKUP_KEEP', 30))), list = [];
  const it = folder_('99_Backups_and_Migration').getFiles();
  while (it.hasNext()) { const f = it.next(); if (/^BACKUP_\d{8}_\d{6}_DAILY_/.test(f.getName())) list.push(f); }
  list.sort((a, b) => b.getName().localeCompare(a.getName())).slice(keep).forEach(f => f.setTrashed(true));
}

function backupList_() {
  const out = [], it = folder_('99_Backups_and_Migration').getFiles();
  while (it.hasNext()) { const f = it.next(); if (/^BACKUP_/.test(f.getName())) out.push({ id: f.getId(), name: f.getName(), url: f.getUrl(), at: f.getDateCreated().toISOString() }); }
  return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 20);
}

function archiveClosed_() {
  const days = num_(setting_('ARCHIVE_AFTER_DAYS', 90)); let n = 0;
  readAll_('Requests').filter(r => TERMINAL.indexOf(r.status) >= 0 && !bool_(r.archived) && r.folder_id && daysBetween_(r.closed_at || r.status_since) >= days).forEach(r => {
    try {
      DriveApp.getFolderById(r.folder_id).moveTo(childFolder_(folder_('05_Archive'), String(r.req_id).split('-')[1] || 'other'));
      withLock_(() => writeRow_('Requests', findById_('Requests', r.req_id), { archived: 'TRUE' }));
      audit_(null, 'ARCHIVED', 'Requests', r.req_id, r.req_id, 'archived', 'FALSE', 'TRUE');
      n++;
    } catch (e) { console.error('archive failed', r.req_id, e); }
  });
  return n;
}

function dailyJobs_() {
  const out = { archived: 0, backup: '' };
  const j = migJob_();
  if (!(j && ['COPY', 'COPIED', 'VERIFIED'].indexOf(j.phase) >= 0)) {
    try { out.backup = backupNow_(null, 'DAILY'); } catch (e) { console.error(e); }
    try { out.archived = archiveClosed_(); } catch (e) { console.error(e); }
    try { out.synced = withLock_(() => reqSyncAll_(null)); } catch (e) { console.error('req sync', e); }
    try { out.crux = cruxDaily_(); } catch (e) { console.error('crux policy', e); }
  }
  audit_(null, 'DAILY_JOBS', 'System', '', '', '', '', JSON.stringify(out));
  return out;
}

function hourlyJobs_() {
  let out = {};
  try { out = tatScan_(); } catch (e) { console.error(e); }
  try { out.exits = staffSyncExits_(null); } catch (e) { console.error('exit status', e); }
  try { out.digest = digestDaily_(); } catch (e) { console.error('digest', e); }
  try { out.mail = processMailQueue_(); } catch (e) { console.error(e); }
  return out;
}

/* ---------- Background queue: emails and PDFs run here, not while the user waits ---------- */
function enqueue_(type, id) {
  withLock_(() => {
    const q = J_(props_().getProperty('JOBS'), []);
    if (!q.some(x => x[0] === type && x[1] === id)) { q.push([type, id, 0]); props_().setProperty('JOBS', JSON.stringify(q.slice(-200))); }
  });
}

function queueJobs_() {
  const q = withLock_(() => { const x = J_(props_().getProperty('JOBS'), []); if (x.length) props_().deleteProperty('JOBS'); return x; });
  const out = { jobs: q.length, mail: 0, docs: 0, failed: 0 }, retry = [];
  q.filter(j => j[0] !== 'MAIL').forEach(j => {
    try {
      if (j[0] === 'DOCS') { const r = findById_('Requests', String(j[1]).split('|')[0]); if (r) { refreshDocsNow_(r, String(j[1]).split('|')[1] === '1'); out.docs++; } }
      else if (j[0] === 'UND') { renderUndertakingDocNow_(j[1]); out.docs++; }
    } catch (e) { console.error('job failed', j, e); out.failed++; if (j[2] < 2) retry.push([j[0], j[1], j[2] + 1]); }
  });
  if (q.some(j => j[0] === 'MAIL')) {
    try { out.mail = processMailQueue_(); } catch (e) { console.error(e); }
    if (tailRows_('Email_Log', 300).some(e => e.status === 'QUEUED' || e.status === 'HELD')) retry.push(['MAIL', '', 0]);
  }
  retry.forEach(j => enqueue_(j[0], j[1]));
  return out;
}

function installTriggers_() {
  ScriptApp.getProjectTriggers().filter(t => ['runDailyJobs', 'runHourlyJobs', 'runQueue'].indexOf(t.getHandlerFunction()) >= 0).forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('runQueue').timeBased().everyMinutes(1).create();
  ScriptApp.newTrigger('runDailyJobs').timeBased().everyDays(1).atHour(7).inTimezone('Asia/Kolkata').create();
  ScriptApp.newTrigger('runHourlyJobs').timeBased().everyHours(1).create();
}
