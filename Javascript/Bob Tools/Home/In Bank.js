// In Bank, now and ahead: what's there (today or any day), the lowest it gets, what's free to spend, whether something fits,
// what a change would do, and why it moved. What was asked comes first; now, the lowest ahead, and what's free until payday
// are in every answer. It counts what's in the budget, so everyday spending that isn't in it yet is said beside it.
// (See Bob/Budget.js for what a tool is given and gives back.)

const ENDING = /\b(lose|losing|lost|end(s|ed|ing)?|cut(ting)?|goes away|don'?t|doesn'?t|didn'?t|skip(ped|ping)?|no|not|kill|ditch(ed)?|remove[d]?|pause[d]?|ax(ed)?)\b/;
const STOP = /\b(cancel(l?ed|ling)?|stop(ped|ping)?|quit|drop(ped)?|got rid of|get rid of|without|no longer|didn'?t have|paid off)\b/, MOVE = /\b(move|transfer|put|set aside|save|stash)\b/;
const MORE = /\b(raise|bonus|refund|extra income|get|got|gets|receive|earn|earned|earning|make|made|makes|deposit|sell|sold|win|won|inherit|side job|more money coming|income)\b/, LESS = /\b(less|lower|lowers?|cut|cuts|down|reduce[sd]?|drops?|fewer|cheaper)\b/;
const RAISE = /\b(a|an|my|the|this|that|next|another|dollar|buck|cents?|hourly|hour|pay|get|got|\d+) raise\b|\braise of\b/, A_TIME = /\d\s*(dollars?|bucks?)?\s*(more |extra |raise )?(a|an|per|every|each|\/)\s*(day|week|month|year|pay ?check|check|pay ?day)\b/;
const COSTS = /\b(spend|spent|spending|pay|paid|paying|buy|bought|buying|cost|costs|went up|goes up|go up|increase[sd]?|raised my|bill|rent)\b/;
const REACH = /\b(when (will|do|would|can)|how long (until|till|before|to)|how soon)\b.*\b(have|hit|reach|get to|be at|be over|be back)\b/, LASTS = /\b(last me|last us|will it last|how long (will|would|can|could|does|do).*\b(last|run out)\b|(lost|lose|losing|quit|without) (my|a|our|the|any) (job|jobs|income|pay ?checks?)|no (income|pay ?checks?)|(stop|stopped) getting paid)\b/;
const NEGATIVE = /\b(negative|below (zero|0|\$0)|under (zero|0)|in the red|overdraw[a-z]*|overdraft[a-z]*|broke|bounce|run out|make it|enough (to|for|until|till)|be ok|be okay)\b/;
// (Whether something planned will be paid: "am I going to make rent", "can I cover the car payment")
const COVER = /\b(make|making|cover|covers|covered|pay|paid|afford|enough for|enough to|short on|short for|miss)\b/;

// The sections next to each, the nearest first: what a button says, the way, and the question it stands for
const LOWEST = ["The Lowest Ahead", "Home/Lowest ahead", "how low will in bank get"], FREE = ["What's Free To Spend", "Bob/Safe to spend", "how much can i spend"], WHY = ["Why It Changed", "Bob/Why this number", "why did in bank change"];
const BUY = ["Check A Purchase", "Bob/Can I afford it", "can i afford something"], CHANGE = ["Try A Change", "Home/What if", "what if something changed"], WENT = ["Where It Went", "Home/Where it went", "where did my money go"];
const NEXT = {
  "In Bank": [FREE, LOWEST, WHY], "Lowest ahead": [FREE, CHANGE, ["What's Coming Up", "Home/Coming up", "what's coming up"]], "Safe to spend": [BUY, LOWEST, ["Fun Money", "Bob/Fun money", "how much fun money should i have"]],
  "Can I afford it": [FREE, LOWEST, CHANGE], "What if": [LOWEST, BUY, FREE], "Fun money": [FREE, WENT, BUY], "Why this number": [WENT, LOWEST, ["Biggest Costs", "Home/Biggest", "biggest costs"]]
};

export function run(details, { way, asked, read }) {
  const said = asked.toLowerCase(), kind = way.split("/")[1], { today, money, day, weekday, list, plural, away, cents, addDays } = read;
  const lines = [], cards = [], figures = {}, offers = NEXT[kind].map(([says, to, asks]) => ({ says, way: to, asks }));
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  const answer = (understood) => ({ understood, text: lines.slice(0, 6), cards, offers, figures });

  // ---- What every answer works from ----

  const end = read.lookAhead(), now = read.inBankOn(today), low = read.lowest(today, end), pay = read.payday(), next = pay.next;
  // (In Bank's graph from two weeks back to the last day an answer is about: what's ahead is what was asked)
  const graph = (to = end) => ({ type: "graph.inBank", from: addDays(today, -14), to });
  const eve = next ? addDays(next, -1) : null, untilPay = eve ? read.lowest(today, eve) : null, days = next ? read.daysBetween(today, next) : 0;
  const comes = (from, to) => read.entries(from, to).filter(one => one.type !== "hidden" && !one.from);
  const due = next ? comes(addDays(today, 1), eve).filter(one => one.amount < 0) : [];
  Object.assign(figures, { now, low: low.amount, lowDay: low.date, payday: next, untilPay: untilPay?.amount ?? null });
  const asks = read.about(details), words = list([...new Set(asks.things.map(thing => thing.label))]), less2 = asks.without.length ? `, without ${list(asks.without.map(thing => thing.label))}` : "";

  function lowestLine(lead = "The lowest it gets") { say(`${lead} through ${day(end)} is ${money(low.amount)}, on ${weekday(low.date)}${low.amount < 0 ? ", below $0" : ""}.`); }
  function paydayLine() {
    if (!next) return say("No paycheck is planned in the next 2 months.");
    say(`Your next payday is ${weekday(next)}, ${away(next)}${due.length ? `. Before then, ${plural(due.length, "entry takes", "entries take")} ${money(-read.sum(due))}: ${list(read.byTitle(due).slice(0, 3).map(item => `${item.name} (${money(item.amount)})`))}` : ", with nothing due before it"}.`);
  }
  // Everyday spending isn't in the budget until it's entered, so the lowest would come out lower by about this
  function everyday() { const pace = read.pace(); if (pace?.usualWeek >= 1) say(`That counts what's in your budget. You usually spend about ${money(pace.usualWeek)} a week besides recurring bills, so leave room for it.`); }
  // till: the day a question gives him ("this week"), or until the next payday
  function free(till = null) {
    const most = Math.max(0, low.amount), soon = Math.max(0, Math.min(now, (till ? read.lowest(today, till) : untilPay)?.amount ?? now)), many = till ? read.daysBetween(today, till) + 1 : days, last = till || eve;
    figures.free = cents(most);
    if (now <= 0) return say(`Nothing is free to spend: In Bank is ${money(now)}.`);
    say(most > 0 ? `About ${money(most)} is free to spend without In Bank going below $0 through ${day(end)}${many > 0 ? `, or ${money(most / many)} a day ${till ? `through ${day(till)}` : "until payday"}` : ""}.` : `Nothing is free to spend right now: with what's planned, In Bank already gets to ${money(low.amount)} on ${weekday(low.date)}.`);
    if (last && soon > most + 0.005 && low.date > last) say(`${till ? `Through ${day(till)}` : "Until payday"} alone there's ${money(soon)}, but using all of it takes In Bank to ${money(low.amount - soon)} on ${day(low.date)}.`);
  }

  // What moved In Bank in some entries: Hidden ones leave it alone, and so does a transfer between two Equity accounts
  function flow(some) {
    const all = read.totals(some.filter(one => one.type !== "hidden")), moved = read.sum(all.moves.filter(one => !one.from));
    return { ...all, moved, words: `${money(all.got)} came in and ${money(all.spent)} went out${moved ? `, and ${money(Math.abs(moved))} was moved ${moved < 0 ? "to" : "from"} your Equity accounts` : ""}` };
  }

  // The amount, the day, and how often a question is about
  const amount = [...details.money, ...details.numbers].filter(one => one.value)[0], size = amount ? cents(amount.upTo !== undefined ? Math.max(Math.abs(amount.value), Math.abs(amount.upTo)) : Math.abs(amount.value)) : null;
  const spans = details.dates.filter(one => !one.out), first = spans[0], from = first?.from ? read.dayOf(first.from) : null, to = first?.to ? read.dayOf(first.to) : from;
  const limit = read.addMonths(today, 24);

  if (!["Can I afford it", "What if"].includes(kind) && size && REACH.test(said)) { reaches(); return answer(`When In Bank gets to ${money(size)}`); }
  if (kind !== "Can I afford it" && LASTS.test(said) && !NEGATIVE.test(said.replace(LASTS, ""))) { lasts(); return answer("How long the money lasts with nothing more coming in"); }
  if (kind === "Can I afford it" || (kind === "Safe to spend" && size)) return afford();
  if (kind === "What if") return whatIf();
  if (kind === "Why this number") { const goal = /\bgoals?\b/.test(said) || details.names.some(one => one.kind === "goal") ? whyGoal() : ""; if (goal) return answer(`Why ${goal} is where it is`); const where = why(); return answer(words ? `Why ${words} came to what it did${less2}, ${where}` : `Why ${less2 ? "your spending came to what it did" : "In Bank is what it is"}${less2}, ${where}`); }
  if (kind === "Fun money") { fun(); return answer("A sensible amount for fun, each month"); }
  if (kind === "Safe to spend") { const till = to && to > today && to <= end && +to !== +eve && +to !== +next ? to : null; free(till); say(`In Bank is ${money(now)} today.`); paydayLine(); lowestLine(); everyday(); cards.push({ type: "home.lowest" }, graph(till || end)); return answer(`What's free to spend${till ? ` through ${weekday(till)}` : next ? ` until payday, ${weekday(next)}` : ""}`); }
  if (kind === "Lowest ahead") return lowestAhead();
  return inBank();

  // ---- Each way's own ----

  function inBank() {
    const date = to && first ? (kind === "In Bank" && first.from && first.to && first.from !== first.to && from <= today && to >= today ? today : to) : today;
    if (+date === +today) {
      say(`In Bank is ${money(now)} today.`);
      if (/\b(negative|below|under|low|lowest)\b/.test(said)) { lowestLine(); paydayLine(); } else { paydayLine(); lowestLine(); }
      free();
      const other = read.accounts().filter(one => one.balance); if (other.length) say(`Your Equity accounts are beside it: ${list(other.slice(0, 4).map(one => `${one.name} ${money(one.balance)}`))}${other.length > 4 ? `, and ${other.length - 4} more` : ""}.`);
      cards.push({ type: "home.inBank" }, { type: "graph.inBank" });
      return answer("In Bank, today");
    }
    const then = date > limit ? null : read.inBankOn(date);
    figures.then = then;
    if (then === null) say(date > limit ? `I can look up to 2 years ahead, through ${day(limit)}.` : `Your History starts ${day(read.oldest())}, so I can't say what In Bank was on ${day(date)}.`);
    else if (date < today) {
      say(`In Bank was ${money(then)} at the end of ${weekday(date)}, ${away(date)}. ${Math.abs(now - then) < 0.01 ? "That's the same as today's." : `That's ${money(Math.abs(now - then))} ${now > then ? "less" : "more"} than today's ${money(now)}.`}`);
      say(`Since then ${flow(read.entries(addDays(date, 1), today)).words}.`);
    } else {
      const some = comes(addDays(today, 1), date), lowBy = read.lowest(today, date);
      say(`In Bank should be ${money(then)} at the end of ${weekday(date)}, ${away(date)} (it's ${money(now)} today).`);
      say(`By then ${money(read.sum(some.filter(one => one.amount > 0)))} comes in and ${money(-read.sum(some.filter(one => one.amount < 0)))} goes out, and the lowest on the way is ${money(lowBy.amount)}, on ${weekday(lowBy.date)}.`);
      everyday();
    }
    if (date > today || then === null) { paydayLine(); lowestLine(); }
    cards.push(date > today && then !== null ? graph(date) : { type: "graph.inBank" });
    return answer(`In Bank ${date < today ? "on" : "by"} ${weekday(date)}`);
  }

  function lowestAhead() {
    // (One day, "before my shift on Friday": from now through it)
    const start = from && from > today && to && from < to ? from : today, last = to && to > today ? (to > limit ? limit : to) : end, here = first && last !== end ? read.lowest(start, last) : low;
    const where = first && last !== end ? read.when(start, last) : `through ${day(end)}`;
    Object.assign(figures, { lowest: here.amount, on: here.date });
    if (covers()) { paydayLine(); lowestLine(); everyday(); cards.push(graph(figures.paid > end ? figures.paid : end)); return answer(`Whether In Bank covers ${words}`); }
    if (NEGATIVE.test(said)) say(here.amount < 0 ? `Yes, going by your budget In Bank goes below $0: down to ${money(here.amount)} on ${weekday(here.date)}.` : `No, In Bank stays above $0 ${where}: the lowest is ${money(here.amount)}, on ${weekday(here.date)}.`);
    else say(`The lowest In Bank gets ${where} is ${money(here.amount)}, on ${weekday(here.date)}, ${away(here.date)}.`);
    if (here.amount < 0) {
      let under = null, back = null;
      for (let date = start; date <= last; date = addDays(date, 1)) { const amount2 = read.inBankOn(date); if (amount2 < 0 && !under) under = date; if (under && amount2 >= 0 && !back) back = date; }
      say(`It first goes under on ${weekday(under)}${back ? `, and is back above $0 on ${weekday(back)}` : ""}.`);
      figures.under = under;
    }
    // (What takes it there)
    const big = comes(addDays(today, 1), here.date).filter(one => one.amount < 0); if (big.length) say(`On the way there: ${list(read.byTitle(big).slice(0, 3).map(item => `${item.name} (${money(item.amount)})`))}.`);
    say(`In Bank is ${money(now)} today.`);
    paydayLine();
    if (+here.date !== +low.date) lowestLine();
    everyday();
    cards.push({ type: "home.lowest" }, graph());
    return answer(`The lowest In Bank gets ${where}`);
  }

  // Money going out (or coming in) on a day or again and again: what In Bank comes to with it, on a day
  function change(each, start, often) {
    const times = often ? hits(start, often) : [start];
    return (date) => cents(each * times.filter(one => one <= date).length);
  }
  function hits(start, often) {
    if (often.unit === "paycheck") return read.paydays(start > today ? start : addDays(today, 1), limit);
    const found = [], step = often.every || 1;
    if (often.times) { const gap = often.unit === "week" ? 7 / often.times : 365.25 / 12 / often.times; for (let at = 0; ; at++) { const date = addDays(start, Math.round(at * gap)); if (date > limit) return found; found.push(date); } }
    for (let at = 0; ; at += step) { const date = often.unit === "day" ? addDays(start, at) : often.unit === "week" ? addDays(start, 7 * at) : read.addMonths(start, at * (often.unit === "year" ? 12 : 1)); if (date > limit) return found; found.push(date); }
  }
  function oftenWords(often) { return often.times ? (often.times === 2 ? `twice a ${often.unit}` : `${often.times} times a ${often.unit}`) : often.unit === "paycheck" ? "each payday" : (often.every || 1) === 1 ? `a ${often.unit}` : `every ${often.every} ${often.unit}s`; }

  // Something named that's already planned: its next day (or the one in the days that were said), and In Bank after it
  function covers() {
    if (!COVER.test(said) || size || !asks.things.length) return false;
    const some = read.entries(addDays(today, 1), read.addMonths(today, 12)).filter(one => one.amount < 0 && one.type !== "hidden" && !one.from && asks.test(one)), one = (from && from > today ? some.find(item => item.date >= from && item.date <= to) : null) || some[0];
    if (!one) return false;
    const then = read.inBankOn(one.date), before = read.lowest(today, one.date);
    Object.assign(figures, { paid: one.date, then, covered: then >= 0 });
    say(then >= 0 ? `Yes, going by your budget: ${one.title} is ${money(-one.amount)} on ${weekday(one.date)}, ${away(one.date)}, and In Bank is ${money(then)} after it.` : `Not as your budget stands: ${one.title} is ${money(-one.amount)} on ${weekday(one.date)}, ${away(one.date)}, and In Bank would be ${money(then)} after it.`);
    if (then < 0) say(`It takes ${money(-then)} more by then.`); else if (before.amount < 0) say(`Before it, though, In Bank gets to ${money(before.amount)} on ${weekday(before.date)}.`);
    say(`In Bank is ${money(now)} today.`);
    return true;
  }

  function afford() {
    if (!size && covers()) { paydayLine(); lowestLine(); everyday(); cards.push(graph(figures.paid > end ? figures.paid : end)); return answer(`Whether In Bank covers ${words}`); }
    if (!size) {
      free(); say(`In Bank is ${money(now)} today.`); lowestLine(); paydayLine();
      return { ...answer(`Whether${words ? ` ${words}` : " it"} fits`), ask: { says: "How much is it?" } };
    }
    // (A day past what's looked ahead to: 2 months from it)
    const start = from && from > today ? from : today, until = further(start), often = details.every, less = change(-size, start, often), after = read.lowest(start, until, less), fits = after.amount >= 0, was = read.lowest(start, until);
    Object.assign(figures, { after: after.amount, afterDay: after.date, fits });
    const what = `${money(size)}${often ? ` ${oftenWords(often)}` : ""}`, there = +start === +today ? "today" : `on ${weekday(start)}`;
    say(fits ? `Yes, ${what} ${often ? "starting" : "spent"} ${there} fits: the lowest In Bank gets after it is ${money(after.amount)}, on ${weekday(after.date)}.` : was.amount < 0 ? `Not comfortably: In Bank already gets to ${money(was.amount)} on ${weekday(was.date)}, and ${what} would make that ${money(after.amount)}.` : `Not without going below $0: with ${what} ${often ? "starting " : ""}${there}, In Bank gets to ${money(after.amount)} on ${weekday(after.date)}.`);
    say(`In Bank is ${money(now)} today${often ? "" : `, and would be ${money(read.inBankOn(start) - size)} ${there} after it`}.`);
    if (!fits && !often) {
      // The first day it fits: from then on, In Bank never gets below $0 with it
      let best = null, least = Infinity;
      for (let date = until; date >= start; date = addDays(date, -1)) { least = Math.min(least, read.inBankOn(date)); if (least - size >= 0) best = date; else break; }
      say(best ? `It fits from ${weekday(best)} on, ${away(best)}.` : `It doesn't fit any day through ${day(until)}.`);
      figures.from = best;
      if (was.amount > 0) say(`The most that fits ${there} is ${money(was.amount)}.`);
    } else if (fits) say(`That leaves ${money(after.amount)} of room at the lowest, where there was ${money(was.amount)}.`);
    if (often) say(`That's about ${money(size * yearly(often))} a year, and In Bank would be ${money(read.inBankOn(until) + less(until))} on ${day(until)} instead of ${money(read.inBankOn(until))}.`);
    paydayLine(); everyday();
    cards.push(graph());
    return answer(`Whether ${what}${words ? ` for ${words}` : ""} fits ${there}`);
  }
  // How far ahead to look for something that starts on a day: as far as Home's cards do, or 2 months past it
  function further(start) { return start > addDays(end, -28) ? read.earlier(read.addMonths(start, 2), limit) : end; }
  // How many times a year
  function yearly(often) { return (often.times || 1) * ({ day: 365, week: 52, month: 12, year: 1, paycheck: Math.max(1, read.paydays(addDays(today, 1), read.addMonths(today, 12)).length) }[often.unit] / (often.every || 1)); }

  function whatIf() {
    // Something recurring, stopped or changed by an amount or a percent; or an amount of its own, once or again and again
    const thing = read.about(details), rows = thing.things.length ? read.recurring().filter(row => thing.things.some(one => one.test({ key: row.key, amount: row.amount, type: row.type, account: row.account, from: "", wave: row.wave, recurring: true }))) : [];
    // (A word that's the asking itself, "raise" or "job", isn't a thing: only what a recurring entry has is)
    const percent = details.percents[0]?.value, start = from && from > today ? from : addDays(today, 1);
    let less = null, what = "", monthly = 0;
    const landing = (row, each) => { const dates = row.days(start, limit); return (date) => each * dates.filter(one => one <= date).length; };
    const counted = rows.filter(row => row.type !== "hidden"), begins = from && from > today ? ` from ${day(from)}` : "";
    // (A raise said as a small amount is by the hour, unless it says by what: it comes with each paycheck)
    if (size && size < 20 && RAISE.test(said) && !A_TIME.test(said)) {
      const calculator = read.pay(), base = calculator.inputs.basePay, known = base > 0 && next, each = known ? cents(calculator.of({ basePay: base + size }).net - calculator.of({}).net) : cents(size * (next ? 40 * 52 / calculator.count : 40)), often = { unit: next ? "paycheck" : "week", every: 1 };
      less = change(each, start, often); monthly = each * yearly(often) / 12;
      what = `with ${money(each)} more coming in ${oftenWords(often)}${begins}`;
      say(known ? `${money(size)} more an hour is about ${money(each)} more to take home each paycheck, by your Paycheck Calculator.` : `${money(size)} more an hour is about ${money(each)} more ${next ? "each paycheck" : "a week"} at 40 hours a week, before taxes.`);
    } else if (counted.length && (STOP.test(said) || (!size && !percent && ENDING.test(said)))) {
      const all = counted.map(row => landing(row, -row.amount));
      less = (date) => cents(all.reduce((sum, one) => sum + one(date), 0)); monthly = -read.sum(counted, row => row.monthly);
      what = `without ${list(counted.map(row => row.title))}${begins}`;
    } else if (percent && (counted.length || /\b(raise|pay|paycheck|salary|income)\b/.test(said))) {
      const some = counted.length ? counted : read.recurring().filter(row => row.amount > 0 && row.type === "regular"), sign = /\b(cut|less|lower|decrease|drop|down)\b/.test(said) ? -1 : 1;
      const all = some.map(row => landing(row, row.amount * percent / 100 * sign));
      if (some.length) { less = (date) => cents(all.reduce((sum, one) => sum + one(date), 0)); monthly = read.sum(some, row => row.monthly * percent / 100 * sign); what = `with ${percent}% ${sign > 0 ? "more" : "less"} on ${list(some.map(row => row.title))}${begins}`; }
    } else if (size) {
      const row = counted.length === 1 ? counted[0] : null, often = details.every, comesIn = row ? row.amount > 0 : (MORE.test(said) && !COSTS.test(said) && !MOVE.test(said));
      const lower = STOP.test(said) || LESS.test(said), to2 = row && /\b(to|were|was|be|becomes?|is|costs?|at)\s+\$?\s?[\d,.]+/.test(said) && !/\bby\s+\$?\s?[\d,.]+/.test(said);
      if (row && (to2 || !often || /\b(up|down|by|more|less|extra|increase[sd]?|cut)\b/.test(said))) {
        // One recurring entry, up or down by an amount, or to a new one: from its next day on
        const off = to2 ? cents(size - Math.abs(row.amount)) : lower ? -size : size, each = comesIn ? off : -off;
        less = ((dates) => (date) => cents(each * dates.filter(one => one <= date).length))(row.days(start, limit)); monthly = row.monthly / row.amount * each;
        what = `${to2 ? `with ${row.title} at ${money(size)} instead of ${money(Math.abs(row.amount))}` : `with ${money(size)} ${lower ? "less" : "more"} ${comesIn ? "from" : "on"} ${row.title} each time`}${begins}`;
      } else {
        const each = size * (comesIn !== lower ? 1 : -1);
        less = change(each, often ? start : from && from > today ? from : today, often); monthly = often ? each * yearly(often) / 12 : 0;
        what = `with ${money(size)} ${lower ? "less" : "more"} ${comesIn ? "coming in" : MOVE.test(said) ? "moved out" : "spent"}${often ? ` ${oftenWords(often)}${begins}` : ""}${often ? "" : ` ${from && from > today ? `on ${weekday(from)}` : "today"}`}`;
      }
    }
    if (!less) {
      const lost = thing.missing.filter(word => !STOP.test(word)).map(word => `"${word}"`);
      say(counted.length ? `What would change about ${words}? Say "cancel", or what it would cost instead, like "what if ${counted[0].title.toLowerCase()} went up $20".` : words ? `${words} isn't a recurring entry, so there's nothing ahead to change. Give me an amount, like "what if I spent $50 less a month".` : `${lost.length ? `I didn't find ${list(lost, "or")} in your recurring entries. ` : ""}Tell me the change, and I'll work out what it does: something to cancel, or an amount and how often.`);
      say(`In Bank is ${money(now)} today.`); lowestLine(); paydayLine();
      return { ...answer(`What a change would do${words ? ` to ${words}` : ""}`), ask: { says: "What would change?" } };
    }
    const until = further(start), after = read.lowest(today, until, less), was = +until === +end ? low : read.lowest(today, until), year = read.addMonths(today, 12);
    Object.assign(figures, { after: after.amount, monthly: cents(monthly), year: cents(read.inBankOn(year) + less(year)) });
    say(`${what.replace(/^./, letter => letter.toUpperCase())}, ${monthly ? `you'd have about ${money(Math.abs(monthly))} ${monthly > 0 ? "more" : "less"} a month (${money(Math.abs(monthly) * 12)} a year), and ` : ""}the lowest In Bank gets through ${day(until)} ${after.amount === was.amount ? `stays ${money(was.amount)}` : `would be ${money(after.amount)}`}, on ${weekday(after.date)}${after.amount === was.amount ? "" : `, instead of ${money(was.amount)}`}.`);
    say(`A year from now In Bank would be ${money(figures.year)} instead of ${money(read.inBankOn(year))}, with everything else as planned.`);
    say("Nothing was changed: this is only the math.");
    if (after.amount < 0 && was.amount >= 0) say("That would take In Bank below $0.");
    say(`In Bank is ${money(now)} today.`); paydayLine();
    cards.push(graph());
    return answer(`What would happen ${what}`);
  }

  // The first day In Bank has an amount, as planned
  function reaches() {
    let found = null;
    for (let date = today; date <= limit; date = addDays(date, 1)) if (read.inBankOn(date) >= size) { found = date; break; }
    figures.reached = found;
    say(+found === +today && found ? `In Bank is already there: ${money(now)} today.` : found ? `Going by your budget, In Bank first gets to ${money(size)} on ${weekday(found)}, ${away(found)} (${money(read.inBankOn(found))} that day).` : `Going by your budget, In Bank doesn't get to ${money(size)} in the next 2 years.`);
    if (found && found > today) { const after = read.lowest(found, read.addMonths(found, 2)); if (after.amount < size) say(`It doesn't stay there: it's down to ${money(after.amount)} on ${weekday(after.date)}.`); }
    if (+found !== +today) say(`In Bank is ${money(now)} today, ${money(Math.max(0, size - now))} short.`);
    lowestLine(); paydayLine(); everyday();
    cards.push(graph(found && found > end ? found : end));
  }
  // With nothing more coming in: what's planned to go out, and everyday spending at its usual pace
  function lasts() {
    const pace = read.pace()?.usualWeek ?? 0, outs = comes(addDays(today, 1), limit).filter(one => one.amount < 0);
    const until = (each) => { let left = now, at = 0; for (let date = addDays(today, 1); date <= limit; date = addDays(date, 1)) { while (at < outs.length && +outs[at].date === +date) left += outs[at++].amount; left -= each; if (left < 0) return date; } return null; };
    const bills = until(0), all = until(pace / 7);
    Object.assign(figures, { bills, all });
    say(now <= 0 ? `In Bank is ${money(now)}, so there's nothing to go on.` : `With nothing more coming in, ${money(now)} would last ${all ? `until about ${weekday(all)}, ${away(all).replace("in ", "")}` : "more than 2 years"}${pace ? ", with your bills and usual spending" : ", with your bills"}.`);
    if (pace && now > 0) say(`Paying only what's planned, it would last ${bills ? `until about ${weekday(bills)}` : "more than 2 years"} (everyday spending is usually about ${money(pace)} a week).`);
    const savings = read.accounts().filter(one => one.balance > 0); if (savings.length) say(`Your Equity accounts have ${list(savings.slice(0, 3).map(one => `${money(one.balance)} in ${one.name}`))} besides.`);
    say(`With your pay as planned: the lowest it gets through ${day(end)} is ${money(low.amount)}, on ${weekday(low.date)}.`); paydayLine();
    cards.push(graph());
  }

  // "Why does my goal say I'm behind": where that goal stands, or the one that needs the most
  function whyGoal() {
    const every = read.goals().filter(one => one.balance !== null), names = details.names.filter(one => one.kind === "goal").map(one => one.name), order = ["danger", "short", "", "onTrack", "reached"];
    const one = every.find(item => names.includes(item.name)) || [...every].sort((a, b) => order.indexOf(a.tone) - order.indexOf(b.tone))[0];
    if (!one) return "";
    say(one.balance < one.goal.amount ? `${one.name} has ${money(one.balance)} of ${money(one.goal.amount)}, with ${money(one.goal.amount - one.balance)} to go.` : `${one.name} is reached: ${money(one.balance)} of ${money(one.goal.amount)}.`);
    if (one.balance < one.goal.amount) say(one.note.replace(/ until then \((about [^)]+)\)\./, " until then ($1) covers it."));
    say("That goes by what's in your budget: what's planned to go toward it, and what it holds today.");
    lowestLine(); paydayLine();
    cards.push({ type: "bob.goal", ref: one.ref });
    offers.splice(0, 1, { says: "Ways To Get There", way: "Bob/Goal strategies", asks: "how can i save faster" });
    return one.name;
  }

  function why() {
    const about = read.about(details), since = from && from < today ? from : addDays(today, -30), start = since < read.oldest() ? read.oldest() : since, then = read.inBankOn(addDays(start, -1)) ?? read.inBankOn(start);
    const until = to && from < today && to < today && to > start ? to : today, late = read.inBankOn(until);
    const every = read.entries(start, until), some = every.filter(about.test), all = read.totals(some), went = flow(every), hidden = some.filter(one => one.type === "hidden" && one.amount).length;
    const back = read.before({ from: start, to: until }), earlier = back.from >= read.oldest() ? read.totals(read.entries(back.from, back.to).filter(about.test)) : null, where = read.when(start, until);
    Object.assign(figures, { since: start, then, got: went.got, spent: went.spent, moved: went.moved });
    // (Asked about the spending, or about one thing: that first)
    if (words && !all.costs.length && all.gains.length) say(`${where.replace(/^./, letter => letter.toUpperCase())}, ${money(all.got)} came in from ${words} (${plural(all.gains.length, "entry", "entries")})${earlier ? `, ${Math.abs(all.got - earlier.got) < 0.01 ? "the same as" : `${money(Math.abs(all.got - earlier.got))} ${all.got > earlier.got ? "more" : "less"} than`} ${read.when(back.from, back.to)}` : ""}.`);
    else if (words || /\bspen[dt]|\bspending\b/.test(said)) {
      const off = earlier ? cents(all.spent - earlier.spent) : 0;
      say(`You spent ${money(all.spent)}${words ? ` on ${words}` : ""} ${where} (${plural(all.costs.length, "entry", "entries")})${earlier ? `, ${Math.abs(off) < 0.01 ? "the same as" : `${money(Math.abs(off))} ${off > 0 ? "more" : "less"} than`} ${read.when(back.from, back.to)}` : ""}.`);
    }
    // (One thing: whether it was more often, or more each time)
    if (words && all.costs.length) {
      const each = (one) => `${one.costs.length} at about ${money(one.spent / one.costs.length)} each`;
      if (earlier?.costs.length) say(`That's ${each(all)}, against ${each(earlier)}.`);
      say(`The biggest: ${list([...all.costs].sort((a, b) => a.amount - b.amount).slice(0, 3).map(one => `${one.title} (${money(-one.amount)}) on ${day(one.date)}`))}.`);
    }
    say(`In Bank ${+until === +today ? "is" : "was"} ${money(late)}${+until === +today ? "" : ` at the end of ${day(until)}`}, ${Math.abs(late - then) < 0.01 ? "the same as" : `${money(Math.abs(late - then))} ${late > then ? "more" : "less"} than`} the ${money(then)} it started ${day(start)} with.`);
    say(`${+until === +today ? "Since then" : "In those days"} ${went.words}.`);
    if (read.byTitle(all.costs).length > 1) say(`The most went to ${list(read.byTitle(all.costs).slice(0, 4).map(item => `${item.name} (${money(item.amount)})`))}.`);
    // What's different from the same days before
    if (earlier) {
      const was = new Map(read.byTitle(earlier.costs).map(item => [item.key, item.amount])), ups = read.byTitle(all.costs).map(item => ({ ...item, by: cents(item.amount - (was.get(item.key) || 0)) })).filter(item => item.by >= 5).sort((a, b) => b.by - a.by);
      if (ups.length) say(`More than ${read.when(back.from, back.to)}: ${list(ups.slice(0, 3).map(item => `${item.name} (${money(item.by)} more)`))}.`);
    }
    if (hidden) say(`${plural(hidden, "Hidden entry isn't", "Hidden entries aren't")} in that, since they don't change In Bank.`);
    lowestLine(); paydayLine();
    cards.push({ type: "graph.inBank" }, { type: "rows", title: "Where It Went", rows: read.byTitle(all.costs).slice(0, 10).map(item => ({ name: item.name, amount: item.amount })) });
    return where;
  }

  // Fun money: three tenths of what comes in, a common rule, or what's left after everything else when that's less
  function fun() {
    const months = read.fullMonths(6).map(span => read.entries(span.from, span.to)).filter(some => read.totals(some).got);
    const wants = read.waves().find(one => /want|fun/i.test(one.name));
    if (months.length) {
      const each = (some, test) => cents(some.reduce((all, item) => all + test(item), 0) / some.length), got = each(months, some => read.totals(some).got), own = wants ? each(months, some => read.totals(some.filter(one => one.wave === wants.id)).spent) : 0;
      const rest = each(months, some => read.totals(some.filter(one => !wants || one.wave !== wants.id)).spent + Math.max(0, -read.sum(some.filter(one => one.type === "transfer" && !one.from)))), rule = cents(got * 0.3), left = cents(got - rest), suggest = Math.max(0, Math.min(rule, left));
      Object.assign(figures, { got, rest, rule, suggest: cents(suggest) });
      // (Each payday's part first when that's how it was asked)
      const paid = details.every?.unit === "paycheck" ? read.paydays(addDays(today, 1), read.addMonths(today, 12)).length : 0; if (paid) figures.each = cents(suggest * 12 / paid);
      say(suggest > 0 ? `About ${paid ? `${money(suggest * 12 / paid)} from each paycheck, or ${money(suggest)} a month,` : `${money(suggest)} a month, or ${money(suggest * 12 / 52)} a week,`} would be sensible${left < rule ? ": it's what your usual months leave after everything else" : ": three tenths of what usually comes in, a common rule for wants"}.` : `There isn't room for a set amount yet: usual months take ${money(rest)} of the ${money(got)} that comes in.`);
      say(`In a usual month ${money(got)} comes in, and ${money(rest)} goes to ${wants ? `everything besides ${wants.name}` : "all of it"} and saving, which leaves ${money(left)}.`);
      if (wants && own) say(`You've been spending about ${money(own)} a month on ${wants.name}.`);
    } else say("There isn't a whole month of History yet to suggest an amount from. A common rule is three tenths of your take-home pay for wants.");
    const limit2 = wants && read.waveLimits().find(one => one.id === wants.id); if (limit2) say(`${wants.name} has a goal: ${read.limitWords(limit2)}.`);
    free(); lowestLine(); paydayLine();
    if (wants) cards.push({ type: "bob.wavelength", ref: wants.id });
    cards.push({ type: "home.lowest" });
  }
}
