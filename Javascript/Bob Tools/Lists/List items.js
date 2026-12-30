// The Lists page: what's left on a list, what's checked off or due, and whether something is written down anywhere. The
// Shopping list also has what the Pantry is low on and what the planned meals need, as its page shows it. (See Bob/Budget.js
// for what a tool is given and gives back.)

const SHOPPING = /\b(shopping|grocer(y|ies)|store|buy|bought|pick up|costco|walmart|target|supermarket)\b/, CHORES = /\b(to[\s-]?dos?|todos?|tasks?|chores?|errands?)\b/, CHECKED = /\b(checked|crossed|ticked|done|finished|already (got|bought|did))\b/, LEFT = /\b(left|haven'?t|not (checked|done)|unchecked|still|remaining)\b/;
const DUE = /\b(due|deadlines?|by when|dates?|overdue|late)\b/;
// Asking whether one thing is there ("is milk on my list", "did we write down printer ink", "do i need eggs")
const WHETHER = /^(?:\W*(?:hey|hi|ok|so|bob|wait|um|please)\W+)*(?:is|are|was|were|did|do|does|have|has|any|anything)\b|\b(can'?t remember|not sure|forgot|make sure|check|see|know|tell me|wondering) (if|whether)\b|\b(did|have) (i|we) (write|written|put|add|added|make|made|note|jot)\b|\bnotes? (about|on|for)\b|\b(is|are) [\w' ]{2,40} on (my|our|the|that|this) (list|to|shopping|grocery)\b/;
// Words that only ask, so what's left is the thing itself
const ASKING = new Set(("a an the my our your i we me us you it is are was were be do does did have has had got get getting need needs needed want to of on in at for from with about and or any anything some something thing things stuff item items list lists listed note notes noted down up write written wrote put add added adding make made making made check checked checking show see tell what what's whats which when how much many that this those these there here still left next else more yet already "
  + "not haven't havent shopping grocery groceries store buy bought buying pick todo todos to-do to-dos do's task tasks chore chores errand errands house home shared today tomorrow tonight week month due date dates deadline remember forgot forget sure if whether know let look looking find hey hi hello bob please thanks can could would should will new after before besides usual also brand specific kind type mentioned partner anywhere needing ink's lost").split(" "));

export function run(details, { asked, read }) {
  const said = asked.toLowerCase().replace(/\u2019/g, "'"), { today, addDays, weekday, away, list, few, plural } = read, lists = read.lists(), kitchen = read.kitchen();
  const lines = [], cards = [], offers = [], figures = {};
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  const words = (text) => text.toLowerCase().split(/[^\p{L}\d']+/u).filter(Boolean), all = words(said), open = (one) => one.items.filter(item => !item.checked), about = (one) => (one.date ? `${one.title} (${weekday(one.date)})` : one.title);
  let understood = "Your lists";
  // Which list: by its name or its group's, then the Shopping list, then a to-do list
  const shopping = lists.find(one => one.kitchen && /^shopping$/i.test(one.name) && /^shopping$/i.test(one.group)) || lists.find(one => SHOPPING.test(one.name.toLowerCase())), called = lists.filter(one => { const mine = words(`${one.name}`).filter(word => !/^(to|do|list|my|the|our|and|shopping|groceries|grocery)$/.test(word)); return mine.length > 0 && mine.some(word => all.some(other => read.alike(word, other))); });
  const todo = lists.filter(one => CHORES.test(one.name.toLowerCase())), others = lists.filter(one => one !== shopping);
  const which = called.length ? called : CHORES.test(said) ? (todo.length ? todo : others) : SHOPPING.test(said) && shopping ? [shopping] : lists, named = which !== lists;
  // The thing it asks about, if it's one
  const own = (word) => all.includes(word) && !ASKING.has(word) && !(called.length && called.some(one => words(one.name).some(other => read.alike(word, other)))), asks = [...new Set([...details.words, ...details.names.filter(one => one.whole).map(one => one.name)].flatMap(one => one.split(/,| and | or /)).map(one => words(one).filter(own).join(" ")).filter(Boolean))], listed = /\b(?:is|are) ([\w' ]{2,40}?) (?:already )?on (?:my|our|the|that|this) (?:[\w-]+ )?list\b/.exec(said)?.[1], one2 = listed ? words(listed).filter(own).join(" ") : "", things = one2 ? [one2] : asks.filter(one => !asks.some(other => other !== one && other.includes(one))), rest = [...new Set(things.flatMap(words))];
  const holds = (title) => rest.filter(word => words(title).some(other => read.alike(word, other))).length, every = lists.flatMap(one => one.items.map(item => ({ ...item, list: one.name }))), most = Math.max(0, ...every.map(one => holds(one.title))), found = most && (most === rest.length || most > 1 || rest.length < 3) ? every.filter(one => holds(one.title) === most) : [];

  if (CHORES.test(said) && !called.length && !todo.length && !others.length && lists.length) say("You have no to-do list in this budget yet: Lists' + makes one.");
  if (!lists.length) {
    say("You have no lists in this budget yet. Lists, on Home, is where a Shopping list, a to-do list, or any other one goes.");
  } else if (things.length > 1 && things.length < 4 && WHETHER.test(said) && !found.length) each(); else if (rest.length && (WHETHER.test(said) || found.length)) thing(); else if (DUE.test(said) || (details.dates.some(one => one.from && !one.out) && dated().some.length)) due(); else whole();
  function near() { return lists.find(one => open(one).length) || lists[0]; }

  // Two or three things at once ("do i need milk or eggs")
  function each() {
    const kept = things.map(name => { const its = words(name), fits = (title) => its.every(word => words(title).some(other => read.alike(word, other))), item = every.find(one => !one.checked && fits(one.title)), food = lists.flatMap(one => one.kitchen).find(fits), stock = kitchen?.pantry.find(one => fits(one.name)); return { name, item, food, stock }; }), on = kept.filter(one => one.item || one.food), off = kept.filter(one => !one.item && !one.food);
    understood = `Whether ${list(things, "or")} is on a list`; figures.found = on.length;
    if (on.length) say(`Yes: ${list(on.map(one => (one.item ? `${one.item.title} on your ${one.item.list} list` : `${one.food} on your Shopping list, from your Kitchen`)))}.`);
    if (off.length) say(`None of your lists have ${list(off.map(one => one.name), "or")}.`); const stock = kept.map(one => one.stock).filter(Boolean); if (stock.length) say(`The Pantry has ${list(stock.map(one => `${one.name} (${one.words || "no amount set"})`))}.`);
    if (shopping) { left(shopping); cards.push({ type: "lists.list", ref: shopping.ref }); }
  }
  function thing() {
    const name = rest.join(" "), stays = found.filter(one => !one.checked), gone = found.filter(one => one.checked); figures.found = stays.length; understood = `Whether ${name} is on a list`;
    if (stays.length) say(stays.length === 1 ? `Yes: ${stays[0].title} is on your ${stays[0].list} list${stays[0].date ? `, for ${weekday(stays[0].date)}, ${away(stays[0].date)}` : ""}.` : `Yes: ${few(stays, 4, one => `${one.title} on your ${one.list} list`)}.`);
    if (gone.length) say(`${gone[0].title} is on your ${gone[0].list} list, already checked off.`);
    const food = kitchen && [...new Set(lists.flatMap(one => one.kitchen))].find(one => holds(one)); if (food && !stays.length) { figures.found = 1; say(`Yes: ${food} is on your Shopping list, from your Kitchen: it's running low, a planned meal needs it, or it expires soon.`); }
    if (!lines.length) say(`Nothing like "${name}" is on any of your lists.`);
    const stock = kitchen?.pantry.find(one => holds(one.name) === rest.length); if (stock) say(stock.amount === 0 ? `The Pantry is out of ${stock.name}.` : `The Pantry has ${stock.name}${stock.words ? ` (${stock.words})` : ""}.`);
    if (!found.length && !food) say(`Quick Lists' + can add it to ${lists.length > 4 ? "any of your lists" : list(lists.map(one => one.name), "or")}.`);
    const one = lists.find(item => item.name === (stays[0] || gone[0])?.list) || shopping; if (one) { if (lines.length < 4) left(one); cards.push({ type: "lists.list", ref: one.ref }); }
  }
  function left(one) { const mine = open(one), need = one.kitchen; if (mine.length) say(`Left on your ${one.name} list: ${few(mine, 6, about)}.`); else if (!need.length) say(`Nothing is left on your ${one.name} list.`); if (need.length) say(`${mine.length ? "It also has" : `Your ${one.name} list has`} ${few(need, 5)} from your Kitchen, by what's low, what your meals need, and what expires soon.`); }

  // One list, or all of them
  function whole() {
    const some = which.length ? which : [near()]; understood = named ? `Your ${list(some.slice(0, 3).map(one => one.name))} list${some.length > 1 ? "s" : ""}` : "Your lists";
    figures.left = some.reduce((sum, one) => sum + open(one).length + one.kitchen.length, 0);
    if (some.length === 1) {
      const [one] = some; left(one); const done = one.items.filter(item => item.checked); if (done.length && (CHECKED.test(said) || !LEFT.test(said))) say(`Checked off: ${few(done, 4, item => item.title)}.`);
      const soon = open(one).filter(item => item.date).sort((a, b) => a.date - b.date)[0]; if (soon) say(`${soon.date < today ? "Past its day" : "First due"}: ${soon.title}, ${weekday(soon.date)}, ${away(soon.date)}.`);
    } else {
      say(figures.left ? `${plural(figures.left, "thing")} ${figures.left === 1 ? "is" : "are"} left on your ${plural(some.length, "list")}.` : `Nothing is left on your ${plural(some.length, "list")}.`);
      for (const one of [...some].sort((a, b) => (b === shopping) - (a === shopping)).filter(one => open(one).length || one.kitchen.length).slice(0, 4)) say(`${one.name}: ${few([...open(one).map(about), ...one.kitchen], 5)}.`);
    }
    for (const one of some.filter(item => open(item).length || item.kitchen.length || some.length === 1).slice(0, 2)) cards.push({ type: "lists.list", ref: one.ref });
  }

  // What has a day
  function dated() {
    const time = read.period(details.dates, { from: today, to: addDays(today, 13) }, { ahead: true }), mine = which.flatMap(one => open(one).filter(item => item.date).map(item => ({ ...item, list: one.name, ref: one.ref }))).sort((a, b) => a.date - b.date), some = mine.filter(one => time.spans.some(span => one.date >= span.from && one.date <= span.to) && !time.leaves(one.date));
    return { time, mine, some };
  }
  function due() {
    const { time, mine, some } = dated(), late = mine.filter(one => one.date < today);
    understood = `What's due on ${named ? `your ${list(which.slice(0, 3).map(one => one.name))} list${which.length > 1 ? "s" : ""}` : "your lists"}, ${time.words}`; figures.due = some.length;
    say(some.length ? `${plural(some.length, "thing")} due ${time.words}: ${few(some, 5, about)}.` : `Nothing on ${named && which.length === 1 ? `your ${which[0].name} list` : "your lists"} is due ${time.words}.`);
    if (late.length) say(`Past ${late.length === 1 ? "its day" : "their days"}: ${few(late, 3, about)}.`);
    const next = mine.find(one => one.date >= today && !some.includes(one)); if (!some.length && next) say(`The next one due is ${next.title} on ${weekday(next.date)}, ${away(next.date)}.`);
    const free = which.reduce((sum, one) => sum + open(one).filter(item => !item.date).length, 0); if (free) say(`${plural(free, "other thing")} ${free === 1 ? "has" : "have"} no day set.`);
    for (const one of which.filter(item => open(item).length).slice(0, 2)) cards.push({ type: "lists.list", ref: one.ref });
  }

  const offer = (says, asks, way = "Lists/List items") => { if (asks !== said) offers.push({ says, way, asks }); };
  if (shopping && which[0] !== shopping) offer("My Shopping List", "what's on my shopping list");
  if (others.length && !which.some(one => others.includes(one) && named)) offer("My To-Do Lists", "what's on my to-do list");
  if (lists.length) offer("What's Due On My Lists", "what's due on my lists");
  offer("What's Running Low", "what's running low in the pantry", "Recipes/Pantry"); offer("What My Meals Still Need", "what do i still need for my meals this week", "Recipes/Meals");
  return { understood, text: lines.slice(0, 6), cards: cards.slice(0, 3), offers: offers.slice(0, 4), figures };
}
