# SOW v4: Joining Kit Generator and the single HR journey

Version 1.0 · 15-Dec-2026 · Status: **built and tested; deployment as version 28**
This repository is public. This file holds no employee names, salaries or personal data.

## 1. Objective
1. Generate the Crux employee joining kit for **any designation**, exactly to the *Crux HR Document Kit Generator – Master
   Specification v1.0* (10-Dec-2026). Where the specification and a golden example differ, the specification wins.
2. Give HR **one journey per hire**: request → approvals → recruitment → candidate and joining details → role and KPIs → salary →
   particulars → documents (audit) → one email with the kit → tick-only onboarding checklist → finished. Every pending item must link
   to the place where it is fixed.

## 2. Scope
**In:**
- Appointment letter (clauses 1–21, Annexures A–F).
- Role SOP.
- Confidentiality Agreement (access tier T3/T4) with its delegated-access and personal-device variants.
- Company Policy & Code of Conduct, attached as the common file.
- Asset Issue Form.
- Role design (KRAs, KPIs and sub-parts, SOP content, access tier), taken from the designation-family library in spec §6.12 and
  optionally tailored by Gemini. The design is approved by HR before issue.
- Spec §13 quality checklist as the issue gate.
- Spec §4 numbering and file names.
- Welcome announcement banner (16:9) in the Crux style from the samples.
- Unified journey page, with the dashboard, HR desk, onboarding and governance lists all opening it.

**Out:**
- Lifecycle letters (spec §1.2).
- Exit kit.
- E-signature.
- Wet-ink stamp-paper execution, which stays manual.

## 3. Inputs
- Master Specification v1.0.
- Golden examples (uploaded 15-Dec): Neha appointment letter v2, SOP v1, Confidentiality Agreement v1.
- The current system draft for a back-office hire, which was incorrect: placeholder KPIs, "(proposed)" terms, wrong skill category,
  the reporting authority's e-mail used as the signatory, the "acknowledgement" wording, the asset table, and the jurisdiction.
- Welcome banner samples (3).
- User instructions of 15-Dec.

## 4. Decision / Change log
| # | Decision | Why |
|---|---|---|
| J1 | The specification is the source of truth. Golden-example wording is reused where the specification is silent. | Spec preamble |
| J2 | Role design lives in the Position Charter (`content.design`). A role with no approved design blocks issue. A draft comes from the designation family (spec §6.12), optionally tailored by Gemini. Targets left to the reporting manager (spec §6.8). | Nothing invented; HR approves |
| J3 | The initials line is printed at the foot of every page, in the footer band. The generator (Word → Google conversion) cannot detect where text ends on each page, so it cannot place the line "immediately after the last line" or strike through blank space (spec §8.4B). | Technical limit, flagged to HR |
| J4 | Bottom margin is 1700 twips. Spec §12 says 1418 and §8.4B says 1700; 1700 leaves room for the initials line. | Spec conflict |
| J5 | The Company signatory defaults to the authorised signatory in Settings (Virendra Pal, Managing Director, per spec §2). The signature-and-stamp image is an optional setting; it is never placed on wet-ink-only documents. | Spec §2, §8.4B |
| J6 | Confidentiality Agreement clause numbers never change. For T3, clause 5 states that no delegated access is given. Without a personal device, clause 7 states that one is not permitted, and Schedule 3 is left out. | Cross-references (spec §8.5) stay valid |
| J7 | The category of skill defaults by level: manager/AVP/specialist → "Highly skilled (managerial / professional)"; executive → "Skilled". HR can change it in the role design. | The spec default is wrong for executive roles (minimum-wage category) |
| J8 | Addresses are cleaned. When the State is missing, it is derived from the PIN code prefix. Common e-mail domain typos (gmal.com etc.) block issue until corrected. | Spec §8.1 / §13.2 |
| J9 | Kit email = Appointment letter PDF + SOP PDF + (Agreement PDF) + Policy PDF + Asset Issue Form PDF. Word files stay with HR. The Agreement is marked for wet-ink execution on stamp paper. | Spec §1.1, §8.4B |
| J11 | The JD is no longer e-mailed with the kit. Spec §1.1 lists the kit, and the SOP replaces the JD for the employee. The JD stays in the library and on the requisition. | Spec prevails |
| J12 | Welcome banner: Slides REST API under the existing Drive authorisation (no new permission). It shows the employee's initials instead of a photo, because photos are not stored in the tool. HR can add a photo in the kept Slides file. | No employee documents in the tool |
| J10 | One journey page per hire, keyed by requisition or onboarding ID. All lists and tasks open it at the right step. | User 15-Dec |

## 5. Deliverables and status
| Item | Status |
|---|---|
| v27 deployed (10-Dec HR instructions) | Done 15-Dec |
| Role design model: six designation families, access tier, category of skill, travel band; editor; AI tailoring; approval gate (`RoleDesign.gs`) | Done |
| Appointment letter to spec §7, clauses 1–21 and Annexures A–F (`GovKit.gs`) | Done |
| SOP generator (spec §9) | Done |
| Confidentiality Agreement (T3/T4), clauses 1–23, Schedules 1–3 (spec §11) | Done |
| Asset Issue Form; file names and references (spec §4); kit e-mail; initials footer | Done |
| Spec §13 checklist (12 checks) as the issue gate, each failure linked to its fix | Done |
| Journey page + link fixes (dashboard, HR desk, governance, onboarding, e-mail links) | Done |
| Welcome banner (Slides API, PNG + editable Slides file) | Done (live check pending) |
| Tests: v1 133, v2 197, v3 51, UI 56 + 42 + 24 – all pass | Done |

## 6. Risks / limitations
- Initials placement (J3).
- The Company Policy Rev. 1 file must be the one in the Policy Library. If the stored file is an older version, issue shows a warning.
- AI drafts can be wrong and are always reviewed by HR before approval.

## 7. Acceptance criteria
- A generated kit for an AVP with EA responsibility (T4, personal laptop), an Operations Manager (T2) and a Back Office Executive (T1)
  passes every spec §13 check, with:
  - no "acknowledg" wording;
  - no placeholders;
  - KPI weights totalling 100%, each at least 10%;
  - the correct cross-references;
  - the jurisdiction text in every document.
- From any pending item, HR reaches the exact place where it is fixed in one click.

---

## v5 — One Hiring tab, People (current staff), lag audit (15-Dec-2026)

**Objective.** One place for every hire (request → approvals → recruitment → onboarding → joining kit e-mailed → checklist), one place for current staff (letters on request, exits by type), and no broken links or wrong data in the flow.

**Issues reported and root cause**
| # | Issue | Root cause | Fix |
|---|---|---|---|
| P1 | "3" shown as the candidate name when starting onboarding (HR-2026-0006, Pune BOE) | The free-text "Selected candidate(s)" field held the number of positions and was copied into the dialog | Field now takes names only (numbers refused); dialog never prefills a number or a list; shows positions / already onboarding / left and pick-chips for the names on the requisition |
| P2 | Clicking a "pending" item for Pratiksha Chougule went nowhere | The onboarding "Pending" table had no links | Every pending item scrolls to the checklist line, the requisition or the document section; "Candidate selected" now completes itself once the record has a real name |
| P3 | HR Governance, Onboarding and HR desk overlapped | Three entry points to one journey | One **Hiring** tab (list by next step → one journey page per hire); setup tools moved to **HR setup**; Onboarding and Document Centre removed from the HR menu |
| P4 | Lag | Journey page made 4–5 calls one after another and computed the 12-check audit twice; kit PDFs converted one by one; send dialog rebuilt the kit | One composite call, results seeded to the page; audit memoised per write; PDFs converted in parallel; internal file built only after a successful send; send dialog opens without rebuilding |

**People (current staff)** — decisions
- D1. Register keyed by branch + employee code (codes repeat across branch sheets).
- D2. Import from the PAN-India workbook in the app (every branch sheet; header row found by "Name" + "Designation"); fields edited in the app are kept; a status set by an exit is not overwritten by a later import.
- D3. Privacy: last 4 Aadhaar digits only; PAN not imported; the workbook copy is deleted after reading. Nothing from the workbook is in the code repository.
- D4. Letters: Bonafide (purpose: police verification, bank, address proof, loan, visa, other; optional addressee such as the SHO) and Experience certificate.
- D5. Exits by type, each with a tick-only checklist (a note required per tick) and its documents:
  - Resigned – serving notice: acceptance letter, exit undertaking, relieving letter, experience certificate.
  - Resigned – without full notice: as above plus a recorded recover/waive decision for the shortfall.
  - Absconded: absence notice (report or explain in 7 days) → final "treated as abandoned" letter only after 7 days; no relieving letter.
  - Terminated: needs show-cause date, the recorded finding and the notice-pay decision; experience certificate on request, no relieving letter.
  - All: handover, assets, access revocation, F&F within two working days (Code on Wages, 2019), PF/ESI/HRMS update. An exit closes only at 100 %, and closing updates the register.
- D6. **No post-employment non-compete.** A restraint on working elsewhere after employment is void in India (Indian Contract Act, s.27), so the exit undertaking uses confidentiality without time limit plus a **6-month non-solicitation / non-dealing** covenant (clients dealt with in the last 12 months, staff, BAs, vendors) and states that it does not stop lawful employment.

**Validation.** Node suites 133/133, 197/197, 61/61; UI suites 56/56, 42/42, 28/28 (People: list, bonafide, absconded exit). Letters rendered and checked visually (bonafide, exit undertaking, termination).

**Open / risks.** The staff workbook must be loaded once by HR in People (it carries Aadhaar/PAN, so it is not loaded from here). Personal e-mail addresses are not in the workbook — HR adds them per person when sending. Banner Slides API not yet confirmed live.

---

## v5.1 — First-time-user walkthrough of the live tickets (16-Dec-2026)

**Method.** The live database was copied into a local copy of the app (not committed) and every live ticket (HR-2026-0006: Patiksha/Pratiksha Chougule, Resham Khan, Pratiksha Nagesh Sawant; Mahendra; Neha) was clicked through: every step chip, every "fix" link and every button.

| # | Found | Fix |
|---|---|---|
| W1 | HR-2026-0006 still "Approved – HR to start hiring" with 3 people onboarding → false "Start hiring" task and TAT-breach e-mails to HR, Ops and the requester | Requisitions follow their onboardings automatically (candidate names, offer made / filled, HR checks verified from the approval records); runs on onboarding start, joining date, kit sent, onboarding complete, daily, and once now (data fix p) |
| W2 | Preview / kit "can't be seen": Preview opened a new window after a server call (blocked as a pop-up); Generate only refreshed the page; files sat at the bottom of a long register | In-app document viewer (tabs per document, download button); Generate opens the kit immediately; kit documents are one click on the hire page |
| W3 | Welcome banner: Google Slides 403 | Banner drawn in the browser (live preview while typing, optional photo), downloaded or saved to the employee's Welcome folder – no Slides API |
| W4 | 8 separate buttons for joining date, e-mail, gender, PF, reporting authority, terms…, each demanding "evidence" | One joining-details form; evidence optional (recorded as "Entered by <user> in the app") |
| W5 | Particulars typed by hand | "Fill from a document": photo/PDF of Aadhaar/PAN/address proof/resume read by Gemini; only the last 4 Aadhaar digits kept; file never stored |
| W6 | Hire page ~600 lines: finished request block, HR verification locks, interview log, 16 package rows, register, audit | One "Next step" card, the kit card, joining details; finished request folded into one line; salary, role and history folded away |
| W7 | Step chip notes showed internal codes (JOINING_DATE_MISSING…) | Plain "N to fill in – click here"; the chip opens the form |
| W8 | Checklist area showed the same items twice (Pending + Checklist) and a second documents table | One checklist on the hire page |
| W9 | New joiners never reached People | Added to the staff register when the kit is sent; marked working on completion |

**Data observations for HR (not changed by the system).** Onboarding ONB-C1F7F6AC is named "Patiksha Chougule" (personal e-mail suggests "Pratiksha"). Resham Khan's personal e-mail is "…@gmal.com" (likely gmail.com) – the kit already went there on 12-Dec.

## v5.5 – Signatures, tense-aware exit mail, corrected e-mail (18-Dec-2026)

| Requirement (HR, 18-Dec) | Work | Verification |
|---|---|---|
| E-mails/letters follow tense (LWD past → "was") | caseState_ (past = LWD < today); RESIGN_ACCEPT, RELIEVING, mail body worded by tense | v3 P10, P15, P17 |
| Wording follows checklist ticks (handover, assets, undertaking, F&F) | Thanks for done items, asks only for pending ones | v3 P15, P17 |
| No acceptance letter after LWD | caseSuggest_ drops RESIGN_ACCEPT when past; UI marks it "not needed"; ACCEPTANCE step auto-ticked when relieving is sent after LWD | v3 P14, P17 |
| HR (Shantanu Suravase) signs every document by default, with signature + Company stamp | Data fix r; DOC_SIGN_FILE_ID + DOC_STAMP_FILE_ID (Drive, not repo); DocRender embeds both images; joining kit: all documents except internal file | v3 P18; visual check of rendered PDF |
| Tick someone else → upload signature, saved for future | Signatures.gs (DOC_SIGNATORIES library, images in Drive "Signatures"); page removes background before upload; picker on exit letters and in the joining-kit decision | v3 P16, P19 |
| Tell Vicky to ignore the earlier e-mail | "Send corrected e-mail": fresh signed letters; subject "Revised – please ignore…"; body cites dates/refs; earlier letters marked replaced | v3 P17 |
| Remove jurisdiction paragraph from letters | Removed from all staff letters; kept in the appointment letter clause 20, CNDA and exit undertaking (agreements) | v3 P6, P15 |
| (found) "from ." when DOJ missing | Relieving omits period; experience certificate needs DOJ (editable in Details) | v3 P16b |

### v5.7 – Who signs (HR instruction 22-Dec): no uploaded signature → HR signs; uploaded → that person signs (sigEffective_; test v3 P22)

### v5.6 – Preview before every e-mail (HR instruction 22-Dec-2026)
No e-mail leaves without a preview: exit/staff letters, bonafide/experience certificates, the joining kit and the welcome announcement each open a "check before sending" window showing From, To, CC (editable for letters and kit), BCC, Reply-to, subject, the message exactly as rendered with the signature, and every attachment (openable). Send attaches exactly the previewed letters (same reference numbers); a stale preview is refused. Tests: v3 P20, P21, G6p, W0; UI U5p.

## v5.8 – One reminder e-mail per person + recruitment inside the hire page (22-Dec-2026)

**Objective.** (1) Stop the flood of reminder e-mails: one e-mail per person per day listing everything pending with them. (2) Run screening and interviews inside the existing hire page (no new tab), with as few steps as possible.

**Evidence (live Email_Log, 18–22 Dec).** 20 "TAT BREACHED" e-mails, 5 every morning (one per requisition HR-2026-0001/3/4/5/9), each to hr@ plus operations.alert / Shantanu / Sneha / Anuja / Virendra / Manish.

**Scope / requirements**
| # | Requirement | Design |
|---|---|---|
| R1 | One reminder e-mail per person | Hourly TAT scan no longer mails per requisition. Once a working day each person gets ONE digest: overdue items, items due soon, interview feedback pending – each with a link. HR "Remind everyone" also sends one e-mail per person. Stage log still records breaches/escalations. |
| R2 | Candidates inside the hire page | Section "Candidates and interviews" on the hire (journey) page, under the request. Add candidate (name, mobile, e-mail, source, optional résumé) in one dialog; duplicate mobile/e-mail warned. |
| R3 | Schedule interview + Gmail link to interviewer | One dialog: round, interviewer, date/time, mode. Saves the round and gives one-click "Open in Gmail" (pre-filled e-mail to the interviewer, from hr@) and "Add to Google Calendar" (invite with Meet), plus a Gmail draft for the candidate. Nothing is sent by the app. |
| R4 | Checklist and comments per round (HR and other rounds) | "Record feedback": checklist for the round type, rating 1–5, result (move on / reject / hold), comments. |
| R5 | Selection → onboarding | "Select" marks the candidate selected and opens "Start onboarding" pre-filled (name, e-mail, mobile). |
| R6 | Requisition status follows silently | First candidate → Finding candidates/Shortlisting; first interview → Interviews (no e-mails, gates respected). |
| R7 | Forgotten items | No-show / reschedule / cancel a round; rejection reason; withdrawn candidate; feedback pending flagged in the digest; personal data minimal (no CTC/ID numbers stored beyond notes HR types). |

**Assumptions.** "gmail link" = a Gmail compose link opened in HR's own Gmail (hr@), so HR sees and sends it; the calendar invite is created in Google Calendar by HR (one click), which adds the Meet link.
**Acceptance.** Unit + UI tests for digest (one mail per person), candidate flow, links; live deploy.
**Result v5.8 (22-Dec).** R1 digest – DigestService.gs (hourly scan updates the stage log only; one digest per person per working day; "Remind everyone" = one e-mail per person). R2–R7 – CandidateService.gs + hire-page section "3 · Candidates and interviews". Verified: unit v1 L13 (no per-requisition breach mail; one digest to hr@), v2 F5 (one e-mail per person), v3 C1–C11; UI U16–U19. Not built (kept simple): interviewers entering feedback themselves (HR records it or pastes their reply); a "withdrew" button (use "Not selected" with the reason).

### v5.8.2 – Exit status follows the last working day (22-Dec)
Before: a person's status changed only when the whole exit checklist was closed (except "serving notice"), so Vicky Salvi (resigned, LWD 11-Dec, 9/11 ticks) still showed Working. Now for every open exit: LWD ahead → Serving notice; LWD passed → Resigned / Terminated; absconded → Absconded; checked hourly and applied once to existing exits (data fix s – on live data only Vicky changes). A voided exit restores the earlier status. Also: re-saving a signatory keeps its id (fix for "Choose who signs the letters"). Tests v3 P23, P24.

### v5.8.3 – Digest delivered once, with a button per task (23-Dec)
Evidence (operations.alert inbox + Email_Log): per-task "TAT BREACHED" mails stopped after the 22-Dec 11:13 deploy; but each daily digest arrived twice (logged once) – the hourly job and the every-minute mail queue picked up the same queued row together. Fix: each queued e-mail is claimed under the script lock (re-read from the sheet, marked SENDING) before sending, for ALL app e-mails. Digest: every task has its own button named for the action (Approve or return / Start hiring / Add candidates / Record feedback / Follow up…); interview links fixed to the hire page. Tests v3 D1, D1b, D2.

### v5.9 – Requester shares references / final pick; Shivakumar's approver (23-Dec)
- "Manish still shown as head": APPROVAL_ROUTE is MANAGER_FIRST (set 5-Dec), so requests go to the requester's reporting manager; Shivakumar's was Manish. HR decided: keep "reporting manager approves"; Shivakumar's reporting manager changed to Virendra Pal (live data, audited) and HR-2026-0011 (returned) re-pointed to Virendra; a resubmit routes to Virendra (verified live).
- Requester (or the approving head) can, once the requirement and cost are approved, share on the request page: a reference (HR screens/interviews) or the person already selected (goes straight to "Selected" → HR verifies and starts onboarding; a note on how they were selected is required). They see only their own entries with status. HR is told in the request conversation and in the daily e-mail ("Candidates shared by requesters" with Start onboarding / Screen candidate buttons). Tests v2 RF1–RF5; UI requester share.

## v5.9.2 – 23-Dec-2026: named approver, new company intro
- **Request:** "Department head of Shiva still shows Manish – who approves?"; the company intro on JDs is too operational.
- **Finding:** live data already routes HR-2026-0011 to virendra.pal (reporting manager). Manish appears only as the person who *returned* it. The screen never named the next approver, so the old decision read as the current one.
- **Change:** request view now carries `next_approver` (name + why) for Draft / Returned / Pending; shown in "Where it goes", the "Sent back" alert, and the lifecycle card ("First approval: Virendra Pal – Reporting manager · earlier returned by Manish").
- **Change:** JD/poster default "About CRUX" rewritten to a short candidate-facing intro (risk management, over two decades, pan-India, nationalised/private banks and NBFCs). Settings → JD_COMPANY_ABOUT still overrides it.
- **Verified:** tests 134/204/100, UI 58/42/33; live-copy check returns "Virendra Pal – Reporting manager" for HR-2026-0011.

## v6 – 23-Dec-2026: full test sweep + UX upgrade (entry to exit)
**Objective.** (1) Test every logic, flow and function as a first-time user would, fix what breaks. (2) Upgrade the look and flow so every role (requester, BA, approver, Finance, HR, Admin, candidate/new joiner) can use it without help: easy to follow, attractive, fewest steps.

**Scope.** Only what exists today: requisition → approvals → recruitment (candidates, interviews) → offer/joining kit → onboarding → People (letters, exits). Out of scope: performance management, payroll.

**Decisions (user, 23-Dec).**
- New company intro is right ("over two decades", "nationalised banks, private banks and NBFCs").
- Regenerate **all** already-made JDs/posters with the new intro.
- Keep the poster figures (₹5,000 Cr+, ~85% of India, 98%).
- Approval routing unchanged (reporting manager first).

**Method.**
1. Map every API route to a test; add an end-to-end journey on a copy of the live data, per role.
2. Walk every screen per role (local UI server, screenshots); log friction.
3. Upgrade: design system (type, colour, spacing, components), navigation and role home pages, plain-language labels, empty states, mobile.
4. Re-test (unit, UI, live copy), deploy, check live.

**Acceptance.** All suites green; every route covered; each role can complete its tasks from its home page; no function removed; works on a phone; no new personal data in the repo.

**Risks.** Live users mid-work during deploy (deploy in one version, no data migration); UI tests coupled to old labels (update with the change).

### v6 – results and change log (23-Dec-2026)
| Requirement | Work done | Evidence | Status |
|---|---|---|---|
| Regenerate every JD/poster with the new intro | Data fix `2026-12-23-t`: 2 reference JD PDFs + 5 unissued joining-kit JD pages re-made; the one already e-mailed (Resham v1, 12-Dec) kept as sent | Live Drive: new files 23-Dec 14:09 IST; reference PDF text shows "over two decades", old text absent | Done (v43) |
| Test every logic, flow and function | Route coverage hook (`tests/cov.js`); new tests R1–R5, U1–U3, J1–J4, K1–K3, A1–A11 (v1), V1–V6 (v2), S1–S4, P1–P2, M1, C1–C6, D1–D2, B1, K1, G1, I1 (v3); permission sweep (`tests/sweep_routes.js`); crawl of a copy of live data as all 13 real users | 201 of 206 API routes exercised successfully (rest: Drive-conversion import, ownership transfer, storage attach, two retired upload routes – error paths tested); unit 173 + 215 + 124, UI 58 + 42 + 33, all passing; no write route usable by a stranger; crawl: 0 page errors, 0 failed calls, 0 error toasts | Done |
| Bugs found and fixed | Salary preview with nothing entered gave a technical error; attaching unknown storage gave a raw Google error; dashboard counter expected wrong total | Tests S1, A10 | Done |
| Best UI/UX for everyone | New design system (Atkinson Hyperlegible Next – 0/O and 1/l never mix; quiet white chrome; status stamps; file numbers as dockets; red only for risk); "Now with" shows names not e-mails; late shown in days; one hire trail with short labels; Cancel moved last and quieter; in-app confirm dialogs replace browser pop-ups; HR recruitment fields hidden until approvals are in; requesters no longer see HR's internal checklist; clearer empty states; consistent "+ New requisition"; font loads without blocking (app opens even if Google Fonts is blocked); phone layout checked at 390 px | Screenshots of every page per role (local live copy); UI suites updated for the new page head | Done (v44) |
| Scope | No new modules; performance management and payroll untouched | – | Kept |

**Decision log.** Kept the word "requisition" (the company's own form name). Product title changed to "HR – hiring to exit" (tool now covers joining and exits). Issued documents are never rewritten.
**v6.1 (Version 45, 17:41 IST).** After checking the live app signed in as Admin: profile names that are only an e-mail or "first.last" now read as names (top bar, requester column, "Now with"); counters sit in an even grid; the nine-step hire trail fits on one line on a laptop. Live check: dashboard, Hiring, HR-2026-0011 (deep link from the e-mail), People and a person page all open correctly.

## v7 – 23-Dec-2026: "Reporting manager approval – name", and a calmer, quicker app
**Request (17:45 IST).** (1) Call the first approval "Reporting manager approval" with the approver's name. (2) The tool still "feels like an immature, vast and ordinary Google Script tool": work more on UI/UX, flow and experience.

**Diagnosis (from screenshots of every page as each real user, on a copy of live data).** "Vast": every page stacked every card at once (the hire page ran request → candidates → kit → checklist in one long scroll; a request showed nine cards). "Ordinary": the whole screen re-drew with "Loading…" on every click, a top bar plus a long side menu, generic cards, browser Back left the app. "Immature": the same action twice on screen, jargon ("Dept Head", "TAT breached"), wide gaps before commas (tabular punctuation).

**Decisions.** One sidebar and no top bar on a computer; the hire trail works as tabs (one step on screen, "Next" names what is due); a request is two columns (content left, where it stands right); quick search for everything; type changed to Schibsted Grotesk (file numbers keep the Atkinson mono so 0/O never mix); nothing removed, every existing button kept.

| Requirement | Work done | Evidence | Status |
|---|---|---|---|
| "Reporting manager approval – name" | `firstApproval_` / `firstApprovalRole_`: gates, status ("Waiting for reporting manager"), HR verification tick, request header, approval e-mail ("Your approval is needed"), reminders, help page and dashboard counters use the routed role and name; data fix `2026-12-23-u` rewrites "Now with" on requests already waiting | Unit tests v7 (3 new); UI test updated | Done |
| Calmer shell | Persistent sidebar (search, New requisition, grouped menu, user menu with profile and sign-out); pages swap in place with a thin progress bar and a skeleton (no full redraw); browser Back/Forward work and addresses can be shared (`google.script.history`) | Screenshots desktop + 390 px | Done |
| Find anything | Quick search (Ctrl K / ⌘ K or /): hires, people, requisitions, pages; keyboard-driven | Screenshot | Done |
| Home = what needs you | Needs-you list (overdue first, one button each) + "At a glance" (requisitions, HR operations) in a side column; count on Home in the menu | Screenshots per role | Done |
| Hire page, one step at a time | Trail = tabs; "Next" bar with one button (HR's "verify and assign" when approved); "Show all steps" for the old long view; links between sections still open the right tab | UI v3 updated (step click), all green | Done |
| Request page | Two columns: actions, details in tabs (Position, JD, Pay, BA, Documents, History), conversation; right: who has it now, every step with names and dates, key facts, HR checks; approver panel shows what is asked, pay and why | Screenshots | Done |
| Lists | Instant search (no Enter), chips with counts, avatars, "Overdue" chip on Hiring; My requisitions without own-name column, empty state with one button | Screenshots | Done |
| Polish | Buttons show a spinner while working; toasts centred; dialogs animate, focus the first field, Esc closes; spacing between stacked fields; empty rows hidden in details | UI 58 + 42 + 33 green | Done |

**Not changed.** Server rules, permissions, e-mail preview before sending, issued documents. Performance management and payroll still out of scope.

**v7 live (Version 46, 18:25 IST) and v7.1 (Version 47, 18:37 IST).** v7.1: the Candidates step on a request that is not approved yet says when it opens (instead of jumping to the request); Back ignores a page already on screen; anchors clear the sticky header on phones. Live check as Admin: Home (needs-you list, At a glance), Hiring (chips with counts, overdue chip), HR-2026-0011 and HR-2026-0009 hire pages (trail as tabs, Next bar – "Start hiring – verify the request and assign a recruiter" on the approved one), All hires link, browser Back returns to the hire page; Schibsted Grotesk loads from Google Fonts. Emulated `google.script.history` (handler silent / echo / synchronous) in the local harness: clicks, Back and Forward all work, no repeated renders.
**Known limitation.** On the live system a hire page takes about 6–8 s to open (one server call that builds the request, joining-kit and checklist data); the first call after a new version is slower. The skeleton and progress bar show it is working; making that call faster is the next candidate.

## v7.2 – 24-Dec-2026: faster pages
**Request.** "continue" – the next item was the hire page's load time (6–8 s warm, 12–18 s cold).
**Diagnosis (perfProbe on live).** Each uncached sheet read costs about 0.4–0.5 s; the activity log was never cached and was read on every request page; four list/journey reads wiped the browser's screen cache on every call.
**Done (Version 48, 23:57 IST).** Activity log cached; one Script-properties read per call; candidates and a requester's shared candidates come with the page's single call; reads no longer wipe the screen cache; lists and hire pages load ahead after Home and when the pointer rests on a row; no background redraw while someone types. Unit 176/215/124, UI 58/42/33 green before deploy.

## v7.3 – 24/25-Dec-2026: CRUX Policy link (joining pack and KRAs/KPIs from CRUX Policy)
**Request (23:38 IST).** Link the HR tool to CRUX Policy (its API, key and Apps Script integration code supplied). Answers: joining pack – "Adapt the letters and policies from the Policy link, scrap all that can be replaced and tell the Policy link what's missing in it and has to be made"; KRAs/KPIs – from CRUX Policy.

**Decisions / change log.**
| # | Decision | Why |
|---|---|---|
| C1 | The API key is pasted by Admin in Admin › Settings › CRUX Policy link (masked field) and stored only in Script property `CRUX_API_KEY`; never returned to a browser, a sheet, a log or an e-mail (tested). The API address is the setting `CRUX_POLICY_API_URL` (not in the public repo). | The editor's Script-properties page is read-only once a project has more than 50 properties (user's screenshot, 23:48 IST), and the key must not be typed by Claude. |
| C2 | "Test the link" pings CRUX Policy and copies its roles list to the `Policy_Roles` tab (CRUX Policy stays the source); refreshed daily. | Role matching and pages work without a call to CRUX Policy on every view. |
| C3 | A hire uses CRUX Policy when Admin has switched new packs to CRUX Policy, the link is set up, the hire is a Company employee (not a BA hire) and no HR-tool kit was already e-mailed to them. A hire whose CRUX pack went out stays on CRUX Policy. Switch default: HR tool, until the pack's field formats are confirmed against CRUX Policy's example. | Issued documents are never rewritten; no letter goes out with figures in a format CRUX Policy may print wrongly. |
| C4 | Role: exact title or alias → used; a "similar" title is only suggested; HR chooses otherwise. KRAs/KPIs shown read-only, as CRUX Policy gives them; the role as sent is kept with the pack. | KRAs/KPIs come from CRUX Policy (user's answer). |
| C5 | Readiness = 7 checks (role, employee details, place and joining date, salary approved, PF/TDS, Company representative, no blocking issue) in the same one-form dialog; letter-text checks of the HR-tool kit do not apply. | CRUX Policy writes the letters. |
| C6 | The pack is made at Send (POST /onboarding) – not at preview – and reused while the details are unchanged; changed details make a new pack, the e-mail says it replaces the earlier link, the earlier pack stays on record. | No orphan links when HR cancels a preview; safe retries. |
| C7 | E-mail from hr@ with the personal link, previewed first; recorded as a sent package (history) and on the hire; checklist ticks "Appointment letter issued" on send and "Signed acceptance" / "Policy acknowledgement" when signed (status on demand and daily). | One step for HR; nothing manual to track. |
| C8 | The list of what CRUX Policy still has to make, and what its API needs, is a separate document for the CRUX Policy side. | User's answer. |

**Status.** Version 48 (key box) and Version 49 (the pack flow, switched off until chosen) live. Unit 176 / 215 / 151 (v3 + 26 new: X1–X9, Y0–Y17), sweep 0 errors, UI 58 / 42 / 33, live-copy crawl clean.
**Open.** (1) The user adds the API address and key in Admin › Settings and tests the link. (2) Field formats of POST /onboarding (monthly/yearly amounts, date and wording formats) – the example from the CRUX link code is requested; then switch new packs to CRUX Policy. (3) Whether `contact` should carry the e-mail or the mobile.
**Risks.** CRUX Policy has no endpoint to withdraw an earlier link (listed in the gap document); a replaced link stays valid in CRUX Policy until it adds one.

## v7.4 – 25-Dec-2026: CRUX Policy link checked both ways; signing explored; packs in CRUX Policy's own terms
**Request (00:32 IST).** "See if the two way communication is happening to send details to the tool too and not just receive it / Also if we are able use the document signing feature in the policy tool and what all we can do and how all we can utilise it / Then we will build around that and delete the documents and features that are not needed anymore in this tool."

**Verified live (evidence in the Apps Script log, 25-Dec 00:10–01:01 IST).**
| Direction | Call | Result |
|---|---|---|
| CRUX Policy → HR tool | GET /ping, /roles, /roles/PC-016, /departments, /documents/{id}, /books | 43 roles (KRAs, KPIs, processes, joining documents per role), 16 departments, policy text, 60 role/department/client books (PDF links valid 10 min) |
| HR tool → CRUX Policy | POST /onboarding (TEST pack, contact hr@) | Pack S-0007 (id 9) "Joining documents – Branch Manager": 10 documents + 3 letters, personal signing link |
| CRUX Policy → HR tool | GET /onboarding/9 | status "sent", created_by "HRMS (API)", training_passed false |

**Signing (read on the live signing page; nothing ticked or signed).** Personal link → training first ("One Crux – the induction", about 15 minutes, short assessment; signing opens only after passing) → each of 10 documents read and confirmed (Code of Business Conduct GOV-006, HR-005, HR-010, HR-011 POSH, IT-001, IT-003, HR-035, IT-019, position charter, department charter) → 3 letters accepted with typed name and drawn signature (I-HR-02 Appointment Letter, I-HR-03 Confidentiality/Data Protection/IP Undertaking, I-HR-05 Conflict of Interest declaration); about 34 minutes. Status back: sent / opened / signed, training passed. Not in the API: other letters, BA packs, withdrawing a link, signed copies, events, a preview, the letters' field list.

**Findings and fixes (v7.4).**
| # | Finding | Fix |
|---|---|---|
| F1 | The appointment letter's fields are typed: dates YYYY-MM-DD, probation in months, notices in days, lunch in minutes, office hours 24h; pay heads monthly, CTC annual. The HR tool sent words ("100 calendar days", "05 January 2027") that would print as "on probation for 100 calendar days months". | Fields sent in the letter's formats; working days, hours and lunch no longer sent (the letter prints CRUX Policy's HR-005 standard). The send form shows each value as the letter reads it. |
| F2 | CRUX Policy HR-042 (v1.0, confirmed by the HR head 20-Dec) sets probation 90 days for all; notice 15/30 days (staff), 15/90 days (team leaders, managers, Branch Managers), 30/90 days (AVP and above). The HR tool's master spec (10-Dec) says 100 days, 15 days / one month, 30-minute lunch. | Packs take HR-042's terms, read live from CRUX Policy (cached 6 h); the level is suggested from the role and HR confirms it in the send form (one select). Admin › CRUX Policy link lists the terms in force. **Decision D1 below.** |
| F3 | HR-042 says 90 days; the letter counts months → the pack carries 3 months. | Shown to HR as "3 months (90 days in HR-042)"; a non-whole-month probation blocks sending with the reason. Asked of CRUX Policy (needs list, item 1). |
| F4 | Live role shapes differ from the first build: training is a course key, documents are ids, responsibilities are objects; a role detail can exceed the cache limit. | Role card shows training, documents and letters by name, the role and department books, version and counts; the cached copy leaves out process maps. |
| F5 | Titles can carry two names ("Zonal Head / Zonal Manager"). | Each name matches on its own. |
| F6 | A hire with no HR-tool Position Charter was blocked by CHARTER_MISSING even on CRUX Policy. | Ignored for CRUX packs (the role comes from CRUX Policy). |
| F7 | updateFromGitHub took a stale "main" when the GitHub API was rate-limited. | Commit found from git's ref list, then the commits feed, then the API; last resort cache-busted, and the log says which. |
| F8 | Role suggestions picked on shared generic words ("Branch Head" → Accounts Head). | Distinctive words weigh more, plurals and -y/-ies match: Branch Head → Branch Manager, Admin Executive → Admin & HR Executive. |

**Decisions needed (user).**
- D1 – Terms for new joiners: CRUX Policy HR-042 (90 days probation; notice 90 days after confirmation for managers and above; 60-minute lunch) or the HR tool's master spec (100 days; one month; 30 minutes). Packs from CRUX Policy follow HR-042 unless told otherwise.
- D2 – Which HR-tool parts to delete once new packs come from CRUX Policy (list in the report; nothing deleted yet).
- D3 – Test pack S-0007 can be deleted in CRUX Policy (no API to delete it).


**Status.** Version 50 live (01:22 IST, commit e3c2916). Live check (cruxCheckLive, read-only): HR-042 read (90/15/30 · 90/15/90 · 90/30/90 days); PC-016, PC-025, PC-012 shown with all 10 documents, 3 letters and the training by name, levels guessed right; role book (539 pages) and Operations department book (506 pages) open. Unit 176 / 215 / 157, UI 58 / 42 / 33 + CRUX UI 7/7 (tests/ui_test_crux.py), sweep 0 errors, live-copy crawl of 13 users 0 errors. CRUX Policy needs list updated (15 items). JOINING_KIT_SOURCE stays HR_TOOL until D1.

## v7.5 / v7.6 – 25-Dec-2026: new joiners on CRUX Policy; the HR tool's own kit, charters, policy library and joining templates removed
**Decisions (user, 25-Dec ~01:28 IST, answering D1–D2 above).** Terms: "CRUX Policy HR-042". Switch: "Switch now". Delete: "HR-tool joining kit, Charters & role design, Policy Library, Joining templates". When: "Right after switching".

**v7.5 (Version 51, live 01:32 IST).** Every Company employee gets the CRUX Policy pack; the JOINING_KIT_SOURCE setting is retired (hidden). Hires whose HR-tool kit was already e-mailed keep it on record.

**v7.6 – what was removed.**
| Part | Removed | Kept |
|---|---|---|
| HR-tool joining kit | Kit generation (GovKit.gs), kit preview, "build" and the old send path; the 12-check kit audit; the terms, state-leave and time-split questions | Every kit already e-mailed: what went, to whom, when, its documents and the ZIP; a "Send the CRUX Policy pack instead" button (needs a reason, audited MOVED_TO_CRUX) |
| Charters & role design | CharterService.gs, RoleDesign.gs, GovSeeds.gs; charter, design, assignment and business-data calls; the Charters tab | Roles, KRAs and KPIs from CRUX Policy (role card, books); the welcome banner now takes its cards from the CRUX Policy role's KRAs |
| Policy Library | The Policies tab and its calls | Policies come from CRUX Policy (read and confirmed in the pack) |
| Joining templates | Appointment Letter, Compensation Annexure, KRA/KPI, Policy acknowledgement, Code of Conduct acknowledgement: not seeded, not listed, not created, not revised | Copies issued earlier stay on record (open, download); offer letter, JD, roles & responsibilities, probation/transfer/promotion and other staff letters, BA documents |
| HR setup dashboard | The kit-centred tiles ("documents issued", "acceptance pending") and the employee table | The Hiring list (one next step per hire) |
| Sheet tabs and data | Nothing | Position_Charters, Role_Assignments, Policy_Library, Business_Metrics and every row stay in the sheet; only the app stops reading them |

**Findings during the work (fixed).**
| # | Finding | Fix |
|---|---|---|
| G1 | Old records carry questions that belonged to the kit (TERMS on every hire, CHARTER_MISSING, state leave, time split); with the kit gone they would block CRUX packs with no way to answer. | Not asked and not counted anywhere (form, record, Hiring list, employee list); left on the record as they were. |
| G2 | A hire whose kit v7 was e-mailed and v8 regenerated but not sent (live: one hire) showed "e-mail the CRUX Policy pack" in the Hiring list. | The list goes by what was sent, not the newest version. |
| G3 | A hire whose onboarding was completed without any pack (live: one hire) was told to choose a role and send the pack. | Nothing waiting; the pack step says it was not needed; the page notes a pack can still be sent if they must sign the CRUX Policy documents. |
| G4 | Without the CRUX Policy link the role check said "no role matches" and offered a role picker with an empty list; the form listed the same blocker three times. | It says the link is not set up (Admin › Settings › CRUX Policy link), once; no picker. |
| G5 | A branch user opening HR setup directly saw the salary calculator page (the server still refused every call). | The page says it is for HR and Admin. |
| G6 | A help text in the Start-onboarding dialog had an unescaped apostrophe – a script error that stopped that part of the page in the browser. | Fixed; every script block of every page is now syntax-checked before release. |
| G7 | Rate card edits were dated by the browser's UTC date: just after midnight IST they failed ("cannot start before the current version"). | India date, as on the server. |

**Verification.** Unit 176 / 217 / 108, UI 58 / 42 / 32 (ui_test_v3 rewritten for the CRUX flow and the kit on record) + CRUX UI 7, route sweep 0 crude errors and no write route open to a new requester, live-data copy: 13 users crawled with 0 page errors, 0 failed calls; all 6 live hires opened (2 kits on record, 4 on CRUX Policy) with 0 errors.

**Status (25-Dec 02:10 IST).** Committed and pushed (9f7a87d). Not yet live: the built-in browser was signed out of Google and the sign-in request expired unanswered. Live stays on Version 51 (v7.5) until then. Next: sign in → updateFromGitHub (log must say "at 9f7a87d" or later) → deploy Version 52 "v7.6 HR-tool kit, charters, policy library and joining templates removed" → open the live Hiring list and one hire page of each kind.

## v7.7 – 25-Dec-2026 (15:00 IST): one window for what is pending; the CRUX Policy library inside the HR tool
**Request.** "The tool still shows x/y pending, but is not making any sense and I am not able to complete the onboarding. Give a direct pop up of what's pending to be updated giving or asking only the details that are to be updated with an option on that pop up not required. Also I don't see that you have replaced and linked the documents, basically I don't see any change in the tool after adding the key."

**Findings (live data, 25-Dec 15:05 IST).** Five hires open: two with the HR-tool kit e-mailed (6 items each), three on CRUX Policy with no pack sent (7 each) – all three had already joined (5–11 Dec). The lists showed the stored percentage, which had fallen behind the checklist (11% stored vs 22% worked out). An item that did not apply could only be cleared through an exception request that another Admin had to approve. For the three CRUX Policy hires the checklist was not reachable as a step until a pack was e-mailed. Version 51 still showed the HR tool's own kit, charters and policies (v7.6 was not yet live), and no CRUX Policy document could be opened from the tool.

**Delivered.**
| Need | Change |
|---|---|
| A direct window of what is pending | "N pending on the checklist · x of y done" on the Hiring list, "What is pending (N)" on the hire page, the checklist step and "Update what is pending" on the onboarding card all open one window: each open item with **Done** / **Not required**, a field only where Done needs one (HRMS employee ID; Finance's deduction note; how an acknowledgement came), "Mark every item without a * as Done", HR verification last. Everything is checked before anything is saved. |
| "Not required" | HR decision, recorded with who, when and the optional reason (ONB_ITEM_NOT_REQUIRED in the activity log), leaves the count, can be re-opened with a reason. Replaces the Admin-approved exception request on the page (requests already made can still be decided). |
| Numbers that make sense | Counted fresh everywhere ("x of y done"); a one-time correction re-works the stored percentage of open onboardings; completed ones stay completed. |
| Hires who joined before the pack | Settling "Appointment letter issued" in the window (done outside the app, or not required) stops the hire page from chasing the pack; the checklist becomes the next step. |
| Documents replaced and linked | HR setup opens on a **CRUX Policy library**: what replaced each retired HR-tool document; any document opened by its number in a reader (sections, tables, lists – always CRUX Policy's current version); each role's joining set (documents, letters, training, charter, books); the 60 books (clients, departments, roles). Document names on every hire page open in the reader; letters explain what the HR tool sends. The Document Centre points to the library. |

**Verification.** Unit 176 / 222 / 115 (new: W1–W5 pending window, Y24–Y25 pack settled on the checklist, L1–L5 library and the correction), UI 58 / 42 / 38 (UP1–UP6 the window end to end) / CRUX 14 (C8–C14 reader, letters, library, books, Document Centre), route sweep 0 crude errors, live-data copy (export of 25-Dec 15:05): 13 users crawled with 0 errors; the window opened for all six hires with the right items.

**Status (25-Dec 15:30 IST).** Live: Version 52 (v7.6, 15:04) and Version 53 (v7.7, 15:28, commit 2217fe0). The one-time correction ran on the live sheet: ONB-C1F7F6AC 11→22%, ONB-2E7C2C49 11→33%, ONB-A2572B2C 11→22%, ONB-A3235689 22→33%. The live sign-in page loads with no script errors. Probe (read-only) confirmed CRUX Policy's shapes: documents {id, title, version, meta, sections[{h, blocks: p | t | fig}]}, books {books[60 × {key, title, kind, ref, pages, bytes}]}.

## v7.8 – 30-Dec-2026: change a hire's salary; a month or a year said every time
**Request.** "I am not able to edit the salary" (for a CRUX Policy hire whose pack had not been sent).

**Findings (live data, 30-Dec 16:20 IST).** A monthly take-home was typed into a box meant for a yearly figure, so the salary structure came out with a gross under ₹1,000 a month – and the pack checks still showed 7/7 Ready. Once a salary had been answered there was no way to change it: "Edit" on Joining details opens the joining-pack form, which only changes PF/TDS, the signatory and the employee details. The only route (HR setup › Salary calculator › Save to employee, then approve) never updated the agreed salary on the record. The structure summary showed "CTC" with no figure, and version badges used the requisition word "Approved – HR to start hiring".

**Delivered.**
| Need | Change |
|---|---|
| Change the salary | "Change" on the Salary row of Joining details (and "Change the salary" in the joining-pack form) opens one window: take-home / gross / CTC, **a month or a year** (nothing pre-chosen), the amount with its yearly and monthly figure as it is typed, from when, why (required for a change), and the result before saving (gross a month, take-home a month, CTC a year). Saving adds a new structure version (earlier ones kept as "Replaced"; PF/TDS choices carried over), updates the agreed salary on the record, closes open salary questions, can approve at once, and is logged (COMP_CHANGED, old → new, reason). If the pack was already e-mailed, HR is told to send it again. |
| A month or a year everywhere | The joining-details salary question, the legacy "close with evidence" box, the salary calculator and the MD-directed form all ask "a month / a year". A yearly figure under ₹36,000 (₹3,000 a month) is refused as a likely monthly figure, with the message saying so. |
| No wrong pay in a pack | New salary check: a gross under ₹3,000 a month fails ("looks like a monthly figure saved as yearly") with a "Change the salary" button. A salary changed but not yet approved holds the pack (it would otherwise carry the older approved pay) and the form asks to approve the newest version; approving there approves the newest version. A PF/TDS change no longer auto-approves a salary that is still waiting for approval. |
| Record and structure agree | Approving any structure (including a calculator draft) makes it the agreed salary on the record, logged. |
| Plain display | Salary shown as "Take-home ₹ X a year (₹ Y a month)"; structure summary "CTC … a year · gross … a month · take-home about … a month"; version badges "Approved / Draft – not approved / Replaced". |

**Verification.** Unit 176 / 222 / 123 (new SC0–SC7: month×12, refusals with nothing written, the change in one step, held pack until approval, approving the newest version, record follows the approved structure, the form's salary question), UI 58 / 42 / 40 (U8a–U8b calculator) / CRUX 24 (C15–C23b the window end to end), route sweep 0 crude errors, live-data copy (export of 30-Dec 16:20): the affected hire now shows the salary as a year and a month, the pack is blocked by the salary check (6/7) with "Change the salary →", the window opens from there; 16 users crawled with 0 errors.

**Decision log.** The yearly figure stays the stored unit (all existing records and the salary engine use it); "a month" is converted at entry. The ₹36,000 floor applies where amounts are typed, not to the engine, so older records still load. The correct salary of the affected hire is HR's to enter – not guessed.

**Status (30-Dec 16:50 IST).** Live: Version 54 (v7.8, commit 45d214c) on the same web-app deployment; updateFromGitHub and setup() ran; the live sign-in page loads with no script errors and serves the new salary window. Next: HR enters the affected hire's correct salary with "Change" (the pack stays held until then).

## v7.9 – 30-Dec-2026 (17:00 IST): one e-mail window inside the tool
**Request.** "No option to add/edit the To and CC, subject, body etc. while sending e-mail, or add attachment or not; check if the link is working properly – all this inside the tool itself and not in the Gmail draft or so."

**Objective.** Every e-mail HR sends from the tool is checked and changed in one window inside the tool, then sent from hr@ – no Gmail drafts.

**Scope.** The joining-pack e-mail (CRUX Policy link), staff letters and exit letters, the welcome announcement, and interview e-mails to the interviewer and the candidate (today Gmail compose links and a Google Calendar link). Out of scope: automatic e-mails (approvals, daily digest, reminders) – they have no send step.

**Requirements.**
1. To, CC and BCC can be edited; the subject can be edited; the message can be edited as it will look (bold, italic, list, link; "Reset to the original").
2. Each attachment can be ticked or unticked; files can be added from the computer (size and type limits; nothing executable).
3. Every link in the message is listed with Open and Check. Check fetches web links from the server and reports whether they work; the joining-pack link is checked through CRUX Policy (the pack exists and is live, the signing site answers) without opening the employee's link.
4. The joining-pack link can be made before sending ("Make the link now"), so HR checks it first; sending reuses the same pack. The e-mail must keep the personal link; it is filled in when the e-mail goes.
5. The joining pack goes to one address only. Changing it changes the employee's e-mail on the record and in CRUX Policy (a new link is made if one was made for the old address).
6. Interview e-mails: written in the tool, the résumé attached for the interviewer, a calendar invitation (.ics) attached to both, sending recorded on the interview round; resend after a reschedule (the invitation updates the same calendar entry).
7. What was changed from the generated e-mail (recipients, subject, message, attachments) is kept in the history; the edited message is cleaned of scripts before it goes.

**Acceptance.** Each e-mail type: edits reach the sent mail (relay payload), unticked attachments are not sent, added files are, invalid addresses and missing personal link are refused with nothing sent; link check reports working/broken links; the pack link made early is the one sent; no Gmail or Calendar links remain; all suites pass; live copy crawl clean.

**Delivered (v7.9).**
| Requirement | Change |
|---|---|
| 1. Edit To / CC / BCC, subject, message | One e-mail window replaces the old read-only preview for the joining pack, staff and exit letters, the welcome announcement and interview e-mails. The message is edited as it will look (bold, italic, underline, lists, add or remove a link, "Reset to the original"); addresses are checked as they are typed. |
| 2. Attachments or not | Every attachment has a tick; files can be added from the computer (10 MB a file, 15 MB added, 20 MB and 20 files in all; programs and scripts refused). Letter e-mails need at least one letter; an unticked letter stays unsent on the case. |
| 3. Check the links | Every link and picture in the message is listed with Check and Open; "Check all". Web links are fetched from the server (works / broken / needs permission / Google sign-in / redirect); Drive files are checked by their sharing; e-mail links are read as addresses. |
| 4. The joining-pack link | "Make the link now" makes the pack in CRUX Policy without e-mailing it; Check asks CRUX Policy whether the pack is live and whether the signing site answers – the employee's link is never opened by the check. Send reuses the same pack. The message keeps a [[personal-link]] marker, filled in when it goes; an e-mail without it is refused. |
| 5. One address for the pack | The pack goes to one To address; changing it changes the employee's e-mail on the record (logged) and a new link is made for it. |
| 6. Interviews inside the tool | Gmail drafts and the Google Calendar link are gone. "E-mail the interviewer" / "E-mail the candidate" open the window with the résumé (interviewer) and a calendar invitation (.ics, organiser hr@, both invited) attached; sending is recorded on the round; after a reschedule the button asks to send the new time and the invitation updates the same calendar entry. |
| 7. History | The changes from the generated e-mail are written to the activity log, the pack history and the e-mail log; the edited message is cleaned of scripts, frames, forms, event handlers and script links. |

**Verification.** Unit 176 / 222 / 136 (new M1–M9: pack link made and checked, refusals with nothing sent, edits and cleaning reach the sent mail, address change, link checks, letters, welcome; C3–C3c and C6b: interview e-mails with invitation and reschedule), UI 58 / 42 / 43 (U14c letter window, U18–U18c interview e-mails end to end) / CRUX 28 (C24–C27 pack window: link made, checked, marker required, reset, sent), route sweep 0 crude errors, live-data copy: the window opens for a real staff letter, 16 users crawled with 0 errors.

**Decision log (v7.9).** The window sends exactly what HR sees; the server only fills in the personal link. Link checks never open the employee's own link (a check could otherwise show the pack as opened). The calendar invitation is an attached .ics, so no Calendar access is needed and nothing leaves the tool unseen. Automatic e-mails (approvals, digest, reminders) keep their fixed text – they have no send step.

**Status (30-Dec 17:45 IST).** Live: Version 55 (v7.9, commit 99d7f13) on the same web-app deployment; updateFromGitHub and setup() ran; the live page loads with no script errors and serves the e-mail window (no Gmail links left). The hr@ relay already accepts BCC and any attachment type (up to 20 files / 20 MB), so it needed no change.

**v7.9.1 (30-Dec 17:52 IST, Version 56, commit 67bf68e).** Feedback: "I don't think it's deployed" – the joining-pack form still showed the e-mail as a read-only To / Copy / Carries table, and the editable window opened only from "Send now" at the foot of the form. The form's e-mail section now has **Edit and send the e-mail** (also in the footer); when the pack is ready it sits right under the checks with "Ready to send – edit and send the e-mail below"; when not ready the button is greyed with the reason. UI CRUX 29 (C23c), v3 43; live page checked.

## v7.10 – 30-Dec-2026 (18:10 IST): attachments suggested in step with the pack
**Request.** "Shouldn't the attachments be automatically suggested based on the e-mail, to review and attach, as the tool is generating the personalised documents already – and in sync with what they see in the link?"

**Finding.** Since v7.6 the personalised joining documents (appointment letter, undertakings) are filled in by CRUX Policy, and its API cannot return a filled copy (asked for: "Preview" and "Signed copies" in the CRUX Policy list). The HR tool's own document for the pack is the salary structure – the approved figures the appointment letter prints. CRUX Policy documents carry a classification; the policies in the pack are CONFIDENTIAL – INTERNAL, and internal documents are not e-mailed to employees.

**Delivered.**
| Need | Change |
|---|---|
| Suggested attachments | The joining-pack e-mail now lists, ticked and marked "suggested": the salary structure (PDF from the approved structure – the same figures as the appointment letter) and a copy of each pack document whose CRUX Policy classification allows e-mail. Each has View (made the same way as when sent). |
| In step with the link | Once the link is made the list follows the pack exactly (its items and versions, "In step with the link: the pack holds N item(s)"); before that it follows the role's joining set. "Make the link now" refreshes the list. A document CRUX Policy changed after the pack was made is not offered (its copy would not match the link). |
| What stays in the link | Listed under "In the pack and read in the link – not attached", each with the reason: confidential/internal or unclassified documents, and letters (filled in and signed online – CRUX Policy cannot send a filled copy yet). |

**Verification.** Unit 176 / 222 / 141 (M10–M13), UI 58 / 42 / 43 / CRUX 31 (C24b, C24c, C25 and C27 extended), route sweep 0 crude errors, live-data copy crawl 16 users / 0 errors.

**Status (30-Dec 18:12 IST).** Live: Version 57 (v7.10, commit 0dbbb65); updateFromGitHub and setup() ran; the live page serves the suggested-attachments list.

## v7.11 – 30-Dec-2026 (18:45 IST): the documents to print and sign go with the joining e-mail
**Request (18:15).** "In the attachment don't miss the basic documents like the joining appointment letter, SOP with KPIs and KRAs, code of conduct etc. – the documents that are required to be signed and shared physically too." Choice on the appointment letter: **Both** – attach the HR tool's copy now (same details as the pack in the link) and switch to CRUX Policy's own filled copy once CRUX Policy can send it.

**Conflict resolved.** v7.10 kept CONFIDENTIAL – INTERNAL documents out of the e-mail (internal documents are not sent to employees). The instruction above asks for exactly those documents (code of conduct and the policies in the pack) to go to the employee for physical signature. Decision: the documents in the employee's own joining pack are employee-facing; each copy is marked "<classification> – for the employee only". Documents outside the pack are still never attached.

**Delivered.**
| Document | What goes with the e-mail (ticked, marked "suggested", each with View) |
|---|---|
| Letter of Appointment | PDF made by the HR tool from its approved appointment-letter template and approved clauses, with the same details as the pack (ref, date, name, address, place of work, joining date, gross, CTC, probation, notice, company signatory). Company and employee signature blocks. If the template or a clause is not approved, or a detail is missing, it is listed with the reason instead. |
| Compensation Annexure | The approved salary structure (was "Salary structure"), with "For the company – authorised signatory" and "Accepted by the employee" lines. |
| Role, KRAs and KPIs | From CRUX Policy's role (the pack's role once the link is made): purpose, responsibilities, KRAs with their KPIs, acknowledgement and employee signature. |
| Code of conduct, policies, charters / SOPs in the pack | A copy of each, the same version as the link, with an acknowledgement and signature block. |
| Letters CRUX Policy fills in (appointment letter, undertakings) | Still signed online in the link; listed as "not attached" with the reason. |
| E-mail text | Adds: "Copies of your appointment letter, salary structure, role and these documents are attached to this e-mail: please print them, sign where marked and hand them to HR on your joining day." |

**Also fixed.** Figure captions in policy copies read "Figure 1 – …" once (were "Figure Figure 1 … (in the PDF book) (shown in CRUX Policy)"); a caption CRUX Policy already labels "Figure n" is no longer doubled in the reader either.

**Open – needs CRUX Policy.** Filled copies of its letters as PDF (appointment letter, undertakings I-HR-03 / I-HR-05). When CRUX Policy can send them, its appointment letter replaces the HR tool's copy and the undertakings are attached too.

**Verification.** Unit 176 / 222 / 143 (M10–M15), UI 58 / 42 / 43 / CRUX 31 (C24b, C24c, C27 updated; the CRUX demo server seeds the approved appointment-letter template as on the live sheet), route sweep 0 crude errors, live-data copy crawl 16 users / 0 errors. On the live-data copy the appointment-letter copy builds from the live template v2 for 5 of the 6 current hires; the sixth has no address or salary yet and is listed with that reason.

**Status (30-Dec 18:38 IST).** Live: Version 58 (v7.11, commit 5a6eff4) on the same web-app deployment; updateFromGitHub (44 files at 5a6eff4) and setup() ran; the editor's source has the new functions and the live page loads (HTTP 200, e-mail window code served).

### v7.11.1 – 30-Dec-2026 (19:05 IST): audit fixes on the attachments
Found in the final audit of v7.11 (both would have hit HR at send time):
| Finding | Fix |
|---|---|
| A role whose pack holds more than 17 documents would suggest more than 20 files, and the hr@ relay takes at most 20 in one e-mail – the send would fail. | When the suggested files pass 20, the documents go together as one PDF ("Policies and documents to read and sign – <name>.pdf"): a contents page, then each document on its own pages with its own signature block. The appointment letter, annexure and role stay separate. |
| Files added from the computer beyond the tenth were dropped without a word. | The window refuses the eleventh with a message; the server refuses more than 10 added files with the count. The 20-file limit is checked before any file is made, and the window warns when ticked + added files pass 20. |

**Verification.** Unit 176 / 222 / 145 (M16 bundle, M17 limits), UI 58 / 42 / 44 (U18d) / CRUX 31, route sweep 0 crude errors, live-data copy crawl 16 users / 0 errors.

**Status (30-Dec 18:53 IST).** Live: Version 59 (v7.11.1, commit 7bd035e); updateFromGitHub and setup() ran; the live page serves the new limits text and the editor source has the bundling.
