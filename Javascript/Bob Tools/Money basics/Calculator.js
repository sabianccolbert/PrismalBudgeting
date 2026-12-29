// Plain math in a question's own words: a sum, a percent, a tip, a price with its tax or its discount, a bill split, what a
// small cost comes to over a year, the better deal of two sizes, rounding, an average, and an APR as an APY or back.
// (See Bob/Budget.js for what a tool is given and gives back. details.digits is the question with its numbers as digits.)

const DAYS = { day: 365, workday: 260, week: 52, paycheck: 26, month: 12, year: 1 }, NUMBER = String.raw`\$?-?\d[\d,]*(?:\.\d+)?|\$?\.\d+`;
const HOW_MANY = String.raw`(?:oz|ounces?|lbs?|pounds?|g|grams?|kg|ml|liters?|l|cups?|gallons?|quarts?|pints?|ct|count|packs?|pieces?|rolls?|sheets?|feet|ft|items?|servings?|bags?|cans?|bottles?|diapers?|pods?|loads?|eggs?)`;

export function run(details, { way, asked, read, found = {} }) {
  const said = asked.toLowerCase().replace(/\u2019/g, "'"), text = (details.digits || said).replace(/,(?=\d{3}\b)/g, ""), { list, plural, cents } = read, work = found.knows?.figures || {};
  const lines = [], cards = [], offers = [], figures = {};
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  const offer = (says, asks, to = "Money basics/Calculator") => { if (asks !== said && !offers.some(one => one.says === says)) offers.push({ says, way: to, asks }); };
  const order = details.order || [], sums = order.filter(one => one.kind === "money" || one.kind === "number").map(one => one.value), percents = order.filter(one => one.kind === "percent").map(one => one.value), value = (words) => Number(words.replace(/[$,]/g, ""));
  // (Money when the question's about money; a plain number has no more places than it needs)
  const isMoney = order.some(one => one.kind === "money") || /\b(tips?|tax|price|costs?|pay|bill|dinner|lunch|owe|paycheck|rent|discount|sale|off|spend|save|dollars?|bucks|budget|left over|total)\b/.test(said), plain = (number) => String(+number.toFixed(Math.abs(number) < 1 ? 6 : 4)).replace(/^(-?\d+)/, whole => Number(whole).toLocaleString("en-US").replace(/^0$/, whole)), show = (number) => (isMoney ? read.money(number) : plain(number)), rate = (percent) => `${+percent.toFixed(3)}%`;
  let understood = "", ask = null;

  const ways = [rates, unitPrice, tip, priced, overTime, ofWhat, change, round, average, percentOf, split, sum];
  if (!ways.some(one => one() !== false)) {
    understood = "Some math"; ask = { says: "What should I work out?" }; say("I can do sums, percents, tips, tax, discounts, and splits. Say it like \"15% of 85\", \"240 split 3 ways\", or \"20% off 60\".");
  }
  if (way.endsWith("Calculator")) { offer("A Tip", "20% tip on 60 split 2 ways"); offer("A Discount", "25% off 80"); offer("Cost Over A Year", "5 dollars a day for a year"); offer("Better Deal", "12 oz for 3.50 or 16 oz for 4.25"); } else { offer("The Other Way", figures.apy ? `what is ${rate(figures.apy)} apy as apr` : "what is 5% apr as apy"); offer("What It Grows To", "what does 1000 grow to at 5% in 10 years", "Money basics/Growth"); }

  // An APR as an APY, or back
  function rates() {
    if (!/\b(apr|apy|compound\w*)\b/.test(said) && !way.endsWith("APR and APY")) return false;
    const often = [[/\b(daily|every day|each day)\b/, 365, "daily"], [/\b(weekly|every week)\b/, 52, "weekly"], [/\b(quarterly|every (quarter|3 months))\b/, 4, "every quarter"], [/\b(yearly|annually|once a year)\b/, 1, "once a year"], [/\b(monthly|every month)\b/, 12, "monthly"]].find(([words]) => words.test(said)), [, times, words] = often || [null, 12, "monthly"];
    if (!percents.length) { understood = "APR and APY"; ask = { says: "What's the rate?" }; const one = work.apy({ rate: 5, times }).rate; figures.apy = one; say("APY counts the interest on interest, and APR doesn't, so the APY of a rate is a little higher."); say(`A ${rate(5)} APR added ${words} is a ${rate(one)} APY, for example.`); return true; }
    const at = percents[0], is = (number, word) => new RegExp(`(^|[^\\d.])${number} ?(%|percent)? ${word}\\b`).test(said), back = (is(at, "apy") || /\bapy (is|of|at|to)\b/.test(said) || /\b(to|as|into|in) (an? )?apr\b/.test(said)) && !is(at, "apr") && !/\b(to|as|into|in) (an? )?apy\b/.test(said), one = back ? work.apr({ rate: at, times }).rate : work.apy({ rate: at, times }).rate;
    understood = `${rate(at)} ${back ? "APY as an APR" : "APR as an APY"}, with interest added ${words}`; Object.assign(figures, back ? { apr: one } : { apy: one }); say(`A ${rate(at)} ${back ? "APY is" : "APR is"} a ${rate(one)} ${back ? "APR" : "APY"} when interest is added ${words}.`);
    if (percents.length > 1) { const other = percents[1], isApy = is(other, "apy"), real = isApy ? other : work.apy({ rate: other, times }).rate, mine = back ? at : one; figures.other = real; say(`The other, ${rate(other)} ${isApy ? "APY" : "APR"}, comes to ${rate(real)} APY, so the ${mine === real ? "two are the same" : `${mine > real ? "first" : "second"} is higher`}.`); }
    const every = [365, 12, 1].map(count => (back ? work.apr({ rate: at, times: count }).rate : work.apy({ rate: at, times: count }).rate)); say(`Added daily it would be ${rate(every[0])}, monthly ${rate(every[1])}, and once a year ${rate(every[2])}.`); say(`On ${read.money(1000)}, that's ${read.money(1000 * (back ? at : one) / 100)} of interest in a year.`);
    return true;
  }
  // 12 oz for 3.50 or 16 oz for 4.25
  function unitPrice() {
    const some = [...text.matchAll(new RegExp(`(${NUMBER})(?: |-)?${HOW_MANY}\\b[^\\d$]{0,30}?(${NUMBER})`, "g"))].map(one => ({ many: value(one[1]), price: value(one[2]) })), turned = some.length < 2 ? [...text.matchAll(new RegExp(`(\\$?${NUMBER}) (?:for|per) (?:an? )?(${NUMBER}) ?${HOW_MANY}?\\b`, "g"))].map(one => ({ price: value(one[1]), many: value(one[2]) })) : [], both = some.length > 1 ? some : turned;
    if (both.length < 2 || both.some(one => !(one.many > 0) || !(one.price > 0))) return false;
    const [a, b] = both, each = (one) => one.price / one.many, unit = (one) => (each(one) < 1 ? `${+(each(one) * 100).toFixed(1)} cents` : read.money(each(one))), best = each(a) <= each(b) ? a : b, other = best === a ? b : a; understood = `${plain(a.many)} for ${read.money(a.price)}, or ${plain(b.many)} for ${read.money(b.price)}`; Object.assign(figures, { first: each(a), second: each(b) });
    if (Math.abs(each(a) - each(b)) < 0.00001) say(`They cost the same: ${unit(a)} each.`); else { say(`${plain(best.many)} for ${read.money(best.price)} is the better deal, at ${unit(best)} each.`); say(`The other is ${unit(other)} each, ${Math.round((each(other) / each(best) - 1) * 100)}% more.`); say("That's only true if you'll use all of it."); }
    return true;
  }
  function people() { const one = /(\d+)(?: |-)(?:ways?|people|friends|of us|persons?|roommates|kids)\b/.exec(text) || /\b(?:split|divided?|shared?)\b[^\d]{0,24}\d[\d.]* ?(?:by|between|among|with|into) (\d+)\b/.exec(text) || /\b(?:split|divided?|shared?)(?: it| that| this)? (?:by|between|among|with|into) (\d+)\b/.exec(text), many = one ? Number(one[1]) : 1; return many > 1 && many <= 100 ? many : 1; }
  function tip() {
    if (!/\b(tips?|tipping|gratuity)\b/.test(said)) return false; const many = people(), bill = Math.max(0, ...sums.filter(one => one !== many || sums.length === 1)); if (!bill) { understood = "A tip"; ask = { says: "How much was the bill?" }; say(`A tip is the bill times its percent. On ${read.money(50)}, 15% is ${read.money(7.5)}, 18% is ${read.money(9)}, and 20% is ${read.money(10)}.`); return true; }
    const at = percents.find(one => one <= 100) ?? 20, one = cents(bill * at / 100), total = cents(bill + one); understood = `A ${rate(at)} tip on ${read.money(bill)}${many > 1 ? `, split ${many} ways` : ""}`; Object.assign(figures, { tip: one, total });
    say(`The tip is ${read.money(one)}, for ${read.money(total)} in all.`); if (many > 1) { figures.each = total / many; say(`Split ${many} ways, that's ${read.money(total / many)} each.`); } const others = [15, 18, 20, 25].filter(other => other !== at).slice(0, 3); say(`${list(others.map(other => `${other}% would be ${read.money(bill * other / 100)}`))}.`); return true;
  }
  // A price with its discount, its tax, or both
  function priced() {
    const off = /(\d[\d.]*)% ?(off|discount|less|markdown|sale|coupon|cheaper)\b|\b(discount|off|markdown)( of)? (\d[\d.]*)%/.exec(text), tax = /(\d[\d.]*)% ?(sales )?tax\b|\btax( rate)?( is| of| at)? (\d[\d.]*)%/.exec(text), price = Math.max(0, ...sums); if ((!off && !tax) || !price) return false;
    const less = off ? Number(off[1] || off[5]) : 0, more = tax ? Number(tax[1] || tax[5]) : 0, saved = cents(price * less / 100), left = cents(price - saved), added = cents(left * more / 100); Object.assign(figures, { total: cents(left + added), saved, tax: added });
    understood = `${read.money(price)}${off ? ` with ${rate(less)} off` : ""}${tax ? `${off ? ", and" : " with"} ${rate(more)} tax` : ""}`; if (off) say(`${rate(less)} off is ${read.money(saved)} less, so it's ${read.money(left)}.`); if (tax) say(`The tax is ${read.money(added)}, for ${read.money(left + added)} in all.`); const many = people(); if (many > 1) say(`Split ${many} ways, that's ${read.money((left + added) / many)} each.`); return true;
  }
  // $5 a day, over a year
  function overTime() {
    const one = new RegExp(`(${NUMBER})[^\\d]{0,24}?\\b(?:a|per|every|each|/) ?(workday|work day|day|week|month|paycheck)\\b|(${NUMBER}) (daily|weekly|monthly)\\b`).exec(text), length = order.find(item => item.kind === "length"); if (!one || (!length && !/\b(year|yearly|annual\w*|add(s)? up|over time|month|total|come to)\b/.test(said))) return false;
    const unit = (one[2] || { daily: "day", weekly: "week", monthly: "month" }[one[4]]).replace("work day", "workday"), each = value(one[1] || one[3]), times = /\b(twice|two times|2 times)\b/.test(said) ? 2 : 1, year = each * times * DAYS[unit]; if (length && length.unit === unit && length.value === 1) return false;
    understood = `${read.money(each)}${times > 1 ? " twice" : ""} a ${unit}`; figures.year = year; const over = length ? length.value * { day: 1 / 365, week: 1 / 52, month: 1 / 12, year: 1 }[length.unit] : 1; figures.total = year * over; say(`${over === 1 ? "In a year" : `Over ${plural(length.value, length.unit)}`} that's ${read.money(year * over)}.`); say(`It's about ${read.money(year / 12)} a month, or ${read.money(year / 52)} a week.`); if (over === 1) say(`Over 5 years it's ${read.money(year * 5)}.`); offer("What It'd Grow To", `what does ${Math.max(1, Math.round(year / 12))} a month grow to at 5% in 5 years`, "Money basics/Growth"); return true;
  }
  // 50 is what percent of 200
  function ofWhat() {
    const one = new RegExp(`(${NUMBER}) (?:is|are|was) (?:what|which|how many|how much) ?(?:percent|percentage|%)(?: is| of)*? (?:of )?(${NUMBER})`).exec(text) || null, two = one ? null : new RegExp(`(?:what|which) (?:percent|percentage|%)(?: is)? of (${NUMBER}) (?:is|are|was) (${NUMBER})`).exec(text), three = one || two ? null : new RegExp(`(?:what|which) (?:percent|percentage|%) (?:is|are) (${NUMBER}) (?:out )?of (${NUMBER})|(${NUMBER}) out of (${NUMBER})`).exec(text);
    const part = one ? value(one[1]) : two ? value(two[2]) : three ? value(three[1] || three[3]) : null, whole = one ? value(one[2]) : two ? value(two[1]) : three ? value(three[2] || three[4]) : 0; if (part === null || !whole) return false; figures.percent = part / whole * 100; understood = `${show(part)} out of ${show(whole)}`; say(`${show(part)} is ${+(part / whole * 100).toFixed(2)}% of ${show(whole)}.`); return true;
  }
  function change() {
    const one = new RegExp(`(?:went|goes|going|increase[ds]?|decrease[ds]?|change[ds]?|raise|rose|up|down|jump(?:ed)?)[^\\d$]{0,20}from (${NUMBER}) to (?:\\$)?(${NUMBER})`).exec(text) || (/\b(percent|percentage|%) (change|increase|decrease|difference|raise)\b/.test(text) && new RegExp(`(${NUMBER}) (?:to|and) (${NUMBER})`).exec(text)); if (!one) return false; const from = value(one[1]), to = value(one[2]); if (!from) return false;
    figures.percent = (to - from) / from * 100; understood = `From ${show(from)} to ${show(to)}`; say(`That's ${+Math.abs(figures.percent).toFixed(2)}% ${to >= from ? "more" : "less"}: ${show(Math.abs(to - from))} ${to >= from ? "up" : "down"}.`); return true;
  }
  function round() {
    if (!/\bround(ed|ing)?\b/.test(said) || sums.length !== 1 && !/\bnearest\b/.test(said) || percents.length || /[+*/]|\b(plus|minus|times|divided|trip)\b/.test(text)) return false; const [first] = sums, to = /\b(ten|10)s?\b/.test(said.replace(String(first), "")) ? 10 : /\bhundreds?\b|\b100\b/.test(said.replace(String(first), "")) ? 100 : /\bthousands?\b/.test(said) ? 1000 : /\b(cent|penny|hundredth)\b/.test(said) ? 0.01 : 1, done = /\bup\b/.test(said) ? Math.ceil(first / to - 1e-9) * to : /\bdown\b/.test(said) ? Math.floor(first / to + 1e-9) * to : Math.round(first / to + 1e-9) * to; if (first === undefined) return false;
    figures.result = done; understood = `${show(first)}, rounded`; say(`${show(first)} rounded ${/\bup\b/.test(said) ? "up " : /\bdown\b/.test(said) ? "down " : ""}to the ${/\b(up|down)\b/.test(said) ? "next" : "nearest"} ${to === 1 ? (isMoney ? "dollar" : "whole number") : to === 0.01 ? "cent" : to.toLocaleString("en-US")} is ${show(done)}.`); return true;
  }
  function average() { if (!/\b(average|mean)\b/.test(said) || sums.length < 2) return false; const all = sums.reduce((total, one) => total + one, 0); figures.result = all / sums.length; understood = `The average of ${list(sums.slice(0, 6).map(show))}`; say(`It's ${show(all / sums.length)}: ${show(all)} in all, divided by ${sums.length}.`); return true; }
  // 15% of 85, and half of 90
  function percentOf() {
    const one = new RegExp(`(\\d[\\d.]*)% (?:of|from|on)(?: (?:my|our|the|a|an|that))?(?: [a-z]+){0,3}? ?(${NUMBER})`).exec(text), half = one ? null : new RegExp(`\\b(half|a third|a quarter|a fourth|a fifth|a tenth|double|twice|triple) (?:of )?(?:my |our |the |a )?(?:[a-z]+ ){0,2}?(${NUMBER})`).exec(text);
    if (!one && !half && percents.length === 1 && sums.length === 1 && !/[+*/]|\b(plus|minus|times|divided)\b/.test(text)) { return told(percents[0], sums[0]); } if (!one && !half) return false; if (one) return told(Number(one[1]), value(one[2]));
    const by = { half: 1 / 2, "a third": 1 / 3, "a quarter": 1 / 4, "a fourth": 1 / 4, "a fifth": 1 / 5, "a tenth": 1 / 10, double: 2, twice: 2, triple: 3 }[half[1]], whole = value(half[2]); figures.result = whole * by; understood = `${half[1].replace(/^./, letter => letter.toUpperCase())}${by < 1 ? " of" : ""} ${show(whole)}`; say(`It's ${show(whole * by)}.`); return true;
    function told(at, whole2) { figures.result = whole2 * at / 100; understood = `${rate(at)} of ${show(whole2)}`; say(`${rate(at)} of ${show(whole2)} is ${show(whole2 * at / 100)}.`); say(`Taking it off leaves ${show(whole2 * (1 - at / 100))}, and adding it on makes ${show(whole2 * (1 + at / 100))}.`); return true; }
  }
  function split() { const many = people(); if (many < 2 || !/\b(split\w*|divided? (between|among|by|up)|shared?|ways|each)\b/.test(said) || /[+*]|\b(plus|minus|times)\b/.test(text)) return false; const rest = sums.filter((one, at) => one !== many || sums.indexOf(one) !== at), all = rest.reduce((total, one) => total + one, 0); if (!all) return false; figures.each = all / many; understood = `${show(all)} split ${many} ways`; say(`That's ${show(all / many)} each.`); if (rest.length > 1) say(`That's from ${list(rest.map(show))}, ${show(all)} in all.`); return true; }

  // A sum, however it's said: words for signs, then the usual order (times and divided before plus and minus)
  function sum() {
    let math = ` ${text} `.replace(/\$|\.(?!\d)/g, "").replace(/\bwhat'?s?\b|\bequals?\b|=|\?/g, " ").replace(/(\d)% ?of\b/g, "$1 * 0.01 * ").replace(/(\d)%/g, "$1 * 0.01").replace(/\b(plus|added to|and then add|add)\b/g, "+").replace(/\b(minus|minsu|less|take away|subtract(ed)?( by)?|after|leave[s]?)\b/g, "-").replace(/\b(times|multiplied by|multiply by)\b/g, "*").replace(/([\d)] ?)[x\u00d7](?= ?[\d(])/g, "$1*").replace(/\b(divided by|divide by|over|into)\b|\u00f7/g, "/").replace(/\bsquared\b/g, "* itself").replace(/(\d)(?=\()/g, "$1 *");
    if (/\bitself\b/.test(math)) math = math.replace(/(\d[\d.]*) \* itself/g, "$1 * $1");
    // (With "subtract 5 from 20", it's the other way around)
    const from = /\b(subtract|take)\b/.test(text) && new RegExp(`(${NUMBER}) (?:away )?from (${NUMBER})`).exec(text); if (from) math = `${value(from[2])} - ${value(from[1])}`;
    const those = [...math.matchAll(/[\d.()+\-*/\s]*\d[\d.()+\-*/\s]*/g)].map(one => one[0].replace(/^[\s*/+]+|[\s*/+\-(]+$/g, "")).filter(one => /\d\)*\s*[+\-*/]/.test(one)).sort((a, b) => b.length - a.length); let expression = those[0];
    // (Amounts added up with an "and" between them, and what's left after some)
    if (!expression && sums.length > 1 && /\b(add(ed)?( up)?|total|altogether|together|in all|sum|combined|plus|and)\b/.test(said)) expression = sums.join(" + "); if (!expression && sums.length > 1 && /\b(left|remaining|left over|difference)\b/.test(said)) expression = [Math.max(...sums), ...sums.filter(one => one !== Math.max(...sums))].join(" - "); if (!expression) return false;
    const done = solve(expression); if (done === null || !Number.isFinite(done)) { understood = "Some math"; say(/\/ ?0(?![\d.])/.test(expression) ? "Nothing can be divided by zero." : "I couldn't read that sum. Try it with signs, like \"(12 + 8) x 3\"."); return true; }
    figures.result = done; understood = expression.replace(/\s+/g, " ").replace(/\*/g, "x").replace(/\( /g, "(").replace(/ \)/g, ")").trim(); say(`It's ${show(done)}.`); return true;
  }
  function solve(expression) {
    const parts = expression.match(/\d+(?:\.\d+)?|\.\d+|[()+\-*/]/g) || []; let at = 0;
    const plus = () => { let total = by(); while (parts[at] === "+" || parts[at] === "-") { const sign = parts[at++], next = by(); if (next === null || total === null) return null; total = sign === "+" ? total + next : total - next; } return total; };
    const by = () => { let total = one(); while (parts[at] === "*" || parts[at] === "/") { const sign = parts[at++], next = one(); if (next === null || total === null) return null; total = sign === "*" ? total * next : total / next; } return total; };
    const one = () => { if (parts[at] === "-") { at++; const next = one(); return next === null ? null : -next; } if (parts[at] === "(") { at++; const inside = plus(); if (parts[at] === ")") at++; return inside; } const next = Number(parts[at++]); return Number.isFinite(next) ? next : null; };
    const total = plus(); return at < parts.length ? null : total === null ? null : +total.toPrecision(14);
  }

  return { understood, text: lines.slice(0, 6), cards, offers: offers.slice(0, 4), figures, ...(ask ? { ask } : {}) };
}
