// The calendar: what's on any days, which of them are free, the hours that plans or shifts take, and when one plan is (the
// next time, the ones after it, and the last). It's plans, never money, so the days' bills are one line at the end. (See
// Bob/Budget.js for what a tool is given and gives back.)

const FREE = /\b(free|open|available|nothing on|busy|busiest|booked|off)\b/, HOURS = /\b(hours?|how long (do|will|am) i work|shifts?)\b/, MANY = /\bhow many\b/, BIRTHDAY = /\bbirthdays?\b/, PAST = /\b(was|did|last|missed|ago)\b/;
// Words that only ask, so what's left names the plan ("my next dentist appointment" is the dentist, then an appointment)
const ASKING = new Set(("when what what's whats which day days date time times is was are will be do does did i my our the a an next last upcoming coming up calendar schedule scheduled plan plans planned event events entry entries anything something agenda on for of to in at with and or have has got get see show tell me us you can could please "
  + "know need find look looking put down note added add still there going busy free open hours hour how many much long until till away soon today tomorrow tonight week weekend month year morning afternoon evening night this that it one ones all any every each besides usual just bob appointment appointments").split(" "));

export function run(details, { way, asked, read }) {
  const said = asked.toLowerCase(), { today, weekday, day, list, few, plural, away, addDays, daysBetween } = read, calendar = read.calendar();
  const lines = [], cards = [], offers = [], figures = {};
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  const offer = (says, to, asks) => { if (asks !== said) offers.push({ says, way: to, asks }); };
  if (!calendar) {
    return { understood: "Your calendar", text: ["Your calendar didn't load just now, so I can't look at your plans. Home shows them, and asking again tries again."], cards, offers: [{ says: "What's Coming Up", way: "Home/Coming up", asks: "what's coming up" }], figures };
  }
  // (A plan as it's said: its title, its day, and its time)
  const at = (one) => `${weekday(one.date)}${one.time ? ` at ${one.time}` : ""}`, show = (one) => `${one.title} on ${at(one)}`;
  const span = read.period(details.dates, { from: today, to: addDays(today, 6) }, { ahead: true }), { from } = span.spans[0], to = span.spans.reduce((most, one) => read.later(most, one.to), from), where = span.words;
  // ("Besides family stuff", "the dentist, not the one in June": what's left out by name, group, or place)
  const left = details.out.join(" ").toLowerCase(), skipped = (one) => !!left && read.named([one], left, item => `${item.title} ${item.group} ${item.place}`).length > 0;
  const far = read.addMonths(today, 13), every = calendar.between(calendar.first, far), plans = every.filter(one => one.kind === "plan" && !skipped(one));
  const ahead = (one) => one.last >= today, next = plans.find(one => one.shown && ahead(one));
  const words = [...new Set([...details.names.map(one => one.name), ...details.words, ...said.split(/[^\p{L}\d']+/u)].join(" ").toLowerCase().split(/[^\p{L}\d']+/u).map(word => word.replace(/'s$/, "")))].filter(word => word.length > 1 && !ASKING.has(word) && !left.split(" ").includes(word) && !/^\d+$/.test(word));
  const known = every.filter(one => one.kind !== "meal"), pick = (some) => read.named(some, words.join(" "), one => `${one.title} ${one.group} ${one.place}`);
  let mine = words.length ? pick(known) : [];
  if (left || span.outWords) mine = mine.filter(one => !span.leaves(one.date) && !skipped(one));
  const birthday = BIRTHDAY.test(said), when = way.endsWith("When is") && !/\bhours?\b|\bhow long\b/.test(said) && !(FREE.test(said) && !mine.length), open = !when && FREE.test(said), what = mine.length ? [...new Map(mine.map(one => [one.title.toLowerCase(), one.title])).values()] : [];
  if (when) one(); else days();

  // When one plan is
  function one() {
    const some = mine.filter(ahead).filter(item => !span.given || (item.last >= from && item.date <= to)), soon = some.length ? some : mine.filter(ahead), gone = mine.filter(item => !ahead(item)), last = gone[gone.length - 1];
    const first = PAST.test(said) && !/\bnext\b/.test(said) && last && !some.length ? null : soon[0];
    Object.assign(figures, { next: first?.date || null, last: last?.date || null, count: soon.length });
    if (!mine.length) return missing();
    if (first) {
      if (span.given && !some.length) say(`Nothing like that is on your calendar ${where}. The next one is ${away(first.date)}.`);
      say(`${first.title} is on ${first.until && +first.last === +first.date ? `${weekday(first.date)} from ${first.time} to ${first.until}` : at(first)}, ${away(first.date)}${+first.last > +first.date ? `, through ${weekday(first.last)}` : ""}.`);
      if (first.place) say(`It's at ${first.place}.`);
      const rest = mine.filter(ahead), after = rest.slice(rest.indexOf(first) + 1).slice(0, 3); if (after.length) say(`After that: ${list(after.map(show))}.`);
      const same = plans.filter(item => item.shown && +item.date === +first.date && item !== first); if (same.length) say(`Also that day: ${list(same.slice(0, 3).map(item => `${item.title}${item.time ? ` at ${item.time}` : ""}`))}.`);
    } else say(`${last.title} was on ${at(last)}, ${away(last.date)}, and nothing like it is on your calendar after that.`);
    if (first && last) say(`The last one was on ${weekday(last.date)}, ${away(last.date)}.`);
    money(first ? first.date : last.date, first ? first.date : last.date);
    cards.push(rows("On Your Calendar", (first ? soon : gone.slice(-10).reverse()).slice(0, 12)));
    offer("What Else Is That Day", "Home/What's on", `what's on my calendar on ${day((first || last).date)}`);
    offer("The Next 7 Days", "Home/What's on", "what's on my calendar the next 7 days");
  }

  // Nothing on the calendar has it: maybe the budget does (a bill for the dentist)
  function missing() {
    const wanted = words.slice(0, 3).join(" "), entry = words.length ? read.named(read.entries(addDays(today, -60), far).filter(item => item.date >= today), words.join(" "), item => item.title)[0] : null;
    say(birthday ? "No birthday is on your calendar in the next year." : `Nothing${wanted ? ` with "${wanted}" in it` : " like that"} is on your calendar in the next year.`);
    if (entry) { say(`Your budget has ${entry.title} (${read.money(entry.amount)}) on ${weekday(entry.date)}, though.`); figures.entry = entry.date; offer(`${entry.title} In My Budget`.slice(0, 30), "Home/Coming up", `when is ${entry.title.toLowerCase()} due`); }
    if (next) say(`The next plan you have is ${show(next)}, ${away(next.date)}.`);
    say("New Entry's Calendar Entry on Home adds one, and it can remind you before it.");
    offer("The Next 7 Days", "Home/What's on", "what's on my calendar the next 7 days"); offer("What's Coming Up", "Home/Coming up", "what's coming up");
  }

  // What's on some days, which are free, and the hours
  function days() {
    const start = read.later(from, calendar.first), here = (item) => span.spans.some(one => item.last >= read.later(one.from, start) && item.date <= one.to) && !span.leaves(item.date);
    const some = (mine.length && !open ? mine : plans).filter(item => item.kind === "plan" && item.shown && here(item)), many = daysBetween(start, to) + 1;
    const taken = (date) => plans.filter(item => item.shown && item.date <= date && item.last >= date), free = [];
    for (let date = read.later(start, today); date <= to && many < 370; date = addDays(date, 1)) if (span.spans.some(one => date >= one.from && date <= one.to) && !taken(date).length && !span.leaves(date)) free.push(date);
    const hours = Math.round(some.reduce((all, item) => all + item.hours, 0) * 10) / 10;
    Object.assign(figures, { count: some.length, free: free.length, hours, from: start, to });
    if (to < calendar.first) { say(`Your calendar only goes back to ${day(calendar.first)} from here. Home's Search finds the plans before that.`); figures.count = 0; cards.push({ type: "calendar.week" }); return; }
    const label = mine.length && !open && what.length === 1 ? what[0] : "";
    if (HOURS.test(said) && some.some(item => item.hours)) say(`${label || (mine.length ? list(what.slice(0, 3)) : "Your plans")} ${label || mine.length === 0 ? (label ? "takes" : "take") : what.length > 1 ? "take" : "takes"} ${plural(hours, "hour")} ${where}, over ${plural(some.length, "plan")}.`);
    if (open) {
      if (many === 1) say(some.length ? `You have ${plural(some.length, "plan")} ${where}${free.length ? "" : ", so it isn't all free"}.` : `You're free ${where}: nothing is on your calendar.`);
      else say(free.length ? `${plural(free.length, "day is", "days are")} free ${where}: ${few(free, 5, weekday)}.` : `No day is free ${where}.`);
      const by = new Map(); for (const item of some) by.set(+item.date, (by.get(+item.date) || 0) + 1);
      const busy = [...by].sort((a, b) => b[1] - a[1])[0]; if (busy && busy[1] > 1 && many > 1) say(`The busiest is ${weekday(some.find(item => +item.date === busy[0]).date)}, with ${busy[1]} plans.`);
    }
    if (some.length) say(`${MANY.test(said) || some.length > 4 ? `${plural(some.length, "plan")} ${where}: ` : `On your calendar ${where}: `}${few(some, 4, show)}.`);
    else if (!open || many > 1) say(`${mine.length ? `No ${words.slice(0, 2).join(" ")}` : "Nothing"} is on your calendar ${where}.`);
    const shown = every.filter(item => item.shown && here(item)), off = shown.filter(item => item.kind === "holiday"), eat = shown.filter(item => item.kind === "meal");
    if (off.length) say(`${list(off.slice(0, 3).map(item => `${item.title} is on ${weekday(item.date)}`))}.`);
    if (eat.length) say(`Meals planned: ${few(eat, 3, item => `${item.title} on ${weekday(item.date)}`)}.`);
    const after = plans.find(item => item.shown && item.date > to); if (after) say(`${some.length ? "After that, the" : "The"} next is ${show(after)}, ${away(after.date)}.`);
    money(read.later(start, today), to);
    if (some.length) cards.push(rows("On Your Calendar", some.slice(0, 25)));
    if (+to === +today) cards.push({ type: "calendar.today" }); else if (daysBetween(today, to) < 7) cards.push({ type: "calendar.week" });
    if (!open) offer("My Free Days", "Home/What's on", `which days am i free ${span.given && many > 1 && many < 40 ? details.dates[0].said : "the next 14 days"}`);
    offer("What's Due Then", "Home/Coming up", `what's due ${span.given ? details.dates[0].said : "the next 7 days"}`);
    if (many < 20) offer("The Next 30 Days", "Home/What's on", "what's on my calendar the next 30 days");
    if (eat.length) offer("The Meals", "Recipes/Meals", "what meals are planned this week");
  }

  // The budget's side of the same days, in a line
  function money(first, through) {
    if (through < today) return;
    const some = read.entries(first, through).filter(item => item.amount && item.type !== "hidden"), { costs, spent } = read.totals(some);
    if (costs.length) say(`${plural(costs.length, "cost")} ${costs.length === 1 ? "is" : "are"} due ${+first === +through ? "that day" : "in those days"} too, ${read.money(spent)} in all.`);
    figures.due = spent;
  }
  function rows(title, some) { return { type: "rows", title, rows: some.map(item => ({ name: item.title, amount: at(item), note: item.place || item.group })) }; }

  const about = when ? `When it is: ${what.length ? list(what.slice(0, 2), "or") : words.slice(0, 3).join(" ") || "your next plan"}${span.given ? `, ${where}` : ""}` : `Your calendar ${where}${what.length && !open ? `: ${list(what.slice(0, 3))}` : ""}`;
  return { understood: `${about}${left ? `, without ${list(details.out)}` : ""}${span.outWords ? `, not ${span.outWords}` : ""}`, text: lines.slice(0, 6), cards: cards.slice(0, 3), offers: offers.slice(0, 4), figures };
}
