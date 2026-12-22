/**
 * Signatures (v5.5). Every document is signed for the Company by the HR authorised signatory in Settings
 * (DOC_SIGNATORY_NAME / DESIGNATION, signature image DOC_SIGN_FILE_ID) and carries the Company stamp (DOC_STAMP_FILE_ID).
 * When someone else must sign, HR picks them from a saved list or adds them once (name, designation, signature image);
 * the list is kept in Settings (DOC_SIGNATORIES) and the images in Drive, so they are there next time.
 */
/** Ids replaced before 22-Dec (when re-saving a person made a new id) → the current entry for that person. */
var SIG_RENAMED_ = { 'SIG-9EBA9397AE48': 'SIG-94A5986171D2' };
function sigLib_() { return J_(setting_('DOC_SIGNATORIES'), []).filter(x => x && x.id && x.name && x.designation); }
/** A signatory by id: 'HR' (or blank) = the HR authorised signatory; otherwise a saved one. */
function sigById_(id) {
  if (!id || id === 'HR') return govHrSignatory_();
  const x = sigLib_().find(s => s.id === id) || sigLib_().find(s => (SIG_RENAMED_[id] || '') === s.id); return x ? { id: x.id, name: x.name, designation: x.designation, file_id: x.file_id || '', source: 'OTHER' } : null;
}
/** Who actually signs: the chosen person only if their signature image is on file (also found by name in the saved list);
 *  with no uploaded signature, HR signs. fallback_from records whom HR signed in place of. */
function sigEffective_(c) {
  if (c && c.file_id) return c;
  const hr = govHrSignatory_(); if (!c || !c.name || (hr && c.name.toLowerCase() === hr.name.toLowerCase())) return hr || c;
  const lib = sigLib_().find(x => x.file_id && x.name.toLowerCase() === String(c.name).toLowerCase());
  if (lib) return { id: lib.id, name: lib.name, designation: lib.designation, file_id: lib.file_id, source: 'OTHER' };
  return hr ? Object.assign({}, hr, { fallback_from: c.name }) : c;
}
function sigListApi_(ctx) {
  if (!isStaff_(ctx) && !has_(ctx, 'MD')) throw new Error('Signatories are managed by HR.');
  const hr = govHrSignatory_();
  return { hr: hr ? Object.assign({ id: 'HR', has_image: !!hr.file_id }, hr) : null, stamp: !!setting_('DOC_STAMP_FILE_ID'),
    list: sigLib_().map(x => ({ id: x.id, name: x.name, designation: x.designation, has_image: !!x.file_id, added_by: x.added_by, at: x.at })) };
}
/** Save a signatory for future use. a: { name, designation, file: { base64, mime } } – the image is a PNG with a clear background (the page prepares it). */
function sigAdd_(ctx, a) {
  staffHr_(ctx);
  const name = stripHon_(str_(a.name, 120)), desig = str_(a.designation, 120);
  if (!name || !desig) throw new Error('Give the signatory\'s name and designation.');
  const f = a.file || {}; if (!f.base64) throw new Error('Upload the signature image.');
  const bytes = Utilities.base64Decode(String(f.base64).replace(/^data:[^,]+,/, ''));
  if (!pngWH_(bytes)) throw new Error('The signature must be a PNG image (the page converts photos automatically – try again).');
  if (bytes.length > 1500000) throw new Error('The signature image is too large (keep it under 1.5 MB).');
  let base; try { base = folder_('06_HR_Documents'); } catch (e) { ensureFolders_(); base = folder_('06_HR_Documents'); }
  const file = childFolder_(base, 'Signatures').createFile(Utilities.newBlob(bytes, 'image/png', name.replace(/[^\w]+/g, '_') + '_signature.png'));
  return withLock_(() => {
    // Saving the same person again (same name) only replaces their signature: the entry keeps its id, so a letter or page that chose them still finds them.
    const all = sigLib_(), same = all.find(x => x.name.toLowerCase() === name.toLowerCase()), id = same ? same.id : uid_('SIG-');
    const lib = all.filter(x => x !== same);
    lib.push({ id: id, name: name, designation: desig, file_id: file.getId(), added_by: ctx.email, at: now_(), replaced: same ? same.file_id : undefined });
    putSetting_(ctx, 'DOC_SIGNATORIES', JSON.stringify(lib), 'Saved signatories (name, designation, signature image) – other than HR');
    audit_(ctx, 'SIGNATORY_ADDED', 'Settings', id, '', 'signatory', '', name + ', ' + desig, 'signature image ' + file.getId());
    return Object.assign(sigListApi_(ctx), { added: id });
  });
}
function sigRemove_(ctx, id) {
  staffHr_(ctx);
  return withLock_(() => { const lib = sigLib_(), x = lib.find(s => s.id === id); if (!x) throw new Error('Not found.');
    putSetting_(ctx, 'DOC_SIGNATORIES', JSON.stringify(lib.filter(s => s.id !== id)), 'Saved signatories (name, designation, signature image) – other than HR');
    audit_(ctx, 'SIGNATORY_REMOVED', 'Settings', id, '', 'signatory', x.name, '', ''); return sigListApi_(ctx); });
}
