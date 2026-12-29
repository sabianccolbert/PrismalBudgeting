// Loans and debts: a loan's payment, how much a payment could borrow, how long a balance takes to pay off and what paying extra
// does, two loans side by side, a refinance, and which of this budget's debts to pay first. The sums are the reference's
// (found.knows). (See Bob/Budget.js for what a tool is given and gives back.)

const TERMS = [36, 48, 60, 72, 120, 180, 240, 360], RATES = [5, 7, 9];
const A_MONTH = { day: 365.25 / 12, week: 52 / 12, month: 1, paycheck: 26 / 12, year: 1 / 12 };
const COMPARES = /\b(compare|versus|vs|or|better|cheaper|difference|instead)\b/, ORDER = /\b(snowball|avalanche|debt[- ]?free|order|which|first|all (of )?(my|our|the|these) (debts?|loans?|cards?|stuff)|debts)\b/;

export function run(details, { way, asked, read, found = {} }) {
  const said = asked.toLowerCase().replace(/\u2019/g, "'"), { today, money, monthName, list, plural, addMonths } = read, work = found.knows?.figures || {};
  const lines = [], cards = [], offers = [], links = [], figures = {};
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  const offer = (says, to, asks) => { if (asks !== said && !offers.some(one => one.says === says)) offers.push({ says, way: to, asks }); };
  const long = (months) => (months % 12 ? months > 24 ? `${plural(Math.floor(months / 12), "year")} and ${plural(months % 12, "month")}` : plural(months, "month") : plural(months / 12, "year")), rate = (percent) => `${+percent.toFixed(3)}%`;
  let understood = "", ask = null;

  // ---- What each number in it is ----

  const it = { pay: null, extra: 0, down: 0, cost: 0, rates: [], months: [] }, sums = [];
  const monthly = details.every ? A_MONTH[details.every.unit] * (details.every.times || 1) / (details.every.every || 1) : 1;
  for (const { kind, value, upTo, unit, before, after } of details.order || []) {
    const each = /^(\/ |a |per |each |every |monthly|weekly|bi-?weekly|(extra |more )?(a|per|each|every) (month|week|paycheck|payday|day|year))/.test(`${after} `);
    if (kind === "percent") { if (!/^(down|of it)\b/.test(after)) it.rates.push(value, ...(upTo === undefined ? [] : [upTo])); }
    else if (kind === "length") { if (!/\b(been|for the (last|past))$/.test(before)) it.months.push(Math.max(1, Math.round(value * { year: 12, month: 1, week: 7 / 30.44, day: 1 / 30.44 }[unit]))); }
    else if (kind === "number" && value > 0 && value < 40 && !each && /\b(at|rate|apr|interest)( (of|is|rate))*$/.test(before)) it.rates.push(value);
    else if (/\b(extra|another|additional|added?|adding)( (of|an?))?$/.test(before) || /^(extra|more|on top|additional|(a|per|each|every) (month|week|paycheck) (extra|more|on top))\b/.test(after)) it.extra += value * (each || !details.every ? monthly : 1);
    else if (/^(down|as a down|for a down|deposit)\b/.test(after) || /\b(down payment( of| is)?|(put|putting|with) down)$/.test(before)) it.down += value;
    else if (/\b(costs?|costing|fees?|closing)( (of|are|is))?$/.test(before) || /^(in )?(closing|fees)\b/.test(after)) it.cost += value;
    else if (value > 0 && (each || /\b(pay|paying|pays|payments?( of| is| are)?|put|putting|throw|throwing|send|sending)$/.test(before)) && (each || details.order.length > 1)) it.pay = (it.pay || 0) + value * (each ? monthly : 1);
    else if (value > 0) sums.push(value);
  }
  if (!sums.length && it.down && it.pay === null) { sums.push(it.down); it.down = 0; }
  const whole = sums.length ? Math.max(...sums) : null, others = sums.filter(one => one !== whole);
  let amount = whole === null ? null : Math.max(0, whole - it.down);
  if (it.pay === null && others.length === 1 && way.endsWith("Payoff time") && others[0] < whole / 2) it.pay = others[0];
  let [percent = null, percent2 = null] = it.rates; const [months = null, months2 = null] = it.months;

  // ---- This budget's own debts ----

  const debts = read.equity().filter(one => one.today < -0.005), wanted = [...details.names.map(one => one.name), ...details.words].join(" ").replace(/\b(pay(ing)?|off|long|debts?|extra|more|monthly|payments?|interest|balance|fast(er)?|soon(er)?|total|rate|month|months)\b/gi, " ").trim();
  let mine = wanted && amount === null ? read.named(debts, wanted) : [];
  if (!mine.length && amount === null && /\b(my|our|this|the)\b.{0,18}\b(credit cards?|card)\b/.test(said)) mine = debts.filter(one => one.max !== null);
  if (!mine.length && amount === null && debts.length === 1 && !way.endsWith("Loan payment")) mine = debts;
  // What goes to a debt each month, from what repeats: a cost moved to its account
  const goes = (debt) => read.cents(read.recurring().filter(row => row.account && row.account.toLowerCase() === debt.name.toLowerCase() && row.amount < 0).reduce((all, row) => all - row.monthly, 0));

  const plan = way.endsWith("Debt plan") || (amount === null && ORDER.test(said) && debts.length > 1 && !mine.length && !way.endsWith("Loan payment"));
  if (/\b(refi|refinanc\w*)\b/.test(said)) refinance();
  else if (plan && (debts.length > 1 || amount === null)) order();
  else if (mine.length === 1 && amount === null) own(mine[0]);
  else if (amount && percent2 !== null && COMPARES.test(said)) versus([percent, months || 60], [percent2, months2 || months || 60]);
  else if (amount && months2 !== null && percent !== null) versus([percent, months], [percent, months2]);
  else if (amount === null && it.pay && percent !== null && (months || /\b(borrow|afford|how (much|big))\b/.test(said))) borrow();
  else if (it.pay && amount && !months) payoff();
  else if (way.endsWith("Payoff time") && amount && !months) payoff();
  else payment();

  // ---- A loan's payment ----

  function payment() {
    const ending = way.endsWith("Payoff time"), at = percent ?? (/\b(no|zero|0|without) interest\b/.test(said) ? 0 : null), over = months || null, home = /\b(mortgages?|house|home|condo)\b/.test(said);
    if (it.down && amount) say(`${money(whole)} with ${money(it.down)} down leaves ${money(amount)} to borrow.`);
    if (amount === null) {
      understood = at === null && !over ? "A loan's payment" : `A loan${at === null ? "" : ` at ${rate(at)}`}${over ? ` for ${long(over)}` : ""}`;
      ask = { says: "How much is the loan for?" };
      const some = over || (home ? 360 : 60), one = work.payment({ amount: 1000, rate: at ?? 7, months: some }); figures.each = one.payment;
      say(`For every ${money(1000)} borrowed at ${rate(at ?? 7)} for ${long(some)}, the payment is ${money(one.payment)} a month.`);
      if (home) say(`So ${money(200000)} would be ${money(one.payment * 200)} a month, before property tax and insurance.`); else say(`So ${money(20000)} would be ${money(one.payment * 20)} a month.`);
      if (at === null || !over) say(`${at === null ? "The rate" : ""}${at === null && !over ? " and " : ""}${over ? "" : at === null ? "the length" : "The length"} there ${at === null && !over ? "are" : "is"} only an example.`);
    } else if (at !== null && over) {
      const one = work.payment({ amount, rate: at, months: over }); if (!one) return unsure(); Object.assign(figures, one);
      understood = `${money(amount)} at ${rate(at)} for ${long(over)}`;
      say(ending ? `Paying it off in ${long(over)} takes ${money(one.payment)} a month.` : `The payment would be ${money(one.payment)} a month.`);
      say(`That's ${money(one.total)} in all${at ? `, ${money(one.interest)} of it interest` : ""}.`);
      const other = TERMS.filter(term => term < over).at(-1) || TERMS.find(term => term > over), two = other && work.payment({ amount, rate: at, months: other });
      if (two && at) say(`Over ${long(other)} instead, it's ${money(two.payment)} a month and ${money(Math.abs(one.interest - two.interest))} ${two.interest < one.interest ? "less" : "more"} interest.`);
      extra(amount, at, one.payment, one.interest, over);
      lengths(at, [other, over]);
    } else if (at === null) {
      const some = over || 60; understood = `${money(amount)} for ${long(some)}`; ask = { says: "What's the rate?" };
      say(`It depends on the rate. Over ${long(some)}, ${money(amount)} would be ${list(RATES.map(one => `${money(work.payment({ amount, rate: one, months: some }).payment)} a month at ${rate(one)}`))}.`);
      figures.rates = RATES.map(one => work.payment({ amount, rate: one, months: some }).payment); say(`With no interest at all, it's ${money(amount / some)} a month.`); if (!over) say(`(${long(some)} is a common length for a car or a personal loan. Say how long, and I'll use that.)`);
    } else {
      const some = home ? [180, 240, 360] : [36, 48, 60]; understood = `${money(amount)} at ${rate(at)}`; ask = { says: "How long is the loan?" }; figures.lengths = some.map(term => work.payment({ amount, rate: at, months: term }).payment);
      say(`It depends on how long it lasts: ${list(some.map((term, at2) => `${money(figures.lengths[at2])} a month for ${long(term)}`))}.`); const [short, , last] = some.map(term => work.payment({ amount, rate: at, months: term })); say(`The longest of those costs ${money(last.interest - short.interest)} more interest than the shortest.`); lengths(at, some);
    }
    if (home && amount) say("A mortgage's payment usually has property tax and insurance on top of that.");
    offer("Pay It Off Sooner", "Money basics/Payoff time", amount && at !== null ? `how long to pay off ${Math.round(amount)} at ${rate(at)} paying ${Math.ceil((figures.payment || amount / 48) * 1.25)} a month` : "how long does it take to pay off a loan"); if (amount) offer("Can I Afford It?", "Bob/Can I afford it", figures.payment ? `can i afford ${Math.round(figures.payment)} a month` : `can i afford ${Math.round(amount)}`);
  }
  function lengths(at, some) {
    const terms = [...new Set([...some.filter(Boolean), ...TERMS.filter(term => (some[0] >= 180 || some[1] >= 180 ? term >= 120 : term <= 72))])].sort((a, b) => a - b).slice(0, 7);
    cards.push({ type: "rows", title: `${money(amount)} At ${rate(at)}, By How Long`, rows: terms.map(term => { const one = work.payment({ amount, rate: at, months: term }); return { name: long(term), amount: read.cents(one.payment), note: `${money(one.interest)} interest` }; }) });
  }
  function extra(owed, at, pay, interest, count) {
    const more = it.extra || (pay > 400 ? 100 : pay > 100 ? 50 : 20), one = at || it.extra ? work.payoff({ amount: owed, rate: at, payment: pay + more }) : null; if (!one || one.months >= count) return;
    say(`Paying ${money(more)} more a month ends it ${plural(count - one.months, "month")} sooner${at ? ` and saves ${money(interest - one.interest)} of interest` : ""}.`); figures.extra = one.months;
  }
  // How much a payment could borrow
  function borrow() {
    const over = months || 60, each = percent / 1200, one = work.payment({ amount: 1000, rate: percent, months: over }), most = it.pay / one.payment * 1000; figures.amount = most;
    understood = `What ${money(it.pay)} a month could borrow at ${rate(percent)} for ${long(over)}`; say(`${money(it.pay)} a month for ${long(over)} at ${rate(percent)} pays back a loan of ${money(most)}.`); say(`That's ${money(it.pay * over)} paid in all${each ? `, ${money(it.pay * over - most)} of it interest` : ""}.`); if (it.down) say(`With ${money(it.down)} down, that's something that costs ${money(most + it.down)}.`);
    offer("Can I Afford It?", "Bob/Can I afford it", `can i afford ${Math.round(it.pay)} a month`);
  }

  // ---- Paying one off ----

  function payoff() {
    const at = percent ?? 0, pay = it.pay !== null ? it.pay + it.extra : it.extra || null, first = amount * at / 1200;
    understood = `Paying off ${money(amount)}${percent === null ? "" : ` at ${rate(at)}`}${pay ? `, with ${money(pay)} a month` : ""}`;
    if (!pay) {
      ask = { says: "How much would you pay each month?" }; figures.interest = first; if (first) say(`Its interest is about ${money(first)} the first month, so a payment has to be more than that.`);
      const some = [12, 24, 36].map(term => ({ term, pay: work.payment({ amount, rate: at, months: term }).payment })); figures.payments = some.map(one => one.pay);
      say(`Any of these would do it: ${list(some.map(one => `${money(one.pay)} a month for ${long(one.term)}`), "or")}.`); if (percent === null) say("That's with no interest. Say the rate, and I'll count it.");
    } else {
      const one = work.payoff({ amount, rate: at, payment: pay });
      if (!one) { figures.months = null; say(`${money(pay)} a month never pays it off: the interest alone is ${money(first)} a month.`); const least = work.payment({ amount, rate: at, months: 60 }); say(`To be done in ${long(60)}, it would take ${money(least.payment)} a month.`); }
      else {
        Object.assign(figures, { months: one.months, interest: one.interest }); say(`It takes ${long(one.months)}, so it would be done in ${monthName(addMonths(today, one.months))}.`);
        say(at ? `That's ${money(one.total)} paid in all, ${money(one.interest)} of it interest.` : "That's with no interest. Say the rate, and I'll count it."); const before = it.pay !== null && it.extra ? work.payoff({ amount, rate: at, payment: it.pay }) : null;
        if (before && before.months > one.months) say(`Without the extra ${money(it.extra)}, it takes ${long(before.months)}${at ? ` and costs ${money(before.interest - one.interest)} more in interest` : ""}.`); else if (!before) { const keep = it.extra; it.extra = 0; extra(amount, at, pay, one.interest, one.months); it.extra = keep; }
        cards.push({ type: "rows", title: "By How Much You Pay", rows: [0.75, 1, 1.25, 1.5, 2].map(by => read.cents(pay * by)).map(each => ({ each, done: work.payoff({ amount, rate: at, payment: each }) })).filter(row => row.done).map(row => ({ name: `${money(row.each)} a month`, amount: read.cents(row.done.interest), note: `${long(row.done.months)}, and this much interest` })) });
      }
    }
    offer("Which Debt First", "Equity/Debt plan", "which debt should i pay off first"); offer("My Accounts", "Equity/Equity", "how much do i owe on everything");
  }
  // One of this budget's: when what's planned pays it off, and what more would do
  function own(debt) {
    const owed = -debt.today, usual = goes(debt), more = it.extra || it.pay || 0, at = percent ?? debt.rate, pay = it.pay !== null && !it.extra ? it.pay : usual + it.extra;
    understood = `Paying off ${debt.name}`; Object.assign(figures, { owed }); say(`${debt.name} has ${money(owed)} owed today${at ? `, at ${rate(at)}` : ""}.`);
    if (!at) say("No rate is kept for it, so this leaves its interest out. Its own row on Equity can keep one.");
    if (months) { const one = work.payment({ amount: owed, rate: at, months }); figures.payment = one.payment; say(`To pay it off in ${long(months)}, it would take ${money(one.payment)} a month.`); }
    else if (!pay) { say("Nothing that repeats goes to it, so there's no day it'd be done yet."); const one = [12, 24].map(term => `${money(work.payment({ amount: owed, rate: at, months: term }).payment)} a month for ${long(term)}`); say(`Any of these would do it: ${list(one, "or")}.`); ask = { says: "How much would you pay each month?" }; }
    else {
      const one = work.payoff({ amount: owed, rate: at, payment: pay }); say(it.pay !== null && !it.extra ? `With ${money(pay)} a month:` : it.extra ? `${usual ? `${money(usual)} a month goes to it now. ` : ""}With ${money(more)} more a month:` : `${money(usual)} a month goes to it now. At that:`); const head = lines.pop();
      if (!one) { say(`${head} it's never paid off, since its interest is ${money(owed * at / 1200)} a month.`); figures.months = null; }
      else { figures.months = one.months; say(`${head} it's done in ${long(one.months)}, around ${monthName(addMonths(today, one.months))}${at ? `, after ${money(one.interest)} of interest` : ""}.`); const before = it.extra && usual ? work.payoff({ amount: owed, rate: at, payment: usual }) : null; if (before && before.months > one.months) say(`That's ${plural(before.months - one.months, "month")} sooner${at ? `, and ${money(before.interest - one.interest)} less interest` : ""}.`); else if (!it.extra) extra(owed, at, pay, one.interest, one.months); }
    }
    cards.push({ type: "equity.account", ref: debt.ref }); if (debts.length > 1) offer("Which Debt First", "Equity/Debt plan", "which debt should i pay off first"); offer("My Accounts", "Equity/Equity", "how much do i owe on everything");
  }

  // ---- Two loans, and a new one for an old one ----

  function versus([rateA, monthsA], [rateB, monthsB]) {
    const a = work.payment({ amount, rate: rateA, months: monthsA }), b = work.payment({ amount, rate: rateB, months: monthsB }), name = (at, over) => `${rate(at)} for ${long(over)}`; if (!a || !b) return unsure();
    understood = `${money(amount)}: ${name(rateA, monthsA)}, or ${name(rateB, monthsB)}`; Object.assign(figures, { first: a.payment, second: b.payment });
    say(`At ${name(rateA, monthsA)}, it's ${money(a.payment)} a month and ${money(a.interest)} of interest in all.`); say(`At ${name(rateB, monthsB)}, it's ${money(b.payment)} a month and ${money(b.interest)} of interest in all.`);
    const least = a.interest <= b.interest ? [a, b] : [b, a], gap = least[1].interest - least[0].interest; if (gap >= 0.01) say(`The ${least[0] === a ? "first" : "second"} costs ${money(gap)} less over its whole life${Math.abs(a.payment - b.payment) >= 0.01 && least[0].payment > least[1].payment ? `, for ${money(least[0].payment - least[1].payment)} more a month` : ""}.`);
    if (!it.months.length) say(`I used ${long(60)} for both. Say how long, and I'll use that.`); offer("Pay It Off Sooner", "Money basics/Payoff time", `how long to pay off ${Math.round(amount)} at ${rate(rateA)} paying ${Math.ceil(a.payment * 1.25)} a month`);
  }
  function refinance() {
    const over = months || 360;
    if (!amount || percent === null || percent2 === null) { understood = "Refinancing a loan"; say("Refinancing swaps a loan for a new one, usually for a lower rate or another length. It's worth it when the interest saved is more than the new loan's costs, and you'd keep it long enough to get there."); ask = { says: "How much is owed, what are the two rates, and how long is left?" }; offer("An Example", "Money basics/Loan payment", "refinance 200000 from 7% to 6% for 30 years with 4000 in closing costs"); return; }
    const old = work.payment({ amount, rate: percent, months: over }), next = work.payment({ amount, rate: percent2, months: months2 || over }), less = old.payment - next.payment; understood = `Refinancing ${money(amount)} from ${rate(percent)} to ${rate(percent2)}`; Object.assign(figures, { old: old.payment, next: next.payment });
    say(`At ${rate(percent)} for ${long(over)}, it's ${money(old.payment)} a month. At ${rate(percent2)} for ${long(months2 || over)}, it's ${money(next.payment)}.`); say(`That's ${money(Math.abs(less))} ${less >= 0 ? "less" : "more"} a month, and ${money(Math.abs(old.interest - next.interest))} ${old.interest >= next.interest ? "less" : "more"} interest in all.`);
    if (it.cost && less > 0) { figures.even = Math.ceil(it.cost / less); say(`Its ${money(it.cost)} of costs is made back in ${long(figures.even)}.`); } else if (less > 0) say("A new loan usually has costs of its own. Divide them by what you'd save each month to see how many months it takes to come out ahead.");
    if (!months) say(`I used ${long(360)} for both. Say how long is left, and I'll use that.`);
  }

  // ---- Which debt first ----

  // Every debt paid each month with the same money in all: what each takes, then what's left over to the first in the order.
  // When one's gone, its payment goes to the next: { months, interest, done [{ name, month }] }, or null when it never ends
  function clears(some, more) {
    const left = some.map(one => ({ ...one, now: one.owed })), total = some.reduce((all, one) => all + one.pay, 0) + more, done = []; let interest = 0;
    for (let month = 1; month <= 600; month++) {
      for (const one of left) if (one.now > 0) { const grows = one.now * one.rate / 1200; one.now += grows; interest += grows; }
      let pot = total; for (const one of left) if (one.now > 0) { const pays = Math.min(one.pay, one.now, pot); one.now -= pays; pot -= pays; }
      for (const one of left) if (one.now > 0 && pot > 0) { const pays = Math.min(pot, one.now); one.now -= pays; pot -= pays; }
      for (const one of left) if (one.now <= 0.005 && !done.some(other => other.name === one.name)) { one.now = 0; done.push({ name: one.name, month }); }
      if (done.length === left.length) return { months: month, interest, done };
    }
    return null;
  }
  function order() {
    understood = "Which debt to pay first";
    if (!debts.length) { figures.debts = 0; say("This budget has no loan or card with anything owed, so there's nothing to put in order. (Equity keeps them, once they're added.)"); general(); return; }
    const some = debts.map(one => { const owed = -one.today, usual = goes(one); return { name: one.name, owed, rate: one.rate, usual, pay: usual || Math.min(owed, Math.max(25, read.cents(owed * (0.01 + one.rate / 1200)))) }; });
    const small = [...some].sort((a, b) => a.owed - b.owed), high = [...some].sort((a, b) => b.rate - a.rate || a.owed - b.owed), names = (those) => those.map(one => one.name).join(", then "), known = some.some(one => one.rate > 0), more = it.extra || it.pay || 0;
    figures.debts = some.length; figures.first = small[0].name; figures.highest = known ? high[0].name : null;
    if (some.length === 1) say(`${some[0].name} is the only one, with ${money(some[0].owed)} owed.`);
    else { say(`Smallest first (the snowball): ${names(small)}. One is gone soonest that way.`); say(known ? `Highest rate first (the avalanche): ${names(high)}. That costs the least interest.` : "Highest rate first (the avalanche) costs the least interest, but none of them has its rate kept, so I can't say which that is."); }
    const snow = clears(small, more), slide = known && names(small) !== names(high) ? clears(high, more) : null, pay = read.cents(some.reduce((all, one) => all + one.pay, 0) + more); figures.pay = pay; figures.months = snow?.months ?? null;
    if (snow) say(`With ${money(pay)} a month in all, moving on to the next as each is done, every one is gone in ${long(snow.months)}, around ${monthName(addMonths(today, snow.months))}.`); else say(`With ${money(pay)} a month in all, they're never all paid off: the interest keeps up with it.`);
    if (snow && slide) say(`The avalanche ${slide.months === snow.months ? "takes the same time" : `takes ${long(slide.months)}`} and costs ${money(Math.max(0, snow.interest - slide.interest))} less interest.`); const guessed = some.filter(one => !one.usual);
    if (guessed.length) say(`Nothing that repeats goes to ${list(guessed.map(one => one.name))}, so I used ${list(guessed.map(one => money(one.pay)))} a month${guessed.length > 1 ? " for them" : ""}, about a card's smallest payment.`);
    if (!more && snow) { const faster = clears(small, 100); if (faster && faster.months < snow.months) say(`${money(100)} more a month would end it ${plural(snow.months - faster.months, "month")} sooner.`); }
    cards.push({ type: "rows", title: "Your Debts, Smallest First", rows: small.map(one => ({ name: one.name, amount: -one.owed, note: `${one.rate ? `${rate(one.rate)}, ` : ""}${snow?.done.find(other => other.name === one.name) ? `done around ${monthName(addMonths(today, snow.done.find(other => other.name === one.name).month))}` : "never done at this"}` })) });
    offer("My Accounts", "Equity/Equity", "how much do i owe on everything"); offer("Ways To Save More", "Bob/Goal strategies", "ways to save more each month");
  }
  function general() { say("In general, the snowball pays the smallest debt first, so one is gone sooner, and the avalanche pays the highest rate first, so it costs less interest."); say("Either way, pay at least the smallest payment on all of them, and put anything extra on one."); offer("A Loan's Payment", "Money basics/Loan payment", "what's the payment on a 10000 loan at 7% for 5 years"); }
  function unsure() { understood ||= "A loan's payment"; say("I couldn't work that out. Say how much it's for, the rate, and how long, like \"20,000 at 7% for 5 years\"."); }

  return { understood, text: lines.slice(0, 6), cards: cards.slice(0, 3), offers: offers.slice(0, 4), figures, links, ...(ask ? { ask } : {}) };
}
