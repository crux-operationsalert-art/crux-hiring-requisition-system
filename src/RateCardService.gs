/**
 * RateCardService.gs — BA Commercials & Rate Card. Rows are never edited in place for commercial terms:
 * a change creates version n+1 and end-dates version n. Requisitions/undertakings store rate_id + version + fee.
 */
function rateList_(ctx, includeHistory) {
  return readAll_('BA_Rate_Card').filter(r => includeHistory || bool_(r.active) && (!r.effective_to || r.effective_to >= today_()))
    .map(r => { const o = {}; SCHEMA.BA_Rate_Card.forEach(k => o[k] = r[k]); return o; })
    .sort((a, b) => String(a.grade_slab + a.ba_code + a.rate_id).localeCompare(b.grade_slab + b.ba_code + b.rate_id) || num_(b.version) - num_(a.version));
}

/** Applicable rate on a date for a position (or legacy grade slab): BA-specific beats default; latest version wins. */
function rateFor_(gradeSlab, baCode, onDate) {
  const d = onDate || today_(), code = String(baCode || '').toLowerCase(), key = String(gradeSlab || '').trim().toLowerCase();
  if (!key) return null;
  const c = readAll_('BA_Rate_Card').filter(r => bool_(r.active) && String(r.grade_slab).trim().toLowerCase() === key && String(r.effective_from).slice(0, 10) <= d &&
    (!r.effective_to || String(r.effective_to).slice(0, 10) >= d));
  const pick = rows => rows.sort((a, b) => num_(b.version) - num_(a.version) || String(b.effective_from).localeCompare(a.effective_from))[0] || null;
  return (code && pick(c.filter(r => String(r.ba_code).toLowerCase() === code))) || pick(c.filter(r => !r.ba_code)) || null;
}

function rateSave_(ctx, d) {
  requireRole_(ctx, ['ADMIN', 'FINANCE']);
  const row = { category: str_(d.category, 120), grade_slab: str_(d.grade_slab, 120), ba_code: str_(d.ba_code, 60), fee: num_(d.fee),
    currency: 'INR', tax_name: str_(d.tax_name || 'GST', 40), tax_pct: d.tax_pct === undefined || d.tax_pct === '' ? 18 : num_(d.tax_pct), expenses: str_(d.expenses, 1000),
    payment_terms: str_(d.payment_terms, 1000), effective_from: str_(d.effective_from, 10) || today_(), change_note: str_(d.change_note, 500),
    department: str_(d.department, 120), exp_base: num_(d.exp_base), sal_min: num_(d.sal_min), sal_max: num_(d.sal_max) };
  if (!row.grade_slab) throw new Error('Position is required.');
  if (row.fee < 0) throw new Error('Fee cannot be negative.');
  if (row.sal_min && row.sal_max && row.sal_min > row.sal_max) throw new Error('Minimum salary cannot be more than maximum.');
  if (!row.fee && !row.sal_max) throw new Error('Enter a salary range or a fixed fee.');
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
      auditDiff_(ctx, 'RATE_CHANGE', 'BA_Rate_Card', id + ' v' + ver, '', cur, row, ['fee', 'sal_min', 'sal_max', 'exp_base', 'tax_pct', 'expenses', 'payment_terms', 'grade_slab', 'ba_code', 'effective_from']);
    } else {
      id = 'RC-' + uid_('').slice(0, 6);
      audit_(ctx, 'RATE_CREATED', 'BA_Rate_Card', id, '', 'fee', '', row.fee, row.grade_slab + (row.ba_code ? ' / ' + row.ba_code : ''));
    }
    append_('BA_Rate_Card', Object.assign(row, { rate_id: id, version: ver, effective_to: '', active: 'TRUE', created_by: ctx.email, created_at: now_() }));
    return rateList_(ctx, true);
  });
}

function rateToggle_(ctx, rateId, version, active) {
  requireRole_(ctx, ['ADMIN', 'FINANCE']);
  return withLock_(() => {
    const r = readAll_('BA_Rate_Card').find(x => x.rate_id === rateId && num_(x.version) === num_(version));
    if (!r) throw new Error('Rate not found.');
    audit_(ctx, 'RATE_TOGGLE', 'BA_Rate_Card', rateId + ' v' + version, '', 'active', r.active, active ? 'TRUE' : 'FALSE');
    writeRow_('BA_Rate_Card', r, { active: active ? 'TRUE' : 'FALSE' });
    return rateList_(ctx, true);
  });
}

/* ---------- Pay suggestion: position base × experience × education × city ---------- */
function expBand_(extra) { return extra < 1 ? '0-1' : extra < 3 ? '1-3' : extra < 5 ? '3-5' : extra < 8 ? '5-8' : '8+'; }
function round500_(n) { return Math.round(n / 500) * 500; }
function rateSuggest_(a) {
  a = a || {};
  const row = rateFor_(a.designation, a.ba_code);
  const em = J_(setting_('EXP_MULT'), {}), qm = J_(setting_('QUAL_MULT'), {}), cm = J_(setting_('CITY_MULT'), {});
  const pct = num_(setting_('BA_FEE_PCT', 9)) / 100;
  if (!row || !num_(row.sal_max)) return { found: false, fee: row && num_(row.fee) ? num_(row.fee) : 0, rate_id: row ? row.rate_id : '', version: row ? row.version : '' };
  const base = num_(row.exp_base), yrs = a.experience_years === '' || a.experience_years === undefined ? base : num_(a.experience_years);
  const band = expBand_(Math.max(0, yrs - base)), fe = num_(em[band]) || 1, fq = num_(qm[a.education]) || 1;
  const fc = num_(cm[a.location]) || num_(cm['*']) || 1, m = fe * fq * fc;
  const sMin = round500_(num_(row.sal_min) * m), sMax = round500_(num_(row.sal_max) * m);
  return { found: true, position: row.grade_slab, rate_id: row.rate_id, version: row.version, sal_min: sMin, sal_max: sMax,
    fee: num_(row.fee) || Math.round((sMin + sMax) / 2 * 12 * pct), fee_rule: num_(row.fee) ? 'fixed' : (pct * 100) + '% of annual gross',
    basis: 'Rate card ' + row.grade_slab + ' (₹' + num_(row.sal_min).toLocaleString('en-IN') + '–' + num_(row.sal_max).toLocaleString('en-IN') + ' at ' + base + ' yr) × experience ' + fe + ' × education ' + fq + ' × location ' + fc };
}
/** BA hiring-assistance fee: fixed fee on the rate card, else BA_FEE_PCT of the requested (or suggested) annual gross. */
function baFee_(r) {
  const ba = J_(r.ba_details, {}), pct = num_(setting_('BA_FEE_PCT', 9)) / 100;
  const pos = rateFor_(r.designation, ba.ba_code), slab = ba.grade_slab ? rateFor_(ba.grade_slab, ba.ba_code) : null;
  const fixed = [pos, slab].find(x => x && num_(x.fee) > 0);
  if (fixed) return { rate_id: fixed.rate_id, version: fixed.version, fee: num_(fixed.fee), tax_name: fixed.tax_name || 'GST', tax_pct: num_(fixed.tax_pct), basis: 'fixed fee' };
  const sug = rateSuggest_({ designation: r.designation, ba_code: ba.ba_code, experience_years: r.experience_years, education: r.education, location: r.location });
  const mid = (num_(r.sal_min) + (num_(r.sal_max) || num_(r.sal_min))) / 2 || (sug.found ? (sug.sal_min + sug.sal_max) / 2 : 0);
  if (!mid) return null;
  return { rate_id: pos ? pos.rate_id : 'PCT', version: pos ? pos.version : '', fee: Math.round(mid * 12 * pct), tax_name: 'GST', tax_pct: pos ? num_(pos.tax_pct) || 18 : 18, basis: (pct * 100) + '% of annual gross' };
}
function seedRates_() {
  const have = readAll_('BA_Rate_Card').map(r => String(r.grade_slab).toLowerCase());
  const add = RATE_SEED.filter(x => have.indexOf(x[1].toLowerCase()) < 0).map((x, i) => ({ rate_id: 'RC-P' + ('00' + (i + 1)).slice(-3) + uid_('').slice(0, 3), version: 1, category: 'Position', grade_slab: x[1],
    ba_code: '', fee: 0, currency: 'INR', tax_name: 'GST', tax_pct: 18, expenses: '', payment_terms: 'Payable on joining of the candidate', effective_from: today_(), effective_to: '',
    active: 'TRUE', created_by: 'setup', created_at: now_(), change_note: 'Proposed market rate (Nov 2026) – Admin to review', department: x[0], exp_base: x[2], sal_min: x[3], sal_max: x[4] }));
  if (add.length) appendMany_('BA_Rate_Card', add);
  return add.length;
}
function multipliersSave_(ctx, m) {
  requireRole_(ctx, ['ADMIN', 'FINANCE']);
  ['EXP_MULT', 'QUAL_MULT', 'CITY_MULT'].forEach(k => { if (m[k]) { const o = {}; Object.keys(m[k]).forEach(x => { const v = num_(m[k][x]); if (v <= 0 || v > 5) throw new Error('Multiplier for ' + x + ' must be between 0 and 5'); o[str_(x, 60)] = v; }); withLock_(() => putSetting_(ctx, k, JSON.stringify(o))); } });
  if (m.BA_FEE_PCT !== undefined) { const v = num_(m.BA_FEE_PCT); if (v < 0 || v > 50) throw new Error('Fee % must be 0–50'); withLock_(() => putSetting_(ctx, 'BA_FEE_PCT', String(v))); }
  return { EXP_MULT: J_(setting_('EXP_MULT'), {}), QUAL_MULT: J_(setting_('QUAL_MULT'), {}), CITY_MULT: J_(setting_('CITY_MULT'), {}), BA_FEE_PCT: setting_('BA_FEE_PCT') };
}

