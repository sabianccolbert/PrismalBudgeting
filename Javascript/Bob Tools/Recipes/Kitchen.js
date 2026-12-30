// The kitchen: what the Pantry has enough to make (and what's closest), what's in it or running low or about to expire, the
// meals planned, and what they still need. Foods somebody names count even when the Pantry doesn't list them, with a few
// simple ideas for them. (See Bob/Budget.js for what a tool is given and gives back.)

const SECTIONS = [
  { id: "buy", name: "What My Meals Still Need", words: ["need for", "buy for", "get for", "everything for", "what i need", "missing for", "still need", "need to buy", "shop for"] },
  { id: "low", name: "What's Running Low", words: ["low", "running out", "almost out", "nearly out", "restock", "stock up"] },
  { id: "expires", name: "What Expires Soon", words: ["expire", "expires", "expired", "expiring", "expiration", "go bad", "going bad", "gone bad", "spoil", "spoiled", "still good", "best by", "use up"] },
  { id: "make", name: "What I Can Make", words: ["can i make", "can we make", "can make", "cook", "cookable", "recipe", "recipes", "throw together", "put together", "whip up", "whip", "bake", "make with", "ideas", "idea", "turn", "fix", "what else works", "actually eat"] },
  { id: "meals", name: "Meals Planned", words: ["meals", "meal plan", "menu", "for dinner", "for lunch", "for breakfast", "we eating", "i eating", "dinners", "food plan", "dinner tonight"] },
  { id: "pantry", name: "What's In The Pantry", words: ["pantry", "in stock", "stock", "have any", "any left", "out of", "got any", "do i have", "do we have", "enough", "how much"] }
];
// Simple things to make, by the foods they need (each a word or two that means the same)
const IDEAS = [
  ["rice egg", "fried rice"], ["rice bean", "rice and beans"], ["rice chicken", "chicken and rice"], ["rice tofu", "a tofu rice bowl"], ["rice beef", "a beef rice bowl"], ["pasta tomato", "pasta with tomato sauce"], ["pasta cheese", "baked pasta"], ["pasta butter", "buttered pasta"], ["pasta tuna", "tuna pasta"],
  ["bread cheese", "grilled cheese"], ["bread egg", "French toast"], ["bread ham", "ham sandwiches"], ["bread tuna", "tuna melts"], ["bread chicken", "chicken sandwiches"], ["bread peanut", "peanut butter toast"], ["tortilla cheese", "quesadillas"], ["tortilla bean", "burritos"], ["tortilla egg", "breakfast tacos"], ["tortilla chicken", "chicken tacos"], ["tortilla beef", "tacos"], ["salsa cheese", "nachos"],
  ["potato egg", "a breakfast hash"], ["potato cheese", "loaded baked potatoes"], ["potato bacon", "potato soup with bacon"], ["beef tomato", "a meat sauce"], ["beef bean", "chili"], ["beef potato", "beef stew"], ["steak vegetable", "a steak stir fry"], ["lentil", "lentil soup"], ["chicken carrot", "chicken soup"], ["chicken vegetable", "a chicken stir fry"], ["chicken broccoli", "a chicken and broccoli bake"],
  ["yogurt granola", "a parfait"], ["yogurt banana", "a smoothie"], ["apple oat", "an apple crisp"], ["apple peanut", "apple slices with peanut butter"], ["flour sugar egg", "a simple cake"], ["flour sugar butter", "shortbread"],
  ["egg cheese", "an omelet"], ["egg spinach", "a spinach scramble"], ["egg ham", "a ham scramble"], ["egg bacon", "bacon and eggs"], ["egg vegetable", "a frittata"], ["flour milk egg", "pancakes"], ["flour milk", "biscuits"], ["oat banana", "banana oatmeal"], ["oat peanut", "peanut butter oat bites"], ["soup cracker", "soup with crackers crushed on top"], ["ham cracker", "ham and cracker stacks"], ["spinach tomato", "a warm spinach and tomato side"]
];
const SAME = { spaghetti: "pasta", noodle: "pasta", macaroni: "pasta", penne: "pasta", toast: "bread", bun: "bread", veggie: "vegetable", veggies: "vegetable", cheddar: "cheese", mozzarella: "cheese", hamburger: "beef", oatmeal: "oat", oats: "oat" };
// Words around a food that aren't its name ("half a bag of spinach left in the fridge")
const AROUND = new RegExp(`\\b(${"a an the my our your some any few couple half whole full more much many little enough extra bunch bit leftover leftovers left frozen fresh canned old open opened empty nearly almost still only just really good stock stocked pantry fridge freezer cupboard cabinet closet shelf house home kitchen stash haul hand around there here in on at out of off to from for with and or is are was were got get have has had need needs want buy grab again yet already gone low running run check confirm count amount much how what whats which brand type kind specific same usual last time week today tomorrow tonight now all that this those these them it its ones one please bob list food foods items item ingredient ingredients stuff thing things".split(" ").join("|")}|(?:bags?|box(?:es)?|cans?|jars?|bottles?|blocks?|loa(?:f|ves)|sticks?|slices?|packs?|packages?|cartons?|pieces?|cups?|pounds?|lbs?|ounces?|oz|gallons?|dozen) of|\\d+)\\b`, "gi");
const NOT_FOOD = /\b(baking|cooking|nothing|else|anything|chance|tablespoons?|feel|breakfast|lunch|dinner|supper|dessert|snacks?|meals?|recipes?|ideas?|menu|plan|forever|quick|lazy|fast|easy|work|days?|kids|store|digging|sure|remember|wonder|think|know|tell|show|see|look|morning|hey|hi|thanks|groceries|grocery|avoid|january|february|march|april|june|july|august|september|october|november|december)\b/i;

export function run(details, { way, asked, read, named }) {
  const said = asked.toLowerCase(), { today, addDays, weekday, day, away, list, few, plural } = read, kitchen = read.kitchen();
  const lines = [], cards = [], offers = [], figures = {};
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  if (!kitchen) return { understood: "The Kitchen", text: ["The Kitchen didn't load just now, so I can't look in the Pantry. Its page shows it, and asking again tries again."], cards, offers: [{ says: "What's On My Lists", way: "Lists/List items", asks: "what's on my shopping list" }], figures };
  const { pantry, recipes } = kitchen, words = (text) => text.toLowerCase().split(/[^\p{L}\d']+/u).filter(Boolean), all = words(said), has = (name) => { const mine = words(name).filter(word => !/^(and|with|of|the|a)$/.test(word)); return mine.length > 0 && mine.every(word => all.some(other => read.alike(word, other))); };
  const amount = (one) => (one.words ? `${one.name} (${one.words})` : one.name), out = (one) => one.amount === 0, dish = recipes.filter(one => has(one.name)).sort((a, b) => b.name.length - a.name.length)[0] || null;

  // The foods it names: each phrase without what's around it, and the Pantry's food for it, if there is one
  const left = details.out.map(one => one.toLowerCase()), phrases = [...new Set([...details.names.filter(one => !/^groceries$/i.test(one.name)).map(one => one.name), ...details.words].flatMap(one => one.toLowerCase().replace(/'s\b/g, "").split(/,| and | or /)).map(one => one.replace(AROUND, " ").replace(/\s+/g, " ").trim()).filter(one => one.length > 2 && !left.some(other => other.includes(one) && other !== one && !said.replace(other, "").includes(one))))];
  const every = [...new Map([...pantry.map(one => one.name), ...recipes.flatMap(one => one.foods.map(food => food.name))].map(name => [kitchen.keyOf(name), name])).values()], isIn = (phrase, name) => words(phrase).every(word => words(name).some(other => read.alike(word, other)));
  const foodOf = (phrase) => every.find(name => kitchen.keyOf(name) === kitchen.keyOf(phrase) || (isIn(phrase, name) && isIn(name, phrase))) || every.find(name => isIn(phrase, name)) || "";
  // ("Milk eggs bacon" is three foods)
  for (const phrase of [...phrases]) { const each = words(phrase); if (each.length > 1 && !foodOf(phrase) && each.filter(foodOf).length > 1) phrases.splice(phrases.indexOf(phrase), 1, ...each); }
  // ("Coffee beans" is one food, though coffee is an entry's title too)
  const whole2 = every.filter(name => words(name).length > 1 && has(name)), rest = phrases.filter(one => !whole2.some(name => isIn(one, name)));
  const known = [...new Set([...whole2, ...rest.map(foodOf).filter(Boolean)])], close = rest.filter(one => !foodOf(one)).map(phrase => [phrase, every.find(name => words(name).length === 1 && read.alike(words(phrase).at(-1), words(name)[0]))]).filter(([, name]) => name);
  const plain = (word) => { const one = word.replace(/^(.*?[a-z]{2})(oes|s)$/, (all, start, end) => start + (end === "oes" ? "o" : "")); return SAME[word] || SAME[one] || one; };
  const unknown = rest.filter(one => !foodOf(one) && !NOT_FOOD.test(one) && words(one).length < 4), SURE = "any|some|enough|out of|low on|more", asFood = (phrase) => new RegExp(`\\b(${new RegExp(`\\b(${SURE})\\b`).test(said) ? SURE : "the|our|of|that|got|have|is|are"})\\s+((${"last|half|box|bag|can|jar|bottle|of|brand|frozen|fresh|canned|specific|little|bit|empty|that|the|our|my|this|jar|tub|pack|kind"})\\s+)*${phrase.replace(/[^\w ]/g, ".")}`).test(said);
  const absent = unknown.filter(asFood), asked2 = absent.length ? absent : way === "Recipes/Pantry" ? unknown.slice(0, 1) : [];
  const stockOf = (name) => pantry.find(one => one.key === kitchen.keyOf(name));

  const picked = named(SECTIONS).map(one => one.id), usual = { "Recipes/What can I make": "make", "Recipes/Pantry": "pantry", "Recipes/Meals": "meals" }[way] || "pantry";
  let first = picked.length === 1 ? picked[0] : picked.includes(usual) && (usual === "make" || !["low", "expires"].some(id => picked.includes(id))) ? usual : picked[0] || usual;
  if (usual === "make" && first === "meals" && !/\b(planned|plan|menu)\b/.test(said)) first = "make";
  if (usual === "pantry" && first === "make" && known.length && !/\b(can (i|we) (make|cook|bake)|recipes?|ideas?)\b/.test(said)) first = "pantry";
  // ("Are we low on rice" is about rice, and "what do i need for tacos" about the recipe)
  if (picked.includes("buy") || (picked.includes("pantry") && picked.includes("meals") && !known.length)) first = dish ? "dish" : "buy"; else if (["low", "expires", "pantry"].includes(first) && known.length) first = "food"; else if (first === "pantry" && asked2.length) first = "food"; else if (first === "low" && absent.length && /\b(low|out) (on|of) /.test(said)) first = "food"; else if (dish && first !== "meals") first = "dish"; else if (first === "make" && usual === "meals") first = "meals";
  const ABOUT = { make: "What you can make", low: "What's running low", expires: "What expires soon", meals: "Your meals", buy: "What your meals still need", pantry: "What's in the Pantry", food: `The Pantry's ${known.length ? list(known.slice(0, 3)) : asked2[0]}`, dish: dish ? dish.name : "" };
  let understood = ABOUT[first];
  const later = addDays(today, 6), empty = "The Pantry is empty in this budget. Kitchen, on Home, is where foods go in, and then I can say what's there.";
  const itself = first; ({ make, low, expires, meals, buy, pantry: whole, food, dish: recipe })[first]();

  // ---- The Pantry ----

  function food() {
    const mine = known.map(name => [name, stockOf(name)]), there = mine.filter(([, one]) => one && !out(one)).map(([, one]) => one), gone = mine.filter(([, one]) => one && out(one)).map(([, one]) => one), not = [...mine.filter(([, one]) => !one).map(([name]) => name), ...asked2];
    if (known.length === 1 && stockOf(known[0])) figures.amount = stockOf(known[0]).amount;
    if (there.length) say(`The Pantry has ${list(there.map(amount))}.`);
    if (gone.length) say(`You're out of ${list(gone.map(one => one.name))}.`);
    if (!pantry.length) say(empty); else if (not.length) say(`The Pantry's list doesn't have ${list(not.slice(0, 4), "or")}.`);
    const near = close.filter(([phrase]) => not.includes(phrase)).map(([, name]) => stockOf(name)).filter(Boolean); if (near.length) say(`It does have ${list(near.map(amount))}.`);
    for (const one of [...there, ...gone].slice(0, 2)) {
      if (one.low && !out(one)) say(`That's running low: you set ${one.name} as low at ${one.lowAt}.`);
      if (one.dates.length > 1) say(`The expiration dates on ${one.name} are ${list(one.dates.map(day))}.`); else if (one.dates.length) say(`The expiration date on ${one.name} ${one.dates[0] < today ? "was" : "is"} ${weekday(one.dates[0])}, ${away(one.dates[0])}.`); else if (picked.includes("expires")) say(`No expiration date is set for ${one.name}.`);
      const use = kitchen.meals(today, addDays(today, 13)).filter(meal => meal.foods.some(name => kitchen.keyOf(name) === one.key)); if (use.length) say(`${use[0].title} on ${weekday(use[0].date)} uses it.`);
    }
    const names = [...known, ...asked2], listed = listOf(names); if (listed) say(listed);
    if (lines.length < 4 && known.length) { const used = recipes.filter(one => one.foods.some(item => known.some(name => kitchen.keyOf(name) === kitchen.keyOf(item.name)))); if (used.length) say(`Your recipes with ${known.length === 1 ? "it" : "them"}: ${few(used, 3, one => one.name)}.`); }
    if (lines.length < 3 && !known.length && pantry.length) running();
  }
  // Whether a food is on a list already
  function listOf(names) {
    for (const one of read.lists()) for (const name of names) { const item = one.items.find(item => !item.checked && isIn(name, item.title)); if (item) return `${item.title} is on your ${one.name} list.`; }
    return "";
  }
  function whole() {
    if (!pantry.length) return say(empty);
    const there = pantry.filter(one => !out(one)), gone = pantry.filter(out); figures.count = there.length;
    say(there.length ? `The Pantry has ${plural(there.length, "food")}: ${few(there, 5, amount)}.` : "Every food on the Pantry's list is used up."); if (gone.length) say(`You're out of ${few(gone, 4, one => one.name)}.`); running(); soon(); shown();
  }
  function running() { const some = pantry.filter(one => one.low && !out(one)); if (some.length) say(`Running low: ${few(some, 4, amount)}.`); }
  // The foods there with a day that fits, by the first of theirs: [{ ...the food, date }], soonest first
  function dated(fits) { return pantry.filter(one => !out(one)).map(one => ({ ...one, date: one.dates.find(fits) })).filter(one => one.date).sort((a, b) => a.date - b.date); }
  function soon() {
    // (Each food by its soonest day still ahead, and by its first that's past)
    const some = dated(date => date >= today && date <= addDays(today, 14)), past = dated(date => date < today), named2 = (one) => `${one.name} (${day(one.date)})`;
    if (some.length) say(`Expiring first: ${few(some, 3, named2)}.`); if (past.length) say(`Past the expiration date: ${few(past, 3, named2)}.`); return some;
  }
  function shown() { cards.push({ type: "rows", title: "The Pantry", rows: pantry.slice(0, 12).map(one => ({ name: one.name, note: one.words || "no amount set", amount: null })) }); }
  function low() {
    if (!pantry.length) return say(empty);
    const some = pantry.filter(one => one.low), gone = pantry.filter(one => out(one) && !one.low); figures.low = some.length;
    say(some.length ? `${plural(some.length, "food")} ${some.length === 1 ? "is" : "are"} running low: ${few(some, 6, amount)}.` : "Nothing in the Pantry is running low, by the amounts you've set.");
    if (gone.length) say(`You're also out of ${few(gone, 4, one => one.name)}.`);
    needs(); if (!pantry.some(one => typeof one.lowAt === "number")) say("A food's Low amount, in its row, is what tells me when it's running low.");
    if (some.length && kitchen.settings.listLow) say("Your Shopping list shows those by itself."); if (some.length) cards.push({ type: "rows", title: "Running Low", rows: some.slice(0, 12).map(one => ({ name: one.name, note: one.words || "none", amount: null })) });
  }
  function expires() {
    const some = soon(), next = dated(date => date >= today)[0]; figures.count = some.length;
    if (!some.length) say(next ? `Nothing in the Pantry expires in the next 2 weeks. The first is ${next.name}, on ${weekday(next.date)}.` : dated(() => true).length ? "Nothing in the Pantry expires in the next 2 weeks." : "No food in the Pantry has an expiration date set. A food's row has a place for one.");
    const use = recipes.filter(one => one.foods.some(item => some.some(food2 => food2.key === kitchen.keyOf(item.name)))); if (use.length) say(`${few(use, 3, one => one.name)} would use ${some.length === 1 ? "it" : "some of them"} up.`);
  }

  // ---- What to make ----

  function make() {
    const can = recipes.filter(one => one.can), close2 = recipes.filter(one => !one.can && one.foods.length).sort((a, b) => a.lacks.length - b.lacks.length), foods = [...new Set([...known, ...rest.filter(one => !foodOf(one)).flatMap(one => words(one).filter(word => ideaFoods(word).length))])],
      // (Foods nothing here knows, said before the asking: "we've got yogurt and apples, what's a quick snack")
      asks = said.search(/\b(what|whats|any ideas|any quick|got any|can i|can we|how about)\b(?!.*\b(got|have|has)\b)/), others = unknown.filter(one => asks > said.indexOf(one) && !words(one).some(word => foods.includes(word)));
    foods.push(...others);
    figures.can = can.length;
    if (foods.length) {
      const uses = (one) => one.foods.filter(item => known.some(name => kitchen.keyOf(name) === kitchen.keyOf(item.name))).length, mine = recipes.filter(uses).sort((a, b) => uses(b) - uses(a) || a.lacks.length - b.lacks.length); understood = `What you can make with ${list(foods.slice(0, 4))}`;
      if (mine.length) say(`Your recipes with ${known.length > 1 ? "those" : known[0]}: ${few(mine, 3, one => `${one.name}${one.can ? "" : ` (the Pantry still needs ${list(one.lacks)})`}`)}.`); else if (recipes.length) say(`None of your own recipes use ${list(foods.slice(0, 4), "or")}.`);
      ideas(foods.flatMap(ideaFoods), "Simple things people make with those");
    }
    if (can.length) say(`The Pantry has enough for ${can.length === recipes.length ? "every one" : can.length} of your ${plural(recipes.length, "recipe")}: ${few(can, 4, one => one.name)}.`);
    else if (recipes.length) say(`The Pantry doesn't have enough for any of your ${plural(recipes.length, "recipe")} right now.`);
    if (close2.length && lines.length < 4) say(`Closest to that: ${few(close2, 2, one => `${one.name} (needs ${list(one.lacks)})`).replace(/, and \d+ more$/, "")}.`);
    if (!foods.length && !can.length) ideas(pantry.filter(one => !out(one)).flatMap(one => ideaFoods(one.name)), "Simple things people make with what's in the Pantry");
    if (!recipes.length) say("You have no recipes in this budget yet. Kitchen, on Home, keeps them, and then I can say which ones the Pantry has enough for.");
    const use = dated(date => date >= today && date <= addDays(today, 7))[0]; if (use && lines.length < 5) say(`Use ${use.name} first: the expiration date is ${weekday(use.date)}.`);
    if (recipes.length) cards.push({ type: "rows", title: "Your Recipes", rows: [...can, ...close2].slice(0, 12).map(one => ({ name: one.name, note: one.can ? "enough for it" : `needs ${list(one.lacks)}`, amount: null })) });
  }
  // The words IDEAS knows a food by
  function ideaFoods(phrase) { return words(phrase).map(plain).filter(word => IDEAS.some(([foods]) => foods.split(" ").includes(word))); }
  function ideas(foods, start) {
    const have = new Set(foods), some = IDEAS.filter(([needs2]) => needs2.split(" ").every(one => have.has(one))).map(([needs2, what]) => [needs2.split(" ").length, what]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, what]) => what); if (some.length) say(`${start}: ${list(some, "or")}.`);
  }
  // One recipe
  function recipe() {
    figures.can = dish.can;
    say(!dish.foods.length ? `Your ${dish.name} recipe has no foods written in it yet.` : dish.can ? `Yes: the Pantry has everything for ${dish.name}.` : `For ${dish.name}, you still need ${list(dish.lacks)}.`);
    if (dish.foods.length) say(`It takes ${list(dish.foods.map(one => (one.amount ? `${one.name} (${one.amount})` : one.name)))}.`);
    const next = kitchen.meals(today, addDays(today, 60)).find(one => one.title.startsWith(dish.name)); if (next) say(`It's planned for ${weekday(next.date)}, ${away(next.date)}.`);
    const listed = !dish.can && listOf(dish.lacks); if (listed) say(listed); if (!dish.can) { const can = recipes.filter(one => one.can); if (can.length) say(`The Pantry does have enough for ${few(can, 3, one => one.name)}.`); }
  }

  // ---- The meals ----

  function meals() {
    const tonight = /\b(for (dinner|lunch|breakfast|supper)|tonight|dinner)\b/.test(said) && !/\b(week|days|dinners|meals|upcoming|month)\b/.test(said), time = read.period(details.dates, { from: today, to: tonight ? today : later }, { ahead: true }), some = kitchen.meals(time.spans.reduce((least, one) => read.earlier(least, one.from), time.spans[0].from), time.spans.reduce((most, one) => read.later(most, one.to), time.spans[0].to)).filter(one => time.spans.some(span => one.date >= span.from && one.date <= span.to) && !time.leaves(one.date)); understood = `Your meals, ${time.words}`; figures.count = some.length;
    const one = time.spans.length === 1 && +time.spans[0].from === +time.spans[0].to, next = kitchen.meals(today, addDays(today, 60)).find(meal => !some.some(other => +other.date === +meal.date) && meal.date > time.spans[0].to);
    if (one) say(some.length ? `Planned ${time.words}: ${list(some.map(meal => meal.title))}.` : `No meal is planned ${time.words}.`); else say(some.length ? `${plural(some.length, "meal")} planned ${time.words}: ${few(some, 6, meal => `${meal.title} on ${weekday(meal.date)}`)}.` : `No meals are planned ${time.words}.`);
    if (one && some.length && time.spans[0].from >= today) { const lacks = new Set(kitchen.short(time.spans[0].from).map(item => item.name)), mine = [...new Set(some.flatMap(meal => meal.foods))].filter(name => [...lacks].some(item => kitchen.keyOf(item) === kitchen.keyOf(name))); say(mine.length ? `The Pantry still needs ${list(mine)} for that.` : some.some(meal => meal.foods.length) ? "The Pantry has everything for it." : ""); }
    if (one || !some.length) { if (next) say(`The next one planned is ${next.title} on ${weekday(next.date)}, ${away(next.date)}.`); }
    if (!one && time.spans[0].from <= today) needs(time.spans.reduce((most, item) => read.later(most, item.to), today));
    if (!some.length) { const can = recipes.filter(item => item.can); if (can.length) say(`The Pantry has enough to make ${few(can, 3, item => item.name)}.`); if (!next) say("A meal goes on a day from New Entry on Home, and its foods come out of the Pantry then."); }
    else cards.push({ type: "rows", title: "Meals Planned", rows: some.slice(0, 12).map(meal => ({ name: meal.title, note: weekday(meal.date), amount: null })) });
  }
  function needs(to = later) { const some = kitchen.short(to); if (some.length) say(`The meals planned through ${day(to)} still need ${few(some, 6, one => one.name)}.`); return some; }
  function buy() {
    const time = read.period(details.dates, { from: today, to: later }, { ahead: true }), to = read.later(time.spans.reduce((most, one) => read.later(most, one.to), today), today), planned = kitchen.meals(today, to), some = needs(to); figures.short = some.length; understood = `What your meals still need, through ${day(to)}`;
    if (!some.length) say(planned.length ? `The Pantry has everything for the ${plural(planned.length, "meal")} planned through ${day(to)}.` : `No meals are planned through ${day(to)}, so none of them need anything.`);
    else { const soonest = [...some].sort((a, b) => a.date - b.date)[0]; say(`${soonest.name} is needed first, by ${weekday(soonest.date)}.`); cards.push({ type: "rows", title: "Still Needed", rows: some.slice(0, 12).map(one => ({ name: one.name, note: `by ${weekday(one.date)}`, amount: null })) }); }
    if (planned.length) say(`Planned: ${few(planned, 4, one => `${one.title} on ${weekday(one.date)}`)}.`); running(); if (some.length && kitchen.settings.listMeals) say("Your Shopping list shows what the meals need by itself.");
  }

  const NEAR = { make: ["buy", "low", "expires"], food: ["low", "make", "pantry"], dish: ["make", "buy"], pantry: ["low", "make", "expires"], low: ["buy", "make", "pantry"], expires: ["make", "low"], meals: ["buy", "make", "low"], buy: ["low", "meals", "make"] };
  const ASKS = { buy: ["Recipes/Meals", "what do i still need for my meals this week"], low: ["Recipes/Pantry", "what's running low in the pantry"], expires: ["Recipes/Pantry", "what in the pantry expires soon"], make: ["Recipes/What can I make", "what can i make with what's in the pantry"], meals: ["Recipes/Meals", "what meals are planned this week"], pantry: ["Recipes/Pantry", "what's in the pantry"] };
  for (const id of NEAR[itself]) if (ASKS[id][1] !== said) offers.push({ says: SECTIONS.find(one => one.id === id).name, way: ASKS[id][0], section: id, asks: ASKS[id][1] });
  offers.push({ says: "What's On My Shopping List", way: "Lists/List items", asks: "what's on my shopping list" });
  return { understood, text: lines.slice(0, 6), cards: cards.slice(0, 3), offers: offers.slice(0, 4), figures };
}
