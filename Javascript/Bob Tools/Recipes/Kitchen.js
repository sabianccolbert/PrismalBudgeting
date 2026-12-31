// The kitchen: what the Pantry has enough to make (and what's closest), what's in it or running low or about to expire, the
// meals planned, and what they still need. What to make is the person's own recipes first, then the recipe book's (found.book,
// Bob/Cook.js), by how each stands against the Pantry, and how to make one is its foods and its steps. Foods somebody names
// count even when the Pantry doesn't list them, with a few simple ideas for the ones no recipe has. The book's recipes go with
// the answer ready to keep (recipes), and only the person's own tap adds them. A plan (Plan My Week) is the same: a meal for
// each day, for the person to look over and change, and only their tap puts it on the calendar (plan: { days [YYYY-MM-DD],
// meals [{ day, meal, title, foods, notes, recipe, amount, time }], choices [the same without a day], taken [[day, meal,
// title]] }). He asks for recipes too, when his book runs out: one is shared only from its own window, by the person's tap
// (share: { id }, one of theirs, or "" to pick there). (See Bob/Budget.js for what a tool is given and gives back.)

const SECTIONS = [
  { id: "buy", name: "What My Meals Still Need", words: ["need for", "buy for", "get for", "everything for", "what i need", "missing for", "still need", "need to buy", "shop for"] },
  { id: "low", name: "What's Running Low", words: ["low", "running out", "almost out", "nearly out", "restock", "stock up"] },
  { id: "expires", name: "What Expires Soon", words: ["expire", "expires", "expired", "expiring", "expiration", "go bad", "going bad", "gone bad", "spoil", "spoiled", "still good", "best by", "use up"] },
  { id: "make", name: "What I Can Make", words: ["can i make", "can we make", "can make", "cook", "cookable", "recipe", "recipes", "throw together", "put together", "whip up", "whip", "bake", "make with", "ideas", "idea", "turn", "fix", "what else works", "actually eat"] },
  { id: "plan", name: "Plan My Week", words: ["plan my week", "plan the week", "plan our week", "plan my meals", "plan our meals", "plan some meals", "plan dinners", "plan my dinners", "plan lunches", "plan breakfasts", "make a meal plan", "make me a meal plan", "make a menu"] },
  { id: "how", name: "How To Make It", words: ["how do i make", "how do you make", "how to make", "how do i cook", "how do you cook", "how to cook", "how do i bake", "how to bake", "recipe for", "steps for", "directions for", "instructions for"] },
  { id: "share", name: "Share A Recipe", words: ["share a recipe", "share my recipe", "sharing a recipe", "submit a recipe", "send you a recipe", "give you a recipe", "teach you a recipe", "recipe for you"] },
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
const AROUND = new RegExp(`\\b(${"a an the my our your some any few couple half whole full more much many little enough extra bunch bit leftover leftovers left frozen fresh canned old open opened empty nearly almost still only just really good stock stocked pantry fridge freezer cupboard cabinet closet shelf house home kitchen stash haul hand around there here in on at out of off to from for with and or is are was were got get have has had need needs want use uses using used recipe recipes make making made buy grab again yet already gone low running run check confirm count amount much how what whats which brand type kind specific same usual last time week today tomorrow tonight now all that this those these them it its ones one please bob list food foods items item ingredient ingredients stuff thing things".split(" ").join("|")}|(?:bags?|box(?:es)?|cans?|jars?|bottles?|blocks?|loa(?:f|ves)|sticks?|slices?|packs?|packages?|cartons?|pieces?|cups?|pounds?|lbs?|ounces?|oz|gallons?|dozen) of|\\d+)\\b`, "gi");
const NOT_FOOD = /\b(baking|cooking|nothing|else|anything|chance|tablespoons?|feel|breakfast|lunch|dinner|supper|dessert|snacks?|meals?|recipes?|ideas?|menu|plan|forever|quick|lazy|fast|easy|work|days?|kids|store|digging|sure|remember|wonder|think|know|tell|show|see|look|morning|hey|hi|thanks|groceries|grocery|avoid|january|february|march|april|june|july|august|september|october|november|december)\b/i;

const OWN = /^Recipes\/(What can I make|How to make)$/; // The ways that are about recipes to make
// Whether it asks for a plan to be made ("plan dinners for next week", "make me a meal plan"), not what's planned ("what's my
// meal plan", "what's planned for dinner")
const PLAN_DAYS = 14, PLAN_CHOICES = 40;
const NEW_PLAN = /\b(make|build|create|write|give|need|want|come up with|put together|suggest|set up|start|do)\b[^.?!]*\b(an?|new|another|some)\b[^.?!]*\b(plan|menu)\b/;
// The week, however it's said, and days by name from one through another
const A_WEEK = /\b(the|my|our|this|a|one|whole|full|entire|1)( whole| full| entire| coming)? weeks?\b/, NAMED = "(mon|tues|wednes|thurs|fri|satur|sun)days?", DAY_TO_DAY = new RegExp(`\\b${NAMED} ?(through|thru|to|until|till|-) ?${NAMED}\\b`);
// A day a plan leaves out ("skip friday", "no dinner on friday", "we're eating out friday"), and the day it starts on
const SKIPS = "\\b(not|no|skip(ping)?|except( for)?|(all|day|night) but|without|minus|besides|leav(e|ing) out|(eat|eating|go|going|dining|dinner|out to) (out|eat)|away|leftovers?|take ?out|order(ing)? (in|out|pizza|takeout)|busy)( (on|for|any|the|meals?|dinners?|lunch(es)?|breakfasts?|cooking|plans?|planning))* ", STARTS = "\\b(start(ing)?|begin(ning)?)( (on|from|with))* ", WEEKDAYS = "sunday monday tuesday wednesday thursday friday saturday".split(" "), SKIPPED = new RegExp(`${SKIPS}((${WEEKDAYS.join("|")}|weekend)s?\\b[ ,]*((and|or) )?)+`, "g");
// The dinners of a plan as a whole, beside what one of its days has ("plan my dinners but tacos on tuesday")
const ALL_OF_THEM = /\b(my|our|the|all|every) (\w+ )?(dinners?|lunch(es)?|breakfasts?|suppers?|meals?|nights?)\b/, ALTERNATE = /\b(every (other|second)|alternat(e|ing)) (days?|nights?|evenings?)\b/;
// How hot, or when it's done
const HOW_HOT = /\b(temp(erature)?s?|degrees|how hot|safe to eat|cooked (through|enough|all the way)|fully cooked|under ?cooked|(know|tell|sure) (when|if|its|that) .*\b(done|cooked|ready))\b/;
// Whether it asks what's there ("how many eggs have we got", "do we have milk")
const IN_STOCK = /\bhow (many|much)\b.*\b(have|has|got|left|there|remain\w*)\b|\bdo (i|we) (still |even )?have\b|\b(is|are) there\b|\bany\b.*\bleft\b/;
// Food to use before it goes bad
const USES_UP = /\b(expir\w*|spoil\w*|(go|goes|going|gone|turn|turning) bad|use (it|them|things|stuff|food)? ?up)\b/;
const PLANNED = /^\W*((so|hey|hi|ok|okay|bob)\W+)*(whats?|what's|which|when|do (i|we)|did (i|we)|have (i|we)|is|are|show|see)\b(?!.*\b(should|could|can|would)\b)/;
function plans(said) {
  return !PLANNED.test(said) && (NEW_PLAN.test(said) || /\b(plan(ning)?|map out|prep)\b/.test(said.replace(/\b(meal|menu|food|dinner|lunch|breakfast|weekly|the|my|our|your|a|this|that|any|no) plans?\b/g, " ")));
}
// Whether a recipe is being given to him, he's the one asked for some ("can you share a dinner recipe with me"), and who else a
// question about sharing one names
const SHARES = /\b(share|sharing|submit|submitting|donate|contribute|send you|give you|teach you|show you|tell you)\b.*\brecipes?\b|\brecipes? (for|to) (you|your|bob)\b|\b(add|put) .*\b(to|in|into) your (recipe ?book|book|recipes|cookbook)\b/, GIVES = /\b(with|to|for) (me|us)\b|^\W*((hey|hi|bob|please)\W+)*((can|could|will|would) you )?(please )?share (some|a few|your|any)\b/, OTHERS = /\b(with|to) ((my|our) (?!(recipe|pantry|kitchen|own)s?\b)[a-z]+|him|her|them|someone|somebody|friends|family|people|others)\b/;
// Whether a request names nothing of its own to look for
const BARE = (request) => !["tags", "not", "meals", "foods", "without", "groups", "free", "names", "diets", "gear", "notGear", "appliances", "but", "other"].some(key => request[key].length) && !request.minutes && !request.most && !request.count;

export function run(details, { way: picked2, asked: typed, read, named, found }) {
  // ("Add that one to my recipes" is about the last answer's: what it was asked is looked up again)
  const cook = found?.book || null, wants = cook?.asked(typed), adds = !!wants?.adds && OWN.test(picked2), last = found?.last;
  const again = adds && !cook.dish(typed) && BARE(wants) && OWN.test(last?.way || "") ? last : null, way = again?.way || picked2, asked = again?.asked || typed, asking = (text) => cook?.asked(details.dates.reduce((words, one) => words.replace(one.said.toLowerCase(), " "), text.toLowerCase())); let request = asking(asked); // (none when the book couldn't come)
  const said = asked.toLowerCase(), { today, addDays, weekday, day, away, list, few, plural } = read, kitchen = read.kitchen();
  const lines = [], cards = [], offers = [], figures = {}, keeps = [];
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  if (!kitchen) return { understood: "The Kitchen", text: ["The Kitchen didn't load just now, so I can't look in the Pantry. Its page shows it, and asking again tries again."], cards, offers: [{ says: "What's On My Lists", way: "Lists/List items", asks: "what's on my shopping list" }], figures };
  const { pantry, recipes } = kitchen, words = (text) => text.toLowerCase().split(/[^\p{L}\d']+/u).filter(Boolean), all = words(said), has = (name) => { const mine = words(name).filter(word => !/^(and|with|of|the|a)$/.test(word)); return mine.length > 0 && mine.every(word => all.some(other => read.alike(word, other))); };
  const isIn = (phrase, name) => words(phrase).every(word => words(name).some(other => read.alike(word, other)));
  const amount = (one) => (one.words ? `${one.name} (${one.words})` : one.name), out = (one) => one.amount === 0, bookDish = cook?.dish(asked) || null, isMine = (name) => recipes.some(one => one.name.toLowerCase() === name.toLowerCase()), theirs = recipes.filter(one => has(one.name) && !(request && cook.leaves(request, one.name))).sort((a, b) => b.name.length - a.name.length)[0] || null,
    // ("Chicken fried rice", said just so, is the book's, and not their Fried Rice)
    fuller = theirs && bookDish && [bookDish.name, ...(bookDish.also || [])].some(name => asked.toLowerCase().includes(name.toLowerCase()) && words(name).length > words(theirs.name).length && theirs.name.toLowerCase() !== name.toLowerCase()),
    // ("Tacos with beef" aren't theirs with beans in them, unless it's what theirs still needs)
    instead = theirs && request && ["Recipes/What can I make", "Recipes/How to make"].includes(way) && !/\b(need|needs|missing|enough|have everything)\b/.test(said) && !feeds(theirs, cook.asked(theirs.name)),
    dish = (!fuller && !instead && theirs) || (bookDish && recipes.find(one => one.name.toLowerCase() === bookDish.name.toLowerCase())) || null;

  // The foods it names: each phrase without what's around it, and the Pantry's food for it, if there is one
  const left = details.out.map(one => one.toLowerCase()), phrases = [...new Set([...details.names.filter(one => !/^groceries$/i.test(one.name)).map(one => one.name), ...details.words].flatMap(one => one.toLowerCase().replace(/'s\b/g, "").split(/,| and | or /)).map(one => one.replace(/\bfor (some )?(baking|cooking)\b(?! (soda|powder))/g, " ").replace(AROUND, " ").replace(/\s+/g, " ").trim()).filter(one => one.length > 2 && !left.some(other => other.includes(one) && other !== one && !said.replace(other, "").includes(one))))];
  const every = [...new Map([...pantry.map(one => one.name), ...recipes.flatMap(one => one.foods.map(food => food.name))].map(name => [kitchen.keyOf(name), name])).values()];
  const foodOf = (phrase) => every.find(name => kitchen.keyOf(name) === kitchen.keyOf(phrase) || (isIn(phrase, name) && isIn(name, phrase))) || every.find(name => isIn(phrase, name)) || "";
  // ("Milk eggs bacon" is three foods)
  for (const phrase of [...phrases]) { const each = words(phrase); if (each.length > 1 && !foodOf(phrase) && each.filter(foodOf).length > 1) phrases.splice(phrases.indexOf(phrase), 1, ...each); }
  // ("Coffee beans" is one food, though coffee is an entry's title too)
  const whole2 = every.filter(name => words(name).length > 1 && has(name)), rest = phrases.filter(one => !whole2.some(name => isIn(one, name)));
  const known = [...new Set([...whole2, ...rest.map(foodOf).filter(Boolean)])], close = rest.filter(one => !foodOf(one)).map(phrase => [phrase, every.find(name => words(name).length === 1 && read.alike(words(phrase).at(-1), words(name)[0]))]).filter(([, name]) => name);
  const plain = (word) => { const one = word.replace(/^(.*?[a-z]{2})(oes|s)$/, (all, start, end) => start + (end === "oes" ? "o" : "")); return SAME[word] || SAME[one] || one; };
  const unknown = rest.filter(one => !foodOf(one) && !NOT_FOOD.test(one) && words(one).length < 4), SURE = "any|some|enough|out of|low on|more", asFood = (phrase) => new RegExp(`\\b(${new RegExp(`\\b(${SURE})\\b`).test(said) ? SURE : "the|our|of|that|got|have|is|are"})\\s+((${"last|half|box|bag|can|jar|bottle|of|brand|frozen|fresh|canned|specific|little|bit|empty|that|the|our|my|this|jar|tub|pack|kind"})\\s+)*${phrase.replace(/[^\w ]/g, ".")}`).test(said);
  // ("Do i have any cheese" is about the cheddar)
  const ofKind = cook && way === "Recipes/Pantry" && !known.length ? pantry.filter(one => request.groups.some(group => cook.is(group, one.name))).map(one => one.name) : []; if (ofKind.length) { known.push(...new Set(ofKind)); unknown.length = 0; }
  const absent = unknown.filter(asFood), asked2 = absent.length ? absent : way === "Recipes/Pantry" ? unknown.slice(0, 1) : [];
  const stockOf = (name) => pantry.find(one => one.key === kitchen.keyOf(name));

  // The Pantry as the recipe book's finder reads it, and (stock) with what they say they have besides ("i've got eggs")
  const got = request?.got || [], shelved = (more) => (pantry.length || more ? { foods: pantry, keyOf: kitchen.keyOf, covers: kitchen.covers, today, soon: addDays(today, 7), said: more } : null), shelf = shelved(null), stock = shelved(got.length ? got : null);
  // Theirs that it leaves out ("i'm tired of fried rice")
  const skipped = request ? recipes.filter(one => cook.leaves(request, one.name)) : [];
  // What one of their own recipes still needs, without what they say they have
  const told = (name) => got.length > 0 && (got.includes(cook.food(name)) || known.some(one => kitchen.keyOf(one) === kitchen.keyOf(name))), lacking = (one) => one.lacks.filter(name => !told(name));

  const picked = named(SECTIONS).map(one => one.id), usual = { "Recipes/What can I make": "make", "Recipes/How to make": "how", "Recipes/Pantry": "pantry", "Recipes/Meals": "meals" }[way] || "pantry";
  let first = picked.length === 1 ? picked[0] : picked.includes(usual) && (usual === "make" || !["low", "expires"].some(id => picked.includes(id))) ? usual : picked[0] || usual;
  if (usual === "make" && first === "expires" && request && !BARE({ ...request, foods: [], other: [] })) first = "make";
  if (usual === "make" && first === "meals" && !/\b(planned|plan|menu)\b/.test(said)) first = "make";
  // ("How many eggs have we got, minus the dozen for baking" asks what's there, eggs on the Pantry's list or not)
  if (usual === "pantry" && first === "make" && (known.length || (asked2.length && !bookDish && IN_STOCK.test(said))) && !/\b(can (i|we) (make|cook|bake)|recipes?|ideas?)\b/.test(said)) first = "pantry";
  // ("Are we low on rice" is about rice, and "what do i need for tacos" about the recipe)
  if (dish && /\b(enough|everything|stuff|ingredients|food) (for|to make) /.test(said)) first = "dish"; else if (picked.includes("buy") || (picked.includes("pantry") && picked.includes("meals") && !known.length)) first = dish ? "dish" : "buy"; else if (["low", "expires", "pantry"].includes(first) && known.length) first = usual === "make" && /\buse\b/.test(said) ? "make" : "food"; else if (first === "pantry" && asked2.length && !dish) first = "food"; else if (first === "low" && absent.length && /\b(low|out) (on|of) /.test(said)) first = "food"; else if (dish && first !== "meals") first = "dish"; else if (first === "make" && usual === "meals") first = "meals";
  if (first !== "dish" && cook && (usual === "how" || (bookDish && ["how", "make"].includes(first)))) first = "how"; else if (first === "how") first = "make";
  // (What to add is from the book, unless it names one they have)
  if (adds) first = dish && (!bookDish || isMine(bookDish.name)) && !request.count && !request.tags.length && !request.meals.length ? "dish" : bookDish || usual === "how" ? "how" : "make";
  const ABOUT = { make: "What you can make", low: "What's running low", expires: "What expires soon", meals: "Your meals", share: "Sharing a recipe with me", buy: "What your meals still need", pantry: "What's in the Pantry", food: `The Pantry's ${known.length ? list(known.slice(0, 3)) : asked2[0]}`, dish: dish ? dish.name : "", how: "How to make something" };
  let understood = ABOUT[first];
  const later = addDays(today, 6), empty = "The Pantry is empty in this budget. Kitchen, on Home, is where foods go in, and then I can say what's there.";
  // (A plan is one whatever foods or dishes are in it)
  if (cook && ((picked2 === "Recipes/Plan my week" && !PLANNED.test(said)) || (/^Recipes\//.test(way) && plans(said)))) first = "plan"; else if (first === "plan") first = "meals";
  const gives = GIVES.test(said) && !/\bmy\b.*\brecipe/.test(said);
  if (gives && picked2 === "Recipes/Share a recipe") first = "make"; else if (picked2 === "Recipes/Share a recipe" || (!gives && first !== "plan" && /^Recipes\//.test(way) && SHARES.test(said))) first = "share";
  let planned = null, shared = null, wanted = "";
  const hot = cook && first !== "plan" && /^Recipes\//.test(way) && HOW_HOT.test(said) ? cook.heat(request) : []; if (hot.length) first = "done";
  // ("What can i make with what's expiring": with any of those)
  if (cook && first === "make" && !known.length && !request.foods.length && USES_UP.test(said)) {
    const names = soon().filter(one => one.date >= today).map(one => one.name).slice(0, 6), { foods, any } = asking(`recipes with ${names.join(" or ")}`); if (names.length) { known.push(...names); request = { ...request, foods, any }; }
  }
  const itself = first; ({ done, make, low, expires, meals, buy, pantry: whole, food, dish: recipe, how, plan, share })[first]();

  // ---- The Pantry ----

  function food() {
    const mine = known.map(name => [name, stockOf(name)]), there = mine.filter(([, one]) => one && !out(one)).map(([, one]) => one), gone = mine.filter(([, one]) => one && out(one)).map(([, one]) => one), not = [...mine.filter(([, one]) => !one).map(([name]) => name), ...asked2];
    if (known.length === 1 && stockOf(known[0])) figures.amount = stockOf(known[0]).amount;
    if (there.length) say(`The Pantry has ${list(there.map(amount))}.`);
    if (gone.length) say(`You're out of ${list(gone.map(one => one.name))}.`);
    if (!pantry.length) say(empty); else if (not.length) say(`The Pantry's list doesn't have ${list(not.slice(0, 4), "or")}.`);
    const near = close.filter(([phrase]) => not.includes(phrase)).map(([, name]) => stockOf(name)).filter(Boolean); if (near.length) say(`It does have ${list(near.map(amount))}.`);
    for (const one of [...there, ...gone].slice(0, 2)) {
      if (one.low && !out(one)) say(there.length + gone.length > 1 ? `You set ${one.name} as low at ${one.lowAt}, so that's running low.` : `That's running low: you set ${one.name} as low at ${one.lowAt}.`);
      if (one.dates.length > 1 && !out(one)) say(`The expiration dates on ${one.name} are ${list(one.dates.map(day))}.`); else if (one.dates.length && !out(one)) say(`The expiration date on ${one.name} ${one.dates[0] < today ? "was" : "is"} ${weekday(one.dates[0])}, ${away(one.dates[0])}.`); else if (picked.includes("expires") && !out(one)) say(`No expiration date is set for ${one.name}.`);
      const use = kitchen.meals(today, addDays(today, 13)).filter(meal => meal.foods.some(name => kitchen.keyOf(name) === one.key)); if (use.length) say(`${use[0].title} on ${weekday(use[0].date)} uses ${mine.length + asked2.length > 1 ? one.name : "it"}.`);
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
    if (adds) {
      // ("Add the second one": of the last answer's, in their order)
      const { list: fit } = cook.find(request, stock), most = Math.min(request.count || cook.few, cook.most), at = again && ["first", "second", "third", "fourth", "last"].findIndex(word => new RegExp(`\\b${word}\\b`, "i").test(typed));
      const one = again && at >= 0 ? fit.slice((request.page - 1) * most, request.page * most).at(at === 4 ? -1 : at) : null;
      return one ? bookRecipe(one.recipe) : fromBook(true);
    }
    const can = recipes.filter(one => one.can), close2 = recipes.filter(one => !one.can && one.foods.length).sort((a, b) => lacking(a).length - lacking(b).length), foods = [...new Set([...known, ...rest.filter(one => !foodOf(one)).flatMap(one => words(one).filter(word => ideaFoods(word).length))])],
      // (Foods nothing here knows, said before the asking: "we've got yogurt and apples, what's a quick snack")
      asks = said.search(/\b(what|whats|any ideas|any quick|got any|can i|can we|how about)\b(?!.*\b(got|have|has)\b)/), others = unknown.filter(one => asks > said.indexOf(one) && !words(one).some(word => foods.includes(word)));
    foods.push(...others);
    figures.can = can.length;
    if (request && (!BARE({ ...request, foods: [], other: [] }) || request.many > 1 || request.page > 1 || skipped.length)) return fromBook(true);
    if (foods.length) {
      const uses = (one) => one.foods.filter(item => known.some(name => kitchen.keyOf(name) === kitchen.keyOf(item.name))).length, mine = recipes.filter(uses).sort((a, b) => uses(b) - uses(a) || lacking(a).length - lacking(b).length); understood = `What you can make with ${list(foods.slice(0, 4))}`;
      if (mine.length) say(`Your recipes with ${known.length > 1 ? "those" : known[0]}: ${few(mine, 3, one => `${one.name}${one.can || !lacking(one).length ? "" : ` (${got.length ? "you" : "the Pantry"} still need${got.length ? "" : "s"} ${list(lacking(one))})`}`)}.`); else if (recipes.length) say(`None of your own recipes use ${list(foods.slice(0, 4), "or")}.`);
      if (!cook || !request.foods.length) ideas(foods.flatMap(ideaFoods), "Simple things people make with those");
    }
    if (can.length) say(`The Pantry has enough for ${can.length === recipes.length ? "every one" : can.length} of your ${plural(recipes.length, "recipe")}: ${few(can, 4, one => one.name)}.`);
    else if (recipes.length) say(`The Pantry doesn't have enough for any of your ${plural(recipes.length, "recipe")} right now.`);
    if (cook) fromBook(false);
    const near = close2.filter(one => lacking(one).length); if (near.length && lines.length < 4) say(`Closest to that: ${few(near, 2, one => `${one.name} (needs ${list(lacking(one))})`).replace(/, and \d+ more$/, "")}.`);
    if (!cook && !foods.length && !can.length) ideas(pantry.filter(one => !out(one)).flatMap(one => ideaFoods(one.name)), "Simple things people make with what's in the Pantry");
    if (!recipes.length) say(cook ? "You have no recipes of your own in this budget yet. Kitchen, on Home, keeps them." : "You have no recipes in this budget yet. Kitchen, on Home, keeps them, and then I can say which ones the Pantry has enough for.");
    const use = dated(date => date >= today && date <= addDays(today, 7))[0]; if (use && lines.length < 5) say(`Use ${use.name} first: the expiration date is ${weekday(use.date)}.`);
    if (recipes.length) cards.push({ type: "rows", title: "Your Recipes", rows: [...can, ...close2].slice(0, 12).map(one => ({ name: one.name, note: one.can ? "enough for it" : lacking(one).length ? `needs ${list(lacking(one))}` : "you have it all", amount: null })) });
  }
  // What the recipe book has for it. alone: whether that's the whole answer (a request with a number, a tag, a meal, or
  // something left out in it), so the person's own recipes that could fit are said here too
  function fromBook(alone) {
    // (Adding skips what they have already)
    const { list: fit, close: nearly } = cook.find(request, stock), all = adds ? fit.filter(one => !isMine(one.recipe.name)) : fit, { count, page, many, other, diets, tags, not, minutes, gear, notGear, free, without } = request, most = Math.min(count || cook.few, cook.most);
    if (alone) understood = `${capital(cook.says(request))}${skipped.length && !request.but.length && !without.length ? ` besides ${list(skipped.map(one => one.name))}` : ""}${adds ? " to add to yours" : ""}`;
    const none = other.length && !request.foods.length && !request.names.length && !request.groups.length && !tags.length && !request.meals.length, some = none && alone ? [] : all.slice((page - 1) * most, page * most);
    // (Their own recipes don't say how long they take or what's in each food, so an allergy leaves them all out)
    const own = !alone || adds || free.length || page > 1 ? [] : recipes.filter(one => (one.can || (one.foods.length && !lacking(one).length)) && !skipped.includes(one) && !some.some(other => other.recipe.name.toLowerCase() === one.name.toLowerCase()) && feeds(one) && (!request.meals.length || cook.kinds(one.name).some(meal => request.meals.includes(meal))) && (!request.most || one.foods.length <= request.most) && !without.some(id => one.foods.some(food => isFood(id, food.name))));
    if (own.length && !request.names.length) say(`${own.every(one => one.can) ? "The Pantry has" : "You have"} enough for ${few(own, 3, one => one.name)}, from your own recipes${tags.length || not.length || minutes || gear.length || notGear.length ? ", though I can't tell if they're all of that" : ""}.`);
    if (diets.length || request.appliances.length) cantTell();
    if (other.length) { askForOne(); say(`My recipe book has nothing with ${list(other.slice(0, 3), "or")} in it yet.`); }
    figures.book = some.length;
    if (!some.length) { askForOne(); if (!other.length) say(fit.length && !all.length ? "Every recipe in my book that fits is in your recipes already." : all.length ? "That's every recipe in my book that fits." : `My recipe book has no ${cook.says({ ...request, many: 1 })} yet.`); return; }
    if (nearly) say("Nothing in my recipe book is all of that. These come closest."); else if (alone && count > all.length) say(`My recipe book has ${all.length}${all.length < fit.length ? " more" : ""} that ${all.length === 1 ? "fits" : "fit"}.`); else if (count > cook.most) say(`I give ${cook.most} at a time.`);
    const withTold = (one) => one.items.some(item => item.said && !item.extra), noted = (one) => [cook.time(one.recipe), !stock ? "" : one.missing.length ? `needs ${list(one.missing.map(about))}` : one.check.length ? `check there's enough ${list(one.check.map(item => item.name))}` : withTold(one) ? "you have it all" : "the Pantry has it all"].filter(Boolean);
    const ready = some.filter(one => !one.missing.length), rest = some.filter(one => one.missing.length), about = (item) => `${item.state === "short" ? "more " : ""}${item.name}`;
    if (!stock) say(`From my recipe book: ${few(some, 4, one => one.recipe.name)}. The Pantry is empty in this budget, so I can't say what you have for them.`);
    if (stock && ready.length) say(`From my recipe book, ${ready.some(withTold) ? "you have" : "the Pantry has"} the food for ${few(ready, 4, one => `${one.recipe.name}${one.check.length ? ` (check there's enough ${list(one.check.map(item => item.name))})` : ""}`)}.`);
    if (stock && rest.length) say(`${ready.length ? "Closest after that" : none ? "What the Pantry comes closest to instead" : "Closest, from my recipe book"}: ${few(rest, 3, one => `${one.recipe.name} (needs ${list(one.missing.map(about))})`)}.`);
    const use = some.find(one => one.uses.length); if (use) say(`${use.recipe.name} would use the ${list(use.uses.map(item => item.from))}, which ${expire(use.uses)} soon.`);
    // ("No milk" is taken as the food itself: its butter is still there, which matters if it's an allergy)
    for (const [id, one, words] of [["milk", "milk", "dairy free"], ["egg", "eggs", "egg free"]]) {
      const other = without.includes(id) && !free.includes(one) ? some.flatMap(({ recipe }) => recipe.foods).find(([food]) => (cook.foods[food].has || []).includes(one)) : null;
      if (other) say(`Some of these still have ${one} in them, from the ${cook.foods[other[0]].name}. Say "${words}" to leave those out too.`);
    }
    if (free.length) say(`I left out every recipe with ${list(free, "or")} in its foods. Labels say what else is in them, so check those too.`);
    cards.push({ type: "rows", title: "From My Recipe Book", rows: some.map(one => ({ name: one.recipe.name, note: [...noted(one), one.extras.length ? `optional: ${list(one.extras.map(item => item.name))}` : "", isMine(one.recipe.name) ? "in your recipes" : ""].filter(Boolean).join("; "), amount: null })) });
    for (const one of some) keep(one.recipe, noted(one).join("; "));
    for (const one of some.slice(0, 2)) offers.push(makes(one.recipe, many));
    if (all.length > page * most) offers.push({ says: "More Recipes", way: "Recipes/What can I make", asks: `${asked.replace(/,? page \d+$/i, "").replace(/[?.! ]+$/, "")}, page ${page + 1}` });
  }
  function expire(uses) { return uses.length === 1 && !/[^s]s$/i.test(uses[0].from) ? "expires" : "expire"; }
  function capital(text) { return text.replace(/^./, letter => letter.toUpperCase()); }
  function cantTell() {
    if (request.diets.length) say(`I can't tell which recipes are ${list(request.diets, "or")}, so check each one yourself.`);
    if (request.appliances.length) say(`My recipe book has no steps for ${list(request.appliances, "or")} yet, so these are made other ways.`);
  }
  // Whether one of theirs has the foods a request names, or a food of each kind it names
  // (named: a request made of its own name, whose foods it needn't have written in it)
  function feeds(one, named = { foods: [], groups: [] }, wants2 = request) { const every = [...wants2.foods.filter(id => !named.foods.includes(id)).map(id => one.foods.some(food => isFood(id, food.name))), ...wants2.groups.filter(group => !named.groups.includes(group)).map(group => one.foods.some(food => cook.is(group, food.name)))]; return (wants2.any || wants2.got.length) && every.length ? every.some(Boolean) : every.every(Boolean); }
  function isFood(id, name) { return [cook.foods[id].name, ...cook.foods[id].also].some(other => kitchen.keyOf(other) === kitchen.keyOf(name) || isIn(other, name)); }
  // One of the book's goes with the answer, ready for the person to keep (unless they have it)
  function keep(recipe, about) { if (!isMine(recipe.name)) keeps.push({ ...cook.toKeep(recipe, stock, request.many), about }); }
  // A button that asks how to make one
  function makes(recipe, many) { const name = recipe.name.replace(/ \(.*$/, ""); return { says: [name, ...(recipe.also || [])].find(one => one.length <= 30) || name.slice(0, 30), way: "Recipes/How to make", section: "how", asks: `how do i make ${name.toLowerCase()}${many > 1 ? ` for ${many} people` : ""}` }; }

  // How to make something: the recipe it names, or the only one that fits, or else the ones that come nearest
  function done() { const these = [...request.foods.map(id => cook.foods[id].name), ...request.groups]; understood = `When ${list(these)} ${these.length > 1 ? "are" : "is"} done`; for (const line of hot) say(line); say("A food thermometer in the middle is the way to be sure."); }
  function how() {
    const fit = !bookDish && (request.names.length || request.foods.length || request.groups.length) ? cook.find(request, stock) : null, one = bookDish || (fit && !fit.close && fit.list.length === 1 && !request.other.length ? fit.list[0].recipe : null);
    if (one) return bookRecipe(one);
    understood = request.other.length ? `How to make ${request.other[0]}` : capital(cook.says(request)); fromBook(false);
    if (!figures.book) { say("If you have a recipe for it, Kitchen, on Home, keeps it, and then I can say what you need for it."); }
  }
  // (Asked for something his book has none of, or no more of: he'd like one)
  function askForOne() { wanted = "If you know a good one, you can share it with me for my book."; }
  function bookRecipe(recipe) {
    const { many } = request, items = cook.against(recipe, stock, many), { heat, allergens, extras } = cook.about(recipe), name = recipe.name.replace(/ \(.*$/, ""), people = many === 1 ? "one person" : `${many} people`;
    const has = items.some(item => item.said && !item.extra) ? "You have" : "The Pantry has", foods = items.filter(item => !item.extra), of = (state, extra = false) => items.filter(item => item.extra === extra && item.state === state).map(item => item.name), missing = of("missing"), short = of("short"), check = of("check"), without = of("missing", true);
    understood = `How to make ${name}, for ${people}`; figures.missing = missing.length + short.length; figures.minutes = recipe.minutes;
    say(`${recipe.name} takes ${cook.time(recipe)}.`); keep(recipe, cook.time(recipe));
    if (stock) say(missing.length || short.length ? `For it, ${[missing.length ? `the Pantry doesn't have ${list(missing, "or")}` : "", short.length ? `${missing.length ? "it" : "the Pantry"} doesn't have enough ${list(short, "or")}` : ""].filter(Boolean).join(", and ")}.` : check.length ? `${has} the food for it. Check there's enough ${list(check)}.` : `${has} the food for it.`); else say("The Pantry is empty in this budget, so I can't say what you have for it.");
    if (without.length) say(`Not in the Pantry, but optional: ${list(without)}.`);
    const listed = missing.length ? listOf(missing) : ""; if (listed) say(listed);
    say(heat);
    say(`${allergens.length ? `Its foods have ${list(allergens)} in them` : "Its foods have none of the nine main allergens"}${extras.length ? `, and what's optional has ${list(extras)}` : ""}. Labels say what else is in them.`);
    const NOTES = { have: "in the Pantry", check: "in the Pantry: check there's enough", short: "not enough in the Pantry", missing: "not in the Pantry", "": "" };
    const noted = (item) => [item.extra ? "optional" : "", item.said ? "you have it" : NOTES[item.state], item.from && kitchen.keyOf(item.from) !== kitchen.keyOf(item.name) ? `as ${item.from}` : "", item.past ? "past its expiration date" : item.date && item.date <= stock.soon ? `expires ${day(item.date)}` : ""].filter(Boolean).join(", ");
    cards.push({ type: "rows", title: `What It Takes, For ${many === 1 ? "One Person" : `${many} People`}`, rows: [...foods, ...items.filter(item => item.extra)].map(item => ({ name: item.name, note: noted(item), amount: item.words })) }, { type: "steps", title: "How To Make It", steps: [...recipe.steps] });
    if (many === 1) offers.push({ says: "For 4 People", way: "Recipes/How to make", section: "how", asks: `how do i make ${name.toLowerCase()} for 4 people` });
    const like = cook.asked(`${recipe.meals[0]} recipes`), next = cook.find(like, stock).list.find(one => one.recipe.id !== recipe.id); if (next) offers.push(makes(next.recipe, many));
  }

  // The words IDEAS knows a food by
  function ideaFoods(phrase) { return words(phrase).map(plain).filter(word => IDEAS.some(([foods]) => foods.split(" ").includes(word))); }
  function ideas(foods, start) {
    const have = new Set(foods), some = IDEAS.filter(([needs2]) => needs2.split(" ").every(one => have.has(one))).map(([needs2, what]) => [needs2.split(" ").length, what]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, what]) => what); if (some.length) say(`${start}: ${list(some, "or")}.`);
  }
  // One recipe
  function recipe() {
    figures.can = dish.can; if (adds) say(`${dish.name} is in your recipes already.`);
    say(!dish.foods.length ? `Your ${dish.name} recipe has no foods written in it yet.` : dish.can ? `Yes: the Pantry has everything for ${dish.name}.` : `For ${dish.name}, you still need ${list(dish.lacks)}.`);
    if (dish.foods.length) say(`It takes ${list(dish.foods.map(one => (one.amount ? `${one.name} (${one.amount})` : one.name)))}.`);
    // (Its notes are how the person makes it: a line each)
    const notes = usual === "how" || picked.includes("how") ? dish.notes.split(/\n+/).map(line => line.replace(/^\s*\d+[.)]\s+/, "").trim()).filter(Boolean) : []; if (notes.length) { cards.push({ type: "steps", title: "Your Notes", steps: notes.slice(0, 20) }); }
    if (notes.length > 20) say("The rest of its notes are in Kitchen, on Home.");
    const next = kitchen.meals(today, addDays(today, 60)).find(one => one.title.startsWith(dish.name)); if (next) say(`It's planned for ${weekday(next.date)}, ${away(next.date)}.`);
    const listed = !dish.can && listOf(dish.lacks); if (listed) say(listed); if (!dish.can) { const can = recipes.filter(one => one.can); if (can.length) say(`The Pantry does have enough for ${few(can, 3, one => one.name)}.`); }
  }

  // Sharing a recipe with him: what's sent and who looks at it, and a button for the window that sends it. Sharing with
  // somebody else is sharing the budget
  function share() {
    const other = OTHERS.exec(said)?.[0];
    if (other && !/\b(you|your|bob)\b/.test(said.replace(/^\W*((can|could|would|will) you|(hey |hi )?bob)\b/, ""))) {
      understood = `Sharing recipes with ${other.replace(/^(with|to) /, "").replace(/\bmy\b/, "your")}`; say("Everybody a budget is shared with sees its recipes, its Pantry, and its meals."); say("I can't send one recipe to somebody by itself. Copying it from its window in Kitchen, on Home, works for that.");
      return offers.push({ says: "Share A Budget", way: "Page guides/Using Budgets, Calendars & Spreadsheets", asks: "how do i share my budget with someone" });
    }
    const known2 = bookDish && dish && bookDish.name.toLowerCase() === dish.name.toLowerCase(), mine = known2 ? null : dish; understood = mine ? `Sharing your ${mine.name} recipe with me` : "Sharing a recipe with me";
    say(known2 ? `${bookDish.name} is in my recipe book already, so I'd like another one.` : mine ? `I'd like to have your ${mine.name} recipe.` : "I'd like that: my recipe book is small, and good ones are welcome.");
    say("Share A Recipe, under this, opens a window with all of what would be sent. You can change it there, and nothing goes until you tap Send.");
    say("It's sent to Prismal Planning without your name. Each one is looked over first, and one that fits could go in my book for everyone, in our own words.");
    say("Share only what's yours to share, not a recipe copied from a book or a website.");
    shared = { id: mine?.ref || "" };
  }

  // ---- A plan ----

  // A meal for each day (dinner, unless it says another), from the first day the Pantry still has to cover, a week of them
  // unless it says which days or how many
  function plan() {
    const { base, ask, wishes } = wishesOf();
    planOf(ask === said ? request : asking(ask), base, wishes);
  }
  // What one day has by itself, out of the rest of the plan: { base (the words without those), ask (without the days left out
  // too: "no cooking on friday" isn't about no-cook recipes), wishes
  // [{ date, one (what cook.asked made of it), mine (one of their own recipes, by its name), dish (or one of the book's), all (its day's date as details has it) }] }.
  // "Plan my week with tacos on tuesday and no chicken on friday", or "chicken monday, tacos tuesday, and pasta on wednesday"
  function wishesOf() {
    const found = [], cuts = [], skips = []; let from = 0, before = null;
    for (const one of details.dates) {
      const at = said.indexOf(one.said.toLowerCase(), from); if (at < 0) continue;
      let begins = from, part = said.slice(from, at); from = at + one.said.length;
      const skipped = new RegExp(`${SKIPS}$`).exec(part); if (skipped) skips.push([begins + skipped.index, from]);
      if (skipped || one.out || !one.from || one.from !== one.to || new RegExp(`${STARTS}$`).test(part)) { before = null; continue; }
      // (Its words start after a "but", or after the "with" or the comma that follows the whole plan)
      for (const words of [/^.*\bbut\b/, /^.*\b(weeks?|dinners|lunches|breakfasts|suppers|meals|days|nights|menu)\b[^,;.]*?(\bwith\b|[,;.])/]) { const [first] = words.exec(part) || [""]; begins += first.length; part = part.slice(first.length); }
      // (What comes before it and names no food is about the whole plan: "plan my week, no dairy, and pizza on friday")
      for (let piece = /^(.*?)(,| and )/.exec(part); piece; piece = /^(.*?)(,| and )/.exec(part)) { const first = cook.asked(piece[1]); if (first.foods.length || first.names.length || first.groups.length || first.other.length) break; begins += piece[0].length; part = part.slice(piece[0].length); }
      // (One of theirs by its name, unless the words say more than that: "beef tacos" aren't their Tacos with beans, or the
      // book's Beef Tacos)
      const wish = cook.asked(part), dish2 = cook.dish(part), full = dish2 && !isMine(dish2.name) ? [dish2.name, ...(dish2.also || [])].filter(name => part.includes(name.toLowerCase())).map(name => words(name).length) : [], mine = recipes.filter(item => words(item.name).length >= Math.max(0, ...full) && !cook.leaves(wish, item.name) && feeds(item, cook.asked(item.name), wish)).filter(item => words(item.name).filter(word => !/^(and|with|of|the|a)$/.test(word)).every(word => words(part).some(other => read.alike(word, other)))).sort((a, b) => b.name.length - a.name.length)[0] || null;
      // ("Chicken on monday and tuesday": the second's are the first's)
      const is = mine || !BARE({ ...wish, meals: [], count: null }) ? { wish, mine, dish2 } : before && /^[\s,&]*(and|or)?\s*(on )?$/.test(part) ? before : null;
      before = is; if (is) { found.push({ date: read.dayOf(one.from), one: is.wish, mine: is.mine, dish: is.mine ? null : is.dish2, all: one }); cuts.push([begins, from]); }
    }
    const without = (some) => [...some].sort((a, b) => b[0] - a[0]).reduce((text, [first, last]) => `${text.slice(0, first)} , ${text.slice(last)}`, said), base = without(cuts), whole = A_WEEK.test(base) || /\bnext week\b/.test(base) || ALL_OF_THEM.test(base) || ALTERNATE.test(base) || /\b(\d{1,2}|two|three|four|five|six|seven|ten) (\w+ )?(days|nights|dinners|lunches|breakfasts|meals|weeks)\b/.test(base);
    return found.length && (whole || new Set(found.map(({ one }) => one)).size > 1) ? { base, ask: without([...cuts, ...skips]), wishes: found.map(one => ({ ...one, whole })) } : { base: said, ask: without(skips), wishes: [] };
  }
  function planOf(request, said, wishes) {
    const start = kitchen.first, DAILY = /\b(every meal|all (of )?(my |our |the )?meals|(three|3) meals (a|per|each|every) day)\b/, daily = DAILY.test(said), NUMBERS = "two three four five six seven eight nine ten eleven twelve".split(" "), nightly = new RegExp(`(?<before>\\b(in|every) )?\\b(\\d{1,2}|${NUMBERS.join("|")}) (more |full |whole )?(days|nights|evenings|weeks)\\b`).exec(said);
    // (How many days: "3 nights of dinners", "the next 5 days", "2 weeks", or as many as the dinners: "5 dinners")
    const number = nightly && !nightly.groups.before ? (NUMBERS.indexOf(nightly[3]) + 2 > 1 ? NUMBERS.indexOf(nightly[3]) + 2 : Number(nightly[3])) * (nightly[5] === "weeks" ? 7 : 1) : null, each = !number && !daily ? request.each : null, count = number || (daily ? null : each ? Math.max(...Object.values(each)) : request.count), wide = !number && !!count;
    const ORDER = ["breakfast", "lunch", "dinner", "side", "snack", "dessert"], asks = daily ? ORDER.slice(0, 3) : request.meals.length ? ORDER.filter(meal => request.meals.includes(meal)) : ["dinner"]; let many = asks.length > 1;
    // (The week is the next 7 days, not what's left of the calendar's. Days by name that have begun are the next ones)
    const after = (words, one) => new RegExp(`${words}${one.said.toLowerCase().replace(/[^a-z0-9 ]/g, ".")}\\b`).test(said), iso = read.isoOf, long = (wide ? Math.max(count, 7) : count || 7) - 1, usual2 = { from: start, to: addDays(start, wide && details.dates.length === wishes.length && !A_WEEK.test(said) ? 61 : long) };
    const dates = details.dates.filter(one => !wishes.some(wish => wish.whole && wish.all === one)).map(one => (one.out || after(SKIPS, one) ? { ...one, out: true } : one.from && after(STARTS, one) ? { ...one, to: iso(addDays(read.dayOf(one.from), long)) } : one)), asked4 = read.period(dates, usual2, { ahead: true });
    // (A day of the week left out is left out of every week)
    const never = [...said.matchAll(SKIPPED)].flatMap(([words]) => [...WEEKDAYS.flatMap((name, at) => (words.includes(name) ? [at] : [])), ...(words.includes("weekend") ? [0, 6] : [])]), week = asked4.spans.some(span => span.from <= start && span.to >= start) && asked4.spans.every(span => span.to <= addDays(read.later(usual2.to, addDays(start, 6)), 1)) && (number || A_WEEK.test(said)) && !DAY_TO_DAY.test(said), late = DAY_TO_DAY.test(said) && asked4.spans[0].from < start ? 7 : 0;
    const time = { spans: week ? [usual2] : asked4.spans.map(span => ({ from: addDays(span.from, late), to: addDays(span.to, late) })), leaves: (date) => never.includes(date.getDay()) || asked4.leaves(addDays(date, -late)) }, nights = /\b(week ?nights?|week ?days|work ?(days|nights|week)|school (days|nights|week))\b/.test(said), called = { breakfast: "breakfast", lunch: "lunch", dinner: "dinner", side: "side", snack: "snack", dessert: "dessert" };
    const all2 = []; for (const span of time.spans) for (let date = read.later(span.from, start); date <= span.to && all2.length < 62; date = addDays(date, 1)) if (!time.leaves(date) && !(nights && [0, 6].includes(date.getDay())) && !all2.some(other => +other === +date)) all2.push(date);
    // (A day that has a meal for it on the calendar already is left alone, so "4 dinners" are on the first 4 days without one)
    all2.sort((a, b) => a - b); const on = all2.length ? kitchen.meals(all2[0], all2.at(-1)) : [], has = (date, meal) => on.find(one => +one.date === +date && cook.kinds(one.title).includes(meal))?.title;
    if (ALTERNATE.test(said)) { const first = +all2[0]; all2.splice(0, all2.length, ...all2.filter(date => Math.round((date - first) / 864e5) % 2 === 0)); }
    // ("Next week, tacos on friday" is that week's Friday)
    for (const wish of wishes) { const later2 = addDays(wish.date, 7); if (wish.whole && !all2.some(date => +date === +wish.date) && all2.some(date => +date === +later2)) wish.date = later2; }
    // (A day with something of its own is one of them, however far off)
    const wishOn = (date) => wishes.find(wish => +wish.date === +date), open = all2.filter(date => asks.some(meal => !has(date, meal))), picks = each ? asks.flatMap(meal => all2.filter(date => !has(date, meal)).slice(0, each[meal])) : wide ? [...open.filter(wishOn), ...open.filter(date => !wishOn(date))].slice(0, count) : [], last = picks.reduce((most, date) => read.later(most, date), all2[0]);
    const those = picks.length ? all2.filter(date => picks.includes(date) || (date <= last && asks.some(meal => has(date, meal)))) : all2, days = those.slice(0, Math.min((!picks.length && count) || PLAN_DAYS, PLAN_DAYS)), end = days.at(-1);
    understood = "A meal plan"; figures.count = 0;
    if (!days.length) return say("Those days are over, so there's nothing to plan on them. I can plan from today on.");
    const taken = days.flatMap(date => asks.map(meal => [date, meal, has(date, meal)])).filter(([, , title]) => title), spots = days.flatMap(date => asks.filter(meal => !taken.some(([other, kind]) => +other === +date && kind === meal)).map(meal => ({ day: date, meal }))).filter((spot, at, all3) => !each || all3.slice(0, at).filter(one => one.meal === spot.meal).length < each[spot.meal]);
    // (What a day has by itself takes its place, or one of its own beside it when it's another meal: "pancakes on saturday")
    for (const wish of wishes) {
      const full = wish.mine ? cook.kinds(wish.mine.name) : wish.dish ? wish.dish.meals : cook.find({ ...wish.one, meals: [], count: null }, null).list.flatMap(({ recipe }) => recipe.meals), meal = wish.one.meals[0] || asks.find(one => full.includes(one)) || full[0] || asks[0];
      const spot = spots.find(one => +one.day === +wish.date && one.meal === meal), want = { ...wish.one, meals: [], tags: [...new Set([...wish.one.tags, ...request.tags])], without: [...new Set([...wish.one.without, ...request.without])], free: [...new Set([...wish.one.free, ...request.free])], not: [...new Set([...wish.one.not, ...request.not])], but: [...wish.one.but, ...request.but], many: Math.max(wish.one.many, request.many), haveOnly: request.haveOnly };
      if (spot) Object.assign(spot, { want, mine: wish.mine?.ref || null, dish: wish.dish?.id || null }); else if (!has(wish.date, meal) && days.some(date => +date === +wish.date)) spots.push({ day: wish.date, meal, want, mine: wish.mine?.ref || null, dish: wish.dish?.id || null });
    }
    spots.sort((a, b) => a.day - b.day || ORDER.indexOf(a.meal) - ORDER.indexOf(b.meal));
    let kind = many ? "meal" : called[asks[0]]; const counted = (some) => (kind === "lunch" && some !== 1 ? `${some} lunches` : plural(some, kind)), from = wide && spots.length ? spots[0].day : days[0], through = +from === +end ? `on ${weekday(end)}` : `from ${weekday(from)} through ${weekday(end)}`;
    understood = capital(`${many ? `${list(asks.map(meal => called[meal]))}, ` : `${counted(spots.length)}, `}${through}`);
    if (spots.some(one => !asks.includes(one.meal))) { many = true; asks.push(...ORDER.filter(meal => !asks.includes(meal) && spots.some(one => one.meal === meal))); asks.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)); kind = "meal"; }
    if (!spots.length) understood = capital(`${many ? list(asks.map(meal => called[meal])) : days.length === 1 ? kind : kind === "lunch" ? "lunches" : `${kind}s`}, ${through}`);
    if (!spots.length && days.length === 1) { say(`${weekday(end)} has ${kind === "meal" ? "its meals" : `a ${kind}`} on your calendar already: ${few(taken, 4, ([, , title]) => title)}.`); return say("I can plan other days, like next week, or another meal, like breakfasts."); }
    if (!spots.length) { say(`Every day ${through} has ${kind === "meal" ? "its meals" : `a ${kind}`} on your calendar already: ${few(taken, 4, ([date, , title]) => `${title} on ${weekday(date)}`)}.`); return say("I can plan other days, like next week, or another meal, like breakfasts."); }
    const mine = recipes.map(({ name, ref, rows, notes }) => ({ name, ref, rows, notes })), had = kitchen.meals(addDays(days[0], -7), addDays(end, 7)).map(one => one.title), asked3 = { ...request, meals: [] };
    const made = cook.plan(asked3, shelf && { ...shelf, after: kitchen.after(end) }, { spots, mine, had }), some = made.meals; figures.count = some.length;
    cantTell();
    const strange = [...new Set([...request.other, ...wishes.filter(wish => !wish.mine).flatMap(wish => wish.one.other)])]; if (strange.length) say(`My recipe book has nothing with ${list(strange.slice(0, 3), "or")} in it yet.`);
    if (request.haveOnly && (!some.length || !shelf)) { figures.count = 0; say(shelf ? "The Pantry doesn't have all the food for any recipe I know that fits. I can plan with a few things to buy, if you ask without that." : "The Pantry is empty in this budget, so there's nothing in it to plan with."); return; }
    if (!some.length) { say(request.ownOnly && !recipes.length ? "You have no recipes of your own in this budget yet, so I can't plan from them. Kitchen, on Home, keeps them." : `My recipe book has no ${cook.says({ ...request, meals: asks, many: 1 })} yet, so I can't plan that.`); return; }
    const sort = cook.says({ ...asked3, many: 1 }); understood = capital(`${many ? `${list(asks.map(meal => called[meal]))}, ` : `${counted(some.length)}, `}${through}${sort === "recipes" ? "" : ` (${sort})`}`);
    const needs2 = [...new Map(some.flatMap(one => one.missing.map(item => [kitchen.keyOf(item.name), item.name]))).values()], ready = some.filter(one => !one.missing.length).length, unsure = [...new Set(some.flatMap(one => one.check.map(item => item.from || item.name)))];
    figures.ready = ready; figures.needs = needs2.length;
    if (some.length < spots.length) say(request.haveOnly ? `The Pantry only has the food for ${counted(some.length)}, so the other days are open.` : `I found ${counted(some.length)} for ${plural(spots.length, "day")}.`);
    else say(`Here ${some.length === 1 ? "is" : "are"} ${counted(some.length)}, ${through}. ${!shelf ? "The Pantry is empty in this budget, so I can't say what you have for them." : ready === some.length ? `The Pantry has the food for ${some.length === 1 ? "it" : "all of them"}.` : ready ? `The Pantry has the food for ${ready} of them.` : `The Pantry is missing something for ${some.length === 1 ? "it" : "each one"}.`}`);
    say("Nothing is on your calendar yet: Look It Over, under this, lets you turn a day off, move it, or change its recipe first.");
    if (count > PLAN_DAYS || ((picks.length || !count) && those.length > PLAN_DAYS)) say(`I plan up to ${PLAN_DAYS} days at a time.`);
    if (shelf && needs2.length) say(`To make ${some.length === 1 ? "it" : "them all"}, you'd need ${few(needs2, 6)}.`);
    if (unsure.length) say(`Check there's enough ${list(unsure.slice(0, 4))}: the Pantry counts ${unsure.length === 1 ? "that" : "those"} in another unit.`);
    const left = [...new Set(taken.map(([date, , title]) => `${weekday(date)} (${title})`))]; if (left.length) say(`I left out ${few(left, 3)}, which ${left.length === 1 ? "is" : "are"} planned already.`);
    const far = some.filter(one => one.close); if (far.length) say(`Nothing I know is all of what you asked for on ${few(far, 3, one => weekday(one.day))}, so ${far.length === 1 ? "that one comes" : "those come"} closest.`);
    const use = some.find(one => one.uses.length); if (use) say(`${use.title}, on ${weekday(use.day)}, uses the ${list([...new Set(use.uses.map(item => item.from))])}, which ${expire(use.uses)} soon.`);
    if (request.free.length) lines.splice(2, 0, `I left out every recipe with ${list(request.free, "or")} in its foods. Labels say what else is in them, so check those too.`);
    if (made.fit < Math.min(made.all, new Set(some.map(one => one.title)).size)) say(`${made.fit ? `Only ${made.fit} of my recipes ${made.fit === 1 ? "is" : "are"} all of what you asked for, so the rest come closest.` : "None of my recipes are all of what you asked for, so these come closest."}`);
    else if (!request.haveOnly && new Set(some.map(one => one.title)).size < some.length) say(`${made.all === 1 ? "Only 1 recipe fits, so it comes" : `Only ${made.all} recipes fit, so some come`} up more than once.`);
    const about = (one) => [weekday(one.day) + (many ? `, ${called[one.meal]}` : ""), one.amount > 1 ? `for ${one.amount} people` : "", !shelf ? "" : one.missing.length ? `needs ${list(one.missing.map(item => `${item.state === "short" ? "more " : ""}${item.name}`))}` : one.check.length ? `check there's enough ${list(one.check.map(item => item.name))}` : "the Pantry has it all"].filter(Boolean).join("; ");
    cards.push({ type: "rows", title: "The Plan", rows: some.slice(0, PLAN_DAYS).map(one => ({ name: one.title, note: about(one), amount: null })) });
    const kept = ({ title, foods, notes, recipe, amount, time }) => ({ title, foods, notes, recipe, amount, time });
    planned = { days: days.map(read.isoOf), meals: some.map(one => ({ day: read.isoOf(one.day), meal: one.meal, ...kept(one) })), choices: made.choices.slice(0, PLAN_CHOICES).map(one => ({ ...kept(one), meals: one.meals })), taken: taken.map(([date, meal, title]) => [read.isoOf(date), meal, title]) };
    for (const meal of ["breakfast", "lunch", "dinner"]) if (!asks.includes(meal) && offers.length < 2) offers.push({ says: `Plan ${capital(meal === "lunch" ? "lunches" : `${meal}s`)}`, way: "Recipes/Plan my week", section: "plan", asks: `plan my ${meal === "lunch" ? "lunches" : `${meal}s`} for the week` });
  }

  // ---- The meals ----

  function meals() {
    const tonight = /\b(for (dinner|lunch|breakfast|supper)|tonight|dinner)\b/.test(said) && !/\b(week|days|dinners|meals|upcoming|month)\b/.test(said), time = read.period(details.dates, { from: today, to: tonight ? today : later }, { ahead: true }), some = kitchen.meals(time.spans.reduce((least, one) => read.earlier(least, one.from), time.spans[0].from), time.spans.reduce((most, one) => read.later(most, one.to), time.spans[0].to)).filter(one => time.spans.some(span => one.date >= span.from && one.date <= span.to) && !time.leaves(one.date)); understood = `Your meals, ${time.words}`; figures.count = some.length;
    const one = time.spans.length === 1 && +time.spans[0].from === +time.spans[0].to, next = kitchen.meals(today, addDays(today, 60)).find(meal => !some.some(other => +other.date === +meal.date) && meal.date > time.spans[0].to);
    if (one) say(some.length ? `Planned ${time.words}: ${list(some.map(meal => meal.title))}.` : `No meal is planned ${time.words}.`); else say(some.length ? `${plural(some.length, "meal")} planned ${time.words}: ${few(some, 6, meal => `${meal.title} on ${weekday(meal.date)}`)}.` : `No meals are planned ${time.words}.`);
    if (one && some.length && time.spans[0].from >= today) { const lacks = new Set(kitchen.short(time.spans[0].from).map(item => item.name)), mine = [...new Set(some.flatMap(meal => meal.foods))].filter(name => [...lacks].some(item => kitchen.keyOf(item) === kitchen.keyOf(name))); say(mine.length ? `The Pantry still needs ${list(mine)} for that.` : some.some(meal => meal.foods.length) ? "The Pantry has everything for it." : ""); }
    if (one || !some.length) { if (next) say(`The next one planned is ${next.title} on ${weekday(next.date)}, ${away(next.date)}.`); }
    if (!one && time.spans[0].from <= today) needs(time.spans.reduce((most, item) => read.later(most, item.to), today));
    if (!some.length) { const can = recipes.filter(item => item.can); if (can.length) say(`The Pantry has enough to make ${few(can, 3, item => item.name)}.`); if (!next) say("A meal goes on a day from New Entry on Home, and its foods come out of the Pantry that day."); }
    else cards.push({ type: "rows", title: "Meals Planned", rows: some.slice(0, 12).map(meal => ({ name: meal.title, note: weekday(meal.date), amount: null })) });
  }
  function needs(to = later) { const some = kitchen.short(to); if (some.length) say(`The meals planned through ${day(to)} still need ${few(some, 6, one => one.name)}.`); return some; }
  function buy() {
    const time = read.period(details.dates, { from: today, to: later }, { ahead: true }), to = read.later(time.spans.reduce((most, one) => read.later(most, one.to), today), today), planned = kitchen.meals(today, to), some = needs(to); figures.short = some.length; understood = `What your meals still need, through ${day(to)}`;
    if (!some.length) say(planned.length ? `The Pantry has everything for the ${plural(planned.length, "meal")} planned through ${day(to)}.` : `No meals are planned through ${day(to)}, so none of them need anything.`);
    else { const soonest = [...some].sort((a, b) => a.date - b.date)[0]; say(`${soonest.name} is needed first, by ${weekday(soonest.date)}.`); cards.push({ type: "rows", title: "Still Needed", rows: some.slice(0, 12).map(one => ({ name: one.name, note: `by ${weekday(one.date)}`, amount: null })) }); }
    if (planned.length) say(`Planned: ${few(planned, 4, one => `${one.title} on ${weekday(one.date)}`)}.`); running(); if (some.length && kitchen.settings.listMeals) say("Your Shopping list shows what the meals need by itself.");
  }

  if (wanted) { if (lines.length < 6) say(wanted); offers.splice(Math.min(offers.length, 2), 0, { says: "Share A Recipe", way: "Recipes/Share a recipe", section: "share", asks: "can i share a recipe with you" }); }
  // (And one of their own that he doesn't have)
  if (itself === "dish" && !adds && !bookDish && dish.foods.length) offers.push({ says: "Share It With Bob", way: "Recipes/Share a recipe", section: "share", asks: `share my ${dish.name.toLowerCase()} recipe with you` });
  const NEAR = { share: ["make", "pantry"], plan: ["buy", "make"], make: ["buy", "low", "expires"], how: ["make", "buy"], food: ["low", "make", "pantry"], dish: ["make", "buy"], pantry: ["low", "make", "expires"], low: ["buy", "make", "pantry"], expires: ["make", "low"], meals: ["buy", "make", "low"], buy: ["low", "meals", "make"] };
  const ASKS = { plan: ["Recipes/Plan my week", "plan my dinners for the week"], buy: ["Recipes/Meals", "what do i still need for my meals this week"], low: ["Recipes/Pantry", "what's running low in the pantry"], expires: ["Recipes/Pantry", "what in the pantry expires soon"], make: ["Recipes/What can I make", "what can i make with what's in the pantry"], meals: ["Recipes/Meals", "what meals are planned this week"], pantry: ["Recipes/Pantry", "what's in the pantry"] };
  for (const id of NEAR[itself === "done" ? "how" : itself]) if (ASKS[id][1] !== said) offers.push({ says: SECTIONS.find(one => one.id === id).name, way: ASKS[id][0], section: id, asks: ASKS[id][1] });
  offers.push({ says: "What's On My Shopping List", way: "Lists/List items", asks: "what's on my shopping list" });
  // (Whoever asks about recipes or meals is offered a plan of them, among the four shown)
  if (cook && ["make", "how", "dish", "meals", "share"].includes(itself)) offers.splice(Math.min(offers.length, adds ? 2 : 3), 0, { says: "Plan My Week", way: ASKS.plan[0], section: "plan", asks: ASKS.plan[1] });
  if (adds && keeps.length && itself !== "plan") lines.unshift(keeps.length === 1 ? "Add To My Recipes, under this, opens it filled in, so you can change it before it's saved." : "Add To My Recipes, under this, adds the ones you pick.");
  if (adds && itself !== "plan") offers.unshift({ says: "Write My Own", way: "Page guides/Using Recipes", asks: "how do i add a recipe of my own" });
  return { understood, text: lines.slice(0, 6), cards: cards.slice(0, 3), offers: offers.slice(0, 4), figures, ...(keeps.length ? { recipes: keeps } : {}), ...(planned ? { plan: planned } : {}), ...(shared ? { share: shared } : {}) };
}
