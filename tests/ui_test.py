"""Clicks through the real UI against tests/ui_server.js. Usage: node tests/ui_server.js 8765 & python3 tests/ui_test.py"""
import re, sys, json, urllib.request
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:8765'
errors, results = [], []
SHOTS = '/tmp/ui_shots'

def ok(name, cond):
    results.append(('PASS ' if cond else 'FAIL ') + name)

def field(page, label):
    return page.locator('#main div', has=page.locator('label.f', has_text=re.compile('^' + re.escape(label)))).last

def fill(page, label, value):
    field(page, label).locator('input, textarea').first.fill(str(value))

def pick(page, label, opt):
    field(page, label).locator('.opt', has_text=re.compile('^' + re.escape(opt) + '$')).first.click()

def select(page, label, value):
    field(page, label).locator('select').first.select_option(value)

def wait_idle(page):
    page.wait_for_timeout(250)
    page.wait_for_function("!document.querySelector('.boot') && !Array.from(document.querySelectorAll('button')).some(b => b.disabled && b.textContent === 'Please wait…')", timeout=15000)

def open_as(page, who, qs=''):
    page.goto(f'{BASE}/?as={who}{qs}')
    wait_idle(page)

def nav(page, text):
    page.locator('nav.side a', has_text=text).first.click(); wait_idle(page)

def toast_text(page):
    t = page.locator('.toast'); return ' | '.join(t.all_inner_texts()) if t.count() else ''

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    page = b.new_page(viewport={'width': 1280, 'height': 900})
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
    page.on('dialog', lambda d: d.accept())

    # signup screen – two buttons + profile
    open_as(page, 'newbie')
    ok('Signup shows the three account-type buttons', all(page.locator('.choice .c', has_text=t).count() == 1 for t in ['Business Associate / Partner', 'Crux – Internal', 'Admin / HR / Finance']))
    page.locator('.choice .c', has_text='Admin / HR / Finance').click(); page.wait_for_timeout(300)
    ok('Admin/HR/Finance option refused for unregistered email', page.locator('.toast', has_text='not registered as Admin').count() == 1)
    page.locator('.choice .c', has_text='Crux – Internal').click()
    ok('Crux form is basic (no employee code)', page.locator('label.f', has_text='Employee code').count() == 0 and page.locator('label.f', has_text='Branch / location').count() == 1)
    page.locator('.choice .c', has_text='Business Associate / Partner').click()
    ok('BA form has only 4 fields', page.locator('#app label.f').count() == 4)
    for lab, v in [('Mobile number', '9876501234'), ('BA / partner firm name', 'Om Services'), ('BA location / unit', 'Nashik Road')]:
        page.locator('div', has=page.locator('label.f', has_text=re.compile('^' + re.escape(lab)))).last.locator('input, textarea').first.fill(v)
    page.screenshot(path=f'{SHOTS}/01_signup.png', full_page=True)
    page.get_by_role('button', name='Complete registration').click(); wait_idle(page)
    ok('Signup completes and lands on dashboard', page.locator('.hero h1', has_text=re.compile('^Good (morning|afternoon|evening)')).count() == 1)

    # BM creates a company requisition through the wizard
    open_as(page, 'bm')
    page.screenshot(path=f'{SHOTS}/02_dashboard_bm.png', full_page=True)
    nav(page, 'New requisition')
    page.locator('.choice .c', has_text='Company employee – company location').click()
    page.get_by_role('button', name='Next →').click(); wait_idle(page)
    fill(page, 'Designation / job title', 'Operations Executive')
    fill(page, 'Number of positions', '2')
    fill(page, 'Target joining date', '2027-01-15')
    page.screenshot(path=f'{SHOTS}/03_wizard_position.png', full_page=True)
    page.get_by_role('button', name='Next →').click(); wait_idle(page)
    pick(page, 'Reason for request', 'Workload increase')
    fill(page, 'Business justification', 'Verification volumes up 40% since October; TAT at risk.')
    pick(page, 'Is this position in the approved manpower plan?', 'Yes')
    page.get_by_role('button', name='Next →').click(); wait_idle(page)
    page.wait_for_timeout(600)
    ok('JD suggestions offered for designation', page.locator('.alert.info button', has_text='Operations Executive').count() >= 1)
    page.locator('.alert.info button', has_text='Operations Executive').first.click(); wait_idle(page)
    ok('Selecting JD fills role summary', 'turnaround' in field(page, 'Role purpose / summary').locator('textarea').input_value())
    page.screenshot(path=f'{SHOTS}/04_wizard_jd.png', full_page=True)
    page.get_by_role('button', name='Next →').click(); wait_idle(page)
    fill(page, 'Monthly gross – min', '20000'); fill(page, 'Monthly gross – max', '25000')
    page.locator('body').click(position={'x': 5, 'y': 5}); wait_idle(page)
    page.get_by_role('button', name='Use suggested CTC').click(); wait_idle(page)
    ok('CTC auto-calculated from salary', field(page, 'Annual CTC – max').locator('input').input_value() not in ('', '0'))
    fill(page, 'Cost centre / project / budget code', 'CC-OPS-PUNE')
    pick(page, 'Budget period', 'Current FY'); pick(page, 'Budget availability confirmed by you?', 'Yes')
    page.screenshot(path=f'{SHOTS}/05_wizard_comp.png', full_page=True)
    page.get_by_role('button', name='Next →').click(); wait_idle(page)
    ok('Review shows Finance in route for company track', page.locator('.flow div', has_text='Finance budget approval').count() == 1)
    for cb in page.locator('#main input[type=checkbox]').all(): cb.check()
    page.screenshot(path=f'{SHOTS}/06_wizard_review.png', full_page=True)
    page.get_by_role('button', name='Submit requisition').click(); wait_idle(page)
    h1 = page.locator('h1').first.inner_text()
    ok('Submitted → detail shows HR-YYYY-NNNN (' + h1 + ')', re.match(r'HR-\d{4}-\d{4}', h1) is not None)
    req_id = h1.split(' ')[0]
    page.screenshot(path=f'{SHOTS}/07_detail_requester.png', full_page=True)

    # Dept Head approves
    open_as(page, 'dh')
    nav(page, 'My approvals')
    page.locator('tr.click', has_text=req_id).click(); wait_idle(page)
    page.locator('textarea').first.fill('Approved – urgent')
    page.get_by_role('button', name='Approve', exact=True).click(); wait_idle(page)
    ok('Dept Head approval moves to Pending Finance', page.locator('.badge', has_text='Pending Finance').count() >= 1)

    # Finance approves
    open_as(page, 'fin')
    nav(page, 'My approvals')
    page.locator('tr.click', has_text=req_id).click(); wait_idle(page)
    page.screenshot(path=f'{SHOTS}/08_finance_panel.png', full_page=True)
    page.get_by_role('button', name='Approve budget').click(); wait_idle(page)
    ok('Finance approval → Approved – ready to source', page.locator('.badge', has_text='Approved – ready to source').count() >= 1)

    # HR desk → sourcing
    open_as(page, 'hr')
    nav(page, 'HR desk')
    page.screenshot(path=f'{SHOTS}/09_hr_desk.png', full_page=True)
    page.locator('tr.click', has_text=req_id).click(); wait_idle(page)
    ok('Sourcing option greyed until HR requirements met', page.locator('option[value=SOURCING][disabled]').count() == 1 and page.locator('.lockmsg', has_text='Sourcing unlocks').count() == 1)
    for o in ['Form complete', 'Dept Head approval verified', 'Finance approval verified']: page.locator('.opt', has_text=o).click()
    select(page, 'Assigned recruiter', 'hr@cruxindia.co.in')
    page.get_by_role('button', name='Save HR updates').click(); wait_idle(page)
    ok('All requirement gates green after HR verification', page.locator('.gates div.miss').count() == 0)
    page.locator('select', has=page.locator('option', has_text='Sourcing')).first.select_option('SOURCING')
    page.get_by_role('button', name='Save HR updates').click(); wait_idle(page)
    page.locator('.thread').scroll_into_view_if_needed()
    page.locator('textarea[placeholder^="Write a message"]').fill('Interviews planned for next week.')
    page.get_by_role('button', name='Post message').click(); wait_idle(page)
    ok('Conversation message posted and shown in thread', page.locator('.msg.COMMENT', has_text='Interviews planned').count() == 1)
    ok('Thread shows system, decision and email events', page.locator('.msg.SYSTEM').count() > 0 and page.locator('.msg.DECISION').count() > 0 and page.locator('.msg.EMAIL').count() > 0)
    ok('Stage history with TAT is shown', page.locator('summary', has_text='Stage history & TAT').count() == 1)
    ok('HR moves requisition to Sourcing with recruiter', page.locator('.badge', has_text='Sourcing').count() >= 1)
    page.screenshot(path=f'{SHOTS}/10_detail_hr.png', full_page=True)

    # BA partner: BA assistance wizard (fee from rate card, no Finance)
    open_as(page, 'ba')
    nav(page, 'New requisition')
    ok('BA partner cannot see company track', page.locator('.choice .c', has_text='Company employee – company location').count() == 0)
    page.locator('.choice .c', has_text='BA-location hiring assistance').click()
    page.get_by_role('button', name='Next →').click(); wait_idle(page)
    select(page, 'Department / team', 'Business Associates'); wait_idle(page)
    fill(page, 'Designation / job title', 'Field Executive'); fill(page, 'Number of positions', '3'); fill(page, 'Target joining date', '2027-02-01')
    page.get_by_role('button', name='Next →').click(); wait_idle(page)
    pick(page, 'Reason for request', 'New business / project'); fill(page, 'Business justification', 'New bank verification mandate in Nagpur region.'); pick(page, 'Is this position in the approved manpower plan?', 'Not applicable')
    page.get_by_role('button', name='Next →').click(); wait_idle(page)
    fill(page, 'Role purpose / summary', 'Field verification'); fill(page, 'Key responsibilities', 'Visit addresses; upload reports')
    page.get_by_role('button', name='Next →').click(); wait_idle(page)
    page.get_by_role('button', name='Next →').click(); wait_idle(page)
    fill(page, 'Intended employing entity', 'Sai Associates')
    pick(page, 'Who issues the offer?', 'BA / employing entity'); pick(page, 'Who manages payroll?', 'BA / employing entity'); pick(page, 'HR support required', 'Sourcing')
    select(page, 'Designation / grade slab', 'Slab A – Entry / Executive'); page.wait_for_timeout(800); wait_idle(page)
    ok('Fee auto-populated from rate card (₹15,000)', page.locator('.alert.ok', has_text='15,000').count() == 1)
    ok('BA step states Finance approval not required', page.locator('.alert.info', has_text='Finance approval is not required').count() == 1)
    page.screenshot(path=f'{SHOTS}/11_ba_fee.png', full_page=True)
    page.get_by_role('button', name='Next →').click(); wait_idle(page)
    ok('Review route marks Finance as not required', page.locator('.flow div.na', has_text='Finance – not required').count() == 1)
    for cb in page.locator('#main input[type=checkbox]').all(): cb.check()
    page.get_by_role('button', name='Submit requisition').click(); wait_idle(page)
    ba_id = page.locator('h1').first.inner_text().split(' ')[0]
    ok('BA request submitted (' + ba_id + ')', ba_id.startswith('HR-'))

    open_as(page, 'hr'); nav(page, 'HR desk'); page.locator('tr.click', has_text=ba_id).click(); wait_idle(page)
    ok('HR panel locked (greyed) while approvals pending', page.locator('.lockmsg', has_text='locked until all approvals').count() == 1 and page.locator('.locked').count() >= 1)
    ok('Pending-with and TAT shown', page.locator('.lc', has_text='Pending with').locator('.badge').count() == 1)
    page.screenshot(path=f'{SHOTS}/09b_hr_locked.png', full_page=True)
    open_as(page, 'dh'); nav(page, 'My approvals'); page.locator('tr.click', has_text=ba_id).click(); wait_idle(page)
    page.get_by_role('button', name='Approve', exact=True).click(); wait_idle(page)
    ok('Dept Head approval → Pending BA undertaking', page.locator('.badge', has_text='Pending BA undertaking').count() >= 1)
    mails = json.loads(urllib.request.urlopen(BASE + '/mails').read())
    tok = re.search(r't=([a-f0-9]{64})', [m for m in mails if ba_id in m['subject'] and 'undertaking required' in m['subject']][-1]['body']).group(1)
    open_as(page, 'hr', '&page=und&t=' + tok)
    ok('Undertaking page refuses a different account', page.locator('h2', has_text='Different Google account needed').count() == 1)
    open_as(page, 'ba', '&page=und&t=' + tok)
    page.screenshot(path=f'{SHOTS}/12_undertaking.png', full_page=True)
    for cb in page.locator('input[type=checkbox]').all(): cb.check()
    page.locator('div', has=page.locator('label.f', has_text='Type your full name')).last.locator('input').fill('Sai Partner')
    page.get_by_role('button', name='Accept undertaking').click(); page.wait_for_timeout(1500)
    ok('BA accepts undertaking via secure link', page.locator('.alert.ok', has_text='Accepted by Sai Partner').count() == 1)

    open_as(page, 'fin'); nav(page, 'BA receivables')
    ok('Finance sees committed BA receivable', page.locator('td', has_text='Hiring fee').count() >= 1 and page.locator('.badge', has_text='COMMITTED').count() >= 1)
    page.screenshot(path=f'{SHOTS}/15_receivables.png', full_page=True)
    open_as(page, 'hr')
    ok('Header shows Crux logo, footer shows company details', page.locator('.top img.logo').count() == 1 and page.locator('.foot', has_text='Mumbai').count() == 1)
    page.locator('.side a', has_text='Help & escalation').click(); wait_idle(page)
    ok('Help page shows escalation matrix (3 levels) and TAT table', page.locator('.esc .lv').count() >= 3 and page.locator('td', has_text='Department Head approval').count() >= 1)
    page.screenshot(path=f'{SHOTS}/17_help.png', full_page=True)
    page.locator('.side a', has_text='New requisition').click(); wait_idle(page)
    ok('Company track pre-selected for internal users (no "complete hiring track" error)', page.locator('.choice .c.on').count() == 1)
    page.screenshot(path=f'{SHOTS}/18_wizard.png', full_page=True)
    page.locator('.side a', has_text='Dashboard').click(); wait_idle(page)
    ok('HR goes straight to dashboard (no sign-up)', page.locator('.hero h1', has_text=re.compile('^Good (morning|afternoon|evening)')).count() == 1 and page.locator('.choice').count() == 0)
    # admin tabs
    open_as(page, 'admin'); nav(page, 'Admin')
    for tab in ['Settings', 'Users & roles', 'Master data & routing', 'BA Commercials & Rate Card', 'Undertaking templates', 'Email', 'Storage, Ownership & Migration', 'Audit log']:
        page.locator('.tabs a', has_text=tab).click(); wait_idle(page)
        bad = page.locator('#main .alert.bad').count()
        ok('Admin tab renders: ' + tab, bad == 0 and page.locator('#main .card, #main table').count() > 0)
        page.screenshot(path=f'{SHOTS}/13_admin_{tab.split()[0].lower()}.png', full_page=True)
    nav(page, 'Reports'); page.wait_for_timeout(800); wait_idle(page)
    ok('Reports render', page.locator('#main table').count() >= 1)
    nav(page, 'JD library')
    ok('JD library lists starter templates', page.locator('.badge', has_text='starter').count() >= 8)
    page.set_viewport_size({'width': 390, 'height': 800})
    open_as(page, 'bm'); page.screenshot(path=f'{SHOTS}/14_mobile.png', full_page=False)
    ok('Mobile layout shows menu button', page.locator('.menu-btn').is_visible())
    b.close()

print('\n'.join(results))
errs = [e for e in errors if 'favicon' not in e]
print('\nJS errors:', len(errs)); print('\n'.join(errs[:20]))
fails = [r for r in results if r.startswith('FAIL')]
print(f"\n{len(results) - len(fails)} passed, {len(fails)} failed")
sys.exit(1 if fails or errs else 0)
