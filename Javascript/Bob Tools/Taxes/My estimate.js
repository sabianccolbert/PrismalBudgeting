// What someone might owe or get back, and a state's own tax. The estimate itself is the Taxes page's, from its questions, and
// it stays there: he says so, then what does help from here (itemizing or not, what's taken out of a paycheck, side work with
// nothing taken out). For a state: whether it taxes wages, when its return is due, whether places in it have a tax of their
// own, and its tax agency. (See Bob/Budget.js for what a tool is given and gives back.)

const SECTIONS = [
  { id: "itemize", name: "Itemize Or Not", about: "Itemizing or not", words: ["itemize", "itemized", "itemizing", "standard deduction", "write off", "write offs", "deductions"] },
  { id: "withheld", name: "What's Taken Out", about: "The tax taken out of your pay", words: ["withholding", "withheld", "withhold", "w4", "w-4", "taken out", "take out", "comes out", "allowances"] },
  { id: "side", name: "Tax On Side Work", about: "Tax on side work", words: ["side job", "side work", "side gig", "side hustle", "freelance", "gig", "self employed", "self-employed", "1099", "uber", "doordash", "set aside", "tips", "cash job"] },
  { id: "owing", name: "If I Can't Pay", about: "When you can't pay what you owe", words: ["cant pay", "can't pay", "cannot pay", "payment plan", "installment", "afford to pay the irs", "owe the irs"] }
];
const KEYS = { single: "single", married: "mfj", separate: "mfs", head: "hoh", widowed: "mfj" };
const NAMES = { single: "filing single", married: "married filing together", separate: "married filing separately", head: "as a head of household", widowed: "as a surviving spouse" };

export function run(details, { way, asked, read, named }) {
  const said = asked.toLowerCase(), { today, money, whole, weekday, away, list, sum, cents } = read, tax = read.taxes(), kind = way.split("/")[1];
  const lines = [], cards = [], offers = [], links = [], figures = {};
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  const offer = (says, to, asks, section) => { if (asks !== said && !offers.some(one => one.says === says)) offers.push({ says, way: to, asks, ...(section ? { section } : {}) }); };
  if (!tax) return { understood: "Your taxes", text: ["The tax figures didn't load just now. The Taxes page has them, and asking again tries again."], cards, offers: [{ says: "What's Coming Up", way: "Home/Coming up", asks: "what's coming up" }], figures };
  const link = (key) => { const [name, url] = tax.links[key]; links.push({ name, url }); }, year = tax.year, F = tax.figures(year);
  let ask = null, understood = "What you'd owe or get back";
  figures.year = year;
  if (kind === "State taxes") state(); else mine();

  function mine() {
    const chosen = named(SECTIONS)[0]?.id || "", status = details.status, key = KEYS[status], parts = { itemize, withheld, side, owing };
    if (chosen) parts[chosen]();
    say(chosen ? "The Taxes page works the rest out from a few questions, and shows what you'd owe or get back as you answer." : `I can't say that from your budget alone: it depends on your pay before taxes, what was taken out, and who's on your return. The Taxes page asks, and shows what you'd owe or get back for ${year} as you answer.`);
    if (!chosen) {
      const back = lately(/\b(tax|irs|state|federal)\b.*\brefund\b|\brefund\b.*\b(tax|irs)\b/i, (one) => one.amount > 0), paid = lately(/\birs\b|\b(federal|state|income|estimated) tax(es)?\b|\btaxes\b/i, (one) => one.amount < 0);
      if (back) { say(`In your budget, the last tax refund was ${money(back.amount)} on ${weekday(back.date)}.`); figures.back = back.amount; }
      if (paid) { say(`The last tax payment was ${money(-paid.amount)} on ${weekday(paid.date)}.`); figures.paid = -paid.amount; }
      say("A refund is what was taken out past what you owe, so a bigger one means smaller paychecks all year. Form W-4, from your employer, changes how much is taken out.");
      side(true);
    }
    links.unshift(tax.page); link("account");
    for (const one of SECTIONS) if (one.id !== chosen && one.id !== "owing" && offers.length < 3) offer(one.name, "Taxes/My estimate", { itemize: "should i itemize or take the standard deduction", withheld: "is enough tax taken out of my pay", side: "how much should i set aside for taxes on side work" }[one.id], one.id);
    offer("My Tax Bracket", "Taxes/Brackets", "what's my tax bracket");
    if (chosen) understood = SECTIONS.find(one => one.id === chosen).about;

    function itemize() {
      const standard = key ? F.standard[key] : null; figures.standard = standard || F.standard.single;
      say(standard ? `Itemizing helps only when it comes to more than the standard deduction, which is ${whole(standard)} ${NAMES[status]} for ${year}.` : `Itemizing helps only when it comes to more than the standard deduction: for ${year}, ${whole(F.standard.single)} filing single, or ${whole(F.standard.mfj)} married filing together.`);
      say(`What counts: mortgage interest, state and local taxes (${whole(F.salt.cap)} at most), gifts to charity, and medical costs past 7.5% of your income. Most people come out ahead with the standard deduction.`);
      say("Student loan interest and money put into an IRA or an HSA come off either way.");
      link("newDeductions");
    }
    function withheld() {
      const pay = read.pay();
      say("Form W-4, from your employer, sets how much federal tax comes out of each paycheck. You can turn in a new one any time, and a new job, a second job, a wedding, or a baby is a good reason to.");
      if (pay.used) { const now = pay.of(), part = read.share(now.taxes, now.gross); if (now.gross > 0) { figures.taken = now.taxes; say(`By your Paycheck Calculator, taxes take ${money(now.taxes)} of ${money(now.gross)}, ${part}% of each paycheck.`); } }
      say("The IRS's Tax Withholding Estimator, on irs.gov, says what to put on it from your last pay stub.");
      say("A big refund means too much came out, and a big bill means too little.");
    }
    function owing() {
      say("File on time even if you can't pay it all: the penalty for not filing is bigger than the one for not paying.");
      say("Pay what you can by the due date, and ask the IRS for a payment plan for the rest. Most people can set one up online.");
      const due = tax.deadlines(year, "").find(one => one.id === "federal"); if (due && due.day >= today) say(`Your federal return for ${year} is due ${weekday(due.day)}, ${away(due.day)}.`);
      link("plans"); link("pay");
    }
    // (Work with nothing taken out: what's gone in from it this year, and the part Social Security and Medicare take)
    function side(short = false) {
      const { rate, medicare, seShare } = F.socialSecurity, part = rate + medicare, from = read.dayOf(`${year}-01-01`), some = read.entries(read.later(read.oldest(), from), today).filter(one => one.amount > 0 && one.type === "regular" && /\b(side|gig|freelance|uber|lyft|doordash|instacart|odd jobs?|babysit\w*|tips)\b/i.test(one.title)), all = sum(some);
      if (short && !all) return;
      const names = [...new Set(some.map(one => one.title))].slice(0, 2);
      if (all) { figures.side = all; figures.sideTax = cents(all * seShare / 100 * part / 100); }
      if (short) { say(`${list(names)} brought in ${money(all)} so far in ${year}. If no tax was taken out of it, ask me about tax on side work.`); return; }
      say(`Work with no tax taken out owes Social Security and Medicare on top of income tax: ${part}% of ${seShare}% of what's left after its costs.`);
      if (all) say(`${list(names)} brought in ${money(all)} so far in ${year}: about ${money(figures.sideTax)} for that if it had no costs, plus your bracket's share.`);
      say("Setting aside a quarter to a third of it covers most people. If you'd owe $1,000 or more, the IRS wants it in quarterly payments.");
      link("scheduleSE"); link("estimated");
    }
  }
  // The last entry like that in the past 14 months
  function lately(pattern, test) { return read.entries(read.later(read.oldest(), read.addMonths(today, -14)), today).filter(one => pattern.test(one.title) && test(one) && one.type !== "hidden").at(-1); }

  function state() {
    const code = tax.stateIn(asked) || details.state, one = tax.states[code], none = Object.values(tax.states).filter(item => item.none).map(item => item.name).sort();
    understood = one ? `${one.name}'s taxes` : "State taxes"; figures.state = code || null;
    if (!one) {
      say(`Tell me the state, and I'll say what I know about it. ${list(none)} don't tax wages; the other states do.`); ask = { says: "Which state?" };
      say("A state's return is apart from the federal one, and usually due the same day.");
    } else if (one.none) {
      say(`${one.name} doesn't tax wages, so a pay stub there shows no state income tax. Federal income tax, Social Security, and Medicare still come out.`);
      say("If you live in or worked in another state for part of the year, that state may want a return of its own.");
    } else {
      const due = tax.deadlines(year, code).find(item => item.id === "state");
      say(`${one.name} has its own income tax, so it comes out of pay there, and a state return goes with your federal one.`);
      if (due) { say(`${one.name}'s return for ${year} is due ${weekday(due.day)}, ${away(due.day)}.`); figures.due = due.day; }
      if (tax.local.includes(code)) say(`Some cities or counties in ${one.name} have an income or wage tax of their own too, so a pay stub can show one.`);
      say("I don't have its rates yet: its tax agency does, with its forms and where a state refund is.");
    }
    link("states"); if (one && tax.local.includes(code)) link("localTaxes"); if (/\b(two|both|another|other|across|commut\w+|different) states?\b/.test(said)) link("reciprocity");
    say("The Taxes page asks for your state, and puts its return in your plan.");
    offer("What's Taken Out", "Taxes/My estimate", "is enough tax taken out of my pay", "withheld"); offer("What's Due When", "Taxes/Deadlines", "when are taxes due"); offer("My Paycheck", "Paycheck Calculator/Paychecks", "what's my take home for 40 hours");
  }

  return { understood, text: lines.slice(0, 6), cards: cards.slice(0, 3), offers: offers.slice(0, 4), links: links.slice(0, 4), figures, ...(ask ? { ask } : {}) };
}
