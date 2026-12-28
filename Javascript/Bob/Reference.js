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
//   page }, or none (null) when that style doesn't have it.
//   A how-to: { id, name, names, read, steps: [{ says, part }] }. read: its steps on How It Works, whose words Bob shows.
//   The tour: the page's parts in order, each said with its own words.
const DAY = "#calendarCard td.isToday", OPEN_DAY = [DAY], ENTRY_FORM = ["#addEntryButton"];
const field = (words) => [".budgetPanel .panelField", words];

export const SITE = freeze([
  {
    guide: "Using Home", page: "home", name: "Home", names: ["home", "home page", "main page", "front page", "the calendar", "calendar page"], read: "calendar",
    says: "Your calendar: what's in the bank at the end of each day, and everything that changes it.",
    parts: [
      { id: "calendar", name: "The calendar", names: ["calendar", "the weeks", "days", "a day", "today"], says: "Five weeks, starting with this one. Each day shows what's in the bank at its end, and what changes it. Tap a day to open it.", at: "#calendarCard" },
      { id: "today", name: "A day", names: ["open a day", "zoom in", "a certain day", "today's entries"], says: "Tapping a day opens it, with each of its entries, its In Bank, and a + to add one.", at: ".is-editing", open: OPEN_DAY },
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
      { id: "entry", name: "An entry on a day", names: ["edit an entry", "change an entry", "delete an entry", "move an entry", "copy an entry"], says: "Tap an entry on an open day to change it. Hold it down for Edit, Move, Copy, and Delete.", at: ".is-editing .lineEntry", open: OPEN_DAY },
      { id: "day-add", name: "The + on a day", names: ["add on a day", "add to a day"], says: "Opens New Entry with that day already filled in.", at: ".is-editing .cellAdd", open: OPEN_DAY },
      { id: "months", name: "The month and year", names: ["month", "year", "change the month", "another month", "next month", "last month", "go back"], says: "Moves the calendar to another month or year.", at: "#calendarMonth" },
      { id: "steps", name: "Today, and the arrows", names: ["arrows", "today button", "back to today"], says: "The arrows move the calendar a month, and Today comes back to this week.", at: "#calendarNext" },
      { id: "lowest", name: "Lowest", names: ["lowest", "lowest in bank", "how low will i get", "run low"], says: "The least you'll have in the bank on the calendar's days, and the day it's on.", at: "#lowestCard", modern: { at: "#lowestFigure" } },
      { id: "look-ahead", name: "Look ahead", names: ["look ahead", "further ahead", "months ahead"], says: "How far past the calendar Lowest looks, up to 12 months.", at: "#lookAheadButton", modern: { open: ["#lowestFigure"] } },
      { id: "shown", name: "What The Calendar Shows", names: ["what the calendar shows", "hide entries", "hide my calendar", "show meals"], says: "Three checks: your budget, your calendar's entries, and your meals, each on or off.", at: "#calendarView", modern: { open: ["#viewButton"] } },
      { id: "fractals", name: "Calendar Fractals", names: ["calendar fractals", "which calendars show", "pick calendars", "fractal picker"], says: "Picks which of your calendars show.", at: "#fractalPicker", modern: { open: ["#viewButton"] } },
      { id: "list-mode", name: "List Mode", names: ["list mode", "list view", "see it as a list"], says: "Shows the days as a list instead of weeks.", at: "label.listModeSwitch", modern: { open: ["#viewButton"] } },
      { id: "zoom", name: "Zoom", names: ["zoom", "zoom in on the calendar", "bigger", "closer", "closest"], says: "Shows the days bigger: All Out, Closer, or Closest. In Classic, tapping a day zooms in on it instead.", at: ".is-editing", open: OPEN_DAY, modern: { at: "#zoomPick", open: ["#viewButton"] } },
      { id: "always", name: "Always Visible", names: ["always visible", "show entries on every day", "see every entry"], says: "Shows each day's entries without opening it. In Classic, the days always do.", at: "#calendarCard", modern: { at: "label.alwaysVisibleSwitch", open: ["#viewButton"] } },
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
      { id: "change-entry", name: "Change, move, copy, or delete an entry", names: ["edit an entry", "change an entry", "move an entry to a different day", "delete an entry", "remove an entry", "copy an entry", "fix a typo"], read: "how-change-entry", steps: [
        { part: "calendar", says: "Tap the day it's on." }, { part: "entry", says: "Tap the entry to change it, or hold it down to move, copy, or delete it." },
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
      { id: "find-entry", name: "Search for an entry", names: ["search for something", "find an entry", "look for a payment", "find a purchase"], read: "how-find-entry", steps: [
        { part: "search", says: "Tap Search." }, { part: "search-box", says: "Type a title, or part of one. What's coming up shows first." },
      ] },
      { id: "undo-change", name: "Undo a change", names: ["undo a change", "undo something", "take back a change", "i made a mistake"], read: "how-undo-change", steps: [
        { part: "undo", says: "Tap Undo. It covers the changes made since this tab opened. Change Logs has the older ones." },
      ] },
      { id: "show-entries", name: "See every day's entries without opening them", names: ["show entries on the calendar", "see all the entries at once", "make the calendar bigger"], read: "how-show-entries", steps: [
        { part: "always", says: "Turn on Always Visible, so each day shows its entries. Classic's days always do." }, { part: "zoom", says: "Zoom shows them bigger." },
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
  { guide: "Using Bob", page: "bob", name: "Bob", names: ["bobs page", "bob page", "goals", "wavelengths", "the tracker"], read: "bob-page", says: "What to keep in mind, worked out from your budget: your goals, your wavelengths, the tracker, and Bob's tips." },
  { guide: "Using Taxes", page: "taxes", name: "Taxes", names: ["taxes", "tax page"], read: "taxes", says: "Bob's questions about your year, then a step-by-step plan for filing your taxes yourself." },
  { guide: "Using Recurring Entries", page: "recurring", name: "Recurring Entries", names: ["recurring", "recurring entries", "repeating bills", "my bills", "subscriptions page"], read: "recurring", says: "Everything that repeats: your paychecks and bills, your calendar's entries, and your meals." },
  { guide: "Using Equity", page: "accounts", name: "Equity", names: ["equity", "accounts", "my accounts", "savings page", "loans page"], read: "other-accounts", says: "Your savings, cash, loans, and cards: what each has now, and what it'll have in six months." },
  { guide: "Using the Accrual Calculator", page: "payments", name: "Accrual Calculator", names: ["accrual calculator", "debt calculator", "loan calculator", "interest calculator", "payoff calculator"], read: "payment-calculator", says: "When a loan or a card is paid off, or savings reach a goal, and what paying extra does." },
  { guide: "Using the Paycheck Calculator", page: "calculator", name: "Paycheck Calculator", names: ["paycheck calculator", "pay calculator", "take home calculator"], read: "calculator", says: "Your take-home pay, from your hours, your rates, and your taxes." },
  { guide: "Using Business", page: "business", name: "Business", names: ["business page", "business", "business mode"], read: "business-mode", says: "For a budget with Business Mode on: revenue, expenses, profit, assets, and what each owner put in and took out." },
  { guide: "Using Snapshot", page: "snapshot", href: "/snapshot.html", name: "Snapshot", names: ["snapshot", "my numbers", "graphs page"], read: "snapshot", says: "The numbers and graphs you pick, on one page." },
  { guide: "Using Recipes", page: "recipes", name: "Kitchen", names: ["kitchen", "recipes", "pantry", "the pantry", "my foods"], read: "recipes", says: "Your Pantry, your recipes, and the foods you use." },
  { guide: "Using Lists", page: "lists", name: "Lists", names: ["lists", "shopping list", "grocery list", "to do list"], read: "lists", says: "Shopping, and anything else to get or do, in groups." },
  { guide: "Using Change Logs", page: "logs", name: "Change Logs", names: ["change logs", "logs", "history page", "what changed"], read: "change-logs", says: "Every change to your budget, and who made it." },
  { guide: "Using Budgets, Calendars & Spreadsheets", page: "spreadsheets", name: "Budgets, Calendars & Spreadsheets", names: ["spreadsheets", "connect a calendar", "connected calendars", "manage budgets", "calendar links"], read: "budgets", says: "Your budgets and who they're shared with, your calendars, and connecting a work calendar or a spreadsheet." },
  { guide: "Using Settings", page: "settings", name: "Settings", names: ["settings", "preferences", "options", "my account"], read: "themes", says: "Reminders, home screen icons, the style and theme, sounds, signing in, and your account." },
  { guide: "Using Menu", page: "menu", href: "/menu/", name: "Menu", names: ["menu", "the menu", "more pages"], read: "layouts", says: "Every page that isn't one of your tabs, the home screen icons, and Logout." },
  { guide: "Using Quick Budget", page: "quick", href: "/quick.html", name: "Quick Budget", names: ["quick budget", "quick entry", "home screen icon"], read: "quick-entry", says: "An icon for your phone's home screen that adds an entry with no login." },
  { guide: "Using Quick Calendar", page: "quickcal", href: "/quickcal.html", name: "Quick Calendar", names: ["quick calendar", "calendar icon"], read: "quick-calendar", says: "An icon for your phone's home screen that opens your calendar with no login." },
  { guide: "Using Quick Lists", page: "quicklists", href: "/quicklists.html", name: "Quick Lists", names: ["quick lists", "lists icon"], read: "quick-lists", says: "An icon for your phone's home screen that opens your lists with no login." },
  { guide: "Using How It Works", page: "how", href: "/how-it-works.html", name: "How Prismal Planning Works", names: ["how it works", "guide", "manual", "instructions"], read: "overview", says: "Every page, feature, and rule, explained in full." },
  { guide: "Using Privacy and Terms", page: "privacy", href: "/privacy%20and%20terms.html", name: "Privacy Policy & Terms", names: ["privacy policy", "terms", "terms of use", "privacy page"], read: "", says: "What's kept about you, what's shared, and the rules for using the site." },
  { guide: "Using Login", page: "login", href: "/login.html", name: "Login", names: ["login", "log in page", "sign in page", "sign in", "create an account"], read: "account-security", says: "Signing in, making an account, and getting back in when you forgot your password." },
]);
