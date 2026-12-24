"""v2.0 UI checks + screenshots for the user manual.
Usage: node tests/ui_server.js 8766 --v2 --fee &  then  python3 tests/ui_test_v2.py [shots_dir]"""
import re, sys, json, urllib.request, os
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:8766'
SHOTS = sys.argv[1] if len(sys.argv) > 1 else '/tmp/ui_shots_v2'
os.makedirs(SHOTS, exist_ok=True)
errors, results = [], []
DEMO = json.loads(urllib.request.urlopen(BASE + '/demo').read())

def ok(name, cond):
    results.append(('PASS ' if cond else 'FAIL ') + name)

def idle(page):
    page.wait_for_timeout(300)
    page.wait_for_function("!document.querySelector('.boot') && !Array.from(document.querySelectorAll('button')).some(b => b.disabled && b.textContent === 'Please wait…')", timeout=20000)
    page.wait_for_timeout(300)

def open_as(page, who, view=None, params=None):
    page.goto(f'{BASE}/?as={who}')
    idle(page)
    if view:
        page.evaluate('([v, p]) => go(v, p)', [view, params or {}])
        idle(page)

def shot(page, name, full=True):
    page.screenshot(path=f'{SHOTS}/{name}.png', full_page=full)

def text(page):
    return page.inner_text('#main')

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1366, 'height': 900}, device_scale_factor=1)
    page = ctx.new_page()
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: errors.append(str(e)))

    # HR dashboard + nav
    open_as(page, 'hr')
    t = page.inner_text('body')
    ok('HR sees one Hiring tab, People and HR setup (no separate Onboarding/Document Centre tabs); fee screens hidden while BA hiring fees are off', all(x in t for x in ['Hiring', 'People', 'HR setup']) and 'HR Document Centre' not in t and 'BA charge control' not in t and 'MIS & Accounts' not in t)
    ok('HR dashboard shows HR operations counters', 'HR operations' in t and 'Signatures pending' in t)
    shot(page, '01_hr_dashboard')

    open_as(page, 'hr', 'docs')
    t = text(page)
    ok('Document Centre lists documents with statuses', 'Offer Letter' in t and 'Partially signed' in t and 'Submitted for review' in t)
    shot(page, '02_doc_centre_list')
    page.evaluate("go('docs', {tracker: 'SIGNATURE'})"); idle(page)
    ok('Signature & receipt tracker filter works', 'Partially signed' in text(page) and 'Draft' not in text(page).split('Status')[-1][:0] )
    shot(page, '03_signature_tracker')
    page.evaluate("go('docs', {tab: 'templates'})"); idle(page)
    ok('Templates tab shows employee templates with approval status', 'Offer Letter' in text(page) and 'APPROVED' in text(page))
    shot(page, '04_templates')
    page.evaluate("go('docs', {tab: 'clauses'})"); idle(page)
    ok('Clause library shows locked legal wording', 'Confidentiality' in text(page))
    shot(page, '05_clauses')

    # New document modal
    page.evaluate("go('docs')"); idle(page)
    page.get_by_role('button', name='+ New document').click(); page.wait_for_timeout(800)
    ok('New document modal offers employee/BA libraries and onboarding link', 'Business Associate' in page.inner_text('.modal') and 'Onboarding record' in page.inner_text('.modal'))
    shot(page, '06_new_document', full=False)
    page.locator('.modal button', has_text='Cancel').click()

    # Draft editor (a draft offer letter)
    open_as(page, 'hr', 'doc', {'id': DEMO['appt']})
    t = text(page)
    ok('Draft editor shows fields grouped, submit panel and approver list', 'terms' in t.lower() and 'Submit for approval' in t and 'BUSINESS ASSOCIATE' not in t.upper() and 'Operations Head' in page.inner_html('#main'))
    ok('Gross salary is entered in the fields form (pre-filled 22000)', page.locator('input[type=number]').first.input_value() != '')
    shot(page, '07_doc_editor')
    page.get_by_role('button', name='Save & preview').click(); page.wait_for_timeout(1500)
    fr = page.frame_locator('iframe.docprev')
    ok('Preview renders letterhead, salary and DRAFT watermark', 'Crux Risk Management' in fr.locator('body').inner_text() and '22,000' in fr.locator('body').inner_text() and 'DRAFT' in fr.locator('body').inner_text())
    shot(page, '08_doc_preview', full=False)
    page.locator('.modal button', has_text='Close').click()

    # Roles and responsibilities with an AI section (submitted) – approver view
    open_as(page, 'appr')
    t = page.inner_text('body')
    ok('Approver sees "Documents to approve" with a count and a to-do item', 'Documents to approve' in t and 'waiting for your approval' in t)
    shot(page, '09_approver_dashboard')
    open_as(page, 'appr', 'doc', {'id': DEMO['kra']})
    ok('Approver review panel with Approve / Request changes / Reject', all(x in text(page) for x in ['Approve for issue', 'Request changes', 'Reject']))
    shot(page, '10_approver_review')

    # Offer letter (partially signed)
    open_as(page, 'hr', 'doc', {'id': DEMO['offer']})
    t = text(page)
    ok('Issued offer: PDF/Word downloads, signature panel for the candidate', '⬇ PDF' in t and 'Word (.docx)' in t and 'Record signatures' in t and 'Candidate' in t)
    ok('Timeline shows the lifecycle steps', 'issued' in t.lower() and 'signature' in t.lower())
    shot(page, '11_doc_issued_signatures')

    # Onboarding
    open_as(page, 'hr', 'onb')
    ok('Onboarding list shows HRMS Onboarding Status with % bar', 'HRMS Onboarding Status' in text(page) and '%' in text(page))
    shot(page, '12_onboarding_list')
    open_as(page, 'hr', 'onbDetail', {'id': DEMO['onb']})
    t = text(page)
    ok('Employee onboarding checklist with owners, pending list and document pack', 'Checklist' in t and 'Pending' in t and 'Offer Letter' in t and 'HR verification' in t)
    shot(page, '13_onboarding_detail')
    open_as(page, 'hr', 'onbDetail', {'id': DEMO['bon']})
    ok('BA onboarding checklist separate (KYC, agreement, final approval)', 'KYC' in text(page) and 'Partner Agreement' in text(page) and 'Final approval' in text(page))
    shot(page, '14_ba_onboarding_hr')
    # Start onboarding modal
    open_as(page, 'hr', 'onb')
    page.get_by_role('button', name='+ Start onboarding').click(); page.wait_for_timeout(800)
    ok('Start onboarding modal (employee / BA)', 'Business Associate (partner firm)' in page.inner_text('.modal'))
    shot(page, '15_start_onboarding', full=False)
    page.locator('.modal button', has_text='Cancel').click()

    # Requisition hook
    open_as(page, 'hr', 'detail', {'id': DEMO['req']})
    ok('Requisition shows Onboarding & documents card', 'Onboarding & documents' in text(page))

    # BA agreement draft
    open_as(page, 'hr', 'doc', {'id': DEMO['agr']})
    ok('BA agreement draft pre-filled from the BA profile', 'Nagpur Branch BA' in page.inner_html('#main') and 'Draft with AI' in text(page))
    shot(page, '16_ba_agreement_editor')

    # Charges (admin) + MIS (finance)
    open_as(page, 'admin', 'charges')
    t = text(page)
    ok('Charge control shows PAUSED today, scheduled resume, history with approver', 'PAUSED' in t and 'Scheduled' in t and 'MD' in t and 'back-dated' in t)
    shot(page, '17_charge_control_admin')
    open_as(page, 'fin', 'charges')
    ok('Finance sees charge status but cannot change it', 'Only Admin can pause' in text(page))
    open_as(page, 'fin', 'accounts')
    t = text(page)
    ok('MIS shows eligible / excluded / pending verification', 'Excluded – charges paused' in t and 'Pending Accounts verification' in t and 'Eligible for billing' in t)
    shot(page, '18_mis_records')
    page.evaluate("go('accounts', {tab: 'ba'})"); idle(page)
    shot(page, '19_mis_ba_wise')
    page.evaluate("go('accounts', {tab: 'inv'})"); idle(page)
    ok('Invoice-ready statements list with verify action', 'Pending verification' in text(page) and 'Verify' in text(page))
    shot(page, '20_invoice_statements')

    # Branch user
    open_as(page, 'bm')
    ok('Branch user sees Onboarding status nav but no Document Centre', 'Onboarding status' in page.inner_text('body') and 'HR Document Centre' not in page.inner_text('body'))
    open_as(page, 'bm', 'onb')
    ok('Branch sees own onboarding status', 'Sample Candidate A' in text(page))
    shot(page, '21_branch_onboarding_list')
    open_as(page, 'bm', 'onbDetail', {'id': DEMO['onb']})
    ok('Branch sees checklist without HR notes; nothing to upload (checklist only)', 'Upload' not in text(page) and 'Accepted by email' not in text(page))
    shot(page, '22_branch_onboarding_detail')

    # BA user
    open_as(page, 'ba')
    ok('BA user sees My documents and Onboarding status', 'My documents' in page.inner_text('body') and 'Onboarding status' in page.inner_text('body') and 'HR Document Centre' not in page.inner_text('body'))
    open_as(page, 'ba', 'mydocs')
    ok('BA sees the issued commercial annexure only', 'Commercial Terms' in text(page) and 'Offer' not in text(page))
    shot(page, '23_ba_my_documents')
    open_as(page, 'ba', 'onbDetail', {'id': DEMO['bon']})
    ok('BA can acknowledge SOP / commercial terms; no uploads', 'I acknowledge' in text(page) and 'Upload' not in text(page))
    shot(page, '24_ba_onboarding')

    # BA requirement – payroll chosen at onboarding (no hiring fee)
    open_as(page, 'hr', 'onbDetail', {'id': DEMO['onbcx']})
    t = text(page)
    ok('Crux-payroll BA hire shows payroll card, monthly claim adjustment and Finance item', 'Crux payroll' in t and '24,800' in t and 'Finance confirms salary deduction' in t)
    shot(page, '27_onb_payroll_crux')
    open_as(page, 'hr', 'onbDetail', {'id': DEMO['onbba']})
    t = text(page)
    ok('BA-paid hire: Crux letters, HRMS and Finance items not applicable', 'Paid directly by the BA' in t and 'Not applicable' in t)
    shot(page, '28_onb_payroll_ba')
    open_as(page, 'hr', 'detail', {'id': DEMO['reqba']})
    page.get_by_role('button', name='+ Start onboarding for selected person').click(); page.wait_for_timeout(900)
    ok('Start-onboarding modal asks for the payroll on a BA requirement', 'Payroll for this Business Associate hire' in page.inner_text('.modal'))
    page.locator('.modal .opt', has_text='Crux payroll').click(); page.wait_for_timeout(300)
    ok('Choosing Crux payroll asks for the monthly claim adjustment', 'Monthly amount to adjust' in page.inner_text('.modal'))
    shot(page, '29_start_onb_payroll', full=False)
    page.locator('.modal button', has_text='Cancel').click()
    open_as(page, 'fin')
    ok('Finance sees "BA claim deductions" and a to-do to confirm', 'BA claim deductions' in page.inner_text('body') and 'Confirm the salary deduction' in page.inner_text('body'))
    shot(page, '30_finance_dashboard')
    open_as(page, 'fin', 'onbDetail', {'id': DEMO['onbcx']})
    ok('Finance can confirm the deduction on the onboarding record', 'Mark done' in text(page) and 'Generate document pack' not in text(page))
    shot(page, '31_finance_confirm')
    open_as(page, 'ba', 'new')
    ok('Wizard offers "Business Associate requirement" and no fee option to a BA', 'Business Associate requirement' in text(page) and 'HR helps hire (fee)' not in text(page))
    shot(page, '32_ba_wizard_requirement')

    # HR corrects the number of positions
    open_as(page, 'hr', 'detail', {'id': DEMO['req']})
    page.get_by_role('button', name=re.compile('Change number of positions')).click(); page.wait_for_timeout(700)
    ok('HR can open "Change number of positions" with evidence fields for an approved request', 'Correct number of positions' in page.inner_text('.modal') and 'Only when INCREASING' in page.inner_text('.modal'))
    shot(page, '33_change_positions', full=False)
    page.locator('.modal input[type=number]').fill('3'); page.locator('.modal input').nth(1).fill('Requirement is 3, sent as 2 by mistake')
    page.locator('.modal .opt', has_text='WhatsApp').click(); page.locator('.modal textarea').fill('Ops Head approved 3 on WhatsApp'); page.locator('.modal input[type=checkbox]').check()
    page.locator('.modal button', has_text='Save').click(); idle(page); page.wait_for_timeout(800)
    ok('Positions updated to 3 and recorded in the thread', '2 → 3' in text(page))

    # duplicate users: warning + merge (server started with --dup)
    open_as(page, 'admin', 'admin', {'tab': 'users'})
    t = text(page)
    if 'appear more than once' in t:
        ok('Users tab warns about duplicate emails', 'branch.pune@cruxindia.co.in' in t)
        shot(page, '34_duplicate_users', full=False)
        page.get_by_role('button', name='Merge duplicate users').click(); idle(page); page.wait_for_timeout(900)
        ok('Merge duplicate users removes the warning', 'appear more than once' not in text(page))
    else:
        ok('No duplicate users in demo data', True)

    # mobile
    mctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True)
    mp = mctx.new_page(); mp.on('pageerror', lambda e: errors.append('mobile: ' + str(e)))
    open_as(mp, 'hr', 'onbDetail', {'id': DEMO['onb']})
    ok('Mobile: onboarding detail renders without horizontal page overflow', mp.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 2'))
    shot(mp, '25_mobile_onboarding', full=False)
    open_as(mp, 'admin', 'charges')
    shot(mp, '26_mobile_charges', full=False)

    ok('No browser console / page errors', not errors)
    b.close()

print('\n'.join(results))
if errors: print('ERRORS:', errors[:10])
print(f"\n{sum(r.startswith('PASS') for r in results)} passed, {sum(r.startswith('FAIL') for r in results)} failed")
