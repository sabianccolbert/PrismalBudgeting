// The Equity page's accounts (savings, a loan, a card) and everything together: what one holds or owes, now or on a day,
// what changed this month, its interest, when a debt is paid off as things are planned (or with more put in), and net worth
// with what it's made of. (See Bob/Budget.js for what a tool is given and gives back.)

const OWED = /\b(owe|owed|owing|loans?|debts?|credit|cards?|mortgage|visa|mastercard|amex|discover|financing|paid off|pay off|payoff|left on)\b/, SAVED = /\b(savings?|saved|nest egg|retirement|401k|ira|brokerage|invest\w*|cd|hsa|fund|stocks?)\b/;
// (One kind among several, so it's asked about by name: "my roth ira" isn't any savings there are)
const ONE_KIND = /\b(roth|ira|401k|403b|hsa|cds?|brokerage|mortgage|student|car|auto|truck|home|house|personal|visa|mastercard|amex|discover|emergency|checking)\b/;
const EVERYDAY = /\b(balances?|accounts?|totals?|money|everything|all|each|any|one|most|pay|paid|change[ds]?|months?|much|left|still|owed?|owing|close|near|high|higher|limits?)\b/gi; // (Words an account isn't asked about by)
const PAYOFF = /\b(paid off|pay (it|them|this)? ?off|payoff|be done|hit zero|be zero|reach zero|owe nothing|debt free|last payment|finally gone)\b/, LIMIT = /\b(limit|available|use|used|utili[sz]ation|maxed)\b/, INTEREST = /\b(interest|apr|apy|rate|earn(ed|ing)?|growth|grow(n|ing)?)\b/, LOW = /\b(low|lowest|drop|dropped|dip|dipped)\b/;

export function run(details, { way, asked, read, named }) {
  const said = asked.toLowerCase(), { today, money, day, weekday, list, few, plural, away, share, cents, sum, addDays, addMonths } = read, accounts = read.equity(), bank = read.inBankOn(today), month = read.thisMonth();
  const lines = [], cards = [], offers = [], figures = {};
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  const offer = (says, to, asks) => { if (asks !== said && !offers.some(one => one.says === says)) offers.push({ says, way: to, asks }); };
  const owned = (some) => some.filter(one => one.today > 0), owing = (some) => some.filter(one => one.today < 0);
  // The accounts a question names, by name, or by kind ("the loan", when only one is owed)
  const names = [...details.names.filter(one => one.kind === "account").map(one => one.name), ...details.words], without = details.out.flatMap(word => read.named(accounts, word, one => one.name, 0.5));
  const find = (word) => read.named(accounts, word.replace(/\b(balance|account|total|money|left|owe|loan|card|credit)s?\b/g, " "), one => one.name);
  let mine = [...new Set(names.flatMap(word => { const exact = accounts.find(one => one.name.toLowerCase() === word.toLowerCase()); return exact ? [exact] : find(word); }))].filter(one => !without.includes(one));
  // (What it named that isn't there)
  const lost = names.filter(word => !find(word).length && (ONE_KIND.test(word) || (!OWED.test(word) && !SAVED.test(word)))).map(word => word.replace(EVERYDAY, " ").replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 2);
  const kind = OWED.test(said) ? "owed" : SAVED.test(said) ? "saved" : "", byName = mine.length > 0;
  if (!mine.length && kind && !lost.length) { const some = kind === "owed" ? owing(accounts) : owned(accounts); if (some.length === 1) mine = some; }
  const total = (some, at = null) => cents((at ? read.inBankOn(at) ?? 0 : bank) + sum(some, one => (at ? one.on(at) : one.today)));
  if (way.endsWith("Net worth")) worth(); else if (mine.length === 1) account(mine[0]); else several();

  // One account
  function account(one) {
    const owes = one.today < 0, first = details.dates.find(item => !item.out && (item.from || item.to)), then = first ? read.dayOf(first.to || first.from) : null, limit = read.addMonths(today, 24);
    Object.assign(figures, { today: one.today });
    // (More put in, once or again and again: "if I add the $200", "if I pay $75 every paycheck")
    const more = details.money.filter(item => item.value && !item.bound).map(item => item.value)[0] || 0, often = details.every, adds = more && /\b(add|put|more|extra|pay|paying|if)\b/.test(said);
    if (then && +then !== +today && !(first.from && !first.to)) {
      const at = then > limit ? limit : then, held = one.on(at);
      say(`${one.name} ${at < today ? (held < 0 ? "owed" : "had") : held < 0 ? "should owe" : "should have"} ${money(Math.abs(held))} on ${weekday(at)}.`); figures.then = held;
      if (LOW.test(said) && first.from) {
        let low = null; for (let date = read.later(read.dayOf(first.from), read.oldest()); date <= at; date = addDays(date, 1)) { const amount = one.on(date); if (!low || amount < low.amount) low = { amount, date }; }
        if (low) { say(`The lowest in those days was ${money(low.amount)}, on ${weekday(low.date)}.`); figures.lowest = low.amount; }
      }
      say(`Today it ${owes ? "owes" : "has"} ${money(Math.abs(one.today))}.`);
    } else say(owes ? `You owe ${money(-one.today)} on ${one.name} today${one.max ? `, ${share(-one.today, one.max)}% of its ${money(one.max)} limit, with ${money(one.max + one.today)} left to use` : ""}.` : `${one.name} has ${money(one.today)} today.`);
    if (adds && !often) { const with2 = cents(one.today + more); say(`With ${money(more)} more in it, it would ${with2 < 0 ? "owe" : "have"} ${money(Math.abs(with2))}.`); figures.with = with2; }
    // (Its interest: first when that's what was asked, and then said even when none is kept)
    const interest = () => {
      if (!one.interest) { if (INTEREST.test(said)) say(`No interest is kept for ${one.name}. Its row on Equity can keep its rate, and then I can say what it ${owes ? "costs" : "earns"}.`); return; }
      say(`Its interest is ${one.interest}.`);
      const year = one.earned(addMonths(today, -12), today);
      if (INTEREST.test(said) && year) { say(`In the last 12 months that came to ${money(Math.abs(year))}${year < 0 ? " charged" : " earned"}.`); figures.interest = year; }
    };
    if (INTEREST.test(said)) interest();
    if (owes) {
      const extra = adds && often ? cents(more * read.aMonth(often)) : 0, reach = one.reach(extra ? { extra, frequency: "monthly", first: addMonths(today, 1) } : {});
      if (reach) {
        const { now, withExtra } = reach; figures.paidOff = now.reached;
        say(now.reached ? `As things are planned, it's paid off on ${weekday(now.reached)}, ${away(now.reached)}${now.interest < -0.005 ? `, with ${money(-now.interest)} of interest on the way` : ""}.` : `What's planned doesn't pay it off in the next 10 years. More going to it each month would.`);
        if (extra && withExtra) { figures.withExtra = withExtra.reached; say(withExtra.reached ? `With ${money(extra)} more a month, it's paid off on ${weekday(withExtra.reached)}${now.reached ? `, ${plural(Math.max(0, Math.round(read.daysBetween(withExtra.reached, now.reached) / 30.44)), "month")} sooner` : ""}.` : `${money(extra)} more a month doesn't pay it off in 10 years either.`); }
      }
    } else if (PAYOFF.test(said)) say("Nothing is owed on it.");
    const now = one.entries.filter(item => item.date >= month.from && item.date <= today), went = sum(now.filter(item => item.change > 0), item => item.change), out = -sum(now.filter(item => item.change < 0), item => item.change) || 0;
    if (went || out) say(`This month ${[went ? `${money(went)} went in` : "", out ? `${money(out)} came out` : ""].filter(Boolean).join(" and ")}.`); Object.assign(figures, { went, out });
    if (!INTEREST.test(said)) interest();
    if (!first) { const later = addMonths(today, 6), ahead = one.on(later); figures.ahead = ahead; if (!(owes && figures.paidOff && figures.paidOff <= later)) say(`By ${day(later)} it should ${ahead < 0 ? "owe" : "have"} ${money(Math.abs(ahead))}.`); }
    cards.push({ type: "equity.account", ref: one.ref });
    const recent = one.entries.filter(item => item.date <= today).slice(0, 8); if (recent.length) cards.push({ type: "rows", title: `${one.name}, Lately`, rows: recent.map(item => ({ name: item.title || one.name, amount: item.change, note: day(item.date) })) });
    const name = one.name.toLowerCase();
    offer("My Net Worth", "Equity/Net worth", "what's my net worth");
    if (owes) offer("If I Pay More", "Equity/Equity", `when is ${name} paid off if i pay $50 more a month`); else offer("A Goal For It", "Bob/Goals", "how are my goals doing");
    offer("All My Accounts", "Equity/Equity", "show me all my accounts");
  }

  // Every account, or a kind of them
  function several() {
    const some = mine.length ? mine : kind === "owed" ? owing(accounts) : kind === "saved" && !lost.length ? owned(accounts) : accounts, rest = some.filter(one => !without.includes(one));
    if (!byName && lost.length && accounts.length) say(`The Equity page has no account called ${list(lost.map(word => `"${word}"`), "or")}. It has ${list(accounts.slice(0, 5).map(one => one.name))}.`);
    const up = owned(rest), down = owing(rest);
    Object.assign(figures, { owned: sum(up, one => one.today), owed: -sum(down, one => one.today) || 0, count: rest.length });
    if (down.length && (byName || kind !== "saved")) say(`You owe ${money(figures.owed)} on ${down.length === 1 ? down[0].name : `${down.length} accounts`}${down.length > 1 ? `: ${list(down.slice(0, 4).map(one => `${one.name} (${money(-one.today)})`))}` : ""}.`);
    if (up.length && (byName || lost.length || kind !== "owed")) say(`${up.length === 1 ? up[0].name : `${up.length} accounts`} ${up.length === 1 ? "has" : "have"} ${money(figures.owned)}${up.length > 1 ? `: ${list(up.slice(0, 4).map(one => `${one.name} (${money(one.today)})`))}` : ""}.`);
    if (kind === "owed" && !down.length) say("Nothing is owed on any account on the Equity page.");
    if (!up.length && !down.length && !lines.length) say("The accounts on the Equity page are all at $0.00.");
    const paid = kind === "saved" ? [] : down.map(one => ({ one, at: one.reach()?.now.reached })).filter(item => item.at).sort((a, b) => a.at - b.at); if (paid.length) say(`First paid off, as things are planned: ${paid[0].one.name} on ${weekday(paid[0].at)}.`);
    say(`In Bank has ${money(bank)} besides.`);
    if (kind === "saved" && lost.length && !byName) say("Savings of any kind count once they're an account on the Equity page.");
    else if (kind === "owed" || (lost.length && !byName)) say("A loan or a card counts once it's an account on the Equity page, with what's owed below $0.");
    cards.push({ type: "equity.total" }, { type: "rows", title: "Your Accounts", rows: rest.slice(0, 20).map(one => ({ name: one.name, amount: one.today, note: one.max ? `limit ${money(one.max)}` : "" })) });
    offer("My Net Worth", "Equity/Net worth", "what's my net worth"); offer("How My Goals Are", "Bob/Goals", "how are my goals doing"); offer("In Bank Ahead", "Home/Lowest ahead", "how low will in bank get");
  }

  // Everything together
  function worth() {
    const all = accounts, up = owned(all), down = owing(all), first = details.dates.find(one => !one.out && one.to && read.dayOf(one.to) !== today), now = total(all), has = cents(Math.max(0, bank) + sum(up, one => one.today)), owes = cents(Math.max(0, -bank) - sum(down, one => one.today));
    Object.assign(figures, { worth: now, owned: has, owed: owes });
    say(`Your net worth is ${money(now)}: ${money(has)} you have, less ${money(owes)} you owe.`);
    const parts = [["In Bank", bank], ...[...all].sort((a, b) => Math.abs(b.today) - Math.abs(a.today)).map(one => [one.name, one.today])].filter(([, amount]) => amount);
    if (parts.length > 1) say(`That's ${few(parts, 5, ([name, amount]) => `${name} (${money(amount)})`)}.`);
    // (Left out: "not counting the car loan", and every debt with "without any debt")
    const debts = /\b(without|no|ignor\w+|don'?t count|excluding|leave out|leaving out|before)\b[^.?]*\b(debts?|loans|what i owe)\b/.test(said) && !without.length, off = debts ? down : without;
    if (off.length) { figures.without = cents(now - sum(off, one => one.today)); say(`Without ${debts ? "what you owe" : list(off.map(one => one.name))}, it's ${money(figures.without)}.`); }
    if (first && read.dayOf(first.to) > today) { const at = read.earlier(read.dayOf(first.to), addMonths(today, 24)), then = total(all, at); say(`On ${weekday(at)} it should be ${money(then)}.`); figures.then = then; } else {
      const back = read.later(first ? read.dayOf(first.to) : addMonths(today, -1), read.oldest()), then = total(all, back), later = addMonths(today, 6), ahead = total(all, later);
      if (back < today) { const change = cents(now - then); say(`On ${day(back)} it was ${money(then)}, so it's ${change ? `${change > 0 ? "up" : "down"} ${money(Math.abs(change))} since` : "the same now"}.`); figures.then = then; }
      say(`By ${day(later)} it should be ${money(ahead)}, as things are planned.`); figures.ahead = ahead;
    }
    say("Only what's in this budget counts: a house, a car, or an account that isn't on the Equity page isn't in it.");
    cards.push({ type: "equity.total" }, { type: "graph.equity" });
    offer("What I Owe", "Equity/Equity", "how much do i owe on everything"); offer("All My Accounts", "Equity/Equity", "show me all my accounts"); offer("How My Goals Are", "Bob/Goals", "how are my goals doing");
  }

  const about = way.endsWith("Net worth") ? "Your net worth" : mine.length === 1 ? `Equity account: ${mine[0].name}` : byName ? `Equity accounts: ${list(mine.slice(0, 4).map(one => one.name))}` : kind === "owed" ? "What you owe" : "Your accounts";
  return { understood: `${about}${without.length && !way.endsWith("Net worth") ? `, without ${list(without.map(one => one.name))}` : ""}`, text: lines.slice(0, 6), cards: cards.slice(0, 3), offers: offers.slice(0, 4), figures };
}
