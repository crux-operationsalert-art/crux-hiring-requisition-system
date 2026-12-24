/**
 * DocSeeds.gs — catalogue of HR document types, field definitions, starter templates, PROPOSED clause wording and
 * onboarding checklists for the HR Document Centre (v2.0).
 *
 * IMPORTANT: every seeded template and clause is created with status PROPOSED. Nothing can be issued from a PROPOSED
 * template or with a PROPOSED clause: Admin must review (and replace with Crux's approved wording where it exists) and approve.
 */

/** Document types. [key, library, label, default signatories, AI sections] */
var DOC_TYPES = [
  ['JD', 'EMPLOYEE', 'Job Description', '', 'jd'],
  ['KRA_KPI', 'EMPLOYEE', 'Key Result Areas & KPIs', 'COMPANY,EMPLOYEE', 'kra_kpi'],
  ['ROLES_RESP', 'EMPLOYEE', 'Roles and Responsibilities', 'COMPANY,EMPLOYEE', 'responsibilities'],
  ['OFFER_LETTER', 'EMPLOYEE', 'Offer Letter', 'COMPANY,CANDIDATE', ''],
  ['APPOINTMENT_LETTER', 'EMPLOYEE', 'Appointment Letter', 'COMPANY,EMPLOYEE', ''],
  ['COMP_ANNEXURE', 'EMPLOYEE', 'Compensation Annexure', 'COMPANY,EMPLOYEE', ''],
  ['SOP', 'EMPLOYEE', 'Standard Operating Procedure', '', 'sop'],
  ['CODE_OF_CONDUCT_ACK', 'EMPLOYEE', 'Code of Conduct – Acknowledgement', 'EMPLOYEE', ''],
  ['POLICY_ACK', 'EMPLOYEE', 'HR Policies – Acknowledgement Form', 'EMPLOYEE', ''],
  ['JOINING_CHECKLIST', 'EMPLOYEE', 'Joining & Onboarding Checklist', 'EMPLOYEE', 'checklist'],
  ['PROBATION_CONFIRMATION', 'EMPLOYEE', 'Confirmation of Employment (Probation)', 'COMPANY,EMPLOYEE', ''],
  ['PERFORMANCE_REVIEW', 'EMPLOYEE', 'Performance Review Form', 'COMPANY,EMPLOYEE', 'review'],
  ['WARNING_LETTER', 'EMPLOYEE', 'Warning Letter', 'COMPANY,EMPLOYEE', ''],
  ['PIP', 'EMPLOYEE', 'Performance Improvement Plan', 'COMPANY,EMPLOYEE', 'pip'],
  ['TRANSFER_LETTER', 'EMPLOYEE', 'Transfer Letter', 'COMPANY,EMPLOYEE', ''],
  ['PROMOTION_LETTER', 'EMPLOYEE', 'Promotion Letter', 'COMPANY,EMPLOYEE', ''],
  ['ROLE_CHANGE_LETTER', 'EMPLOYEE', 'Role Change Letter', 'COMPANY,EMPLOYEE', 'responsibilities'],
  ['OTHER_EMPLOYEE', 'EMPLOYEE', 'Other HR document', 'COMPANY', 'custom'],
  ['BA_AGREEMENT', 'BA', 'Business Associate / Partner Agreement', 'COMPANY,BA', 'scope'],
  ['BA_ENGAGEMENT_LETTER', 'BA', 'Business Associate Engagement Communication', 'COMPANY,BA', ''],
  ['BA_SCOPE_OF_WORK', 'BA', 'Scope of Work', 'COMPANY,BA', 'scope'],
  ['BA_ROLES_RESP', 'BA', 'BA Roles and Responsibilities', 'COMPANY,BA', 'responsibilities'],
  ['BA_COMMERCIAL_ANNEXURE', 'BA', 'Commercial Terms & Fee Annexure', 'COMPANY,BA', ''],
  ['BA_SLA', 'BA', 'Service Level Agreement', 'COMPANY,BA', 'sla'],
  ['BA_SOP', 'BA', 'BA Operational SOP', 'BA', 'sop'],
  ['BA_UNDERTAKING_DECL', 'BA', 'Undertaking & Declarations', 'BA', ''],
  ['BA_KYC_CHECKLIST', 'BA', 'KYC & Business Onboarding Checklist', 'BA', 'checklist'],
  ['BA_HANDOVER', 'BA', 'Location & Operational Handover', 'COMPANY,BA', 'checklist'],
  ['OTHER_BA', 'BA', 'Other Business Associate document', 'COMPANY,BA', 'custom']
];

/** Joining documents no longer made here (HR decision, 25-Dec-2026): new joiners get the appointment letter, the role's KRAs and KPIs
 *  and the policies from CRUX Policy. Documents already made from these templates stay on record. */
var DOC_TYPES_RETIRED_ = ['APPOINTMENT_LETTER', 'COMP_ANNEXURE', 'KRA_KPI', 'POLICY_ACK', 'CODE_OF_CONDUCT_ACK'];
function docTypeLive_(key) { return DOC_TYPES_RETIRED_.indexOf(key) < 0; }

/**
 * Field definitions: key → [label, type, group]. type: text|date|number|textarea|money|list.
 * Values come from verified records (requisition, onboarding record, BA profile) and are edited only through the
 * fields form (audited) — never from AI.
 */
var DOC_FIELDS = {
  'emp.name': ['Employee / candidate full name', 'text', 'Employee'], 'emp.address': ['Employee address', 'textarea', 'Employee'],
  'emp.email': ['Employee email', 'text', 'Employee'], 'emp.mobile': ['Employee mobile', 'text', 'Employee'], 'emp.code': ['Employee code', 'text', 'Employee'],
  'role.designation': ['Designation', 'text', 'Role'], 'role.department': ['Department', 'text', 'Role'], 'role.location': ['Work location', 'text', 'Role'],
  'role.reporting_to': ['Reports to (designation)', 'text', 'Role'], 'role.employment_type': ['Employment type', 'text', 'Role'], 'role.shift': ['Shift / working hours', 'text', 'Role'],
  'terms.joining_date': ['Date of joining', 'date', 'Terms'], 'terms.offer_valid_till': ['Offer valid till', 'date', 'Terms'],
  'terms.gross_monthly': ['Gross salary per month (₹)', 'money', 'Terms'], 'terms.ctc_annual': ['Annual CTC (₹)', 'money', 'Terms'],
  'terms.probation_months': ['Probation (months)', 'number', 'Terms'], 'terms.notice_days': ['Notice period (days)', 'number', 'Terms'],
  'terms.effective_date': ['Effective date', 'date', 'Terms'], 'terms.new_designation': ['New designation', 'text', 'Terms'],
  'terms.new_location': ['New location', 'text', 'Terms'], 'terms.new_department': ['New department', 'text', 'Terms'],
  'terms.prev_designation': ['Previous designation', 'text', 'Terms'], 'terms.prev_location': ['Previous location', 'text', 'Terms'],
  'terms.review_period': ['Review period', 'text', 'Terms'], 'terms.reason': ['Reason / facts (as recorded by HR)', 'textarea', 'Terms'],
  'terms.pip_duration': ['PIP duration', 'text', 'Terms'], 'terms.review_by': ['Reviewer (designation)', 'text', 'Terms'],
  'comp.components': ['Compensation components', 'list', 'Compensation'],
  'ba.firm': ['BA firm / legal name', 'text', 'Business Associate'], 'ba.code': ['BA code', 'text', 'Business Associate'],
  'ba.address': ['BA registered address', 'textarea', 'Business Associate'], 'ba.gstin': ['BA GSTIN (write "Not registered" if none)', 'text', 'Business Associate'],
  'ba.signatory_name': ['BA authorised signatory', 'text', 'Business Associate'], 'ba.signatory_designation': ['BA signatory designation', 'text', 'Business Associate'],
  'ba.email': ['BA email', 'text', 'Business Associate'], 'ba.mobile': ['BA mobile', 'text', 'Business Associate'],
  'ba.location': ['BA location / unit', 'text', 'Business Associate'], 'ba.territory': ['Territory / area of operation', 'textarea', 'Business Associate'],
  'ba.commencement_date': ['Commencement date', 'date', 'Business Associate'], 'ba.term_months': ['Term (months)', 'number', 'Business Associate'],
  'ba.notice_days': ['Termination notice (days)', 'number', 'Business Associate'], 'ba.non_solicit_months': ['Non-solicitation period after term (months)', 'number', 'Business Associate'],
  'custom.subject': ['Subject / title', 'text', 'Document'], 'custom.notes': ['HR notes / instructions for AI (no personal data)', 'textarea', 'Document']
};

/* ---------- starter template bodies (PROPOSED) ---------- */
const T_EMP_HEAD_ = 'Ref: {{doc.ref}}\nDate: {{doc.date}}\n\n';
var TEMPLATE_SEED = {
  JD: ['# Job Description – {{role.designation}}\n\n| Item | Details |\n|---|---|\n| Designation | {{role.designation}} |\n| Department | {{role.department}} |\n| Location | {{role.location}} |\n| Reports to | {{role.reporting_to}} |\n| Employment type | {{role.employment_type}} |\n\n{{ai.jd}}',
    'role.designation,role.department,role.location,role.reporting_to,role.employment_type', ''],
  KRA_KPI: [T_EMP_HEAD_ + '# Key Result Areas & Key Performance Indicators\n\n| Employee | {{emp.name}} |\n| Designation | {{role.designation}} |\n| Department | {{role.department}} |\n| Location | {{role.location}} |\n| Review period | {{terms.review_period}} |\n\n{{ai.kra_kpi}}\n\n## Review\nKRAs and KPIs are reviewed with the reporting manager at the end of each review period. Targets may be revised in writing by the Company.\n\n[[SIGN:COMPANY,EMPLOYEE]]',
    'emp.name,role.designation,role.department,role.location,terms.review_period', ''],
  ROLES_RESP: [T_EMP_HEAD_ + '# Roles and Responsibilities\n\n| Employee | {{emp.name}} |\n| Designation | {{role.designation}} |\n| Department | {{role.department}} |\n| Reports to | {{role.reporting_to}} |\n\n{{ai.responsibilities}}\n\n[[ACK:EMPLOYEE]]',
    'emp.name,role.designation,role.department,role.reporting_to', ''],
  OFFER_LETTER: [T_EMP_HEAD_ + '**{{emp.name}}**\n{{emp.address}}\n\n# Offer of Employment\n\nDear {{emp.name}},\n\nWith reference to your application and the subsequent discussions, we are pleased to offer you the position of **{{role.designation}}** in the **{{role.department}}** department of {{company.legal_name}} at **{{role.location}}**, on the terms below.\n\n| Item | Details |\n|---|---|\n| Designation | {{role.designation}} |\n| Location | {{role.location}} |\n| Reporting to | {{role.reporting_to}} |\n| Employment type | {{role.employment_type}} |\n| Date of joining | {{terms.joining_date}} |\n| Gross salary | ₹ {{terms.gross_monthly}} per month |\n| Annual CTC | ₹ {{terms.ctc_annual}} |\n\nThe detailed break-up of your compensation will be given in the Compensation Annexure.\n\n[[CLAUSE:OFFER_CONDITIONS]]\n\n[[CLAUSE:BACKGROUND_VERIFICATION]]\n\nOn joining, your employment will be governed by the Letter of Appointment and the Company\'s policies.\n\nThis offer is valid till **{{terms.offer_valid_till}}**. Please sign and return a copy of this letter as your acceptance.\n\nWe look forward to welcoming you to {{company.brand}}.\n\n[[SIGN:COMPANY,CANDIDATE]]',
    'emp.name,emp.address,role.designation,role.department,role.location,role.reporting_to,role.employment_type,terms.joining_date,terms.gross_monthly,terms.ctc_annual,terms.offer_valid_till', 'OFFER_CONDITIONS,BACKGROUND_VERIFICATION'],
  APPOINTMENT_LETTER: [T_EMP_HEAD_ + '**{{emp.name}}**\n{{emp.address}}\n\n# Letter of Appointment\n\nDear {{emp.name}},\n\nFurther to your acceptance of our offer, we are pleased to appoint you as **{{role.designation}}** in the **{{role.department}}** department of {{company.legal_name}} with effect from **{{terms.joining_date}}**, on the following terms and conditions.\n\n## 1. Place of work\nYour place of work will be **{{role.location}}**. Your working hours will be {{role.shift}}.\n\n[[CLAUSE:TRANSFERABILITY]]\n\n## 2. Compensation\nYour gross salary will be ₹ {{terms.gross_monthly}} per month (annual CTC ₹ {{terms.ctc_annual}}), as detailed in the Compensation Annexure, subject to statutory deductions.\n\n[[CLAUSE:STATUTORY_BENEFITS]]\n\n## 3. Probation\n[[CLAUSE:PROBATION]]\n\n## 4. Notice period\n[[CLAUSE:NOTICE_PERIOD]]\n\n## 5. Confidentiality\n[[CLAUSE:CONFIDENTIALITY]]\n\n## 6. Data protection\n[[CLAUSE:DATA_PROTECTION]]\n\n## 7. Code of conduct and policies\n[[CLAUSE:CODE_OF_CONDUCT]]\n\n## 8. Termination\n[[CLAUSE:TERMINATION]]\n\n## 9. Governing law\n[[CLAUSE:GOVERNING_LAW]]\n\nPlease sign the duplicate copy of this letter in token of your acceptance.\n\n[[SIGN:COMPANY,EMPLOYEE]]',
    'emp.name,emp.address,role.designation,role.department,role.location,role.shift,terms.joining_date,terms.gross_monthly,terms.ctc_annual,terms.probation_months,terms.notice_days', 'TRANSFERABILITY,STATUTORY_BENEFITS,PROBATION,NOTICE_PERIOD,CONFIDENTIALITY,DATA_PROTECTION,CODE_OF_CONDUCT,TERMINATION,GOVERNING_LAW'],
  COMP_ANNEXURE: [T_EMP_HEAD_ + '# Compensation Annexure\n\n| Employee | {{emp.name}} |\n| Designation | {{role.designation}} |\n| Location | {{role.location}} |\n| Effective from | {{terms.joining_date}} |\n\n{{table.compensation}}\n\nStatutory contributions and deductions are as per applicable law and may change with statutory revisions. Variable pay, if any, is governed by the applicable policy.\n\n[[SIGN:COMPANY,EMPLOYEE]]',
    'emp.name,role.designation,role.location,terms.joining_date,comp.components', ''],
  SOP: ['# Standard Operating Procedure – {{custom.subject}}\n\n| Item | Details |\n|---|---|\n| Department | {{role.department}} |\n| Applies to | {{role.designation}} |\n| Effective date | {{terms.effective_date}} |\n| Document ref | {{doc.ref}} |\n\n{{ai.sop}}',
    'custom.subject,role.department,role.designation,terms.effective_date', ''],
  CODE_OF_CONDUCT_ACK: [T_EMP_HEAD_ + '# Code of Conduct – Employee Acknowledgement\n\nI, **{{emp.name}}** ({{role.designation}}, {{role.location}}), confirm that I have received, read and understood the Code of Conduct of {{company.legal_name}}.\n\n[[CLAUSE:CODE_OF_CONDUCT]]\n\nI agree to abide by the Code of Conduct and understand that a breach may lead to disciplinary action.\n\n[[ACK:EMPLOYEE]]',
    'emp.name,role.designation,role.location', 'CODE_OF_CONDUCT'],
  POLICY_ACK: [T_EMP_HEAD_ + '# HR Policies – Acknowledgement\n\nI, **{{emp.name}}** ({{role.designation}}), confirm that I have received and read the HR policies of {{company.legal_name}} applicable to my employment, including leave, attendance, information security, anti-harassment and travel policies, as amended from time to time.\n\n[[CLAUSE:POLICY_ACKNOWLEDGEMENT]]\n\n[[ACK:EMPLOYEE]]',
    'emp.name,role.designation', 'POLICY_ACKNOWLEDGEMENT'],
  JOINING_CHECKLIST: [T_EMP_HEAD_ + '# Joining & Onboarding Checklist\n\n| Employee | {{emp.name}} |\n| Designation | {{role.designation}} |\n| Location | {{role.location}} |\n| Date of joining | {{terms.joining_date}} |\n\n{{ai.checklist}}\n\n[[ACK:EMPLOYEE]]',
    'emp.name,role.designation,role.location,terms.joining_date', ''],
  PROBATION_CONFIRMATION: [T_EMP_HEAD_ + '**{{emp.name}}**\n{{role.designation}}, {{role.location}}\n\n# Confirmation of Employment\n\nDear {{emp.name}},\n\nWe are pleased to inform you that on successful completion of your probation, your services are confirmed as **{{role.designation}}** with effect from **{{terms.effective_date}}**. All other terms of your appointment remain unchanged.\n\nWe wish you continued success with {{company.brand}}.\n\n[[SIGN:COMPANY,EMPLOYEE]]',
    'emp.name,role.designation,role.location,terms.effective_date', ''],
  PERFORMANCE_REVIEW: ['# Performance Review – {{terms.review_period}}\n\n| Employee | {{emp.name}} |\n| Employee code | {{emp.code}} |\n| Designation | {{role.designation}} |\n| Reviewer | {{terms.review_by}} |\n\n{{ai.review}}\n\n## Overall rating\n| Rating | Comments |\n| | |\n\n[[SIGN:COMPANY,EMPLOYEE]]',
    'emp.name,emp.code,role.designation,terms.review_period,terms.review_by', ''],
  WARNING_LETTER: [T_EMP_HEAD_ + 'Strictly confidential\n\n**{{emp.name}}**\n{{role.designation}}, {{role.location}}\n\n# Warning Letter\n\nDear {{emp.name}},\n\nThis letter records the following, as reviewed by HR:\n\n{{terms.reason}}\n\nThis conduct is not in line with the standards expected of you. You are advised to ensure that it is not repeated. Any recurrence may lead to further disciplinary action as per Company policy. You may give HR a written response, which will be placed on record with this letter.\n\n[[CLAUSE:DISCIPLINARY]]\n\nPlease sign a copy of this letter in acknowledgement of receipt.\n\n[[SIGN:COMPANY,EMPLOYEE]]',
    'emp.name,role.designation,role.location,terms.reason', 'DISCIPLINARY'],
  PIP: [T_EMP_HEAD_ + 'Strictly confidential\n\n# Performance Improvement Plan\n\n| Employee | {{emp.name}} |\n| Designation | {{role.designation}} |\n| Reports to | {{role.reporting_to}} |\n| PIP duration | {{terms.pip_duration}} |\n| Start date | {{terms.effective_date}} |\n\n## Areas of concern (as recorded by HR)\n{{terms.reason}}\n\n{{ai.pip}}\n\n[[CLAUSE:PIP_OUTCOME]]\n\n[[SIGN:COMPANY,EMPLOYEE]]',
    'emp.name,role.designation,role.reporting_to,terms.pip_duration,terms.effective_date,terms.reason', 'PIP_OUTCOME'],
  TRANSFER_LETTER: [T_EMP_HEAD_ + '**{{emp.name}}**\n{{terms.prev_designation}}, {{terms.prev_location}}\n\n# Transfer Letter\n\nDear {{emp.name}},\n\nIn view of business requirements, you are transferred from **{{terms.prev_location}}** to **{{terms.new_location}}** with effect from **{{terms.effective_date}}**. Your designation and other terms of employment remain unchanged unless stated otherwise in writing.\n\n[[CLAUSE:TRANSFER_TERMS]]\n\n[[SIGN:COMPANY,EMPLOYEE]]',
    'emp.name,terms.prev_designation,terms.prev_location,terms.new_location,terms.effective_date', 'TRANSFER_TERMS'],
  PROMOTION_LETTER: [T_EMP_HEAD_ + '**{{emp.name}}**\n{{terms.prev_designation}}, {{role.location}}\n\n# Promotion Letter\n\nDear {{emp.name}},\n\nWe are pleased to promote you from **{{terms.prev_designation}}** to **{{terms.new_designation}}** with effect from **{{terms.effective_date}}**, in recognition of your performance. Your revised gross salary will be ₹ {{terms.gross_monthly}} per month (annual CTC ₹ {{terms.ctc_annual}}). All other terms remain unchanged.\n\nCongratulations and best wishes.\n\n[[SIGN:COMPANY,EMPLOYEE]]',
    'emp.name,terms.prev_designation,role.location,terms.new_designation,terms.effective_date,terms.gross_monthly,terms.ctc_annual', ''],
  ROLE_CHANGE_LETTER: [T_EMP_HEAD_ + '**{{emp.name}}**\n\n# Change of Role\n\nDear {{emp.name}},\n\nWith effect from **{{terms.effective_date}}**, your role changes from **{{terms.prev_designation}}** to **{{terms.new_designation}}** in the **{{terms.new_department}}** department. Your revised responsibilities are listed below. All other terms of employment remain unchanged.\n\n{{ai.responsibilities}}\n\n[[SIGN:COMPANY,EMPLOYEE]]',
    'emp.name,terms.effective_date,terms.prev_designation,terms.new_designation,terms.new_department', ''],
  OTHER_EMPLOYEE: [T_EMP_HEAD_ + '# {{custom.subject}}\n\n{{ai.custom}}\n\n[[SIGN:COMPANY]]', 'custom.subject', ''],
  BA_AGREEMENT: ['# Business Associate Agreement\n\nThis Agreement is made on **{{doc.date}}** between **{{company.legal_name}}**, having its registered office at {{company.address}} ("the Company"), and **{{ba.firm}}**, having its address at {{ba.address}} ("the Business Associate"), represented by {{ba.signatory_name}}, {{ba.signatory_designation}}.\n\n## 1. Relationship\n[[CLAUSE:BA_INDEPENDENT_CONTRACTOR]]\n\n## 2. Scope of services\n{{ai.scope}}\n\nTerritory / location: {{ba.territory}}\n\n## 3. Term\nThis Agreement commences on **{{ba.commencement_date}}** and continues for **{{ba.term_months}} months**, unless terminated earlier under clause 8.\n\n## 4. Commercial terms\n[[CLAUSE:BA_PAYMENT_TERMS]] Any change to the Annexure is valid only in writing.\n\n## 5. Confidentiality\n[[CLAUSE:BA_CONFIDENTIALITY]]\n\n## 6. Data protection\n[[CLAUSE:BA_DATA_PROTECTION]]\n\n## 7. Compliance\n[[CLAUSE:BA_COMPLIANCE]]\n\n## 8. Termination\n[[CLAUSE:BA_TERMINATION]]\n\n## 9. Indemnity\n[[CLAUSE:BA_INDEMNITY]]\n\n## 10. Non-solicitation\n[[CLAUSE:BA_NON_SOLICIT]]\n\n## 11. Governing law\n[[CLAUSE:GOVERNING_LAW]]\n\n[[SIGN:COMPANY,BA]]',
    'ba.firm,ba.address,ba.signatory_name,ba.signatory_designation,ba.territory,ba.commencement_date,ba.term_months,ba.notice_days,ba.non_solicit_months', 'BA_INDEPENDENT_CONTRACTOR,BA_PAYMENT_TERMS,BA_CONFIDENTIALITY,BA_DATA_PROTECTION,BA_COMPLIANCE,BA_TERMINATION,BA_INDEMNITY,BA_NON_SOLICIT,GOVERNING_LAW'],
  BA_ENGAGEMENT_LETTER: ['Ref: {{doc.ref}}\nDate: {{doc.date}}\n\n**{{ba.firm}}**\n{{ba.address}}\nKind attn: {{ba.signatory_name}}, {{ba.signatory_designation}}\n\n# Engagement as Business Associate\n\nDear {{ba.signatory_name}},\n\nWe are pleased to confirm the engagement of **{{ba.firm}}** as a Business Associate of {{company.legal_name}} for **{{ba.territory}}** with effect from **{{ba.commencement_date}}**, on the terms of the Business Associate Agreement and its annexures.\n\n[[CLAUSE:BA_INDEPENDENT_CONTRACTOR]]\n\nPlease sign and return a copy of this letter as your confirmation.\n\n[[SIGN:COMPANY,BA]]',
    'ba.firm,ba.address,ba.signatory_name,ba.signatory_designation,ba.territory,ba.commencement_date', 'BA_INDEPENDENT_CONTRACTOR'],
  BA_SCOPE_OF_WORK: ['# Scope of Work – {{ba.firm}}\n\n| Item | Details |\n|---|---|\n| Business Associate | {{ba.firm}} ({{ba.code}}) |\n| Location / territory | {{ba.territory}} |\n| Effective from | {{ba.commencement_date}} |\n\n{{ai.scope}}\n\n[[SIGN:COMPANY,BA]]',
    'ba.firm,ba.code,ba.territory,ba.commencement_date', ''],
  BA_ROLES_RESP: ['# Roles and Responsibilities – Business Associate\n\n| Business Associate | {{ba.firm}} |\n| Location | {{ba.location}} |\n\n{{ai.responsibilities}}\n\n[[SIGN:COMPANY,BA]]', 'ba.firm,ba.location', ''],
  BA_COMMERCIAL_ANNEXURE: ['# Commercial Terms & Fee Annexure\n\n| Business Associate | {{ba.firm}} ({{ba.code}}) |\n| Effective from | {{ba.commencement_date}} |\n\nThe hiring-assistance and service charges below are taken from the Company rate card approved by Finance on the date of this document.\n\n{{table.ba_fees}}\n\n[[CLAUSE:BA_PAYMENT_TERMS]]\n\n[[SIGN:COMPANY,BA]]',
    'ba.firm,ba.code,ba.commencement_date', 'BA_PAYMENT_TERMS'],
  BA_SLA: ['# Service Level Agreement\n\n| Business Associate | {{ba.firm}} ({{ba.code}}) |\n| Territory | {{ba.territory}} |\n| Effective from | {{ba.commencement_date}} |\n\n{{ai.sla}}\n\n[[CLAUSE:SLA_REVIEW]]\n\n[[SIGN:COMPANY,BA]]', 'ba.firm,ba.code,ba.territory,ba.commencement_date', 'SLA_REVIEW'],
  BA_SOP: ['# Operational SOP – Business Associates\n\n| Applies to | {{ba.firm}} |\n| SOP | {{custom.subject}} |\n| Effective date | {{terms.effective_date}} |\n\n{{ai.sop}}\n\n[[ACK:BA]]', 'ba.firm,custom.subject,terms.effective_date', ''],
  BA_UNDERTAKING_DECL: ['# Undertaking & Declarations\n\nWe, **{{ba.firm}}**, represented by {{ba.signatory_name}} ({{ba.signatory_designation}}), declare and undertake as follows:\n\n[[CLAUSE:BA_DECLARATIONS]]\n\n[[ACK:BA]]', 'ba.firm,ba.signatory_name,ba.signatory_designation', 'BA_DECLARATIONS'],
  BA_KYC_CHECKLIST: ['# KYC & Business Onboarding Checklist\n\n| Business Associate | {{ba.firm}} |\n| GSTIN | {{ba.gstin}} |\n| Contact | {{ba.signatory_name}} · {{ba.mobile}} · {{ba.email}} |\n\n{{ai.checklist}}\n\n[[ACK:BA]]', 'ba.firm,ba.gstin,ba.signatory_name,ba.mobile,ba.email', ''],
  BA_HANDOVER: ['# Location & Operational Handover\n\n| Business Associate | {{ba.firm}} ({{ba.code}}) |\n| Location | {{ba.location}} |\n| Handover date | {{terms.effective_date}} |\n\n{{ai.checklist}}\n\n[[SIGN:COMPANY,BA]]', 'ba.firm,ba.code,ba.location,terms.effective_date', ''],
  OTHER_BA: ['# {{custom.subject}}\n\n| Business Associate | {{ba.firm}} |\n\n{{ai.custom}}\n\n[[SIGN:COMPANY,BA]]', 'custom.subject,ba.firm', '']
};

/** PROPOSED clause wording. [key, library, title, text]. Admin must review/replace and approve before any issue. */
var CLAUSE_SEED = [
  ['OFFER_CONDITIONS', 'EMPLOYEE', 'Offer conditions', 'This offer is subject to (a) satisfactory verification of your educational, employment and identity documents and references, (b) your being medically fit for the role, and (c) your joining on the agreed date. The Company may withdraw this offer if any information furnished by you is found to be incorrect or if you do not join on the agreed date.'],
  ['BACKGROUND_VERIFICATION', 'EMPLOYEE', 'Background verification', 'Your employment is subject to background verification by the Company or its authorised agency. You consent to the Company verifying the information and documents furnished by you for this purpose.'],
  ['PROBATION', 'EMPLOYEE', 'Probation', 'You will be on probation for {{terms.probation_months}} months from the date of joining. The probation may be extended at the discretion of the Company. Unless confirmed in writing, you will continue to be on probation. During probation, either party may terminate the employment by giving notice as per Company policy.'],
  ['NOTICE_PERIOD', 'EMPLOYEE', 'Notice period', 'After confirmation, either party may terminate the employment by giving {{terms.notice_days}} days\' notice in writing, or salary in lieu of notice, subject to Company policy. The Company may decide whether the notice period is to be served or adjusted.'],
  ['CONFIDENTIALITY', 'EMPLOYEE', 'Confidentiality', 'You shall keep confidential all information relating to the Company, its clients, their customers and their data that comes to your knowledge during your employment, and shall not disclose or use it except for the Company\'s work. This obligation continues after your employment ends.'],
  ['DATA_PROTECTION', 'EMPLOYEE', 'Data protection', 'You shall process personal data of the Company\'s clients, their customers and your colleagues only for authorised purposes, in line with the Company\'s information-security policy and applicable data-protection law, including the Digital Personal Data Protection Act, 2023. You shall report any actual or suspected data breach to your reporting manager immediately.'],
  ['CODE_OF_CONDUCT', 'EMPLOYEE', 'Code of conduct', 'You shall comply with the Company\'s Code of Conduct and policies as amended from time to time, including those on integrity, anti-bribery, conflict of interest, information security and the prevention of sexual harassment at the workplace (as required by the Sexual Harassment of Women at Workplace (Prevention, Prohibition and Redressal) Act, 2013).'],
  ['POLICY_ACKNOWLEDGEMENT', 'EMPLOYEE', 'Policy acknowledgement', 'I understand that the Company Policies, SOPs and Code of Conduct may be amended from time to time and that the latest version published by the Company will apply to me. This acknowledgement is governed by the laws of India and, subject only to any forum that labour law makes mandatory, the courts at Thane and/or Mumbai, Maharashtra alone shall have exclusive jurisdiction.'],
  ['TERMINATION', 'EMPLOYEE', 'Termination', 'The Company may terminate your employment without notice in case of misconduct, breach of the terms of this letter or of Company policy, or submission of false information, after following the applicable procedure.'],
  ['GOVERNING_LAW', 'COMMON', 'Governing law', 'This document is governed by the laws of India. Subject only to any forum that labour law makes mandatory, the courts at Thane and/or Mumbai, Maharashtra alone shall have exclusive jurisdiction over any matter arising out of or in connection with it.'],
  ['TRANSFERABILITY', 'EMPLOYEE', 'Transferability', 'Your services are transferable to any branch, office, client location or associate concern of the Company in India, as per business requirements. Applicable relocation support, if any, will be as per Company policy.'],
  ['STATUTORY_BENEFITS', 'EMPLOYEE', 'Statutory benefits', 'You will be covered under the Employees\' Provident Fund, Employees\' State Insurance and Payment of Gratuity schemes and other statutory benefits, as applicable to you under law.'],
  ['DISCIPLINARY', 'EMPLOYEE', 'Disciplinary action', 'This letter will be placed on your personal file. The Company reserves the right to take further action under its disciplinary policy.'],
  ['PIP_OUTCOME', 'EMPLOYEE', 'PIP outcome', 'Progress will be reviewed at the end of the plan. If the expected improvement is not achieved, the Company may take further action as per its policy.'],
  ['TRANSFER_TERMS', 'EMPLOYEE', 'Transfer terms', 'Applicable relocation support, if any, will be as per Company policy. You are requested to report at the new location on the effective date.'],
  ['BA_INDEPENDENT_CONTRACTOR', 'BA', 'Independent relationship', 'The Business Associate is an independent contractor. Nothing in this Agreement creates an employment, partnership, agency or joint-venture relationship between the Company and the Business Associate or its personnel. The Business Associate is solely responsible for its personnel, their remuneration and all statutory obligations.'],
  ['BA_PAYMENT_TERMS', 'BA', 'Payment terms', 'Charges are payable as per the approved Commercial Terms & Fee Annexure and are subject to applicable taxes. Amounts payable may be adjusted against claims of the Business Associate, as recorded by the Company\'s Accounts team.'],
  ['BA_CONFIDENTIALITY', 'BA', 'Confidentiality', 'The Business Associate and its personnel shall keep confidential all information of the Company, its clients and their customers, use it only to perform the services, and return or destroy it on request or on termination.'],
  ['BA_DATA_PROTECTION', 'BA', 'Data protection', 'The Business Associate shall process personal data only on the Company\'s documented instructions and for the purpose of the services, comply with applicable data-protection law including the Digital Personal Data Protection Act, 2023, implement reasonable security safeguards, and notify the Company of any personal-data breach without undue delay.'],
  ['BA_COMPLIANCE', 'BA', 'Compliance', 'The Business Associate shall comply with all applicable laws, client guidelines communicated by the Company, and the Company\'s operational SOPs, and shall maintain all registrations and licences required for its business.'],
  ['BA_TERMINATION', 'BA', 'Termination', 'Either party may terminate this Agreement by giving {{ba.notice_days}} days\' written notice to the other. The Company may terminate this Agreement with immediate effect in case of breach of confidentiality, fraud or misrepresentation, or any material breach that is not remedied within 15 days of written notice. Termination does not affect amounts already due.'],
  ['BA_INDEMNITY', 'BA', 'Indemnity', 'The Business Associate shall indemnify the Company against losses arising from its breach of this Agreement, negligence or misconduct of its personnel, or violation of law.'],
  ['BA_NON_SOLICIT', 'BA', 'Non-solicitation', 'During the term of this Agreement and for {{ba.non_solicit_months}} months thereafter, the Business Associate shall not, without the Company\'s prior written consent, directly or indirectly solicit the Company\'s clients for services that compete with the Company, or solicit the Company\'s employees to leave the Company.'],
  ['SLA_REVIEW', 'BA', 'SLA review', 'Service levels are reviewed monthly. Repeated shortfalls may lead to corrective action or termination as per the Agreement.'],
  ['BA_DECLARATIONS', 'BA', 'BA declarations', '1. The information and documents furnished to the Company are true and complete.\n2. We hold all registrations required for our business and will keep them valid.\n3. Our personnel deployed for Company work are engaged by us, and we are responsible for their wages and statutory dues.\n4. We will follow the Company\'s SOPs, confidentiality and data-protection requirements.\n5. We will inform the Company immediately of any change in our constitution, ownership or contact details.']
];

/**
 * Onboarding checklists. extra JSON: {type: system|doc|manual|upload|ack, doc_type, mandatory, owner: HR|BRANCH|BA|ADMIN|FINANCE, applies: '*'|'Permanent,...',
 *   payroll: ['COMPANY','CRUX','BA'] – employee items limited to a payroll (BA hires paid directly by the BA skip Crux employment documents)}
 * system keys are computed (see ONB_SYSTEM_). Admin can add/edit/deactivate rows in Admin → Lookups (categories ONB_EMPLOYEE / ONB_BA).
 */
var ONB_SEED = {
  ONB_EMPLOYEE: [
    ['REQ_APPROVED', 'Approved requisition (or MD-directed requirement)', { type: 'system', owner: 'HR' }],
    ['CANDIDATE_SELECTED', 'Candidate selection', { type: 'system', owner: 'HR' }],
    ['OFFER_ACCEPTED', 'Offer acceptance', { type: 'manual', owner: 'HR', payroll: ['COMPANY', 'CRUX'] }],
    ['APPT_ISSUED', 'Appointment letter issued', { type: 'manual', owner: 'HR', payroll: ['COMPANY', 'CRUX'] }],
    ['SIGNED_ACCEPTANCE', 'Signed appointment letter / acceptance received', { type: 'manual', owner: 'HR', payroll: ['COMPANY', 'CRUX'] }],
    ['JOINING_DOCS_RECEIVED', 'Joining documents received (ID, address, PAN, bank, education, previous employment, PF/ESIC nomination)', { type: 'manual', owner: 'HR' }],
    ['POLICY_ACK_RECEIVED', 'Company Policy acknowledgement received', { type: 'manual', owner: 'HR' }],
    ['HRMS_INFO', 'Employee onboarded in HRMS', { type: 'manual', owner: 'HR', payroll: ['COMPANY', 'CRUX'] }],
    ['FINANCE_CLAIM', 'Finance confirms salary deduction in BA claims (Crux payroll only)', { type: 'manual', owner: 'FINANCE', payroll: ['CRUX'] }],
    ['HR_VERIFICATION', 'HR verification', { type: 'manual', owner: 'HR', final: true }]
  ],
  ONB_BA: [
    ['BA_REQ_APPROVED', 'Approved Business Associate requisition', { type: 'system', owner: 'HR' }],
    ['BA_DETAILS', 'Business Associate details complete', { type: 'system', owner: 'BA' }],
    ['BA_COMMERCIALS', 'Approved engagement / commercial terms', { type: 'doc', doc_type: 'BA_COMMERCIAL_ANNEXURE', owner: 'HR' }],
    ['BA_AGREEMENT', 'Partner Agreement', { type: 'doc', doc_type: 'BA_AGREEMENT', owner: 'HR' }],
    ['BA_SCOPE', 'Scope of Work', { type: 'doc', doc_type: 'BA_SCOPE_OF_WORK', owner: 'HR' }],
    ['BA_SLA', 'Service Level Agreement', { type: 'doc', doc_type: 'BA_SLA', owner: 'HR' }],
    ['BA_UNDERTAKING', 'Undertaking & declarations', { type: 'doc', doc_type: 'BA_UNDERTAKING_DECL', owner: 'HR' }],
    ['BA_COMMERCIAL_ACK', 'Commercial terms acknowledged by the BA', { type: 'ack', owner: 'BA' }],
    ['BA_KYC', 'KYC / business documents received (PAN, GST certificate, cancelled cheque, address proof)', { type: 'manual', owner: 'HR' }],
    ['BA_SOP_ACK', 'Operational SOP acknowledged by the BA', { type: 'ack', owner: 'BA' }],
    ['BA_DOCS_UPLOADED', 'Required onboarding documents completed', { type: 'system', owner: 'HR' }],
    ['BA_VERIFICATION', 'HR / Admin verification', { type: 'manual', owner: 'HR' }],
    ['BA_FINAL_APPROVAL', 'Final approval', { type: 'manual', owner: 'ADMIN', final: true }]
  ]
};
