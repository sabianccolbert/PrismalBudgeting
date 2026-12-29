// Taxes: the Taxes page (menu/taxes.html, in the Menu with Bob's picture). Bob asks about a person's tax year one card at
// a time (QUESTIONS), then gives a step-by-step plan for filing their own taxes (buildPlan), with an estimate of the
// refund or what's owed that always says it's an estimate (estimateTaxes). The research and decisions behind it are in
// the PPP's taxes-plan file. Answers are kept only in this browser, for the account signed in (ANSWERS), never sent to
// the server; a W-2 PDF is read here too (readW2Pdf). In a budget with Business Mode on, the Business page's figures and
// each expense title's Schedule C line (Process Budget.js SCHEDULE_C_LINES) come in. Bob and Prismal Planning are not
// tax or legal experts: the page says so (DISCLAIMER) wherever it gives anything.

const Taxes = (() => {
  const el = (tag, className = "", text = "") => BudgetUI.element(tag, className, text);
  const DISCLAIMER = "Bob and Prismal Planning are not tax or legal experts, and may make mistakes. This is general information to help you get organized, not tax, accounting, or legal advice. Check everything against the IRS's and your state's instructions, or with a tax professional, before you file.";
  const ESTIMATE_WORDS = "This is only an estimate, worked out from your answers and the year's tax tables. It leaves things out (listed below), and your real return decides what you owe or get back. Never use it in place of your return.";

  // =====================================================================
  // #region THE YEAR'S FIGURES
  // =====================================================================
  // Each tax year's figures, from its sources (the PPP's taxes-plan file, section 2, says where each came from: Rev.
  // Proc. 2025-32, printed in Internal Revenue Bulletin 2025-45, for most of 2026's). A year that isn't here gets no plan:
  // Bob says he doesn't have its figures yet. Brackets: [taxable income at least, percent over it]. single, mfj, mfs,
  // hoh: the filing statuses (a qualifying surviving spouse uses mfj's). Each time the page is used, the API reads the
  // figures it can again from the government's own pages (its taxes.js, whose EXPECTED has these same figures by path)
  // and the page uses what it found (LIVE, applyLive).
  const YEARS = {
    2026: {
      filedBy: "April 15, 2027",
      brackets: {
        single: [[0, 10], [12400, 12], [50400, 22], [105700, 24], [201775, 32], [256225, 35], [640600, 37]],
        mfj: [[0, 10], [24800, 12], [100800, 22], [211400, 24], [403550, 32], [512450, 35], [768700, 37]],
        mfs: [[0, 10], [12400, 12], [50400, 22], [105700, 24], [201775, 32], [256225, 35], [384350, 37]],
        hoh: [[0, 10], [17700, 12], [67450, 22], [105700, 24], [201750, 32], [256200, 35], [640600, 37]]
      },
      // Qualified dividends and long-term gains: 0% up to the first amount, 15% up to the second, 20% past it
      capitalGains: { single: [49450, 545500], mfj: [98900, 613700], mfs: [49450, 306850], hoh: [66200, 579600] },
      standard: { single: 16100, mfj: 32200, mfs: 16100, hoh: 24150 },
      agedOrBlind: { married: 1650, unmarried: 2050 },
      dependentStandard: { least: 1350, earnedPlus: 450 },
      salt: { cap: 40400, from: 505000, fromMfs: 252500, cut: 0.3, floor: 10000 },
      charityNoItemize: { single: 1000, mfj: 2000 },
      senior: { amount: 6000, from: 75000, fromMfj: 150000, cut: 0.06 },
      tips: { most: 25000, from: 150000, fromMfj: 300000, cutPer1000: 100 },
      overtime: { most: 12500, mostMfj: 25000, from: 150000, fromMfj: 300000, cutPer1000: 100 },
      carLoan: { most: 10000, from: 100000, fromMfj: 200000, cutPer1000: 200 },
      childCredit: { perChild: 2200, refundable: 1700, other: 500, from: 200000, fromMfj: 400000, cutPer1000: 50, earnedFrom: 2500, earnedPercent: 15 },
      // Earned income credit, by qualifying children (0, 1, 2, 3 or more): [earned income amount, most, phase-out
      // from (others), ends (others), phase-out from (joint), ends (joint)]
      eitc: [[8680, 664, 10860, 19540, 18140, 26820], [13020, 4427, 23890, 51593, 31160, 58863], [18290, 7316, 23890, 58629, 31160, 65899], [18290, 8231, 23890, 62974, 31160, 70244]],
      eitcInvestment: 12200,
      careCredit: { oneCost: 3000, moreCost: 6000, top: 50, firstFrom: 15000, firstStep: 2000, middle: 35, secondFrom: 75000, secondFromMfj: 150000, secondStep: 2000, secondStepMfj: 4000, bottom: 20 },
      qbi: { percent: 20, threshold: 201750, thresholdMfj: 403500, thresholdMfs: 201775, least: 400, leastQbi: 1000 },
      socialSecurity: { wageBase: 184500, rate: 12.4, medicare: 2.9, seShare: 92.35, extraMedicare: 0.9, extraFrom: 200000, extraFromMfj: 250000, extraFromMfs: 125000 },
      // (futaCut: what's added to the federal unemployment tax, in percent, in a state that hasn't repaid its federal loan,
      // a credit reduction state: 2026 Schedule H's instructions, Worksheet 2)
      household: { ficaFrom: 3000, futaQuarter: 1000, futaWage: 7000, futaRate: 0.6, ficaRate: 15.3, futaCut: { CA: 1.5 } },
      // The standard mileage rates, in dollars a mile: business, medical (and a military move), and charity; and the ones
      // the IRS raised partway through the year, from that day on
      mileage: 0.725,
      mileageMedical: 0.205,
      mileageCharity: 0.14,
      mileageLater: { from: "July 1", business: 0.76, medical: 0.235 },
      homeOffice: { perFoot: 5, mostFeet: 300 },
      // Student loan interest: up to most, phased out from one income to the other (not on a separate return)
      studentLoan: { most: 2500, from: 85000, to: 100000, fromMfj: 175000, toMfj: 205000 },
      capitalLoss: 3000,
      // Social Security benefits: what's taxed past these (single and others, mfj; mfs living together: 0)
      benefits: { first: [25000, 32000], second: [34000, 44000] },
      contractor1099: 2000,
      freeFileAgi: 95000,
      vitaAgi: 70244,
      // Teachers' classroom costs (each), a qualifying relative's most income, a child's investment income past which
      // Form 8615 taxes it at the parents' rate
      educator: 350,
      relativeIncome: 5300,
      kiddie: 2700,
      // Traditional IRA and HSA contributions' most (the IRA's catch-up from 50, the HSA's from 55)
      ira: { most: 7500, catchUp: 1100 },
      hsa: { self: 4400, family: 8750, catchUp: 1000 },
      // The most out of someone's own pay into a 401(k) (or a 403(b), most 457s, or the Thrift Savings Plan), what's added
      // from 50, and what's added instead from 60 to 63
      k401: { most: 24500, catchUp: 8000, catchUp60: 11250 },
      // The incomes a Roth IRA's most shrinks over, to nothing (single and head of household; mfj; mfs living together)
      roth: { single: [153000, 168000], mfj: [242000, 252000], mfs: [0, 10000] },
      // Itemizers' gifts to charity count past this share of income (percent), and itemized deductions save at most
      // topRate percent in the 37% bracket (the 2/37 limit); gambling losses count up to this percent of them
      charityFloor: 0.5,
      topRate: 35,
      gamblingLosses: 90,
      // Mortgage insurance is itemized like the interest, less a tenth for each step of income past these, or part of one
      mortgageInsurance: { from: 100000, step: 1000, fromMfs: 50000, stepMfs: 500, cutPerStep: 10 },
      // The net investment income tax
      niit: { rate: 3.8, from: 200000, fromMfj: 250000, fromMfs: 125000 },
      // A main home's gain left out
      homeSale: { most: 250000, mostMfj: 500000 },
      // Education credits: the American opportunity credit (100% of the first, 25% of the second, refundable share) and
      // the lifetime learning credit (percent of up to cost), both phased out over the same incomes
      education: { aotcFirst: 2000, aotcSecond: 2000, aotcRefundable: 40, llcPercent: 20, llcCost: 10000, from: 80000, to: 90000, fromMfj: 160000, toMfj: 180000 },
      // Added taxes on money taken out early: a retirement plan's or a 529's (percent), an HSA's not for medical costs
      earlyPayout: 10,
      hsaPayout: 20,
      // Which forms the plan's line numbers are from
      formLines: "The line numbers below are the 2026 forms'. Schedule A and the new Schedule 3-A were still the IRS's drafts in December 2026, so check theirs against the final ones.",
      // The deadlines a plan can name
      dates: {
        estimate4: "January 15, 2027",
        w2And1099: "February 1, 2027 (January 31 is a Sunday)",
        business: "March 15, 2027",
        extended: "October 15, 2027",
        // Next year's estimated payments (Form 1040-ES)
        nextEstimates: ["April 15, 2027", "June 15, 2027", "September 15, 2027", "January 18, 2028"]
      },
      // States whose deadline for the year's return isn't the federal one
      stateDeadlines: { HI: "April 20, 2027", DE: "April 30, 2027", IA: "April 30, 2027", VA: "May 3, 2027", LA: "May 17, 2027" }
    }
  };
  // The year ahead's figures, as far as they're out, for Ask Bob's answers (figuresFor): money put into a 401(k), an IRA,
  // or an HSA, and a mile driven, count for the year they happen in, so from January on people ask about that year's
  // while the plan is still for the last one. No plan is made from these. Once the year's other figures are out, its entry
  // goes into YEARS (here and in the API's taxes.js, which has the same years ahead).
  const AHEAD = {
    2027: {
      // Rev. Proc. 2026-35 and Notice 2026-66 (Internal Revenue Bulletin 2026-48), and Rev. Proc. 2026-24 (2026-25)
      brackets: {
        single: [[0, 10], [12800, 12], [52025, 22], [109125, 24], [208325, 32], [264550, 35], [661375, 37]],
        mfj: [[0, 10], [25600, 12], [104050, 22], [218250, 24], [416650, 32], [529100, 35], [793650, 37]],
        mfs: [[0, 10], [12800, 12], [52025, 22], [109125, 24], [208325, 32], [264550, 35], [396825, 37]],
        hoh: [[0, 10], [18250, 12], [69650, 22], [109100, 24], [208300, 32], [264550, 35], [661350, 37]]
      },
      standard: { single: 16600, mfj: 33200, mfs: 16600, hoh: 24925 },
      agedOrBlind: { married: 1700, unmarried: 2100 },
      dependentStandard: { least: 1400, earnedPlus: 500 },
      ira: { most: 7500, catchUp: 1100 },
      hsa: { self: 4500, family: 9000, catchUp: 1000 },
      k401: { most: 25500, catchUp: 8500, catchUp60: 11750 },
      roth: { single: [158000, 173000], mfj: [250000, 260000], mfs: [0, 10000] }
    }
  };
  // The tax year a plan is for: the last one that's ended, or this one in December (the year's taxes are planned then)
  const PLAN_YEAR = today.getMonth() === 11 ? today.getFullYear() : today.getFullYear() - 1;
  // Places in these states have local income or wage taxes of their own (Tax Foundation)
  const LOCAL_TAX_STATES = ["AL", "CO", "DE", "IN", "IA", "KY", "MD", "MI", "MO", "NJ", "NY", "OH", "OR", "PA", "WV"];
  // Of those, where the local tax is paid on the state return
  const LOCAL_ON_STATE_RETURN = ["IN", "MD", "IA"];
  // The official pages the plan links to (the API's taxes.js OFFICIAL_LINKS checks each once a month)
  const LINKS = {
    freeFile: ["IRS Free File", "https://www.irs.gov/freefile"],
    itin: ["Get an ITIN (Form W-7)", "https://www.irs.gov/individuals/individual-taxpayer-identification-number"],
    f4852: ["Form 4852 (a W-2 that never came)", "https://www.irs.gov/forms-pubs/about-form-4852"],
    scheduleE: ["Schedule E (rent, royalties, K-1s)", "https://www.irs.gov/forms-pubs/about-schedule-e-form-1040"],
    scheduleF: ["Schedule F (farming)", "https://www.irs.gov/forms-pubs/about-schedule-f-form-1040"],
    f8949: ["Form 8949 and Schedule D (things sold)", "https://www.irs.gov/forms-pubs/about-form-8949"],
    fbar: ["Foreign accounts (FBAR)", "https://www.irs.gov/businesses/small-businesses-self-employed/report-of-foreign-bank-and-financial-accounts-fbar"],
    f2555: ["Form 2555 (income earned abroad)", "https://www.irs.gov/forms-pubs/about-form-2555"],
    military: ["Military tax help (Pub 3)", "https://www.irs.gov/publications/p3"],
    f982: ["Canceled debt (Form 982)", "https://www.irs.gov/forms-pubs/about-form-982"],
    homeSale: ["Selling your home (Pub 523)", "https://www.irs.gov/publications/p523"],
    f8889: ["HSAs (Form 8889)", "https://www.irs.gov/forms-pubs/about-form-8889"],
    f8863: ["Education credits (Form 8863)", "https://www.irs.gov/forms-pubs/about-form-8863"],
    f8962: ["Marketplace health plans (Form 8962)", "https://www.irs.gov/forms-pubs/about-form-8962"],
    f4547: ["Trump Accounts (Form 4547)", "https://www.irs.gov/trumpaccounts"],
    f5329: ["Retirement plan penalties (Form 5329)", "https://www.irs.gov/forms-pubs/about-form-5329"],
    f8615: ["A child's investment income (Form 8615)", "https://www.irs.gov/forms-pubs/about-form-8615"],
    f4684: ["Disaster and theft losses (Form 4684)", "https://www.irs.gov/forms-pubs/about-form-4684"],
    fillable: ["Free File Fillable Forms", "https://www.irs.gov/e-file-providers/free-file-fillable-forms"],
    vita: ["Free help near you (VITA and TCE)", "https://irs.treasury.gov/freetaxprep/"],
    account: ["Your IRS online account", "https://www.irs.gov/payments/your-online-account"],
    ipPin: ["Get an Identity Protection PIN", "https://www.irs.gov/ippin"],
    forms: ["IRS forms and instructions", "https://www.irs.gov/forms-instructions"],
    pub501: ["Filing status and dependents (Pub 501)", "https://www.irs.gov/publications/p501"],
    pub519: ["U.S. tax for nonresidents (Pub 519)", "https://www.irs.gov/publications/p519"],
    pub525: ["Taxable and nontaxable income (Pub 525)", "https://www.irs.gov/publications/p525"],
    gig: ["The IRS's gig economy tax center", "https://www.irs.gov/businesses/gig-economy-tax-center"],
    scheduleC: ["Schedule C", "https://www.irs.gov/forms-pubs/about-schedule-c-form-1040"],
    scheduleSE: ["Schedule SE", "https://www.irs.gov/forms-pubs/about-schedule-se-form-1040"],
    smllc: ["Single-member LLCs", "https://www.irs.gov/businesses/small-businesses-self-employed/single-member-limited-liability-companies"],
    f1065: ["Form 1065", "https://www.irs.gov/forms-pubs/about-form-1065"],
    f1120s: ["Form 1120-S", "https://www.irs.gov/forms-pubs/about-form-1120-s"],
    nec: ["Form 1099-NEC", "https://www.irs.gov/forms-pubs/about-form-1099-nec"],
    ein: ["Get an EIN", "https://www.irs.gov/businesses/small-businesses-self-employed/get-an-employer-identification-number"],
    pub926: ["Household employer's tax guide (Pub 926)", "https://www.irs.gov/publications/p926"],
    f2441: ["Form 2441 (child and dependent care)", "https://www.irs.gov/forms-pubs/about-form-2441"],
    newDeductions: ["The new deductions (tips, overtime, car loans, 65 and older)", "https://www.irs.gov/newsroom/one-big-beautiful-bill-provisions"],
    estimated: ["Form 1040-ES (estimated tax)", "https://www.irs.gov/forms-pubs/about-form-1040-es"],
    extension: ["Form 4868 (more time to file)", "https://www.irs.gov/forms-pubs/about-form-4868"],
    pay: ["Pay the IRS (Direct Pay)", "https://www.irs.gov/payments/direct-pay"],
    plans: ["Payment plans", "https://www.irs.gov/payments/payment-plans-installment-agreements"],
    refund: ["Where's My Refund?", "https://www.irs.gov/wheres-my-refund"],
    states: ["Your state's tax agency", "https://www.irs.gov/businesses/small-businesses-self-employed/state-government-websites"],
    reciprocity: ["States that agree on who taxes cross-state workers", "https://taxfoundation.org/research/all/state/state-reciprocity-agreements/"],
    localTaxes: ["Local income taxes", "https://taxfoundation.org/local-income-taxes-city-and-county-level-income-and-wage-taxes-continue-wane/"]
  };

  // The live check (the API's GET /api/taxes/check): { state: "checking" | "done" | "failed", year, figures (each path
  // the government's pages gave, its value), problems: [{ kind, path, words }], sources: [{ name, url, state }],
  // checkedAt }. Asked for once each time the page opens (and for another year when the answers change to it).
  let LIVE = { state: "checking", year: null, figures: {}, problems: [], sources: [], checkedAt: null };
  // Each year's last finished check, by year (figuresFor's)
  const CHECKED = {};
  // How long the plan waits for the check before it goes on with Bob's own figures (what comes later is still used), and
  // how old a check can be before opening the plan makes a new one
  const CHECK_WAIT = 12000;
  const CHECK_LASTS = 3600 * 1000;

  // What the law ties together among a year's figures, whatever the amounts: { paths, holds(F) }. Bob's own fit every one
  // (the tests see to it), so a page read wrong, or an answer that came damaged, breaks one and isn't used (mergeLive).
  const rising = (amounts) => amounts.every((amount, i) => i === 0 || amount > amounts[i - 1]);
  const starts = (F, status) => F.brackets[status].slice(1).map(([from]) => from);
  const near = (one, other, room) => Math.abs(one - other) <= room;
  // (The earned income credit's rates, up and down, by children: Internal Revenue Code section 32(b))
  const EITC_RATES = [[7.65, 7.65], [34, 15.98], [40, 21.06], [45, 21.06]];
  const TIES = [
    ...["single", "mfj", "mfs", "hoh"].map(status => ({ paths: [`brackets.${status}`], holds: (F) => !F.brackets || rising(starts(F, status)) })),
    // (A separate return's brackets are half the joint one's, and one person's are the same as them up to the 37%)
    { paths: ["brackets.mfs", "brackets.mfj"], holds: (F) => !F.brackets || starts(F, "mfs").every((from, i) => from * 2 === starts(F, "mfj")[i]) },
    { paths: ["brackets.mfs", "brackets.single"], holds: (F) => !F.brackets || starts(F, "mfs").every((from, i) => i === 5 || from === starts(F, "single")[i]) },
    { paths: ["standard.single", "standard.mfj", "standard.mfs"], holds: (F) => !F.standard || (F.standard.mfj === 2 * F.standard.single && F.standard.mfs === F.standard.single) },
    { paths: ["standard.hoh", "standard.single", "standard.mfj"], holds: (F) => !F.standard || rising([F.standard.single, F.standard.hoh, F.standard.mfj]) },
    { paths: ["agedOrBlind.married", "agedOrBlind.unmarried"], holds: (F) => !F.agedOrBlind || F.agedOrBlind.unmarried > F.agedOrBlind.married },
    ...["single", "mfj", "mfs", "hoh"].map(status => ({ paths: [`capitalGains.${status}`], holds: (F) => !F.capitalGains || rising(F.capitalGains[status]) })),
    { paths: ["capitalGains.mfs", "capitalGains.mfj"], holds: (F) => !F.capitalGains || F.capitalGains.mfs.every((top, i) => top * 2 === F.capitalGains.mfj[i]) },
    { paths: ["childCredit.perChild", "childCredit.refundable"], holds: (F) => !F.childCredit || F.childCredit.refundable <= F.childCredit.perChild },
    // (The credit's most is its rate of the earned income amount, and it ends where its other rate has taken it to $0)
    ...EITC_RATES.map(([up, down], children) => ({ paths: [`eitc.${children}`], holds: (F) => {
      if (!F.eitc) return true;
      const [earned, most, from, end, fromJoint, endJoint] = F.eitc[children];
      return near(most, earned * up / 100, 1) && near(end, from + most * 100 / down, 2) && near(endJoint, fromJoint + most * 100 / down, 2) && fromJoint > from;
    } })),
    { paths: ["qbi.threshold", "qbi.thresholdMfj"], holds: (F) => !F.qbi || F.qbi.thresholdMfj === 2 * F.qbi.threshold },
    { paths: ["studentLoan.from", "studentLoan.to"], holds: (F) => !F.studentLoan || F.studentLoan.to - F.studentLoan.from === 15000 },
    { paths: ["studentLoan.fromMfj", "studentLoan.toMfj"], holds: (F) => !F.studentLoan || F.studentLoan.toMfj - F.studentLoan.fromMfj === 30000 },
    { paths: ["roth.single"], holds: (F) => !F.roth || F.roth.single[1] - F.roth.single[0] === 15000 },
    { paths: ["roth.mfj"], holds: (F) => !F.roth || F.roth.mfj[1] - F.roth.mfj[0] === 10000 },
    { paths: ["hsa.self", "hsa.family"], holds: (F) => !F.hsa || F.hsa.family > F.hsa.self }
  ];

  // A path's place in a year's figures: { value() , put(value) }. A path: "standard.single", "brackets.mfj" (the six
  // amounts 12% through 37% start at), "capitalGains.hoh" ([0% up to, 15% up to]), "eitc.2" (its six amounts), or
  // undefined for one the year doesn't have.
  function placeOf(F, path) {
    const [head, tail] = path.split(".");
    if (!Object.hasOwn(F, head)) return undefined;
    if (tail === undefined) return { value: () => F[head], put: (value) => { F[head] = value; } };
    if (!F[head] || typeof F[head] !== "object" || !Object.hasOwn(F[head], tail)) return undefined;
    if (head === "brackets") return { value: () => starts(F, tail), put: (value) => value.forEach((from, i) => { F.brackets[tail][i + 1][0] = from; }) };
    return { value: () => F[head][tail], put: (value) => { F[head][tail] = Array.isArray(value) ? value.slice() : value; } };
  }

  // A year's figures with the live check's in place of Bob's own, for the paths it found: { figures, refused }. Each has to
  // be the same shape as Bob's (a number, or the same number of numbers, every one above 0), and to fit with the others
  // (TIES), so nothing odd from a page can reach the estimate. refused: the paths that didn't fit, left as Bob has them.
  function mergeLive(year, live = LIVE) {
    const own = YEARS[year] || AHEAD[year];
    if (!own || live?.year !== year || !live.figures) return { figures: own, refused: [] };
    const merged = JSON.parse(JSON.stringify(own));
    const fits = (value, like) => (Array.isArray(like)
      ? Array.isArray(value) && value.length === like.length && like.every(item => typeof item === "number") && value.every(item => typeof item === "number" && Number.isFinite(item) && item > 0)
      : typeof like === "number" && typeof value === "number" && Number.isFinite(value) && value > 0);
    for (const [path, value] of Object.entries(live.figures)) {
      const place = placeOf(merged, path);
      if (place && fits(value, place.value())) place.put(value);
    }
    // (Each put back can break another tie, so they're looked over again until all hold: Bob's own always do)
    const refused = new Set();
    const differs = (path) => JSON.stringify(placeOf(merged, path)?.value()) !== JSON.stringify(placeOf(own, path)?.value());
    for (let broken; (broken = TIES.find(tie => !tie.holds(merged) && tie.paths.some(differs)));) {
      for (const path of broken.paths.filter(differs)) {
        placeOf(merged, path).put(placeOf(own, path).value());
        refused.add(path);
      }
    }
    return { figures: merged, refused: [...refused] };
  }
  const applyLive = (year, live = LIVE) => mergeLive(year, live).figures;

  // A year's figures with what its last check found, or null for a year without any: for Ask Bob's answers. Neither this
  // nor deadlinesFor reads or changes the saved answers, so another page can use them (with checkLive first, for figures
  // read from the government's pages now).
  const figuresFor = (year) => applyLive(Number(year), CHECKED[year]) || null;

  // A year's deadlines, in the plan's order, or null for a year without them: [{ id, date ("April 15, 2027"), day (a
  // Date), title }]. state: a state's code, for its return's too (none for a state that doesn't tax wages: Calendars.js
  // STATE_TABLES says which). ids: forms, lastEstimate, business, federal, state, extended, estimate (each of next
  // year's four).
  function deadlinesFor(year, state = "") {
    const F = figuresFor(year);
    if (!F?.dates) return null;
    const D = F.dates;
    const taxed = typeof Calendars !== "undefined" && Object.hasOwn(Calendars.STATE_TABLES, state) && !Calendars.STATE_TABLES[state].none;
    return [
      ["forms", D.w2And1099, "Tax forms due to workers (W-2s, 1099-NECs)"],
      ["lastEstimate", D.estimate4, "Last estimated tax payment for the year"],
      ["business", D.business, "Business tax return due (Form 1065 or 1120-S)"],
      ["federal", F.filedBy, "Federal tax return due (Form 1040)"],
      ...(taxed ? [["state", F.stateDeadlines[state] || F.filedBy, "State tax return due"]] : []),
      ["extended", D.extended, "Extended tax return due (if you filed Form 4868)"],
      ...D.nextEstimates.map(date => ["estimate", date, "Estimated tax payment due"])
    ].map(([id, date, title]) => ({ id, date, day: dayOf(date), title }));
  }

  // Ask the API to check the year's figures against the government's pages now, and draw again with what it found.
  // Resolves the check, in CHECK_WAIT at the most: past it, as one that failed (an answer that still comes is used then).
  async function checkLive(year) {
    LIVE = { state: "checking", year, figures: {}, problems: [], sources: [], checkedAt: null, at: Date.now() };
    const usable = (result) => !!(result && result.ok && result.data && result.data.figures && typeof result.data.figures === "object");
    const settle = (result) => {
      const read = usable(result);
      const listed = (list) => (Array.isArray(list) ? list.filter(item => item && typeof item === "object") : []);
      const checked = read
        ? { state: "done", year, figures: result.data.figures, problems: listed(result.data.problems), sources: listed(result.data.sources), checkedAt: result.data.checkedAt || Date.now(), at: Date.now() }
        : { state: "failed", year, figures: {}, problems: [], sources: [], checkedAt: null, at: Date.now() };
      // (One that failed never takes the place of figures already read)
      if (read || !CHECKED[year]) CHECKED[year] = checked;
      if (LIVE.year !== year) return checked; // (Another year was asked for meanwhile)
      const waited = LIVE.state === "checking";
      const before = JSON.stringify(applyLive(year));
      LIVE = checked;
      // (The start card's note changes in place, so the keyboard's place stays, and so does the plan's, unless it was
      // waiting for this or what was found changes a figure; a question being answered is left as it is)
      if (showing === "plan" && (waited || JSON.stringify(applyLive(year)) !== before)) draw();
      else if (showing !== "card") view?.querySelector(".taxesLive")?.replaceWith(liveNote());
      return checked;
    };
    const asked = typeof budgetApi === "function" ? budgetApi(`/api/taxes/check?year=${year}`).catch(() => null) : Promise.resolve(null);
    let timer;
    const late = new Promise(done => { timer = setTimeout(() => done("late"), CHECK_WAIT); });
    const first = await Promise.race([asked, late]);
    clearTimeout(timer);
    if (first !== "late") return settle(first);
    asked.then(result => { if (usable(result)) settle(result); });
    return settle(null);
  }

  // A figure in words, by its path: cents a mile, an amount, or a list of them
  const figureWords = (path, value) => (Array.isArray(value) ? value.map(one => figureWords(path, one)).join(", ") : path.startsWith("mileage") ? `${centsOf(value)} cents` : dollars(value));
  // A changed figure as { own, theirs } in words: of a list, only the amounts that differ
  function changeWords({ path, kept, live }) {
    if (!Array.isArray(kept) || !Array.isArray(live)) return { own: figureWords(path, kept), theirs: figureWords(path, live) };
    const differ = kept.map((_, i) => i).filter(i => kept[i] !== live[i]);
    return { own: figureWords(path, differ.map(i => kept[i])), theirs: figureWords(path, differ.map(i => live[i])) };
  }

  // What the live check found, in words, for the start and the plan. Two have to agree on a figure: Bob's own table and the
  // IRS's page, or, when those differ, a second of the IRS's pages (the API's taxes.js); and it has to fit with the others
  // (TIES). A figure that didn't get there stays Bob's own, and is named here with what the page says.
  function liveWords() {
    if (LIVE.year !== A.year || LIVE.state === "checking") return "Bob is checking this year's figures against the IRS's own pages...";
    if (LIVE.state === "failed") return "Bob couldn't reach the IRS's pages just now, so he's using the figures he has for this year (checked when they were added). He'll check again next time.";
    const count = (number, one, many) => `${number} ${number === 1 ? one : many}`;
    const joined = (list) => list.join("; ");
    const refused = new Set(mergeLive(A.year).refused);
    const changed = LIVE.problems.filter(problem => problem.kind === "changed" && typeof problem.path === "string" && problem.kept !== undefined && problem.live !== undefined);
    const used = changed.filter(problem => problem.used && !refused.has(problem.path));
    const doubted = changed.filter(problem => !used.includes(problem));
    const unknown = LIVE.problems.filter(problem => problem.kind === "new");
    const missing = LIVE.problems.filter(problem => (problem.kind === "missing" && problem.second !== "own") || problem.kind === "gone").length;
    const unreachable = LIVE.sources.filter(source => source.state === "unreachable").length;
    const confirmed = Object.keys(LIVE.figures).length - used.length - [...refused].filter(path => path in LIVE.figures).length;
    const parts = [`Bob double-checked this year's figures against the IRS's own pages just now: ${count(confirmed, "figure is", "figures are")} the same there as in his table.`];
    if (used.length) parts.push(`${count(used.length, "has", "have")} changed, so he's using the IRS's: ${joined(used.map(problem => { const { own, theirs } = changeWords(problem); return `${problem.words}, now ${theirs} (it was ${own})`; }))}.`);
    if (doubted.length) parts.push(`${count(doubted.length, "reads", "read")} differently there, and Bob couldn't confirm it a second way, so he's still using his own: ${joined(doubted.map(problem => { const { own, theirs } = changeWords(problem); return `${problem.words}, ${own} (the page says ${theirs})`; }))}. Check that page before you file.`);
    if (unknown.length) parts.push(`The IRS's page also has something Bob doesn't know yet (${joined(unknown.map(problem => problem.words))}), so look there before you count on it.`);
    if (missing || unreachable) parts.push(`${missing ? `${missing} couldn't be found there` : ""}${missing && unreachable ? ", and " : ""}${unreachable ? `${count(unreachable, "page", "pages")} couldn't be reached` : ""}, so those use Bob's own figures.`);
    if (changed.length || unknown.length || missing || unreachable) parts.push("(Prismal Planning has been told.)");
    return parts.join(" ");
  }

  //#endregion

  // =====================================================================
  // #region ANSWERS: kept in this browser
  // =====================================================================
  // Every account's answers on this device, under STORE_KEY, as { <username>: answers } (kept through signing out:
  // Layout.js DEVICE_SETTINGS). answers: { version, year, values: { <question id>: its answer }, notSure: [ids], w2s: [a
  // W-2's boxes], marks: { <title key>: what a gain is }, at (the question showing), done (the plan's been seen) }.
  const STORE_KEY = "prismal_taxes";
  const MAX_W2S = LIMITS.w2s;
  // The most an amount can be, typed or kept (an answer, or a W-2's box)
  const MOST_AMOUNT = 100000000;
  const blank = () => ({ version: 1, year: PLAN_YEAR, values: {}, notSure: [], w2s: [], marks: {}, at: null, done: false });
  const account = () => String(localStorage.getItem("prismal_username") || "").toLowerCase();
  let A = blank();

  // Every account's answers kept on this device ({} when none, or when what's kept can't be read)
  function readStore() {
    try {
      const all = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
      return all && typeof all === "object" && !Array.isArray(all) ? all : {};
    } catch {
      return {};
    }
  }

  // Answers as kept (or as a saved file has them), checked: only what the page asks for, in the shapes it uses
  function normalizeAnswers(stored) {
    const answers = blank();
    if (!stored || typeof stored !== "object") return answers;
    if (YEARS[stored.year]) answers.year = stored.year;
    const known = new Set(QUESTIONS.map(question => question.id));
    // (A number is kept only as the page itself takes one: a count whole, from 0 up to the most its card ever takes (a
    // card whose most turns on other answers has a top: two 65 or older is kept, typed while filing jointly, and the
    // estimate counts one on a separate return), an amount up to the most, below 0 only where a loss can be typed. A
    // file changed by hand can't give the estimate a count it can't count)
    const countTop = (question) => question.top ?? (question.most ? question.most() : 100);
    const keptNumber = (question, value) => Number.isFinite(value) && (question.kind === "count"
      ? Number.isInteger(value) && value >= 0 && value <= countTop(question)
      : question.kind === "money" && Math.abs(value) <= MOST_AMOUNT && (question.signed || value >= 0));
    if (stored.values && typeof stored.values === "object") {
      for (const [id, value] of Object.entries(stored.values)) {
        if (!known.has(id)) continue;
        if (typeof value === "number") {
          if (keptNumber(byId.get(id), value)) answers.values[id] = value;
        }
        else if (typeof value === "string") answers.values[id] = value.slice(0, 200);
        else if (Array.isArray(value)) answers.values[id] = value.filter(item => typeof item === "string").slice(0, 40);
      }
    }
    answers.notSure = Array.isArray(stored.notSure) ? stored.notSure.filter(id => known.has(id)) : [];
    // (One kept with nothing in it was skipped with Not Sure: it's still to come)
    answers.w2s = Array.isArray(stored.w2s) ? stored.w2s.slice(0, MAX_W2S).map(w2 => normalizeW2(w2 ?? { missing: true })) : [];
    if (stored.marks && typeof stored.marks === "object") {
      for (const [key, mark] of Object.entries(stored.marks)) if (key !== "__proto__" && MARKS.some(item => item.key === mark)) answers.marks[key] = mark;
    }
    answers.at = typeof stored.at === "string" ? stored.at : null;
    answers.done = stored.done === true;
    return answers;
  }

  // This account's answers, from this device
  function load() {
    A = normalizeAnswers(readStore()[account()]);
  }

  // Kept after every answer, so a closed page (or a sign-out) loses nothing
  function save() {
    // (Only the Taxes page has read this account's answers: from another page, this would keep blank ones over them)
    if (window.PAGE !== "taxes") return;
    const all = readStore();
    all[account()] = A;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(all));
    } catch {
      BudgetUI.showToast("This browser's storage is full, so your answers can't be kept here. Save My Answers keeps them as a file.", true);
    }
  }

  // This account's answers off this device (Delete My Answers)
  function deleteAnswers() {
    const all = readStore();
    delete all[account()];
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(all));
    } catch {}
    A = blank();
  }

  //#endregion

  // =====================================================================
  // #region THE QUESTIONS
  // =====================================================================
  // Each card Bob shows: { id, part, ask, why, kind, options, show(values) (it shows only when true), hint }. kinds:
  // yesno, choice (options: [value, words]), money, count, state, multi (options), text, and the cards of their own:
  // w2 (one for each W-2), scan (the budget's gains that might be income), business (Business Mode's figures), lines
  // (each expense title's Schedule C line). An answer of "not sure" is kept in notSure, and the plan lists them.
  const PARTS = { you: "You", income: "Money That Came In", business: "Working For Yourself", household: "Paying People", deductions: "Deductions And Credits", filing: "Payments And Filing" };
  // The answers as the questions read them: all of them, or (inside withShowing) only the answers to questions that show,
  // so an answer to a question that stopped showing (kids, after "someone can claim you" became yes) never counts
  let VIEW = null;
  let SHOWING = null; // (The ids showing, inside withShowing)
  const v = () => VIEW || A.values;
  const yes = (id) => v()[id] === "yes";
  const amount = (id) => (typeof v()[id] === "number" ? v()[id] : 0);
  const has = (id, option) => Array.isArray(v()[id]) && v()[id].includes(option);
  const married = () => yes("married");
  const businessMode = () => typeof businessOn === "function" && businessOn();
  // (A 1099-K from selling one's own used things isn't work: everything else on it is)
  const k1099Work = () => has("forms", "k") && v().k1099What !== "personal";
  const selfEmployed = () => businessMode() || has("forms", "nec") || k1099Work() || amount("noFormWork") > 0 || yes("ownBusiness");
  const bizKind = () => v().bizKind || "";
  const onSchedC = () => selfEmployed() && ["sole", "smllc", ""].includes(bizKind());
  // (Who pays estimated tax through the year: someone working for themselves, but not a corporation's owner, and a farmer)
  const paysEstimates = () => (selfEmployed() && bizKind() !== "ccorp") || has("situations", "farm");
  const SSN_CHOICES = [["yes", "Yes"], ["itin", "No: an ITIN (Individual Taxpayer Identification Number)"], ["none", "Neither yet"]];
  const FORMS = [
    ["nec", "1099-NEC (pay for work you did on your own)"],
    ["misc", "1099-MISC (rents, royalties, prizes, or other income)"],
    ["k", "1099-K (from a payment app or marketplace)"],
    ["int", "1099-INT or 1099-OID (interest)"],
    ["div", "1099-DIV (dividends)"],
    ["b", "1099-B or 1099-DA (stocks, funds, or crypto sold)"],
    ["r", "1099-R (a retirement plan, pension, or IRA paid out)"],
    ["ssa", "SSA-1099 or RRB-1099 (Social Security or Railroad Retirement benefits)"],
    ["g", "1099-G (unemployment, or a state tax refund)"],
    ["w2g", "W-2G (gambling winnings)"],
    ["c", "1099-C (a debt canceled or forgiven)"],
    ["s", "1099-S (a home or land sold)"],
    ["sa", "1099-SA (money out of an HSA or MSA)"],
    ["q", "1099-Q (money out of a 529 plan or Coverdell account)"],
    ["k1", "Schedule K-1 (from a partnership, S corporation, estate, or trust)"],
    ["mortgage", "1098 (mortgage interest and insurance)"],
    ["studentLoan", "1098-E (student loan interest)"],
    ["tuition", "1098-T (college tuition)"],
    ["marketplace", "1095-A (a Marketplace health plan)"]
  ];
  const SITUATIONS = [
    ["rental", "You rented out a home, a room, or land"],
    ["farm", "You farmed or fished for a living"],
    ["foreign", "You lived or worked outside the U.S., or had over $10,000 in foreign accounts"],
    ["military", "You served in the U.S. military"],
    ["alimony", "You paid or got alimony from a divorce finalized before 2019"],
    ["childInvest", () => `A child of yours had investment income (interest, dividends, gains) over ${dollars(figures().kiddie)}`],
    ["disaster", "You had losses in a disaster that was declared one (by the federal government, or from 2026 by your state)"],
    ["clergy", "You're a minister or a member of the clergy"]
  ];
  const YES_NO = [["yes", "Yes"], ["no", "No"]];
  // (The children who count for the earned income credit: under 17, and the older ones still at home or in school)
  const eitcKids = () => amount("kids") + amount("olderKids");

  const QUESTIONS = [
    // You
    { id: "resident", part: "you", kind: "yesno", ask: "Were you a U.S. citizen or resident for all of the year?", why: "Someone who wasn't files a different return (Form 1040-NR), with rules this page doesn't cover." },
    { id: "ssn", part: "you", kind: "choice", options: SSN_CHOICES, ask: "Do you have a Social Security number that's valid for work?", why: "The earned income credit, the Child Tax Credit, the education credits, and the new deductions for tips, overtime, and 65 and older need one. Without one, you file with an ITIN, which Form W-7 applies for (with your return).", hint: "Never type the number itself here: Bob only needs yes or no." },
    { id: "married", part: "you", kind: "yesno", ask: "Were you married on December 31? (If your spouse died during the year, answer yes: you're still married for the year.)", why: "Your filing status goes by whether you were married on the year's last day." },
    { id: "joint", part: "you", kind: "choice", options: [["joint", "One return together"], ["separate", "Separate returns"]], show: married, ask: "Will you and your spouse file one return together?", why: "Most married couples pay less filing together, and some deductions and credits need it." },
    { id: "spouseSsn", part: "you", kind: "choice", options: SSN_CHOICES, show: () => married() && v().joint !== "separate", ask: "Does your spouse have a Social Security number that's valid for work?", why: "On a joint return, some credits need one for each of you, and some for at least one." },
    { id: "livedApart", part: "you", kind: "yesno", show: () => married() && v().joint === "separate", ask: "Did you live apart from your spouse for the last six months of the year, and pay more than half the cost of keeping up your home for a child who lived with you more than half the year?", why: "Then you're \"considered unmarried\": you can file as head of household, and take the care credit and the earned income credit a separate return otherwise can't." },
    { id: "widowed", part: "you", kind: "yesno", show: () => !married(), ask: () => `Did your spouse die in ${A.year - 2} or ${A.year - 1} (and you haven't married again), with a child you claim living with you all year in a home you paid more than half the cost of?`, why: "That's a qualifying surviving spouse, who uses the joint return's brackets and standard deduction." },
    { id: "head", part: "you", kind: "yesno", show: () => !married() && !yes("widowed"), ask: "Did you pay more than half the cost of keeping up your home for a child or relative who lived with you more than half the year?", why: "That's head of household, with a bigger standard deduction than single. A parent you support counts even if they live elsewhere.", hint: "IRS Publication 501 has the exact rules." },
    { id: "age65", part: "you", kind: "count", top: 2, most: () => (married() && v().joint !== "separate" ? 2 : 1), ask: () => (married() && v().joint !== "separate" ? "How many of you (you and your spouse) were 65 or older at the end of the year?" : "Were you 65 or older at the end of the year?"), hint: () => `Born before January 2, ${A.year - 64} counts.`, why: () => `Each person 65 or older gets a bigger standard deduction, and the new ${dollars(figures().senior.amount)} senior deduction.` },
    { id: "blind", part: "you", kind: "count", top: 2, most: () => (married() && v().joint !== "separate" ? 2 : 1), ask: () => (married() && v().joint !== "separate" ? "How many of you are legally blind?" : "Are you legally blind?"), why: "Each adds to the standard deduction." },
    { id: "claimed", part: "you", kind: "yesno", ask: "Can someone else (like a parent) claim you as a dependent?", why: "A dependent's standard deduction is smaller, and some credits aren't theirs to claim." },
    { id: "kids", part: "you", kind: "count", most: () => 20, show: () => !yes("claimed"), ask: "How many children under 17 at the end of the year lived with you more than half the year, and count as your dependents?", why: "Each can bring the Child Tax Credit." },
    { id: "kidsSsn", part: "you", kind: "yesno", show: () => !yes("claimed") && amount("kids") > 0, ask: "Does each of them have a Social Security number that's valid for work?", why: "The Child Tax Credit needs it; a child without one can bring the smaller credit for other dependents." },
    { id: "olderKids", part: "you", kind: "count", most: () => 20, show: () => !yes("claimed"), ask: "How many other children lived with you more than half the year and were under 19 at the end of the year, or under 24 and a full-time student, or any age and permanently disabled?", why: () => `Each can bring the ${dollars(figures().childCredit.other)} credit for other dependents, and counts for the earned income credit.` },
    { id: "otherDeps", part: "you", kind: "count", most: () => 20, show: () => !yes("claimed"), ask: () => `How many other dependents: a relative you paid more than half the support of, whose own income was under ${dollars(figures().relativeIncome)} (like a parent)?`, why: () => `Each can bring the ${dollars(figures().childCredit.other)} credit for other dependents.` },
    { id: "homeState", part: "you", kind: "state", ask: "Which state did you live in at the end of the year?", why: "Your state's own return, its deadline, and any city or county tax go by where you live." },
    { id: "moved", part: "you", kind: "yesno", ask: "Did you live in another state for part of the year?", why: "Moving means a part-year return in each state." },
    { id: "movedFrom", part: "you", kind: "state", show: () => yes("moved"), ask: "Which state did you live in before?", why: "It gets a part-year return for the time you lived there." },
    { id: "workState", part: "you", kind: "yesno", ask: "Did you work in a state other than the one you lived in?", why: "The work state may want a nonresident return, unless the two states agree that only your home state taxes you." },
    { id: "workStateWhich", part: "you", kind: "state", show: () => yes("workState"), ask: "Which state did you work in?", why: "So the plan can name its return." },
    { id: "local", part: "you", kind: "text", show: () => LOCAL_TAX_STATES.includes(v().homeState), ask: "Which city or county do you live in? (Some places in your state have their own income tax.)", why: "A local tax can need its own return, or a line on the state's." },
    // Money that came in
    { id: "w2Count", part: "income", kind: "count", most: () => MAX_W2S, ask: () => `How many W-2s did you${married() && v().joint !== "separate" ? " and your spouse" : ""} get for the year? (One from each job.)`, why: "A W-2 says what each job paid and the taxes it took out.", hint: "No job with a W-2 (working for yourself, retired, or living on other income)? Type 0, or leave it blank: there's nothing to upload." },
    { id: "w2", part: "income", kind: "w2", show: () => amount("w2Count") > 0, ask: "Your W-2", why: "Upload it and I'll fill in its boxes; then we'll go over what I found together, box by box. No W-2 yet? Tap I Don't Have It Yet." },
    { id: "forms", part: "income", kind: "multi", options: FORMS, ask: "Which of these did you get (or expect)?", why: "Each is money the IRS already knows about, and each goes somewhere on your return. Your IRS online account lists the ones sent in.", hint: "Pick all that fit, or none." },
    { id: "k1099What", part: "income", kind: "choice", show: () => has("forms", "k"), options: [["work", "Selling things I make or buy to resell, gig work, or a business"], ["personal", "Selling my own used things, for less than I paid"], ["both", "Some of each"]], ask: "What was your 1099-K for?", why: "Business sales are self-employment income. Selling your own things at a loss isn't income at all, but the form still has to be squared on your return (Form 8949)." },
    { id: "interest", part: "income", kind: "money", show: () => has("forms", "int"), ask: "Interest, all of it together (box 1 of each 1099-INT, and any 1099-OID's)", why: "Interest is income." },
    { id: "dividends", part: "income", kind: "money", show: () => has("forms", "div"), ask: "Ordinary dividends, all together (box 1a of each 1099-DIV)", why: "Dividends are income." },
    { id: "qualified", part: "income", kind: "money", show: () => has("forms", "div"), ask: "Of those, qualified dividends (box 1b)", why: "Qualified dividends are taxed at the lower capital gains rates." },
    { id: "shortGains", part: "income", kind: "money", signed: true, show: () => has("forms", "b"), ask: "Your gain on what you'd owned a year or less before selling it, all together (a loss: start it with a minus)", why: "A short-term gain is taxed like wages." },
    { id: "longGains", part: "income", kind: "money", signed: true, show: () => has("forms", "b"), ask: "Your gain on what you'd owned more than a year, all together (a loss: start it with a minus)", why: () => `A long-term gain gets the lower capital gains rates, and up to ${dollars(figures().capitalLoss)} of a net loss comes off other income.` },
    { id: "retirement", part: "income", kind: "money", show: () => has("forms", "r"), ask: "The taxable amount paid out (box 2a of each 1099-R)", why: "Most retirement payouts are income; a Roth's or a rollover may not be." },
    { id: "earlyRetirement", part: "income", kind: "money", show: () => has("forms", "r") && amount("retirement") > 0, ask: "Of that, how much was taken out early (box 7 says code 1: before 59½, with no exception)?", why: () => `An early payout adds ${figures().earlyPayout}% on top of the income tax (Form 5329 lists the exceptions).` },
    { id: "benefits", part: "income", kind: "money", show: () => has("forms", "ssa"), ask: "Social Security or Railroad Retirement benefits (box 5 of your SSA-1099, and your RRB-1099's)", why: "Up to 85% of them can be taxed, depending on your other income." },
    { id: "unemployment", part: "income", kind: "money", show: () => has("forms", "g"), ask: "Unemployment pay (box 1 of your 1099-G)", why: "Unemployment pay is income. (A state tax refund in box 2 is only income if you itemized last year.)" },
    { id: "gambling", part: "income", kind: "money", show: () => has("forms", "w2g"), ask: "Gambling winnings (box 1 of each W-2G, and any without one)", why: "Winnings are income, every one, with a form or not." },
    { id: "gamblingLosses", part: "income", kind: "money", show: () => amount("gambling") > 0, ask: "Gambling losses you have records of", why: () => `Only someone who itemizes deducts them: ${figures().gamblingLosses}% of them, and no more than the winnings.` },
    { id: "miscIncome", part: "income", kind: "money", show: () => has("forms", "misc"), ask: "Rents, royalties, prizes, and other income on your 1099-MISCs (boxes 1, 2, and 3)", why: "Rent and royalties go on Schedule E, prizes and other income on Schedule 1." },
    { id: "k1Income", part: "income", kind: "money", signed: true, show: () => has("forms", "k1"), ask: "Income from your Schedule K-1s, all together (an investment, an estate, or a trust: not your own business)", why: "A K-1's share of income goes on your return (Schedule E)." },
    { id: "canceledDebt", part: "income", kind: "money", show: () => has("forms", "c"), ask: "Canceled debt (box 2 of your 1099-C) that's still taxable, after any exclusion (being insolvent, or a bankruptcy)", hint: "Two exclusions ended with 2025: your main home's mortgage (unless the deal was in writing before 2026), and most forgiven student loans (public service, a death, or a disability still leaves one out).", why: "Forgiven debt is income unless an exclusion fits: Form 982 claims one." },
    { id: "homeGain", part: "income", kind: "money", show: () => has("forms", "s"), ask: "Your gain on the home or land you sold: its price less selling costs, less what you paid plus improvements (0 for a loss)", why: () => `A main home's gain up to ${dollars(figures().homeSale.most)} (${dollars(figures().homeSale.mostMfj)} together) is left out of income.` },
    { id: "homeMain", part: "income", kind: "yesno", show: () => has("forms", "s") && amount("homeGain") > 0, ask: "Was it your main home for at least two of the last five years (and you didn't leave out another home's gain in the last two)?", why: "Then most or all of the gain is left out." },
    { id: "hsaOut", part: "income", kind: "money", show: () => has("forms", "sa"), ask: "Money you took out of an HSA or MSA that wasn't spent on medical costs (0 if all of it was)", why: () => `It's income, with ${figures().hsaPayout}% more on top unless you're 65 or older or disabled (Form 8889).` },
    { id: "q529", part: "income", kind: "money", show: () => has("forms", "q"), ask: "The taxable part of 529 or Coverdell money taken out: its earnings on what wasn't spent on qualified education (0 if all of it was)", why: () => `That part is income, usually with ${figures().earlyPayout}% more on top (IRS Publication 970 works it out).` },
    { id: "formWithheld", part: "income", kind: "money", show: () => ["r", "g", "w2g", "nec", "misc", "int", "div", "b", "ssa", "k"].some(form => has("forms", form)), ask: "Federal income tax taken out on these forms, all together (box 4 on most)", why: "It's tax you've already paid." },
    { id: "noForm", part: "income", kind: "yesno", ask: "Is there any income you didn't get a form for?", why: "All income counts, form or not: cash or app payments for work (babysitting, pet sitting, yard work, gig apps), cash tips, selling things you made or bought to resell, rent, crypto you sold or earned, gambling or prize winnings, bartering, a hobby that makes money. Not income: gifts, someone paying you back, or selling your own things for less than you paid." },
    { id: "noFormWork", part: "income", kind: "money", show: () => yes("noForm"), ask: "Money for work you did for yourself (babysitting, gig apps, side jobs, cash tips from it) with no form", hint: () => (businessMode() ? "Leave out what's in this budget: Bob gets it from the Business page." : ""), why: "It's self-employment income: Schedule C, and self-employment tax once it's $400 or more after costs." },
    { id: "noFormOther", part: "income", kind: "money", show: () => yes("noForm"), ask: "Other income with no form (gambling or prizes, bartering, crypto earned, a hobby)", why: "It goes on Schedule 1 (things sold for a profit on Schedule D, rent on Schedule E)." },
    { id: "scan", part: "income", kind: "scan", show: () => !businessMode() && possibleIncome().length > 0, ask: "Are any of these income?", hint: "Pick Income only for what no other question has. Pay that's on a W-2 or a form, work you did for yourself, and a business's money are Income already counted.", why: "These are this year's gains in your budget that aren't recurring paychecks or transfers. Mark each so nothing's missed or counted twice." },
    { id: "tips", part: "income", kind: "money", ask: "Tips you got at work that aren't in a W-2's box 1 (0 if none)", hint: "Cash tips you didn't report to your employer count here, and so do allocated tips in a W-2's box 8 (unless your own tip records show you got less).", why: () => `Tips are income. The new deduction takes off up to ${dollars(figures().tips.most)} of them for jobs where people customarily tip.` },
    { id: "tipJob", part: "income", kind: "yesno", show: () => amount("tips") > 0 || w2Code("TP") > 0, ask: "Is your job one where people customarily tip (on the IRS's list)?", why: "Only those tips can be deducted." },
    { id: "overtime", part: "income", kind: "money", show: () => !w2Code("TT"), ask: "The extra half of time-and-a-half overtime pay you got (0 if none)", why: () => `The new deduction takes off up to ${dollars(figures().overtime.most)} of it (${dollars(figures().overtime.mostMfj)} together).` },
    { id: "situations", part: "income", kind: "multi", options: SITUATIONS, ask: "Did any of these apply to you this year?", why: "Each brings forms of its own, and the plan says which.", hint: "Pick all that fit, or none." },
    { id: "rentalNet", part: "income", kind: "money", signed: true, show: () => has("situations", "rental"), ask: "Your rental's profit for the year: rent less its costs and depreciation (a loss: start it with a minus)", why: "It goes on Schedule E. A rental loss has limits of its own (the estimate takes it as it is)." },
    { id: "farmNet", part: "income", kind: "money", signed: true, show: () => has("situations", "farm"), ask: "Your farm's (or fishing's) profit for the year (a loss: start it with a minus)", why: "It goes on Schedule F, with self-employment tax." },
    { id: "alimonyIn", part: "income", kind: "money", show: () => has("situations", "alimony"), ask: "Alimony you got (0 if none)", why: "Alimony from a divorce finalized before 2019 is income (child support never is)." },
    { id: "alimonyOut", part: "income", kind: "money", show: () => has("situations", "alimony"), ask: "Alimony you paid (0 if none)", why: "Alimony paid under a divorce finalized before 2019 comes off your income (Schedule 1, with your ex-spouse's SSN)." },
    // Working for yourself
    { id: "ownBusiness", part: "business", kind: "yesno", show: () => !selfEmployedWithoutAsking(), ask: "Did you work for yourself this year (freelance, gig apps, a side business, an LLC)?", why: "Working for yourself means Schedule C and self-employment tax, or a business return." },
    { id: "business", part: "business", kind: "business", show: businessMode, ask: "Your business, from the Business page", why: "Business Mode keeps the business's money in this budget, so its year starts here." },
    { id: "bizKind", part: "business", kind: "choice", show: selfEmployed, options: [["sole", "Just me, with no LLC"], ["smllc", "An LLC with one owner"], ["partnership", "An LLC or partnership with two or more owners"], ["scorp", "An S corporation"], ["ccorp", "A corporation"]], ask: "What kind of business is it?", why: "A one-owner LLC that didn't choose otherwise is on your own return (Schedule C). Two or more owners make a partnership by default, with its own return. An S corporation or corporation chose that by filing a form." },
    { id: "bizIncome", part: "business", kind: "money", show: () => onSchedC() && !businessMode(), ask: () => (amount("noFormWork") > 0 ? `What the business took in this year (1099s included), not counting the ${formatMoney(amount("noFormWork"))} with no form you already gave` : "What the business took in this year, all of it (1099s included)"), why: "That's Schedule C's gross receipts." },
    { id: "bizExpenses", part: "business", kind: "money", show: () => onSchedC() && !businessMode(), ask: "What it cost to run the business (not counting the car or a home office)", why: "Ordinary and necessary costs come off what it took in." },
    { id: "lines", part: "business", kind: "lines", show: () => onSchedC() && businessMode() && expenseTitles().length > 0, ask: "Which Schedule C line is each expense?", why: "Schedule C lists costs by kind. Pick one for each title; every entry with that title goes with it." },
    { id: "miles", part: "business", kind: "count", most: () => 200000, show: onSchedC, ask: "Business miles you drove (not to and from a regular workplace; 0 if none)", why: () => `The standard mileage rate is ${centsOf(figures().mileage)} cents a mile for ${A.year}${figures().mileageLater ? `, and ${centsOf(figures().mileageLater.business)} from ${figures().mileageLater.from} on` : ""}. Keep a log.` },
    { id: "milesLater", part: "business", kind: "count", top: 200000, most: () => amount("miles"), show: () => onSchedC() && amount("miles") > 0 && !!figures().mileageLater, ask: () => `How many of those miles did you drive on ${figures().mileageLater.from} or later?`, why: () => `The IRS raised the rate partway through ${A.year}: ${centsOf(figures().mileage)} cents a mile before ${figures().mileageLater.from}, and ${centsOf(figures().mileageLater.business)} cents from then on. Your mileage log has the days.` },
    { id: "office", part: "business", kind: "count", most: () => 5000, show: onSchedC, ask: "Square feet of your home used only and regularly for the business (0 if none)", why: () => `The simple way takes off ${dollars(figures().homeOffice.perFoot)} a square foot, up to ${figures().homeOffice.mostFeet} square feet.` },
    { id: "share", part: "business", kind: "money", signed: true, show: () => ["partnership", "scorp"].includes(bizKind()), ask: "Your share of the business's profit (from your Schedule K-1, or what you expect it to say)", why: "A partnership's or S corporation's profit reaches you through a K-1." },
    { id: "salary", part: "business", kind: "yesno", show: () => bizKind() === "scorp", ask: "Do you pay yourself a salary through payroll?", why: "An S corporation's owners who work in it need a reasonable salary, with a W-2." },
    { id: "llcState", part: "business", kind: "state", show: () => ["smllc", "partnership"].includes(bizKind()), ask: "Which state is the LLC formed in?", why: "Most states want an annual report or fee from an LLC, and some a minimum tax." },
    { id: "contractors", part: "business", kind: "yesno", show: selfEmployed, ask: () => `Did the business pay any person (not a corporation) ${dollars(figures().contractor1099)} or more for work this year?`, why: "Each needs a 1099-NEC (with a W-9 from them first)." },
    { id: "employees", part: "business", kind: "yesno", show: selfEmployed, ask: "Did the business have employees on payroll?", why: "Payroll means W-2s and payroll tax returns all year." },
    { id: "salesTax", part: "business", kind: "yesno", show: selfEmployed, ask: "Do you sell things, or services your state taxes?", why: "Sales tax is the state's, separate from income tax, and it needs its own registration." },
    // Paying people
    { id: "household", part: "household", kind: "yesno", ask: "Did you pay anyone to work in your home this year: a babysitter, nanny, housekeeper, caregiver, or yard worker?", why: "Paying someone in your home can make you their employer, with taxes of your own to pay." },
    { id: "householdControl", part: "household", kind: "choice", show: () => yes("household"), options: [["me", "I did"], ["them", "They did (their own business, or an agency's worker)"]], ask: "Who decided how the work was done?", why: "When you control the work, they're your household employee. A daycare center or an agency's worker isn't." },
    { id: "householdCount", part: "household", kind: "count", most: () => 20, show: () => v().householdControl === "me", ask: "How many people worked in your home?", why: () => `Federal unemployment tax counts each one's first ${dollars(figures().household.futaWage)}.` },
    { id: "householdTotal", part: "household", kind: "money", show: () => v().householdControl === "me", ask: "All the cash wages you paid them this year", why: "So the plan can work out Schedule H." },
    { id: "householdFica", part: "household", kind: "money", show: () => v().householdControl === "me" && amount("householdTotal") > 0, ask: () => `Of that, the cash wages of each one you paid ${dollars(figures().household.ficaFrom)} or more, together. Leave out your spouse, your child under 21, your parent, and anyone under 18 whose main job isn't household work, like a student (0 if none).`, why: () => `Social Security and Medicare taxes are owed on each household employee paid ${dollars(figures().household.ficaFrom)} or more in cash wages in ${A.year}, and only on them.` },
    { id: "householdQuarter", part: "household", kind: "yesno", show: () => v().householdControl === "me", ask: () => `Did you pay ${dollars(figures().household.futaQuarter)} or more in household wages in any three months (January to March, April to June, July to September, or October to December) this year or last?`, why: "That brings federal unemployment tax, and usually your state's." },
    { id: "childCare", part: "household", kind: "yesno", show: () => eitcKids() + amount("otherDeps") > 0, ask: "Did you pay for care for a child under 13 (or a dependent who can't care for themselves) so you could work or look for work?", why: "That can bring the child and dependent care credit (Form 2441)." },
    { id: "careKids", part: "household", kind: "count", most: () => 20, show: () => yes("childCare"), ask: "How many of them was the care for?", why: () => `The costs that count are up to ${dollars(figures().careCredit.oneCost)} for one, or ${dollars(figures().careCredit.moreCost)} for two or more.` },
    { id: "careCost", part: "household", kind: "money", show: () => yes("childCare"), ask: "What the care cost this year, all of it (what a dependent care account at work paid too)", why: "Day camps count; overnight camps and school tuition don't. You'll need the provider's name, address, and taxpayer ID." },
    { id: "paidToSit", part: "household", kind: "yesno", ask: "Were you paid to babysit, or do other work in someone's home?", why: "That's income: wages from them, or self-employment." },
    // Deductions and credits
    { id: "itemize", part: "deductions", kind: "yesno", ask: "Did you pay mortgage interest, big medical bills, or a lot of state and local taxes, or give a lot to charity?", why: "Itemizing those can beat the standard deduction. Bob works out which leaves less of your income taxed." },
    { id: "mortgage", part: "deductions", kind: "money", show: () => yes("itemize") || has("forms", "mortgage"), ask: "Mortgage interest on your home (box 1 of your 1098)", why: "Mortgage interest on your home can be itemized (on up to $750,000 of loans, or $1,000,000 for ones from before December 16, 2017)." },
    { id: "mortgageInsurance", part: "deductions", kind: "money", show: () => (yes("itemize") || has("forms", "mortgage")) && amount("mortgage") > 0, ask: "Mortgage insurance premiums (box 5 of your 1098; 0 if none)", why: () => `They can be itemized again from 2026, less at incomes past ${dollars(figures().mortgageInsurance.from)} (${dollars(figures().mortgageInsurance.fromMfs)} on a separate return).` },
    { id: "salt", part: "deductions", kind: "money", show: () => yes("itemize"), ask: "State and local income taxes (or sales taxes) and property taxes you paid this year", why: () => `They can be itemized, up to ${dollars(figures().salt.cap)} for ${A.year} (half that on a separate return, and less for high incomes).` },
    { id: "charity", part: "deductions", kind: "money", ask: "Gifts of money to charity this year (cash, checks, and cards; not to a donor-advised fund)", why: () => `Itemizers deduct what's past ${figures().charityFloor}% of their income. Without itemizing, up to ${dollars(figures().charityNoItemize.single)} of them counts (${dollars(figures().charityNoItemize.mfj)} together).` },
    { id: "charityGoods", part: "deductions", kind: "money", show: () => yes("itemize"), ask: "Other gifts to charity: clothes, goods, or stock, at what they were worth (0 if none)", why: "Only itemizers deduct them (Form 8283 past $500)." },
    { id: "medical", part: "deductions", kind: "money", show: () => yes("itemize"), ask: "Medical and dental costs you paid that insurance didn't", why: "What's over 7.5% of your income can be itemized." },
    { id: "carLoan", part: "deductions", kind: "money", ask: "Interest on a loan for a new car built in the U.S., for personal use, borrowed in 2025 or later (0 if none)", why: () => `The new deduction takes off up to ${dollars(figures().carLoan.most)} of it. You'll need the car's VIN.` },
    { id: "studentLoan", part: "deductions", kind: "money", show: () => has("forms", "studentLoan"), ask: "Student loan interest (box 1 of your 1098-E)", why: () => `Up to ${dollars(figures().studentLoan.most)} of it comes off your income (less at higher incomes; not on a separate return).` },
    { id: "educatorCost", part: "deductions", kind: "money", ask: "Were you (or your spouse) a teacher, aide, counselor, or principal, from preschool or child care through 12th grade? What you paid for classroom supplies (0 if none, or not a teacher)", why: () => `Up to ${dollars(figures().educator)} each comes off your income (for at least 900 hours of work in the school year). From 2026, someone who itemizes can deduct the rest there.` },
    { id: "ira", part: "deductions", kind: "money", ask: "Traditional IRA contributions for the year (0 if none)", why: () => `Up to ${dollars(figures().ira.most)} each (more from 50) can come off your income (less when you have a plan at work).` },
    { id: "hsa", part: "deductions", kind: "money", ask: "HSA contributions you made yourself, not through work (0 if none)", why: () => `They come off your income, up to ${dollars(figures().hsa.self)} with self-only coverage or ${dollars(figures().hsa.family)} with family coverage, counting what went in through work.` },
    { id: "aotcStudents", part: "deductions", kind: "count", most: () => 10, show: () => has("forms", "tuition"), ask: "How many students (you, your spouse, or a dependent) were in their first four years of college, at least half the time, and hadn't had this credit four times?", why: () => `Each can bring the American opportunity credit, up to ${dollars(figures().education.aotcFirst + figures().education.aotcSecond / 4)}, and part of it is paid even past your tax.` },
    { id: "aotcCost", part: "deductions", kind: "money", show: () => has("forms", "tuition") && amount("aotcStudents") > 0, ask: "What you paid for those students' tuition, fees, and course materials this year, after scholarships", why: () => `Up to ${dollars(figures().education.aotcFirst + figures().education.aotcSecond)} a student counts.` },
    { id: "llcCost", part: "deductions", kind: "money", show: () => has("forms", "tuition"), ask: "What you paid for any other college, graduate, or job-skills courses this year, after scholarships (0 if none)", why: () => `That can bring the lifetime learning credit: ${figures().education.llcPercent}% of up to ${dollars(figures().education.llcCost)}.` },
    { id: "earnerAge", part: "deductions", kind: "yesno", show: () => !yes("claimed") && (yes("kidsSsn") ? amount("kids") : 0) + amount("olderKids") === 0, ask: "Were you (or your spouse) at least 25 and under 65 at the end of the year?", why: "The earned income credit without children needs it." },
    // Payments and filing
    { id: "estimates", part: "filing", kind: "money", ask: "Federal estimated tax you paid for the year (0 if none)", why: "It's tax you've already paid." },
    { id: "lastRefund", part: "filing", kind: "money", ask: "Last year's refund you had put toward this year's tax (0 if none)", why: "It counts as paid." },
    { id: "howFile", part: "filing", kind: "choice", options: [["free", "Free online (IRS Free File, or Fillable Forms)"], ["help", "With free help (a VITA or TCE site)"], ["software", "Tax software I pay for"], ["pro", "A tax professional"], ["paper", "On paper"]], ask: "How do you think you'll file?", why: "The plan's last steps go by how you file." }
  ];
  const byId = new Map(QUESTIONS.map(question => [question.id, question]));
  // (Self-employment already known from Business Mode, the forms, or the income with no form)
  function selfEmployedWithoutAsking() {
    return businessMode() || has("forms", "nec") || k1099Work() || amount("noFormWork") > 0;
  }

  // The questions in order, each shown or not by the answers before it that show (never by a later one, or one whose
  // question doesn't show), and work(cards) run with only those answers (v() reads them): cards is the list of cards
  // showing, a W-2 card for each W-2. withShowing(work) inside another runs work as it is.
  function withShowing(work) {
    if (VIEW) return work(SHOWING.cards);
    const view = {};
    const list = [];
    VIEW = view;
    SHOWING = new Set();
    SHOWING.cards = list;
    try {
      for (const question of QUESTIONS) {
        if (question.show && !question.show()) continue;
        SHOWING.add(question.id);
        if (Object.prototype.hasOwnProperty.call(A.values, question.id)) view[question.id] = A.values[question.id];
        if (question.kind === "w2") for (let n = 0; n < Math.min(amount("w2Count"), MAX_W2S); n++) list.push({ question, key: `w2:${n}`, w2: n });
        else list.push({ question, key: question.id });
      }
      return work(list);
    } finally {
      VIEW = null;
      SHOWING = null;
    }
  }
  const shows = (id) => !SHOWING || SHOWING.has(id);

  // The cards showing, in order (a W-2 card for each W-2)
  function cards() {
    return withShowing(list => list.slice());
  }

  // The year's figures (the last year there are figures for, when the answers' year has none), with what the live
  // check found in place of Bob's own (applyLive); worked out again only when the year or the check changes
  let figuresKept = { live: null, year: null, value: null };
  const figures = () => {
    const year = YEARS[A.year] ? A.year : Math.max(...Object.keys(YEARS).map(Number));
    if (figuresKept.live !== LIVE || figuresKept.year !== year) figuresKept = { live: LIVE, year, value: applyLive(year) };
    return figuresKept.value;
  };
  // Whole dollars as the questions say them ("$25,000")
  const dollars = (amount) => `$${Number(amount).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  // A mileage rate in cents, as the IRS says it (72.5)
  const centsOf = (rate) => Math.round(rate * 1000) / 10;
  // The business miles: { all, later (from the day the year's rate changed on), cost (each at its day's rate) }
  function businessMiles(F) {
    const all = amount("miles");
    const later = F.mileageLater ? Math.min(amount("milesLater"), all) : 0;
    return { all, later, cost: money((all - later) * F.mileage + (later ? later * F.mileageLater.business : 0)) };
  }
  // A question's words: some are worked out from the year's figures
  const words = (value) => (typeof value === "function" ? value() : value);

  //#endregion

  // =====================================================================
  // #region W-2s
  // =====================================================================
  // A W-2's boxes as kept: { employer, box1 to box6, box10, codes: [{ code, amount }] (box 12), retirement (box 13),
  // occupation (box 14b), states: [{ state, wages (16), tax (17) }], locals: [{ name (20), wages (18), tax (19) }],
  // read (the boxes Bob read from a file, still to be checked: their names), source: "pdf" or "typed", whose: "you" or
  // "spouse" (on a joint return, for Social Security's limits, which are each person's), missing: true for one that
  // hasn't come yet (its boxes, if any, typed from the year's last pay stub) }
  const W2_BOXES = [
    ["box1", "Box 1: Wages, tips, other compensation"],
    ["box2", "Box 2: Federal income tax withheld"],
    ["box3", "Box 3: Social Security wages"],
    ["box4", "Box 4: Social Security tax withheld"],
    ["box5", "Box 5: Medicare wages and tips"],
    ["box6", "Box 6: Medicare tax withheld"],
    ["box10", "Box 10: Dependent care benefits"]
  ];
  const W2_CODES = ["A", "B", "C", "D", "E", "F", "G", "H", "J", "K", "L", "M", "N", "P", "Q", "R", "S", "T", "V", "W", "Y", "Z", "AA", "BB", "DD", "EE", "FF", "GG", "HH", "II", "TA", "TP", "TT"];
  const money = (value) => (typeof value === "number" && Number.isFinite(value) ? Math.round(value * 100) / 100 : 0);
  // A W-2 as kept (or as a saved file or the reader has it), checked: its boxes, codes, state, and locality
  function normalizeW2(stored) {
    const w2 = { employer: "", codes: [], retirement: false, occupation: "", states: [], locals: [], read: [], source: "typed", whose: "you", missing: false };
    if (!stored || typeof stored !== "object") return w2;
    w2.whose = stored.whose === "spouse" ? "spouse" : "you";
    w2.missing = stored.missing === true;
    w2.employer = String(stored.employer ?? "").slice(0, 80);
    // (An amount as a box takes one: from 0 up to the most, or nothing)
    const box = (value) => (typeof value === "number" && value >= 0 && value <= MOST_AMOUNT ? money(value) : 0);
    for (const [key] of W2_BOXES) w2[key] = box(stored[key]);
    w2.codes = (Array.isArray(stored.codes) ? stored.codes : []).filter(item => item && W2_CODES.includes(item.code)).slice(0, 8).map(item => ({ code: item.code, amount: box(item.amount) }));
    w2.retirement = stored.retirement === true;
    w2.occupation = String(stored.occupation ?? "").slice(0, 20);
    w2.states = (Array.isArray(stored.states) ? stored.states : []).slice(0, 2).map(item => ({ state: String(item?.state ?? "").toUpperCase().slice(0, 2), wages: box(item?.wages), tax: box(item?.tax) }));
    w2.locals = (Array.isArray(stored.locals) ? stored.locals : []).slice(0, 2).map(item => ({ name: String(item?.name ?? "").slice(0, 40), wages: box(item?.wages), tax: box(item?.tax) }));
    w2.read = Array.isArray(stored.read) ? stored.read.filter(name => typeof name === "string").slice(0, 40) : [];
    w2.source = stored.source === "pdf" ? "pdf" : "typed";
    return w2;
  }
  // The W-2s, as many as the count says (one not filled in yet is still to come)
  const w2s = () => Array.from({ length: Math.min(amount("w2Count"), MAX_W2S) }, (_, n) => A.w2s[n] || normalizeW2({ missing: true }));
  const w2Total = (key) => money(w2s().reduce((sum, w2) => sum + (w2[key] || 0), 0));
  // What doesn't fit in a W-2's boxes, in words ([] when it all does): Social Security and Medicare are set shares of their
  // wages, so a box typed or read wrong shows. (Each paycheck's tax rounds by itself, so a couple of dollars is room enough.
  // Box 7, tips, isn't asked for: Social Security is taken on it too, past what box 3 says. Box 5 has both, so what's
  // taken from the two together is right)
  function w2Worries(w2) {
    const F = figures();
    const ss = F.socialSecurity;
    const worries = [];
    const { box1, box2, box3, box4, box5, box6 } = w2;
    if (box2 > 0 && box2 >= box1) worries.push("box 2 (the federal tax taken out) isn't less than box 1 (the pay)");
    if (box3 > ss.wageBase) worries.push(`box 3 is more than ${dollars(ss.wageBase)}, the most Social Security counts for ${A.year}`);
    const social = box3 * ss.rate / 2 / 100;
    const withTips = Math.max(social, Math.min(box5, ss.wageBase) * ss.rate / 2 / 100);
    if (box3 > 0 && box4 < social - 2) worries.push(`box 4 is usually ${ss.rate / 2}% of box 3, which would be ${formatMoney(social)}`);
    if (box3 > 0 && box4 > social + 2 && Math.abs(box4 - withTips) > 2) worries.push(`box 4 is usually ${ss.rate / 2}% of box 3, which would be ${formatMoney(social)} (more is right when box 7 has tips)`);
    const medicare = box5 * ss.medicare / 2 / 100 + Math.max(0, box5 - ss.extraFrom) * ss.extraMedicare / 100;
    if (box5 > 0 && Math.abs(box6 - medicare) > 2) worries.push(`box 6 is usually ${ss.medicare / 2}% of box 5${box5 > ss.extraFrom ? `, and ${ss.extraMedicare}% more past ${dollars(ss.extraFrom)}` : ""}, which would be ${formatMoney(medicare)}`);
    if (box3 > 0 && box5 > 0 && box5 < box3) worries.push("box 5 (Medicare wages) is less than box 3 (Social Security wages)");
    for (const { state, wages, tax } of w2.states) if (tax > 0 && wages > 0 && tax >= wages) worries.push(`box 17 (${state || "the state"}'s tax) isn't less than box 16 (its pay)`);
    return worries;
  }
  // The year's total of a box 12 code across the W-2s (0 for none)
  function w2Code(code) {
    return money(w2s().reduce((sum, w2) => sum + w2.codes.filter(item => item.code === code).reduce((part, item) => part + item.amount, 0), 0));
  }

  //#endregion

  // =====================================================================
  // #region WHAT THE BUDGET BRINGS
  // =====================================================================
  // The year's gains in the budget that might be income: Regular or Hidden ones on days that passed, that aren't a
  // recurring entry's or a connected spreadsheet's or calendar's (a paycheck), by title: [{ key, title, total, count }],
  // biggest first
  // (counted: income another answer already has, like a paycheck on a W-2)
  const MARKS = [{ key: "income", name: "Income" }, { key: "counted", name: "Income already counted" }, { key: "gift", name: "A gift" }, { key: "payback", name: "Paid back" }, { key: "refund", name: "A refund" }, { key: "unsure", name: "Not sure" }];
  let incomeCache = null;
  // (Worked out once, and again after the budget changes)
  function possibleIncome() {
    if (incomeCache) return incomeCache;
    const year = A.year;
    const byTitle = new Map();
    if (typeof pastBudgetDays === "function") {
      for (const day of pastBudgetDays(new Date(year, 0, 1), new Date(year, 11, 31))) {
        for (const line of String(day.text).split("\n").slice(1)) {
          const parts = getParts(line);
          if (parts.length < 3 || systemEmojis.includes(parts[0]) || entryMark(parts[0])) continue;
          if (getSpecialType(parts[0]) === "⭕️") continue;
          const amountHere = parseAmount(parts[1]);
          if (!(amountHere > 0)) continue;
          const title = parts.slice(2).join(" ");
          const key = titleKey(title);
          if (!key) continue;
          const item = byTitle.get(key) || { key, title, total: 0, count: 0 };
          item.total = money(item.total + amountHere);
          item.count += 1;
          byTitle.set(key, item);
        }
      }
    }
    incomeCache = [...byTitle.values()].sort((a, b) => b.total - a.total).slice(0, 60);
    return incomeCache;
  }
  // (Only while its card shows: in Business Mode, the Business page's figures count instead)
  const markedIncome = () => (shows("scan") ? money(possibleIncome().filter(item => A.marks[item.key] === "income").reduce((sum, item) => sum + item.total, 0)) : 0);

  // Business Mode's year: the Business page's figures (Process Budget.js businessFigures), worked out once (the cards'
  // list, the estimate, and the plan each ask) and again after the budget changes
  let businessCache;
  function businessYear() {
    if (!(typeof businessOn === "function" && businessOn())) return null;
    if (!businessCache || businessCache.year !== A.year) businessCache = { year: A.year, figures: businessFigures(new Date(A.year, 0, 1), new Date(A.year, 11, 31)) };
    return businessCache.figures;
  }

  // The business's expense titles this year, each with its total and its Schedule C line: [{ title, key, total, line }]
  function expenseTitles() {
    const year = businessYear();
    if (!year) return [];
    const byTitle = new Map();
    for (const entry of year.entries.expenses || []) {
      const key = titleKey(entry.title);
      const item = byTitle.get(key) || { title: entry.title, key, total: 0, line: businessLineOf(entry.title) };
      item.total = money(item.total + entry.amount);
      byTitle.set(key, item);
    }
    return [...byTitle.values()].sort((a, b) => a.total - b.total);
  }

  // Schedule C's costs by line (positive amounts), from the expense titles' lines; meals at half. { lines: [{ id, name,
  // total }], counted, personal, unpicked }
  function scheduleCLines() {
    const totals = new Map();
    let unpicked = 0;
    let personal = 0;
    for (const item of expenseTitles()) {
      const cost = -item.total;
      if (!item.line) unpicked = money(unpicked + cost);
      else if (item.line === "personal") personal = money(personal + cost);
      else totals.set(item.line, money((totals.get(item.line) || 0) + cost));
    }
    const lines = SCHEDULE_C_LINES.filter(line => totals.has(line.id)).map(line => ({ id: line.id, line: line.line || line.id, name: line.name, total: totals.get(line.id) }));
    const counted = money(lines.reduce((sum, line) => sum + (line.id === "24b" ? line.total / 2 : line.total), 0) + unpicked);
    return { lines, counted, personal, unpicked };
  }

  //#endregion

  // =====================================================================
  // #region THE ESTIMATE
  // =====================================================================
  // The filing status the answers make: single, mfj, mfs, hoh, or qss. A married person filing separately who lived
  // apart from their spouse the last six months, keeping up a home for their child, is "considered unmarried": head of
  // household.
  function filingStatus() {
    return withShowing(() => {
      if (married()) {
        if (v().joint !== "separate") return "mfj";
        return yes("livedApart") ? "hoh" : "mfs";
      }
      if (yes("widowed")) return "qss";
      if (yes("head")) return "hoh";
      return "single";
    });
  }
  const STATUS_NAMES = { single: "Single", mfj: "Married filing jointly", mfs: "Married filing separately", hoh: "Head of household", qss: "Qualifying surviving spouse" };

  // Tax on taxable income by a bracket table ([[at least, percent], ...])
  function bracketTax(brackets, income) {
    let tax = 0;
    for (let i = 0; i < brackets.length; i++) {
      const [from, percent] = brackets[i];
      const to = i + 1 < brackets.length ? brackets[i + 1][0] : Infinity;
      if (income > from) tax += (Math.min(income, to) - from) * percent / 100;
    }
    return tax;
  }

  // A phase-out's cut: cut for each $1,000 (or part of one, up: true) the income is past where it starts. Schedule 1-A
  // counts whole thousands for tips and overtime, and any part of one for car loan interest and the Child Tax Credit.
  const cutPer1000 = (over, cut, up) => cut * (up ? Math.ceil(Math.max(0, over) / 1000) : Math.floor(Math.max(0, over) / 1000));
  // How much of something is left at an income phased out evenly from one amount to another (1 before it starts, 0 past)
  const phasedLeft = (income, from, to) => Math.max(0, Math.min(1, (to - income) / (to - from)));

  // The earned income credit for an income, by its row of the year's table ([earned income amount, most, phase-out from
  // (others), ends (others), from (joint), ends (joint)]): rising with earned income to its most, then falling to 0
  function eitcFor(income, row, joint) {
    const [earnedAmount, most, fromOther, endOther, fromJoint, endJoint] = row;
    const from = joint ? fromJoint : fromOther;
    const end = joint ? endJoint : endOther;
    return Math.max(0, Math.min(most, income * most / earnedAmount) - Math.max(0, income - from) * most / (end - from));
  }

  // A federal (and rough state) estimate from the answers that show: { lines: [[words, amount]], tax, payments, result (a
  // refund above $0, owed below), state, leftOut: [words], unproven: [words], ... }. Every figure rounds to the cent, and
  // the page always calls it an estimate.
  function estimateTaxes() {
    const estimate = withShowing(estimateNow);
    estimate.unproven = unprovenIn(estimate);
    return estimate;
  }

  // The estimate worked out a second way, from the lines it shows: the income lines add up to the adjusted gross income,
  // the deductions take that to the taxable income, the tax on it (each rate's part past where it starts, counted from the
  // top down) is the income tax, the taxes add up to the total, and the payments less that are the result. What doesn't
  // agree, in words ([] when it all does): an estimate that isn't proved is never shown.
  function unprovenIn(estimate) {
    const F = figures();
    const { lines, table, ordinary, taxable, agi, incomeTax, totalTax, payments, result, itemizedCut } = estimate;
    const at = (start) => lines.findIndex(([words]) => words.startsWith(start));
    const between = (from, to) => lines.slice(at(from) + 1, at(to)).reduce((sum, [, amount]) => sum + amount, 0);
    const wrong = [];
    const agree = (words, one, other) => { if (!(Number.isFinite(one) && Number.isFinite(other) && Math.abs(one - other) <= 0.05)) wrong.push(words); };
    if (!lines.every(([words, amount], i) => (i === 0 ? typeof amount === "string" : Number.isFinite(amount)) && words)) return ["a line that isn't an amount"];
    agree("the adjusted gross income", between("Filing status", "Adjusted gross income"), agi);
    agree("the taxable income", Math.max(0, agi + between("Adjusted gross income", "Taxable income") - itemizedCut) + itemizedCut, taxable);
    // (Ordinary income through the brackets by each rate's rise over the last, then what's taxed at capital gains rates on
    // top; or all of it through the brackets, when that's less)
    const [zeroTop, fifteenTop] = F.capitalGains[table];
    const byRises = (income) => F.brackets[table].reduce((sum, [from, percent], i, all) => sum + Math.max(0, income - from) * (percent - (i ? all[i - 1][1] : 0)) / 100, 0);
    const past = (top) => Math.max(0, taxable - Math.max(ordinary, top));
    agree("the income tax", Math.min(byRises(ordinary) + past(zeroTop) * 0.15 + past(fifteenTop) * 0.05, byRises(taxable)), incomeTax);
    if (!(ordinary >= 0 && ordinary <= taxable && incomeTax >= 0 && incomeTax <= taxable * 0.37 + 0.05)) wrong.push("the income tax");
    agree("the total tax", between("Taxable income", "Total tax"), totalTax);
    agree("the refund or what's owed", lines.slice(at("Total tax") + 1).reduce((sum, [, amount]) => sum + amount, 0) - totalTax, result);
    agree("the payments", payments - totalTax, result);
    return [...new Set(wrong)];
  }
  // (estimateTaxes's work, with only the answers that show)
  function estimateNow() {
    const F = figures();
    const status = filingStatus();
    const table = status === "qss" ? "mfj" : status;
    // (A qualifying surviving spouse uses the joint return's brackets and standard deduction, but every other limit is
    // a single person's: the credits' and deductions' phase-outs, the extra Medicare tax, Social Security's)
    const joint = status === "mfj";
    const mfs = status === "mfs";
    const leftOut = [
      "the saver's credit, the premium tax credit (a 1095-A's: it can add tax or a refund), and the rarer credits",
      "the IRA deduction's limits with a retirement plan at work (the estimate counts IRA contributions up to the most anyone 50 or older could put in)",
      "the alternative minimum tax",
      "self-employed health insurance and retirement plans, and rental losses' limits",
      "how your income splits between states, if you lived or worked in more than one, and income earned abroad's exclusion or credit",
      "a child's investment income taxed at your rate (Form 8615), and the exceptions to the added taxes on early payouts"
    ];
    // Social Security numbers valid for work: the filer's, and a joint return's spouse's (not sure counts as yes)
    const ssnFiler = !["itin", "none"].includes(v().ssn);
    const ssnSpouse = joint ? !["itin", "none"].includes(v().spouseSsn) : true;
    const ssnCount = (ssnFiler ? 1 : 0) + (joint && ssnSpouse ? 1 : 0);
    // (The Child Tax Credit and the education credits need one for the filer, or for at least one of a married couple
    // filing together)
    const creditSsn = joint ? ssnCount > 0 : ssnFiler;
    // W-2s: each person's own (on any other return, every W-2 is the filer's)
    const whose = (w2) => (joint && w2.whose === "spouse" ? "spouse" : "you");
    const personW2s = (who) => w2s().filter(w2 => whose(w2) === who);
    const sum = (list, key) => money(list.reduce((total, w2) => total + (w2[key] || 0), 0));
    if (w2s().some(w2 => w2.missing)) leftOut.push("the W-2s you're still waiting for, past what you typed from your last pay stubs");

    // Income
    // (Tips not in a W-2's box 1 are wages too, with Social Security and Medicare owed on them: Form 4137)
    const wages = money(w2Total("box1") + amount("tips"));
    const business = businessYear();
    let bizIncome = 0;
    let bizCosts = 0;
    if (onSchedC()) {
      if (business) {
        bizIncome = business.revenue;
        bizCosts = scheduleCLines().counted;
      } else {
        bizIncome = amount("bizIncome");
        bizCosts = amount("bizExpenses");
      }
      bizIncome = money(bizIncome + amount("noFormWork"));
      bizCosts = money(bizCosts + businessMiles(F).cost);
      // (Answers from before the question was asked, or left unanswered)
      if (F.mileageLater && amount("miles") > 0 && typeof v().milesLater !== "number") leftOut.push(`the higher mileage rate from ${F.mileageLater.from} on (it isn't answered how many of the miles were from then, so all are counted at ${centsOf(F.mileage)} cents)`);
      const beforeOffice = bizIncome - bizCosts;
      bizCosts = money(bizCosts + Math.min(Math.max(0, beforeOffice), Math.min(amount("office"), F.homeOffice.mostFeet) * F.homeOffice.perFoot));
    }
    // (Work with no form is a Schedule C of its own when the business itself isn't on one)
    if (!onSchedC() && amount("noFormWork") > 0) bizIncome = amount("noFormWork");
    if (business && business.assetsBought > 0) leftOut.push("depreciation (or a section 179 deduction) for what the business bought");
    const hasScheduleC = onSchedC() || amount("noFormWork") > 0;
    const scheduleC = hasScheduleC ? money(bizIncome - bizCosts) : 0;
    const farm = has("situations", "farm") ? amount("farmNet") : 0;
    const share = ["partnership", "scorp"].includes(bizKind()) ? amount("share") : 0;
    const partnerShare = bizKind() === "partnership" ? share : 0;
    const scorpShare = bizKind() === "scorp" ? share : 0;
    // (The filer's own: a business, a farm, a partnership's share)
    const seEarnings = scheduleC + farm + partnerShare;
    if (seEarnings + scorpShare < -250000) leftOut.push("the limit on very large business losses (Form 461: what's past it waits for the next year)");
    // Self-employment tax (Schedule SE): Social Security's part only up to the wage base less the filer's own W-2 wages
    const ss = F.socialSecurity;
    let seTax = 0;
    const seBase = seEarnings > 0 ? seEarnings * ss.seShare / 100 : 0;
    if (seBase >= 400) {
      const roomUnderBase = Math.max(0, ss.wageBase - sum(personW2s("you"), "box3") - amount("tips"));
      seTax = money(Math.min(seBase, roomUnderBase) * ss.rate / 100 + seBase * ss.medicare / 100);
    }
    const halfSe = money(seTax / 2);
    // Earned income (the credits', and a dependent's standard deduction's): wages, and self-employment less half its tax.
    // A loss from self-employment comes off the wages (Form 2441's instructions, and the credits' own worksheets)
    const earnedOf = (pay) => Math.max(0, money(pay + seEarnings - halfSe));
    const earned = earnedOf(wages);
    if (joint && amount("educatorCost") > F.educator) leftOut.push(`whether both of you teach (each takes off up to ${dollars(F.educator)}; the estimate counts both)`);
    if (amount("hsa") > F.hsa.self) leftOut.push(`an HSA's smaller most with self-only coverage (${dollars(F.hsa.self)}, and ${dollars(F.hsa.catchUp)} more from 55)`);
    if (joint && seBase >= 400) leftOut.push("each spouse's own Schedule SE on a joint return (the estimate counts the self-employment as yours, against your own W-2s' Social Security wages)");
    // Things sold: short-term gains at ordinary rates; the net long-term gain (past any short-term loss), and a main home's
    // gain past its exclusion, at capital gains rates; a net loss up to its limit
    const shortGains = amount("shortGains");
    const homeTaxable = has("forms", "s") ? Math.max(0, amount("homeGain") - (yes("homeMain") ? (joint ? F.homeSale.mostMfj : F.homeSale.most) : 0)) : 0;
    const longGains = amount("longGains") + homeTaxable;
    const netGain = shortGains + longGains;
    const gainsCounted = Math.max(-(mfs ? F.capitalLoss / 2 : F.capitalLoss), netGain);
    const netCapitalGain = Math.max(0, Math.min(longGains + Math.min(0, shortGains), netGain));
    const rental = has("situations", "rental") ? amount("rentalNet") : 0;
    const alimonyIn = has("situations", "alimony") ? amount("alimonyIn") : 0;
    const otherIncome = money(amount("interest") + amount("dividends") + gainsCounted + amount("retirement") + amount("unemployment") + amount("gambling") + amount("miscIncome") + amount("k1Income") + amount("canceledDebt") + amount("hsaOut") + amount("q529") + amount("noFormOther") + markedIncome() + rental + alimonyIn + scorpShare);
    const beforeBenefits = money(wages + scheduleC + farm + partnerShare + otherIncome);
    // Adjustments (Schedule 1), all but student loan interest's (which goes by the income after them)
    const people = joint ? 2 : 1;
    // (IRA contributions count only up to the pay they come from: wages, self-employment less half its tax, and alimony)
    const compensation = Math.max(0, wages + Math.max(0, seEarnings - halfSe) + alimonyIn);
    const ira = Math.min(amount("ira"), people * (F.ira.most + F.ira.catchUp), compensation);
    const hsa = Math.min(amount("hsa"), F.hsa.family + people * F.hsa.catchUp);
    const educator = Math.min(amount("educatorCost"), people * F.educator);
    const alimonyOut = has("situations", "alimony") ? amount("alimonyOut") : 0;
    const adjustmentsFirst = money(halfSe + ira + hsa + educator + alimonyOut);
    // Social Security benefits: the part that's taxed (a separate return of spouses who lived together: up to 85% from the
    // first dollar)
    let benefitsTaxed = 0;
    const benefits = amount("benefits");
    if (benefits > 0) {
      const provisional = beforeBenefits - adjustmentsFirst + benefits / 2;
      const first = mfs ? 0 : F.benefits.first[joint ? 1 : 0];
      const second = mfs ? 0 : F.benefits.second[joint ? 1 : 0];
      if (provisional > first) {
        benefitsTaxed = provisional <= second
          ? Math.min(benefits / 2, (provisional - first) / 2)
          : Math.min(benefits * 0.85, (provisional - second) * 0.85 + Math.min(benefits / 2, (second - first) / 2));
      }
      benefitsTaxed = money(benefitsTaxed);
      if (mfs) leftOut.push("Social Security for a married person filing separately who lived apart from their spouse all year (the estimate taxes it as if you lived together)");
      leftOut.push("tax-exempt interest (a 1099-INT's box 8), which can make more of Social Security taxed");
    }
    const totalIncome = money(beforeBenefits + benefitsTaxed);
    // Student loan interest: phased out by the income after the other adjustments; never on a separate return, or for
    // someone who can be claimed as a dependent
    const loans = F.studentLoan;
    const studentLoan = mfs || yes("claimed") ? 0 : money(Math.min(amount("studentLoan"), loans.most) * phasedLeft(totalIncome - adjustmentsFirst, joint ? loans.fromMfj : loans.from, joint ? loans.toMfj : loans.to));
    const adjustments = money(adjustmentsFirst + studentLoan);
    const agi = money(totalIncome - adjustments);
    // The deduction
    const aged = Math.min(amount("age65"), joint ? 2 : 1);
    const blind = Math.min(amount("blind"), joint ? 2 : 1);
    const unmarried = status === "single" || status === "hoh";
    // (Someone claimed as a dependent: the smaller basic amount, then the 65-or-older and blind amounts on top. Earned
    // income counts all self-employment, a partnership share's too, less half its tax)
    let basic = F.standard[table];
    if (yes("claimed")) basic = Math.min(basic, Math.max(F.dependentStandard.least, earned + F.dependentStandard.earnedPlus));
    const standard = money(basic + (aged + blind) * (unmarried ? F.agedOrBlind.unmarried : F.agedOrBlind.married));
    const salt = F.salt;
    // (On a separate return, half of what's left after the whole limit shrinks: Schedule A's worksheet)
    const saltCap = Math.max(salt.floor, salt.cap - salt.cut * Math.max(0, agi - (mfs ? salt.fromMfs : salt.from))) / (mfs ? 2 : 1);
    // (Itemizers' gifts to charity count past 0.5% of income; gambling losses at 90%, up to the winnings)
    const charityItemized = Math.max(0, amount("charity") + amount("charityGoods") - agi * F.charityFloor / 100);
    const gamblingLosses = Math.min(amount("gambling"), amount("gamblingLosses") * F.gamblingLosses / 100);
    // (Mortgage insurance shrinks a tenth for each $1,000 of income past its start, or part of one: half those amounts on
    // a separate return. A teacher's costs past what comes off income are itemized)
    const mi = F.mortgageInsurance;
    const insuranceCut = Math.min(100, Math.ceil(Math.max(0, agi - (mfs ? mi.fromMfs : mi.from)) / (mfs ? mi.stepMfs : mi.step)) * mi.cutPerStep);
    const insurance = amount("mortgageInsurance") * (100 - insuranceCut) / 100;
    if (amount("mortgage") > 0 && insuranceCut > 0 && typeof v().mortgageInsurance !== "number") leftOut.push("whether your mortgage interest has mortgage insurance in it, which counts less at your income (it's a question of its own now)");
    const educatorItemized = amount("educatorCost") - educator;
    const itemized = money(amount("mortgage") + insurance + Math.min(amount("salt"), saltCap) + charityItemized + Math.max(0, amount("medical") - agi * 0.075) + gamblingLosses + educatorItemized);
    // (Gifts of money to charity count without itemizing too, up to their most)
    const charityIfNot = Math.min(amount("charity"), joint ? F.charityNoItemize.mfj : F.charityNoItemize.single);
    // Schedule 1-A (tips, overtime, and 65 and older need a Social Security number, and married people file jointly to
    // take them; car loan interest needs neither)
    const canSchedule1A = !mfs && ssnCount > 0;
    const seniors = canSchedule1A ? Math.min(aged, ssnCount) : 0;
    const tipsAmount = (w2Code("TP") + amount("tips")) * (yes("tipJob") ? 1 : 0);
    const overtimeAmount = w2Code("TT") + amount("overtime");
    // (Each one 65 or older needs their own number: with one of a couple 65 or older and one number, which one isn't asked)
    if (canSchedule1A && joint && ssnCount === 1 && tipsAmount + overtimeAmount > 0) leftOut.push("whether the tips or overtime are the pay of the one with a Social Security number valid for work (only theirs count)");
    if (canSchedule1A && joint && ssnCount === 1 && aged === 1) leftOut.push("whether the one of you 65 or older is the one with a Social Security number valid for work (the estimate takes the senior deduction as if they are)");
    const senior = seniors * Math.max(0, F.senior.amount - F.senior.cut * Math.max(0, agi - (joint ? F.senior.fromMfj : F.senior.from)));
    const tips = canSchedule1A ? Math.max(0, Math.min(tipsAmount, F.tips.most) - cutPer1000(agi - (joint ? F.tips.fromMfj : F.tips.from), F.tips.cutPer1000, false)) : 0;
    const overtime = canSchedule1A ? Math.max(0, Math.min(overtimeAmount, joint ? F.overtime.mostMfj : F.overtime.most) - cutPer1000(agi - (joint ? F.overtime.fromMfj : F.overtime.from), F.overtime.cutPer1000, false)) : 0;
    const carLoan = Math.max(0, Math.min(amount("carLoan"), F.carLoan.most) - cutPer1000(agi - (joint ? F.carLoan.fromMfj : F.carLoan.from), F.carLoan.cutPer1000, true));
    const schedule1A = money(senior + tips + overtime + carLoan);
    // Qualified business income (Form 8995): every business's together, so one's loss comes off another's profit
    const qbiIncome = Math.max(0, scheduleC + farm + share - halfSe);
    const preferential = Math.max(0, amount("qualified")) + netCapitalGain;
    const topStart = F.brackets[table][F.brackets[table].length - 1][0];
    // The rest of the way to taxable income, itemizing or not. In the 37% bracket, itemized deductions save at most
    // 35%: they're cut by 2/37 of the smaller of themselves and how far the taxable income with them added back reaches
    // past the bracket's start. That's AGI less the other deductions, not the taxable income held at $0: deductions past
    // the income never put it in the 37% bracket
    const toTaxable = (itemize) => {
      const deduction = itemize ? itemized : standard;
      const charityNoItemize = itemize ? 0 : charityIfNot;
      const beforeQbi = Math.max(0, agi - deduction - charityNoItemize - schedule1A);
      let qbi = 0;
      if (qbiIncome > 0) {
        qbi = Math.min(qbiIncome * F.qbi.percent / 100, Math.max(0, beforeQbi - preferential) * F.qbi.percent / 100);
        if (qbiIncome >= F.qbi.leastQbi) qbi = Math.max(qbi, Math.min(F.qbi.least, beforeQbi));
      }
      qbi = money(qbi);
      const itemizedCut = itemize ? money(2 / 37 * Math.min(itemized, Math.max(0, agi - schedule1A - qbi - topStart))) : 0;
      return { deduction, charityNoItemize, beforeQbi, qbi, itemizedCut, taxable: money(money(Math.max(0, beforeQbi - qbi)) + itemizedCut) };
    };
    // (Itemizing only when it leaves less taxable income than the standard deduction with the gifts to charity, the
    // 37% bracket's cut counted against it)
    const notItemized = toTaxable(false);
    const asItemized = itemized > standard ? toTaxable(true) : null;
    const itemizing = !!asItemized && asItemized.taxable < notItemized.taxable;
    const { deduction, charityNoItemize, beforeQbi, qbi, itemizedCut, taxable } = itemizing ? asItemized : notItemized;
    if (itemizing && amount("mortgage") > 0) leftOut.push("mortgage interest's limit on big loans (past $750,000, or $1,000,000 from before December 16, 2017)");
    if (itemizing && amount("charity") + amount("charityGoods") > agi * 0.3) leftOut.push("charity's limits by income (gifts of money count up to 60% of it, and other gifts less)");
    if (longGains > 0) leftOut.push("the 25% and 28% rates on some long-term gains (a rental's depreciation, gold, and other collectibles)");
    if (rental > 0) leftOut.push("the qualified business income deduction on a rental, when it's run like a business");
    // (For the plan, when it doesn't itemize: the cut itemizing would have had)
    const cutIfItemized = asItemized && !itemizing ? asItemized.itemizedCut : 0;
    if (mfs && !itemizing) leftOut.push("on separate returns, if your spouse itemizes you must too (the estimate takes the standard deduction)");
    if (qbiIncome > 0 && beforeQbi > (joint ? F.qbi.thresholdMfj : mfs ? F.qbi.thresholdMfs : F.qbi.threshold)) leftOut.push("the qualified business income deduction's limits past its income threshold (the estimate takes the full 20%)");
    // The tax: qualified dividends and net capital gain at their own rates
    const pref = Math.min(taxable, preferential);
    const ordinary = taxable - pref;
    const [zeroTop, fifteenTop] = F.capitalGains[table];
    const zeroPart = Math.max(0, Math.min(taxable, zeroTop) - ordinary);
    const fifteenPart = Math.min(pref - zeroPart, Math.max(0, Math.min(taxable, fifteenTop) - Math.max(ordinary, zeroTop)));
    const twentyPart = Math.max(0, pref - zeroPart - fifteenPart);
    // (Never more than the ordinary rates on all of it: where the 12% bracket reaches past the 0% rate's end, they take
    // less than 15%. The Qualified Dividends and Capital Gain Tax Worksheet's last line)
    const incomeTax = money(Math.min(bracketTax(F.brackets[table], ordinary) + fifteenPart * 0.15 + twentyPart * 0.2, bracketTax(F.brackets[table], taxable)));
    // Credits. The Child Tax Credit needs a Social Security number for the filer (for at least one of a married couple
    // filing together) and for each child; a child without one brings the credit for other dependents instead.
    const cc = F.childCredit;
    const kids = amount("kids");
    const kidsWithSsn = creditSsn && yes("kidsSsn") ? kids : 0;
    const otherDependents = amount("olderKids") + amount("otherDeps") + (kids - kidsWithSsn);
    const childCreditMost = kidsWithSsn * cc.perChild + otherDependents * cc.other;
    const childCredit = Math.max(0, childCreditMost - cutPer1000(agi - (joint ? cc.fromMfj : cc.from), cc.cutPer1000, true));
    // The child and dependent care credit (not on a separate return, unless "considered unmarried": head of household)
    let careCredit = 0;
    if (yes("childCare") && !mfs) {
      const cr = F.careCredit;
      // (Dependent care benefits from work, W-2 box 10, come off the costs, and off the most that counts: Form 2441, Part III)
      // Costs count up to what was earned: on a joint return, by the one who earned less (self-employment counts as the
      // filer's, as it does above)
      const spouseEarned = joint ? sum(personW2s("spouse"), "box1") : 0;
      const lowerEarned = joint ? Math.min(earnedOf(wages - spouseEarned), spouseEarned) : earned;
      const costs = Math.max(0, Math.min(amount("careCost") - w2Total("box10"), (amount("careKids") > 1 ? cr.moreCost : cr.oneCost) - w2Total("box10"), lowerEarned));
      if (w2Total("box10") > amount("careCost")) leftOut.push("the dependent care money from work (W-2 box 10) past what the care cost, which is taxed like wages");
      if (joint) leftOut.push(`the care credit's rules for a couple: costs count only up to what the one who earned less made${lowerEarned > 0 ? "" : ", and by your answers one of you had no pay, so the estimate gives no credit"}${seEarnings ? " (the self-employment counts as yours; if it's your spouse's, this changes)" : ""}. A full-time student, or someone who can't care for themselves, counts as earning some each month`);
      let percent = cr.top - Math.ceil(Math.max(0, agi - cr.firstFrom) / cr.firstStep);
      percent = Math.max(cr.middle, percent);
      const secondFrom = joint ? cr.secondFromMfj : cr.secondFrom;
      if (agi > secondFrom) percent = Math.max(cr.bottom, cr.middle - Math.ceil((agi - secondFrom) / (joint ? cr.secondStepMfj : cr.secondStep)));
      careCredit = money(costs * percent / 100);
    }
    // Education credits (Form 8863; not on a separate return, nor without a Social Security number, creditSsn; and only
    // the one who claims a dependent student takes them, so not someone who can be claimed): the American opportunity
    // credit for each student, 40% of it paid even past the tax, and the lifetime learning credit
    let aotc = 0;
    let llc = 0;
    if (has("forms", "tuition") && !mfs && creditSsn && !yes("claimed")) {
      const ed = F.education;
      const left = phasedLeft(agi, joint ? ed.fromMfj : ed.from, joint ? ed.toMfj : ed.to);
      const students = amount("aotcStudents");
      if (students > 0) {
        const each = amount("aotcCost") / students;
        aotc = money(students * (Math.min(ed.aotcFirst, each) + 0.25 * Math.min(ed.aotcSecond, Math.max(0, each - ed.aotcFirst))) * left);
      }
      llc = money(Math.min(amount("llcCost"), ed.llcCost) * ed.llcPercent / 100 * left);
    }
    const aotcRefundable = money(aotc * F.education.aotcRefundable / 100);
    // Nonrefundable credits, in the 1040's order: the care and education credits, then the Child Tax Credit and the
    // credit for other dependents with what tax is left
    const otherCredits = careCredit + (aotc - aotcRefundable) + llc;
    const otherUsed = Math.min(incomeTax, otherCredits);
    const childUsed = Math.min(incomeTax - otherUsed, childCredit);
    const nonrefundable = money(otherUsed + childUsed);
    // The earned income credit (needs Social Security numbers for everyone on the return and each child counted; not
    // for someone claimed as a dependent; not on a separate return unless they lived apart). Worked out on earned
    // income, and on AGI when that's past the phase-out's start, the smaller.
    let eitc = 0;
    // (Its investment income: interest, dividends, gains, and a rental's and K-1s' together, with no loss of either kind
    // taken off the rest: Publication 596, Worksheet 1)
    const investment = Math.max(0, amount("interest") + amount("dividends") + Math.max(0, netGain) + Math.max(0, rental + amount("k1Income")));
    const eitcChildren = Math.min((yes("kidsSsn") ? kids : 0) + amount("olderKids"), 3);
    const separatedOk = !mfs || yes("livedApart");
    if (separatedOk && !yes("claimed") && ssnFiler && ssnSpouse && investment <= F.eitcInvestment && earned > 0 && (eitcChildren > 0 || yes("earnerAge"))) {
      const row = F.eitc[eitcChildren];
      const from = joint ? row[4] : row[2];
      eitc = money(agi > from ? Math.min(eitcFor(earned, row, joint), eitcFor(agi, row, joint)) : eitcFor(earned, row, joint));
    }
    // Other taxes: household employment (Schedule H: Social Security and Medicare on the ones paid enough, unemployment
    // tax on each one's first $7,000), the extra 0.9% Medicare, tips not in a W-2's box 1, early payouts, investment income
    const hh = F.household;
    let householdTax = 0;
    if (v().householdControl === "me") {
      householdTax += amount("householdFica") * hh.ficaRate / 100;
      // (More in a credit reduction state, by the year's table)
      if (yes("householdQuarter")) householdTax += Math.min(amount("householdTotal"), hh.futaWage * Math.max(1, amount("householdCount"))) * (hh.futaRate + (hh.futaCut[v().homeState] || 0)) / 100;
      if (yes("householdQuarter") && !v().homeState) leftOut.push(`a higher federal unemployment tax in a state that hasn't repaid its federal loan (for ${A.year}: ${Object.keys(hh.futaCut).map(code => Calendars.STATE_TABLES[code].name).join(", ")})`);
    }
    householdTax = money(householdTax);
    const extraFrom = mfs ? ss.extraFromMfs : joint ? ss.extraFromMfj : ss.extraFrom;
    // (Self-employment too small for its own tax, under $400, doesn't count toward it: Form 8959)
    const extraMedicare = money(Math.max(0, w2Total("box5") + amount("tips") + (seBase >= 400 ? seBase : 0) - extraFrom) * ss.extraMedicare / 100);
    const tipsTax = money(Math.min(amount("tips"), Math.max(0, ss.wageBase - sum(personW2s("you"), "box3"))) * 6.2 / 100 + amount("tips") * 1.45 / 100);
    const payoutTax = money((amount("earlyRetirement") + amount("q529")) * F.earlyPayout / 100 + (aged > 0 ? 0 : amount("hsaOut") * F.hsaPayout / 100));
    const niitFrom = mfs ? F.niit.fromMfs : joint || status === "qss" ? F.niit.fromMfj : F.niit.from;
    // (Its investment income has the losses that lowered income in it too: Form 8960, lines 1 to 8)
    const netInvestment = Math.max(0, amount("interest") + amount("dividends") + gainsCounted + rental + amount("k1Income"));
    const niit = money(Math.min(netInvestment, Math.max(0, agi - niitFrom)) * F.niit.rate / 100);
    const totalTax = money(Math.max(0, incomeTax - nonrefundable) + seTax + householdTax + extraMedicare + tipsTax + payoutTax + niit);
    // Payments. Social Security withheld past its most is each person's own, from two or more employers: what one employer
    // took past the most is that employer's to give back.
    const mostWithheld = money(ss.wageBase * 6.2 / 100);
    const excessSocialSecurity = money(["you", "spouse"].reduce((total, who) =>
      total + Math.max(0, personW2s(who).reduce((taken, w2) => taken + Math.min(w2.box4 || 0, mostWithheld), 0) - mostWithheld), 0));
    // The additional child tax credit (Schedule 8812): what's left of the credit, up to the refundable most for each child
    // with a Social Security number, and 15% of earned income past $2,500; or with three or more of them, the Social
    // Security and Medicare taxes paid (withheld, half of self-employment's, and tips') past the earned income credit,
    // when that's more (Part II-B)
    const byEarned = Math.max(0, earned - cc.earnedFrom) * cc.earnedPercent / 100;
    const byPayroll = kidsWithSsn >= 3 ? w2Total("box4") + w2Total("box6") + halfSe + tipsTax - eitc - excessSocialSecurity : 0;
    const additionalChild = money(Math.min(Math.max(0, childCredit - childUsed), kidsWithSsn * cc.refundable, Math.max(byEarned, byPayroll)));
    // (From 2026, what these credits pay past the tax goes only to some: Schedule 3-A. Bob never asks about citizenship)
    const paidPast = money(additionalChild + aotcRefundable + eitc);
    if (paidPast > 0) leftOut.push(`who can be paid credits past their tax (${formatMoney(paidPast)} here): from 2026, only a U.S. citizen or national, or a "qualified alien" (such as a green card holder, a refugee, or someone granted asylum), or someone filing jointly with one (Schedule 3-A)`);
    const medicareWithheldExtra = money(Math.max(0, w2Total("box6") - w2Total("box5") * 1.45 / 100));
    const paid = money(w2Total("box2") + amount("formWithheld") + amount("estimates") + amount("lastRefund") + excessSocialSecurity + medicareWithheldExtra);
    const payments = money(paid + additionalChild + aotcRefundable + eitc);
    const result = money(payments - totalTax);
    // The state, roughly: the state's own brackets, deduction, and personal credits on this income (Calendars.js
    // yearStateTax)
    let state = null;
    const code = v().homeState;
    if (code && typeof Calendars !== "undefined" && Calendars.yearStateTax) {
      const worked = Calendars.yearStateTax(code, { income: agi, married: joint, dependents: kids + amount("olderKids") + amount("otherDeps"), kids, benefits: benefitsTaxed, federalTax: incomeTax, year: A.year });
      if (worked) {
        const withheld = money(w2s().reduce((total, w2) => total + w2.states.filter(item => item.state === code).reduce((part, item) => part + item.tax, 0), 0));
        state = { code, name: Calendars.STATE_TABLES[code]?.name || code, tax: worked.tax, withheld, result: money(withheld - worked.tax), none: worked.none, county: worked.county };
      }
    }
    // Who needs to file (IRS Publication 501): gross income (a business's receipts, not its profit, gains before losses,
    // and all of a main home's gain, even what's left out of income) at least the filing threshold: the standard deduction with the 65-or-older amounts but not blindness's, or
    // $5 on a separate return; for a dependent, past their own smaller standard deduction, blindness's amount too (the
    // IRS's own gross income test for a dependent, and unearned income past its least comes out past it too). Or $400 of
    // self-employment, a tax of the return's own (self-employment, household, tips not in a W-2's box 1, the extra
    // Medicare tax, investment income's, early payouts), money out of an HSA, or a Marketplace plan.
    const grossIncome = totalIncome + Math.max(0, -gainsCounted) + (hasScheduleC ? Math.max(0, bizIncome) - scheduleC : 0) + (has("forms", "s") ? amount("homeGain") - homeTaxable : 0);
    const filingThreshold = mfs ? 5 : basic + aged * (unmarried ? F.agedOrBlind.unmarried : F.agedOrBlind.married);
    const overThreshold = yes("claimed") ? grossIncome > standard : grossIncome >= filingThreshold;
    const mustFile = overThreshold || seBase >= 400 || householdTax > 0 || tipsTax > 0 || extraMedicare > 0 || niit > 0 || payoutTax > 0 || has("forms", "sa") || has("forms", "marketplace");
    const lines = [
      ["Filing status", STATUS_NAMES[status]],
      [amount("tips") ? "Wages (your W-2s' box 1, and tips not in it)" : "Wages (your W-2s' box 1)", wages],
      ...(hasScheduleC ? [["Business profit (Schedule C)", scheduleC]] : []),
      ...(farm ? [["Farm profit (Schedule F)", farm]] : []),
      ...(share ? [["Your share of the business (K-1)", share]] : []),
      // (An S corporation's share has its own line above)
      ...(otherIncome - scorpShare ? [["Other income (interest, dividends, gains, and the rest)", money(otherIncome - scorpShare)]] : []),
      ...(benefitsTaxed ? [["Social Security benefits that are taxed", benefitsTaxed]] : []),
      ["Adjustments (Schedule 1)", -adjustments],
      ["Adjusted gross income", agi],
      [itemizing ? "Itemized deductions (Schedule A)" : "Standard deduction", -deduction],
      ...(charityNoItemize ? [["Gifts of money to charity (without itemizing)", -charityNoItemize]] : []),
      ...(schedule1A ? [["The new deductions (Schedule 1-A)", -schedule1A]] : []),
      ...(qbi ? [["Qualified business income deduction", -qbi]] : []),
      ...(itemizedCut ? [["Itemized deductions' cut in the 37% bracket", itemizedCut]] : []),
      ["Taxable income", taxable],
      ["Income tax", incomeTax],
      ...(nonrefundable ? [["Credits that lower the tax", -nonrefundable]] : []),
      ...(seTax ? [["Self-employment tax (Schedule SE)", seTax]] : []),
      ...(householdTax ? [["Household employment taxes (Schedule H)", householdTax]] : []),
      ...(extraMedicare ? [["Additional Medicare tax", extraMedicare]] : []),
      ...(tipsTax ? [["Social Security and Medicare on tips not in a W-2's box 1 (Form 4137)", tipsTax]] : []),
      ...(payoutTax ? [["Added tax on early payouts (Form 5329, Form 8889)", payoutTax]] : []),
      ...(niit ? [["Net investment income tax (Form 8960)", niit]] : []),
      ["Total tax", totalTax],
      ["Withheld and paid", paid],
      ...(additionalChild ? [["Additional child tax credit (refundable)", additionalChild]] : []),
      ...(aotcRefundable ? [["American opportunity credit's refundable part", aotcRefundable]] : []),
      ...(eitc ? [["Earned income credit (refundable)", eitc]] : [])
    ];
    return { status, table, agi, taxable, ordinary, itemizedCut, totalTax, payments, result, lines, state, leftOut, itemizing, deduction, standard, itemized, charityNoItemize, cutIfItemized, educatorItemized, additionalChild, aotcRefundable, qbi, schedule1A, seTax, scheduleC, householdTax, eitc, childCredit, careCredit, incomeTax, aotc, llc, niit, payoutTax, mustFile, ssnFiler, ssnSpouse, creditSsn };
  }

  //#endregion

  // =====================================================================
  // #region THE PLAN
  // =====================================================================
  // The step-by-step plan from the answers that show: [{ title, when, items: [words], links: [[words, address]] }]
  function buildPlan(estimate) {
    return withShowing(() => planNow(estimate));
  }
  // (buildPlan's work, with only the answers that show)
  function planNow(estimate) {
    const F = figures();
    const D = F.dates;
    const steps = [];
    const status = filingStatus();
    const forms = FORMS.filter(([key]) => has("forms", key)).map(([, words]) => words.split(" (")[0]);
    const business = businessYear();
    const kind = bizKind();
    // Before the plan: someone this page doesn't fit
    if (v().resident === "no") {
      steps.push({ title: "This page doesn't fit your year", when: "", items: ["Someone who wasn't a U.S. citizen or resident all year files Form 1040-NR (or a dual-status return), with rules this page doesn't cover. Start with IRS Publication 519, or a tax professional who works with nonresidents."], links: [LINKS.pub519] });
      return steps;
    }
    // 1. Now
    const now = ["Get an Identity Protection PIN from the IRS: it keeps anyone else from filing in your name.", "Make (or sign in to) your IRS online account: its wage and income transcript lists the W-2s and 1099s sent in for you (it fills in during the spring), so nothing's missed."];
    const nowLinks = [LINKS.ipPin, LINKS.account];
    if (!estimate.ssnFiler || !estimate.ssnSpouse) {
      now.push(`${!estimate.ssnFiler && !estimate.ssnSpouse ? "Neither of you has" : !estimate.ssnFiler ? "You don't have" : "Your spouse doesn't have"} a Social Security number valid for work: file with an ITIN (Individual Taxpayer Identification Number). Without one yet, send Form W-7 with your return (an ITIN not used on a return in the last three years has to be renewed the same way). The earned income credit and the new deductions for tips, overtime, and 65 and older need a Social Security number valid for work, and the Child Tax Credit and the education credits need one for you (or, on a joint return, for one of you).`);
      nowLinks.push(LINKS.itin);
    }
    const waiting = w2s().filter(w2 => w2.missing);
    if (waiting.length) {
      now.push(`Waiting on ${waiting.length === 1 ? "a W-2" : `${waiting.length} W-2s`} (${waiting.map((w2, n) => w2.employer || `job ${n + 1}`).join(", ")}): employers send them by ${D.w2And1099}. If one hasn't come by mid-February, ask the employer, then call the IRS (800-829-1040); if it never comes, Form 4852 stands in for it, from your last pay stub. Don't file with a pay stub's numbers before trying.`);
      nowLinks.push(LINKS.f4852);
    }
    if (!estimate.mustFile) now.push(`With income this low you may not have to file at all, but file anyway if any tax was taken out (to get it back), or to get a credit that's paid past your tax (the earned income credit, the additional child tax credit, or the American opportunity credit): a refund only comes with a return.`);
    const gather = [...w2s().map((w2, n) => `your W-2 from ${w2.employer || `job ${n + 1}`}${w2.missing ? " (when it comes)" : ""}`), ...forms];
    if (amount("noFormWork") + amount("noFormOther") + markedIncome() > 0) gather.push("your own records of income with no form (deposits, app histories, a notebook)");
    if (onSchedC()) gather.push("the business's records: what it took in and every cost, with receipts" + (amount("miles") ? ", and your mileage log" : ""));
    if (has("situations", "rental")) gather.push("the rental's rent and costs, and what you paid for it (for depreciation)");
    if (yes("childCare")) gather.push("each care provider's name, address, and taxpayer ID (Form 2441 asks)");
    if (amount("carLoan")) gather.push("the car's VIN and the loan's interest statement (Form 1098-VLI)");
    if (yes("itemize")) gather.push(estimate.itemizing ? "receipts for what you'll itemize: property tax bills, charity receipts, medical bills" : "receipts for what you could itemize, in case the real amounts make itemizing better: property tax bills, charity receipts, medical bills");
    now.push(`Gather: ${gather.join("; ") || "your W-2s and any 1099s"}.`);
    if (paysEstimates() && amount("estimates") > 0) now.push(`The last estimated payment for the year is due ${D.estimate4} (Form 1040-ES).`);
    else if (paysEstimates() && estimate.result <= -1000 && today <= dayOf(D.estimate4)) {
      now.push(`You haven't paid estimated tax for the year, and the estimate says you'd owe about ${formatMoney(-estimate.result)}: a payment by ${D.estimate4} (Form 1040-ES) keeps any penalty for paying late smaller.`);
      nowLinks.push(LINKS.estimated);
    }
    steps.push({ title: "Get ready", when: "Now", items: now, links: nowLinks });
    // 2. Employers' forms
    const employer = [];
    if (yes("contractors")) employer.push(`Send a 1099-NEC to each person (not a corporation) the business paid ${dollars(F.contractor1099)} or more, and file it with the IRS, by ${D.w2And1099}. Get each one's W-9 first.`);
    const householdFica = v().householdControl === "me" && amount("householdFica") > 0;
    if (householdFica) {
      employer.push(`You're a household employer: get an EIN (Form SS-4, not your Social Security number), give each household employee you paid ${dollars(F.household.ficaFrom)} or more a W-2, and send Copy A with a W-3 to the Social Security Administration, by ${D.w2And1099}.`);
      employer.push("Register with your state for unemployment insurance (most states want it, even ones without an income tax), and ask it about new-hire reporting.");
    } else if (v().householdControl === "me" && yes("householdQuarter")) {
      employer.push("You paid enough in a quarter for federal unemployment tax (Schedule H), even though no one reached the Social Security threshold: Schedule H needs an EIN (Form SS-4, not your Social Security number), and check your state's unemployment rules too.");
    }
    if (yes("employees")) employer.push(`The business's employees get W-2s by ${D.w2And1099}; a payroll service files the rest (Forms 941 and 940, and your state's).`);
    const household = householdFica || (v().householdControl === "me" && yes("householdQuarter"));
    if (employer.length) steps.push({ title: "Forms you owe others", when: D.w2And1099, items: employer, links: [...(yes("contractors") ? [LINKS.nec] : []), ...(household || yes("employees") ? [LINKS.ein] : []), ...(household ? [LINKS.pub926] : [])] });
    // 3. A business return
    if (kind === "partnership" || kind === "scorp") {
      const formName = kind === "partnership" ? "Form 1065" : "Form 1120-S";
      steps.push({ title: `The business's own return (${formName})`, when: D.business, items: [
        `File ${formName} by ${D.business}, with a Schedule K-1 for each owner (Form 7004 gives until September 15 to file, not to pay).`,
        kind === "scorp" ? (yes("salary") ? "Your salary is on your W-2 from the corporation; the K-1 has your share of the rest." : "Owners who work in an S corporation need a reasonable salary through payroll: talk to a tax professional before you file.") : "Your K-1's share of the profit goes on your return (Schedule E), with self-employment tax for an active partner.",
        "A business return is worth a tax professional's help, especially the first year."
      ], links: [kind === "partnership" ? LINKS.f1065 : LINKS.f1120s] });
    }
    if (kind === "ccorp") steps.push({ title: "The corporation's own return", when: F.filedBy, items: [`A corporation (with a calendar tax year) files Form 1120 itself, by ${F.filedBy}. What it paid you is on your W-2, and its dividends on a 1099-DIV. A tax professional should do this one.`], links: [LINKS.forms] });
    // 4. The federal return
    const federal = [`File as: ${STATUS_NAMES[status]}${status === "hoh" && married() ? " (\"considered unmarried\": you lived apart from your spouse the last six months, keeping up a home for your child)" : ""}. ${F.formLines}`];
    const federalLinks = [LINKS.forms];
    for (const [n, w2] of w2s().entries()) federal.push(w2.missing && !w2.box1 ? `W-2 from ${w2.employer || `job ${n + 1}`}: when it comes, box 1 goes on Form 1040 line 1a and box 2 on line 25a.` : `W-2 from ${w2.employer || `job ${n + 1}`}${status === "mfj" ? (w2.whose === "spouse" ? " (your spouse's)" : " (yours)") : ""}${w2.missing ? " (from your last pay stub, until it comes)" : ""}: box 1, ${formatMoney(w2.box1)}, goes on Form 1040 line 1a; box 2, ${formatMoney(w2.box2)}, on line 25a.`);
    if (amount("tips")) federal.push(`Tips not in a W-2's box 1, ${formatMoney(amount("tips"))}: line 1c, with Form 4137 for their Social Security and Medicare tax.`);
    if (amount("interest")) federal.push(`Interest, ${formatMoney(amount("interest"))}: line 2b (Schedule B past $1,500).`);
    if (amount("dividends")) federal.push(`Dividends: ${formatMoney(amount("dividends"))} on line 3b, ${formatMoney(amount("qualified"))} of them qualified on line 3a.`);
    if (has("forms", "b") || has("forms", "s") || v().k1099What === "personal" || v().k1099What === "both") {
      federal.push(`What you sold: Form 8949 and Schedule D${has("forms", "b") ? ", with each 1099-B or 1099-DA" : ""}${has("forms", "s") ? `, and the home or land on your 1099-S${yes("homeMain") ? ` (a main home's gain up to ${dollars(status === "mfj" ? F.homeSale.mostMfj : F.homeSale.most)} is left out: IRS Publication 523)` : ""}` : ""}${v().k1099What === "personal" || v().k1099What === "both" ? ". Your own used things sold for less than you paid on your 1099-K go on Form 8949 too, so the 1099-K's total isn't taxed (a loss on them doesn't come off other income)" : ""}; then line 7a.`);
      federalLinks.push(LINKS.f8949);
      if (has("forms", "s") && yes("homeMain")) federalLinks.push(LINKS.homeSale);
    }
    if (amount("retirement")) federal.push(`Retirement payouts, ${formatMoney(amount("retirement"))} taxable: lines 4b or 5b${amount("earlyRetirement") ? `; the ${formatMoney(amount("earlyRetirement"))} taken out early adds ${F.earlyPayout}% (Form 5329, which also lists the exceptions)` : ""}.`);
    if (amount("earlyRetirement") || amount("q529")) federalLinks.push(LINKS.f5329);
    if (amount("benefits")) federal.push(`Social Security or Railroad Retirement, ${formatMoney(amount("benefits"))}: line 6a, and the taxable part (the 1040 instructions' worksheet) on 6b.`);
    if (amount("unemployment")) federal.push(`Unemployment, ${formatMoney(amount("unemployment"))}: Schedule 1, line 7.`);
    if (has("forms", "g")) federal.push("A state tax refund on your 1099-G is income only if you itemized last year and it lowered your tax (Schedule 1, line 1).");
    if (amount("gambling")) federal.push(`Gambling winnings, ${formatMoney(amount("gambling"))}: Schedule 1, line 8b. ${amount("gamblingLosses") ? `Losses come off only if you itemize: ${F.gamblingLosses}% of them, up to the winnings (Schedule A, line 17a).` : ""}`.trim());
    if (amount("miscIncome")) federal.push(`Your 1099-MISC, ${formatMoney(amount("miscIncome"))}: rent and royalties on Schedule E, prizes and other income on Schedule 1, line 8.`);
    if (amount("canceledDebt") || has("forms", "c")) { federal.push(`Canceled debt${amount("canceledDebt") ? `, ${formatMoney(amount("canceledDebt"))} taxable` : ""}: Schedule 1, line 8c; an exclusion (being insolvent, or a bankruptcy) goes on Form 982. A main home's mortgage isn't left out anymore, unless the deal was in writing before 2026.`); federalLinks.push(LINKS.f982); }
    if (has("forms", "sa")) { federal.push(`HSA or MSA money taken out: Form 8889${amount("hsaOut") ? `; the ${formatMoney(amount("hsaOut"))} not for medical costs is income${estimate.payoutTax && !(Math.min(amount("age65"), 2) > 0) ? `, with ${F.hsaPayout}% more` : ""}` : ""}.`); federalLinks.push(LINKS.f8889); }
    if (has("forms", "q")) federal.push(`529 or Coverdell money taken out${amount("q529") ? `: its taxable part, ${formatMoney(amount("q529"))}, on Schedule 1, line 8z, usually with ${F.earlyPayout}% more (Form 5329)` : ": nothing to report when it all went to qualified education (keep the receipts)"}.`);
    if (amount("noFormOther") + markedIncome() > 0) federal.push("Other income with no form: Schedule 1, line 8 (things sold for profit on Schedule D, rent on Schedule E).");
    if (onSchedC()) {
      const lines = business ? scheduleCLines() : null;
      const businessItems = [`Schedule C: ${formatMoney(business ? business.revenue + amount("noFormWork") : amount("bizIncome") + amount("noFormWork"))} taken in (line 1)${lines ? `; its costs by line: ${lines.lines.map(line => `line ${line.id === "cogs" ? "4 (cost of goods sold)" : line.line}, ${line.name}: ${formatMoney(line.total)}`).join("; ") || "pick each title's line on this page"}` : `, ${formatMoney(amount("bizExpenses"))} in costs`}.`];
      if (lines && lines.unpicked) businessItems.push(`${formatMoney(lines.unpicked)} of costs have no Schedule C line picked yet (the estimate counts them as costs).`);
      if (lines && lines.personal) businessItems.push(`${formatMoney(lines.personal)} you marked as not business expenses is left out.`);
      if (amount("miles")) {
        const { all, later, cost } = businessMiles(F);
        const raised = later ? `${centsOf(F.mileageLater.business)} cents (from ${F.mileageLater.from} on)` : "";
        const rates = later === 0 ? ` at ${centsOf(F.mileage)} cents` : later === all ? ` at ${raised}` : `, ${all - later} at ${centsOf(F.mileage)} cents and ${later} at ${raised},`;
        businessItems.push(`Car: ${all} business miles${rates} is ${formatMoney(cost)} (line 9; Part IV asks about the car). The business's part of the interest on its loan is besides that: line 16b.`);
      }
      if (amount("office")) businessItems.push(`Home office, the simple way: ${Math.min(amount("office"), F.homeOffice.mostFeet)} square feet at ${dollars(F.homeOffice.perFoot)} (line 30).`);
      businessItems.push("Then Schedule SE for self-employment tax, and Form 8995 for the qualified business income deduction (line 13b).");
      federal.push(...businessItems);
    } else if (amount("noFormWork") > 0) {
      federal.push(`Work you did for yourself with no form, ${formatMoney(amount("noFormWork"))}: a Schedule C of its own (apart from the business's return), then Schedule SE for self-employment tax.`);
    }
    if ((kind === "partnership" || kind === "scorp") && amount("share")) federal.push(`Your K-1's share of the business, ${formatMoney(amount("share"))}: Schedule E, Part II${kind === "partnership" ? ", with Schedule SE for self-employment tax as an active partner" : " (an S corporation's share has no self-employment tax)"}, and Form 8995 for the qualified business income deduction.`);
    if (has("forms", "k1") && amount("k1Income")) federal.push(`Your other K-1s, ${formatMoney(amount("k1Income"))}: Schedule E (Part II for a partnership's or S corporation's, Part III for an estate's or trust's), each box where the K-1's own instructions say.`);
    if (has("situations", "rental")) { federal.push(`Your rental${amount("rentalNet") ? `, ${formatMoney(amount("rentalNet"))}` : ""}: Schedule E, Part I, with depreciation (Form 4562). A loss has limits (the passive activity rules, Form 8582).`); federalLinks.push(LINKS.scheduleE); }
    if (has("situations", "farm")) { federal.push(`Your farm${amount("farmNet") ? `, ${formatMoney(amount("farmNet"))}` : ""}: Schedule F, then Schedule SE. A farmer who files and pays by March 1 skips the estimated payments.`); federalLinks.push(LINKS.scheduleF); }
    if (has("situations", "alimony")) federal.push(`Alimony (a divorce finalized before 2019)${amount("alimonyIn") ? `: ${formatMoney(amount("alimonyIn"))} received on Schedule 1, line 2a` : ""}${amount("alimonyOut") ? `${amount("alimonyIn") ? ";" : ":"} ${formatMoney(amount("alimonyOut"))} paid on Schedule 1, line 19a, with your ex-spouse's Social Security number` : ""}. Child support is never income or a deduction.`);
    if (has("situations", "foreign")) { federal.push("Income from abroad is taxed too: Form 2555 can leave out wages earned abroad (living there most of the year), or Form 1116 gives a credit for foreign tax paid. Foreign accounts that together passed $10,000 at any time need an FBAR (FinCEN Form 114, filed online, due with your return, extended to October 15 by itself), and larger ones Form 8938. Living abroad on the due date gives until June 15 to file."); federalLinks.push(LINKS.f2555, LINKS.fbar); }
    if (has("situations", "military")) { federal.push("Military: pay in a combat zone is left out of income (W-2 box 12 code Q shows it, and you can still count it for the earned income credit), active duty's moving costs for orders come off income (Form 3903; from 2026, the intelligence community's too), and serving in a combat zone extends your deadlines."); federalLinks.push(LINKS.military); }
    if (has("situations", "childInvest")) { federal.push(`A child's investment income past ${dollars(F.kiddie)} is taxed at your rate: Form 8615 on the child's return, or Form 8814 to put it on yours.`); federalLinks.push(LINKS.f8615); }
    if (has("situations", "disaster")) { federal.push("Losses in a declared disaster (a federal one, or from 2026 a state's): Form 4684 (and the IRS may have given your area more time to file: check its disaster relief page)."); federalLinks.push(LINKS.f4684); }
    if (has("situations", "clergy")) federal.push("Clergy: a housing allowance is left out of income tax but counted for self-employment tax on your ministry pay (Schedule SE), unless you've an approved exemption (Form 4361).");
    if (amount("formWithheld")) federal.push(`Federal tax taken out on your 1099s and other forms, ${formatMoney(amount("formWithheld"))}: line 25b.`);
    if (amount("estimates") + amount("lastRefund")) federal.push(`Estimated payments, and last year's refund put toward this year, ${formatMoney(amount("estimates") + amount("lastRefund"))}: line 26.`);
    if (estimate.householdTax) federal.push(`Schedule H: household employment taxes, about ${formatMoney(estimate.householdTax)} by the estimate, added to your return's tax.${yes("householdQuarter") && F.household.futaCut[v().homeState] ? ` (${Calendars.STATE_TABLES[v().homeState].name} hasn't repaid its federal unemployment loan, so employers there owe ${F.household.futaCut[v().homeState]}% more of each worker's first ${dollars(F.household.futaWage)} for ${A.year}.)` : ""}`);
    // (What comes off income)
    if (amount("educatorCost")) federal.push(`Classroom costs, ${formatMoney(amount("educatorCost"))}: Schedule 1, line 11, up to ${dollars(F.educator)} for each teacher${estimate.educatorItemized ? (estimate.itemizing ? `; the other ${formatMoney(estimate.educatorItemized)} on Schedule A, line 17k` : " (the rest only counts if you itemize)") : ""}.`);
    if (amount("hsa")) { federal.push(`HSA contributions you made yourself, ${formatMoney(amount("hsa"))}: Form 8889, then Schedule 1, line 13.`); if (!has("forms", "sa")) federalLinks.push(LINKS.f8889); }
    if (amount("ira")) federal.push(`Traditional IRA contributions, ${formatMoney(amount("ira"))}: Schedule 1, line 20. With a retirement plan at work, less of it may count (Form 8606 keeps track of what doesn't).`);
    if (estimate.itemizing) federal.push(`Itemize on Schedule A (${formatMoney(estimate.itemized)}, more than the ${formatMoney(estimate.standard)} standard deduction): line 12e.`);
    // (Itemized deductions past the standard deduction can still leave more taxed: say why the estimate didn't itemize)
    else if (estimate.itemized > estimate.standard) {
      const why = [estimate.charityNoItemize ? `the ${formatMoney(estimate.charityNoItemize)} of gifts to charity you can take without itemizing` : "", estimate.cutIfItemized ? `itemized deductions' cut in the 37% bracket (${formatMoney(estimate.cutIfItemized)})` : ""].filter(Boolean);
      federal.push(`Take the standard deduction: ${formatMoney(estimate.standard)}. Itemizing your ${formatMoney(estimate.itemized)} wouldn't leave less of your income taxed${why.length ? `, counting ${why.join(" and ")}` : ""}.`);
    }
    else federal.push(`Take the standard deduction: ${formatMoney(estimate.standard)}, on line 12e.`);
    if (estimate.charityNoItemize) federal.push(`Gifts of money to charity: ${formatMoney(estimate.charityNoItemize)} counts without itemizing, on line 12f (keep the receipts).`);
    if (status === "mfs") federal.push("Filing separately: if your spouse itemizes, you have to too.");
    if (estimate.lines.some(([words]) => words.startsWith("The new deductions"))) federal.push(`The new deductions, ${formatMoney(estimate.schedule1A)}, go on Schedule 1-A, then line 13a: 65 and older, tips, overtime, and car loan interest (with the VIN), whichever fit.`);
    if (amount("kids") || amount("olderKids") || amount("otherDeps")) federal.push("Children and other dependents: Schedule 8812 for the Child Tax Credit and the credit for other dependents (line 19, and line 28 for what's paid past your tax).");
    if (amount("kids")) { federal.push("A child who's a U.S. citizen born from 2025 through 2028 can get $1,000 from the government, once, in a Trump Account. It has to be asked for: Form 4547, sent with your return or online."); federalLinks.push(LINKS.f4547); }
    if (yes("childCare")) federal.push(`Child and dependent care: Form 2441, with each provider's taxpayer ID${status === "mfs" ? " (not on a separate return, unless you lived apart from your spouse the last six months)" : estimate.careCredit ? "" : status === "mfj" ? " (the credit needs earned income from each of you: wages or self-employment, unless one of you was a full-time student or couldn't care for themselves)" : " (the credit needs earned income: wages or self-employment)"}.`);
    if (estimate.eitc) federal.push("The earned income credit: the 1040 instructions' worksheet and table (Schedule EIC with children), then line 27a.");
    if (has("forms", "tuition")) {
      const notYours = status === "mfs" ? " (not on a separate return)" : yes("claimed") ? " (when someone claims you as a dependent, only they can take these credits: if no one does, you can)" : !estimate.creditSsn ? " (they need a Social Security number valid for work: yours, or one of yours on a joint return)" : "";
      federal.push(`College costs (1098-T): Form 8863${estimate.aotc || estimate.llc ? ` for the education credits (the estimate has ${formatMoney(estimate.aotc + estimate.llc)})` : " for the education credits"}${notYours}. It asks for the school's EIN (on its 1098-T), and a student who's your dependent needs a Social Security number too.`);
      federalLinks.push(LINKS.f8863);
    }
    if (estimate.eitc || estimate.additionalChild || estimate.aotcRefundable) federal.push("New for 2026, Schedule 3-A (line 32b): it goes with any return that has the earned income credit, the additional child tax credit, or the American opportunity credit's refundable part. It asks if you (or your spouse, filing jointly) are a U.S. citizen or national, or a \"qualified alien\" (such as a green card holder, a refugee, or someone granted asylum). If neither of you is, these credits can still lower your tax, but what's past it isn't paid.");
    if (has("forms", "marketplace")) { federal.push("A Marketplace plan (1095-A): Form 8962 settles the premium tax credit. You can't finish the return without it. From 2026, all of any extra that was paid ahead for you is paid back, and there's no credit with income past 400% of the federal poverty line."); federalLinks.push(LINKS.f8962); }
    if (has("forms", "studentLoan")) federal.push(yes("claimed") ? "Student loan interest can't come off your income while someone can claim you as a dependent." : status === "mfs" ? "Student loan interest can't come off your income on a separate return." : "Student loan interest: Schedule 1, line 21.");
    if (estimate.niit) federal.push(`Investment income past the net investment income tax's threshold: Form 8960 (about ${formatMoney(estimate.niit)} by the estimate).`);
    federal.push(`File by ${F.filedBy}.`);
    steps.push({ title: "Your federal return (Form 1040)", when: F.filedBy, items: federal, links: [...federalLinks, ...(onSchedC() ? [LINKS.scheduleC, LINKS.scheduleSE] : []), ...(estimate.householdTax ? [LINKS.pub926] : []), ...(yes("childCare") ? [LINKS.f2441] : []), LINKS.newDeductions] });
    // 5. The state
    const code = v().homeState;
    const stateName = code && typeof Calendars !== "undefined" ? Calendars.STATE_TABLES[code]?.name || code : "";
    const stateItems = [];
    if (code) {
      if (estimate.state && estimate.state.none) stateItems.push(`${stateName} doesn't tax wages, so there's likely no state income tax return${code === "WA" ? " (Washington taxes some large capital gains)" : ""}.`);
      else stateItems.push(`File ${stateName}'s resident return by ${F.stateDeadlines[code] || F.filedBy}.`);
      if (yes("moved") && v().movedFrom) stateItems.push(`You moved: a part-year return for ${Calendars.STATE_TABLES[v().movedFrom]?.name || v().movedFrom} too, and part-year on ${stateName}'s.`);
      if (yes("workState") && v().workStateWhich && v().workStateWhich !== code) stateItems.push(`You worked in ${Calendars.STATE_TABLES[v().workStateWhich]?.name || v().workStateWhich}: check whether it and ${stateName} agree that only your home state taxes you (then an exemption form at work is all it takes); if not, a nonresident return there, and a credit for its tax on ${stateName}'s.`);
      if (LOCAL_TAX_STATES.includes(code)) stateItems.push(LOCAL_ON_STATE_RETURN.includes(code) ? `${stateName}'s local income taxes go on the state return: check ${v().local || "your county"}'s.` : `${v().local ? `${v().local} may` : "Your city, county, or school district may"} have an income tax of its own, sometimes with its own return: check with it.`);
      if (["smllc", "partnership"].includes(kind) && v().llcState) stateItems.push(`The LLC: ${Calendars.STATE_TABLES[v().llcState]?.name || v().llcState} wants its annual report or fee${v().llcState === "CA" ? " (California's $800 minimum tax, every year)" : ""}; check its secretary of state's page.`);
      if (yes("salesTax")) stateItems.push("Sales tax: register with the state before you collect it, and file its returns on its schedule.");
    }
    if (stateItems.length) steps.push({ title: "Your state's return", when: (code && F.stateDeadlines[code]) || F.filedBy, items: stateItems, links: [LINKS.states, ...(yes("workState") ? [LINKS.reciprocity] : []), ...(LOCAL_TAX_STATES.includes(code) ? [LINKS.localTaxes] : [])] });
    // 6. Filing it
    const agi = estimate.agi;
    const how = v().howFile;
    const filing = [];
    if (how === "free" || !how) filing.push(agi <= F.freeFileAgi ? `IRS Free File's guided software is free with income up to about ${formatMoney(F.freeFileAgi)} (each company sets its own rules too; check when it opens in January). Any income can use Free File Fillable Forms.` : "Your income is past IRS Free File's guided software, but Free File Fillable Forms is free at any income.");
    if (how === "help" || agi <= F.vitaAgi) filing.push(`VITA sites help for free, mostly people with income of about ${formatMoney(F.vitaAgi)} or less; TCE sites help people 60 and older.`);
    if (how === "paper") filing.push("Paper returns take weeks longer, and refunds longer still: e-filing is faster.");
    const pro = [kind === "partnership" || kind === "scorp" || kind === "ccorp" ? "a business return" : "", has("forms", "k1") ? "K-1s" : "", yes("moved") || yes("workState") ? "more than one state" : "", estimate.householdTax ? "your first year as a household employer" : "", has("forms", "b") ? "investments or crypto sold" : "", has("situations", "rental") ? "a rental" : "", has("situations", "foreign") ? "income or accounts abroad" : "", has("situations", "farm") ? "a farm" : "", has("forms", "c") ? "canceled debt" : ""].filter(Boolean);
    if (pro.length) filing.push(`A tax professional is worth it for ${pro.length > 1 ? `${pro.slice(0, -1).join(", ")} and ${pro.at(-1)}` : pro[0]}.`);
    filing.push("IRS Direct File was suspended in 2025, with no date set to bring it back.");
    steps.push({ title: "Filing it", when: F.filedBy, items: filing, links: [LINKS.freeFile, LINKS.fillable, LINKS.vita] });
    // 7. Paying, or the refund, and next year
    const after = [];
    if (estimate.result < 0) {
      after.push(`If you owe (the estimate says about ${formatMoney(-estimate.result)}), pay by ${F.filedBy} to avoid penalties and interest: IRS Direct Pay, or a payment plan if you can't pay it all. An extension (Form 4868) gives until ${D.extended} to file, not to pay.`);
      if (-estimate.result >= 1000) after.push("Owing $1,000 or more can bring a penalty for not paying enough during the year, unless what was withheld or paid on time reached 90% of this year's tax, or all of last year's (110% of it past $150,000 of income).");
    } else {
      after.push("Refunds come faster with e-filing and direct deposit (your bank's numbers go into your filing software, never here). Where's My Refund? tracks it.");
    }
    if (paysEstimates() || estimate.householdTax || estimate.result < -1000) after.push(`Pay next year's tax as you go: estimated payments by ${D.nextEstimates.join(", ")}, or more withheld at work (a new W-4).`);
    after.push("Keep a copy of your return and its records for at least three years.");
    steps.push({ title: "After you file", when: "", items: after, links: [estimate.result < 0 ? LINKS.pay : LINKS.refund, ...(estimate.result < 0 ? [LINKS.plans, LINKS.extension] : []), LINKS.estimated] });
    // What Bob isn't sure about (only questions that still show)
    const unsure = A.notSure.filter(shows).map(id => byId.get(id)).filter(Boolean);
    const unsureMarks = shows("scan") ? possibleIncome().filter(item => A.marks[item.key] === "unsure") : [];
    const oddW2s = w2s().map((w2, n) => [w2.employer || `job ${n + 1}`, w2Worries(w2)]).filter(([, worries]) => worries.length);
    if (unsure.length || unsureMarks.length || oddW2s.length) {
      steps.push({ title: "What Bob isn't sure about", when: "", items: [
        ...oddW2s.map(([employer, worries]) => `Your W-2 from ${employer}: ${worries.join("; ")}. Look at it again, and if your W-2 really says that, ask the employer: a wrong one is corrected with a Form W-2c.`),
        ...unsure.map(question => `${words(question.ask)} (you weren't sure: ${words(question.why)})`),
        ...unsureMarks.map(item => `Whether "${item.title}" (${formatMoney(item.total)}) was income.`),
        "The IRS's instructions for each form, or a tax professional, can settle these."
      ], links: [LINKS.pub501, LINKS.pub525] });
    }
    return steps;
  }

  //#endregion

  // =====================================================================
  // #region DRAWING THE PAGE
  // =====================================================================
  let view = null;
  let showing = "start"; // "start", "card", or "plan"

  // Bob's picture, at the top right of each card
  function bobPicture() {
    const picture = el("img", "taxesBob");
    picture.src = "/Resources/Bob.webp";
    picture.alt = "";
    return picture;
  }

  // The disclaimer, on every card that gives anything
  function disclaimer() {
    const words = el("p", "taxesDisclaimer", DISCLAIMER);
    words.setAttribute("role", "note");
    return words;
  }

  // What the live check found (liveWords), said once it's done, with the pages it read in a fold under it
  function liveNote() {
    const box = el("div", "taxesLive");
    const said = el("p", "panelHint", liveWords());
    said.setAttribute("role", "status");
    box.append(said);
    if (LIVE.year === A.year && LIVE.state === "done" && LIVE.sources.length) {
      const pages = el("details", "taxesWhy");
      const list = el("ul");
      for (const source of LIVE.sources) {
        const item = el("li");
        const link = el("a", "", source.name);
        link.href = source.url;
        link.target = "_blank";
        link.rel = "noopener";
        item.append(link, ` (${{ ok: "every figure read", partly: "some figures read", missing: "its figures weren't found", movedOn: "now shows a later year", gone: "gone", unreachable: "couldn't be reached", second: "a second look, to be sure" }[source.state] || source.state})`);
        list.append(item);
      }
      pages.append(el("summary", "", "The pages Bob checked"), list);
      box.append(pages);
    }
    return box;
  }

  // The plan, with the year's figures checked first when they weren't, or not lately (a page can stay open for days)
  function openPlan() {
    showing = "plan";
    // (One that failed is tried again, but not right away: the plan would wait each time it's opened)
    const age = Date.now() - (LIVE.at ?? Date.now());
    const fresh = LIVE.year === A.year && (LIVE.state === "checking" || age < (LIVE.state === "done" ? CHECK_LASTS : 60000));
    if (!fresh) checkLive(A.year);
  }

  // The page as it is now: the start, a question, or the plan (or a year Bob has no figures for)
  function draw() {
    if (!view) return;
    view.replaceChildren();
    if (!YEARS[A.year]) {
      const card = el("section", "budgetCard taxesCard");
      card.append(bobPicture(), el("p", "", `Bob doesn't have ${A.year}'s tax figures yet, so he can't make a plan for it. Check back once the IRS has published them.`), disclaimer());
      view.append(card);
      return;
    }
    if (showing === "card") return drawCard();
    if (showing === "plan") return drawPlan();
    drawStart();
  }

  // The first card: what this is, the disclaimer, and Start (or Keep Going, or See My Plan)
  function drawStart() {
    const card = el("section", "budgetCard taxesCard");
    card.id = "taxesStartCard";
    card.setAttribute("aria-labelledby", "taxesStartHeading");
    const heading = el("h3", "", `Your ${A.year} Taxes`);
    heading.id = "taxesStartHeading";
    const started = Object.keys(A.values).length > 0;
    card.append(bobPicture(), heading,
      el("p", "", `I'll ask about your ${A.year} one question at a time, then give you a step-by-step plan for filing your taxes yourself, with an estimate of your refund or what you'd owe. No W-2? That's fine: I'll ask about every kind of income, and you can skip what doesn't fit.`),
      disclaimer(),
      liveNote(),
      el("p", "panelHint", `Your answers stay in this browser on this device, for your account. They're never sent to Prismal Planning's server${typeof businessOn === "function" && businessOn() ? " (except the Schedule C line picked for each business expense title, which is kept with the budget)" : ""}.`));
    const buttons = [{ label: started ? "Keep Going" : "Start", kind: "primary", onClick: () => {
      showing = "card";
      if (!A.at || !cards().some(item => item.key === A.at)) A.at = cards()[0].key;
      draw();
    } }];
    if (A.done) buttons.push({ label: "See My Plan", onClick: () => { openPlan(); draw(); } });
    card.append(BudgetUI.buttonRow(buttons));
    const files = el("section", "budgetCard taxesCard");
    files.id = "taxesFilesCard";
    files.setAttribute("aria-labelledby", "taxesFilesHeading");
    const filesHeading = el("h3", "", "Your Answers");
    filesHeading.id = "taxesFilesHeading";
    const opener = el("input");
    opener.type = "file";
    opener.accept = ".json,application/json";
    opener.hidden = true;
    // (Emptied after each pick, so the same file can be picked again)
    opener.addEventListener("change", () => { const file = opener.files[0]; opener.value = ""; openAnswers(file); });
    files.append(filesHeading, el("p", "panelHint", "Save My Answers downloads them as a file, to open here later or on another device. Delete My Answers takes them off this device (do it when you're done on a computer others use)."), opener,
      BudgetUI.buttonRow([
        { label: "Save My Answers", onClick: saveAnswersFile },
        { label: "Open Saved Answers", onClick: () => opener.click() },
        { label: "Delete My Answers", kind: "danger", onClick: () => {
          if (!window.confirm("Delete your tax answers from this device? This can't be undone (a saved file isn't touched).")) return;
          deleteAnswers();
          BudgetUI.showToast("Your answers are deleted from this device.");
          draw();
        } }
      ]));
    view.append(card, files);
  }

  // One question's card: Bob, the part and how far along, the question, its control, Why Bob asks, and Back, Not Sure,
  // and Next
  function drawCard() {
    const list = cards();
    let at = list.findIndex(item => item.key === A.at);
    if (at < 0) at = 0;
    const item = list[at];
    A.at = item.key;
    const question = item.question;
    const card = el("section", "budgetCard taxesCard taxesQuestion");
    card.id = "taxesQuestionCard";
    card.setAttribute("aria-labelledby", "taxesAsk");
    const progress = el("progress", "taxesProgress");
    progress.max = list.length;
    progress.value = at + 1;
    progress.setAttribute("aria-label", `Question ${at + 1} of ${list.length}`);
    const where = el("p", "taxesWhere", `${PARTS[question.part]} • ${at + 1} of ${list.length}`);
    const ask = el("h3", "taxesAsk", words(question.ask));
    ask.id = "taxesAsk";
    ask.tabIndex = -1;
    if (item.w2 !== undefined) ask.textContent = `Your W-2 ${amount("w2Count") > 1 ? `(${item.w2 + 1} of ${amount("w2Count")})` : ""}`.trim();
    const control = controlFor(item);
    const why = el("details", "taxesWhy");
    why.append(el("summary", "", "Why Bob asks"), el("p", "", words(question.why)));
    const error = el("p", "panelError");
    error.setAttribute("role", "alert");
    error.hidden = true;
    const next = () => {
      const problem = control.store();
      if (problem) {
        error.textContent = problem;
        error.hidden = false;
        return;
      }
      A.notSure = A.notSure.filter(id => id !== question.id);
      move(1);
    };
    const buttons = [
      { label: "Back", onClick: () => (at === 0 ? (showing = "start", save(), draw()) : move(-1)) },
      { label: "Not Sure", onClick: () => {
        if (!A.notSure.includes(question.id)) A.notSure.push(question.id);
        control.unsure?.();
        move(1);
      } },
      { label: at === list.length - 1 ? "See My Plan" : "Next", kind: "primary", onClick: next }
    ];
    card.append(bobPicture(), progress, where, ask, ...(words(question.hint) ? [el("p", "panelHint", words(question.hint))] : []), control.el, why, error, BudgetUI.buttonRow(buttons));
    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && event.target.matches("input[type=text], input[inputmode]")) {
        event.preventDefault();
        next();
      }
    });
    view.append(card);
    ask.focus({ preventScroll: true });
    card.scrollIntoView({ block: "nearest" });
  }

  // The next card (step 1) or the last one (-1), keeping the answers; past the last, the plan
  function move(step) {
    const list = cards();
    const at = list.findIndex(item => item.key === A.at);
    const to = at + step;
    if (to >= list.length) {
      A.done = true;
      openPlan();
    } else if (to >= 0) {
      A.at = list[to].key;
    }
    save();
    const answered = view.querySelector(".taxesProgress");
    const was = answered ? answered.value / answered.max : 0;
    draw();
    // (The next card comes in from the right, the last one from the left, and the bar goes on from where it was)
    Moves.slideIn(view.querySelector(".taxesCard"), Math.sign(step));
    const bar = view.querySelector(".taxesProgress");
    if (!bar || !answered || !Moves.allowed()) return;
    const now = bar.value;
    bar.value = was * bar.max;
    Moves.run(320, (t) => { bar.value = t < 1 ? was * bar.max + (now - was * bar.max) * Moves.easeOut(t) : now; });
  }

  // A question's control: { el, store() (keeps the answer, or says what's wrong), unsure() (for Not Sure) }
  function controlFor(item) {
    const question = item.question;
    const values = v();
    const kind = question.kind;
    if (kind === "yesno" || kind === "choice") {
      const options = kind === "yesno" ? YES_NO : question.options.map(([value, said]) => [value, words(said)]);
      const group = BudgetUI.segmented(options.map(([value, words]) => ({ key: value, label: words })), values[question.id] ?? null, () => {});
      group.el.classList.add("taxesChoices");
      if (kind === "choice" && options.length > 2) group.el.classList.add("isTall");
      return { el: group.el, store: () => {
        const picked = group.value();
        if (picked === null || picked === undefined) return "Pick one (or Not Sure).";
        values[question.id] = picked;
        return "";
      } };
    }
    // (A count of one person at the most is Yes or No, kept as 1 or 0)
    if (kind === "count" && question.most && question.most() === 1) {
      const known = values[question.id];
      const group = BudgetUI.segmented(YES_NO.map(([value, label]) => ({ key: value, label })), typeof known === "number" ? (known > 0 ? "yes" : "no") : null, () => {});
      group.el.classList.add("taxesChoices");
      return { el: group.el, store: () => {
        if (!group.value()) return "Pick one (or Not Sure).";
        values[question.id] = group.value() === "yes" ? 1 : 0;
        return "";
      }, unsure: () => { delete values[question.id]; } };
    }
    if (kind === "money" || kind === "count") {
      const box = el("input", "textInput taxesNumber");
      box.type = "text";
      box.inputMode = kind === "money" ? "decimal" : "numeric";
      box.autocomplete = "off";
      box.placeholder = kind === "money" ? "0.00" : "0";
      const known = values[question.id];
      if (typeof known === "number") box.value = kind === "money" ? known.toFixed(2) : String(known);
      const wrap = BudgetUI.field(kind === "money" ? "Amount" : "Number", box);
      return { el: wrap, store: () => {
        const text = box.value.trim();
        if (!text) {
          values[question.id] = 0;
          return "";
        }
        if (kind === "count") {
          const most = question.most ? question.most() : 100;
          if (!/^\d+$/.test(text) || Number(text) > most) return `Type a whole number from 0 to ${most.toLocaleString()}.`;
          values[question.id] = Number(text);
          return "";
        }
        const read = readMoneyInput(text);
        if (!Number.isFinite(read) || (!question.signed && read < 0) || Math.abs(read) > MOST_AMOUNT) return question.signed ? "Type an amount, like 1250.00 (a minus for a loss)." : "Type an amount, like 1250.00.";
        values[question.id] = Math.round(read * 100) / 100;
        return "";
      }, unsure: () => { delete values[question.id]; } };
    }
    if (kind === "state") {
      const states = typeof Calendars !== "undefined" ? Object.entries(Calendars.STATE_TABLES).map(([code, state]) => ({ value: code, label: state.name })).sort((a, b) => a.label.localeCompare(b.label)) : [];
      const pick = BudgetUI.selectField({ label: "State", options: [{ value: "", label: "Pick a state" }, ...states], value: values[question.id] || "" });
      return { el: pick.el, store: () => {
        if (!pick.value()) return "Pick a state (or Not Sure).";
        values[question.id] = pick.value();
        return "";
      } };
    }
    if (kind === "text") {
      const box = BudgetUI.textField({ label: "Answer", value: values[question.id] || "", maxLength: 80, optional: true });
      return { el: box.el, store: () => {
        values[question.id] = box.value();
        return "";
      } };
    }
    if (kind === "multi") {
      const listEl = el("div", "taxesMulti");
      const boxes = question.options.map(([value, said]) => [value, words(said)]).map(([value, words]) => {
        const box = BudgetUI.checkboxField({ label: words, checked: has(question.id, value) });
        listEl.append(box.el);
        return [value, box];
      });
      return { el: listEl, store: () => {
        values[question.id] = boxes.filter(([, box]) => box.value()).map(([value]) => value);
        return "";
      } };
    }
    if (kind === "w2") return w2Control(item.w2);
    if (kind === "scan") return scanControl();
    if (kind === "business") return businessControl();
    if (kind === "lines") return linesControl();
    return { el: el("div"), store: () => "" };
  }

  // The budget's gains that might be income, each with what it was
  function scanControl() {
    const listEl = el("div", "taxesScan");
    const picks = possibleIncome().map((item) => {
      const row = el("div", "taxesScanRow");
      const words = BudgetUI.noTranslate(el("span", "taxesScanTitle", `${item.title}: ${formatMoney(item.total)}${item.count > 1 ? ` in ${item.count} entries` : ""}`));
      const pick = BudgetUI.selectField({ label: `What "${item.title}" was`, options: [{ value: "", label: "Pick one" }, ...MARKS.map(mark => ({ value: mark.key, label: mark.name }))], value: A.marks[item.key] || "" });
      row.append(words, pick.el);
      listEl.append(row);
      return [item, pick];
    });
    return { el: listEl, store: () => {
      for (const [item, pick] of picks) {
        if (pick.value()) A.marks[item.key] = pick.value();
        else delete A.marks[item.key];
      }
      return "";
    } };
  }

  // Business Mode's year, from the Business page
  function businessControl() {
    const year = businessYear();
    const box = el("div", "taxesBusiness");
    if (year) {
      const table = el("dl", "breakdownList");
      for (const [words, figure] of [["Revenue", year.revenue], ["Expenses", year.expenses], ["Profit", year.profit], ["Paid for assets", -year.assetsBought]]) {
        const row = el("div", "breakdownRow");
        row.append(el("dt", "", words), BudgetUI.noTranslate(el("dd", "", formatMoney(figure))));
        table.append(row);
      }
      box.append(el("p", "", `So far in ${A.year}, from the days before today:`), table, el("p", "panelHint", "Business Mode counts every Regular or Hidden gain in this budget as revenue and every cost as an expense, so it should hold only the business's money."));
    }
    return { el: box, store: () => "" };
  }

  // Each expense title's Schedule C line, saved as it's picked (every entry with that title goes with it)
  function linesControl() {
    const box = el("div", "taxesLines");
    box.append(el("p", "panelHint", "Each line you pick is kept with the budget (not just in this browser), like the business's other settings, so anyone the budget is shared with sees it."));
    const options = [{ value: "", label: "Pick a line" }, ...SCHEDULE_C_LINES.map(line => ({ value: line.id, label: line.id === "cogs" || line.id === "personal" ? line.name : `Line ${line.line || line.id}: ${line.name}` }))];
    for (const item of expenseTitles()) {
      const row = el("div", "taxesScanRow");
      const pick = BudgetUI.selectField({ label: `Schedule C line for ${item.title}`, options, value: item.line });
      pick.input.addEventListener("change", async () => {
        pick.input.disabled = true;
        const result = await saveBusinessLine(item.title, pick.value());
        pick.input.disabled = false;
        if (!result.ok) BudgetUI.showToast(result.message || "That didn't work. Please try again.", true);
        else BudgetUI.warnIfUnsaved(result);
      });
      row.append(BudgetUI.noTranslate(el("span", "taxesScanTitle", `${item.title}: ${formatMoney(item.total)}`)), pick.el);
      box.append(row);
    }
    return { el: box, store: () => "" };
  }

  // A W-2's card: upload it or type it in, then each box to check
  function w2Control(n) {
    const box = el("div", "taxesW2");
    const w2 = A.w2s[n] ? normalizeW2(A.w2s[n]) : null;
    if (!w2) {
      const opener = el("input");
      opener.type = "file";
      opener.accept = "application/pdf,.pdf";
      opener.hidden = true;
      const status = el("p", "panelHint");
      status.setAttribute("role", "status");
      opener.addEventListener("change", async () => {
        const file = opener.files[0];
        opener.value = "";
        if (!file) return;
        status.textContent = "Reading your W-2 on this device...";
        const read = await readW2Pdf(file).catch(() => null);
        if (!read || read.read.length === 0) {
          status.textContent = "Bob couldn't read that one (a scan or a photo has no text to read). Type its boxes in instead.";
          return;
        }
        A.w2s[n] = read;
        save();
        draw();
      });
      box.append(el("p", "", "Upload your W-2 (the PDF from your employer's payroll site) and I'll fill in its boxes; then we'll go over what I found, box by box. It's read on this device and never sent anywhere. No PDF? Type it in. It hasn't come yet? Tap I Don't Have It Yet."), opener, status,
        BudgetUI.buttonRow([
          { label: "Upload Your W-2", kind: "primary", onClick: () => opener.click() },
          { label: "Type It In", onClick: () => { A.w2s[n] = normalizeW2({}); save(); draw(); } },
          { label: "I Don't Have It Yet", onClick: () => { A.w2s[n] = normalizeW2({ missing: true }); save(); draw(); } }
        ]));
      // (Not Sure: one that hasn't come yet, so the plan says what to do about it)
      return { el: box, store: () => "Upload your W-2, type it in, or tap I Don't Have It Yet (or Not Sure).", unsure: () => { A.w2s[n] = normalizeW2({ missing: true }); } };
    }
    const fields = [];
    const checks = [];
    let worriedAbout = null; // (The amounts w2Worries was last said about)
    const read = new Set(w2.read);
    if (w2.source === "pdf") box.append(el("p", "taxesRead", read.size ? `I read ${read.size} boxes from your W-2. Check each one against your W-2, fix any that's wrong, and tick Looks Right. (I never keep your Social Security number.)` : "You've checked every box I read."));
    // (One that hasn't come: its boxes from the year's last pay stub, if there's one, or left at 0; the plan says what to
    // do while waiting, and the estimate counts what's typed)
    const missing = BudgetUI.checkboxField({ label: "I don't have this W-2 yet", checked: w2.missing });
    box.append(missing.el);
    const missingHint = el("p", "panelHint", "Type what your last pay stub of the year says (its year-to-date amounts) into the boxes below, or leave them at 0 for now. Employers send W-2s by early February.");
    missingHint.hidden = !w2.missing;
    missing.input.addEventListener("change", () => { missingHint.hidden = !missing.input.checked; });
    box.append(missingHint);
    const employer = BudgetUI.textField({ label: "Employer's name (box c)", value: w2.employer, maxLength: 80 });
    BudgetUI.noTranslate(employer.input);
    box.append(employer.el);
    // (On a joint return, whose W-2 it is: Social Security's most withheld and self-employment tax's room are each
    // person's own)
    const whoseJoint = married() && v().joint !== "separate";
    const whosePick = whoseJoint ? BudgetUI.selectField({ label: "Whose W-2 is it?", options: [{ value: "you", label: "Mine" }, { value: "spouse", label: "My spouse's" }], value: w2.whose }) : null;
    if (whosePick) box.append(whosePick.el);
    const moneyBox = (key, label, value) => {
      const input = el("input", "textInput taxesNumber");
      input.type = "text";
      input.inputMode = "decimal";
      input.autocomplete = "off";
      input.placeholder = "0.00";
      if (value) input.value = Number(value).toFixed(2);
      const wrap = BudgetUI.field(label, input);
      if (read.has(key)) {
        wrap.classList.add("taxesToCheck");
        const ok = BudgetUI.checkboxField({ label: "Looks right" });
        wrap.append(el("span", "panelHint", "Bob read this from your W-2: check it."), ok.el);
        input.addEventListener("input", () => { ok.input.checked = true; });
        checks.push([key, ok]);
      }
      fields.push([key, input]);
      return wrap;
    };
    for (const [key, label] of W2_BOXES) box.append(moneyBox(key, label, w2[key]));
    // Box 12: up to four codes
    const codes = el("div", "taxesCodes");
    codes.append(el("p", "fieldLabel", "Box 12: codes and amounts (TP: cash tips; TT: overtime; D, E, W, DD, and the others as printed)"));
    const codeRows = [];
    for (let i = 0; i < 4; i++) {
      const existing = w2.codes[i] || { code: "", amount: 0 };
      const row = el("div", "taxesCodeRow");
      const code = BudgetUI.selectField({ label: `Box 12${"abcd"[i]} code`, options: [{ value: "", label: "None" }, ...W2_CODES.map(c => ({ value: c, label: c }))], value: existing.code });
      row.append(code.el, moneyBox(`code${i}`, `Box 12${"abcd"[i]} amount`, existing.amount));
      codes.append(row);
      codeRows.push(code);
    }
    box.append(codes);
    const retirement = BudgetUI.checkboxField({ label: "Box 13: Retirement plan is checked", checked: w2.retirement });
    const occupation = BudgetUI.textField({ label: "Box 14b: Tipped occupation code (if there is one)", value: w2.occupation, maxLength: 20, optional: true });
    box.append(retirement.el, occupation.el);
    // State and local (one of each)
    const stateNow = w2.states[0] || { state: v().homeState || "", wages: 0, tax: 0 };
    const states = typeof Calendars !== "undefined" ? Object.entries(Calendars.STATE_TABLES).map(([code, state]) => ({ value: code, label: state.name })).sort((a, b) => a.label.localeCompare(b.label)) : [];
    const statePick = BudgetUI.selectField({ label: "Box 15: State", options: [{ value: "", label: "None" }, ...states], value: stateNow.state });
    box.append(statePick.el, moneyBox("state16", "Box 16: State wages", stateNow.wages), moneyBox("state17", "Box 17: State income tax", stateNow.tax));
    const localNow = w2.locals[0] || { name: "", wages: 0, tax: 0 };
    const localName = BudgetUI.textField({ label: "Box 20: Locality name (if there is one)", value: localNow.name, maxLength: 40, optional: true });
    box.append(moneyBox("local18", "Box 18: Local wages", localNow.wages), moneyBox("local19", "Box 19: Local income tax", localNow.tax), localName.el);
    return { el: box, store: () => {
      const numbers = {};
      for (const [key, input] of fields) {
        const text = input.value.trim();
        const value = text ? readMoneyInput(text) : 0;
        if (!Number.isFinite(value) || value < 0 || value > MOST_AMOUNT) return `Check the amount in ${key.startsWith("box") ? `box ${key.slice(3)}` : "one of the boxes"}: type it like 52000.00.`;
        numbers[key] = Math.round(value * 100) / 100;
      }
      const left = checks.filter(([, ok]) => !ok.input.checked);
      if (left.length) return `Check ${left.length === 1 ? "the box" : `the ${left.length} boxes`} Bob read (tick Looks Right, or fix it) before going on.`;
      const updated = normalizeW2({
        employer: employer.value(),
        ...Object.fromEntries(W2_BOXES.map(([key]) => [key, numbers[key]])),
        codes: codeRows.map((code, i) => ({ code: code.value(), amount: numbers[`code${i}`] })).filter(item => item.code),
        retirement: retirement.input.checked,
        occupation: occupation.value(),
        states: statePick.value() ? [{ state: statePick.value(), wages: numbers.state16, tax: numbers.state17 }] : [],
        locals: localName.value() || numbers.local18 || numbers.local19 ? [{ name: localName.value(), wages: numbers.local18, tax: numbers.local19 }] : [],
        read: [],
        source: w2.source,
        whose: whosePick ? whosePick.value() : w2.whose,
        missing: missing.input.checked
      });
      // (What doesn't fit is said once: the same amounts again go on)
      const worries = w2Worries(updated);
      const typed = JSON.stringify(numbers);
      if (worries.length && typed !== worriedAbout) {
        worriedAbout = typed;
        return `Look at this W-2 again: ${worries.join("; ")}. Fix what's wrong, or if it says that on your W-2, tap Next again.`;
      }
      A.w2s[n] = updated;
      return "";
    } };
  }

  // The plan: its estimate (that says it's one), each step, and the ways to keep it. It waits for the live check (never
  // past CHECK_WAIT), so nothing is worked out from a figure that's about to change, and gives nothing at all when the
  // estimate's two workings don't agree
  function drawPlan() {
    const top = el("section", "budgetCard taxesCard");
    top.id = "taxesPlanCard";
    top.setAttribute("aria-labelledby", "taxesPlanHeading");
    const heading = el("h3", "", `Your ${A.year} Filing Plan`);
    heading.id = "taxesPlanHeading";
    heading.tabIndex = -1;
    top.append(bobPicture(), heading, disclaimer(), liveNote());
    view.append(top);
    const answersButton = { label: "Change My Answers", onClick: () => { showing = "card"; A.at = cards()[0].key; save(); draw(); } };
    if (LIVE.year === A.year && LIVE.state === "checking") {
      top.append(el("p", "", "Your plan comes up as soon as he's done (a few seconds)."));
      heading.focus({ preventScroll: true });
      return;
    }
    const estimate = estimateTaxes();
    if (estimate.unproven.length) {
      top.append(el("p", "", `Bob works every estimate out two ways, and for these answers the two didn't agree on ${estimate.unproven.join(" or ")}. So he won't give you a plan he can't stand behind. Please tell Prismal Planning (admin@prismalplanning.org) that this happened, without sending your answers.`), BudgetUI.buttonRow([answersButton]));
      heading.focus({ preventScroll: true });
      return;
    }
    const steps = buildPlan(estimate);
    if (v().resident !== "no") view.append(estimateCard(estimate));
    steps.forEach((step, n) => {
      const card = el("section", "budgetCard taxesCard taxesStep");
      card.id = `taxesStep${n + 1}`;
      const title = el("h3", "", `${n + 1}. ${step.title}`);
      card.append(title);
      if (step.when) card.append(el("p", "taxesWhen", whenWords(step.when)));
      const list = el("ul", "taxesItems");
      for (const words of step.items) list.append(BudgetUI.noTranslate(el("li", "", words)));
      card.append(list);
      if (step.links.length) {
        const links = el("p", "taxesLinks");
        step.links.forEach(([words, address], i) => {
          const link = el("a", "", words);
          link.href = address;
          link.target = "_blank";
          link.rel = "noopener";
          links.append(...(i ? [" • "] : []), link);
        });
        card.append(links);
      }
      view.append(card);
    });
    const keep = el("section", "budgetCard taxesCard");
    keep.id = "taxesKeepCard";
    keep.append(el("h3", "", "Keep It"), el("p", "panelHint", "Save My Plan downloads it as a text file (with the estimate and this page's disclaimer). Add The Dates downloads its deadlines as a calendar file with reminders, for any calendar (Prismal Planning's too: Upload To A Fractal)."),
      BudgetUI.buttonRow([
        { label: "Save My Plan", kind: "primary", onClick: () => downloadText(`taxes-plan-${A.year}.txt`, planText(estimate, steps), "text/plain") },
        { label: "Add The Dates", onClick: () => downloadText(`tax-dates-${A.year}.ics`, datesFile(), "text/calendar") },
        answersButton,
        { label: "Back To Start", onClick: () => { showing = "start"; draw(); } }
      ]));
    view.append(keep);
    heading.focus({ preventScroll: true });
  }

  // The estimate's card: always headed and worded as an estimate, with what it leaves out
  function estimateCard(estimate) {
    const card = el("section", "budgetCard taxesCard taxesEstimate");
    card.id = "taxesEstimateCard";
    card.setAttribute("aria-labelledby", "taxesEstimateHeading");
    const heading = el("h3", "", "Estimate Only: Not Your Real Tax");
    heading.id = "taxesEstimateHeading";
    const result = estimate.result;
    const big = el("p", "taxesEstimateResult", result >= 0 ? `Estimated federal refund: about ${formatMoney(result)}` : `Estimated federal tax you'd owe: about ${formatMoney(-result)}`);
    const warning = el("p", "taxesEstimateWords", ESTIMATE_WORDS);
    warning.setAttribute("role", "note");
    const table = el("dl", "breakdownList taxesEstimateLines");
    for (const [words, figure] of estimate.lines) {
      const row = el("div", "breakdownRow");
      row.append(el("dt", "", words), BudgetUI.noTranslate(el("dd", "", typeof figure === "number" ? formatMoney(figure) : figure)));
      table.append(row);
    }
    card.append(heading, big, warning, table);
    if (estimate.state) {
      const s = estimate.state;
      card.append(el("p", "taxesEstimateResult", s.none ? `${s.name}: no state income tax on wages (estimate)` : s.result >= 0 ? `${s.name}, a rough estimate: a refund of about ${formatMoney(s.result)}` : `${s.name}, a rough estimate: about ${formatMoney(-s.result)} owed`),
        el("p", "panelHint", `The state's estimate is rougher still: it puts your federal adjusted gross income through the state's ${A.year} tax brackets, standard deduction, and personal credits, and leaves out what else the state takes off (such as for retirement or military pay), its other credits, and ${s.county ? `the difference if your county's tax isn't ${s.county}%, most counties' rate, which it counts` : "city and county taxes"}.`));
    }
    const left = el("details", "taxesWhy");
    left.append(el("summary", "", "What the estimate leaves out"));
    const list = el("ul");
    for (const words of estimate.leftOut) list.append(el("li", "", words));
    left.append(list);
    card.append(left, disclaimer());
    return card;
  }

  // When a step is due, as the plan says it: "Now", or "By April 15, 2027"
  const whenWords = (when) => (dayOf(when) ? `By ${when}` : when);

  // The plan as text, for Save My Plan
  function planText(estimate, steps) {
    const out = [`Your ${A.year} Filing Plan, from Bob (Prismal Planning)`, "", DISCLAIMER, "", liveWords(), "", "ESTIMATE ONLY: NOT YOUR REAL TAX", ESTIMATE_WORDS];
    out.push(estimate.result >= 0 ? `Estimated federal refund: about ${formatMoney(estimate.result)}` : `Estimated federal tax you'd owe: about ${formatMoney(-estimate.result)}`);
    for (const [words, figure] of estimate.lines) out.push(`  ${words}: ${typeof figure === "number" ? formatMoney(figure) : figure}`);
    out.push(`It leaves out: ${estimate.leftOut.join("; ")}.`, "");
    steps.forEach((step, n) => {
      out.push(`${n + 1}. ${step.title}${step.when ? `: ${dayOf(step.when) ? `by ${step.when}` : step.when}` : ""}`);
      for (const words of step.items) out.push(`   - ${words}`);
      for (const [words, address] of step.links) out.push(`   ${words}: ${address}`);
      out.push("");
    });
    out.push(DISCLAIMER);
    return out.join("\r\n");
  }

  // The plan's deadlines as a calendar file (all-day, each with a reminder a week before), from the answers that show,
  // as the plan has them
  function datesFile() {
    return withShowing(() => {
      const household = v().householdControl === "me" && (amount("householdFica") > 0 || yes("householdQuarter"));
      const wanted = {
        forms: yes("contractors") || household || yes("employees"),
        lastEstimate: paysEstimates(),
        business: ["partnership", "scorp"].includes(bizKind()),
        federal: true,
        state: true,
        estimate: paysEstimates()
      };
      const dated = (deadlinesFor(A.year, v().homeState) || []).filter(({ id }) => wanted[id]);
      const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
      // (A calendar file's text has its backslashes, semicolons, and commas written with a backslash before them)
      const icsText = (words) => words.replace(/[\\;,]/g, (mark) => `\\${mark}`);
      const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Prismal Planning//Taxes//EN"];
      dated.forEach(({ day, title }, n) => {
        if (!day) return;
        const ymd = `${day.getFullYear()}${String(day.getMonth() + 1).padStart(2, "0")}${String(day.getDate()).padStart(2, "0")}`;
        const after = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
        const end = `${after.getFullYear()}${String(after.getMonth() + 1).padStart(2, "0")}${String(after.getDate()).padStart(2, "0")}`;
        lines.push("BEGIN:VEVENT", `UID:taxes-${A.year}-${n}@prismalplanning.org`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd}`, `DTEND;VALUE=DATE:${end}`, `SUMMARY:${icsText(title)}`, "BEGIN:VALARM", "TRIGGER:-P7D", "ACTION:DISPLAY", `DESCRIPTION:${icsText(title)}`, "END:VALARM", "END:VEVENT");
      });
      lines.push("END:VCALENDAR");
      return lines.join("\r\n") + "\r\n";
    });
  }

  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  // A date as the figures write it ("February 1, 2027"), as a Date, or null
  function dayOf(text) {
    const match = /^([A-Z][a-z]+) (\d{1,2}), (\d{4})/.exec(String(text));
    const month = match ? MONTHS.indexOf(match[1]) : -1;
    return month < 0 ? null : new Date(Number(match[3]), month, Number(match[2]));
  }

  // A file this device saves (its name, its words, and its type)
  function downloadText(name, contents, type) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([contents], { type }));
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    // (The address is let go once the download has had time to start; there's no event for when it has)
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }

  // Save My Answers: this account's answers as a file on this device
  function saveAnswersFile() {
    downloadText(`tax-answers-${A.year}.json`, JSON.stringify({ kind: "Prismal Planning tax answers", ...A }, null, 2), "application/json");
    BudgetUI.showToast(`Saved tax-answers-${A.year}.json. Keep it somewhere private: it has your answers.`);
  }

  // Open Saved Answers: a saved file's answers, checked, in place of these
  async function openAnswers(file) {
    if (!file) return;
    if (file.size > 500000) return BudgetUI.showToast("That file is too big to be saved answers.", true);
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed?.kind !== "Prismal Planning tax answers") throw new Error("not answers");
      A = normalizeAnswers(parsed);
      if (LIVE.year !== A.year) checkLive(A.year);
      incomeCache = null;
      businessCache = null;
      save();
      BudgetUI.showToast("Your saved answers are open.");
      draw();
    } catch {
      BudgetUI.showToast("That isn't a file of saved tax answers.", true);
    }
  }

  //#endregion

  // =====================================================================
  // #region READING A W-2 PDF
  // =====================================================================
  // A W-2 PDF's boxes, read on this device with pdf.js (vendor/pdfjs, Apache-2.0, loaded only when a file is picked), as
  // normalizeW2 keeps them, with read listing the boxes found so each is checked before it's used. Each box is the
  // amount printed nearest under (or just right of) its label, from the first copy on the page (a payroll site's PDF
  // often has two to four). The Social Security number is never used or kept (pdf.js reads all the page's text, and only
  // labels and amounts are looked for). Resolves null when nothing can be read
  // (a scan or photo has no text).
  const PDFJS = "/vendor/pdfjs/pdf.min.js";
  const PDFJS_WORKER = "/vendor/pdfjs/pdf.worker.min.js";
  const MAX_PDF_BYTES = LIMITS.w2FileBytes;
  const W2_LABELS = [
    ["box1", /wages,?\s*tips,?\s*other/i],
    ["box2", /federal income tax withheld/i],
    ["box3", /social security wages/i],
    ["box4", /social security tax withheld/i],
    ["box5", /medicare wages/i],
    ["box6", /medicare tax withheld/i],
    ["box10", /dependent care benefits/i],
    ["state16", /state wages/i],
    ["state17", /state income tax/i],
    ["local18", /local wages/i],
    ["local19", /local income tax/i]
  ];
  const MONEY_TEXT = /^\$?\s*(\d{1,3}(,\d{3})+|\d+)\.\d{2}$/;

  // Every piece of text on the PDF's first pages, with where it sits ({ text, x, y, page }: y counts up from the
  // bottom), and the values typed into a fillable form's boxes
  async function pdfPieces(file) {
    const pdfjs = await import(PDFJS);
    pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, disableFontFace: true, verbosity: 0 });
    const doc = await task.promise;
    const pieces = [];
    try {
      for (let n = 1; n <= Math.min(doc.numPages, 4); n++) {
        const pdfPage = await doc.getPage(n);
        const content = await pdfPage.getTextContent();
        for (const item of content.items) {
          const text = String(item.str || "").trim();
          if (text) pieces.push({ text, x: item.transform[4], y: item.transform[5], page: n });
        }
        for (const note of await pdfPage.getAnnotations()) {
          if (typeof note.fieldValue === "string" && note.fieldValue.trim() && Array.isArray(note.rect)) pieces.push({ text: note.fieldValue.trim(), x: note.rect[0], y: note.rect[1], page: n });
        }
      }
    } finally {
      await task.destroy();
    }
    return pieces;
  }

  // The first copy's piece of text a label matches (top of the first page first), or null
  function firstLabel(pieces, pattern) {
    const found = pieces.filter(piece => pattern.test(piece.text));
    found.sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
    return found[0] || null;
  }

  // The amount printed nearest under (or right of) a label, or null
  function amountNear(pieces, label, used) {
    let best = null;
    let bestScore = Infinity;
    for (const piece of pieces) {
      if (piece.page !== label.page || used.has(piece) || !MONEY_TEXT.test(piece.text)) continue;
      const down = label.y - piece.y;
      const across = piece.x - label.x;
      if (down < -3 || down > 40 || across < -25 || across > 170) continue;
      const score = down + Math.abs(across) * 0.15;
      if (score < bestScore) {
        best = piece;
        bestScore = score;
      }
    }
    return best;
  }

  // (Each box from its label, then the employer, box 15's state, and box 12's codes)
  async function readW2Pdf(file) {
    if (!file || file.size > MAX_PDF_BYTES) return null;
    const pieces = await pdfPieces(file);
    if (pieces.length === 0) return null;
    const found = { states: [], locals: [], codes: [], read: [] };
    const used = new Set();
    const numbers = {};
    for (const [key, pattern] of W2_LABELS) {
      const label = firstLabel(pieces, pattern);
      const piece = label && amountNear(pieces, label, used);
      if (!piece) continue;
      used.add(piece);
      numbers[key] = Number(piece.text.replace(/[$,\s]/g, ""));
      found.read.push(key);
    }
    for (const [key] of W2_BOXES) if (key in numbers) found[key] = numbers[key];
    // The employer's name: the first words under its label that aren't an amount or another label
    const employerLabel = firstLabel(pieces, /employer'?s name/i);
    if (employerLabel) {
      const name = pieces.filter(piece => piece.page === employerLabel.page && employerLabel.y - piece.y > 2 && employerLabel.y - piece.y < 30 && Math.abs(piece.x - employerLabel.x) < 60 && !MONEY_TEXT.test(piece.text) && !/[0-9]{3}-?[0-9]{2}-?[0-9]{4}/.test(piece.text))
        .sort((a, b) => b.y - a.y)[0];
      if (name) found.employer = name.text.slice(0, 80);
    }
    // Box 15's state: two capital letters that are a state, near its label
    const stateLabel = firstLabel(pieces, /^15\b|employer'?s state id/i);
    let stateCode = "";
    if (stateLabel) {
      const known = typeof Calendars !== "undefined" ? Calendars.STATE_TABLES : {};
      const piece = pieces.filter(item => item.page === stateLabel.page && stateLabel.y - item.y > -3 && stateLabel.y - item.y < 40 && Math.abs(item.x - stateLabel.x) < 80 && /^[A-Z]{2}\b/.test(item.text) && known[item.text.slice(0, 2)])
        .sort((a, b) => (stateLabel.y - a.y) - (stateLabel.y - b.y))[0];
      if (piece) stateCode = piece.text.slice(0, 2);
    }
    if (stateCode || "state16" in numbers || "state17" in numbers) found.states.push({ state: stateCode, wages: numbers.state16 || 0, tax: numbers.state17 || 0 });
    if ("local18" in numbers || "local19" in numbers) found.locals.push({ name: "", wages: numbers.local18 || 0, tax: numbers.local19 || 0 });
    // Box 12: a code beside each of 12a to 12d, and its amount on the same row
    for (const [i, letter] of ["a", "b", "c", "d"].entries()) {
      const label = firstLabel(pieces, new RegExp(`^12${letter}\\b`, "i"));
      if (!label) continue;
      const code = pieces.filter(piece => piece.page === label.page && W2_CODES.includes(piece.text.toUpperCase()) && label.y - piece.y > -3 && label.y - piece.y < 30 && piece.x - label.x > -10 && piece.x - label.x < 60)
        .sort((a, b) => (label.y - a.y) - (label.y - b.y))[0];
      if (!code) continue;
      const figure = pieces.filter(piece => piece.page === label.page && !used.has(piece) && MONEY_TEXT.test(piece.text) && Math.abs(piece.y - code.y) < 6 && piece.x > code.x)
        .sort((a, b) => a.x - b.x)[0];
      if (!figure) continue;
      used.add(figure);
      found.codes.push({ code: code.text.toUpperCase(), amount: Number(figure.text.replace(/[$,\s]/g, "")) });
      found.read.push(`code${found.codes.length - 1}`);
    }
    if (found.read.length === 0) return null;
    return normalizeW2({ ...found, source: "pdf" });
  }

  //#endregion

  // (Only on the Taxes page: another page that loads this file for figuresFor and deadlinesFor gets nothing drawn, no
  // answers read, and no check until it asks for one)
  if (window.PAGE === "taxes") window.workspaceReady.then((loaded) => {
    const status = document.getElementById("dataStatus");
    view = document.getElementById("dataView");
    if (!loaded) {
      if (status) status.textContent = "Couldn't load your budget data. Please refresh to try again.";
      return;
    }
    if (status) status.hidden = true;
    load();
    draw();
    // (Each time the page is used: the year's figures checked against the government's own pages)
    checkLive(A.year);
  });
  // (Business Mode's figures, and the gains in the budget, are read again after a change; the card showing is left as
  // it is, so nothing typed is lost)
  document.addEventListener("budget:updated", () => { incomeCache = null; businessCache = null; });

  return { estimateTaxes, buildPlan, cards, filingStatus, normalizeAnswers, YEARS, AHEAD, LINKS, LOCAL_TAX_STATES, figuresFor, deadlinesFor, QUESTIONS, answers: () => A, setAnswers: (next) => { A = normalizeAnswers(next); incomeCache = null; businessCache = null; save(); draw(); }, possibleIncome, scheduleCLines, planText, datesFile, readW2Pdf, w2Worries, figures, live: () => LIVE, checkLive, setLive: (next) => { LIVE = next; draw(); }, liveWords };
})();
