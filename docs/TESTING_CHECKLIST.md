# Testing Checklist

## A. Automated (already run on the code delivered)
- `node tests/run_tests.js`: **91/91 pass** (includes 20 lifecycle/TAT/conversation/receivable checks L1–L20). The real backend runs against in-memory Google service mocks and covers all 24 required scenarios plus security checks: self-approval routing, forged tokens, typo-domain HR blocked, formula injection, chain restart on resubmit, maintenance mode, only 5 public entry points.
- `node tests/ui_server.js 8765` + `python3 tests/ui_test.py`: **38/38 pass, 0 JavaScript errors**. These click through the real UI: signup with both account types, company wizard → Dept Head → Finance → HR, BA-assistance wizard with auto fee, BA undertaking acceptance, wrong-account refusal, every admin tab, reports, JD library and mobile layout.
- Not covered by mocks: real Google sign-in, real Gmail delivery, Drive permissions, Apps Script quotas. The live run below covers these.

## B. Live acceptance (run on the deployed app; tick each)
Use 5 browsers/profiles: Admin, BM (cruxindia), BA (personal Gmail), Dept Head, Finance.
| # | Scenario | Expected |
|---|---|---|
| 1 | Personal Gmail signs in, picks **Business Associate / Partner**, fills details | Lands on dashboard; Users tab shows row with BA firm/location |
| 2 | cruxindia account signs in, picks **Crux – Branch Manager** | Employee code, branch, zone saved |
| 3 | Save draft, close tab, reopen My requisitions | Draft (D-…) restored |
| 4 | Submit company request | ID `HR-2026-0001`; status Pending Dept Head; emails to requester+HR |
| 5 | Dept Head opens email link → Approve | Pending Finance; Finance emailed |
| 6 | Finance approves with CTC/budget/cost centre | Approved – ready to source |
| 7 | HR inbox | "Approved – ready to source" email |
| 8 | Submit BA deployment request | Pending Dept Head |
| 9 | Dept Head approves | **Pending BA undertaking** (never Pending Finance) |
| 10 | BA opens undertaking link, signs in with addressed Gmail, accepts | Approved; undertaking PDF in 03_BA_Undertakings |
| 11 | Check Approvals tab for #8 | No FINANCE row; Finance got no approval email |
| 12 | BA partner submits hiring-assistance request | Pending Dept Head |
| 13 | Wizard BA step after choosing slab | Fee from rate card shown |
| 14 | BA accepts | Approved |
| 15 | Same as 11 for #12 | No Finance step |
| 16 | HR: assign recruiter, Sourcing → Interviews → Offer (date) → Filled (joining date) | Each change emailed and logged |
| 17 | Requester My requisitions | Shows Filled |
| 18 | Admin modifies a rate (new version) | v1 and v2 both listed |
| 19 | Open #12 and a new BA request | #12 keeps old fee; new one uses new fee |
| 20 | Migration wizard to a test folder: check → dry-run → copy → verify → switch | Verify all ✓; app works on new storage; old sheet renamed [LEGACY] |
| 21 | Rollback | Old storage active again |
| 22 | BA user pastes another request's link | "not found or access denied" |
| 23 | Set `EMAIL_FROM_ALIAS` to an unverified address, trigger an email | FAILED in Email log; reset → Retry → SENT |
| 24 | Two users submit at the same moment | Consecutive, unique IDs |
| 25 | HR opens a request still pending approval | HR panel greyed with "locked until all approvals" message |
| 26 | Approved request: try Sourcing before ticking verification | Option disabled; gate list shows what is missing |
| 27 | Post a comment on a request | Appears in thread; participants emailed |
| 28 | Admin → Master data → TAT: set PENDING_DEPT_HEAD to 1 h, wait for hourly job | Due-soon then breach email; thread shows "TAT breached" |
| 29 | Fill a BA-assistance request | Finance gets "receivable now due"; record adjustment with BA claim ref → ADJUSTED |
