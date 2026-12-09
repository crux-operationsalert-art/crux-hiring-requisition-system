# HR Governance v3 – release record (09-Dec-2026)

Public repository: this file holds no employee names, salaries or personal emails. Employee seed data is in a private file in the app
account's Drive (`GOV_CASES_FILE_ID`); the Company Policy PDF is in the same Drive (`GOV_POLICY_FILE_ID`).

## What the release does
- **MD-directed direct requirement.** Seven stages (requisition, department head, finance, HR screening, shortlisting, interview, offer
  approval) are recorded as *"Bypassed — MD-directed direct onboarding."*. The record keeps the requesting authority, the real initiating
  user, the timestamp, the reason and the instruction reference. Hiring closes immediately. Separate stages are tracked for documents issued,
  acceptance, onboarding and statutory/HR records.
- **One employee document.** The *Appointment Letter with Annexures A–F*:
  - A – compensation, with the PF and TDS Yes/No choices;
  - B – role, responsibilities, KRA/KPI scorecard and authority, taken from the approved Position Charter, plus additional-responsibility schedules;
  - C – statutory particulars under OSH Code Central Rules 2026, Rule 6;
  - D – undertakings and Company Policy acknowledgement;
  - E – joining documents, nominations and employee information;
  - F – acceptance.

  It is printed on the Company letterhead (logo, legal name, address, CIN, page numbers) as a PDF and an editable Word file. The Company
  Policy goes with it.
- **One internal HR file.** It covers the override record, payroll validation (every salary version, the rules used and their sources),
  the decisions register, the 10-point audit, assignments and the audit trail. It is never emailed.
- **10-point document audit.** A letter is FINAL only at 10/10. The checks:
  1. Company identity
  2. Reference and dates
  3. Employee and position particulars
  4. OSH particulars
  5. Compensation confirmed, approved and reconciled
  6. Terms confirmed
  7. Charters approved and assignments validated
  8. PF and TDS choices recorded
  9. Policy and legal protections
  10. No placeholders or blocking issues
- **Issue dialog.** It shows the decisions still needed with their options (joining date, compensation basis, recipient, reporting authority,
  terms, PF/TDS, salary approval), then the audit, the recipient and copies, what is attached and what is never emailed, and the sender. The
  sender is either the HR mailbox (relay v3) or the app account named "Crux India HR" with replies to hr@; the record shows the real sender.
  One click applies the decisions, regenerates and sends. Duplicate sends are refused, and a failed send marks nothing as issued.
- **Salary engine.** Company CTC model: CTC = gross + employer PF (with EPF admin/EDLI) + other employer statutory contributions; employee
  PF, PT and TDS are deducted from gross; gratuity is outside CTC (setting `SAL_GRATUITY_IN_CTC`). PF and TDS are Yes/No: PF cannot be
  switched off where it is mandatory, and switching TDS off shows the liability warning. Rules are effective-dated with sources; EPF admin
  0.50% and EDLI 0.50% are verified against EPFO.
- **Approvals instructed on 09-Dec-2026.** The National Head – Risk Operations (HR function) asked for audit to 10/10 and approval.
  - Applied:
    - Position Charters (Branch Manager, AVP CC&S, EA schedule) completed, open points resolved with their recorded reasons, and approved.
    - Employment terms confirmed from the Company Policy (June 2026).
    - Assignments validated.
    - Company Policy registered.
    - CIN set (U74999MH2015PTC271164, public MCA record).
    - Pending Document Centre templates and clauses audited, and those passing every check approved.
  - Left for HR in the issue dialog, because they are the employee's facts:
    - joining date
    - compensation basis
    - recipient email
    - reporting authority
    - branch-role question
    - PF/TDS choices and salary approval
- **Email fix.** Approve / Send back / Reject buttons now go only to the decision-makers (department head, Finance or the escalation
  approver). The requester and anyone copied get an information copy without buttons.
- **Gemini.** Retries with back-off on 429 and 5xx errors (`AI_RETRIES`, default 2).

## Tests
| Suite | Result |
|---|---|
| Backend v1 | 133/133 |
| Backend v2 | 195/195 |
| Backend v3 (governance) | 33/33 |
| UI v1 | 56/56 |
| UI v2 | 42/42 |
| UI v3 | 18/18 |

Tests use a synthetic fixture (`tests/fixtures/gov_cases_test.json`) with fictitious names.

## Deploy
1. Merge to `main`.
2. In the Apps Script editor, run `updateFromGitHub`, then run `setup`.
3. Deploy → Manage deployments → Edit → New version.

On the first signed-in call (or in `setup`), data correction `2026-12-09-e` runs once.

For sending from the HR mailbox, update the hr@ relay with `installer/mail-relay.gs` v3. Until then, the dialog offers the app-account sender.

## Rollback
Redeploy the previous version from Manage deployments. Branch `backup/before-governance-v3` holds the pre-release code. New tabs and
columns are additive.

## Known limits
- Establishment registration number (Shram Suvidha / Shops & Establishments) is not set; it is a warning only (`COMPANY_EST_REG`).
- EA time split is a proposal until the MD validates it.
- Statutory minimum wage for KA/MH is not loaded; this is a warning only.
- Acceptance is recorded by HR. Replies saying "I accept" are evidence and are not auto-processed.
