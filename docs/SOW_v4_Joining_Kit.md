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
