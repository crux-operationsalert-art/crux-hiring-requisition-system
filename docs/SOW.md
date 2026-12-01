# SOW — Crux India Hiring Requisition & Approval System (HR-FRM-TA-001 digitised)

Version 1.1 · 27-Nov-2026 · Status: **v1.1 built and verified locally (91 backend + 38 UI checks pass); deployment in progress**

## 1. Objective
Replace the email/Word requisition process (HR-FRM-TA-001) with a Google Apps Script web app that handles requests, approvals, BA undertakings, JD library, recruitment tracking, notifications, reporting and a future storage move from operations.alert@ to the HR account.

## 2. Scope
**In:** Google sign-in (any verified Google account); signup with two account types — *Business Associate / Partner* and *Crux – Branch Manager* — and full profile capture; roles (Requester, HR, Finance, Admin) and Department Head routing; 3 hiring tracks; wizard form (sections A–K); Dept Head + Finance (company track only) approvals; BA undertakings (secure link + signed upload); BA rate card with versioning; JD library with versions; HR tracking + ageing; email notifications, reminders, email log + retry; Drive/Sheet setup; backups; archive; migration wizard + rollback; reports (CSV + Sheet); audit log.
**Out (future):** AI suggestions, candidate ATS (CV parsing, candidate portal), e-sign integrations, WhatsApp/SMS.

## 3. Inputs
- Requirements brief (21 sections) + user message of 27-Nov-2026 (signup type buttons + full profile at signup; phased build sequence).
- HR-FRM-TA-001 v1.0 (Word form) — all fields mapped, including interview panel, assessment stages, budget-availability confirmation and section K checklist.

## 4. Key decisions & rationale (Decision / Change Log)
| # | Decision | Why |
|---|---|---|
| D1 | Web app runs **as owner**, access "Anyone with Google account"; identity from **Google Identity Services ID token verified server-side** (tokeninfo: aud, iss, exp, email_verified); key = Google `sub`. | `Session.getActiveUser()` is blank for outside users when executing as owner. |
| D2 | Server-issued session token (random, 8-hour, stored in CacheService) sent with every call; no cookie → no classic CSRF surface. | google.script.run has no auth header. |
| D3 | **Finance is never an approval gate for BA tracks** — enforced in routing *and* in the Finance decision function. Optional info-only email to Finance (setting off by default). | Brief §3 overrides the old form, which asked for Finance references in sections H/I (**conflict resolved in favour of brief**). |
| D4 | Signup asks "Business Associate / Partner" or "Crux – Branch Manager". BA partners may raise only BA tracks; Crux users may raise all three. A BA partner's own email defaults as the undertaking signatory. | User instruction 27-Nov. |
| D5 | Department Head = routing table (Department + optional Zone → primary, alternate). Self-approval blocked; falls to alternate, then Admin-set escalation approver. | Brief §5F. |
| D6 | Any resubmission after "Return for clarification" **restarts the full approval chain**; reinitiation creates a new ID linked to the old one. No approval is ever carried forward. | Safety; brief §9. |
| D7 | Sequence for BA tracks: Dept Head → undertaking generated & sent → BA accepts → Approved to source. | Undertaking terms are frozen after the requirement is confirmed. |
| D8 | Privileged roles (HR/Finance/Admin) can only be granted to emails in `STAFF_DOMAINS` (default `cruxindia.co.in`). | The supplied HR address domain `cruxinida.co.in` is a typo-domain anyone could register → would hand them HR access. |
| D9 | **Outbound email OFF** until Admin confirms the HR address (`EMAIL_ENABLED=FALSE`, `HR_EMAIL_CONFIRMED=FALSE`). Emails while disabled are logged as `DISABLED`, retryable. | Brief §8 + address discrepancy. |
| D10 | IDs `HR-YYYY-NNNN` from a counter in Script Properties under ScriptLock. | Duplicate-proof under concurrency. |
| D11 | Rate changes create a new version row; old row end-dated, never edited. Requisitions store rate_id + version + fee + tax snapshot; undertakings store full terms text. | Brief §7. |
| D12 | Files stay private; requesters download PDFs streamed through the server after an ownership check. | Requesters have no Drive access. |
| D13 | Migration copies into a destination folder the script owner can edit, remaps every stored Drive ID, verifies, then switches; old location is kept and protected (warning-only). Rollback = switch back. Script ownership / Gmail sender move is a manual checklist. | Google does not allow programmatic script-ownership transfer; consumer-account ownership transfer needs acceptance. |
| D15 | Wizard never re-renders while the user types or tabs between fields (found by UI test: a value could be lost). | UX/data safety |
| D16 | Signup type also sets wizard defaults: BA partners get firm, location and their own email pre-filled as the undertaking signatory. | Fewer text boxes |
| D17 | HR mailbox confirmed **hr@cruxindia.co.in**; email enabled by default. | Management confirmation 27-Nov |
| D18 | Finance receives an information-only "new BA receivable" email and sees a **BA receivables register** (committed → due/recovering → adjusted in BA claim). Never an approval gate. | Management 27-Nov: receivable adjusted from BA claim in tool and email |
| D19 | **One lifecycle engine** (`transition_`): an allowed-transition table; every status change also moves the stage/TAT log, pending-with, BA undertaking, BA receivable, conversation thread and audit log in the same locked write. | "One change updates all" |
| D20 | HR actions are **greyed out** until approvals are complete; sourcing is locked until 7 requirement gates are met (approvals, JD, HR verification, recruiter). Recruitment moves are sequential (backward moves need a note). | Management 27-Nov |
| D21 | **Conversation chain** per requisition: comments (emailed to all participants), internal HR/Finance notes, decisions, system events and every email sent. | Management 27-Nov |
| D22 | **TAT matrix** (Admin-editable, by stage × priority, Sundays excluded) with due dates, hourly due-soon / breach / repeat-escalation emails, time-to-fill targets, TAT reports. | Management 27-Nov |
| D23 | Code published on public GitHub; installs/updates via Apps Script API (`installer/`). No secrets in the repo (client ID lives in Script Properties). | Management 27-Nov |
| D24 | Google Sign-In via a GitHub Pages relay page pinned to the app's exact sandbox origin + server-issued one-time nonce (Google now rejects `googleusercontent.com` origins). | Found during live deployment 27-Nov |
| D25 | Head office is Mumbai (not Pune). Signup button renamed "Crux – Internal" (all Crux employees, not only branch managers). Company track pre-selected for internal users. | Management 27-Nov |
| D26 | All emails sent as Crux India HR with Reply-To hr@cruxindia.co.in; sent *from* hr@ once that address is verified as a Gmail "Send mail as" alias on the deploying account. Requester copied on every update except internal-only notes. | Management 27-Nov |
| D27 | Gemini (gemini-flash-latest) drafts JDs on request, per-user daily limit 25. API key kept only in Script Properties (GEMINI_API_KEY), sent as a header, never to the browser or GitHub. Drafts are always reviewed by a person before use. | Management 27-Nov |
| D28 | UI redesign in Crux brand colours with logo, company details footer, Help page with escalation matrix (L1 HR, L2 Ops Admin, L3 to be configured), TAT matrix and approval routes. 10 new JDs (Back Office Executive, Client Coordinator, MIS, Data Entry, Field/Tele-verification, QA, Team Leader Ops, Relationship Manager, Collection Executive). | Management 27-Nov |
| D29 | Speed: sheet reads are shared between clicks (CacheService, versioned per tab in Script Properties so a write is visible to the next click); audit/conversation/email log rows are written in one batch per click; emails and PDFs are sent/built by an every-minute background job instead of while the user waits; screens show the last copy instantly and refresh in the background. | Management 27-Nov ("tool is really slow") |
| D30 | Signup page re-appearing: the "registered?" check now tolerates Sheets turning TRUE into a checkbox value; new rows are written as plain text. | Bug report 27-Nov |
| D31 | Finance approver = sneha.radhe@cruxindia.co.in. Finance can approve in one click; cost centre / budget period / one-time cost removed from the form. | Management 27-Nov |
| D32 | First approver = Department Head set by Admin per department (Admin → Approvers, one click, auto-invite); if none, the requester's reporting manager (asked at signup, auto-invited). Admin can switch to manager-first. | Management 27-Nov |
| D33 | Rate card = position-wise monthly gross (Graduate, base experience, Mumbai/Thane), 38 positions proposed from Nov-2026 job-board/salary-survey ranges and Maharashtra minimum wage; adjusted by experience, education and city multipliers; BA hiring fee = fixed fee or 8.33% of yearly gross. Requests capture experience and education and fill pay automatically. AI market check available. | Management 27-Nov |
| D34 | Form simplified to Basics → Why → The role → Pay → Check & send, plain words, optional fields under "More details"; CTC always calculated; AI "Suggest" on long text fields. | Management 27-Nov |
| D35 | Emails: HR signature as per the sample (default Mohini Ghadge, Assistant Manager HR; an HR user who acts signs with their own name/designation); company details from cruxindia.co.in (Crux Risk Management Pvt Ltd, #301 Surya Sadan, Naupada, Thane W; +91 77100 77167). | Management 27-Nov |
| D36 | Sending from hr@: Gmail "Send mail as" needs hr@ SMTP credentials, so a small relay runs in the hr@ account (installer/mail-relay.gs) and accepts mail only from the app's Google identity – no password stored. Until it is installed, mail goes from operations.alert with Reply-To hr@. | Found 27-Nov |
| D37 | Shift 10 AM – 7 PM, Mon–Sat: TAT counts working hours only (9 h = 1 working day; existing matrix converted once); reminders/escalations are sent only in shift hours. | Management 27-Nov |
| D38 | HR can record an approval given outside the tool (WhatsApp, email, phone, in person, signed form) for Department Head, Finance or BA undertaking: approver email (editable), channel, note and screenshot/evidence, plus a confirmation tick. The request moves on, the approval history shows "recorded by HR", and the approver is emailed that HR approved on their behalf. | Management 28-Nov |
| D39 | Finance (and Admin) can edit the rate card and BA recruitment fees (sidebar → Rate card). Default BA fee = 9% of gross annual salary (monthly gross × 12, midpoint of the range) when no fixed fee is set. | Management 28-Nov |
| D40 | HR mail relay deployed in hr@ (Web app, execute as hr@, domain access). MAIL_RELAY_URL set as Script Property; `sendTestEmail` (editor) verifies mail goes out from hr@. | Management 28-Nov ("critical") |
| D41 | Relay redeployed with access "Anyone" and caller check by Google token (tokeninfo, only operations.alert allowed). Main app sends the token in the request body, with no Authorization header, because that header caused HTTP 403. Verified 28-Nov 10:39: `sendTestEmail` → "SENT (sent FROM hr@ via relay)". Live app redeployed as version 7. | Management 28-Nov |
| D42 | Email links always use the public /macros/s/…/exec URL. The link from getService().getUrl() could be the editor-only /dev link or the domain-only /a/macros link, which showed "Sorry, unable to open the file". setup() now stores APP_URL. Live app redeployed as version 8 on 1-Dec; the app opens normally. | User 1-Dec |
| D14 | Statutory cost auto-estimate uses Admin-editable rates (PF 12% on basic capped ₹15,000, ESIC 3.25% if gross ≤ ₹21,000, gratuity 4.81% of basic, basic = 50% of gross). Labelled "estimate". | Brief §14; rates change. |

## 5. Platform limitations (Google)
1. Google rejects the Apps Script sandbox origin for Sign-In → relay page on GitHub Pages (see D24).
2. Quotas: email recipients/day ≈100 (consumer) / 1,500 (Workspace); 6-min execution per call (migration runs in resumable batches); trigger runtime 90 min/day consumer.
3. Uploads via the web app capped at 10 MB/file by design.
4. Drive ownership transfer by script works only inside the same Workspace domain; otherwise manual acceptance or a Shared Drive.
5. Mail goes from the deploying account or a verified send-as alias only.
6. Sheets as database: fine to ~50k rows per tab; LockService serialises writes.

## 6. Deliverables & file checklist
| File | Purpose | Status |
|---|---|---|
| appsscript.json | Manifest, scopes, web app config | Done |
| Config.gs | Constants, sheet schemas, default settings, seeds | Done |
| Code.gs | doGet, include, setup(), triggers, API router | Done |
| Auth.gs | GIS verification, sessions, roles, signup | Done |
| Database.gs | Sheet CRUD, locking, sanitising, audit log | Done |
| DriveService.gs | Folders, uploads, PDFs, secure download | Done |
| RequestService.gs | Drafts, submit, routing, smart suggestions, HR tracking | Done |
| ApprovalService.gs | Dept Head / Finance decisions, HR verify | Done |
| UndertakingService.gs | Generate, link, accept, upload signed copy | Done |
| JDService.gs | Library, versions, clone, upload, suggest | Done |
| RateCardService.gs | Versioned rates, lookup | Done |
| EmailService.gs | Templates, send, log, retry, reminders | Done |
| AdminService.gs | Settings, users/roles, lookups, routing, templates, audit | Done |
| MigrationService.gs | Wizard: check, dry-run, backup, copy, verify, switch, rollback, ownership | Done |
| BackupService.gs | Scheduled backup, archive | Done |
| ReportService.gs | 11 reports, dashboard counts, ageing | Done |
| Index.html / CSS.html / JavaScript.html | Single-page responsive UI | Done |
| docs/SETUP_GUIDE.md, docs/TESTING_CHECKLIST.md | Deployment + test scripts | Done |

## 7. Risks / known limitations
- Not yet run inside Google: it can't be from this workspace. Backend logic was verified with mocks (70 checks) and the UI in headless Chrome (30 checks, 0 JS errors). Running TESTING_CHECKLIST §B live is the acceptance step.
- The Google Sign-In button inside the Apps Script sandbox iframe depends on registering the sandbox origin (SETUP_GUIDE §4.2). This is the most likely first-run issue.
- HTML→PDF output is plain (Apps Script converter); good enough for records, not branded print.
- Sheets is not a transactional DB: optimistic `row_version` check prevents lost updates but heavy concurrent editing of the same request will return "refresh and retry".

## 8. Open questions (not blocking)
1. ~~Correct HR address~~ — resolved: hr@cruxindia.co.in.
2. Finance approver emails, Department Head routing table, BA rate card values — to be entered by Admin.
3. Is cruxindia.co.in on Google Workspace? If yes set `STAFF_REQUIRE_HD=TRUE` for stronger staff-identity checks.

## 9. Acceptance criteria
All 24 scenarios in TESTING_CHECKLIST pass on the live deployment; no BA request ever shows "Pending Finance"; old requisitions keep their fee after a rate change; migration verify shows 0 mismatches before switch.

## 10. Status / next actions
Built → deploy per SETUP_GUIDE → Admin fills settings → run checklist → enable email.

## 11. Final audit (requirement → evidence)
All 21 brief sections and the 27-Nov signup instruction are mapped to code. The 24 test scenarios are automated in tests/run_tests.js and their results are recorded in TESTING_CHECKLIST §A. Open items are only the configuration values in §8.
