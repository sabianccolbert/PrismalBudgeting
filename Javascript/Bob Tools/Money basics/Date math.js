// Days worked out: today's date, a day's weekday, how long until a day or between two, the day so many days or weeks away,
// business days, weekends and paydays between, how old someone is, and what's left of the month or the year.
// (See Bob/Budget.js for what a tool is given and gives back. found.daysOff is Bob/Ready.js's.)

const WEEKDAYS = "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" "), HOLIDAY = /\bholidays?\b/;

export function run(details, { asked, read, found = {} }) {
  const said = asked.toLowerCase().replace(/\u2019/g, "'"), { today, day, list, plural, away, addDays, addMonths, daysBetween, dayOf, isoOf, dateOf } = read;
  const lines = [], offers = [], figures = {};
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  const offer = (says, to, asks) => { if (asks !== said && !offers.some(one => one.says === says)) offers.push({ says, way: to, asks }); };
  const full = (date) => `${WEEKDAYS[date.getDay()]}, ${day(date)}`, isWeekend = (date) => date.getDay() === 0 || date.getDay() === 6, off = (from, to) => (found.daysOff ? found.daysOff(isoOf(from), isoOf(to)) : []), works = (date) => !isWeekend(date) && !off(date, date).length;
  // The weekdays after one day, through another, that aren't days off
  const workdays = (from, to) => { const closed = new Set(off(from, to)); let count = 0; for (let date = addDays(from, 1); date <= to; date = addDays(date, 1)) if (!isWeekend(date) && !closed.has(isoOf(date))) count++; return count; };
  const dates = details.dates.filter(one => !one.out), order = details.order || [], length = order.find(one => one.kind === "length"), business = /\b(business|work(ing|day)?s?) ?days?\b|\bworkdays?\b/.test(said), [first] = dates;
  // ("2 weeks before my next payday": the budget knows which day that is)
  const payday = first?.unknown === "payday" ? read.payday().next : null, ends = payday ? { from: payday, to: payday } : first ? { from: first.from ? dayOf(first.from) : null, to: first.to ? dayOf(first.to) : null } : null, called = (one) => { const words = one.said.replace(/^(on|by|until|till?|before|after|since|from|in|for|this|next|last|the) /gi, "").trim(); return /\d|^(mon|tues?|wed|thu|fri|sat|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|today|tomorrow|yesterday|week|month|year|end)/i.test(words) || words.length > 40 ? "" : words.replace(/(^|\s)\S/g, letter => letter.toUpperCase()); };
  let understood = "", ask = null;
  const [, part] = /\b(?:until|till?|before|(?:start|beginning|first day) of|does|is) (?:next |the )?(spring|summer|fall|autumn|winter)\b/.exec(said) || [], season = part ? seasonAfter(part) : null;

  const many = order.find(one => one.kind === "number" && Number.isInteger(one.value) && one.value > 0 && one.value <= 2000);
  if (/\b(how old|age)\b|\bborn\b/.test(said) && ends) age();
  else if (business && many && !(ends && ends.from && ends.to && daysBetween(ends.from, ends.to) > 0)) someWorkdays(many.value);
  else if (season && (!ends || first.said.includes(part))) one(season, `The first day of ${part}`);
  else if (/\bleft (in|of|until|till)\b|\b(days?|weeks?) (are )?(left|remaining)\b/.test(said) && /\b(year|month)\b/.test(said) && !(ends?.to > today && !/\b(end|this)\b/.test(said))) leftOf();
  else if (length && ends && /\b(after|before|from|past|prior)\b/.test(said) && !/\b(from (now|today)|ago)\b/.test(said) && (ends.to || ends.from)) moved();
  else if (dates.length > 1 && /\b(between|from|and|to|until|vs)\b/.test(said)) between(dayOf(dates[0].from || dates[0].to), dayOf(dates[1].to || dates[1].from));
  else if (ends?.from && ends.to && daysBetween(ends.from, ends.to) > 0 && /\b(between|from|to|through)\b/.test(said)) between(ends.from, ends.to);
  else if (ends && (ends.to || ends.from)) one(/\bin (January|February|March|April|May|June|July|August|September|October|November|December)$/i.test(first.said) || !ends.to ? ends.from : ends.from && daysBetween(ends.from, ends.to) === 0 ? ends.to : /\b(until|till?|before|by|end)\b/.test(first.said) || !ends.from ? opened(first) : ends.from);
  else if (length) from(length); else now();

  // Whether a day is a federal holiday (as banks keep them: one on a weekend is on the nearest weekday), or when the next is
  function holiday(date) {
    if (!found.daysOff) return; const closed = off(date, date).length; figures.holiday = !!closed;
    say(closed ? "It's a federal holiday, so most banks are closed." : isWeekend(date) ? "It's on a weekend, when most banks are closed anyway." : "It isn't a federal holiday: it's a business day."); if (!closed) next(date);
  }
  function next(after) { const [soon] = off(addDays(after, 1), addDays(after, 370)); if (soon) { figures.next = dayOf(soon); say(`The next federal holiday is ${full(figures.next)}.`); } }

  // (Until a month is until its first day: "how many weekends until June")
  function opened(date) { const to = dayOf(date.to), next = addDays(to, 1); return /\b(until|till?|before)\b/.test(date.said) && !/\d/.test(date.said) && next.getDate() === 1 ? next : to; }
  // The next first day of a season (north of the equator), by the sun: the mean time of each year's equinox or solstice, in
  // days since noon on 1/1/2000 in UTC, then in the eastern US
  function seasonAfter(name) {
    const [start, long] = { spring: [78.80984, 365.24237], summer: [171.56767, 365.24163], winter: [355.05952, 365.24274] }[name] || [265.21715, 365.24202], at = (year) => addDays(dateOf(2000, 0, 1), Math.floor(start + long * (year - 2000) + 0.5 - (name === "winter" ? 5 : 4) / 24));
    const now2 = at(today.getFullYear()); return now2 > today ? now2 : at(today.getFullYear() + 1);
  }
  function now() {
    understood = "Today's date"; const start = dateOf(today.getFullYear(), 0, 1), end = dateOf(today.getFullYear(), 11, 31); figures.date = today; say(`Today is ${full(today)}.`); say(`It's day ${daysBetween(start, today) + 1} of ${today.getFullYear()}, with ${plural(daysBetween(today, end), "day")} left after it.`); if (/\b(weekend|business|work)\b/.test(said)) say(works(today) ? "It's a business day." : isWeekend(today) ? "It's a weekend." : "It's a weekday most banks are closed."); if (HOLIDAY.test(said)) next(today); hint();
  }
  function one(date, name = called(first)) {
    const days = daysBetween(today, date); figures.date = date; figures.days = days; understood = name || full(date);
    say(days === 0 ? `${name ? `${name} is today` : "That's today"}, ${full(date)}.` : `${name || day(date)} ${days > 0 ? "is" : "was"} ${name ? `on ${full(date)}` : `a ${WEEKDAYS[date.getDay()]}`}, ${Math.abs(days) === 1 ? away(date) : days > 0 ? `${plural(days, "day")} from today` : `${plural(-days, "day")} ago`}.`);
    if (Math.abs(days) >= 14) { const weeks = Math.floor(Math.abs(days) / 7), rest = Math.abs(days) % 7; say(`That's ${plural(weeks, "week")}${rest ? ` and ${plural(rest, "day")}` : ""}${Math.abs(days) > 60 ? `, or about ${plural(Math.round(Math.abs(days) / 30.4375 * 10) / 10, "month")}` : ""}.`); }
    if (HOLIDAY.test(said) && !name && !/\bhow many\b/.test(said)) holiday(date);
    else if (/\b(weekend|business day|workday|work day|bank|banks)\b/.test(said) && !/\bhow many\b/.test(said)) { say(works(date) ? "It's a business day." : isWeekend(date) ? "It's on a weekend." : "It's a weekday most banks are closed."); if (!works(date)) { let next = addDays(date, 1); while (!works(next)) next = addDays(next, 1); say(`The next business day is ${full(next)}.`); figures.next = next; } }
    if (days > 0) counts(today, date); hint();
  }
  // What's in the days between: business days, weekends, paydays
  function counts(from2, to) {
    if (daysBetween(from2, to) > 3660) return; if (business || !/\b(weekends?|pay(checks?|days?)|weeks?)\b/.test(said)) { figures.business = workdays(from2, to); if (daysBetween(from2, to) > 1) say(`${plural(figures.business, "business day")} ${figures.business === 1 ? "is" : "are"} in that, ${found.daysOff ? "leaving out weekends and federal holidays" : "leaving out weekends"}.`); }
    if (/\bweekends?\b/.test(said) && /\b(how many|number of|until|till?|left|between)\b/.test(said)) { let many2 = 0; for (let date = addDays(from2, 1); date <= to; date = addDays(date, 1)) if (date.getDay() === 6) many2++; figures.weekends = many2; say(`${plural(many2, "weekend")} ${many2 === 1 ? "is" : "are"} in that, counted by ${many2 === 1 ? "its Saturday" : "their Saturdays"}.`); }
    if (/\bpay ?(checks?|days?)\b/.test(said)) { const those = read.paydays(addDays(from2, 1), to); figures.paydays = those.length; say(those.length ? `${plural(those.length, "payday")} ${those.length === 1 ? "is" : "are"} in that${those.length < 7 ? `: ${list(those.map(date => day(date)))}` : ""}.` : "No payday in your budget is in that."); }
  }
  function between(a, b) {
    const [from2, to] = a <= b ? [a, b] : [b, a], days = daysBetween(from2, to); understood = `From ${full(from2)} to ${full(to)}`; Object.assign(figures, { days, from: from2, to }); say(`It's ${plural(days, "day")}${days >= 14 ? `, or ${plural(Math.floor(days / 7), "week")}${days % 7 ? ` and ${plural(days % 7, "day")}` : ""}` : ""}.`); if (days) say(`Counting both ends, it's ${days + 1}.`); counts(from2, to); hint();
  }
  function step({ value, unit }, start, way) { return unit === "day" ? addDays(start, way * Math.round(value)) : unit === "week" ? addDays(start, way * Math.round(value * 7)) : addMonths(start, way * Math.round(value * (unit === "year" ? 12 : 1))); }
  function from(some) { const back = /\bago\b|\bbefore (now|today)\b/.test(said), date = step(some, today, back ? -1 : 1), words = plural(some.value, some.unit); figures.date = date; figures.days = daysBetween(today, date); understood = `${words} ${back ? "ago" : "from today"}`; say(`${words[0].toUpperCase()}${words.slice(1)} ${back ? "ago was" : "from today is"} ${full(date)}.`); if (some.unit !== "day") say(`That's ${plural(Math.abs(figures.days), "day")}.`); if (!works(date)) say(isWeekend(date) ? "It's on a weekend." : "It's a weekday most banks are closed."); hint(); }
  // (A day the reader has moved already says so: "30 days after 4/12")
  function moved() { const base = ends.to || ends.from, done = new RegExp(`\\b${length.unit}s?\\b`, "i").test(first.said), back = /\b(before|prior)\b/.test(said), date = done ? base : step(length, base, back ? -1 : 1); figures.date = date; understood = done ? first.said.replace(/'s$/, "").replace(/^./, letter => letter.toUpperCase()) : `${plural(length.value, length.unit)} ${back ? "before" : "after"} ${full(base)}`; say(`That's ${full(date)}${date.getTime() === today.getTime() ? ", today" : `, ${away(date)}`}.`); if (!works(date)) say(isWeekend(date) ? "It's on a weekend." : "It's a weekday most banks are closed."); hint(); }
  function someWorkdays(count) { const start = ends?.to || ends?.from || today, back = /\b(ago|before)\b/.test(said); let date = start, left = Math.min(count, 1000); while (left) { date = addDays(date, back ? -1 : 1); if (works(date)) left--; } figures.date = date; understood = `${plural(count, "business day")} ${back ? "before" : "after"} ${start.getTime() === today.getTime() ? "today" : full(start)}`; say(`That's ${full(date)}.`); say(`It leaves out weekends${found.daysOff ? " and federal holidays" : ""}, and doesn't count ${start.getTime() === today.getTime() ? "today" : "that day itself"}.`); hint(); }
  function leftOf() {
    const month = /\bmonth\b/.test(said) && !/\byear\b/.test(said), end = month ? dateOf(today.getFullYear(), today.getMonth() + 1, 0) : dateOf(today.getFullYear(), 11, 31), days = daysBetween(today, end); figures.days = days; understood = `What's left of ${month ? "this month" : today.getFullYear()}`; say(days ? `${plural(days, "day")} ${days === 1 ? "is" : "are"} left after today, through ${full(end)}.` : `Today is its last day, ${full(end)}.`); if (days >= 14) say(`That's ${plural(Math.floor(days / 7), "week")}${days % 7 ? ` and ${plural(days % 7, "day")}` : ""}.`); if (days) counts(today, end); hint();
  }
  function age() {
    const born = ends.from || ends.to; if (born > today) { understood = "An age"; say("That day hasn't come yet."); return; } const had = (year) => { const date = dateOf(year, born.getMonth(), born.getDate()); return date.getDate() === born.getDate() ? date : dateOf(year, 2, 1); }, years = today.getFullYear() - born.getFullYear() - (today < had(today.getFullYear()) ? 1 : 0), next = had(today.getFullYear()) > today ? had(today.getFullYear()) : had(today.getFullYear() + 1);
    figures.years = years; understood = `Someone born ${day(born)}`; say(`They're ${plural(years, "year")} old${today.getTime() === had(today.getFullYear()).getTime() ? ", and it's their birthday" : ""}.`); say(`That's ${plural(daysBetween(born, today), "day")}, and it was a ${WEEKDAYS[born.getDay()]}.`); say(`They turn ${next.getFullYear() - born.getFullYear()} on ${full(next)}, ${away(next)}.`); hint();
  }
  function hint() { offer("What's On My Calendar", "Home/What's on", "what's on my calendar this week"); offer("What's Due", "Home/Coming up", "what's due in the next 2 weeks"); offer("My Next Payday", "Paycheck Calculator/Paychecks", "when is my next paycheck"); }

  return { understood, text: lines.slice(0, 6), cards: [], offers: offers.slice(0, 4), figures, ...(ask ? { ask } : {}) };
}
