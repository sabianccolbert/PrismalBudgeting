// Show a card: the card or graph somebody asks to see, with the figure it starts from. A thing by name gets its own card (a
// goal, a wavelength, a tracker row, an account, a gem, a list, a recurring entry), and a title with none gets its months as
// a list. (See Bob/Budget.js for what a tool is given and gives back.)

const GRAPH = /\b(graphs?|graphfor|charts?|plot|trends?|over time|since|visuals?|visually|pictures?|line|compare|versus|vs|each (day|week|month)|by (week|month)|changed)\b/;
// What each card is about, the nearest first: its words, its graph, its card, what to call it, and the question beside it
const KINDS = [
  { id: "spectrum", words: /\bspectrum\b/, graph: "graph.spectrum", name: "your spectrum graph", near: ["My Wavelengths", "Bob/Wavelengths", "how are my wavelengths doing"] },
  { id: "waves", words: /\bwavelengths?\b/, graph: "graph.wavelengths", name: "each wavelength, week by week", near: ["My Wavelengths", "Bob/Wavelengths", "how are my wavelengths doing"] },
  { id: "goals", words: /\bgoals?\b/, graph: "graph.goals", name: "your goals", many: true, near: ["How My Goals Are Doing", "Bob/Goals", "how are my goals doing"] },
  { id: "lowest", words: /\blowest\b/, graph: "graph.inBank", card: "home.lowest", name: "the lowest In Bank gets", near: ["The Lowest Ahead", "Home/Lowest ahead", "what's the lowest in bank gets"] },
  { id: "equity", words: /\b(equity|net worth|accounts?|savings?|saved|saving|debts?|owed?|owing|credit cards?|loans?)\b/, graph: "graph.equity", card: "equity.total", name: "what your accounts come to", near: ["My Net Worth", "Equity/Net worth", "what's my net worth"] },
  { id: "paydays", words: /\b(paydays?|paychecks?|pay)\b/, graph: "graph.paydays", name: "what you spend after each payday", near: ["My Next Paycheck", "Paycheck Calculator/Paychecks", "when is my next paycheck"] },
  { id: "calendar", words: /\b(calendar|schedule|plans|week ahead)\b/, card: "calendar.week", name: "your calendar's next 7 days", near: ["What's On My Calendar", "Home/What's on", "what's on my calendar this week"] },
  { id: "upcoming", words: /\b(upcoming|due|coming up)\b/, card: "home.upcoming", name: "what's coming up", near: ["What's Coming Up", "Home/Coming up", "what's coming up"] },
  { id: "bills", words: /\b(bills?|big bills)\b/, graph: "graph.bills", card: "home.upcoming", name: "your big bills, added up", many: true, near: ["What's Coming Up", "Home/Coming up", "what's coming up"] },
  { id: "recurring", words: /\b(recurring|subscriptions?|every month)\b/, graph: "graph.recurring", card: "recurring.month", name: "your recurring entries, month by month", many: true, near: ["My Recurring Entries", "Recurring Entries/Recurring", "what are my recurring entries"] },
  { id: "spent", words: /\b(spen[dt]\w*|costs?|expenses?|money going|purchases?|budget)\b/, graph: "graph.spent", name: "what you spent each week", near: ["What I Spent This Month", "Home/Spending", "how much did i spend this month"] },
  { id: "bob", words: /\b(highlights?|tips?|bob'?s)\b/, card: "bob.highlights", name: "Bob's Highlights", near: ["Check On My Budget", "Bob/Bob's tips", "how am i doing"] },
  { id: "inBank", words: /./, graph: "graph.inBank", card: "home.inBank", name: "In Bank", near: ["The Lowest Ahead", "Home/Lowest ahead", "what's the lowest in bank gets"] }
];

export function run(details, { asked, read }) {
  const said = asked.toLowerCase(), { today, money, weekday, monthName, sum } = read, graph = GRAPH.test(said) && !/\bcards?\b/.test(said);
  const lines = [], cards = [], offers = [], figures = {};
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); }, offer = (says, way, asks) => { if (asks !== said && offers.length < 4) offers.push({ says, way, asks }); };
  // What it names: the words around it are only the asking
  const words = [...new Set([...details.words, ...details.names.filter(one => one.whole).map(one => one.name)])].map(one => one.replace(/\b(cards?|graphs?|charts?|pictures?|plot|visual|show|display|snapshot|look|pull|costs?|spending|spend|spent|expenses?|money|goals?|funds?|budget|tracker|my|the|a|of|for)\b/gi, " ").replace(/\s+/g, " ").trim()).filter(Boolean), wanted = words.join(" ");
  const pick = (list, some = 0.5) => (wanted ? read.named(list, wanted, one => one.name, some)[0] : null), account = pick((read.equity() || []).filter(one => one.name), 0.6);
  const goal = pick(read.goals(), 0.5), wave = read.waves().find(one => new RegExp(`(^|\\W)${one.name.toLowerCase()}(\\W|$)`).test(said) && (one.id !== "future" || !/\bfuture (income|bills?)\b/.test(said))), row = pick(read.trackerRows().filter(one => !one.auto), 0.6), gem = /\bgems?\b/.test(said) ? pick(read.gems(), 0) || read.gems()[0] : null, listed = /\blists?\b/.test(said) ? pick(read.lists(), 0) || read.lists()[0] : null;
  const entry = pick(read.recurring().map(one => ({ ...one, name: one.title })), 0.6), month = read.thisMonth(), kind = KINDS.find(one => one.words.test(said));
  let understood = "";
  const add = (type, ref) => cards.push(ref === undefined ? { type } : { type, ref });

  if (gem) { named(gem.name, "graph.gem", gem.ref); say(gem.saves ? `It has ${money(gem.balance)} built up.` : `It has ${money(Math.max(0, -gem.balance))} still owed.`); offer("How It's Doing", "Accrual Calculator/Gems", `how is my ${gem.name.toLowerCase()} gem doing`); }
  else if (listed) { named(`your ${listed.name} list`, "lists.list", listed.ref); offer("What's Left On It", "Lists/List items", `what's on my ${listed.name.toLowerCase()} list`); }
  else if (goal && (/\b(goals?|fund)\b/.test(said) || (!entry && !row && !account))) { named(goal.name, "bob.goal", goal.ref); if (graph) add("graph.goals"); if (Number.isFinite(goal.current)) say(`It has ${money(goal.current)} of ${money(goal.target)}.`); offer("How It's Doing", "Bob/Goals", `how is my ${goal.name.toLowerCase()} goal doing`); }
  else if (wave) { named(wave.name, graph ? "graph.wavelength" : "bob.wavelength", wave.id); spending(wave.name, one => one.wave === wave.id); }
  else if (account && !(entry && /\b(costs?|bills?|payments?)\b/.test(said))) { named(account.name, "equity.account", account.ref); if (graph) add("graph.equity"); say(account.today < 0 ? `You owe ${money(-account.today)} on it today.` : `It has ${money(account.today)} today.`); offer("More About It", "Equity/Equity", `how much is in my ${account.name.toLowerCase()}`); }
  else if (row) { named(row.name, graph ? "graph.tracker" : "tracker.row", row.name); const keys = new Set(row.titles.map(one => one.key)); spending(row.name, one => keys.has(one.key)); }
  else if (/\bgoals?\b/.test(said)) general();
  else if (wanted && title()) { /* (said there) */ }
  else general();

  function named(name, type, ref) { understood = `The ${type.startsWith("graph.") ? "graph" : "card"} for ${name}`; say(`Here's the ${type.startsWith("graph.") ? "graph" : "card"} for ${name}.`); add(type, ref); figures.card = type; }
  function spending(name, test) {
    const now = -sum(read.entries(month.from, today).filter(one => one.type !== "transfer" && one.amount < 0 && test(one))) || 0, last = read.fullMonths(1)[0], then = last ? -sum(read.entries(last.from, last.to).filter(one => one.type !== "transfer" && one.amount < 0 && test(one))) || 0 : 0;
    figures.now = now; say(`${name} came to ${money(now)} this month so far${last ? `, and ${money(then)} in ${monthName(last.from)}` : ""}.`); offer("More About It", "Home/Spending", `how much did i spend on ${name.toLowerCase()} this month`);
  }
  // A title with no card of its own but its recurring entry's: its months
  function title() {
    const about = read.about({ text: asked, words, names: details.names, out: [] }), test = (one) => one.type !== "transfer" && about.test(one); if (!about.things.length) return false;
    const months = [{ ...month, to: today }, ...read.fullMonths(5)].map(one => ({ ...one, amount: sum(read.entries(one.from, one.to).filter(test)) })); if (!months.some(one => one.amount) && !entry) return false;
    understood = `${about.label}, month by month`; if (entry) { add("recurring.entry", entry.ref); figures.card = "recurring.entry"; say(`Here's ${entry.title}'s card.`); }
    if (months.some(one => one.amount)) { cards.push({ type: "rows", title: `${about.label} By Month`, rows: months.map(one => ({ name: monthName(one.from), amount: one.amount })) }); if (!entry) say(`Here's ${about.label}, month by month.`); }
    spending(about.label, (one) => about.test(one)); if (!entry) say("A tracker row for it would get a card and a graph of its own on Snapshot."); offer("Compare It To Last Month", "Home/Compare", `compare ${about.label.toLowerCase()} this month to last month`); return true;
  }
  function general() {
    const missing = wanted ? read.about({ text: asked, words, names: details.names, out: [] }).missing[0] || "" : "", none = missing && !kind.words.test(missing) || (missing && kind.id === "inBank") ? missing : kind.id === "goals" ? wanted : "";
    const type = (graph && kind.graph) || kind.card || kind.graph; understood = `${type.startsWith("graph.") ? "A graph" : "A card"} of ${kind.name}`; figures.card = type;
    if (none.length > 3 || (none && kind.id === "goals")) say(`${kind.id === "goals" ? "No goal" : "Nothing in this budget"} is called "${none}", so here ${kind.many ? "are" : "is"} ${kind.name}.`); else say(`Here ${kind.many ? "are" : "is"} ${kind.name}.`);
    if (kind.id === "goals" && !graph) { for (const one of read.goals().slice(0, 3)) add("bob.goal", one.ref); if (!cards.length) { lines.length = 0; say("You have no goals yet, so there's no card for them. Bob's page is where a goal goes."); } } else add(type);
    if (["inBank", "lowest"].includes(kind.id)) { const now = read.inBankOn(today); figures.now = now; say(`In Bank is ${money(now)} today.`); const low = read.lowest(today, read.lookAhead()); say(`The lowest it gets through ${read.day(read.lookAhead())} is ${money(low.amount)}, on ${weekday(low.date)}.`); } else if (kind.id === "equity") { const all = (read.equity() || []).map(one => one.today), have = sum(all.filter(one => one > 0), one => one), owed = -sum(all.filter(one => one < 0), one => one) || 0; figures.now = read.cents(have - owed); say(`Your accounts have ${money(have)} today${owed ? `, and you owe ${money(owed)}` : ""}.`); }
    else if (["spent", "bills", "paydays"].includes(kind.id)) spending("Everything you spent", () => true);
    offers.length = 0; offer(...kind.near);
  }
  say("Snapshot, linked at the top of Home, keeps cards like it in one place: tap Edit there, then + to add one.");
  for (const one of KINDS) if (["goals", "equity", "spent"].includes(one.id) && one !== kind && offers.length < 3) offer(`A Graph Of ${{ goals: "My Goals", equity: "My Accounts", spent: "My Spending" }[one.id]}`, "Snapshot/Show a card", `show me a graph of my ${{ goals: "goals", equity: "accounts", spent: "spending" }[one.id]}`);
  return { understood, text: lines.slice(0, 6), cards: cards.slice(0, 3), offers: offers.slice(0, 4), figures, links: [{ name: "Snapshot", url: "/snapshot.html" }] };
}
