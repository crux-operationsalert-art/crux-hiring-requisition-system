"""v3 HR UI checks (hire page, joining-details form, CRUX Policy link not set, a hire with an HR-tool kit on record, HR setup, People, candidates) + screenshots.  Usage: node tests/ui_server.js 8767 --gov &  then  python3 tests/ui_test_v3.py [shots_dir]"""
import sys, os
import json, urllib.request
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8767'
DEMO = json.loads(urllib.request.urlopen(BASE + '/demo').read())
SHOTS = sys.argv[1] if len(sys.argv) > 1 else '/tmp/ui_shots_v3'
os.makedirs(SHOTS, exist_ok=True)
errors, results = [], []
def ok(name, cond, info=''): results.append(('PASS ' if cond else 'FAIL ') + name + ('' if cond or not info else '  → ' + str(info)[:400]))
def idle(page):
    page.wait_for_timeout(300)
    page.wait_for_function("!document.querySelector('.boot') && !Array.from(document.querySelectorAll('button')).some(b => b.disabled && b.textContent === 'Please wait…')", timeout=30000)
    page.wait_for_timeout(400)
def open_as(page, who, view=None, params=None):
    page.goto(f'{BASE}/?as={who}'); idle(page)
    if view: page.evaluate('([v, p]) => go(v, p)', [view, params or {}]); idle(page)
def text(page): return page.inner_text('#main')
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1366, 'height': 900}); page = ctx.new_page()
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None); page.on('pageerror', lambda e: errors.append(str(e)))
    open_as(page, 'hr')
    ok('U1. HR sees one "Hiring" tab, "People" and "HR setup" – no separate Onboarding / HR Governance tabs', all(x in page.inner_text('#side') for x in ['Hiring', 'People', 'HR setup']) and 'HR Governance' not in page.inner_text('#side') and 'Onboarding' not in page.inner_text('#side'))
    open_as(page, 'hr', 'hiring'); t = text(page); page.screenshot(path=f'{SHOTS}/01_dashboard.png', full_page=True)
    ok('U2. Hiring list shows both MD-directed employees with their next step', 'Test Branch Manager' in t and 'Test Avp Lead' in t and 'MD-directed' in t and 'to decide' in t)
    page.get_by_text('Test Avp Lead').first.click(); idle(page); t = text(page); page.screenshot(path=f'{SHOTS}/02_avp_profile.png', full_page=True)
    page.screenshot(path=f'{SHOTS}/02b_journey.png', full_page=True)
    ok('U3a. Opening an employee opens the single journey page with numbered steps', page.locator('.jr-step').count() == 9 and page.locator('#jr-gov').count() == 1)
    ok('U3. The hire page leads with ONE next step (checks score and what is missing), the CRUX Policy role card and the joining details; history and salary are folded away', 'Next step' in t and 'Complete the joining details (one form)' in t and 'Checks ' in t and 'Role, KRAs and KPIs' in t and 'Joining details' in t and 'Joining kit' not in t and page.locator('details#gov-sec-register').count() == 1 and page.locator('details#gov-sec-register[open]').count() == 0 and page.locator('details#gov-sec-salary[open]').count() == 0)
    ok('U3g. Without the CRUX Policy link the role card says so plainly (no role picker, nothing invented)', 'link is not set up yet' in page.inner_text('#crux-role') and page.locator('#crux-role button', has_text='Choose the role').count() == 0)
    ok('U3b. Finished request/approval steps are folded into one line on the hire page', page.locator('details#jr-req-det').count() == 0 or page.locator('details#jr-req-det[open]').count() == 0)
    page.locator('.jr-step', has_text='Joining details').first.click(); idle(page); page.wait_for_timeout(500)
    ok('U3c. Clicking the "Joining details" step opens the one form with the decisions (no hunting on the page)', page.locator('.modal').count() > 0 and 'decisions' in page.inner_text('.modal').lower())
    page.locator('.modal button', has_text='Close').click(); idle(page)
    t = text(page); ok('U3d. Chip notes are plain (no internal codes like JOINING_DATE_CONFLICT)', 'JOINING_DATE_CONFLICT' not in page.inner_text('.jr-steps') and 'to fill in' in page.inner_text('.jr-steps'))
    page.locator('summary', has_text='What exactly is missing').click(); page.locator('li.gov-link').first.click(); idle(page); page.wait_for_timeout(500)
    ok('U3e. Every "fix" link opens the place where it is fixed', page.locator('.modal').count() > 0); page.locator('.modal button', has_text='Close').first.click() if page.locator('.modal button', has_text='Close').count() else page.keyboard.press('Escape'); idle(page)
    open_as(page, 'hr', 'hiring'); page.locator('a', has_text='to decide').first.click(); idle(page); page.wait_for_timeout(1500)
    ok('U3f. From the Hiring list, clicking "to decide" opens the employee\'s page at its next step', 'Next step' in text(page) and 'to decide' not in text(page)[:50])
    open_as(page, 'hr', 'hiring'); page.get_by_text('Test Avp Lead').first.click(); idle(page)
    ok('U4. No HR-tool kit any more: no kit preview, no kit documents on the page – the pack comes from CRUX Policy', page.get_by_role('button', name="Preview with today's details").count() == 0 and 'CRUX Policy' in text(page))
    page.get_by_role('button', name='Complete the joining details (one form)').click(); idle(page)
    dlg = page.inner_text('.modal'); page.screenshot(path=f'{SHOTS}/03_send_preflight_blocked.png', full_page=True)
    ok('U5. One click opens the joining-details form with the decisions and their options; no Send button yet',
       'decisions are needed' in dlg and 'Fill from a document' in dlg and '11 November 2026' in dlg and '12 November 2026' in dlg and 'annual gross' in dlg and 'Provident Fund' in dlg and 'E-mail to the employee' in dlg and page.locator('#gov-mail-edit').is_disabled() and page.locator('.modal button', has_text='Send now').count() == 0)
    m = page.locator('.modal')
    m.locator('label', has_text='12 November 2026').locator('input').check(); m.locator('label', has_text='annual gross').locator('input').check()
    m.locator('label', has_text='Use the official email').locator('input').check()
    m.locator('input[type=date]').first.fill('1991-04-15'); m.locator('input[placeholder="e.g. 1234"]').fill('4321')
    for lab, val in [('Mobile *', '9000000000'), ('Permanent address', 'House 2, Test Nagar, Howrah 711302'), ('Current address', 'Flat 1, Test Society, Naupada, Thane 400602')]:
        m.locator('div', has=page.locator('label.f', has_text=lab)).last.locator('input').fill(val)
    if m.locator('label', has_text='UAN not available').count(): m.locator('label', has_text='UAN not available').locator('input').check()
    m.locator('input[placeholder^="Basis of these decisions"]').fill('TEST decisions')
    m.locator('button', has_text='Save the answers').click(); idle(page); page.wait_for_timeout(600)
    dlg = page.inner_text('.modal'); page.screenshot(path=f'{SHOTS}/03b_after_answers.png', full_page=True)
    ok('U5b. After saving the answers only the CRUX Policy link is left, said once; the mail would go FROM hr@ with no attachments; no Send button until the link is set up',
       'Checks 6/7' in dlg and dlg.count('link is not set up') == 1 and 'From hr@cruxindia.co.in' in dlg and 'opens for editing once the items above are done' in dlg and page.locator('#gov-mail-edit').is_disabled())
    page.locator('.modal button', has_text='Close').last.click(); idle(page)
    # a hire whose HR-tool kit was e-mailed before 25-Dec-2026: on record, with a way to send a CRUX Policy pack instead
    lid = DEMO['legacy']; page.evaluate(f"go('journey', {{ onb: '{lid}' }})"); idle(page); page.wait_for_timeout(800)
    ok('U6. A hire whose HR-tool kit was already e-mailed: the trail shows "Kit e-mailed (HR tool)" done and goes on to the checklist (no CRUX Policy steps)', page.locator('.jr-step.done', has_text='Kit e-mailed (HR tool)').count() == 1 and page.locator('.jr-step', has_text='Role from CRUX Policy').count() == 0)
    page.locator('.jr-step', has_text='Kit e-mailed').first.click(); idle(page); page.wait_for_timeout(500); t = text(page); page.screenshot(path=f'{SHOTS}/04_legacy_kit.png', full_page=True)
    ok('U6b. Its page says what went, to whom and when, keeps the kit on record, and offers "Send the CRUX Policy pack instead"', 'v2 e-mailed to legacy.kit@example.com' in t and 'kept as it was sent' in t and page.get_by_role('button', name='Send the CRUX Policy pack instead').count() == 1)
    page.get_by_role('button', name='Send the CRUX Policy pack instead').click(); page.wait_for_timeout(400)
    page.locator('.modal').last.locator('textarea, input').first.fill('Kit had the old notice period'); page.locator('.modal').last.locator('button', has_text='OK').click(); idle(page); page.wait_for_timeout(800)
    ok('U6c. With a reason, the hire moves to CRUX Policy: the trail now shows the CRUX Policy steps', page.locator('.jr-step', has_text='Role from CRUX Policy').count() == 1 and page.locator('.jr-step', has_text='Kit e-mailed (HR tool)').count() == 0)
    # one window for what is pending (25-Dec): Done / Not required, only the detail Done needs, completion last
    open_as(page, 'hr', 'hiring'); lk = page.locator('.who', has_text='Test Branch Manager').locator('a', has_text='pending on the checklist')
    ok('UP1. The Hiring list says how much is pending on each hire\'s checklist, counted the same way everywhere ("N pending · x of y done")', lk.count() == 1 and ' of ' in lk.inner_text() and 'done' in lk.inner_text(), lk.inner_text() if lk.count() else '')
    lk.click(); idle(page); page.wait_for_timeout(400); m = page.locator('.modal'); dlg = m.inner_text(); page.screenshot(path=f'{SHOTS}/05_pending_window.png')
    ok('UP2. It opens straight into one window: each open item with Done / Not required, the letter items say they tick themselves from the CRUX Policy pack, HR verification last with Done only',
       'What is pending – Test Branch Manager' in dlg and 'Offer acceptance' in dlg and 'ticks itself when the CRUX Policy joining pack is e-mailed' in dlg and 'Done needs: HRMS employee ID / reference *' in dlg and
       m.locator('.pend-row', has_text='HR verification').locator('button', has_text='Not required').count() == 0, dlg[:1200])
    row = lambda name: m.locator('.pend-row', has_text=name).first
    row('Offer acceptance').locator('button', has_text='Not required').click(); row('Offer acceptance').locator('input').fill('MD-directed – no offer')
    row('Appointment letter issued').locator('button', has_text='Done').click(); row('Appointment letter issued').locator('input').fill('Paper letter issued')
    m.locator('button', has_text='Save').click(); idle(page); page.wait_for_timeout(400); dlg2 = page.inner_text('.modal')
    ok('UP3. Saving keeps the window open with only what is left, counted again', 'Offer acceptance' not in dlg2 and 'Appointment letter issued' not in dlg2 and '3 of 8 done' in dlg2 and '1 marked not required' in dlg2, dlg2[:600])
    m.locator('a', has_text='Mark every item without a * as Done').click()
    row('Employee onboarded in HRMS').locator('button', has_text='Done').click(); row('HR verification').locator('button', has_text='Done').click()
    m.locator('button', has_text='Save').click(); page.wait_for_timeout(1200); toast1 = page.inner_text('#toast-root') if page.locator('#toast-root').count() else ''
    ok('UP4. Done without the detail it needs is stopped with a plain message (nothing saved)', 'fill in: HRMS employee ID' in toast1 and page.locator('.modal').count() == 1, toast1)
    row('Employee onboarded in HRMS').locator('input').fill('EMP-2201'); m.locator('button', has_text='Save').click(); idle(page); page.wait_for_timeout(800)
    t = text(page); page.screenshot(path=f'{SHOTS}/05b_after_complete.png')
    ok('UP5. With the employee ID the window closes, onboarding is complete and the Hiring list moves the hire to Done', page.locator('.modal').count() == 0 and
       page.locator('.who', has_text='Test Branch Manager').locator('a', has_text='pending on the checklist').count() == 0 and 'Checklist complete' in page.locator('.who', has_text='Test Branch Manager').inner_text())
    page.locator('.who', has_text='Test Branch Manager').locator('a', has_text='Test Branch Manager').click(); idle(page); page.wait_for_timeout(500)
    ok('UP6. Its hire page no longer chases the joining pack (onboarding completed without it)', 'Nothing waiting on this hire right now' in text(page) or 'Every step is done' in text(page), page.inner_text('.jr-next'))
    open_as(page, 'hr', 'gov'); t = text(page); tabs = [x.inner_text().strip() for x in page.locator('#main .tabs a').all()]
    ok('U7. HR setup opens on the CRUX Policy library; salary, statutory rules, MD-directed hire and letter templates stay – no charter library, role design or policy library tabs', tabs[0] == 'CRUX Policy library' and 'Statutory rules' in tabs and 'Letter templates' in tabs and not any(x for x in tabs if x in ('Charters', 'Policies', 'Role design', 'Policy library')) and 'come from CRUX Policy' in t and 'link is not set up yet' in t, tabs)
    open_as(page, 'hr', 'gov', {'tab': 'salary'})
    per = page.locator('#main select', has=page.locator('option', has_text='a month')).first
    page.locator('#main input[type=number]').first.fill('612000'); page.get_by_role('button', name='Calculate').click(); page.wait_for_timeout(600); tm = page.inner_text('#toast-root')
    ok('U8a. The calculator asks whether the amount is a month or a year (no guess)', 'month or a year' in tm and 'Rules applied' not in text(page), tm)
    per.select_option('YEAR'); page.get_by_role('button', name='Calculate').click(); idle(page); t = text(page); page.screenshot(path=f'{SHOTS}/06_salary.png', full_page=True)
    ok('U8. Salary calculator: ₹6,12,000 CTC (KA) reconciles with all checks ticked and shows sources', '6,12,000' in t and '✓ CTC = gross + employer' in t and 'Rules applied' in t)
    page.locator('#main input[type=number]').first.fill('51000'); per.select_option('MONTH'); page.get_by_role('button', name='Calculate').click(); idle(page); t2 = text(page)
    ok('U8b. ₹51,000 "a month" is calculated as ₹6,12,000 a year', '6,12,000' in t2 and '✓ CTC = gross + employer' in t2)
    open_as(page, 'hr', 'gov', {'tab': 'rules'}); t = text(page); page.screenshot(path=f'{SHOTS}/07_rules.png', full_page=True)
    ok('U9. Statutory rules show the PF ceiling versions with sources', 'PF_WAGE_CEILING' in t and '5109' in t)
    open_as(page, 'hr', 'gov', {'tab': 'md'}); t = text(page); page.screenshot(path=f'{SHOTS}/08_md_form.png', full_page=True)
    ok('U10. MD-directed hire form explains what is and is not bypassed', 'NOT bypassed' in t)
    open_as(page, 'bm'); ok('U11. Branch user does not see HR setup or People', 'HR setup' not in page.inner_text('#side') and 'People' not in page.inner_text('#side'))
    page.evaluate("go('gov', {tab:'home'})"); idle(page); tt = (page.inner_text('#main') + page.inner_text('#toast-root')).lower(); page.evaluate("go('people')"); idle(page); tp = (page.inner_text('#main') + page.inner_text('#toast-root')).lower()
    ok('U11b. ... and is refused if they open HR setup or People directly', ('restricted' in tt or 'is for hr' in tt) and 'for hr and admin' in tp)
    # People: current staff – letter and exit
    open_as(page, 'hr', 'people'); t = text(page)
    page.screenshot(path=f'{SHOTS}/10_people.png', full_page=True)
    ok('U13. People tab lists working staff by default with Letter and Exit buttons; resigned staff under their own filter', 'Test Staff One' in t and 'Test Staff Left' not in t and page.locator('button', has_text='Letter').count() >= 2 and page.locator('button', has_text='Exit').count() >= 2 and page.locator('.opt', has_text='Resigned').locator('.n').inner_text().strip() == '1')
    page.locator('tr', has_text='Test Staff One').locator('button', has_text='Letter').click(); page.wait_for_timeout(400)
    m = page.inner_text('.modal'); ok('U14. Letter dialog offers bonafide with police verification as a purpose', 'Bonafide certificate' in m and 'Police verification' in m)
    page.locator('.modal button', has_text='Create PDF').click(); idle(page); page.wait_for_timeout(800); t = text(page)
    ok('U14b. Bonafide created – person page shows it with its reference, PDF and Word', 'Bonafide certificate' in t and 'CRUX/HR/BON/' in t and page.locator('button', has_text='Word').count() >= 1)
    # the letter e-mail in the e-mail window: the letter attached and ticked, View opens it, unticking warns (at least one letter)
    open_as(page, 'hr', 'people'); page.locator('tr', has_text='Test Staff One').locator('button', has_text='Letter').click(); page.wait_for_timeout(400)
    page.locator('.modal input[type=email]').fill('staff.one@example.com'); page.locator('.modal button', has_text='Create and e-mail').click(); idle(page); page.wait_for_timeout(900)
    lw = page.locator('.modal').last; lt = lw.inner_text(); att = lw.locator('.mw-att').first
    att.locator('button', has_text='View').click(); page.wait_for_timeout(1500); viewer = 'Attachment –' in page.locator('.modal').last.inner_text()
    page.locator('.modal').last.locator('button', has_text='Close').first.click() if page.locator('.modal').last.locator('button', has_text='Close').count() else page.locator('.modal').last.locator('button.ghost').first.click()
    page.wait_for_timeout(300); lw = page.locator('.modal').last; lw.locator('.mw-att input[type=checkbox]').first.uncheck(); page.wait_for_timeout(200); warn = 'Tick at least one letter' in lw.inner_text()
    lw.locator('button', has_text='Send this e-mail').click(); page.wait_for_timeout(700); t2 = page.inner_text('#toast-root')
    ok('U14c. The letter e-mail opens in the e-mail window with the letter attached and ticked; View opens the letter; unticking it warns and Send is refused',
       'E-mail the bonafide certificate to Test Staff One' in lt and att.locator('input[type=checkbox]').is_checked() is False and viewer and warn and 'Tick at least one letter' in t2, json.dumps([lt[:200], viewer, warn, t2]))
    page.locator('.modal').last.locator('button', has_text='Cancel – do not send').click(); page.wait_for_timeout(300)
    open_as(page, 'hr', 'people'); page.locator('tr', has_text='Test Staff One').locator('td').first.click(); idle(page)
    page.get_by_role('button', name='Start exit').click(); page.wait_for_timeout(400)
    page.locator('.modal .opt', has_text='Absconded').click(); page.wait_for_timeout(200)
    page.locator('.modal input[type=date]').first.fill('2026-12-01'); page.locator('.modal button', has_text='Start exit').click(); idle(page); page.wait_for_timeout(500); t = text(page)
    page.screenshot(path=f'{SHOTS}/11_exit_absconded.png', full_page=True)
    ok('U15. Absconded exit: notice and final letter buttons, checklist with handover/assets/F&F, close disabled until all ticked', 'Absence notice' in t and 'treated as abandoned' in t and 'Checklist 0/' in t and 'Handover completed' in t and page.locator('button', has_text='step(s) left').is_disabled())
    # Candidates and interviews on the hire page (no separate tab)
    rid = page.evaluate("call('hiring.list').then(d => (d.rows.find(r => r.people && r.people.some(p => /Test Avp Lead/.test(p.name))) || {}).req_id)")
    page.evaluate(f"go('journey', {{ req: '{rid}' }})"); idle(page); page.wait_for_timeout(800)
    page.locator('.jr-step', has_text='Candidates').first.click(); page.wait_for_timeout(400); t = text(page)  # the trail works as tabs: one step on screen at a time
    ok('U16. The hire page has "Candidates and interviews" with one "+ Add candidate" button (no separate tab)', 'Candidates and interviews' in t and page.locator('#jr-cand button', has_text='+ Add candidate').count() == 1)
    page.locator('#jr-cand summary').first.click() if page.locator('#jr-cand summary').count() else None
    page.locator('#jr-cand button', has_text='+ Add candidate').click(); page.wait_for_timeout(300)
    md = page.locator('.modal').last; md.locator('input').nth(0).fill('Neha Uitest'); md.locator('input[type=tel]').fill('9988776655'); md.locator('input[type=email]').fill('neha.ui@example.com')
    md.locator('button', has_text='Add').click(); idle(page); page.wait_for_timeout(500)
    ok('U17. Candidate added in one dialog; the row shows the stage and "Schedule interview"', 'Neha Uitest' in page.inner_text('#jr-cand') and page.locator('#jr-cand button', has_text='Schedule interview').count() >= 1)
    page.locator('#jr-cand button', has_text='Schedule interview').first.click(); page.wait_for_timeout(300)
    page.locator('.modal').last.locator('button', has_text='Save').click(); idle(page); page.wait_for_timeout(600)
    mt = page.locator('.modal').last.inner_text(); page.screenshot(path=f'{SHOTS}/12_interview_invites.png')
    ok('U18. After scheduling: e-mail the interviewer and the candidate from the tool – no Gmail drafts or Calendar links', 'Scheduled – now e-mail the invitations' in mt and
       page.locator('.modal').last.locator('button', has_text='E-mail the interviewer').count() == 1 and page.locator('.modal').last.locator('button', has_text='E-mail the candidate').count() == 1 and
       page.locator('.modal a[href*="mail.google.com"], .modal a[href*="calendar.google.com"]').count() == 0, mt[:300])
    page.locator('.modal').last.locator('button', has_text='E-mail the interviewer').click(); idle(page); page.wait_for_timeout(900)
    mw = page.locator('.modal').last; t = mw.inner_text(); page.screenshot(path=f'{SHOTS}/12b_interview_mail.png')
    ok('U18b. The interviewer e-mail opens in the e-mail window: From hr@, To, CC, subject and message to change, the calendar invitation attached, files can be added, the links listed',
       'Interview e-mail to the interviewer – Neha Uitest' in t and 'hr@cruxindia.co.in' in t and mw.locator('input.mw-sub').input_value().startswith('Interview: Neha Uitest') and 'Calendar invitation' in t and '.ics' in t and
       mw.locator('button', has_text='+ Add files').count() == 1 and 'links and pictures in the message' in t, t[:900])
    mw.locator('input.mw-sub').fill('Interview today: Neha Uitest'); mw.locator('textarea.mw-in').first.fill('manager.ui@cruxindia.co.in')
    ed = mw.frame_locator('iframe.mw-ed').locator('body'); ed.click(); ed.press('Control+End'); page.keyboard.type(' Please carry the JD.')
    mw.locator('input[type=file]').set_input_files({'name': 'JD.pdf', 'mimeType': 'application/pdf', 'buffer': b'%PDF-1.4 jd'}); page.wait_for_timeout(500)
    added = 'JD.pdf' in mw.inner_text()
    mw.locator('input[type=file]').set_input_files([{'name': f'scan{i}.pdf', 'mimeType': 'application/pdf', 'buffer': b'%PDF-1.4 scan'} for i in range(10)]); page.wait_for_timeout(900)
    rm = mw.locator('.mw-att button', has_text='Remove'); nup = rm.count(); tst = page.inner_text('#toast-root')
    ok('U18d. At most 10 files can be added to one e-mail: the eleventh is not added and HR is told (nothing is dropped without a word)',
       nup == 10 and 'scan9.pdf was not added – at most 10 added files in one e-mail' in tst and 'up to 10 files, 10 MB a file, 15 MB in all' in mw.inner_text(), json.dumps([nup, tst[:200]]))
    for _ in range(nup - 1): rm.last.click(); page.wait_for_timeout(120)
    mw.locator('button', has_text='Send this e-mail').click(); idle(page); page.wait_for_timeout(900)
    mails = json.loads(urllib.request.urlopen(BASE + '/mails').read()); lm = mails[-1] if mails else {}; lo = lm.get('opts', {})
    names = [a.get('name') for a in (lo.get('attachments') or [])]
    ok('U18c. Sent from the window with the changes: subject, CC, the typed sentence, the added file and the invitation; the invitations window comes back with the interviewer marked as e-mailed',
       added and lm.get('subject') == 'Interview today: Neha Uitest' and lo.get('cc') == 'manager.ui@cruxindia.co.in' and 'Please carry the JD.' in (lo.get('htmlBody') or '') and any(n.endswith('.ics') for n in names) and 'JD.pdf' in names and
       'E-mailed the interviewer' in page.locator('.modal').last.inner_text(), json.dumps([lm.get('subject'), lo.get('cc'), names]))
    page.locator('.modal').last.locator('button', has_text='Done').click(); page.wait_for_timeout(300)
    page.locator('#jr-cand button', has_text='Record feedback').first.click(); page.wait_for_timeout(300)
    md = page.locator('.modal').last; md.locator('input[type=checkbox]').first.check(); md.locator('.opt', has_text='4').first.click(); md.locator('.opt').get_by_text('Select', exact=True).click(); md.locator('button', has_text='Save feedback').click(); idle(page); page.wait_for_timeout(500)
    ok('U19. Feedback with checklist, rating and "Select" → the candidate shows "Start onboarding"', page.locator('#jr-cand button', has_text='Start onboarding for Neha Uitest').count() == 1)
    open_as(page, 'hr', 'hiring'); page.set_viewport_size({'width': 390, 'height': 800}); idle(page); page.screenshot(path=f'{SHOTS}/09_mobile.png', full_page=True)
    ok('U12. Mobile width renders the Hiring list', 'Test Avp Lead' in text(page))
    b.close()
real = [e for e in errors if 'restricted' not in e.lower() and 'favicon' not in e.lower() and 'evidence' not in e.lower() and 'month or a year' not in e.lower()]
ok('U13. No JavaScript errors', not real)
print('\n'.join(results)); print('JS errors:', real[:5]); print(f"\n{sum(r.startswith('PASS') for r in results)} passed, {sum(r.startswith('FAIL') for r in results)} failed")
