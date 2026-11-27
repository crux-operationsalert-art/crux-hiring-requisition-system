/**
 * RateCardService.gs — BA Commercials & Rate Card. Rows are never edited in place for commercial terms:
 * a change creates version n+1 and end-dates version n. Requisitions/undertakings store rate_id + version + fee.
 */
function rateList_(ctx, includeHistory) {
  return readAll_('BA_Rate_Card').filter(r => includeHistory || bool_(r.active) && (!r.effective_to || r.effective_to >= today_()))
    .map(r => { const o = {}; SCHEMA.BA_Rate_Card.forEach(k => o[k] = r[k]); return o; })
    .sort((a, b) => String(a.grade_slab + a.ba_code + a.rate_id).localeCompare(b.grade_slab + b.ba_code + b.rate_id) || num_(b.version) - num_(a.version));
}

/** Applicable rate on a date: BA-specific beats default; latest version wins. Returns row or null. */
function rateFor_(gradeSlab, baCode, onDate) {
  const d = onDate || today_(), code = String(baCode || '').toLowerCase();
  const c = readAll_('BA_Rate_Card').filter(r => bool_(r.active) && r.grade_slab === gradeSlab && String(r.effective_from).slice(0, 10) <= d &&
    (!r.effective_to || String(r.effective_to).slice(0, 10) >= d));
  const pick = rows => rows.sort((a, b) => num_(b.version) - num_(a.version) || String(b.effective_from).localeCompare(a.effective_from))[0] || null;
  return (code && pick(c.filter(r => String(r.ba_code).toLowerCase() === code))) || pick(c.filter(r => !r.ba_code)) || null;
}

function rateSave_(ctx, d) {
  requireRole_(ctx, ['ADMIN']);
  const row = { category: str_(d.category, 120), grade_slab: str_(d.grade_slab, 120), ba_code: str_(d.ba_code, 60), fee: num_(d.fee),
    currency: 'INR', tax_name: str_(d.tax_name || 'GST', 40), tax_pct: num_(d.tax_pct), expenses: str_(d.expenses, 1000),
    payment_terms: str_(d.payment_terms, 1000), effective_from: str_(d.effective_from, 10) || today_(), change_note: str_(d.change_note, 500) };
  if (!row.grade_slab) throw new Error('Grade slab is required.');
  if (row.fee <= 0) throw new Error('Fee must be greater than zero.');
  if (row.tax_pct < 0 || row.tax_pct > 100) throw new Error('Tax % must be between 0 and 100.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.effective_from)) throw new Error('Effective date must be YYYY-MM-DD.');
  return withLock_(() => {
    let id = d.rate_id, ver = 1;
    if (id) {
      const cur = readAll_('BA_Rate_Card').filter(r => r.rate_id === id).sort((a, b) => num_(b.version) - num_(a.version))[0];
      if (!cur) throw new Error('Rate not found.');
      if (row.effective_from < String(cur.effective_from).slice(0, 10)) throw new Error('New version cannot start before the current version.');
      ver = num_(cur.version) + 1;
      const end = Utilities.formatDate(new Date(new Date(row.effective_from + 'T00:00:00+05:30').getTime() - 86400000), 'Asia/Kolkata', 'yyyy-MM-dd');
      writeRow_('BA_Rate_Card', cur, { effective_to: end < String(cur.effective_from).slice(0, 10) ? String(cur.effective_from).slice(0, 10) : end,
        active: row.effective_from <= String(cur.effective_from).slice(0, 10) ? 'FALSE' : cur.active });
      auditDiff_(ctx, 'RATE_CHANGE', 'BA_Rate_Card', id + ' v' + ver, '', cur, row, ['fee', 'tax_pct', 'expenses', 'payment_terms', 'grade_slab', 'ba_code', 'effective_from']);
    } else {
      id = 'RC-' + uid_('').slice(0, 6);
      audit_(ctx, 'RATE_CREATED', 'BA_Rate_Card', id, '', 'fee', '', row.fee, row.grade_slab + (row.ba_code ? ' / ' + row.ba_code : ''));
    }
    append_('BA_Rate_Card', Object.assign(row, { rate_id: id, version: ver, effective_to: '', active: 'TRUE', created_by: ctx.email, created_at: now_() }));
    return rateList_(ctx, true);
  });
}

function rateToggle_(ctx, rateId, version, active) {
  requireRole_(ctx, ['ADMIN']);
  return withLock_(() => {
    const r = readAll_('BA_Rate_Card').find(x => x.rate_id === rateId && num_(x.version) === num_(version));
    if (!r) throw new Error('Rate not found.');
    audit_(ctx, 'RATE_TOGGLE', 'BA_Rate_Card', rateId + ' v' + version, '', 'active', r.active, active ? 'TRUE' : 'FALSE');
    writeRow_('BA_Rate_Card', r, { active: active ? 'TRUE' : 'FALSE' });
    return rateList_(ctx, true);
  });
}
