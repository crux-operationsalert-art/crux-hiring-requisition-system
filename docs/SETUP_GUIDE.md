# Setup & Deployment Guide (≈30 minutes)

Do this signed in as **operations.alert@cruxindia.co.in** (initial technical admin).

## 1. Create the Apps Script project
1. Go to script.google.com → **New project** → name it `Crux Hiring Requisitions`.
2. Project Settings (⚙) → tick **Show "appsscript.json" manifest file**.
3. Create files with exactly these names and paste the contents from `src/`:
   - Script files (+ → Script): `Config`, `Database`, `Auth`, `DriveService`, `RequestService`, `ApprovalService`, `UndertakingService`, `JDService`, `RateCardService`, `EmailService`, `AdminService`, `MigrationService`, `BackupService`, `ReportService`, `Code` (paste the `.gs` content; delete the default `myFunction`).
   - HTML files (+ → HTML): `Index`, `CSS`, `JavaScript`.
   - Replace `appsscript.json` with `src/appsscript.json`.

## 2. Run setup
1. Select `setup` in the toolbar → **Run** → approve permissions (Drive, Sheets, Gmail, external requests, triggers).
2. The log shows the new Drive folder `CRUX_HR_HIRING_REQUISITION_SYSTEM`, the master spreadsheet and warnings. Re-running `setup` is safe (it adds missing tabs/columns only).

## 3. Google Sign-In (one-time)
1. console.cloud.google.com → create/select a project → **APIs & Services → OAuth consent screen** → External, app name "Crux Hiring Requisitions", publish.
2. **Credentials → Create credentials → OAuth client ID → Web application.** Leave origins empty for now; copy the **Client ID**.
3. Apps Script → Project Settings → **Script properties** → add `GIS_CLIENT_ID` = the client ID.

## 4. Deploy the web app
1. **Deploy → New deployment → Web app**: Execute as **Me**; Who has access **Anyone** (no Google login at the door – the app signs users in itself, so people signed in to several Google accounts are not blocked). Copy the `/exec` URL.
2. Sign-in uses a relay page on GitHub Pages (`docs/login.html`) because Google no longer accepts the Apps Script sandbox domain (`*.googleusercontent.com`) as a Sign-In origin. One-time setup:
   - OAuth client → Authorised JavaScript origins: `https://crux-operationsalert-art.github.io`.
   - Repo Settings → Pages → deploy from branch `main`, folder `/docs`.
   - In `docs/login.html` set `CLIENT_ID` and add the web app's sandbox origin to `ALLOWED_ORIGINS` (find it: open the app, DevTools → the iframe `src` host `https://n-…-0lu-script.googleusercontent.com`). A new deployment owner (e.g. the HR account) gets a different origin – add it there.
   - The server only accepts ID tokens whose one-time nonce it issued (10-minute validity).
3. Sign in as operations.alert@ → complete the profile (choose "Crux – Branch Manager") → you are Admin.

## 5. Admin configuration (Admin → Settings / Master data / Rate card)
| Item | Where |
|---|---|
| **Confirm the HR mailbox.** Supplied addresses differ (`hr@cruxinida.co.in`, `HR@crusindia.co.in`) and neither matches `cruxindia.co.in`. Set `HR_EMAIL` to the correct one, then `HR_EMAIL_CONFIRMED=TRUE`. | Settings |
| `FINANCE_EMAILS` (comma-separated) | Settings |
| `APP_URL` = the `/exec` URL | Settings |
| Department Head routing (category `ROUTING`): Department → Dept Head email, alternate | Master data & routing |
| Grade slabs, fees, tax, expenses, payment terms | BA Commercials & Rate Card |
| Locations, designations, cost centres | Master data |
| Review/approve the 8 starter JDs (they are generic, marked *starter*) | JD library |
| `ESCALATION_APPROVER` (used if a requester is their own Dept Head and no alternate exists) | Settings |
| If cruxindia.co.in is Google Workspace: `STAFF_REQUIRE_HD=TRUE` | Settings |
| Finally `EMAIL_ENABLED=TRUE`, then Admin → Email → **Send test** | Settings / Email |

Until email is enabled, notifications are logged as **HELD** and can be retried from Admin → Email.

## 5a. AI JD drafting (optional)
Apps Script editor → Project Settings → Script Properties → add `GEMINI_API_KEY` = your Gemini key. Never put the key in GitHub or in the Settings sheet. Admin → Settings → `AI_ENABLED` turns the "✨ Draft with AI" button on/off; `AI_DAILY_LIMIT` caps drafts per user per day.

## 5b. Sending email from hr@cruxindia.co.in (mail relay)
Gmail's "Send mail as" for another Workspace mailbox needs that mailbox's SMTP password, so the app uses a tiny relay that runs inside hr@ instead:
1. Signed in as hr@cruxindia.co.in, open script.google.com → New project → name "Crux HR Mail Relay" → paste `installer/mail-relay.gs`.
2. Run `authorize` once and allow Gmail.
3. Deploy → New deployment → Web app → Execute as **Me** → Who has access **Anyone** (the relay itself checks the caller's Google sign-in token) → Deploy → copy the URL.
4. In the hiring app: Admin → Settings → `MAIL_RELAY_URL` = that URL. From the next email on, mail is sent from hr@.
The relay sends only when Google confirms the request carries operations.alert@'s live sign-in token (the account that runs the app). If the relay is down, mail falls back to operations.alert@ with Reply-To hr@.

## 5c. Approvers, rate card and shift hours
* Admin → **Approvers**: Finance approver (default sneha.radhe@), a Department Head per department (Save & invite emails them), and the reporting managers people gave at signup.
* Admin → **Rate card**: monthly pay per position (proposed values marked "proposed"); experience / education / city adjustments and the BA fee %.
* Settings `WORK_START`, `WORK_END`, `WORK_DAYS` (default 10, 19, Mon–Sat): TAT counts working hours only; reminders go out only in those hours.

## 5d. (old) Gmail alias

Mail goes out from the account that deployed the app, named "Crux India HR", with Reply-To hr@cruxindia.co.in. To make hr@ the actual sender: in that account's Gmail → Settings → Accounts → "Send mail as" → add hr@cruxindia.co.in and confirm the verification mail. The app picks it up automatically.

## 6. Day-to-day
- Daily trigger (07:00 IST): approver reminders, spreadsheet backup (keeps 30), archive closed requisitions after 90 days.
- Code update: paste changed files → run `setup` once → **Deploy → Manage deployments → Edit → New version** (keeps the same URL).

## 7. Moving everything to the HR account later
Use Admin → **Storage, Ownership & Migration**. The on-screen checklist covers: granting HR access, HR making its own copy of the script, setting Script Properties (`GIS_CLIENT_ID`, `ACTIVE_SS_ID`, `ROOT_ID`), running `setup` as HR (re-authorisation and triggers), redeploying, adding the new origin to the OAuth client, confirming the Gmail sender, then running the migration wizard (check → dry-run → copy → verify → switch) **from the HR deployment**, so the copies are owned by HR. The old data is kept as LEGACY, and you can roll back.

Limits to know: Gmail sends about 100 recipients/day on a consumer account and 1,500 on Workspace. Uploads are capped at 10 MB. A script can transfer ownership only inside the same Workspace domain.
