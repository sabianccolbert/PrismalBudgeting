// Filing a tax return: when each part is due (and more time to file), the free ways to file, what to gather (with what this
// budget has that goes with it), and where a refund is. The days and the income lines are Taxes.js's; how long a refund
// takes is the IRS's own page's (irs.gov/refunds and its amended return page, read December 28, 2026). (See Bob/Budget.js
// for what a tool is given and gives back.)

const SECTIONS = [
  { id: "extension", name: "More Time To File", words: ["extension", "extend", "more time", "4868", "late", "missed", "behind", "past due", "didnt file", "never filed"] },
  { id: "estimates", name: "Estimated Payments", words: ["quarterly", "quarterlies", "estimated", "estimate", "1040-es", "quarter"] },
  { id: "papers", name: "When Forms Come", words: ["w2 come", "w-2 come", "get my w2", "get my w-2", "1099 come", "forms come", "employer send", "when do w2s", "when will i get my w2", "w-2s", "w2s"] },
  { id: "state", name: "My State's Deadline", words: ["state return", "state taxes", "state tax"] }
];
// What an entry's title says to gather for it
const GOES = [
  [/\b(day ?care|child ?care|baby ?sit\w*|nanny|after ?school|preschool)\b/i, "the care provider's name, address, and taxpayer ID"], [/\bstudent loans?\b/i, "Form 1098-E, for the interest"], [/\bmortgage\b/i, "Form 1098, for the interest"],
  [/\b(tuition|college|university)\b/i, "Form 1098-T"], [/\b(donat\w+|charity|church|tithes?|offering)\b/i, "the receipts, if you itemize"], [/\b(property tax\w*)\b/i, "the bill, if you itemize"], [/\bmarketplace|healthcare\.gov\b/i, "Form 1095-A"], [/\bunemployment\b/i, "Form 1099-G"], [/\bsocial security\b/i, "Form SSA-1099"]
];
// (When the IRS opens for the year, not when a return is due)
const OPENS = /\b(when|how (soon|early)|what (day|date)|earliest)\b.*\b(can|could|may|am i able|does the irs|will the irs|earliest|soonest)\b.*\b(file|filing|start|open|take|taking|accept|accepting|do (my|our) (taxes|return))\b/i;
const WORK = /\b(freelance|side (job|gig|work|hustle)|gig|uber|lyft|doordash|instacart|contract|self[- ]employed|1099[- ]?nec)\b/i;

export function run(details, { way, asked, read, named }) {
  const said = asked.toLowerCase(), { today, money, whole, weekday, day, list, away, plural } = read, tax = read.taxes(), kind = way.split("/")[1];
  const lines = [], cards = [], offers = [], links = [], figures = {};
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  const offer = (says, to, asks, section) => { if (asks !== said && !offers.some(one => one.says === says)) offers.push({ says, way: to, asks, ...(section ? { section } : {}) }); };
  if (!tax) return { understood: "Filing taxes", text: ["The tax days and figures didn't load just now. The Taxes page has them, and asking again tries again."], cards, offers: [{ says: "What's Coming Up", way: "Home/Coming up", asks: "what's coming up" }], figures };
  const link = (key) => { const [name, url] = tax.links[key]; links.push({ name, url }); }, year = tax.figures(tax.year)?.dates ? tax.year : tax.years.filter(one => tax.figures(one).dates).at(-1), F = tax.figures(year);
  figures.year = year;
  ({ Deadlines: deadlines, "Free filing": free, "What to gather": gather, "Refund status": refund })[kind]();

  function deadlines() {
    const chosen = named(SECTIONS)[0]?.id || "", dates = tax.deadlines(year, tax.stateIn(asked) || details.state || ""), of = (id) => dates.find(one => one.id === id), federal = of("federal"), extended = of("extended"), estimates = dates.filter(one => one.id === "estimate" || one.id === "lastEstimate"), state = of("state");
    const next = dates.filter(one => one.day >= today).sort((a, b) => a.day - b.day)[0], late = federal.day < today;
    Object.assign(figures, { federal: federal.day, extended: extended.day, next: next?.day || null });
    // (A year whose days aren't out: the one there is, said as that)
    if (details.year && details.year !== year && details.year !== year + 1) say(`I have the days for ${year}'s return, not ${details.year}'s.${details.year < year ? " An older return can still be filed, and a refund claimed for up to 3 years after it was due." : ""}`);
    const main = () => say(`Your federal return for ${year} ${late ? "was" : "is"} due ${weekday(federal.day)}, ${away(federal.day)}.`);
    const more = () => say(`Form 4868, sent by ${day(federal.day)}, gives you until ${weekday(extended.day)} to file. It isn't more time to pay: what you expect to owe is still due ${day(federal.day)}.`);
    if (chosen === "extension") {
      more(); main();
      say("If you're late or can't pay it all, file anyway as soon as you can: the penalty for not filing is bigger than the one for not paying, and the IRS has payment plans.");
      link("extension"); link("plans");
    } else if (chosen === "estimates") {
      const ahead = estimates.filter(one => one.day >= today); figures.estimates = ahead.length;
      say(ahead.length ? `The next estimated tax payment is due ${weekday(ahead[0].day)}, ${away(ahead[0].day)}.` : `${year + 1}'s estimated tax payments are all past.`);
      if (ahead.length > 1) say(`After that: ${list(ahead.slice(1, 5).map(one => weekday(one.day)))}.`);
      say("They're for money no tax is taken out of, like side work or a business. If enough comes out of your paychecks, you don't need to send any.");
      main(); link("estimated"); link("pay");
    } else if (chosen === "papers") {
      const forms = of("forms"); say(`W-2s and 1099-NECs are due to you by ${weekday(forms.day)}, ${away(forms.day)}.`);
      say("If one doesn't come, ask who paid you first. After February, the IRS can ask them too, and Form 4852 stands in for a W-2 that never comes."); main(); link("f4852"); figures.forms = forms.day;
    } else {
      if (OPENS.test(asked)) { const forms = of("forms"); say(`The IRS usually starts taking ${year}'s returns in late January ${year + 1}.`); if (forms.day >= today) say(`W-2s and 1099-NECs are due to you by ${weekday(forms.day)}, ${away(forms.day)}.`); }
      if (state) say(`Your state's return for ${year} is due ${weekday(state.day)}, ${away(state.day)}.`);
      if (chosen === "state" && !state) { const own = Object.keys(F.stateDeadlines || {}).map(code => tax.states[code]?.name || code).sort(); say(`Most states' returns are due the same day as the federal one. ${list(own)} give${own.length === 1 ? "s" : ""} longer.`); link("states"); }
      main();
      if (!late) more(); else say(`With Form 4868 sent by then, you have until ${weekday(extended.day)}.`);
      if (next && next !== federal) say(`The next tax day is ${weekday(next.day)}: ${next.title[0].toLowerCase()}${next.title.slice(1)}.`);
      link("extension"); link("pay");
    }
    cards.push({ type: "rows", title: `Tax Days For ${year}'s Return`, rows: dates.map(one => ({ name: one.title, amount: weekday(one.day) })) });
    if (chosen !== "extension") offer("More Time To File", "Taxes/Deadlines", "how do i get more time to file my taxes", "extension");
    if (chosen !== "estimates") offer("Estimated Payments", "Taxes/Deadlines", "when are estimated tax payments due", "estimates");
    offer("Free Ways To File", "Taxes/Free filing", "how can i file my taxes for free"); offer("What To Gather", "Taxes/What to gather", "what do i need for my taxes");
  }

  function free() {
    const income = details.money.filter(one => one.value >= 5000).map(one => one.value)[0] || null, old = /\b(6\d|7\d|8\d|sixty|seventy|eighty|seniors?|elderly|retired)\b/.test(said) && !/\$\s*\d/.test(said);
    if (income) say(income <= F.freeFileAgi ? `With ${whole(income)} of income, IRS Free File's guided software should be free for you: its line is about ${whole(F.freeFileAgi)}, and each company sets rules of its own.` : `${whole(income)} is past IRS Free File's line for its guided software (about ${whole(F.freeFileAgi)}), but any income can use Free File Fillable Forms.`);
    else say(`IRS Free File's guided software is free with income up to about ${whole(F.freeFileAgi)}. Each company in it sets rules of its own, and it opens in January.`);
    if (!income || income <= F.freeFileAgi) say("Any income can use Free File Fillable Forms, which are the plain forms with little help.");
    const help = `VITA sites do your return with you for free, mostly for people with income of about ${whole(F.vitaAgi)} or less, a disability, or limited English`;
    say(old ? "TCE sites help people 60 and older for free, and know about pensions and Social Security." : `${help}. TCE sites help people 60 and older.`); if (old) say(`${help}.`);
    say("Start from the IRS's own page, below: a company's \"free\" ad can turn into a bill at the end.");
    say("Many states have a free way to file their return too, on their tax agency's site.");
    say("E-filing with direct deposit is the fastest way to a refund.");
    Object.assign(figures, { line: F.freeFileAgi, vita: F.vitaAgi }); link("freeFile"); link("vita"); link("fillable"); link("states");
    offer("What To Gather", "Taxes/What to gather", "what do i need for my taxes"); offer("What's Due When", "Taxes/Deadlines", "when are taxes due"); offer("What I'd Owe", "Taxes/My estimate", "will i owe taxes or get a refund");
  }

  function gather() {
    const forms = tax.deadlines(year, "").find(one => one.id === "forms"), some = read.entries(read.later(read.oldest(), read.dayOf(`${year}-01-01`)), read.earlier(today, read.dayOf(`${year}-12-31`))), found = [];
    for (const [pattern, needs] of GOES) { const one = some.find(item => pattern.test(item.title)); if (one) found.push(`${one.title} (${needs})`); }
    const own = read.business().on || WORK.test(said) || some.some(item => item.amount > 0 && WORK.test(item.title)); figures.found = found.length;
    if (/\b(never|didn'?t|hasn'?t|missing|lost|haven'?t)\b[^.?]*\bw-?2\b|\bw-?2\b[^.?]*\b(never|didn'?t|hasn'?t|missing|lost)\b/.test(said)) { say("If a W-2 doesn't come, ask the employer first. After February, the IRS can ask them too, and Form 4852 stands in for one that never comes."); link("f4852"); }
    say(`For ${year}'s return: a W-2 from each job, the 1099s for other money (side work, bank interest, benefits), and your own record of any that no form covers.`);
    say("Have each person's Social Security number or ITIN, your bank's numbers for direct deposit, and last year's return.");
    if (found.length) say(`Your budget has some that go with a form or receipts: ${read.few(found, 3)}.`);
    if (own) say("For your own work: what came in, what it cost with receipts, and a mileage log.");
    say("For credits and deductions: who cared for a child and their taxpayer ID, the 1098s for a mortgage, student loan, or tuition, and Form 1095-A for a Marketplace health plan.");
    say("The Taxes page asks a few questions and makes this list for you.");
    if (forms.day >= today) say(`W-2s and 1099-NECs are due to you by ${weekday(forms.day)}.`); else say("Receipts for gifts and medical costs matter only if you itemize.");
    cards.push({ type: "rows", title: "To Gather", rows: [["W-2", "each job"], ["1099s", "side work, interest, benefits"], ["Social Security Numbers Or ITINs", "everyone on it"], ["Last Year's Return", ""], ["Your Bank's Numbers", "for direct deposit"], ["1098s", "mortgage, student loan, tuition"], ["Form 1095-A", "a Marketplace health plan"], ["Receipts", "if you itemize, or for a business"]].map(([name, note]) => ({ name, note })) });
    link("forms"); offer("Free Ways To File", "Taxes/Free filing", "how can i file my taxes for free"); offer("What's Due When", "Taxes/Deadlines", "when are taxes due"); offer("Should I Itemize", "Taxes/My estimate", "should i itemize or take the standard deduction");
  }

  function refund() {
    const amended = /\bamend\w*|1040-?x\b/.test(said), code = tax.stateIn(asked) || details.state, state = /\bstate\b/.test(said) || !!code, back = read.entries(read.later(read.oldest(), read.addMonths(today, -14)), today).filter(one => one.amount > 0 && /\b(tax|irs|state|federal)\b.*\brefund\b|\brefund\b.*\b(tax|irs)\b|\birs\b/i.test(one.title)), last = back[back.length - 1];
    if (state) say(`${tax.states[code] ? `${tax.states[code].name}'s` : "A state's"} refund is tracked on its own tax agency's site, not the IRS's.`);
    if (amended) say("An amended return shows on the IRS's site 3 weeks after you send it, and takes 8 to 12 weeks, sometimes 16.");
    say("The IRS's Where's My Refund? page says where a federal one is. It asks for your Social Security number or ITIN, your filing status, the tax year, and the exact refund amount.");
    say("It shows 24 hours after you e-file this year's return, 3 days after an earlier year's, and 4 weeks after you mail one.");
    say("Most refunds take about 3 weeks after e-filing, and 6 weeks or more by mail. One with the Earned Income Credit or the Additional Child Tax Credit is held until mid-February.");
    if (last) { say(`The last one in your budget was ${last.title}, ${money(last.amount)} on ${weekday(last.date)}.`); figures.last = last.date; }
    say("The IRS doesn't text or email a link about a refund, so don't give those numbers to anyone who does.");
    link("refund"); link("account"); if (state) link("states");
    offer("What I'd Get Back", "Taxes/My estimate", "will i owe taxes or get a refund"); offer("What's Due When", "Taxes/Deadlines", "when are taxes due"); offer("Money That Came In", "Home/Income", "how much money came in this month");
  }

  const ABOUT = { Deadlines: `Tax days for ${year}'s return`, "Free filing": "Free ways to file", "What to gather": `What to gather for ${year}'s return`, "Refund status": "Where a tax refund is" };
  return { understood: ABOUT[kind], text: lines.slice(0, 6), cards: cards.slice(0, 3), offers: offers.slice(0, 4), links: links.slice(0, 4), figures };
}
