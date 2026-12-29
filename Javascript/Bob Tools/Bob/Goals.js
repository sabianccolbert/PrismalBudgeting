// Goals: where each one stands, what it takes to get there, what a different amount would do, and general ways to go faster.
// Bob's own goals card works the plan out (Bob Page.js goalPlan), so he never says two different things about one goal.
// (See Bob/Budget.js for what a tool is given and gives back.)

const DONE = { reached: "reached", onTrack: "on track", short: "needing more set aside", danger: "in danger" };
// (A bill to be ready for, whether or not its amount and day are said)
const BILL = /\b(plan(ning)? (ahead )?(for|on)|prepare for|get ready for|be ready for|save (up )?for|saving (up )?for|budget for|set aside for)\b/, BIG = /\b(bills?|expenses?|costs?|payments?|purchases?|repairs?|deductible|premium)\b/;
const STRATEGY = /\b(ways?|how can|how do|how could|help me|tips?|strateg|faster|sooner|quicker|save more|cut back|spend less|stop (over)?spending)\b/;

// The kinds of ways to get there: what each one's button says, and the words that ask for it
const STRATEGIES = [
  { id: "costs", name: "Trim Everyday Costs", words: ["groceries", "food", "eating", "restaurant", "shopping", "everyday", "habit", "spending", "overspend", "cut back", "spend less"] },
  { id: "bills", name: "Check Recurring Bills", words: ["bill", "subscription", "recurring", "insurance", "phone", "internet", "streaming", "negotiate", "monthly costs"] },
  { id: "payday", name: "Save On Payday", words: ["payday", "paycheck", "automatic", "automatically", "autopilot", "pay myself", "each check"] },
  { id: "extra", name: "Use Extra Money", words: ["extra", "bonus", "refund", "raise", "windfall", "gift", "sell", "side"] },
  { id: "small", name: "Small Habits", words: ["challenge", "round", "game", "fun way", "easy", "small", "little", "coin", "no spend"] }
];

export function run(details, { way, asked, read, named }) {
  const said = asked.toLowerCase(), { today, money, day, weekday, list, plural, away, cents, addDays } = read;
  const lines = [], cards = [], offers = [], figures = {};
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  const every = read.goals(), plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "").trim();
  // (Everyday costs in general, with no goal in it: only the ways to spend less)
  const costs = way.endsWith("Everyday costs"), ways = costs || way.endsWith("strategies") || STRATEGY.test(said);
  // The goals a question names: by name (or a word only one of them has), or by what they're for
  const names = details.names.filter(one => one.kind === "goal").map(one => plain(one.name));
  const words = details.words.flatMap(said2 => plain(said2).split(" ")).filter(word => word.length > 2 && !/^(goal|goals|saving|savings|save|fund|money|progress|reach|track)$/.test(word));
  const byName = every.filter(one => names.includes(plain(one.name))), byWord = every.filter(one => words.some(word => plain(`${one.name} ${one.target}`).split(" ").includes(word)));
  const some = byName.length ? byName : byWord.length ? byWord : every;
  const whose2 = some.length < every.length ? list(some.map(one => one.name)) : "";
  // (A goal asked for by a name none of them has)
  const lost = byName.length || byWord.length || !/\b(goal|goals|fund|saving for|save for|saved for)\b/.test(said) ? [] : read.about(details).missing;
  let understood = `${whose2 || "Your goals"}, as things stand`;
  figures.goals = some.map(one => ({ name: one.name, tone: one.tone, balance: one.balance, left: one.balance === null ? null : Math.max(0, cents(one.goal.amount - one.balance)) }));

  // An amount said with how often: what it would do ("what if I put $50 more a month in")
  const amount = details.money[0] || details.numbers.find(one => one.value > 4), size = amount ? cents(Math.abs(amount.value)) : null, often = details.every;
  // (An amount by a day, with no how often: a bill to be ready for, "plan for a $700 bill in 5 weeks")
  const days = details.dates.filter(one => !one.out && one.to).map(one => read.dayOf(one.to)).filter(date => date > today && date <= read.addMonths(today, 24)), due = size && !often && ways && !costs && days.length ? days[days.length - 1] : null;
  const planning = !byName.length && !costs && BILL.test(said) && BIG.test(said);
  if (due && !byName.length) { ready(); return { understood, text: lines.slice(0, 6), cards, offers, figures }; }
  if (planning && ways) { bigBill(); return { understood, text: lines.slice(0, 6), cards, offers, figures }; }
  if (!every.length) {
    say("You don't have any goals yet. New Goal, on Bob's Goals card, sets one: an amount for an Equity account, In Bank, or the Total, with a day to reach it by if you like.");
    if (ways) strategies();
    spare();
    return { understood: ways ? understood : "Your goals", text: lines.slice(0, 6), cards, offers, figures };
  }
  if (lost.length && !ways) say(`You don't have a goal called ${list(lost.map(one => `"${one}"`), "or")}. Yours: ${list(every.slice(0, 6).map(one => one.name))}.`);
  // (Asked how to get there: that first, and then where it stands)
  if (ways) strategies();
  // (What they're paid isn't an amount to add)
  const theirPay = /\b(paychecks?|salary|income|pay|wages?) (is|are|was|comes)\b|\b(i|we|i'm|im)( only)? (make|earn|get|bring|take|paid)\b[^.?!]*\d/.test(said);
  if (size && often && !theirPay && some.length) for (const one of some.filter(item => item.balance !== null && item.tone !== "reached").slice(0, 2)) extra(one);

  if (ways && some.length > 1) {
    // (Which goal it helps the most, in a line: "how are my goals" has them all)
    stands([...some].sort((a, b) => order(a) - order(b))[0], true);
    cards.push({ type: "graph.goals" });
  } else if (some.length === 1) {
    const [one] = some;
    stands(one);
    say(one.note.replace(/ until then \((about [^)]+)\)\./, " until then ($1) covers it."));
    if (one.balance !== null && one.goal.date && one.tone !== "reached") { const date = read.dayOf(one.goal.date); if (date > today) say(`Its day is ${weekday(date)}, ${away(date)}.${one.tone === "onTrack" ? "" : ` ${reaches(one)}`}`); }
    cards.push({ type: "bob.goal", ref: one.ref });
  } else {
    const count = (tone) => some.filter(one => one.tone === tone).length, parts = Object.entries(DONE).filter(([tone]) => count(tone)).map(([tone, words2]) => `${count(tone)} ${words2}`);
    say(`${plural(some.length, "goal")}${parts.length ? `: ${list(parts)}` : ""}.`);
    for (const one of [...some].sort((a, b) => order(a) - order(b)).slice(0, 4)) stands(one, true);
    const near = some.filter(one => one.balance !== null && one.balance < one.goal.amount).sort((a, b) => (a.goal.amount - a.balance) - (b.goal.amount - b.balance))[0]; if (near) say(`The closest is ${near.name}: ${money(near.goal.amount - near.balance)} to go.`);
    cards.push({ type: "graph.goals" });
  }
  spare();
  if (!ways) {
    const short = some.find(one => one.balance !== null && one.tone !== "reached");
    offers.push(...[["Ways To Get There", "Bob/Goal strategies", "how can i save faster"], ...(short && !size ? [["$50 More A Month", "Bob/Goals", `what if i put $50 more a month in my ${short.name.toLowerCase()}`]] : []), ["What's Free To Spend", "Bob/Safe to spend", "how much can i spend"]].map(([says, to, asks]) => ({ says, way: to, asks })));
  }
  return { understood, text: lines.slice(0, 6), cards, offers, figures };

  function reaches(one) {
    const there = read.goalReached(one.goal);
    figures.reached = there;
    return there ? `As things stand, it gets there around ${weekday(there)}, ${away(there)}.` : "As things stand, it doesn't get there in the next 10 years.";
  }
  function order(one) { return ["danger", "short", "", "onTrack", "reached"].indexOf(one.tone); }
  function stands(one, short = false) {
    if (one.balance === null) return say(`${one.name}: ${one.note}`);
    const part = one.goal.amount > 0 ? read.share(Math.max(0, one.balance), one.goal.amount) : null, left = cents(one.goal.amount - one.balance), whose = one.name === one.target ? "" : ` (${one.target})`;
    say(left <= 0 ? `${one.name} is reached: ${money(one.balance)} of ${money(one.goal.amount)}${whose}.` : `${one.name} has ${money(one.balance)} of ${money(one.goal.amount)}${part === null || one.balance < 0 ? "" : ` (${part}%)`}${whose}, with ${money(left)} to go${one.status ? `. ${one.status}` : ""}.${short && one.tone !== "reached" ? ` ${one.note.split(". ")[0].replace(/\.$/, "")}.` : ""}`);
  }

  // What so much more, so often, would do: the first day it gets there, as the budget stands and with it
  function extra(one) {
    const step = (at) => (often.unit === "day" ? addDays(today, at * (often.every || 1)) : often.unit === "week" ? addDays(today, 7 * at * (often.every || 1)) : read.addMonths(today, at * (often.unit === "year" ? 12 : often.every || 1)));
    const limit = read.addMonths(today, 120), dates = often.unit === "paycheck" ? read.paydays(addDays(today, 1), limit) : [];
    if (often.unit !== "paycheck") for (let at = 1; step(at) <= limit; at++) dates.push(step(at));
    const each = size * (often.times || 1), before = read.goalReached(one.goal);
    let there = null;
    for (const [at, date] of dates.entries()) if (read.goalOn(one.goal, date) + each * (at + 1) >= one.goal.amount) { there = date; break; }
    figures.there = there;
    say(there ? `With ${money(each)} more ${often.unit === "paycheck" ? "each payday" : `every ${(often.every || 1) > 1 ? `${often.every} ${often.unit}s` : often.unit}`}, ${one.name} gets there around ${weekday(there)}, ${away(there)}${before && before > there ? `, instead of ${weekday(before)}` : before ? "" : ". As it stands, it doesn't in the next 10 years"}.` : `${money(each)} more that often wouldn't get ${one.name} there in 10 years.`);
    say("(That leaves out any interest it earns or owes on the extra.)");
  }

  // An amount to have by a day: what that takes each week and each payday, and whether it can be paid then
  function ready() {
    const weeks = read.daysBetween(today, due) / 7, pays = read.paydays(addDays(today, 1), due), end = read.lookAhead(), until = due > addDays(end, -28) ? read.earlier(read.addMonths(due, 2), read.addMonths(today, 24)) : end;
    const was = read.lowest(due, until), after = read.lowest(due, until, () => -size);
    Object.assign(figures, { size, due, week: cents(size / weeks), paydays: pays.length, after: after.amount });
    say(`${money(size)} by ${weekday(due)}, ${away(due)}, is ${weeks > 1 ? `about ${money(size / weeks)} a week` : `about ${money(size / (weeks * 7))} a day`}${pays.length > 1 ? `, or ${money(size / pays.length)} from each of your ${pays.length} paydays by then` : pays.length ? ", or all of it from your one payday by then" : ""}.`);
    say(after.amount >= 0 ? `It fits your budget as it stands: with ${money(size)} paid that day, the lowest In Bank gets after it is ${money(after.amount)}, on ${weekday(after.date)}.` : was.amount < 0 ? `In Bank already gets to ${money(was.amount)} on ${weekday(was.date)}, and paying ${money(size)} that day would make it ${money(after.amount)}.` : `It doesn't fit yet: with ${money(size)} paid that day, In Bank gets to ${money(after.amount)} on ${weekday(after.date)}, so it takes ${money(-after.amount)} more by then.`);
    say("Add it to that day on Home (New Entry), and In Bank and Lowest count it from now on.");
    spare(true);
    if (pays.length > 1) say("A recurring transfer on your paydays, ending by then, sets it aside by itself.");
    cards.push({ type: "graph.inBank", from: addDays(today, -14), to: until });
    offers.push({ says: "Check If It Fits", way: "Bob/Can I afford it", asks: `can i afford ${money(size)} on ${due.getMonth() + 1}/${due.getDate()}/${due.getFullYear()}` }, more("payday"), more("costs"));
    understood = `Being ready for ${money(size)} by ${weekday(due)}`;
  }
  // "Plan for a big bill", with no amount or day said: the big ones already planned, and how it's done
  function bigBill() {
    const big = read.bigBills(), pays = big.length ? read.paydays(addDays(today, 1), big[0].date).length : 0;
    if (big.length) say(`The next big bill in your budget is ${big[0].title}, ${money(-big[0].amount)} on ${weekday(big[0].date)}, ${away(big[0].date)}${pays > 1 ? `: ${money(-big[0].amount / pays)} from each of your ${pays} paydays by then` : ""}.`);
    say("For one that isn't in it yet: divide what it costs by the paydays before it, and move that much each payday.");
    say("Add it to its day on Home (New Entry), even as a guess, and In Bank and Lowest count it from now on.");
    spare(true);
    say('Tell me the amount and the day and I\'ll work it out, like "plan for a $600 bill in 6 weeks".');
    figures.bills = big.length;
    if (big.length) cards.push({ type: "graph.bills" });
    offers.push(more("payday"), more("costs"), { says: "What's Free To Spend", way: "Bob/Safe to spend", asks: "how much can i spend" });
    understood = "Being ready for a big bill";
  }
  function more(id) { return { says: STRATEGIES.find(item => item.id === id).name, way: "Bob/Goal strategies", section: id, asks: "how can i save faster" }; }

  // What there is to put toward them: what's free now, and what usual months leave
  function spare(bill = false) {
    const low = read.lowest(today, read.lookAhead()), months = read.fullMonths(6).map(span => read.totals(read.entries(span.from, span.to))).filter(one => one.got);
    figures.free = Math.max(0, low.amount);
    say(low.amount > 0 ? `About ${money(low.amount)} could ${bill ? "be set aside" : `go toward ${some.length === 1 ? "it" : "them"}`} now without In Bank going below $0 through ${day(read.lookAhead())}.` : `Nothing can be spared from In Bank right now: it gets to ${money(low.amount)} on ${weekday(low.date)}.`);
    if (months.length) { const left = read.sum(months, one => one.kept) / months.length; figures.left = cents(left); say(left >= 0 ? `Your last ${plural(months.length, "whole month")} left about ${money(left)} each after what you spent.` : `Your last ${plural(months.length, "whole month")} spent about ${money(-left)} more than came in, each.`); }
  }

  // Ways to get there faster, one kind at a time: the ones a question names, or the one that would free the most here
  function strategies() {
    const months = read.fullMonths(3), about = read.about(details), one = about.things.filter(thing => thing.kind === "title" || thing.kind === "row" || thing.kind === "wave");
    const spent = months.flatMap(span => read.totals(read.entries(span.from, span.to)).costs).filter(item => !item.recurring && !item.sheet), titles = read.byTitle(one.length ? spent.filter(about.test) : spent);
    const rows = read.recurring().filter(row => row.monthly < 0 && row.type !== "transfer"), small = [...rows].sort((a, b) => b.monthly - a.monthly).slice(0, 3), a = (item) => item.amount / months.length;
    const pays = read.paydays(addDays(today, 1), read.addMonths(today, 12)), kept = months.length ? months.map(span => read.totals(read.entries(span.from, span.to)).kept).reduce((all, amount) => all + amount, 0) / months.length : 0;
    const recent = read.totals(read.entries(addDays(today, -29), today)).costs, cents2 = read.sum(recent, item => Math.ceil(-item.amount - 0.001) + item.amount);
    // (gives: what it could free in a month, roughly, to pick the best one by)
    const makes = {
      costs: () => (titles.length ? { gives: titles.slice(0, 2).reduce((all, item) => all + a(item), 0) / 10, lines: [
        `Your biggest everyday ${titles.length > 1 ? "costs are" : "cost is"} ${list(titles.slice(0, 2).map(item => `${item.name} (about ${money(a(item))} a month, ${plural(Math.round(item.count / months.length) || 1, "time")})`))}.`,
        `A tenth off ${titles.length > 1 ? "both" : "it"} is ${money(titles.slice(0, 2).reduce((all, item) => all + a(item), 0) / 10)} a month, and one fewer ${titles[0].name} a month is about ${money(titles[0].amount / titles[0].count)}.`,
        "Pick one to trim, not all of them: a list before the store, or one more meal at home a week, is easier to keep up than a cut everywhere."] } : { gives: 0, lines: [
        `${one.length ? `There's no whole month with ${about.label} in it` : "There isn't a whole month of History"} yet to work this out from.`,
        "Pick one everyday cost to trim, not all of them: a list before the store, or one more meal at home a week, is easier to keep up than a cut everywhere."] }),
      bills: () => (rows.length ? { gives: -small.slice(0, 2).reduce((all, row) => all + row.monthly, 0) / 2, lines: [
        `Your recurring bills come to about ${money(-read.sum(rows, row => row.monthly))} a month. The smallest are the easiest to do without: ${list(small.map(row => `${row.title} (${money(-row.monthly * 12)} a year)`))}.`,
        "For the big ones, ask what a lower plan costs, and get a second price for insurance and phone service once a year.",
        "Yearly prices often cost less than twelve monthly ones, when it's something you'll keep."] } : { gives: 0, lines: ["You have no recurring bills yet. New Entry on the Recurring Entries page adds them, and then this can say what each one comes to in a year."] }),
      payday: () => (pays.length && read.payday().next ? { gives: Math.max(0, kept) / 2, lines: [
        kept > 0 ? `Your last ${plural(months.length, "whole month")} left about ${money(kept)} each. Moving ${money(kept * 12 / pays.length / 2)} on each payday would put away half of that, before it can be spent.` : "Move a set amount the day your pay lands, even a small one, so it's away before it can be spent.",
        `Your next payday is ${weekday(read.payday().next)}. A recurring transfer on your paydays (${pays.length} in the next year) does it by itself, and your budget counts it.`,
        "When your pay goes up, raise the transfer by half of the raise."] } : { gives: 0, lines: ["Move a set amount the day your pay lands, even a small one, so it's away before it can be spent. With your paycheck in as a recurring entry, this can say how much and when."] }),
      extra: () => {
        const byMonth = new Map(); for (const date of pays) { const name = read.monthName(date); byMonth.set(name, (byMonth.get(name) || 0) + 1); }
        const usual = Math.min(...[...byMonth.values()].slice(1, -1)), more = [...byMonth].slice(1, -1).filter(([, count]) => count > usual).map(([name]) => name), pay = read.recurring().filter(row => row.monthly > 0 && row.type !== "transfer").sort((x, y) => y.monthly - x.monthly)[0];
        return { gives: more.length && pay ? pay.amount * more.length / 12 / 2 : 0, lines: [
          more.length ? `${list(more.slice(0, 3))} ${more.length > 1 ? "have" : "has"} an extra payday. Your bills don't change those months, so ${pay ? `one ${pay.title} (${money(pay.amount)})` : "one paycheck"} could go to your goal.` : "Decide what a refund, a bonus, or a gift is for before it comes: half to the goal and half for fun is easy to keep to.",
          "Put a payment toward the goal once it ends: when a loan or a plan is paid off, keep moving the same amount.", "Selling what you don't use counts too, and it doesn't change your months."] };
      },
      small: () => ({ gives: cents2, lines: [
        ...(recent.length ? [`Rounding each cost up to the next dollar would have put away ${money(cents2)} in the last 30 days (${plural(recent.length, "entry", "entries")}).`] : []),
        "Saving $1 the first week, $2 the second, and so on for a year comes to $1378.00.",
        recent.length ? `A day with nothing spent is worth about ${money(-read.sum(recent.filter(item => !item.recurring)) / 30)} to you: try one a week.` : "Try one day a week with nothing spent."] })
    };
    const chosen = named(STRATEGIES), made = STRATEGIES.map(item => ({ ...item, ...makes[item.id]() }));
    const use = (costs && !chosen.length ? made.filter(item => item.id === "costs") : chosen.length ? made.filter(item => chosen.some(other => other.id === item.id)) : one.length ? made.filter(item => item.id === "costs") : [...made].sort((x, y) => y.gives - x.gives)).slice(0, chosen.length ? 2 : 1);
    for (const item of use) for (const line of item.lines.slice(0, use.length > 1 ? 2 : 3)) say(line);
    figures.strategies = use.map(item => item.id);
    understood = `Ways to ${whose2 ? `get to ${whose2} faster` : "save"}: ${list(use.map(item => item.name))}`;
    offers.push(...made.filter(item => !use.includes(item)).sort((x, y) => y.gives - x.gives).slice(0, 4).map(item => ({ says: item.name, way: "Bob/Goal strategies", section: item.id, asks: `how can i save faster${some.length === 1 && every.length > 1 ? ` for my ${some[0].name.toLowerCase()}` : ""}` })));
  }
}
