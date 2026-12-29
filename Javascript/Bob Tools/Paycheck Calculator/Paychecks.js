// Pay: when the next paycheck is and how much, and what the Paycheck Calculator (with its crystals) makes of any hours,
// overtime, or a raise; an hourly pay as a year's, and the months with an extra paycheck. What was planned as a recurring
// entry is what lands in the bank, so that comes first, and the calculator's figure beside it. (See Bob/Budget.js for what
// a tool is given and gives back.)

const SECTIONS = [
  { id: "raise", name: "If I Get A Raise", words: ["raise", "raises", "more an hour", "pay bump", "pay increase", "promotion"] },
  { id: "extra", name: "Extra Paycheck Months", words: ["three paychecks", "3 paychecks", "extra paycheck", "third paycheck", "3 paycheck", "three paycheck", "five paychecks", "5 paychecks", "how many paychecks", "extra check", "how many paydays"] },
  { id: "year", name: "My Pay In A Year", words: ["yearly", "annual", "annually", "salary", "a year", "per year", "hourly"] },
  { id: "overtime", name: "What Overtime Pays", words: ["overtime", "ot", "time and a half", "double time"] },
  { id: "hours", name: "Take-Home By Hours", words: ["take home", "after taxes", "after tax", "net", "gross", "hours", "hrs", "hour", "shift", "crystal", "crystals", "calculator", "clear", "deductions", "taken out"] }
];
const LAST = /\b(last|previous|latest) (paycheck|pay ?day|check|deposit)|\blast paid\b|\bwas i paid\b|\bdid i get paid\b/;
const RATE = /\$?(\d[\d,]*(?:\.\d+)?)\s*(?:dollars?|bucks?)?\s*(?:an|a|per|\/|each)\s*(?:hour|hr)\b/, OVERTIME = /(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)?\s*(?:of\s+)?(?:overtime|ot)\b(?! rate| pay)/, HOURS = /(\d+(?:\.\d+)?)[\s-]*(?:hours?|hrs?|h)\b(?!\s*(?:of\s+)?(?:overtime|ot)\b)/;

export function run(details, { asked, read, named }) {
  const said = asked.toLowerCase().replace(/,(?=\d{3})/g, ""), { today, money, day, weekday, list, plural, away, cents, addDays, addMonths, sum } = read, pay = read.pay();
  const lines = [], cards = [], offers = [], figures = {};
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  let ask = null;
  // The recurring entries that are pay (or the one that's named), and the days they land
  const gains = read.recurring().filter(row => row.type === "regular" && row.amount > 0), words = [...details.names.map(one => one.name), ...details.words].join(" ").replace(/\b(next|pay|paychecks?|paydays?|checks?|take|home|hours?|crystals?|taxes|deposits?|job|gig|shift|work)\b/gi, " ");
  const mine = words.trim() ? read.named(gains, words, row => row.title) : [], rows = mine.length ? mine : gains, isPay = (one) => one.recurring && one.amount > 0 && one.type === "regular" && (!mine.length || mine.some(row => row.key === one.key));
  const landing = read.entries(read.later(read.oldest(), addDays(today, -200)), addMonths(today, 12)).filter(isPay), soon = landing.filter(one => one.date > today), next = soon[0], here = landing.filter(one => +one.date === +today), past = landing.filter(one => one.date <= today), last = past[past.length - 1];
  const on = (date) => landing.filter(one => +one.date === +date);
  // What the question gives the calculator: an hourly pay, hours, overtime, a gross, or a crystal's boxes
  const number = (found) => (found ? Number(found[1]) : null), rate = number(RATE.exec(said)), overtime = number(OVERTIME.exec(said)), given2 = number(HOURS.exec(said.replace(RATE, " "))),
    // ("45 hours with 5 overtime" is 45 in all)
    hours = overtime && given2 > 40 && given2 > overtime && (given2 - overtime === 40 || /\b(with|includ\w+|counting)\b/.test(said)) ? given2 - overtime : given2, crystal = read.named(pay.crystals.filter(one => one.name), said.replace(/\bcrystals?\b/g, " "))[0] || (pay.crystals.length === 1 && /\bcrystal\b/.test(said) ? pay.crystals[0] : null);
  const gross = /\bgross\b/.test(said) && !rate ? details.money[0]?.value || null : null, usual = crystal ? { ...pay.inputs, ...crystal.values } : pay.inputs;
  const values = gross ? { ...usual, basePay: gross, regularHours: 1, overtimeHours: 0, premiumHours: 0, taxableAllowances: 0 } : { ...usual, ...(rate ? { basePay: rate } : {}), ...(hours !== null ? { regularHours: hours, ...(overtime === null ? { overtimeHours: 0, premiumHours: 0 } : {}) } : {}), ...(overtime !== null ? { overtimeHours: overtime } : {}) };
  const worked = values.basePay > 0 && (values.regularHours > 0 || values.overtimeHours > 0) ? pay.of(values) : null, given = !!(rate || hours !== null || overtime !== null || gross || crystal);
  // ("40 hours and 5 of overtime" is a whole paycheck, and so is a crystal, whatever it's called)
  const picked = named(SECTIONS)[0]?.id || "", first = picked === "overtime" && ((crystal && overtime === null) || (hours !== null && overtime !== null)) ? "hours" : picked;
  Object.assign(figures, { next: next?.date || null, amount: next ? sum(on(next.date)) : null, last: last?.date || null });

  const parts = { raise, extra, year, overtime: over, hours: takeHome };
  if (first && !(first === "hours" && !given && next && !/\bcrystals?\b|\bcalculator\b/.test(said))) { parts[first](); if (first !== "extra" && lines.length < 4) nextOne(); } else { nextOne(); if (pay.used) takeHome(); }

  // When it lands, and how much
  function nextOne() {
    if (LAST.test(said) && last) say(`Your last paycheck was ${on(last.date).length > 1 ? list(on(last.date).map(one => one.title)) : last.title}, ${money(sum(on(last.date)))} on ${weekday(last.date)}, ${away(last.date)}.`);
    else if (here.length) say(`Today is a payday: ${list(here.map(one => `${one.title} (${money(one.amount)})`))}.`);
    if (!next) { say(gains.length ? "No paycheck is planned in the next year." : "No recurring entry is a paycheck yet. A recurring entry with an amount above $0 tells me when you're paid."); return; }
    say(`Your next paycheck is ${weekday(next.date)}, ${away(next.date)}: ${list(on(next.date).map(one => `${one.title} (${money(one.amount)})`))}.`);
    const after = [...new Set(soon.map(one => +one.date))].slice(1, 3).map(time => soon.find(one => +one.date === time).date); if (after.length) say(`After that, ${list(after.map(weekday))}.`);
    if (lines.length < 4 && rows.length === 1) say(`It comes ${rows[0].often.toLowerCase()}, about ${money(rows[0].monthly)} a month.`);
    if (!cards.length) cards.push({ type: "entries", title: "Paychecks Ahead", entries: soon.slice(0, 8) });
  }

  // What the hours come to
  function takeHome() {
    if (!worked) {
      if (pay.crystals.length || pay.used) say("Your Paycheck Calculator has no hours or pay in it to work from.");
      if (given || !next) { say("Tell me your pay an hour and your hours, like \"40 hours at $20 an hour\", and I'll work out what you take home."); ask = { says: "How much do you make an hour, and for how many hours?" }; }
      return;
    }
    const { inputs, gross: before, taxes, net } = worked, taken = cents(before + (inputs.nontaxableReimbursements || 0) - taxes - net);
    Object.assign(figures, { gross: before, taxes, net });
    const byName = crystal && !rate && hours === null, time = `${plural(inputs.regularHours, "hour")} at ${money(inputs.basePay)} an hour${inputs.overtimeHours ? `, and ${plural(inputs.overtimeHours, "hour")} of overtime${byName ? "" : ","}` : ""}`, what = gross ? `${money(gross)} before taxes` : byName ? `${crystal.name || "Your crystal"} (${time})` : time;
    say(gross ? `${what} is about ${money(net)} to take home.` : `${what} comes to ${money(before)} before taxes, and about ${money(net)} to take home.`);
    say(`Taxes take ${money(taxes)}${taken > 0.005 ? `, and deductions ${money(taken)}` : ""}, by what's in your Paycheck Calculator.`);
    const wanted = details.money.find(one => one.value && one.value !== rate && one.value !== gross && one.value > 100)?.value; if (wanted && /\b(clear|over|at least|more than|right|less than|under)\b/.test(said)) say(`That's ${money(Math.abs(net - wanted))} ${net >= wanted ? "over" : "under"} ${money(wanted)}.`);
    if (!pay.used && !crystal) say("Your Paycheck Calculator has no tax percents of your own yet, so this only takes out Social Security and Medicare.");
    cards.push({ type: "rows", title: "This Paycheck", rows: [{ name: "Before Taxes", amount: before }, { name: "Taxes", amount: -taxes }, ...(taken > 0.005 ? [{ name: "Deductions", amount: -taken }] : []), { name: "Take Home", amount: net }] });
    const named2 = pay.crystals.filter(one => one.name && one !== crystal).slice(0, 3).map(one => [one.name, pay.of(one.values).net]).filter(([, amount]) => amount); if (named2.length && !given) say(`Your crystals: ${list(named2.map(([name, amount]) => `${name} (${money(amount)} to take home)`))}.`);
  }

  // What overtime adds
  function over() {
    const base = { ...values, overtimeHours: 0 }, many = overtime || (hours !== null && !rate ? hours : 1);
    if (!(base.basePay > 0)) { say("Tell me your pay an hour, and I'll work out what overtime pays."); ask = { says: "How much do you make an hour?" }; return; }
    const boxes = overtime === null && hours !== null ? { ...base, regularHours: usual.regularHours || 40 } : { ...base, regularHours: base.regularHours || 40 }, without = pay.of(boxes), with2 = pay.of({ ...boxes, overtimeHours: many }), adds = cents(with2.gross - without.gross), keeps = cents(with2.net - without.net);
    Object.assign(figures, { adds, keeps });
    say(`${many === 1 ? "An hour" : plural(many, "hour")} of overtime at ${money(cents(adds / many))} an hour adds ${money(adds)}, about ${money(keeps)} of it to take home.`);
    say(`With ${plural(boxes.regularHours, "regular hour")}, the whole paycheck would be about ${money(with2.net)} to take home.`); figures.net = with2.net;
  }

  // A raise, as a percent or an amount an hour (or a new pay)
  function raise() {
    const percent = details.percents[0]?.value || null, more = /\bto \$?\d/.test(said) && rate ? null : rate || (!percent && details.money[0]?.value < 60 ? details.money[0].value : null), to = /\bto \$?\d/.test(said) ? rate || details.money[0]?.value : null, base = pay.inputs.basePay;
    if (base > 0 && (percent || more || to)) {
      const now = pay.of({}), up = cents(to || (percent ? base * (1 + percent / 100) : base + more)), then = pay.of({ basePay: up }), each = cents(then.net - now.net);
      Object.assign(figures, { up, net: then.net, each });
      say(`At ${money(up)} an hour instead of ${money(base)}, ${plural(pay.inputs.regularHours, "hour")} comes to about ${money(then.net)} to take home: ${money(Math.abs(each))} ${each < 0 ? "less" : "more"} a paycheck.`);
      if (pay.count > 1) { const year2 = cents(each * pay.count); figures.year = year2; say(`Over a year (${pay.count} paychecks, by your calculator) that's about ${money(Math.abs(year2))} ${each < 0 ? "less" : "more"}.`); }
    } else if (rows.length && percent) {
      const row = rows[0], each = cents(row.amount * percent / 100); Object.assign(figures, { each });
      say(`${percent}% more on ${row.title} is about ${money(each)} more each time, or ${money(cents(row.monthly * percent / 100))} a month, if taxes and deductions rise with it.`);
    } else { say("Tell me the raise, like \"a 3% raise\" or \"$1.50 more an hour\", and I'll work out what it adds to a paycheck."); ask = { says: "How much is the raise?" }; }
    if (/\b(what should|what to do|how should)\b/.test(said)) say("A raise is a good time to raise a transfer to savings by part of it, before the rest gets used to being spent.");
  }

  // Hourly pay as a year's, or a year's as hourly
  function year() {
    const salary = details.money.find(one => one.value >= 10000)?.value || null, base = rate || (salary ? null : pay.inputs.basePay || null), week = hours || 40;
    if (salary) { const each = cents(salary / 52 / week); figures.hour = each; say(`${money(salary)} a year is about ${money(each)} an hour at ${plural(week, "hour")} a week, or ${money(cents(salary / 12))} a month before taxes.`); }
    else if (base) { const all = cents(base * week * 52); figures.year = all; say(`${money(base)} an hour is about ${money(all)} a year before taxes at ${plural(week, "hour")} a week, or ${money(cents(all / 12))} a month.`); }
    if (rows.length) { const all = cents(sum(rows, row => row.monthly) * 12); figures.home = all; say(`Your recurring pay comes to about ${money(all)} a year in the bank: ${list(rows.slice(0, 3).map(row => `${row.title}, ${money(row.amount)} ${row.often.toLowerCase()}`))}.`); }
    if (!lines.length) { say("Tell me your pay an hour, like \"$20 an hour\", and I'll work out a year of it."); ask = { says: "How much do you make an hour?" }; }
  }

  // Months with one more payday than the others
  function extra() {
    const start = new Date(+read.thisMonth().from), months = Array.from({ length: 12 }, (none, at) => { const from = addMonths(start, at), to = addDays(addMonths(from, 1), -1); return { from, to, many: new Set(landing.filter(one => one.date >= from && one.date <= to).map(one => +one.date)).size }; }).slice(read.oldest() <= start ? 0 : 1);
    if (!next) return nextOne();
    const asked2 = details.dates.find(one => !one.out && one.from && one.to); if (asked2) { const from = read.dayOf(asked2.from), to = read.dayOf(asked2.to), many = new Set(landing.filter(one => one.date >= from && one.date <= to).map(one => +one.date)).size; if (to <= addMonths(today, 12)) { figures.count = many; say(`${plural(many, "payday")} ${read.when(from, to)}.`); } }
    const least = Math.min(...months.slice(0, 11).map(one => one.many)), more = months.filter(one => one.many > least && one.to >= today); figures.months = more.map(one => one.from);
    say(more.length && more.length < 9 ? `${list(more.map(one => read.monthName(one.from)))} ${more.length === 1 ? "has" : "have"} an extra payday: ${more[0].many} instead of ${least}.` : "In the next 12 months, no month has an extra payday.");
    if (more.length && more.length < 9) say("Bills mostly come by the month, so an extra paycheck is a good one to put toward a goal or a debt.");
    nextOne();
  }

  const NEAR = { "": ["hours", "year", "extra", "raise"], hours: ["overtime", "raise", "year"], overtime: ["hours", "raise", "year"], raise: ["year", "hours", "extra"], year: ["raise", "hours", "extra"], extra: ["year", "raise"] };
  const ASKS = { raise: "what would a 3% raise do to my pay", extra: "which months have an extra paycheck", year: "how much do i make a year", overtime: "how much does overtime pay me", hours: "what's my take home for 40 hours" };
  for (const id of NEAR[first]) if (ASKS[id] !== said) offers.push({ says: SECTIONS.find(one => one.id === id).name, way: "Paycheck Calculator/Paychecks", section: id, asks: ASKS[id] });
  if (offers.length < 4 && next) offers.push({ says: "What's Due Before Payday", way: "Home/Coming up", asks: "what's due before payday" });
  const ABOUT = { raise: "Your pay with a raise", extra: "Months with an extra paycheck", year: "Your pay in a year", overtime: "What overtime pays", hours: "What you take home" };
  return { understood: `${ABOUT[first] || "Your next paycheck"}${mine.length === 1 ? ` (${mine[0].title})` : ""}`, text: lines.slice(0, 6), cards: cards.slice(0, 3), offers: offers.slice(0, 4), figures, ...(ask ? { ask } : {}) };
}
