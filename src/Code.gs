/**
 * Code.gs — web app entry, single authenticated API router, setup and scheduled jobs.
 *
 * SECURITY: google.script.run can call ANY top-level function without a trailing underscore.
 * The only such functions are: doGet, include, api, setup, runDailyJobs, runHourlyJobs, runQueue, sendTestEmail, updateFromGitHub. Everything else is private (name_).
 * api() verifies the server session on every call; setup()/runDailyJobs() refuse to run for web users.
 */
function doGet(e) {
  const p = (e && e.parameter) || {};
  let cid = '', ready = false;
  try { ready = !!props_().getProperty('ACTIVE_SS_ID'); cid = ready ? clientId_() : (props_().getProperty('GIS_CLIENT_ID') || ''); } catch (err) { console.error(err); }
  const t = HtmlService.createTemplateFromFile('Index');
  let co = {}; try { co = ready ? companyInfo_() : {}; } catch (err) { co = {}; }
  t.boot = JSON.stringify({ clientId: cid, appName: APP.NAME, ready: ready, page: str_(p.page, 20), id: str_(p.id, 40), t: str_(p.t, 80), gis: /^[\w-]+\.[\w-]+\.[\w-]+$/.test(String(p.gis || '')) ? String(p.gis).slice(0, 4000) : '', company: co }).replace(/</g, '\\u003c');
  return t.evaluate().setTitle(APP.NAME).addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

function include(name) {
  if (['CSS', 'JavaScript', 'JavaScriptHR', 'JavaScriptGov'].indexOf(name) < 0) return '';
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/** Method table. w = writes data (blocked for non-admins in MAINTENANCE mode). */
const API_ = {
  'auth.start': { pub: true, fn: () => authStart_() },
  'ai.jd': { fn: (ctx, a) => aiJd_(ctx, a) },
  'ai.suggest': { fn: (ctx, a) => aiSuggest_(ctx, a) },
  'ai.salary': { fn: (ctx, a) => aiSalary_(ctx, a) },
  'rate.suggest': { fn: (ctx, a) => rateSuggest_(a) },
  'rate.multipliers': { fn: (ctx, a) => multipliersSave_(ctx, a || {}) },
  'admin.routing': { fn: ctx => routingList_(ctx) },
  'admin.routingSave': { fn: (ctx, a) => routingSave_(ctx, a) },
  // ---- HR governance (v3) ----
  'gov.dashboard': { fn: ctx => govDashboard_(ctx) },
  'gov.employees': { fn: ctx => govEmployees_(ctx) },
  'gov.employee': { fn: (ctx, a) => govEmployee_(ctx, a.id) },
  'gov.resolve': { w: true, fn: (ctx, a) => govResolve_(ctx, a.id, a) },
  'gov.mdDirect': { w: true, fn: (ctx, a) => { const id = mdDirectCreate_(ctx, a); if (a.employee && a.employee.comp_amount && a.employee.comp_basis && a.employee.comp_basis !== 'CONFLICT')
    salSave_(ctx, { onb_id: id, input: { basis: a.employee.comp_basis, amount: a.employee.comp_amount, state: a.employee.state, gender: a.employee.gender, effective_from: a.employee.joining_date } }); return govEmployee_(ctx, id); } },
  'gov.build': { w: true, fn: (ctx, a) => govBuild_(ctx, a.id, a.audience) },
  'gov.preflight': { fn: (ctx, a) => govPreflight_(ctx, a.id) },
  'gov.send': { w: true, fn: (ctx, a) => govSend_(ctx, a.id, a) },
  'gov.mailPreview': { fn: (ctx, a) => govMailPreview_(ctx, a.id) },
  'gov.finalise': { w: true, fn: (ctx, a) => govFinalise_(ctx, a.id, a) },
  'gov.libraryAudit': { w: true, fn: (ctx, a) => govLibraryAudit_(ctx, !!a.approve, a.note) },
  'gov.accept': { w: true, fn: (ctx, a) => govAccept_(ctx, a.doc_id, a) },
  'gov.download': { fn: (ctx, a) => govDownload_(ctx, a) },
  'gov.policies': { fn: ctx => policyList_(ctx) },
  'gov.policySave': { w: true, fn: (ctx, a) => policySave_(ctx, a) },
  'charter.list': { fn: ctx => charterList_(ctx) },
  'charter.get': { fn: (ctx, a) => charterGet_(ctx, a.id) },
  'charter.save': { w: true, fn: (ctx, a) => charterSave_(ctx, a.id, a) },
  'charter.approve': { w: true, fn: (ctx, a) => charterApprove_(ctx, a.id, a) },
  'charter.ai': { w: true, fn: (ctx, a) => charterAi_(ctx, a.id, a.section) },
  'charter.pdf': { fn: (ctx, a) => charterPdf_(ctx, a.id) },
  'design.get': { fn: (ctx, a) => designGet_(ctx, a.id) },
  'design.save': { w: true, fn: (ctx, a) => designSave_(ctx, a.id, a.design, a.note) },
  'design.draft': { w: true, fn: (ctx, a) => designDraft_(ctx, a.id, !!a.ai) },
  'banner.draft': { fn: (ctx, a) => bannerDraft_(ctx, a.id) },
  'gov.ocr': { fn: (ctx, a) => ocrParticulars_(ctx, a) },
  'banner.recipients': { fn: (ctx, a) => bannerRecipientsApi_(ctx, a.id) },
  'banner.send': { w: true, fn: (ctx, a) => bannerSend_(ctx, a.id, a) },
  'banner.preview': { fn: (ctx, a) => bannerPreview_(ctx, a.id, a) },
  'banner.save': { w: true, fn: (ctx, a) => bannerSave_(ctx, a.id, a.png) },
  'staff.list': { fn: ctx => staffList_(ctx) },
  'staff.get': { fn: (ctx, a) => staffGet_(ctx, a.id) },
  'staff.save': { w: true, fn: (ctx, a) => staffSave_(ctx, a.id, a) },
  'staff.import': { w: true, fn: (ctx, a) => staffImport_(ctx, a.file) },
  'staff.case': { w: true, fn: (ctx, a) => caseOpen_(ctx, a) },
  'staff.tick': { w: true, fn: (ctx, a) => caseTick_(ctx, a.case_id, a.key, !!a.done, a.note) },
  'staff.close': { w: true, fn: (ctx, a) => caseClose_(ctx, a.case_id, a.note) },
  'staff.doc': { w: true, fn: (ctx, a) => caseDoc_(ctx, a) },
  'staff.send': { w: true, fn: (ctx, a) => caseSend_(ctx, a) },
  'staff.file': { fn: (ctx, a) => staffFile_(ctx, a) },
  'cand.list': { fn: (ctx, a) => candList_(ctx, a.req_id) },
  'cand.add': { w: true, fn: (ctx, a) => candAdd_(ctx, a) },
  'cand.update': { w: true, fn: (ctx, a) => candUpdate_(ctx, a) },
  'cand.resume': { fn: (ctx, a) => candResume_(ctx, a.cand_id) },
  'cand.share': { w: true, fn: (ctx, a) => candShare_(ctx, a) },
  'cand.mine': { fn: (ctx, a) => candMine_(ctx, a.req_id) },
  'sign.list': { fn: ctx => sigListApi_(ctx) },
  'sign.add': { w: true, fn: (ctx, a) => sigAdd_(ctx, a) },
  'sign.remove': { w: true, fn: (ctx, a) => sigRemove_(ctx, a.id) },
  'hiring.list': { fn: ctx => hiringList_(ctx) },
  'journey.get': { fn: (ctx, a) => journeyGet_(ctx, a) },
  'gov.kitPreview': { fn: (ctx, a) => govKitPreview_(ctx, a.id, a.doc) },
  'asg.save': { w: true, fn: (ctx, a) => asgSave_(ctx, a) },
  'asg.approve': { w: true, fn: (ctx, a) => asgApprove_(ctx, a.id, a) },
  'asg.analyse': { fn: (ctx, a) => asgAnalyse_(ctx, a.id) },
  'biz.save': { w: true, fn: (ctx, a) => bizMetricsSave_(ctx, a.rows) },
  'sal.preview': { fn: (ctx, a) => salPreview_(ctx, a.input) },
  'sal.save': { w: true, fn: (ctx, a) => salSave_(ctx, a) },
  'sal.approve': { w: true, fn: (ctx, a) => salApprove_(ctx, a.id, a.note) },
  'sal.list': { fn: (ctx, a) => salList_(ctx, a.id) },
  'stat.list': { fn: ctx => statList_(ctx) },
  'stat.save': { w: true, fn: (ctx, a) => statSave_(ctx, a) },
  'stat.verify': { w: true, fn: (ctx, a) => statVerify_(ctx, a.id, a.note) },
  'req.nudge': { w: true, fn: (ctx, a) => nudge_(ctx, a.id, a.kind, a.note) },
  'admin.remindAll': { w: true, fn: (ctx, a) => remindAll_(ctx, !!(a && a.dryRun)) },
  'admin.mailIn': { fn: (ctx, a) => mailInStatus_(ctx, !!(a && a.run)) },
  'admin.routingAssign': { w: true, fn: (ctx, a) => routingAssign_(ctx, a) },
  'admin.invite': { fn: (ctx, a) => inviteApi_(ctx, a) },
  'auth.signIn': { pub: true, fn: a => authSignIn_(a.idToken) },
  'me.get': { fn: ctx => ({ me: meView_(ctx), lookups: lookupsPublic_(ctx), queue: myQueue_(ctx), warnings: has_(ctx, 'ADMIN') ? setupWarnings_() : [],
    tracks: TRACK_LABEL, statuses: ST_LABEL, reports: isStaff_(ctx) || has_(ctx, 'FINANCE') ? REPORTS_ : {}, emailEvents: Object.keys(EMAIL_EVENTS) }) },
  'me.saveProfile': { w: true, fn: (ctx, a) => saveProfile_(ctx, a.profile || {}) },
  'req.listMine': { fn: ctx => listMine_(ctx) },
  'req.list': { fn: (ctx, a) => listScoped_(ctx, a.filters) },
  'req.queue': { fn: ctx => myQueue_(ctx) },
  'req.get': { fn: (ctx, a) => fullView_(ctx, getReq_(ctx, a.id)) },
  'req.saveDraft': { w: true, fn: (ctx, a) => saveDraft_(ctx, a.data || {}) },
  'req.submit': { w: true, fn: (ctx, a) => submit_(ctx, a.id) },
  'req.cancel': { w: true, fn: (ctx, a) => cancel_(ctx, a.id, a.reason) },
  'req.duplicate': { w: true, fn: (ctx, a) => copyAsDraft_(ctx, a.id, false) },
  'req.reinitiate': { w: true, fn: (ctx, a) => copyAsDraft_(ctx, a.id, true) },
  'req.suggest': { fn: (ctx, a) => suggest_(ctx, a.designation, a.department) },
  'req.calc': { fn: (ctx, a) => calcCost_(a) },
  'req.upload': { w: true, fn: (ctx, a) => uploadAttachment_(ctx, a.id, a.file, a.label) },
  'req.download': { fn: (ctx, a) => downloadFile_(ctx, a.id, a.fileId) },
  'req.pdf': { fn: (ctx, a) => downloadPdf_(ctx, a.id) },
  'appr.dept': { w: true, fn: (ctx, a) => deptDecide_(ctx, a.id, a.decision, a.comments) },
  'appr.fin': { w: true, fn: (ctx, a) => finDecide_(ctx, a.id, a.decision, a.data) },
  'appr.onBehalf': { w: true, fn: (ctx, a) => onBehalf_(ctx, a) },
  'hr.positions': { w: true, fn: (ctx, a) => hrPositions_(ctx, a) },
  'appr.hrReturn': { w: true, fn: (ctx, a) => hrReturn_(ctx, a.id, a.comments) },
  'hr.update': { w: true, fn: (ctx, a) => hrUpdate_(ctx, a.id, a.patch || {}) },
  'conv.post': { w: true, fn: (ctx, a) => convPost_(ctx, a.id, a.text, !!a.internal) },
  'recv.list': { fn: (ctx, a) => recvList_(ctx, a.filters) },
  'recv.update': { w: true, fn: (ctx, a) => recvUpdate_(ctx, a.id, a.p || {}) },
  'und.view': { fn: (ctx, a) => undView_(ctx, a.t) },
  'und.accept': { w: true, fn: (ctx, a) => undAccept_(ctx, a.t, a.name) },
  'und.decline': { w: true, fn: (ctx, a) => undDecline_(ctx, a.t, a.reason) },
  'und.resend': { w: true, fn: (ctx, a) => undResend_(ctx, a.id, a.email) },
  'und.uploadSigned': { w: true, fn: (ctx, a) => undUploadSigned_(ctx, a.id, a.file, a.name) },
  'jd.list': { fn: (ctx, a) => jdList_(ctx, a.filters) },
  'jd.get': { fn: (ctx, a) => jdGet_(ctx, a.id, a.version) },
  'jd.save': { w: true, fn: (ctx, a) => jdSave_(ctx, a.jd || {}) },
  'jd.clone': { w: true, fn: (ctx, a) => jdClone_(ctx, a.id) },
  'jd.status': { w: true, fn: (ctx, a) => jdSetStatus_(ctx, a.id, a.status) },
  'jd.upload': { w: true, fn: (ctx, a) => jdUpload_(ctx, a.jd || {}, a.file) },
  'jd.file': { fn: (ctx, a) => jdFile_(ctx, a.id, a.version) },
  'jd.poster': { fn: (ctx, a) => jdPoster_(ctx, a) },
  'rate.list': { fn: (ctx, a) => { requireRole_(ctx, ['ADMIN', 'HR', 'FINANCE']); return rateList_(ctx, !!a.history); } },
  'rate.lookup': { fn: (ctx, a) => { const r = rateFor_(a.grade_slab, a.ba_code); return r ? { rate_id: r.rate_id, version: r.version, fee: num_(r.fee), tax_name: r.tax_name, tax_pct: num_(r.tax_pct), expenses: r.expenses, payment_terms: r.payment_terms } : null; } },
  'rate.save': { fn: (ctx, a) => rateSave_(ctx, a.rate || {}) },
  'rate.toggle': { fn: (ctx, a) => rateToggle_(ctx, a.id, a.version, a.active) },
  'email.log': { fn: (ctx, a) => emailLog_(ctx, a.filters) },
  'email.retry': { fn: (ctx, a) => emailRetry_(ctx, a.id) },
  'email.test': { fn: (ctx, a) => emailTest_(ctx, a.to) },
  'email.templates': { fn: ctx => templatesGet_(ctx) },
  'email.templateSave': { fn: (ctx, a) => templateSave_(ctx, a.event, a.t || {}) },
  'admin.settings': { fn: ctx => settingsGet_(ctx) },
  'crux.status': { fn: ctx => cruxStatus_(ctx) },
  'crux.connect': { w: true, fn: (ctx, a) => cruxConnect_(ctx, a) },
  'crux.test': { w: true, fn: ctx => cruxTest_(ctx) },
  'crux.role': { fn: (ctx, a) => cruxRoleGet_(ctx, a) },
  'crux.roleSet': { w: true, fn: (ctx, a) => cruxRoleSet_(ctx, a) },
  'crux.packStatus': { w: true, fn: (ctx, a) => cruxPackStatus_(ctx, a) },
  'crux.levelSet': { w: true, fn: (ctx, a) => cruxLevelSet_(ctx, a) },
  'crux.book': { fn: (ctx, a) => cruxBook_(ctx, a) },
  'admin.settingSave': { fn: (ctx, a) => settingSave_(ctx, a.key, a.value) },
  'admin.users': { fn: ctx => usersList_(ctx) },
  'admin.userUpdate': { fn: (ctx, a) => userUpdate_(ctx, a.key, a.patch || {}) },
  'admin.usersDedupe': { w: true, fn: ctx => { requireRole_(ctx, ['ADMIN']); return { merged: usersDedupe_(ctx), users: usersList_(ctx) }; } },
  'admin.userDelete': { w: true, fn: (ctx, a) => userDelete_(ctx, a.key, a.reason) },
  'admin.userAdd': { fn: (ctx, a) => userAdd_(ctx, a.email, a.roles, a.name) },
  'admin.lookups': { fn: ctx => lookupsAdmin_(ctx) },
  'admin.lookupSave': { fn: (ctx, a) => lookupSave_(ctx, a.row || {}, a.original) },
  'admin.audit': { fn: (ctx, a) => auditList_(ctx, a.filters) },
  'admin.undTemplates': { fn: ctx => undTemplatesGet_(ctx) },
  'admin.undTemplateSave': { fn: (ctx, a) => undTemplateSave_(ctx, a.type, a.text) },
  'storage.info': { fn: ctx => storageInfo_(ctx) },
  'storage.check': { fn: (ctx, a) => migCheck_(ctx, a.folderId) },
  'storage.dryRun': { fn: (ctx, a) => migDryRun_(ctx, a.folderId) },
  'storage.start': { fn: ctx => migStart_(ctx) },
  'storage.step': { fn: ctx => migStep_(ctx) },
  'storage.verify': { fn: ctx => migVerify_(ctx) },
  'storage.switch': { fn: (ctx, a) => migSwitch_(ctx, a.confirm) },
  'storage.rollback': { fn: (ctx, a) => migRollback_(ctx, a.confirm) },
  'storage.cancel': { fn: ctx => migCancel_(ctx) },
  'storage.attach': { fn: (ctx, a) => migAttach_(ctx, a.rootId, a.ssId) },
  'storage.grant': { fn: (ctx, a) => grantAccess_(ctx, a.email) },
  'storage.transfer': { fn: (ctx, a) => transferOwnership_(ctx, a.email) },
  'storage.backup': { fn: ctx => ({ id: backupNow_(ctx, 'MANUAL'), backups: backupList_() }) },
  'storage.dailyJobs': { fn: ctx => { requireRole_(ctx, ['ADMIN']); return Object.assign(dailyJobs_(), hourlyJobs_()); } },
  'report.dashboard': { fn: (ctx, a) => dashboard_(ctx, a.filters) },
  'report.get': { fn: (ctx, a) => report_(ctx, a.name, a.filters) },
  'report.export': { fn: (ctx, a) => reportExport_(ctx, a.name, a.filters) },
  // ---- v2.0 HR Document Centre ----
  'doc.types': { fn: ctx => { requireDocHr_(ctx); return { types: DOC_TYPES.map(t => ({ key: t[0], library: t[1], label: t[2], ai: t[4] })), fields: DOC_FIELDS, statuses: DOC_ST_LABEL, approvers: docApprovers_(), letterhead: letterhead_().missing }; } },
  'doc.list': { fn: (ctx, a) => docList_(ctx, a.filters) },
  'doc.get': { fn: (ctx, a) => docGet_(ctx, a.id) },
  'doc.preview': { fn: (ctx, a) => docPreview_(ctx, a.id) },
  'doc.download': { fn: (ctx, a) => docDownload_(ctx, a.id, a.kind) },
  'doc.party': { fn: ctx => docListParty_(ctx) },
  'doc.stats': { fn: ctx => docStats_(ctx) },
  'doc.create': { w: true, fn: (ctx, a) => docCreate_(ctx, a) },
  'doc.pack': { w: true, fn: (ctx, a) => docPack_(ctx, a) },
  'doc.save': { w: true, fn: (ctx, a) => docSave_(ctx, a.id, a.p || {}) },
  'doc.ai': { w: true, fn: (ctx, a) => docAi_(ctx, a.id, a.section) },
  'doc.improve': { w: true, fn: (ctx, a) => docAiImprove_(ctx, a.id, a.key) },
  'doc.submit': { w: true, fn: (ctx, a) => docSubmit_(ctx, a.id, a.reviewer) },
  'doc.decide': { w: true, fn: (ctx, a) => docDecide_(ctx, a.id, a.decision, a.comments) },
  'doc.issue': { w: true, fn: (ctx, a) => docIssue_(ctx, a.id) },
  'doc.sign': { w: true, fn: (ctx, a) => docSign_(ctx, a.id, a.s || {}) },
  'doc.receive': { w: true, fn: (ctx, a) => docReceive_(ctx, a.id, a) },
  'doc.hrms': { w: true, fn: (ctx, a) => docHrms_(ctx, a.id, a) },
  'doc.verify': { w: true, fn: (ctx, a) => docVerify_(ctx, a.id, a) },
  'doc.void': { w: true, fn: (ctx, a) => docVoid_(ctx, a.id, a.reason) },
  'doc.revise': { w: true, fn: (ctx, a) => docRevise_(ctx, a.id, a.reason) },
  'tpl.list': { fn: (ctx, a) => tplList_(ctx, a.library) },
  'tpl.history': { fn: (ctx, a) => tplHistory_(ctx, a.doc_type) },
  'tpl.save': { w: true, fn: (ctx, a) => tplSave_(ctx, a.t || {}) },
  'tpl.approve': { w: true, fn: (ctx, a) => tplApprove_(ctx, a.id) },
  'clause.list': { fn: ctx => clauseList_(ctx) },
  'clause.save': { w: true, fn: (ctx, a) => clauseSave_(ctx, a.c || {}) },
  'clause.approve': { w: true, fn: (ctx, a) => clauseApprove_(ctx, a.key) },
  // ---- v2.0 onboarding ----
  'onb.list': { fn: (ctx, a) => onbList_(ctx, a.filters) },
  'onb.get': { fn: (ctx, a) => onbGet_(ctx, a.id) },
  'onb.stats': { fn: ctx => onbStats_(ctx) },
  'onb.download': { fn: (ctx, a) => onbDownload_(ctx, a.id, a.fileId) },
  'onb.create': { w: true, fn: (ctx, a) => onbCreate_(ctx, a) },
  'onb.payroll': { w: true, fn: (ctx, a) => onbSetPayroll_(ctx, a.id, a) },
  'onb.cancel': { w: true, fn: (ctx, a) => onbCancel_(ctx, a.id, a.reason) },
  'onb.tick': { w: true, fn: (ctx, a) => onbTick_(ctx, a.id, a.key, a) },
  'onb.untick': { w: true, fn: (ctx, a) => onbUntick_(ctx, a.id, a.key, a.reason) },
  'onb.upload': { w: true, fn: (ctx, a) => onbUpload_(ctx, a.id, a.key, a.file) },
  'onb.ack': { w: true, fn: (ctx, a) => onbAck_(ctx, a.id, a.key, a.name) },
  'onb.exception': { w: true, fn: (ctx, a) => onbException_(ctx, a.id, a.key, a.reason) },
  'onb.exceptionDecide': { w: true, fn: (ctx, a) => onbExceptionDecide_(ctx, a.id, a.key, !!a.approve, a.comment) },
  // ---- v2.0 BA charge control & Accounts ----
  'charge.view': { fn: ctx => ccView_(ctx) },
  'charge.save': { w: true, fn: (ctx, a) => ccSave_(ctx, a) },
  'charge.cancel': { w: true, fn: (ctx, a) => ccCancel_(ctx, a.id, a.reason) },
  'charge.mis': { fn: (ctx, a) => chargeMis_(ctx, a.filters) },
  'charge.xlsx': { fn: (ctx, a) => chargeExportXlsx_(ctx, a.filters) },
  'inv.list': { fn: (ctx, a) => invList_(ctx, a.filters) },
  'inv.pdf': { fn: (ctx, a) => invPdf_(ctx, a.id) },
  'inv.create': { w: true, fn: (ctx, a) => invCreate_(ctx, a) },
  'inv.verify': { w: true, fn: (ctx, a) => invVerify_(ctx, a.id, a.note) },
  'inv.issue': { w: true, fn: (ctx, a) => invIssue_(ctx, a.id, a) },
  'inv.void': { w: true, fn: (ctx, a) => invVoid_(ctx, a.id, a.reason) },
  'inv.remark': { w: true, fn: (ctx, a) => invRemark_(ctx, a.id, a.text) }
};

/** The single browser entry point. Returns a JSON string {ok, data} | {ok:false, error, auth}. */
function api(token, method, args) {
  DB_.actor = null;
  try {
    const def = API_[method];
    if (!def) throw new Error('Unknown action.');
    let data;
    if (def.pub) data = def.fn(args || {});
    else if (method === 'auth.signOut') data = authSignOut_(token);
    else {
      const ctx = requireSession_(token);
      DB_.actor = ctx;
      try { if ((allProps_()['DATA_FIXES_DONE'] || '') !== DATA_FIXES_.map(f => f.id).join(',')) runDataFixes_({ email: 'system', sub: '', user: { name: 'System' }, trigger: ctx }); } catch (e) { console.error('data fix: ' + e); }
      if (def.w && settingBool_('MAINTENANCE') && !has_(ctx, 'ADMIN')) throw new Error('The system is in maintenance mode (storage migration). Please try again later.');
      data = def.fn(ctx, args || {});
    }
    return JSON.stringify({ ok: true, data: data === undefined ? null : data });
  } catch (e) {
    const msg = String(e && e.message || e);
    if (!/^AUTH:/.test(msg)) console.error(method, msg, e && e.stack);
    return JSON.stringify({ ok: false, error: msg.replace(/^AUTH:\s*/, ''), auth: /^AUTH:/.test(msg) });
  } finally { finish_(); }
}
API_['auth.signOut'] = {};

/** Owner-only guard for editor-run functions (web users executing as owner have a different/blank active user). */
function assertOwner_() {
  const a = String(Session.getActiveUser().getEmail() || '').toLowerCase(), eff = String(Session.getEffectiveUser().getEmail() || '').toLowerCase();
  if (!a || a !== eff) throw new Error('setup() must be run by the script owner from the Apps Script editor.');
}

/**
 * Run once from the editor (and again after code updates – it is idempotent).
 * Creates Drive folders, the master spreadsheet, tabs/headers, default settings, seeds, admin bootstrap and triggers.
 */
function setup() {
  assertOwner_();
  const p = props_(), log = [];
  const root = ensureFolders_();
  log.push('Root folder: ' + root.getUrl());
  let ss = null;
  try { ss = p.getProperty('ACTIVE_SS_ID') ? SpreadsheetApp.openById(p.getProperty('ACTIVE_SS_ID')) : null; } catch (e) { ss = null; }
  if (!ss) {
    ss = SpreadsheetApp.create(APP.SS_NAME);
    DriveApp.getFileById(ss.getId()).moveTo(folder_('00_Master_Data'));
    p.setProperty('ACTIVE_SS_ID', ss.getId());
    log.push('Created master spreadsheet: ' + ss.getUrl());
  } else log.push('Using master spreadsheet: ' + ss.getUrl());
  DB_.ss = ss; DB_.cache = {};
  Object.keys(SCHEMA).forEach(name => {
    let sh = ss.getSheetByName(name) || ss.insertSheet(name);
    const want = SCHEMA[name], lastCol = sh.getLastColumn();
    const have = lastCol ? sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
    const add = want.filter(h => have.indexOf(h) < 0);
    if (add.length) sh.getRange(1, have.filter(String).length + 1, 1, add.length).setValues([add]);
    const n = sh.getLastColumn();
    if (sh.getMaxColumns() > n) sh.deleteColumns(n + 1, sh.getMaxColumns() - n);
    sh.getRange(1, 1, sh.getMaxRows(), n).setNumberFormat('@');
    sh.getRange(1, 1, 1, n).setFontWeight('bold').setBackground('#0b2a5b').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  });
  const def = ss.getSheetByName('Sheet1'); if (def && def.getLastRow() === 0) ss.deleteSheet(def);
  withLock_(() => {
    const have = readAll_('Settings').map(s => s.key);
    DEFAULT_SETTINGS.forEach(s => { if (have.indexOf(s[0]) < 0) append_('Settings', { key: s[0], value: s[1], description: s[2], updated_by: 'setup', updated_at: now_() }); });
    if (have.indexOf('MAINTENANCE') < 0) append_('Settings', { key: 'MAINTENANCE', value: 'FALSE', description: 'Maintenance / legacy mode (blocks requester writes)', updated_by: 'setup', updated_at: now_() });
    upgradeSeeds_();
    seedDocLibrary_();
    const la = docLibraryAudit_(); if (la) log.push('HR document library audit ' + DOC_LIB_AUDIT_ID + ': approved ' + la.templates + ' templates and ' + la.clauses + ' clauses.');
    const bm = baModelMigrate_(); if (bm) log.push('BA payroll model ' + BA_MODEL_ID + ': ' + bm.checklist + ' checklist rows updated; undertaking wording ' + bm.undertaking + '.');
    try { runDataFixes_().forEach(x => log.push('Data correction ' + x)); } catch (e) { log.push('Data correction not completed (will retry on the next sign-in): ' + (e.message || e)); console.error('data fix in setup', e); }
    const dd = usersDedupe_(); if (dd.length) log.push('Duplicate users merged: ' + dd.map(x => x.email + ' (' + x.removed + ' extra)').join(', ') + '.');
    emails_(setting_('ADMIN_EMAILS')).forEach(e => {
      if (!readAll_('Users').some(u => String(u.email).toLowerCase() === e))
        append_('Users', { user_id: '', email: e, name: e, roles: 'REQUESTER,ADMIN', status: 'ACTIVE', profile_complete: 'FALSE', created_at: now_(), notes: 'Bootstrap admin (setup)' });
    });
  });
  installTriggers_();
  log.push('Triggers installed: every minute (send emails, build PDFs), hourly (TAT reminders in shift hours), daily 07:00 IST (backup, archive).');
  if (!clientId_()) log.push('ACTION: add Script Property GIS_CLIENT_ID (OAuth web client ID) – see SETUP_GUIDE.');
  setupWarnings_().forEach(w => log.push('WARNING: ' + w));
  audit_(null, 'SETUP', 'System', '', '', '', '', log.join(' | '));
  Object.keys(SCHEMA).forEach(n => DB_.dirty[n] = 1); // publish fresh versions so every cache refreshes
  finish_();
  console.log(log.join('\n'));
  return log;
}

/** Time-driven trigger handler. Refuses to run when called from the browser. */
function runDailyJobs(e) {
  const fromTrigger = e && e.triggerUid && ScriptApp.getProjectTriggers().some(t => t.getUniqueId() === String(e.triggerUid));
  if (!fromTrigger) assertOwner_();
  try { return dailyJobs_(); } finally { finish_(); }
}

/** Hourly trigger: TAT due-soon reminders, breach alerts and escalations. */
function runHourlyJobs(e) {
  const fromTrigger = e && e.triggerUid && ScriptApp.getProjectTriggers().some(t => t.getUniqueId() === String(e.triggerUid));
  if (!fromTrigger) assertOwner_();
  try { return hourlyJobs_(); } finally { finish_(); }
}

/** Editor only: send one test email to HR right now (through the hr@ relay when set) and log the outcome. */
function sendTestEmail() {
  assertOwner_();
  try {
    const to = setting_('HR_EMAIL') || Session.getEffectiveUser().getEmail();
    notify_('TEST', { status: 'TEST' }, { to: to });
    processMailQueue_();
    const last = tailRows_('Email_Log', 3).pop() || {};
    const msg = 'Test email to ' + to + ': ' + last.status + (last.error ? ' – ' + last.error : '') + (last.message_id === 'relay' || /^[0-9a-f-]{36}$/.test(String(last.message_id)) ? ' (sent FROM hr@ via relay)' : ' (sent directly from ' + Session.getEffectiveUser().getEmail() + ')');
    console.log(msg); return msg;
  } finally { finish_(); }
}

/** Every-minute trigger: sends queued emails and builds PDFs. Exits immediately when there is nothing to do. */
function runQueue(e) {
  const fromTrigger = e && e.triggerUid && ScriptApp.getProjectTriggers().some(t => t.getUniqueId() === String(e.triggerUid));
  if (!fromTrigger) assertOwner_();
  let mail = null;
  try { mail = mailInTick_(); } catch (e) { console.error('mail-in tick', e); } finally { finish_(); }
  if (!props_().getProperty('JOBS')) return { jobs: 0, mail: mail };
  try { return queueJobs_(); } finally { finish_(); }
}

/**
 * Editor-only: pull the latest code from the public GitHub repo into this project (Apps Script API).
 * Needs: Apps Script API enabled at script.google.com/home/usersettings. Run setup() afterwards.
 */
function updateFromGitHub() {
  assertOwner_();
  const repo = props_().getProperty('GITHUB_REPO') || (props_().getProperty('ACTIVE_SS_ID') ? setting_('GITHUB_REPO') : '');
  if (!repo) throw new Error('Set Script Property GITHUB_REPO = owner/repo');
  // the newest commit, read by its id: the raw "main" address can serve a copy a few minutes old
  let ref = 'main'; const tried = [];
  const grab = (url, opt) => { try { const r = UrlFetchApp.fetch(url, Object.assign({ muteHttpExceptions: true, followRedirects: true }, opt || {}));
    tried.push(url.split('/')[2] + ' ' + r.getResponseCode()); return r.getResponseCode() === 200 ? r.getContentText() : ''; } catch (e) { tried.push(url.split('/')[2] + ' ' + String(e.message).slice(0, 60)); return ''; } };
  let m = /([0-9a-f]{40}) refs\/heads\/main/.exec(grab('https://github.com/' + repo + '.git/info/refs?service=git-upload-pack'));   // git's own ref list
  if (m) ref = m[1];
  if (ref === 'main') { m = /Commit\/([0-9a-f]{40})/.exec(grab('https://github.com/' + repo + '/commits/main.atom')); if (m) ref = m[1]; }   // the commits feed
  if (ref === 'main') { const c = J_(grab('https://api.github.com/repos/' + repo + '/commits/main', { headers: { Accept: 'application/vnd.github+json' } }), {}); if (/^[0-9a-f]{40}$/.test(c.sha || '')) ref = c.sha; }   // the API (often rate-limited here)
  const note = ref === 'main' ? ' (newest commit not found [' + tried.join('; ') + '] – used "main" with a cache-buster: check the log line of the change you expect)' : ' at ' + ref.slice(0, 7);
  const base = 'https://raw.githubusercontent.com/' + repo + '/' + ref + '/src/', q = ref === 'main' ? '?cb=' + Date.now() : '';
  const list = JSON.parse(UrlFetchApp.fetch(base + 'manifest.json' + q).getContentText());
  const got = UrlFetchApp.fetchAll(list.map(f => ({ url: base + f.file + q, muteHttpExceptions: true })));
  const files = list.map((f, i) => { if (got[i].getResponseCode() !== 200) throw new Error('Could not read ' + f.file + ' (HTTP ' + got[i].getResponseCode() + ') – nothing was changed.'); return { name: f.name, type: f.type, source: got[i].getContentText() }; });
  const res = UrlFetchApp.fetch('https://script.googleapis.com/v1/projects/' + ScriptApp.getScriptId() + '/content', {
    method: 'put', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, payload: JSON.stringify({ files: files }) });
  if (res.getResponseCode() !== 200) throw new Error('Update failed: ' + res.getContentText().slice(0, 500));
  console.log('Updated ' + files.length + ' files from ' + repo + note + '. Reload the editor, run setup(), then redeploy a new version.');
  return files.length;
}

/** Adds new default master data to an existing database without touching what Admin has edited. */
function upgradeSeeds_() {
  // settings that were blank in earlier versions
  if (String(setting_('BA_FEE_PCT')) === '8.33') putSetting_(null, 'BA_FEE_PCT', '9'); // default fee is 9% of gross annual salary
  if (!/\/macros\/s\/[^/]+\/exec$/.test(String(setting_('APP_URL')))) putSetting_(null, 'APP_URL', DEFAULT_APP_URL, 'Public app link used in emails');
  [['FINANCE_EMAILS', 'sneha.radhe@cruxindia.co.in'], ['COMPANY_ADDRESS', '#301, Surya Sadan, Ram Maruti Road, Naupada, Thane (W), Maharashtra 400602'], ['COMPANY_PHONE', '+91 77100 77167']]
    .forEach(x => { if (!setting_(x[0])) putSetting_(null, x[0], x[1]); });
  // TAT hours become WORKING hours (10 AM – 7 PM, Mon–Sat): convert an existing matrix once
  if (!setting_('TAT_CONVERTED')) {
    readAll_('Lookup_Master').filter(r => r.category === 'TAT').forEach(r => { const h = num_(r.label); if (h) writeRow_('Lookup_Master', r, { label: String(Math.max(2, Math.round(h / 24 * 9))) }); });
    putSetting_(null, 'TAT_CONVERTED', 'TRUE', 'TAT matrix is in working hours');
  }
  const shift = readAll_('Lookup_Master').find(r => r.category === 'SHIFT' && /^General \(9:30/.test(r.value));
  if (shift) writeRow_('Lookup_Master', shift, { value: 'General (10 AM – 7 PM)', label: 'General (10 AM – 7 PM)' });
  seedRates_();
  const rows = readAll_('Lookup_Master'), have = {};
  rows.forEach(r => have[r.category + '|' + r.value + '|' + (r.parent || '')] = 1);
  const oldHo = rows.find(r => r.category === 'LOCATION' && r.value === 'Pune – HO');
  if (oldHo && !have['LOCATION|Mumbai – HO|']) { writeRow_('Lookup_Master', oldHo, { value: 'Mumbai – HO', label: 'Mumbai – HO' }); have['LOCATION|Mumbai – HO|'] = 1; audit_(null, 'LOOKUP_CHANGE', 'Lookup_Master', 'LOCATION', '', 'value', 'Pune – HO', 'Mumbai – HO', 'Head office is Mumbai'); }
  const hasCat = c => rows.some(x => x.category === c);
  const add = LOOKUP_SEED.filter(r => !have[r[0] + '|' + r[1] + '|' + (r[3] || '')] && !(['ESCALATION', 'TAT', 'TAT_FILL'].indexOf(r[0]) >= 0 && hasCat(r[0])));
  if (add.length) appendMany_('Lookup_Master', add.map(r => ({ category: r[0], value: r[1], label: r[2], parent: r[3], extra: r[4], sort: r[5], active: r[6] })));
  const jds = readAll_('JD_Library').map(j => String(j.designation).toLowerCase());
  const newJds = JD_SEED.map((j, i) => ({ j: j, i: i })).filter(x => jds.indexOf(x.j[2].toLowerCase()) < 0);
  if (newJds.length) appendMany_('JD_Library', newJds.map(x => { const j = x.j; return { jd_id: 'JD-ST' + ('0' + (x.i + 1)).slice(-2), version: 1, is_current: 'TRUE',
    status: 'DRAFT', title: j[2] + ' (generic starter)', department: j[0], job_family: j[1], designation: j[2], seniority: j[3], exp_min: j[4], exp_max: j[5],
    role_summary: j[6], responsibilities: j[7], qualifications: j[8], min_experience: j[4] + ' years', pref_experience: j[5] + ' years', essential_skills: j[9],
    source: 'STARTER', created_by: 'setup', created_at: now_(), notes: 'Generic starter template – NOT a company-approved JD. Review and approve before use.' }; }));
  return { lookups: add.length, jds: newJds.length };
}
