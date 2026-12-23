/**
 * ReportService.gs — role-specific dashboard counts, ageing and downloadable reports (CSV in browser / Google Sheet export).
 */
function dashboard_(ctx, f) {
  const scope = (isStaff_(ctx) || has_(ctx, 'FINANCE') || f && f.scope === 'all') && !(f && f.scope === 'mine')
    ? readAll_('Requests').filter(r => r.status !== ST.DRAFT && canView_(ctx, r)) : readAll_('Requests').filter(r => isOwner_(ctx, r));
  const rows = applyFilters_(scope, f);
  const c = s => rows.filter(r => s.indexOf(r.status) >= 0).length;
  return {
    cards: [
      ['Total requisitions', rows.filter(r => r.status !== ST.DRAFT).length, ''], ['Drafts', c([ST.DRAFT]), 'DRAFT'],
      ['New (last 7 days)', rows.filter(r => r.submitted_at && daysBetween_(r.submitted_at) <= 7).length, ''],
      ['Waiting for first approval', c([ST.PENDING_DEPT_HEAD]), 'PENDING_DEPT_HEAD'], ['Waiting for Finance', c([ST.PENDING_FINANCE]), 'PENDING_FINANCE'],
      ['Waiting for BA undertaking', c([ST.PENDING_BA_UNDERTAKING]), 'PENDING_BA_UNDERTAKING'], ['Sent back to the requester', c([ST.RETURNED]), 'RETURNED'],
      ['Approved – ready to source', c([ST.APPROVED]), 'APPROVED'], ['In-progress recruitment', c([ST.SOURCING, ST.SCREENING]), 'SOURCING'],
      ['Interviews', c([ST.INTERVIEWS]), 'INTERVIEWS'], ['Offers released', c([ST.OFFER_RELEASED]), 'OFFER_RELEASED'],
      ['Positions filled', rows.filter(r => r.status === ST.FILLED).reduce((a, r) => a + num_(r.positions), 0), 'FILLED'],
      ['On hold', c([ST.ON_HOLD]), 'ON_HOLD'], ['Rejected / cancelled', c([ST.REJECTED, ST.CANCELLED]), 'CANCELLED'],
      ['Overdue (past the agreed time)', rows.filter(r => tatState_(r) === 'OVERDUE').length, 'TAT:OVERDUE'],
      ['TAT due soon', rows.filter(r => tatState_(r) === 'DUE_SOON').length, 'TAT:DUE_SOON']
    ].concat(has_(ctx, 'FINANCE') || isStaff_(ctx) ? (() => { const rv = readAll_('BA_Receivables');
      return [['BA receivables due (₹)', rv.filter(x => ['DUE', 'RECOVERING'].indexOf(x.status) >= 0).reduce((a, x) => a + num_(x.total) - num_(x.adjusted_total), 0), 'RECV'],
        ['BA receivables committed (₹)', rv.filter(x => x.status === 'COMMITTED').reduce((a, x) => a + num_(x.total), 0), 'RECV']]; })() : [])
      .map(x => ({ label: x[0], value: x[1], status: x[2] })),
    byTrack: Object.keys(TRACKS).map(t => ({ track: TRACK_LABEL[t], count: rows.filter(r => r.track === t && r.status !== ST.DRAFT).length })),
    recent: rows.sort((a, b) => String(b.updated_at).localeCompare(a.updated_at)).slice(0, 8).map(summary_)
  };
}

/** Days spent in each status, rebuilt from the audit log. */
function stageDurations_(reqId, logs) {
  const ch = logs.filter(l => l.req_id === reqId && l.action === 'STATUS_CHANGE' && l.field === 'status').sort((a, b) => String(a.at).localeCompare(b.at));
  const out = {};
  ch.forEach((l, i) => { const end = ch[i + 1] ? ch[i + 1].at : now_(); out[l.new_value] = (out[l.new_value] || 0) + Math.max(0, (new Date(end) - new Date(l.at)) / 86400000); });
  Object.keys(out).forEach(k => out[k] = Math.round(out[k] * 10) / 10);
  return out;
}

const REPORTS_ = {
  dept: 'Department-wise hiring requirements', designation: 'Designation-wise hiring', monthly: 'Monthly requisitions',
  pending: 'Pending approvals', ageing: 'Recruitment ageing', filled: 'Filled and unfilled positions', recruiter: 'Recruiter-wise performance',
  ba_recovery: 'BA salary recovery requests', ba_assist: 'BA hiring assistance requests', ba_fee: 'BA fee revenue / commitments', closure: 'Requisition closure rates',
  tat: 'TAT compliance by stage', tat_open: 'Open stages vs TAT (who owes what)', receivables: 'BA receivables register'
};

function report_(ctx, name, f) {
  if (!REPORTS_[name]) throw new Error('Unknown report.');
  requireRole_(ctx, ['HR', 'ADMIN', 'FINANCE']);
  if (has_(ctx, 'FINANCE') && !isStaff_(ctx) && ['recruiter'].indexOf(name) >= 0) throw new Error('Not available for Finance.');
  let rows = applyFilters_(readAll_('Requests').filter(r => r.status !== ST.DRAFT && (canView_(ctx, r) || name === 'ba_fee')), f);
  const open = r => TERMINAL.indexOf(r.status) < 0, group = (key, fn) => {
    const g = {}; rows.forEach(r => { const k = key(r) || '(blank)'; (g[k] = g[k] || []).push(r); });
    return Object.keys(g).sort().map(k => fn(k, g[k]));
  };
  const pos = l => l.reduce((a, r) => a + num_(r.positions), 0), H = (h, d) => ({ title: REPORTS_[name], headers: h, rows: d });
  switch (name) {
    case 'dept': return H(['Department', 'Requisitions', 'Positions', 'Open', 'Filled positions', 'Cancelled/Rejected'],
      group(r => r.department, (k, l) => [k, l.length, pos(l), l.filter(open).length, pos(l.filter(r => r.status === ST.FILLED)), l.filter(r => [ST.CANCELLED, ST.REJECTED].indexOf(r.status) >= 0).length]));
    case 'designation': return H(['Designation', 'Department(s)', 'Requisitions', 'Positions', 'Open', 'Filled'],
      group(r => r.designation, (k, l) => [k, Array.from(new Set(l.map(r => r.department))).join('; '), l.length, pos(l), l.filter(open).length, l.filter(r => r.status === ST.FILLED).length]));
    case 'monthly': return H(['Month', 'Requisitions', 'Positions', 'Company', 'BA deployment', 'BA assistance'],
      group(r => String(r.submitted_at).slice(0, 7), (k, l) => [k, l.length, pos(l), l.filter(r => r.track === 'COMPANY').length, l.filter(r => r.track === 'BA_DEPLOY').length, l.filter(r => r.track === 'BA_ASSIST').length]));
    case 'pending': return H(['Req ID', 'Designation', 'Department', 'Stage', 'Pending with', 'Days pending', 'Requester'],
      rows.filter(r => OPEN_PRE_APPROVAL.indexOf(r.status) >= 0).map(r => [r.req_id, r.designation, r.department, ST_LABEL[r.status],
        r.status === ST.PENDING_DEPT_HEAD ? r.dept_head_email : r.status === ST.PENDING_FINANCE ? 'Finance' : ((findById_('BA_Undertakings', r.und_id) || {}).ba_email || 'BA'),
        daysBetween_(r.status_since), r.requester_email]).sort((a, b) => b[5] - a[5]));
    case 'ageing': { const logs = readAll_('Activity_Log');
      return H(['Req ID', 'Designation', 'Status', 'Days in current status', 'Total age (days)', 'Days per stage'],
        rows.filter(open).map(r => { const d = stageDurations_(r.req_id, logs); return [r.req_id, r.designation, ST_LABEL[r.status], daysBetween_(r.status_since), daysBetween_(r.submitted_at), Object.keys(d).map(k => (ST_LABEL[k] || k) + ': ' + d[k]).join(' | ')]; })
          .sort((a, b) => b[4] - a[4])); }
    case 'filled': return H(['Req ID', 'Designation', 'Department', 'Positions', 'Status', 'Candidate', 'Offer date', 'Joining date', 'Outcome'],
      rows.filter(r => RECRUITMENT_STATUSES.indexOf(r.status) >= 0 || r.status === ST.ON_HOLD).map(r => [r.req_id, r.designation, r.department, r.positions, ST_LABEL[r.status], r.candidate_name, r.offer_date, r.joining_date, r.closure_outcome]));
    case 'recruiter': return H(['Recruiter', 'Assigned', 'Open', 'Offers', 'Filled', 'Closed unfilled', 'Avg days approval→fill'],
      group(r => r.recruiter_email, (k, l) => { const f2 = l.filter(r => r.status === ST.FILLED && r.hr_received_at);
        return [k, l.length, l.filter(open).length, l.filter(r => r.status === ST.OFFER_RELEASED).length, l.filter(r => r.status === ST.FILLED).length, l.filter(r => r.status === ST.CLOSED_UNFILLED).length,
          f2.length ? Math.round(f2.reduce((a, r) => a + daysBetween_(r.hr_received_at, r.closed_at), 0) / f2.length) : '']; }));
    case 'ba_recovery': return H(['Req ID', 'Designation', 'Positions', 'BA firm', 'BA location', 'Deployment start', 'Monthly recovery (₹)', 'Components', 'Claim ref', 'Frequency', 'Undertaking', 'Status'],
      rows.filter(r => r.track === TRACKS.BA_DEPLOY).map(r => { const b = J_(r.ba_details, {}); return [r.req_id, r.designation, r.positions, b.ba_firm, b.ba_location, b.deploy_start, num_(b.monthly_recovery), (b.components || []).join(', '), b.claim_ref, b.claim_frequency, r.und_status, ST_LABEL[r.status]]; }));
    case 'ba_assist': return H(['Req ID', 'Designation', 'Positions', 'BA firm', 'BA location', 'Employer', 'Grade slab', 'Fee (₹)', 'Tax %', 'Rate card', 'Undertaking', 'Status'],
      rows.filter(r => r.track === TRACKS.BA_ASSIST).map(r => { const b = J_(r.ba_details, {}); return [r.req_id, r.designation, r.positions, b.ba_firm, b.ba_location, b.employer, b.grade_slab, num_(r.fee), num_(r.tax_pct), r.rate_id + ' v' + r.rate_version, r.und_status, ST_LABEL[r.status]]; }));
    case 'ba_fee': return H(['BA firm', 'Requests', 'Positions committed (undertaking accepted)', 'Committed fee (₹, excl. tax)', 'Positions filled', 'Earned fee (₹, excl. tax)', 'Tax on earned (₹)'],
      (rows = rows.filter(r => r.track === TRACKS.BA_ASSIST), group(r => J_(r.ba_details, {}).ba_firm, (k, l) => {
        const acc = l.filter(r => /^ACCEPTED/.test(r.und_status) && [ST.CANCELLED, ST.REJECTED].indexOf(r.status) < 0), fil = l.filter(r => r.status === ST.FILLED);
        const earned = fil.reduce((a, r) => a + num_(r.fee) * num_(r.positions), 0);
        return [k, l.length, pos(acc), acc.reduce((a, r) => a + num_(r.fee) * num_(r.positions), 0), pos(fil), earned, Math.round(fil.reduce((a, r) => a + num_(r.fee) * num_(r.positions) * num_(r.tax_pct) / 100, 0))]; })));
    case 'tat': { const st = readAll_('Stage_Log').filter(x => rows.some(r => r.req_id === x.req_id) && x.tat_hours);
      return H(['Stage', 'Owner', 'Target TAT (h)', 'Completed', 'Avg hours', 'Within TAT', 'Breached', 'Compliance %', 'Open now', 'Open & overdue'],
        Object.keys(STAGE_OWNER).filter(k => k !== 'ON_HOLD').map(k => { const l = st.filter(x => x.stage === k), done = l.filter(x => x.exited_at), open = l.filter(x => !x.exited_at);
          const br = done.filter(x => x.exited_at > x.due_at).length;
          return [ST_LABEL[k], STAGE_OWNER[k], l.length ? Array.from(new Set(l.map(x => x.tat_hours))).join('/') : tatHours_(k, '').hours, done.length,
            done.length ? Math.round(done.reduce((a, x) => a + num_(x.hours_taken), 0) / done.length) : '', done.length - br, br, done.length ? Math.round((done.length - br) * 100 / done.length) : '',
            open.length, open.filter(x => x.due_at < now_()).length]; })); }
    case 'tat_open': return H(['Req ID', 'Designation', 'Stage', 'Pending with', 'Entered', 'Due', 'Hours left (−overdue)', 'Escalations', 'Priority'],
      readAll_('Stage_Log').filter(x => !x.exited_at && x.due_at && rows.some(r => r.req_id === x.req_id)).map(x => { const r = rows.find(y => y.req_id === x.req_id);
        return [x.req_id, r.designation, ST_LABEL[x.stage], x.owner + ' ' + x.owner_email, d_(x.entered_at), d_(x.due_at), Math.round((new Date(x.due_at) - new Date()) / 36e5), num_(x.escalations), r.priority]; })
        .sort((a, b) => a[6] - b[6]));
    case 'receivables': return H(['Receivable', 'Req ID', 'BA firm', 'Type', 'Frequency', 'Positions', 'Total (₹)', 'Adjusted (₹)', 'Balance (₹)', 'Status', 'Due from', 'Basis'],
      readAll_('BA_Receivables').filter(x => rows.some(r => r.req_id === x.req_id)).map(x => [x.rec_id, x.req_id, x.ba_firm, x.type, x.frequency, num_(x.positions), num_(x.total), num_(x.adjusted_total),
        num_(x.total) - num_(x.adjusted_total), x.status, x.due_from, x.notes]));
    case 'closure': return H(['Department', 'Closed', 'Filled', 'Closed unfilled', 'Cancelled/Rejected', 'Fill rate %', 'Avg days submit→close'],
      group(r => r.department, (k, l) => { const cl = l.filter(r => TERMINAL.indexOf(r.status) >= 0), fil = cl.filter(r => r.status === ST.FILLED);
        return [k, cl.length, fil.length, cl.filter(r => r.status === ST.CLOSED_UNFILLED).length, cl.filter(r => [ST.CANCELLED, ST.REJECTED].indexOf(r.status) >= 0).length,
          cl.length ? Math.round(fil.length * 100 / cl.length) : '', cl.length ? Math.round(cl.reduce((a, r) => a + daysBetween_(r.submitted_at, r.closed_at || r.status_since), 0) / cl.length) : '']; }));
  }
}

function reportExport_(ctx, name, f) {
  const rep = report_(ctx, name, f);
  const ss = SpreadsheetApp.create(rep.title + ' – ' + Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd HHmm'));
  const sh = ss.getSheets()[0];
  sh.getRange(1, 1, 1, rep.headers.length).setValues([rep.headers]).setFontWeight('bold');
  if (rep.rows.length) sh.getRange(2, 1, rep.rows.length, rep.headers.length).setValues(rep.rows.map(r => r.map(toCell_)));
  sh.setFrozenRows(1);
  const file = DriveApp.getFileById(ss.getId());
  file.moveTo(folder_('04_Reports_Exports'));
  if (staffEligible_(ctx.email, ctx.email.split('@')[1])) file.addViewer(ctx.email);
  audit_(ctx, 'REPORT_EXPORT', 'Report', ss.getId(), '', '', '', rep.title);
  return { url: ss.getUrl(), title: rep.title };
}
