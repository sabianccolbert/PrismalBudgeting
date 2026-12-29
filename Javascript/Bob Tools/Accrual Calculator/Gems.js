// Gems (the Accrual Calculator's kept plans): what one holds or owes now, what it comes to by a day, and when its payments
// or deposits get it there, with the interest on the way. A name that isn't a gem's might be a goal's or an account's, so
// he looks there too. (See Bob/Budget.js for what a tool is given and gives back.)

export function run(details, { asked, read }) {
  const said = asked.toLowerCase(), { today, money, day, weekday, list, few, plural, away, addMonths } = read, gems = read.gems();
  const lines = [], cards = [], offers = [], figures = {};
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  const offer = (says, way, asks) => { if (asks !== said && !offers.some(one => one.says === says)) offers.push({ says, way, asks }); };
  const words = [...details.names.map(one => one.name), ...details.words].join(" ").replace(/\b(gems?|accru\w*|built|build|up|totals?|amount|calculator|savings?|fund|far|now|numbers?)\b/gi, " ").replace(/\s+/g, " ").trim(), found = words ? read.named(gems, words) : [], mine = found.length ? found : gems;
  // (By a day: the last one the question says, up to 30 years off)
  const said2 = details.dates.filter(one => !one.out && (one.to || one.from)).at(-1), until = said2 ? read.dayOf(said2.to || said2.from) : null, by = until && until > today && until <= addMonths(today, 360) ? until : null;
  const count = (result) => result.schedule.filter(row => row.payment > 0).length;
  const lost = words && !found.length;

  if (lost || !gems.length) other();
  if (mine.length === 1) one(mine[0]); else if (mine.length) several();

  function one(gem) {
    const owed = !gem.saves, name = gem.name;
    Object.assign(figures, { balance: gem.balance });
    say(owed ? (gem.balance < 0 ? `${name} has ${money(-gem.balance)} still owed.` : `Nothing is owed on ${name} now.`) : `${name} has ${money(gem.balance)} built up now.`);
    const reach = gem.target !== null && gem.balance < gem.target ? gem.to(gem.target) : null; figures.reached = reach?.reached || null;
    if (by) {
      const then = gem.by(by), there = reach?.reached && reach.reached <= by, amount = owed && there ? 0 : then.balance;
      say(there && owed ? `By ${day(by)} it's all paid off.` : `By ${day(by)} it should ${amount < 0 ? "owe" : "have"} ${money(Math.abs(amount))}${gem.payment ? `, with ${money(gem.payment)} ${gem.often}` : ""}.`); figures.then = amount;
    } else if (until && until < today) say("A gem looks ahead from today, so it can't say what there was before.");
    if (reach) say(reach.reached ? `${owed ? "It's paid off" : `It reaches ${money(gem.target)}`} on ${weekday(reach.reached)}, ${away(reach.reached)}, after ${plural(count(reach), owed ? "payment" : "deposit")}${Math.abs(reach.interest) > 0.005 ? ` and ${money(Math.abs(reach.interest))} of interest${owed ? "" : " earned"}` : ""}.` : `As it's kept, it doesn't ${owed ? "get paid off" : `reach ${money(gem.target)}`}: ${gem.payment ? `${money(gem.payment)} ${gem.often} isn't enough` : `it keeps no ${owed ? "payment" : "deposit"}`}.`);
    else if (gem.target !== null && !owed) say(`It's already past its ${money(gem.target)}.`);
    else if (!owed && !by) { const later = addMonths(today, 12), then = gem.by(later); figures.year = then.balance; say(`By ${day(later)} it should have ${money(then.balance)}${gem.payment ? `, with ${money(gem.payment)} ${gem.often}` : ""}${then.interest > 0.005 ? ` and ${money(then.interest)} of interest earned` : ""}.`); }
    if (gem.for) say(`It follows ${gem.for}, so it starts from what's there today.`);
    cards.push({ type: "graph.gem", ref: gem.ref });
    const rows = reach?.schedule.slice(0, 12) || []; if (rows.length > 1) cards.push({ type: "rows", title: `${name}, Step By Step`, rows: rows.map(row => ({ name: day(row.date), amount: owed ? -row.balance : row.balance, note: `${money(row.payment)} ${owed ? "paid" : "put in"}` })) });
    if (gems.length > 1) offer("All My Gems", "Accrual Calculator/Gems", "show me all my gems");
    offer("My Goals", "Bob/Goals", "how are my goals doing"); offer("My Accounts", "Equity/Equity", "show me all my accounts");
  }

  function several() {
    const show = (gem) => `${gem.name} (${money(Math.abs(gem.balance))} ${gem.saves ? "built up" : "owed"})`; figures.count = mine.length;
    say(`You have ${plural(mine.length, "gem")}: ${few(mine, 4, show)}.`);
    const there = mine.map(gem => ({ gem, at: gem.target !== null && gem.balance < gem.target ? gem.to(gem.target).reached : null })).filter(one => one.at).sort((a, b) => a.at - b.at);
    if (there.length) say(`The first to get there is ${there[0].gem.name}, on ${weekday(there[0].at)}, ${away(there[0].at)}.`); figures.reached = there[0]?.at || null;
    if (by) say(`By ${day(by)}: ${list(mine.slice(0, 4).map(gem => { const reached = gem.saves ? null : there.find(one => one.gem === gem)?.at, then = reached && reached <= by ? 0 : gem.by(by).balance; return `${gem.name} (${money(Math.abs(then))} ${then < 0 ? "owed" : "built up"})`; }))}.`);
    cards.push({ type: "rows", title: "Your Gems", rows: mine.slice(0, 20).map(gem => ({ name: gem.name, amount: gem.balance, note: gem.payment ? `${money(gem.payment)} ${gem.often}` : "" })) });
    for (const gem of mine.slice(0, 2)) offer(gem.name.slice(0, 30), "Accrual Calculator/Gems", `how is my ${gem.name.toLowerCase()} gem doing`);
    offer("My Goals", "Bob/Goals", "how are my goals doing");
  }

  // No gem has that name: a goal or an account might
  function other() {
    if (lost) say(`No gem is called "${words.slice(0, 40)}".`);
    const goals = lost ? read.named(read.goals(), words) : [], accounts = lost ? read.named(read.equity(), words) : [];
    if (goals.length) say(`Your goal ${goals[0].name} has ${money(goals[0].balance)} of ${money(goals[0].goal.amount)}, though.`); else if (accounts.length) say(`Your ${accounts[0].name} account has ${money(accounts[0].today)} today, though.`);
    if (!gems.length) say("You have no gems yet. Add Gem on the Accrual Calculator keeps a balance, its interest, and what goes to it, and I can say when it gets there.");
    if (goals.length) offer("That Goal", "Bob/Goals", `how is my ${goals[0].name.toLowerCase()} goal doing`); else offer("My Goals", "Bob/Goals", "how are my goals doing"); offer("My Accounts", "Equity/Equity", "show me all my accounts");
  }

  return { understood: `${found.length ? `Your gem${found.length > 1 ? "s" : ""}: ${list(found.map(gem => gem.name))}` : "Your gems"}${by ? `, by ${day(by)}` : ""}`, text: lines.slice(0, 6), cards: cards.slice(0, 3), offers: offers.slice(0, 4), figures };
}
