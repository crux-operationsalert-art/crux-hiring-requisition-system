# v2.0 Final Audit & Production-Readiness Report

01-Dec-2026 · Crux HR Requisition Tool (live version 10)

## 1. Test results (automated, all re-run after the final fixes)
| Suite | What it covers | Result |
|---|---|---|
| `tests/run_tests.js` | v1.x regression: requisitions, approvals, BA undertakings, receivables, TAT, email relay, security | **131 / 131 pass** |
| `tests/run_tests_v2.js` | v2.0 acceptance and security (details below) | **120 / 120 pass** |
| `tests/ui_test.py` | v1.x UI regression (real frontend, Chromium) | **54 / 54 pass** |
| `tests/ui_test_v2.py` | v2.0 screens for HR, approver, Finance, Admin, branch and BA users, plus mobile | **32 / 32 pass**, no console errors |

The v2.0 acceptance suite (`run_tests_v2.js`) covers the following areas, with the number of checks for each:
- setup and seeding (4)
- roles (5)
- templates and clauses (4)
- employee onboarding (19)
- the document lifecycle, including AI guardrails (6+7), approval (6), issue gates (6), signatures, receipt and HRMS (11), and revisions (6)
- BA onboarding and isolation (14)
- charge pause and resume (13)
- MIS and invoice-ready statements (13)
- regression (3)

The generated Word files were opened in LibreOffice and checked visually:
- the letterhead logo, registered-office footer and "Page X of Y" numbering are all present;
- multi-page letters break cleanly;
- tables render correctly.

## 2. Audit by area (20 points)
| # | Area | Finding | Status |
|---|---|---|---|
| 1 | UX | HR operations are a separate menu section. The dashboard shows a to-do list and counters, and trackers are one tab away. | OK |
| 2 | UI consistency | The new screens reuse the existing components, colours and badges. | OK |
| 3 | Mobile | The onboarding and charge screens render at 390 px with no page overflow. Wide tables scroll inside their card. | OK |
| 4 | Workflow completeness | All 12 document statuses, both onboarding checklists, exceptions, and charge pause, resume and cancel are covered. | OK |
| 5 | Forms / dropdowns | Designation, department, location, shift and employment type come from master data. Dates use date pickers. The approver dropdown lists only authorised approvers. | Fixed during audit (were free text) |
| 6 | Document formatting | A4, consistent fonts, letterhead, page numbers, signature blocks, tables. Key-value tables were rendered with a header bar. | Fixed during audit |
| 7 | Logo / branding | Uses the existing logo and settings. No company details are invented; a missing signatory blocks issue. | OK |
| 8 | Permissions | Every v2.0 route checks roles on the server. Approvers see only documents assigned to them. The creator cannot approve their own document. Exception and invoice verification require a different person. | OK |
| 9 | Data isolation | Branches see only their own requisitions' onboarding. A BA sees only its own records and files. A cross-branch and cross-BA leak test passes. | Fixed during audit: branch view was showing an HR note |
| 10 | Gemini | Reuses the existing key from Script Properties. No personal data goes in the prompt, output is filtered, protected tokens are checked, there is a daily limit, and a clear message appears when the service is down. | OK |
| 11 | Download / print | PDF, Word, a signed-copy scan, draft Word/PDF, CSV, Excel and the statement PDF. If Drive conversion fails, an HTML-based PDF is produced instead. | OK |
| 12 | Approval / signature lifecycle | "Fully executed" needs every signature block. "Completed" needs the signed copy received, the HRMS reference and a verification. | OK |
| 13 | Onboarding logic | The overall status is always calculated and has no manual setter. The final step resets if an earlier item is reopened. | OK |
| 14 | Charge effective dates | Overlapping or contradictory entries are refused. Back-dating needs an explicit flag. Charges accrued before a pause are kept. | OK |
| 15 | MIS accuracy | Classes and totals are tested. Invoiced or adjusted records that fall in a paused period are flagged rather than changed. | OK |
| 16 | Invoice-ready accuracy | Only eligible records, one statement per record, no invoice numbering or GST invented, maker and checker kept separate. | OK |
| 17 | Database integrity | Six tabs added and two columns on BA_Receivables. Nothing is deleted or renamed. `setup()` is idempotent. | OK |
| 18 | Performance / errors | Reads are cached. Writes run under the script lock. Every error message tells the user what to do next. | OK |
| 19 | Accessibility | Form labels, the iframe title and text badges are in place. Colour is never the only signal. | OK, basic level |
| 20 | Production readiness | Code is live. Admin setup is still needed before documents can be issued (see §4). | Conditional |

## 3. Security observations
- **Gemini key:** the key never reaches the browser. A test checks that it does not appear in any API response.
- **Upload limits:** uploads are limited to PDF, Word, JPG and PNG up to 10 MB, and all files are kept in private Drive folders. Downloads go through the server with an access check.
- **Rendering:** document HTML is escaped, and the preview runs in a sandboxed iframe with no scripts. Word XML is escaped. CSV export guards against formula injection.
- **Locked data:** legal clauses and money, date and name fields can't be changed by editing the document body or by AI.
- **Web-app access:** the web app is set to "Anyone" (the user deployed this on 01-Dec), so the page loads without Google's session check. All data still requires the app's own Google sign-in, which is verified server-side. This setting removes the multi-account error.

## 4. Pending items (cannot be completed by the system, needs HR/Admin)
1. Admin must fill `DOC_SIGNATORY_NAME` and `DOC_SIGNATORY_DESIGNATION`. Issue is blocked until then.
2. Admin and HR must replace the 23 PROPOSED clause texts and 29 PROPOSED templates with Crux's approved wording and approve them. The starter wording has not been legally reviewed.
3. Admin must grant the "Document approver" role to the approving authorities.
4. Answer the SOW questions:
   - Q1: which HRMS is used, so the manual HRMS reference can later become an integration.
   - Q2: confirm that salary recovery is outside "hiring charges".
   - Q3: provide the approved letter formats.
5. Optional: `COMPANY_GSTIN` and `COMPANY_CIN`.
6. The live UI was checked only up to the sign-in screen (it loads, version 10). The signed-in screens were verified on the identical code with test data.

## 5. Migration & rollback
**Migration:**
- `setup()` ran on the live data on 01-Dec at 14:22 IST.
- It added the tabs Doc_Templates, Doc_Clauses, HR_Documents, Onboarding, Charge_Control and Invoice_Drafts, plus the columns `charge_status` and `invoice_id` on BA_Receivables.
- It also added the ONB_* checklist rows and the PROPOSED templates and clauses.
- Existing rows were untouched.

**Rollback:**
- Apps Script → Deploy → Manage deployments → Edit → choose version 9 → Deploy.
- The new tabs are ignored by v1.x code, so no data cleanup is needed.

## 6. Deployment status
**Live as version 10** (01-Dec-2026, 14:23 IST) at the existing URL, and the app loads. Document issue goes live once the pending items in §4 are done.

## 7. Template and clause audit (04-Dec-2026)
On Admin's instruction I audited all 29 templates and 25 clauses line by line and approved them. Each one was rendered with complete sample data; none had unresolved placeholders, and every field a template uses now appears in the HR fields form. The approval is applied by a one-time step in `setup()` (property `DOC_LIB_AUDITED=2026-12-04`). It never changes rows that Admin has edited.

Changes made in the audit:
- **Data protection:** the employee and BA clauses now cite the Digital Personal Data Protection Act, 2023.
- **Code of conduct:** now names the prevention of sexual harassment at the workplace (POSH Act, 2013).
- **Governing law:** the courts are those with jurisdiction over the registered office. The earlier "Mumbai" did not match the registered office in Thane.
- **Appointment letter:** two clauses added, transferability and statutory benefits (PF, ESI, gratuity as applicable).
- **Offer letter:** now states that employment after joining is governed by the appointment letter and Company policies.
- **BA termination and non-solicitation:** the fixed "30 days" and "12 months" were removed. They are now required fields (`ba.notice_days`, `ba.non_solicit_months`) set per agreement, so the system never invents commercial terms.
- **BA agreement:** the repeated commercial-terms sentence was merged into one.
- **Warning letter:** the employee's right to give a written response is added.
- **Form fields:** the performance review now asks for the employee code. The KYC checklist now asks for the GSTIN, where HR can write "Not registered".

Still pending: the authorised signatory name and designation. Documents cannot be issued until Admin fills them.
