// The details in a question to Ask Bob, which his sentence model can't pull out: days and periods, amounts, percents,
// lengths of time, how often, what to leave out, a "not", the person's own names, and the words the question is about.
// Everything here is found by rule, reads only what it's given, and changes nothing.
//   const reader = details({ stem, oneOff, isWord, isKeyword }, budget);   (Matcher.js's, and whether a word is a real one, and
//                                                                           one of his keywords)
//   reader.read("coffee last month, not counting the 5th", { lean: "past", beside: "" })
//     { dates, money, percents, numbers, lengths, count, every, out, not, names, own, words, status, state, year, order, digits }
//   reader.only("what about last month?")   whether it's nothing but details, so it changes the last question
//   reader.follow("coffee this month", "what about last month?")
//     the last question with that changed in it, to be read like any other: "coffee last month"
//   reader.nameless("how is Chase doing")   a question as it may leave the device: "how is {account} doing"
//   clean(text)                             the question as the model reads it: emoji as words, plain quotes
//   privateDetails(text), masked(text)      a card, account, or Social Security number, or a password, typed by mistake
// budget: everything about the person that's needed, all of it optional but today:
//   today      "YYYY-MM-DD", the budget's day
//   holidays   [{ day, title }], as Holidays.between gives them, for the years around it
//   paydays    ["YYYY-MM-DD"], the last one or two and the next few
//   names      [{ name, kind, next, last }]: entries, recurring entries, goals, accounts, wavelengths, gems, and crystals
//              (next and last: the day it comes next and the last one it came, "YYYY-MM-DD", when they're known)
//   states     { TX: "Texas" }, instead of the United States' (STATES)
// A date found is { from, to, said, out }, both ends counted. Either end is null when the question leaves it open ("after
// Friday"), and the tool decides what that means. lean says which way a day with no year goes: "past" (the last one, this
// one included) or "ahead" (the next one); with neither, the question's own tense says, or else the past.
// order is every amount, percent, number, and length again, as they come: { kind, value, unit, before, after }, with the few
// words on each side, so a calculator knows a payment ("paying 200 a month") from what's owed. digits is the question with
// each of them in digits ("fifteen percent of two hundred" is "15% of 200").
// beside is what was said around the request (Listen.js). A detail the request has none of comes from there: "it's 900" gives
// "can I afford it" its amount.
// It imports nothing, for the same reason as Matcher.js.

const DAY = 86400000;
const STATES = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas",
  KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York",
  NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming"
};
const iso = (time) => new Date(time).toISOString().slice(0, 10);
const timeOf = (day) => Date.parse(`${day}T00:00:00Z`);
const on = (year, month, day) => Date.UTC(year, month - 1, day);
const partsOf = (time) => { const date = new Date(time); return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(), weekday: date.getUTCDay() }; };
const daysIn = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();
const isDay = (year, month, day) => month >= 1 && month <= 12 && day >= 1 && day <= daysIn(year, month);
// The same day so many months away (the month's last day when it has no such day)
function monthsAway(time, months) {
  const { year, month, day } = partsOf(time), first = partsOf(on(year, month + months, 1));
  return on(first.year, first.month, Math.min(day, daysIn(first.year, first.month)));
}
const away = (time, unit, many) => unit === "day" ? time + many * DAY : unit === "week" ? time + 7 * many * DAY : monthsAway(time, many * { month: 1, quarter: 3, year: 12 }[unit]);

// ---- The words it knows ----

const wordList = (text) => new Map(text.split(" ").map((word, at) => [word, at]));
const MONTHS = new Map("january february march april may june july august september october november december".split(" ").flatMap((name, at) => [[name, at + 1], [name.slice(0, 3), at + 1]]).concat([["sept", 9], ["febuary", 2], ["feburary", 2], ["janurary", 1], ["septemeber", 9], ["setpember", 9], ["ocotber", 10], ["novemeber", 11], ["decemeber", 12], ["agust", 8], ["augest", 8], ["apirl", 4]]));
const WEEKDAYS = new Map("sunday monday tuesday wednesday thursday friday saturday".split(" ").flatMap((name, at) => [[name, at], [name.slice(0, 3), at]]).concat([["tues", 2], ["weds", 3], ["thur", 4], ["thurs", 4], ["wensday", 3], ["wednsday", 3], ["thrusday", 4], ["firday", 5], ["saterday", 6], ["satruday", 6], ["tuesay", 2]]));
const UNITS = new Map([["day", "day days"], ["week", "week weeks wk wks"], ["month", "month months mo mos mth mths mnth mnths"], ["quarter", "quarter quarters qtr"], ["year", "year years yr yrs"]].flatMap(([unit, words]) => words.split(" ").map(word => [word, unit])));
const SEASONS = new Map([["spring", 3], ["summer", 6], ["fall", 9], ["autumn", 9], ["winter", 12]]);
const TODAY = new Map([["today", 0], ["todays", 0], ["tonight", 0], ["tonite", 0], ["2day", 0], ["tomorrow", 1], ["tomorrows", 1], ["tomorow", 1], ["tommorow", 1], ["tommorrow", 1], ["tomorro", 1], ["tmrw", 1], ["tmr", 1], ["tmw", 1], ["yesterday", -1], ["yesterdays", -1], ["yesturday", -1], ["yesteday", -1]]);
const SMALL = wordList("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen");
const TENS = new Map([["twenty", 20], ["thirty", 30], ["forty", 40], ["fourty", 40], ["fifty", 50], ["sixty", 60], ["seventy", 70], ["eighty", 80], ["ninety", 90], ["ninty", 90]]);
const SCALES = new Map([["hundred", 100], ["thousand", 1000], ["grand", 1000], ["k", 1000], ["million", 1000000], ["mil", 1000000]]);
const ORDINALS = wordList("zeroth first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth");
ORDINALS.set("twentieth", 20);
ORDINALS.set("thirtieth", 30);
const MONEY = /^(dollars?|bucks?|usd|dollas?)$/, PERCENT = /^(%|percent|pct|apr|apy|percents|precent)$/;

const NEXT = /^(next|coming|upcoming|following|nxt)$/, LAST = /^(last|past|previous|prior|lst|lsat|alst)$/, THIS = /^(this|current|ths|thsi|tihs)$/;
// The calendar's words a slip of the fingers is put right to ("last mnoth")
// (Merch isn't March)
const CALENDAR = "this last next week weeks month months quarter year years weekend today tonight tomorrow yesterday january february march april june july august september october november december sunday monday tuesday wednesday thursday friday saturday summer winter spring autumn since until before between beginning".split(" ");
const UNTIL = /^(until|untill|till|til|through|thru|throughout)$/;
const TO = /^(to|until|untill|till|til|through|thru|-)$/;
// Words that come before a day or a month, so "may" and "march" and "sat" there are dates
const DATEY = /^(compare|compares|comparing|in|of|since|for|from|to|through|thru|until|till|til|by|during|before|after|last|next|this|past|around|early|mid|late|and|or|vs|versus|than|between|back|on|about|except|besides|without|excluding|minus|counting|previous|coming|the|every|each|over|-|,)$/;
const PAST = /\b(did|was|were|spent|had|paid|made|got|went|came|cost me|earned|bought|have (i|we)|has|ago|back in|since|used to|were there|so far)\b/;
const AHEAD = /\b(will|wont|gonna|going to|coming|upcoming|due|ahead|be (able|okay|ok|left)|can (i|we)|when (is|are|do|does)|whens|by|until|till|til|next|left to|still)\b/;

const EMOJI = new Map([["\u{1F44B}", "hi"], ["\u{1F44D}", "thanks"], ["\u{1F64F}", "thanks"], ["\u2764", "thanks"], ["\u{1F60A}", ""], ["\u2757", "regular"], ["\u2716", "hidden"], ["\u2B55", "transfer"], ["\u2714", "recurring"], ["\u{1F4B0}", "money"], ["\u{1F4B8}", "money"], ["\u{1F4B5}", "money"], ["\u{1F4C5}", "calendar"], ["\u{1F4C6}", "calendar"], ["\u{1F697}", "car"], ["\u{1F3E0}", "house"], ["\u2615", "coffee"], ["\u{1F355}", "pizza"], ["\u{1F6D2}", "groceries"], ["\u26FD", "gas"], ["\u{1F381}", "gift"], ["\u2753", "?"], ["\u2795", "add"], ["\u{1F50E}", "search"], ["\u{1F50D}", "search"]]);

// The question as the model and the finders read it. Nothing but punctuation comes back empty
export function clean(text) {
  const plain = String(text).normalize("NFKC").replace(/[\u2018\u2019\u201B\u2032]/g, "'").replace(/[\u201C\u201D\u2033]/g, "\"").replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}]/gu, one => EMOJI.has(one) ? ` ${EMOJI.get(one)} ` : /[\u00A9\u00AE\u2122]/.test(one) ? "" : " ")
    .replace(/[\p{Cc}\p{Cf}\uFE00-\uFE0F\u{1F3FB}-\u{1F3FF}\u20E3]+/gu, one => /\s/.test(one) ? " " : "").replace(/\s+/g, " ").trim();
  return /[\p{L}\p{N}]/u.test(plain) ? plain : "";
}

// ---- Private details typed by mistake ----

// Whether a card number's digits add up the way every card's do
function isCard(digits) {
  let sum = 0;
  [...digits].reverse().forEach((digit, at) => { const twice = Number(digit) * (at % 2 ? 2 : 1); sum += twice > 9 ? twice - 9 : twice; });
  return digits.length >= 13 && digits.length <= 19 && sum % 10 === 0 && !/^(\d)\1+$/.test(digits);
}

// [{ kind: "card" | "social" | "account" | "password", at: [from, to] }], where at is only the private part
export function privateDetails(text) {
  const found = [], add = (kind, from, to) => { if (!found.some(one => from < one.at[1] && to > one.at[0])) found.push({ kind, at: [from, to] }); };
  for (const one of text.matchAll(/\d(?:[ -]?\d){12,18}(?!\d)/g)) if (isCard(one[0].replace(/\D/g, ""))) add("card", one.index, one.index + one[0].length);
  for (const one of text.matchAll(/(?:^|[^\d-])(\d{3}[- ]\d{2}[- ]\d{4})(?![\d-])/g)) add("social", one.index + one[0].length - one[1].length, one.index + one[0].length);
  for (const one of text.matchAll(/\b(?:ssn|social(?: security)?(?: number| #)?)\D{0,8}(\d{9})(?!\d)/gi)) add("social", one.index + one[0].length - one[1].length, one.index + one[0].length);
  for (const one of text.matchAll(/\b(?:account|acct|routing|card)\b\.?(?: ?(?:number|num|no\.?|#))?(?: is|:| =|'s)? ?#?(\d(?:[ -]?\d){5,16})(?!\d)/gi)) add("account", one.index + one[0].length - one[1].length, one.index + one[0].length);
  // (A password after "is" or a colon, or one that looks like nothing but a password: "how do I change my password" isn't)
  for (const one of text.matchAll(/\b(?:password|passcode|passwrd|pw|pin)\b(\s*(?:is|was|=|:)\s*|\s+)(\S+)/gi)) {
    const said = /[=:]|is|was/i.test(one[1]), word = one[2].replace(/[.,!?]+$/, "");
    if (word && (said ? !/^(wrong|incorrect|not|the|a|my|too|in|on|for|it|gone|lost|expired|broken|so|what|required|changed|saved)$/i.test(word) : /\d/.test(word) && /\D/.test(word) || /^\d{4,}$/.test(word))) {
      const from = one.index + one[0].length - one[2].length;
      add("password", from, from + word.length);
    }
  }
  return found.sort((a, b) => a.at[0] - b.at[0]);
}

// The text with those covered, digit by digit and letter by letter
export function masked(text) {
  let out = text;
  for (const { at: [from, to] } of privateDetails(text)) out = out.slice(0, from) + starred(out.slice(from, to)) + out.slice(to);
  return out;
}
const starred = (text) => text.replace(/[\p{L}\p{N}]/gu, "*");

// And with the ways to reach someone covered too, for a recipe that's shared: its notes can say who it's from
const EMAIL = /[^\s@<>(),;:]+@[^\s@<>(),;:]+\.[\p{L}]{2,}/gu, PHONE = /(^|[^\d.])(\+\d(?:[ .-]?\(?\d{1,8}\)?){2,6}|(?:1[ .-]?)?(?:\(\d{3}\) ?|\d{3}[ .-])\d{3}[ .-]\d{4})(?!\d)/g;
export const maskedToShare = (text) => masked(text).replace(EMAIL, starred).replace(PHONE, (one, before, number) => (number.replace(/\D/g, "").length > 7 ? before + starred(number) : one));

// ---- A question as words ----

const PIECE = /(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)|(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})(?!\d)|(\d{1,2})\/(\d{1,2})(?![\d/])|\d{1,3}(?:,\d{3})+(?:\.\d+)?(?!\d)|\d+(?:\.\d+)?|\.\d+|\p{L}{1,2}&\p{L}+|\p{L}+(?:'\p{L}+)*|[^\s\p{L}\p{N}]/gu;

// [{ word, raw, from, to, glued (no space before it), n (a number's value), date ({ year, month, day }) }]
function pieces(text) {
  const found = [];
  for (const one of text.matchAll(PIECE)) {
    const raw = one[0].toLowerCase(), item = { raw, word: raw.replace(/'s$/, "").replace(/'/g, ""), from: one.index, to: one.index + raw.length, glued: found.length > 0 && found[found.length - 1].to === one.index };
    if (one[1]) item.date = { year: Number(one[1]), month: Number(one[2]), day: Number(one[3]) };
    else if (one[4]) item.date = { year: Number(one[6]) + (one[6].length === 2 ? 2000 : 0), month: Number(one[4]), day: Number(one[5]) };
    else if (one[7]) item.date = { year: null, month: Number(one[7]), day: Number(one[8]) };
    else if (/^[\d.]/.test(raw) && /\d/.test(raw)) item.n = Number(raw.replace(/,/g, ""));
    if (item.date && !(item.date.day >= 1 && item.date.month >= 1 && item.date.month <= 12 && item.date.day <= daysIn(item.date.year || 2024, item.date.month))) { item.not = item.date; delete item.date; }
    found.push(item);
  }
  return found;
}

// The number at a piece: { value, end, ordinal, year (said as one: "twenty twenty six"), plain (digits), one }, or null.
// loose: "a" and "few" and "couple" count too
function numberAt(list, at, loose = true) {
  const word = (spot) => list[spot]?.word;
  const first = list[at];
  if (!first) return null;
  let end = at, value = null, plain = false;
  if (first.n !== undefined) {
    value = first.n;
    plain = true;
    end = at + 1;
    if (list[end]?.glued && /^(st|nd|rd|th)$/.test(word(end))) return { value, end: end + 1, ordinal: true, plain };
    // "2 1/2"
    const half = list[end]?.date;
    if (half && half.year === null && half.month < half.day && half.day <= 8 && !list[end].glued && UNITS.has(word(end + 1))) { value += half.month / half.day; end++; }
  } else if (loose && /^(a|an)$/.test(first.word) && /^(hundred|thousand|grand|million|mil|couple|few|dozen)$/.test(word(at + 1) || "")) {
    end = at + 1;
    value = 1;
  }
  if (loose && (first.word === "half" || (first.word === "a" && word(at + 1) === "half"))) {
    const scale = at + (first.word === "a" || word(at + 1) === "a" ? 2 : 1);
    return /^(million|mil|grand|thousand)$/.test(word(scale) || "") ? { value: SCALES.get(word(scale)) / 2, end: scale + 1 } : null;
  }
  const some = loose && { couple: 2, few: 3, dozen: 12 }[word(end)];
  if (some && (value === null || value === 1)) {
    value = some;
    end++;
    if (word(end) === "of") end++;
  }
  if (value === null) {
    // Spelled out
    let whole = 0, part = 0, any = false, last = "";
    for (;; end++) {
      const here = word(end);
      if (SMALL.has(here) && !/small|teen/.test(last)) {
        const small = SMALL.get(here);
        part += small;
        last = small < 10 ? "small" : "teen";
      } else if (here === "-" && last === "ten" && list[end].glued && (SMALL.get(word(end + 1)) < 10 || ORDINALS.get(word(end + 1)) < 10)) {
        continue;
      } else if (TENS.has(here) && last !== "ten") {
        // (Years, and "two fifty" for 250)
        if ((last === "teen" && part === 19) || last === "small") { part = part * 100 + TENS.get(here); if (last === "teen") last = "year"; else last = "ten"; } else { part += TENS.get(here); last = "ten"; }
        if (last === "year") { const more = SMALL.get(word(end + 1)); return { value: part + (more < 10 ? more : 0), end: end + 1 + (more < 10 ? 1 : 0), year: true }; }
      } else if (TENS.has(here) && part === 20) {
        const more = SMALL.get(word(end + 1));
        return { value: 2000 + TENS.get(here) + (more < 10 ? more : 0), end: end + 1 + (more < 10 ? 1 : 0), year: true };
      } else if (ORDINALS.has(here) && (!any || (last === "ten" && ORDINALS.get(here) < 10))) return { value: part + ORDINALS.get(here), end: end + 1, ordinal: true, bare: !any };
      else if (here === "hundred" && any && last !== "hundred") { part *= 100; last = "hundred"; } else if (/^(thousand|grand|k|million|mil)$/.test(here || "") && any) {
        whole += part * SCALES.get(here);
        part = 0;
        last = "thousand";
      } else if (here === "and" && /hundred|thousand/.test(last) && (SMALL.has(word(end + 1)) || TENS.has(word(end + 1)) || (word(end + 1) === "a" && word(end + 2) === "hundred"))) { if (word(end + 1) === "a") { part += 100; end += 2; last = "hundred"; } continue; } else if (here === "point" && any && SMALL.get(word(end + 1)) < 10) {
        let places = "";
        while (SMALL.get(word(end + 1)) < 10) places += SMALL.get(word(++end));
        part += Number(`0.${places}`);
        last = "point";
      } else break;
      any = true;
    }
    if (!any) return null;
    return { value: whole + part, end, one: end === at + 1 && first.word === "one" };
  }
  while (SCALES.has(word(end)) && (word(end) !== "k" || list[end].glued || plain)) {
    value *= SCALES.get(word(end));
    end++;
    // ("a hundred and fifty")
    const more = !plain && word(end) === "and" ? numberAt(list, end + 1, false) : !plain && (SMALL.has(word(end)) || TENS.has(word(end))) ? numberAt(list, end, false) : null;
    if (more && !more.ordinal && more.value < SCALES.get(list[more === null ? end : end - 1].word)) { value += more.value; end = more.end; }
  }
  if (plain && list[end]?.glued && word(end) === "m") { value *= 1000000; end++; }
  return { value: Math.round(value * 1e6) / 1e6, end, plain };
}

// "and a half" at a piece: 0.5 and where it ends, or nothing
const halfAt = (list, at) => list[at]?.word === "and" && /^(a|1)$/.test(list[at + 1]?.word || "") && list[at + 2]?.word === "half" ? at + 3 : 0;

// ---- The finders ----

// Words that say nothing about what a question is about, for words() below
const FRAME = new Set(("a an the of on for at to from in into with by as is are was were be been being am do does did done doing have has had having i im ive id ill me my mine we our ours us you your it its this that these those there here he she him her his they them their "
  + "how hows much many what whats when whens where wheres which who why whether can could would should will wont shall may might must let lets please pls plz thanks thank hey hi hello yo ok okay so well um uh umm uhh just really actually even still ever yet now then also too again only about around like got get gets getting gotten give gives show shows showing tell see look looking find finds search pull bring list lists want wanna need know wondering "
  + "spend spends spending spent pay pays paid paying cost costs costing costed buy bought purchase purchased drop dropped blow blown blew shell shelled fork forked went go goes going gone made make makes making earn earned earning receive received money cash dollars dollar bucks total totals totaled totalled sum amount amounts altogether overall combined all any anything everything every each entry entries transaction transactions charge charges charged record records recorded thing things stuff one ones time times "
  + "howd howm whend whyd whys whatd whatll wheres itll thatll theyll wed youd theyd thats theres heres ive weve theyve started starting keeps keep kept trying try higher lower bigger smaller happen happens happened total scheduled "
  + "far lately recently sofar bob compare compared compared comparing comparison versus vs than more less fewer up down out-of difference between same not no dont doesnt didnt havent hasnt hadnt isnt arent wasnt werent cant couldnt shouldnt wouldnt whered whod never if or and but plus put toward towards run ran racked rack whole entire period last next past previous current since until till through during before after over under per most least biggest largest highest smallest lowest cheapest littlest tiniest top average usually normally called named titled word words say says said containing "
  + "weird strange odd fishy sketchy unusual normal wrong right deal kinda sorta maybe probably possible possibly exactly basically honestly seriously literally roughly somehow though anyway anyways instead stop help ask think thought idea chance remember remind forgot forget lost track figure figured feel feels felt worried curious nervous sure").split(" "));
// Words that say what kind of thing it is, and nothing more when they're alone: "electric bill" is about something
const KIND = new Set("add payment payments bill bills deposit deposits income expense expenses balance budget calendar due coming paycheck paychecks purchases purchase savings category categories items item cost paid".split(" "));
const LEAVE = [["wasnt", "from"], ["isnt", "from"], ["werent", "from"], ["arent", "from"], ["not", "from"], ["not", "counting"], ["not", "including"], ["other", "than"], ["apart", "from"], ["aside", "from"], ["leaving", "out"], ["leave", "out"], ["but", "not"], ["outside", "of"], ["except", "for"], ["except"], ["besides"], ["without"], ["excluding"], ["exclude"], ["minus"], ["ignoring"], ["ignore"]];
const NOTS = /^(not|never|isnt|arent|wasnt|werent|dont|doesnt|didnt|havent|hasnt|hadnt|wont|wouldnt|cant|cannot|aint|unpaid)$/;
const STATUSES = [[/\b(married )?(filing |file )?separate(ly)?\b|\bmfs\b|\bmarried\b[^.?!]{0,20}\b(alone|on my own|by myself)\b/, "separate"], [/\bhead of (the )?house ?hold\b|\bhoh\b/, "head"], [/\b(qualifying )?(surviving spouse|widow(er)?)\b/, "widowed"], [/\b(married|joint(ly)?|mfj|my (husband|wife|spouse) and (i|me))\b/, "married"], [/(^\s*|[^\s\w']\s*|(^|[^\w'])(?!(every|each|a|my|one) )[\w']+ )single\b(?! (day|week|month|year|entry|thing|time|one|payment|bill|expense|penny|dollar))|\ba single (person|filer|adult|mom|dad|parent|man|woman|taxpayer)\b|\bunmarried\b|\bnot married\b/, "single"]];
// A state's two letters that are also words, so only capitals count
const WORDY = /^(in|or|me|hi|ok|oh|la|ma|pa|de|co|id|al|ar|mo|ms|mt|nd|ne|ct|va|ga|wa)$/;
// Words in a goal's or an account's name that many share, so they don't name one
const SHARED = new Set("a an the my our your new old for of to and fund funds goal goals account accounts acct savings saving save loan loans card cards payment payments bill bills bank money budget plan".split(" "));

export function details({ stem, oneOff, isWord = () => true, isKeyword = () => false }, { states = STATES, ...budget }) {
  const today = timeOf(budget.today), now = partsOf(today);
  const paydays = (budget.paydays || []).map(timeOf).sort((a, b) => a - b);
  const alike = (a, b) => a === b || stem(a) === stem(b) || (a.length > 4 && b.length > 4 && oneOff(a, b));

  // Each holiday's ways to be said, as words: its title, its title without "day" or a "jr", and its first letters when it has
  // three names or more
  let forms = null;
  const holidayForms = () => forms ||= (() => {
    const found = new Map();
    for (const title of new Set((budget.holidays || []).map(one => one.title))) {
      if (/\(/.test(title)) continue; // (The day off beside one that falls on a weekend)
      const words = title.toLowerCase().replace(/['\u2019.]/g, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
      const short = words.filter(word => !/^(day|jr|eve)$/.test(word)), core = /\beve$/.test(words.join(" ")) ? [...short, "eve"] : short;
      const ways = [words, core, words.filter(word => word !== "jr"), words.filter(word => word !== "day")];
      const alone = core.length === 1 && words.length > 1;
      if (alone) ways.splice(0, ways.length, words);
      if (alone) found.set(core[0], { words: core, title, alone });
      if (short.length > 2) ways.push([short.map(word => word[0]).join("")], [short.map(word => word[0]).join(""), "day"]);
      for (const way of ways) if (way.length && way.join("").length > 2 && !(way.length === 1 && /^(new|day)$/.test(way[0]))) found.set(way.join(" "), { words: way, title });
    }
    return [...found.values()].sort((a, b) => b.words.length - a.words.length);
  })();
  const holidayIn = (title, year) => (budget.holidays || []).filter(item => item.title === title && item.day.startsWith(`${year}-`)).map(item => timeOf(item.day))[0];

  // The names compiled once
  const names = (budget.names || []).map(({ name, kind, next, last }) => ({ name, kind, next, last, words: pieces(clean(name).toLowerCase()).map(one => one.word).filter(word => /[\p{L}\p{N}]/u.test(word)) })).filter(one => one.words.length);

  // A surer slip: a letter left out, typed twice, or swapped with the next ("mower" is a word of its own, not "lower")
  const slipped = (said, word) => oneOff(said, word) && (said.length < word.length || (said.length === word.length ? [...said].sort().join("") === [...word].sort().join("") : said.replace(/(.)\1/g, "$1") === word.replace(/(.)\1/g, "$1")));
  const ownWords = new Set(names.flatMap(one => one.words));

  // "I need to see", "the car needs tires": not the wavelength called Needs, nor "how much to save" what's called Savings
  function asking(list, at) {
    const here = list[at].word, was = list[at - 1]?.word || "", next = list[at + 1]?.word || "";
    if (/^(save|saves|saved)$/.test(here)) return true;
    if (here === "saving") return !/^(account|accounts|balance|fund)$/.test(next);
    if (/^(need|want)$/.test(here)) return !/^(my|our|the|on|for|in|under|over|and|or)$/.test(was) || /^(to|a|an|some|it)$/.test(next);
    return /^(needs|wants)$/.test(here) && (/^(to|a|an|some|new|more|it|me|us|help|fixed|fixing|replaced|replacing|repairs?|work|done|paid)$/.test(next) || /^(he|she|it|who|that|which|everyone|everybody)$/.test(was)
      // (Something of theirs needs something: "the car needs tires", but not "my total needs this month")
      || (/^(my|our|the|his|her)$/.test(list[at - 2]?.word || "") && !/^(total|usual|average|monthly|weekly|wavelength|wavelengths|biggest|whole|entire|other)$/.test(was) && /^\p{L}{3,}$/u.test(next) && !/^(this|last|next|and|for|than|versus|are|was|were|did|does|will|wavelength|wavelengths|spending|costs?|total|budget|left|percent|money|goal|goals|wants|needs|future|today|yesterday|tomorrow|now|since|until|before|after|from)$/.test(next)));
  }
  // Where a name is said in a question: the whole of it, or for things people own a few of, a word only it would have.
  // [{ name, kind, whole, at: [first piece, after the last] }], whole ones first
  function namesIn(list) {
    const found = [];
    for (const one of names) {
      for (let at = 0; at + one.words.length <= list.length; at++) {
        if (one.words.every((word, step) => alike(list[at + step].word, word)) && !(one.words.length === 1 && asking(list, at))) found.push({ name: one.name, kind: one.kind, whole: true, at: [at, at + one.words.length] });
      }
    }
    // (Not one inside a longer one's words. And "my rent payment" is the rent, even beside an entry titled Payment)
    const kindOnly = (one) => one.at[1] - one.at[0] === 1 && KIND.has(list[one.at[0]].word) && found.some(other => other.at[1] === one.at[0] && !KIND.has(list[other.at[1] - 1].word));
    const wholes = found.filter(one => !kindOnly(one) && !found.some(other => other !== one && other.at[0] <= one.at[0] && other.at[1] >= one.at[1] && other.at[1] - other.at[0] > one.at[1] - one.at[0])).sort((a, b) => a.at[0] - b.at[0]);
    const parts = [];
    for (const one of names) {
      if (one.kind === "entry" || wholes.some(other => other.name === one.name)) continue;
      const own = one.words.filter(word => word.length > 2 && !SHARED.has(word));
      const at = list.findIndex((piece, spot) => own.some(word => alike(piece.word, word)) && !asking(list, spot) && !wholes.some(other => spot >= other.at[0] && spot < other.at[1]));
      if (at >= 0) parts.push({ name: one.name, kind: one.kind, whole: false, at: [at, at + 1] });
    }
    return [...wholes, ...parts];
  }

  // ---- Days and periods ----

  function datesIn(list, text, lean, named) {
    const word = (at) => list[at]?.word;
    const is = (at, ...words) => words.every((one, step) => word(at + step) === one);
    const plain = list.map(one => one.word).join(" ");
    const usual = lean || (AHEAD.test(plain) && !/\b(did|spent|was|were|made|paid|had|got|went)\b/.test(plain) ? "ahead" : "past");
    // One of many (every June, every 15th): the last one begun, or the next not over. near: { after } or { before }, for a
    // range's other end
    function choose(some, way, near) {
      const sorted = some.sort((a, b) => a.from - b.from);
      if (near?.after !== undefined) return sorted.find(one => one.from >= near.after) || null;
      if (near?.before !== undefined) return sorted.filter(one => one.from <= near.before).pop() || null;
      if (way === "ahead") return sorted.find(one => one.to >= today) || null;
      return sorted.filter(one => one.from <= today).pop() || null;
    }
    const yearsBy = (near) => { const middle = near ? partsOf(near.after ?? near.before).year : now.year; return Array.from({ length: 17 }, (none, at) => middle - 8 + at); };
    const day = (time, more = {}) => ({ from: time, to: time, kind: "day", ...more });
    const monthOf = (year, month) => ({ from: on(year, month, 1), to: on(year, month + 1, 0), kind: "month" });
    const weekOf = (time) => { const from = time - partsOf(time).weekday * DAY; return { from, to: from + 6 * DAY, kind: "week" }; };
    // The Saturday and Sunday nearest ahead of a day (or that it's in)
    const weekendOf = (time) => { const { weekday } = partsOf(time), from = time + (weekday === 0 ? -1 : 6 - weekday) * DAY; return { from, to: from + DAY, kind: "weekend" }; };
    const quarterOf = (year, quarter) => ({ from: on(year, quarter * 3 - 2, 1), to: on(year, quarter * 3 + 1, 0), kind: "quarter" });
    const yearOf = (year) => ({ from: on(year, 1, 1), to: on(year, 12, 31), kind: "year", year });
    function unitOf(unit, time) {
      const { year, month } = partsOf(time);
      return unit === "day" ? day(time) : unit === "week" ? weekOf(time) : unit === "weekend" ? weekendOf(time) : unit === "month" ? monthOf(year, month) : unit === "quarter" ? quarterOf(year, Math.ceil(month / 3)) : yearOf(year);
    }
    // The pay period a day so many periods away is in: from one payday to the day before the next
    function payPeriod(many) {
      const at = paydays.filter(time => time <= today).length - 1 + many;
      return paydays[at] === undefined || paydays[at + 1] === undefined ? { unknown: "payday" } : { from: paydays[at], to: paydays[at + 1] - DAY, kind: "period" };
    }

    // Something said every year (a month, a month and day, a holiday): of(year) gives it, or null in a year without it. A
    // year after it, or "last year", settles which
    function yearly(of, end, way, near, modifier) {
      let at = end;
      if (/^(of|in|,)$/.test(word(at) || "")) at++;
      const spoken = numberAt(list, at, false);
      let year = null;
      if (list[at]?.n >= 1900 && list[at].n < 2100 && Number.isInteger(list[at].n) && !MONEY.test(word(at + 1) || "")) { year = list[at].n; at++; } else if (spoken?.year) { year = spoken.value; at = spoken.end; } else if ((THIS.test(word(at) || "") || LAST.test(word(at) || "") || NEXT.test(word(at) || "")) && word(at + 1) === "year") {
        year = now.year + (LAST.test(word(at)) ? -1 : NEXT.test(word(at)) ? 1 : 0);
        at += 2;
      }
      const make = (one) => { const found = of(one); return found && { ...found, redo: make }; };
      if (year !== null) { const found = make(year); return found && { ...found, end: at, exact: true }; }
      const every = yearsBy(near).map(make).filter(Boolean);
      if (modifier === "last") return { ...every.filter(one => one.to < today).pop(), end, exact: true };
      if (modifier === "next") return { ...every.find(one => one.from > today), end, exact: true };
      if (modifier === "this") return { ...make(now.year), end, exact: true };
      const found = choose(every, way, near);
      return found && { ...found, end };
    }

    // A month's name here? ("may i", and "march on", aren't)
    function monthAt(at) {
      const here = word(at);
      if (!MONTHS.has(here)) return 0;
      const next = word(at + 1) || "", numbered = list[at + 1]?.n !== undefined || ORDINALS.has(next);
      if (here === "may" && /^(i|we|you|he|she|they|it|be|have|not|need|want|seem|as|or)$/.test(next)) return 0;
      if (here === "march" && /^(on|into|up|forward|the|madness)$/.test(next)) return 0;
      // (A loan's APR isn't April)
      if (here === "apr" && !numbered && !/^(in|since|from|to|until|till|by|next|late|early|mid|during|through|thru)$/.test(word(at - 1) || "")) return 0;
      if (/^(may|march|mar|dec|jan|sep)$/.test(here) && !(at === 0 || numbered || DATEY.test(word(at - 1)))) return 0;
      return MONTHS.get(here);
    }
    const weekdayAt = (at) => {
      const here = word(at);
      if (!WEEKDAYS.has(here)) return -1;
      if (/^(sat|sun|mon|wed)$/.test(here) && !(at === 0 ? !/^\p{L}/u.test(word(1) || "") || /^(and|or|to|through|night)$/.test(word(1)) : DATEY.test(word(at - 1)))) return -1;
      return WEEKDAYS.get(here);
    };
    // A day of the month here (15th, or 15 after "the" or a month): its number and end
    function dayNumberAt(at, bare = false) {
      const number = numberAt(list, at, false);
      if (!number || number.value < 1 || number.value > 31 || !Number.isInteger(number.value)) return null;
      if (!number.ordinal && !bare) return null;
      const next = word(number.end) || "";
      if (!number.ordinal && (UNITS.has(next) || MONEY.test(next) || PERCENT.test(next) || (list[number.end]?.glued && /^[\p{L}]/u.test(next)))) return null;
      return number;
    }

    // One day or period starting at this piece, or null. way: past or ahead; near: beside a range's other end
    function point(at, way, near) {
      let spot = at;
      while (/^(the|my|our|all|whole|entire|of)$/.test(word(spot) || "") && spot - at < 3) spot++;
      const here = word(spot) || "", next = word(spot + 1) || "", before = word(at - 1) || "";
      const theirs = spot > at;

      // "Friday 12/18", "Fri, December 18th", and "Friday the 18th" are one day, the one with a number
      if (WEEKDAYS.has(here)) {
        const after = spot + (next === "," ? 2 : 1), dated = list[after]?.date || monthAt(after) || (word(after) === "the" && dayNumberAt(after + 1)) ? point(after, way, near) : null;
        if (dated && dated.from !== null && dated.from === dated.to) return dated;
      }

      // 12/9, 12/9/26, 2026-12-09 (and "12-9" where a day would be)
      if (list[spot]?.date) {
        const { year, month, day: number } = list[spot].date;
        if (year === null && UNITS.has(next)) return null; // ("1/2 year")
        if (year !== null) return { ...day(on(year, month, number)), end: spot + 1, exact: true };
        return yearly(one => isDay(one, month, number) ? day(on(one, month, number)) : null, spot + 1, way, near);
      }
      if (list[spot]?.n && list[spot + 1]?.raw === "-" && list[spot + 2]?.n && list[spot + 1].glued && list[spot + 2].glued && !theirs && /^(on|since|by|before|after|until|till|from|to|through)$/.test(before)) {
        const month = list[spot].n, number = list[spot + 2].n;
        if (isDay(2024, month, number) && !UNITS.has(word(spot + 3)) && !PERCENT.test(word(spot + 3) || "")) return yearly(one => isDay(one, month, number) ? day(on(one, month, number)) : null, spot + 3, way, near);
      }

      if (is(spot, "day", "after", "tomorrow")) return { ...day(today + 2 * DAY), end: spot + 3 };
      if (is(spot, "day", "before", "yesterday")) return { ...day(today - 2 * DAY), end: spot + 3 };
      if (TODAY.has(here)) return { ...day(today + TODAY.get(here) * DAY), end: spot + 1 };
      if (here === "right" && next === "now") return { ...day(today), end: spot + 2 };
      if (here === "now" && /^(from|between|until|till|to|through|and)$/.test(before)) return { ...day(today), end: spot + 1 };
      if (/^(lately|recently)$/.test(here)) return { from: today - 29 * DAY, to: today, kind: "loose", end: spot + 1 };
      if (is(spot, "these", "days") || is(spot, "of", "late") || is(spot, "as", "of", "late")) return { from: today - 29 * DAY, to: today, kind: "loose", end: spot + (here === "as" ? 3 : 2) };
      if (here === "ytd" || is(spot, "year", "to", "date")) return { from: on(now.year, 1, 1), to: today, kind: "year", end: spot + (here === "ytd" ? 1 : 3) };
      if (here === "mtd" || is(spot, "month", "to", "date")) return { from: on(now.year, now.month, 1), to: today, kind: "month", end: spot + (here === "mtd" ? 1 : 3) };
      if (theirs && word(spot - 1) === "all" && here === "time") return { from: null, to: today, kind: "all", end: spot + 1 };

      // The end, start, or middle of something, and the rest of it
      const edge = edgeAt(spot, way, near);
      if (edge) return edge;
      const relative = relativeAt(at, way, near);
      if (relative) return relative;

      // A quarter by its number
      const quartered = /^q([1-4])$/.exec(here + (list[spot + 1]?.glued ? next : ""));
      const ordinal = numberAt(list, spot, false);
      if (quartered || (ordinal?.ordinal && ordinal.value <= 4 && word(ordinal.end) === "quarter")) {
        const quarter = quartered ? Number(quartered[1]) : ordinal.value;
        return yearly(one => quarterOf(one, quarter), quartered ? spot + (list[spot + 1]?.glued ? 2 : 1) : ordinal.end + 1, way, near);
      }

      // This, last, and next
      // ("These two weeks" and "these last 3 months" too)
      const these = here === "these" && numberAt(list, LAST.test(next || "") || NEXT.test(next || "") ? spot + 2 : spot + 1);
      let modifier = THIS.test(here) || (these && UNITS.has(word(these.end))) ? "this" : LAST.test(here) ? "last" : NEXT.test(here) ? "next" : "", from = spot;
      if (modifier) {
        from++;
        if (modifier === "this" && LAST.test(word(from) || "")) { modifier = "recent"; from++; } else if (modifier === "this" && NEXT.test(word(from) || "")) { modifier = "coming"; from++; } else if (here === "past") modifier = "recent";
        if (/^(whole|entire|full|single)$/.test(word(from) || "")) from++;
        const many = numberAt(list, from), unit = many && UNITS.get(word(many.end));
        if (many && unit && !many.ordinal && Number.isInteger(many.value) && many.value > 0) {
          // The last 3 months: up to and with today. The next 2 weeks: today through that day
          const end = many.end + 1;
          if (modifier === "next" || modifier === "coming") return { from: today, to: away(today, unit, many.value), kind: "loose", end };
          return { from: away(today, unit, -many.value) + DAY, to: today, kind: "loose", end };
        }
        const pay = /^(pay|paycheck|payroll)$/.test(word(from) || "") && /^(period|cycle)$/.test(word(from + 1) || "");
        if (pay) return { ...payPeriod(modifier === "last" || modifier === "recent" ? -1 : modifier === "next" ? 1 : 0), end: from + 2 };
        const named = word(from) === "weekend" ? "weekend" : UNITS.get(word(from));
        if (named && !(named === "day" && modifier !== "next") && !/^(rent|bills?)$/.test(word(from + 1) || "")) {
          if (modifier === "recent") return { from: named === "weekend" ? weekendOf(today - 7 * DAY).from : away(today, named, -1) + DAY, to: named === "weekend" ? weekendOf(today - 7 * DAY).to : today, kind: "loose", end: from + 1 };
          const step = modifier === "last" ? -1 : modifier === "next" ? 1 : 0;
          // ("This weekend" on a Sunday is the one it's in, and the last one ended a week before)
          let found = named === "weekend" ? weekendOf(today + 7 * step * DAY) : unitOf(named, away(on(now.year, now.month, named === "week" || named === "day" ? now.day : 1), named, step));
          let end = from + 1;
          // "This month last year"
          if (modifier === "this" && LAST.test(word(end) || "") && word(end + 1) === "year") { found = unitOf(named, away(today, "year", -1)); end += 2; }
          return { ...found, end, exact: true };
        }
        if (modifier === "this" && word(from) === "time" && LAST.test(word(from + 1) || "") && word(from + 2) === "year") return { ...day(away(today, "year", -1)), end: from + 3, exact: true };
        const weekday = weekdayAt(from);
        if (weekday >= 0) {
          const thisWeek = today + (weekday - now.weekday) * DAY;
          const time = modifier === "last" || modifier === "recent" ? thisWeek - (thisWeek >= today ? 7 : 0) * DAY : modifier === "next" ? thisWeek + 7 * DAY : thisWeek + (thisWeek < today && (modifier === "coming" || way === "ahead" || weekday === 0) ? 7 : 0) * DAY;
          return { ...day(time), end: from + 1, exact: true };
        }
        if (SEASONS.has(word(from))) return seasonAt(from, way, near, modifier);
        if (MONTHS.has(word(from)) && !(modifier === "this" && word(from) === "apr")) { const month = MONTHS.get(word(from)); return yearly(one => monthOf(one, month), from + 1, way, near, modifier === "recent" ? "last" : modifier === "coming" ? "next" : modifier); }
        const holiday = holidayAt(from, way, near, modifier === "recent" ? "last" : modifier === "coming" ? "next" : modifier);
        if (holiday) return holiday;
        return null;
      }

      const holiday = holidayAt(spot, way, near);
      if (holiday) return holiday;

      // June, June 5, June 2025, June 5th, 2025, and early, mid, or late June
      const part = /^(early|mid|late)$/.exec(here), monthSpot = part ? spot + (word(spot + 1) === "-" ? 2 : 1) : spot, month = monthAt(monthSpot);
      if (month) {
        const number = part ? null : dayNumberAt(word(monthSpot + 1) === "the" ? monthSpot + 2 : monthSpot + 1, true);
        if (number) return yearly(one => isDay(one, month, number.value) ? day(on(one, month, number.value)) : null, number.end, way, near);
        const days = part && { early: [1, 10], mid: [11, 20], late: [21, 31] }[here];
        return yearly(one => days ? { from: on(one, month, days[0]), to: on(one, month, Math.min(days[1], daysIn(one, month))), kind: "part" } : monthOf(one, month), monthSpot + 1, way, near);
      }

      const weekday = weekdayAt(spot);
      if (weekday >= 0) return { ...choose(Array.from({ length: 9 }, (none, step) => day(today + (weekday - now.weekday + 7 * (step - 4)) * DAY)), way, near), end: spot + 1 };

      // The 15th, the 15th of next month, the 5th of June
      if (ordinal?.ordinal && ordinal.value <= 31 && (!ordinal.bare || (theirs && (/^(of|and|to|through|thru|until|till|-|,|\?|\.|)$/.test(word(ordinal.end) || ""))))) {
        const after = word(ordinal.end) === "of" ? ordinal.end + 1 : ordinal.end;
        const inMonth = monthAt(after);
        if (inMonth) return yearly(one => isDay(one, inMonth, ordinal.value) ? day(on(one, inMonth, ordinal.value)) : null, after + 1, way, near);
        const which = word(after) === "the" ? after + 1 : after, step = THIS.test(word(which) || "") ? 0 : LAST.test(word(which) || "") ? -1 : NEXT.test(word(which) || "") ? 1 : null;
        if (step !== null && word(which + 1) === "month") {
          const { year, month: monthNumber } = partsOf(on(now.year, now.month + step, 1));
          return { ...day(on(year, monthNumber, Math.min(ordinal.value, daysIn(year, monthNumber)))), end: which + 2, exact: true };
        }
        if (after > ordinal.end && !is(after, "the", "month")) return null;
        if (/^(one|time|half|week|quarter|month|year|day|paycheck|entry|payment|place|goal|account|bill|largest|biggest|most|and)$/.test(word(ordinal.end) || "") && !(word(ordinal.end) === "and" && (!ordinal.bare || numberAt(list, ordinal.end + (word(ordinal.end + 1) === "the" ? 2 : 1), false)?.ordinal))) return null;
        const every = Array.from({ length: 37 }, (none, step2) => partsOf(on(now.year, now.month - 18 + step2, 1))).filter(one => ordinal.value <= daysIn(one.year, one.month)).map(one => day(on(one.year, one.month, ordinal.value)));
        const found = choose(every, way, near);
        return found && { ...found, end: after > ordinal.end ? after + 2 : ordinal.end };
      }

      if (SEASONS.has(here) && (theirs || /^(in|over|during|since)$/.test(before))) return seasonAt(spot, way, near);

      // 2025, as a year and not an amount
      const spoken = ordinal?.year ? ordinal : null, year = spoken ? spoken.value : list[spot]?.n;
      if (year >= now.year - 60 && year <= now.year + 60 && Number.isInteger(year) && !/^\d+,/.test(list[spot].raw) && !(before === "to" && /^(get|gets|getting|got|up|down|grow|grows|grew|save|saving|add|adds|amount|amounts|come|comes|close|closer)$/.test(word(spot - 2) || ""))) { // ("get to 2000" is an amount)
        const end = spoken ? spoken.end : spot + 1, after = word(end) || "", ahead = /^(taxes|tax|standard|limits?|deduction|brackets?|return|refund|mileage|single|married|spending|income|expenses|total|numbers|budget|figures|vs|versus|and|to|through|or)$/;
        const beforeYear = /^(in|of|since|during|until|till|through|before|after|by|year|vs|versus|than|and|or|from|to|between|around|back)$/;
        if (spoken || (!MONEY.test(after) && !UNITS.has(after) && !PERCENT.test(after) && word(spot - 1) !== "$" && (beforeYear.test(word(spot - 1) || "") || (word(spot - 1) === "for" && year <= now.year + 1) || ahead.test(after) || list.filter(one => /[\p{L}\p{N}]/u.test(one.word)).length === 1 || (spot > 0 && end === list.length && /^(deduction|limits?|single|married|jointly|brackets?|taxes|rate|spending|income|return|estimate|household|separately|spouse|widow)$/.test(word(spot - 1))) || (year >= now.year - 10 && year <= now.year + 2 && spot > 0 && !list.slice(end).some(one => /[\p{L}\p{N}]/u.test(one.word)) && !/^(afford|spend|spent|save|saved|pay|paid|put|add|is|of|a|an|the|have|owe|make|made|earn|over|under|need|got|just|about|have|with|to|on|at)$/.test(word(spot - 1)))))) return { ...yearOf(year), end, exact: true, said: true };
      }

      // The month, for the year, all week
      const unit = here === "weekend" ? "weekend" : UNITS.get(here);
      // (Before the month ends)
      if (unit && theirs && (/^(ends|end)$/.test(next) || (next === "is" && /^(over|up|out|done)$/.test(word(spot + 2) || "")))) return { ...day(unitOf(unit, today).to), ends: true, end: spot + (next === "is" ? 3 : 2) };
      if (unit && unit !== "day" && !/s$/.test(here) && (unit === "weekend" ? theirs || /^(over|for|this)$/.test(before) : theirs && (/^(all|whole|entire)$/.test(word(spot - 1)) || /^(for|during|over|rest|so|within)$/.test(before)))) return { ...(unit === "weekend" && way === "past" && now.weekday > 0 && now.weekday < 6 && before === "over" ? weekendOf(today - 7 * DAY) : unitOf(unit, today)), end: spot + 1 };
      return null;
    }

    function seasonAt(at, way, near, modifier) {
      const month = SEASONS.get(word(at));
      return yearly(one => ({ from: on(one, month, 1), to: on(one, month + 3, 0), kind: "season" }), at + 1, way, near, modifier);
    }

    // A holiday, its weekend, or its week
    function holidayAt(at, way, near, modifier) {
      for (const { words, title, alone } of holidayForms()) {
        // (Past the marks in it: a period after a short word, and the one after an s)
        let end = at;
        const fits = words.every(one => {
          while (end > at && /^['.]$/.test(list[end]?.raw || "") && list[end].glued) end++;
          const said = word(end++) || "";
          return said === one || said === `${one}s` || `${said}s` === one || (one.length > 5 && !isWord(said) && oneOff(said, one));
        });
        if (!fits) continue;
        if (list[end]?.raw === "'" && list[end].glued) end++;
        // (One word of its name is enough only beside "weekend" or "week", or said with its s after a word for when: "my
        // mother" isn't a day)
        if (alone && !/^(weekend|week)$/.test(word(end) || "") && !(/s$/.test(words[0]) && list[at].raw.replace("'", "") === words[0] && /^(on|since|before|after|by|until|till|around|last|next|this)$/.test(word(at - 1) || ""))) continue;
        const around = word(end) === "weekend" ? "weekend" : word(end) === "week" ? "week" : "";
        if (around) end++;
        return yearly(year => {
          const time = holidayIn(title, year);
          if (time === undefined) return null;
          if (around === "week") return weekOf(time);
          if (!around) return day(time, { kind: "holiday" });
          // (Its own day too, when it's beside the weekend)
          const { weekday } = partsOf(time), weekend = weekendOf(weekday === 1 || weekday === 2 ? time - 3 * DAY : time);
          return { from: Math.min(time, weekend.from), to: Math.max(time, weekend.to), kind: "weekend" };
        }, end, way, near, modifier);
      }
      return null;
    }

    // The end of the month, the rest of the year, the first week of June, the second half of 2025
    function edgeAt(at, way, near) {
      const short = { eom: "month", eoy: "year", eoq: "quarter", eow: "week" }[word(at)];
      if (short) return { ...day(unitOf(short, today).to), end: at + 1 };
      if ((word(at) === "month" || word(at) === "year" || word(at) === "months" || word(at) === "years") && word(at + 1) === "end") return { ...day(unitOf(UNITS.get(word(at)), today).to), end: at + 2 };
      let which = "", spot = at, many = null, unit = "";
      const first = numberAt(list, at, false);
      const nthDay = (spot) => WEEKDAYS.has(word(spot)) && /^(of|in)$/.test(word(spot + 1) || "");
      if (/^(end|close)$/.test(word(at) || "")) which = "end";
      else if (/^(beginning|start|begining)$/.test(word(at) || "")) which = "start";
      else if (word(at) === "middle") which = "middle";
      else if (/^(rest|remainder)$/.test(word(at) || "")) which = "rest";
      else if (/^(first|second|last|other)$/.test(word(at) || "") && word(at + 1) === "half") { which = word(at) === "first" ? "half1" : "half2"; spot++; } else if (first?.ordinal && first.value <= 5 && /^(week|weekend|day)$/.test(word(first.end) || "") && word(first.end + 1) === "of") { which = "nth"; many = first.value; unit = word(first.end); spot = first.end; } else if (LAST.test(word(at) || "") && /^(week|weekend|day)$/.test(word(at + 1) || "") && word(at + 2) === "of") { which = "nth"; many = -1; unit = word(at + 1); spot = at + 1; } else if (first?.ordinal && first.value <= 5 && nthDay(first.end)) { which = "nth"; many = first.value; spot = first.end; } else if (LAST.test(word(at) || "") && nthDay(at + 1)) { which = "nth"; many = -1; spot = at + 1; } else if (/^(first|last)$/.test(word(at) || "")) {
        const some = numberAt(list, at + 1);
        if (some && UNITS.has(word(some.end)) && word(some.end + 1) === "of") { which = "few"; many = some.value * (word(at) === "last" ? -1 : 1); unit = UNITS.get(word(some.end)); spot = some.end; }
      }
      if (!which) return null;
      const weekday = which === "nth" && !unit ? WEEKDAYS.get(word(spot)) : -1;
      spot++;
      if (word(spot) === "of" || weekday >= 0) spot++;
      else if (which !== "end" || !UNITS.has(word(spot))) return null; // ("end month")
      let whole = null;
      const bare = /^(the|this)$/.test(word(spot) || "") ? spot + 1 : spot;
      const named = word(bare) === "weekend" ? "weekend" : UNITS.get(word(bare));
      if (named && named !== "day") whole = { ...unitOf(named, today), end: bare + 1 };
      else if (/^(pay|paycheck)$/.test(word(bare) || "") && word(bare + 1) === "period") whole = { ...payPeriod(0), end: bare + 2 };
      else whole = point(spot, way, near);
      if (!whole || whole.unknown) return whole;
      const { from, to, end } = whole, middle = from + Math.floor((to - from) / DAY / 2) * DAY, more = { end, redo: undefined, exact: whole.exact };
      if (which === "end") return { ...day(to), ends: true, ...more };
      if (which === "start") return { ...day(from), opens: true, ...more };
      if (which === "rest") return { from: Math.max(today, from), to, kind: "loose", ...more };
      if (which === "middle") { const third = Math.round((to - from) / DAY / 3); return { from: from + third * DAY, to: to - third * DAY, kind: "part", ...more }; }
      if (which === "half1") return { from, to: whole.kind === "year" ? on(partsOf(from).year, 6, 30) : whole.kind === "month" ? from + 14 * DAY : middle, kind: "part", ...more };
      if (which === "half2") return { from: whole.kind === "year" ? on(partsOf(from).year, 7, 1) : whole.kind === "month" ? from + 15 * DAY : middle + DAY, to, kind: "part", ...more };
      if (which === "few") return many > 0 ? { from, to: away(from, unit, many) - DAY, kind: "part", ...more } : { from: away(to + DAY, unit, many), to, kind: "part", ...more };
      if (weekday >= 0) {
        const time = many < 0 ? to - ((partsOf(to).weekday - weekday + 7) % 7) * DAY : from + ((weekday - partsOf(from).weekday + 7) % 7 + 7 * (many - 1)) * DAY;
        return time > to ? null : { ...day(time), ...more };
      }
      if (unit === "day") return { ...day(many < 0 ? to : from + (many - 1) * DAY), ...more };
      if (unit === "weekend") { const saturday = weekendOf(from + (partsOf(from).weekday === 0 ? DAY : 0)).from; const last = to - ((partsOf(to).weekday + 1) % 7) * DAY; const start = many < 0 ? last : saturday + (many - 1) * 7 * DAY; return { from: start, to: start + DAY, kind: "weekend", ...more }; }
      return many < 0 ? { from: to - 6 * DAY, to, kind: "week", ...more } : { from: from + (many - 1) * 7 * DAY, to: Math.min(to, from + (many * 7 - 1) * DAY), kind: "week", ...more };
    }

    // 3 weeks ago, in 2 months, a week from Friday, the day before the 5th, the week of June 5
    function relativeAt(at, way, near) {
      const started = word(at) === "the" ? at + 1 : at;
      const ahead = /^(in|within)$/.test(word(started) || "");
      const start = ahead ? started + 1 : started;
      const many = /^(a|an)$/.test(word(start) || "") && UNITS.has(word(start + 1)) ? { value: 1, end: start + 1 } : numberAt(list, start);
      const unit = many && !many.ordinal && Number.isInteger(many.value) && UNITS.get(word(many.end));
      if (unit) {
        let end = many.end + 1;
        if (word(end) === "ago" || (word(end) === "back" && !/^(to|in|on)$/.test(word(end + 1) || ""))) {
          end++;
          const time = away(today, unit, -many.value);
          if (word(end) === "today") return { ...day(time), end: end + 1, exact: true };
          return { ...unitOf(unit, time), day: time, end, exact: true };
        }
        const from = word(end) === "from" ? end + 1 : 0;
        if ((ahead && !/^(of|from|before|after)$/.test(word(end) || "")) || (from && /^(now|today)$/.test(word(from) || ""))) {
          const time = away(today, unit, many.value);
          return { ...day(time), end: from ? from + 1 : end, exact: true };
        }
        if (from || /^(before|after)$/.test(word(end) || "")) {
          const base = point(from || end + 1, from ? "ahead" : way, near); // (A week from Friday is always ahead)
          if (base && !base.unknown) return { ...day(word(end) === "before" ? away(base.from, unit, -many.value) : away(from ? base.from : base.to, unit, many.value)), end: base.end };
        }
        return null;
      }
      const span = word(started) === "weekend" ? "weekend" : UNITS.get(word(started));
      if (!span || /s$/.test(word(started))) return null;
      const beside = /^(before|after|of|following)$/.exec(word(started + 1) || "")?.[0];
      if (!beside) return null;
      // ("Last month vs the month before": beside the days just named)
      const alone = word(started + 2) === undefined || /[?.!,]/.test(word(started + 2)), that = word(started + 2) === "that", was = found[found.length - 1];
      const base = beside === "of" && span !== "week" && span !== "weekend" && span !== "day" ? null : (alone || that) && beside !== "of" && known(was) && was.from && was.to ? { ...was, end: started + (that ? 3 : 2) } : alone ? { bare: true } : point(started + 2, way, near);
      if (!base) return beside !== "of" && word(started + 2) === "that" ? { shift: { unit: span, by: beside === "before" ? -1 : 1 }, end: started + 3 } : null;
      // ("the week before", with nothing after it, is beside the last question's days)
      if (base.bare) return beside === "of" ? null : { shift: { unit: span, by: beside === "before" ? -1 : 1 }, end: started + 2 };
      if (base.unknown) return base;
      const step = beside === "of" ? 0 : beside === "before" ? -1 : 1, more = { end: base.end };
      if (span === "day") return { ...day(step < 0 ? base.from - DAY : step > 0 ? base.to + DAY : base.from), ...more };
      if (span === "week") return step ? { from: step < 0 ? base.from - 7 * DAY : base.to + DAY, to: step < 0 ? base.from - DAY : base.to + 7 * DAY, kind: "week", ...more } : { ...weekOf(base.from), ...more };
      if (span === "weekend") return { ...(step < 0 ? weekendOf(base.from - (partsOf(base.from).weekday === 0 ? 8 : 7) * DAY) : weekendOf(step > 0 ? base.to + (partsOf(base.to).weekday === 6 ? 2 : 1) * DAY : base.from)), ...more };
      return { ...unitOf(span, away(unitOf(span, base.from).from, span, step)), ...more };
    }

    // Payday, or when one of the person's own entries comes next, after a word like "before"
    function eventAt(at, forward) {
      let spot = at;
      while (/^(the|my|our|i|we|next|last|get|got|getting|upcoming|previous)$/.test(word(spot) || "") && spot - at < 4) spot++;
      const said = list.slice(at, spot).map(one => one.word);
      const pay = /^(check|cheque|pay)$/.test(word(spot) || "") && word(spot + 1) !== "day" && said.some(one => /^(next|last)$/.test(one)) ? spot + 1 : /^(payday|paydays|paycheck|paychecks|paid|payday's)$/.test(word(spot) || "") ? spot + 1 : word(spot) === "pay" && word(spot + 1) === "day" ? spot + 2 : 0;
      if (pay && (word(spot) !== "paid" || /^(get|got|getting)$/.test(word(spot - 1) || ""))) {
        const back = said.some(one => /^(last|previous|got)$/.test(one)) || !forward && !said.includes("next");
        const time = back ? paydays.filter(one => one <= today).pop() : paydays.find(one => one > today);
        return time === undefined ? { unknown: "payday", end: pay } : { ...day(time), end: pay, ...(/^payday/.test(word(spot)) || said.some(one => /^(next|last|previous)$/.test(one)) ? {} : { thing: true }) };
      }
      const own = named.find(one => one.whole && one.at[0] === spot);
      if (!own) return null;
      let end = own.at[1];
      if (word(end) === "is" || word(end) === "are" || word(end) === "gets") end++;
      if (/^(due|hits|hit|posts|clears|goes|comes|renews|paid)$/.test(word(end) || "")) { end++; if (/^(out|through|in)$/.test(word(end) || "")) end++; }
      const { next, last } = names.find(one => one.name === own.name), when = forward ? next : last;
      return when ? { ...day(timeOf(when)), end, thing: true } : { unknown: own.name, end, thing: true };
    }

    const known = (one) => one && !one.unknown && !one.shift;
    // Two ends as one range, each worked out by the other when only one says its year
    function between(first, second, starts, ends) {
      if (!known(first) || !known(second)) return known(first) ? second : first;
      let from = first, to = second;
      if (usual === "ahead" && !from.exact) {
        to = point(ends, "ahead") || to;
        from = point(starts, "ahead", { before: to.from }) || from;
      } else if (to.exact && !from.exact) from = point(starts, usual, { before: to.from }) || from;
      else if (!to.exact) {
        to = point(ends, usual, { after: from.from }) || to;
        // ("November to February", asked in December about what was spent, is last winter)
        if (to.from > today && partsOf(to.from).year > partsOf(from.from).year && !from.exact && usual === "past" && from.redo && to.redo) { const year = partsOf(from.from).year - 1; from = { ...from, ...from.redo(year) }; to = { ...to, ...to.redo(year + 1) }; }
      }
      return from.from <= to.to ? { from: from.from, to: to.to } : { from: to.from, to: from.to };
    }
    // Where a range's second end starts, after its joining word, or 0
    const other = (end) => TO.test(word(end) || "") || (word(end) === "up" && /^(to|until|till|through)$/.test(word(end + 1) || "")) ? end + (word(end) === "up" ? 2 : 1) : 0;
    // A bare number after a day is a day of its month ("June 3 to 9", "the 5th - 9")
    function sameMonth(first, at) {
      const number = first.kind === "day" ? dayNumberAt(at, true) : null;
      if (!number || monthAt(number.end) || list[at].date) return null;
      const { year, month, day: start } = partsOf(first.from);
      const dated = first.redo && !first.exact ? yearly(one => isDay(one, month, number.value) ? day(on(one, month, number.value)) : null, number.end, usual) : null;
      if (dated?.exact) return dated;
      return number.value > start && isDay(year, month, number.value) ? { ...day(on(year, month, number.value)), end: number.end, exact: true } : null;
    }

    // Everything from this piece on that's one day, period, or range: { from, to, end, ... } or null
    // "Compare this month to last month" is two times, not the days from one to the other. Days later in the same question are
    // ("compare december 1 to december 15"), and so is a stretch set beside something else ("compare april to june to last year")
    function besideIt(first, joined, second) {
      if (!known(second) || word(joined - 1) !== "to" || !first.kind || first.kind !== second.kind || !list.slice(0, joined).some(one => /^(compare|compares|comparing)$/.test(one.word))) return false;
      if (second.from < first.from) return true;
      if (found.length || (/^(to|with|against|vs|versus)$/.test(word(second.end) || "") && (word(second.end + 1) === "before" || point(second.end + 1, usual)))) return false;
      return first.kind !== "day" || second.from === first.to + DAY || /^(this|last)$/.test(word(joined));
    }
    function spanAt(at) {
      const here = word(at);
      if (here === "between" || here === "from" || here === "btwn") {
        const first = point(at + 1, usual) || eventAt(at + 1, false);
        if (!first) return null;
        const joined = here === "from" ? other(first.end) : word(first.end) === "and" || other(first.end) ? first.end + 1 : 0;
        if (joined) {
          const second = sameMonth(first, joined) || point(joined, usual, known(first) ? { after: first.from } : undefined) || eventAt(joined, true);
          // ("Compare groceries from last week to this week")
          if (here === "from" && /^(this|last)$/.test(word(at + 1)) && /^(this|last)$/.test(word(joined)) && besideIt(first, joined, second)) return first;
          if (second) return { ...between(first, second, at + 1, joined), end: second.end };
        }
        if (here === "from" && known(first) && /^(on|onward|onwards|forward)$/.test(word(first.end) || "")) return { from: first.from, to: null, end: first.end + 1 };
        // (From the start of the year: since then)
        if (here === "from" && first.opens) return { from: first.from, to: usual === "past" ? today : null, end: first.end };
        // ("From my side job" is where it came from, not a day)
        return here === "from" && !first.thing ? first : null;
      }
      if (here === "since" || ((here === "starting" || here === "beginning") && /^(in|on|from|with)$/.test(word(at + 1) || ""))) {
        const spot = here === "since" ? at + 1 : at + 2;
        if (here === "since" && word(spot) === "then") return { shift: { unit: "after" }, end: spot + 1 };
        const first = point(spot, here === "since" ? "past" : usual) || eventAt(spot, false);
        if (!first) return null;
        return known(first) ? { from: first.day ?? first.from, to: here === "since" ? today : null, end: first.end } : first;
      }
      const upTo = here === "up" && /^(to|until|untill|till|til|through)$/.test(word(at + 1) || "") && !/^(add|adds|added|adding)$/.test(word(at - 1) || ""); // ("What did it add up to this week")
      if (UNTIL.test(here || "") || upTo) {
        const spot = at + (upTo ? 2 : 1), first = point(spot, usual === "past" && !lean && !/\bdid (i|we)\b/.test(plain) ? "ahead" : usual) || eventAt(spot, true);
        // (Until next month: to the day before it starts. Through next month: all of it)
        const stops = known(first) && !/^(through|thru|throughout)$/.test(word(spot - 1)) && !(upTo && word(at + 1) === "to") && first.from > today && first.to > first.from;
        return !first ? null : known(first) ? { from: null, to: stops ? first.from - DAY : first.to, end: first.end } : first;
      }
      if (here === "before" || (here === "prior" && word(at + 1) === "to") || (here === "ahead" && word(at + 1) === "of")) {
        const spot = at + (here === "before" ? 1 : 2), first = point(spot, lean ? usual : PAST.test(plain) && usual === "past" ? "past" : "ahead") || eventAt(spot, true);
        // (Before the end of the month: its last day too)
        return !first ? null : known(first) ? { from: null, to: first.from - (first.ends ? 0 : DAY), end: first.end } : first;
      }
      if (here === "after") {
        const first = point(at + 1, usual) || eventAt(at + 1, usual === "ahead");
        return !first ? null : known(first) ? { from: first.to + DAY, to: null, end: first.end } : first;
      }
      if (here === "by") {
        let first = point(at + 1, lean === "past" ? "past" : "ahead") || eventAt(at + 1, true);
        // (By June, asked in June, is the next one)
        if (known(first) && first.redo && !first.exact && lean !== "past" && first.kind !== "day" && first.kind !== "holiday" && first.from <= today) first = { ...first, ...first.redo(partsOf(first.from).year + 1) };
        // (By June: before June starts. By Friday, or the end of June: that day too)
        return !first ? null : known(first) ? { from: null, to: first.from, end: first.end } : first;
      }
      if (here === "around" || here === "about" || here === "near") {
        const first = point(at + 1, usual);
        return known(first) && (first.kind === "day" || first.kind === "holiday") ? { from: first.from - 3 * DAY, to: first.to + 3 * DAY, end: first.end, redo: first.redo && !first.exact ? (year) => { const one = first.redo(year); return one && { from: one.from - 3 * DAY, to: one.to + 3 * DAY }; } : undefined } : first;
      }
      const first = point(at, usual);
      if (!first) return null;
      const joined = known(first) ? other(first.end) : 0;
      if (joined) {
        const second = sameMonth(first, joined) || point(joined, usual, { after: first.from });
        if (besideIt(first, joined, second)) return first;
        if (known(second)) return { ...between(first, second, at, joined), end: second.end };
      }
      return first;
    }

    const found = [];
    // "This month vs last": the same length of time as the one before it
    function shortened(at) {
      const was = found[found.length - 1], step = LAST.test(word(at) || "") ? -1 : NEXT.test(word(at) || "") ? 1 : 0;
      if (!step || !was || !/^(week|weekend|month|quarter|year)$/.test(was.kind) || !/^(vs|versus|than|and|or|to|against|from|the)$/.test(word(at - 1) || "") || /^\p{L}/u.test(word(at + 1) || "")) return null;
      return { ...unitOf(was.kind, was.kind === "weekend" ? was.from + 7 * step * DAY : away(was.from, was.kind, step)), end: at + 1, exact: true };
    }
    // (A longer name of the person's own isn't a date, whatever words are in it)
    const inName = (at) => named.some(one => one.whole && one.at[1] - one.at[0] > 1 && at >= one.at[0] && at < one.at[1]);
    for (let at = 0; at < list.length;) {
      let one = inName(at) ? null : spanAt(at) || shortened(at);
      if (!one || one.end <= at) { at++; continue; }
      // So far this month, this month so far: up to today
      let start = at, { end } = one;
      if (is(end, "so", "far") || is(end, "to", "date")) { end += 2; one = { ...one, to: Math.min(one.to ?? today, today) }; } else if (at > 1 && is(at - 2, "so", "far") && !found.some(other => other.at[1] > at - 2)) { start -= 2; one = { ...one, to: Math.min(one.to ?? today, today) }; }
      found.push({ ...one, at: [start, end] });
      at = end;
    }

    // June 2024 and 2025, or a holiday in two years: the same days in each year
    // ("Last year in March" too)
    const bare = found.filter(one => one.redo && !one.exact), beside = (one, other) => list.slice(one.at[1], other.at[0]).every(piece => /^(in|on|at|for|during|the|,)$/.test(piece.word));
    const only = found.filter(one => one.kind === "year" && one.year && (one.said || (bare.length === 1 && one.at[1] <= bare[0].at[0] && beside(one, bare[0]) && bare[0].redo(one.year))));
    let all = found;
    if (bare.length === 1 && only.length) all = found.filter(one => one !== bare[0]).map(one => only.includes(one) ? { ...bare[0], ...bare[0].redo(one.year), at: one.at, with: bare[0].at } : one);
    else all = found.map((one, spot) => { const was = found[spot - 1]; return one.kind === "year" && one.year && one.exact && was?.redo && was.exact && was.kind !== "year" && (/^(vs|versus|and|or|to|than|from)$/.test(word(one.at[0] - 1) || "") || list.slice(was.at[1], one.at[0]).some(piece => /^(vs|versus|than|compared)$/.test(piece.word))) ? { ...one, ...was.redo(one.year) } : one; });
    return all.map(({ from, to, day: exactDay, at, with: also, unknown, shift }) => ({
      from: from === null || from === undefined ? null : iso(from), to: to === null || to === undefined ? null : iso(to), said: text.slice(list[at[0]].from, list[at[1] - 1].to), at, out: false,
      ...(exactDay === undefined ? {} : { day: iso(exactDay) }), ...(also ? { also } : {}), ...(unknown ? { unknown } : {}), ...(shift ? { shift } : {})
    }));
  }

  // ---- Amounts, percents, lengths, counts, and how often ----

  // What isn't in a date (used: which pieces are)
  function numbersIn(list, used) {
    const word = (at) => list[at]?.word || "";
    const money = [], percents = [], numbers = [], lengths = [];
    let count = null;
    const taken = new Set();
    // (401k, 403b, 529, 1099, and W-2 are names, but not in a sum, or as what's paid: "split 457 6 ways", "paying 457", "529 a month")
    const isSum = list.some(({ word: one }) => /^(split|add|added|plus|minus|times|multiply|multiplied|divide|divided|subtract|average|sum|tip|percent)$/.test(one)) && !list.some(({ word: one }) => /^(plans?|forms?|limits?|contribute|contributions?|taxes|ira|k|b)$/.test(one));
    const isPlan = list.some(({ word: one }) => /^(plans?|balances?|limits?|rules?|contribut\w*|withdraw\w*|ira|k|b)$/.test(one));
    const isPaid = (at) => (/^(a|per|each|every)$/.test(word(at + 1)) && /^(day|week|month|year|paycheck|check|payday)$/.test(word(at + 2))) || (!isPlan && /^(401|403|457|529)$/.test(list[at].raw) && /^(pay|paying|paid|payments?|spend|spent|spending|costs?|owed?|owes|earn|earned|save|saved|saving|of|about|around|only|extra|log|enter)$/.test(word(at - 1)));
    const isName = (at) => (/^(401|403|457|529|1040|1095|1098|1099)$/.test(list[at].raw) && !isSum && !isPaid(at) && list[at - 1]?.raw !== "$" && !MONEY.test(word(at + 1))) || (/^(w|q|i|h)$/.test(word(at - 1)) && list[at].glued) || (list[at - 1]?.raw === "-" && list[at].glued && list[at - 1].glued && /^\p{L}$/u.test(word(at - 2)));
    for (let at = 0; at < list.length; at++) {
      const dollar = list[at].raw === "$", start = dollar ? at + 1 : at;
      if (list[at].n !== undefined && isName(at)) { if (list[at + 1]?.glued && /^[a-z]$/.test(word(at + 1))) at++; continue; }
      const one = numberAt(list, start);
      const single = !one && /^(a|an|half)$/.test(word(at)) && !dollar;
      // A year, 5 years, a year and a half, two and a half years, 5-year
      const unitSpot = single ? at + (word(at) === "half" && /^(a|an)$/.test(word(at + 1)) ? 2 : 1) : one ? (halfAt(list, one.end) || one.end) + (list[halfAt(list, one.end) || one.end]?.raw === "-" ? 1 : 0) : 0;
      const unit = unitSpot && !dollar && UNITS.get(word(unitSpot));
      if (unit && unit !== "quarter" && !one?.ordinal && (one || word(at) === "half" || /^(in|for|over|within|after|about|of|by|takes?)$/.test(word(at - 1)) || halfAt(list, unitSpot + 1))) {
        let many = one ? one.value + (halfAt(list, one.end) ? 0.5 : 0) : word(at) === "half" ? 0.5 : 1, end = unitSpot + 1, kind = unit;
        if (halfAt(list, end)) { many += 0.5; end = halfAt(list, end); }
        // (2 years and 6 months)
        const next = numberAt(list, word(end) === "and" ? end + 1 : end);
        if (unit === "year" && next && !next.ordinal && UNITS.get(word(next.end)) === "month") { many = many * 12 + next.value; kind = "month"; end = next.end + 1; }
        if (!used.has(at) || !/^(last|past|next)$/.test(word(at - 1))) lengths.push({ many, unit: kind, at: [at, end] });
        for (let spot = at; spot < end; spot++) taken.add(spot);
        at = end - 1;
        continue;
      }
      if (!one || one.ordinal || one.year || used.has(at) || used.has(start)) { if (one && used.has(at)) at = one.end - 1; continue; }
      let { value, end } = one;
      if (halfAt(list, end)) { value += 0.5; end = halfAt(list, end); }
      const minus = list[at - 1]?.raw === "-" && list[at].glued && !list[at - 1].glued;
      const said = word(end), scaled = list.slice(start, end).some(piece => /^(k|grand|million|mil)$/.test(piece.word) || piece.word === "m" && piece.glued);
      const item = { value: minus ? -value : value, at: [minus ? at - 1 : at, end], ...boundAt(minus ? at - 1 : at, end) };
      const alone = one.one && !dollar && !MONEY.test(said) && !PERCENT.test(said);
      if (PERCENT.test(said) && !dollar) { item.at[1]++; if (/^(apr|apy|interest)$/.test(word(end + 1))) item.at[1]++; percents.push(item); } else if (/^cents?$/.test(said)) { item.value /= 100; item.at[1]++; money.push(item); } else if (dollar || MONEY.test(said) || scaled) { if (MONEY.test(said)) item.at[1]++; if (/^cents?$/.test(word(item.at[1] + 2)) && word(item.at[1]) === "and" && list[item.at[1] + 1].n) { item.value += list[item.at[1] + 1].n / 100; item.at[1] += 3; } money.push(item); } else if (!alone) numbers.push(item);
      for (let spot = item.at[0]; spot < item.at[1]; spot++) taken.add(spot);
      at = item.at[1] - 1;
    }
    // Between 50 and 100, 50 to 100, $50-$100: one amount with two ends
    for (const some of [money, percents, numbers]) {
      for (let spot = some.length - 1; spot > 0; spot--) {
        const low = some[spot - 1], high = some[spot], joint = list.slice(low.at[1], high.at[0]).map(one => one.raw).join(" ");
        if (/^(to|-)$/.test(joint) || (joint === "and" && word(low.at[0] - 1) === "between")) some.splice(spot - 1, 2, { value: low.value, upTo: high.value, at: [low.at[0], high.at[1]] });
      }
    }
    // ($50 to 100, between 50 and 100 dollars: the bare one is money too)
    for (let spot = numbers.length - 1; spot >= 0; spot--) {
      const one = numbers[spot], beside = money.find(other => (other.at[1] + 1 === one.at[0] && (/^(to|-)$/.test(list[other.at[1]].raw) || (word(other.at[1]) === "and" && word(other.at[0] - 1) === "between"))) || (one.at[1] + 1 === other.at[0] && (/^(to|-)$/.test(list[one.at[1]].raw) || (word(one.at[1]) === "and" && word(one.at[0] - 1) === "between"))));
      if (!beside) continue;
      const [low, high] = beside.at[0] < one.at[0] ? [beside, one] : [one, beside];
      Object.assign(beside, { value: low.value, upTo: high.value, at: [low.at[0], high.at[1]] });
      numbers.splice(spot, 1);
    }
    // Top 5, show me 10, my 3 biggest: how many to show
    for (const one of numbers) {
      const [at, end] = one.at;
      if (Number.isInteger(one.value) && one.value > 0 && one.value <= 1000 && one.upTo === undefined && (/^(top|first|last|latest|show|list|give)$/.test(word(at - 1)) || (/^(me|us|my|the|just|only)$/.test(word(at - 1)) && (/^(show|give|list|top)$/.test(word(at - 2)) || /^(biggest|largest|highest|smallest|most|top|latest|last|newest|entries|results|costs)$/.test(word(end)))) || /^(biggest|largest|highest|smallest|entries|results|transactions|most)$/.test(word(end)))) { count = one.value; one.count = true; break; }
    }
    return { money, percents, numbers: numbers.filter(one => !one.count), lengths, count, taken };

    function boundAt(at, end) {
      const before = `${word(at - 2)} ${word(at - 1)}`, bound = /\b(over|above|under|below)$/.exec(before) || /\b(more|bigger|higher|greater|less|smaller|fewer|lower) than$/.exec(before) || /\bat (least|most)$/.exec(before) || /\b(up) to$/.exec(before);
      const after = /^(or (more|less|under|over|higher|above|below)|plus|\+)/.exec(`${word(end)} ${word(end + 1)}`);
      const said = bound?.[1] || after?.[2] || after?.[1];
      const about = /(^| )(about|around|roughly|like|approximately|approx|almost|nearly|maybe)$/.test(before) || /^(ish|or so)/.test(`${word(end)} ${word(end + 1)}`);
      const over = /^(over|above|more|bigger|higher|greater|least|plus|\+)$/.test(said) !== (/^(no|not)$/.test(word(at - 3)) && !!bound);
      return { ...(!said ? {} : { bound: over ? "over" : "under" }), ...(about ? { about: true } : {}) };
    }
  }

  // How often: { unit, every } (every 2 weeks), or { unit, times } (twice a month)
  function oftenIn(said) {
    const plain = said.replace(/\/ (?=(day|week|wk|month|mo|year|yr)\b)/g, "per ");
    const ways = [
      [/\b(twice a month|two times a month|2 ?x a month|semi ?-? ?monthly|(the )?(1 ?st|first) and (the )?(15 ?th|fifteenth)|(the )?15 ?th and (the )?(last|30 ?th|1 ?st))\b/, { unit: "month", times: 2 }],
      [/\b(bi ?-? ?weekly|every (other|2|two|2 ?nd|second) weeks?|every (other|2 ?nd|second) (mon|tues|wednes|thurs|fri|satur|sun)day|fortnightly)\b/, { unit: "week", every: 2 }],
      [/\b(twice a week|two times a week)\b/, { unit: "week", times: 2 }], [/\b(twice a year|semi ?-? ?annual(ly)?|every (six|6) months)\b/, { unit: "month", every: 6 }],
      [/\b(bi ?-? ?monthly|every (other|2|two) months?)\b/, { unit: "month", every: 2 }], [/\b(quarterly|every (quarter|three months|3 months)|(a|per|each) quarter)\b/, { unit: "month", every: 3 }],
      [/\b(((every|each|per|a|by the) (single )?(paycheck|payday|pay period|check(?! -| up| in)))|from each paycheck)\b/, { unit: "paycheck", every: 1 }],
      [/\b(daily|every ?day|each day|every single day|per day|a day)\b/, { unit: "day", every: 1 }],
      [/\b(weekly|(every|each|per|a) (single )?(week|wk)|every (mon|tues|wednes|thurs|fri|satur|sun)day)\b/, { unit: "week", every: 1 }],
      [/\b(monthly|(every|each|per|a) (single )?(month|mo))\b/, { unit: "month", every: 1 }],
      [/\b(yearly|annual(ly)?|per annum|(every|each|per|a) (single )?(year|yr))\b/, { unit: "year", every: 1 }]
    ];
    for (const [pattern, way] of ways) {
      const found = pattern.exec(plain);
      // ("for a year" and "in a month" are how long, and "a month ago" is when)
      if (found && !/\b(for|in|over|within|about|of|half) $/.test(plain.slice(0, found.index)) && !/^ (ago|from|and a half|old|or (two|so))\b/.test(plain.slice(found.index + found[0].length))) return { ...way, said: found[0] };
    }
    return null;
  }

  // ---- A whole question ----

  // stops: more words that don't say what it's about (a tool's own: "wavelength")
  function read(question, { lean = "", stops = [] } = {}) {
    const text = clean(question), list = pieces(text), word = (at) => list[at]?.word || "";
    const named = namesIn(list);
    list.forEach((one, at) => {
      // (A real word, but not after "next": "next moth")
      if (/^(moth|moths|weak|yeah|yer)$/.test(one.word) && /^(next|last|this|every|each|per|past)$/.test(word(at - 1)) && !/^\p{L}{4,}$/u.test(one.word === "weak" ? word(at + 1) : "")) one.word = one.word.startsWith("moth") ? "month" : one.word === "weak" ? "week" : "year";
      if (one.word.length < 4 || !/^\p{L}+$/u.test(one.word) || isWord(one.word) || ownWords.has(one.word) || named.some(other => other.whole && at >= other.at[0] && at < other.at[1])) return;
      one.word = (one.word !== "merch" && CALENDAR.find(word => oneOff(one.word, word))) || [...FRAME, ...KIND].find(word => word.length > 3 && slipped(one.word, word)) || one.word;
    });
    const plain = list.map(one => one.word).join(" ");
    const found = datesIn(list, text, lean, named);
    // ("What do we usually spend in a month" and "how much do I make in a year" are how often, not a day a month from now)
    const rate = /\b(usual|usually|normal|normally|typical|typically|average|generally)\b|\bhow much (do|does) .*\b(spend|make|earn|cost|pay|bring|save|go|goes|use|eat)\b/.test(plain) && !/\b(will|gonna|going|would|due|left)\b/.test(plain) ? found.find(one => /^in an? (single )?(day|week|month|year)$/i.test(one.said)) : null;
    const dates = found.filter(one => one !== rate);
    const used = new Set(dates.flatMap(one => [one.at, one.also].filter(Boolean).flatMap(([from, to]) => Array.from({ length: to - from }, (none, step) => from + step))));
    const { taken, ...amounts } = numbersIn(list, used), words4 = (from, to) => list.slice(Math.max(0, from), Math.max(0, to)).map(one => one.word).join(" ");
    const amount = ({ value, upTo, at }, sign, end) => `${sign}${value}${upTo === undefined ? "" : ` ${list.slice(at[0] + 1, at[1]).some(one => one.raw === "-") ? "-" : "to"} ${sign}${upTo}`}${end}`;
    const figures = [...amounts.money.map(one => [one.at, amount(one, "$", "")]), ...amounts.percents.map(one => [one.at, amount(one, "", "%")]), ...amounts.numbers.map(one => [one.at, amount(one, "", "")]), ...amounts.lengths.map(one => [one.at, `${one.many} ${one.unit}${one.many === 1 ? "" : "s"}`])];
    const digits = list.map((one, at) => { const figure = figures.find(([[from, to]]) => at >= from && at < to); return figure ? (at === figure[0][0] ? figure[1] : "") : one.word || one.raw; }).filter(Boolean).join(" ").replace(/ ([,.?!;])/g, "$1");
    const order = [["money", amounts.money], ["percent", amounts.percents], ["number", amounts.numbers], ["length", amounts.lengths]].flatMap(([kind, some]) => some.map(one => ({ ...one, kind }))).sort((a, b) => a.at[0] - b.at[0])
      .map(({ at, many, ...one }) => ({ ...one, ...(many === undefined ? {} : { value: many }), before: words4(at[0] - 5, at[0]).replace(/ ?\$$/, ""), after: words4(at[1], at[1] + 5) })).filter(one => one.kind !== "length" || !/\b(every|each)$/.test(one.before)); // ("every 2 weeks" is how often)

    // What to leave out: the words after it, to the end of its part of the question
    const left = new Set(), out = [];
    for (let at = 0; at < list.length; at++) {
      const way = LEAVE.find(words => words.every((one, step) => word(at + step) === one));
      if (!way) continue;
      let from = at + way.length, to = from;
      for (; to < list.length; to++) {
        const day = dates.find(one => one.at[0] === to);
        if (day && to === from) { day.out = true; to = day.at[1] - 1; from = to + 1; continue; }
        if (day || /^[?.!;]$/.test(list[to].raw) || /^(in|on|during|for|this|last|since|from|how|what|did|do|is|was|show|tell|please)$/.test(word(to)) && groups(from, to, () => false).length) break;
        if (/^(and|or|,|&)$/.test(list[to].raw) && !(to + 1 < list.length && !/^(how|what|when|show|is|do|did|can)$/.test(word(to + 1)))) break;
      }
      // (A word for a kind of entry counts here with nothing beside it: "without my paycheck", "not counting bills")
      const parts = groups(from, to, () => false), kinds = parts.length ? [] : list.slice(from, to).filter(one => /^(paychecks?|bills|subscriptions|deposits)$/.test(one.word) && !dates.some(day => list.indexOf(one) >= day.at[0] && list.indexOf(one) < day.at[1]));
      out.push(...parts, ...kinds.map(one => one.word));
      for (let spot = at; spot < to; spot++) left.add(spot);
      at = to - 1;
    }

    // What a "not" is about: the word or two after it
    const not = [];
    list.forEach((one, at) => {
      if (!NOTS.test(one.word) || left.has(at)) return;
      if (one.word === "unpaid") { not.push("paid"); return; }
      let spot = at + 1;
      while (/^(i|we|you|it|been|be|yet|have|has|the|my|a|an|to|get|gotten|really|actually|even|already|they|that)$/.test(word(spot))) spot++;
      if (/^[\p{L}]/u.test(word(spot)) && !/^(know|sure|remember|understand|think|want|worry)$/.test(word(spot))) not.push(word(spot));
    });

    // Runs of words that aren't said to be anything else, split at an "and", an "or", or a comma
    // (spots gets where each is)
    function groups(from, to, skip, spots = []) {
      const found = [];
      let first = -1, last = -1;
      const done = () => {
        // ("Payments to State Farm" is about State Farm)
        while (first >= 0 && KIND.has(list[first].word) && first + 2 <= last && /^(for|to|from|of|at|in|on)$/.test(word(first + 1))) first += 2;
        if (first >= 0 && !list.slice(first, last + 1).every(one => KIND.has(one.word) || FRAME.has(one.word))) {
          found.push(text.slice(list[first].from, list[last].to).toLowerCase());
          spots.push([first, last + 1]);
        }
        first = -1;
      };
      for (let at = from; at < to; at++) {
        const here = list[at], inName = named.find(one => one.whole && at >= one.at[0] && at < one.at[1]);
        if (inName && !skip(at)) { if (at === inName.at[0]) { done(); found.push(inName.name); spots.push(inName.at); } continue; }
        const joined = first >= 0 && here.glued && list[at - 1].raw === "-" && list[at - 1].glued;
        if (here.raw === "-" && here.glued && first >= 0 && list[at + 1]?.glued) continue;
        if (joined && !skip(at)) { last = at; continue; }
        if (skip(at) || /^(and|or)$/.test(here.word) || (!/[\p{L}\p{N}]/u.test(here.word) && here.raw !== "&")) { done(); continue; }
        // (A small word inside a run stays in it: "bank of america")
        if (FRAME.has(here.word) || stops.includes(here.word)) { if (first < 0 || !/^(of|the|in|to|for|a)$/.test(here.word) || at + 1 >= to || skip(at + 1) || FRAME.has(word(at + 1))) done(); continue; }
        if (first < 0) first = at;
        last = at;
      }
      done();
      return found;
    }
    const often = oftenIn(plain) || (rate ? { unit: rate.said.toLowerCase().split(" ").pop(), every: 1, said: rate.said.toLowerCase().replace(/^in /, "") } : null), oftenAt = new Set();
    if (often) { const parts = often.said.split(" "); for (let at = 0; at + parts.length <= list.length; at++) if (parts.every((one, step) => word(at + step) === one || (one === "per" && word(at + step) === "/"))) { parts.forEach((one, step) => oftenAt.add(at + step)); break; } }
    // Words in quotes are the search, whole
    const quoted = [...text.matchAll(/"([^"]+)"/g)].map(one => one[1].trim().toLowerCase()).filter(Boolean);
    const things = [], words = quoted.length ? quoted : groups(0, list.length, at => used.has(at) || left.has(at) || taken.has(at) || oftenAt.has(at), things);
    for (const one of named) if (!left.has(one.at[0]) && !things.some(([from, to]) => one.at[0] < to && one.at[1] > from)) things.push(one.at);

    const status = STATUSES.find(([pattern]) => pattern.test(plain));
    let state = null;
    for (const [code, name] of Object.entries(states)) {
      if (new RegExp(`\\b${name.toLowerCase()}\\b`).test(plain) && !(state && name.length < states[state].length)) state = code;
    }
    if (!state) for (const one of list) {
      const code = one.word.toUpperCase();
      if (one.word.length === 2 && states[code] && (!WORDY.test(one.word) ? true : text.slice(one.from, one.to) === code && text !== text.toUpperCase())) { state = code; break; }
    }
    const years = dates.filter(one => !one.out && one.from && one.to && one.from.endsWith("-01-01") && one.to.endsWith("-12-31")).map(one => Number(one.from.slice(0, 4)));

    // The person's own names said where a thing would be ("spent on taxes", not "are my taxes due"), whose words aren't
    // keywords (Matcher.js)
    // (With no word of spending, paying, or finding, "on my calendar" is the calendar, and "late on rent" isn't an entry)
    const bought = /\b(spen[dt]|spending|pa(y|id|ying)|put|went|goes|go|going|cost|costs|bought|buy|total|totals|charge[ds]?|find|search|look|made|make|got|get|getting|earned?|came|every)\b/.test(plain);
    const place = (at) => /^(on|for|at|to|from|toward|towards|called|named|find|every|"|besides|except|without|minus|counting|including)$/.test(word(at));
    const own = named.filter(one => one.whole && bought && (place(one.at[0] - 1) || (/^(the|my|our)$/.test(word(one.at[0] - 1)) && place(one.at[0] - 2)) || (/^(and|or)$/.test(word(one.at[0] - 1)) && named.some(other => other.at[1] === one.at[0] - 1)))).map(one => text.slice(list[one.at[0]].from, list[one.at[1] - 1].to));
    const bare = ({ at, also, ...one }) => one;
    return {
      text, dates: dates.map(bare), ...Object.fromEntries(Object.entries(amounts).map(([name, value]) => [name, Array.isArray(value) ? value.map(bare) : value])),
      every: often, out, not, names: named.map(bare), own, words, status: status ? status[1] : null, state, year: years[0] ?? null, order, digits,
      covered: (at) => used.has(at) || left.has(at) || taken.has(at) || oftenAt.has(at) || named.some(one => at >= one.at[0] && at < one.at[1]), list,
      // (Where each kind of detail is, for follow())
      spots: { dates: dates.filter(one => !one.out).map(one => one.at), things: things.sort((a, b) => a[0] - b[0]), amounts: [["amount", amounts.money], ["amount", amounts.numbers.filter(one => !one.count)], ["percent", amounts.percents], ["length", amounts.lengths]].flatMap(([kind, some]) => some.map(({ at }) => ({ kind, at }))) }
    };
  }

  // A question as it may leave the device (Help Bob Learn): private details covered, a name from the budget as what it is
  // ("what's in {account}"), and every digit as #. One word of a longer name counts too, unless it's an everyday word or one
  // of his keywords
  function nameless(question) {
    const text = masked(clean(question)), list = pieces(text).filter(one => /[\p{L}\p{N}]/u.test(one.word)), found = namesIn(list);
    list.forEach(({ word }, at) => {
      if (word.length < 3 || SHARED.has(word) || KIND.has(word) || FRAME.has(word) || isKeyword(word) || found.some(one => at >= one.at[0] && at < one.at[1])) return;
      const whose = names.find(one => one.words.length > 1 && one.words.some(other => other.length > 2 && alike(word, other)));
      if (whose) found.push({ kind: whose.kind, at: [at, at + 1] });
    });
    let out = text, start = Infinity;
    for (const { kind, at: [from, to] } of found.sort((a, b) => b.at[0] - a.at[0])) {
      if (list[to - 1].to > start) continue;
      start = list[from].from;
      out = `${out.slice(0, start)}{${kind}}${out.slice(list[to - 1].to)}`;
    }
    return out.replace(/\d/g, "#");
  }

  // Whether a message is nothing but details, with at most a word like "what about" around them
  const AROUND = /^(and|or|but|what|whats|how|about|same|thing|for|the|a|an|in|on|at|of|to|from|with|instead|ok|okay|so|then|now|also|too|just|only|no|i|we|meant|mean|my|our|it|is|if|its|was|this|that|try|do|make|show|me|see|well|maybe|please|say|said|rather|than|put|use|be|bob|hey|by|as|would|with|down)$/;
  const SUM = /\d\s*(%|percent)?\s*(of|off|x|times|plus|minus|divided by|over|[+*\/\u00d7\u00f7-])\s*\$?\s*\d/i; // (A sum is a question of its own: "15% of 80")
  function only(question) {
    const { list, covered, status, state, dates } = read(question);
    if (!dates.length && SUM.test(question)) return false;
    const said = list.map((one, at) => [one, at]).filter(([one]) => /[\p{L}\p{N}]/u.test(one.word));
    const details = said.filter(([one, at]) => covered(at) || (status && /^(single|married|filing|file|jointly|joint|separately|head|household|house|hold|hoh|widow|widower|spouse|mfj|mfs)$/.test(one.word)) || (state && (one.word.toUpperCase() === state || states[state].toLowerCase().split(" ").includes(one.word))));
    return details.length > 0 && said.every(([one, at]) => details.some(([, spot]) => spot === at) || AROUND.test(one.word));
  }

  // The details beside a request that it has none of its own of. (What it's about is one thing: its names and its words)
  const about = ({ names, words }) => names.length || words.length;
  function withBeside(found, beside, options) {
    const { covered, list, spots, ...more } = read(beside, options), empty = (value) => value === null || value === undefined || (Array.isArray(value) && !value.length);
    const mine = about(found) ? ["names", "words", "own"] : [];
    return { ...found, ...Object.fromEntries(Object.entries(more).filter(([name, value]) => !["text", "out", "not", ...mine].includes(name) && empty(found[name]) && !empty(value))) };
  }
  // The last question with what a follow-up changes: "how much did I spend on coffee this month" and "what about gas" are "how
  // much did I spend on gas this month". A day, an amount, or a thing takes the place of the one there; what has no place
  // there ("without Starbucks", "for married") goes after it
  const OPENING = /^((no|nope|ok|okay|oh|wait|actually|sorry|but|and|so|then|well|alright|hmm|um)\b[\s,]*)*((i (meant|mean|said|was asking about)|what about|what if (it's|its|it is|it was)|how about|same (thing )?(for|with|but)|make (it|that)|try|instead of that)\s+)?/i;
  const ROLE = /\b(down|extra|more|less|(a|per|each|every) (day|week|month|year|paycheck)|tip|people|ways|interest|fee|fees)\b/;
  const TOO = /\b(too|also|as well)\b/i;
  function follow(last, said, options = {}) {
    const was = read(last, options), rest = clean(said).replace(OPENING, "") || clean(said), now = read(rest, options);
    const part = (from, [start, end]) => from.text.slice(from.list[start].from, from.list[end - 1].to), before = (from, [start]) => from.list[start - 1]?.word || "";
    const edits = [], extra = [], whole = rest.replace(/[?.!\s]+$/, "");
    // (from and to are the last question's pieces)
    const swap = ([start, end], text) => edits.push([was.list[start].from, was.list[end - 1].to, text]);
    const drop = (spots) => { for (const [start, end] of spots) swap([/^(and|or|,|&)$/.test(was.list[start - 1]?.word || was.list[start - 1]?.raw || "") ? start - 1 : start, end], ""); };
    const about = now.spots.things.map(at => part(now, at)).filter(one => !/^(instead|hers|his|theirs|others?|that|those|it|one|ones)$/i.test(one));

    // ("The week before" is the one before the last question's days, and "since then" all since)
    const beside = /^(since then|after that|the (day|week|month|year) (before|after)( that)?)$/i.exec(whole), [had] = was.dates.filter(one => !one.out && one.from && one.to);
    if (beside && had) {
      const [, , unit, side] = beside.map(one => one?.toLowerCase()), from = timeOf(had.from), to = timeOf(had.to), us = (time) => { const { year, month, day } = partsOf(time); return `${month}/${day}/${year}`; };
      const days = !unit ? [to + DAY, Math.max(today, to + DAY)] : side === "before" ? [away(from, unit, -1), from - DAY] : [to + DAY, away(to + DAY, unit, 1) - DAY], text = days[0] === days[1] ? us(days[0]) : `${us(days[0])} to ${us(days[1])}`;
      const [first, ...others] = was.spots.dates;
      swap(first, text);
      drop(others);
    } else if (now.spots.dates.length) {
      const days = now.spots.dates.map(at => `${/^(on|by|in|for)$/.test(before(now, at)) && !was.spots.dates.length ? `${before(now, at)} ` : ""}${part(now, at).replace(/^about /i, "")}`).join(" and ");
      const [first, ...others] = /\b(than|vs|versus|compared?)\b/i.test(was.text) ? [...was.spots.dates].reverse().slice(0, 1) : was.spots.dates;
      if (first) {
        const fits = !/^(on|in|by|at|for)$/.test(before(was, first)) || /^(\d|the \d|[a-z]+(uary|ch|il|ay|ne|ly|st|er|day)\b)/i.test(days);
        swap(fits ? first : [first[0] - 1, first[1]], days);
        drop(others);
      } else extra.push(days);
    }

    if (now.out.length) extra.push(whole);
    else {
      const amounts = now.spots.amounts, role = amounts.length > 0 && ROLE.test(rest.toLowerCase()) && !ROLE.test(was.text.toLowerCase());
      if (role) extra.push(whole);
      else for (const { kind, at } of amounts) {
        const there = was.spots.amounts.find(one => one.kind === kind);
        const mine = part(now, at);
        if (there) swap(there.at, /^\$/.test(part(was, there.at)) && /^\d/.test(mine) && !/dollar|buck/i.test(mine) ? `$${mine}` : mine);
        else extra.push(`${/^(at|for|with|of|over|under|in)$/.test(before(now, at)) ? `${before(now, at)} ` : ""}${part(now, at)}`);
      }
      if (now.status && !role) {
        const [pattern] = STATUSES.find(([, name]) => name === was.status) || [], there = pattern?.exec(was.text.toLowerCase());
        if (there) edits.push([there.index, there.index + there[0].length, ` for ${whole.replace(/^for /i, "")} `]); else extra.push(whole);
      } else if (now.state && !role) {
        const there = was.state && new RegExp(`\\b(${states[was.state]}|${was.state})\\b`, "i").exec(was.text);
        if (there) edits.push([there.index, there.index + there[0].length, states[now.state]]); else extra.push(`in ${states[now.state]}`);
      } else if (about.length && !role) {
        const [first, ...others] = was.spots.things.filter(at => before(was, at) !== "how"), together = about.join(" and "), end = others.at(-1) || first;
        if (first && TOO.test(rest)) edits.push([was.list[end[1] - 1].to, was.list[end[1] - 1].to, ` and ${together}`]);
        else if (first) { swap(first, together); drop(others); }
        else extra.push(`${/^(on|for|from|at|to|in|with)$/.test(before(now, now.spots.things[0])) ? `${before(now, now.spots.things[0])} ` : ""}${together}`);
      }
    }
    // (Nothing in it that he knows: it's said after the question, for the tool to read)
    if (!edits.length && !extra.length) extra.push(whole);
    let text = was.text;
    for (const [from, to, words] of edits.sort((a, b) => b[0] - a[0])) text = text.slice(0, from) + words + text.slice(to);
    return `${text.replace(/[?.!\s]+$/, "")} ${extra.join(" ")}`.replace(/\s+/g, " ").trim();
  }

  return { follow, read: (question, { beside = "", ...options } = {}) => { const { covered, list, spots, ...found } = read(question, options); return beside ? withBeside(found, beside, options) : found; }, only, nameless };
}
