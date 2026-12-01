# SOW v2.0 – HR Document Centre, Onboarding, BA Charge Control and Accounts MIS

Living document. Version 2.0, started 01-Dec-2026. Upgrade of the live Crux Hiring Requisition tool (v1.4.x). This is not a rebuild.

## 1. Objective
Add four capabilities to the existing tool without disturbing existing records or workflows:
- an HR-only Document Centre with AI-assisted drafting;
- separate Employee and BA onboarding checklists, rolled up into a system-calculated "HRMS Onboarding Status";
- an effective-dated Admin pause/resume of BA hiring charges;
- Accounts-ready MIS and invoice-ready statements.

Then audit the whole application, fix what the audit finds, and write manuals and announcement emails.

## 2. Phase 1 – audit of the existing application (01-Dec-2026)

**Architecture.**
- Apps Script V8 web app. Executes as operations.alert, with Google Sheets as the database (`CRUX_HR_REQUISITION_MASTER_DB`, 14 tabs).
- Drive folders are private, and file downloads are streamed through the server.
- One API router, `api(token, method, args)`, serves a single-page frontend (HtmlService).
- Sign-in uses a Google Identity Services ID token, checked server-side, plus a server session in CacheService.

**Data.** The tabs are: Users, Requests, Approvals, Activity_Log, JD_Library, BA_Rate_Card, BA_Undertakings, Email_Log, Settings, Migration_Log, Lookup_Master, Conversation, Stage_Log and BA_Receivables.

**Roles.**
- REQUESTER is every user. Users are typed as Crux Branch (`CRUX_BM`), Business Associate (`BA_PARTNER`) or `CRUX_STAFF`.
- HR, FINANCE and ADMIN can only be held by `cruxindia.co.in` accounts.
- The Department Head comes from Admin routing.

**Gemini.**
- `AiService.gs` calls `generativelanguage.googleapis.com`.
- The key is read only from the Script Property `GEMINI_API_KEY` and is never sent to the browser.
- An Admin switch `AI_ENABLED` and a per-user daily limit apply.
- Output is JSON-mode and always a suggestion that the user reviews.

**Existing document output.**
- The requisition PDF and the BA undertaking are generated as HTML and converted to PDF.
- There are no letter templates, no DOCX output and no signature tracking.

**Existing BA charge logic.** It lives in BA_Rate_Card and BA_Receivables:
- The fee for a position comes from the rate card's fixed fee, otherwise 9% × the requested gross × 12.
- The undertaking freezes the fee.
- The receivable goes COMMITTED → DUE when the position is filled. The due date is the joining date.
- Finance records adjustments against BA claims.
- There is no invoice numbering and no GST computation beyond the rate card's `tax_pct`.

**Branding assets.**
- Logo: `docs/assets/crux-logo.png`, served from GitHub Pages and set as `LOGO_URL`.
- Brand colours: navy #05247a, sky #0a9bff, red #b30000.
- Settings hold the legal name (Crux Risk Management Pvt Ltd), the registered office (#301 Surya Sadan, Thane W), phone, email and website.
- There is **no authorised signatory** for letters and no company GSTIN or CIN recorded. These are flagged rather than invented.

**Must remain unchanged:**
- the requisition wizard, approvals, the lifecycle engine (`transition_`), TAT and escalations;
- BA undertakings, existing receivables and adjustments, the rate card and its versioning;
- email via the hr@ relay, sign-in and sessions, existing reports, the JD library, backups and migration;
- every existing record.

## 3. Assumptions (A) and open questions (Q)
| # | Item | Treatment |
|---|---|---|
| A1 | "HRMS" is the external HR system where HR uploads employee records. Its name and API are not known. | HRMS upload is recorded manually: the date, the HRMS reference or employee ID, and the verifier. No API integration. **Q1:** which HRMS is used (greytHR, Keka, Zoho, other)? |
| A2 | The "BA hiring charge" is the BA hiring-assistance fee (receivable type `HIRING_FEE`, track BA_ASSIST). | Salary recovery through claims (`SALARY_RECOVERY`) is reimbursement of salary, not a hiring charge, so the pause does not affect it. **Q2:** confirm. |
| A3 | The applicable charge date is the candidate's joining date, which is the date the receivable becomes due. | Chargeability is decided by the pause state in effect on that date. |
| A4 | There is no tax-invoice system in the tool. | The tool produces "invoice-ready statements" marked *not a tax invoice*. Accounts enters its own invoice number and date. Tax uses the rate-card `tax_pct` already approved by Finance. No numbering or GST rules are invented. |
| A5 | Crux's approved legal wording for offer, appointment and BA agreements was not supplied. | Templates and clauses are seeded as **PROPOSED**. Issue is blocked until Admin approves each template and clause. **Q3:** HR to share the current approved letter formats. |
| A6 | The authorised signatory name and designation for letters are unknown. | Setting `DOC_SIGNATORY_NAME` / `DOC_SIGNATORY_DESIGNATION`, blank by default. Issue is blocked until Admin fills them. |
| A7 | "Approving Authority" is a person authorised to approve HR documents. | New role `DOC_APPROVER`, staff domain only. Admin can also approve. The creator can never approve their own document. |
| A8 | Employees and candidates are not users of the tool. | Branch users see onboarding status for their own requisitions. BA users see their own BA onboarding and can upload KYC documents. |

## 4. Decisions (Decision / Change Log, v2 series)
| # | Decision | Why |
|---|---|---|
| E1 | Templates hold `{{field}}` placeholders and `[[CLAUSE:KEY]]` markers. These are resolved **at render time** from verified fields and the clause library, so editing the body cannot change salary, dates or legal clauses. | Locked data and clauses (spec A.2). |
| E2 | Gemini drafts only `{{ai.*}}` sections: JD, R&R, KRA/KPI, SOP, checklist and scope. The prompt contains no personal data. Output that contains amounts, dates or `{{…}}`/`[[…]]` tokens is rejected or cleaned. "Improve language" keeps every token unchanged; otherwise the result is refused. | AI must not invent data or clauses. |
| E3 | One markup is rendered into three outputs: an HTML preview, a DOCX (letterhead, header logo, footer with registered office and **page X of Y**) and a PDF (the DOCX converted by Google Drive). | Same content in every format. |
| E4 | Document lifecycle has 12 statuses. Moves are allowed only by a transition table, and gates are checked server-side (see §5). | Spec A.4. |
| E5 | Onboarding checklist items come from Lookup_Master (`ONB_EMPLOYEE` / `ONB_BA`), so they can be configured per employment type. The parent status is computed and has no manual "complete" action. An exception needs a reason from HR and approval by Admin (a different person), and is audited. | Spec B.3. |
| E6 | Charge control is an effective-dated log. Each new WEF must be later than every existing one and must change the state. Effective rows can't be deleted, and only future rows can be cancelled. A past WEF needs an explicit retro authorisation. | Spec C.2. |
| E7 | Chargeability is re-evaluated for receivables that are not yet invoiced or adjusted whenever control changes. Invoiced or adjusted receivables are never altered; the MIS flags them "adjustment needed" instead. | No silent invoice changes. |
| E8 | A receivable can sit in only one non-void invoice draft. Lifecycle: DRAFT (pending Accounts verification) → VERIFIED → ISSUED (Accounts' own invoice number) / VOID. | Duplicate prevention. |
| E10 | Web access stays as deployed by the user ("Anyone"); the manifest keeps ANYONE so a code update never changes access silently. | User decision 01-Dec |
| E11 | Key-value tables render without a header bar; tables with a |---| separator or ≥3 columns get the navy header. | Audit finding |
| E12 | Non-HR users see generic item details only (no HR notes, HRMS refs, exception reasons). | Audit finding (data isolation) |
| E13 | User 01-Dec: no HRMS in use (Excel). The "HRMS upload" step records the employee-master / Excel reference. Document approval: Admin only for now. Starter templates and clauses stay PROPOSED for HR/legal review. Signatory name to be provided by the user. | User answers 01-Dec |
| E14 | The three account-type chips on the login page are now working sign-in buttons that pre-select the signup type (v2.0.1, live version 11). | User report 01-Dec |
| E9 | New tabs are created by `setup()` (idempotent, adds only): Doc_Templates, Doc_Clauses, HR_Documents, Onboarding, Charge_Control, Invoice_Drafts. Nothing existing is renamed or removed. | Safe migration. |

## 5. Document lifecycle (E4)
`DRAFT → SUBMITTED → (CHANGES_REQUESTED → DRAFT) → APPROVED → ISSUED → PENDING_SIGNATURE → PARTIALLY_SIGNED → FULLY_EXECUTED → RECEIVED → UPLOADED_HRMS → COMPLETED`, plus `REJECTED`, `VOIDED` and `SUPERSEDED`.

Gates:
- **Issue** needs: an approved template; every clause approved; the signatory and company details configured; no missing fields.
- **Fully executed** needs every mandatory signature.
- **Completed** needs: received, uploaded to HRMS (reference and date), and verification recorded.
- Documents with no signatories go from ISSUED straight to UPLOADED_HRMS.

## 6. Deliverables / acceptance
These are tracked in the final delivery checklist (§9 of the master instruction). The acceptance tests are in `tests/run_tests_v2.js` and `tests/ui_test.py`.

## 7. Status (01-Dec-2026)
- Phases 1–4 done: 131 + 120 backend and 54 + 32 UI checks pass. Audit report: `docs/AUDIT_v2.md`.
- Phase 5: **live as version 10** (setup ran on live data 14:22 IST; rollback = version 9).
- Manuals (DOCX + PDF) are in `docs/manuals/`. Announcement emails are drafted and held until Admin completes the setup in AUDIT §4.
- Open: AUDIT §4 items 1–5 (signatory, approve clauses and templates, approver roles, Q1–Q3).
