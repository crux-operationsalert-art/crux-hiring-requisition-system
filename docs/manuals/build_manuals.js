/* Crux HR Requisition Tool v2.0 – complete process manual, process maps, RACI and role guides (DOCX). */
const fs = require('fs'), path = require('path');
const { Document, Packer, Paragraph, TextRun, HeadingLevel, ImageRun, Table, TableRow, TableCell, WidthType, ShadingType, AlignmentType, Footer, Header, PageNumber,
  LevelFormat, BorderStyle, PageBreak, TableOfContents } = require('docx');
const NAVY = '05247A', LINE = 'C9D3E3', W = 9638;
const APP = 'https://script.google.com/macros/s/AKfycbyUWfEpgWa_7cWDK0qWhN292kRG5-rhGKEctsKcROz4XQgHGRBKiOsaHn-a9XoOC8rodA/exec';
const logo = fs.readFileSync('/home/claude/crux-hiring/docs/assets/crux-logo.png');
const run = x => typeof x === 'string' ? new TextRun(x) : x;
const P = (t, o = {}) => new Paragraph({ spacing: { after: 120 }, ...o, children: (Array.isArray(t) ? t : [t]).map(run) });
const B = t => new TextRun({ text: t, bold: true });
const TOCL = [];
const H1 = t => (TOCL.push(t), new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, children: [new TextRun(t)] }));
const H1n = t => (TOCL.push(t), new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] }));
const H2 = t => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] });
const H3 = t => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] });
const bl = t => new Paragraph({ numbering: { reference: 'b', level: 0 }, spacing: { after: 60 }, children: (Array.isArray(t) ? t : [t]).map(run) });
let sN = 0;
const steps = list => { const r = 's' + (sN++); return list.map(t => new Paragraph({ numbering: { reference: r, level: 0 }, spacing: { after: 70 }, children: (Array.isArray(t) ? t : [t]).map(run) })); };
const note = t => new Paragraph({ spacing: { before: 60, after: 160 }, shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'E6F4FF' }, border: { left: { style: BorderStyle.SINGLE, size: 18, color: '0A9BFF', space: 6 } }, children: [new TextRun({ text: t, size: 20 })] });
const warn = t => new Paragraph({ spacing: { before: 60, after: 160 }, shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFF6DB' }, border: { left: { style: BorderStyle.SINGLE, size: 18, color: 'B7791F', space: 6 } }, children: [new TextRun({ text: t, size: 20 })] });
function jpgSize(buf) { for (let i = 2; i < buf.length;) { if (buf[i] !== 0xff) { i++; continue; } const m = buf[i + 1], len = buf.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xc3) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)]; i += 2 + len; } throw new Error('size'); }
function img(file, caption, maxW = 6.5, maxH = 7.6) {
  const buf = fs.readFileSync(path.join(__dirname, 'crop', file + '.jpg')), [w, h] = jpgSize(buf);
  let wi = maxW, hi = wi * h / w; if (hi > maxH) { hi = maxH; wi = hi * w / h; }
  return [new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 40 }, children: [new ImageRun({ type: 'jpg', data: buf, transformation: { width: Math.round(wi * 96), height: Math.round(hi * 96) }, altText: { title: caption, description: caption, name: file } })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [new TextRun({ text: caption, italics: true, size: 18, color: '5D6B86' })] })];
}
const map = (f, c) => img(f, c, 6.6, 8.6);
function table(head, rows, widths, o = {}) {
  const total = widths.reduce((a, b) => a + b, 0), ws = widths.map(x => Math.round(x / total * W)); ws[ws.length - 1] += W - ws.reduce((a, b) => a + b, 0);
  const sz = o.size || 18;
  const cell = (t, hd, i, rowIdx) => {
    const raci = o.raci && i > 0 && !hd, fill = hd ? NAVY : raci && /A/.test(t) ? 'DCE7FB' : raci && /R/.test(t) ? 'EEF3FB' : undefined;
    return new TableCell({ width: { size: ws[i], type: WidthType.DXA }, shading: fill ? { type: ShadingType.CLEAR, color: 'auto', fill: fill } : undefined, margins: { top: 50, bottom: 50, left: 80, right: 80 },
      children: [new Paragraph({ alignment: raci ? AlignmentType.CENTER : AlignmentType.LEFT, children: [new TextRun({ text: String(t), bold: hd || (raci && /A/.test(t)), color: hd ? 'FFFFFF' : undefined, size: sz })] })] }); };
  const bd = { style: BorderStyle.SINGLE, size: 4, color: LINE };
  return new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: ws, borders: { top: bd, bottom: bd, left: bd, right: bd, insideHorizontal: bd, insideVertical: bd },
    rows: [new TableRow({ tableHeader: true, children: head.map((t, i) => cell(t, true, i)) })].concat(rows.map(r => new TableRow({ cantSplit: true, children: r.map((t, i) => cell(t, false, i)) }))) });
}
const sp = () => new Paragraph({ spacing: { after: 100 }, children: [] });

/* ======================= shared reference content ======================= */
const ROLES = [['Requester', 'Any signed-in user who raises a requisition: Crux branch managers, department users, zonal and HO staff ("Crux – Internal"), and Business Associates.'],
  ['Department Head', 'Approves requisitions for their department. Set by Admin in Administration → Approvers; if none is set, the requester\'s reporting manager approves.'],
  ['Finance / Accounts', 'Approves the budget for company-employee hiring. For BA hires on Crux payroll only: confirms at the end of onboarding that the salary deduction is set up in the BA\'s claims, then records the monthly adjustments.'],
  ['HR (Talent Acquisition)', 'Verifies approvals, runs recruitment, prepares and tracks HR documents, runs onboarding, records offline approvals on behalf of approvers.'],
  ['Document approver', 'Approves HR documents before they are issued (role given by Admin). Cannot approve a document they created.'],
  ['Admin (Systems & Operations)', 'Configures the tool: users and roles, approver routing, master data, templates and clauses, settings, final BA onboarding approval, exception approval.'],
  ['Business Associate (BA)', 'Partner firm. Raises BA requirements, accepts the undertaking online, completes its own partner onboarding (profile, KYC, acknowledgements) and downloads documents issued to it. Is not charged for hiring.'],
  ['System', 'Routes requests, enforces gates, tracks TAT, sends reminders and escalations, calculates the onboarding status, creates the salary-recovery record for BA hires on Crux payroll, keeps the audit log.']];
const TRACKS = [['Crux employee – our branch / team (Company)', 'Hired and paid by Crux', 'Department Head → Finance budget approval', 'Normal Crux cost; offer and appointment by Crux'],
  ['Business Associate requirement', 'Payroll chosen by HR at onboarding, per person: (a) Crux payroll, or (b) paid directly by the BA', 'Department Head → BA accepts undertaking online. No Finance approval at this stage.', 'No hiring fee. (a) Crux payroll: salary + employer PF/ESIC/gratuity adjusted / deducted from the BA\'s claims – Finance confirms at the end. (b) Paid by BA: nothing adjusted; Finance not involved.']];
const REQ_ST = [['Draft – not sent yet', 'Saved automatically while the form is filled. Only the requester sees it.'], ['Waiting for Department Head', 'Submitted; with the Department Head.'],
  ['Waiting for Finance', 'Department Head approved a company-employee request; with Finance.'], ['Waiting for BA to accept', 'Department Head approved a BA request; the BA has the undertaking link.'],
  ['Sent back for changes', 'An approver asked for changes; with the requester.'], ['Approved – HR to start hiring', 'All approvals done; HR completes readiness checks and assigns a recruiter.'],
  ['Finding candidates / Shortlisting / Interviews', 'Recruitment stages, owned by the recruiter.'], ['Offer made', 'Offer released to the selected candidate (offer date recorded).'], ['Joined', 'Candidate joined (joining date recorded). Closed as filled.'],
  ['On hold', 'Paused with a reason; resumes to the stage it was held from.'], ['Closed – not filled / Rejected / Cancelled', 'Closed without hiring, with a reason.']];
const TAT = [['Waiting for Department Head', '9 (Critical: 4)', 'HR, escalation approver'], ['Waiting for Finance', '18 (Critical: 9)', 'HR, Admin'], ['Waiting for BA to accept', '27', 'HR, requester'],
  ['Sent back for changes', '27', 'HR'], ['Approved – HR to start', '9', 'HR, Admin'], ['Finding candidates', '63 (Critical: 27)', 'HR, Department Head'], ['Shortlisting', '45', 'HR'],
  ['Interviews', '63', 'HR, Department Head'], ['Offer made', '126 (or until the joining date)', 'HR']];
const DOC_ST = [['Draft', 'HR prepares it: fields, written sections, text.'], ['Submitted for review', 'With an authorised approver; HR cannot edit.'], ['Changes requested', 'Back with HR to correct and resubmit.'],
  ['Approved for issue', 'Approved by an authorised approver (not the creator).'], ['Generated / issued', 'Final PDF + Word on the letterhead; content locked.'], ['Pending / partially signed', 'Printed; waiting for physical signatures.'],
  ['Fully executed', 'All signature blocks recorded.'], ['Received by HR', 'Signed physical copy back with HR (scan optional).'], ['Uploaded to HRMS', 'Recorded in the employee master with its reference.'],
  ['Completed', 'HR verified the upload against the signed copy.'], ['Rejected / Voided / Superseded', 'Closed and kept for the record; a revision replaces a superseded version.']];
const ONB_ST = [['Not started', 'No mandatory item complete.'], ['In progress', 'Some mandatory items complete.'], ['Completed', 'Every mandatory item complete, including the final verification / approval.'],
  ['Completed (with approved exceptions)', 'Complete, with items covered by Admin-approved exceptions.'], ['Cancelled', 'Stopped by HR with a reason.']];
const ALL = 'All', NBA = 'Company / Crux payroll';
const EMP_CHECK = [['Approved requisition', 'Automatic', 'HR', ALL], ['Candidate selection', 'Automatic (offer made / joined)', 'HR', ALL], ['Job Description', 'Document', 'HR', ALL], ['KRA / KPI', 'Document', 'HR', ALL], ['Offer Letter', 'Document', 'HR', NBA],
  ['Offer acceptance', 'HR confirms', 'HR', NBA], ['Appointment Letter', 'Document', 'HR', NBA], ['Compensation Annexure', 'Document', 'HR', NBA], ['Employee policy acknowledgement', 'Document', 'HR', ALL], ['Code of Conduct acknowledgement', 'Document', 'HR', ALL],
  ['Statutory & joining documents', 'Upload + HR verifies', 'Branch', ALL], ['Employee information uploaded to HRMS / employee master', 'HR confirms (reference)', 'HR', NBA], ['Signed documents received and uploaded', 'Automatic', 'HR', ALL],
  ['Finance confirms salary deduction in BA claims', 'Finance confirms (note)', 'Finance', 'Crux payroll (BA hire) only'], ['HR verification (final)', 'HR confirms', 'HR', ALL]];
const BA_CHECK = [['Approved BA requisition', 'Automatic (if linked)', 'HR'], ['BA details complete', 'Automatic (profile)', 'BA'], ['Commercial terms', 'Document', 'HR'], ['Partner Agreement', 'Document', 'HR'], ['Scope of Work', 'Document', 'HR'],
  ['Service Level Agreement', 'Document', 'HR'], ['Undertaking & declarations', 'Document', 'HR'], ['Commercial terms acknowledged', 'Acknowledgement', 'BA'], ['KYC / business documents', 'Upload + HR verifies', 'BA'],
  ['Operational SOP acknowledged', 'Acknowledgement', 'BA'], ['Documents received and uploaded', 'Automatic', 'HR'], ['HR / Admin verification', 'HR confirms', 'HR'], ['Final approval', 'Admin confirms', 'Admin']];
const RCOLS = ['Activity', 'Req', 'DH', 'Fin', 'HR', 'DA', 'Adm', 'BA', 'Sys'];
const RACI = {
  req: [['Raise requisition (form, JD, pay)', 'R/A', 'I', '', 'I', '', '', 'R*', 'C'], ['Department Head approval', 'I', 'R/A', '', 'I', '', '', 'I', 'C'],
    ['Finance budget approval (company employee)', 'I', 'I', 'R/A', 'I', '', '', '', 'C'], ['Accept BA undertaking (BA requirement)', 'I', 'I', '', 'I', '', '', 'R/A', 'C'],
    ['Record approval on behalf (offline approval)', 'I', 'I', 'I', 'R', '', 'A', 'I', ''], ['Edit and resubmit after "sent back"', 'R/A', 'C', 'C', 'I', '', '', 'R*', ''],
    ['HR readiness checks and recruiter assignment', 'I', '', '', 'R/A', '', 'I', '', 'C'], ['Sourcing, screening, interviews', 'C', 'C', '', 'R/A', '', '', 'C*', 'I'],
    ['Offer made / joined update', 'I', 'I', 'I', 'R/A', '', '', 'I*', 'C'], ['Hold / cancel / close requisition', 'C', 'I', 'I', 'R', '', 'A', 'I*', ''],
    ['TAT reminders and escalations', 'I', 'I', 'I', 'I', '', 'A', 'I', 'R'], ['Conversation on the requisition', 'R', 'R', 'R', 'R/A', '', 'I', 'R*', 'C']],
  doc: [['Start employee onboarding', 'I', '', '', 'R/A', '', '', '', 'C'], ['Choose payroll for a BA hire (Crux / paid by BA)', 'I', '', 'I**', 'R/A', '', '', 'C', 'C'],
    ['Confirm salary deduction in BA claims (Crux payroll)', '', '', 'R/A', 'I', '', '', 'I', 'C'], ['Start BA onboarding', '', '', '', 'R/A', '', 'I', 'I', ''], ['Draft documents (fields, AI sections)', '', '', '', 'R/A', '', '', '', 'C'],
    ['Approve documents for issue', '', '', '', 'C', 'R/A', 'C', '', ''], ['Issue documents (PDF + Word)', '', '', '', 'R/A', '', 'C', '', 'C'],
    ['Collect signatures, receive signed copy', 'C', '', '', 'R/A', '', '', 'R', ''], ['Record HRMS / employee-master upload and verify', '', '', '', 'R/A', '', '', '', ''],
    ['Upload joining documents (employee)', 'R', '', '', 'A', '', '', '', ''], ['Upload KYC, acknowledge SOP & terms (BA)', '', '', '', 'A', '', '', 'R', ''],
    ['Onboarding exception', '', '', '', 'R', '', 'A', '', 'C'], ['BA final approval', '', '', '', 'C', '', 'R/A', 'I', ''], ['HRMS Onboarding Status (calculation)', 'I', '', '', 'I', '', 'A', 'I', 'R']],
  fin: [['Budget approval – company hiring', 'I', 'I', 'R/A', 'I', '', '', '', 'C'], ['Confirm salary deduction in BA claims (Crux payroll hires)', '', '', 'R/A', 'I', '', '', 'I', 'C'],
    ['Record monthly claim adjustments; close recovery when the person leaves', '', '', 'R/A', 'I', '', '', 'I', ''], ['Change payroll of a BA hire (with reason)', '', '', 'I**', 'R/A', '', '', 'C', 'C'],
    ['Salary bands in the rate card', '', '', 'R', 'C', '', 'A', '', ''], ['BA hiring-fee switch (currently OFF)', '', '', 'C', 'C', '', 'R/A', 'I', '']],
  adm: [['Users and roles', '', '', '', 'C', '', 'R/A', '', ''], ['Department Head routing', '', 'I', '', 'C', '', 'R/A', '', ''], ['Templates and clause library', '', '', '', 'C', 'C', 'R/A', '', ''],
    ['Settings (signatory, company details, working hours, TAT)', '', '', 'C', 'C', '', 'R/A', '', ''], ['Master data and onboarding checklists', '', '', '', 'C', '', 'R/A', '', ''], ['Backups and audit log', '', '', '', '', '', 'A', '', 'R']]
};
const raciTable = rows => table(RCOLS, rows, [34, 6, 6, 6, 6, 6, 6, 6, 6], { raci: true, size: 17 });
const raciKey = () => P([B('Key: '), 'R = Responsible (does the work) · A = Accountable (owns the outcome; one per activity) · C = Consulted · I = Informed. Req = Requester, DH = Department Head, Fin = Finance/Accounts, HR = HR Talent Acquisition, DA = Document approver, Adm = Admin, BA = Business Associate, Sys = System. * = when the BA is the requester. ** = only when the hire is on Crux payroll.'], { spacing: { after: 160 } });
const support = () => [H2('Support and escalation'), table(['Level', 'Who', 'Contact'], [['1', 'HR Talent Acquisition', 'hr@cruxindia.co.in · +91 77100 77167'], ['2', 'Systems & Operations Admin', 'operations.alert@cruxindia.co.in'], ['In the app', 'Help & escalation page', 'Shows the escalation matrix and working days']], [1, 3, 5])];

function doc(title, subtitle, audience, body, toc = true) {
  const heads = TOCL.splice(0);
  return new Document({
    creator: 'Crux Risk Management Pvt Ltd', title: title, features: { updateFields: true },
    styles: { default: { document: { run: { font: 'Arial', size: 21 } } },
      paragraphStyles: [{ id: 'Title', name: 'Title', basedOn: 'Normal', run: { font: 'Arial', size: 44, bold: true, color: NAVY }, paragraph: { spacing: { before: 0, after: 120 }, keepNext: true } },
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: 'Arial', size: 30, bold: true, color: NAVY }, paragraph: { spacing: { before: 240, after: 120 }, keepNext: true, outlineLevel: 0 } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: 'Arial', size: 24, bold: true, color: '0D1B3E' }, paragraph: { spacing: { before: 220, after: 90 }, keepNext: true, outlineLevel: 1 } },
        { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: 'Arial', size: 21, bold: true, color: NAVY }, paragraph: { spacing: { before: 160, after: 60 }, keepNext: true, outlineLevel: 2 } }] },
    numbering: { config: [{ reference: 'b', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] }]
      .concat(Array.from({ length: 160 }, (_, i) => ({ reference: 's' + i, levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 300 } } } }] }))) },
    sections: [{
      properties: { page: { margin: { top: 1300, bottom: 1100, left: 1134, right: 1134 } } },
      headers: { default: new Header({ children: [new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: NAVY, space: 4 } }, tabStops: [{ type: 'right', position: W }],
        children: [new ImageRun({ type: 'png', data: logo, transformation: { width: 110, height: 34 }, altText: { title: 'Crux', description: 'Crux logo', name: 'logo' } }), new TextRun({ text: '\t' + title, color: '5D6B86', size: 16 })] })] }) },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'Crux Risk Management Pvt Ltd · HR Requisition Tool v2.0 · December 2026 · Page ', size: 16, color: '5D6B86' }),
        new TextRun({ children: [PageNumber.CURRENT], size: 16, color: '5D6B86' }), new TextRun({ text: ' of ', size: 16, color: '5D6B86' }), new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: '5D6B86' })] })] }) },
      children: [new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(title)] }), P(new TextRun({ text: subtitle, color: '5D6B86', size: 24 })),
        table(['Item', 'Details'], [['For', audience], ['Application', APP], ['Version', 'Tool v2.0 · Manual issued December 2026'], ['Owner', 'HR – Crux Risk Management Pvt Ltd']], [2, 7]), sp(),
        note('Screenshots come from the released application with sample test records named after Crux branches (for example "Pune Branch", "Nagpur Branch BA", "Sample Candidate A"). Your screens show your own branches, departments and people.')]
        .concat(toc ? [H2('Contents')].concat(heads.map(h => new Paragraph({ spacing: { after: 50 }, indent: { left: 200 }, children: [new TextRun({ text: h, size: 21 })] }))) : []).concat(body)
    }]
  });
}

/* ======================= reusable process sections ======================= */
const S = {};
const ACC = {
  all: ['Click the button for your type: "Crux – Internal" (all Crux staff), "Business Associates" (partner firms) or "Admin / HR / Finance" (registered staff mailboxes). "Sign in with Google" works for everyone.',
    'First time only: answer "Who are you?" and fill the short profile – Crux staff: name, mobile, designation, department/branch, reporting manager; Business Associates: firm name, location, address, designation and GSTIN.'],
  staff: ['Click "Admin / HR / Finance" and sign in with your @cruxindia.co.in Google account. Your role (HR, Finance, Admin, Document approver) is given by Admin; if a menu is missing, ask Admin.',
    'First time only: complete the short profile (name, mobile, designation, department).'],
  branch: ['Click "Crux – Internal" and sign in with your @cruxindia.co.in Google account.',
    'First time only: choose "Crux branch / department" under "Who are you?" and fill name, mobile, designation, department/branch and reporting manager. Your reporting manager is invited to the tool automatically.'],
  fin: ['Click "Admin / HR / Finance" and sign in with your @cruxindia.co.in Google account. The Finance role is given by Admin (Finance approver emails are set in Administration → Approvers).',
    'First time only: complete the short profile (name, mobile, designation, department).'],
  ba: ['Click "Business Associates" and sign in with the Google account registered with Crux for your firm – the same email to which the undertaking link is sent (a Gmail address is fine).',
    'First time only: choose "Business Associate" under "Who are you?" and fill your firm name, BA code (if given by Crux), location, registered address, your name, designation, mobile and GSTIN (or "Not registered").'] };
S.access = (who) => [H2('Signing in for the first time'), ...steps(['Open the application link (bookmark it).', ACC[who || 'all'][0],
  'Choose your Google account in the Google window. If you are signed in to several Google accounts, pick the one above; if you see "Sorry, unable to open the file", open the link in an Incognito window.', ACC[who || 'all'][1],
  'Next time the tool opens straight on your dashboard.']), ...img('a01_login', 'Sign-in page with the three sign-in buttons'), ...img('a02_signup', 'First sign-in – choose who you are and complete the profile')];
S.raise = () => [H2('Raising a requisition (5 steps)'), P('Dashboard → "+ Raise a hiring request" (or New requisition in the menu). The form saves automatically every few seconds, so you can leave and come back (My requisitions → Drafts).'),
  table(['Step', 'What you fill', 'Tips'], [['1. Basics', 'Who will employ the person (Crux branch / team, or Business Associate requirement), request type (new position / replacement / more people / re-raise), department, position, number of people, work location, urgency, needed-by date', 'Position and location lists come from master data; type to search.'],
    ['2. Why', 'Reason, justification, manpower plan, person being replaced (for replacements)', 'Use "✨ Suggest" for a first draft of the justification, then edit it.'],
    ['3. The role', 'Role summary, responsibilities, skills, education, experience, employment type, shift, reporting to', 'If the position has an approved JD in the JD library it is filled in for you. "✨ Suggest" drafts the text.'],
    ['4. Pay', 'Salary range per month', 'A range is suggested from the rate card by experience, qualification and city; CTC and yearly cost are calculated. For a BA requirement the screen shows the approximate monthly claim adjustment if the person is later put on Crux payroll.'],
    ['5. BA details (BA requirement)', 'BA firm, BA location / unit, required-from date, name and Google email of the BA person who accepts the undertaking; optional: BA code, attendance approver, claim reference', 'No hiring fee and no recovery amount here – HR records the payroll for each selected person at onboarding.'],
    ['6. Check & send', 'Review and confirm', 'Click Send. You and the approver are emailed.']], [1.4, 4, 3.6]),
  ...img('a03_wizard_basics', 'Step 1 – Basics: choose who will employ the person'), ...img('a05_wizard_role', 'Step 3 – The role, with AI suggestions'), ...img('a06_wizard_pay', 'Step 4 – Pay: suggested range and auto-calculated cost')];
S.track = () => [H2('My requisitions, status and conversation'), bl('My requisitions lists every request with its status, who it is pending with and the TAT clock (on time / due soon / overdue).'),
  bl('Open a request to see the stage bar, "Now with …", the linked lifecycle (approvals, BA undertaking, HR readiness, receivable) and the requirements before HR can start sourcing.'),
  bl('Conversation & activity: post a message – everyone on the requisition (requester, Department Head, HR, recruiter, Finance) is emailed. System events are shown too.'),
  bl('Actions: Cancel (before approval), Duplicate (copy into a new draft), Reinitiate (raise again after closure).'), ...img('a07_my_requisitions', 'My requisitions'), ...img('a08_request_detail_pending', 'Requisition detail – stage bar, "Now with", lifecycle and conversation')];
S.approve = (who) => [H2('Approving a requisition'), ...steps(['Open the email link or the dashboard item "waiting for your approval" (My approvals in the menu).', 'Read the request: position, number, location, justification, JD, pay range and cost.',
  'Choose Approve, Send back for changes (comment required) or Reject (comment required).', 'The requester and HR are emailed; the request moves to the next owner. If you take no action, reminders and escalations follow the TAT rules.']),
  ...img(who === 'fin' ? 'a11_finance_approve' : 'a10_depthead_approve', who === 'fin' ? 'Finance – budget approval with auto-calculated CTC' : 'Department Head – approve, send back or reject')];
S.statuses = () => [H2('Requisition statuses'), table(['Status', 'Meaning'], REQ_ST, [2.6, 6])];
S.tat = () => [H2('Turnaround times (TAT) and escalation'), P('TAT is counted in working hours only (10 AM – 7 PM, Monday to Saturday; 9 working hours = 1 working day). When 25% of a stage\'s TAT is left the owner gets a "due soon" reminder; when it is breached the owner and the escalation list are alerted, and the alert repeats daily until the stage moves. Reminders are sent only in working hours. Admin can change the hours in Master data → TAT.'),
  table(['Stage', 'TAT (working hours)', 'Escalated to'], TAT, [3.5, 2.5, 3]), ...map('pm7', 'Process map – TAT reminders and escalation')];

/* ======================= 1. PROCESS MANUAL ======================= */
const manual = doc('HR Hiring & Onboarding – Process Manual (SOP)', 'End-to-end process, process maps, RACI, controls and turnaround times', 'All users – HR, Admin, Finance, Department Heads, branches and Business Associates', [
  H1('1. Purpose, scope and the process change'), P('This manual describes how manpower requisitions, approvals, recruitment, HR documents, onboarding and the payroll and claim adjustment of Business Associate (BA) hires are handled at Crux. From the go-live date the whole process runs in the HR Requisition Tool instead of email.'),
  table(['Activity', 'Earlier (email)', 'Now (tool)'], [['Raise manpower requirement', 'Email to HR', 'Requisition form (5 steps, autosave, AI suggestions)'], ['Approvals', 'Email chains between requester, Department Head, Finance', 'Automatic routing; one-click approve / send back / reject; offline approvals recorded by HR with evidence'],
    ['BA commitment', 'Undertaking signed over email', 'Online acceptance through a secure link'], ['Status follow-up', 'Calls and emails', 'Live status, "Now with", TAT clock, automatic emails'],
    ['Offer, appointment and other HR letters', 'Prepared in Word, sent by email', 'HR Document Centre: approved templates, approval, letterhead PDF + Word, signature and receipt tracking'],
    ['Joining / KYC documents', 'Emailed to HR', 'Uploaded on the onboarding checklist; HR verifies'], ['Onboarding completion', 'Not tracked', 'HRMS Onboarding Status calculated from a checklist'],
    ['BA hire salary adjustments', 'Tracked manually', 'Payroll recorded per BA hire at onboarding; Finance confirms the claim deduction only for Crux payroll; salary-recovery register']], [2.5, 3, 4]),
  warn('Business Associate policy (from 04-Dec-2026): BAs are not charged for hiring. BA requirements need no Finance approval. When a person is selected, HR records the payroll: on Crux payroll the salary is adjusted / deducted from the BA\'s claims and Finance confirms the deduction at the end of onboarding; if the BA pays the person directly, nothing is adjusted and Finance is not involved.'),
  H2('Roles'), table(['Role', 'Responsibilities in the tool'], ROLES, [2.2, 7]),
  H2('Types of requisition'), table(['Type', 'Employment / payroll', 'Approvals', 'Commercials'], TRACKS, [2.2, 2.4, 2.2, 3.2]),
  H1('2. End-to-end process map'), P('The overview below shows how a requirement moves from the branch to a completed onboarding, including the payroll decision for BA hires and the final Finance confirmation for hires on Crux payroll. The detailed maps follow in each section.'), ...map('pm1', 'Process map – end-to-end overview'),
  H1('3. Access, sign-in and roles'), ...S.access('all'), P('Roles are given by Admin (Administration → Users & roles). HR, Finance, Admin and Document approver roles are only for @cruxindia.co.in accounts. Each user sees only what their role allows; branch users see only their own requests, BAs only their own firm\'s records.'),
  H1('4. Raising a requisition'), ...S.raise(), ...S.track(),
  H1('5. Approvals'), ...map('pm2', 'Process map – approval flow by track'), note('Finance and the BA can also send a request back to the requester; Finance can reject. A sent-back request returns to the Department Head after resubmission.'), ...S.approve('dh'), ...S.approve('fin'),
  H2('BA undertaking (BA requirement)'), ...steps(['After Department Head approval the BA signatory receives an email with a secure link.', 'The BA opens the link, reads the undertaking and types their name to accept. The undertaking states that no fee is charged, and that for each person selected the payroll is confirmed at onboarding: Crux payroll (salary and employer costs adjusted in the BA\'s claims) or paid directly by the BA (nothing adjusted).',
    'On acceptance a PDF of the undertaking is stored and the request becomes Approved. There is no Finance approval and no amount is set at this stage. HR can resend the link or record a signed paper copy.']),
  H2('Approvals recorded by HR on behalf of an approver'), P('If an approver approves outside the tool (email, WhatsApp, phone, in person, signed form), HR opens My approvals → the request → "Record approval on behalf", chooses the channel, attaches the evidence or a note and ticks the confirmation. The approver is emailed that HR recorded it, and the record shows "recorded by HR via …".'),
  ...img('a12_hr_approvals_onbehalf', 'HR – approvals queue with "record on behalf"'),
  H1('6. HR readiness and recruitment'), ...map('pm3', 'Process map – recruitment lifecycle and gates'),
  ...steps(['HR opens the HR desk (queue) and the approved request.', 'Verification: tick Form complete, Department Head approval verified, and Finance approval verified (company) or BA undertaking / claim controls verified (BA).', 'Assign the recruiter, the internal target date and the sourcing plan; Save HR updates. The request can now move to Finding candidates.',
    'Move the status as work progresses: Finding candidates → Shortlisting → Interviews (record interview rounds) → Offer made (offer date and selected candidate) → Joined (joining date, positions filled).', 'Use On hold (with reason) or Closed – not filled / Cancelled (with reason) when needed. Every move is logged with time taken per stage.']),
  ...img('a13_hr_queue', 'HR desk – queue with TAT state'), ...img('a14_hr_request_panel', 'HR review & tracking panel on a requisition'), ...S.statuses(), ...S.tat(),
  H1('7. HR Document Centre'), ...map('pm4', 'Process map – HR document lifecycle'), P('All employee documents (JD, KRA/KPI, offer, appointment, compensation annexure, roles and responsibilities, SOP, policy and code-of-conduct acknowledgements, probation confirmation, performance review, warning letter, PIP, transfer, promotion, role change) and BA documents (agreement, engagement communication, scope of work, roles, commercial annexure, SLA, SOP, undertaking & declarations, KYC checklist, handover) are produced from approved templates kept in two separate libraries.'),
  H2('Controls built into documents'), bl('Salary, dates, names and terms are entered only in the fields form (each change audited) and placed into the document automatically; editing the text cannot change them.'),
  bl('Legal wording comes only from the Admin-approved clause library and is locked. The library was audited and approved on 04-Dec-2026; changes create a new version that needs approval; issued documents keep the version they were issued with.'),
  bl('AI (Gemini) drafts only written sections such as JD, KRA/KPI, SOP, scope, SLA. It receives no personal data and never sets salary, dates, names, company details, signatures or legal clauses. Every AI draft is reviewed by HR and approved by a document approver.'),
  bl('A document cannot be issued without an approved template and clauses, the authorised signatory and complete information; it cannot be Fully executed until every signature is recorded, nor Completed until the signed copy is received, uploaded to the HRMS / employee master and verified.'),
  table(['Status', 'Meaning'], DOC_ST, [2.4, 6.2]), P('The step-by-step procedure is in the HR & Admin Manual, section 5.'),
  H1('8. Onboarding and HRMS Onboarding Status'), ...map('pm5', 'Process map – employee onboarding (company and BA-requirement hires)'), ...map('pm5b', 'Process map – Business Associate (partner firm) onboarding'),
  P('Every selected person and every new BA firm has an onboarding record with a checklist. The parent "HRMS Onboarding Status" and the % complete are calculated by the system – no one can set them by hand. Pending items show their owner (HR, Branch, BA, Finance or Admin).'),
  P([B('Payroll for BA hires: '), 'when HR starts onboarding for a person selected against a Business Associate requirement, the tool asks for the payroll. "Crux payroll" needs the monthly amount to adjust in the BA\'s claims (salary + employer PF/ESIC/gratuity); Finance is emailed and the item "Finance confirms salary deduction" is added. "Paid directly by the BA" adds no Finance step, sends no Finance email, and Crux offer / appointment / compensation letters and the HRMS upload become "Not applicable".']),
  H2('Employee checklist'), table(['Item', 'How it completes', 'Owner', 'Applies to'], EMP_CHECK, [3.6, 2.4, 1.2, 2.2]), H2('Business Associate checklist'), table(['Item', 'How it completes', 'Owner'], BA_CHECK, [4.5, 3, 1.5]),
  H2('Exceptions'), P('If a mandatory item genuinely cannot be completed, HR records an exception with a reason. Admin (a different person) approves or rejects it. Approved exceptions show on the record and the status reads "Completed (with approved exceptions)". If an item is re-opened later, the final verification resets automatically.'),
  table(['Status', 'Meaning'], ONB_ST, [2.6, 6]),
  H1('9. BA hires – payroll and claim adjustment'), ...map('pm6', 'Process map – payroll decision and claim adjustment for BA hires'),
  table(['Rule', 'How the tool applies it'], [['Hiring charge', 'None. Business Associates are not charged for hiring (setting BA_HIRING_FEE_ENABLED = FALSE).'],
    ['Finance approval', 'Not needed when the BA requirement is raised or approved. Finance acts only at the end, and only for hires on Crux payroll.'],
    ['When payroll is decided', 'By HR when starting onboarding for each selected person (two people on the same requisition can have different payroll).'],
    ['Crux payroll', 'HR enters the monthly amount (salary + employer PF/ESIC/gratuity) and optional claim reference. A salary-recovery record is created, Finance is emailed, and Finance must confirm the deduction before HR can complete onboarding. Recovery starts from the joining date.'],
    ['Paid directly by the BA', 'Nothing is adjusted in claims, no salary-recovery record, no Finance email or step. Crux offer, appointment, compensation and HRMS items are not applicable.'],
    ['Change of payroll', 'HR records it with a reason. Crux → BA cancels the recovery (Finance is told to stop the deduction; blocked if Finance already adjusted amounts – Finance closes it first). BA → Crux creates a new recovery and Finance confirms again.'],
    ['Monthly adjustments', 'Finance records each adjustment against the BA claim in BA receivables and closes the recovery when the person leaves.']], [2.5, 6.5]),
  note('The earlier hiring-fee features (fee per rate card, pause/resume with WEF date, MIS and invoice-ready statements) remain in the tool but are switched off and hidden. Admin can switch them on in Settings (BA_HIRING_FEE_ENABLED) only if management changes the policy.'),
  H1('10. Administration and configuration'), table(['Area', 'What Admin maintains'], [['Approvers', 'Finance approver emails; Department Head (and backup) per department; who approves first; invites are sent automatically.'],
    ['Rate card', 'Salary bands by position with experience / qualification / city multipliers, used to suggest pay (Finance can also edit). Fee columns are not used while hiring fees are off.'], ['Users & roles', 'Activate / suspend users; give HR, Finance, Admin, Document approver roles.'],
    ['Settings', 'Company details for the letterhead, authorised signatory, working hours and days, AI switch and limits, email switches, document approvers, BA hiring-fee switch (OFF).'], ['Master data', 'Departments, designations, locations, shifts, TAT matrix, onboarding checklists (ONB_EMPLOYEE / ONB_BA).'],
    ['Templates & clauses', 'In the HR Document Centre; every change is versioned and needs approval.'], ['Undertaking templates, Email', 'Wording of BA undertakings and notification emails; signature on emails.'], ['Storage & audit', 'Drive folders, backups, data migration, full audit log.']], [2.3, 6.7]),
  H1('11. RACI matrix'), raciKey(), H2('Requisition and recruitment'), raciTable(RACI.req), H2('HR documents and onboarding'), raciTable(RACI.doc), H2('Finance – company budget and BA claim deductions'), raciTable(RACI.fin), H2('Administration'), raciTable(RACI.adm),
  H1('12. Controls, audit and data protection'), bl('Every action is logged with user, time, old and new value (Admin → Audit log).'), bl('Role checks are enforced on the server, not only by hiding buttons; branch users and BAs see only their own records.'),
  bl('Maker–checker: document creator ≠ approver; onboarding exception requester ≠ approver; HR selects the payroll but only Finance can confirm the claim deduction.'), bl('Files are stored in private Drive folders and downloaded only through the tool after an access check; uploads are limited to PDF, Word, JPG and PNG up to 10 MB.'),
  bl('Personal data is never sent to the AI service; the AI key is kept on the server.'), bl('Nightly backups of the database; no record is deleted – items are cancelled, voided or superseded with a reason.'),
  H1('13. Reports'), table(['Report', 'Use'], [['Department-wise / designation-wise / monthly requisitions', 'Demand by department, position and month'], ['Pending approvals', 'Who owes an approval'], ['Recruitment ageing, filled and unfilled, closure rates', 'Hiring progress and outcomes'],
    ['Recruiter-wise performance', 'Load and closures per recruiter'], ['TAT compliance by stage; open stages vs TAT', 'Delays and who owes what'], ['BA salary recovery, receivables register', 'Claim adjustments for BA hires on Crux payroll']], [5, 4]), ...img('a16_reports', 'Reports'), ...support()
]);

/* ======================= 2. HR & ADMIN MANUAL ======================= */
const hrm = doc('HR & Admin Manual', 'Every HR and Admin step: approvals, recruitment, documents, onboarding, BA payroll and configuration', 'HR Talent Acquisition, Admin (Systems & Operations), Document approvers', [
  H1('1. Your daily work at a glance'), ...img('01_hr_dashboard', 'HR dashboard – "Needs your attention", counters and the HR operations menu'),
  table(['Menu', 'Use it for'], [['Dashboard', 'Items that need you today: approvals to verify, stages due, documents to issue, signatures and HRMS uploads pending'], ['HR desk', 'Queue of approved requisitions to verify, assign and progress'],
    ['My approvals', 'Requests waiting for approvers; record approvals on behalf'], ['JD library', 'Approved job descriptions by position'], ['BA receivables', 'Salary-recovery records of BA hires on Crux payroll (view)'], ['Reports', 'Standard reports and exports'],
    ['HR Document Centre', 'Templates, clauses, documents and trackers'], ['Onboarding', 'Employee and BA onboarding records, including the payroll of BA hires'], ['Administration', 'Configuration (Admin; HR sees approvers, email, settings, users)']], [2.4, 6.6]),
  H2('Your responsibilities (RACI extract)'), raciKey(), raciTable(RACI.req.filter(r => /R/.test(r[4]) || /A/.test(r[4])).concat(RACI.doc.filter(r => /R|A/.test(r[4])))),
  H1('2. Approvals'), ...map('pm2', 'Approval flow'), H2('Following up approvals'), bl('My approvals lists every request waiting for a Department Head, Finance or BA, with the TAT state. Reminders and escalations are automatic.'),
  H2('Recording an approval on behalf of an approver'), ...steps(['Open the request from My approvals.', 'Click "Record approval on behalf" in the approval card.', 'Choose how the approver approved: Email, WhatsApp, Phone call, In person or Signed form. Add a note and/or upload the screenshot or signed form.',
    'Check the approver\'s email (pre-filled), tick the confirmation and submit. The approver is emailed that HR recorded the approval on their behalf; the record shows the channel and evidence.']), ...img('a12_hr_approvals_onbehalf', 'Approvals queue'),
  H2('BA undertakings'), bl('After Department Head approval on a BA requirement the BA receives the undertaking link. Use "Resend link" if needed, or "Signed copy received" to upload a signed paper undertaking. BA requirements never go to Finance for approval.'),
  H1('3. HR readiness and recruitment'), ...map('pm3', 'Recruitment lifecycle and gates'), ...steps(['HR desk → open the approved request.', 'Verification: tick Form complete, Department Head approval verified, Finance approval verified (company) or BA undertaking / claim controls verified (BA).',
    'Recruitment: assign the recruiter, internal target date and sourcing plan. Save HR updates. The status can now move to Finding candidates.', 'Record interview rounds (stage, date, candidates, notes) as they happen.',
    'Offer made: enter the offer date and selected candidate name. Joined: enter the joining date and positions filled. For BA hires on Crux payroll the salary recovery starts from the joining date.', 'On hold / Closed – not filled / Cancelled always need a reason. Resume from hold returns to the same stage.']),
  ...img('a14_hr_request_panel', 'HR review & tracking panel'), ...S.tat(), H2('JD library'), bl('JD library → search by position. Approved JDs fill the requisition form automatically. HR can add or update a JD (new version) and use "✨ Draft with AI" for a first draft; HR approves it before use.'), ...img('a15_jd_library', 'JD library'),
  H1('4. Onboarding'), ...map('pm5', 'Employee onboarding (company and BA-requirement hires)'), H2('Start onboarding for a selected person'), ...steps(['Open the approved requisition → card "Onboarding & documents" → "+ Start employee onboarding" (company) or "+ Start onboarding for selected person" (BA requirement). Or: Onboarding → + Start onboarding.',
    'Enter the selected candidate\'s name (pre-filled from the requisition), email and employee code if known, and the employment type. One record per person; the number of records cannot exceed the positions.',
    ['BA requirement only – choose the ', B('Payroll'), ': "Crux payroll" (enter the monthly amount to adjust in the BA\'s claims – salary + employer PF/ESIC/gratuity – and the claim reference if known; Finance is emailed) or "Paid directly by the BA" (nothing adjusted; Finance is not involved; Crux offer, appointment, compensation and HRMS items become Not applicable).'],
    'Click "Generate document pack" – drafts are created for every applicable document with verified data filled in.']),
  ...img('29_start_onb_payroll', 'Start onboarding for a BA hire – choose the payroll'), ...img('27_onb_payroll_crux', 'BA hire on Crux payroll – payroll card and "Finance confirms salary deduction" item'),
  ...img('28_onb_payroll_ba', 'BA hire paid directly by the BA – Crux employment items not applicable'),
  H2('Changing the payroll later'), ...steps(['Open the onboarding record → Payroll card → "Change payroll / amount".', 'Choose the new payroll (and amount for Crux payroll) and give the reason.',
    'Crux → BA: the salary recovery is cancelled and Finance is emailed to stop the deduction (not allowed if Finance has already recorded adjustments – Finance closes the recovery first). BA → Crux or a new amount: a new recovery is created and Finance must confirm again.']), H2('Work the checklist'), table(['Item type', 'What you do'], [['Automatic', 'Nothing – completes from the requisition, profile or documents.'], ['Document', 'Open the document and take it to Completed (section 5).'],
    ['HR confirms', '"Mark done" with a note. "Employee information uploaded to HRMS" needs the employee ID / employee-master reference.'], ['Upload + HR verifies', 'Branch / BA uploads; you open the file and click Verify (or upload yourself).'],
    ['Acknowledgement', 'BA clicks "I acknowledge"; or you record a paper acknowledgement with a note.'], ['Finance confirms', 'Only on BA hires on Crux payroll – Finance confirms the claim deduction. HR cannot tick it.'],
    ['Final step', '"HR verification" (employee) or "Final approval" by Admin (BA firm), only when everything else – including the Finance confirmation – is complete.']], [2.2, 6.8]),
  ...img('13_onboarding_detail', 'Onboarding record – status, pending items with owners, checklist'), H2('Exceptions and re-opening'), ...steps(['Click Exception on the item and give a clear reason (for example "KRA to be set after 30 days per Ops head").', 'Admin is emailed; a different Admin approves or rejects it with a comment.',
    'To correct a completed item use Re-open with a reason; the final verification resets automatically.']), H2('BA onboarding'), ...steps(['Start onboarding → "Business Associate", choose the BA requisition (optional), enter the BA\'s sign-in email and firm.',
    'Generate the BA pack (agreement, scope, SLA, commercial annexure, undertaking). Fill termination notice and non-solicitation periods in the agreement fields.', 'The BA completes the profile, uploads KYC and acknowledges SOP / commercial terms; you verify uploads.',
    'Complete HR / Admin verification; Admin gives the final approval.']), ...img('14_ba_onboarding_hr', 'BA onboarding record'),
  H1('5. Preparing and issuing HR documents'), ...map('pm4', 'Document lifecycle'), H2('A. Prepare the draft'), ...steps(['Open the draft from the onboarding record (or HR Document Centre → + New document → library, type, onboarding record).',
    'Fill every field in the Details form (salary, dates, address, probation, notice, etc.). For the compensation annexure enter each component (Basic, HRA, allowances…) – totals are calculated.',
    'Written sections: click "✨ Draft with AI" (uses the role details only) or write the text; "Improve language" polishes grammar without touching names, numbers or placeholders. Add instructions for the AI in "HR notes / instructions for AI" – never personal data.',
    'Click "Save & preview" – check the letterhead preview and the "Missing" list.']), ...img('07_doc_editor', 'Document editor – details form, written sections, submit panel'), ...img('08_doc_preview', 'Preview (DRAFT mark until issued)'),
  H2('B. Get it approved'), ...steps(['Choose an authorised approver and click "Submit for approval". The approver is emailed.', 'If changes are requested, read the comment, correct and resubmit. A rejected document is closed; create a new draft if still needed.']),
  ...img('10_approver_review', 'Document approver – review panel'), H2('C. Issue, sign, receive, upload, complete'), ...steps(['Open the approved document → "Generate & issue". Final PDF and Word files are created on the letterhead.',
    'Download the PDF, print and collect physical signatures (Company signatory and employee / candidate / BA).', 'Record each signature (name, date signed, place). When all are recorded the status becomes Fully executed.',
    '"Mark received" when the signed copy is back (attach a scan if possible).', 'Record the HRMS / employee-master upload date and reference.', 'Tick the verification and "Mark completed".']),
  ...img('11_doc_issued_signatures', 'Issued document – downloads, signatures, timeline'), H2('D. Trackers and corrections'), bl('Document Centre tabs: Approval queue · Ready to issue · Signature & receipt tracker · HRMS upload tracker · Completed.'),
  bl('Corrections after submission or issue: "Create revision" (reason) – the old version is kept as superseded. "Void" (reason) withdraws a document.'), ...img('03_signature_tracker', 'Signature & receipt tracker'),
  table(['Status', 'Meaning'], DOC_ST, [2.4, 6.2]),
  H1('6. BA hires – payroll and claim adjustment'), ...map('pm6', 'Payroll decision and claim adjustment for BA hires'),
  bl('BAs are not charged for hiring. There is no fee, no charge pause/resume and no invoicing while the setting BA_HIRING_FEE_ENABLED is FALSE (the menus are hidden).'),
  bl('HR decides the payroll per person at onboarding (section 4). Only Crux payroll involves Finance, and Finance acts at the end of onboarding.'),
  bl('BA receivables (menu) lists the salary-recovery records of BA hires on Crux payroll with the adjustments Finance has recorded.'),
  H1('7. Administration (Admin)'), H2('Approvers'), ...steps(['Administration → Approvers: enter the Finance approver emails and Save.', 'For each department enter the Department Head email (and a backup) and click "Save & invite" – they are emailed an invitation.',
    'Choose who approves first: Department Head (manager if none set) or Reporting manager.']), ...img('a18_admin_approvers', 'Administration – Approvers'),
  H2('Users & roles'), bl('Find the user, tick roles (HR, Finance, Admin, Document approver – Crux accounts only), activate or suspend. "+ Add user" pre-registers someone.'), ...img('a20_admin_users', 'Users & roles'),
  H2('Rate card'), bl('Rate card: positions with department, salary range, base experience and fee; multipliers for experience, qualification and city. Finance can edit too; changes are versioned with an effective date.'), ...img('a19_admin_ratecard', 'Rate card'),
  H2('Settings'), table(['Setting', 'Purpose'], [['DOC_SIGNATORY_NAME / DESIGNATION', 'Authorised signatory printed on letters – documents cannot be issued until filled'], ['COMPANY_* and LOGO_URL', 'Letterhead details'],
    ['WORK_START / WORK_END / WORK_DAYS', 'Working hours for TAT'], ['BA_HIRING_FEE_ENABLED', 'FALSE = BAs are not charged for hiring (current policy). Change only on a management decision.'], ['AI_ENABLED, AI and document AI daily limits', 'AI switch and usage limits'], ['EMAIL_ENABLED, EMAIL_GLOBAL_CC, signature', 'Notification emails'], ['DOC_APPROVERS', 'Extra document approvers by email']], [3.5, 5.5]),
  ...img('a22_admin_settings', 'Settings'), H2('Master data, templates, email, storage'), bl('Master data: departments, designations, locations, shifts, TAT hours and escalation, onboarding checklist items (ONB_EMPLOYEE, ONB_BA – add, deactivate, or limit to employment types).'),
  bl('Templates and clauses: HR Document Centre → Templates / Clause library. Edit creates a new PROPOSED version; Approve to use it.'), bl('Undertaking templates and Email: wording of BA undertakings and notification emails.'), bl('Storage, Ownership & Migration: Drive folders, backups, data import; Audit log: every change.'), ...img('a21_admin_masterdata', 'Master data'),
  H1('8. Troubleshooting'), table(['Message / situation', 'What to do'], [['"Cannot issue yet: … signatory"', 'Admin fills DOC_SIGNATORY_NAME and DOC_SIGNATORY_DESIGNATION in Settings.'], ['"Fill these before submitting: …"', 'Complete the listed fields or written sections.'],
    ['"These locked parts cannot be removed"', 'Undo the text edit; ask Admin to change the template.'], ['"You cannot review your own document"', 'Choose another approver.'], ['"Record all signatures before marking received"', 'Record every signature block first.'],
    ['"Complete these first: …" on the final step', 'Finish the listed items or get an approved exception.'], ['HR cannot move to Finding candidates', 'Open "Requirements before HR can start sourcing" – tick the HR checks and assign a recruiter.'],
    ['"Choose the payroll for this Business Associate hire"', 'Select Crux payroll (with the monthly amount) or Paid directly by the BA.'],
    ['"Only Finance can confirm …"', 'The claim-deduction item is Finance\'s; ask Finance to confirm it on the onboarding record.'],
    ['"Finance has already adjusted … ask Finance to close the recovery first"', 'Ask Finance to close the recovery in BA receivables, then change the payroll.'], ['AI did not respond / changed protected parts', 'Write or edit the section yourself; your text is unchanged.'],
    ['User sees "Sorry, unable to open the file"', 'Open the link in an Incognito window or sign out of other Google accounts.']], [4, 5]), ...support()
]);

/* ======================= 3. BRANCH & DEPARTMENT ======================= */
const br = doc('Branch & Department User Guide', 'Raising requisitions, approving as Department Head, tracking hiring and completing onboarding formalities', 'Branch managers, department users, zonal and HO staff, Department Heads', [
  H1n('1. How the process works'), ...map('pm1', 'End-to-end process'), H2('Your responsibilities (RACI extract)'), raciKey(), raciTable(RACI.req.filter(r => /R|A|C/.test(r[1] + r[2])).concat(RACI.doc.filter(r => /R|C/.test(r[1])))),
  H1('2. Signing in'), ...S.access('branch'), H1('3. Raising a requisition'), note('For a person needed at a Business Associate choose "Business Associate requirement" in step 1: no Finance approval and no hiring charge; the BA accepts an undertaking online, and HR records the payroll (Crux payroll or paid by the BA) when the person is selected.'), ...S.raise(), ...S.track(), ...S.statuses(),
  H1('4. Department Heads – approving requests'), ...map('pm2', 'Approval flow'), ...img('a09_depthead_dashboard', 'Department Head dashboard – approvals waiting'), ...S.approve('dh'),
  note('Approve within the TAT (9 working hours; 4 for Critical). Reminders and escalations to HR and the escalation approver are automatic. If you approve by email or phone, HR can record it on your behalf – you will be notified.'),
  H1('5. Onboarding your new joiner'), P('When HR selects a candidate for your requisition, HR starts onboarding. "Onboarding status" shows each new joiner with the HRMS Onboarding Status, the % complete and the pending items with their owner.'),
  ...img('21_branch_onboarding_list', 'Onboarding status'), ...steps(['Open the onboarding record.', 'For items marked "Branch" (statutory & joining documents: ID and address proof, PAN, bank details, PF/ESIC nomination) choose the file and Upload (PDF, Word, JPG or PNG up to 10 MB).',
    'The item shows "Uploaded – to verify" until HR verifies it.', 'Offer, appointment and compensation documents are handled by HR and are not shown to branches. For a BA hire paid directly by the BA, these Crux letters are not applicable.']), ...img('22_branch_onboarding_detail', 'Onboarding checklist – upload on Branch items'),
  table(['Status', 'Meaning'], ONB_ST, [2.6, 6]), H1('6. Turnaround times'), ...S.tat().slice(1, 3),
  H1('7. Questions'), table(['Question', 'Answer'], [['Who approves my request?', 'The Department Head set for your department by Admin; if none, your reporting manager.'], ['Can I change a submitted request?', 'Only when it is sent back to you. Before approval you can cancel it.'],
    ['I need the same position again', 'Use Duplicate (new draft) or Reinitiate (after closure).'], ['I don\'t see my joiner in Onboarding status', 'HR has not started onboarding yet – check with HR.'], ['"Sorry, unable to open the file"', 'Open the link in an Incognito window, or sign out of your other Google accounts.']], [3.5, 5.5]), ...support()
], true);

/* ======================= 4. FINANCE & ACCOUNTS ======================= */
const fin = doc('Finance & Accounts Guide', 'Budget approval for company hiring and confirming claim deductions for BA hires on Crux payroll', 'Finance approvers and the Accounts team', [
  H1n('1. Where Finance fits'), warn('Finance has two jobs in this tool: (1) approve the budget for company-employee requisitions, and (2) at the end of onboarding, confirm the salary deduction in the BA\'s claims for persons hired against a Business Associate requirement who are on Crux payroll. Finance does not approve BA requirements, and Business Associates are not charged any hiring fee.'),
  ...map('pm1', 'End-to-end process – Finance steps in red'), H2('Your responsibilities (RACI extract)'), raciKey(), raciTable(RACI.fin),
  H1('2. Signing in'), ...S.access('fin'),
  H1('3. Budget approval (company-employee requests)'), ...S.approve('fin'), note('TAT: 18 working hours (9 for Critical); escalated to HR and Admin. Business Associate requirements never come to Finance for approval.'),
  H1('4. Confirming the salary deduction for BA hires on Crux payroll'), ...map('pm6', 'Payroll decision and claim adjustment for BA hires'),
  P('When HR starts onboarding for a person selected against a BA requirement and chooses "Crux payroll", you receive an email "BA hire on Crux payroll – confirm claim deduction" with the person, the BA firm, the monthly amount and the claim reference. If the BA pays the person directly you receive nothing – there is nothing to adjust.'),
  ...steps(['Open the email link, or the dashboard item "onboarding item(s) waiting for you", or the menu "BA claim deductions".', 'Check the payroll card: monthly amount (salary + employer PF/ESIC/gratuity) and claim reference.',
    'Set up the deduction in the BA claim process.', 'On the item "Finance confirms salary deduction in BA claims" click "Mark done" and note how it is set up (for example "Deduct from Jan-2027 claim, CLM-NGP"). HR cannot complete the onboarding until you do this.',
    'If the amount is wrong, ask HR to change it – HR records the change with a reason and you are asked to confirm again.']),
  ...img('30_finance_dashboard', 'Finance dashboard – deduction waiting for confirmation'), ...img('31_finance_confirm', 'Onboarding record – Finance confirms the deduction'),
  H1('5. Monthly adjustments (BA receivables)'), table(['Status', 'Meaning'], [['Committed', 'Crux payroll chosen; person not yet joined'], ['Recovering', 'Joined – deduct the monthly amount from each BA claim'],
    ['Closed', 'Recovery ended (person left / moved)'], ['Cancelled', 'Payroll changed to "paid by BA", onboarding cancelled or requisition cancelled']], [2.5, 6.5]),
  ...steps(['BA receivables → open the record of the person.', 'Record each adjustment against the BA claim (amount, claim reference, period).', 'Close the recovery when the person leaves or the deduction ends (reason required).',
    'If HR changes a person to "paid directly by the BA", you are emailed to stop the deduction and the recovery is cancelled. If you have already recorded adjustments, close the recovery first – the tool will not let HR cancel it.']),
  ...img('a17_receivables', 'BA receivables – salary-recovery records'),
  H1('6. Reports'), bl('Reports → BA salary recovery and receivables register (CSV / Excel), plus requisition, approval and TAT reports.'),
  note('The earlier BA hiring-fee features (fee per rate card, pause/resume, MIS, invoice-ready statements) are switched off and hidden. They return only if Admin switches on BA_HIRING_FEE_ENABLED after a management decision.'), ...support()
], true);

/* ======================= 5. BUSINESS ASSOCIATE ======================= */
const ba = doc('Business Associate User Guide', 'Raising a manpower requirement, accepting the undertaking, payroll and claim adjustment, partner onboarding and documents', 'Business Associate partner firms', [
  H1n('1. How it works for Business Associates'), warn('There is no hiring charge. Your request does not need Finance approval: your Crux Department Head approves it and you accept an undertaking online. When a person is selected, Crux HR records the payroll for that person – either on Crux payroll (the salary and employer PF/ESIC/gratuity are adjusted / deducted from your claims, confirmed by Crux Finance at the end) or paid directly by you (nothing is adjusted in your claims).'),
  ...map('pm1', 'End-to-end process'),
  table(['Step', 'Who', 'What happens'], [['1. Raise requirement', 'You (or a Crux branch for you)', 'Business Associate requirement form – position, people, location, needed-by date, BA details'],
    ['2. Approval', 'Crux Department Head', 'Approves, sends back or rejects – no Finance approval'], ['3. Undertaking', 'You', 'Accept online through the secure link (no fee)'],
    ['4. Recruitment', 'Crux HR', 'Sourcing, screening, interviews, offer – you follow the status online'], ['5. Payroll', 'Crux HR, with you', 'For each selected person: Crux payroll or paid directly by you'],
    ['6. Claims', 'Crux Finance', 'Crux payroll only: monthly amount adjusted / deducted from your claims from the joining date']], [2, 2.2, 4.8]),
  H2('Your responsibilities (RACI extract)'), raciKey(), raciTable(RACI.req.filter(r => /R|A|C/.test(r[7])).concat(RACI.doc.filter(r => /R|C/.test(r[7])))),
  H1('2. Signing in and your profile'), ...S.access('ba'),
  P('Keep My profile complete – firm name, registered address, your designation and GSTIN (or "Not registered"). These appear in your agreement and in the undertaking.'),
  H1('3. Raising a Business Associate requirement'), ...steps(['Dashboard → "+ Raise a hiring request". "Business Associate requirement" is already selected.',
    'Basics: kind of request (new position, replacement, more people, re-raise), department, position, how many people, work location, urgency and needed-by date.', 'Why: reason and a short justification.',
    'The role: what the person will do and main tasks ("✨ Suggest" can draft them).', 'Pay: the monthly salary range. The screen shows the approximate monthly amount that would be adjusted in your claims if the person is put on Crux payroll – the final amount is confirmed at onboarding.',
    'BA details: your firm and location are filled from your profile; enter the required-from date and the name and Google email of the person who will accept the undertaking.', 'Check & send. The Crux Department Head is emailed.']),
  ...img('32_ba_wizard_requirement', 'Step 1 – Business Associate requirement'),
  H1('4. Accepting the undertaking'), ...steps(['After Department Head approval you receive an email with a secure link (valid for 14 days).', 'Sign in with the same Google account the email was sent to and open the link.',
    'Read the undertaking: no fee; payroll confirmed at onboarding – Crux payroll (salary and employer costs adjusted in your claims) or paid directly by you (nothing adjusted). Type your name to accept. A PDF copy is kept.',
    'Crux HR starts recruitment. Follow the status in "My requisitions"; you are emailed at every step.']), ...S.track().slice(0, 4), ...S.statuses(),
  H1('5. Payroll and claims for the people hired'), ...map('pm6', 'Payroll decision and claim adjustment'),
  table(['Payroll', 'What it means for you'], [['Crux payroll', 'The person is employed and paid by Crux. The monthly amount (salary + employer PF/ESIC/gratuity) is adjusted / deducted from your claims from the joining date. Crux Finance confirms the deduction before onboarding is completed. Approve the person\'s attendance as agreed.'],
    ['Paid directly by you', 'You employ and pay the person. Nothing is adjusted in your claims and Crux Finance is not involved.'], ['Change later', 'Tell Crux HR; HR records the change with a reason and the claim adjustment starts or stops accordingly.']], [2.2, 6.8]),
  H1('6. Your partner onboarding (as a Business Associate firm)'), ...map('pm5b', 'Business Associate (partner firm) onboarding'), ...steps(['Open "Onboarding status".', 'KYC / business documents: upload PAN, GST certificate, cancelled cheque and address proof (PDF, Word, JPG or PNG up to 10 MB). HR verifies them.',
    'SOP and terms: read them and click "I acknowledge" (type your name).', 'Sign and return the agreement and annexures issued to you (section 7). HR verifies; Crux Admin gives the final approval.']),
  ...img('24_ba_onboarding', 'BA onboarding – upload and acknowledge'), table(['Status', 'Meaning'], ONB_ST, [2.6, 6]),
  H1('7. My documents'), bl('"My documents" lists documents issued to your firm – agreement, scope of work, SLA, terms annexure, undertaking. Download the PDF, sign, and return the signed copy to HR.'), bl('You see only your own firm\'s documents.'), ...img('23_ba_my_documents', 'My documents'),
  H1('8. Questions'), table(['Question', 'Answer'], [['Is there any hiring fee?', 'No. Crux does not charge Business Associates for hiring.'], ['Does Finance approve my request?', 'No. Only the Crux Department Head approves; you accept the undertaking.'],
    ['How much will be adjusted in my claims?', 'Only for persons on Crux payroll: the monthly amount HR records at onboarding (salary + employer PF/ESIC/gratuity), from the joining date.'],
    ['I did not get the undertaking link', 'Check spam; ask HR to resend it.'], ['I cannot see my onboarding', 'Sign in with the email registered with Crux for your firm.'], ['Upload refused', 'Use PDF, Word, JPG or PNG up to 10 MB.']], [3.5, 5.5]), ...support()
], true);

(async () => {
  const out = path.join(__dirname, 'out3'); fs.mkdirSync(out, { recursive: true });
  for (const [d, n] of [[manual, '1_Crux_HR_Process_Manual_SOP'], [hrm, '2_Crux_HR_Admin_Manual'], [br, '3_Crux_Branch_Department_Guide'], [fin, '4_Crux_Finance_Accounts_Guide'], [ba, '5_Crux_Business_Associate_Guide']])
    fs.writeFileSync(path.join(out, n + '.docx'), await Packer.toBuffer(d));
  console.log('done');
})();
