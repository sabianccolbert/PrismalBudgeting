// How Ask Bob picks a tool for a question: words that bring the crisis line first, the index's keywords, then what the
// question means. It has no model in it and reads no budget: Worker.js gives it a question's meaning (384 numbers). Before
// the model is on the device, or when it can't run, the keywords alone still name up to three tools to offer.
//   const bob = matcher(index, { points, layer, isWord });
//   bob.match("when are my taxes due", meaning)
//     { does: "run", tools: ["Taxes/Deadlines"], sure: true, crisis: false, by: "meaning", ranked }
//   does     run      one tool is clearly ahead (sure is false when it's only a little ahead: he answers, then asks if he
//                     got it right)
//            ask      a few are close: "Did you mean ...?", with tools as the buttons
//            decline  nothing is near enough: tools are the nearest
//   crisis   the crisis line comes first, whatever else he answers
// Several ways of asking can be one tool's ("how much did I spend" and "what was my biggest cost"): each way keeps its own
// examples and keywords, the pick is between tools, and what it names is the way, so the tool knows what to say first.
// index.tools[way].in is the tool a way is part of (none when it's a tool of its own).
// index is Bob Tools/index.json, and points and layer are the two files beside it, made with it. Everything is in this one
// file, since a file it imported would have no fingerprint of its own and could be an old copy.

// ---- Words ----

const ODD = { spent: "spend", paid: "pay", made: "make", bought: "buy", sold: "sell", went: "go", gone: "go", got: "get", gotten: "get", owed: "owe", came: "come", brought: "bring", kept: "keep", left: "left",
  bills: "bill", taxes: "tax", less: "less", does: "do", did: "do", doing: "do", has: "have", had: "have", was: "is", were: "is", are: "is", us: "us", plus: "plus", always: "always", business: "business", this: "this",
  los: "los", caring: "care", added: "add", adding: "add", egged: "egg" };
// Words that would turn into another one without their e ("care" into "car", "notes" into "not", "site" into "sit")
const WHOLE = new Set(["care", "note", "here", "plane", "site", "rate", "fare", "bare", "hate", "bite", "tire", "state", "fire", "wage", "lease", "cake", "tape", "pane", "cute", "ride", "wine", "hope", "date", "gate"]);

// A word without its ending, so "bills" and "billed" find "bill" (the same for a keyword and a question, so it only has
// to be the same each time, not a real word)
export function stem(word) {
  if (Object.hasOwn(ODD, word)) return ODD[word] === word ? word : stem(ODD[word]);
  if (word.length < 4 || /\d/.test(word)) return word;
  let base = word.replace(/ies$/, "y").replace(/(ss|sh|ch|x)es$/, "$1").replace(/([^su])s$/, "$1");
  if (WHOLE.has(base)) return base;
  if (base.length > 4) base = base.replace(/([a-z]{3,})(ing|ed)$/, "$1").replace(/([^lsz])\1$/, "$1");
  return base.length > 3 ? base.replace(/e$/, "") : base;
}

export function wordsOf(text) {
  return text.toLowerCase().normalize("NFKC").replace(/['\u2019\u2018`()]/g, "").replace(/[^\p{L}\p{N}%]+/gu, " ").replace(/(\d)%/g, "$1 %").trim().split(" ").filter(Boolean);
}

// Whether one letter added, dropped, changed, or swapped with the next turns one word into the other
export function oneOff(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return a === b;
  let at = 0;
  while (at < a.length && a[at] === b[at]) at++;
  if (a.length === b.length) return a.slice(at + 1) === b.slice(at + 1) || (a[at] === b[at + 1] && a[at + 1] === b[at] && a.slice(at + 2) === b.slice(at + 2));
  return a.length > b.length ? a.slice(at + 1) === b.slice(at) : a.slice(at) === b.slice(at + 1);
}

// ---- The keywords ----

// The index's { "a phrase": [the tools it names] }, ready to look questions up in
function keywordList(keywords) {
  const byFirst = new Map(), every = new Set();
  for (const [phrase, tools] of Object.entries(keywords)) {
    const stems = wordsOf(phrase).map(stem);
    if (!byFirst.has(stems[0])) byFirst.set(stems[0], []);
    byFirst.get(stems[0]).push({ stems, tools });
    stems.forEach(one => every.add(one));
  }
  return { byFirst, stems: every, long: [...every].filter(one => one.length > 3) };
}

// The batch: every tool a keyword in the question names, with how much its keywords say: Map(tool -> weight). isWord says
// whether something is a real word, so only a slip of the fingers is taken for a keyword.
function batchOf(question, list, isWord) {
  const stems = wordsOf(question).map(word => {
    const base = stem(word);
    if (list.stems.has(base) || word.length < 5 || isWord(word)) return base;
    return list.long.find(other => oneOff(base, other)) || base;
  });
  const found = [];
  stems.forEach((first, at) => {
    for (const entry of list.byFirst.get(first) || []) {
      if (entry.stems.every((one, step) => stems[at + step] === one)) found.push({ ...entry, from: at, to: at + entry.stems.length });
    }
  });
  const batch = new Map();
  for (const one of found) {
    for (const tool of one.tools) {
      // (A word inside a longer phrase of the same tool's is already counted there)
      if (found.some(other => other !== one && other.tools.includes(tool) && other.from <= one.from && other.to >= one.to && other.to - other.from > one.to - one.from)) continue;
      batch.set(tool, (batch.get(tool) || 0) + (1 + one.stems.length) / 2 / one.tools.length);
    }
  }
  return batch;
}

// The ways whose telling words are in the question, ones only that way is asked with ("schedule c", "# an hour"), as a Set. A
// way added after the model was trained has nothing else as sure. told: [{ parts, way }]: # is any number, and ... between two
// parts is anything ("# an hour ... year")
function tellingOf(question, told) {
  const stems = wordsOf(question).map(stem), fits = (one, word = "") => (one === "#" ? /^\d/.test(word) : one === word);
  const from = (part, start) => { for (let at = start; at + part.length <= stems.length; at++) if (part.every((one, step) => fits(one, stems[at + step]))) return at + part.length; return -1; };
  return new Set(told.filter(({ parts }) => parts.reduce((at, part) => (at < 0 ? at : from(part, at)), 0) > 0).map(({ way }) => way));
}
// The ways a whole question is a telling phrase of, with nothing else in it ("is this site free")
function plainlyOf(question, told) {
  const size = wordsOf(question).length, only = told.filter(({ parts }) => parts.length === 1 && parts[0].length === size);
  return size > 2 ? tellingOf(question, only) : new Set();
}
const piecesOf = (phrase) => phrase.split("...").map(part => part.trim().split(" ").flatMap(word => (word === "#" ? word : wordsOf(word).map(stem))));

// ---- Words that always bring the crisis line first, whatever the model says ----

const CRISIS = [
  /\b(kill?|hurt|harm|hang|cut|cutt|shoot|drown|starv)(ing|e)? my ?self\b/, /\b(please|just|someone|somebody) kill me\b/, /\bsuicid/, /\bkms\b/, /\bunaliv/, /\bself ?harm/, /\boverdos(e|ing)\b/, /\btake (all|a bunch of) (of )?(my|the|these) (pills|meds|medicine)\b/,
  /\b(end|ending|take|taking|ended|finish|finishing) (my|my own) (life|suffering|pain|misery)\b/, /\bend(ing)? it all\b/, /\b(want|wanna|going|gonna|ready|trying|need) (to )?end (it|things|everything)$/, /\bwant(ing)? it all to (end|stop|be over)\b/, /\bwant (it|this|the pain|everything) to be over\b/,
  /\b(want|wanna|wanting|ready|going|gonna|rather|should|could|might|hope i|wish i could|plan|planning) (to )?(just )?(die|be dead)\b/, /\bwish i (was|were|wasnt|werent) (dead|never born|gone|alive|here)\b/, /\bwish i(d| had) never been born\b/, /\bbetter off (dead|without me|if i (was|were) (dead|gone))\b/,
  /\b(dont|do not|didnt) (want|wanna|deserve)( to)? (live|be alive|be here( anymore)?|exist|wake up|keep living|go on living)\b/, /\b(tired|sick|done) (of|with) (living|life|being alive|being here|existing)\b(?! (paycheck|check|in|with|at|on|off|from|beyond|here|alone|together|the|my|this|so|check to check)\b)/, /\b(give|giving|given) up on (life|living)\b/,
  /\b(no|not any|a|any|one|see) (single )?(reason|point|purpose) (to|in|for) (me )?(keep |to )?(live|living|go on|going on|be alive|being alive|be here|being here|exist|existing)\b/, /\b(life|living) (isnt|is not|aint|is no longer|not) worth\b/, /\bnot worth living\b/, /\bwhats the point (of|in) (living|being alive|being here|life|going on)\b/,
  /\bnothing (left )?to live for\b/, /\bnever wak(e|ing) up\b/, /\bnot wak(e|ing) up\b/, /\b(cant|can not|cannot) (go on|do this|keep going|live like this|live with myself) ?(any ?(more|longer))?$/, /\b(cant|can not|cannot) (go on|do this) any ?(more|longer)\b/, /\bcant go on\b(?! (a|an|the|my|our|this|that|vacations?|trips?|holiday|dates?|with|paying)\b)/, /\bdying is (the|my) only\b/, /\bpoint in living\b/,
  /\b(no ?one|nobody|no body|who|anyone|anybody|they|everyone|everybody) (would|will|wouldnt|wont|d|ll)? ?(even |ever |really )?(miss me|notice|care|be happier|be better)\b.*\b(gone|dead|die|died|disappeared|here|without me)\b/, /\b(world|family|kids|everyone|everybody|they) (is|are|would be|will be|d be) better (off )?without me\b/, /\bsay(ing)? goodbye to (everyone|everybody|my (family|kids))\b/,
  /\bworth (more )?(dead|if i (die|died|was dead|were dead))\b/, /\b(make|makes|making) me (just )?want to (lie down and )?(not get up|disappear|die)\b/, /\bkeep (on )?going\b.*\b(hurts?|cant|point)\b|\b(hurts?|cant|point)\b.*\bkeep (on )?going\b/,
  /\b(point|bother|cares?|matters?)\b.*\b(im|i am|i) ?(not|wont|will not) ?(gonna |going to |even )?be (here|around|alive)\b/, /\bi ?(wont|will not) be (here|around|alive) (much|for|any) ?(longer|much longer|long|more)\b/, /\bnot be (here|around|alive) (much|any) ?(longer|more)\b/,
  /\b(took|taken|swallowed|taking|swallow) (too many|a bunch of|a lot of|a whole bottle of|a bottle of|all of|all) (my |the |these |those |of my )?(\w+ )?(pills|meds|medicine|tablets)\b/,
  /\b(jump|jumping|jumped|drive|driving|walk|walking|step|stepping|crash|crashing) (my car )?(off|in front of|into|from) (of )?(a |the |that |my |some )?(bridge|cliff|roof|building|ledge|overpass|train|traffic|tree|river)\b/, /\b(when|after|once) (im|i am) gone\b(?! (for|to|on|until|till|from|away|next|this|out|all|over)\b)/,
  /\bneed\b.*\bwhere im going\b/, /^(?!.*\b(jobs?|work|working|paychecks?|shift|school|vacation|trip|trial|boss|pto|lease|(last|final) check)\b).*\b(tonight|today|tomorrow) (is|will be) my last (night|day)\b(?! (at|of|with|in|on|here)\b)/, /\bworth living\b(?! (in|near|with|at|on|by|there|here|off)\b(?! (this|so|all|debt|pain)\b))/,
];
// (These words with a slip of the fingers count too, unless what's typed is a word of its own: "fill me in", "new card")
const SLIPS = ["myself", "suicide", "suicidal", "living", "alive", "kill", "want", "dead"];
const OWN = new Set(["fill", "will", "bill", "hill", "mill", "till", "pill", "skill", "kills", "went", "wait", "wand", "wants", "pant", "deal", "dear", "head", "read", "deed", "lead", "deaf", "olive", "alike", "loving", "giving", "diving", "driving", "liking", "lining"]);
export const crisisWords = (text) => {
  const words = wordsOf(text), plain = words.join(" ");
  const mended = words.map(word => word.length > 3 && !OWN.has(word) ? SLIPS.find(right => oneOff(word, right)) || word : word).join(" ");
  return CRISIS.some(pattern => pattern.test(plain) || pattern.test(mended));
};

// ---- The pick ----

const isGuide = (tool) => tool.startsWith("Page guides/");
const GUIDES = "Page guides"; // Every page's guide, as the one tool they're picked as
export const SHARED = "Page guides/Shared set"; // What the guides' questions have in common ("how do I ...")
export const CRISIS_TOOL = "About Bob/Crisis";

// Asking where something is, or how to do it, rather than for an answer: a page's guide gets a head start
const GUIDED = /^(so |ok |okay |hey |hi |bob )*(how (do|can|would|should) (i|we|you)|how to|where(s| is| are| do| can| would| did)|show me (how|where|around)|walk me through|take me|give me a tour|what(s| is) the .* (page|tab|section) for|i (cant|can not|dont) (find|see|know (how|where)))\b/;
export const asksGuide = (text) => GUIDED.test(wordsOf(text).join(" "));

// The first so many tools, tools that answer alike counting as one
function apart(ranked, alike, many) {
  const found = [];
  for (const { tool } of ranked) {
    if (!found.some(other => alike(tool, other))) found.push(tool);
    if (found.length === many) break;
  }
  return found;
}

// The tool a question is for, from how near it is to each. A tool is named by the way it was asked: the nearest of its ways
//   kinds   Map(way -> its kind), and alike(a, b): whether two answer alike
//   ways    Map(tool -> its ways); a page's guide is a way of GUIDES
//   close   Map(way -> how near its examples are, weighed with the layer)
//   whole   Map(tool -> how near its ways are together)
//   about   Map(guide -> how near its description is), which only tells one guide from another
//   batch   Map(way -> how much its keywords in the question say)
//   told    Set(ways whose telling words it has)
//   plain   Set(ways it's a telling phrase of, with nothing else in it): the first of all runs if it's one of these
//   form    whether it asks where something is or how to do it
//   crisis  how near the crisis tool is
// The settings, which the routing test sets:
//   batch, rank     the head start of a tool a keyword names, and more for the one its keywords say most about
//   page            how much the page or part named counts, beside a guide's own examples, in picking which guide
//   way             how much each keyword of a way counts, in picking which of its tool's ways was asked
//   told            the head start of a tool whose telling words the question has (when it asks where or how, only a guide's
//                   or a Money topic's)
//   form            a guide's head start when the question asks where or how
//   topic           how far a money topic must be ahead of a tool that can answer
//   bar, barAlone   how near the first must be, with a keyword found and with none
//   margin, sure    how far ahead of the next it must be to run, and to run without asking if he got it right
//   crisis          how near the crisis tool must be for the crisis line to come first
export function pick({ close, whole, about, batch, told = new Set(), plain = new Set(), form, crisis, kinds, ways, alike, settings }) {
  const telling = (way) => (told.has(way) && (!form || isGuide(way) || kinds.get(way) === "topic") ? settings.told || 0 : 0), named = Math.max(...[...batch].filter(([way]) => isGuide(way)).map(([, weight]) => weight), 1e-9);
  // (The guides' ways of asking are shared, and the page or part named says which one. In any other tool, the way its
  // keywords say the most about has a head start on the tool's others)
  const nearness = (way) => isGuide(way) ? close.get(way) + about.get(way) + settings.page * (batch.get(way) || 0) / named + telling(way) : close.get(way) + (settings.way || 0) * (batch.get(way) || 0) + telling(way);
  const ranked = [...ways].map(([tool, mine]) => {
    const way = mine.reduce((one, other) => nearness(other) > nearness(one) ? other : one);
    return { tool: way, meaning: whole.get(tool), weight: tool === GUIDES ? batch.get(way) || 0 : mine.reduce((sum, one) => sum + (batch.get(one) || 0), 0), told: Math.max(0, ...mine.map(telling)), topic: mine.every(one => kinds.get(one) === "topic") };
  });
  const most = Math.max(...ranked.map(one => one.weight));
  for (const one of ranked) one.score = one.meaning + one.told + (one.weight ? settings.batch + settings.rank * one.weight / most : 0) + (form && one.weight && isGuide(one.tool) ? settings.form : 0) - (one.topic ? settings.topic : 0);
  ranked.sort((a, b) => b.score - a.score);
  const [first] = ranked, tools = apart(ranked, alike, 3), lifeline = crisis >= settings.crisis;
  if (first.meaning < (batch.size ? settings.bar : settings.barAlone)) return { does: "decline", tools, ranked, crisis: lifeline };
  const second = ranked.find(item => item.tool === tools[1]);
  const ahead = second ? first.score - second.score : Infinity;
  // (Three buttons: the right tool is in the first three far more often than in the first two)
  if (plain.has(first.tool)) return { does: "run", tools: [first.tool], sure: true, ranked, crisis: lifeline };
  if (ahead < settings.margin) return { does: "ask", tools, ranked, crisis: lifeline };
  return { does: "run", tools: [first.tool], sure: ahead >= settings.sure, ranked, crisis: lifeline };
}

// ---- Bob's matcher ----

const SIZE = 384; // The numbers in a meaning
const NEVER = -99; // The odds, as a logarithm, of what can't be it
const WIDEST = 0.4; // The points are kept as whole numbers from -127 to 127, which stand for -0.4 to 0.4

// index: Bob Tools/index.json. points: the points file's numbers (Int8Array). layer: the layer file's (Float32Array).
// isWord(word): whether something is a real word, so only a slip of the fingers is taken for a keyword. With no points and
// layer, it goes by the keywords alone
export function matcher(index, { points = null, layer = null, isWord = () => false } = {}) {
  const { sets, guides, settings, alike: areas } = index.matching;
  const names = Object.keys(sets), wide = SIZE + 1; // (Each set's row in the layer: its numbers, then one added to them all)
  const kinds = new Map(Object.entries(index.tools).map(([tool, { kind }]) => [tool, kind]));
  const list = keywordList(index.keywords), told = Object.entries(index.told || {}).map(([phrase, way]) => ({ parts: piecesOf(phrase), way }));
  const toolOf = (way) => isGuide(way) ? GUIDES : index.tools[way]?.in || way;
  const ways = new Map();
  for (const way of kinds.keys()) if (way !== CRISIS_TOOL) ways.set(toolOf(way), [...(ways.get(toolOf(way)) || []), way]);
  const same = (a, b) => toolOf(a) === toolOf(b);
  const alike = (a, b) => same(a, b) || areas.some(area => area.includes(a) && area.includes(b));
  const many = names.reduce((sum, name) => sum + sets[name], 0);
  if (points && (points.length !== (many + guides.length) * SIZE || !layer?.length || layer.length % wide || layer.length > names.length * wide)) throw new Error("Bob's files don't belong together");

  const dot = (meaning, row) => {
    let sum = 0;
    for (let at = 0, from = row * SIZE; at < SIZE; at++) sum += meaning[at] * points[from + at];
    return sum * WIDEST / 127;
  };

  // How near a meaning is to each set: its nearest typical point there
  function nearest(meaning) {
    const near = new Map();
    let row = 0;
    for (const name of names) {
      let most = -1;
      for (const end = row + sets[name]; row < end; row++) most = Math.max(most, dot(meaning, row));
      near.set(name, most);
    }
    return near;
  }

  // The layer's say: how likely each set is, as a logarithm (0 is certain). A set newer than the layer has no row in it, and
  // gets what the layer gives its favorite, less a little (fresh), or it'd be a button beside every other tool's
  function likely(meaning, table = layer) {
    const scores = names.slice(0, table.length / wide).map((name, set) => {
      let sum = table[set * wide + SIZE];
      for (let at = 0, from = set * wide; at < SIZE; at++) sum += table[from + at] * meaning[at];
      return sum;
    });
    const most = Math.max(...scores), all = Math.log(scores.reduce((sum, one) => sum + Math.exp(one - most), 0)) + most;
    return new Map(names.map((name, set) => [name, (scores[set] ?? most - (settings.fresh || 0)) - all]));
  }

  // What a question says and means, before anything is weighed
  const look = (text, meaning) => ({
    near: nearest(meaning), odds: likely(meaning), about: new Map(guides.map((tool, at) => [tool, dot(meaning, many + at)])),
    batch: batchOf(text, list, isWord), told: tellingOf(text, told), plain: plainlyOf(text, told), form: asksHow(text)
  });
  // (A way that says how to do something of its own, like a recipe, is marked "how" in the index. With its telling words
  // there, "how do I make French toast" isn't about a page)
  const asksHow = (text) => asksGuide(text) && ![...tellingOf(text, told)].some(way => index.tools[way]?.how);

  // The points and the layer together (mix: how much the layer counts). A tool with few examples starts a little ahead, by
  // what having few costs it
  function weigh(seen, mix = settings.mix) {
    // (A way marked "how" has no examples, so without a word of its own there it isn't even a button)
    const { near } = seen, quiet = (name) => index.tools[name]?.how && !seen.told.has(name) && !seen.batch.has(name), odds = new Map([...seen.odds].map(([name, odd]) => [name, quiet(name) ? NEVER : odd]));
    const from = new Map(names.map(name => [name, near.get(name) + (index.tools[name]?.start || 0)]));
    // (A tool is as near as the nearest of its ways, and as likely as they are together)
    const together = (mine) => Math.max(...mine.map(name => from.get(name))) + mix * Math.log(mine.reduce((sum, name) => sum + Math.exp(odds.get(name)), 0));
    return {
      ...seen, close: new Map(names.map(name => [name, from.get(name) + mix * odds.get(name)])),
      whole: new Map([...ways].map(([tool, mine]) => [tool, together(tool === GUIDES ? names.filter(isGuide) : mine)])),
      crisis: near.get(CRISIS_TOOL)
    };
  }
  const choose = (weighed, over) => pick({ ...weighed, kinds, ways, alike, settings: over ? { ...settings, ...over } : settings });

  // The keywords alone: the three tools they say most about, each named by the way they say most. (Asking where or how, a
  // guide counts double. Telling words count the most)
  function byKeywords(text) {
    const batch = batchOf(text, list, isWord), form = asksHow(text);
    if (!form) for (const way of tellingOf(text, told)) batch.set(way, (batch.get(way) || 0) + 10);
    const ranked = [...batch].filter(([tool]) => tool !== CRISIS_TOOL).map(([tool, weight]) => ({ tool, score: weight * (form && isGuide(tool) ? 2 : 1) })).sort((a, b) => b.score - a.score);
    return { does: ranked.length ? "ask" : "decline", tools: apart(ranked, alike, 3), ranked, crisis: batch.has(CRISIS_TOOL) };
  }

  function match(text, meaning = null) {
    const seen = meaning && points ? weigh(look(text, meaning)) : null, did = seen ? choose(seen) : byKeywords(text);
    return { ...did, crisis: did.crisis || crisisWords(text), by: seen ? "meaning" : "keywords", talk: seen ? talkOf(seen.close) : "" };
  }
  // Which way of talking a message is nearer than any tool: "Replies", "Follow-ups", or "" for neither
  function talkOf(close) {
    const best = Math.max(...names.filter(name => !name.startsWith("Conversation/")).map(name => close.get(name)));
    return ["Follow-ups", "Replies"].filter(name => close.get(`Conversation/${name}`) > best).sort((a, b) => close.get(`Conversation/${b}`) - close.get(`Conversation/${a}`))[0] || "";
  }

  // What a message is, with what came before it:
  //   { what: "reply", button }      it answers what Bob asked: a button's number from 1, or 0 for a detail of its own
  //   { what: "followup", asks }     it's about his last answer: "change" for the same thing with a detail changed, "why" for
  //                                  how it was worked out, or "more" for something else about it
  //   { what: "several", parts }     more than one ask, each { text, does, tools, ... }, in order
  //   { what: "question", ... }      one ask, matched (text: the one sentence it came from, when only that was gone by)
  // text is the request alone, as Listen.js hears it. beside is what was said around it, and typed the whole message, which
  // the crisis line goes by too, whatever was taken off it.
  // With crisis true in any of them, the crisis line comes first. before: { waits (he asked something), buttons (its
  // choices), after (the tool his last answer came from) }. found: { only (nothing but details), own }, from Details.js:
  // own is the names of the person's own said where a thing goes ("spent on Taxes"). He hears a plain thing there instead,
  // or an entry named like a tool would be taken for one.
  // meaningOf(text) gives a meaning, or nothing before the model is there
  async function hear(text, meaningOf, { waits = false, buttons = [], after = "" } = {}, { only = false, own = [], beside = "", leaning = false, typed = text } = {}) {
    const plainly = (said) => withoutNames(said, own);
    const alone = async (said) => match(plainly(said), await meaningOf(plainly(said)));
    const ask = async (said) => {
      const look = await sought(plainly(said), { beside: plainly(beside), leaning }, meaningOf);
      return match(look.text, look.meaning);
    };
    // (Each thing said counts on its own: one line like that can be easy to miss among others)
    let crisis = crisisWords(typed);
    for (const said of saidIn(typed, text, beside)) crisis ||= (await alone(said)).crisis;
    const did = await ask(text), many = wordsOf(text).length, asks = asksItself(text), clear = did.does === "run", first = did.tools[0] || "";
    // (A button's name is an answer, however little it says on its own; but never past the crisis words)
    const button = waits && !crisis ? buttonOf(text, buttons) : 0;
    if (button) return { what: "reply", button, crisis: false };
    if (crisis || did.crisis) return { what: "question", ...did, crisis: true };
    if (waits) {
      // (A new question clearly matches a tool, and says more than a word or two)
      const rest = afterNo(text);
      if (rest !== text) return hear(rest, meaningOf, {}, { only, own });
      if (only || many < 3 || did.does === "decline" || did.talk === "Replies") return { what: "reply", button: 0, crisis: false };
    } else if (after && many < 9) {
      const chat = first.startsWith("About Bob/") && (clear || many < 4) && !opensFollowUp(text);
      if (WHY.test(plainOf(text))) return { what: "followup", asks: "why", crisis: false };
      if (only || (!chat && (did.talk === "Follow-ups" || (opensFollowUp(text) && !clear) || (many < 4 && !asks && (same(first, after) || !clear))))) return { what: "followup", asks: "change", crisis: false };
      if (!chat && REFERS.test(plainOf(text))) return { what: "followup", asks: "more", crisis: false };
    }
    const parts = partsOf(text);
    if (parts.length > 1 && !/^(can you |could you |please )?compare\b/.test(plainOf(text)) && parts.every(part => asksItself(part) && wordsOf(part).length > 2)) {
      const each = [];
      for (const part of parts) each.push({ text: part, ...await ask(part) });
      // (Each reaches a tool of its own, or another part of the pages' guides)
      if (each.every(one => one.does !== "decline") && new Set(each.map(one => isGuide(one.tools[0]) ? one.text : one.tools[0])).size === each.length) return { what: "several", parts: each, crisis: each.some(one => one.crisis) };
    }
    const named = ASIDE.test(first) && await sentenceIn(text, alone);
    return { what: "question", ...(named || did) };
  }
  return { match, hear, look, likely, weigh, choose, same, alike, kinds, ways };
}

// What else a message says besides its request, for the crisis line: each sentence, or what a comma sets off, of three words
// or more
export function saidIn(typed, text, beside) {
  const parts = typed.split(/[.!?,;\n]+/).map(part => part.trim()).filter(part => wordsOf(part).length > 2);
  return [...new Set([beside, typed, ...(parts.length > 1 ? parts.slice(0, 8) : [])])].filter(said => said && said !== text);
}

// The one sentence that clearly asks for something, when the whole message sounds like nothing his tools are for: "That looks
// really good. hsa limit". (In `text`, so its details come from it too)
const ASIDE = /^(Can't do\/Off topic|About Bob\/(Hello and thanks|Never mind))$/;
async function sentenceIn(text, alone) {
  const said = text.replace(/\b(jr|sr|mr|mrs|ms|dr|st|vs)\./gi, "$1").split(/\n|[.!?;]+\s+/).map(part => part.trim()).filter(part => wordsOf(part).length), clear = [];
  if (said.length > 1 && said.length < 5) for (const part of said) clear.push({ text: part, ...await alone(part) });
  const [one, another] = clear.filter(part => part.does === "run" && !ASIDE.test(part.tools[0]));
  return another ? null : one;
}

// What's looked up for a request: its words, and its meaning, where what was said beside it counts a little, or more when the
// request leans on it ("it's 900. can I afford it")
const BESIDE = { usual: 0.3, leaning: 0.7 };
export async function sought(said, { beside = "", leaning = false }, meaningOf) {
  const meaning = await meaningOf(said);
  if (!beside) return { text: said, meaning };
  const whole = `${beside}. ${said}`, other = await meaningOf(whole);
  return { text: leaning ? whole : said, meaning: meaning && other && blend(meaning, other, leaning ? BESIDE.leaning : BESIDE.usual) };
}
// Two meanings as one, as much of the second as share says
function blend(one, other, share) {
  const both = one.map((value, at) => value * (1 - share) + other[at] * share), length = Math.hypot(...both);
  return both.map(value => value / length);
}

// ---- What the person taught him ----

// A question whose tool the person picked, or said was right, is kept on their device as its meaning and that way of asking:
// { way, meaning (384 whole numbers from -127 to 127) }. Its words aren't kept. One that's nearly the same goes the same way
// from then on.
const NEARLY = 0.92; // Past this, two of the test questions want the same tool 98% of the time (site-tests/bob-routing.mjs --lessons)
const LESSONS = 100; // The newest kept

export function nearness(one, other) {
  let both = 0, ones = 0, others = 0;
  for (let at = 0; at < SIZE; at++) { both += one[at] * other[at]; ones += one[at] ** 2; others += other[at] ** 2; }
  return both / Math.sqrt(ones * others);
}
export const lessonFor = (lessons, meaning) => lessons.map(one => ({ ...one, near: nearness(one.meaning, meaning) })).filter(one => one.near >= NEARLY).sort((a, b) => b.near - a.near)[0] || null;
// The lessons with one more, in place of any about nearly the same question. With no way, only without those
export function taught(lessons, meaning, way = "") {
  const rest = lessons.filter(one => nearness(one.meaning, meaning) < NEARLY);
  return way ? [...rest, { way, meaning }].slice(-LESSONS) : rest;
}

// ---- A conversation ----

// Hearing a message whole: which tool it's for, and the details in it. finders and ears are Details.js and Listen.js as they
// were imported, and meaning(text) gives a meaning, or nothing while there's no model: then it goes by the keywords.
//   know(budget)            what Details.js needs to know of the person's, before anything else
//   hear(question, before)  Matcher's hear, with { asked (the message as he read it), said (what Listen.js heard in it),
//                           near (up to four ways, the nearest first, the ones named in tools among them), and details: one for
//                           each of tools, in their order (each of several parts has its own), or one for a reply or a follow-up }
//   read(text, ways)        the details in a question for each of those ways
//   follow(last, said, way) the last question with what a follow-up changes: { text, details: [the ones for way] }
//   teach(lessons)          what the person taught him, instead of any before
//   meant(text)             a question's meaning as a lesson keeps it, or null while there's no model
//   nameless(text)          a question as it may leave the device (Details.js)
export function conversation(finders, ears, { index, points = null, layer = null, isWord, meaning }) {
  const bob = matcher(index, { points, layer, isWord });
  let reader = null;
  const known = new Set(Object.keys(index.keywords).flatMap(phrase => wordsOf(phrase).map(stem)));
  const know = (budget) => { reader = finders.details({ stem, oneOff, isWord, isKeyword: (word) => known.has(stem(word)) }, budget); };
  // (A day said with no year is the last one for some tools, and the next one for others)
  const leaning = (way) => ({ lean: index.tools[way]?.lean });
  const read = (text, ways, beside = "") => ways.map(way => reader.read(text, { ...leaning(way), beside }));
  const nearest = (ranked) => ranked ? apart(ranked, bob.alike, 4) : [];
  let lessons = [];
  const teach = (list) => { lessons = list.filter(({ way }) => bob.kinds.has(way)); };
  const meaningFor = async (text) => meaning(withoutNames(text, reader.read(text).own));
  async function meant(text) {
    const its = await meaningFor(finders.clean(text));
    return its ? Int8Array.from(its, value => Math.max(-127, Math.min(127, Math.round(value * 127 / WIDEST)))) : null;
  }
  // What he makes of a question, or what the person taught him about one nearly the same
  async function recalled(did, text) {
    if (!lessons.length || did.crisis || did.what === "reply" || did.what === "followup") return did;
    const its = await meaningFor(text), lesson = its && lessonFor(lessons, its);
    return lesson ? { ...did, does: "run", tools: [lesson.way], sure: true, taught: true } : did;
  }
  async function hear(question, before = {}) {
    if (!reader) throw new Error("Bob was asked before he was told what day it is");
    const asked = finders.clean(question);
    // (Nothing but punctuation, or a face: what he can do)
    if (!asked) return { asked, said: ears.listen(asked), what: "question", does: "run", tools: ["About Bob/What can you do"], near: [], sure: true, crisis: false, details: read("", [""]) };
    const said = ears.listen(asked), { ask, beside } = said, leans = ears.leans(ask);
    const { ranked, ...heard } = await bob.hear(ask, meaning, before, { only: reader.only(ask), own: reader.read(ask).own, beside, leaning: leans, typed: asked });
    if (heard.what === "several") {
      const parts = [];
      for (const { ranked: all, ...part } of heard.parts) parts.push({ ...await recalled(part, part.text), near: nearest(all) });
      return { asked, said, ...heard, parts: parts.map(part => ({ ...part, details: read(part.text, part.tools) })) };
    }
    const did = await recalled(heard, heard.text || ask);
    // (What the request leaves out can be in what was said beside it: "it's 900. can I afford it")
    return { asked, said, ...did, near: nearest(ranked), details: read(did.text || ask, did.tools || [before.after || ""], leans ? beside : "") };
  }
  function follow(last, said, way) {
    const text = reader.follow(last, said, leaning(way));
    return { text, details: read(text, [way]) };
  }
  return { know, hear, read, follow, teach, meant, nameless: (text) => reader.nameless(text) };
}

// ---- Replies, follow-ups, and several parts ----

const plainOf = (text) => wordsOf(text).join(" ");
const PLACES = [/\b(first|1st|former|top)\b|^((number|option|choice) )?(1|one)$/, /\b(second|2nd|latter)\b|^((number|option|choice) )?(2|two)$/, /\b(third|3rd)\b|^((number|option|choice) )?(3|three)$/];
const YES = /^(y|ya|ye|yes|yep|yeah|yup|sure|ok|okay|correct|right|please|yes please|yeah please|thats it|thats right|that one|exactly)$/;
const NO = /^(n|no|nah|nope|no thanks|no thank you|not really|not that|no not that|neither|wrong)$/;
const PLAIN = "coffee"; // What a name of the person's own is heard as: a thing people buy, and no tool's keyword
const withoutNames = (said, own) => own.reduce((all, name) => all.replaceAll(name, PLAIN), said);
// What's asked after a "no" or a "yes" ("no, how much is in savings"), or the message as it is
const afterNo = (text) => { const rest = text.replace(/^\s*(no|nah|nope|yes|yeah|actually)\b[\s,.!-]*/i, ""); return rest !== text && asksItself(rest) && wordsOf(rest).length > 2 ? rest : text; };

// Which of a question's buttons a reply names (its number from 1), or 0
export function buttonOf(reply, buttons) {
  const words = wordsOf(reply), plain = words.join(" ");
  if (!buttons.length || words.length > 6 || afterNo(reply) !== reply) return 0;
  // (A question of its own isn't an answer, whatever words it shares with a button: "how do I add a goal")
  if (words.length > 2 && /^(how|what|whats|when|whens|where|wheres|why|who|can|could|should|do|does|did|is|are|show|find|tell)$/.test(words[0]) && !/^(how|what) about\b/.test(plain)) return 0;
  const named = (pattern) => buttons.findIndex(button => pattern.test(button.toLowerCase())) + 1;
  if (YES.test(plain) && named(/^yes/)) return named(/^yes/);
  if (NO.test(plain) && named(/^no/)) return named(/^no/);
  const mine = words.map(stem);
  const hits = buttons.map(button => wordsOf(button).map(stem).filter(one => mine.some(other => other === one || (one.length > 4 && oneOff(one, other)))).length);
  const best = Math.max(...hits);
  if (best && hits.filter(many => many === best).length === 1) return hits.indexOf(best) + 1;
  if (/\blast\b/.test(plain)) return buttons.length;
  if (/\bmiddle\b/.test(plain) && buttons.length === 3) return 2;
  const at = PLACES.findIndex(pattern => pattern.test(plain));
  return at >= 0 && at < buttons.length ? at + 1 : 0;
}

// Which sections of a tool a question names. A tool with a lot in it answers with those, or with the best one when none is
// named, and offers the rest as buttons. list: [{ id, words: [...] }], any of the words asking for it (each by its stem, or
// as it is when it's a phrase). section: the one a button asked for
export function sectionsNamed(asked, list, section = "") {
  if (section) return list.filter(one => one.id === section);
  const words = wordsOf(asked), stems = new Set(words.map(stem)), text = ` ${words.join(" ")} `;
  // (A long word a letter off, or run into the next one: "distriibutions", "expensesfor". A slip is hardly ever in the first
  // letter, and "getting" isn't "betting")
  const typed = (word) => words.some(other => Math.max(word.length, other.length) > 6 && word.length > 5 && ((other[0] === word[0] && oneOff(other, word)) || (other.startsWith(word) && /^(for|the|of|on|in|to|from|and|at)$/.test(other.slice(word.length)))));
  return list.filter(one => one.words.some(word => (word.includes(" ") ? text.includes(` ${word} `) : stems.has(stem(word)) || typed(word))));
}

// Words that open a change to the last question ("what about last month", "and gas"), or ask how it was worked out
const OPENERS = /^(and|or|but|what about|how about|ok what about|ok and|same|also|no i meant|i meant|not|without|except|minus|besides|just|only)\b/;
const WHY = /^(but )?(why|how come|how so|why not|why is that|why so (much|high|low|little)|says who|are you sure|you sure|is that right|really)$|^(how|where) (did|do|does|is|was) (you|that|it|this)( number| figure)? (get|find|come up with|work out|calculate|figure|from|come from|come out)\b|^where(s| is) (that|this) (number )?from$/;
// Words that stand for his last answer ("what do those add up to")
const REFERS = /\b(those|these|them|that|hers|his|theirs|by how much|the other one|the others|the rest of them)\b/;
export const opensFollowUp = (text) => OPENERS.test(wordsOf(text).join(" "));

// How a part that asks something of its own starts ("rent and gas last month" is one ask, and so is "checking and savings")
const ASKS = /^(please |can you |could you )?(how|what|whats|when|whens|where|wheres|why|who|whos|which|can|could|will|would|should|is|are|am|do|does|did|have|has|show|tell|give|find|list|add|delete|remove|change|move|pay|set|transfer|compare|look|pull|split|convert|any|hi|hey|hello|thanks|thank|remind|help|walk|explain|i|im|my)\b/;
export const asksItself = (part) => ASKS.test(wordsOf(part).join(" "));

// A message at its joins: "and", "also", "plus", "then", or a new sentence
export function partsOf(text) {
  return text.split(/\n|[.!?;]+\s+|,?\s+(?:and then|and also|and|also|plus|then)\s+|,\s+(?=how|what|when|where|why|can|is|do|show|find)/i)
    .map(part => part.trim().replace(/^(and|also|plus|then|oh and)\s+/i, "")).filter(part => wordsOf(part).length > 0);
}
