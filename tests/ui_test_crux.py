"""CRUX Policy joining pack – UI checks + screenshots.  Usage: node tests/ui_server.js 8768 --gov --crux &  then  python3 tests/ui_test_crux.py [shots_dir]"""
import sys, os, json, urllib.request
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8768'
SHOTS = sys.argv[1] if len(sys.argv) > 1 else '/tmp/ui_shots_crux'
os.makedirs(SHOTS, exist_ok=True)
errors, results = [], []
def ok(name, cond, info=''): results.append(('PASS ' if cond else 'FAIL ') + name + ('' if cond or not info else '  → ' + str(info)[:400]))
def text(page): return page.inner_text('#main')
def idle(page):
    page.wait_for_timeout(300)
    page.wait_for_function("!document.querySelector('.boot') && !Array.from(document.querySelectorAll('button')).some(b => b.disabled && b.textContent === 'Please wait…')", timeout=30000)
    page.wait_for_timeout(400)
def open_as(page, who, view=None, params=None):
    page.goto(f'{BASE}/?as={who}'); idle(page)
    if view: page.evaluate('([v, p]) => go(v, p)', [view, params or {}]); idle(page)
demo = json.loads(urllib.request.urlopen(BASE + '/demo').read())
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1366, 'height': 900}); page = ctx.new_page()
    ctx.route('https://storage.test/**', lambda r: r.fulfill(status=200, body='<p>test book</p>', content_type='text/html'))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'storage.test' not in m.text else None); page.on('pageerror', lambda e: errors.append(str(e)))
    open_as(page, 'hr', 'hiring'); page.get_by_text('Test Crux Hire').first.click(); idle(page)
    page.wait_for_function("document.querySelector('#crux-role') && !/Loading the role/.test(document.querySelector('#crux-role').innerText)", timeout=20000); page.wait_for_timeout(300)
    rc = page.inner_text('#crux-role'); page.locator('#crux-role').screenshot(path=f'{SHOTS}/c1_role_card.png')
    ok('C1. The role card shows the CRUX Policy role, the training by name, the documents and letters by name and the book buttons',
       'Branch Manager' in rc and 'Training first: One Crux – the induction' in rc and 'Read and confirmed at joining (4)' in rc and 'Code of Business Conduct' in rc and
       'Letters signed online (3)' in rc and 'Appointment Letter (I-HR-02)' in rc and 'Role book (PDF)' in rc and 'Department book (PDF)' in rc and '3 processes' in rc, rc)
    with ctx.expect_page() as pop:
        page.locator('#crux-role button', has_text='Role book (PDF)').click()
    pg = pop.value; pg.wait_for_timeout(1500)
    ok('C2. "Role book" opens a new tab on the fresh link from CRUX Policy (opened on the click, so it is not blocked)', 'role_PC-016' in pg.url, pg.url); pg.close(); idle(page)
    page.locator('#gov-send-btn').click(); idle(page); page.wait_for_timeout(500)
    m = page.inner_text('.modal'); page.locator('.modal').screenshot(path=f'{SHOTS}/c2_send_dialog.png')
    ok('C3. The send form: role, the level (suggested from the role) with its HR-042 terms, and what CRUX Policy will print in the letter\'s words',
       'Level for probation and notice' in m and 'Suggested from the role' in m and '3 months (90 days in HR-042)' in m and '90 days' in m and '05 January 2027' in m and "CRUX Policy's standard (HR-005)" in m and 'Ready to send' in m, m[:1500])
    sel = page.locator('.modal select').first
    ok('C4. The level list has the three HR-042 levels with their terms', sel.locator('option').count() == 3 and 'Team leaders, managers and Branch Managers' in sel.input_value(), sel.input_value())
    sel.select_option('Staff and executives'); idle(page); page.wait_for_timeout(600)
    m2 = page.inner_text('.modal'); page.locator('.modal').screenshot(path=f'{SHOTS}/c3_level_changed.png')
    ok('C5. Changing the level saves it and the form shows the new notice at once (30 days after confirmation), marked as chosen by HR',
       'Chosen by HR' in m2 and 'Notice after confirmation\n30 days' in m2.replace('\t', '\n') and page.locator('.modal select').first.input_value() == 'Staff and executives', m2[:1500])
    page.locator('.modal button', has_text='Close').click(); idle(page)
    open_as(page, 'admin', 'admin', {'tab': 'settings'}); page.wait_for_selector('#crux-link'); page.wait_for_timeout(300)
    ac = page.inner_text('#crux-link'); page.locator('#crux-link').screenshot(path=f'{SHOTS}/c4_admin_card.png')
    ok('C6. Admin › CRUX Policy link shows which probation and notice terms new packs carry (read from HR-042 at the last test)',
       'Probation and notice in new packs – CRUX Policy HR-042 v1.0' in ac and 'Team leaders, managers and Branch Managers: probation 90 days; notice 15 days in probation, 90 days after' in ac, ac)
    # the CRUX Policy library inside the HR tool (25-Dec)
    open_as(page, 'hr', 'hiring'); page.get_by_text('Test Crux Hire').first.click(); idle(page)
    page.wait_for_function("document.querySelector('#crux-role') && !/Loading the role/.test(document.querySelector('#crux-role').innerText)", timeout=20000); page.wait_for_timeout(300)
    page.locator('#crux-role a', has_text='Attendance, Working Hours').click(); page.wait_for_function("document.querySelector('.modal.wide') && /Purpose/.test(document.querySelector('.modal.wide').innerText)", timeout=15000)
    rd = page.inner_text('.modal.wide'); page.locator('.modal.wide').screenshot(path=f'{SHOTS}/c5_reader.png')
    ok('C8. A document named on the role card opens in the reader: title, category and version, sections with paragraphs, the RACI table and lists',
       'Attendance, Working Hours, Shifts, Leave & Holiday Policy' in rd and 'L1 – Policy' in rd and 'Version 1.0 – issued for adoption' in rd and 'Purpose' in rd and 'Maintain Daily Attendance' in rd and 'Monday to Saturday' in rd and 'Figure 1' in rd, rd[:900])
    page.locator('.modal.wide button', has_text='Close').click(); idle(page)
    page.locator('#crux-role a', has_text='Appointment Letter').click(); page.wait_for_timeout(400); lt = page.inner_text('.modal')
    ok('C9. A letter explains itself: made by CRUX Policy for each joiner, signed online, which details the HR tool sends', 'signed online' in lt and 'HR-042' in lt, lt[:500])
    page.locator('.modal button', has_text='Close').click(); idle(page)
    open_as(page, 'hr', 'gov'); page.wait_for_timeout(800); lib = text(page); page.screenshot(path=f'{SHOTS}/c6_library.png', full_page=True)
    ok('C10. HR setup opens on the CRUX Policy library: what replaced the HR tool\'s documents, open by number, joining set by role, and the books',
       'Made by CRUX Policy now' in lib and 'Compensation Annexure' in lib and 'I-HR-02 Appointment Letter' in lib and 'Open a CRUX Policy document' in lib and 'Joining set by role' in lib and
       'For clients (1)' in lib and 'Department books (1)' in lib and 'Role books (1)' in lib, lib[:1500])
    page.locator('#main select').first.select_option('PC-016'); page.wait_for_timeout(1500); lib2 = text(page)
    ok('C11. Choosing a role shows what a joiner in it reads, confirms and signs, with the charter and the books', 'Read and confirmed at joining (4)' in lib2 and 'Position charter PC-016' in lib2 and 'Letters signed online (3)' in lib2, lib2[:1500])
    page.locator('#main input[placeholder^="e.g. HR-005"]').fill('hr-005'); page.locator('#main button', has_text='Open').first.click()
    page.wait_for_function("document.querySelector('.modal.wide') && /Purpose/.test(document.querySelector('.modal.wide').innerText)", timeout=15000)
    ok('C12. Any document opens by its number', 'Attendance, Working Hours' in page.inner_text('.modal.wide')); page.locator('.modal.wide button', has_text='Close').click(); idle(page)
    with ctx.expect_page() as pop2:
        page.locator('.crux-lib-item', has_text='Company Policies for Clients').locator('button', has_text='Open').click()
    pg2 = pop2.value; pg2.wait_for_timeout(1200)
    ok('C13. A book opens in a new tab on a fresh link', 'client' in pg2.url, pg2.url); pg2.close(); idle(page)
    open_as(page, 'hr', 'docs'); dc = text(page)
    ok('C14. The Document Centre points to the CRUX Policy library for the joining documents', 'now come from CRUX Policy' in dc and page.locator('a', has_text='Open the CRUX Policy library').count() == 1)
    # 30-Dec: the salary can be changed – in one window, a month or a year said each time, the result shown before saving
    open_as(page, 'hr', 'hiring'); page.get_by_text('Test Crux Hire').first.click(); idle(page)
    rec = page.inner_text('#gov-sec-record')
    ok('C15. Joining details show the salary as a year and a month, with a "Change" button', 'CTC ₹ 4,20,000 a year (₹ 35,000 a month)' in rec and page.locator('#gov-sal-change').count() == 1, rec)
    page.locator('#gov-sal-change').click(); page.wait_for_selector('.modal'); page.wait_for_timeout(300); mdl = page.locator('.modal')
    d0 = mdl.inner_text()
    ok('C16. The window says what the salary is now and asks take-home / gross / CTC and "a month" / "a year" – nothing pre-chosen for month or year',
       'Change salary – Test Crux Hire' in d0 and 'Now: CTC ₹ 4,20,000 a year' in d0 and 'Take-home (in hand)' in d0 and mdl.locator('input[name=sal_p]:checked').count() == 0 and
       mdl.locator('input[name=sal_b][value=CTC]').is_checked(), d0[:600])
    mdl.locator('input[placeholder="Amount in ₹"]').fill('10000'); mdl.locator('input[name=sal_p][value=YEAR]').check(); page.wait_for_timeout(500)
    warn = mdl.inner_text()
    mdl.locator('input[placeholder^="e.g. Offer was"]').fill('UI test'); mdl.locator('button', has_text='Save').click(); page.wait_for_timeout(1200); t1 = page.inner_text('#toast-root')
    ok('C17. ₹10,000 "a year" is flagged as it is typed and refused on Save (likely the monthly figure); the window stays open', 'very low; is it the monthly figure?' in warn and
       'if ₹10,000 is the monthly figure, choose "a month"' in t1 and page.locator('.modal').count() == 1, warn[-300:] + ' | ' + t1)
    mdl.locator('input[name=sal_p][value=MONTH]').check(); mdl.locator('input[placeholder="Amount in ₹"]').fill('30000')
    page.wait_for_function("document.querySelector('.modal') && /Take-home \\(estimate\\)/.test(document.querySelector('.modal').innerText)", timeout=15000); d1 = mdl.inner_text()
    page.locator('.modal').screenshot(path=f'{SHOTS}/c7_salary_change.png')
    ok('C18. "a month" shows the yearly figure at once and the result before saving (gross, take-home, CTC)', '= ₹ 3,60,000 a year · ₹ 30,000 a month' in d1 and 'Gross' in d1 and 'Take-home (estimate)' in d1, d1[-500:])
    mdl.locator('input[placeholder^="e.g. Offer was"]').fill(''); mdl.locator('button', has_text='Save').click(); page.wait_for_timeout(1000); t2 = page.inner_text('#toast-root')
    ok('C19. A change needs its reason', 'reason for the change' in t2 and page.locator('.modal').count() == 1, t2)
    mdl.locator('input[placeholder^="e.g. Offer was"]').fill('Revised offer – UI test'); mdl.locator('button', has_text='Save').click(); idle(page); page.wait_for_timeout(800)
    t3 = page.inner_text('#toast-root'); rec2 = page.inner_text('#gov-sec-record')
    ok('C20. Saved: the window closes, the page shows the new salary, the structure is approved (newest version first)', page.locator('.modal').count() == 0 and 'Salary saved – CTC ₹ 3,60,000 a year (₹ 30,000 a month)' in t3 and
       'CTC ₹ 3,60,000 a year (₹ 30,000 a month)' in rec2, t3 + ' | ' + rec2)
    page.locator('details#gov-sec-salary > summary').click(); page.wait_for_timeout(300); sv = page.inner_text('#gov-sec-salary')
    ok('C21. The salary structure says it in words: the newest version approved, the earlier one replaced, CTC and gross a month in the summary', 'CTC ₹ 3,60,000 a year' in sv and 'Approved' in sv and 'Replaced' in sv and
       'Approved – HR to start hiring' not in sv and 'gross ₹' in sv, sv[:600])
    page.locator('#gov-send-btn').click(); idle(page); page.wait_for_timeout(500); fm = page.inner_text('.modal')
    ok('C22. The joining-pack form shows the salary with "Change the salary"', 'Salary: CTC ₹ 3,60,000 a year (₹ 30,000 a month)' in fm and page.locator('#gov-pack-sal').count() == 1, fm[:500])
    page.locator('#gov-pack-sal').click(); page.wait_for_timeout(1200)
    ok('C23. It opens the salary window; Cancel brings the joining-pack form back', 'Change salary – Test Crux Hire' in page.inner_text('.modal'))
    page.locator('.modal button', has_text='Cancel').click(); page.wait_for_timeout(1500)
    ok('C23b. ... the form is back', page.locator('.modal').count() == 1 and 'Joining pack (CRUX Policy)' in page.inner_text('.modal'), page.inner_text('.modal')[:200] if page.locator('.modal').count() else 'no modal')
    page.locator('.modal button', has_text='Close').click(); idle(page)
    # 30-Dec (v7.9): the joining-pack e-mail in the tool's e-mail window – make the link first, check it, change the e-mail, send
    page.locator('#gov-send-btn').click(); idle(page); page.wait_for_timeout(500)
    fm2 = page.locator('.modal').last.inner_text()
    ok('C23c. A ready pack says so at the top and puts "Edit and send the e-mail" right under the checks (and in the footer)', 'Ready to send – edit and send the e-mail below.' in fm2 and
       page.locator('#gov-mail-edit').is_enabled() and page.locator('.modal').last.locator('button', has_text='Edit and send the e-mail').count() == 2 and fm2.index('E-mail to the employee') < fm2.index('What CRUX Policy will print'), fm2[:400])
    page.locator('#gov-mail-edit').click(); idle(page); page.wait_for_timeout(1000)
    mw = page.locator('.modal').last; t = mw.inner_text(); edb = mw.frame_locator('iframe.mw-ed').locator('body')
    page.locator('.modal').last.screenshot(path=f'{SHOTS}/c8_pack_window.png')
    ok('C24. The pack e-mail opens in the e-mail window: one To address (said so), CC, subject, the message with the personal-link marker, and "Make the link now"',
       'Joining pack e-mail to Test Crux Hire' in t and mw.locator('input.mw-in').first.input_value() == 'crux.hire.personal@example.com' and 'one address' in t and '[[personal-link]]' in edb.inner_html() and
       mw.locator('button', has_text='Make the link now').count() == 1, t[:600])
    appt = mw.locator('.mw-att', has_text='Letter of Appointment – Test Crux Hire.pdf'); sal = mw.locator('.mw-att', has_text='Compensation Annexure – Test Crux Hire.pdf')
    role = mw.locator('.mw-att', has_text='Role, KRAs and KPIs'); gov = mw.locator('.mw-att', has_text='GOV-006'); hr5 = mw.locator('.mw-att', has_text='HR-005')
    ok('C24b. The documents to print and sign are suggested and ticked: appointment letter, compensation annexure, role with KRAs and KPIs, code of conduct and policies; the letters CRUX Policy fills in are listed as signed in the link',
       all(x.count() == 1 and x.locator('input[type=checkbox]').is_checked() for x in (appt, sal, role, gov, hr5)) and 'suggested' in appt.inner_text() and
       'In the pack and read in the link – not attached' in t and 'signed online in the link' in t and 'print them, sign where marked' in mw.frame_locator('iframe.mw-ed').locator('body').inner_text(), t[t.find('Attachments'):t.find('Attachments') + 1200])
    appt.locator('button', has_text='View').click(); page.wait_for_timeout(1500); vw = page.locator('.modal').last.inner_text()
    ok('C24c. "View" opens the appointment letter to check before sending', 'Attachment – Letter of Appointment – Test Crux Hire.pdf' in vw, vw[:200])
    page.locator('.modal').last.locator('button', has_text='Close').first.click(); page.wait_for_timeout(400); mw = page.locator('.modal').last
    mw.locator('button', has_text='Make the link now').click(); idle(page); page.wait_for_timeout(800); lk = mw.inner_text()
    ok('C25. "Make the link now" makes the link in CRUX Policy and checks it: the real link shows; CRUX Policy has the pack; the signing site answers',
       'https://crux-policy.test/sign/#t=' in lk and 'CRUX Policy has this pack – ready, not e-mailed yet · the signing site answers' in lk and 'In step with the link: the pack holds 4 item(s)' in lk, lk[-900:])
    edb.evaluate("b => { b.innerHTML = b.innerHTML.split('[[personal-link]]').join('#'); }")
    mw.locator('button', has_text='Send this e-mail').click(); page.wait_for_timeout(900); tt = page.inner_text('#toast-root')
    ok('C26. Without the personal link the e-mail is not sent', 'must keep the employee' in tt and 'Joining pack e-mail to Test Crux Hire' in page.locator('.modal').last.inner_text(), tt)
    mw.locator('button', has_text='Reset to the original').click(); page.wait_for_timeout(400)
    if 'Please confirm' in page.locator('.modal').last.inner_text(): page.locator('.modal').last.locator('button', has_text='Yes, reset').click(); page.wait_for_timeout(300)
    mw = page.locator('.modal').last; back = '[[personal-link]]' in mw.frame_locator('iframe.mw-ed').locator('body').inner_html()
    mw.locator('input.mw-sub').fill('Welcome to Crux – your joining pack (UI test)')
    mw.locator('button', has_text='Send this e-mail').click(); idle(page); page.wait_for_timeout(1200)
    mails = json.loads(urllib.request.urlopen(BASE + '/mails').read()); lm = mails[-1] if mails else {}; hb = (lm.get('opts') or {}).get('htmlBody') or ''; an = [a.get('name') for a in ((lm.get('opts') or {}).get('attachments') or [])]
    ok('C27. "Reset to the original" puts the link back; sent from the window with the edited subject and the real personal link in place of the marker',
       back and lm.get('subject') == 'Welcome to Crux – your joining pack (UI test)' and 'https://crux-policy.test/sign/#t=' in hb and '[[personal-link]]' not in hb and lm.get('to') == 'crux.hire.personal@example.com' and
       'Letter of Appointment – Test Crux Hire.pdf' in an and 'Compensation Annexure – Test Crux Hire.pdf' in an and any(n.startswith('Role, KRAs and KPIs') for n in an) and any(n.startswith('GOV-006') for n in an) and any(n.startswith('HR-005') for n in an),
       json.dumps([back, lm.get('subject'), lm.get('to'), an]))
    ok('C7. No script errors in the browser', not errors, errors[:5])
    b.close()
print('\n'.join(results)); print(f"\n{sum(r.startswith('PASS') for r in results)} passed, {sum(r.startswith('FAIL') for r in results)} failed")
