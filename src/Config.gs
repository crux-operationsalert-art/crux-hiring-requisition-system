/**
 * Config.gs — constants, sheet schemas, default settings and seed data.
 * Editable configuration lives in the Settings / Lookup_Master tabs, not here.
 */
var APP = {
  NAME: 'Crux India – HR: hiring to exit',
  FORM_ID: 'HR-FRM-TA-001',
  ROOT_FOLDER: 'CRUX_HR_HIRING_REQUISITION_SYSTEM',
  SUBFOLDERS: ['00_Master_Data', '01_Job_Requisitions', '02_Job_Description_Library', '03_BA_Undertakings',
    '04_Reports_Exports', '05_Archive', '06_HR_Documents', '99_Backups_and_Migration'],
  SS_NAME: 'CRUX_HR_REQUISITION_MASTER_DB',
  SESSION_HOURS: 8,
  MAX_UPLOAD_MB: 10,
  UPLOAD_TYPES: ['application/pdf', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'image/jpeg', 'image/png']
};

var ROLES = { REQUESTER: 'REQUESTER', HR: 'HR', FINANCE: 'FINANCE', ADMIN: 'ADMIN', DOC_APPROVER: 'DOC_APPROVER' };
var PRIVILEGED = ['HR', 'FINANCE', 'ADMIN', 'DOC_APPROVER'];
var USER_TYPES = { CRUX: 'CRUX_BM', BA: 'BA_PARTNER', STAFF: 'CRUX_STAFF' };

var TRACKS = {
  COMPANY: 'COMPANY',       // Company employee – company location
  BA_DEPLOY: 'BA_DEPLOY',   // Company employee – BA deployment / salary via claims
  BA_ASSIST: 'BA_ASSIST'    // BA-location hiring assistance
};
var TRACK_LABEL = {
  COMPANY: 'Company employee – Company location',
  BA_DEPLOY: 'Business Associate requirement',
  BA_ASSIST: 'BA hiring assistance (legacy – fee model)'
};

var ST = {
  DRAFT: 'DRAFT', PENDING_DEPT_HEAD: 'PENDING_DEPT_HEAD', PENDING_FINANCE: 'PENDING_FINANCE',
  PENDING_BA_UNDERTAKING: 'PENDING_BA_UNDERTAKING', RETURNED: 'RETURNED', APPROVED: 'APPROVED',
  SOURCING: 'SOURCING', SCREENING: 'SCREENING', INTERVIEWS: 'INTERVIEWS', OFFER_RELEASED: 'OFFER_RELEASED',
  FILLED: 'FILLED', CLOSED_UNFILLED: 'CLOSED_UNFILLED', ON_HOLD: 'ON_HOLD', REJECTED: 'REJECTED', CANCELLED: 'CANCELLED'
};
var ST_LABEL = {
  DRAFT: 'Draft – not sent yet', PENDING_DEPT_HEAD: 'Waiting for Department Head', PENDING_FINANCE: 'Waiting for Finance',
  PENDING_BA_UNDERTAKING: 'Waiting for BA to accept', RETURNED: 'Sent back for changes',
  APPROVED: 'Approved – HR to start hiring', SOURCING: 'Finding candidates', SCREENING: 'Shortlisting', INTERVIEWS: 'Interviews',
  OFFER_RELEASED: 'Offer made', FILLED: 'Joined', CLOSED_UNFILLED: 'Closed – not filled',
  ON_HOLD: 'On hold', REJECTED: 'Rejected', CANCELLED: 'Cancelled'
};
var RECRUITMENT_STATUSES = ['APPROVED', 'SOURCING', 'SCREENING', 'INTERVIEWS', 'OFFER_RELEASED', 'FILLED', 'CLOSED_UNFILLED'];
var OPEN_PRE_APPROVAL = ['PENDING_DEPT_HEAD', 'PENDING_FINANCE', 'PENDING_BA_UNDERTAKING'];
var TERMINAL = ['FILLED', 'CLOSED_UNFILLED', 'REJECTED', 'CANCELLED'];

/** Sheet schemas: tab name → header row. Order matters only for display. */
var SCHEMA = {
  Users: ['user_id', 'email', 'name', 'picture', 'user_type', 'roles', 'status', 'mobile', 'employee_code',
    'designation', 'department', 'location', 'zone', 'city', 'state', 'reporting_manager', 'reporting_manager_email',
    'ba_firm', 'ba_code', 'ba_location', 'address', 'gstin', 'profile_complete', 'created_at', 'last_login', 'notes', 'invited_by', 'invited_at'],
  Requests: ['req_id', 'status', 'track', 'request_type', 'prev_ref', 'requester_sub', 'requester_email',
    'requester_name', 'requester_type', 'requester_phone', 'created_at', 'submitted_at', 'updated_at', 'status_since', 'cycle',
    'designation', 'positions', 'department', 'location', 'city', 'zone', 'reporting_to', 'employment_type',
    'work_arrangement', 'shift', 'target_join_date', 'priority', 'required_by',
    'reason', 'incumbent_name', 'vacancy_date', 'justification', 'manpower_plan', 'manpower_ref',
    'jd_id', 'jd_version', 'jd_snapshot', 'jd_file_id', 'interview_panel', 'assessment_stages',
    'sal_min', 'sal_max', 'ctc_min', 'ctc_max', 'variable_pay', 'allowances', 'employer_stat_monthly',
    'employer_stat_annual', 'recruit_cost', 'total_annual_cost', 'cost_centre', 'budget_period', 'budget_confirmed',
    'dept_head_email', 'dept_head_route_note', 'dept_head_decision', 'dept_head_by', 'dept_head_at',
    'fin_decision', 'fin_by', 'fin_at', 'fin_ctc_min', 'fin_ctc_max', 'fin_budget_monthly', 'fin_budget_annual',
    'fin_cost_centre', 'fin_recruit_cost', 'fin_conditions',
    'ba_details', 'rate_id', 'rate_version', 'fee', 'tax_name', 'tax_pct', 'und_id', 'und_status',
    'hr_received_at', 'hr_checks', 'recruiter_email', 'sourcing_plan', 'hr_target_date', 'hr_remarks',
    'interview_log', 'candidate_name', 'offer_date', 'joining_date', 'closure_outcome', 'closed_at',
    'folder_id', 'pdf_file_id', 'attachments', 'checklist', 'special_instructions', 'archived', 'row_version',
    'pending_with', 'stage_due_at', 'fill_target_at', 'positions_filled', 'experience_years', 'education', 'pay_source'],
  Approvals: ['appr_id', 'req_id', 'cycle', 'stage', 'decision', 'approver_email', 'approver_sub', 'approver_name',
    'comments', 'data', 'at'],
  Activity_Log: ['log_id', 'at', 'actor_email', 'actor_sub', 'action', 'entity', 'entity_id', 'req_id', 'field',
    'old_value', 'new_value', 'details'],
  JD_Library: ['jd_id', 'version', 'is_current', 'status', 'title', 'department', 'job_family', 'designation',
    'seniority', 'exp_min', 'exp_max', 'role_summary', 'responsibilities', 'qualifications', 'min_experience',
    'pref_experience', 'essential_skills', 'preferred_skills', 'certifications', 'other_requirements', 'file_id',
    'source', 'created_by', 'created_at', 'notes', 'poster'],
  BA_Rate_Card: ['rate_id', 'version', 'category', 'grade_slab', 'ba_code', 'fee', 'currency', 'tax_name', 'tax_pct',
    'expenses', 'payment_terms', 'effective_from', 'effective_to', 'active', 'created_by', 'created_at', 'change_note',
    'department', 'exp_base', 'sal_min', 'sal_max'],
  BA_Undertakings: ['und_id', 'req_id', 'type', 'template_version', 'ba_email', 'ba_name', 'token_hash',
    'token_expires', 'status', 'terms_text', 'rate_id', 'rate_version', 'fee', 'tax_pct', 'created_at', 'sent_at',
    'accepted_by_email', 'accepted_by_sub', 'accepted_by_name', 'accepted_at', 'decline_reason', 'doc_file_id',
    'signed_file_id', 'verified_by', 'verified_at'],
  Email_Log: ['email_id', 'at', 'event', 'req_id', 'to', 'cc', 'subject', 'status', 'error', 'message_id',
    'thread_id', 'attempts', 'payload'],
  Settings: ['key', 'value', 'description', 'updated_by', 'updated_at'],
  Migration_Log: ['mig_id', 'at', 'actor', 'action', 'source_root', 'source_ss', 'dest_root', 'dest_ss',
    'files_count', 'records_count', 'status', 'details'],
  Lookup_Master: ['category', 'value', 'label', 'parent', 'extra', 'sort', 'active'],
  Conversation: ['msg_id', 'req_id', 'at', 'author_email', 'author_name', 'author_role', 'kind', 'visibility', 'text', 'ref'],
  Stage_Log: ['stage_id', 'req_id', 'cycle', 'stage', 'owner', 'owner_email', 'entered_at', 'due_at', 'tat_hours', 'exited_at',
    'hours_taken', 'breached', 'due_soon_sent', 'breach_sent_at', 'escalations', 'outcome'],
  BA_Receivables: ['rec_id', 'req_id', 'und_id', 'type', 'frequency', 'ba_firm', 'ba_code', 'ba_email', 'positions', 'unit_amount',
    'tax_pct', 'amount', 'tax_amount', 'total', 'status', 'due_from', 'adjusted_total', 'adjustments', 'created_at', 'updated_at', 'notes',
    'charge_status', 'invoice_id', 'onb_id'],
  // ---- v2.0: HR Document Centre, onboarding, BA charge control, Accounts ----
  Doc_Templates: ['tpl_id', 'version', 'library', 'doc_type', 'name', 'body', 'fields', 'signatories', 'ai_sections', 'status',
    'is_current', 'created_by', 'created_at', 'approved_by', 'approved_at', 'notes'],
  Doc_Clauses: ['clause_key', 'version', 'library', 'title', 'text', 'status', 'is_current', 'created_by', 'created_at', 'approved_by', 'approved_at', 'notes'],
  HR_Documents: ['doc_id', 'root_id', 'version', 'library', 'doc_type', 'title', 'req_id', 'onb_id', 'subject_name', 'subject_email', 'subject_ref',
    'tpl_id', 'tpl_version', 'body', 'fields', 'clause_versions', 'status', 'created_by', 'created_at', 'updated_at', 'submitted_at', 'reviewer_email',
    'reviewed_by', 'review_comments', 'approved_by', 'approved_at', 'issued_by', 'issued_at', 'signatories', 'signatures', 'company_sign_status',
    'party_sign_status', 'received_at', 'received_by', 'hrms_uploaded_at', 'hrms_ref', 'hrms_uploaded_by', 'verified_by', 'verified_at',
    'completed_at', 'remarks', 'reject_reason', 'pdf_file_id', 'docx_file_id', 'signed_file_id', 'superseded_by', 'ai_used', 'history', 'share_with_party',
    'effective_date', 'audience', 'package_id', 'accepted_at', 'accepted_by', 'acceptance_method', 'acceptance_ref'],
  Onboarding: ['onb_id', 'kind', 'req_id', 'subject_name', 'subject_email', 'subject_ref', 'employment_type', 'designation', 'department',
    'location', 'ba_firm', 'ba_code', 'owner_email', 'requester_sub', 'items', 'percent', 'status', 'pending', 'created_by', 'created_at',
    'updated_at', 'completed_at', 'notes', 'payroll', 'monthly_recovery', 'claim_ref', 'rec_id', 'payroll_by', 'payroll_at',
    'hiring_source', 'requesting_authority', 'override_reason', 'instruction_ref', 'reporting_to', 'reporting_to_email', 'official_email',
    'personal_email', 'gender', 'work_state', 'joining_date', 'joining_date_status', 'joining_date_evidence', 'comp_basis', 'comp_amount',
    'comp_status', 'pf_prior_member', 'employee_code', 'discrepancies', 'stage_recruitment', 'stage_docs_issued', 'stage_onboarding', 'stage_records', 'terms', 'issue_email', 'particulars', 'signatory',
    'crux_role_id', 'crux_pack'],
  // ---- HR governance (v3) ----
  Position_Charters: ['charter_id', 'root_id', 'designation', 'department', 'level', 'version', 'status', 'effective_date', 'content', 'open_points',
    'sources', 'created_by', 'created_at', 'updated_at', 'approved_by', 'approved_at', 'superseded_by', 'history'],
  Role_Assignments: ['asg_id', 'root_id', 'version', 'onb_id', 'employee_name', 'asg_type', 'title', 'charter_id', 'charter_version', 'reports_to',
    'portfolio', 'time_share', 'time_share_status', 'effective_from', 'effective_to', 'status', 'created_by', 'created_at', 'approved_by', 'approved_at', 'history'],
  Statutory_Rules: ['rule_id', 'code', 'jurisdiction', 'label', 'value', 'effective_from', 'effective_to', 'applies_to', 'method', 'source_title',
    'source_url', 'verified_on', 'verified_by', 'status', 'notes', 'history'],
  Salary_Structures: ['sal_id', 'root_id', 'version', 'onb_id', 'employee_name', 'basis', 'amount', 'state', 'effective_from', 'inputs', 'result',
    'assumptions', 'warnings', 'status', 'created_by', 'created_at', 'approved_by', 'approved_at', 'superseded_by'],
  Doc_Packages: ['pkg_id', 'onb_id', 'audience', 'version', 'doc_ids', 'zip_file_id', 'folder_id', 'status', 'readiness', 'email_to', 'email_cc',
    'email_from', 'email_status', 'email_ref', 'email_error', 'sent_at', 'send_key', 'created_by', 'created_at', 'history'],
  Policy_Library: ['policy_id', 'name', 'version', 'effective_date', 'file_id', 'status', 'owner', 'applies_to', 'notes', 'created_by', 'created_at', 'covers'],
  Business_Metrics: ['metric_id', 'scope', 'scope_value', 'period', 'metric', 'value', 'unit', 'source', 'loaded_by', 'loaded_at', 'notes'],
  Charge_Control: ['cc_id', 'state', 'wef', 'reason', 'authorised_by', 'retro_authorised', 'status', 'created_by', 'created_at',
    'cancelled_by', 'cancelled_at', 'cancel_reason'],
  Staff: ['staff_id', 'emp_code', 'name', 'branch', 'designation', 'client', 'doj', 'doj_text', 'lwd', 'status', 'status_raw', 'status_locked', 'phone', 'email', 'gender', 'address',
    'aadhaar_last4', 'basic_salary', 'remarks', 'onb_id', 'source', 'created_at', 'updated_at', 'updated_by'],
  Staff_Cases: ['case_id', 'staff_id', 'kind', 'subtype', 'status', 'data', 'checklist', 'docs', 'created_by', 'created_at', 'closed_at', 'history'],
  Candidates: ['cand_id', 'req_id', 'name', 'mobile', 'email', 'source', 'resume_file_id', 'stage', 'rounds', 'notes', 'reason', 'onb_id', 'created_by', 'created_at', 'updated_at', 'history'],
  // ---- CRUX Policy link: the roles list copied from CRUX Policy (it stays the source; refreshed on test and daily) ----
  Policy_Roles: ['role_id', 'title', 'aliases', 'department', 'department_name', 'reports_to', 'kras', 'kpis', 'processes', 'book', 'field', 'synced_at', 'roles_hash'],
  Invoice_Drafts: ['inv_id', 'ba_code', 'ba_firm', 'ba_email', 'period_from', 'period_to', 'rec_ids', 'lines', 'amount', 'tax_amount', 'total',
    'status', 'created_by', 'created_at', 'verified_by', 'verified_at', 'invoice_ref', 'invoice_date', 'issued_by', 'issued_at', 'void_reason',
    'pdf_file_id', 'remarks']
};

/** Key columns per sheet (used by update/find). */
var KEYS = { Users: 'user_id', Requests: 'req_id', Approvals: 'appr_id', Activity_Log: 'log_id', JD_Library: 'jd_id',
  BA_Rate_Card: 'rate_id', BA_Undertakings: 'und_id', Email_Log: 'email_id', Settings: 'key', Migration_Log: 'mig_id',
  Conversation: 'msg_id', Stage_Log: 'stage_id', BA_Receivables: 'rec_id', Doc_Templates: 'tpl_id', Doc_Clauses: 'clause_key',
  HR_Documents: 'doc_id', Onboarding: 'onb_id', Charge_Control: 'cc_id', Invoice_Drafts: 'inv_id',
  Position_Charters: 'charter_id', Role_Assignments: 'asg_id', Statutory_Rules: 'rule_id', Salary_Structures: 'sal_id', Doc_Packages: 'pkg_id',
  Policy_Library: 'policy_id', Business_Metrics: 'metric_id', Staff: 'staff_id', Staff_Cases: 'case_id', Candidates: 'cand_id', Policy_Roles: 'role_id' };

/**
 * Requisition lifecycle – the single source of truth for allowed status changes.
 * Every status change goes through transition_() (LifecycleService.gs), which also moves the linked
 * lifecycles (stage/TAT log, undertaking, BA receivable, conversation, pending-with) in the same write.
 */
var ALLOWED = {
  DRAFT: ['PENDING_DEPT_HEAD', 'CANCELLED'],
  PENDING_DEPT_HEAD: ['PENDING_FINANCE', 'PENDING_BA_UNDERTAKING', 'RETURNED', 'REJECTED', 'CANCELLED', 'ON_HOLD'],
  PENDING_FINANCE: ['APPROVED', 'RETURNED', 'REJECTED', 'CANCELLED', 'ON_HOLD'],
  PENDING_BA_UNDERTAKING: ['APPROVED', 'RETURNED', 'CANCELLED', 'ON_HOLD'],
  RETURNED: ['PENDING_DEPT_HEAD', 'CANCELLED'],
  APPROVED: ['SOURCING', 'ON_HOLD', 'CANCELLED', 'CLOSED_UNFILLED'],
  SOURCING: ['SCREENING', 'INTERVIEWS', 'ON_HOLD', 'CANCELLED', 'CLOSED_UNFILLED'],
  SCREENING: ['SOURCING', 'INTERVIEWS', 'ON_HOLD', 'CANCELLED', 'CLOSED_UNFILLED'],
  INTERVIEWS: ['SOURCING', 'SCREENING', 'OFFER_RELEASED', 'ON_HOLD', 'CANCELLED', 'CLOSED_UNFILLED'],
  OFFER_RELEASED: ['FILLED', 'SOURCING', 'INTERVIEWS', 'ON_HOLD', 'CANCELLED', 'CLOSED_UNFILLED'],
  ON_HOLD: ['CANCELLED'], // + resume to the stage it was held from
  FILLED: [], CLOSED_UNFILLED: [], REJECTED: [], CANCELLED: []
};
/** Who owns each stage (drives "pending with", TAT reminders and escalations). */
var STAGE_OWNER = { PENDING_DEPT_HEAD: 'DEPT_HEAD', PENDING_FINANCE: 'FINANCE', PENDING_BA_UNDERTAKING: 'BA', RETURNED: 'REQUESTER',
  APPROVED: 'RECRUITER', SOURCING: 'RECRUITER', SCREENING: 'RECRUITER', INTERVIEWS: 'RECRUITER', OFFER_RELEASED: 'RECRUITER', ON_HOLD: 'HR' };
var REC_STATUS = ['COMMITTED', 'DUE', 'RECOVERING', 'ADJUSTED', 'CLOSED', 'CANCELLED', 'WAIVED', 'EXCLUDED_PAUSED', 'INVOICED'];

/** Default settings. [key, value, description] */
var DEFAULT_SETTINGS = [
  ['HR_EMAIL', 'hr@cruxindia.co.in', 'HR / Talent Acquisition mailbox (confirmed by management 27-Nov-2026)'],
  ['HR_EMAIL_CONFIRMED', 'TRUE', 'TRUE once HR_EMAIL is confirmed. Email stays off while FALSE.'],
  ['EMAIL_ENABLED', 'TRUE', 'Master switch for outbound email (needs HR_EMAIL_CONFIRMED=TRUE)'],
  ['JOINING_KIT_SOURCE', 'HR_TOOL', 'Where new joining packs come from: CRUX_POLICY (the CRUX Policy link must be set up) or HR_TOOL (the HR tool\'s own kit). Set in Admin › Settings › CRUX Policy link.'],
  ['CRUX_POLICY_API_URL', '', 'Address of the CRUX Policy API (set in Admin › Settings › CRUX Policy link). The key is kept in Script properties, never here.'],
  ['ADMIN_EMAILS', 'operations.alert@cruxindia.co.in', 'Comma-separated. Bootstrap admins.'],
  ['FINANCE_EMAILS', 'sneha.radhe@cruxindia.co.in', 'Comma-separated Finance approver emails (required for company hiring)'],
  ['STAFF_DOMAINS', 'cruxindia.co.in', 'Only these email domains may hold HR/Finance/Admin roles'],
  ['STAFF_REQUIRE_HD', 'FALSE', 'TRUE if cruxindia.co.in is Google Workspace: staff tokens must carry hd claim'],
  ['GIS_CLIENT_ID', '', 'OAuth 2.0 Web client ID for Google Sign-In (also kept in Script Properties)'],
  ['LOGIN_PAGE_URL', 'https://crux-operationsalert-art.github.io/crux-hiring-requisition-system/login.html', 'Sign-in relay page (GitHub Pages). Its ALLOWED_ORIGINS must list this app\'s sandbox origin'],
  ['APP_URL', '', 'Deployed web app /exec URL (used in email links)'],
  ['EMAIL_FROM_ALIAS', 'hr@cruxindia.co.in', 'All mail is sent as this address when it is a verified Gmail "Send mail as" alias of the deploying account; otherwise it is sent by the deploying account with Reply-To set to it'],
  ['DOC_CC', '', 'Default CC on every document e-mail (joining kit, letters, exit letters) – comma-separated e-mails. The reporting authority / requester / branch manager are added per person.'],
  ['BRANCH_CC', '', 'Branch → manager e-mails copied on staff letters, e.g. "Pune: a@cruxindia.co.in; Chennai: b@cruxindia.co.in, c@cruxindia.co.in"'],
  ['WELCOME_BCC', '', 'Recipients (BCC) of the welcome announcement – paste the list; saved when the first announcement is sent'],
  ['MAIL_ALLOW_ALIAS', 'FALSE', 'TRUE lets mail go out as a Gmail "Send mail as" hr@ from the app account (the copy then sits in the app account\'s Sent folder). Default FALSE: only the HR relay.'],
  ['MAIL_FROM_HR_ONLY', 'TRUE', 'TRUE: never send from the app account – without the HR relay, mail is held. FALSE allows the old fallback (not recommended).'],
  ['EMAIL_SENDER_NAME', 'Crux India HR', 'Display name on outbound mail'],
  ['EMAIL_ALWAYS_REQUESTER', 'TRUE', 'Copy the requester on every email about their requisition (internal HR/Finance notes excepted)'],
  ['COMPANY_NAME', 'Crux India', 'Shown in the app header, footer and emails'],
  ['COMPANY_TAGLINE', 'You can bank on us', 'Brand tagline'],
  ['COMPANY_HO', 'Mumbai (Head Office)', 'Head office'],
  ['COMPANY_ADDRESS', '#301, Surya Sadan, Ram Maruti Road, Naupada, Thane (W), Maharashtra 400602', 'Office address (Help page, email signature)'],
  ['COMPANY_PHONE', '+91 77100 77167', 'Company phone (from cruxindia.co.in)'],
  ['COMPANY_EMAIL', 'info@cruxindia.co.in', 'General company email'],
  ['COMPANY_LEGAL_NAME', 'Crux Risk Management Pvt Ltd', 'Legal name in the email signature'],
  ['SIGNATURE_NAME', 'Mohini Ghadge', 'Default name in the email signature (HR users who act sign with their own name and designation)'],
  ['SIGNATURE_DESIGNATION', 'Assistant Manager HR', 'Default designation in the email signature'],
  ['SIGNATURE_MOBILE', '+91 95946 17454', 'HR mobile in the email signature'],
  ['MAIL_RELAY_URL', '', 'Web app URL of the hr@ mail relay (installer/mail-relay.gs). When set, all mail is sent from hr@. Secret: Script Property MAIL_RELAY_SECRET'],
  ['WORK_START', '10', 'Shift start hour (IST) – TAT counts only working hours'],
  ['WORK_END', '19', 'Shift end hour (IST)'],
  ['WORK_DAYS', '1,2,3,4,5,6', 'Working days (1=Mon … 6=Sat, 7=Sun)'],
  ['APPROVAL_ROUTE', 'DEPT_HEAD_FIRST', 'Who approves first: DEPT_HEAD_FIRST (department head set by Admin, else the requester\'s reporting manager) or MANAGER_FIRST'],
  ['EXP_MULT', '{"0-1":1,"1-3":1.12,"3-5":1.28,"5-8":1.5,"8+":1.75}', 'Salary multiplier by years of experience above the position\'s base experience'],
  ['QUAL_MULT', '{"10th / 12th pass":0.92,"Graduate":1,"Post-graduate":1.12,"Professional (CA / MBA / B.E.)":1.2}', 'Salary multiplier by education'],
  ['CITY_MULT', '{"Mumbai – HO":1,"Delhi NCR":1,"Bengaluru":1,"Pune":0.95,"Hyderabad":0.95,"Chennai":0.95,"Ahmedabad":0.9,"Kolkata":0.9,"*":0.88}', 'Salary multiplier by work location (* = other)'],
  ['BA_FEE_PCT', '9', 'Default BA hiring-assistance fee = this % of the gross annual salary (monthly gross × 12) when the position has no fixed fee'],
  ['COMPANY_WEBSITE', 'https://cruxindia.co.in', 'Company website'],
  ['COMPANY_GSTIN', '', 'Company GSTIN (shown on invoice-ready statements; leave blank until Accounts confirms)'],
  ['COMPANY_EST_REG', '', 'Establishment registration number (Shram Suvidha / Shops & Establishments) – printed in Annexure C of appointment letters when filled'],
  ['COMPANY_CIN', '', 'Company CIN (optional, shown in the letterhead footer when filled)'],
  ['DOC_SIGNATORY_NAME', '', 'Authorised signatory name printed on HR letters and BA agreements. Documents cannot be issued until this is filled.'],
  ['DOC_SIGNATORY_DESIGNATION', '', 'Authorised signatory designation. Documents cannot be issued until this is filled.'],
  ['DOC_SIGN_FILE_ID', '', 'Drive file ID of the HR authorised signatory\'s signature (PNG, clear background) – printed on every letter and joining-kit document.'],
  ['DOC_STAMP_FILE_ID', '', 'Drive file ID of the Company stamp (PNG, clear background) – printed beside the signature on every document.'],
  ['DOC_SIGNATORIES', '', 'Saved signatories other than HR (kept by the app when HR adds someone who signs instead).'],
  ['DOC_APPROVERS', '', 'Comma-separated emails allowed to approve HR documents (in addition to users with the DOC_APPROVER role and Admin)'],
  ['DOC_AI_DAILY_LIMIT', '40', 'AI drafting calls per HR user per day in the Document Centre'],
  ['LOGO_URL', 'https://crux-operationsalert-art.github.io/crux-hiring-requisition-system/assets/crux-logo.png', 'Company logo (PNG on a white background)'],
  ['LOGO_WHITE_URL', 'https://crux-operationsalert-art.github.io/crux-hiring-requisition-system/assets/crux-logo-white.png', 'White logo for dark backgrounds'],
  ['AI_ENABLED', 'TRUE', 'AI-assisted JD drafting (Gemini). The API key is kept only in Script Properties as GEMINI_API_KEY'],
  ['AI_MODEL', 'gemini-flash-latest', 'Gemini model used for JD drafting'],
  ['AI_DAILY_LIMIT', '25', 'AI drafts per user per day'],
  ['AI_RETRIES', '2', 'Extra attempts when Gemini is busy (429) or temporarily unavailable (5xx), with back-off'],
  ['EMAIL_GLOBAL_CC', '', 'Comma-separated CC on every notification'],
  ['FINANCE_NOTIFY_BA_INFO', 'TRUE', 'Notify Finance of each new BA receivable (to adjust against the BA claim). Information only – never an approval'],
  ['ESCALATION_APPROVER', 'operations.alert@cruxindia.co.in', 'Used when Dept Head would self-approve and no alternate exists'],
  ['REMINDER_DAYS', '1', 'After a TAT breach, repeat the escalation email every N days'],
  ['TAT_EXCLUDE_SUNDAY', 'TRUE', 'TAT clock skips Sundays (weekly off) – superseded by WORK_DAYS'],
  ['TAT_DUE_SOON_PCT', '25', 'Send a "due soon" reminder when this % of the stage TAT remains'],
  ['GITHUB_REPO', 'crux-operationsalert-art/crux-hiring-requisition-system', 'owner/repo used by updateFromGitHub() (editor only)'],
  ['ARCHIVE_AFTER_DAYS', '90', 'Archive closed requisitions after N days'],
  ['BACKUP_KEEP', '30', 'Number of spreadsheet backups to keep'],
  ['REQUIRE_SIGNUP_APPROVAL', 'FALSE', 'TRUE = new signups need HR/Admin activation before submitting'],
  ['UNDERTAKING_LINK_DAYS', '14', 'Validity of BA undertaking links'],
  ['STAT_BASIC_PCT', '50', 'Basic as % of gross (estimate)'],
  ['STAT_PF_PCT', '12', 'Employer PF % of basic'],
  ['STAT_PF_WAGE_CAP', '15000', 'PF wage ceiling (monthly basic)'],
  ['STAT_ESIC_PCT', '3.25', 'Employer ESIC %'],
  ['STAT_ESIC_LIMIT', '21000', 'ESIC applicable up to this gross'],
  ['STAT_GRATUITY_PCT', '4.81', 'Gratuity provision % of basic'],
  ['SAL_EPF_ADMIN_EDLI', 'FALSE', 'TRUE = show EPF administration charges and EDLI as an employer cost inside CTC. Company practice: not shown'],
  ['SAL_LWF', 'FALSE', 'TRUE = apply Labour Welfare Fund (employee and employer) in salary structures. Company practice: not applied'],
  ['SAL_GRATUITY_IN_CTC', 'FALSE', 'TRUE = gratuity provision is included in CTC. Company practice: CTC = gross + employer PF; gratuity is paid on eligibility outside CTC'],
  ['ONB_ISSUE_CC', '', 'Who is copied when onboarding documents are emailed to a new employee (comma-separated). Blank = the HR mailbox'],
  ['ONB_ISSUE_CC_REPORTING', 'TRUE', 'TRUE = also copy the employee\'s reporting authority when onboarding documents are emailed'],
  ['MAIL_REPLIES_ENABLED', 'TRUE', 'TRUE = the app reads replies to its emails (from the hr@ mailbox through the mail relay) and adds them to the requisition'],
  ['MAIL_REPLY_ACTIONS', 'TRUE', 'TRUE = a clear "Approved / Send back / Reject" reply from the person whose approval is pending is recorded as their decision (email saved as evidence). FALSE = replies only go into the conversation'],
  ['MAIL_IN_MINUTES', '5', 'How often (minutes) the app checks for replies'],
  ['MAIL_IN_MIN_CONFIDENCE', '0.75', 'How sure the reply reader must be (0–1) before recording a decision from an email'],
  ['HOD_SELF_BYPASS', 'TRUE', 'TRUE = when a Department Head raises a request for a department they head, Department Head approval is not needed and it moves straight to the next step'],
  ['BA_HIRING_FEE_ENABLED', 'FALSE', 'TRUE = Business Associates are charged a hiring-assistance fee (charge control, MIS, invoice statements). FALSE (current policy) = no hiring charge; only salary of BA hires on Crux payroll is adjusted in BA claims'],
  ['UND_TEMPLATE_SALARY_RECOVERY_VERSION', '1', 'Auto-incremented on edit'],
  ['UND_TEMPLATE_HIRING_ASSIST_VERSION', '1', 'Auto-incremented on edit'],
  ['UND_TEMPLATE_SALARY_RECOVERY',
    'UNDERTAKING – BUSINESS ASSOCIATE MANPOWER REQUIREMENT\n\nRequisition: {{reqId}} | Designation: {{designation}} | Positions: {{positions}}\nBA location / unit: {{baLocation}} | Required from: {{deployStart}}\n\nWe, {{baFirm}}, request Crux India HR to recruit for the position(s) above. No fee is charged by Crux India for this recruitment.\n\nThe payroll for each person selected will be confirmed by Crux India HR at onboarding:\n1. Crux India payroll – the person is employed and paid by Crux India. We accept that the salary and employer cost components (for example PF, ESIC, gratuity) for that person will be adjusted / deducted from our claims, as confirmed by Crux India Finance at onboarding.\n2. Paid directly by us – we employ and pay the person directly. Nothing is adjusted in our claims for that person.\n\nWe agree to approve attendance for persons on Crux India payroll and to settle claims as per agreed payment terms. Statutory revisions to salary components will be adjusted at actuals.',
    'BA requirement undertaking wording (Crux payroll / paid by BA)'],
  ['UND_TEMPLATE_HIRING_ASSIST',
    'UNDERTAKING – RECRUITMENT ASSISTANCE CHARGES\n\nRequisition: {{reqId}} | Designation: {{designation}} | Grade slab: {{gradeSlab}} | Positions: {{positions}}\nBA location / unit: {{baLocation}} | Intended employing entity: {{employer}}\nOffer issued by: {{offerBy}} | Payroll managed by: {{payrollBy}}\n\nWe, {{baFirm}}, request Crux India HR to provide the following recruitment support: {{support}}.\n\nWe accept a one-time recruitment assistance fee of Rs {{fee}} per position filled ({{feeWords}}), plus {{taxName}} at {{taxPct}}%. Separately chargeable expenses: {{expenses}}. Payment terms: {{paymentTerms}}.\n\nRate card reference: {{rateId}} v{{rateVersion}}. The employee will not be on Crux India payroll unless agreed separately in writing.',
    'Hiring-assistance undertaking wording']
];

var EMAIL_EVENTS = {
  SUBMITTED: { to: 'REQUESTER,HR', subject: '[{{reqId}}] Requisition submitted – {{designation}}', action: 'No action needed. You will be notified at each stage.' },
  DH_PENDING: { to: 'DEPT_HEAD', subject: '[{{reqId}}] Your approval is needed – {{designation}}', action: 'Please review and approve, reject or return the requisition.' },
  DH_DECISION: { to: 'REQUESTER,HR', subject: '[{{reqId}}] Department Head decision: {{decision}}', action: '{{nextStep}}' },
  FIN_PENDING: { to: 'FINANCE', subject: '[{{reqId}}] Finance budget approval required – {{designation}}', action: 'Please review compensation and approve the budget and cost centre.' },
  FIN_DECISION: { to: 'REQUESTER,HR,DEPT_HEAD', subject: '[{{reqId}}] Finance decision: {{decision}}', action: '{{nextStep}}' },
  BA_UND_REQUIRED: { to: 'BA,REQUESTER', subject: '[{{reqId}}] BA undertaking required – {{designation}}', action: 'Please sign in with Google using this email address and accept the undertaking: {{undLink}}' },
  BA_UND_ACCEPTED: { to: 'REQUESTER,HR,BA', subject: '[{{reqId}}] BA undertaking accepted', action: 'HR may now begin recruitment.' },
  HR_READY: { to: 'HR', subject: '[{{reqId}}] Approved – ready to source – {{designation}}', action: 'Assign a recruiter and start sourcing.' },
  CLARIFICATION: { to: 'REQUESTER', subject: '[{{reqId}}] Clarification requested', action: 'Open the requisition, update it and resubmit.' },
  RECRUITER_ASSIGNED: { to: 'RECRUITER,REQUESTER', subject: '[{{reqId}}] Recruiter assigned – {{designation}}', action: 'Recruiter: {{recruiter}}' },
  STATUS_CHANGED: { to: 'REQUESTER,DEPT_HEAD,RECRUITER', subject: '[{{reqId}}] Recruitment status: {{status}}', action: 'No action needed.' },
  OFFER_RELEASED: { to: 'REQUESTER,DEPT_HEAD', subject: '[{{reqId}}] Offer released – {{designation}}', action: 'Offer date: {{offerDate}}' },
  FILLED: { to: 'REQUESTER,DEPT_HEAD,HR', subject: '[{{reqId}}] Position filled – {{designation}}', action: 'Joining date: {{joiningDate}}' },
  CANCELLED_HOLD: { to: 'REQUESTER,HR,DEPT_HEAD', subject: '[{{reqId}}] Requisition {{status}}', action: '{{comments}}' },
  REMINDER: { to: 'APPROVER', subject: '[{{reqId}}] Reminder: action pending with you – {{designation}}', action: 'Reminder from HR: {{pendingText}}\nIt has been waiting {{days}} day(s). Please open the requisition and complete it.' },
  NUDGE: { to: 'APPROVER', subject: '[{{reqId}}] {{nudgeTitle}} – {{designation}}', action: '{{nudgeAction}}' },
  FIN_INFO_BA: { to: 'FINANCE,HR', subject: '[{{reqId}}] New BA receivable – {{baFirm}} – ₹{{recTotal}}', action: 'Information only – no approval needed. Record this receivable against the BA claim ({{recBasis}}) and mark the adjustment in the tool under BA receivables.' },
  POSITIONS_CHANGED: { to: 'REQUESTER,DEPT_HEAD,HR,APPROVER', subject: '[{{reqId}}] Number of positions changed: {{oldPositions}} → {{newPositions}} – {{designation}}', action: 'HR has changed the number of positions on this requisition from {{oldPositions}} to {{newPositions}}.\nReason: {{comments}}' },
  ONB_PAYROLL: { to: 'FINANCE', subject: 'BA hire on Crux payroll – confirm claim deduction – {{subject}}', action: '{{subject}} ({{designation}}) joining {{baFirm}} through requisition {{reqId}} will be on Crux payroll.\nMonthly amount to adjust / deduct from the BA\'s claims: Rs {{monthlyRecovery}} ({{claimRef}}).\nPlease set up the deduction and confirm it on onboarding {{onbId}} (item "Finance confirms salary deduction in BA claims").' },
  RECEIVABLE_DUE: { to: 'FINANCE,HR', subject: '[{{reqId}}] BA receivable now due – {{baFirm}} – ₹{{recTotal}}', action: '{{recBasis}}. Adjust from the next BA claim and record it under BA receivables.' },
  RECEIVABLE_UPDATED: { to: 'FINANCE,HR,REQUESTER', subject: '[{{reqId}}] BA receivable {{recStatus}} – {{baFirm}}', action: '{{comments}}' },
  HR_VERIFIED: { to: 'REQUESTER,RECRUITER,DEPT_HEAD', subject: '[{{reqId}}] HR verification complete – sourcing can start', action: 'All approvals and requirements verified by HR.' },
  COMMENT: { to: 'PARTICIPANTS', subject: '[{{reqId}}] New message from {{author}}', action: '{{comments}}' },
  TAT_DUE_SOON: { to: 'OWNER', subject: '[{{reqId}}] Due soon: {{stage}} (due {{due}})', action: 'This stage is due by {{due}} IST (TAT {{tat}} h). Please act in the application.' },
  TAT_BREACH: { to: 'OWNER,ESCALATION', subject: '[{{reqId}}] TAT BREACHED: {{stage}} – overdue {{overdue}} h', action: 'Stage owner: {{owner}}. Due {{due}} IST (TAT {{tat}} h). Please act immediately.' },
  INVITE: { to: 'APPROVER', subject: 'You are invited to Crux HR (hiring to exit)', action: '{{inviter}} has added you as {{inviteRole}}.\nClick the button below and sign in with your Google account ({{to}}). You will see anything waiting for you on your dashboard.' },
  ON_BEHALF: { to: 'APPROVER', subject: '[{{reqId}}] Approval recorded on your behalf by HR – {{designation}}', action: '{{hrName}} (HR) has recorded your approval of this requisition on your behalf, as received by {{channel}}.\nNote: {{note}}\nThe evidence is saved in the requisition. If you did NOT approve this, reply to this email immediately.' },
  DOC_REVIEW: { to: 'APPROVER', subject: 'HR document for your approval – {{docTitle}}', action: '{{hrName}} (HR) has submitted the document "{{docTitle}}" ({{docId}}) for your review.\nPlease open it in the app and approve, request changes or reject.' },
  DOC_DECISION: { to: 'APPROVER', subject: 'HR document {{decision}} – {{docTitle}}', action: 'Your document "{{docTitle}}" ({{docId}}) is now: {{decision}}.\n{{comments}}' },
  ONB_EXCEPTION: { to: 'APPROVER', subject: 'Onboarding exception for approval – {{subject}}', action: 'HR has requested an exception on onboarding {{onbId}} ({{subject}}) for the item "{{item}}".\nReason: {{comments}}\nPlease approve or reject it in the app.' },
  CHARGE_CHANGE: { to: 'APPROVER', subject: 'BA hiring charges {{chargeState}} with effect from {{wef}}', action: 'Business Associate hiring charges are {{chargeState}} with effect from {{wef}}.\n{{comments}}\nThe Accounts MIS and invoice-ready statements use this setting automatically.' },
  EMAIL_ACTION_DONE: { to: 'APPROVER', subject: '[{{reqId}}] Recorded from your email reply: {{decision}} – {{designation}}', action: 'We read your reply and recorded your {{stage}}: {{decision}}.\nYour note: {{comments}}\nYour email is saved with the requisition as evidence. If this is not what you meant, reply to this email straight away or open the requisition.' },
  EMAIL_REPLY_UNCLEAR: { to: 'APPROVER', subject: '[{{reqId}}] We could not read your reply as a decision – {{designation}}', action: 'Thank you for your reply. We could not tell whether you approve, want it sent back, or reject it, so nothing has been changed. Your message has been added to the requisition.\nPlease reply with "Approved", "Send back" or "Reject" (add any note below it), or open the requisition to decide.' },
  EMAIL_REPLY_HR: { to: 'APPROVER', subject: '[{{reqId}}] Email reply needs HR attention – {{sender}}', action: '{{reason}}\nFrom: {{sender}}\nWhat they wrote:\n{{comments}}' },
  TEST: { to: 'SELF', subject: 'Test email – Crux Hiring Requisition System', action: 'Email delivery is working.' }
};

/** Lookup seeds: [category, value, label, parent, extra, sort] */
var LOOKUP_SEED = (function () {
  var rows = [];
  function add(cat, list, parent) { list.forEach(function (v, i) { rows.push([cat, v, v, parent || '', '', i + 1, 'TRUE']); }); }
  add('DEPARTMENT', ['Operations', 'Back Office', 'Client Servicing', 'Sales', 'Customer Support', 'HR', 'Finance and Accounts', 'Administration', 'IT', 'Management', 'Risk Operations', 'Business Associates']);
  add('JOB_FAMILY', ['Operations', 'Sales', 'Customer Support', 'HR', 'Finance and Accounts', 'Administration', 'IT', 'Management']);
  add('SENIORITY', ['Entry', 'Junior', 'Mid', 'Senior', 'Lead / Manager', 'Head']);
  add('EMPLOYMENT_TYPE', ['Permanent', 'Fixed-term', 'Contract', 'Other']);
  add('WORK_ARRANGEMENT', ['On-site', 'Hybrid', 'Remote']);
  add('SHIFT', ['General (10 AM – 7 PM)', 'Morning', 'Evening', 'Night', 'Rotational']);
  add('PRIORITY', ['Critical', 'High', 'Normal']);
  add('REASON', ['Replacement', 'Workload increase', 'New business / project', 'Expansion', 'Other']);
  add('BUDGET_PERIOD', ['Current FY', 'Next FY', 'Project period']);
  add('GRADE_SLAB', ['Slab A – Entry / Executive', 'Slab B – Senior Executive / Officer', 'Slab C – Assistant Manager / Manager', 'Slab D – Senior Manager & above']);
  add('ZONE', ['North', 'South', 'East', 'West', 'Central', 'HO']);
  add('STATE', ['Andhra Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Odisha', 'Punjab', 'Rajasthan', 'Tamil Nadu', 'Telangana', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Other']);
  add('LOCATION', ['Mumbai – HO', 'Pune', 'Delhi NCR', 'Bengaluru', 'Hyderabad', 'Chennai', 'Kolkata', 'Ahmedabad', 'Nagpur', 'Nashik']);
  add('CLAIM_FREQUENCY', ['Monthly', 'Quarterly', 'Other']);
  add('RECOVERABLE_COMPONENT', ['Salary', 'Employer statutory cost', 'Approved allowances', 'Other']);
  add('BA_SUPPORT', ['Role briefing', 'Sourcing', 'Screening', 'Interview coordination', 'Other']);
  add('ASSESSMENT_STAGE', ['HR screen', 'Technical', 'Functional', 'Final / leadership', 'Other']);
  add('CRUX_DESIGNATION', ['Branch Manager', 'Zonal Manager', 'Process Head', 'Department Head', 'Team Leader', 'Executive', 'Other']);
  add('BA_CONTACT_DESIGNATION', ['Proprietor', 'Partner', 'Director', 'Manager', 'Authorised Representative']);
  var desig = { 'Operations': ['Field Executive', 'Field Verification Executive', 'Verification Officer', 'Operations Executive', 'Quality Analyst', 'Team Leader – Operations', 'Operations Manager'],
    'Back Office': ['Back Office Executive', 'Data Entry Operator', 'MIS Executive', 'Back Office Team Leader'],
    'Client Servicing': ['Client Coordinator', 'Client Servicing Executive', 'Key Account Manager'],
    'Risk Operations': ['Tele-verification Executive', 'Risk Analyst', 'Collection Executive'],
    'Sales': ['Sales Executive', 'Business Development Executive', 'Relationship Manager', 'Area Sales Manager'],
    'Customer Support': ['Customer Support Executive', 'Customer Support Team Leader'],
    'HR': ['HR Executive', 'Talent Acquisition Executive', 'HR Manager'],
    'Finance and Accounts': ['Accounts Executive', 'Accountant', 'Finance Manager'],
    'Administration': ['Office Assistant', 'Admin Executive', 'Admin Manager'],
    'IT': ['IT Support Engineer', 'Software Developer', 'IT Manager'],
    'Management': ['Branch Manager', 'Zonal Manager', 'General Manager'] };
  Object.keys(desig).forEach(function (d) { add('DESIGNATION', desig[d], d); });
  // TAT matrix: value=stage, parent=priority or *, label=hours, extra=escalate-to (roles or emails)
  // Hours are WORKING hours (shift 10 AM – 7 PM, Mon–Sat = 9 h per working day)
  [['PENDING_DEPT_HEAD', '*', 9, 'HR,ESCALATION'], ['PENDING_DEPT_HEAD', 'Critical', 4, 'HR,ESCALATION'], ['PENDING_FINANCE', '*', 18, 'HR,ADMIN'],
    ['PENDING_FINANCE', 'Critical', 9, 'HR,ADMIN'], ['PENDING_BA_UNDERTAKING', '*', 27, 'HR,REQUESTER'], ['RETURNED', '*', 27, 'HR'],
    ['APPROVED', '*', 9, 'HR,ADMIN'], ['SOURCING', '*', 63, 'HR,DEPT_HEAD'], ['SOURCING', 'Critical', 27, 'HR,DEPT_HEAD'], ['SCREENING', '*', 45, 'HR'],
    ['INTERVIEWS', '*', 63, 'HR,DEPT_HEAD'], ['OFFER_RELEASED', '*', 126, 'HR']].forEach((t, i) => rows.push(['TAT', t[0], String(t[2]), t[1], t[3], i + 1, 'TRUE']));
  // Overall time-to-fill target in days from approval: value=priority, label=days
  [['Critical', 15], ['High', 30], ['Normal', 45]].forEach((t, i) => rows.push(['TAT_FILL', t[0], String(t[1]), '', '', i + 1, 'TRUE']));
  // Escalation matrix (Help page): value=level, label=contact / role, parent=email, extra=when to escalate
  [['Level 1', 'HR Talent Acquisition team', 'hr@cruxindia.co.in', 'Any query, or a stage not moving within its TAT'],
    ['Level 2', 'Systems & Operations Admin', 'operations.alert@cruxindia.co.in', 'No response from Level 1 within 1 working day; system issues'],
    ['Level 3', 'Head of HR / Management – to be configured by Admin', '', 'Unresolved after Level 2 within 2 working days']]
    .forEach((e, i) => rows.push(['ESCALATION', e[0], e[1], e[2], e[3], i + 1, 'TRUE']));
  // Routing: value=Department, parent=Zone or *, label=primary approver email, extra=alternate approver email
  return rows;
})();

/** Generic starter JDs (NOT company-approved). [department, family, designation, seniority, expMin, expMax, summary, resp, qual, skills] */
var JD_SEED = [
  ['Operations', 'Operations', 'Operations Executive', 'Junior', 1, 3, 'Executes day-to-day operational activities to agreed turnaround times and quality standards.', 'Process assigned cases within TAT\nMaintain accurate records in the system\nCoordinate with field teams and clients\nEscalate exceptions to the team leader\nSupport daily MIS', 'Graduate in any discipline', 'MS Excel, attention to detail, communication'],
  ['Sales', 'Sales', 'Sales Executive', 'Junior', 1, 3, 'Generates new business and maintains client relationships in the assigned territory.', 'Prospect and qualify leads\nMeet monthly sales targets\nPrepare proposals and quotations\nMaintain CRM records\nCollect market feedback', 'Graduate; MBA preferred', 'Negotiation, communication, local market knowledge'],
  ['Customer Support', 'Customer Support', 'Customer Support Executive', 'Entry', 0, 2, 'Resolves customer queries across phone, email and chat within service levels.', 'Respond to customer queries\nLog and track tickets\nEscalate unresolved issues\nMaintain call quality\nShare feedback trends', '12th pass / Graduate', 'Communication in English and regional language, patience, basic computer skills'],
  ['HR', 'HR', 'HR Executive', 'Junior', 1, 3, 'Supports recruitment, onboarding and employee administration.', 'Source and screen candidates\nSchedule interviews\nManage onboarding documentation\nMaintain HR records\nSupport payroll inputs', 'Graduate; MBA-HR preferred', 'Recruitment tools, MS Office, confidentiality'],
  ['Finance and Accounts', 'Finance and Accounts', 'Accounts Executive', 'Junior', 1, 3, 'Maintains books of account and supports billing, payables and receivables.', 'Record transactions\nPrepare invoices and follow up receivables\nReconcile bank statements\nSupport GST/TDS compliance\nAssist month-end closing', 'B.Com / M.Com', 'Tally / ERP, MS Excel, GST basics'],
  ['Administration', 'Administration', 'Admin Executive', 'Junior', 1, 3, 'Manages office administration, facilities and vendor coordination.', 'Manage office supplies and assets\nCoordinate vendors and AMC\nHandle travel and logistics\nMaintain admin records\nSupport audits', 'Graduate', 'Organisation, vendor management, MS Office'],
  ['IT', 'IT', 'IT Support Engineer', 'Junior', 1, 3, 'Provides first- and second-level IT support for users, devices and network.', 'Install and maintain hardware/software\nResolve user tickets\nManage user accounts and access\nMonitor network and backups\nMaintain IT asset register', 'Diploma / B.E. / B.Sc IT', 'Windows, networking basics, Google Workspace admin'],
  ['Management', 'Management', 'Branch Manager', 'Lead / Manager', 5, 10, 'Leads branch operations, revenue and people to meet business targets.', 'Own branch P&L and targets\nLead and develop the team\nEnsure TAT and quality compliance\nManage key client relationships\nReport performance to zonal leadership', 'Graduate; MBA preferred', 'People leadership, business planning, client management'],
  ['Back Office', 'Operations', 'Back Office Executive', 'Junior', 0, 3, 'Processes cases, documents and system updates behind the scenes so that client deliverables go out accurately and on time.', 'Check, index and process case documents\nUpdate case status in the system and trackers\nPrepare and dispatch reports to clients\nFollow up with field staff for pending inputs\nMaintain daily productivity and error logs', 'Graduate in any discipline', 'MS Excel, typing speed, accuracy, process discipline'],
  ['Client Servicing', 'Customer Support', 'Client Coordinator', 'Junior', 1, 4, 'Single point of contact for assigned bank / NBFC clients, coordinating case allocation, status updates and escalations with internal teams.', 'Receive and allocate client cases\nShare daily status and TAT updates with clients\nCoordinate with operations and field teams to close pending cases\nHandle client queries and escalations\nPrepare client MIS and billing inputs', 'Graduate; experience with BFSI clients preferred', 'Client communication (English, Hindi, regional), MS Excel, follow-up, problem solving'],
  ['Back Office', 'Operations', 'MIS Executive', 'Junior', 1, 3, 'Prepares accurate daily, weekly and monthly MIS on cases, TAT, productivity and billing for management and clients.', 'Consolidate data from trackers and systems\nPrepare daily TAT and productivity reports\nBuild client-wise and zone-wise MIS\nReconcile case counts for billing\nAutomate repetitive reports', 'Graduate (Commerce / Science preferred)', 'Advanced MS Excel (pivots, lookups), Google Sheets, data accuracy'],
  ['Back Office', 'Operations', 'Data Entry Operator', 'Entry', 0, 2, 'Enters and verifies case data in internal and client systems accurately within timelines.', 'Enter case and document details\nVerify entries against source documents\nFlag discrepancies to the team leader\nMaintain productivity and accuracy targets', '12th pass / Graduate', 'Typing speed 30+ wpm, accuracy, basic computer skills'],
  ['Operations', 'Operations', 'Field Verification Executive', 'Entry', 0, 3, 'Conducts residence, office and business verifications in the assigned territory and submits accurate reports within TAT.', 'Visit addresses assigned for verification\nCollect information and photographs as per checklist\nSubmit reports on the mobile app within TAT\nMaintain integrity and confidentiality of information\nCoordinate with the back office for re-visits', '12th pass / Graduate; own two-wheeler and smartphone', 'Local area knowledge, communication, honesty, punctuality'],
  ['Risk Operations', 'Operations', 'Tele-verification Executive', 'Entry', 0, 2, 'Verifies applicant and reference details over the phone as per client checklists.', 'Make verification calls as per script\nRecord responses accurately in the system\nFlag suspicious cases\nMeet daily call and quality targets', '12th pass / Graduate', 'Clear communication in English, Hindi and a regional language, listening skills'],
  ['Operations', 'Operations', 'Quality Analyst', 'Mid', 2, 5, 'Audits completed cases and reports to ensure accuracy, compliance with client checklists and fraud control.', 'Audit a sample of cases daily\nIdentify errors and root causes\nGive feedback and training to executives\nTrack quality scores and report trends\nSupport client audits', 'Graduate', 'Attention to detail, process knowledge, MS Excel, report writing'],
  ['Operations', 'Operations', 'Team Leader – Operations', 'Lead / Manager', 3, 6, 'Leads a team of executives to deliver cases within TAT and quality targets.', 'Allocate work and monitor daily productivity\nTrack TAT and clear pendencies\nCoach and review team members\nHandle escalations from clients and branches\nShare daily team MIS', 'Graduate', 'People management, planning, MS Excel, client handling'],
  ['Sales', 'Sales', 'Relationship Manager', 'Mid', 2, 6, 'Builds and grows relationships with banks, NBFCs and corporates for Crux services.', 'Acquire new client mandates\nGrow business from existing clients\nCoordinate onboarding and service delivery\nNegotiate commercials within approved limits\nTrack collections and receivables', 'Graduate; MBA preferred', 'BFSI network, negotiation, presentation, follow-up'],
  ['Risk Operations', 'Operations', 'Collection Executive', 'Junior', 0, 3, 'Follows up on overdue accounts through calls and field visits in line with regulations and client policy.', 'Contact customers for overdue payments\nVisit customers where required\nRecord commitments and collections accurately\nFollow the fair practices code\nSubmit daily collection reports', '12th pass / Graduate; two-wheeler preferred', 'Communication, negotiation, local language, persistence']
];

/**
 * Position rate card seed – proposed monthly GROSS (₹) for a Graduate at the position's base experience in Mumbai/Thane.
 * Proposed by the system from Nov-2026 job-board and salary-survey ranges (Naukri/JobHai, Apna, Indeed, AmbitionBox) and the
 * Maharashtra Zone I minimum wage (~₹13.9k–15.5k). Admin reviews and edits under Admin → Rate card.
 * Experience above base, education and city adjust it (EXP_MULT, QUAL_MULT, CITY_MULT settings).
 * [department, position, base experience (years), gross min, gross max]
 */
var RATE_SEED = [
  ['Operations', 'Field Executive', 0, 14000, 18000], ['Operations', 'Field Verification Executive', 0, 15000, 20000],
  ['Operations', 'Verification Officer', 1, 17000, 22000], ['Operations', 'Operations Executive', 1, 17000, 23000],
  ['Operations', 'Quality Analyst', 2, 22000, 30000], ['Operations', 'Team Leader – Operations', 3, 28000, 38000], ['Operations', 'Operations Manager', 6, 45000, 65000],
  ['Back Office', 'Back Office Executive', 0, 16000, 21000], ['Back Office', 'Data Entry Operator', 0, 14000, 18000],
  ['Back Office', 'MIS Executive', 1, 18000, 26000], ['Back Office', 'Back Office Team Leader', 3, 26000, 35000],
  ['Client Servicing', 'Client Coordinator', 1, 20000, 28000], ['Client Servicing', 'Client Servicing Executive', 1, 20000, 27000], ['Client Servicing', 'Key Account Manager', 4, 40000, 60000],
  ['Risk Operations', 'Tele-verification Executive', 0, 14000, 18000], ['Risk Operations', 'Risk Analyst', 2, 25000, 35000], ['Risk Operations', 'Collection Executive', 0, 15000, 20000],
  ['Sales', 'Sales Executive', 1, 18000, 25000], ['Sales', 'Business Development Executive', 1, 20000, 30000], ['Sales', 'Relationship Manager', 2, 30000, 45000], ['Sales', 'Area Sales Manager', 5, 50000, 75000],
  ['Customer Support', 'Customer Support Executive', 0, 16000, 21000], ['Customer Support', 'Customer Support Team Leader', 3, 26000, 35000],
  ['HR', 'HR Executive', 1, 20000, 28000], ['HR', 'Talent Acquisition Executive', 1, 20000, 30000], ['HR', 'HR Manager', 6, 50000, 75000],
  ['Finance and Accounts', 'Accounts Executive', 1, 20000, 28000], ['Finance and Accounts', 'Accountant', 3, 28000, 40000], ['Finance and Accounts', 'Finance Manager', 6, 60000, 90000],
  ['Administration', 'Office Assistant', 0, 14000, 16000], ['Administration', 'Admin Executive', 1, 18000, 25000], ['Administration', 'Admin Manager', 6, 45000, 65000],
  ['IT', 'IT Support Engineer', 1, 20000, 28000], ['IT', 'Software Developer', 2, 40000, 65000], ['IT', 'IT Manager', 7, 70000, 110000],
  ['Management', 'Branch Manager', 5, 40000, 60000], ['Management', 'Zonal Manager', 8, 70000, 100000], ['Management', 'General Manager', 12, 120000, 180000]
];

