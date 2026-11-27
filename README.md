# Crux India – Hiring Requisition & Approval System

Google Apps Script web app (Sheets database, Drive storage, Gmail notifications, Google Sign-In) that digitises Crux India's HR-FRM-TA-001 job requisition process.

**Features:** signup as *Business Associate / Partner* or *Crux – Branch Manager* · three hiring tracks with dynamic approval routing (company: Dept Head → Finance → HR; BA: Dept Head → BA undertaking → HR, Finance informed only) · single lifecycle engine linking requisition, approvals, BA undertaking, BA receivable, TAT stages and conversation · HR actions locked until all approvals and requirements are met · TAT matrix with due-soon/breach/escalation emails · per-requisition conversation chain · versioned BA rate card and JD library · email at every step · reports (14) · backups, archive, Drive migration wizard with verify/rollback · audit log.

| Path | |
|---|---|
| `src/` | Apps Script project files |
| `installer/` | One-step install / update from this repo |
| `docs/SETUP_GUIDE.md` | Deployment guide |
| `docs/SOW.md` | Scope, decisions, risks |
| `docs/TESTING_CHECKLIST.md` | Automated results + live acceptance checklist |
| `tests/` | Local test harness (Node mocks + Playwright UI) – not deployed |

Run tests: `node tests/run_tests.js` · UI: `node tests/ui_server.js 8765 & python3 tests/ui_test.py`
