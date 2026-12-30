// What Ask Bob does with his recipe book (Recipes.js): what a request asks for, which recipes fit it, and how each one stands
// against the Pantry. It has no recipes in it, changes nothing, and gets everything it knows handed to it.
//   const cook = cookbook(book);                 (book: Recipes.js, all of it)
//   cook.asked("3 quick recipes with chicken, no onions")
//     { count (or null), page, many (servings, 1 to start), tags, not (tags to leave out: "not too spicy"), meals, minutes (at
//       most, or null), ownOnly (only their own recipes), haveOnly (only what the Pantry has the food for), foods, without (both: ids of FOODS), groups ("meat", "fish", "vegetables"), free (ALLERGENS to leave
//       out), names (words of recipes' names: "soup"), other (phrases it doesn't know: "okra") }
//   cook.dish("how do i make french toast")      the recipe whose name is all there, or null
//   cook.find(request, pantry)                   { list [{ recipe, items, missing, check, uses }], close (true when nothing
//                                                fits all of it, and these fit the most of it) }, the best ones first
//   cook.against(recipe, pantry, many)           its foods, then its extras: [{ id, name, words ("1/2 cup"), extra, state, from,
//                                                date, past }]. state: "have", "check" (there, in a unit that can't be compared),
//                                                "short" (there, but not enough), "missing", or "" with no Pantry to go by.
//                                                from: the Pantry's name for it. date: the soonest day it expires, from today
//                                                on, or null. past: whether every day it has is over
//   cook.toKeep(recipe, pantry, many)            it as one of the person's own, to fill the New Recipe window in with: { title,
//                                                foods [[name, amount, unit]], notes }
//   cook.plan(request, pantry, { spots, mine, had })
//                                                a meal for each spot ({ day (a Date), meal }), in order, each by what the ones
//                                                before it left: { meals [{ day, meal, ...a choice, missing, check, uses }], choices
//                                                [{ title, foods, notes, recipe (its id, for one of their own), amount, meals }],
//                                                fit (how many choices are all of what's asked), all (how many there are) }. mine: their own recipes
//                                                ([{ name, ref, rows, notes }]). had: the titles of the meals they've had lately
//   cook.kinds(title)                            the meals a title is for, by its words: ["breakfast"], or ["lunch", "dinner"]
//   cook.time(recipe)                            "20 minutes", or "5 minutes, then 8 hours of waiting"
//   cook.says(request)                           the request in words: "quick, cheap recipes with Chicken, without Onion"
//   pantry: null, or { foods [{ name, key, dates }], keyOf(name), covers(name, amount, unit), today, soon (the last day that
//           counts as soon) } (the first three are Pages.js's kitchen's), and to plan with, after (its after's, too)
// It imports nothing, for the same reason as Matcher.js.

const FEW = 4, MOST = 10, CROWD = 12;
const LONGEST = 400; // The characters of a request that are read: more than that is a story, not a request

// ---- Words ----

// Words that ask for a tag, as they're typed (each one a pattern), and the ones that ask for none of it
const TAG_WORDS = {
  quick: "not too long|(wont|doesnt|does not|dont) take (too |very |that )?long|quick(er|est|ly)?|fast(er|est)?|speedy|in a hurry|in a rush|no time|short on time|little time",
  easy: "nothing (too )?fancy|not (too |very |so )?(fancy|hard|complicated|difficult)|eas(y|ier|iest|ily)|simple(r|st)?|lazy|effortless|beginners?|low effort",
  cheap: "not (too |very |so )?expensive|(wont|doesnt) cost (too )?much|cheap(er|est|ly)?|inexpensive|affordable|low cost|frugal|thrifty|on a budget|budget friendly|broke|save money|saves money",
  fancy: "fanc(y|ier|iest)|impressive|impress|elegant|gourmet|date night|romantic|restaurant style|classy|special occasion|something special",
  comforting: "comfort(ing)?|comfort food|cozy|hearty|homey|homestyle|warming",
  light: "light(er|est)?|healthy|healthier|low calorie",
  spicy: "spicy|spicier|with a kick|with heat",
  "no cook": "(no cook(ing)?|without cooking)(?! (oil|wine|spray))|no bake|without a stove|no stove",
  "one pan": "one pan|one pot|one skillet|single pan|sheet pan|(few|fewer|less) dishes",
  vegan: "vegan|plant based",
  vegetarian: "vegetarian|veggie(?! (chips|broth|stock))|meatless|meat free"
};
const NOT_WORDS = { spicy: "not (too |very |so |that )?spicy|(no|without|without any) (spice|heat)|nothing (too )?spicy|mild" };
const MEAL_WORDS = { breakfast: "breakfasts?|brunch|morning meal", lunch: "lunch(es)?|brunch", dinner: "dinners?|suppers?|main dish(es)?|entrees?", side: "sides?|side dish(es)?", snack: "snacks?|snacking|munchies", dessert: "desserts?|something sweet|sweet treats?|a treat" };
// What somebody can't have, by what it's called
const FREE_WORDS = { milk: "milk|dairy|lactose|cheese and milk", eggs: "eggs?", fish: "fish|seafood", shellfish: "shellfish|seafood|shrimp|crab", "tree nuts": "tree nuts?|nuts?", peanuts: "peanuts?|nuts?", wheat: "wheat|gluten|celiac", soy: "soy", sesame: "sesame" };
// Words for more than one food
const GROUP_WORDS = { meat: "meats?", fish: "fish(?! (sauce|sticks?|oil))|seafood", vegetables: "(vegetables?|veggies|veg)(?! (oil|broth|stock|soup))" };
// Foods named with another food's word in them, which aren't it ("almond milk" isn't milk). Any that FOODS has comes first
const OTHERS = "sweet potato|cream cheese|cottage cheese|almond milk|oat milk|soy milk|coconut milk|condensed milk|evaporated milk|bell pepper|hot pepper|jalapeno pepper|tomato sauce|tomato paste|tomato soup|egg noodle|rice noodle|ramen noodle|rice vinegar|rice flour|almond flour|coconut oil|sesame oil|almond butter|apple butter|banana pepper|onion powder|chicken wing|chicken noodle soup|ground beef|ground turkey|ground chicken|corned beef|garlic bread|banana bread|corn bread|bread crumb|brown sugar|powdered sugar|ice cream".split("|");
const NUMBERS = new Map("one two three four five six seven eight nine ten eleven twelve".split(" ").map((word, at) => [word, at + 1]).concat([["a couple", 2], ["a couple of", 2], ["couple", 2], ["a few", 3], ["few", 3], ["several", 4], ["a dozen", 12], ["a bunch of", 6], ["some", null]]));
const NUMBER = `\\d{1,3}|${[...NUMBERS.keys()].sort((a, b) => b.length - a.length).join("|")}`, numberOf = (word) => (/^\d/.test(word) ? Number(word) : NUMBERS.get(word) ?? null);
// Words around what's asked for, which say nothing about it
// Whether it asks for recipes to be put with their own ("add 3 chicken recipes", "save that one"), which only they can do
const ADDS = /\b(add|save|keep|store|put)\b[^.?!]*\b(recipes?|mine|kitchen|it|that|this|those|these|them|ones?)\b/, NOT_ADDS = /\b(saves?|saving) (me |us )?(some |more )?(money|time|cash)\b|\b(what|how|which|can|could|should)\b[^.?!]*\badd(ed)? to (?!(my|our|the) (own )?(recipes|kitchen))|\bput together\b/;
const FILLER = new Set(("a an the and or but with without of to in on at from by for as is are was be it its this that these those them i im ive id we were you your my our me us he she they do does did can could would should will may might please bob hey hi hello ok okay so just really very pretty super kinda maybe also too not no any some all every each more most other another else different new good great best better nice yummy tasty delicious favorite random " +
  "how what whats which when where why who make makes making made cook cooks cooking cooked bake baking baked fix fixing prepare preparing prep whip throw put together up recipe recipes idea ideas dish dishes meal meals food foods something anything thing things stuff ingredient ingredients use uses using used have has had got get gets need needs want wants like love give show find tell suggest suggestion suggestions recommend add save keep store mine own collection look looking search send share shares sharing teach submit pick choose offer list lists " +
  "pantry fridge freezer cupboard cupboards kitchen house home hand already now right tonight today tomorrow week weekend night day days month morning evening afternoon later soon time times hour hours minute minutes min mins half less than under within or about around eat eating ate feed people person persons family kids kid children guests everyone everybody son daughter wife husband spouse partner mom mother dad father brother sister friend friends roommate roommates boyfriend girlfriend fiance toddler baby serving servings serves serve single myself two three four five six seven eight nine ten couple few several dozen bunch lot lots book page next " +
  "yes yeah yep yup sure one ones both first second third fourth last " +
  "help helping plan plans planned planning planner menu calendar schedule organize sort map figure weekly weeknight weeknights weekday weekdays weekends nights rest full entire upcoming coming ahead monday tuesday wednesday thursday friday saturday sunday mondays tuesdays wednesdays thursdays fridays saturdays sundays through until till between own only " +
  "start starts starting begin begins beginning except skip skipping work working school yours buy buying shop shopping store trip already spend spending january february march april may june july august september october november december " +
  "way ways instructions directions steps step know lets let try going gonna wanna gotta there here based off left over out allergic allergy intolerant free cant dont hate hates avoid avoiding besides except minus skip never thanks thank expire expires expiring go bad before first much many enough whole").split(" "));

// ("tomatoes" and "tomato" the same, and accents left off)
const single = (word) => (word.length < 4 || /(ss|us|is)$/.test(word) ? word : word.replace(/ies$/, "y").replace(/([aeiou][a-z]*)oes$/, "$1o").replace(/(ch|sh|x|ss)es$/, "$1").replace(/s$/, ""));
const wordsOf = (text) => String(text).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/['\u2019]/g, "").split(/[^\p{L}\p{N}%]+/u).filter(Boolean);
const plain = (text) => wordsOf(text).map(single).join(" ");

// ---- Amounts ----

const PARTS = [[1 / 8, "1/8"], [1 / 4, "1/4"], [1 / 3, "1/3"], [3 / 8, "3/8"], [1 / 2, "1/2"], [5 / 8, "5/8"], [2 / 3, "2/3"], [3 / 4, "3/4"], [7 / 8, "7/8"]];
const near = (one, other) => Math.abs(one - other) < 0.003;
// As it's measured: 6 tsp is 2 tbsp, and 8 tbsp is 1/2 cup
function measured(amount, unit) {
  if (unit === "tsp" && amount >= 3) return measured(amount / 3, "tbsp");
  if (unit === "tbsp" && amount >= 4) return [amount / 16, "cups"];
  return [amount, unit];
}
const unitFor = (amount, unit) => (amount <= 1.003 ? unit.replace(/s$/, "") : unit);
// "1 1/2 cups", "1/2 cup", "2 slices", "3"
export function amountOf(given, givenUnit) {
  const [amount, unit] = measured(given, givenUnit), whole = Math.floor(amount + 0.003), part = near(amount, whole) ? "" : PARTS.find(([value]) => near(amount - whole, value))?.[1];
  const number = part === undefined ? String(Math.round(amount * 100) / 100) : [whole || "", part].filter(Boolean).join(" ") || "0";
  return [number, unitFor(amount, unit)].filter(Boolean).join(" ");
}

export function cookbook({ RECIPES, FOODS, TAGS, MEALS, ALLERGENS, about }) {
  const known = new Map(RECIPES.map(one => [one.id, about(one)]));
  // Every name a food goes by, the longest first: "peanut butter" is found before "butter"
  const names = Object.entries(FOODS).flatMap(([id, food]) => [food.name, ...food.also].map(name => [plain(name), id])).concat(OTHERS.map(name => [plain(name), ""])).sort((a, b) => b[0].length - a[0].length || (b[1] ? 1 : 0) - (a[1] ? 1 : 0));
  const byName = new Map([...names].reverse().filter(([, id]) => id));
  const kindOf = { meat: (food) => !!food.meat && food.meat !== "fish" && food.meat !== "ready", fish: (food) => (food.has || []).some(one => one === "fish" || one === "shellfish"), vegetables: (food) => !!food.veg };
  const nameWords = new Map(RECIPES.map(one => [one.id, one.name.split(/[()]/).map(part => wordsOf(part).map(single).filter(word => !FILLER.has(word))).filter(part => part.length)]));
  const inNames = new Set([...nameWords.values()].flat(2));

  // ---- What's asked for ----

  // The foods named in some words, in order, and the words left with those taken out: { ids, rest }
  function foodsIn(words) {
    let rest = ` ${words} `; const found = [];
    for (const [name, id] of names) for (let at = rest.indexOf(` ${name} `); at >= 0; at = rest.indexOf(` ${name} `)) {
      if (id) found.push([at, id]);
      rest = rest.slice(0, at + 1) + (id ? "|" : "~").repeat(name.length) + rest.slice(at + 1 + name.length);
    }
    return { ids: [...new Set(found.sort((a, b) => a[0] - b[0]).map(([, id]) => id))], rest };
  }
  const patterns = (list) => Object.entries(list).map(([id, words]) => [id, new RegExp(`\\b(?:${words})\\b`, "g")]);
  const TAGGED = patterns(TAG_WORDS), NOT_TAGGED = patterns(NOT_WORDS), MEALED = patterns(MEAL_WORDS), GROUPED = patterns(GROUP_WORDS);
  // What's left out: "no onions", "without eggs or milk", "allergic to peanuts", "dairy free". (A list goes on through its
  // commas, "or", and "and", until a word that starts something else)
  const OUT = new RegExp(`\\b(?:(allergic to|allergy to|intolerant to|cant have|cant eat|can not have|can not eat)|no|not|without|without any|hold the|skip the|minus|except|besides|dont like|do not like|hates?|avoid(?:ing)?|dont have|out of)\\s+(?:any |the |using |use |my )*((?:(?!\\b(?:with|for|using|that|which|but|please|in|under|i|we|have|has|recipes?)\\b)[^.;?!])+)`, "g");

  function asked(said) {
    let text = ` ${String(said).slice(0, LONGEST).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/['\u2019]/g, "").replace(/-/g, " ").replace(/\s+/g, " ").trim()} `;
    const take = (pattern, use) => { text = text.replace(pattern, (...found) => { use(...found); return " , "; }); };
    const adds = ADDS.test(text) && !NOT_ADDS.test(text), request = { adds, count: null, page: 1, many: 1, tags: [], not: [], meals: [], minutes: null, foods: [], without: [], groups: [], free: [], names: [], other: [], ownOnly: /\b(from|with|only|just|using|use) (only |just )?(my|our)( own)? recipes?\b(?! (and|or|plus|with) )|\b(my|our) own recipes?\b(?! (and|or|plus|with) )/.test(text),
      haveOnly: /\bwithout (having to |needing to )?(buy|shop|go(ing)? to the store|(a |another )?trip to the store|spend)|\b(no|nothing to|dont (want|need) to|not) (shop(ping)?|buy(ing)?)\b|\b(only|just) (with |using |use |from )?(what|whats|the (food|foods|stuff|things)|things|stuff|food|foods|my pantry|the pantry|our pantry)\b|\bwhat (i|we) already have\b/.test(text) };
    // (Tuna fish is tuna, not any fish. "That one" and "the second one" aren't how many)
    text = text.replace(/\btuna fish\b/g, "tuna").replace(/\b(that|this|the|first|second|third|fourth|last|next|other|another) ones?\b/g, "$1");
    take(/,?\s*\bpage (\d{1,2})\b/, (all, page) => { request.page = Math.max(1, Number(page)); });
    // (A tag that says "no" or "without" comes before what's left out)
    for (const [tag, pattern] of NOT_TAGGED) take(pattern, () => { if (!request.not.includes(tag)) request.not.push(tag); });
    for (const [tag, pattern] of TAGGED) take(pattern, () => { if (!request.tags.includes(tag)) request.tags.push(tag); });
    const frees = (words) => Object.entries(FREE_WORDS).filter(([, names]) => new RegExp(`\\b(?:${names})\\b`).test(words)).map(([id]) => id);
    take(new RegExp(`\\b(${Object.values(FREE_WORDS).join("|")}) free\\b`, "g"), (all, words) => { request.free.push(...frees(words)); });
    take(/\bceliacs?\b/g, () => { request.free.push("wheat"); });
    take(new RegExp(`\\b(${Object.values(FREE_WORDS).join("|")}) (?:allerg(?:y|ies|ic)|intoleran(?:t|ce))\\b`, "g"), (all, words) => { request.free.push(...frees(words)); });
    take(OUT, (all, allergic, list) => {
      const { ids, rest } = foodsIn(plain(list)), left = rest.replace(/[|~]+/g, " ");
      // (An allergy is about everything with it in it, and so are words for a whole kind, like dairy)
      request.free.push(...(allergic ? frees(list) : frees(list.replace(/\b(milk|eggs?|cheese and milk|shrimp|crab)\b/g, " "))));
      const kinds = GROUPED.filter(([, pattern]) => left.match(pattern)).map(([group]) => group);
      // (No meat is vegetarian, which leaves out its broth too)
      if (kinds.includes("meat") && !request.tags.includes("vegetarian")) request.tags.push("vegetarian");
      request.without.push(...ids, ...kinds.filter(group => group !== "meat").flatMap(group => Object.keys(FOODS).filter(id => kindOf[group](FOODS[id]))));
    });
    take(/\b(?:in |under |within |less than |at most |max |or )*(\d{1,3}|half an|an|one|two) ?(?:a |an )?(minutes?|mins?|hours?|hrs?)(?: or less| or under| max| tops)?\b/g, (all, number, unit) => { request.minutes = Math.round((number === "half an" ? 0.5 : /^an?$/.test(number) ? 1 : numberOf(number)) * (unit.startsWith("h") ? 60 : 1)); });
    take(new RegExp(`\\b(?:for|feeds?|serves?|serving)\\s+(?:my |our |the |a )?(?:family of |party of |group of )?(${NUMBER})(?: of us| people| persons?| adults| kids| guests| servings?| portions)?\\b(?! (?:days|nights|weeks|dinners|lunches|breakfasts|meals|recipes|minutes|hours))`), (all, number) => { request.many = Math.min(CROWD, Math.max(1, numberOf(number) || 1)); });
    take(new RegExp(`\\b(${NUMBER}) (?:people|servings?|portions)\\b`), (all, number) => { request.many = Math.min(CROWD, Math.max(1, numberOf(number) || 1)); });
    for (const [meal, pattern] of MEALED) { if (text.match(pattern)) request.meals.push(meal); }
    take(new RegExp(`\\b(${NUMBER})(?= (?:[^\\d.?!]*\\b)?(?:recipes?|ideas?|dish(?:es)?|meals?|options?|things?|dinners?|lunch(?:es)?|breakfasts?|snacks?|desserts?|sides?|suppers?|suggestions?|of (?:them|those))\\b)`), (all, number) => { request.count = numberOf(number); });
    for (const [, pattern] of MEALED) text = text.replace(pattern, " , ");
    for (const [group, pattern] of GROUPED) take(pattern, () => { if (!request.groups.includes(group)) request.groups.push(group); });
    // The foods in what's left, then the words it knows from recipes' names, then what it doesn't know, in phrases
    const { ids, rest } = foodsIn(text.split(/[^\p{L}\p{N}%]+/u).map(word => single(word)).join(" "));
    request.foods = ids;
    for (const { phrase, food } of leftWords(text, rest)) (!food && phrase.split(" ").some(word => inNames.has(single(word))) ? request.names.push(...phrase.split(" ").map(single).filter(word => inNames.has(word))) : request.other.push(phrase));
    for (const key of ["without", "free", "names", "other"]) request[key] = [...new Set(request[key])];
    if (request.count !== null) request.count = Math.max(1, request.count);
    return request;
  }
  // The words that aren't foods, tags, or filler, those side by side as one: [{ phrase, food (it's one of OTHERS, a food it
  // knows of but has no recipe for: "sweet potato") }]
  function leftWords(text, rest) {
    const found = []; let phrase = [], isFood = false;
    const done = () => { if (phrase.length && phrase.length < 5) found.push({ phrase: phrase.join(" "), food: isFood }); phrase = []; isFood = false; };
    for (const piece of text.split(/[^\p{L}\p{N}% ]+/u)) {
      for (const word of piece.split(/\s+/).filter(Boolean)) {
        const other = OTHERS.some(name => plain(name).split(" ").includes(single(word)) && ` ${plain(piece)} `.includes(` ${plain(name)} `));
        if (phrase.length && other !== isFood) done();
        isFood = other;
        if (!other && (FILLER.has(word) || FILLER.has(single(word)) || /^\d/.test(word) || !rest.includes(` ${single(word)} `))) done(); else phrase.push(word);
      }
      done();
    }
    return found;
  }

  // The recipe a question names: every word of its name is there (one with two names, "Shakshouka (Eggs In Tomato Sauce)", by
  // either), the longest name when there's more than one
  function dish(said) {
    const words = new Set(wordsOf(said).map(single));
    return RECIPES.map(recipe => [recipe, Math.max(0, ...nameWords.get(recipe.id).filter(part => part.every(word => words.has(word))).map(part => part.length))]).filter(([, size]) => size > 0).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  }

  // ---- The Pantry ----

  // Words a Pantry's name can have around a food's own ("Organic Boneless Chicken Breasts")
  const DESCRIBES = new Set("fresh frozen organic raw large small medium big extra jumbo boneless skinless sliced diced chopped shredded grated minced lowfat reduced nonfat skim unsalted salted natural pure store brand great value bag box pack package of the a natural low fat free range grass fed gluten".split(" "));
  const inOrder = (words) => words.filter(word => !DESCRIBES.has(word)).sort().join(" "), byWords = new Map([...byName].map(([name, id]) => [inOrder(name.split(" ")), id]));
  const idOf = (name) => byName.get(plain(name)) || byWords.get(inOrder(plain(name).split(" "))) || "";
  // Each of FOODS as the Pantry has it: Map(id -> [the Pantry's foods that are it]). The person's own names for a food count
  function stocked(pantry) {
    const found = new Map(), add = (id, food) => { const mine = found.get(id) || []; if (!mine.includes(food)) found.set(id, [...mine, food]); };
    const byKey = new Map(pantry.foods.map(food => [food.key, food]));
    for (const food of pantry.foods) { const id = idOf(food.name); if (id) add(id, food); }
    for (const [name, id] of byName) { const food = byKey.get(pantry.keyOf(name)); if (food && !idOf(food.name)) add(id, food); }
    return found;
  }
  const stock = new Map(), stockOf = (pantry) => { if (!stock.has(pantry)) stock.set(pantry, stocked(pantry)); return stock.get(pantry); };

  const RANK = ["have", "check", "short", "missing"];
  function against(recipe, pantry, many = 1) {
    const line = ([id, each, unit], extra) => {
      const amount = each * many, item = { id, name: FOODS[id].name, amount, unit, words: amountOf(amount, unit), extra, state: "", from: "", date: null, past: false };
      if (!pantry?.foods.length) return item;
      // (Another food that does the same job counts, after the food itself: olive oil for cooking oil)
      const ways = [id, ...(FOODS[id].or || [])].flatMap(one => (stockOf(pantry).get(one) || []).map(food => ({ food, state: pantry.covers(food.name, amount, unit) }))).filter(one => one.state !== "missing").sort((a, b) => RANK.indexOf(a.state) - RANK.indexOf(b.state));
      if (!ways.length) return { ...item, state: "missing" };
      const [{ state, food }] = ways, date = food.dates.find(day => day >= pantry.today) || null;
      return { ...item, state, from: food.name, date, past: !date && food.dates.length > 0 };
    };
    return [...recipe.foods.map(one => line(one, false)), ...recipe.extras.map(one => line(one, true))];
  }

  // A recipe as one of the person's own. Its foods go by the Pantry's names for them, so each is the same food there. What's
  // optional goes in its notes, since every food in one of theirs counts as needed
  function toKeep(recipe, pantry, many) {
    const items = against(recipe, pantry, many), extras = items.filter(item => item.extra), { heat } = about(recipe);
    const foods = items.filter(item => !item.extra).map(item => { const [amount, unit] = measured(item.amount, item.unit); return [item.from || item.name, Math.round(amount * 1000) / 1000, unitFor(amount, unit)]; });
    const steps = recipe.steps.map((step, at) => `${at + 1}. ${step}`), rest = [extras.length ? `Optional: ${extras.map(item => `${item.words} ${item.name}`).join(", ")}.` : "", heat, `${time(recipe)}, for ${many === 1 ? "one person" : `${many} people`}. From Bob's recipe book.`].filter(Boolean);
    return { title: recipe.name, foods, notes: [...steps, "", ...rest].join("\n") };
  }

  // ---- What fits ----

  // How much of a request a recipe fits: [what fits, all that was asked]. A dish or a food counts more than a meal, and a meal
  // more than a tag ("easy soup" is a soup first). What's left out is never bent
  function fits(recipe, request) {
    const { tags, allergens, extras } = known.get(recipe.id), ids = recipe.foods.map(([id]) => id), all = nameWords.get(recipe.id).flat();
    if (request.free.some(one => allergens.includes(one) || extras.includes(one)) || request.without.some(id => ids.includes(id))) return null;
    if (request.not.some(tag => tags.includes(tag))) return null;
    if ((request.tags.includes("vegetarian") || request.tags.includes("vegan")) && !tags.includes(request.tags.includes("vegan") ? "vegan" : "vegetarian")) return null;
    const every = [
      ...request.tags.map(tag => [1, tags.includes(tag)]),
      ...(request.meals.length ? [[10, request.meals.some(meal => recipe.meals.includes(meal))]] : []),
      ...(request.minutes ? [[1, recipe.minutes + (recipe.wait || 0) <= request.minutes]] : []),
      ...request.foods.map(id => [100, ids.includes(id) || recipe.extras.some(([extra]) => extra === id)]),
      ...request.groups.map(group => [100, ids.some(id => kindOf[group](FOODS[id]))]),
      ...request.names.map(word => [100, all.includes(word)])
    ], sum = (some) => some.reduce((total, [counts]) => total + counts, 0);
    return [sum(every.filter(([, yes]) => yes)), sum(every)];
  }
  function find(request, pantry) {
    const some = RECIPES.map((recipe, at) => ({ recipe, at, fit: fits(recipe, request) })).filter(one => one.fit), most = Math.max(0, ...some.map(one => one.fit[0])), asks = some[0]?.fit[1] || 0;
    if (asks && !most) return { list: [], close: false };
    const list = some.filter(one => one.fit[0] === most).map(one => {
      const items = against(one.recipe, pantry, request.many), foods = items.filter(item => !item.extra);
      const missing = foods.filter(item => item.state === "missing" || item.state === "short"), uses = foods.filter(item => item.date && item.date <= pantry.soon);
      return { ...one, items, missing, check: foods.filter(item => item.state === "check"), uses, extras: items.filter(item => item.extra && item.state === "missing") };
    });
    const day = (one) => (one.uses.length ? Math.min(...one.uses.map(item => +item.date)) : Infinity);
    // (The fewest foods missing, then what uses up the food that expires soonest, then what's surest to be enough, then time)
    list.sort((a, b) => a.missing.length - b.missing.length || (day(a) === day(b) ? 0 : day(a) - day(b)) || a.check.length - b.check.length || a.recipe.minutes + (a.recipe.wait || 0) - b.recipe.minutes - (b.recipe.wait || 0) || a.at - b.at);
    return { list, close: asks > 0 && most < asks };
  }

  // ---- A plan ----

  // The meals a title is for. Their own recipes and the calendar's meals don't say, so it's by their words, the first that
  // fits: anything else is a lunch or a dinner
  const KINDS = [
    [["breakfast"], /\b(breakfast|brunch|pancakes?|waffles?|oatmeal|oats|porridge|cereal|granola|french toast|omelet(te)?s?|scrambled eggs|smoothies?|bagels?|muffins?|parfaits?)\b/],
    [["lunch"], /\blunch(es)?\b/], [["dinner"], /\b(dinner|supper)s?\b/],
    [["dessert"], /\b(desserts?|cookies?|brownies?|(?!crab|fish|rice|potato)\w+ cakes?|cakes?$|cheesecake|cupcakes?|ice cream|pudding|fudge|cobbler|candy|(apple|pumpkin|pecan|cherry|cream|lime|lemon|berry|blueberry|peach|chocolate) pie)\b/],
    [["snack"], /\b(snacks?|popcorn|trail mix|(protein )?shakes?|coffee|juice)\b|\bdip$/],
    [["side"], /\b(sides?|coleslaw|dressing|sauce|gravy|frosting|seasoning|marinade|dough|syrup|jam|rolls|biscuits)$/]
  ];
  const kinds = (title) => KINDS.find(([, words]) => words.test(wordsOf(title).join(" ")))?.[0] || ["lunch", "dinner"];
  // What a dish is mostly: its meat, or its first food, so two chicken dinners don't land side by side
  const mainOf = (ids) => ids.find(id => FOODS[id]?.meat && FOODS[id].meat !== "ready") || ids[0] || "";

  function plan(request, pantry, { spots, mine = [], had = [] }) {
    const { tags, not, minutes, free, foods, without, groups, names, many } = request, whole = { ...request, meals: [] }, title = (text) => plain(text), own = new Set(mine.map(one => title(one.name)));
    // (Theirs first. One of theirs doesn't say its tags, its time, or what's in its foods, so it's only here when none of
    // those is asked for. One with the name of one of the book's is theirs)
    const theirs = tags.length || not.length || minutes || free.length ? [] : mine.filter(one => one.rows.length).map(one => {
      const ids = one.rows.map(([name]) => idOf(name)), words = new Set(wordsOf(one.name).map(single));
      const every = [...foods.map(id => ids.includes(id)), ...groups.map(group => ids.some(id => id && kindOf[group](FOODS[id]))), ...names.map(word => words.has(word))];
      return without.some(id => ids.includes(id)) ? null : { own: one, ids, meals: kinds(one.name), fit: every.filter(Boolean).length * 100, asks: every.length * 100, minutes: 30 };
    }).filter(Boolean);
    const book = request.ownOnly ? [] : RECIPES.filter(recipe => !own.has(title(recipe.name))).map(recipe => ({ recipe, ids: recipe.foods.map(([id]) => id), meals: recipe.meals, fit: fits(recipe, whole), minutes: recipe.minutes + (recipe.wait || 0) })).filter(one => one.fit).map(one => ({ ...one, fit: one.fit[0], asks: one.fit[1] }));
    const all = [...theirs, ...book].map((one, at) => ({ ...one, at, name: title((one.own || one.recipe).name), main: mainOf(one.ids), used: 0 })), wanted = all.filter(one => spots.some(spot => one.meals.includes(spot.meal)));
    const lately = new Set(had.map(title)), left = pantry && { ...pantry, covers: pantry.after.covers };
    // How the Pantry stands against one on a day: { missing, check, uses }, each the foods as against has them
    const stands = (one, day) => {
      if (!left) return { missing: [], check: [], uses: [] };
      left.today = day;
      const items = one.recipe ? against(one.recipe, left, many).filter(item => !item.extra) : one.own.rows.map(([name, amount, unit]) => {
        const food = left.foods.find(other => other.key === left.keyOf(name)), date = food?.dates.find(other => other >= day) || null;
        return { name, from: food?.name || "", state: left.covers(name, amount, unit), date };
      });
      return { missing: items.filter(item => item.state === "missing" || item.state === "short"), check: items.filter(item => item.state === "check"), uses: items.filter(item => item.date && item.date <= left.soon) };
    };
    const choice = (one) => (one.own ? { title: one.own.name, foods: one.own.rows, notes: one.own.notes, recipe: one.own.ref, amount: 1 } : { ...toKeep(one.recipe, left, 1), recipe: null, amount: many });
    const meals = []; let before = new Map();
    for (const { day, meal } of spots) {
      const some = wanted.filter(one => one.meals.includes(meal)).map(one => ({ one, ...stands(one, day) })).filter(({ missing }) => !request.haveOnly || !missing.length), soonest = ({ uses }) => (uses.length ? Math.min(...uses.map(item => +item.date)) : Infinity);
      // (The ones not used yet, then what fits the most of what's asked, then the fewest foods missing, one more for the same
      // main food as the day before or for one they had lately, then what uses up the food that expires soonest)
      const costs = ({ one, missing }) => missing.length + (one.main && before.get(meal) === one.main ? 1 : 0) + (lately.has(one.name) ? 1 : 0);
      some.sort((a, b) => a.one.used - b.one.used || b.one.fit / (b.one.asks || 1) - a.one.fit / (a.one.asks || 1) || costs(a) - costs(b) || (soonest(a) === soonest(b) ? 0 : soonest(a) - soonest(b)) || a.check.length - b.check.length || a.one.minutes - b.one.minutes || a.one.at - b.one.at);
      if (!some.length) continue;
      const [{ one, ...how }] = some, picked = choice(one);
      one.used++; before.set(meal, one.main);
      meals.push({ day, meal, ...picked, ...how, time: one.recipe ? time(one.recipe) : "" });
      if (left) pantry.after.take(picked.foods.map(([name, amount, unit]) => [name, typeof amount === "number" ? Math.round(amount * picked.amount * 1000) / 1000 : amount, unit]));
    }
    const choices = [...wanted].sort((a, b) => b.fit / (b.asks || 1) - a.fit / (a.asks || 1) || a.at - b.at).map(one => ({ ...choice(one), meals: one.meals, time: one.recipe ? time(one.recipe) : "" }));
    return { meals, choices, fit: wanted.filter(one => one.fit === one.asks).length, all: wanted.length };
  }

  // ---- In words ----

  const join = (list, last = "and") => (list.length < 3 ? list.join(` ${last} `) : `${list.slice(0, -1).join(", ")}, ${last} ${list.at(-1)}`);
  const hours = (minutes) => (minutes % 60 ? `${minutes} minutes` : minutes === 60 ? "1 hour" : `${minutes / 60} hours`);
  const time = ({ minutes, wait }) => `${minutes} minutes${wait ? `, then ${hours(wait)} of waiting` : ""}`;
  function says(request) {
    const { tags, not, meals, minutes, foods, groups, without, free, names, many } = request, called = (ids) => ids.map(id => FOODS[id].name);
    // (Every food of a kind left out is said as the kind)
    const kinds = Object.keys(kindOf).filter(group => { const all = Object.keys(FOODS).filter(id => kindOf[group](FOODS[id])); return all.length > 1 && all.every(id => without.includes(id)); }), rest = without.filter(id => !kinds.some(group => kindOf[group](FOODS[id])));
    return [
      [...TAGS.filter(tag => tags.includes(tag)), ...not.map(tag => `not ${tag}`)].join(", "), join(MEALS.filter(meal => meals.includes(meal)), "or"), names.join(" "), "recipes",
      foods.length || groups.length ? `with ${join([...called(foods), ...groups])}` : "", rest.length || kinds.length || free.length ? `without ${join([...new Set([...called(rest), ...kinds, ...free])], "or")}` : "",
      minutes ? `in ${minutes} minutes or less` : "", many > 1 ? `for ${many} people` : ""
    ].filter(Boolean).join(" ");
  }

  return { asked, dish, find, against, toKeep, plan, kinds, time, says, about: (recipe) => known.get(recipe.id), foods: FOODS, allergens: ALLERGENS, few: FEW, most: MOST };
}
