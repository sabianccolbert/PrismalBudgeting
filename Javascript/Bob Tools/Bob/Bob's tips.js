// A check-up: what Bob's cards point out today with how the budget is doing beside it, or a recap of any days asked about
// (last week, last month, this year). (See Bob/Budget.js for what a tool is given and gives back.)

export function run(details, { read }) {
  const { today, money, day, weekday, list, plural, away, cents, addDays } = read;
  const lines = [], cards = [], figures = {};
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  const now = read.inBankOn(today), end = read.lookAhead(), low = read.lowest(today, end), pay = read.payday(), pace = read.pace(), spans = details.dates.filter(one => !one.out && one.from);
  const past = spans.length && read.dayOf(spans[0].from) < today && spans[0].from !== spans[0].to;
  Object.assign(figures, { now, low: low.amount });

  if (past) return recap(read.period(details.dates, null).spans[0]);

  const notes = read.warnings(), warn = notes.filter(one => one.warn);
  say(low.amount < 0 ? `One thing needs a look first: In Bank gets to ${money(low.amount)} on ${weekday(low.date)}.` : warn.length ? `${plural(warn.length, "thing needs", "things need")} a look: ${list(warn.map(one => one.title))}.` : "Nothing needs a look right now.");
  for (const one of warn.slice(0, 3)) say(`${one.title}: ${one.text}`);
  say(`In Bank is ${money(now)} today, and the lowest it gets through ${day(end)} is ${money(low.amount)}, on ${weekday(low.date)}.`);
  if (pay.next) { const due = read.entries(addDays(today, 1), addDays(pay.next, -1)).filter(one => one.amount < 0 && one.type !== "hidden" && !one.from); say(`Payday is ${weekday(pay.next)}, ${away(pay.next)}, with ${due.length ? `${money(-read.sum(due))} due before it` : "nothing due before it"}.`); }
  if (pace) say(`You spent ${money(pace.thisWeek)} in the last 7 days besides recurring bills. A usual week is ${money(pace.usualWeek)}.`);
  const month = read.thisMonth(), here = read.totals(read.entries(month.from, today)); if (here.got || here.spent) { say(`This month so far, ${money(here.got)} came in and ${money(here.spent)} went out.`); Object.assign(figures, { got: here.got, spent: here.spent }); }
  const goals = read.goals(); if (goals.length) { const danger = goals.filter(one => one.tone === "danger"); say(danger.length ? `${plural(danger.length, "goal is", "goals are")} in danger: ${list(danger.map(one => one.name))}.` : `${plural(goals.length, "goal")}: ${goals.filter(one => one.tone === "onTrack" || one.tone === "reached").length} on track or reached.`); }
  const big = read.bigBills(); if (big.length) say(`The next big bill is ${big[0].title} (${money(big[0].amount)}) on ${weekday(big[0].date)}.`);
  for (const one of notes.filter(item => !item.warn && ["refunds", "pace"].includes(item.id)).slice(0, 1)) if (lines.length < 8) say(`${one.title}: ${one.text}`);
  cards.push({ type: "bob.highlights" }, { type: "graph.inBank" });
  const next = [["A Recap Of Last Month", "Bob/Bob's tips", "how did last month go"], ["What's Coming Up", "Home/Coming up", "what's coming up"], ...(goals.length ? [["My Goals", "Bob/Goals", "how are my goals"]] : []), ["Ways To Save", "Bob/Goal strategies", "how can i save more"]];
  return { understood: "How your budget is doing today", text: lines.slice(0, 7), cards, offers: next.map(([says, way, asks]) => ({ says, way, asks })), figures };

  // What some days came to, beside the same days before them
  function recap({ from, to }) {
    const until = read.earlier(to, today), some = read.entries(from, until), all = read.totals(some), where = read.when(from, until), back = read.before({ from, to });
    Object.assign(figures, { got: all.got, spent: all.spent, kept: all.kept, from, to: until });
    say(`${money(all.got)} came in and ${money(all.spent)} went out ${where}, so you ${all.kept >= 0 ? "kept" : "spent"} ${money(Math.abs(all.kept))}${all.kept < 0 ? " more than came in" : all.got ? ` (${read.share(all.kept, all.got)}%)` : ""}.`);
    if (back.from >= read.oldest()) { const was = read.totals(read.entries(back.from, back.to)), off = cents(all.spent - was.spent); say(`That's ${Math.abs(off) < 0.01 ? "the same spending as" : `${money(Math.abs(off))} ${off > 0 ? "more" : "less"} spent than`} ${read.when(back.from, back.to)}, when you ${was.kept >= 0 ? "kept" : "were short"} ${money(Math.abs(was.kept))}.`); }
    const titles = read.byTitle(all.costs); if (titles.length) say(`The most went to ${list(titles.slice(0, 4).map(item => `${item.name} (${money(item.amount)})`))}.`);
    const waves = [...read.waves(), { id: "none", name: "no wavelength" }].map(wave => ({ ...wave, amount: read.totals(some.filter(one => one.wave === wave.id)).spent })).filter(wave => wave.amount); if (waves.length > 1) say(`By wavelength: ${list(waves.map(wave => `${wave.name} ${money(wave.amount)} (${read.share(wave.amount, all.spent)}%)`))}.`);
    const start = read.inBankOn(addDays(from, -1)), finish = read.inBankOn(until); if (start !== null && finish !== null) say(`In Bank went from ${money(start)} to ${money(finish)}.`);
    if (all.costs.length) { const most = all.costs.reduce((a, b) => (b.amount < a.amount ? b : a)), byDay = new Map(); for (const one of all.costs) byDay.set(+one.date, { date: one.date, amount: (byDay.get(+one.date)?.amount || 0) - one.amount }); const top = [...byDay.values()].sort((a, b) => b.amount - a.amount)[0]; say(`The biggest cost was ${most.title} (${money(-most.amount)}), and the biggest day ${weekday(top.date)} (${money(top.amount)}).`); }
    if (all.moves.length) say(`${plural(all.moves.length, "transfer")} besides, not counted as spending or income.`);
    say(`Now: In Bank is ${money(now)}, and the lowest ahead is ${money(low.amount)}, on ${weekday(low.date)}.`);
    cards.push({ type: "rows", title: "Where It Went", rows: titles.slice(0, 12).map(item => ({ name: item.name, amount: item.amount, note: `${read.share(item.amount, all.spent)}%` })) }, { type: "graph.inBank" });
    const next = [["Where It Went", "Home/Where it went", `where did my money go ${where}`], ["Compared With Before", "Home/Compare", `compare what i spent ${where} with before`], ["Biggest Costs", "Home/Biggest", `biggest costs ${where}`], ["How I'm Doing Now", "Bob/Bob's tips", "how am i doing"]];
    return { understood: `A recap ${where}`, text: lines.slice(0, 7), cards, offers: next.map(([says, way, asks]) => ({ says, way, asks })), figures };
  }
}
