"""CRUX Policy joining pack – UI checks + screenshots.  Usage: node tests/ui_server.js 8768 --gov --crux &  then  python3 tests/ui_test_crux.py [shots_dir]"""
import sys, os, json, urllib.request
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8768'
SHOTS = sys.argv[1] if len(sys.argv) > 1 else '/tmp/ui_shots_crux'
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
    ok('C7. No script errors in the browser', not errors, errors[:5])
    b.close()
print('\n'.join(results)); print(f"\n{sum(r.startswith('PASS') for r in results)} passed, {sum(r.startswith('FAIL') for r in results)} failed")
