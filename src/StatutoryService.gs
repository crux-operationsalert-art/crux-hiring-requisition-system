/**
 * StatutoryService.gs — statutory rules master and the salary-structure engine.
 *
 * Rules live in the Statutory_Rules tab (one row per rule and effective period) with their source, URL and the date they
 * were last verified. The engine always uses the rule in force on the employee's effective date. Rules marked TO_VERIFY
 * are used for drafts but are listed as warnings, and a structure cannot be approved while one it relies on is unverified.
 *
 * Engine principles (Code on Wages 2019 s.2(y) / Code on Social Security 2020 s.2(88), in force 21-Nov-2025):
 *  • "Wages" = all remuneration MINUS the listed exclusions (HRA, conveyance, bonus, commission, employer PF, gratuity …).
 *    Components not on the exclusion list (e.g. Special Allowance) are wages unless Payroll records otherwise.
 *  • If the excluded components exceed 50% of total remuneration, the excess is added back to wages.
 *  • CTC, gross salary and take-home are never interchanged: the basis is stored with the structure.
 *  • Annual figures are exact rupees and reconcile; monthly figures are annual ÷ 12 (payroll adjusts the last month).
 */

const RULE_SOURCES_ = {
  EPFO_RATES: ['EPFO – Present rates of contribution (EPF admin 0.50%, EDLI 0.50%)', 'https://www.epfindia.gov.in/site_docs/PDFs/MiscPDFs/ContributionRate.pdf'],
  LC: ['Labour Codes in force from 21 Nov 2025 (Ministry of Labour & Employment)', 'https://labour.gov.in/en/faqs-labour-codes'],
  PF25: ['EPFO wage ceiling revised to ₹25,000 w.e.f. 17 Sep 2026 – S.O. 5109(E)', 'https://newsonair.gov.in/govt-raises-epf-wage-ceiling-from-rs-15000-to-rs-25000-per-month/'],
  ESI: ['ESIC – contribution rates (w.e.f. 01.07.2019) and ₹21,000 ceiling', 'https://esic.gov.in/contribution'],
  PTKA: ['Karnataka Tax on Professions (Amendment) Act 2025, w.e.f. 1 Apr 2025', 'https://ctax.kar.nic.in/documents/pt%20amendment%20bill.pdf'],
  PTMH: ['Maharashtra PT rate schedule (Mahagst) – from 1 Apr 2023', 'https://www.mahagst.gov.in/'],
  LWFKA: ['Karnataka Labour Welfare Fund (Amendment) Act 2024/2025', 'https://klwb.karnataka.gov.in/'],
  LWFMH: ['Maharashtra Labour Welfare Fund (Amendment) Act 2024, s.6BB', 'https://mlwb.in/'],
  TAX: ['Income-tax: new regime slabs FY 2026-27 (unchanged in Budget 2026)', 'https://www.incometax.gov.in/'],
  GRAT: ['Code on Social Security 2020 – gratuity, 15 days’ wages per completed year', 'https://labour.gov.in/en/faqs-labour-codes']
};

/** [code, jurisdiction, label, value, effective_from, effective_to, source key, status, method/notes] */
const STAT_RULE_SEED_ = [
  ['WAGE_EXCLUSION_CAP', 'IN', 'Excluded components may not exceed this share of total remuneration', 0.5, '2025-11-21', '', 'LC', 'VERIFIED', 'Excess over 50% is added back to wages for PF, ESI and gratuity'],
  ['WAGE_EXCLUDED_HEADS', 'IN', 'Pay heads excluded from "wages"', ['HRA', 'CONVEYANCE', 'BONUS', 'OVERTIME', 'COMMISSION', 'EMPLOYER_PF', 'GRATUITY', 'TRAVEL', 'RETRENCHMENT'], '2025-11-21', '', 'LC', 'VERIFIED', 'Heads not in this list (e.g. Special Allowance) count as wages unless Payroll records a legal opinion otherwise'],
  ['PF_WAGE_CEILING', 'IN', 'EPF wage ceiling (₹ per month)', 15000, '2014-09-01', '2026-09-16', 'PF25', 'VERIFIED', 'Superseded'],
  ['PF_WAGE_CEILING', 'IN', 'EPF wage ceiling (₹ per month)', 25000, '2026-09-17', '', 'PF25', 'VERIFIED', 'Employees with PF wages above the ceiling who were not members before are "excluded employees" (enrolment optional)'],
  ['PF_EE_RATE', 'IN', 'Employee PF contribution', 0.12, '1997-09-22', '', 'PF25', 'VERIFIED', ''],
  ['PF_ER_RATE', 'IN', 'Employer PF contribution (EPF + EPS 8.33% within the ceiling)', 0.12, '1997-09-22', '', 'PF25', 'VERIFIED', ''],
  ['PF_ADMIN_RATE', 'IN', 'EPF administrative charges (employer)', 0.005, '2018-06-01', '', 'EPFO_RATES', 'VERIFIED', 'Minimum ₹500 per month per establishment (₹75 if no contributory member); charged on PF wages'],
  ['EDLI_RATE', 'IN', 'EDLI contribution (employer, on wages up to the ceiling)', 0.005, '2015-01-01', '', 'EPFO_RATES', 'VERIFIED', 'On wages up to the ceiling; no separate EDLI admin charge'],
  ['ESI_WAGE_CEILING', 'IN', 'ESI coverage ceiling (gross wages ₹ per month)', 21000, '2017-01-01', '', 'ESI', 'VERIFIED', '₹25,000 for persons with disability'],
  ['ESI_EE_RATE', 'IN', 'Employee ESI contribution', 0.0075, '2019-07-01', '', 'ESI', 'VERIFIED', ''],
  ['ESI_ER_RATE', 'IN', 'Employer ESI contribution', 0.0325, '2019-07-01', '', 'ESI', 'VERIFIED', ''],
  ['PT', 'KA', 'Professional Tax – Karnataka', { slabs: [{ min: 0, max: 24999, m: 0, feb: 0 }, { min: 25000, max: null, m: 200, feb: 300 }] }, '2025-04-01', '', 'PTKA', 'VERIFIED', '₹2,500 a year'],
  ['PT', 'MH', 'Professional Tax – Maharashtra', { male: [{ min: 0, max: 7500, m: 0, feb: 0 }, { min: 7501, max: 10000, m: 175, feb: 175 }, { min: 10001, max: null, m: 200, feb: 300 }],
    female: [{ min: 0, max: 25000, m: 0, feb: 0 }, { min: 25001, max: null, m: 200, feb: 300 }] }, '2023-04-01', '', 'PTMH', 'VERIFIED', 'Gender-specific slabs'],
  ['LWF', 'KA', 'Labour Welfare Fund – Karnataka (₹ per year, December wages)', { ee: 50, er: 100, per_year: 1 }, '2025-01-10', '', 'LWFKA', 'VERIFIED', 'Covers establishments with 10+ persons from Jan 2026. HR to confirm the employee is covered by the Act\'s definition'],
  ['LWF', 'MH', 'Labour Welfare Fund – Maharashtra (₹ each June and December)', { ee: 25, er: 75, per_year: 2 }, '2024-03-18', '', 'LWFMH', 'VERIFIED', 'HR to confirm coverage: the Act has excluded managerial/supervisory staff above a wage limit – TO_VERIFY for senior roles'],
  ['GRATUITY_DAYS', 'IN', 'Gratuity: days’ wages per completed year (÷ 26)', 15, '2025-11-21', '', 'GRAT', 'VERIFIED', 'Provision = wages × 15/26 per year ≈ 4.81% of annual wages; payable after 5 years (1 year for fixed-term)'],
  ['TAX_NEW_REGIME', 'IN', 'Income tax – new regime FY 2026-27', { slabs: [[400000, 0], [800000, 0.05], [1200000, 0.10], [1600000, 0.15], [2000000, 0.20], [2400000, 0.25], [null, 0.30]],
    std_deduction: 75000, rebate_limit: 1200000, rebate_max: 60000, cess: 0.04 }, '2026-04-01', '2027-03-31', 'TAX', 'VERIFIED', 'Default regime; employee may opt for the old regime with declarations'],
  ['BONUS_ELIGIBILITY', 'IN', 'Statutory bonus – wage eligibility (₹ per month)', 21000, '2025-11-21', '', '', 'TO_VERIFY', 'Payroll to confirm the limit notified under the Code on Wages'],
  ['MIN_WAGE', 'KA', 'Minimum wage – Karnataka (skilled/managerial category)', null, '', '', '', 'TO_VERIFY', 'Load the current notification for the scheduled employment before relying on the check'],
  ['MIN_WAGE', 'MH', 'Minimum wage – Maharashtra (skilled/managerial category)', null, '', '', '', 'TO_VERIFY', 'Load the current notification for the scheduled employment before relying on the check']
];

/** Load the rule seed once (idempotent: a code+jurisdiction+effective_from that exists is left alone). */
function statSeed_(ctx) {
  const have = readAll_('Statutory_Rules'), add = [];
  STAT_RULE_SEED_.forEach(x => {
    if (have.some(r => r.code === x[0] && r.jurisdiction === x[1] && String(r.effective_from) === String(x[4]))) return;
    const src = RULE_SOURCES_[x[6]] || ['', ''];
    add.push({ rule_id: uid_('SR'), code: x[0], jurisdiction: x[1], label: x[2], value: JSON.stringify(x[3]), effective_from: x[4], effective_to: x[5],
      applies_to: '', method: '', source_title: src[0], source_url: src[1], verified_on: x[7] === 'VERIFIED' ? '2026-12-09' : '',
      verified_by: x[7] === 'VERIFIED' ? 'Seeded from published sources on 09-Dec-2026 – Payroll to re-confirm' : '', status: x[7], notes: x[8], history: '[]' });
  });
  add.forEach(r => append_('Statutory_Rules', r));
  if (add.length && ctx) audit_(ctx, 'STAT_RULES_SEED', 'Statutory_Rules', '', '', 'rows', '', String(add.length));
  return add.length;
}

/** The rule in force on a date (YYYY-MM-DD) for a jurisdiction (falls back to IN). */
function statRule_(rules, code, jur, onDate) {
  const d = String(onDate || today_()).slice(0, 10);
  const pick = j => rules.filter(r => r.code === code && r.jurisdiction === j && (!r.effective_from || String(r.effective_from).slice(0, 10) <= d) &&
    (!r.effective_to || String(r.effective_to).slice(0, 10) >= d) && r.status !== 'WITHDRAWN')
    .sort((a, b) => String(b.effective_from).localeCompare(String(a.effective_from)))[0];
  const r = pick(jur || 'IN') || (jur && jur !== 'IN' ? pick('IN') : null);
  if (!r) return null;
  return { code: code, jur: r.jurisdiction, value: typeof r.value === 'string' ? J_(r.value, r.value) : r.value, status: r.status, from: r.effective_from, source: r.source_title, url: r.source_url, verified: r.verified_on, notes: r.notes };
}

function slabTax_(income, slabs) {
  let tax = 0, lower = 0;
  for (const s of slabs) { const upper = s[0] === null ? Infinity : s[0]; if (income > lower) tax += (Math.min(income, upper) - lower) * s[1]; lower = upper; if (income <= upper) break; }
  return tax;
}
/** New-regime annual tax with 87A rebate and marginal relief, plus cess. */
function incomeTax_(annualGross, tr) {
  const v = tr.value, taxable = Math.max(0, annualGross - v.std_deduction);
  let tax = slabTax_(taxable, v.slabs);
  if (taxable <= v.rebate_limit) tax = Math.max(0, tax - Math.min(tax, v.rebate_max));
  else tax = Math.min(tax, taxable - v.rebate_limit); // marginal relief just above the rebate limit
  return { taxable: taxable, tax: Math.round(tax * (1 + v.cess)) };
}

function ptMonth_(pt, monthlyGross, gender, feb) {
  if (!pt) return 0;
  const slabs = pt.value.slabs || (String(gender).toUpperCase().indexOf('F') === 0 ? pt.value.female : pt.value.male) || [];
  const s = slabs.find(x => monthlyGross >= x.min && (x.max === null || monthlyGross <= x.max));
  return s ? (feb ? s.feb : s.m) : 0;
}

/**
 * Compute one structure. input: { basis: CTC|GROSS|NET, amount (annual ₹), state: KA|MH, gender, effective_from,
 *   basic_pct (of gross, default 0.5), hra_pct (of basic, default 0.4), other: [{head, annual, excluded}],
 *   pf_for_excluded: true|false (enrol even if above ceiling), pf_prior_member: true|false|null, pf_on: CEILING|ACTUAL,
 *   gratuity_in_ctc: true|false, lwf_applies: true|false|null, regime: NEW }
 */
function salaryCompute_(input, rulesRows) {
  if (!input || !str_(input.basis) || !(num_(input.amount) > 0)) throw new Error('Enter the salary basis and amount first.');
  const rules = rulesRows || readAll_('Statutory_Rules');
  const on = String(input.effective_from || today_()).slice(0, 10), st = String(input.state || '').toUpperCase();
  const R = c => statRule_(rules, c, st, on);
  const used = {}, warn = [], assume = [];
  const need = c => { const r = R(c); if (!r) { warn.push('No rule "' + c + '" for ' + (st || 'IN') + ' on ' + on + ' – add it in Statutory rules'); return null; }
    used[c] = r; if (r.status !== 'VERIFIED') warn.push(r.code + (r.jur !== 'IN' ? ' (' + r.jur + ')' : '') + ' is not verified yet: ' + (r.notes || 'Payroll to confirm')); return r; };
  const cap = need('WAGE_EXCLUSION_CAP'), excl = need('WAGE_EXCLUDED_HEADS'), pfC = need('PF_WAGE_CEILING'), pfEE = need('PF_EE_RATE'), pfER = need('PF_ER_RATE'),
    adm = need('PF_ADMIN_RATE'), edli = need('EDLI_RATE'), esiC = need('ESI_WAGE_CEILING'), esiEE = need('ESI_EE_RATE'), esiER = need('ESI_ER_RATE'),
    pt = need('PT'), lwf = need('LWF'), gd = need('GRATUITY_DAYS'), tax = need('TAX_NEW_REGIME'), bonus = R('BONUS_ELIGIBILITY'), mw = R('MIN_WAGE');
  const basicPct = num_(input.basic_pct) || 0.5, hraPct = input.hra_pct === undefined || input.hra_pct === '' ? 0.4 : num_(input.hra_pct);
  const others = (input.other || []).map(o => ({ head: String(o.head || 'Other allowance'), annual: Math.round(num_(o.annual)), excluded: !!o.excluded }));
  const exclHeads = (excl && excl.value) || [];
  if (!input.basic_pct) assume.push('Basic = ' + Math.round(basicPct * 100) + '% of gross (company structuring choice, not a legal minimum) – Payroll to confirm');
  if (input.hra_pct === undefined || input.hra_pct === '') assume.push('HRA = ' + Math.round(hraPct * 100) + '% of Basic (company choice) – Payroll to confirm');
  const gratIn = input.gratuity_in_ctc === undefined || input.gratuity_in_ctc === '' ? bool_(setting_('SAL_GRATUITY_IN_CTC', 'FALSE')) : !!input.gratuity_in_ctc;
  const pfChoice = String(input.pf_applicable || '').toUpperCase(), tdsChoice = String(input.tds_deduct || 'YES').toUpperCase();
  // Company practice (09-Dec-2026): no EPF admin/EDLI line and no Labour Welfare Fund in the salary structure unless switched on.
  const adminOn = input.epf_admin === undefined || input.epf_admin === '' ? bool_(setting_('SAL_EPF_ADMIN_EDLI', 'FALSE')) : !!input.epf_admin;
  const lwfSet = input.lwf_applies === undefined || input.lwf_applies === null || input.lwf_applies === '' ? bool_(setting_('SAL_LWF', 'FALSE')) : !!input.lwf_applies;
  const pfOn = input.pf_on || 'CEILING';
  if (!input.pf_on) assume.push('Employer and employee PF are calculated on PF wages capped at the ceiling – company policy to confirm');

  /** Build the whole structure for an annual gross G. */
  const build = G => {
    G = Math.round(G);
    const oth = others.reduce((a, o) => a + o.annual, 0);
    const basic = Math.round((G - 0) * basicPct), hra = Math.round(basic * hraPct);
    const special = G - basic - hra - oth;
    const comps = [{ head: 'Basic Salary', annual: basic, excluded: false }, { head: 'House Rent Allowance (HRA)', annual: hra, excluded: true }]
      .concat(others).concat([{ head: 'Special Allowance', annual: special, excluded: exclHeads.indexOf('SPECIAL') >= 0 }]);
    // statutory wages with the 50% test
    const excludedAmt = comps.filter(c => c.excluded).reduce((a, c) => a + c.annual, 0), total = comps.reduce((a, c) => a + c.annual, 0);
    const capAmt = Math.round(total * ((cap && cap.value) || 0.5)), addBack = Math.max(0, excludedAmt - capAmt);
    const wagesA = total - excludedAmt + addBack, wagesM = wagesA / 12, grossM = G / 12;
    // PF
    const ceiling = (pfC && pfC.value) || 0, above = wagesM > ceiling;
    const pfMandatory = !above || input.pf_prior_member === true || String(input.pf_prior_member).toUpperCase() === 'YES';
    const pfApplies = pfChoice === 'YES' ? true : pfChoice === 'NO' ? pfMandatory : (pfMandatory || (input.pf_for_excluded === undefined ? true : !!input.pf_for_excluded));
    const pfBaseM = pfApplies ? (pfOn === 'ACTUAL' ? wagesM : Math.min(wagesM, ceiling)) : 0;
    const eePF = Math.round(pfBaseM * ((pfEE && pfEE.value) || 0)) * 12, erPF = Math.round(pfBaseM * ((pfER && pfER.value) || 0)) * 12;
    const erAdm = pfApplies && adminOn ? Math.round(pfBaseM * ((adm && adm.value) || 0)) * 12 + Math.round(Math.min(pfBaseM, ceiling) * ((edli && edli.value) || 0)) * 12 : 0;
    // ESI (on gross wages; coverage by monthly gross ≤ ceiling)
    const esiCov = grossM <= ((esiC && esiC.value) || 0);
    const eeESI = esiCov ? Math.ceil(grossM * esiEE.value) * 12 : 0, erESI = esiCov ? Math.ceil(grossM * esiER.value) * 12 : 0;
    // PT (11 normal months + February)
    const ptA = pt ? ptMonth_(pt, grossM, input.gender, false) * 11 + ptMonth_(pt, grossM, input.gender, true) : 0;
    // LWF
    const lwfOn = lwf && lwfSet;
    const lwfEE = lwfOn ? lwf.value.ee * lwf.value.per_year : 0, lwfER = lwfOn ? lwf.value.er * lwf.value.per_year : 0;
    // gratuity provision on statutory wages
    const grat = Math.round(wagesM * ((gd && gd.value) || 15) / 26);
    const erTotal = erPF + erAdm + erESI + lwfER + (gratIn ? grat : 0);
    const it = tax ? incomeTax_(G, tax) : { taxable: 0, tax: 0 };
    const tdsA = tdsChoice === 'NO' ? 0 : it.tax;
    const dedA = eePF + eeESI + ptA + lwfEE + tdsA;
    return { G: G, comps: comps, total: total, excludedAmt: excludedAmt, capAmt: capAmt, addBack: addBack, wagesA: wagesA, wagesM: wagesM,
      pfApplies: pfApplies, pfAbove: above, pfBaseM: pfBaseM, eePF: eePF, erPF: erPF, erAdm: erAdm, esiCov: esiCov, eeESI: eeESI, erESI: erESI,
      ptA: ptA, lwfEE: lwfEE, lwfER: lwfER, grat: grat, gratIn: gratIn, erTotal: erTotal, ctc: G + erTotal, tax: tdsA, taxEstimate: it.tax, taxable: it.taxable, pfMandatory: pfMandatory,
      dedA: dedA, net: G - dedA, special: special };
  };
  const amt = Math.round(num_(input.amount)), basis = String(input.basis || '').toUpperCase();
  if (!amt) throw new Error('Enter the agreed amount.');
  if (['CTC', 'GROSS', 'NET'].indexOf(basis) < 0) throw new Error('Choose what the amount is: CTC, gross salary or take-home.');
  let b;
  if (basis === 'GROSS') b = build(amt);
  else { // largest whole-rupee gross whose CTC (or take-home) does not exceed the agreed amount
    const f = G => basis === 'CTC' ? build(G).ctc : build(G).net;
    let lo = 0, hi = amt * 2;
    for (let i = 0; i < 64 && hi - lo > 1; i++) { const mid = Math.floor((lo + hi) / 2); if (f(mid) <= amt) lo = mid; else hi = mid; }
    b = build(lo);
    b.roundingGap = amt - (basis === 'CTC' ? b.ctc : b.net); // a few rupees left because statutory amounts round to the rupee
    if (basis === 'CTC' && b.roundingGap) { b.erTotal += b.roundingGap; b.ctc += b.roundingGap; }
  }
  // checks
  if (b.special < 0) warn.push('Special Allowance is negative – lower Basic/HRA percentages');
  if (b.addBack) warn.push('Excluded heads exceed ' + Math.round(((cap && cap.value) || 0.5) * 100) + '% of pay: ₹' + b.addBack.toLocaleString('en-IN') + ' a year is added back to wages');
  if (b.pfAbove && input.pf_prior_member !== true) warn.push('PF wages (₹' + Math.round(b.wagesM).toLocaleString('en-IN') + '/month) are above the ₹' + ((pfC && pfC.value) || 0).toLocaleString('en-IN') +
    ' ceiling: if the employee was not a PF member before, enrolment is optional ("excluded employee"). Current setting: ' + (b.pfApplies ? 'enrolled' : 'not enrolled') + ' – confirm UAN/membership history');
  if ((input.pf_prior_member === null || input.pf_prior_member === undefined || input.pf_prior_member === '') && b.pfAbove) warn.push('PF membership history (UAN) not yet confirmed');
  if (pfChoice === 'NO' && b.pfMandatory) warn.push('PF cannot be switched off: wages are within the ₹' + ((pfC && pfC.value) || 0).toLocaleString('en-IN') + ' ceiling or the employee was a PF member before – PF is mandatory and has been applied');
  if (tdsChoice === 'NO' && b.taxEstimate) warn.push('TDS switched off: estimated income tax of ₹' + b.taxEstimate.toLocaleString('en-IN') + ' a year is NOT deducted – the Company remains liable to deduct tax at source where tax is payable; use only with a documented reason (e.g. declarations reducing tax to nil)');
  assume.push('CTC = gross salary + employer PF' + (adminOn ? ' (with EPF admin/EDLI)' : '') + ' + employer ESI where applicable; employee PF, ESI, PT and TDS are deducted from gross (company practice: both PF shares come out of CTC)');
  if (!b.gratIn) assume.push('Gratuity is paid under the Code on Social Security on eligibility at separation and is not part of CTC');
  if (bonus && bonus.value && b.wagesM <= bonus.value) warn.push('Wages are within the statutory bonus eligibility limit – bonus provision may be required');
  if (mw && mw.value && b.G / 12 < mw.value) warn.push('Gross is below the minimum wage recorded for ' + st);
  if (!mw || !mw.value) warn.push('Minimum wage for ' + (st || 'the state') + ' is not loaded – check against the current notification');
  if (!input.gender && st === 'MH') warn.push('Gender not recorded – Maharashtra PT slabs differ for women');
  if (b.roundingGap) warn.push('₹' + b.roundingGap + ' of the agreed ' + basis + ' is left unallocated by whole-rupee rounding – shown as a separate line so the totals reconcile');
  const comps = b.comps.map(c => ({ head: c.head, annual: c.annual, monthly: Math.round(c.annual / 12 * 100) / 100, treated_as: c.excluded ? 'Excluded from wages' : 'Wages' }));
  const m = v => Math.round(v / 12 * 100) / 100;
  const result = {
    basis: basis, agreed_amount: amt, state: st, effective_from: on,
    earnings: comps, gross_annual: b.G, gross_monthly: m(b.G),
    statutory_wages: { annual: b.wagesA, monthly: Math.round(b.wagesM * 100) / 100, excluded_heads: b.excludedAmt, fifty_pct_cap: b.capAmt, added_back: b.addBack },
    deductions: [{ head: 'Employee PF', annual: b.eePF }, { head: 'Employee ESI', annual: b.eeESI }, { head: 'Professional Tax' + (st ? ' (' + st + ')' : ''), annual: b.ptA }]
      .concat(b.lwfEE ? [{ head: 'Labour Welfare Fund (employee)', annual: b.lwfEE }] : []).concat([{ head: 'Income tax / TDS (estimate, new regime)', annual: b.tax }]).map(x => Object.assign(x, { monthly: m(x.annual) })),
    employer: [{ head: 'Employer PF', annual: b.erPF }].concat(adminOn ? [{ head: 'EPF admin + EDLI', annual: b.erAdm }] : []).concat([{ head: 'Employer ESI', annual: b.erESI }])
      .concat(b.lwfER ? [{ head: 'Labour Welfare Fund (employer)', annual: b.lwfER }] : []).concat(b.gratIn ? [{ head: 'Gratuity provision', annual: b.grat }] : [])
      .concat(basis === 'CTC' && b.roundingGap ? [{ head: 'Rounding (unallocated, within CTC)', annual: b.roundingGap }] : []).map(x => Object.assign(x, { monthly: m(x.annual) })),
    options: { pf_applicable: b.pfApplies ? 'YES' : 'NO', tds_deduct: tdsChoice, gratuity_in_ctc: b.gratIn }, tax_estimate: b.taxEstimate, gratuity_outside_ctc: b.gratIn ? 0 : b.grat,
    pf: { applies: b.pfApplies, base_monthly: Math.round(b.pfBaseM), above_ceiling: b.pfAbove, ceiling: pfC ? pfC.value : null },
    esi: { covered: b.esiCov, ceiling: esiC ? esiC.value : null },
    reconciliation: { gross_annual: b.G, employer_cost_annual: b.erTotal, ctc_annual: b.ctc, ctc_monthly: m(b.ctc), deductions_annual: b.dedA,
      take_home_annual: b.net, take_home_monthly: m(b.net), taxable_income: b.taxable,
      check_ctc: b.G + b.erTotal === b.ctc, check_net: b.G - b.dedA === b.net, check_components: b.comps.reduce((a, c) => a + c.annual, 0) === b.G },
    rules_used: Object.keys(used).map(k => ({ code: k, jurisdiction: used[k].jur, value: used[k].value, from: used[k].from, status: used[k].status, source: used[k].source, url: used[k].url, verified: used[k].verified })),
    assumptions: assume, warnings: warn
  };
  if (basis === 'CTC' && b.ctc !== amt) result.warnings.push('CTC does not reconcile to the agreed amount');
  return result;
}

/* ---------------- API ---------------- */
function salCan_(ctx) { return isStaff_(ctx) || has_(ctx, 'FINANCE'); }
function salPreview_(ctx, input) { if (!salCan_(ctx)) throw new Error('Salary structures are visible to HR, Payroll/Finance and Admin only.'); statSeed_(ctx); return salaryCompute_(input); }

/** Save a structure version for an employee record (DRAFT; approval is separate). Earlier versions are kept. */
function salSave_(ctx, a) {
  if (!salCan_(ctx)) throw new Error('Only HR / Payroll can save salary structures.');
  const o = onbRow_(a.onb_id), res = salaryCompute_(a.input);
  return withLock_(() => {
    const prev = readAll_('Salary_Structures').filter(s => s.onb_id === o.onb_id).sort((x, y) => num_(y.version) - num_(x.version))[0];
    const row = { sal_id: uid_('SAL'), root_id: prev ? prev.root_id : '', version: prev ? num_(prev.version) + 1 : 1, onb_id: o.onb_id, employee_name: o.subject_name,
      basis: res.basis, amount: res.agreed_amount, state: res.state, effective_from: res.effective_from, inputs: JSON.stringify(a.input), result: JSON.stringify(res),
      assumptions: JSON.stringify(res.assumptions), warnings: JSON.stringify(res.warnings), status: 'DRAFT', created_by: ctx.email, created_at: now_(), approved_by: '', approved_at: '', superseded_by: '' };
    row.root_id = row.root_id || row.sal_id;
    append_('Salary_Structures', row);
    audit_(ctx, 'SALARY_SAVED', 'Salary_Structures', row.sal_id, o.req_id, 'version', prev ? prev.version : '', String(row.version), res.basis + ' ₹' + res.agreed_amount + ' → CTC ₹' + res.reconciliation.ctc_annual);
    return salView_(row);
  });
}

/** Payroll/HR approval: blocked while any rule it used is unverified or a blocking warning remains unless overridden with a reason. */
function salApprove_(ctx, salId, note) {
  requireRole_(ctx, ['HR', 'ADMIN', 'FINANCE']);
  return withLock_(() => {
    const s = findById_('Salary_Structures', salId); if (!s) throw new Error('Salary structure not found.');
    const res = J_(s.result, {}), unverified = (res.rules_used || []).filter(r => r.status !== 'VERIFIED');
    if (unverified.length && !str_(note)) throw new Error('These rules are not verified yet: ' + unverified.map(r => r.code).join(', ') + '. Verify them in Statutory rules, or give a reason to approve anyway.');
    if (!(res.reconciliation || {}).check_ctc || !(res.reconciliation || {}).check_components) throw new Error('The structure does not reconcile – recalculate it.');
    readAll_('Salary_Structures').filter(x => x.onb_id === s.onb_id && x.status === 'APPROVED').forEach(x => writeRow_('Salary_Structures', x, { status: 'SUPERSEDED', superseded_by: s.sal_id }));
    const r = writeRow_('Salary_Structures', findById_('Salary_Structures', salId), { status: 'APPROVED', approved_by: ctx.user.name + ' <' + ctx.email + '>', approved_at: now_() });
    const o = onbRow_(s.onb_id), moved = (s.basis && o.comp_basis !== s.basis) || (num_(s.amount) > 0 && num_(o.comp_amount) !== num_(s.amount));
    // the approved structure is the agreed salary: the record follows it (a draft saved from the calculator and approved later used to leave the old figure on the record)
    writeRow_('Onboarding', o, Object.assign({ comp_status: 'APPROVED', updated_at: now_() }, moved ? { comp_basis: s.basis, comp_amount: num_(s.amount) } : {}));
    if (moved) audit_(ctx, 'COMP_CHANGED', 'Onboarding', o.onb_id, o.req_id, 'comp', o.comp_basis + ' ₹' + num_(o.comp_amount) + ' a year', s.basis + ' ₹' + num_(s.amount) + ' a year', 'From approved salary structure v' + s.version);
    audit_(ctx, 'SALARY_APPROVED', 'Salary_Structures', salId, o.req_id, 'status', 'DRAFT', 'APPROVED', str_(note, 300));
    return salView_(r);
  });
}
function salView_(s) { return { sal_id: s.sal_id, version: num_(s.version), onb_id: s.onb_id, basis: s.basis, amount: num_(s.amount), state: s.state, effective_from: s.effective_from,
  status: s.status, created_by: s.created_by, created_at: s.created_at, approved_by: s.approved_by, approved_at: s.approved_at, result: J_(s.result, {}), inputs: J_(s.inputs, {}) }; }
function salList_(ctx, onbId) { if (!salCan_(ctx)) throw new Error('Not allowed.'); return readAll_('Salary_Structures').filter(s => s.onb_id === onbId).sort((a, b) => num_(b.version) - num_(a.version)).map(salView_); }
/** The newest structure version (draft or approved) – a salary changed after approval waits here until it is approved. */
function salLatest_(onbId) { return readAll_('Salary_Structures').filter(x => x.onb_id === onbId).sort((a, b) => num_(b.version) - num_(a.version))[0] || null; }
function salCurrent_(onbId) { const s = readAll_('Salary_Structures').filter(x => x.onb_id === onbId).sort((a, b) => num_(b.version) - num_(a.version)); return s.find(x => x.status === 'APPROVED') || s[0] || null; }

/* ---- Statutory rules admin ---- */
function statList_(ctx) { if (!salCan_(ctx)) throw new Error('Not allowed.'); statSeed_(ctx); return readAll_('Statutory_Rules').map(r => Object.assign({}, r, { value: J_(r.value, r.value) })); }
/** Add a new effective-dated version of a rule (the previous one is end-dated the day before), or mark a rule verified. */
function statSave_(ctx, a) {
  requireRole_(ctx, ['HR', 'ADMIN', 'FINANCE']);
  const code = str_(a.code, 60).toUpperCase(), jur = str_(a.jurisdiction || 'IN', 10).toUpperCase(), from = str_(a.effective_from, 10);
  if (!code || !/^\d{4}-\d{2}-\d{2}$/.test(from)) throw new Error('Code and effective date (YYYY-MM-DD) are required.');
  if (!str_(a.source_title) || !str_(a.source_url)) throw new Error('Give the official source and its link.');
  return withLock_(() => {
    const prior = readAll_('Statutory_Rules').filter(r => r.code === code && r.jurisdiction === jur && !r.effective_to && String(r.effective_from) < from);
    prior.forEach(p => { const d = new Date(from); d.setDate(d.getDate() - 1); writeRow_('Statutory_Rules', p, { effective_to: Utilities.formatDate(d, 'Asia/Kolkata', 'yyyy-MM-dd') }); });
    const row = { rule_id: uid_('SR'), code: code, jurisdiction: jur, label: str_(a.label, 200), value: typeof a.value === 'string' ? a.value : JSON.stringify(a.value),
      effective_from: from, effective_to: str_(a.effective_to, 10), applies_to: str_(a.applies_to, 200), method: str_(a.method, 500), source_title: str_(a.source_title, 300),
      source_url: str_(a.source_url, 500), verified_on: today_(), verified_by: ctx.user.name + ' <' + ctx.email + '>', status: 'VERIFIED', notes: str_(a.notes, 500), history: '[]' };
    append_('Statutory_Rules', row);
    audit_(ctx, 'STAT_RULE_SAVED', 'Statutory_Rules', row.rule_id, '', code + ':' + jur, '', JSON.stringify(row.value).slice(0, 200), 'from ' + from + ' – ' + row.source_title);
    return statList_(ctx);
  });
}
function statVerify_(ctx, ruleId, note) {
  requireRole_(ctx, ['HR', 'ADMIN', 'FINANCE']);
  return withLock_(() => { const r = findById_('Statutory_Rules', ruleId); if (!r) throw new Error('Rule not found.');
    const h = J_(r.history, []); h.push({ at: now_(), by: ctx.email, action: 'VERIFIED', note: str_(note, 300) });
    writeRow_('Statutory_Rules', r, { status: 'VERIFIED', verified_on: today_(), verified_by: ctx.user.name + ' <' + ctx.email + '>', history: JSON.stringify(h) });
    audit_(ctx, 'STAT_RULE_VERIFIED', 'Statutory_Rules', ruleId, '', r.code, r.status, 'VERIFIED', str_(note, 300)); return statList_(ctx); });
}

/** The employee's salary structure as a PDF – the approved structure, i.e. the figures the joining pack in CRUX Policy prints (v7.10). */
function salPdf_(o, sal) {
  const r = J_(sal.result, {}), rc = r.reconciliation || {}, lh = letterhead_(), f = n => money_(n);
  const rows = (list, total) => (list || []).map(x => '<tr><td>' + esc_(x.head) + '</td><td class="n">' + f(x.monthly) + '</td><td class="n">' + f(x.annual) + '</td></tr>').join('') +
    (total ? '<tr class="t"><td>' + esc_(total[0]) + '</td><td class="n">' + f(total[1]) + '</td><td class="n">' + f(total[2]) + '</td></tr>' : '');
  const table = (title, list, total) => '<h3>' + esc_(title) + '</h3><table><tr><th>Component</th><th class="n">Monthly</th><th class="n">Annual</th></tr>' + rows(list, total) + '</table>';
  const place = (typeof kitPlaceFull_ === 'function' ? kitPlaceFull_(o) : '') || (typeof govPlace_ === 'function' ? govPlace_(o) : '') || o.location || '';
  const html = '<html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;font-size:11pt;color:#1d2433;margin:28px}h1{font-size:16pt;color:#0b2a5b;margin:2px 0 10px}' +
    'h3{font-size:11.5pt;margin:16px 0 6px;color:#0b2a5b}table{border-collapse:collapse;width:100%}td,th{border:1px solid #dfe6f1;padding:6px 8px;text-align:left}th{background:#f1f5fb}.n{text-align:right}' +
    'tr.t td{font-weight:bold;background:#f7f9fc}.muted{color:#5b6b85;font-size:9.5pt}.sig{margin-top:28px}.sig td{border:0;padding:0 24px 0 0;width:50%;vertical-align:bottom}.ln{border-top:1px solid #1d2433;width:75%;margin:44px 0 4px}</style></head><body>' +
    '<div class="muted">' + esc_(fullLegal_(lh)) + '</div><h1>Compensation Annexure – salary structure</h1>' +
    '<table><tr><td>Employee</td><td>' + esc_(o.subject_name) + '</td></tr><tr><td>Designation</td><td>' + esc_(o.designation) + '</td></tr><tr><td>Place of work</td><td>' + esc_(place) + '</td></tr>' +
    '<tr><td>Effective from</td><td>' + esc_(longDate_(sal.effective_from || o.joining_date)) + '</td></tr></table>' +
    table('Earnings', r.earnings, ['Gross salary', r.gross_monthly, r.gross_annual]) + table('Deductions from your salary', r.deductions) +
    table('Paid by the Company in addition (part of CTC)', r.employer, ['Cost to company (CTC)', rc.ctc_monthly, rc.ctc_annual]) +
    '<h3>Estimated take-home</h3><table><tr><td>Gross salary less deductions</td><td class="n">' + f(rc.take_home_monthly) + ' a month</td><td class="n">' + f(rc.take_home_annual) + ' a year</td></tr></table>' +
    '<p class="muted">Income tax (TDS) is an estimate under the new tax regime and changes with your declarations. Statutory contributions follow the rules in force on the effective date. ' +
    'These are the same figures as in your appointment letter in CRUX Policy (salary structure v' + num_(sal.version) + ').</p>' +
    '<table class="sig"><tr><td><div class="ln"></div><b>For ' + esc_(shortLegal_(lh)) + '</b><br>Authorised signatory</td><td><div class="ln"></div><b>Accepted by the employee</b><br>' + esc_(o.subject_name) + '<br>Date:</td></tr></table></body></html>';
  return Utilities.newBlob(html, 'text/html', 'salary.html').getAs('application/pdf').setName('Compensation Annexure – ' + String(o.subject_name).replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.pdf');
}
