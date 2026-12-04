"""Extra screenshots of the full requisition process for the manuals (uses the --v2 demo server on 8766)."""
import sys, os
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8766'; OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
errors = []
def idle(pg):
    pg.wait_for_timeout(400)
    pg.wait_for_function("!document.querySelector('.boot')", timeout=20000); pg.wait_for_timeout(500)
def openas(pg, who, view=None, params=None):
    pg.goto(f'{BASE}/?as={who}'); idle(pg)
    if view: pg.evaluate('([v,p]) => go(v,p)', [view, params or {}]); idle(pg)
def shot(pg, n, full=True): pg.screenshot(path=f'{OUT}/{n}.png', full_page=full)
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 1366, 'height': 900}); pg = c.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(f'{BASE}/?as=none'); pg.wait_for_timeout(1500); shot(pg, 'a01_login', full=False)
    openas(pg, 'newbie'); shot(pg, 'a02_signup', full=False)
    # wizard as branch
    openas(pg, 'bm', 'wizard')
    shot(pg, 'a03_wizard_basics')
    for i, n in enumerate(['a04_wizard_why', 'a05_wizard_role', 'a06_wizard_pay']):
        pg.evaluate(f"go('wizard', {{step: {i+1}}})"); idle(pg); shot(pg, n)
    # raise a request needing approvals (as bm) via API in page
    rid = pg.evaluate("""async () => { const d = await call('req.saveDraft', { data: { track: 'COMPANY', request_type: 'New position', designation: 'Field Executive', positions: 2, department: 'Operations', location: 'Pune', zone: 'West',
      employment_type: 'Permanent', work_arrangement: 'On-site', target_join_date: '2027-01-15', priority: 'High', reason: 'Workload increase', justification: 'New bank client in Pune from January needs two more field executives', manpower_plan: 'Yes',
      jd_snapshot: { role_summary: 'Field verification visits', responsibilities: 'Residence and office verification' }, sal_min: 18000, sal_max: 21000, checklist: { confirm: true }, reporting_to: 'Branch Manager' } });
      const r = await call('req.submit', { id: d.req_id }); return r.req_id; }""")
    openas(pg, 'bm', 'mine'); shot(pg, 'a07_my_requisitions')
    openas(pg, 'bm', 'detail', {'id': rid}); shot(pg, 'a08_request_detail_pending')
    openas(pg, 'dh'); shot(pg, 'a09_depthead_dashboard', full=False)
    openas(pg, 'dh', 'detail', {'id': rid}); shot(pg, 'a10_depthead_approve')
    pg.evaluate(f"call('appr.dept', {{id: '{rid}', decision: 'APPROVE', comments: 'Approved – client volumes confirmed'}})"); pg.wait_for_timeout(800)
    openas(pg, 'fin', 'detail', {'id': rid}); shot(pg, 'a11_finance_approve')
    openas(pg, 'hr', 'approvals'); shot(pg, 'a12_hr_approvals_onbehalf')
    openas(pg, 'hr', 'hr'); shot(pg, 'a13_hr_queue')
    openas(pg, 'hr', 'detail', {'id': 'HR-2026-0001'}); shot(pg, 'a14_hr_request_panel')
    openas(pg, 'hr', 'jd'); shot(pg, 'a15_jd_library')
    openas(pg, 'hr', 'reports'); shot(pg, 'a16_reports')
    openas(pg, 'fin', 'recv'); shot(pg, 'a17_receivables')
    openas(pg, 'admin', 'admin', {'tab': 'approvers'}); shot(pg, 'a18_admin_approvers')
    openas(pg, 'admin', 'admin', {'tab': 'rates'}); shot(pg, 'a19_admin_ratecard')
    openas(pg, 'admin', 'admin', {'tab': 'users'}); shot(pg, 'a20_admin_users')
    openas(pg, 'admin', 'admin', {'tab': 'lookups'}); shot(pg, 'a21_admin_masterdata')
    openas(pg, 'admin', 'admin', {'tab': 'settings'}); shot(pg, 'a22_admin_settings')
    openas(pg, 'ba', 'wizard'); shot(pg, 'a23_ba_wizard')
    openas(pg, 'bm', 'help'); shot(pg, 'a24_help')
    b.close()
print('errors:', errors[:5])
