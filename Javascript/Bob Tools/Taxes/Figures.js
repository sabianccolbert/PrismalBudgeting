// A year's federal tax figures: the standard deduction, the brackets (with what a year's pay comes to), what can go into a
// 401(k), an IRA, or an HSA, and the mileage rates. Every figure is Taxes.js's, which the Taxes page checks against the IRS's
// own pages. One that counts for the year it happens in (a limit, a mile) is this calendar year's, and one for a return is
// the plan's year, unless the question names one; the other year is always said too. (See Bob/Budget.js for what a tool is
// given and gives back.)

const KEYS = { single: "single", married: "mfj", separate: "mfs", head: "hoh", widowed: "mfj" }, NAMES = { single: "filing single", married: "married filing together", separate: "married filing separately", head: "as a head of household", widowed: "as a surviving spouse" };
const RATE = /\$?(\d[\d,]*(?:\.\d+)?)\s*(?:dollars?|bucks?)?\s*(?:an|a|per|\/|each)\s*(?:hour|hr)\b/, OLDER = /\b(6[5-9]|[7-9]\d|over sixty|sixty[- ]?(five|six|seven|eight|nine)|seventy|eighty|seniors?|senior citi\w+|elderly|older)\b/, BLIND = /\bblind\b/;
const AGE = /\b(?:over|age|aged|at|i'?m|im|am|turn(?:ed|ing)?|past|after|above)\s+(?:age\s+)?([3-9]\d|fifty|sixty)(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?\b(?!\s*(?:%|percent|dollars|bucks|k\b|miles|hours|paychecks))|\b([3-9]\d)\s*(?:\+|or older|or over|and older|and over|years? old|yo\b|yrs? old)/;
const ALREADY = /\b(already|so far|have put|i('?ve| have)? put|put in|i dump|dump|in there|contributed|contribute)\b/;

export function run(details, { way, asked, read }) {
  const said = asked.toLowerCase(), { money, whole, plural, list, cents } = read, tax = read.taxes(), kind = way.split("/")[1];
  const lines = [], cards = [], offers = [], links = [], figures = {};
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  const offer = (says, to, asks) => { if (asks !== said && !offers.some(one => one.says === says)) offers.push({ says, way: to, asks }); };
  if (!tax) return { understood: "This year's tax figures", text: ["The tax figures didn't load just now. The Taxes page has them, and asking again tries again."], cards, offers: [{ says: "Tax Deadlines", way: "Taxes/Deadlines", asks: "when are taxes due" }], figures };
  const link = (key) => { const [name, url] = tax.links[key]; links.push({ name, url }); };
  let ask = null, year = 0;
  // The figures for a year (counts: they're for the year something happens in, not a return's), and the other year's
  function pick(key, counts = false) {
    const all = tax.years.filter(one => tax.figures(one)?.[key] !== undefined), wanted = details.year || (counts ? tax.now : tax.year), near = all.reduce((best, one) => (Math.abs(one - wanted) < Math.abs(best - wanted) ? one : best), all[0]);
    year = near;
    if (near !== wanted) {
      const have = list(all.map(one => `${one}'s`));
      say(wanted > near ? `The IRS gives a year's figures late in the year before, and ${wanted}'s aren't in mine yet. Here are ${near}'s.` : `I only have ${have} figures: ${wanted}'s are in that year's Form 1040 instructions, on the IRS's forms page. Here are ${near}'s.`);
      if (wanted < near) link("forms");
    }
    figures.year = near;
    return { F: tax.figures(near), other: all.filter(one => one !== near).sort((a, b) => b - a)[0] || null };
  }
  const filed = (one) => `${one} (the return you file in ${one + 1})`, status = details.status, key = KEYS[status] || null;

  const parts = { "Standard deduction": standard, Brackets: brackets, "Retirement limits": retirement, "HSA limits": hsa, "Mileage rate": miles };
  parts[kind]();

  function standard() {
    const { F, other } = pick("standard"), O = other ? tax.figures(other) : null, older = OLDER.test(said), blind = BLIND.test(said), claimed = /\b(dependents?|claims? me|claimed|my (kid|son|daughter|teen\w*|child)('s)?|minor)\b/.test(said) && !/\bno (kids|dependents)\b/.test(said);
    if (key) { figures.amount = F.standard[key]; say(`The standard deduction ${NAMES[status]} is ${whole(F.standard[key])} for ${filed(year)}.`); }
    else say(`The standard deduction for ${filed(year)} is ${whole(F.standard.single)} filing single, ${whole(F.standard.mfj)} married filing together, and ${whole(F.standard.hoh)} as a head of household.`);
    const married = ["married", "separate", "widowed"].includes(status), extra = married ? F.agedOrBlind.married : F.agedOrBlind.unmarried, many = (older ? 1 : 0) + (blind ? 1 : 0);
    if (many && key) { figures.withExtra = F.standard[key] + extra * many; say(`Being ${older && blind ? "65 or older and blind" : older ? "65 or older" : "blind"} adds ${whole(extra * many)}${status === "married" ? " (for each of you it's true of)" : ""}, for ${whole(figures.withExtra)}.`); }
    else say(`Being 65 or older adds ${key ? whole(extra) : `${whole(F.agedOrBlind.unmarried)} (${whole(F.agedOrBlind.married)} each when married)`}, and being blind adds the same again.`);
    if (older && F.senior) say(`People 65 and older can take up to ${whole(F.senior.amount)} each on top of that, even if they itemize. It shrinks past ${whole(F.senior.from)} of income (${whole(F.senior.fromMfj)} together).`);
    if (claimed) say(`Someone who's claimed as a dependent gets ${whole(F.dependentStandard.least)}, or what they earned plus ${whole(F.dependentStandard.earnedPlus)} when that's more, up to the usual amount.`);
    if (O) say(`For ${other}, it's ${key ? whole(O.standard[key]) : `${whole(O.standard.single)}, ${whole(O.standard.mfj)}, and ${whole(O.standard.hoh)}`}.`);
    say("It comes off your income before the tax is worked out. You take it or your itemized deductions, whichever is more.");
    cards.push({ type: "rows", title: `Standard Deduction, ${year}`, rows: [["Single", "single"], ["Married Filing Together", "mfj"], ["Married Filing Separately", "mfs"], ["Head Of Household", "hoh"]].map(([name, one]) => ({ name, amount: whole(F.standard[one]) })) });
    link("pub501"); offer("My Tax Bracket", "Taxes/Brackets", `what's my tax bracket${status ? ` ${NAMES[status]}` : ""}`); offer("Should I Itemize", "Taxes/My estimate", "should i itemize or take the standard deduction"); offer("What's Due When", "Taxes/Deadlines", "when are taxes due");
  }

  // A year's pay: what the question says it is, or the Paycheck Calculator's
  function income() {
    const pay = read.pay(), rate = RATE.exec(said.replace(/,(?=\d{3})/g, "")), amounts = details.money.filter(one => one.value), biggest = amounts.reduce((most, one) => (one.value > (most?.value || 0) ? one : most), null);
    if (rate) return { amount: cents(Number(rate[1]) * 2080), from: `${whole(Number(rate[1]))} an hour, 40 hours a week` };
    if (biggest && (biggest.value >= 10000 || /\b(a|per) year\b|\byearly\b|\bannual(ly)?\b|\bsalary\b/.test(said) && details.every?.unit === "year")) return { amount: biggest.value, from: "" };
    const every = amounts.length ? details.every && details.every.unit !== "year" ? details.every : /\b(paychecks?|checks?|get paid)\b/.test(said) ? { unit: "paycheck" } : null : null;
    if (every) { const each = amounts[0].value, many = read.aMonth(every) * 12; if (many) return { amount: cents(each * Math.round(many)), from: `${whole(each)}, ${Math.round(many)} times a year` }; }
    if (!amounts.length && pay.used && pay.count > 1) { const done = pay.of(); if (done.gross > 0) return { amount: cents(done.gross * pay.count), from: `your Paycheck Calculator: ${whole(done.gross)} before taxes, ${pay.count} times a year` }; }
    return null;
  }
  function brackets() {
    const { F, other } = pick("brackets"), use = key || "single", rows = F.brackets[use], pays = income(), off = F.standard[use], words = NAMES[status || "single"];
    if (pays) {
      const taxed = Math.max(0, cents(pays.amount - off)), spot = rows.reduce((found, [from], at) => (taxed > from ? at : found), 0), [, top] = rows[spot], next = rows[spot + 1];
      const total = cents(rows.reduce((all, [from, percent], at) => all + Math.max(0, Math.min(taxed, rows[at + 1]?.[0] ?? Infinity) - from) * percent / 100, 0));
      Object.assign(figures, { income: pays.amount, bracket: taxed ? top : 0, tax: total, taxed });
      say(taxed ? `With ${whole(pays.amount)} a year ${words}, your top federal bracket is ${top}% for ${year}.` : `With ${whole(pays.amount)} a year ${words}, the standard deduction covers all of it, so there's no federal income tax for ${year}.`);
      if (pays.from) say(`That's from ${pays.from}.`);
      if (taxed) {
        const below = rows.slice(0, spot).map(([, percent], at) => `${percent}% up to ${whole(rows[at + 1][0])}`);
        say(`The standard deduction (${whole(off)}) comes off first, which leaves ${whole(taxed)}: ${list([...below, `${top}% ${below.length ? "past that" : "of all of it"}`])}.`);
        say(`That's about ${whole(total)} of income tax, ${read.share(total, pays.amount)}% of the ${whole(pays.amount)}, before any credits. Social Security and Medicare are apart from it.`);
        if (next) say(`The ${next[1]}% bracket starts at about ${whole(next[0] + off)} of pay, and only what's past that is taxed at ${next[1]}%.`);
      }
    } else {
      say(`For ${year} ${words}, the first ${whole(rows[1][0])} you're taxed on is at ${rows[0][1]}%, then ${list(rows.slice(1, 4).map(([, percent], at) => `${percent}% up to ${whole(rows[at + 2][0])}`))}, with more brackets after that.`);
      say(`That's after the standard deduction (${whole(off)}) comes off, and each rate is only on what's past its line.`);
      say("Tell me what you make in a year, before taxes, and I'll say which one is yours."); ask = { says: "How much do you make in a year, before taxes?" };
    }
    if (other && lines.length < 6) say(`For ${other}, the ${rows[1][1]}% bracket starts at ${whole(tax.figures(other).brackets[use][1][0])} and the ${rows[2][1]}% one at ${whole(tax.figures(other).brackets[use][2][0])}, after the deduction.`);
    cards.push({ type: "rows", title: `Brackets, ${year}, ${words.replace(/\b[a-z]/g, letter => letter.toUpperCase())}`, rows: rows.map(([from, percent], at) => ({ name: `${percent}%`, amount: rows[at + 1] ? `${whole(from)} to ${whole(rows[at + 1][0])}` : `past ${whole(from)}` })) });
    link("forms"); offer("The Standard Deduction", "Taxes/Standard deduction", "what's the standard deduction"); if (status !== "married") offer("If I'm Married", "Taxes/Brackets", `${pays ? `i make $${pays.amount} a year, ` : ""}what's my tax bracket married filing jointly`); offer("What I'd Owe", "Taxes/My estimate", "will i owe taxes or get a refund");
  }

  // Someone's age, when the question gives it (60 to 63 get a bigger catch-up)
  function age() {
    const found = AGE.exec(said), words = { fifty: 50, sixty: 60 }, value = found ? words[found[1]] || Number(found[1] || found[2]) : /\bcatch[- ]?up\b/.test(said) && !/\b(without|besides|excluding|not counting|apart from)\b[^.?]*\bcatch[- ]?up\b/.test(said) ? 50 : null;
    return value && value >= 18 && value < 100 ? value : null;
  }
  // What's in one already ("I put $10k in my 401(k)")
  function alreadyIn() { return ALREADY.test(said) ? details.money[0]?.value || null : null; }
  function retirement() {
    const { F, other } = pick("k401", true), O = other ? tax.figures(other) : null, old = age(), work = /\b(401|403|457|tsp|thrift|work(place)?|employer|job)\b|\b401\(?k\)?/.test(said), own = /\biras?\b|\broth\b/.test(said), put = alreadyIn(), both = work === own;
    const add = !old || old < 50 ? 0 : old >= 60 && old <= 63 ? F.k401.catchUp60 : F.k401.catchUp;
    if (work || both) {
      const most = F.k401.most + add; figures.k401 = most;
      say(old >= 50 ? `${old >= 60 && old <= 63 ? "From 60 to 63" : "At 50 or older"}, up to ${whole(most)} of your pay can go into a 401(k) in ${year}: ${whole(F.k401.most)}, and ${whole(add)} more for your age.` : `Up to ${whole(F.k401.most)} of your pay can go into a 401(k) in ${year}. A 403(b), most 457 plans, and the Thrift Savings Plan are the same.`);
      if (put && !own) { figures.left = Math.max(0, most - put); say(put < most ? `With ${whole(put)} in, that leaves ${whole(most - put)}.` : `${whole(put)} is already that much or more.`); }
      if (!(old >= 50)) say(`From 50, it's ${whole(F.k401.catchUp)} more, and from 60 to 63, ${whole(F.k401.catchUp60)} more instead.`); else if (!(old >= 60)) say(`From 60 to 63, the extra is ${whole(F.k401.catchUp60)} instead.`);
    }
    if (own || both) {
      const most = F.ira.most + (old >= 50 ? F.ira.catchUp : 0); figures.ira = most;
      say(`Up to ${whole(most)} can go into IRAs for ${year}, Roth and traditional together${old >= 50 ? `: ${whole(F.ira.most)}, and ${whole(F.ira.catchUp)} more from 50` : `, and ${whole(F.ira.catchUp)} more from 50`}. It can't be more than you earned.`);
      if (put && !work) { figures.left = Math.max(0, most - put); say(put < most ? `With ${whole(put)} in, that leaves ${whole(most - put)}.` : `${whole(put)} is already that much or more.`); }
      if (F.roth) say(`What can go into a Roth IRA shrinks from ${whole(F.roth.single[0])} to ${whole(F.roth.single[1])} of income filing single, and from ${whole(F.roth.mfj[0])} to ${whole(F.roth.mfj[1])} married filing together.`);
      if (!both && F.filedBy) say(`An IRA counts for ${year} until ${F.filedBy}; a 401(k) only through December 31.`);
    }
    if (O) say(`For ${other}, it's ${list([...(work || both ? [`${whole(O.k401.most + (add === 0 ? 0 : old >= 60 && old <= 63 ? O.k401.catchUp60 : O.k401.catchUp))} in a 401(k)`] : []), ...(own || both ? [`${whole(O.ira.most + (old >= 50 ? O.ira.catchUp : 0))} in IRAs`] : [])])}.`);
    cards.push({ type: "rows", title: `Retirement Limits, ${year}`, rows: [{ name: "401(k)", amount: whole(F.k401.most) }, { name: "401(k), From 50", amount: whole(F.k401.most + F.k401.catchUp) }, { name: "401(k), 60 To 63", amount: whole(F.k401.most + F.k401.catchUp60) }, { name: "IRAs", amount: whole(F.ira.most) }, { name: "IRAs, From 50", amount: whole(F.ira.most + F.ira.catchUp) }] });
    offer("What An HSA Can Hold", "Taxes/HSA limits", "how much can i put in an hsa"); offer("My Tax Bracket", "Taxes/Brackets", "what's my tax bracket"); offer("What's Free To Save", "Bob/Goal strategies", "how can i save more");
  }

  function hsa() {
    const { F, other } = pick("hsa", true), O = other ? tax.figures(other) : null, old = age(), family = /\b(family|spouse|husband|wife|couple|married|kids?|we|our|us|both)\b/.test(said), alone = /\b(self|just me|just for me|myself|single|one person|only me|alone|individual)\b/.test(said), put = alreadyIn(), more = old >= 55 ? F.hsa.catchUp : 0;
    const main = family && !alone ? "family" : "self", most = F.hsa[main] + more; figures.hsa = most;
    say(`Up to ${whole(most)} can go into an HSA for ${year} with a health plan that covers ${main === "family" ? "your family" : "just you"}${more ? ` (${whole(F.hsa[main])}, and ${whole(more)} more from 55)` : ""}, or ${whole(F.hsa[main === "family" ? "self" : "family"] + more)} with one that covers ${main === "family" ? "just you" : "your family"}.`);
    if (put) { figures.left = Math.max(0, most - put); say(put < most ? `With ${whole(put)} in, that leaves ${whole(most - put)}.` : `${whole(put)} is already that much or more.`); }
    if (!more) say(`From 55, ${main === "family" ? "each of you" : "you"} can put in ${whole(F.hsa.catchUp)} more.`);
    say("What an employer puts in counts toward it, and only a high-deductible health plan lets you put money in one.");
    if (F.filedBy) say(`Money put in counts for ${year} until ${F.filedBy}, when you say that's the year it's for.`);
    const later = more ? O?.hsa.catchUp : 0; if (O) say(`For ${other}, it's ${whole(O.hsa.self + later)} for just you, and ${whole(O.hsa.family + later)} for a family.`);
    cards.push({ type: "rows", title: `HSA Limits, ${year}`, rows: [{ name: "Just You", amount: whole(F.hsa.self) }, { name: "Family", amount: whole(F.hsa.family) }, { name: "More From 55", amount: whole(F.hsa.catchUp) }] });
    link("f8889"); offer("401(k) And IRA Limits", "Taxes/Retirement limits", "how much can i put in a 401k and an ira"); offer("My Tax Bracket", "Taxes/Brackets", "what's my tax bracket");
  }

  function miles() {
    const { F } = pick("mileage", true), later = F.mileageLater, cent = (rate) => `${Number((rate * 100).toFixed(1))} cents`, turned = later ? tax.dayIn(later.from, year) : null, after = later && (year < tax.now || +read.today >= +turned);
    const medical = /\b(medical|doctors?|dentist|hospital|therapy|clinic|appointments?|pharmacy|moving|move)\b/.test(said), giving = /\b(charit\w+|volunteer\w*|church|donat\w+|food bank|neighbor'?s)\b/.test(said), many = Number(/(\d+(?:\.\d+)?)\s*(?:more |total |work |business )?(?:mi|miles?)\b/.exec(said.replace(/,(?=\d{3})/g, ""))?.[1]) || null;
    const both = (first, second) => (later && second ? `${cent(first)} a mile through ${read.day(read.addDays(turned, -1))}, and ${cent(second)} from ${read.day(turned)} on` : `${cent(first)} a mile`);
    const own = giving ? F.mileageCharity : medical ? (after && later.medical) || F.mileageMedical : (after && later.business) || F.mileage; figures.rate = own;
    const lead = giving ? `The IRS's rate for driving for charity is ${cent(F.mileageCharity)} a mile for ${year}.` : medical ? `The IRS's rate for medical driving is ${both(F.mileageMedical, later?.medical)}, for ${year}.` : `The IRS's rate for business miles is ${both(F.mileage, later?.business)}, for ${year}.`;
    say(lead);
    if (many) { figures.worth = cents(many * own); say(`${plural(many, "mile")} at ${cent(own)}${after && own !== F.mileageCharity ? ` (since ${read.day(turned)})` : ""} comes to ${money(figures.worth)} off your income, which isn't the same as that much off your tax.`); }
    say(`${giving ? `Business miles are ${both(F.mileage, later?.business)}` : medical ? `Business miles are ${both(F.mileage, later?.business)}` : `Medical miles are ${both(F.mileageMedical, later?.medical)}`}${giving ? "." : `, and charity's are ${cent(F.mileageCharity)}.`}`);
    say(giving || medical ? "Medical and charity miles count only if you itemize." : "Business miles are for work you do for yourself: an employee's miles, and the drive to a regular job, don't come off federal taxes.");
    say("Write down each trip's day, miles, and reason as you go. With the rate, gas and repairs don't count apart from it.");
    cards.push({ type: "rows", title: `Mileage Rates, ${year}`, rows: [{ name: "Business", amount: cent(F.mileage) }, ...(later ? [{ name: `Business, From ${later.from}`, amount: cent(later.business) }] : []), { name: "Medical", amount: cent(F.mileageMedical) }, ...(later?.medical ? [{ name: `Medical, From ${later.from}`, amount: cent(later.medical) }] : []), { name: "Charity", amount: cent(F.mileageCharity) }] });
    if (!giving && !medical) link("scheduleC"); offer("What I Spent On Gas", "Home/Spending", "how much did i spend on gas this year"); offer("What To Gather", "Taxes/What to gather", "what do i need for my taxes"); if (read.business().on) offer("My Business", "Business/Business", "how is my business doing this year");
  }

  const ABOUT = { "Standard deduction": "The standard deduction", Brackets: "Federal tax brackets", "Retirement limits": "What can go into a 401(k) or an IRA", "HSA limits": "What can go into an HSA", "Mileage rate": "The IRS's mileage rates" };
  return { understood: `${ABOUT[kind]} for ${year}${status && /^(Standard|Brackets)/.test(kind) ? `, ${NAMES[status]}` : ""}`, text: lines.slice(0, 6), cards: cards.slice(0, 3), offers: offers.slice(0, 4), links, figures, ...(ask ? { ask } : {}) };
}
