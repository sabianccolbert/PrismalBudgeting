// What Ask Bob does with his recipe book (Recipes.js): what a request asks for, which recipes fit it, and how each one stands
// against the Pantry. It has no recipes in it, changes nothing, and gets everything it knows handed to it.
//   const cook = cookbook(book);                 (book: Recipes.js, all of it)
//   cook.asked("3 quick recipes with chicken, no onions")
//     { count (or null), page, many (servings, 1 to start), tags, not (tags to leave out: "not too spicy"), meals, minutes (at
//       most, or null), ownOnly (only their own recipes), haveOnly (only what the Pantry has the food for), foods, without (both: ids of FOODS), groups ("meat", "fish", "vegetables"), free (ALLERGENS to leave
//       out), names (words of recipes' names: "soup"), any (whether one of its foods is enough: "chicken or beef"), diets (ones
//       the book can't tell: "keto"), most (foods, or null: "5 ingredient dinners"), got (the foods it says are there to cook
//       with, ids of FOODS: "i've got eggs"), but (dishes left out, "besides tacos": [{ said, words }]), outs (each part left out, as
//       words), other (phrases it doesn't know: "okra") }
//   cook.is("beef", "Lean Ground Beef")          whether a food, by any of its names, is one of a kind (GROUP_WORDS)
//   cook.dish("how do i make french toast")      the recipe whose name is all there, or null
//   cook.leaves(request, "Fish Tacos")           whether a recipe's name is one of the dishes a request leaves out
//   cook.find(request, pantry)                   { list [{ recipe, items, missing, check, uses }], close (true when nothing
//                                                fits all of it, and these fit the most of it) }, the best ones first
//   cook.against(recipe, pantry, many)           its foods, then its extras: [{ id, name, words ("1/2 cup"), extra, state, from,
//                                                date, past }]. state: "have", "check" (there, in a unit that can't be compared),
//                                                "short" (there, but not enough), "missing", or "" with no Pantry to go by.
//                                                from: the Pantry's name for it. said: it's there because the request says
//                                                so (pantry.said: ids). date: the soonest day it expires, from today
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
  cheap: "not (too |very |so )?expensive|(wont|doesnt) cost (too )?much|cheap(er|est|ly)?|inexpensive|affordable|low cost|frugal|thrifty|on a budget|budget( friendly)?|broke|save money|saves money|(for )?(under|less than|below|within) (\\$ ?\\d+|\\d+ (dollars|bucks))|(for|at|about|around) \\$ ?\\d+( or (less|under))?|\\d+ (dollars|bucks) or (less|under)",
  fancy: "fanc(y|ier|iest)|impressive|impress|elegant|gourmet|date night|romantic|restaurant style|classy|special occasion|something special",
  comforting: "warm and (cozy|filling|hearty)|something (warm|filling)|comfort(ing)?|comfort food|cozy|hearty|homey|homestyle|warming",
  light: "light(er|est)?(?! (brown sugar|mayo(nnaise)?|cream|soy sauce))|healthy|healthier|low calorie",
  spicy: "spicy|spicier|with a kick|with heat",
  "no cook": "(no cook(ing)?|without cooking)(?! (oil|wine|spray))|no bake|without a stove|no stove",
  "one pan": "one pan|one pot|one skillet|single pan|sheet pan|(few|fewer|less) dishes",
  Italian: "italian(?! (seasoning|sausage|bread ?crumbs?|bread|dressing|cheese))",
  Mexican: "mexican(?! (cheese|blend))|tex mex",
  Asian: "asian|chinese|japanese|thai|korean|vietnamese",
  Indian: "indian",
  Mediterranean: "mediterranean|greek(?! yogurt)|middle eastern",
  vegan: "vegan|plant based",
  vegetarian: "vegetarian|veggie(?! (chips|broth|stock))|meatless|meat free"
};
const NOT_WORDS = { spicy: "not (too |very |so |that )?spicy|(no|without|without any) (spice|heat)|nothing (too )?spicy|mild(?! (cheddar|salsa|sausage))",
  ...Object.fromEntries(["vegan", "vegetarian", "Italian", "Mexican", "Asian", "Indian", "Mediterranean"].map(tag => [tag, `(not|nothing|no|no more|anything but|sick of|tired of) (${TAG_WORDS[tag]})`])) };
// What it's made with: the ones a recipe's steps say (Recipes.js's GEAR), and the ones none of them has steps for
const GEAR_WORDS = { oven: "ovens?", microwave: "microwaves?|microwavable", blender: "blenders?|food processors?" }, APPLIANCES = "air ?fr(yer|y|ied|ying)|slow ?cook(er|ed|ing)?|crock ?pot|instant pot|pressure cook(er|ed|ing)?|rice cooker|toaster oven|sous vide|grill(?!ed)|smoker|waffle (iron|maker)|bread (machine|maker)", ITS_NAME = { air: "an air fryer", slow: "a slow cooker", crock: "a slow cooker", instant: "a pressure cooker", pressure: "a pressure cooker", rice: "a rice cooker", toaster: "a toaster oven", sous: "sous vide", grill: "a grill", smoker: "a smoker", waffle: "a waffle maker", bread: "a bread machine" };
const MEAL_WORDS = { breakfast: "breakfasts?|brunch|morning meal", lunch: "lunch(es)?|brunch", dinner: "dinners?|diners?|suppers?|main dish(es)?|entrees?", side: "sides?|side dish(es)?", snack: "snacks?|snacking|munchies", dessert: "desserts?|deserts?|something sweet|sweet treats?|a treat" };
// What somebody can't have, by what it's called
const FREE_WORDS = { milk: "milk|dairy|lactose|cheese and milk", eggs: "eggs?", fish: "fish|seafood", shellfish: "shellfish|seafood|shrimp|crab", "tree nuts": "tree nuts?|nuts?", peanuts: "peanuts?|nuts?", wheat: "wheat|gluten|celiac", soy: "soy", sesame: "sesame" };
// Diets, and kinds of cooking, that the book can't tell a recipe is
const DIETS = "keto|ketogenic|paleo|whole ?30|low carb|no carbs?|high protein|high fiber|(low sodium|low salt|low fat|fat free|low sugar)(?! (soy|milk|yogurt|cheese|cottage|cream|sour|broth|stock|chicken broth|mayo|butter))|diabetic|halal|kosher(?! salt)|(low )?fodmap|weight watchers|american(?! cheese)|southern|cajun|french(?! (toast|fr(y|ies)|bread|onion|dressing))|spanish|german|irish|british|caribbean|cuban|hawaiian";
// Words for more than one food, unless the words beside them make it one ("green beans", "cream cheese"). Each of the book's
// KINDS is here, by its own name
const GROUP_WORDS = {
  meat: ["meats?", "hamburger|lunch|crab"], fish: ["fish(?! (sauce|sticks?|oil))", "white|tuna"], seafood: ["seafood"], shellfish: ["shellfish"], vegetables: ["(vegetables?|veggies|veg)(?! (oil|broth|stock|soup))"],
  beans: ["beans?", "black|kidney|red|green|string|garbanzo|pinto|baked|refried|navy|white|cannellini|lima|coffee|jelly|vanilla|canned"],
  beef: ["beef(?! (broth|stock|strips?|jerky|bouillon))", "ground|minced|corned|stew|roast"],
  cheese: ["cheeses?(?! slices?)", "shredded|sliced|cheddar|parmesan|feta|swiss|american|mexican|cream|cottage|goat|blue|ricotta"],
  pasta: ["pasta(?! sauce)|noodles?", "(egg|ramen|rice|instant|macaroni|elbow|cup|glass|soba|udon|lasagna|zucchini)(?= noodle)"],
  pork: ["pork(?! (chops?|loin|rinds?))"], turkey: ["turkey(?! (slices?|breast slices?))", "ground|sliced|deli|minced"]
};
// Real foods and dishes he has none of, so they're never taken for one of his spelled wrong
const REAL = new Set("bacon batter biscuit biscuits brisket brownie brownies cashew cashews casserole cauliflower cheesecake cherries cherry clams cobbler crackers cranberries cranberry dumplings eggplant enchilada enchiladas fajitas falafel frosting gnocchi granola gravy lasagna leeks lobster mangoes marinade mussels muffin muffins mutton oysters papaya peaches pears pecans pepperoni pickles pineapple pistachios plantains pomegranate prosciutto pumpkin quinoa radish radishes raspberry ravioli roast rosemary salami scallop scallops seaweed shortbread steam stroganoff stuffing teriyaki tortellini turnips waffle waffles watermelon".split(" "));
// What's said of a food before its name ("2 ripe bananas")
const HOW_IT_IS = "extra fresh frozen large small medium big huge giant jumbo lean ripe raw whole boneless skinless organic".split(" ");
// Whether a request says its foods are there to cook with ("i've got eggs and bread", "what can i make with rice", "use up the
// spinach", "the fridge has eggs"), with each food as | in it (~ one he has none of), and each comma as a word: stop. Foods it only
// wants aren't: "do i have eggs", "got any chicken recipes"
const ABOUT_IT = "(?:(?:some|a|an|the|only|just|few|lot|lots|of|bunch|bit|couple|bag|can|jar|box|pack|package|bottle|carton|loaf|head|dozen|pound|lbs?|oz|ounce|gallon|cup|slice|piece|block|container|tub|stick|jug|packet|bucket|handful|pile|stash|ton|half|haf|too|many|way|little|weird|random|rotisserie|ingredient|staple|basic|left|over|leftover|cooked|old|plenty|more|this|these|that|my|our|and|stop|\\d+|~+|" + [...HOW_IT_IS, ...REAL].join("|") + ") )*";
const GOT = new RegExp(`\\b(?:(?:i|we|ive|weve) (?:(?:only|just|already|also|still) )*(?:have|got|had|bought)(?: got)?|(?:fridge|freezer|pantry|cupboard|cabinet|kitchen) (?:has|have|is full of)|whats? (?:here|left|in (?:the|my|our) (?:fridge|freezer|pantry|cupboard|cabinet|kitchen|house))|there(?:s| is| are)?|got|bought|but have|left with|have (?:is|are|left is|left are)|(?:use|using|finish) up|leftover|left over|do with|what (?:else |all )?(?:can|could|should) (?:i|we) (?:(?!stop|want|need)\\w+ ){0,6}(?:with|using|use|out of|from)) ${ABOUT_IT}\\|+(?!\\|)(?! (?:recipe|idea|dish|meal)\\b)|\\| (?:(?:that|which|is|are) )?(?:all |what )?(?:that )?(?:i|we|ive|weve) (?:already |still |only )?(?:have|got)\\b`), NOT_GOT = /\b(?:do|does|did|dont|didnt) (?:i|we|you|he|she|they) (?:\w+ )?(?:have|got)\b/g;
// Stock that's what they have ("using my current stock"), or only says it's there ("milk in stock"), and not broth
const THEIR_STOCK = /\b(?:what(?:s| is|ever is)? in stock|(?:my |our |the )?(?:current|existing|whole|pantry|food|kitchen) stock|(using|use|from|check) (?:my|our) stock)\b/g, NOT_BROTH = /\b(?:(?:in|out of|low) stock|stock (?:up|of)|tak\w+ stock)\b/g;
// Foods named with another food's word in them, which aren't it ("almond milk" isn't milk). Any that FOODS has comes first
const OTHERS = "cream cheese|cottage cheese|goat cheese|blue cheese|ricotta cheese|almond milk|oat milk|soy milk|coconut milk|condensed milk|evaporated milk|hot pepper|jalapeno pepper|chili pepper|chile pepper|serrano pepper|poblano pepper|tomato paste|rice noodle|rice flour|almond flour|coconut oil|almond butter|apple butter|banana pepper|onion powder|chicken wing|ground chicken|corned beef|roast beef|garlic bread|banana bread|corn bread|corn syrup|corn dog|corn flake|powdered sugar|ice cream|whipped cream|heavy cream|whipping cream|cream|chocolate milk|white chocolate|hot chocolate|hot cocoa|apple juice|apple cider|apple sauce|orange juice|tomato juice|honey mustard|mustard seed|vanilla bean|vanilla yogurt|almond extract|potato chip|white bean|navy bean|cannellini bean|lima bean|refried bean|baked bean|coffee bean|jelly bean|hot dog|cocoa butter|butter bean|butter lettuce|cinnamon roll|lunch meat|crab meat|beef jerky".split("|");
// "Peppers" are the vegetable, and "pepper" the spice, unless another word says which
const peppers = (text) => text.replace(/(\b(?:bell|hot|chili|chile|banana|jalapeno|green|red|sweet|yellow|orange|serrano|poblano) )?\bpeppers\b/g, (all, which) => (which ? all : "bell pepper"));
// Words of recipes' names that only say what kind of something it is: beside a word he doesn't know, they aren't the dish
// ("roasted cauliflower" isn't roasted broccoli)
const LOOSE = new Set("black green sweet red mini loaded covered roasted mashed fried grilled creamy scrambled stovetop garden drop stir ice cream pulled melt mug".split(" "));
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
  "leftover leftovers homemade friendly picky eater eaters pleasing pleaser approved crowd party potluck fresh fluffy soft gooey moist thick thin perfect famous hot cold warm big small large little huge filling classic traditional authentic real crispy crunchy tender juicy extra ripe jumbo giant boneless skinless style start starts starting begin begins beginning except skip skipping work working school yours buy buying shop shopping store trip already spend spending january february march april may june july august september october november december " +
  "way ways instructions directions steps step know lets let try long longer temperature temp degrees internal double twice triple going goes go take taking bring bringing surprise whatever tired sick bored popular usual someone somebody nobody thinking feeling mood craving crave gonna wanna gotta there here based off left over out allergic allergy intolerant free cant dont hate hates avoid avoiding besides except minus skip never thanks thank expire expires expiring go bad before first much many enough whole again lately anymore yesterday either ever still yet").split(" "));

// ("tomatoes" and "tomato" the same, and accents left off)
const single = (word) => (word.length < 4 || /(ss|us|is)$/.test(word) ? word : word.replace(/(^p|cook|smooth|brown|vegg|calor)ies$/, "$1ie").replace(/ies$/, "y").replace(/([aeiou][a-z]*)oes$/, "$1o").replace(/(ch|sh|x|ss)es$/, "$1").replace(/s$/, ""));
const wordsOf = (text) => String(text).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/['\u2019]/g, "").split(/[^\p{L}\p{N}%]+/u).filter(Boolean);
const plain = (text) => peppers(wordsOf(text).join(" ")).split(" ").map(single).join(" ");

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

export function cookbook({ RECIPES, FOODS, KINDS, TAGS, MEALS, ALLERGENS, about }) {
  const known = new Map(RECIPES.map(one => [one.id, about(one)]));
  // Every name a food goes by, the longest first: "peanut butter" is found before "butter"
  const names = Object.entries(FOODS).flatMap(([id, food]) => [food.name, ...food.also].map(name => [plain(name), id])).concat(OTHERS.map(name => [plain(name), ""])).sort((a, b) => b[0].length - a[0].length || (b[1] ? 1 : 0) - (a[1] ? 1 : 0));
  const byName = new Map([...names].reverse().filter(([, id]) => id));
  const kindOf = { meat: (food) => !!food.meat && !["fish", "shrimp", "ready"].includes(food.meat), fish: (food) => !!food.has?.includes("fish"), shellfish: (food) => !!food.has?.includes("shellfish"), seafood: (food) => kindOf.fish(food) || kindOf.shellfish(food), vegetables: (food) => !!food.veg, ...Object.fromEntries(KINDS.map(kind => [kind, (food) => food.kind === kind])) };
  const nameWords = new Map(RECIPES.map(one => [one.id, [...one.name.split(/[()]/), ...(one.also || [])].map(part => wordsOf(part).map(single).filter(word => !FILLER.has(word))).filter(part => part.length)]));
  // (Only what a dish is called besides its foods: "chili" in Black Bean Chili, or black olives would be one)
  const inNames = new Set([...nameWords.values()].flat().flatMap(part => { const { rest, others } = foodsIn(part.join(" ")); return [rest.replace(/[|~]+/g, " "), ...others].join(" ").split(" ").filter(Boolean); }));
  const together = (words) => [...nameWords.values()].flat().some(part => words.every(word => part.includes(word)));

  // ---- What's asked for ----

  // The foods named in some words, in order, the words left with those taken out, and the OTHERS among them: { ids, rest, others }
  function foodsIn(words) {
    let rest = ` ${words} `; const found = [], others = [];
    for (const [name, id] of names) for (let at = rest.indexOf(` ${name} `); at >= 0; at = rest.indexOf(` ${name} `)) {
      if (id) found.push([at, id]); else others.push(name);
      rest = rest.slice(0, at + 1) + (id ? "|" : "~").repeat(name.length) + rest.slice(at + 1 + name.length);
    }
    return { ids: [...new Set(found.sort((a, b) => a[0] - b[0]).map(([, id]) => id))], rest, others };
  }
  const patterns = (list) => Object.entries(list).map(([id, words]) => [id, new RegExp(`\\b(?:${words})\\b`, "g")]);
  const TAGGED = patterns(TAG_WORDS), NOT_TAGGED = patterns(NOT_WORDS), MEALED = patterns(MEAL_WORDS), GEARED = patterns(GEAR_WORDS);
  // Each word for many foods, as what puts something else in its place in a text (put(it)), and whether a text has one. (A word
  // that makes it one food is found with it and left alone: a pattern that looks back would stop older Safaris)
  const GROUPED = Object.entries(GROUP_WORDS).map(([group, [words, before]]) => { const pattern = new RegExp(`(${before ? `\\b(?:${before}) ` : "^\\b$"})?\\b(?:${words})\\b`, "g"); return [group, (text, put) => text.replace(pattern, (all, one) => (one ? all : put(all)))]; });
  const holds = (text, swap) => { let has = false; swap(text, (all) => { has = true; return all; }); return has; };
  // Some words with each food, or word for many, as |
  const marked = (text) => foodsIn(plain(GROUPED.reduce((words, [, swap]) => swap(words, () => " zz "), text))).rest.replace(/ zz(?= )/g, " |");
  // What's left out: "no onions", "without eggs or milk", "allergic to peanuts", "dairy free". (A list goes on through its
  // commas, "or", and "and", until a word that starts something else)
  const OUT = new RegExp(`\\b(?:(allergic to|allergy to|intolerant to|cant have|cant eat|can not have|can not eat)|no more|no|not(?! (?:sure|certain)\\b)|without|without any|hold the|skip the|minus|except for|except|besides|other than|apart from|aside from|instead of|rather than|(?:dont|do not|doesnt|does not|wont|never) (?:like|eats?|want(?! to\\b))|hates?|avoid(?:ing)?|isnt|arent|dont have|out of|(?:anything|everything) (?:but|except)|nothing (?:with|containing|made with|that has)|(?:tired|sick|bored) (?:of|with)|had enough|enough of)\\s+(?:any |the |using |use |my |(?:anything|something|recipes?|foods?|meals?|stuff|dishes) (?:with|that has|that have|containing) )*((?:(?!\\b(?:with|for|using|that|which|but|please|in|under|i|we|have|has|recipes?|what|whats|how|can(?! of\\b)|could|should|give|show|find|tell|lets|only|just|so|because|since|if)\\b)[^.;?!])+)`, "g");

  // A dish left out by its whole name ("besides mac and cheese") or its kind ("tired of tacos and chili"), whatever foods are in the name. One
  // named only by its foods isn't a dish here ("no beef and broccoli" is no beef)
  // (What's a food, something somebody can't have, a tag, or a meal is left out as that: "no peanuts")
  const NOT_KINDS = new RegExp(`^(?:sauce|chip|slice|french|overnight|pan|seared|${Object.values(FREE_WORDS).join("|")})$`), kindWord = (word) => inNames.has(word) && !LOOSE.has(word) && !NOT_KINDS.test(word) && ![...TAGGED, ...MEALED].some(([, pattern]) => word.search(pattern) >= 0) && !GROUPED.some(([, swap]) => holds(word, swap));
  const flexed = (word) => (word === "and" ? "(?:and|n|&)" : /[^aeiou]y$/.test(word) ? `${word.slice(0, -1)}(?:y|ies)` : `${word}(?:e?s)?`);
  const NAMED = [...new Set(RECIPES.flatMap(one => [...one.name.split(/[()]/), ...(one.also || [])]).map(part => wordsOf(part).map(single)).filter(words => words.some(word => inNames.has(word))).concat([...inNames].filter(kindWord).map(word => [word])).map(words => words.map(flexed).join(" ")))].sort((a, b) => b.length - a.length).join("|");
  const NOT_DISH = new RegExp(`\\b((?:no more|no|(?:not|isnt|arent|never) (?:really )?(?:in the mood for|feeling)|not|without any|without|except for|except|besides|other than|apart from|aside from|instead of|rather than|(?:anything|everything) but|(?:isnt|arent)(?! my)|(?:dont|do not|doesnt|does not|wont|never) (?:want|like|feel like|eats?)|hates?|avoid(?:ing)?|(?:tired|sick|bored) (?:of|with)|had enough of|enough of) (?:(?:to|make|making|have|having|eat|eating|cook|cooking|any|the|more|my|another|a|just|always|same|old) )*)((?:${NAMED})(?:(?: and| or| nor|,|, and|, or) (?:any |the |more )?(?:${NAMED}))*)(?=[ ,.;?!])`, "g"), ONE_NAMED = new RegExp(`\\b(?:${NAMED})(?=$|[ ,])`, "g");

  // A word a letter or two off from one he knows is that one ("chiken", "spagetti"): a long one only, that starts the same, and
  // no real food. A word of five letters is one only when a doubled letter is all it's missing ("chese", "peper")
  const letters = (words) => words.match(/[a-z]{5,}/g) || [], KNOWN = new Set([...names.flatMap(([name]) => name.split(" ")), ...Object.values(FOODS).flatMap(food => [food.name, ...food.also]).flatMap(wordsOf), ...inNames, ...FILLER, ...[TAG_WORDS, NOT_WORDS, MEAL_WORDS, FREE_WORDS].flatMap(Object.values).concat(Object.values(GROUP_WORDS).flat()).flatMap(letters), ...letters(DIETS), ...letters(APPLIANCES), ...Object.values(GEAR_WORDS).flatMap(letters), "without", "allergic", "allergy", "ingredients"]), VOCABULARY = [...KNOWN].filter(word => word.length > 4);
  function apart(one, other, most) {
    if (Math.abs(one.length - other.length) > most) return most + 1;
    let before = [], row = Array.from({ length: other.length + 1 }, (none, at) => at);
    for (let at = 1; at <= one.length; at++) {
      const next = [at]; for (let to = 1; to <= other.length; to++) next[to] = Math.min(row[to] + 1, next[to - 1] + 1, row[to - 1] + (one[at - 1] === other[to - 1] ? 0 : 1), at > 1 && to > 1 && one[at - 1] === other[to - 2] && one[at - 2] === other[to - 1] ? before[to - 2] + 1 : Infinity);
      [before, row] = [row, next];
    }
    return row[other.length];
  }
  const spelling = new Map(), undoubled = (word) => word.replace(/(.)\1/g, "$1");
  const spelled = (text) => text.replace(/[a-z]{5,}/g, (word) => {
    if (KNOWN.has(word) || KNOWN.has(single(word)) || REAL.has(word)) return word;
    if (word.length < 6) return word === "super" ? word : VOCABULARY.find(other => other.length === 6 && undoubled(other) === word) || word;
    if (!spelling.has(word)) { const most = word.length > 7 ? 2 : 1, near2 = VOCABULARY.filter(other => other[0] === word[0]).map(other => [apart(word, other, most), other]).filter(([far]) => far <= most).sort((a, b) => a[0] - b[0]); spelling.set(word, near2.length && (near2.length < 2 || near2[1][0] > near2[0][0] || single(near2[0][1]) === single(near2[1][1])) ? near2[0][1] : word); }
    return spelling.get(word);
  });

  function asked(said) {
    let text = ` ${spelled(String(said).slice(0, LONGEST).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/['\u2019]/g, "").replace(/-/g, " ").replace(/\s+/g, " ").trim())} `.replace(THEIR_STOCK, (all, before) => `${before ? `${before} ` : ""}what i have`).replace(NOT_BROTH, " , ").replace(/\bwhy not\b/g, "how about");
    // (Two foods with a comma typed between them stay two: "corn, tortillas" isn't corn tortillas)
    const parted = new Set([...text.matchAll(/([\p{L}\p{N}%]+) ?[,.;/+](?= ?([\p{L}\p{N}%]+))/gu)].map(([, one, next]) => `${single(one)} ${single(next)}`));
    const take = (pattern, use) => { text = text.replace(pattern, (...found) => { use(...found); return " , "; }); };
    let after = ""; const adds = ADDS.test(text) && !NOT_ADDS.test(text), request = { adds, count: null, page: 1, many: 1, tags: [], not: [], meals: [], minutes: null, gear: [], notGear: [], appliances: [], foods: [], without: [], groups: [], free: [], names: [], any: false, diets: [], most: null, got: [], but: [], outs: [], each: null, other: [], ownOnly: /\b(from|with|only|just|using|use) (only |just )?(my|our)( own)? recipes?\b(?! (and|or|plus|with) )|\b(my|our) own recipes?\b(?! (and|or|plus|with) )/.test(text),
      haveOnly: /\bwithout (having to |needing to )?(buy|shop|go(ing)? to the store|(a |another )?trip to the store|spend)|\b(no|nothing to|dont (want|need) to|not) (shop(ping)?|buy(ing)?)\b|\b(only|just) (with |using |use |from )?(what|whats|the (food|foods|stuff|things)|things|stuff|food|foods|my pantry|the pantry|our pantry)\b|\bwhat (i|we) already have\b/.test(text) };
    // (Tuna fish is tuna, not any fish. "That one" and "the second one" aren't how many)
    text = peppers(text).replace(/\bdutch ovens?\b/g, "pot").replace(/\btuna fish\b/g, "tuna").replace(/\b(that|this|the|first|second|third|fourth|last|next|other|another) ones?\b/g, "$1");
    // (The dishes left out come first: "besides spicy chicken tacos" isn't asking for something spicy. A name with more after it
    // is something else: "no pancake mix")
    const but = (words, said) => { if (words.length && !request.but.some(one => one.said === said)) request.but.push({ said, words }); };
    // ("We had tacos last night" asks for something else)
    text = text.replace(/\b(?:i|we|ive|weve) (?:just |already )?(?:had|ate|eaten|made|cooked) ((?:(?!\b(?:left|leftovers?|thaw\w*|bought|planned|some|i|we)\b)[^,.;?!])+?) (?:for \w+ )?(?=(?:yesterday|last (?:night|week|weekend)|the other (?:day|night)|all week|this week)\b)/g, "besides $1 , ");
    text = text.replace(NOT_DISH, (all, opener, dishes, at) => {
      const next = /^ ?([,.;?!]|$|\w+)/.exec(text.slice(at + all.length))?.[1] || "", more = /^ (and|or|nor) (?=(\w+))/.exec(text.slice(at + all.length));
      if (/\w/.test(next) && !FILLER.has(next)) return all;
      for (const [one] of dishes.matchAll(ONE_NAMED)) but(wordsOf(one).map(single).filter(word => !FILLER.has(word)), one);
      return more && !FILLER.has(more[2]) ? opener.trimEnd() : " , ";
    });
    // ("Make out of eggs", or "make for 4 people out of eggs", is with them, but "make when im out of eggs" isn't, and "i
    // have 3 eggs" isn't asking for 3 recipes)
    text = text.replace(/\b(make|made|making|cook(?:ed|ing)?|something|anything|din+ers?|lunch(?:es)?|breakfasts?|meals?|snacks?|desserts?) ((?:(?!(?:i|we|im|were|am|are|is|was|be|being|its|ran|runs?|running|got|get|all|fresh|clean|totally|completely|almost|nearly|when|while|if|since|because|and|but|though|with|without|no|not)\b)\w+ ){0,5})out of\b/g, "$1 $2with");
    text = text.replace(new RegExp(`(\\b(?:have|got|bought|theres|there are|only|just|and)|,) (?:${NUMBER}) (?=([a-z]+(?: [a-z]+){0,5}))`, "g"), (all, before, after) => {
      // (Whatever it says of them first: "2 ripe bananas", "2 extra lean ground beef")
      const words = after.split(" "), sizeOf = (some) => [4, 3, 2, 1].find(many => many <= some.length && byName.has(plain(some.slice(0, many).join(" ")))), told = words.findIndex(word => !HOW_IT_IS.includes(word)), start = words.findIndex((word, at) => at <= told && sizeOf(words.slice(at))), size = start < 0 ? 0 : sizeOf(words.slice(start)), next = size ? words[start + size] || "" : null;
      return next === null || /^(recipes?|ideas?|dish(es)?|meals?|options?|things?|dinners?|lunch(es)?|breakfasts?|snacks?|desserts?|sides?|suppers?)$/.test(next) ? all : `${before} `;
    });
    const onHand = GOT.test(marked(text.replace(/[,.;?!+]+/g, " stop ")).replace(NOT_GOT, " , "));
    take(/,?\s*\bpage (\d{1,2})\b/, (all, page) => { request.page = Math.max(1, Number(page)); });
    take(new RegExp(`\\b(?:${DIETS})\\b(?: friendly)?`, "g"), (words) => { const diet = words.replace(/ friendly$/, ""); request.diets.push(/^(american|southern|cajun|french|spanish|german|irish|british|caribbean|cuban|hawaiian)$/.test(diet) ? diet[0].toUpperCase() + diet.slice(1) : diet); });
    // (A veggie or a salad to go with a food is a side, not something made of the food: "what goes with steak")
    take(/\b(?:(?:whats?|something|anything|good|sides?|side dish(?:es)?|recipes?|ideas?) (?:\w+ ){0,3}?)?(?:goes|go|to go|to serve|serve|pairs?|to eat|to have) (?:\w+ )?(?:with|alongside) (?!(?:the |my )?(?:kids|family|friends|guests|wife|husband|what|whats|only|just)\b)(?:(?! for )[^,.;?!])+/g, () => { request.meals.push("side"); });
    take(/\b(?:sides?|side dish(?:es)?) for (?:a |my |the |some )?((?:(?! for )[^,.;?!])+)/g, (all, food) => { request.meals.push("side"); if (!foodsIn(plain(food)).ids.length) after = MEALED.reduce((words, [, pattern]) => words.replace(pattern, " "), food); });
    if (after) text += `for ${after} `;
    take(new RegExp(`\\b(?:${APPLIANCES})\\b`, "g"), (words) => { const one = ITS_NAME[Object.keys(ITS_NAME).find(name => words.startsWith(name))]; if (!request.appliances.includes(one)) request.appliances.push(one); });
    // ("No oven", "in the microwave", "for my air fryer")
    text = text.replace(new RegExp(`\\b(no|without|dont have) ((?:an? |any |the |my )?(?:${Object.values(GEAR_WORDS).join("|")})) (?:or|and) (?=(?:an? |any |the |my )?(?:${Object.values(GEAR_WORDS).join("|")})\\b)`, "g"), "$1 $2 , $1 ");
    for (const [gear, pattern] of GEARED) {
      take(new RegExp(`\\b(?:no|not|without|dont have|dont use|(?:doesnt|dont|does not|do not|wont) (?:need|use|require|want to use)|broken?|instead of) (?:using |use |a |an |the |my )*(?:${GEAR_WORDS[gear]})\\b|\\b(?:${GEAR_WORDS[gear]}) (?:is |isnt |broke|died|free)(?:broken|working|out)?\\b`, "g"), () => { request.notGear.push(gear); });
      take(pattern, () => { if (!request.gear.includes(gear)) request.gear.push(gear); });
    }
    // ("5 ingredient dinners", "with only a few ingredients")
    take(new RegExp(`\\b(?:under |less than |at most |only |just )*(${NUMBER})(?: or (?:less|fewer))? ingredients?(?: or (?:less|fewer))?\\b`, "g"), (all, number) => { request.most = Math.max(1, /few/.test(number) ? 5 : numberOf(number) || 5); });
    // (A tag that says "no" or "without" comes before what's left out)
    for (const [tag, pattern] of NOT_TAGGED) take(pattern, () => { if (!request.not.includes(tag)) request.not.push(tag); });
    for (const [tag, pattern] of TAGGED) take(pattern, () => { if (!request.tags.includes(tag)) request.tags.push(tag); });
    const frees = (words) => Object.entries(FREE_WORDS).filter(([, names]) => new RegExp(`\\b(?:${names})\\b`).test(words)).map(([id]) => id);
    take(new RegExp(`\\b(${Object.values(FREE_WORDS).join("|")}) free\\b`, "g"), (all, words) => { request.free.push(...frees(words)); });
    take(/\bceliacs?\b/g, () => { request.free.push("wheat"); });
    take(new RegExp(`\\b(${Object.values(FREE_WORDS).join("|")}) (?:allerg(?:y|ies|ic)|intoleran(?:t|ce))\\b`, "g"), (all, words) => { request.free.push(...frees(words)); });
    // ("Cheese free": any food can be, not only an allergen)
    text = text.replace(/\b(\w+) free\b/g, (all, word) => (foodsIn(plain(word)).ids.length || GROUPED.some(([, swap]) => holds(word, swap)) ? `no ${word} ; ` : all));
    text = text.replace(OUT, (all, allergic, list) => {
      list = list.replace(/\bred meats?\b/g, "beef or pork"); request.outs.push(wordsOf(list).map(single));
      // (Words that end in what kind of dish it is are a dish: "no soup", "besides tomato soup". "No bean chili" is chili)
      let wanted = "";
      if (!allergic) list = list.split(/,| and | or | nor /).filter(part => {
        const words = wordsOf(part).map(single).filter(word => !FILLER.has(word)); if (!words.length || !kindWord(words.at(-1))) return true;
        if (words.length > 1 && /^no /.test(all)) { wanted += `${words.at(-1)} `; return true; }
        but(words, wordsOf(part).filter(word => !FILLER.has(word)).join(" ")); return false;
      }).join(" or ");
      const { ids } = foodsIn(plain(list));
      // (An allergy is about everything with it in it, and so are words for a whole kind, like dairy)
      request.free.push(...(allergic ? frees(list) : frees(list.replace(/\b(milk|eggs?|cheese and milk|shrimp|crab)\b/g, " "))));
      const kinds = GROUPED.filter(([, swap]) => holds(list, swap)).map(([group]) => group);
      // (No meat is vegetarian, which leaves out its broth too)
      if (kinds.includes("meat") && !request.tags.includes("vegetarian")) request.tags.push("vegetarian");
      request.without.push(...ids, ...kinds.filter(group => group !== "meat").flatMap(group => Object.keys(FOODS).filter(id => kindOf[group](FOODS[id]))));
      return ` , ${wanted}`;
    });
    take(/\b(?:in |under |within |less than |at most |max |or )*(\d{1,3}|half an|an|one|two) ?(?:a |an )?(minutes?|mins?|hours?|hrs?)(?: or less| or under| max| tops)?\b/g, (all, number, unit) => { request.minutes = Math.round((number === "half an" ? 0.5 : /^an?$/.test(number) ? 1 : numberOf(number)) * (unit.startsWith("h") ? 60 : 1)); });
    take(new RegExp(`\\b(?:for|feeds?|serves?|serving)\\s+(?:my |our |the |a )?(?:family of |party of |group of )?(${NUMBER})(?: of us| people| persons?| adults| kids| guests| servings?| portions)?\\b(?! (?:days|nights|weeks|dinners|lunches|breakfasts|meals|recipes|minutes|hours))`), (all, number) => { request.many = Math.min(CROWD, Math.max(1, numberOf(number) || 1)); });
    take(/\b(double|twice|triple)\b(?! (?:chocolate|cream|fudge|baked|decker|stack))/, (all, word) => { request.many = word === "triple" ? 3 : 2; });
    take(new RegExp(`\\b(${NUMBER}) (?:people|servings?|portions)\\b`), (all, number) => { request.many = Math.min(CROWD, Math.max(1, numberOf(number) || 1)); });
    for (const [meal, pattern] of MEALED) { if (text.match(pattern) && !request.meals.includes(meal)) request.meals.push(meal); }
    // ("3 dinners and 2 lunches")
    const each = Object.fromEntries(Object.entries(MEAL_WORDS).map(([meal, words]) => [meal, numberOf(new RegExp(`\\b(${NUMBER}) +(?:(?!(?:${NUMBER})\\b)[\\w,]+ +){0,4}?(?:${words})\\b`).exec(text)?.[1] || "")]).filter(([, many]) => many)); if (Object.keys(each).length > 1) request.each = each;
    take(new RegExp(`\\b(${NUMBER})(?= (?:[^\\d.?!]*\\b)?(?:recipes?|ideas?|dish(?:es)?|meals?|options?|things?|dinners?|lunch(?:es)?|breakfasts?|snacks?|desserts?|sides?|suppers?|suggestions?|of (?:them|those))\\b)`), (all, number) => { request.count = numberOf(number); });
    for (const [, pattern] of MEALED) text = text.replace(pattern, " , ");
    // ("Beef or chicken" is either one: what's right beside an "or" is a food, or a word for many)
    request.any = /\| or (\w+ ){0,2}\|/.test(marked(text));
    for (const [group, swap] of GROUPED) text = swap(text, () => { if (!request.groups.includes(group)) request.groups.push(group); return " , "; });
    // The foods in what's left, then the words it knows from recipes' names, then what it doesn't know, in phrases
    const { ids, rest, others } = foodsIn(text.split(/[^\p{L}\p{N}%]+/u).map(word => single(word)).map((word, at, all) => (parted.has(`${all[at - 1]} ${word}`) ? `, ${word}` : word)).join(" "));
    request.foods = ids;
    // ("Some cheese" there is the food that goes by that name, and "some fish" any fish. "Some meat" could be any at all)
    if (onHand) request.got = [...new Set([...ids, ...request.groups.flatMap(group => (/^(beef|turkey|fish|shellfish)$/.test(group) ? Object.keys(FOODS).filter(id => kindOf[group](FOODS[id]) && !(group === "fish" && FOODS[id].meat === "ready")) : [byName.get(single(group))].filter(Boolean)))])];
    for (const { phrase, food } of leftWords(text, rest, others)) {
      const words = phrase.split(" "), knows = (word) => inNames.has(single(word)), strange = words.some(word => !knows(word));
      // ("Ice cream" is a food he has no recipe with, and part of a dish's name. "Cream" is only the food)
      if (food ? words.length < 2 || !together(words.map(single)) : !words.some(knows)) { request.other.push(phrase); continue; }
      const dish = words.filter(word => knows(word) && !(strange && LOOSE.has(single(word)))), unknown = words.filter(word => !dish.includes(word));
      request.names.push(...dish.map(single)); if (unknown.length) request.other.push(unknown.join(" "));
    }
    request.without.push(...Object.keys(FOODS).filter(id => request.without.includes(FOODS[id].from)));
    for (const key of ["without", "free", "names", "diets", "other"]) request[key] = [...new Set(request[key])];
    // (Kosher and halal leave out pork whatever else they ask, and kosher shellfish too)
    if (request.diets.some(diet => /halal|kosher/.test(diet))) request.without.push(...Object.keys(FOODS).filter(id => !request.without.includes(id) && (FOODS[id].kind === "pork" || (request.diets.includes("kosher") && kindOf.shellfish(FOODS[id])))));
    if (request.each) request.count = Object.values(request.each).reduce((total, one) => total + one, 0);
    if (request.count !== null) request.count = Math.max(1, request.count);
    return request;
  }
  // The words that aren't foods, tags, or filler, those side by side as one: [{ phrase, food (it's one of OTHERS, a food it
  // knows of but has no recipe for: "sweet potato") }]
  function leftWords(text, rest, others) {
    const found = []; let phrase = [], isFood = false;
    const done = () => { if (phrase.length && phrase.length < 5) found.push({ phrase: phrase.join(" "), food: isFood }); phrase = []; isFood = false; };
    for (const piece of text.split(/[^\p{L}\p{N}% ]+/u)) {
      for (const word of piece.split(/\s+/).filter(Boolean)) {
        const other = others.some(name => name.split(" ").includes(single(word)) && ` ${plain(piece)} `.includes(` ${name} `));
        if (phrase.length && other !== isFood) done();
        isFood = other;
        if (!other && (FILLER.has(word) || FILLER.has(single(word)) || /^\d/.test(word) || !rest.includes(` ${single(word)} `))) done(); else phrase.push(word);
      }
      done();
    }
    return found;
  }

  // The recipe a question names: every word of its name is there, in any order, with nothing between them that says something
  // else ("grilled chicken with cheese" isn't Grilled Cheese), and not only part of a food ("pancake syrup"). One with more
  // names, "Shakshouka (Eggs In Tomato Sauce)", goes by any of them, and the longest name wins when there's more than one. A food
  // right before it makes it another dish ("turkey burger"), and so does leaving out what it has ("gluten free pancakes")
  function dish(said) {
    const words = wordsOf(String(said).slice(0, LONGEST)).map(spelled), ones = words.map(single), filler = words.map((word, at) => FILLER.has(word) || FILLER.has(ones[at]));
    const line = ` ${ones.join(" ")} `, KIND = /^(meat|fish|seafood|shellfish|veggy|vegetable|bean|beef|cheese|pasta|noodle|pork|turkey)$/, foods = names.filter(([name]) => line.includes(` ${name} `)).map(([name]) => { const from = line.slice(0, line.indexOf(` ${name} `) + 1).split(" ").length - 2; return [from, from + name.split(" ").length - 1]; });
    const named = (part) => ones.some((word, from) => {
      if (!part.includes(word)) return false;
      const left = new Set(part); let at = from;
      for (; at < ones.length && left.size; at++) { if (part.includes(ones[at])) left.delete(ones[at]); else if (!filler[at]) return false; }
      return !left.size && !foods.some(([first, last]) => (last > first && first <= from && at - 1 <= last) || last === from - 1) && !KIND.test(ones[from - 1] || "");
    }), request = asked(said);
    // ("Tacos with beef or chicken" is a few dishes)
    if (request.any) return null;
    return RECIPES.filter(recipe => fits(recipe, request)).map(recipe => [recipe, Math.max(0, ...nameWords.get(recipe.id).filter(named).map(part => part.length))]).filter(([, size]) => size > 0).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  }

  // ---- The Pantry ----

  // Words a Pantry's name can have around a food's own ("Organic Boneless Chicken Breasts")
  const DESCRIBES = new Set("fresh frozen organic raw large small medium big extra jumbo boneless skinless sliced diced chopped shredded grated minced lowfat reduced nonfat skim unsalted salted natural pure store brand great value bag box pack package of the a natural low fat free range grass fed gluten light lite dark real dry whole wheat can jar bottle fillet yukon".split(" "));
  // (The longest name that's all there, with nothing else but those: "Great Value Diced Tomatoes" are canned ones, and "Fresh
  // Tomatoes" aren't)
  const parts = [...byName].map(([name, id]) => [name.split(" "), id]).sort((a, b) => b[0].length - a[0].length), idsOf = new Map();
  const idOf = (name) => {
    const whole = plain(name); if (idsOf.has(whole)) return idsOf.get(whole);
    const words = whole.split(" "), id = byName.get(whole) || parts.find(([part]) => part.every(word => words.includes(word)) && words.every(word => part.includes(word) || DESCRIBES.has(word)))?.[1] || "";
    idsOf.set(whole, id); return id;
  };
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
      const amount = each * many, item = { id, name: FOODS[id].name, amount, unit, words: amountOf(amount, unit), extra, state: "", from: "", said: false, date: null, past: false };
      if (!pantry?.foods.length && !pantry?.said) return item;
      // (Another food that does the same job counts, after the food itself: olive oil for cooking oil)
      const ways = [id, ...(FOODS[id].or || [])].flatMap(one => (stockOf(pantry).get(one) || []).map(food => ({ food, state: pantry.covers(food.name, amount, unit) }))).filter(one => one.state !== "missing").sort((a, b) => RANK.indexOf(a.state) - RANK.indexOf(b.state));
      // (One the Pantry doesn't have, and the person says they do, is there: nobody said how much)
      if (!ways.length) return [id, ...(FOODS[id].or || [])].some(one => pantry.said?.includes(one)) ? { ...item, state: "have", said: true } : { ...item, state: "missing" };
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

  // How much of a request a recipe fits: [what fits, all that was asked, how many foods another one stands for, what fits of the
  // foods alone, and how many of them do]. A dish or a
  // food counts more than a meal, and a meal more than a tag ("easy soup" is a soup first). A food that does the same job
  // counts nearly as much: strawberries in a recipe with berries. What's left out is never bent
  const COUNTS = { tag: 100, meal: 1000, food: 10000, stands: 9990 };
  function fits(recipe, request) {
    const { tags, gear, allergens, extras } = known.get(recipe.id), ids = recipe.foods.map(([id]) => id), all = nameWords.get(recipe.id).flat();
    if (request.but.some(({ words }) => nameWords.get(recipe.id).some(part => words.every(word => part.includes(word))))) return null;
    if (request.free.some(one => allergens.includes(one) || extras.includes(one)) || request.without.some(id => ids.includes(id))) return null;
    if (request.not.some(tag => tags.includes(tag)) || request.notGear.some(one => gear.includes(one))) return null;
    if ((request.tags.includes("vegetarian") || request.tags.includes("vegan")) && !tags.includes(request.tags.includes("vegan") ? "vegan" : "vegetarian")) return null;
    const food = (id) => (ids.includes(id) || recipe.extras.some(([extra]) => extra === id) ? COUNTS.food : ids.some(one => FOODS[one].or?.includes(id)) ? COUNTS.stands : 0), kinds = (group) => (ids.some(id => kindOf[group](FOODS[id])) ? COUNTS.food : 0);
    const wants = [...request.foods.map(food), ...request.groups.map(kinds)], fed = request.any ? [Math.max(0, ...wants)] : wants;
    const every = [
      ...request.tags.map(tag => [COUNTS.tag, tags.includes(tag)]), ...request.gear.map(one => [COUNTS.tag, gear.includes(one)]),
      ...(request.meals.length ? [[COUNTS.meal, request.meals.some(meal => recipe.meals.includes(meal))]] : []),
      ...(request.most ? [[COUNTS.tag, recipe.foods.length <= request.most]] : []),
      ...(request.minutes ? [[COUNTS.tag, recipe.minutes + (recipe.wait || 0) <= request.minutes]] : []),
      ...request.names.map(word => [COUNTS.food, all.includes(word)])
    ], sum = (some) => some.reduce((total, [counts]) => total + counts, 0);
    return [sum(every.filter(([, yes]) => yes)) + fed.reduce((total, one) => total + one, 0), sum(every) + fed.length * COUNTS.food, fed.filter(one => one === COUNTS.stands).length, fed.reduce((total, one) => total + one, 0), fed.filter(Boolean).length];
  }
  // (What it fits, with a food that stands for another counted as the food itself)
  const fitOf = ([sum, , stands]) => sum + stands * (COUNTS.food - COUNTS.stands);
  function find(request, pantry) {
    // (Of foods that are there to cook with, a recipe needn't have every one: any is enough, and the more of them the better)
    const got = request.got.length > 0, fitting = ([sum, , , foods, many]) => (got ? sum - foods + (many ? 1 : 0) : sum), used = ({ fit }) => (got ? fit[4] : 0);
    const some = RECIPES.map((recipe, at) => ({ recipe, at, fit: fits(recipe, request) })).filter(one => one.fit), most = Math.max(0, ...some.map(one => fitting(one.fit))), asks = some.length ? some[0].fit[1] - (got ? (request.any ? 1 : request.foods.length + request.groups.length) * COUNTS.food - 1 : 0) : 0;
    if (asks && !most) return { list: [], close: false };
    const list = some.filter(one => fitting(one.fit) === most).map(one => {
      const items = against(one.recipe, pantry, request.many), foods = items.filter(item => !item.extra);
      const missing = foods.filter(item => item.state === "missing" || item.state === "short"), uses = foods.filter(item => item.date && item.date <= pantry.soon);
      return { ...one, items, missing, check: foods.filter(item => item.state === "check"), uses, extras: items.filter(item => item.extra && item.state === "missing") };
    });
    const day = (one) => (one.uses.length ? Math.min(...one.uses.map(item => +item.date)) : Infinity);
    // (The fewest foods missing, then what uses up the food that expires soonest, then what's surest to be enough, then time)
    list.sort((a, b) => a.missing.length - used(a) - b.missing.length + used(b) || a.missing.length - b.missing.length || (day(a) === day(b) ? 0 : day(a) - day(b)) || a.check.length - b.check.length || a.recipe.minutes + (a.recipe.wait || 0) - b.recipe.minutes - (b.recipe.wait || 0) || a.at - b.at);
    return { list, close: asks > 0 && !list.some(({ fit }) => (got ? fitting(fit) : fitOf(fit)) === asks) };
  }

  // ---- A plan ----

  // The meals a title is for. Their own recipes and the calendar's meals don't say, so it's by their words, the first that
  // fits: anything else is a lunch or a dinner
  const TITLE_WORDS = [
    [["breakfast"], /\b(breakfast|brunch|pancakes?|waffles?|oatmeal|oats|porridge|cereal|granola|french toast|omelet(te)?s?|scrambled eggs|smoothies?|bagels?|muffins?|parfaits?)\b/],
    [["lunch"], /\blunch(es)?\b/], [["dinner"], /\b(dinner|supper)s?\b/],
    [["dessert"], /\b(desserts?|cookies?|brownies?|(?!crab|fish|rice|potato)\w+ cakes?|cakes?$|cheesecake|cupcakes?|ice cream|pudding|fudge|cobbler|candy|(apple|pumpkin|pecan|cherry|cream|lime|lemon|berry|blueberry|peach|chocolate) pie)\b/],
    [["snack"], /\b(snacks?|popcorn|trail mix|(protein )?shakes?|coffee|juice)\b|\bdip$/],
    [["side"], /\b(sides?|coleslaw|dressing|sauce|gravy|frosting|seasoning|marinade|dough|syrup|jam|rolls|biscuits)$/]
  ];
  const kinds = (title) => TITLE_WORDS.find(([, words]) => words.test(wordsOf(title).join(" ")))?.[0] || ["lunch", "dinner"];
  // What a dish is mostly: its meat, or its first food, so two chicken dinners don't land side by side
  const mainOf = (ids) => ids.find(id => FOODS[id]?.meat && FOODS[id].meat !== "ready") || ids[0] || "";

  // spots: [{ day, meal, want (what this one is asked for, when it's not the plan's request), mine (one of theirs, by its ref), dish (or one of the
  // book's, by its id) }]
  function plan(request, pantry, { spots, mine = [], had = [] }) {
    const { many } = request, title = (text) => plain(text), own = new Set(mine.map(one => title(one.name)));
    // The recipes that could be in it, for the plan's request or for one day's own. (Theirs first. One of theirs doesn't say its
    // tags, its time, or what's in its foods, so it's only here when none of those is asked for. One with the name of one of
    // the book's is theirs)
    function from(asks) {
      const { tags, not, minutes, gear, notGear, free, foods, without, groups, names, any, most } = asks;
      const theirs = tags.length || not.length || minutes || gear.length || notGear.length || free.length ? [] : mine.filter(one => one.rows.length).map(one => {
        const ids = one.rows.map(([name]) => idOf(name)), words = new Set(wordsOf(one.name).map(single));
        const fed = [...foods.map(id => ids.includes(id)), ...groups.map(group => ids.some(id => id && kindOf[group](FOODS[id])))];
        const every = [...(any ? [fed.some(Boolean)] : fed), ...names.map(word => words.has(word))];
        return without.some(id => ids.includes(id)) || leaves(asks, one.name) ? null : { own: one, ids, meals: kinds(one.name), fit: every.filter(Boolean).length * COUNTS.food + (most && ids.length <= most ? COUNTS.tag : 0), asks: every.length * COUNTS.food + (most ? COUNTS.tag : 0), minutes: 30 };
      }).filter(Boolean);
      const book = request.ownOnly ? [] : RECIPES.filter(recipe => !own.has(title(recipe.name))).map(recipe => ({ recipe, ids: recipe.foods.map(([id]) => id), meals: recipe.meals, fit: fits(recipe, { ...asks, meals: [] }), minutes: recipe.minutes + (recipe.wait || 0) })).filter(one => one.fit).map(one => ({ ...one, fit: fitOf(one.fit), asks: one.fit[1] }));
      return [...theirs, ...book].map((one, at) => ({ ...one, at, name: title((one.own || one.recipe).name), main: mainOf(one.ids) }));
    }
    const wanted = from(request).filter(one => spots.some(spot => one.meals.includes(spot.meal))), used = new Map(), times = ({ one }) => used.get(one.name) || 0, share = ({ one }) => one.fit / (one.asks || 1);
    // (A day's own is kept for it: "tacos on tuesday" leaves tacos out of the days around it, unless there's nothing else)
    const wishes = new Map(spots.filter(spot => spot.want).map(spot => {
      const { mine: ref, dish, want: { free, without, not } } = spot, named = ref || dish ? from({ ...asked(""), ...(dish ? { free, without, not } : {}) }).filter(one => (ref ? one.own?.ref === ref : one.recipe?.id === dish)).map(one => ({ ...one, fit: 1, asks: 1 })) : [];
      return [spot, named.length ? named : from(spot.want).filter(one => one.meals.includes(spot.meal))];
    }));
    const kept = new Set([...wishes.values()].flatMap(list => { const all = list.filter(one => one.asks && one.fit === one.asks); return all.length < 5 ? all.map(one => one.name) : []; })), saved = ({ one }) => times({ one }) + (kept.has(one.name) ? 1 : 0);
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
    for (const spot of spots) {
      const { day, meal } = spot, wish = wishes.get(spot);
      const some = (wish || wanted.filter(one => one.meals.includes(meal))).map(one => ({ one, ...stands(one, day) })).filter(({ missing }) => !request.haveOnly || !missing.length), soonest = ({ uses }) => (uses.length ? Math.min(...uses.map(item => +item.date)) : Infinity);
      // (The ones not used yet, then what fits the most of what's asked, or the other way around for a day's own, then the fewest foods missing, one more for the same
      // main food as the day before or for one they had lately, then what uses up the food that expires soonest)
      const costs = ({ one, missing }) => missing.length + (one.main && before.get(meal) === one.main ? 1 : 0) + (lately.has(one.name) ? 1 : 0);
      some.sort((a, b) => (wish ? share(b) - share(a) || times(a) - times(b) : saved(a) - saved(b) || share(b) - share(a)) || costs(a) - costs(b) || (soonest(a) === soonest(b) ? 0 : soonest(a) - soonest(b)) || a.check.length - b.check.length || a.one.minutes - b.one.minutes || a.one.at - b.one.at);
      if (!some.length) continue;
      const [{ one, ...how }] = some, picked = choice(one);
      used.set(one.name, times({ one }) + 1); before.set(meal, one.main);
      meals.push({ day, meal, ...picked, ...how, close: !!wish && one.fit < one.asks, time: one.recipe ? time(one.recipe) : "" });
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
    const named2 = (one) => `${one === "oven" ? "an" : "a"} ${one}`;
    const { tags, not, meals, minutes, foods, groups, without, free, names, many } = request, but = request.but.map(({ said }) => said.replace(/\b[a-z]/g, letter => letter.toUpperCase())), called = (ids) => ids.map(id => FOODS[id].name), named = (group) => group[0].toUpperCase() + group.slice(1);
    // (Every food of a kind left out is said as the kind)
    const its = (group) => Object.keys(FOODS).filter(id => kindOf[group](FOODS[id])), whole = Object.keys(kindOf).filter(group => { const all = its(group); return all.length > 1 && all.every(id => without.includes(id)); });
    // (Not both seafood and the fish that's part of it)
    const kinds = whole.filter(group => !whole.some(other => its(other).length > its(group).length && its(group).every(id => its(other).includes(id)))), rest = without.filter(id => !kinds.some(group => kindOf[group](FOODS[id])) && !without.includes(FOODS[id].from));
    return [
      [...TAGS.filter(tag => tags.includes(tag)), ...not.map(tag => `not ${tag}`)].join(", "), join(MEALS.filter(meal => meals.includes(meal)), "or"), names.join(" "), "recipes",
      foods.length || groups.length ? `with ${join([...called(foods), ...groups.map(named)], request.any ? "or" : "and")}${rest.length || kinds.length || free.length || but.length ? "," : ""}` : "", rest.length || kinds.length || free.length || but.length ? `without ${join([...new Set([...called(rest), ...kinds.map(named), ...but, ...free.filter(one => ![...called(rest), ...kinds].some(other => single(other.toLowerCase()) === single(one)))])], "or")}` : "",
      request.gear.length ? `made with ${join(request.gear.map(named2))}` : "", request.notGear.length ? `made without ${join(request.notGear.map(named2), "or")}` : "", request.most ? `with ${request.most} foods or fewer` : "", minutes ? `in ${minutes} minutes or less` : "", many > 1 ? `for ${many} people` : ""
    ].filter(Boolean).join(" ");
  }

  // Whether a recipe's name is one of the dishes a request leaves out, for the person's own: they can name one he never heard of
  function leaves(request, name) {
    const words = wordsOf(name).map(single), own = words.filter(word => !/^(and|with|of|the|a|my)$/.test(word));
    return request.but.some(one => one.words.every(word => words.includes(word))) || (own.length > 0 && request.outs.some(out => own.every(word => out.includes(word))));
  }

  // Whether a food, by any name, is one of a kind: is("beef", "Lean Ground Beef")
  const is = (group, name) => !!FOODS[idOf(name)] && kindOf[group](FOODS[idOf(name)]);

  // When the meat in a request is done, in lines (Recipes.js's HEAT)
  const heat = ({ foods, groups }) => [...new Set([...foods, ...groups.flatMap(group => Object.keys(FOODS).filter(id => kindOf[group](FOODS[id])))].map(id => about({ foods: [[id, 1, ""]], extras: [], steps: [], tags: [], minutes: 0 }).heat).filter(Boolean))];

  // The book's food a name is, by its id, or ""
  return { asked, dish, leaves, is, food: idOf, heat, find, against, toKeep, plan, kinds, time, says, about: (recipe) => known.get(recipe.id), foods: FOODS, allergens: ALLERGENS, few: FEW, most: MOST };
}
