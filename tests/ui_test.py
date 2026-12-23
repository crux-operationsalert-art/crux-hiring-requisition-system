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

    # signup screen – three buttons + basic profile with reporting manager
    open_as(page, 'newbie')
    ok('Signup shows the three account-type buttons', all(page.locator('.choice .c', has_text=t).count() == 1 for t in ['Business Associate / Partner', 'Crux – Internal', 'Admin / HR / Finance']))
    page.locator('.choice .c', has_text='Admin / HR / Finance').click(); page.wait_for_timeout(300)
    ok('Admin/HR/Finance option refused for unregistered email', page.locator('.toast', has_text='not registered as Admin').count() == 1)
    page.locator('.choice .c', has_text='Crux – Internal').click()
    ok('Crux – Internal asks for reporting manager, no employee code', page.locator('label.f', has_text='Employee code').count() == 0 and page.locator('label.f', has_text="reporting manager's email").count() == 1)
    page.locator('.choice .c', has_text='Business Associate / Partner').click()
    ok('BA form: 4 required fields + 3 optional (designation, address, GSTIN for agreements)', page.locator('#app label.f').count() == 7 and page.locator('#app label.f .req').count() == 4)
    for lab, v in [('Mobile number', '9876501234'), ('BA / partner firm name', 'Om Services'), ('BA location / unit', 'Nashik Road')]:
        page.locator('div', has=page.locator('label.f', has_text=re.compile('^' + re.escape(lab)))).last.locator('input, textarea').first.fill(v)
    page.screenshot(path=f'{SHOTS}/01_signup.png', full_page=True)
    page.get_by_role('button', name='Complete registration').click(); wait_idle(page)
    ok('Signup completes and lands on dashboard', page.locator('.hero h1', has_text=re.compile('^Good (morning|afternoon|evening)')).count() == 1)
    open_as(page, 'newbie')
    ok('Signed-up user is NOT shown the signup page again', page.locator('.choice').count() == 0 and page.locator('.hero h1').count() == 1)

    # BM raises a company request through the simple form
    open_as(page, 'bm')
    ok('Dashboard shows "How it works" for a first-time requester', page.locator('h2', has_text='How it works').count() == 1)
    page.screenshot(path=f'{SHOTS}/02_dashboard_bm.png', full_page=True)
    nav(page, 'New requisition')
    ok('Who-employs card pre-selected (Crux employee)', page.locator('.choice .c.on', has_text='Crux employee – our branch').count() == 1)
    fill(page, 'Position', 'Field Verification Executive'); fill(page, 'How many people?', '2'); fill(page, 'Needed by', '2027-01-15')
    page.screenshot(path=f'{SHOTS}/03_wizard_basics.png', full_page=True)
    page.get_by_role('button', name='Next →').click(); wait_idle(page)
    pick(page, 'Reason', 'Workload increase')
    field(page, 'Why do you need this person?').locator('button.ai').click(); wait_idle(page)
    ok('✨ Suggest fills "Why do you need this person?"', 'case volume' in field(page, 'Why do you need this person?').locator('textarea').input_value())
    page.get_by_role('button', name='Next →').click(); wait_idle(page); page.wait_for_timeout(900); wait_idle(page)
    ok('Job description filled automatically from the library', len(field(page, 'What will this person do?').locator('textarea').input_value()) > 20)
    fill(page, 'Experience needed (years)', '2')
    page.screenshot(path=f'{SHOTS}/04_wizard_role.png', full_page=True)
    page.get_by_role('button', name='Next →').click(); wait_idle(page); page.wait_for_timeout(300)
    ok('Pay filled from rate card (₹16,000–₹21,500 for 2 yrs, Graduate, Pune)', field(page, 'Monthly salary (gross) – from').locator('input').input_value() == '16000' and field(page, 'to (₹)').locator('input').input_value() == '21500')
    ok('Yearly CTC and total cost calculated (no budget/cost-centre fields)', page.locator('.calc', has_text='Yearly cost to company').count() == 1 and page.locator('label.f', has_text='Cost centre').count() == 0 and page.locator('label.f', has_text='One-time').count() == 0)
    page.screenshot(path=f'{SHOTS}/05_wizard_pay.png', full_page=True)
    page.get_by_role('button', name='Next →').click(); wait_idle(page)
    ok('Review shows route with Finance for company hiring', page.locator('.flow div', has_text='Finance').count() == 1)
    page.locator('#main input[type=checkbox]').last.check()
    page.screenshot(path=f'{SHOTS}/06_wizard_review.png', full_page=True)
    page.get_by_role('button', name='Send for approval').click(); wait_idle(page)
    h1 = page.locator('.phead .docket').first.inner_text()
    ok('Sent → detail shows HR-YYYY-NNNN as the file number (' + h1 + ')', re.match(r'HR-\d{4}-\d{4}', h1) is not None)
    req_id = h1.split(' ')[0]
    ok('Detail says who has it now', page.locator('.waiting', has_text='Now with').count() == 1)
    page.screenshot(path=f'{SHOTS}/07_detail_requester.png', full_page=True)

    # Dept Head approves straight from the dashboard
    open_as(page, 'dh')
    ok('Dept Head dashboard lists the request under "Needs your attention"', page.locator('.todo .td', has_text=req_id).count() == 1)
    page.screenshot(path=f'{SHOTS}/08_dashboard_dh.png', full_page=True)
    page.locator('.todo .td', has_text=req_id).get_by_role('button', name='Approve').click(); wait_idle(page)
    ok('One-click approval removes it from the to-do list', page.locator('.todo .td', has_text=req_id).count() == 0)

    # Finance approves in one click
    open_as(page, 'fin'); nav(page, 'My approvals')
    ok('Finance sees the budget approval', page.locator('.todo .td', has_text=req_id).count() == 1)
    page.locator('.todo .td', has_text=req_id).get_by_role('button', name='Open').click(); wait_idle(page)
    page.screenshot(path=f'{SHOTS}/08b_finance_panel.png', full_page=True)
    page.get_by_role('button', name='Approve budget').click(); wait_idle(page)
    ok('Finance approval → Approved – HR to start hiring', page.locator('.badge', has_text='Approved – HR to start hiring').count() >= 1)

    # Requester shares the person already selected (saves HR sourcing and interviews)
    open_as(page, 'bm', f'&page=req&id={req_id}'); page.wait_for_timeout(600)
    ok('Requester sees "Know someone for this role?" with "+ Share a candidate" once approved', page.locator('.card', has_text='Know someone for this role?').count() == 1)
    page.get_by_role('button', name='+ Share a candidate').click(); page.wait_for_timeout(300)
    md = page.locator('.modal').last; md.locator('.opt', has_text='Already selected by me').click(); page.wait_for_timeout(200)
    md = page.locator('.modal').last; md.locator('input').nth(0).fill('Kiran Chosen'); md.locator('input[type=tel]').fill('9876500011'); md.locator('textarea').fill('Interviewed by me on 20-Dec, agreed joining 2-Jan')
    page.screenshot(path=f'{SHOTS}/08c_share_candidate.png')
    md.get_by_role('button', name='Share with HR').click(); wait_idle(page); page.wait_for_timeout(500)
    page.screenshot(path=f'{SHOTS}/08d_shared.png', full_page=True)
    ok('Shared: the requester sees "Kiran Chosen – Already selected by you – Selected"', 'Kiran Chosen' in page.locator('.card', has_text='Know someone for this role?').inner_text() and 'Already selected by you' in page.locator('.card', has_text='Know someone for this role?').inner_text())

    # HR desk → sourcing
    open_as(page, 'hr')
    ok('HR to-do shows "Start hiring"', page.locator('.todo .td', has_text='Start hiring for ' + req_id).count() == 1)
    nav(page, 'Hiring')
    page.screenshot(path=f'{SHOTS}/09_hr_desk.png', full_page=True)
    page.locator('tr.click', has_text=req_id).click(); wait_idle(page)
    ok('Sourcing option greyed until HR requirements met', page.locator('option[value=SOURCING][disabled]').count() == 1 and page.locator('.lockmsg', has_text='Sourcing opens when these are done').count() == 1)
    for o in ['Form complete', re.compile('^(Department Head|Reporting manager) approval verified'), 'Finance approval verified']: page.locator('.opt', has_text=o).click()
    select(page, 'Assigned recruiter', 'hr@cruxindia.co.in')
    page.get_by_role('button', name='Save HR updates').click(); wait_idle(page)
    ok('All requirement gates green after HR verification', page.locator('.gates div.miss').count() == 0)
    page.locator('select', has=page.locator('option[value=SOURCING]')).first.select_option('SOURCING')
    page.get_by_role('button', name='Save HR updates').click(); wait_idle(page)
    page.locator('.thread').scroll_into_view_if_needed()
    page.locator('textarea[placeholder^="Write a message"]').fill('Interviews planned for next week.')
    page.get_by_role('button', name='Post message').click(); wait_idle(page)
    ok('Conversation message posted and shown in thread', page.locator('.msg.COMMENT', has_text='Interviews planned').count() == 1)
    ok('Thread shows system, decision and email events', page.locator('.msg.SYSTEM').count() > 0 and page.locator('.msg.DECISION').count() > 0 and page.locator('.msg.EMAIL').count() > 0)
    ok('HR moves requisition to "Finding candidates"', page.locator('.badge', has_text='Finding candidates').count() >= 1)
    page.screenshot(path=f'{SHOTS}/10_detail_hr.png', full_page=True)

    # BA partner: Business Associate requirement (no fee, no Finance; payroll decided at onboarding)
    open_as(page, 'ba')
    nav(page, 'New requisition')
    ok('BA partner cannot pick Crux-employee track', page.locator('.choice .c', has_text='Crux employee – our branch').count() == 0)
    ok('No fee-based option offered while BA hiring fees are off', page.locator('.choice .c', has_text="HR helps hire (fee)").count() == 0)
    page.locator('.choice .c', has_text="Business Associate requirement").click(); wait_idle(page)
    select(page, 'Department', 'Business Associates'); wait_idle(page)
    fill(page, 'Position', 'Field Executive'); fill(page, 'How many people?', '3'); fill(page, 'Work location', 'Nagpur'); fill(page, 'Needed by', '2027-02-01')
    page.get_by_role('button', name='Next →').click(); wait_idle(page)
    pick(page, 'Reason', 'New business / project'); fill(page, 'Why do you need this person?', 'New bank verification mandate in Nagpur region.')
    page.get_by_role('button', name='Next →').click(); wait_idle(page); page.wait_for_timeout(700); wait_idle(page)
    if len(field(page, 'What will this person do?').locator('textarea').input_value()) < 5:
        fill(page, 'What will this person do?', 'Field verification'); fill(page, 'Main tasks (one per line)', 'Visit addresses\nUpload reports')
    page.get_by_role('button', name='Next →').click(); wait_idle(page); page.wait_for_timeout(900); wait_idle(page)
    if field(page, 'Monthly salary (gross) – from').locator('input').input_value() in ('', '0'):
        fill(page, 'Monthly salary (gross) – from', '18000'); fill(page, 'to (₹)', '22000'); wait_idle(page)
    ok('BA pay: no hiring fee; claim adjustment shown only as "if on Crux payroll"', page.locator('.calc', has_text='One-time hiring fee').count() == 0 and page.locator('.calc', has_text='If on Crux payroll').count() == 1)
    page.screenshot(path=f'{SHOTS}/11_ba_pay.png', full_page=True)
    page.get_by_role('button', name='Next →').click(); wait_idle(page)
    ok('BA details pre-filled from profile; no Finance approval, no hiring charge', field(page, 'BA firm').locator('input').input_value() == 'Nagpur Branch BA' and page.locator('.alert.info', has_text='no hiring charge').count() == 1)
    if not field(page, 'BA location / unit').locator('input').input_value(): fill(page, 'BA location / unit', 'Nagpur Unit 2')
    fill(page, 'Required from (date)', '2027-02-01'); fill(page, 'BA person who signs the undertaking', 'BA Partner')
    if not field(page, 'Their Google email (they accept online)').locator('input').input_value(): fill(page, 'Their Google email (they accept online)', 'ba.partner@gmail.com')
    page.get_by_role('button', name='Next →').click(); wait_idle(page)
    ok('Review route has no Finance step', page.locator('.flow div', has_text='Finance').count() == 0 and page.locator('.flow div', has_text='BA accepts online').count() == 1)
    page.locator('#main input[type=checkbox]').last.check()
    page.get_by_role('button', name='Send for approval').click(); wait_idle(page)
    ba_id = page.locator('.phead .docket').first.inner_text().split(' ')[0]
    ok('BA request sent (' + ba_id + ')', ba_id.startswith('HR-'))

    open_as(page, 'hr'); nav(page, 'Hiring'); page.locator('tr.click', has_text=ba_id).click(); wait_idle(page)
    ok('HR panel says recruitment opens after the approvals; the recruitment fields are not shown yet', page.locator('.lockmsg', has_text='Recruitment opens once every approval is in').count() == 1 and page.locator('#main label.f', has_text='Assigned recruiter').count() == 0)
    page.screenshot(path=f'{SHOTS}/09b_hr_locked.png', full_page=True)
    ok('HR sees "record approval on their behalf" with evidence upload', page.locator('summary', has_text='Record it on their behalf').count() == 1)
    page.locator('summary', has_text='Record it on their behalf').click()
    ok('On-behalf form pre-fills the approver email', field(page, 'Department Head email').locator('input').input_value() == 'dh.ops@cruxindia.co.in')
    page.screenshot(path=f'{SHOTS}/09c_on_behalf.png', full_page=True)
    open_as(page, 'dh'); page.locator('.todo .td', has_text=ba_id).get_by_role('button', name='Approve').click(); wait_idle(page)
    mails = json.loads(urllib.request.urlopen(BASE + '/mails').read())
    ok('Emails carry the HR signature', any('Mohini Ghadge' in (m.get('opts') or {}).get('htmlBody', '') for m in mails))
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
    ok('No hiring fee or claim deduction is created when the BA accepts (set per person at onboarding)', page.locator('td', has_text='Hiring fee').count() == 0)
    page.screenshot(path=f'{SHOTS}/15_receivables.png', full_page=True)
    open_as(page, 'hr')
    ok('Header shows Crux logo, footer shows company details', page.locator('.top img.logo').count() == 1 and page.locator('.foot', has_text='Mumbai').count() == 1)
    page.locator('.side a', has_text='Help & escalation').click(); wait_idle(page)
    ok('Help page shows escalation matrix (3 levels) and TAT table', page.locator('.esc .lv').count() >= 3 and page.locator('td', has_text='Department Head approval').count() >= 1)
    page.screenshot(path=f'{SHOTS}/17_help.png', full_page=True)
    page.locator('.side a', has_text='New requisition').click(); wait_idle(page)
    ok('Company track pre-selected for internal users (no "complete hiring track" error)', page.locator('.choice .c.on').count() == 1)
    page.screenshot(path=f'{SHOTS}/18_wizard.png', full_page=True)
    page.locator('.side a', has_text='Home').click(); wait_idle(page)
    ok('HR goes straight to dashboard (no sign-up)', page.locator('.hero h1', has_text=re.compile('^Good (morning|afternoon|evening)')).count() == 1 and page.locator('.choice').count() == 0)
    # admin tabs
    open_as(page, 'admin'); nav(page, 'Admin')
    page.locator('.tabs a', has_text='Approvers').click(); wait_idle(page)
    bydept = page.locator('.card', has=page.locator('h2', has_text='by department'))
    row = bydept.locator('tr', has_text='Back Office')
    row.locator('input').first.fill('head.bo@cruxindia.co.in'); row.get_by_role('button', name='Save & invite').click(); wait_idle(page)
    bydept = page.locator('.card', has=page.locator('h2', has_text='by department'))
    ok('Admin sets a Department Head in one click (invite sent)', bydept.locator('tr', has_text='Back Office').locator('.badge', has_text='Invited').count() == 1)
    heads = page.locator('.card', has=page.locator('h2', has_text='Heads and their departments'))
    ok('Heads-by-person card lists the new Head with their department', heads.locator('tr', has_text='head.bo@cruxindia.co.in').filter(has_text='Back Office').count() == 1)
    page.screenshot(path=f'{SHOTS}/40_heads_by_person.png', full_page=True)
    page.screenshot(path=f'{SHOTS}/13_admin_approvers.png', full_page=True)
    page.locator('.tabs a', has_text='Rate card').click(); wait_idle(page)
    ok('Rate card lists proposed market rates by department', page.locator('.badge', has_text='proposed').count() >= 30)
    r2 = page.locator('tr', has_text='MIS Executive'); r2.locator('input').nth(1).fill('19000'); r2.get_by_role('button', name='Save').click(); wait_idle(page)
    ok('Rate edited in one click', page.locator('tr', has_text='MIS Executive').locator('input').nth(1).input_value() == '19000')
    page.screenshot(path=f'{SHOTS}/13_admin_rates.png', full_page=True)
    for tab in ['Users & roles', 'Settings', 'Master data', 'Undertaking templates', 'Email', 'Storage, Ownership & Migration', 'Audit log']:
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
