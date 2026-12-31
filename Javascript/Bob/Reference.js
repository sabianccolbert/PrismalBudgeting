// What Ask Bob knows without asking a budget: what money words mean, how sums are worked out, and where things are on each
// page. Only plain data and math: no figure from a budget, and no tax figure (Taxes.js has those). How the site works isn't
// here: Reader.js reads that from How It Works. It imports nothing: the page and his worker each load it by its
// fingerprinted address.
//   WORDS     { id, name, names, means, figure? }: a money word, what else people call it, what it means, and its FIGURES one
//   PAIRS     { of: [id, id], says }: how two of them differ
//   FIGURES   { id, name, equation, letters, when, work }: work({ ... }) takes the letters' names and gives the answers; one
//             that has no answer (a payment too small to ever pay a loan off) is null
//   SITE      each page, its parts, its how-tos, and its tour (below)
// Every rate is what people say, a percent a year (7 is 7%). bob-reference.mjs checks every figure against math of its own,
// and plays every part, step, and tour on the real pages.

const freeze = (value) => { if (value && typeof value === "object" && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(freeze); } return value; };

// ---- Figures ----

// (1 + rate) to the power of count, less 1: this way a small rate loses no digits
const grown = (rate, count) => Math.expm1(count * Math.log1p(rate));
// Whole payments, when the math says 11.999999999 or 12.000000001 for 12
const whole = (count) => Math.ceil(+count.toFixed(7));
const good = (...values) => values.every(value => Number.isFinite(value));

// What's left of a loan after that many payments
const leftAfter = (amount, rate, payment, count) => rate ? amount * (1 + grown(rate, count)) - payment * grown(rate, count) / rate : amount - payment * count;
// What deposits come to, each at the end of its period, on top of what was there
const savedAfter = (start, rate, deposit, count) => rate ? start * (1 + grown(rate, count)) + deposit * grown(rate, count) / rate : start + deposit * count;

export const FIGURES = freeze([
  {
    id: "payment", name: "Loan payment", equation: "M = L × r ÷ (1 − (1 + r)^−n)",
    letters: { M: "the payment each month", L: "what's borrowed", r: "the yearly rate ÷ 12", n: "how many months" },
    when: "A loan paid off with the same payment every month, like a car loan or a mortgage. With no interest, it's L ÷ n.",
    work({ amount, rate = 0, months }) {
      const each = rate / 1200;
      if (!good(amount, rate, months) || amount <= 0 || rate < 0 || months < 1) return null;
      const payment = each ? amount * each / -Math.expm1(-months * Math.log1p(each)) : amount / months;
      return { payment, total: payment * months, interest: payment * months - amount };
    },
  },
  {
    id: "left", name: "What's left on a loan", equation: "B = L × (1 + r)^k − M × ((1 + r)^k − 1) ÷ r",
    letters: { B: "what's still owed", L: "what was borrowed", r: "the yearly rate ÷ 12", M: "the payment each month", k: "how many payments have been made" },
    when: "Part of the way through a loan. It never goes below $0.",
    work({ amount, rate = 0, payment, count }) {
      if (!good(amount, rate, payment, count) || amount <= 0 || rate < 0 || count < 0) return null;
      const left = Math.max(0, leftAfter(amount, rate / 1200, payment, count));
      return { left, paidOff: amount - left };
    },
  },
  {
    id: "payoff", name: "Payoff time", equation: "n = −ln(1 − L × r ÷ M) ÷ ln(1 + r)",
    letters: { n: "how many months, rounded up", L: "what's owed", r: "the yearly rate ÷ 12", M: "the payment each month" },
    when: "Paying off a card or a loan with the same payment every month. A payment no bigger than a month's interest (L × r) never pays it off.",
    work({ amount, rate = 0, payment }) {
      const each = rate / 1200;
      if (!good(amount, rate, payment) || amount <= 0 || rate < 0 || payment <= amount * each) return null;
      const months = Math.max(1, whole(each ? -Math.log1p(-amount * each / payment) / Math.log1p(each) : amount / payment));
      // (The last payment is only what's left)
      const last = leftAfter(amount, each, payment, months - 1) * (1 + each), total = payment * (months - 1) + last;
      return { months, last, total, interest: total - amount };
    },
  },
  {
    id: "growth", name: "Compound growth", equation: "A = P × (1 + r ÷ m)^(m × t)",
    letters: { A: "what it grows to", P: "what's there to start", r: "the yearly rate", m: "how many times a year interest is added", t: "how many years" },
    when: "Money left alone to earn interest on its interest.",
    work({ amount, rate = 0, years, times = 12 }) {
      if (!good(amount, rate, years, times) || times <= 0 || years < 0 || rate / 100 / times <= -1) return null;
      const interest = amount * grown(rate / 100 / times, times * years);
      return { total: amount + interest, interest };
    },
  },
  {
    id: "simple", name: "Simple interest", equation: "I = P × r × t",
    letters: { I: "the interest", P: "what's borrowed or saved", r: "the yearly rate", t: "how many years" },
    when: "Interest that's only ever on the first amount, never on interest already added.",
    work({ amount, rate = 0, years }) {
      if (!good(amount, rate, years) || years < 0) return null;
      const interest = amount * rate / 100 * years;
      return { total: amount + interest, interest };
    },
  },
  {
    id: "saved", name: "Saving a little at a time", equation: "A = P × (1 + i)^n + D × ((1 + i)^n − 1) ÷ i",
    letters: { A: "what there is at the end", P: "what's there to start", D: "each deposit", i: "the yearly rate ÷ deposits a year", n: "how many deposits" },
    when: "The same deposit every week, payday, or month, each at the end of its period. With no interest, it's P + D × n.",
    work({ start = 0, deposit, rate = 0, times = 12, count }) {
      if (!good(start, deposit, rate, times, count) || times <= 0 || count < 0 || rate < 0) return null;
      const total = savedAfter(start, rate / 100 / times, deposit, count), put = start + deposit * count;
      return { total, put, interest: total - put };
    },
  },
  {
    id: "deposit", name: "What to save each time", equation: "D = (G − P × (1 + i)^n) × i ÷ ((1 + i)^n − 1)",
    letters: { D: "each deposit", G: "the goal", P: "what's there to start", i: "the yearly rate ÷ deposits a year", n: "how many deposits there's time for" },
    when: "Reaching an amount by a day. With no interest, it's (G − P) ÷ n.",
    work({ goal, start = 0, rate = 0, times = 12, count }) {
      const each = rate / 100 / times;
      if (!good(goal, start, rate, times, count) || times <= 0 || count < 1 || rate < 0) return null;
      const short = goal - start * (1 + grown(each, count));
      return { deposit: short <= 0 ? 0 : each ? short * each / grown(each, count) : short / count };
    },
  },
  {
    id: "until", name: "How long to save", equation: "n = ln((G × i + D) ÷ (P × i + D)) ÷ ln(1 + i)",
    letters: { n: "how many deposits, rounded up", G: "the goal", D: "each deposit", P: "what's there to start", i: "the yearly rate ÷ deposits a year" },
    when: "Saving the same amount each time until there's enough. With no interest, it's (G − P) ÷ D.",
    work({ goal, start = 0, deposit, rate = 0, times = 12 }) {
      const each = rate / 100 / times;
      if (!good(goal, start, deposit, rate, times) || times <= 0 || rate < 0 || start < 0 || deposit < 0) return null;
      if (start >= goal) return { count: 0, total: start };
      if (!deposit && !(start * each)) return null;
      const count = Math.max(1, whole(each ? Math.log1p((goal - start) * each / (start * each + deposit)) / Math.log1p(each) : (goal - start) / deposit));
      return { count, total: savedAfter(start, each, deposit, count) };
    },
  },
  {
    id: "apy", name: "APR as APY", equation: "APY = (1 + APR ÷ m)^m − 1",
    letters: { APY: "the rate with its compounding counted", APR: "the rate without it", m: "how many times a year interest is added (12 for monthly, 365 for daily)" },
    when: "Comparing rates that add interest at different times.",
    work({ rate, times = 12 }) { return !good(rate, times) || times <= 0 || rate / 100 / times <= -1 ? null : { rate: 100 * grown(rate / 100 / times, times) }; },
  },
  {
    id: "apr", name: "APY as APR", equation: "APR = m × ((1 + APY)^(1 ÷ m) − 1)",
    letters: { APR: "the rate without its compounding", APY: "the rate with it", m: "how many times a year interest is added (12 for monthly, 365 for daily)" },
    when: "Turning an APY back into the rate it came from.",
    work({ rate, times = 12 }) { return !good(rate, times) || times <= 0 || rate <= -100 ? null : { rate: 100 * times * grown(rate / 100, 1 / times) }; },
  },
  {
    id: "effective", name: "Effective rate", equation: "effective rate = tax ÷ income",
    letters: { tax: "all the tax for the year", income: "all the income for the year" },
    when: "The share of a year's income that went to tax. It's lower than the top bracket's rate, since each bracket's rate only applies to the income inside it.",
    work({ tax, income }) { return !good(tax, income) || income <= 0 ? null : { rate: 100 * tax / income }; },
  },
  {
    id: "utilization", name: "Credit utilization", equation: "utilization = balances ÷ limits",
    letters: { balances: "what's owed on the cards", limits: "the most they could be charged" },
    when: "How much of a card's limit is used, or all the cards' together.",
    work({ balance, limit }) { return !good(balance, limit) || limit <= 0 ? null : { rate: 100 * balance / limit }; },
  },
  {
    id: "double", name: "The rule of 72", equation: "years to double ≈ 72 ÷ rate",
    letters: { rate: "the yearly rate, as a plain number (6 for 6%)" },
    when: "A quick estimate of how long money takes to double when it's left alone.",
    work({ rate }) { return !good(rate) || rate <= 0 ? null : { years: 72 / rate }; },
  },
]);

// ---- Money words ----

export const WORDS = freeze([
  // Money
  { id: "budget", name: "Budget", names: ["budget", "budgeting", "spending plan"], means: "A plan for your money: what's coming in, what's going out, and when. This one lays it out on a calendar, so you can see what's in the bank on any day." },
  { id: "income", name: "Income", names: ["income", "earnings", "money coming in"], means: "Money you receive, like pay, tips, interest, or benefits." },
  { id: "expense", name: "Expense", names: ["expense", "expenses", "fixed expense", "variable expense", "discretionary spending"], means: "Money you spend. A fixed one is about the same each time, like rent. A variable one changes, like groceries." },
  { id: "net", name: "Net", names: ["net", "net amount"], means: "What's left after taking things out. Net pay is your pay after taxes and deductions." },
  { id: "worth", name: "Net worth", names: ["net worth"], means: "Everything you own minus everything you owe, so savings, a 401(k), and a home's value count, and loans and cards count against it. It can be below zero." },
  { id: "asset", name: "Asset", names: ["asset", "assets"], means: "Something you own that's worth money, like savings, a car, or a home." },
  { id: "liability", name: "Liability", names: ["liability", "liabilities", "debt", "debts"], means: "Money you owe, like a loan or a card's balance." },
  { id: "equity", name: "Equity", names: ["equity", "home equity"], means: "The part of something you really own: what it's worth minus what's still owed on it. (On this site, Equity is also the page for accounts outside your budget's bank account.)" },
  { id: "liquid", name: "Liquid", names: ["liquid", "liquidity", "liquid assets"], means: "How quickly something turns into money you can spend without losing value. Cash and checking are liquid; a house isn't." },
  { id: "emergency", name: "Emergency fund", names: ["emergency fund", "emergency savings", "rainy day fund"], means: "Savings kept for what you can't plan, like a lost job or a big repair. A few months of what you have to spend is a common size." },
  { id: "sinking", name: "Sinking fund", names: ["sinking fund", "sinking funds"], means: "Money set aside a little at a time for a cost you know is coming, like car insurance or a trip, so it's there when the bill is." },
  { id: "inflation", name: "Inflation", names: ["inflation", "cost of living"], means: "Prices going up over time, so the same dollar buys less." },
  { id: "cashflow", name: "Cash flow", names: ["cash flow"], means: "Money coming in and going out over time. It's possible to earn enough in a month and still run short on a day when bills land before pay." },
  { id: "seventytwo", name: "The rule of 72", names: ["rule of 72", "rule of seventy two"], means: "A shortcut: divide 72 by a yearly rate for about how many years money takes to double.", figure: "double" },

  // Borrowing
  { id: "loan", name: "Loan", names: ["loan", "loans", "personal loan", "installment loan"], means: "Money you borrow and pay back over time, usually with interest." },
  { id: "principal", name: "Principal", names: ["principal", "loan principal"], means: "The amount borrowed that's still owed, not counting interest. Paying more than the payment usually goes to principal, which saves the interest it would have cost." },
  { id: "interest", name: "Interest", names: ["interest", "interest rate", "interest charge"], means: "What borrowing money costs, or what saving it earns: a percent of the amount, for as long as it's owed or saved." },
  { id: "simple", name: "Simple interest", names: ["simple interest"], means: "Interest on only the first amount, never on interest already added.", figure: "simple" },
  { id: "compound", name: "Compound interest", names: ["compound interest", "compounding", "compound growth"], means: "Interest that earns interest: each time it's added, the next time counts it too. It helps savings and costs you on a card.", figure: "growth" },
  { id: "apr", name: "APR", names: ["apr", "annual percentage rate"], means: "Annual percentage rate: what borrowing costs for a year, as a percent. A loan's APR also counts some of its fees. It doesn't count interest charged on interest, so a card compounded daily costs a little more than its APR.", figure: "apy" },
  { id: "apy", name: "APY", names: ["apy", "annual percentage yield"], means: "Annual percentage yield: what savings earn in a year, with the interest on the interest counted. It's the number to compare savings accounts by.", figure: "apy" },
  { id: "amortization", name: "Amortization", names: ["amortization", "amortize", "amortized", "amortizing", "amortization schedule"], means: "Paying a loan off with the same payment each month, where each payment covers that month's interest first and the rest lowers what you owe. Early payments are mostly interest, and later ones are mostly principal.", figure: "payment" },
  { id: "term", name: "Term", names: ["term", "loan term"], means: "How long a loan lasts. A longer one has smaller payments and costs more interest in all." },
  { id: "minimum", name: "Minimum payment", names: ["minimum payment", "minimum due", "paying the minimum"], means: "The least a card takes for the month to stay on time. Paying only that keeps most of the balance, so it costs the most interest and takes the longest." },
  { id: "grace", name: "Grace period", names: ["grace period"], means: "On a card, the time between the statement and its due date. Pay the whole statement by then and purchases usually cost no interest; carry some over and they usually do." },
  { id: "revolving", name: "Revolving credit", names: ["revolving credit", "line of credit", "revolving"], means: "Credit you can use, pay down, and use again, up to a limit, like a card." },
  { id: "limit", name: "Credit limit", names: ["credit limit", "available credit"], means: "The most a card lets you owe. Available credit is what's left of it: the limit minus the balance and any charges still pending." },
  { id: "utilization", name: "Credit utilization", names: ["utilization", "credit utilization", "utilization rate"], means: "How much of your cards' limits you're using, as a percent. It's part of a credit score, and lower is better. It goes by the balance the card reports, even if you pay it in full after.", figure: "utilization" },
  { id: "score", name: "Credit score", names: ["credit score", "fico", "credit rating"], means: "A number lenders use to guess how likely a loan is to be paid back. Paying on time and how much of your limits you use count the most." },
  { id: "snowball", name: "Debt snowball", names: ["debt snowball", "snowball method", "snowball"], means: "Paying extra on the smallest debt first, then rolling its payment into the next one. It clears debts quickest at the start." },
  { id: "avalanche", name: "Debt avalanche", names: ["debt avalanche", "avalanche method", "avalanche"], means: "Paying extra on the debt with the highest rate first, then the next highest. It costs the least interest." },
  { id: "transfer", name: "Balance transfer", names: ["balance transfer"], means: "Moving what you owe on one card to another, usually for a lower rate for a while. There's often a fee, and the rate goes up when that time ends." },
  { id: "refinance", name: "Refinancing", names: ["refinance", "refinancing", "refi"], means: "Replacing a loan with a new one, usually for a lower rate or a different length. It can have costs of its own." },
  { id: "cosigner", name: "Cosigner", names: ["cosigner", "cosign", "co-signer"], means: "Someone who signs a loan with you and has to pay it if you don't." },
  { id: "collateral", name: "Collateral", names: ["collateral", "secured loan", "unsecured loan"], means: "Something a lender can take if a loan isn't paid, like the car on a car loan. A loan with it is secured, and one without it, like most cards, is unsecured." },

  // Banking
  { id: "checking", name: "Checking account", names: ["checking", "checking account"], means: "A bank account for everyday money: pay goes in, and bills, purchases, and checks come out. Most earn little or no interest." },
  { id: "savings", name: "Savings account", names: ["savings account", "high yield savings", "high-yield savings account", "hysa"], means: "A bank account for money you're keeping, which earns interest. A high-yield one is the same thing with a better rate." },
  { id: "cd", name: "CD", names: ["cd", "certificate of deposit"], means: "Certificate of deposit: savings you agree to leave alone for a set time, usually for a better rate. Taking it out early usually costs some of the interest." },
  { id: "debit", name: "Debit card", names: ["debit card", "debit"], means: "A card that spends the money in your checking account right away. It doesn't build credit." },
  { id: "credit", name: "Credit card", names: ["credit card", "credit"], means: "A card that spends borrowed money you pay back later. It builds credit when it's paid on time, and costs interest on what isn't paid in full." },
  { id: "overdraft", name: "Overdraft", names: ["overdraft", "overdraft fee", "overdrawn"], means: "Spending more than a checking account has. The bank can turn the payment away, or pay it and usually charge a fee." },
  { id: "escrow", name: "Escrow", names: ["escrow", "escrow account", "impound account"], means: "Money someone else holds until it's due. On a mortgage, part of each payment goes into escrow, and the lender pays your property tax and home insurance from it. When those go up, the payment does too." },
  { id: "moved", name: "Transfer", names: ["transfer", "bank transfer", "ach"], means: "Moving money from one account to another. Moving it between your own accounts isn't spending." },
  { id: "pending", name: "Pending", names: ["pending", "pending charge", "pending transaction"], means: "A charge the bank knows about but hasn't finished. It already lowers what you can spend, and its amount can still change." },
  { id: "statement", name: "Statement balance", names: ["statement balance", "current balance"], means: "What a card's balance was on the day its statement closed. The current balance also has what's happened since." },

  // Pay and taxes, as ideas (never this year's figures: those are Taxes.js's)
  { id: "gross", name: "Gross pay", names: ["gross pay", "gross income", "gross"], means: "Your pay before anything's taken out." },
  { id: "take", name: "Net pay", names: ["net pay", "take home pay", "take-home pay"], means: "Your pay after taxes and deductions: what lands in the bank." },
  { id: "withholding", name: "Withholding", names: ["withholding", "withheld", "tax withholding"], means: "Tax your employer takes out of each paycheck and sends in for you, toward what you'll owe for the year. Too much comes back as a refund, and too little is owed when you file." },
  { id: "wfour", name: "Form W-4", names: ["w4", "w-4", "form w-4"], means: "The form that tells an employer how much federal income tax to take out of your pay. You can give them a new one any time." },
  { id: "wtwo", name: "Form W-2", names: ["w2", "w-2", "form w-2"], means: "The form an employer sends after the year ends, with what you were paid and what was taken out for taxes." },
  { id: "tennn", name: "Form 1099", names: ["1099", "form 1099", "1099 nec"], means: "A form for income that isn't a paycheck, like freelance work or a bank's interest. Tax usually isn't taken out of it, so some may be owed when you file." },
  { id: "fica", name: "FICA", names: ["fica", "payroll tax", "payroll taxes"], means: "The Social Security and Medicare taxes taken out of a paycheck, apart from income tax." },
  { id: "bracket", name: "Tax bracket", names: ["tax bracket", "tax brackets", "marginal rate", "marginal tax rate"], means: "A range of income and the rate for it. Only the income inside a bracket is taxed at its rate, so moving into a higher one never lowers your take-home pay by itself." },
  { id: "effective", name: "Effective tax rate", names: ["effective rate", "effective tax rate"], means: "All your tax divided by all your income. It's lower than your top bracket's rate.", figure: "effective" },
  { id: "deduction", name: "Tax deduction", names: ["tax deduction", "deduction", "deductions", "write off", "write-off"], means: "Something that lowers the income you're taxed on. What it saves you is that amount times your top rate." },
  { id: "taxcredit", name: "Tax credit", names: ["tax credit", "tax credits", "refundable credit"], means: "Something that lowers your tax itself, dollar for dollar. A refundable one can pay you even when you owe nothing." },
  { id: "standard", name: "Standard deduction", names: ["standard deduction"], means: "A set amount taken off your income before tax, by how you file, with nothing to list or prove." },
  { id: "itemized", name: "Itemized deductions", names: ["itemize", "itemized deductions", "itemizing", "itemized"], means: "Listing what the tax law lets you take off, like mortgage interest and gifts to charity, instead of the standard deduction. It's worth it when the list comes to more." },
  { id: "refund", name: "Tax refund", names: ["tax refund", "refund"], means: "What comes back when more was taken out for tax during the year than you owed. It was your money already." },
  { id: "estimated", name: "Estimated taxes", names: ["estimated taxes", "estimated payments", "quarterly taxes", "estimated tax"], means: "Tax you send in yourself during the year, for income nobody takes tax out of, like your own business's." },
  { id: "dependent", name: "Dependent", names: ["dependent", "dependents"], means: "Someone you support, like a child, who the tax rules let you claim." },
  { id: "k401", name: "401(k)", names: ["401k", "401(k)", "403b", "403(b)", "retirement plan at work"], means: "A retirement account through your job, filled from your pay before you get it (a 403(b) is the same idea, for schools and nonprofits). Many employers add some of their own, which is called a match. Borrowing from it (a 401(k) loan) is paid back from your pay, and leaving the job can make it due sooner." },
  { id: "match", name: "Employer match", names: ["employer match", "401k match", "company match"], means: "Money an employer adds to your retirement account when you put in some of yours, up to a limit." },
  { id: "vested", name: "Vested", names: ["vested", "vesting"], means: "How much of what an employer added is yours to keep if you leave. What you put in yourself always is." },
  { id: "ira", name: "Traditional IRA", names: ["ira", "traditional ira"], means: "A retirement account you open yourself. What you put in may come off your income now, and it's taxed when you take it out." },
  { id: "roth", name: "Roth IRA", names: ["roth", "roth ira"], means: "A retirement account you put money into after tax, so what you take out in retirement is tax free." },
  { id: "hsa", name: "HSA", names: ["hsa", "health savings account"], means: "Health savings account: money for medical costs, put in before tax and taken out tax free for them. It's yours, stays with you from year to year, and needs a high-deductible health plan." },
  { id: "fsa", name: "FSA", names: ["fsa", "flexible spending account"], means: "Flexible spending account: money for medical costs (or, in another kind, child care), taken from your pay before tax. It's through your job, and most of what isn't used by the end of the plan's year is usually lost." },
  { id: "deductible", name: "Insurance deductible", names: ["deductible", "insurance deductible", "high deductible"], means: "What you pay for covered costs yourself before the insurance starts paying. A higher one usually means a smaller bill each month." },
  { id: "premium", name: "Premium", names: ["premium", "insurance premium"], means: "What insurance costs to have, usually each month, whether you use it or not." },
]);

export const PAIRS = freeze([
  { of: ["apr", "apy"], says: "APR leaves out interest on interest, and APY counts it. Loans and cards usually say APR, and savings say APY. For the same account, the APY is a little higher." },
  { of: ["debit", "credit"], says: "A debit card spends money you have, right away. A credit card spends borrowed money you pay back later, which can cost interest, and can build credit." },
  { of: ["principal", "interest"], says: "Principal is what you borrowed and still owe. Interest is what borrowing it costs. A payment covers the interest first, and the rest lowers the principal." },
  { of: ["simple", "compound"], says: "Simple interest is only ever on the first amount. Compound interest is on the first amount and the interest already added." },
  { of: ["sinking", "emergency"], says: "A sinking fund is for a cost you know is coming. An emergency fund is for the ones you don't." },
  { of: ["hsa", "fsa"], says: "Both pay medical costs with money that isn't taxed. An HSA is yours, carries over every year, and needs a high-deductible health plan. An FSA is through your job, and what isn't used is usually lost after the plan's year." },
  { of: ["ira", "roth"], says: "A traditional IRA may save tax now, and it's taxed when you take it out. A Roth is taxed now, and taking it out in retirement is tax free." },
  { of: ["ira", "hsa"], says: "An IRA is for retirement, and an HSA is for medical costs. An HSA can save tax both going in and coming out; a traditional IRA is taxed coming out." },
  { of: ["k401", "ira"], says: "A 401(k) is through your job, from your pay, sometimes with a match. An IRA is one you open yourself." },
  { of: ["gross", "take"], says: "Gross pay is before anything's taken out. Net pay is what you take home after taxes and deductions." },
  { of: ["worth", "income"], says: "Income is money coming in. Net worth is what you own minus what you owe, on one day." },
  { of: ["asset", "liability"], says: "An asset is something you own. A liability is something you owe." },
  { of: ["snowball", "avalanche"], says: "The snowball pays the smallest debt first, so one is gone sooner. The avalanche pays the highest rate first, so it costs less interest." },
  { of: ["deduction", "taxcredit"], says: "A deduction lowers the income you're taxed on. A credit lowers the tax itself, so a dollar of credit saves more than a dollar of deduction." },
  { of: ["standard", "itemized"], says: "The standard deduction is one set amount. Itemizing adds up what you can list instead. You use whichever is more." },
  { of: ["bracket", "effective"], says: "A bracket's rate is only for the income inside it. Your effective rate is all your tax divided by all your income, so it's lower." },
  { of: ["wfour", "wtwo"], says: "You fill in a W-4, so an employer knows how much tax to take out. They send you a W-2 after the year, with what they paid you and took out." },
  { of: ["wtwo", "tennn"], says: "A W-2 is for a job's paycheck, with tax already taken out. A 1099 is for other income, and usually has none taken out." },
  { of: ["checking", "savings"], says: "Checking is for everyday spending, and usually earns little. Savings is for money you're keeping, and earns more." },
  { of: ["cd", "savings"], says: "A savings account lets you take money out any time. A CD is for a set time, usually for a better rate, and taking it out early costs you." },
  { of: ["escrow", "savings"], says: "Savings is yours to use. Escrow is money the lender holds and spends for you, on your property tax and insurance." },
  { of: ["premium", "deductible"], says: "A premium is what insurance costs to have. A deductible is what you pay first when you use it." },
  { of: ["withholding", "refund"], says: "Withholding is tax taken out of your pay during the year. A refund is what comes back when it was too much." },
]);

// ---- The site ----

// A page: its guide tool, its id in Boot.js's PAGE_INFO (or its address, for one that isn't there), what people call it, what
// it's for, and its section on How It Works. parts, howTos, and tour are what its guide tool answers with.
//   A part: { id, name, names, says, at, open }. at: its place on the page, a selector, or [selector, words] for the one whose
//   words or label start with those. open: what to tap first, in order, when it isn't showing: only ever something that opens
//   or switches, never one that saves or changes. A style where it's elsewhere has its own: modern or classic: { at, open,
//   page }, or none (null) when that style doesn't have it. With no at, it's only told in words (an icon's own page, or one
//   for people who aren't signed in); link is its section on How It Works.
//   A how-to: { id, name, names, read, steps: [{ says, part }] }. read: its steps on How It Works. A step with no part is one
//   that's done somewhere else, told in words.
//   says can be another in a style: a part's modern or classic: { says }, and a step's modern or classic: "its words".
//   The tour: the page's parts in order, each said with its own words.
const DAY = "#calendarCard td.isToday", OPEN_DAY = [DAY], ENTRY_FORM = ["#addEntryButton"];
const field = (words) => [".budgetPanel .panelField", words];
const HELP = ["[data-toggle=\"helpView\"]"], TAX_NOW = "#taxesStartCard, #taxesQuestionCard, #taxesPlanCard";
const BILLS_OPEN = ["#pageTitle .foldToggle"], BILL_FORM = [...BILLS_OPEN, "#pageToolbar button.primary"], ACCOUNT_FORM = ["#pageToolbar button.primary"];
// A card that folds, once it's open, and one of Settings' cards, inside its group
const opened = (card) => `${card}:not(.isFolded)`;
const setting = (group, card, heading) => ({ at: opened(`#${card}`), open: [`#${group} > .foldHeading .foldToggle`, `#${heading} .foldToggle`] });

export const SITE = freeze([
  {
    guide: "Using Home", page: "home", name: "Home", names: ["home", "home page", "main page", "front page", "the calendar", "calendar page"], read: "calendar",
    says: "Your calendar: what's in the bank at the end of each day, and everything that changes it.",
    parts: [
      { id: "calendar", name: "The calendar", names: ["calendar", "the weeks", "days", "a day", "today"], says: "Five weeks, starting with this one. Each day shows what's in the bank at its end, and what changes it. Tap a day to open it.", at: "#calendarCard" },
      { id: "today", name: "A day", names: ["open a day", "zoom in", "a certain day", "today's entries"], says: "Tapping a day opens it, with each of its entries, its In Bank, and a + to add one.", at: ".is-editing", open: OPEN_DAY },
      { id: "day-steps", name: "The next day, or the day before", names: ["swipe a day", "swipe to the next day", "change days", "switch days", "the day before", "the day after"], says: "Swipe an open day left or right for the next day or the day before. The left and right arrow keys do it too.", at: ".is-editing", open: OPEN_DAY, modern: { at: ".openDay .dayStep" } },
      { id: "in-bank", name: "In Bank", names: ["in bank", "balance", "bank balance", "how much i have"], says: "What's in the bank today. Every day on the calendar has its own.", at: DAY, modern: { at: "#bankFigure" } },
      { id: "day-bank", name: "A day's In Bank", names: ["fix my balance", "match my bank", "wrong balance", "catchup"], says: "Tap In Bank on an open day to type what your bank really says. The difference goes on that day as an entry titled Catchup.", at: ".is-editing .lineInBank", open: OPEN_DAY },
      { id: "new-entry", name: "New Entry", names: ["new entry", "add an entry", "plus button", "the plus", "add button", "+"], says: "Adds something to your budget, your calendar, or your meals.", at: "#addEntryButton" },
      { id: "entry-kind", name: "Budget Entry, Calendar Entry, or Meal", names: ["kind of entry", "calendar entry", "budget entry", "meal entry"], says: "The buttons across the top of New Entry: a cost or a gain, something on your calendar, or a meal.", at: ".budgetPanel .entryKind", open: ENTRY_FORM },
      { id: "prisms", name: "Prisms", names: ["prisms", "prism", "saved entries", "presets", "templates"], says: "Fills New Entry in from one you saved.", at: ".budgetPanel .presetPickRow", open: ENTRY_FORM },
      { id: "entry-title", name: "An entry's title", names: ["title", "name an entry"], says: "What the entry is. Titles you've used before come up as you type.", at: field("Title"), open: ENTRY_FORM },
      { id: "entry-amount", name: "An entry's amount", names: ["amount", "cost or gain", "cost", "gain"], says: "How much, typed from the cents (1234 is $12.34), and whether it's a cost or a gain.", at: field("Amount"), open: ENTRY_FORM },
      { id: "entry-date", name: "An entry's date", names: ["date", "pick a date"], says: "The day it's on. Type it, or pick it with the calendar button.", at: field("Date"), open: ENTRY_FORM },
      { id: "entry-type", name: "Refraction Type", names: ["refraction type", "refraction types", "regular hidden transfer", "hidden", "transfer"], says: "How an entry counts: Regular changes In Bank, Hidden doesn't, and Transfer moves money to or from an Equity account. Left on Auto, it's Regular unless it matches one already there.", at: field("Refraction Type"), open: ENTRY_FORM },
      { id: "entry-placeholder", name: "Placeholder", names: ["placeholder", "estimate", "a guess", "stand in"], says: "Marks an entry as a stand-in for one you expect but don't know yet.", at: ".budgetPanel .placeholderField", open: ENTRY_FORM },
      { id: "entry-reminder", name: "Remind me", names: ["remind me", "reminder on an entry", "set a reminder"], says: "Reminds you about an entry on a later day. It's off until the date is after today.", at: ".budgetPanel .reminderField", open: ENTRY_FORM },
      { id: "entry-note", name: "Add A Note", names: ["note", "notes", "add a note"], says: "Keeps a note with an entry, as long as you like.", at: ".budgetPanel .noteToggle", open: ENTRY_FORM },
      { id: "entry-add", name: "Add Entry", names: ["save the entry", "add it"], says: "Puts the entry on its day. In Bank changes from that day on.", at: [".budgetPanel .panelButtons button", "Add Entry"], open: ENTRY_FORM },
      { id: "entry", name: "An entry on a day", names: ["edit an entry", "change an entry", "delete an entry", "move an entry", "copy an entry"], says: "Tap an entry on an open day to change it. Hold it down for Edit, Move, Copy, and Delete. One that repeats has Negate or Restore for that day instead.", at: ".is-editing .lineEntry", open: OPEN_DAY },
      { id: "day-add", name: "The + on a day", names: ["add on a day", "add to a day"], says: "Opens New Entry with that day already filled in.", at: ".is-editing .cellAdd", open: OPEN_DAY },
      { id: "months", name: "The month and year", names: ["month", "year", "change the month", "another month", "next month", "last month", "go back"], says: "Moves the calendar to another month or year.", at: "#calendarMonth" },
      { id: "steps", name: "Today, and the arrows", names: ["arrows", "today button", "back to today"], says: "The arrows move the calendar a month, and Today comes back to this week.", at: "#calendarNext" },
      { id: "lowest", name: "Lowest", names: ["lowest", "lowest in bank", "how low will i get", "run low"], says: "The least you'll have in the bank on the calendar's days, and the day it's on.", at: "#lowestCard", modern: { at: "#lowestFigure" } },
      { id: "look-ahead", name: "Look ahead", names: ["look ahead", "further ahead", "months ahead"], says: "How far past the calendar Lowest looks, up to 12 months.", at: "#lookAheadButton", modern: { open: ["#lowestFigure"] } },
      { id: "shown", name: "What The Calendar Shows", names: ["what the calendar shows", "hide entries", "hide my calendar", "show meals"], says: "Three checks: your budget, your calendar's entries, and your meals, each on or off.", at: "#calendarView", modern: { open: ["#viewButton"] } },
      { id: "fractals", name: "Calendar Fractals", names: ["calendar fractals", "which calendars show", "pick calendars", "fractal picker"], says: "Picks which of your calendars show.", at: "#fractalPicker", modern: { open: ["#viewButton"] } },
      { id: "list-mode", name: "List Mode", names: ["list mode", "list view", "see it as a list"], says: "Shows the days as a list instead of weeks.", at: "label.listModeSwitch", modern: { open: ["#viewButton"] } },
      { id: "zoom", name: "Zoom", names: ["zoom", "zoom in on the calendar", "bigger", "closer", "closest"], says: "Tap a day to zoom in on it, with all of its entries.", at: ".is-editing", open: OPEN_DAY, modern: { says: "Shows the days bigger: All Out, Closer, or Closest.", at: "#zoomPick", open: ["#viewButton"] } },
      { id: "always", name: "Always Visible", names: ["always visible", "show entries on every day", "see every entry"], says: "Shows each day's entries without opening it. This style's days always do.", at: "#calendarCard", modern: { says: "Shows each day's entries without opening it.", at: "label.alwaysVisibleSwitch", open: ["#viewButton"] } },
      { id: "undo", name: "Undo and Redo", names: ["undo", "redo", "undo button", "take it back"], says: "Takes back the last change, or puts it back.", at: "#undoButton", modern: { open: ["#changesButton"] } },
      { id: "search", name: "Search", names: ["search", "find", "magnifying glass", "look something up"], says: "Finds entries by their title, their type, or their days.", at: "#searchButton" },
      { id: "search-box", name: "Search's box", names: ["search title", "what to search"], says: "Type a title, or part of one, then tap Search.", at: "#searchTerms", open: ["#searchButton"] },
      { id: "budgets", name: "The budget's name", names: ["budget picker", "switch budgets", "my other budget", "share my budget", "new budget"], says: "Tap it for all your budgets: open another, share one, or make a new one.", at: "#budgetPicker" },
      { id: "bob", name: "Bob's message", names: ["bob", "bobs message", "bobs card"], says: "What needs a look today. Tapping it opens Bob's page.", at: "#bobCard" },
      { id: "help", name: "Home Help", names: ["help", "question mark"], says: "Everything on Home, explained.", at: "#helpView", open: ["[data-toggle=\"helpView\"]"] },
    ],
    howTos: [
      { id: "add-entry", name: "Add a cost or a gain", names: ["add an entry", "add a cost", "add a gain", "add a purchase", "enter an expense", "add money", "log a purchase", "put in what i spent"], read: "how-add-entry", steps: [
        { part: "new-entry", says: "Tap New Entry." }, { part: "entry-title", says: "Type what it is." }, { part: "entry-amount", says: "Type how much, and pick Cost or Gain." }, { part: "entry-date", says: "Pick its day, if it isn't today." }, { part: "entry-add", says: "Tap Add Entry." },
      ] },
      { id: "add-on-day", name: "Add something on a certain day", names: ["add to a day", "add an entry on another day", "add something to friday", "add to a past day"], read: "how-add-on-day", steps: [
        { part: "calendar", says: "Tap the day." }, { part: "day-add", says: "Tap its +. New Entry opens with that day filled in." },
      ] },
      { id: "change-entry", name: "Change, move, copy, or delete an entry", names: ["edit an entry", "change an entry", "move an entry to a different day", "delete an entry", "remove an entry", "copy an entry", "fix a typo", "fix a wrong amount"], read: "how-change-entry", steps: [
        { part: "calendar", says: "Tap the day it's on." }, { part: "entry", says: "Tap the entry to change it, or hold it down to move, copy, or delete it." },
      ] },
      { id: "negate-day", name: "Skip or bring back one day of something that repeats", names: ["negate an entry", "skip a recurring entry one time", "skip rent this month", "leave out one day of a recurring entry", "restore an entry", "bring back an entry i moved", "undo a moved entry", "put a moved entry back"], read: "restore", steps: [
        { part: "calendar", says: "Tap the day it's on." }, { part: "entry", says: "Tap the entry. Negate leaves it out that day only. Restore brings back a day you negated or moved." },
      ] },
      { id: "match-bank", name: "Make In Bank match your bank", names: ["fix my balance", "correct in bank", "match my bank", "in bank is wrong", "set my balance", "reconcile"], read: "how-match-bank", steps: [
        { part: "calendar", says: "Tap today." }, { part: "day-bank", says: "Tap its In Bank, type what your bank says, and save it." },
      ] },
      { id: "see-lowest", name: "See how low your account will get", names: ["see my lowest", "how low will it get", "check if ill run out", "look further ahead"], read: "how-see-lowest", steps: [
        { part: "lowest", says: "Lowest says the least you'll have, and the day." }, { part: "look-ahead", says: "Look ahead picks how much further it looks." },
      ] },
      { id: "use-savings", name: "Put money in savings, or pay a card or a loan", names: ["move money to savings", "transfer to savings", "pay my credit card", "take money out of savings", "make a transfer"], read: "how-use-savings", steps: [
        { part: "new-entry", says: "Tap New Entry." }, { part: "entry-amount", says: "Type the amount as a Cost, or as a Gain to take money out." }, { part: "entry-type", says: "Pick Transfer, then the account." }, { part: "entry-add", says: "Tap Add Entry." },
      ] },
      { id: "add-appointment", name: "Add an appointment, a shift, or a birthday", names: ["add an appointment", "add a birthday", "add an event", "add a shift", "put something on my calendar"], read: "how-add-appointment", steps: [
        { part: "new-entry", says: "Tap New Entry." }, { part: "entry-kind", says: "Pick Calendar Entry at the top, then fill in its title, its day, and its times." },
      ] },
      { id: "add-meal", name: "Plan a meal", names: ["plan a meal", "add a meal", "put dinner on the calendar"], read: "how-add-meal", steps: [
        { part: "new-entry", says: "Tap New Entry." }, { part: "entry-kind", says: "Pick Meal at the top, then fill it in, or start from a recipe." },
      ] },
      { id: "swap-food", name: "Swap a food a meal is missing, or go without it", names: ["substitute a food in a meal", "swap an ingredient in a meal", "use something else in a meal", "a meal is missing a food", "make a meal without an ingredient", "stop a day from being red for a meal"], read: "meal-substitutes", steps: [
        { part: "calendar", says: "Tap the day the meal's on." }, { part: "entry", says: "Tap the meal. Under a food the Pantry doesn't have, Substitute puts another one in its place, and It's OK goes without it. Then tap Save." },
      ] },
      { id: "find-entry", name: "Search for an entry", names: ["search for something", "find an entry", "look for a payment", "find a purchase"], read: "how-find-entry", steps: [
        { part: "search", says: "Tap Search." }, { part: "search-box", says: "Type a title, or part of one. What's coming up shows first." },
      ] },
      { id: "undo-change", name: "Undo a change", names: ["undo a change", "undo something", "take back a change", "i made a mistake"], read: "how-undo-change", steps: [
        { part: "undo", says: "Tap Undo. It covers the changes made since this tab opened. Change Logs has the older ones." },
      ] },
      { id: "show-entries", name: "See every day's entries without opening them", names: ["show entries on the calendar", "see all the entries at once", "make the calendar bigger"], read: "how-show-entries", steps: [
        { part: "always", says: "Turn on Always Visible, so each day shows its entries.", classic: "Each day on the calendar shows its entries already. Tap one to see the ones that don't fit." }, { part: "zoom", says: "Zoom shows them bigger." },
      ] },
      { id: "pick-shown", name: "Pick what the calendar shows", names: ["hide my appointments", "hide my bills", "show only my budget", "show my meals", "pick which calendars show"], read: "how-pick-shown", steps: [
        { part: "shown", says: "Turn your budget, your calendar's entries, and your meals on or off." }, { part: "fractals", says: "Pick which of your calendars show." },
      ] },
      { id: "switch-budget", name: "Switch budgets, or make another", names: ["switch budgets", "open my other budget", "make a new budget", "start another budget", "change budgets"], read: "how-new-budget", steps: [
        { part: "budgets", says: "Tap the budget's name, then the budget to open, or New Budget." },
      ] },
      { id: "share-budget", name: "Share a budget with someone", names: ["share my budget", "add my husband", "add my wife to my budget", "invite someone", "let someone see my budget"], read: "how-share-budget", steps: [
        { part: "budgets", says: "Tap the budget's name, then Share beside it, and type their username or email." },
      ] },
      { id: "set-reminder", name: "Get a reminder for an entry", names: ["set a reminder on something", "remind me about a bill", "add a reminder to an entry"], read: "reminders", steps: [
        { part: "new-entry", says: "Tap New Entry, or tap an entry you have." }, { part: "entry-date", says: "Pick a day after today." }, { part: "entry-reminder", says: "Turn on Remind me, and pick when." },
      ] },
      { id: "add-placeholder", name: "Put in a stand-in for a bill you don't know yet", names: ["add a placeholder", "estimate a bill", "guess an amount"], read: "placeholders", steps: [
        { part: "new-entry", says: "Tap New Entry." }, { part: "entry-placeholder", says: "Turn on Placeholder. It marks the entry as a stand-in until the real one's there." },
      ] },
    ],
    tour: ["calendar", "in-bank", "lowest", "today", "new-entry", "months", "shown", "search", "undo", "budgets", "bob", "help"],
  },
  {
    guide: "Using Bob", page: "bob", name: "Bob", names: ["bobs page", "bob page", "goals", "wavelengths", "the tracker"], read: "bob-page",
    says: "Ask Bob, and what to keep in mind, worked out from your budget: your goals, your wavelengths, the tracker, and Bob's tips.",
    parts: [
      { id: "ask", name: "Ask Bob", names: ["ask bob", "talk to bob", "chat with bob", "the question box", "bobs chat"], says: "Type a question in your own words, or tap Search to find what you typed in your entries.", at: "#askBob" },
      { id: "ask-options", name: "Ask Bob's Options", names: ["ask bobs options", "bobs settings", "help bob learn"], says: "Start Over clears the conversation, Help Bob Learn is a switch, and Remove The Download takes Bob's download off this device.", at: "#askOptions" },
      { id: "highlights", name: "Bob's Highlights", names: ["highlights", "bobs highlights", "quick look"], says: "A line from each of Bob's cards that's on. A red-orange one needs a look.", at: "#bobTop" },
      { id: "bits", name: "Bob's Bits", names: ["bobs bits", "bobs cards", "tips", "turn on a card"], says: "A row for each of Bob's cards. Tap one to see what it's for, and to turn it on or off. They start off.", at: "#bobCardsCard" },
      { id: "goals", name: "Goals", names: ["goals", "goal", "my goals", "savings goal", "new goal"], says: "Amounts for In Bank, the Total, or an Equity account to reach. Tap it to open it. Once it's on, New Goal is in it.", at: "#goalsRow" },
      { id: "goals-window", name: "Goals' switch", names: ["turn goals on", "goals switch", "goals window"], says: "Turns Goals on or off. Off keeps every goal, and only hides them.", at: "#goalsCard", open: ["#goalsRow"] },
      { id: "payday", name: "Payday", names: ["payday card", "payday tip"], says: "About how much usually goes out between paychecks besides your bills, and a heads-up on payday.", at: "#paydayRow" },
      { id: "pace", name: "Spending Pace", names: ["spending pace", "pace"], says: "The last 7 days next to a usual week.", at: "#paceRow" },
      { id: "big-bills", name: "Big Bills", names: ["big bills", "large bills", "yearly bills"], says: "Bills of $200 or more in the next 60 days that don't come every month, and what to set aside for them.", at: "#billsRow" },
      { id: "weekly", name: "Weekly Check", names: ["weekly check", "sunday reminder"], says: "A Sunday reminder to compare In Bank with your bank.", at: "#weeklyRow" },
      { id: "catchup", name: "Catchup Entries", names: ["catchup entries", "catch up", "what slipped by"], says: "What slipped by in the last 30 days, from the Catchup entries.", at: "#catchupRow" },
      { id: "refunds", name: "Refunds", names: ["refunds", "refunds card", "what could i return"], says: "When In Bank is headed below $0, the purchases a refund would cover it with.", at: "#refundRow" },
      { id: "wavelengths", name: "Wavelength Planning", names: ["wavelength planning", "wavelengths", "needs wants and future", "needs", "wants", "spectrum"], says: "What your money is for. Its switch turns it on, and its spectrum shows what each wavelength cost.", at: "#purposesCard" },
      { id: "wavelength-edit", name: "Add Or Change Wavelengths", names: ["add a wavelength", "rename a wavelength", "a wavelengths goal", "a wavelengths max", "wavelength limit"], says: "Names your wavelengths, puts them in order, and gives each a goal or a max.", at: ["#purposesBody button", "Add Or Change"], open: ["#purposesTitle .foldToggle"] },
      { id: "wavelength-days", name: "The spectrum's Days", names: ["wavelength days", "which days the spectrum adds up"], says: "Picks which days the spectrum adds up, on this device.", at: "#purposeDays1Kind", open: ["#purposesTitle .foldToggle"] },
      { id: "wavelength-weeks", name: "Week By Week", names: ["week by week", "wavelengths week by week", "each wavelength every week"], says: "A graph of what each wavelength cost every week.", at: ["#purposesBody button", "Week By Week"], open: ["#purposesTitle .foldToggle"] },
      { id: "spectrum-graph", name: "The Spectrum Graph", names: ["spectrum graph", "graph", "compare on a graph", "line graph"], says: "One graph to compare anything on this page.", at: "#spectrumCard" },
      { id: "spectrum-add", name: "A line to add", names: ["add a line to the graph", "pick what the graph shows"], says: "Pick what to add, then tap Add. The × beside a line takes it off.", at: "#spectrumBody select.spectrumWhat", open: ["#spectrumTitle .foldToggle"] },
      { id: "balances", name: "In Bank And Equity", names: ["in bank and equity", "looking ahead", "equity ahead", "net worth later"], says: "In Bank today, the lowest it gets, and what your Equity accounts hold, now and on a later day.", at: "#balancesCard" },
      { id: "lowest-counts", name: "What Lowest counts", names: ["what lowest counts", "whose lowest"], says: "Picks whose balance Lowest looks at: In Bank's, or an Equity account's.", at: "#balancesBody select.selectInput", open: ["#balancesTitle .foldToggle"] },
      { id: "spending", name: "Paydays And Spending", names: ["paydays and spending", "purchases", "spent besides bills"], says: "Your paydays, what usually goes out between them, and your purchases.", at: "#spendingCard" },
      { id: "bills", name: "Bills And The Tracker", names: ["bills and the tracker", "monthly bills"], says: "What your recurring entries come to each month, big bills ahead, and the tracker.", at: "#billsCard" },
      { id: "tracker", name: "The tracker", names: ["tracker", "the tracker", "categories", "tracker row"], says: "Adds up what you spend and earn on the things you pick, like Food or Gas.", at: ["#billsBody button.bobDataRow", "Tracker"], open: ["#billsTitle .foldToggle"] },
      { id: "tracker-new", name: "New Row", names: ["new row", "add a tracker row", "add a category"], says: "Adds a row to the tracker. Its aliases are the entry titles it counts.", at: [".budgetPanel button", "New Row"], open: ["#billsTitle .foldToggle", ["#billsBody button.bobDataRow", "Tracker"]] },
      { id: "help", name: "Bob Help", names: ["help", "question mark"], says: "Everything on Bob's page, explained.", at: "#helpView", open: HELP },
    ],
    howTos: [
      { id: "set-goal", name: "Set a goal", names: ["set a goal", "add a savings goal", "make a goal", "save for something", "new goal"], read: "how-set-goal", steps: [
        { part: "goals", says: "Tap Goals, under Bob's Bits." }, { part: "goals-window", says: "Turn it on with its switch, then tap New Goal. Pick what it's for, the amount, and a day to reach it by." },
      ] },
      { id: "change-goal", name: "Change or delete a goal", names: ["change a goal", "delete a goal", "edit a goal", "raise a goals amount", "get rid of a goal"], read: "how-set-goal", steps: [
        { part: "goals", says: "Tap Goals to open it, then tap the goal. Change Goal has its amount and its day, and Delete." },
      ] },
      { id: "turn-on-card", name: "Turn one of Bob's cards on or off", names: ["turn on a card", "turn on bobs tips", "turn off a tip", "get warnings on home"], read: "bob-cards", steps: [
        { part: "bits", says: "Tap the card's row under Bob's Bits, then its switch. Warnings, beside the switch, lets it speak up on Home." },
      ] },
      { id: "start-over", name: "Clear your conversation with Bob", names: ["clear our conversation", "delete the chat with bob", "erase what i asked bob"], read: "ask-bob-options", steps: [
        { part: "ask-options", says: "Tap Options, beside Ask Bob, then Start Over. Closing the tab or signing out clears it too." },
      ] },
      { id: "help-bob", name: "Turn Help Bob Learn on or off", names: ["turn off help bob learn", "stop sending my questions", "stop bob sending things", "help bob learn", "let bob learn from me"], read: "help-bob-learn", steps: [
        { part: "ask-options", says: "Tap Options, beside Ask Bob. Help Bob Learn is a switch, for your account on this device." },
      ] },
      { id: "forget-learned", name: "Have Bob forget what he learned", names: ["forget what you learned", "forget what i taught you", "make bob forget", "reset what bob learned"], read: "ask-bob-learns", steps: [
        { part: "ask-options", says: "Tap Options, beside Ask Bob, then Forget What You Learned. It's there once you've picked an answer for him." },
      ] },
      { id: "remove-bob", name: "Take Bob's download off this device", names: ["remove bobs download", "delete bobs download", "uninstall bob", "free up the space bob takes"], read: "ask-bob-download", steps: [
        { part: "ask-options", says: "Tap Options, beside Ask Bob, then Remove The Download. You can get it again any time." },
      ] },
      { id: "use-wavelengths", name: "Sort your money into Needs, Wants, and Future", names: ["use wavelengths", "sort my spending", "set up needs and wants", "budget by category", "put a limit on spending"], read: "wavelength-planning", steps: [
        { part: "wavelengths", says: "Turn Wavelength Planning on. Every entry's form then asks for its wavelength." }, { part: "wavelength-edit", says: "Add Or Change Wavelengths names them, and gives each a goal or a max." },
      ] },
      { id: "add-tracker-row", name: "Track what you spend on something", names: ["add a row to the tracker", "track my spending on food", "add a category", "track groceries"], read: "tracker", steps: [
        { part: "tracker", says: "Open Bills And The Tracker, then tap Tracker." }, { part: "tracker-new", says: "Tap New Row, name it, and add the entry titles it should count." },
      ] },
      { id: "sort-undefined", name: "Sort what's in Undefined", names: ["sort undefined", "clear out undefined", "empty the undefined row", "put undefined entries in a row", "whats undefined on the tracker", "give undefined titles a row"], read: "sort-undefined", steps: [
        { part: "bills", says: "Open Bills And The Tracker, then tap Tracker." }, { part: "tracker", says: "Tap Undefined, then Sort Undefined. Tap the row each title belongs in, and the next one comes up. Above the rows, Count can take only its costs or gains, and Transfers and Interest turn those on or off in the row." },
      ] },
      { id: "compare", name: "Compare things on one graph", names: ["compare on a graph", "graph two things", "add something to the spectrum graph"], read: "spectrum-graph", steps: [
        { part: "spectrum-graph", says: "Open the Spectrum Graph by its title." }, { part: "spectrum-add", says: "Pick what to add, then tap Add. It holds up to 12 lines." },
      ] },
    ],
    tour: ["ask", "highlights", "bits", "goals", "wavelengths", "spectrum-graph", "balances", "spending", "bills", "help"],
  },
  {
    guide: "Using Taxes", page: "taxes", name: "Taxes", names: ["taxes", "tax page"], read: "taxes",
    says: "Bob's questions about your year, then a step-by-step plan for filing your taxes yourself.",
    parts: [
      { id: "questions", name: "Bob's questions", names: ["questions", "tax questions", "start", "filing status", "my filing status", "dependents", "itemize question", "deductions question"], says: "Tap Start, and Bob asks about your year one question at a time. Not Sure is always fine, and any answer can be changed later.", at: TAX_NOW },
      { id: "w2", name: "Your W-2", names: ["w2", "w-2", "upload my w2", "enter my w-2", "1099"], says: "Bob asks for it when he gets to your work. Upload Your W-2 reads a PDF right on your device, or type its boxes in.", at: TAX_NOW },
      { id: "plan", name: "Your Filing Plan", names: ["filing plan", "the plan", "my tax plan", "what to gather", "which forms", "tax forms", "deadlines"], says: "After the questions: what to gather, which forms, the deadlines, and ways to file for free, each with its official page.", at: TAX_NOW },
      { id: "estimate", name: "The estimate", names: ["tax estimate", "estimate", "my refund estimate", "state estimate"], says: "It's in Your Filing Plan: about what you'd get back or owe, for the IRS and your state. It's only an estimate.", at: TAX_NOW },
      { id: "checked", name: "The pages Bob checked", names: ["pages bob checked", "sources", "where the tax figures come from"], says: "The official pages the year's figures come from.", at: "#transitionContainer details.taxesWhy" },
      { id: "answers", name: "Your Answers", names: ["my tax answers", "where my answers are kept", "saved answers"], says: "Your answers stay in this browser. Here they can be saved as a file, opened again, or deleted.", at: "#taxesFilesCard" },
      { id: "save-answers", name: "Save My Answers", names: ["save my answers", "download my answers"], says: "Downloads your answers as a file, to open here or on another device.", at: ["#taxesFilesCard button", "Save My Answers"] },
      { id: "delete-answers", name: "Delete My Answers", names: ["delete my answers", "start my taxes over", "clear my answers"], says: "Takes your answers off this device. It asks first.", at: ["#taxesFilesCard button", "Delete My Answers"] },
      { id: "help", name: "Taxes Help", names: ["help", "question mark"], says: "Everything on Taxes, explained.", at: "#helpView", open: HELP },
    ],
    howTos: [
      { id: "file-taxes", name: "Get a plan for filing your taxes", names: ["file my taxes", "get a tax plan", "start my taxes", "use the taxes page", "see my refund"], read: "how-file-taxes", steps: [
        { part: "questions", says: "Tap Start, and answer Bob's questions. Not Sure is always fine." }, { part: "plan", says: "He makes Your Filing Plan from them: what to gather, the forms, the deadlines, and an estimate." },
      ] },
      { id: "move-answers", name: "Move your tax answers to another device", names: ["move my answers", "use my answers on my computer", "back up my tax answers"], read: "taxes", steps: [
        { part: "save-answers", says: "Tap Save My Answers for a file of them." }, { part: "answers", says: "On the other device, tap Open Saved Answers here and pick that file." },
      ] },
    ],
    tour: ["questions", "checked", "answers", "help"],
  },
  {
    guide: "Using Recurring Entries", page: "recurring", name: "Recurring Entries", names: ["recurring", "recurring entries", "repeating bills", "my bills", "subscriptions page"], read: "recurring",
    says: "Everything that repeats: your paychecks and bills, your calendar's entries, and your meals.",
    parts: [
      { id: "bills", name: "Recurring Budget Entries", names: ["recurring budget entries", "paychecks and bills", "a recurring entry", "my subscriptions", "monthly total", "monthly and yearly"], says: "Your paychecks, bills, and anything else that repeats, with what they come to each month and year. Tap one to change it.", at: "#recurringBudgetCard", open: BILLS_OPEN },
      { id: "new", name: "New Entry", names: ["new recurring entry", "add a bill", "add a paycheck", "add a subscription"], says: "Adds a paycheck, a bill, or anything else that repeats.", at: "#pageToolbar button.primary", open: BILLS_OPEN },
      { id: "frequency", name: "Frequency", names: ["frequency", "how often", "every two weeks", "every month"], says: "How often it lands: every so many days, weeks, or months, counted from its Start Date.", at: ".budgetPanel input.frequencyCount", open: BILL_FORM },
      { id: "start", name: "Start Date", names: ["start date", "first day"], says: "The first day it lands. Every other one is counted from it.", at: [".budgetPanel input.dateInput", "Start Date"], open: BILL_FORM },
      { id: "end", name: "End Date", names: ["end date", "stop repeating", "last payment", "until zero"], says: "The last day it can land. Blank keeps it going.", at: [".budgetPanel input.dateInput", "End Date"], open: BILL_FORM },
      { id: "edit", name: "Edit", names: ["edit recurring entries", "delete several", "reorder"], says: "Moves the rows, puts them in sections, and deletes the ones you pick.", at: ["#pageToolbar button", "Edit"], open: BILLS_OPEN },
      { id: "calendar", name: "Recurring Calendar Entries", names: ["recurring calendar entries", "repeating appointments", "repeating events", "birthdays"], says: "Your calendar's entries that repeat. New Calendar Entry adds one.", at: "#calendarRepeatsCard" },
      { id: "meals", name: "Recurring Meal Entries", names: ["recurring meals", "repeating meals"], says: "Meals that repeat. New Meal Entry adds one.", at: "#mealsCard" },
      { id: "lists", name: "Recurring List Items", names: ["recurring list items", "repeating list items"], says: "List items that come back every so often. They're made on Lists, with Repeat in the item's window.", at: "#listsRepeatsCard" },
      { id: "help", name: "Recurring Entries Help", names: ["help", "question mark"], says: "Everything about entries that repeat, explained.", at: "#helpView", open: HELP },
    ],
    howTos: [
      { id: "add-recurring", name: "Add a paycheck, a bill, or anything that repeats", names: ["add a yearly bill", "add a monthly bill", "add a recurring entry", "make a bill repeat", "add a subscription", "add my paycheck", "add rent every month", "repeat every two weeks"], read: "how-add-recurring", steps: [
        { part: "bills", says: "Tap Recurring Budget Entries to open it." }, { part: "new", says: "Tap New Entry, then type its title and amount, and pick Cost or Gain." }, { part: "frequency", says: "Pick how often it lands." }, { part: "start", says: "Pick the first day it lands, then tap Add Entry." },
      ] },
      { id: "change-recurring", name: "Change or stop something that repeats", names: ["change a recurring entry", "change my rent", "cancel a subscription", "stop a bill", "end a recurring entry", "delete a recurring entry"], read: "recurring", steps: [
        { part: "bills", says: "Tap its row to change it or delete it. Only today and later change." }, { part: "end", says: "Or give it an End Date, the last day it can land." },
      ] },
      { id: "skip-one", name: "Skip or change just one day of a bill", names: ["skip a recurring bill once", "change one paycheck", "move one payment", "change just one day"], read: "recurring-on-the-calendar", steps: [
        { says: "On Home, tap the day, then the entry. What you change there is for that day only, and the rest go on as they were." },
      ] },
      { id: "twice-a-month", name: "Add a paycheck on the 1st and the 15th", names: ["paid twice a month", "1st and 15th", "semimonthly"], read: "frequency-every-n-days-weeks-or-months", steps: [
        { part: "new", says: "Add two entries that come every month, one starting on the 1st and one on the 15th." }, { part: "frequency", says: "Give each its own title, like Paycheck 1st and Paycheck 15th." },
      ] },
    ],
    tour: ["bills", "new", "calendar", "meals", "lists", "help"],
  },
  {
    guide: "Using Equity", page: "accounts", name: "Equity", names: ["equity", "accounts", "my accounts", "savings page", "loans page"], read: "other-accounts",
    says: "Your savings, cash, loans, and cards: what each has now, and what it'll have in six months.",
    parts: [
      { id: "accounts", name: "Your accounts", names: ["my accounts", "savings", "cash", "an account", "a loan", "a card", "in 6 months"], says: "Each account outside your budget's bank account, with its balance today and in six months.", at: "#accountsCard" },
      { id: "account", name: "An account", names: ["change an account", "fix a balance", "account balance", "balance is off", "rename an account", "delete an account", "its entries"], says: "Tap an account to change its balance, its name, its limit, or its interest, and to see its entries.", at: "#accountsCard tbody tr.clickable" },
      { id: "new", name: "New Account", names: ["new account", "add an account", "add a savings account", "add a loan", "add a credit card"], says: "Adds an account. It asks what kind it is first, then shows only the boxes that kind needs.", at: "#pageToolbar button.primary" },
      { id: "balance", name: "Balance today", names: ["balance today", "starting balance", "money owed"], says: "What's in it today. For money owed, tap Negative.", at: [".budgetPanel .panelField", "Balance today"], open: ACCOUNT_FORM },
      { id: "max", name: "Max", names: ["max", "credit limit", "limit"], says: "The most it can hold, like a credit card's limit.", at: [".budgetPanel .panelField", "Max"], open: ACCOUNT_FORM },
      { id: "interest", name: "Add interest", names: ["interest", "apr", "add interest", "yearly rate"], says: "Turns on interest for a card, a loan, or savings. Then type its yearly rate.", at: [".budgetPanel label", "Add interest"], open: ACCOUNT_FORM },
      { id: "escrow", name: "Take out escrow", names: ["escrow", "taxes and insurance on a mortgage"], says: "For a mortgage: the part of each payment that goes to taxes and insurance.", at: [".budgetPanel label", "Take out escrow"], open: ACCOUNT_FORM },
      { id: "edit", name: "Edit", names: ["edit accounts", "move accounts", "sections"], says: "Puts your accounts in order and in sections, and deletes the ones you pick.", at: ["#pageToolbar button", "Edit"] },
      { id: "help", name: "Equity Help", names: ["help", "question mark"], says: "Everything on Equity, explained.", at: "#helpView", open: HELP },
    ],
    howTos: [
      { id: "add-account", name: "Add a savings account, a card, a car loan, or a mortgage", names: ["add an account", "add a savings account", "add my car loan", "put in my credit card", "add a mortgage", "add a loan"], read: "how-add-account", steps: [
        { part: "new", says: "Tap New Account, and pick what kind it is." }, { part: "balance", says: "Type what's in it today. For money owed, tap Negative." }, { part: "interest", says: "Turn on interest if it has any, then tap Add Account." },
      ] },
      { id: "fix-balance", name: "Make an account match the real one", names: ["fix an account balance", "correct my savings balance", "change what i owe", "update my loan balance", "balance is off"], read: "account-catchup", steps: [
        { part: "account", says: "Tap the account, type what's really in it, and tap Save. The difference goes on today as an entry titled Catchup." },
      ] },
      { id: "move-money", name: "Put money in an account, or take it out", names: ["add money to savings", "pay my loan", "pay my card", "take money out of savings"], read: "how-use-savings", steps: [
        { says: "On Home, tap New Entry. Type the amount as a Cost to put money in, or a Gain to take it out." }, { says: "Pick Transfer as its Refraction Type, then the account, and tap Add Entry." },
      ] },
      { id: "add-interest", name: "Give an account interest", names: ["add interest", "set up interest", "put in my apr"], read: "interest", steps: [
        { part: "account", says: "Tap the account." }, { part: "interest", says: "Turn on Add interest, then type its yearly rate and how often it compounds. A statement says both." },
      ] },
    ],
    tour: ["accounts", "account", "new", "edit", "help"],
  },
  {
    guide: "Using the Accrual Calculator", page: "payments", name: "Accrual Calculator", names: ["accrual calculator", "debt calculator", "loan calculator", "interest calculator", "payoff calculator"], read: "payment-calculator",
    says: "When a loan or a card is paid off, or savings reach a goal, and what paying extra does.",
    parts: [
      { id: "kind", name: "Owed or Saved", names: ["owed", "saved", "loan or savings"], says: "Pick Owed for a loan or a card, or Saved for savings.", at: ["#accrualCalculatorCard button", "Owed"] },
      { id: "account", name: "Account", names: ["account", "fill in from an account"], says: "Fills in what In Bank or an Equity account holds today, and its interest. None lets you type your own.", at: ["#accrualCalculatorCard select", "Account"] },
      { id: "balance", name: "The balance", names: ["balance owed", "how much i owe", "goal amount"], says: "What's owed or saved today.", at: ["#accrualCalculatorCard input", "Balance"] },
      { id: "rate", name: "Interest rate", names: ["interest rate", "apr", "compounds"], says: "The yearly rate, as a percent. Blank is none.", at: ["#accrualCalculatorCard input", "Interest rate"] },
      { id: "payment", name: "Payment", names: ["payment", "deposit", "how much i pay"], says: "What goes in each time, and how often.", at: ["#accrualCalculatorCard input", "Payment"] },
      { id: "extra", name: "Extra each payment", names: ["extra payment", "paying extra", "pay more"], says: "Shows how much sooner it's done with that much more each time, and the interest it saves.", at: ["#accrualCalculatorCard input", "Extra each"] },
      { id: "by", name: "Pay it off by", names: ["pay it off by", "reach it by", "by a date"], says: "Works out the payment it takes to be done by that day.", at: ["#accrualCalculatorCard input.dateInput", "Pay it off by"] },
      { id: "results", name: "When It's Paid Off", names: ["results", "paid off date", "total interest"], says: "The day it's done, how many payments, and the interest. It changes as you type.", at: "#accrualResultsCard" },
      { id: "to-goals", name: "Add To Goals", names: ["add to goals", "make it a goal"], says: "Makes a goal on Bob's page that follows these boxes.", at: "#accrualResultsCard button.paymentsGoal" },
      { id: "gems", name: "Gems", names: ["gems", "a gem", "saved balances"], says: "Balances you look at often, saved so you don't type them each time. Tap one to fill the boxes in.", at: "#gemCard" },
      { id: "add-gem", name: "Add Gem", names: ["add a gem", "save a gem", "new gem"], says: "Makes the calculator glow. Fill in only what the gem should keep, name it, then tap Save Gem.", at: ["#gemCard button", "Add Gem"] },
      { id: "help", name: "Accrual Calculator Help", names: ["help", "question mark"], says: "Everything in the Accrual Calculator, explained.", at: "#helpView", open: HELP },
    ],
    howTos: [
      { id: "payoff", name: "See when a loan or a card is paid off", names: ["see when my loan is paid off", "work out a payoff date", "see what paying extra does", "how long to pay off my card"], read: "payment-calculator", steps: [
        { part: "account", says: "Pick the account, or type the balance and the rate yourself." }, { part: "payment", says: "Type what you pay each time." }, { part: "results", says: "The results say when it's done, and the interest." }, { part: "extra", says: "Extra each payment shows what paying more would do." },
      ] },
      { id: "save-gem", name: "Save a gem", names: ["save a gem", "add a gem", "keep my loan in the calculator"], read: "gems", steps: [
        { part: "add-gem", says: "Tap Add Gem, fill in only what it should keep, name it, then tap Save Gem." },
      ] },
    ],
    tour: ["kind", "account", "balance", "payment", "extra", "results", "gems", "help"],
  },
  {
    guide: "Using the Paycheck Calculator", page: "calculator", name: "Paycheck Calculator", names: ["paycheck calculator", "pay calculator", "take home calculator"], read: "calculator",
    says: "Your take-home pay, from your hours, your rates, and your taxes.",
    parts: [
      { id: "pay", name: "Base Pay", names: ["base pay", "hourly pay", "my rate"], says: "What you make an hour.", at: ["#paycheckCalculatorCard input", "Base Pay"] },
      { id: "hours", name: "Hours", names: ["hours", "my hours", "regular hours", "overtime", "overtime hours"], says: "Your regular hours. Overtime's are under them, with its multiplier.", at: ["#paycheckCalculatorCard input", "Regular Hours"] },
      { id: "deductions", name: "Pre-tax Deductions", names: ["deductions", "pre-tax", "health insurance", "401k"], says: "What comes out before tax, like health insurance or a 401(k).", at: ["#paycheckCalculatorCard legend", "Pre-tax"] },
      { id: "taxes", name: "Taxes", names: ["taxes", "fica", "withholding", "state tax"], says: "FICA, federal, and state, each as a percent of what it's taken from.", at: ["#paycheckCalculatorCard legend", "Taxes"] },
      { id: "calculate", name: "Calculate", names: ["calculate", "take home pay"], says: "Shows your take-home pay, and how it adds up step by step.", at: ["#paycheckCalculatorCard button", "Calculate"] },
      { id: "crystals", name: "Crystals", names: ["crystals", "a crystal", "saved paychecks"], says: "Paychecks you calculate often. Tap one to fill the boxes in.", at: "#crystalCard" },
      { id: "add-crystal", name: "Add Crystal", names: ["add a crystal", "save a crystal", "new crystal"], says: "Makes the calculator glow. Fill in only what the crystal should keep, name it, then tap Save Crystal.", at: ["#crystalCard button", "Add Crystal"] },
      { id: "help", name: "Paycheck Calculator Help", names: ["help", "question mark"], says: "How to set it up, and how the math works.", at: "#helpView", open: HELP },
    ],
    howTos: [
      { id: "take-home", name: "Work out your take-home pay", names: ["work out my paycheck", "enter my hours", "figure out my take home", "set up the paycheck calculator"], read: "calculator", steps: [
        { part: "pay", says: "Type what you make an hour. A recent paycheck says it." }, { part: "hours", says: "Type your hours." }, { part: "deductions", says: "Fill in what comes out before tax: $ for a set amount, or % for a share of your pay." }, { part: "taxes", says: "Fill in your taxes, as percents." }, { part: "calculate", says: "Tap Calculate, and compare it with a real paycheck." },
      ] },
      { id: "save-crystal", name: "Save a crystal", names: ["save a crystal", "add a crystal", "keep a paycheck"], read: "crystals", steps: [
        { part: "add-crystal", says: "Tap Add Crystal, fill in only what it should keep, name it, then tap Save Crystal." },
      ] },
    ],
    tour: ["crystals", "pay", "hours", "deductions", "taxes", "calculate", "help"],
  },
  {
    guide: "Using Business", page: "business", name: "Business", names: ["business page", "business", "business mode"], read: "business-mode",
    says: "For a budget with Business Mode on: revenue, expenses, profit, assets, and what each owner put in and took out.",
    parts: [
      { id: "year", name: "The year", names: ["year", "profit", "another year", "last years business"], says: "Profit, revenue, and expenses for a year. Pick another year here.", at: "#businessYearCard" },
      { id: "taxes", name: "Taxes", names: ["business taxes", "taxes card", "schedule c"], says: "The figures whoever does the business's taxes asks for.", at: "#businessTaxesCard" },
      { id: "download", name: "Download For An Accountant", names: ["download for an accountant", "export my business", "csv", "accountant"], says: "Saves those figures, with the year's entries, as a file.", at: ["#businessTaxesCard button", "Download"] },
      { id: "revenue", name: "Revenue", names: ["revenue", "sales", "business income"], says: "What the business made. Tap it to see its entries.", at: "#business-revenue" },
      { id: "expenses", name: "Expenses", names: ["expenses", "business costs", "write offs"], says: "What the business spent. Tap it to see its entries.", at: "#business-expenses" },
      { id: "assets", name: "Assets", names: ["assets", "equipment", "things the business owns"], says: "What the business bought to keep, and sold.", at: "#business-assets" },
      { id: "owners", name: "Owners", names: ["owners", "contributions", "distributions", "owners draw", "edit owners"], says: "What each owner put in and took out. Edit Owners adds or renames them.", at: "#businessOwnersCard" },
      { id: "help", name: "Business Help", names: ["help", "question mark"], says: "Everything on Business, explained.", at: "#helpView", open: HELP },
    ],
    howTos: [
      { id: "enter-business", name: "Put in a business's money", names: ["add a business expense", "add a sale", "enter an asset", "enter a contribution", "enter a distribution", "add business income"], read: "business-entries-help", steps: [
        { says: "On Home, tap New Entry, and add it like any other: a Gain is revenue, and a Cost is an expense." }, { says: "For something the business keeps, or money an owner put in or took out, pick Asset, Contribution, or Distribution as its Refraction Type." },
      ] },
      { id: "add-owner", name: "Add an owner", names: ["add an owner", "rename an owner", "add my partner to the business"], read: "business-mode", steps: [
        { part: "owners", says: "Tap Edit Owners, then Add An Owner, type the name, and tap Save Owners." },
      ] },
      { id: "turn-on", name: "Turn Business Mode on", names: ["turn on business mode", "start business mode", "use this for my business"], read: "business-mode", steps: [
        { says: "Open Budgets, Calendars & Spreadsheets, then Budgets, and tap Business Mode beside the budget. Only the budget's owner can." },
      ] },
    ],
    tour: ["year", "taxes", "revenue", "expenses", "assets", "owners", "help"],
  },
  {
    guide: "Using Snapshot", page: "snapshot", href: "/snapshot.html", name: "Snapshot", names: ["snapshot", "my numbers", "graphs page"], read: "snapshot",
    says: "The numbers and graphs you pick, on one page.",
    parts: [
      { id: "cards", name: "Your cards", names: ["snapshot cards", "my cards", "a card", "show more", "more button"], says: "The numbers and graphs you've picked. More on a card opens what's behind it.", at: "#snapshotView" },
      { id: "edit", name: "Edit", names: ["edit snapshot", "change the cards", "move a card", "take a card off", "remove a card"], says: "Lets you add cards, move them, and take them off. Tap Done when you're finished.", at: "#snapshotEdit" },
      { id: "add", name: "Add a card", names: ["add a card", "new card", "add a graph", "pick my cards"], says: "Adds a card at that spot. Pick a part of the site, then what to show from it.", at: "#snapshotView button.snapshotAdd", open: ["#snapshotEdit"] },
      { id: "compacted", name: "A Compacted card or a Section", names: ["compacted", "compacted card", "section", "a heading", "several numbers in one card"], says: "A Compacted card holds several others, a line for each. A Section is a heading that folds the cards after it. Tap Edit, then a +, and they're the first two choices.", at: ["button.snapshotChoice", "Compacted"], open: ["#snapshotEdit", "#snapshotView button.snapshotAdd"] },
      { id: "icon", name: "Add To Home Screen", names: ["add to home screen", "snapshot icon", "quick snapshot"], says: "Puts this page one tap away on your phone, with no login if you like.", at: "#snapshotHomeScreen" },
      { id: "help", name: "Snapshot Help", names: ["help", "question mark"], says: "Everything on Snapshot, explained.", at: "#helpView", open: HELP },
    ],
    howTos: [
      { id: "change-cards", name: "Pick what Snapshot shows", names: ["add a card to snapshot", "change my snapshot", "put a graph on snapshot", "take a card off snapshot", "customize snapshot"], read: "snapshot", steps: [
        { part: "edit", says: "Tap Edit." }, { part: "add", says: "Tap a + to add a card there. The × on a card takes it off, and ≡ moves it." }, { part: "edit", says: "Tap Done." },
      ] },
      { id: "make-icon", name: "Put Snapshot on your home screen", names: ["snapshot on my phone", "make a snapshot icon", "add snapshot to my home screen"], read: "snapshot-icon", steps: [
        { part: "icon", says: "Tap Add To Home Screen, pick how the icon looks, then follow the steps for your phone." },
      ] },
    ],
    tour: ["cards", "edit", "add", "icon", "help"],
  },
  {
    guide: "Using Recipes", page: "recipes", name: "Kitchen", names: ["kitchen", "recipes", "pantry", "the pantry", "my foods"], read: "recipes",
    says: "Your Pantry, your recipes, and the foods you use.",
    parts: [
      { id: "pantry", name: "The Pantry", names: ["pantry", "food i have", "whats in the pantry", "low at", "expiration"], says: "The food you have on hand. Tap one to change how much there is, when it runs low, or the day it expires.", at: "#pantryCard:has(#pantryToggle[aria-expanded=\"true\"])", open: ["#pantryToggle"] },
      { id: "add-food", name: "+ Food", names: ["add a food", "add food", "new pantry item", "add to the pantry"], says: "Adds a food to the Pantry. Only its name has to be filled in.", at: ["#pantryToolbar button", "+ Food"], open: ["#pantryToggle"] },
      { id: "scan", name: "Scan", names: ["scan", "scan button", "barcode scanner", "barcodes", "camera"], says: "Adds groceries to the Pantry by their barcodes, one after another, with your camera.", at: ["#pantryToolbar button", "Scan"], open: ["#pantryToggle"] },
      { id: "recipes", name: "Recipes", names: ["recipes", "a recipe", "my recipes"], says: "Your recipes. Tap one to open it, or the + at its right to put it on your calendar as a meal.", at: "#recipesCard:has(#recipesToggle[aria-expanded=\"true\"])", open: ["#recipesToggle"] },
      { id: "new-recipe", name: "New Recipe", names: ["new recipe", "add a recipe"], says: "Adds a recipe: its title, its foods, and its notes.", at: ["#recipesToolbar button", "New Recipe"], open: ["#recipesToggle"] },
      { id: "find-recipe", name: "Search recipes", names: ["search recipes", "find a recipe"], says: "Finds your recipes by title.", at: "input.recipeSearchBox", open: ["#recipesToggle"] },
      { id: "foods", name: "Your Foods", names: ["your foods", "food names", "other names for a food"], says: "Every food you've used, with its unit. Give one other names, so they count as the same food.", at: "#foodsCard:has(#foodsToggle[aria-expanded=\"true\"])", open: ["#foodsToggle"] },
      { id: "settings", name: "Kitchen Settings", names: ["kitchen settings", "turn off low food", "meals use the pantry"], says: "Goes to the Kitchen's switches in Settings, like whether meals use up the Pantry.", at: ["#mainContent a", "Kitchen Settings"] },
      { id: "help", name: "Kitchen Help", names: ["help", "question mark"], says: "Everything in the Kitchen, explained.", at: "#helpView", open: HELP },
    ],
    howTos: [
      { id: "stock-pantry", name: "Keep track of the food you have", names: ["add food to the pantry", "keep track of my food", "set when a food runs low", "add an expiration date"], read: "how-add-meal", steps: [
        { part: "pantry", says: "Tap Pantry to open it." }, { part: "add-food", says: "Tap + Food, and type its name. Low At puts it on the Shopping list once it runs low." },
      ] },
      { id: "scan-groceries", name: "Scan groceries into the Pantry", names: ["scan my groceries", "scan a barcode", "use the barcode scanner", "add food with the camera", "add groceries by barcode", "scan food into the pantry"], read: "barcodes", steps: [
        { part: "pantry", says: "Tap Pantry to open it." }, { part: "scan", says: "Tap Scan, and hold each barcode 8 to 10 inches from the camera, one after another. A new one asks which food it is, once." },
      ] },
      { id: "scan-blurry", name: "When a barcode won't scan", names: ["the camera is blurry", "a barcode won't scan", "the scanner isn't reading", "scanning doesn't work", "change the scanner's camera"], read: "barcodes", steps: [
        { part: "pantry", says: "Tap Pantry to open it." }, { part: "scan", says: "Tap Scan, and hold the barcode 8 to 10 inches away, until its stripes look sharp. Still blurry? Tap Next Camera, or change 3×. You can also type the number under the stripes." },
      ] },
      { id: "food-barcodes", name: "Give a food its barcodes", names: ["add a barcode to a food", "change a food's barcode", "two barcodes for one food", "the wrong food comes up for a barcode", "take a barcode off a food"], read: "barcodes", steps: [
        { part: "foods", says: "Tap Your Foods to open it, then tap the food. Its barcodes are there, each with how much is in one: type a number, or tap Scan It. Then tap Save." },
      ] },
      { id: "label-food", name: "Tell two of the same food apart", names: ["label a food", "two brands of the same food", "name the brand of a food", "the number after a food", "the same food with two expiration dates"], read: "several-of-a-food", steps: [
        { part: "pantry", says: "Tap Pantry to open it, then tap the food. Its Label is a word of your own, like the brand or the size. Then tap Save." },
      ] },
      { id: "what-was-used", name: "Say what a meal used", names: ["say what a meal used", "what was used", "a meal used a different food", "we didnt make the meal", "we ate out instead", "put a meal's food back", "the pantry took out the wrong food", "a meal used more or less"], read: "what-was-used", steps: [
        { part: "pantry", says: "Tap Pantry to open it. What Was Used? is over your food once a meal has used some of it. Home asks by itself too, the day after a meal." },
        { says: "Tap What Was Used? Pick the food you used instead, change an amount, or turn off a meal you didn't make. Then tap Remove." },
      ] },
      { id: "add-recipe", name: "Add a recipe", names: ["add a recipe", "save a recipe", "put in a recipe"], read: "the-kitchen-tab", steps: [
        { part: "recipes", says: "Tap Recipes to open it." }, { part: "new-recipe", says: "Tap New Recipe, then fill in its title, its foods, and any notes." },
      ] },
      { id: "plan-recipe", name: "Put a recipe on your calendar", names: ["plan a meal from a recipe", "make a recipe on friday", "add a recipe to my calendar"], read: "meal-entries", steps: [
        { part: "recipes", says: "Tap the + at the recipe's right, and pick its day." },
      ] },
    ],
    tour: ["pantry", "add-food", "scan", "recipes", "new-recipe", "foods", "settings", "help"],
  },
  {
    guide: "Using Lists", page: "lists", name: "Lists", names: ["lists", "shopping list", "grocery list", "to do list"], read: "lists",
    says: "Shopping, and anything else to get or do, in groups.",
    parts: [
      { id: "groups", name: "The group", names: ["groups", "pick a group", "another group"], says: "Picks which group of lists shows.", at: "#listsGroupPick" },
      { id: "list", name: "A list", names: ["a list", "shopping list", "the shopping list", "my list", "check something off"], says: "Its items. Check one off when it's done, and tap one to change it.", at: "#listsView [id^=\"list-\"]" },
      { id: "add-box", name: "The box at the bottom of a list", names: ["add an item", "add to the list", "add milk"], says: "Type what to add, then tap Add.", at: "input.listAddBox" },
      { id: "new-item", name: "New Item", names: ["new item", "add to any list", "item with a day", "repeat an item"], says: "Adds an item to any list, with a day, a reminder, or a repeat if you like.", at: "#newItemButton" },
      { id: "remove", name: "Remove", names: ["remove", "clear checked items", "take off checked items"], says: "Shows at the bottom of a list once something's checked. It takes the checked ones off.", at: "#listsView [id^=\"list-\"]" },
      { id: "edit-lists", name: "Edit Lists", names: ["edit lists", "new list", "add a list", "rename a list", "delete a list"], says: "Adds, renames, moves, and deletes this group's lists.", at: "#editListsButton" },
      { id: "edit-groups", name: "Edit Groups", names: ["edit groups", "new group", "add a group"], says: "Adds, renames, moves, and deletes groups.", at: "#editGroupsButton" },
      { id: "icon", name: "Quick Lists", names: ["quick lists", "lists icon", "lists on my phone"], says: "Makes an icon for your phone's home screen that opens your lists with no login.", at: "#quickListsButton" },
      { id: "help", name: "Lists Help", names: ["help", "question mark"], says: "Everything on Lists, explained.", at: "#helpView", open: HELP },
    ],
    howTos: [
      { id: "add-item", name: "Add something to a list", names: ["add to my shopping list", "put milk on the list", "add an item", "add something to buy"], read: "how-add-to-list", steps: [
        { part: "add-box", says: "Type it in the box at the bottom of the list, then tap Add." }, { part: "new-item", says: "Or tap New Item, to give it a day, a reminder, or a repeat." },
      ] },
      { id: "check-off", name: "Check something off", names: ["check something off", "mark it done", "clear my list", "take something off the list"], read: "lists", steps: [
        { part: "list", says: "Tap the box beside an item to check it off." }, { part: "remove", says: "Tap Remove to take the checked ones off." },
      ] },
      { id: "new-list", name: "Make another list", names: ["make a new list", "add a to do list", "rename a list", "delete a list"], read: "lists", steps: [
        { part: "edit-lists", says: "Tap Edit Lists, then + List, and type its name." },
      ] },
    ],
    tour: ["groups", "list", "add-box", "new-item", "edit-lists", "edit-groups", "help"],
  },
  {
    guide: "Using Change Logs", page: "logs", name: "Change Logs", names: ["change logs", "logs", "history page", "what changed"], read: "change-logs",
    says: "Every change to your budget, and who made it.",
    parts: [
      { id: "changes", name: "The changes", names: ["changes", "a change", "who changed it", "when it changed", "what changed"], says: "Every change, newest first. Tap one to see everything it changed.", at: "#logsCard" },
      { id: "undo", name: "Undo on a change", names: ["undo a change", "undo an older change", "take back a change"], says: "Puts back what was there before that change.", at: "#dataView button.logUndo" },
      { id: "search", name: "Search", names: ["search changes", "find a change", "search the logs"], says: "Finds the changes with every word you type.", at: "#pageSearchButton" },
      { id: "help", name: "Change Logs Help", names: ["help", "question mark"], says: "Everything on Change Logs, explained.", at: "#helpView", open: HELP },
    ],
    howTos: [
      { id: "undo-older", name: "Undo an older change", names: ["undo something from yesterday", "undo an old change", "bring back a deleted entry", "restore something i deleted"], read: "log-undo", steps: [
        { part: "search", says: "Find the change: scroll to it, or tap Search and type a word from it." }, { part: "undo", says: "Tap Undo beside it." },
      ] },
      { id: "see-who", name: "See what changed, and who did it", names: ["see who changed my budget", "see what changed", "check on a change"], read: "log-window", steps: [
        { part: "changes", says: "Tap a change to see all of it, with when it was made and on which device." },
      ] },
    ],
    tour: ["changes", "undo", "search", "help"],
  },
  {
    guide: "Using Budgets, Calendars & Spreadsheets", page: "spreadsheets", name: "Budgets, Calendars & Spreadsheets", names: ["spreadsheets", "connect a calendar", "connected calendars", "manage budgets", "calendar links"], read: "budgets",
    says: "Your budgets and who they're shared with, your calendars, and connecting a work calendar or a spreadsheet.",
    parts: [
      { id: "budgets", name: "Budgets", names: ["budgets", "my budgets", "rename a budget", "delete a budget", "leave a budget"], says: "Your budgets, and the ones shared with you: open, share, rename, or delete one.", at: opened("#budgets"), open: ["#budgetsHeading .foldToggle"] },
      { id: "new-budget", name: "New Budget", names: ["new budget", "another budget", "second budget"], says: "Makes another budget, with a calendar of its own.", at: "#newBudgetButton", open: ["#budgetsHeading .foldToggle"] },
      { id: "business", name: "Business Mode", names: ["business mode", "turn on business mode"], says: "Gives a budget a Business page. Only its owner can turn it on.", at: ["#budgetManager button", "Business Mode"], open: ["#budgetsHeading .foldToggle"] },
      { id: "fractals", name: "Calendar Fractals", names: ["calendar fractals", "my calendars", "calendar colors", "default calendar", "per budget", "export a calendar"], says: "Your calendars: their names, colors, and order, which one new entries start in, and which are this budget's.", at: opened("#fractals"), open: ["#fractalsHeading .foldToggle"] },
      { id: "new-fractal", name: "New Calendar Fractal", names: ["new calendar", "add a calendar fractal", "make another calendar"], says: "Makes another calendar.", at: "#newFractalButton", open: ["#fractalsHeading .foldToggle"] },
      { id: "links", name: "Calendar Fractals' Links", names: ["calendar link", "subscribe", "google calendar", "apple calendar", "outlook", "see my calendar in another app"], says: "Makes a private link, so another calendar app can show your calendar's entries.", at: opened("#fractalLinksCard"), open: ["#fractalLinksHeading .foldToggle"] },
      { id: "sharing", name: "Shared Users", names: ["shared users", "who can see my budget", "stop sharing", "can edit", "remove someone"], says: "Everyone each of your budgets and calendars is shared with, and whether they can edit.", at: "#sharedUsersButton", open: ["#sharingHeading .foldToggle"] },
      { id: "calendars", name: "Automated Calendars & Paychecks", names: ["automated calendars", "work calendar", "paychecks from my shifts", "add calendar", "connected calendar"], says: "Works out your paychecks from the calendar your shifts are on, or shows another calendar's events on yours.", at: opened("#calendarsView"), open: ["#calendarsHeading .foldToggle"] },
      { id: "sheets", name: "Connected Spreadsheets", names: ["connected spreadsheets", "spreadsheet", "google sheets", "excel", "add spreadsheet"], says: "Puts the entries in a spreadsheet you keep on your calendar, and follows it as it changes.", at: opened("#sheetsView"), open: ["#sheetsHeading .foldToggle"] },
      { id: "help", name: "Budgets, Calendars & Spreadsheets Help", names: ["help", "question mark"], says: "Everything on this page, explained.", at: "#helpView", open: HELP },
    ],
    howTos: [
      { id: "add-budget", name: "Make another budget", names: ["make another budget", "add a second budget", "start a new budget"], read: "how-new-budget", steps: [
        { part: "budgets", says: "Tap Budgets to open it." }, { part: "new-budget", says: "Tap New Budget, and give it a name. The budget's name at the top of any page switches between them." },
      ] },
      { id: "connect-paychecks", name: "Get your paychecks from your work calendar", names: ["connect my work calendar", "get paychecks from my shifts", "connect google calendar", "add my schedule", "import my shifts"], read: "how-connect-paychecks", steps: [
        { says: "Verify your email first, in Settings, under Email. Then copy your work calendar's subscription link." }, { part: "calendars", says: "Tap Automated Calendars & Paychecks, then Add Calendar. Paste the link, fill in your pay, check the paychecks it finds, and tap Save Calendar." },
      ] },
      { id: "connect-sheet", name: "Connect a spreadsheet", names: ["connect a spreadsheet", "connect google sheets", "use my excel file", "import my bills"], read: "adding-one", steps: [
        { says: "Verify your email first, in Settings, under Email. Then let anyone with the spreadsheet's link view it." }, { part: "sheets", says: "Tap Connected Spreadsheets, then Add Spreadsheet. Paste its link, pick the cells for each part of an entry, and tap Save." },
      ] },
      { id: "link-calendar", name: "See your calendar in another app", names: ["see my calendar in google calendar", "subscribe to my calendar", "get a calendar link", "put my calendar on my iphone"], read: "calendar-links", steps: [
        { part: "links", says: "Tap Calendar Fractals' Links, then Make A Link. It has buttons for Apple and Google Calendar." },
      ] },
      { id: "stop-sharing", name: "Change who can see a budget", names: ["stop sharing a budget", "remove someone from my budget", "make someone view only", "turn off can edit"], read: "can-edit", steps: [
        { part: "sharing", says: "Tap Sharing, then Shared Users. Turn off someone's Can Edit, or take them off." },
      ] },
      { id: "business-mode", name: "Turn on Business Mode", names: ["turn on business mode", "use this for my business"], read: "business-mode", steps: [
        { part: "business", says: "Under Budgets, tap Business Mode beside the budget." },
      ] },
    ],
    tour: ["budgets", "fractals", "links", "sharing", "calendars", "sheets", "help"],
  },
  {
    guide: "Using Settings", page: "settings", name: "Settings", names: ["settings", "preferences", "options", "my account"], read: "settings",
    says: "Reminders, home screen icons, the style and theme, sounds, signing in, and your account.",
    parts: [
      { id: "reminders", name: "Reminders", names: ["reminders", "notifications", "daily update", "low balance warning", "reminder time"], says: "Turns reminders on for this device or your calendar app, and picks what gets one and when.", ...setting("budgetGroup", "reminderCard", "reminderHeading") },
      { id: "kitchen", name: "Kitchen Settings", names: ["kitchen settings", "low food", "expiring food", "pantry switches", "stop asking what meals used"], says: "Whether meals use up the Pantry, whether Home asks what they used, what goes on the Shopping list by itself, and what glows red (not enough) or orange (expires soon).", ...setting("budgetGroup", "recipesCard", "recipesSettingsHeading") },
      { id: "icons", name: "Home Screen Icons", names: ["home screen icons", "turn off my icons", "full editing", "show balances", "lost phone icon"], says: "What your icons can show and do, and turning them all off.", ...setting("budgetGroup", "iconsCard", "iconsHeading") },
      { id: "outside", name: "Outside Apps", names: ["outside apps", "api key", "key for another app", "revoke a key"], says: "Makes a key that lets another app use your budget, and takes one back.", ...setting("budgetGroup", "outsideCard", "outsideHeading") },
      { id: "theme", name: "Style And Theme", names: ["theme", "dark mode", "colors", "style", "modern", "classic", "old look", "new look", "custom theme"], says: "The style (Modern or Classic) is where everything is. The theme is the colors, and New Custom Theme makes your own.", ...setting("lookGroup", "themeView", "themeHeading") },
      { id: "tabs", name: "Front Page Tabs", names: ["front page tabs", "dock pages", "change my tabs", "pick the tabs"], says: "Picks the three pages beside Home.", ...setting("lookGroup", "tabsView", "tabsHeading") },
      { id: "language", name: "Language And Dates", names: ["language", "date format", "day first", "clock"], says: "How dates and times are written.", ...setting("lookGroup", "languageView", "languageHeading") },
      { id: "sounds", name: "Sounds", names: ["sounds", "music", "mute", "turn off the sound"], says: "The sounds for what you tap, and the music, each with its own volume.", ...setting("lookGroup", "soundView", "soundHeading") },
      { id: "motion", name: "Reduced Motion", names: ["reduced motion", "animations", "too much movement", "waves", "turn off animations"], says: "Holds things still on this device.", ...setting("lookGroup", "motionView", "motionHeading") },
      { id: "email", name: "Email", names: ["email", "change my email", "verify my email", "add an email", "default email"], says: "Your emails: add one, verify it, and pick which gets password reset links.", ...setting("signInGroup", "email", "emailHeading") },
      { id: "password", name: "Password", names: ["password", "change my password", "new password"], says: "Changes your password. Your other devices are signed out.", ...setting("signInGroup", "passwordCard", "passwordHeading") },
      { id: "passkeys", name: "Passkeys", names: ["passkeys", "passkey", "face id", "fingerprint", "touch id", "windows hello"], says: "Lets you sign in with your face, your fingerprint, or your device's PIN.", ...setting("signInGroup", "passkeysCard", "passkeyHeading") },
      { id: "devices", name: "Signed-In Devices", names: ["signed in devices", "sign out everywhere", "lost phone", "log out other devices"], says: "Where you're signed in, and signing out everywhere at once.", ...setting("signInGroup", "devicesCard", "devicesHeading") },
      { id: "device-name", name: "Device Name", names: ["device name", "name this device"], says: "What Change Logs calls this device.", ...setting("signInGroup", "deviceNameView", "deviceNameHeading") },
      { id: "data", name: "Your Data And Privacy", names: ["my data", "download my data", "backup", "upload a backup", "analytics", "export"], says: "Downloads a copy of everything, and brings one back.", ...setting("accountView", "privacyCard", "privacyHeading") },
      { id: "delete", name: "Delete Account", names: ["delete my account", "close my account", "delete account"], says: "Deletes your account and everything in it, for good. It asks for your password.", ...setting("accountView", "deleteCard", "deleteHeading") },
      { id: "updates", name: "Updates", names: ["updates", "whats new", "version", "coming next"], says: "What's new in each version, and what's coming next.", at: "#updatesHeading" },
      { id: "help", name: "Settings Help", names: ["help", "question mark"], says: "Everything in Settings, explained.", at: "#helpView", open: HELP },
    ],
    howTos: [
      { id: "add-reminders", name: "Turn reminders on or off", names: ["turn off notifications", "stop the reminders", "turn on reminders", "turn on notifications", "get notified about bills", "get a daily reminder", "warn me when im low"], read: "how-add-reminders", steps: [
        { part: "reminders", says: "Open Budget And Calendar, then Reminders. Notifications On This Device and the Calendar Link each turn on and off there, with what gets a reminder under them." },
      ] },
      { id: "change-look", name: "Change the theme, or switch between Modern and Classic", names: ["change the theme", "turn on dark mode", "go back to the old look", "switch to classic", "switch to modern", "change the colors", "make my own theme"], read: "how-change-look", steps: [
        { part: "theme", says: "Open Look And Feel, then Style And Theme. Tap a style, and any theme for its colors." },
      ] },
      { id: "change-tabs", name: "Pick the pages beside Home", names: ["change my tabs", "change the dock", "put taxes on my dock", "pick my tabs"], read: "settings", steps: [
        { part: "tabs", says: "Open Look And Feel, then Front Page Tabs, and pick your three. They're the same on every device." },
      ] },
      { id: "stop-motion", name: "Stop things from moving", names: ["turn off animations", "stop the waves", "less motion", "its making me dizzy"], read: "reduced-motion", steps: [
        { part: "motion", says: "Open Look And Feel, then Reduced Motion, and turn it on." },
      ] },
      { id: "add-passkey", name: "Sign in with your face or fingerprint", names: ["set up a passkey", "sign in with face id", "use my fingerprint", "turn on passkeys"], read: "passkeys", steps: [
        { part: "passkeys", says: "Open Signing In And Devices, then Passkeys, and turn it on. It asks for your password once." },
      ] },
      { id: "change-password", name: "Change your password", names: ["change my password", "make a new password", "reset my password"], read: "account-security", steps: [
        { part: "password", says: "Open Signing In And Devices, then Password. Type the old one, then the new one." },
      ] },
      { id: "sign-out-all", name: "Sign out of a lost phone", names: ["sign out everywhere", "i lost my phone", "log out my other devices", "turn off a lost phones icons"], read: "account-security", steps: [
        { part: "devices", says: "Open Signing In And Devices, then Signed-In Devices, and tap Sign Out Everywhere. It stops your home screen icons too." },
      ] },
      { id: "save-copy", name: "Save a copy of everything", names: ["download my data", "back up my budget", "export my budget", "save a copy", "restore a backup"], read: "how-save-copy", steps: [
        { part: "data", says: "Open Your Account, then Your Data And Privacy, and tap Download My Data. Upload A Backup, under it, brings one back." },
      ] },
      { id: "delete-account", name: "Delete your account", names: ["delete my account", "close my account", "erase everything"], read: "settings", steps: [
        { part: "data", says: "Download your data first, if you might want it." }, { part: "delete", says: "Open Your Account, then Delete Account. It can't be undone." },
      ] },
    ],
    tour: ["reminders", "icons", "theme", "tabs", "sounds", "motion", "email", "passkeys", "data", "updates", "help"],
  },
  {
    guide: "Using Menu", page: "menu", href: "/menu/", name: "Menu", names: ["menu", "the menu", "more pages"], read: "layouts",
    says: "Every page that isn't one of your tabs, the home screen icons, and Logout.",
    parts: [
      { id: "money", name: "Money", names: ["money pages", "other pages", "all the pages", "calculators"], says: "Recurring Entries, Equity, the calculators, and Taxes, unless they're one of your tabs.", at: "#menuMoney", classic: { at: "#mainContent a.menuLink" } },
      { id: "budget", name: "Your Budget", names: ["budgets page link", "change logs link"], says: "Budgets, Calendars & Spreadsheets, and Change Logs.", at: "#menuBudget", classic: { at: ["#mainContent a.menuLink", "Budgets"] } },
      { id: "icons", name: "For Your Home Screen", names: ["home screen icons", "icon", "quick icons", "put it on my phone", "add to home screen"], says: "Icons for your phone that open with no login: Quick Budget, Quick Calendar, Quick Lists, and Snapshot.", at: "#menuIcons", classic: null },
      { id: "settings", name: "Settings", names: ["settings link", "open settings"], says: "Goes to Settings.", at: ["#menuMore a.menuLink", "Settings"], classic: { at: ["#mainContent a.menuLink", "Settings"] } },
      { id: "logout", name: "Logout", names: ["logout", "log out", "sign out"], says: "Signs you out on this device.", at: "#logoutButton" },
      { id: "help", name: "Menu Help", names: ["help", "question mark"], says: "What's in the Menu, and how the pages are laid out.", at: "#helpView", open: HELP, classic: null },
    ],
    howTos: [
      { id: "add-icon", name: "Put an icon on your phone's home screen", names: ["add an icon to my phone", "make a quick budget icon", "put it on my home screen", "add the app to my phone", "download the app", "install the app"], read: "how-add-icon", steps: [
        { part: "icons", says: "Pick one under For Your Home Screen: Quick Budget, Quick Calendar, Quick Lists, or Snapshot.", classic: "Pick one: Quick Budget and Quick Calendar are buttons on Home, Quick Lists is on Lists, and Snapshot has Add To Home Screen." }, { says: "Pick its picture and colors, then follow the steps for your phone." },
      ] },
      { id: "sign-out", name: "Sign out", names: ["log out", "sign out", "log off"], read: "account-security", steps: [
        { part: "logout", says: "Tap Logout, at the bottom of the Menu.", classic: "Tap Logout, at the top of any page." },
      ] },
    ],
    tour: ["money", "budget", "icons", "settings", "logout", "help"],
  },
  {
    // (The icons' own pages, and Login, can't be shown to someone signed in: their parts are told in words)
    guide: "Using Quick Budget", page: "quick", href: "/quick.html", name: "Quick Budget", names: ["quick budget", "quick entry", "home screen icon"], read: "quick-entry",
    says: "An icon for your phone's home screen that adds an entry with no login.",
    parts: [
      { id: "form", name: "Its form", names: ["add from my phone", "quick entry form", "add an entry with no login"], says: "Fill it in like New Entry, or tap a prism, then tap Add Entry. It joins your budget the next time Prismal Planning opens on that device." },
      { id: "waiting", name: "Waiting", names: ["waiting", "waiting entries", "entries that didnt join"], says: "Lists the entries that haven't joined your budget yet, to change or delete." },
      { id: "prisms", name: "Prisms", names: ["prisms", "prism on the icon", "add a prism"], says: "Entries you add often. Add Prism saves one, and tapping it fills the form in." },
      { id: "customize", name: "Customize", names: ["customize", "change the icons theme", "icons colors", "icons style", "change the icon"], says: "At the bottom of the icon's own page: its theme and its style. The picture on your home screen is set when the icon's made, so for another one, make the icon again and delete the old one." },
    ],
    howTos: [
      { id: "make-icon", name: "Make a Quick Budget icon", names: ["make a quick budget icon", "add quick budget to my phone", "set up quick budget"], read: "how-add-icon", steps: [
        { says: "Tap Menu, then Quick Budget, under For Your Home Screen.", classic: "Tap Quick Budget, on Home." }, { says: "Pick its picture and colors, then follow the steps for your phone." },
      ] },
      { id: "icon-look", name: "Change how an icon looks", names: ["change an icon", "change the icons picture", "give an icon another theme", "icon looks wrong"], read: "icon-looks", steps: [
        { says: "Open the icon, and scroll to Customize at the bottom for its theme and style." }, { says: "For another picture, make the icon again with the picture you want, then delete the old one from your home screen." },
      ] },
    ],
    tour: ["form", "waiting", "prisms", "customize"],
  },
  {
    guide: "Using Quick Calendar", page: "quickcal", href: "/quickcal.html", name: "Quick Calendar", names: ["quick calendar", "calendar icon"], read: "quick-calendar",
    says: "An icon for your phone's home screen that opens your calendar with no login.",
    parts: [
      { id: "calendar", name: "Its calendar", names: ["calendar on my phone", "see my calendar with no login"], says: "Five weeks of your calendar, moved like Home's. It never shows your budget's money." },
      { id: "entries", name: "An entry on it", names: ["change an entry on the icon", "delete an entry there", "full editing", "dashed edge"], says: "Tap an entry to change it, or hold it down for more. One with a dashed edge hasn't joined your calendar yet." },
      { id: "shards", name: "Shards", names: ["shards", "a shard", "saved calendar entries"], says: "Calendar entries you add often. Tapping one fills New Entry in." },
      { id: "customize", name: "Customize", names: ["customize", "calendar icons theme"], says: "At the bottom of the icon's own page: its theme and its style." },
    ],
    howTos: [
      { id: "make-icon", name: "Make a Quick Calendar icon", names: ["make a quick calendar icon", "put my calendar on my phone", "set up quick calendar"], read: "how-add-icon", steps: [
        { says: "Tap Menu, then Quick Calendar, under For Your Home Screen.", classic: "Tap Quick Calendar, on Home." }, { says: "Pick its picture and colors, then follow the steps for your phone." },
      ] },
    ],
    tour: ["calendar", "entries", "shards", "customize"],
  },
  {
    guide: "Using Quick Lists", page: "quicklists", href: "/quicklists.html", name: "Quick Lists", names: ["quick lists", "lists icon"], read: "quick-lists",
    says: "An icon for your phone's home screen that opens your lists with no login.",
    parts: [
      { id: "lists", name: "Its lists", names: ["lists on my phone", "check things off on my phone", "shopping list icon"], says: "Your lists, changed like the Lists page. Each change is saved right away, and there's no Undo." },
      { id: "offline", name: "With no connection", names: ["offline", "no signal", "no connection", "wont let me change it"], says: "It shows the lists as they were, and they can be changed again once you're back online." },
      { id: "customize", name: "Customize", names: ["customize", "lists icons theme"], says: "At the bottom of the icon's own page: its theme and its style." },
    ],
    howTos: [
      { id: "make-icon", name: "Make a Quick Lists icon", names: ["make a quick lists icon", "put my shopping list on my phone", "set up quick lists"], read: "how-add-icon", steps: [
        { says: "Tap Menu, then Quick Lists, under For Your Home Screen.", classic: "Tap Quick Lists, on Lists." }, { says: "Pick its picture and colors, then follow the steps for your phone." },
      ] },
    ],
    tour: ["lists", "offline", "customize"],
  },
  {
    guide: "Using How It Works", page: "how", href: "/how-it-works.html", name: "How Prismal Planning Works", names: ["how it works", "guide", "manual", "instructions"], read: "overview",
    says: "Every page, feature, and rule, explained in full.",
    parts: [
      { id: "how-to", name: "Step by step", names: ["step by step", "how to do things", "instructions", "tutorial"], says: "The things people do most, one step at a time, in both styles.", link: "how-to" },
      { id: "glossary", name: "Glossary", names: ["glossary", "what words mean", "terms"], says: "What each of the site's own words means.", link: "glossary" },
      { id: "faq", name: "Common questions", names: ["common questions", "faq", "questions"], says: "What people ask most, answered.", link: "faq" },
      { id: "limits", name: "Limits at a glance", names: ["limits", "how many can i have", "maximum"], says: "How many of each thing you can have.", link: "limits" },
    ],
    howTos: [],
    tour: ["how-to", "faq", "glossary", "limits"],
  },
  {
    guide: "Using Privacy and Terms", page: "privacy", href: "/privacy%20and%20terms.html", name: "Privacy Policy & Terms", names: ["privacy policy", "terms", "terms of use", "privacy page"], read: "",
    says: "What's kept about you, what's shared, and the rules for using the site.",
    parts: [
      { id: "policy", name: "The Privacy Policy", names: ["privacy policy", "whats kept", "whats shared", "do you sell my data", "my information"], says: "What's kept about you, why, who else ever sees any of it, and how to have it deleted." },
      { id: "terms", name: "The Terms of Use", names: ["terms of use", "terms of service", "rules"], says: "The rules for using the site, and what it does and doesn't promise." },
      { id: "contact", name: "Reaching us", names: ["contact", "email you", "reach you", "customer service", "support", "get in touch"], says: "Write to admin@prismalplanning.org. The address is at the bottom of every page too." },
    ],
    howTos: [],
    tour: ["policy", "terms", "contact"],
  },
  {
    guide: "Using Login", page: "login", href: "/login.html", name: "Login", names: ["login", "log in page", "sign in page", "sign in", "create an account"], read: "login",
    says: "Signing in, making an account, and getting back in when you forgot your password.",
    parts: [
      { id: "sign-in", name: "Signing in", names: ["sign in", "log in", "username"], says: "Type your username or email and your password, or tap Sign In With A Passkey." },
      { id: "new", name: "New Account", names: ["new account", "sign up", "create an account", "register", "make my wife an account"], says: "Tap New Account? on Login. It's free, for people 18 and older." },
      { id: "forgot", name: "Forgot Password", names: ["forgot password", "reset my password", "cant get in", "locked out"], says: "Tap Forgot Password? on Login, and a link to make a new one goes to your Default email." },
    ],
    howTos: [
      { id: "get-back-in", name: "Get back in when you forgot your password", names: ["forgot my password", "reset my password", "i cant log in", "get back into my account"], read: "account-security", steps: [
        { part: "forgot", says: "On Login, tap Forgot Password? and type your username or email." }, { says: "Open the link in the email it sends to your Default email, and make a new password." },
      ] },
      { id: "sign-up", name: "Make an account", names: ["make an account", "sign up", "create an account for someone"], read: "login", steps: [
        { part: "new", says: "Sign out first if you're signed in. Then on Login, tap New Account? and fill it in." }, { says: "Tap the link in the email it sends, to verify your address." },
      ] },
    ],
    tour: ["sign-in", "new", "forgot"],
  },
]);
