// Coming up: the bills, pay, and everything else ahead, and the recurring entries behind them: what's due and when, whether
// something was paid yet, what it comes to a month and a year, and what ends soon. What was asked comes first, and In Bank
// after it all, the next payday, and the biggest one ahead are in every answer. (See Bob/Budget.js for what a tool is given
// and gives back.)

const PAID = /\b(did (i|we)|have (i|we)|was|is|has)\b.*\b(pay|paid|gone? (out|through)|go through|cleared|come out|came out|posted|taken out)\b|\bunpaid\b|\bnot paid\b|\bhaven'?t paid\b/, YEARLY = /\b(a|per|each|every) year\b|\byearly\b|\bannual/, ENDS = /\b(end|ends|ending|expire|expires|expiring|last payment|finish|run out)\b/;
const INCOME = /\b(income|pay ?checks?|paydays?|deposits?|get paid|coming in|money in|gains?|earn)\b/, BIGGEST = /\b(biggest|largest|highest|most expensive|priciest)\b/;

export function run(details, { way, asked, read }) {
  const said = asked.toLowerCase(), { today, money, day, weekday, list, plural, away, cents, addDays } = read, recurring = way.startsWith("Recurring");
  const lines = [], cards = [], offers = [], figures = {};
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  // (Bills and subscriptions are what this answers about already, not one thing in it)
  const all = read.about(details), things = all.things.filter(thing => thing.kind !== "recurring"), what = list(things.map(thing => thing.label));
  const wanted = { ...all, things, test: (one) => (!things.length || things.some(thing => thing.test(one))) && !all.without.some(thing => thing.test(one)) };
  // (Not for a payday that only says when: "anything due before payday")
  const income = INCOME.test(details.dates.reduce((all, one) => all.replace(one.said.toLowerCase(), " "), said)) && !/\bbill/.test(said);
  const rows = read.recurring().filter(row => wanted.test({ key: row.key, amount: row.amount, type: row.type, account: row.account, from: "", wave: row.wave, recurring: true, date: today }));
  const lost = wanted.missing.map(word => `"${word}"`);
  if (lost.length && !wanted.things.length) say(`I didn't find ${list(lost, "or")} in any entry's title${wanted.missing.flatMap(read.near).length ? `. Close to it: ${list([...new Set(wanted.missing.flatMap(read.near))].slice(0, 3))}` : ""}.`);

  // The days ahead it's about: 2 weeks to start, or through the next payday when that's later
  const next = read.payday().next, usual = { from: today, to: next && read.daysBetween(today, next) > 13 ? next : addDays(today, 13) };
  const days = read.period(details.dates, recurring || what ? { from: today, to: read.addMonths(today, what ? 12 : 1) } : usual, { ahead: true });
  const from = days.spans[0].from < today ? today : days.spans[0].from, to = days.spans.reduce((most, one) => read.later(most, one.to), today);
  const started = days.given && days.spans[0].from < today;
  const every = read.entries(from, to).filter(one => one.amount && !days.leaves(one.date)), mine = every.filter(wanted.test);
  // (Today's entries are in today's In Bank already, so what's left to come starts tomorrow)
  const ahead = mine.filter(one => one.date > today), costs = ahead.filter(one => one.amount < 0 && one.type !== "transfer"), moves = ahead.filter(one => one.type === "transfer"), gains = ahead.filter(one => one.amount > 0 && one.type !== "transfer");
  const out = -read.sum(costs), inside = read.sum(gains), where = read.when(from, to);
  Object.assign(figures, { out: cents(out), in: inside, count: ahead.length, from, to });
  const show = (one) => `${one.title} (${money(one.amount)}) on ${weekday(one.date)}`;

  if (recurring) each(); else if (what) named(); else ahead2();

  // ---- What's near it, for any way ----

  function after() {
    const amount = read.inBankOn(to), low = read.lowest(today, to);
    if (amount !== null) say(`In Bank should be ${money(amount)} after ${+from === +to ? "it" : "all of it"}, on ${day(to)}${low.amount < amount ? `, and the lowest on the way is ${money(low.amount)}, on ${day(low.date)}` : ""}.`);
    figures.after = amount;
  }
  function payday() { if (next) say(`Your next payday is ${weekday(next)}, ${away(next)}.`); }
  function monthly(some = read.recurring()) {
    const counted = some.filter(row => row.type !== "transfer"), bills = read.sum(counted.filter(row => row.monthly < 0), row => row.monthly), pay = read.sum(counted.filter(row => row.monthly > 0), row => row.monthly);
    Object.assign(figures, { bills: -bills || 0, pay });
    return { counted, bills: -bills || 0, pay };
  }

  // What's due, soonest first
  function ahead2() {
    const some = income ? gains : costs, total = income ? inside : out;
    if (PAID.test(said) || (started && /\bleft\b|\bstill\b/.test(said))) {
      const month = read.thisMonth(), gone = read.entries(month.from, today).filter(one => one.amount < 0 && one.recurring && one.type !== "hidden");
      if (gone.length) say(`Already out this month: ${plural(gone.length, "recurring entry", "recurring entries")}, ${money(-read.sum(gone))} (${list(read.byTitle(gone).slice(0, 3).map(item => item.name))}).`);
    }
    if (!some.length) say(`${income ? "No money is" : "Nothing is"} due ${where}.`);
    else {
      say(`${plural(some.length, income ? "deposit" : "cost")} ${where} ${some.length === 1 ? "comes" : "come"} to ${money(total)}. ${some.length > 1 ? "First" : "It's"} ${show(some[0])}, ${away(some[0].date)}${some.length > 1 ? `, then ${list(some.slice(1, 4).map(show), "and")}` : ""}.`);
      if (some.length > 2) { const most = some.reduce((a, b) => (Math.abs(b.amount) > Math.abs(a.amount) ? b : a)); say(`The biggest is ${show(most)}.`); }
    }
    if (moves.length) say(`${plural(moves.length, "transfer moves", "transfers move")} ${money(read.sum(moves, one => Math.abs(one.amount)))} besides: ${list(read.byTitle(moves).slice(0, 3).map(item => item.name))}.`);
    if (!income && inside) say(`${money(inside)} comes in over the same days (${list(read.byTitle(gains).slice(0, 2).map(item => item.name))}).`);
    if (income && out) say(`${money(out)} goes out over the same days.`);
    const now = every.filter(one => +one.date === +today && one.amount < 0); if (+from === +today && now.length) say(`Today has ${list(now.slice(0, 3).map(one => `${one.title} (${money(one.amount)})`))}, already in today's In Bank.`);
    after(); payday();
    const big = read.bigBills().filter(one => one.date > to); if (big.length) say(`Further out, watch for ${list(big.slice(0, 2).map(one => `${one.title} (${money(one.amount)}) on ${day(one.date)}`))}.`);
    if (ahead.length) cards.push({ type: "entries", title: "Coming Up", entries: ahead });
    cards.push({ type: "home.upcoming" });
  }

  // One thing: whether it was paid, when it's next, and what it comes to
  function named() {
    const month = read.thisMonth(), all = read.entries(read.oldest(), read.addMonths(today, 12)).filter(one => one.amount && wanted.test(one)), past = all.filter(one => one.date <= today), last = past[past.length - 1], soon = all.find(one => one.date > today);
    const here = past.filter(one => one.date >= month.from), left = all.filter(one => one.date > today && one.date <= month.to);
    Object.assign(figures, { next: soon?.date || null, last: last?.date || null, paid: here.length });
    const paidLine = here.length ? `${what} already went through this month: ${list(here.slice(-3).map(one => `${money(one.amount)} on ${weekday(one.date)}`))}.` : `${what} hasn't gone through this month${last ? `; the last was ${money(last.amount)} on ${weekday(last.date)}` : ""}.`;
    if (PAID.test(said)) say(here.length ? `Yes: ${paidLine}` : `Not yet: ${paidLine}`);
    say(days.given && ahead.length > 1 ? `${what} comes ${plural(ahead.length, "time")} ${where}, ${money(Math.abs(read.sum(ahead)))} in all: ${list(ahead.slice(0, 4).map(one => `${money(one.amount)} on ${weekday(one.date)}`))}.` : soon ? `${what} is next on ${weekday(soon.date)}, ${away(soon.date)}: ${soon.title === what ? "" : `${soon.title}, `}${money(soon.amount)}.` : `Nothing with ${what} is planned in the next year.`);
    if (left.length > 1) say(`${left.length} more by ${day(month.to)}: ${money(Math.abs(read.sum(left)))}.`);
    for (const row of rows.slice(0, 3)) say(`${row.title} is recurring: ${row.percent === null ? money(Math.abs(row.amount)) : "a %"} ${row.often.toLowerCase()}, about ${money(Math.abs(row.monthly))} a month and ${money(Math.abs(row.monthly) * 12)} a year${row.ends ? `, through ${day(row.ends)}` : ""}.`);
    if (!rows.length && soon) say("It isn't a recurring entry: it was added for that day.");
    if (!PAID.test(said)) say(paidLine);
    if (soon) { const then = read.inBankOn(soon.date); say(`In Bank should be ${money(then)} ${days.given && ahead.length > 1 ? `on ${day(soon.date)}` : "that day"}, after it.`); }
    payday();
    if (rows.length === 1) cards.push({ type: "recurring.entry", ref: rows[0].ref });
    const list2 = all.filter(one => one.date > today).slice(0, 12); if (list2.length) cards.push({ type: "entries", title: what, entries: list2 });
  }

  // The recurring entries: all of them, or the ones named
  function each() {
    const some = what ? rows : read.recurring(), { counted, bills, pay } = monthly(some), costs2 = counted.filter(row => row.monthly < 0).sort((a, b) => a.monthly - b.monthly), gains2 = counted.filter(row => row.monthly > 0).sort((a, b) => b.monthly - a.monthly), moves = some.filter(row => row.type === "transfer");
    if (!some.length) {
      say(what ? `${what} isn't a recurring entry.` : "There are no recurring entries yet. New Entry on the Recurring Entries page adds one.");
      if (what) { named(); return; }
    } else if (income && gains2.length) say(`${plural(gains2.length, "recurring entry brings", "recurring entries bring")} in about ${money(pay)} a month (${money(pay * 12)} a year): ${list(gains2.slice(0, 4).map(row => `${row.title}, ${money(row.amount)} ${row.often.toLowerCase()}`))}.`);
    else if (what && some.length === 1) { named(); return; } else {
      const soon = some.filter(row => row.ends).sort((a, b) => a.ends - b.ends);
      if (ENDS.test(said)) say(soon.length ? `Ending: ${list(soon.slice(0, 4).map(row => `${row.title} on ${weekday(row.ends)}`))}.` : "None of your recurring entries has an end day.");
      const moved = Math.abs(read.sum(moves, row => row.monthly));
      if (what && !counted.length) say(`${what} come to about ${money(moved)} a month, all in transfers.`);
      else say(`${what ? what : "Your recurring entries"} ${what && things.length < 2 ? "comes" : "come"} to about ${money(bills)} a month in bills, or ${money(bills * 12)} a year (${plural(costs2.length, "bill")})${pay ? `, and ${money(pay)} a month in pay` : ""}.`);
      if (costs2.length) say(`${BIGGEST.test(said) || costs2.length > 4 ? "The biggest" : "They are"}: ${list(costs2.slice(0, 4).map(row => `${row.title} (${money(Math.abs(row.amount))} ${row.often.toLowerCase()}${YEARLY.test(said) ? `, ${money(Math.abs(row.monthly) * 12)} a year` : ""})`))}.`);
      if (pay && !what) { const part = read.share(bills, pay); say(`That's ${part}% of your recurring pay, leaving about ${money(pay - bills)} a month for everything else.`); figures.share = part; }
      if (moves.length && counted.length) say(`${plural(moves.length, "transfer")} besides, about ${money(moved)} a month: ${list(moves.slice(0, 3).map(row => row.title))}.${what && !pay ? ` With ${moves.length === 1 ? "it" : "them"}, that's about ${money(bills + moved)} a month.` : ""}`);
      if (soon.length && !ENDS.test(said)) say(`Ending: ${list(soon.slice(0, 3).map(row => `${row.title} on ${day(row.ends)}`))}.`);
    }
    const first = read.recurring().filter(row => some.includes(row) && row.next && row.monthly < 0 && row.type !== "transfer").sort((a, b) => a.next - b.next)[0]; if (first) say(`The next one is ${first.title} on ${weekday(first.next)} (${money(first.amount)}).`);
    const left = read.entries(addDays(today, 1), read.thisMonth().to).filter(one => one.recurring && one.amount < 0 && one.type !== "hidden" && wanted.test(one)); say(left.length ? `Still to come this month: ${money(-read.sum(left))} (${list(read.byTitle(left).slice(0, 3).map(item => item.name))}).` : "Nothing recurring is left to pay this month.");
    figures.left = -read.sum(left) || 0;
    cards.push({ type: "rows", title: "Recurring Entries", rows: [...costs2, ...gains2, ...moves].slice(0, 25).map(row => ({ name: row.title, amount: row.monthly, note: `${money(row.amount)} ${row.often.toLowerCase()}` })) }, { type: "recurring.month" });
  }

  const about = recurring ? `Recurring entries${what ? `: ${what}` : ""}` : what ? `${what}, from here on` : `${income ? "Money in," : "What's due"} ${where}`;
  // The sections next to it: one thing's own, or the rest of what's ahead
  const thing = what.toLowerCase(), RECURRING = ["Recurring Entries", "Recurring Entries/Recurring", "my recurring entries"], DUE = ["What's Coming Up", "Home/Coming up", "what's coming up"];
  const next2 = what && things.length === 1 ? [["What I've Spent On It", "Home/Spending", `how much did i spend on ${thing} this year`], ...(rows.length ? [["If I Cancelled It", "Home/What if", `what if i cancel ${thing}`]] : []), DUE]
    : recurring ? [DUE, ["Ending Soon", "Recurring Entries/Recurring", "which recurring entries end soon"], ["Try A Change", "Home/What if", "what if something changed"]]
    : [RECURRING, income ? DUE : ["Money Coming In", "Home/Coming up", "what money is coming in"], ["Rest Of The Month", "Home/Coming up", "what's left to pay this month"], ["The Lowest Ahead", "Home/Lowest ahead", "how low will in bank get"]];
  offers.push(...next2.filter(([, , asks]) => asks !== said).slice(0, 3).map(([says, to2, asks]) => ({ says, way: to2, asks })));
  return { understood: `${about}${wanted.without.length ? `, without ${list(wanted.without.map(thing => thing.label))}` : ""}${days.outWords ? `, not ${days.outWords}` : ""}`, text: lines.slice(0, 6), cards: cards.slice(0, 3), offers, figures };
}
