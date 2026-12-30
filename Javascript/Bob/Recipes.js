// Bob's recipe book: what he offers when someone asks what to make, besides their own recipes. Only plain data and what's
// worked out from it: nothing here reads a budget. It imports nothing, and loads only once a question needs it, so it can
// grow for good.
//   FOODS    each food once, by its id: { name (as a recipe shows it), also (other names people's Pantries call it), has (its
//            allergens, of ALLERGENS), meat ("poultry", "ground", "whole", or "fish": how hot it has to get, HEAT;
//            "ready" for one cooked already, or made from meat), animal (true for one that's no meat and has no allergen, but
//            isn't vegan: honey), veg (true for a vegetable), or (ids of foods that do the same job in a recipe) }
//   RECIPES  { id, name, meals (of MEALS), tags (of TAGS), minutes (all of them, start to finish), wait (minutes more it only
//            sits, like a night in the fridge), foods [[food's id, amount, unit]], extras (the same, for what's always
//            optional: seasonings and toppings), steps }
// To add one: put any food FOODS doesn't have there first, then the recipe at the end of RECIPES, every amount for one
// person's serving (Bob multiplies it for more). The steps are in our own words and name every food. "Quick", "easy",
// "vegetarian", "vegan", allergens, and meat's temperature are worked out from the rest (about), never typed. Then run site-tests/bob-recipes.mjs.

const freeze = (value) => { if (value && typeof value === "object" && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(freeze); } return value; };

export const MEALS = freeze(["breakfast", "lunch", "dinner", "side", "snack", "dessert"]);
// What somebody can ask for, as many at once as they like (the first four of these are worked out: about)
export const TAGS = freeze(["quick", "easy", "vegetarian", "vegan", "cheap", "fancy", "comforting", "light", "spicy", "no cook", "one pan"]);
export const ALLERGENS = freeze(["milk", "eggs", "fish", "shellfish", "tree nuts", "peanuts", "wheat", "soy", "sesame"]);
// How hot its middle has to get, by the kind of meat (the USDA's safe temperatures)
export const HEAT = freeze({
  poultry: "Chicken is done at 165°F in its thickest part.",
  ground: "Ground meat is done at 160°F in its middle.",
  whole: "Beef and pork are done at 145°F in the middle, then 3 minutes of rest.",
  fish: "Fish is done at 145°F, or once it flakes easily with a fork."
});
const QUICK_MINUTES = 20, EASY = { foods: 5, steps: 5, minutes: 30 };

export const FOODS = freeze({
  banana: { name: "Banana", also: ["bananas"] },
  beef: { name: "Beef", also: ["steak", "sirloin", "flank steak", "stew beef", "beef strips"], meat: "whole" },
  bread: { name: "Bread", also: ["sandwich bread", "white bread", "wheat bread", "sourdough", "loaf of bread"], has: ["wheat"] },
  broccoli: { name: "Broccoli", also: ["broccoli florets", "frozen broccoli"], veg: true },
  broth: { name: "Broth", also: ["stock", "chicken broth", "vegetable broth", "chicken stock", "vegetable stock", "bouillon"], meat: "ready" },
  butter: { name: "Butter", also: ["salted butter", "unsalted butter"], has: ["milk"] },
  carrot: { name: "Carrot", also: ["carrots", "baby carrots"], veg: true },
  cheese: { name: "Shredded Cheese", also: ["cheese", "cheddar", "cheddar cheese", "mozzarella", "monterey jack", "mexican cheese"], has: ["milk"] },
  chicken: { name: "Chicken Breast", also: ["chicken", "chicken breasts", "chicken thighs", "chicken tenders"], meat: "poultry" },
  chives: { name: "Chives", also: ["green onion", "green onions", "scallions"] },
  cinnamon: { name: "Cinnamon", also: ["ground cinnamon"] },
  cornstarch: { name: "Cornstarch", also: ["corn starch"] },
  cumin: { name: "Cumin", also: ["ground cumin"] },
  egg: { name: "Egg", also: ["eggs", "large eggs"], has: ["eggs"] },
  flour: { name: "Flour", also: ["all purpose flour", "all-purpose flour", "white flour"], has: ["wheat"] },
  garlic: { name: "Garlic", also: ["garlic cloves", "minced garlic"] },
  garlicpowder: { name: "Garlic Powder", also: ["granulated garlic"] },
  ginger: { name: "Ginger", also: ["fresh ginger", "ground ginger"] },
  lemon: { name: "Lemon", also: ["lemons", "lemon juice"] },
  maplesyrup: { name: "Maple Syrup", also: ["syrup", "pancake syrup"] },
  mayonnaise: { name: "Mayonnaise", also: ["mayo"], has: ["eggs"] },
  milk: { name: "Milk", also: ["whole milk", "2% milk", "skim milk"], has: ["milk"] },
  mushrooms: { name: "Mushrooms", also: ["button mushrooms", "cremini mushrooms", "baby bella mushrooms"], veg: true },
  nutmeg: { name: "Nutmeg", also: ["ground nutmeg"] },
  oats: { name: "Oats", also: ["rolled oats", "old fashioned oats", "oatmeal"] },
  oil: { name: "Cooking Oil", also: ["oil", "vegetable oil", "canola oil", "avocado oil"], or: ["oliveoil"] },
  oliveoil: { name: "Olive Oil", also: ["extra virgin olive oil", "evoo"], or: ["oil"] },
  onion: { name: "Onion", also: ["onions", "yellow onion", "white onion", "red onion", "shallot"] },
  paprika: { name: "Paprika", also: ["smoked paprika", "sweet paprika"] },
  parmesan: { name: "Parmesan", also: ["parmesan cheese", "grated parmesan", "pecorino"], has: ["milk"] },
  parsley: { name: "Parsley", also: ["fresh parsley", "dried parsley"] },
  peanutbutter: { name: "Peanut Butter", also: ["creamy peanut butter", "crunchy peanut butter"], has: ["peanuts"] },
  pepper: { name: "Black Pepper", also: ["pepper", "ground pepper"] },
  pepperflakes: { name: "Red Pepper Flakes", also: ["chili flakes", "crushed red pepper"] },
  potato: { name: "Potato", also: ["potatoes", "russet potatoes", "gold potatoes", "red potatoes"], veg: true },
  raisins: { name: "Raisins", also: ["golden raisins"] },
  relish: { name: "Pickle Relish", also: ["relish", "sweet relish", "sweet pickle relish"] },
  rice: { name: "White Rice", also: ["rice", "long grain rice", "jasmine rice", "basmati rice"] },
  risottorice: { name: "Risotto Rice", also: ["arborio", "arborio rice", "carnaroli rice"] },
  salmon: { name: "Salmon", also: ["salmon fillet", "salmon fillets", "salmon steaks"], has: ["fish"], meat: "fish" },
  salsa: { name: "Salsa", also: ["pico de gallo"] },
  salt: { name: "Salt", also: ["sea salt", "kosher salt", "table salt"] },
  sourcream: { name: "Sour Cream", also: [], has: ["milk"] },
  soysauce: { name: "Soy Sauce", also: ["low sodium soy sauce"], has: ["soy", "wheat"] },
  spaghetti: { name: "Spaghetti", also: ["pasta", "noodles", "linguine", "angel hair"], has: ["wheat"] },
  sugar: { name: "Sugar", also: ["white sugar", "granulated sugar"] },
  thyme: { name: "Thyme", also: ["dried thyme", "italian seasoning", "herbes de provence"] },
  tomato: { name: "Tomato", also: ["tomatoes", "roma tomatoes"], veg: true },
  tortilla: { name: "Flour Tortilla", also: ["tortilla", "tortillas", "flour tortillas", "burrito tortillas"], has: ["wheat"] },
  tuna: { name: "Canned Tuna", also: ["tuna", "tuna fish", "can of tuna", "albacore tuna"], has: ["fish"], meat: "ready" },
  whitewine: { name: "White Wine", also: ["cooking wine", "dry white wine"] },
  yogurt: { name: "Plain Yogurt", also: ["yogurt", "greek yogurt"], has: ["milk"] }
});

export const RECIPES = freeze([
  {
    id: "overnight-oats", name: "Overnight Oats", meals: ["breakfast"], tags: ["cheap", "no cook"], minutes: 5, wait: 480,
    foods: [["oats", 0.5, "cups"], ["milk", 0.5, "cups"], ["yogurt", 2, "tbsp"], ["peanutbutter", 1, "tbsp"], ["banana", 1, ""]],
    extras: [["cinnamon", 0.25, "tsp"]],
    steps: [
      "Mash half of the banana in a jar or a bowl.",
      "Stir in the oats, milk, yogurt, peanut butter, and cinnamon until nothing is clumped.",
      "Cover it and leave it in the fridge overnight, at least 8 hours.",
      "Stir it again, and slice the rest of the banana on top. It's eaten cold."
    ]
  },
  {
    id: "french-toast", name: "French Toast", meals: ["breakfast"], tags: ["cheap", "comforting", "one pan"], minutes: 15,
    foods: [["bread", 2, "slices"], ["egg", 1, ""], ["milk", 0.25, "cups"], ["butter", 1, "tbsp"]],
    extras: [["cinnamon", 0.25, "tsp"], ["maplesyrup", 2, "tbsp"]],
    steps: [
      "Beat the egg, milk, and cinnamon in a shallow bowl until it's one color.",
      "Melt half of the butter in a pan on medium-low heat.",
      "Soak a slice of bread for a few seconds on each side, let the extra drip off, and put it in the pan.",
      "Cook it 3 minutes on each side, until it's golden and the middle isn't wet. Do the other slice with the rest of the butter.",
      "Serve it hot, with maple syrup."
    ]
  },
  {
    id: "eggs-in-tomato-sauce", name: "Shakshouka (Eggs In Tomato Sauce)", meals: ["breakfast", "lunch", "dinner"], tags: ["cheap", "light", "one pan"], minutes: 25,
    foods: [["egg", 2, ""], ["tomato", 2, ""], ["onion", 0.5, ""], ["garlic", 1, "cloves"], ["oliveoil", 1, "tbsp"]],
    extras: [["cumin", 0.5, "tsp"], ["paprika", 0.5, "tsp"], ["salt", 0.25, "tsp"], ["chives", 1, "tbsp"]],
    steps: [
      "Chop the onion, garlic, and tomatoes.",
      "Cook the onion in the olive oil on medium heat until it's soft, about 5 minutes. Add the garlic for the last minute.",
      "Add the tomatoes, cumin, paprika, and salt. Let it bubble about 8 minutes, stirring now and then, until it's thick.",
      "Make two dips in the sauce and crack an egg into each. Cover the pan and cook 5 to 7 minutes, until the whites and the yolks are firm.",
      "Top it with chives. Bread is good for the sauce."
    ]
  },
  {
    id: "quesadilla", name: "Cheese Quesadilla", meals: ["lunch", "snack"], tags: ["cheap", "one pan"], minutes: 10,
    foods: [["tortilla", 1, ""], ["cheese", 0.5, "cups"], ["oil", 1, "tsp"]],
    extras: [["salsa", 2, "tbsp"]],
    steps: [
      "Warm the cooking oil in a pan on medium heat.",
      "Lay the tortilla in the pan and spread the shredded cheese over half of it. Cooked chicken, beans, or peppers can go in too.",
      "Fold the empty half over. Cook it 2 to 3 minutes on each side, until it's golden and the cheese is melted.",
      "Let it sit a minute, cut it in three, and dip it in the salsa."
    ]
  },
  {
    id: "tuna-sandwich", name: "Tuna Salad Sandwich", meals: ["lunch"], tags: ["cheap", "no cook"], minutes: 5,
    foods: [["tuna", 1, "cans"], ["mayonnaise", 2, "tbsp"], ["relish", 1, "tbsp"], ["bread", 2, "slices"]],
    extras: [["garlicpowder", 0.125, "tsp"], ["pepper", 0.125, "tsp"]],
    steps: [
      "Drain the tuna well.",
      "Mix it with the mayonnaise, relish, garlic powder, and black pepper.",
      "Spread it between the slices of bread. Toasting them first keeps it from getting soggy."
    ]
  },
  {
    id: "garlic-spaghetti", name: "Spaghetti With Garlic And Olive Oil", meals: ["dinner", "lunch"], tags: ["cheap"], minutes: 20,
    foods: [["spaghetti", 3, "oz"], ["oliveoil", 2, "tbsp"], ["garlic", 3, "cloves"]],
    extras: [["salt", 1, "tsp"], ["pepperflakes", 0.25, "tsp"], ["parsley", 1, "tbsp"], ["parmesan", 2, "tbsp"]],
    steps: [
      "Boil the spaghetti in water with the salt for as long as its box says. Keep half a cup of the water when you drain it.",
      "While it cooks, slice the garlic thin. Warm it in the olive oil on medium-low heat until it's just golden, about 3 minutes. It turns bitter if it browns.",
      "Take the pan off the heat and stir in the red pepper flakes.",
      "Add the spaghetti and a splash of the water you kept. Toss it on medium heat for a minute, until the sauce is glossy.",
      "Top it with parsley and parmesan."
    ]
  },
  {
    id: "beef-and-broccoli", name: "Beef And Broccoli", meals: ["dinner"], tags: ["comforting"], minutes: 30,
    foods: [["beef", 5, "oz"], ["broccoli", 1, "cups"], ["carrot", 1, ""], ["rice", 0.5, "cups"], ["soysauce", 1.5, "tbsp"], ["garlic", 1, "cloves"], ["cornstarch", 1, "tsp"], ["oil", 1, "tbsp"]],
    extras: [["ginger", 0.5, "tsp"], ["pepper", 0.125, "tsp"]],
    steps: [
      "Start the white rice with a cup of water. It takes about 20 minutes, covered, on low heat.",
      "Slice the beef thin, across its lines. Slice the carrot thin, and chop the garlic.",
      "Stir the soy sauce, cornstarch, ginger, black pepper, and 3 tablespoons of water together.",
      "Cook the beef in the cooking oil on high heat for about 3 minutes, until it's browned, and take it out.",
      "Add the broccoli, carrot, and a splash of water to the same pan. Cover it 3 minutes, until the broccoli is bright green. Add the garlic for the last 30 seconds.",
      "Put the beef back, pour in the sauce, and stir about a minute, until it's thick. Serve it over the rice."
    ]
  },
  {
    id: "pan-seared-chicken", name: "Pan-Seared Chicken", meals: ["dinner", "lunch"], tags: ["one pan"], minutes: 20,
    foods: [["chicken", 6, "oz"], ["flour", 2, "tbsp"], ["oil", 1, "tbsp"]],
    extras: [["paprika", 0.5, "tsp"], ["garlicpowder", 0.25, "tsp"], ["thyme", 0.25, "tsp"], ["salt", 0.25, "tsp"], ["pepper", 0.125, "tsp"]],
    steps: [
      "Pat the chicken dry with a paper towel. If it's thicker than an inch, cut it in half through the side.",
      "Mix the flour, paprika, garlic powder, thyme, salt, and black pepper on a plate, and press the chicken in it on both sides.",
      "Heat the cooking oil in a pan on medium-high heat.",
      "Cook the chicken 5 to 6 minutes on each side without moving it, until it's golden and cooked through.",
      "Let it rest 3 minutes before cutting it."
    ]
  },
  {
    id: "potato-soup", name: "Creamy Potato Soup", meals: ["dinner", "lunch"], tags: ["cheap", "comforting"], minutes: 35,
    foods: [["potato", 2, ""], ["milk", 1, "cups"], ["butter", 1, "tbsp"], ["onion", 0.25, ""], ["garlic", 1, "cloves"]],
    extras: [["salt", 0.5, "tsp"], ["pepper", 0.125, "tsp"], ["cheese", 0.25, "cups"], ["chives", 1, "tbsp"], ["sourcream", 1, "tbsp"]],
    steps: [
      "Peel the potatoes and cut them in small cubes. Chop the onion and garlic.",
      "Boil the potatoes about 12 minutes, until a fork goes in easily. Drain them.",
      "In the same pot, cook the onion in the butter on medium heat about 4 minutes. Add the garlic for the last minute.",
      "Put the potatoes back and mash them, as smooth or as chunky as you like.",
      "Stir in the milk, salt, and black pepper. Warm it about 5 minutes, stirring, without letting it boil hard.",
      "Top it with shredded cheese, chives, and sour cream."
    ]
  },
  {
    id: "mushroom-risotto", name: "Mushroom Risotto", meals: ["dinner"], tags: ["fancy", "comforting"], minutes: 45,
    foods: [["risottorice", 0.5, "cups"], ["mushrooms", 4, "oz"], ["broth", 2, "cups"], ["onion", 0.25, ""], ["garlic", 1, "cloves"], ["oliveoil", 1, "tbsp"], ["butter", 1, "tbsp"], ["parmesan", 0.25, "cups"]],
    extras: [["whitewine", 2, "tbsp"], ["salt", 0.25, "tsp"], ["pepper", 0.125, "tsp"]],
    steps: [
      "Keep the broth warm in a small pot on low heat. Chop the onion and garlic, and slice the mushrooms.",
      "Cook the mushrooms in the olive oil on medium-high heat about 8 minutes, until they're browned. Take half out for the top.",
      "Turn the heat down to medium, and cook the onion and garlic with the rest for 3 minutes.",
      "Stir in the risotto rice for a minute. Add the white wine and let it cook off.",
      "Add the broth a ladle at a time, stirring often, each once the last is soaked up. It takes about 20 minutes, until the rice is creamy with a little bite.",
      "Off the heat, stir in the butter, parmesan, salt, and black pepper. Put the rest of the mushrooms on top."
    ]
  },
  {
    id: "lemon-baked-salmon", name: "Lemon Butter Baked Salmon", meals: ["dinner"], tags: ["fancy", "light", "one pan"], minutes: 20,
    foods: [["salmon", 6, "oz"], ["butter", 1, "tbsp"], ["lemon", 0.5, ""], ["oil", 1, "tsp"]],
    extras: [["salt", 0.25, "tsp"], ["pepper", 0.125, "tsp"], ["pepperflakes", 0.125, "tsp"], ["parsley", 1, "tsp"]],
    steps: [
      "Heat the oven to 400°F. Rub the cooking oil on a sheet of foil on a baking pan.",
      "Put the salmon on it, skin down. Season it with the salt, black pepper, and red pepper flakes.",
      "Squeeze half of the lemon juice over it, and put the butter on top in small pieces.",
      "Bake it 12 to 15 minutes, until it flakes easily.",
      "Finish it with the rest of the lemon juice and the parsley."
    ]
  },
  {
    id: "rice-pudding", name: "Stovetop Rice Pudding", meals: ["dessert", "snack"], tags: ["cheap", "comforting"], minutes: 40,
    foods: [["rice", 0.25, "cups"], ["milk", 1.5, "cups"], ["sugar", 1.5, "tbsp"], ["butter", 1, "tsp"]],
    extras: [["cinnamon", 0.25, "tsp"], ["nutmeg", 0.125, "tsp"], ["raisins", 1, "tbsp"]],
    steps: [
      "Put the white rice, milk, and sugar in a small pot, and bring it just to a simmer on medium heat, stirring.",
      "Turn it down to low. Cook it about 30 minutes, stirring every few minutes so it doesn't stick, until it's thick and the rice is soft.",
      "Stir in the butter, cinnamon, nutmeg, and raisins.",
      "Let it sit 5 minutes. It gets thicker as it cools, and it's good warm or cold."
    ]
  }
]);

// What's worked out from a recipe: { tags (its own, with quick, easy, vegetarian, and vegan), allergens (of its foods; extras: of what's
// only in its extras), heat (what to say of its meat, or "") }
export function about(recipe) {
  const has = (list) => new Set(list.flatMap(([id]) => FOODS[id].has || []));
  const every = [...recipe.foods, ...recipe.extras].map(([id]) => FOODS[id]), inFoods = has(recipe.foods), inExtras = has(recipe.extras), meats = every.map(food => food.meat).filter(Boolean);
  // (Fish sauce and the like have no meat in them to cook, but they're fish)
  const vegetarian = meats.length === 0 && !every.some(food => (food.has || []).some(one => one === "fish" || one === "shellfish"));
  const worked = {
    quick: recipe.minutes <= QUICK_MINUTES && !recipe.wait, easy: recipe.foods.length <= EASY.foods && recipe.steps.length <= EASY.steps && recipe.minutes <= EASY.minutes,
    vegetarian, vegan: vegetarian && !every.some(food => food.animal || (food.has || []).some(one => one === "milk" || one === "eggs"))
  };
  return {
    tags: TAGS.filter(tag => worked[tag] ?? recipe.tags.includes(tag)),
    allergens: ALLERGENS.filter(one => inFoods.has(one)), extras: ALLERGENS.filter(one => inExtras.has(one) && !inFoods.has(one)),
    heat: [...new Set(meats)].map(meat => HEAT[meat]).filter(Boolean).join(" ")
  };
}
