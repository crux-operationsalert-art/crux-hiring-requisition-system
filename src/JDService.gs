/**
 * JDService.gs — Job Description library with versions (jd_id + version; one is_current row per jd_id).
 * Requisitions keep their own customised snapshot, so editing a master never changes a requisition.
 */
const JD_EDIT_ = ['title', 'department', 'job_family', 'designation', 'seniority', 'exp_min', 'exp_max', 'role_summary', 'responsibilities',
  'qualifications', 'min_experience', 'pref_experience', 'essential_skills', 'preferred_skills', 'certifications', 'other_requirements', 'notes'];
const JD_STATUSES_ = ['DRAFT', 'APPROVED', 'ARCHIVED'];

function jdView_(j) { const o = {}; SCHEMA.JD_Library.forEach(k => o[k] = j[k]); o.poster = J_(j.poster, null); o.starter = j.source === 'STARTER'; return o; }

function jdList_(ctx, f) {
  f = f || {};
  const staff = isStaff_(ctx), q = String(f.q || '').toLowerCase();
  return readAll_('JD_Library').filter(j => bool_(j.is_current) &&
      (f.includeArchived && staff ? true : j.status !== 'ARCHIVED') && (staff || j.status !== 'DRAFT' || j.source === 'STARTER') &&
      (!f.department || j.department === f.department) && (!f.status || j.status === f.status) && (!f.seniority || j.seniority === f.seniority) &&
      (!f.job_family || j.job_family === f.job_family) &&
      (!q || [j.title, j.designation, j.department, j.job_family, j.essential_skills].join(' ').toLowerCase().indexOf(q) >= 0))
    .map(jdView_).sort((a, b) => String(a.department + a.title).localeCompare(b.department + b.title));
}

function jdGet_(ctx, jdId, version) {
  const rows = readAll_('JD_Library').filter(j => j.jd_id === jdId);
  if (!rows.length) throw new Error('JD not found.');
  const cur = version ? rows.find(j => num_(j.version) === num_(version)) : rows.find(j => bool_(j.is_current));
  if (!cur) throw new Error('JD version not found.');
  if (!isStaff_(ctx) && cur.status === 'DRAFT' && cur.source !== 'STARTER') throw new Error('JD not available.');
  return Object.assign(jdView_(cur), { versions: isStaff_(ctx) ? rows.map(j => ({ version: j.version, status: j.status, created_by: j.created_by, created_at: j.created_at, is_current: bool_(j.is_current) })) : [] });
}

/** Create a new JD, or save edits as a new version of an existing one. */
function jdSave_(ctx, d, fileMeta) {
  requireRole_(ctx, ['HR', 'ADMIN']);
  const status = JD_STATUSES_.indexOf(d.status) >= 0 ? d.status : 'DRAFT';
  return withLock_(() => {
    const row = {};
    JD_EDIT_.forEach(k => row[k] = str_(d[k], 6000));
    if (d.poster !== undefined) row.poster = JSON.stringify(jdPosterNorm_(typeof d.poster === 'string' ? J_(d.poster, {}) : d.poster)).slice(0, 20000);
    else if (d.jd_id) { const prev = readAll_('JD_Library').find(j => j.jd_id === d.jd_id && bool_(j.is_current)); if (prev && prev.poster) row.poster = prev.poster; }
    row.exp_min = num_(d.exp_min); row.exp_max = num_(d.exp_max);
    if (!row.title || !row.department) throw new Error('Title and department are required.');
    let ver = 1, id = d.jd_id, source = 'CRUX', fileId = '';
    if (id) {
      const cur = readAll_('JD_Library').find(j => j.jd_id === id && bool_(j.is_current));
      if (!cur) throw new Error('JD not found.');
      ver = num_(cur.version) + 1; source = cur.source === 'STARTER' ? 'CRUX' : cur.source; fileId = cur.file_id;
      writeRow_('JD_Library', cur, { is_current: 'FALSE' });
    } else id = 'JD-' + uid_('').slice(0, 8);
    if (fileMeta) { fileId = fileMeta.fileId; source = source === 'CRUX' && !d.jd_id ? 'UPLOAD' : source; }
    append_('JD_Library', Object.assign(row, { jd_id: id, version: ver, is_current: 'TRUE', status: status, file_id: fileId, source: source, created_by: ctx.email, created_at: now_() }));
    audit_(ctx, ver === 1 ? 'JD_CREATED' : 'JD_NEW_VERSION', 'JD_Library', id, '', 'version', ver - 1 || '', ver, row.title + ' [' + status + ']');
    return jdGet_(ctx, id);
  });
}

function jdClone_(ctx, jdId) {
  const src = jdGet_(ctx, jdId), d = {};
  JD_EDIT_.forEach(k => d[k] = src[k]); if (src.poster) d.poster = src.poster;
  d.title = 'Copy of ' + src.title; d.status = 'DRAFT'; d.notes = 'Cloned from ' + jdId + ' v' + src.version;
  return jdSave_(ctx, d);
}

function jdSetStatus_(ctx, jdId, status) {
  requireRole_(ctx, ['HR', 'ADMIN']);
  if (JD_STATUSES_.indexOf(status) < 0) throw new Error('Invalid status.');
  return withLock_(() => {
    const cur = readAll_('JD_Library').find(j => j.jd_id === jdId && bool_(j.is_current));
    if (!cur) throw new Error('JD not found.');
    audit_(ctx, 'JD_STATUS', 'JD_Library', jdId, '', 'status', cur.status, status, 'v' + cur.version);
    writeRow_('JD_Library', cur, { status: status });
    return jdGet_(ctx, jdId);
  });
}

/** Upload a Word/PDF JD: creates a new JD (or a new version of an existing one) linked to the file. */
function jdUpload_(ctx, d, file) {
  requireRole_(ctx, ['HR', 'ADMIN']);
  const meta = saveUpload_(folder_('02_Job_Description_Library'), file, ctx, 'JD');
  return jdSave_(ctx, d, meta);
}

function jdFile_(ctx, jdId, version) {
  const j = jdGet_(ctx, jdId, version);
  if (!j.file_id) throw new Error('No file attached to this JD.');
  return streamFile_(j.file_id);
}
