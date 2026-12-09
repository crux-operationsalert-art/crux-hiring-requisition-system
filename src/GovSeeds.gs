/**
 * GovSeeds.gs — first drafts for the Position Charter Library, built ONLY from Crux source documents:
 *  • BRANCH_MANAGER   ← "Key Results Area Document – Branch Manager, Tier 03" (April 2026; issued to the Bangalore BM 16-May-2026)
 *  • AVP_CCS          ← Offer letter (10-Nov-2026) and revised appointment letter draft (27-Nov-2026) for AVP – Corporate Communication & Strategies
 *  • EA_TO_MD         ← EA responsibilities and limits in the same offer letter (reusable additional-responsibility schedule)
 * Structure and governance approach follow the CAO Position Charter v1.0 (CRX/GOV/CHR/CAO/001).
 * Every draft is DRAFT until approved. Numeric targets and financial limits that are not in an approved record are
 * recorded as open points – never invented.
 */

/** The 23 standard sections every Position Charter carries (CAO charter structure). */
var CHARTER_SECTIONS = [
  ['1', 'Purpose and authority of this charter'], ['2', 'Definitions and interpretation'], ['3', 'Position identification'],
  ['4', 'Organisational context and positioning'], ['5', 'Position level and seniority'], ['6', 'Reporting relationship and organisational structure'],
  ['7', 'Role purpose and strategic objectives'], ['8', 'Functional ownership and detailed responsibilities'], ['9', 'Role boundaries and exclusions'],
  ['10', 'Decision rights and delegated authority'], ['11', 'Interdepartmental relationships'], ['12', 'Accountability framework'],
  ['13', 'Key performance areas and KPIs'], ['14', 'Reporting and management review responsibilities'], ['15', 'Governance and operating mechanism'],
  ['16', 'Required resources and organisational support'], ['17', 'Confidentiality, ethical standards and professional boundaries'],
  ['18', 'Conflict-of-interest and risk scenarios'], ['19', 'Escalation and issue-resolution framework'], ['20', 'Role changes, continuity and succession'],
  ['21', 'Implementation and review mechanism'], ['22', 'Core provisions'], ['23', 'Approval, effective date and acceptance']
];

/** Document precedence (stated in every charter and appointment pack). */
var DOC_PRECEDENCE_TEXT = 'Order of precedence: (1) applicable law; (2) the signed Appointment Letter and its signed annexures, including the approved Compensation Annexure; ' +
  '(3) the employee-specific Assignment / KRA Addendum; (4) the standard Position Charter for the designation; (5) Company policies and SOPs. A Position Charter or KRA addendum ' +
  'does not change designation, compensation, probation, notice period or any other contractual term; such changes are made only in writing by an authorised Company representative.';

var COMMON_SECTIONS_ = {
  '1': 'This Position Charter defines why the position exists, what it is accountable for, what it may decide and what it must escalate, how its performance is measured and how it works with the rest of Crux Risk Management Private Limited (the "Company"). It is a governance instrument issued under the authority of Management and applies to every person appointed to the designation. Employee-specific targets and additional responsibilities are recorded separately in an Assignment / KRA Addendum.\n' + DOC_PRECEDENCE_TEXT,
  '2': 'Charter – this document and its annexures. Addendum – the employee-specific Assignment / KRA Addendum. DoA – the Company\'s Delegation of Authority as notified by Management from time to time. KRA – Key Result Area. KPI – Key Performance Indicator. Baseline – the measured starting value of a KPI taken from the system of record. Working day – Monday to Saturday excluding Company holidays. Headings are for convenience; "including" means "including without limitation".',
  '17': 'The position holder protects all non-public information of the Company, its clients, partners and employees; uses it only for authorised work; follows the Information Security, Data Protection (DPDP Act 2023) and IT/AI usage policies; does not enter confidential, personal or client data into public AI tools without approval; and maintains professional, respectful conduct. Access granted for the role is used only for the role.',
  '18': 'The position holder discloses any actual, potential or perceived conflict of interest (clients, vendors, partners, competitors, relatives, outside work) to the reporting authority and HR before acting, and recuses from the decision. Gifts and hospitality are disclosed under the Company policy. Typical risk scenarios and the required response are listed in the annexure on escalation.',
  '20': 'The Company may revise responsibilities, scope or reporting in writing in response to business needs; contractual terms change only as stated in the precedence clause. On transfer, role change or separation the position holder completes a documented handover of records, relationships, open items, assets and access. The reporting authority keeps a named alternate who can cover the core responsibilities during absence.',
  '21': 'The charter is reviewed at least annually, and whenever the organisation structure, DoA or role scope changes. Each revision gets a new version number, effective date and approval; earlier versions are retained and the employee record shows which version applies. Baselines for KPIs are established from the systems of record within the first review cycle and targets are approved by the reporting authority before they are scored.',
  '22': 'Nothing in this charter creates a financial, hiring or disciplinary authority beyond the DoA; where an authority is mentioned without an approved DoA limit it is recorded as an open point and may not be exercised until the limit is notified.',
  '23': 'Approved by: ______ (Management) Date: ______. Effective date: as recorded in the Position Charter Library. Acceptance by the position holder is recorded in the employee\'s document register (version, date and method of acceptance).'
};

function charterDoc_(designation, department, level, specific, annexures, openPoints, sources) {
  const sections = CHARTER_SECTIONS.map(s => ({ no: s[0], title: s[1], body: specific[s[0]] || COMMON_SECTIONS_[s[0]] || '', status: specific[s[0]] || COMMON_SECTIONS_[s[0]] ? 'DRAFTED' : 'TO_DRAFT' }));
  return { designation: designation, department: department, level: level, sections: sections, annexures: annexures, open_points: openPoints, sources: sources };
}

/* ---------------- Branch Manager ---------------- */
var BM_KPIS_ = [
  // [KRA, KPI, measures, formula, data source, owner, frequency, weight (proposed, %)]
  ['Client Management', 'Branch revenue vs target', 'Branch revenue in the period against the approved target, by client', 'Revenue (period) ÷ approved target × 100', 'Live Zonewise Monthly Business Tracker / branch billing', 'Branch Manager; validated by MIS', 'Monthly', 15],
  ['Client Management', 'New business acquired', 'Value and volume of new mandates or new service lines with existing clients', 'Sum of first-month billing of new mandates; count of mandates', 'New mandate log kept by the BM; billing', 'Branch Manager', 'Monthly', 5],
  ['Client Management', 'Account activation rate', 'Share of mandated accounts active and billing in the month', 'Accounts billing in month ÷ mandated accounts × 100', 'Client portfolio review; billing', 'Branch Manager', 'Monthly', 5],
  ['Client Management', 'Revenue per active client (ARPU)', 'Average monthly revenue per active client', 'Revenue ÷ number of billing clients', 'Monthly billing data', 'Branch Manager', 'Monthly', 5],
  ['Collection & DSO', 'Branch DSO', 'Average days from service delivery to cash collection', '(Receivables ÷ billing for the period) × days in period', 'Collection sheet / receivables ageing (Finance)', 'Branch Manager with Finance', 'Monthly, trend weekly', 15],
  ['Collection & DSO', 'Aged receivables > 60 days', 'Value of invoices uncollected beyond 60 days', 'Sum of invoices with age > 60 days', 'Receivables ageing report (Finance)', 'Branch Manager', 'Monthly', 10],
  ['Budget Management', 'Actual vs budget variance', 'Branch expenditure against the approved budget', '(Actual − Budget) ÷ Budget × 100', 'Branch expense reconciliation; Finance', 'Branch Manager', 'Monthly', 10],
  ['Budget Management', 'Account & ledger reconciliation', 'Whether branch accounts are fully reconciled and audit-ready at month end', 'Reconciled and signed off by due date (Yes/No); open items count', 'Monthly reconciliation; quarterly audit score', 'Branch Manager; Finance validates', 'Monthly', 5],
  ['People & Culture', 'ORS score', 'Team readiness, engagement and alignment with operating standards', 'ORS assessment score', 'ORS assessment by BM and HR', 'BM with HR', 'Periodic (as scheduled by HR)', 5],
  ['People & Culture', 'Employee satisfaction (eSat)', 'Team satisfaction with work environment and management', 'eSat survey score', 'HR eSat survey', 'HR', 'As scheduled by HR', 5],
  ['People & Culture', 'Regrettable attrition rate', 'Share of exits classified as regrettable', 'Regrettable exits ÷ average headcount × 100', 'Exit classification by BM and HR', 'BM with HR', 'Monthly', 5],
  ['Branch Development', 'Branch P&L growth (year on year)', 'Growth in branch P&L versus the same period last year', '(P&L this period − P&L same period last year) ÷ last year × 100', 'Branch P&L (Finance)', 'Branch Manager', 'Quarterly', 10],
  ['Branch Development', 'Partner relationship score', 'Quality and productivity of each partner relationship', 'Structured partner review score', 'Quarterly partner review', 'Branch Manager', 'Quarterly', 5]
];
var BM_BEHAVIOURAL_ = [
  ['Leadership & people development', 'TL capability score; branch succession readiness', 'Quarterly calibration BM–ZM–HR; skip-level review'],
  ['Ownership without excuses', 'Forward-plan quality at reviews', 'ZM assessment at each monthly review'],
  ['Client-facing professionalism', 'Client complaint incidence (expected: zero attributable complaints)', 'Client feedback tracked by ZM; every complaint root-caused'],
  ['Integrity & ethical conduct', 'Financial audit score', 'Internal audit by Finance; material findings escalated to MD'],
  ['Composure & constructive conflict', 'Escalation style score', 'ZM assessment at monthly review']
];
function seedBranchManager_() {
  const kpiRows = BM_KPIS_.map(k => ({ kra: k[0], kpi: k[1], measures: k[2], formula: k[3], source: k[4], owner: k[5], frequency: k[6], weight_proposed: k[7],
    baseline: 'Pending – from the system of record for the branch', target: 'Pending – to be approved by the reporting authority', threshold: 'Pending', bands: '≥100% Exceeds · 90–99% Meets · 75–89% Partly meets · <75% Below (proposed bands; approve before scoring)', evidence: k[4] }));
  const specific = {
    '3': 'Designation: Branch Manager. Tier: 03 – Branch Accountability. Department: Branch Management / Operations. Reports to: Zonal Manager (per the April 2026 KRA document – to be verified against the current organisation chart). Direct reports: Team Leader and branch team. Base location: the branch to which the position holder is appointed (named in the Addendum).',
    '4': 'Crux provides due diligence, credit verification, document verification and allied risk services to banks and financial institutions through its Head Office, zones, branches, field teams and Business Associates. The Branch Manager is Crux at the branch: the branch\'s business, people, books and brand flow through this position, freeing the Zonal Manager from branch-level firefighting so that the zone can grow.',
    '5': 'Tier 03 – branch-level management position. People manager for the branch team. Management-level obligations (availability for escalations, fiduciary accountability, enhanced confidentiality) apply.',
    '6': 'Solid line to the Zonal Manager (to verify). Quarterly skip-level calibration with the AVP – Operations. Daily numbers to the Zonal Manager. Works with Finance (collections, reconciliation), HR (people, vacancies, eSat) and MIS (reporting).',
    '7': 'Purpose: own the complete branch P&L – grow client revenue, manage the team, keep the books clean and keep collections current – so that the Zonal Manager never has to intervene in branch-level issues.\nStrategic objectives: (1) grow the book; (2) money in the bank (DSO); (3) clean books, no surprises; (4) stable, engaged team; (5) a better, not just bigger, branch.\nCompany context (from the April 2026 KRA document, to be re-validated with Management before approval): mission – to be India\'s most trusted and scalable verification and risk-containment partner for financial institutions; the April 2026 document also states a growth vision and expansion objective which must be confirmed as current before being quoted in an approved charter.',
    '8': 'KRA 1 – Client Management ("grow the book"): activate dormant accounts, acquire new business, grow revenue and enhance accounts. Review: weekly client review with TL; monthly P&L walk with ZM.\nKRA 2 – Collection & DSO Management ("money in the bank"): own branch collections; keep DSO within target; work aged receivables; identify, escalate and resolve disputes early. Review: weekly collections status; monthly DSO review with ZM.\nKRA 3 – Budget Management ("clean books, no surprises"): track expenses against the approved budget; reconcile accounts and ledger monthly; keep the branch audit-ready. Review: monthly reconciliation and ZM review.\nKRA 4 – People & Culture ("stable team, high engagement"), co-owned with HR: monitor ORS, eSat and regrettable attrition; fill vacancies within agreed timelines. Review: weekly team pulse with TL; monthly eSat and attrition review.\nKRA 5 – Branch Development ("better, not just bigger"): grow branch P&L year on year; improve space, systems, processes and partnerships to handle higher volumes at sustained quality. Review: quarterly strategic review with ZM and AVP – Operations.',
    '9': 'Not within the position: client pricing or new client mandates (escalate); hiring of Team Leaders or specialist roles (escalate); termination of any employee (escalate); cross-zone client issues (escalate); any expenditure, commitment or authority beyond the approved DoA. The Team Leader runs daily operations; the Branch Manager runs the business.',
    '10': 'May decide: hiring of field executives within the approved band and budget; operational SLAs with branch-level clients; daily and weekly priorities of the branch team; verbal and written warnings up to executive level (through the HR process); branch infrastructure decisions within the approved budget; branch-level expenses up to ₹10,000.\nMust escalate: hiring of Team Leaders or specialist roles; expenses above ₹10,000; new client mandates or any pricing change; SLA breaches with material client impact; termination of any employee; cross-zone client issues.\nFinancial limit: branch-level expenses up to ₹10,000 per expense may be decided by the Branch Manager; expenses above ₹10,000 are escalated to the Zonal Manager (Branch Manager KRA of 16-May-2026, confirmed for carry-forward by the National Head – HR on 09-Dec-2026; the Delegation of Authority prevails when notified).',
    '11': 'Zonal Manager – line manager, daily/monthly reviews. Team Leader – runs daily operations, develops under the BM. Finance – collections, DSO, reconciliation, audit. HR – hiring, eSat, ORS, attrition, disciplinary process. MIS / CAO office – reporting standards and timelines. AVP – Operations – quarterly calibration. Clients and partners at branch level – relationship and SLA management within authority.',
    '12': 'Directly accountable for branch revenue, collections/DSO, budget discipline and reconciliation, branch team stability and branch development. Shared accountability with HR for people outcomes and with Finance for collection and audit outcomes. Not accountable for decisions reserved to the ZM, AVP or MD, but accountable for escalating them in time.',
    '13': 'Five functional KRAs with thirteen KPIs (Annexure – KPI matrix) and five behavioural standards with six behavioural KPIs. Weights shown are proposals for approval. Numeric baselines and targets are taken from the branch systems of record and approved by the reporting authority before scoring; until then the KPI is "pending baseline" but active.',
    '14': 'Daily – branch numbers to ZM, top issue flagged. Weekly – client and people review with TL; issue resolution and pipeline update with ZM. Monthly – full KRA review with ZM scored on all five KRAs; P&L walkthrough; collections and budget status. Quarterly – skip-level calibration with AVP – Operations; development and succession; forward plan.',
    '15': 'Operates through the review calendar above, the branch MIS submitted to the CAO/MIS standard, the new-mandate log, the receivables ageing report, the monthly reconciliation sign-off and the HR people review.',
    '16': 'Approved branch budget; access to branch MIS, billing and collection data; HR support for hiring and people processes; Finance support for reconciliation and audit; Team Leader capacity.',
    '19': 'Level 1 – Team Leader / branch team; Level 2 – Branch Manager; Level 3 – Zonal Manager; Level 4 – AVP – Operations; Level 5 – MD. Integrity concerns are escalated immediately to AVP and MD. Client complaints are documented and root-caused at the next monthly review.'
  };
  const annexures = [
    { title: 'Annexure A – Authority and decision-rights matrix', rows: [['Decision', 'Branch Manager', 'Escalate to'], ['Hiring of field executives within approved band/budget', 'Decide', '—'], ['Hiring of TL / specialist roles', 'Recommend', 'ZM / HR'],
      ['Branch-level expense', 'Decide up to ₹10,000 per expense', 'ZM above ₹10,000'], ['New client mandate / pricing change', 'Recommend', 'ZM / AVP'], ['SLA with branch-level client', 'Decide', 'ZM if material breach'],
      ['Warnings up to executive level', 'Decide through HR process', 'HR'], ['Termination', 'Recommend', 'ZM / HR / MD per DoA'], ['Branch infrastructure within budget', 'Decide', 'ZM if unbudgeted']] },
    { title: 'Annexure B – KPI and performance measurement matrix', kpis: kpiRows, behavioural: BM_BEHAVIOURAL_ },
    { title: 'Annexure C – Review and reporting calendar', rows: [['Rhythm', 'What happens', 'With whom'], ['Daily', 'Branch numbers; top issue', 'Zonal Manager'], ['Weekly', 'Client & people review; issues & pipeline', 'TL + ZM'], ['Monthly', 'Full KRA review; P&L; collections; budget', 'ZM'], ['Quarterly', 'Skip-level calibration; succession; forward plan', 'ZM + AVP – Operations']] },
    { title: 'Annexure D – What winning looks like', text: 'The branch hits its target without the Zonal Manager intervening. Books are clean, people are stable, collections are current and clients renew. New mandates come in because the branch has earned them through consistent delivery.' }
  ];
  const open = [
    { key: 'BM_REPORTS_TO', text: 'Confirm the reporting line (Zonal Manager per April 2026 document) and the named Zonal Manager for each branch against the current organisation chart.' },
    { key: 'BM_DOA_10000', text: 'The ₹10,000 branch expense limit in the April 2026 KRA document must be verified against the current Delegation of Authority before it appears in an approved charter. The CAO charter (02-Dec-2026) states that financial limits come only from the DoA notified by Management.' },
    { key: 'BM_TARGETS', text: 'The April 2026 document carries no numeric targets. Baselines and targets must come from the branch MIS (revenue, collections/DSO, TAT, quality, expenses, productivity, team size) and be approved by the reporting authority.' },
    { key: 'BM_VISION', text: 'The April 2026 vision/objective figures (₹14 Cr → ₹140 Cr in 24 months; 12 zones and 60+ branches by Q4 FY2027) must be confirmed as current by Management before being quoted.' },
    { key: 'BM_LEGAL_TERMS', text: 'Legal review required before re-use of the April 2026 terms: 12-month post-employment non-solicitation, transfer consent "by acceptance of this document", "personal risk / misconduct" wording on authority limits, F&F conditional on handover, and exclusive Thane jurisdiction. These are not carried into the charter.' }
  ];
  return charterDoc_('Branch Manager', 'Branch Management', 'Tier 03 – Branch Accountability', specific, annexures, open,
    ['Key Results Area Document – Branch Manager, Tier 03 (April 2026; issued 16-May-2026)', 'CAO Position Charter v1.0 – structure and governance approach']);
}

/* ---------------- AVP – Corporate Communication & Strategies ---------------- */
var AVP_KRAS_ = [
  ['Communication strategy and internal communication', 'Develop communication plans, messaging frameworks and calendars; coordinate leadership announcements and employee updates.', 'Approved plan; on-time delivery; consistent messaging'],
  ['Brand, content and campaigns', 'Maintain brand standards; coordinate content, presentations, campaigns, case studies, newsletters and corporate materials.', 'Brand compliance; content quality; approval and calendar adherence'],
  ['Digital presence and reputation', 'Coordinate the Company website and official social channels, planned updates, engagement monitoring and issue escalation.', 'Content calendar; reach/engagement reporting; timely escalation'],
  ['Corporate strategy support', 'Support management-assigned initiatives through research, strategic presentations, action tracking and management updates.', 'Milestone delivery; quality of analysis; timely escalation'],
  ['Stakeholder coordination', 'Coordinate with management, HR, operations, BI, branches, partners, clients and external agencies for authorised communication.', 'Responsiveness; closure of requests; documented approvals'],
  ['Governance, approvals and reporting', 'Maintain drafts, approval trails, publication records, content repositories and periodic activity reports.', 'Audit trail; on-time reporting; policy compliance']
];
var AVP_KPIS_ = [
  ['Communication strategy and internal communication', 'Communication calendar adherence', 'Planned items delivered on the approved date ÷ planned items × 100', 'Communication calendar', 'Monthly', 15],
  ['Communication strategy and internal communication', 'Approved annual/quarterly communication plan in place', 'Plan approved by the reporting authority by the agreed date (Yes/No)', 'Approval record', 'Quarterly', 5],
  ['Brand, content and campaigns', 'Brand compliance of published material', 'Items passing brand checklist ÷ items published × 100', 'Publication register with checklist', 'Monthly', 10],
  ['Brand, content and campaigns', 'Campaign delivery against plan', 'Campaign milestones on time ÷ milestones due × 100', 'Campaign tracker', 'Monthly', 10],
  ['Digital presence and reputation', 'Planned digital updates published', 'Posts/updates published as per calendar ÷ planned × 100', 'Social/website calendar', 'Monthly', 10],
  ['Digital presence and reputation', 'Reputation-issue escalation time', 'Hours from detection to escalation to the approver (target per policy)', 'Escalation log', 'Monthly', 5],
  ['Corporate strategy support', 'Assigned initiative milestones on time', 'Milestones achieved on time ÷ due × 100', 'Management action / initiative tracker', 'Monthly', 15],
  ['Stakeholder coordination', 'Request closure within agreed time', 'Requests closed in agreed time ÷ requests received × 100', 'Request tracker', 'Monthly', 10],
  ['Governance, approvals and reporting', 'External items with documented prior approval', 'Items with approval on file ÷ external items published × 100 (expected 100%)', 'Approval trail', 'Monthly', 15],
  ['Governance, approvals and reporting', 'Activity report on time', 'Reports submitted by the due date ÷ reports due × 100', 'Report register', 'Monthly', 5]
];
function seedAvpCcs_() {
  const kpiRows = AVP_KPIS_.map(k => ({ kra: k[0], kpi: k[1], measures: k[1], formula: k[2], source: k[3], owner: 'AVP – Corporate Communication & Strategies', frequency: k[4], weight_proposed: k[5],
    baseline: 'Pending – first review cycle', target: 'Pending – to be agreed with the reporting authority', threshold: 'Pending', bands: 'Proposed bands to be approved before scoring', evidence: k[3] }));
  const specific = {
    '3': 'Designation: AVP – Corporate Communication & Strategies. Department: Corporate Communication & Strategies. Reports to: the Managing Director, or another officer formally designated by the Company. Base location: Company office, Thane (as per the appointment documents). Employment: full-time.',
    '4': 'The position leads and coordinates the Company\'s corporate communication, brand positioning, internal and external messaging, digital presence and assigned strategic initiatives, ensuring consistent, accurate and approved communication across the Company.',
    '5': 'Senior management (AVP). Function head for Corporate Communication & Strategies.',
    '6': 'Solid line to the Managing Director (or officer formally designated). Works with management, HR, operations, Business Intelligence, branches, partners, clients and external agencies for authorised communication.',
    '7': 'Purpose: to lead and coordinate the Company\'s corporate communication, brand positioning, internal and external messaging, digital presence and assigned strategic initiatives, while supporting leadership with structured research, communication planning, strategic presentations and execution tracking.',
    '8': AVP_KRAS_.map((k, i) => 'KRA ' + (i + 1) + ' – ' + k[0] + ': ' + k[1] + ' Indicative measures: ' + k[2] + '.').join('\n'),
    '9': 'The position does not publish, issue or commit the Company externally without the required written approval; does not sign contracts, approve procurement or expenditure, or make commercial changes or binding client/partner promises without separate written delegation. Legal, regulatory, cyber, client-complaint and crisis matters are escalated immediately.',
    '10': 'May decide: drafting, recommending and coordinating communication and strategy materials within the approved scope; scheduling within the approved communication calendar.\nRequires prior written approval: any press release, media comment, external post, client publication, case study or sensitive announcement (per the Company approval matrix).\nNo authority (without separate written delegation): contract signing, procurement approval, expenditure commitment, commercial change, binding client/partner promise.\nFinancial limit: none delegated (no DoA limit recorded).',
    '11': 'Managing Director – reporting authority and approver per approval matrix. HR – internal communication on people matters. Operations / branches – content and case studies. Business Intelligence – data for strategy work. Legal & Compliance – sensitive matters. External agencies – only under authorised engagement.',
    '12': 'Directly accountable for the communication calendar, brand consistency, approval trail, digital presence and assigned strategy-support deliverables. Shared accountability with functions that own the underlying information. Not accountable for decisions reserved to Management, but accountable for escalating them in time.',
    '13': 'Six KRAs with ten KPIs (Annexure – KPI matrix). Weights are proposals. Targets, timelines and output volumes are agreed in the individual scorecard with the reporting manager; reviewed monthly, quarterly and at the 100-business-day probation review.',
    '14': 'Maintain a documented communication calendar and approval trail with owners, target dates, versions and approval status; provide agreed progress reports; escalate delays, risks or sensitive matters promptly. Monthly and quarterly review with the reporting authority.',
    '15': 'Operates through the communication calendar, the publication register and approval trail, the content repository, and the management action/initiative tracker.',
    '16': 'Access to official brand assets, website and social-channel administration as authorised, approval matrix, management calendar for announcements, and agency support where approved.',
    '19': 'Communication or reputation issue → reporting authority immediately; legal/regulatory/cyber/client-complaint/crisis matters → reporting authority and Legal & Compliance immediately; unresolved inter-departmental matters → reporting authority.'
  };
  const annexures = [
    { title: 'Annexure A – Authority and approval boundaries', rows: [['Area', 'Rule'], ['Drafting and coordination', 'May draft, recommend and coordinate within the approved role scope'], ['External communication', 'Prior written approval before any press release, media comment, external post, client publication or sensitive announcement'],
      ['Commercial / financial', 'No contract, procurement, expenditure, commercial change or binding promise without separate written delegation'], ['Escalation and account ownership', 'Escalate legal, regulatory, cyber, client-complaint or crisis matters immediately; official accounts, domains, assets and credentials remain Company property']] },
    { title: 'Annexure B – KPI and performance measurement matrix', kpis: kpiRows, behavioural: [['Integrity & confidentiality', 'Zero unapproved external publication; zero confidentiality breach', 'Approval trail audit'], ['Professional communication', 'Quality of drafts and stakeholder feedback', 'Reporting authority assessment'], ['Ownership & follow-through', 'Open items closed by agreed dates', 'Tracker review']] }
  ];
  const open = [
    { key: 'AVP_TARGETS', text: 'Targets, output volumes and review frequency are to be agreed in the individual scorecard (the appointment draft leaves them blank).' },
    { key: 'AVP_APPROVAL_MATRIX', text: 'The Company communication approval matrix referred to in the appointment documents must be attached or referenced by version.' }
  ];
  return charterDoc_('AVP – Corporate Communication & Strategies', 'Corporate Communication & Strategies', 'Senior management – AVP', specific, annexures, open,
    ['Offer of Employment draft (10-Nov-2026)', 'Revised Appointment Letter draft (27-Nov-2026) – Annexure B', 'CAO Position Charter v1.0 – structure']);
}

/* ---------------- Additional responsibility schedule: Executive Assistant to the MD ---------------- */
var EA_RESPONSIBILITIES_ = [
  ['Executive calendar and appointments', 'Manage and coordinate the executive calendar, appointments, reminders and scheduling priorities.'],
  ['Meetings – scheduling, preparation and coordination', 'Schedule meetings; coordinate logistics; ensure papers reach participants in time.'],
  ['Agendas, briefing notes, presentations and reports', 'Prepare and collate agendas, briefing notes, presentations, reports and background material.'],
  ['Decision records and action trackers', 'Record key decisions and maintain action-point / follow-up trackers.'],
  ['Stakeholder coordination', 'Coordinate with department heads, employees, branches, partners and other stakeholders on matters assigned by the MD.'],
  ['Correspondence and information flow', 'Manage assigned correspondence, documents and information flow; route requests to the right person and bring items to the MD\'s attention in time.'],
  ['Travel, visits and meeting arrangements', 'Coordinate travel, visits and executive meeting arrangements as instructed.'],
  ['Confidentiality and priority management', 'Exercise discretion and strict confidentiality over schedules, communications, documents and management information.']
];
var EA_KPIS_ = [
  ['Calendar accuracy', 'Meetings without scheduling conflict or miss ÷ meetings scheduled × 100', 'Calendar log', 'Monthly'],
  ['Meeting readiness', 'Meetings with agenda/papers shared by the agreed lead time ÷ meetings × 100', 'Meeting folder', 'Monthly'],
  ['Action-tracker closure', 'Actions followed up and closed or escalated by due date ÷ actions due × 100', 'Management action tracker', 'Weekly'],
  ['Turnaround on assigned correspondence', 'Items routed/responded within agreed time ÷ items × 100', 'Correspondence register', 'Monthly'],
  ['Confidentiality', 'Zero confidentiality breaches', 'Incident register', 'Ongoing']
];
var EA_LIMITS_TEXT = 'Without specific written authorisation the position holder shall NOT: independently approve expenditure; make commitments or representations on behalf of the Company or the Managing Director; issue instructions on behalf of the Managing Director; sign documents; or communicate an official management decision.';
function seedEaSchedule_() {
  const specific = {
    '3': 'Schedule: Executive Assistant to the Managing Director – ADDITIONAL RESPONSIBILITY. This is not a designation. It is assigned in addition to the holder\'s primary designation and does not change designation, grade or compensation.',
    '6': 'For EA matters the holder works to the Managing Director. The primary reporting line of the holder\'s designation is unchanged.',
    '7': 'Purpose: to give the Managing Director reliable calendar, meeting, information-flow and follow-up support so that management time is used on decisions, and nothing assigned is lost or late.',
    '8': EA_RESPONSIBILITIES_.map((r, i) => (i + 1) + '. ' + r[0] + ' – ' + r[1]).join('\n'),
    '9': EA_LIMITS_TEXT,
    '10': 'Decision rights: none beyond scheduling within instructions. ' + EA_LIMITS_TEXT,
    '13': 'Separate EA portfolio KPIs (Annexure). Scored separately and combined with the primary portfolio in one consolidated performance view using the time/priority split validated by the Managing Director.',
    '17': 'Strict confidentiality over executive schedules, communications, documents and management information; no forwarding or sharing outside the instruction; no storage on personal devices or accounts.',
    '4': 'The schedule sits in the Office of the Managing Director. It supports the MD\'s calendar, meetings, information flow and follow-up across departments, branches and external stakeholders, alongside the holder\'s primary portfolio.',
    '5': 'Not a separate level or grade. The holder keeps the level and seniority of the primary designation; this schedule adds responsibilities only.',
    '11': 'Works with all department heads, the CAO\'s office, HR, Finance, branches and external stakeholders to schedule, collect papers and follow up on actions assigned by the MD. Requests for decisions are routed to the MD or the responsible head, never decided by the holder.',
    '12': 'Accountable for: accurate calendar, meeting readiness, complete decision records and timely follow-up of actions. Not accountable for the decisions themselves, which remain with the MD and the responsible heads.',
    '14': 'Maintains the MD\'s action tracker and shares a weekly status of open actions with the MD; flags overdue items to the MD and the responsible owner.',
    '15': 'Works within the instructions of the MD, the Company Policy and the limits in section 9. Meeting papers and decision records are kept in the Company\'s approved systems.',
    '16': 'Access to the MD\'s calendar and approved shared folders; IT systems; coordination support from department heads.',
    '19': 'Priority conflicts with the primary portfolio, and any request for a decision or commitment on the MD\'s behalf, are escalated to the MD the same day. Confidentiality concerns go to the MD and HR.',
    '18': 'Typical conflicts: a stakeholder asks for a decision or commitment "on behalf of" the MD (refer to the MD); access to sensitive information about colleagues (use only for the assignment); priority clash with the primary portfolio (raise with the MD; follow the validated priority rule).'
  };
  const annexures = [{ title: 'Annexure – EA portfolio KPIs', kpis: EA_KPIS_.map(k => ({ kra: 'Executive Assistant to the MD', kpi: k[0], measures: k[0], formula: k[1], source: k[2], owner: 'Position holder', frequency: k[3], weight_proposed: '',
    baseline: 'Pending – first review cycle', target: 'Pending – agreed with the MD', threshold: 'Pending', bands: 'To be approved', evidence: k[2] })) }];
  const open = [{ key: 'EA_TIME_SPLIT', text: 'Time allocation and priority between the primary portfolio and the EA responsibility are proposed in the employee Addendum and must be validated by the Managing Director.' }];
  const d = charterDoc_('Executive Assistant to the Managing Director (additional responsibility)', 'Office of the Managing Director', 'Additional responsibility schedule', specific, annexures, open,
    ['Offer of Employment draft (10-Nov-2026) – EA responsibilities and limits']);
  d.kind = 'ADDITIONAL_RESPONSIBILITY';
  return d;
}

/** The documents in an employee package. audience: EMPLOYEE | INTERNAL. kind: TEMPLATE (Doc Centre) | CHARTER | ADDENDUM | SALARY | GENERATED */
