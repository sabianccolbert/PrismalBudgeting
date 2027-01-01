// Bob's recipe book: what he offers when someone asks what to make, besides their own recipes. Only plain data and what's
// worked out from it: nothing here reads a budget. It imports nothing, and loads only once a question needs it, so it can
// grow for good.
//   FOODS    each food once, by its id: { name (as a recipe shows it), also (other names people's Pantries call it), has (its
//            allergens, of ALLERGENS), meat ("poultry", "turkey", "ground", "whole", "fish", or "shrimp": how hot it has to
//            get, HEAT; "ready" for one cooked already, or made from meat), kind (what it's one of, when people ask for all of
//            them by one word, of KINDS: "beans"), from (the id of the food it's made of: leaving that out leaves it out too,
//            like ketchup for tomatoes), animal (true for one that's no meat and has no allergen, but isn't vegan:
//            honey), veg (true for a vegetable), or (ids of foods that do the same job in a recipe) }
//   RECIPES  { id, name, also (other names the dish goes by; a name over 30 characters needs a shorter one, for its button), meals (of MEALS), tags (of TAGS), minutes (all of them, start to
//            finish), wait (minutes more it only sits, like a night in the fridge), foods [[food's id, amount, unit]], extras
//            (the same, for what's always optional: seasonings and toppings), steps }
// To add one: put any food FOODS doesn't have there first, then the recipe at the end of RECIPES, every amount for one
// person's serving (Bob multiplies it for more). The steps are in our own words and name every food. "Quick", "easy",
// "vegetarian", "vegan", allergens, and meat's temperature are worked out from the rest (about), never typed. Then run site-tests/bob-recipes.mjs.

const freeze = (value) => { if (value && typeof value === "object" && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(freeze); } return value; };

export const MEALS = freeze(["breakfast", "lunch", "dinner", "side", "snack", "dessert"]);
// What somebody can ask for, as many at once as they like (the first four of these are worked out: about)
export const TAGS = freeze(["quick", "easy", "vegetarian", "vegan", "cheap", "fancy", "comforting", "light", "spicy", "no cook", "one pan", "Italian", "Mexican", "Asian", "Indian", "Mediterranean"]);
export const ALLERGENS = freeze(["milk", "eggs", "fish", "shellfish", "tree nuts", "peanuts", "wheat", "soy", "sesame"]);
export const KINDS = freeze(["beans", "beef", "cheese", "pasta", "pork", "turkey"]);
// How hot its middle has to get, by the kind of meat (the USDA's safe temperatures)
export const HEAT = freeze({
  poultry: "Chicken is done at 165°F in its thickest part.",
  turkey: "Ground turkey is done at 165°F in its middle.",
  ground: "Ground meat and sausage are done at 160°F in the middle.",
  whole: "Beef and pork are done at 145°F in the middle, then 3 minutes of rest.",
  fish: "Fish is done at 145°F, or once it flakes easily with a fork.",
  shrimp: "Shrimp are done once they're pink, firm, and not see-through."
});
const QUICK_MINUTES = 20, EASY = { foods: 5, steps: 5, minutes: 30 };

export const FOODS = freeze({
  almonds: { name: "Almonds", also: ["sliced almonds", "slivered almonds"], has: ["tree nuts"] },
  apple: { name: "Apple", also: ["apples", "green apple", "red apple", "gala apple", "honeycrisp apple"] },
  asparagus: { name: "Asparagus", also: ["asparagus spears", "fresh asparagus"], veg: true },
  avocado: { name: "Avocado", also: ["avocados"] },
  bakingpowder: { name: "Baking Powder", also: [] },
  banana: { name: "Banana", also: ["bananas"] },
  basil: { name: "Basil", also: ["fresh basil", "dried basil", "basil leaves", "fresh basil leaves"] },
  bbqsauce: { name: "BBQ Sauce", also: ["barbecue sauce", "barbeque sauce"], from: "tomato" },
  beef: { name: "Beef", also: ["steak", "sirloin", "flank steak", "stew beef", "beef strips"], meat: "whole", kind: "beef" },
  bellpepper: { name: "Bell Pepper", also: ["bell peppers", "red bell pepper", "green bell pepper", "green pepper", "red pepper", "yellow pepper", "orange pepper", "sweet pepper"], veg: true },
  berries: { name: "Berries", also: ["blueberries", "raspberries", "blackberries", "mixed berries", "frozen berries"], or: ["strawberries"] },
  blackbeans: { name: "Black Beans", also: ["canned black beans", "beans", "canned beans"], kind: "beans", or: ["kidneybeans"] },
  bread: { name: "Bread", also: ["sandwich bread", "white bread", "wheat bread", "sourdough", "loaf of bread"], has: ["wheat"] },
  breadcrumbs: { name: "Breadcrumbs", also: ["bread crumbs", "panko", "panko breadcrumbs", "italian breadcrumbs"], has: ["wheat"] },
  broccoli: { name: "Broccoli", also: ["broccoli florets", "frozen broccoli"], veg: true },
  broth: { name: "Broth", also: ["stock", "chicken broth", "vegetable broth", "beef broth", "chicken stock", "vegetable stock", "beef stock", "bouillon"], meat: "ready" },
  brownsugar: { name: "Brown Sugar", also: ["dark brown sugar"], from: "sugar", or: ["sugar"] },
  bun: { name: "Hamburger Bun", also: ["hamburger buns", "burger bun", "burger buns", "buns"], has: ["wheat"] },
  butter: { name: "Butter", also: ["salted butter", "unsalted butter"], has: ["milk"] },
  cabbage: { name: "Cabbage", also: ["green cabbage", "shredded cabbage", "coleslaw mix"], veg: true },
  cannedtomatoes: { name: "Canned Tomatoes", also: ["diced tomatoes", "crushed tomatoes", "canned diced tomatoes", "can of tomatoes"], from: "tomato", veg: true },
  carrot: { name: "Carrot", also: ["carrots", "baby carrots"], veg: true },
  celery: { name: "Celery", also: ["celery stalks", "celery sticks"], veg: true },
  cheese: { name: "Shredded Cheese", also: ["cheese", "cheddar", "cheddar cheese", "mozzarella", "monterey jack", "mexican cheese"], has: ["milk"], kind: "cheese" },
  cheeseslices: { name: "Sliced Cheese", also: ["cheese slices", "american cheese", "swiss cheese", "provolone"], has: ["milk"], kind: "cheese", or: ["cheese"] },
  chicken: { name: "Chicken Breast", also: ["chicken", "chicken breasts", "chicken thighs", "chicken tenders"], meat: "poultry" },
  chickpeas: { name: "Chickpeas", also: ["garbanzo beans", "garbanzos", "canned chickpeas"], kind: "beans" },
  chilipowder: { name: "Chili Powder", also: [] },
  chives: { name: "Chives", also: ["green onion", "green onions", "scallions"] },
  chocolatechips: { name: "Chocolate Chips", also: ["semisweet chocolate chips", "dark chocolate chips", "chocolate"], has: ["milk", "soy"] },
  cilantro: { name: "Cilantro", also: ["fresh cilantro"] },
  cinnamon: { name: "Cinnamon", also: ["ground cinnamon"] },
  cocoa: { name: "Cocoa Powder", also: ["cocoa", "unsweetened cocoa"], from: "chocolatechips" },
  cod: { name: "Cod", also: ["cod fillets", "tilapia", "tilapia fillets", "haddock", "pollock"], has: ["fish"], meat: "fish" },
  corn: { name: "Corn", also: ["frozen corn", "canned corn", "sweet corn", "corn kernels", "corn on the cob"], veg: true },
  cornstarch: { name: "Cornstarch", also: ["corn starch"], from: "corn" },
  corntortilla: { name: "Corn Tortilla", also: ["corn tortillas", "taco shells"], from: "corn", or: ["tortilla"] },
  cucumber: { name: "Cucumber", also: ["cucumbers", "english cucumber"], veg: true },
  cumin: { name: "Cumin", also: ["ground cumin"] },
  currypowder: { name: "Curry Powder", also: ["yellow curry powder"] },
  egg: { name: "Egg", also: ["eggs", "large eggs"], has: ["eggs"] },
  eggnoodles: { name: "Egg Noodles", also: ["wide egg noodles"], has: ["eggs", "wheat"], kind: "pasta", or: ["spaghetti"] },
  feta: { name: "Feta", also: ["feta cheese", "crumbled feta"], has: ["milk"], kind: "cheese" },
  flour: { name: "Flour", also: ["all purpose flour", "all-purpose flour", "white flour"], has: ["wheat"] },
  freshmozzarella: { name: "Fresh Mozzarella", also: ["mozzarella ball", "mozzarella balls", "fresh mozzarella ball", "fresh mozzarella balls", "buffalo mozzarella"], has: ["milk"], kind: "cheese" },
  garlic: { name: "Garlic", also: ["garlic cloves", "minced garlic"] },
  garlicpowder: { name: "Garlic Powder", also: ["granulated garlic"], from: "garlic" },
  ginger: { name: "Ginger", also: ["fresh ginger", "ground ginger"] },
  greenbeans: { name: "Green Beans", also: ["string beans", "frozen green beans"], veg: true },
  groundbeef: { name: "Ground Beef", also: ["lean ground beef", "hamburger meat", "ground chuck", "minced beef"], meat: "ground", kind: "beef" },
  groundturkey: { name: "Ground Turkey", also: ["lean ground turkey", "minced turkey"], meat: "turkey", kind: "turkey" },
  ham: { name: "Ham", also: ["sliced ham", "deli ham", "ham slices"], meat: "ready", kind: "pork" },
  honey: { name: "Honey", also: ["raw honey"], animal: true },
  hotsauce: { name: "Hot Sauce", also: ["sriracha", "chili sauce"] },
  ketchup: { name: "Ketchup", also: ["catsup"], from: "tomato" },
  kidneybeans: { name: "Kidney Beans", also: ["red beans", "red kidney beans", "canned kidney beans", "pinto beans"], kind: "beans", or: ["blackbeans"] },
  lemon: { name: "Lemon", also: ["lemons", "lemon juice"] },
  lentils: { name: "Lentils", also: ["brown lentils", "green lentils", "dry lentils", "dried lentils"] },
  lettuce: { name: "Lettuce", also: ["romaine", "romaine lettuce", "iceberg lettuce", "salad mix", "salad greens"], veg: true },
  lime: { name: "Lime", also: ["limes", "lime juice"], or: ["lemon"] },
  macaroni: { name: "Macaroni", also: ["elbow macaroni", "macaroni noodles", "elbow noodles", "penne", "shells"], has: ["wheat"], kind: "pasta", or: ["spaghetti"] },
  maplesyrup: { name: "Maple Syrup", also: ["syrup", "pancake syrup"] },
  mayonnaise: { name: "Mayonnaise", also: ["mayo"], has: ["eggs"] },
  milk: { name: "Milk", also: ["whole milk", "2% milk", "skim milk"], has: ["milk"] },
  mushrooms: { name: "Mushrooms", also: ["button mushrooms", "cremini mushrooms", "baby bella mushrooms"], veg: true },
  mustard: { name: "Mustard", also: ["yellow mustard", "dijon mustard", "dijon"] },
  nutmeg: { name: "Nutmeg", also: ["ground nutmeg"] },
  oats: { name: "Oats", also: ["rolled oats", "old fashioned oats", "oatmeal"] },
  oil: { name: "Cooking Oil", also: ["oil", "vegetable oil", "canola oil", "avocado oil"], or: ["oliveoil"] },
  oliveoil: { name: "Olive Oil", also: ["extra virgin olive oil", "evoo"], or: ["oil"] },
  onion: { name: "Onion", also: ["onions", "yellow onion", "white onion", "red onion", "shallot"] },
  oregano: { name: "Oregano", also: ["dried oregano"] },
  paprika: { name: "Paprika", also: ["smoked paprika", "sweet paprika"] },
  parmesan: { name: "Parmesan", also: ["parmesan cheese", "grated parmesan", "pecorino"], has: ["milk"], kind: "cheese" },
  parsley: { name: "Parsley", also: ["fresh parsley", "dried parsley"] },
  peanutbutter: { name: "Peanut Butter", also: ["creamy peanut butter", "crunchy peanut butter"], has: ["peanuts"] },
  peas: { name: "Peas", also: ["frozen peas", "green peas", "canned peas"], veg: true },
  pepper: { name: "Black Pepper", also: ["pepper", "ground pepper"] },
  pepperflakes: { name: "Red Pepper Flakes", also: ["chili flakes", "crushed red pepper"] },
  popcorn: { name: "Popcorn Kernels", also: ["popcorn", "popping corn"], from: "corn" },
  porkchop: { name: "Pork Chop", also: ["pork chops", "boneless pork chops", "pork", "pork loin"], meat: "whole", kind: "pork" },
  potato: { name: "Potato", also: ["potatoes", "russet potatoes", "gold potatoes", "red potatoes"], veg: true },
  raisins: { name: "Raisins", also: ["golden raisins"] },
  ramen: { name: "Ramen Noodles", also: ["ramen", "instant ramen", "instant noodles"], has: ["wheat", "soy"], kind: "pasta" },
  relish: { name: "Pickle Relish", also: ["relish", "sweet relish", "sweet pickle relish"] },
  rice: { name: "White Rice", also: ["rice", "long grain rice", "jasmine rice", "basmati rice"] },
  risottorice: { name: "Risotto Rice", also: ["arborio", "arborio rice", "carnaroli rice"] },
  salmon: { name: "Salmon", also: ["salmon fillet", "salmon fillets", "salmon steaks"], has: ["fish"], meat: "fish" },
  salsa: { name: "Salsa", also: ["pico de gallo"], from: "tomato" },
  salt: { name: "Salt", also: ["sea salt", "kosher salt", "table salt"] },
  sausage: { name: "Smoked Sausage", also: ["sausage", "sausages", "kielbasa", "andouille"], meat: "ground", kind: "pork" },
  sesameoil: { name: "Sesame Oil", also: ["toasted sesame oil"], has: ["sesame"] },
  shrimp: { name: "Shrimp", also: ["raw shrimp", "frozen shrimp", "peeled shrimp", "prawns"], has: ["shellfish"], meat: "shrimp" },
  slicedturkey: { name: "Sliced Turkey", also: ["turkey slices", "deli turkey", "turkey breast slices"], meat: "ready", kind: "turkey" },
  sourcream: { name: "Sour Cream", also: [], has: ["milk"] },
  soysauce: { name: "Soy Sauce", also: ["low sodium soy sauce"], has: ["soy", "wheat"] },
  spaghetti: { name: "Spaghetti", also: ["pasta", "noodles", "linguine", "angel hair"], has: ["wheat"], kind: "pasta", or: ["macaroni"] },
  spinach: { name: "Spinach", also: ["baby spinach", "frozen spinach"], veg: true },
  strawberries: { name: "Strawberries", also: ["fresh strawberries", "frozen strawberries"] },
  sugar: { name: "Sugar", also: ["white sugar", "granulated sugar"] },
  sweetpotato: { name: "Sweet Potato", also: ["sweet potatoes", "yam", "yams"], veg: true },
  tahini: { name: "Tahini", also: ["sesame paste"], has: ["sesame"] },
  thyme: { name: "Thyme", also: ["dried thyme", "italian seasoning", "herbes de provence"] },
  tofu: { name: "Tofu", also: ["firm tofu", "extra firm tofu"], has: ["soy"] },
  tomato: { name: "Tomato", also: ["tomatoes", "roma tomatoes"], veg: true },
  tomatosauce: { name: "Tomato Sauce", also: ["marinara", "marinara sauce", "pasta sauce", "spaghetti sauce"], from: "tomato" },
  tortilla: { name: "Flour Tortilla", also: ["tortilla", "tortillas", "flour tortillas", "burrito tortillas"], has: ["wheat"] },
  tortillachips: { name: "Tortilla Chips", also: ["corn chips", "nacho chips"], from: "corn" },
  tuna: { name: "Canned Tuna", also: ["tuna", "tuna fish", "can of tuna", "albacore tuna"], has: ["fish"], meat: "ready" },
  vanilla: { name: "Vanilla Extract", also: ["vanilla"] },
  vinegar: { name: "Vinegar", also: ["white vinegar", "apple cider vinegar", "red wine vinegar", "rice vinegar", "balsamic vinegar"] },
  walnuts: { name: "Walnuts", also: ["chopped walnuts", "walnut pieces"], has: ["tree nuts"] },
  whitewine: { name: "White Wine", also: ["cooking wine", "dry white wine"] },
  yogurt: { name: "Plain Yogurt", also: ["yogurt", "greek yogurt"], has: ["milk"] },
  zucchini: { name: "Zucchini", also: ["zucchinis", "courgette"], veg: true }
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
    id: "eggs-in-tomato-sauce", name: "Shakshouka (Eggs In Tomato Sauce)", meals: ["breakfast", "lunch", "dinner"], tags: ["cheap", "light", "one pan", "Mediterranean"], minutes: 25,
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
    id: "quesadilla", name: "Cheese Quesadilla", meals: ["lunch", "snack"], tags: ["cheap", "one pan", "Mexican"], minutes: 10,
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
    id: "garlic-spaghetti", name: "Spaghetti With Garlic And Olive Oil", also: ["Garlic Spaghetti"], meals: ["dinner", "lunch"], tags: ["cheap", "Italian"], minutes: 20,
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
    id: "beef-and-broccoli", name: "Beef And Broccoli", meals: ["dinner"], tags: ["comforting", "Asian"], minutes: 30,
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
    id: "mushroom-risotto", name: "Mushroom Risotto", meals: ["dinner"], tags: ["fancy", "comforting", "Italian"], minutes: 45,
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
  },
  {
    id: "scrambled-eggs", name: "Scrambled Eggs On Toast", meals: ["breakfast"], tags: ["cheap", "one pan"], minutes: 10,
    foods: [["egg", 2, ""], ["milk", 1, "tbsp"], ["butter", 0.5, "tbsp"], ["bread", 1, "slices"]],
    extras: [["salt", 0.125, "tsp"], ["pepper", 0.125, "tsp"], ["chives", 1, "tbsp"]],
    steps: [
      "Beat the eggs, milk, salt, and black pepper until it's all one color.",
      "Toast the bread.",
      "Melt the butter in a pan on medium-low heat, and pour in the eggs.",
      "Let them sit until the edges set, then push them slowly across the pan with a spatula. Keep going about 3 minutes, until nothing is runny.",
      "Put them on the toast with the chives."
    ]
  },
  {
    id: "cheese-omelet", name: "Cheese Omelet", meals: ["breakfast", "lunch"], tags: ["cheap", "one pan"], minutes: 10,
    foods: [["egg", 2, ""], ["cheese", 0.25, "cups"], ["butter", 0.5, "tbsp"]],
    extras: [["salt", 0.125, "tsp"], ["pepper", 0.125, "tsp"], ["spinach", 0.5, "cups"]],
    steps: [
      "Beat the eggs, salt, and black pepper with a tablespoon of water.",
      "Melt the butter in a small pan on medium heat. If you're using the spinach, cook it a minute until it's soft, and take it out.",
      "Pour in the eggs. As the edges set, lift them and let the runny egg flow under.",
      "When the top is almost dry, about 3 minutes, put the shredded cheese and the spinach on one half.",
      "Fold the other half over, and cook it another minute, until the cheese is melted and the middle is set."
    ]
  },
  {
    id: "pancakes", name: "Pancakes", meals: ["breakfast"], tags: ["cheap", "comforting", "one pan"], minutes: 20,
    foods: [["flour", 0.5, "cups"], ["bakingpowder", 1, "tsp"], ["sugar", 1, "tsp"], ["milk", 0.333, "cups"], ["egg", 1, ""], ["butter", 1, "tbsp"]],
    extras: [["salt", 0.125, "tsp"], ["maplesyrup", 2, "tbsp"], ["berries", 0.25, "cups"]],
    steps: [
      "Mix the flour, baking powder, sugar, and salt in a bowl.",
      "Melt half of the butter. Beat it with the egg and milk in a cup, and stir that into the bowl just until it's wet. Lumps are fine.",
      "Let the batter sit 3 minutes, while a pan warms on medium-low heat with a little of the rest of the butter.",
      "Pour in about a quarter of a cup for each pancake. Flip it when the bubbles on top stay open, about 2 minutes.",
      "Cook the other side about a minute, until it's golden. Do the rest the same way.",
      "Serve them with the maple syrup and berries."
    ]
  },
  {
    id: "stovetop-oatmeal", name: "Stovetop Oatmeal", meals: ["breakfast"], tags: ["cheap", "comforting", "one pan"], minutes: 10,
    foods: [["oats", 0.5, "cups"], ["milk", 0.5, "cups"], ["brownsugar", 1, "tsp"]],
    extras: [["salt", 0.125, "tsp"], ["cinnamon", 0.25, "tsp"], ["raisins", 1, "tbsp"], ["walnuts", 1, "tbsp"]],
    steps: [
      "Bring the milk and half a cup of water just to a simmer in a small pot on medium heat.",
      "Stir in the oats and salt. Cook about 5 minutes, stirring now and then, until it's thick.",
      "Take it off the heat, and stir in the brown sugar, cinnamon, and raisins.",
      "Let it sit 2 minutes, and top it with the walnuts."
    ]
  },
  {
    id: "berry-smoothie", name: "Berry Banana Smoothie", meals: ["breakfast", "snack"], tags: ["light", "no cook"], minutes: 5,
    foods: [["berries", 1, "cups"], ["banana", 1, ""], ["yogurt", 0.5, "cups"], ["milk", 0.5, "cups"]],
    extras: [["honey", 1, "tsp"], ["spinach", 0.5, "cups"]],
    steps: [
      "Peel the banana and break it in pieces.",
      "Put the milk and yogurt in a blender first, then the banana, berries, honey, and spinach.",
      "Blend it about a minute, until it's smooth. If it's too thick, add a splash of milk."
    ]
  },
  {
    id: "breakfast-burrito", name: "Breakfast Burrito", meals: ["breakfast"], tags: ["cheap", "comforting", "one pan", "Mexican"], minutes: 15,
    foods: [["tortilla", 1, ""], ["egg", 2, ""], ["blackbeans", 0.25, "cups"], ["cheese", 0.25, "cups"], ["butter", 0.5, "tbsp"]],
    extras: [["salsa", 2, "tbsp"], ["salt", 0.125, "tsp"], ["hotsauce", 1, "tsp"]],
    steps: [
      "Warm the tortilla in a dry pan on medium heat, 20 seconds on each side, and set it on a plate.",
      "Drain the black beans. Beat the eggs with the salt.",
      "Melt the butter in the pan, and stir the beans in it for a minute.",
      "Pour in the eggs, and stir slowly about 2 minutes, until nothing is runny. Take the pan off the heat and stir in the shredded cheese.",
      "Spoon it down the middle of the tortilla with the salsa and hot sauce. Fold in the sides, and roll it up."
    ]
  },
  {
    id: "yogurt-parfait", name: "Honey Berry Parfait", meals: ["breakfast", "snack", "dessert"], tags: ["light"], minutes: 10,
    foods: [["yogurt", 0.75, "cups"], ["berries", 0.5, "cups"], ["oats", 0.25, "cups"], ["honey", 1, "tbsp"]],
    extras: [["cinnamon", 0.125, "tsp"], ["walnuts", 1, "tbsp"]],
    steps: [
      "Toast the oats in a dry pan on medium heat about 4 minutes, stirring, until they smell nutty.",
      "Take the pan off the heat, and stir in half of the honey and the cinnamon. Let them cool a few minutes.",
      "Layer the yogurt, berries, and oats in a glass.",
      "Finish it with the walnuts and the rest of the honey."
    ]
  },
  {
    id: "avocado-toast", name: "Avocado Toast", meals: ["breakfast", "lunch", "snack"], tags: ["light"], minutes: 5,
    foods: [["bread", 2, "slices"], ["avocado", 1, ""], ["lemon", 0.25, ""]],
    extras: [["salt", 0.125, "tsp"], ["pepperflakes", 0.125, "tsp"], ["tomato", 0.5, ""]],
    steps: [
      "Toast the bread.",
      "Mash the avocado with the juice of the lemon and the salt.",
      "Spread it on the toast. Top it with slices of the tomato and the red pepper flakes."
    ]
  },
  {
    id: "potato-egg-hash", name: "Potato And Egg Hash", meals: ["breakfast", "dinner"], tags: ["cheap", "comforting", "one pan"], minutes: 30,
    foods: [["potato", 1, ""], ["egg", 2, ""], ["onion", 0.25, ""], ["bellpepper", 0.5, ""], ["oil", 1, "tbsp"]],
    extras: [["paprika", 0.25, "tsp"], ["salt", 0.25, "tsp"], ["pepper", 0.125, "tsp"], ["chives", 1, "tbsp"]],
    steps: [
      "Cut the potato in small cubes, about half an inch. Chop the onion and bell pepper.",
      "Heat the cooking oil in a pan on medium heat. Cook the potato with the paprika, salt, and black pepper about 12 minutes, turning it now and then, until it's golden and soft.",
      "Add the onion and bell pepper, and cook 5 minutes more.",
      "Make two dips, and crack an egg into each. Cover the pan about 5 minutes, until the whites and the yolks are firm.",
      "Top it with the chives."
    ]
  },
  {
    id: "banana-oat-pancakes", name: "Banana Oat Pancakes", meals: ["breakfast"], tags: ["cheap", "one pan"], minutes: 15,
    foods: [["banana", 1, ""], ["egg", 2, ""], ["oats", 0.25, "cups"], ["butter", 0.5, "tbsp"]],
    extras: [["cinnamon", 0.25, "tsp"], ["maplesyrup", 1, "tbsp"]],
    steps: [
      "Mash the banana very smooth. Beat in the eggs, oats, and cinnamon, and let it sit 3 minutes.",
      "Melt half of the butter in a pan on medium-low heat.",
      "Spoon in small pancakes, about 2 tablespoons each. They're soft, so small ones turn over easier.",
      "Cook them about 2 minutes on each side, until they're golden and set in the middle. Use the rest of the butter for the next ones.",
      "Serve them with the maple syrup."
    ]
  },
  {
    id: "grilled-cheese", name: "Grilled Cheese", meals: ["lunch", "dinner"], tags: ["cheap", "comforting", "one pan"], minutes: 10,
    foods: [["bread", 2, "slices"], ["cheeseslices", 2, "slices"], ["butter", 1, "tbsp"]],
    extras: [["tomato", 0.25, ""], ["mustard", 0.5, "tsp"]],
    steps: [
      "Butter one side of each slice of bread.",
      "Put one slice in a pan, butter side down, and lay the sliced cheese on it. Thin slices of tomato or a little mustard can go in too.",
      "Put the other slice of bread on top, butter side up.",
      "Cook it on medium-low heat 3 to 4 minutes on each side, until it's golden and the cheese is melted."
    ]
  },
  {
    id: "tomato-soup", name: "Tomato Soup", meals: ["lunch", "dinner"], tags: ["cheap", "comforting", "one pan"], minutes: 25,
    foods: [["cannedtomatoes", 1, "cans"], ["onion", 0.25, ""], ["garlic", 1, "cloves"], ["butter", 1, "tbsp"], ["milk", 0.25, "cups"]],
    extras: [["sugar", 0.5, "tsp"], ["oregano", 0.25, "tsp"], ["salt", 0.25, "tsp"], ["pepper", 0.125, "tsp"]],
    steps: [
      "Chop the onion and garlic small. Cook the onion in the butter in a pot on medium heat about 5 minutes, and add the garlic for the last minute.",
      "Pour in the canned tomatoes with their juice, half a cup of water, the sugar, oregano, salt, and black pepper.",
      "Let it simmer 12 minutes, stirring now and then.",
      "Blend it smooth, or mash it with a potato masher for a chunky soup. Let it cool a little first if it goes in a blender.",
      "Turn the heat to low and stir in the milk. Warm it without letting it boil."
    ]
  },
  {
    id: "egg-salad-sandwich", name: "Egg Salad Sandwich", meals: ["lunch"], tags: ["cheap"], minutes: 20,
    foods: [["egg", 2, ""], ["mayonnaise", 1.5, "tbsp"], ["mustard", 1, "tsp"], ["bread", 2, "slices"]],
    extras: [["celery", 0.25, "cups"], ["paprika", 0.125, "tsp"], ["salt", 0.125, "tsp"], ["pepper", 0.125, "tsp"]],
    steps: [
      "Put the eggs in a small pot, cover them with cold water, and bring it to a boil.",
      "Turn the heat off, cover the pot, and leave them 11 minutes. Cool them in cold water, and peel them.",
      "Chop the eggs, and the celery very small.",
      "Mix them with the mayonnaise, mustard, paprika, salt, and black pepper.",
      "Spread it between the slices of bread."
    ]
  },
  {
    id: "turkey-wrap", name: "Turkey And Cheese Wrap", meals: ["lunch"], tags: ["light", "no cook"], minutes: 5,
    foods: [["tortilla", 1, ""], ["slicedturkey", 3, "oz"], ["cheeseslices", 1, "slices"], ["lettuce", 0.5, "cups"], ["mayonnaise", 1, "tbsp"]],
    extras: [["tomato", 0.25, ""], ["mustard", 1, "tsp"]],
    steps: [
      "Spread the mayonnaise and mustard over the tortilla.",
      "Lay the sliced turkey, cheese, lettuce, and thin slices of tomato down the middle.",
      "Fold in the sides, roll it up tight, and cut it in half."
    ]
  },
  {
    id: "burrito-bowl", name: "Black Bean Burrito Bowl", meals: ["lunch", "dinner"], tags: ["cheap", "light", "Mexican"], minutes: 25,
    foods: [["rice", 0.333, "cups"], ["blackbeans", 0.5, "cans"], ["corn", 0.25, "cups"], ["salsa", 0.25, "cups"]],
    extras: [["cumin", 0.25, "tsp"], ["chilipowder", 0.5, "tsp"], ["avocado", 0.5, ""], ["lime", 0.25, ""], ["cilantro", 1, "tbsp"]],
    steps: [
      "Cook the white rice with two thirds of a cup of water. It takes about 18 minutes, covered, on low heat.",
      "Drain the black beans. Warm them with the corn, cumin, and chili powder in a small pot on medium heat, about 5 minutes.",
      "Put the rice in a bowl, with the beans and corn on it.",
      "Top it with the salsa, sliced avocado, and cilantro, and squeeze the lime over it."
    ]
  },
  {
    id: "chickpea-salad", name: "Chickpea Salad", meals: ["lunch", "side"], tags: ["cheap", "light", "no cook", "Mediterranean"], minutes: 10,
    foods: [["chickpeas", 0.5, "cans"], ["cucumber", 0.5, ""], ["tomato", 1, ""], ["oliveoil", 1, "tbsp"], ["lemon", 0.5, ""]],
    extras: [["onion", 0.25, ""], ["feta", 2, "tbsp"], ["parsley", 1, "tbsp"], ["salt", 0.25, "tsp"], ["pepper", 0.125, "tsp"]],
    steps: [
      "Drain and rinse the chickpeas.",
      "Chop the cucumber and tomato in small pieces, and the onion very small.",
      "Mix the olive oil, the juice of the lemon, the salt, and the black pepper in a bowl.",
      "Stir in everything else, with the feta and parsley on top. It's better after a few minutes."
    ]
  },
  {
    id: "chicken-salad-sandwich", name: "Chicken Salad Sandwich", meals: ["lunch"], tags: [], minutes: 30,
    foods: [["chicken", 5, "oz"], ["mayonnaise", 2, "tbsp"], ["celery", 0.5, "cups"], ["bread", 2, "slices"]],
    extras: [["mustard", 0.5, "tsp"], ["salt", 0.125, "tsp"], ["pepper", 0.125, "tsp"], ["lettuce", 0.25, "cups"]],
    steps: [
      "Put the chicken in a small pot, cover it with water, and bring it to a simmer. Cook it about 14 minutes, until it's done all the way through.",
      "Take it out, let it cool a few minutes, and pull it apart with two forks.",
      "Chop the celery small.",
      "Mix the chicken and celery with the mayonnaise, mustard, salt, and black pepper.",
      "Pile it on the bread with the lettuce."
    ]
  },
  {
    id: "tuna-melt", name: "Tuna Melt", meals: ["lunch", "dinner"], tags: ["cheap", "comforting", "one pan"], minutes: 15,
    foods: [["tuna", 1, "cans"], ["mayonnaise", 1, "tbsp"], ["bread", 2, "slices"], ["cheeseslices", 2, "slices"], ["butter", 1, "tbsp"]],
    extras: [["onion", 0.25, ""], ["pepper", 0.125, "tsp"], ["mustard", 0.5, "tsp"]],
    steps: [
      "Drain the tuna well. Mix it with the mayonnaise, the onion chopped very small, the mustard, and the black pepper.",
      "Butter one side of each slice of bread.",
      "Lay one slice in a pan, butter side down. Put on a slice of cheese, the tuna, the other slice of cheese, and the rest of the bread, butter side up.",
      "Cook it on medium-low heat about 4 minutes on each side, until it's golden and the cheese is melted."
    ]
  },
  {
    id: "egg-drop-ramen", name: "Egg Drop Ramen", meals: ["lunch", "dinner"], tags: ["cheap", "comforting", "one pan", "Asian"], minutes: 10,
    foods: [["ramen", 1, ""], ["egg", 1, ""], ["spinach", 0.5, "cups"], ["soysauce", 1, "tbsp"]],
    extras: [["garlicpowder", 0.25, "tsp"], ["ginger", 0.25, "tsp"], ["sesameoil", 0.5, "tsp"], ["chives", 1, "tbsp"], ["hotsauce", 1, "tsp"]],
    steps: [
      "Boil two cups of water in a small pot with the soy sauce, garlic powder, and ginger. Add the ramen noodles, and cook them 2 minutes. Leave their seasoning packet out: many have meat in them.",
      "Beat the egg in a cup.",
      "Stir the soup in a slow circle, and pour in the egg in a thin stream. Let it sit 30 seconds, until it's set.",
      "Stir in the spinach until it's soft, about a minute.",
      "Finish it with the sesame oil, chives, and hot sauce."
    ]
  },
  {
    id: "lentil-soup", name: "Lentil Soup", meals: ["lunch", "dinner"], tags: ["cheap", "comforting", "one pan", "Mediterranean"], minutes: 45,
    foods: [["lentils", 0.333, "cups"], ["cannedtomatoes", 0.5, "cans"], ["carrot", 1, ""], ["celery", 0.5, "cups"], ["onion", 0.25, ""], ["garlic", 1, "cloves"], ["oliveoil", 1, "tbsp"]],
    extras: [["cumin", 0.5, "tsp"], ["thyme", 0.25, "tsp"], ["salt", 0.5, "tsp"], ["pepper", 0.125, "tsp"], ["lemon", 0.25, ""]],
    steps: [
      "Chop the carrot, celery, onion, and garlic small. Rinse the lentils.",
      "Cook the vegetables in the olive oil in a pot on medium heat about 6 minutes, until they're soft. Add the garlic, cumin, and thyme for the last minute.",
      "Add the lentils, canned tomatoes, and 2 cups of water. Bring it to a boil, and turn it down to low.",
      "Cover it, and simmer about 30 minutes, until the lentils are soft. Add a splash of water if it gets too thick.",
      "Stir in the salt, black pepper, and a squeeze of the lemon."
    ]
  },
  {
    id: "tortilla-pizza", name: "Tortilla Pizza", meals: ["lunch", "snack", "dinner"], tags: ["cheap", "Italian"], minutes: 15,
    foods: [["tortilla", 1, ""], ["tomatosauce", 3, "tbsp"], ["cheese", 0.333, "cups"]],
    extras: [["oregano", 0.25, "tsp"], ["pepperflakes", 0.125, "tsp"], ["bellpepper", 0.25, ""], ["mushrooms", 1, "oz"]],
    steps: [
      "Heat the oven to 425°F. Put the tortilla on a baking pan, and bake it 3 minutes, so it stays crisp.",
      "Spread the tomato sauce over it, almost to the edge, and then the shredded cheese.",
      "Top it with the oregano, red pepper flakes, and thin slices of the bell pepper and mushrooms.",
      "Bake it 6 to 8 minutes, until the cheese bubbles and the edge is brown."
    ]
  },
  {
    id: "loaded-baked-potato", name: "Loaded Baked Potato", meals: ["lunch", "dinner", "side"], tags: ["cheap", "comforting"], minutes: 60,
    foods: [["potato", 1, ""], ["oil", 1, "tsp"], ["butter", 1, "tbsp"], ["cheese", 0.25, "cups"], ["broccoli", 0.5, "cups"]],
    extras: [["sourcream", 2, "tbsp"], ["chives", 1, "tbsp"], ["salt", 0.25, "tsp"], ["pepper", 0.125, "tsp"]],
    steps: [
      "Heat the oven to 425°F. Scrub the potato, poke it a few times with a fork, and rub it with the cooking oil and salt.",
      "Bake it right on the rack about 50 minutes, until it gives when it's squeezed.",
      "For the last 5 minutes, boil or steam the broccoli until it's bright green, and chop it small.",
      "Cut the potato open and fluff it with a fork. Mash in the butter and black pepper.",
      "Fill it with the broccoli and shredded cheese, and top it with the sour cream and chives."
    ]
  },
  {
    id: "hummus", name: "Hummus With Vegetables", also: ["Hummus"], meals: ["snack", "lunch"], tags: ["cheap", "light", "no cook", "Mediterranean"], minutes: 10,
    foods: [["chickpeas", 0.5, "cans"], ["tahini", 1.5, "tbsp"], ["lemon", 0.5, ""], ["oliveoil", 1, "tbsp"], ["garlic", 1, "cloves"], ["carrot", 1, ""], ["cucumber", 0.5, ""]],
    extras: [["cumin", 0.125, "tsp"], ["salt", 0.25, "tsp"], ["paprika", 0.125, "tsp"]],
    steps: [
      "Drain the chickpeas, and keep a little of the water from the can.",
      "Blend the tahini and the juice of the lemon about a minute, until it's pale and thick.",
      "Add the chickpeas, garlic, olive oil, cumin, and salt. Blend it until it's very smooth, with a spoonful of the water at a time if it's too thick.",
      "Cut the carrot and cucumber in sticks.",
      "Sprinkle the hummus with the paprika, and dip the vegetables in it."
    ]
  },
  {
    id: "ham-and-cheese", name: "Hot Ham And Cheese Sandwich", meals: ["lunch"], tags: ["cheap", "comforting", "one pan"], minutes: 10,
    foods: [["bread", 2, "slices"], ["ham", 3, "oz"], ["cheeseslices", 2, "slices"], ["butter", 1, "tbsp"]],
    extras: [["mustard", 1, "tsp"], ["tomato", 0.25, ""]],
    steps: [
      "Butter one side of each slice of bread, and spread the mustard on the other side of one.",
      "Warm the ham in a pan on medium heat, a minute on each side, and take it out.",
      "Put one slice of bread in the pan, butter side down. Stack on a slice of cheese, the ham, thin slices of tomato, the other slice of cheese, and the rest of the bread, butter side up.",
      "Cook it on medium-low heat about 3 minutes on each side, until it's golden and the cheese is melted."
    ]
  },
  {
    id: "beef-chili", name: "Beef Chili", meals: ["dinner", "lunch"], tags: ["comforting", "one pan"], minutes: 45,
    foods: [["groundbeef", 4, "oz"], ["kidneybeans", 0.5, "cans"], ["cannedtomatoes", 0.5, "cans"], ["onion", 0.25, ""], ["bellpepper", 0.5, ""], ["garlic", 1, "cloves"]],
    extras: [["chilipowder", 2, "tsp"], ["cumin", 0.5, "tsp"], ["salt", 0.25, "tsp"], ["cheese", 2, "tbsp"], ["sourcream", 1, "tbsp"]],
    steps: [
      "Chop the onion, bell pepper, and garlic. Drain the kidney beans.",
      "Brown the ground beef in a pot on medium-high heat about 6 minutes, breaking it up, until no pink is left. Spoon off most of the fat.",
      "Add the onion and bell pepper, and cook 5 minutes. Stir in the garlic, chili powder, and cumin for a minute.",
      "Add the canned tomatoes with their juice, the beans, the salt, and a quarter of a cup of water.",
      "Turn it down to low, cover it, and simmer about 25 minutes, stirring now and then.",
      "Top it with the shredded cheese and sour cream."
    ]
  },
  {
    id: "black-bean-chili", name: "Black Bean Chili", meals: ["dinner", "lunch"], tags: ["cheap", "comforting", "one pan"], minutes: 35,
    foods: [["blackbeans", 1, "cans"], ["cannedtomatoes", 0.5, "cans"], ["corn", 0.25, "cups"], ["onion", 0.25, ""], ["bellpepper", 0.5, ""], ["garlic", 1, "cloves"], ["oil", 1, "tbsp"]],
    extras: [["chilipowder", 2, "tsp"], ["cumin", 0.5, "tsp"], ["salt", 0.25, "tsp"], ["avocado", 0.25, ""], ["cilantro", 1, "tbsp"]],
    steps: [
      "Chop the onion, bell pepper, and garlic. Drain the black beans.",
      "Cook the onion and bell pepper in the cooking oil in a pot on medium heat about 6 minutes, until they're soft.",
      "Stir in the garlic, chili powder, and cumin for a minute.",
      "Add the black beans, canned tomatoes with their juice, corn, salt, and half a cup of water. Simmer it on low about 20 minutes, stirring now and then.",
      "Mash some of the beans against the side of the pot, which makes it thicker.",
      "Top it with slices of avocado and the cilantro."
    ]
  },
  {
    id: "beef-tacos", name: "Beef Tacos", meals: ["dinner", "lunch"], tags: ["one pan", "Mexican"], minutes: 20,
    foods: [["groundbeef", 4, "oz"], ["corntortilla", 3, ""], ["cheese", 0.25, "cups"], ["lettuce", 0.5, "cups"], ["tomato", 0.5, ""]],
    extras: [["chilipowder", 1, "tsp"], ["cumin", 0.25, "tsp"], ["garlicpowder", 0.25, "tsp"], ["salt", 0.25, "tsp"], ["salsa", 2, "tbsp"], ["sourcream", 1, "tbsp"]],
    steps: [
      "Warm the corn tortillas in a dry pan on medium-high heat, 30 seconds on each side, and wrap them in a towel.",
      "Brown the ground beef in the same pan about 6 minutes, breaking it up, until no pink is left. Spoon off the fat.",
      "Stir in the chili powder, cumin, garlic powder, salt, and 3 tablespoons of water. Let it bubble 2 minutes, until it's thick.",
      "Chop the lettuce and tomato.",
      "Fill the tortillas with the beef, shredded cheese, lettuce, and tomato, and top them with the salsa and sour cream."
    ]
  },
  {
    id: "spaghetti-meat-sauce", name: "Spaghetti With Meat Sauce", also: ["Spaghetti Bolognese"], meals: ["dinner"], tags: ["comforting", "Italian"], minutes: 30,
    foods: [["spaghetti", 3, "oz"], ["groundbeef", 4, "oz"], ["tomatosauce", 0.75, "cups"], ["onion", 0.25, ""], ["garlic", 1, "cloves"]],
    extras: [["oregano", 0.5, "tsp"], ["salt", 1, "tsp"], ["pepper", 0.125, "tsp"], ["parmesan", 2, "tbsp"]],
    steps: [
      "Chop the onion and garlic small.",
      "Brown the ground beef with the onion in a pan on medium-high heat about 7 minutes, breaking it up, until no pink is left. Spoon off the fat.",
      "Stir in the garlic for a minute. Pour in the tomato sauce, oregano, and black pepper, and simmer it on low about 12 minutes.",
      "While it simmers, boil the spaghetti in water with the salt for as long as its box says, and drain it.",
      "Toss the spaghetti in the sauce, and top it with the parmesan."
    ]
  },
  {
    id: "mac-and-cheese", name: "Mac And Cheese", also: ["Macaroni And Cheese"], meals: ["dinner", "lunch", "side"], tags: ["cheap", "comforting"], minutes: 20,
    foods: [["macaroni", 3, "oz"], ["milk", 0.5, "cups"], ["cheese", 0.75, "cups"], ["butter", 1, "tbsp"], ["flour", 1, "tbsp"]],
    extras: [["salt", 0.5, "tsp"], ["mustard", 0.5, "tsp"], ["pepper", 0.125, "tsp"], ["paprika", 0.125, "tsp"]],
    steps: [
      "Boil the macaroni in water with the salt for as long as its box says, and drain it.",
      "While it cooks, melt the butter in a small pot on medium heat. Stir in the flour, and cook it a minute.",
      "Pour in the milk a little at a time, stirring, and cook it about 3 minutes, until it coats a spoon.",
      "Take it off the heat. Stir in the shredded cheese a handful at a time, then the mustard and black pepper.",
      "Stir in the macaroni, and sprinkle the paprika on top."
    ]
  },
  {
    id: "cheeseburger", name: "Cheeseburger", also: ["Burger", "Hamburger"], meals: ["dinner", "lunch"], tags: ["comforting", "one pan"], minutes: 20,
    foods: [["groundbeef", 5, "oz"], ["bun", 1, ""], ["cheeseslices", 1, "slices"], ["lettuce", 0.25, "cups"], ["tomato", 0.25, ""]],
    extras: [["salt", 0.25, "tsp"], ["pepper", 0.125, "tsp"], ["onion", 0.25, ""], ["ketchup", 1, "tbsp"], ["mustard", 1, "tsp"], ["relish", 1, "tbsp"]],
    steps: [
      "Shape the ground beef in a patty a little wider than the bun, and press a dip in its middle so it stays flat. Season both sides with the salt and black pepper.",
      "Toast the bun, cut side down, in a dry pan on medium-high heat for a minute, and take it out.",
      "Cook the patty about 5 minutes on each side, until no pink is left in its middle. Put the cheese on for the last minute.",
      "Stack it in the bun with the lettuce, slices of tomato and onion, ketchup, mustard, and pickle relish."
    ]
  },
  {
    id: "sloppy-joe", name: "Sloppy Joe", meals: ["dinner", "lunch"], tags: ["cheap", "comforting", "one pan"], minutes: 25,
    foods: [["groundbeef", 4, "oz"], ["bun", 1, ""], ["ketchup", 3, "tbsp"], ["onion", 0.25, ""], ["bellpepper", 0.25, ""], ["brownsugar", 1, "tsp"], ["mustard", 1, "tsp"]],
    extras: [["garlicpowder", 0.25, "tsp"], ["salt", 0.125, "tsp"], ["pepper", 0.125, "tsp"]],
    steps: [
      "Chop the onion and bell pepper small.",
      "Brown the ground beef with them in a pan on medium-high heat about 7 minutes, breaking it up, until no pink is left. Spoon off the fat.",
      "Stir in the ketchup, brown sugar, mustard, garlic powder, salt, black pepper, and a quarter of a cup of water.",
      "Simmer it on low about 10 minutes, until it's thick enough to stay on a spoon.",
      "Toast the bun, and pile the beef in it."
    ]
  },
  {
    id: "turkey-meatballs", name: "Turkey Meatballs In Tomato Sauce", also: ["Turkey Meatballs"], meals: ["dinner"], tags: ["comforting", "one pan", "Italian"], minutes: 30,
    foods: [["groundturkey", 5, "oz"], ["breadcrumbs", 3, "tbsp"], ["milk", 1, "tbsp"], ["tomatosauce", 1, "cups"], ["garlic", 1, "cloves"], ["oil", 1, "tbsp"]],
    extras: [["oregano", 0.5, "tsp"], ["salt", 0.25, "tsp"], ["pepper", 0.125, "tsp"], ["parmesan", 2, "tbsp"], ["parsley", 1, "tbsp"]],
    steps: [
      "Stir the breadcrumbs and milk together in a bowl, and let them soak 2 minutes. Chop the garlic very small.",
      "Mix in the ground turkey, garlic, oregano, salt, and black pepper, just until it holds together. Roll it in 6 balls.",
      "Heat the cooking oil in a pan on medium heat. Brown the meatballs about 6 minutes, turning them.",
      "Pour in the tomato sauce, cover the pan, and simmer it on low about 12 minutes, until the meatballs are done in the middle.",
      "Top it with the parmesan and parsley. It's good on spaghetti, or in a bun."
    ]
  },
  {
    id: "chicken-fried-rice", name: "Chicken Fried Rice", meals: ["dinner", "lunch"], tags: ["cheap", "comforting", "Asian"], minutes: 40,
    foods: [["rice", 0.5, "cups"], ["chicken", 4, "oz"], ["egg", 1, ""], ["peas", 0.25, "cups"], ["carrot", 1, ""], ["garlic", 1, "cloves"], ["soysauce", 1.5, "tbsp"], ["oil", 1.5, "tbsp"]],
    extras: [["ginger", 0.25, "tsp"], ["sesameoil", 0.5, "tsp"], ["chives", 1, "tbsp"]],
    steps: [
      "Cook the white rice with a cup of water, about 18 minutes, covered, on low heat. Spread it on a plate to cool a little.",
      "Cut the chicken in small pieces and the carrot in small cubes, and chop the garlic.",
      "Cook the chicken in 1 tablespoon of the cooking oil in a pan on medium-high heat about 6 minutes, until no pink is left, and take it out.",
      "Cook the carrot 3 minutes in the same pan. Add the peas, garlic, and ginger for a minute.",
      "Push it all to one side. Pour in the rest of the oil, and scramble the egg in it until it's set.",
      "Stir in the rice, chicken, and soy sauce, and cook about 3 minutes, until it's hot. Finish it with the sesame oil and chives."
    ]
  },
  {
    id: "chicken-stir-fry", name: "Chicken Stir Fry", meals: ["dinner"], tags: ["light", "Asian"], minutes: 30,
    foods: [["chicken", 5, "oz"], ["broccoli", 1, "cups"], ["bellpepper", 0.5, ""], ["carrot", 1, ""], ["rice", 0.5, "cups"], ["soysauce", 1.5, "tbsp"], ["honey", 1, "tsp"], ["cornstarch", 1, "tsp"], ["garlic", 1, "cloves"], ["oil", 1, "tbsp"]],
    extras: [["ginger", 0.5, "tsp"], ["pepperflakes", 0.125, "tsp"]],
    steps: [
      "Start the white rice with a cup of water. It takes about 20 minutes, covered, on low heat.",
      "Cut the chicken, bell pepper, and carrot in thin strips, and chop the garlic.",
      "Stir the soy sauce, honey, cornstarch, ginger, red pepper flakes, and 3 tablespoons of water together.",
      "Cook the chicken in the cooking oil in a pan on medium-high heat about 6 minutes, until no pink is left, and take it out.",
      "Add the broccoli, bell pepper, carrot, and a splash of water. Cook them about 4 minutes, stirring, and add the garlic for the last 30 seconds.",
      "Put the chicken back, pour in the sauce, and stir about a minute, until it's thick. Serve it over the rice."
    ]
  },
  {
    id: "baked-chicken-vegetables", name: "Baked Chicken And Vegetables", meals: ["dinner"], tags: ["light", "one pan"], minutes: 50,
    foods: [["chicken", 6, "oz"], ["potato", 1, ""], ["carrot", 1, ""], ["broccoli", 1, "cups"], ["oliveoil", 1.5, "tbsp"]],
    extras: [["garlicpowder", 0.5, "tsp"], ["paprika", 0.5, "tsp"], ["thyme", 0.5, "tsp"], ["salt", 0.5, "tsp"], ["pepper", 0.125, "tsp"], ["lemon", 0.25, ""]],
    steps: [
      "Heat the oven to 425°F. Cut the potato in small cubes, and slice the carrot.",
      "Toss them on a baking pan with a third of the olive oil and half of the salt, and bake them 15 minutes.",
      "Rub the chicken with another third of the oil, the garlic powder, paprika, thyme, black pepper, and the rest of the salt.",
      "Push the vegetables to the sides, and put the chicken in the middle. Toss the broccoli in the rest of the oil and put it around it.",
      "Bake it 18 to 22 minutes, until the chicken is done all the way through.",
      "Let it rest 3 minutes, and squeeze the lemon over it."
    ]
  },
  {
    id: "chicken-noodle-soup", name: "Chicken Noodle Soup", meals: ["dinner", "lunch"], tags: ["comforting", "one pan"], minutes: 35,
    foods: [["chicken", 4, "oz"], ["broth", 2, "cups"], ["eggnoodles", 1.5, "oz"], ["carrot", 1, ""], ["celery", 0.5, "cups"], ["onion", 0.25, ""], ["butter", 0.5, "tbsp"]],
    extras: [["thyme", 0.25, "tsp"], ["salt", 0.125, "tsp"], ["pepper", 0.125, "tsp"], ["parsley", 1, "tbsp"]],
    steps: [
      "Slice the carrot and celery thin, and chop the onion small.",
      "Cook them in the butter in a pot on medium heat about 5 minutes, until they start to get soft.",
      "Pour in the broth with the thyme, salt, and black pepper. Add the chicken whole, and bring it to a simmer.",
      "Cover it and cook it on low about 14 minutes, until the chicken is done all the way through. Take the chicken out, and pull it apart with two forks.",
      "Cook the egg noodles in the soup for as long as their bag says, about 7 minutes.",
      "Put the chicken back, and top it with the parsley."
    ]
  },
  {
    id: "shrimp-pasta", name: "Lemon Garlic Shrimp Pasta", also: ["Shrimp Scampi"], meals: ["dinner"], tags: ["fancy", "Italian"], minutes: 25,
    foods: [["spaghetti", 3, "oz"], ["shrimp", 5, "oz"], ["garlic", 3, "cloves"], ["butter", 1.5, "tbsp"], ["oliveoil", 1, "tbsp"], ["lemon", 0.5, ""]],
    extras: [["salt", 1, "tsp"], ["whitewine", 2, "tbsp"], ["pepperflakes", 0.25, "tsp"], ["parsley", 1, "tbsp"]],
    steps: [
      "Boil the spaghetti in water with the salt for as long as its box says. Keep half a cup of the water when you drain it.",
      "Pat the shrimp dry, peel them if they aren't, and slice the garlic thin.",
      "Cook the shrimp in the olive oil in a pan on medium-high heat about 2 minutes on each side, until they're pink and firm, and take them out.",
      "Turn it down to medium-low. Melt the butter, and cook the garlic and red pepper flakes for a minute.",
      "Pour in the white wine and the juice of the lemon, and let it bubble 2 minutes.",
      "Toss in the spaghetti with a splash of the water you kept, put the shrimp back, and top it with the parsley."
    ]
  },
  {
    id: "fish-tacos", name: "Fish Tacos", meals: ["dinner", "lunch"], tags: ["light", "Mexican"], minutes: 25,
    foods: [["cod", 5, "oz"], ["corntortilla", 3, ""], ["cabbage", 0.5, "cups"], ["sourcream", 2, "tbsp"], ["lime", 0.5, ""], ["oil", 1, "tbsp"]],
    extras: [["chilipowder", 0.5, "tsp"], ["cumin", 0.25, "tsp"], ["salt", 0.25, "tsp"], ["avocado", 0.25, ""], ["cilantro", 1, "tbsp"], ["hotsauce", 1, "tsp"]],
    steps: [
      "Stir the sour cream and half of the lime's juice together. Slice the cabbage very thin.",
      "Pat the cod dry, and rub it with the chili powder, cumin, and salt.",
      "Cook it in the cooking oil in a pan on medium-high heat about 4 minutes on each side, until it flakes easily, and break it in big pieces.",
      "Warm the corn tortillas in a dry pan, 30 seconds on each side.",
      "Fill them with the cabbage, cod, slices of avocado, and cilantro. Top them with the sour cream, hot sauce, and the rest of the lime."
    ]
  },
  {
    id: "garlic-butter-steak", name: "Garlic Butter Steak", meals: ["dinner"], tags: ["fancy", "one pan"], minutes: 20,
    foods: [["beef", 8, "oz"], ["butter", 1.5, "tbsp"], ["garlic", 2, "cloves"], ["oil", 1, "tbsp"]],
    extras: [["salt", 0.5, "tsp"], ["pepper", 0.25, "tsp"], ["thyme", 0.25, "tsp"]],
    steps: [
      "Pat the steak very dry, and season both sides with the salt and black pepper. Crush the garlic with the side of a knife.",
      "Heat the cooking oil in a heavy pan on high heat until it shimmers.",
      "Cook the steak without moving it, about 4 minutes on each side if it's an inch thick.",
      "Turn it down to low. Add the butter, garlic, and thyme, and spoon the melted butter over the steak for a minute.",
      "Let it rest 5 minutes on a plate. Slice it across its lines, and pour the butter over it."
    ]
  },
  {
    id: "pork-chop-apples", name: "Pork Chop With Apples", meals: ["dinner"], tags: ["fancy", "one pan"], minutes: 30,
    foods: [["porkchop", 6, "oz"], ["apple", 1, ""], ["onion", 0.25, ""], ["butter", 1, "tbsp"], ["oil", 1, "tsp"], ["brownsugar", 1, "tsp"]],
    extras: [["thyme", 0.25, "tsp"], ["cinnamon", 0.125, "tsp"], ["salt", 0.25, "tsp"], ["pepper", 0.125, "tsp"]],
    steps: [
      "Slice the apple and onion thin. Pat the pork chop dry, and season it with the thyme, salt, and black pepper.",
      "Cook the pork chop in the cooking oil in a pan on medium-high heat about 5 minutes on each side, until it's browned and done in the middle. Set it on a plate to rest.",
      "Turn it down to medium. Melt the butter in the same pan, and cook the onion 3 minutes.",
      "Add the apple, brown sugar, cinnamon, and 2 tablespoons of water. Cook it about 6 minutes, until the apple is soft.",
      "Put the pork chop back for a minute, and spoon the apples over it."
    ]
  },
  {
    id: "beef-stew", name: "Beef Stew", meals: ["dinner"], tags: ["comforting", "one pan"], minutes: 115,
    foods: [["beef", 6, "oz"], ["potato", 1, ""], ["carrot", 1, ""], ["celery", 0.5, "cups"], ["onion", 0.5, ""], ["garlic", 1, "cloves"], ["broth", 2, "cups"], ["flour", 1, "tbsp"], ["oil", 1, "tbsp"]],
    extras: [["thyme", 0.5, "tsp"], ["salt", 0.25, "tsp"], ["pepper", 0.25, "tsp"]],
    steps: [
      "Cut the beef in one-inch cubes, and toss it with the flour, salt, and black pepper. Chop the onion and garlic.",
      "Brown the beef in the cooking oil in a pot on medium-high heat about 8 minutes, turning it.",
      "Add the onion, and cook 4 minutes. Stir in the garlic for the last 30 seconds.",
      "Pour in the broth and thyme, and scrape up the brown bits. Cover it, and simmer it on low for 1 hour.",
      "Cut the potato, carrot, and celery in bite-sized pieces, and add them. Simmer it 30 minutes more, until the beef comes apart with a fork."
    ]
  },
  {
    id: "mini-meatloaf", name: "Mini Meatloaf", also: ["Meatloaf"], meals: ["dinner"], tags: ["cheap", "comforting"], minutes: 45,
    foods: [["groundbeef", 5, "oz"], ["breadcrumbs", 3, "tbsp"], ["milk", 1, "tbsp"], ["onion", 0.25, ""], ["ketchup", 2, "tbsp"], ["brownsugar", 1, "tsp"]],
    extras: [["garlicpowder", 0.25, "tsp"], ["salt", 0.25, "tsp"], ["pepper", 0.125, "tsp"], ["mustard", 0.5, "tsp"]],
    steps: [
      "Heat the oven to 375°F. Chop the onion very small.",
      "Stir the breadcrumbs and milk together in a bowl, and let them soak 2 minutes.",
      "Mix in the ground beef, onion, garlic powder, salt, black pepper, and half of the ketchup, just until it holds together. Shape it in a small loaf on a baking pan.",
      "Stir the rest of the ketchup with the brown sugar and mustard, and spread it on top.",
      "Bake it 28 to 32 minutes, until no pink is left in the middle. Let it rest 5 minutes before slicing it."
    ]
  },
  {
    id: "chickpea-curry", name: "Chickpea Curry", meals: ["dinner"], tags: ["cheap", "comforting", "Indian"], minutes: 35,
    foods: [["chickpeas", 0.5, "cans"], ["cannedtomatoes", 0.5, "cans"], ["spinach", 1, "cups"], ["onion", 0.5, ""], ["garlic", 2, "cloves"], ["rice", 0.5, "cups"], ["oil", 1, "tbsp"]],
    extras: [["currypowder", 2, "tsp"], ["ginger", 0.5, "tsp"], ["salt", 0.25, "tsp"], ["lime", 0.25, ""], ["cilantro", 1, "tbsp"]],
    steps: [
      "Start the white rice with a cup of water. It takes about 20 minutes, covered, on low heat.",
      "Chop the onion and garlic. Drain the chickpeas.",
      "Cook the onion in the cooking oil in a pan on medium heat about 7 minutes, until it's golden. Stir in the garlic, curry powder, and ginger for a minute.",
      "Add the canned tomatoes with their juice, the chickpeas, the salt, and a quarter of a cup of water. Simmer it about 12 minutes, until it's thick.",
      "Stir in the spinach until it's soft, about a minute.",
      "Serve it over the rice with a squeeze of the lime and the cilantro."
    ]
  },
  {
    id: "sausage-beans-rice", name: "Sausage With Beans And Rice", also: ["Red Beans And Rice"], meals: ["dinner"], tags: ["cheap", "comforting"], minutes: 35,
    foods: [["sausage", 4, "oz"], ["kidneybeans", 0.5, "cans"], ["rice", 0.5, "cups"], ["bellpepper", 0.5, ""], ["celery", 0.5, "cups"], ["onion", 0.25, ""], ["garlic", 1, "cloves"], ["oil", 1, "tsp"]],
    extras: [["paprika", 0.5, "tsp"], ["thyme", 0.25, "tsp"], ["pepper", 0.125, "tsp"], ["hotsauce", 1, "tsp"]],
    steps: [
      "Start the white rice with a cup of water. It takes about 20 minutes, covered, on low heat.",
      "Slice the smoked sausage in coins. Chop the bell pepper, celery, onion, and garlic. Drain the kidney beans.",
      "Brown the sausage in the cooking oil in a pan on medium heat about 6 minutes, until it's hot all the way through, and take it out.",
      "Cook the bell pepper, celery, and onion in the same pan 6 minutes. Stir in the garlic, paprika, thyme, and black pepper for a minute.",
      "Add the beans, sausage, and half a cup of water. Simmer it about 8 minutes, and mash a few of the beans to make it thicker.",
      "Serve it over the rice with the hot sauce."
    ]
  },
  {
    id: "tofu-stir-fry", name: "Tofu Stir Fry", meals: ["dinner"], tags: ["light", "Asian"], minutes: 35,
    foods: [["tofu", 6, "oz"], ["greenbeans", 1, "cups"], ["bellpepper", 0.5, ""], ["rice", 0.5, "cups"], ["soysauce", 1.5, "tbsp"], ["cornstarch", 1, "tbsp"], ["brownsugar", 1, "tsp"], ["garlic", 1, "cloves"], ["oil", 1.5, "tbsp"]],
    extras: [["ginger", 0.5, "tsp"], ["sesameoil", 0.5, "tsp"], ["chives", 1, "tbsp"]],
    steps: [
      "Start the white rice with a cup of water. It takes about 20 minutes, covered, on low heat.",
      "Press the tofu between paper towels for 5 minutes, cut it in cubes, and toss it in the cornstarch.",
      "Slice the bell pepper, trim the green beans, and chop the garlic. Stir the soy sauce, brown sugar, ginger, and 2 tablespoons of water together.",
      "Cook the tofu in 1 tablespoon of the cooking oil in a pan on medium-high heat about 8 minutes, turning it, until it's crisp. Take it out.",
      "Add the rest of the oil, the green beans, bell pepper, and a splash of water. Cook them about 5 minutes, and add the garlic for the last 30 seconds.",
      "Put the tofu back, pour in the sauce, and stir it a minute. Serve it over the rice with the sesame oil and chives."
    ]
  },
  {
    id: "peanut-noodles", name: "Spicy Peanut Noodles", meals: ["dinner", "lunch"], tags: ["cheap", "spicy", "Asian"], minutes: 15,
    foods: [["spaghetti", 3, "oz"], ["peanutbutter", 2, "tbsp"], ["soysauce", 1, "tbsp"], ["hotsauce", 2, "tsp"], ["lime", 0.5, ""], ["brownsugar", 1, "tsp"]],
    extras: [["garlicpowder", 0.25, "tsp"], ["sesameoil", 0.5, "tsp"], ["cucumber", 0.25, ""], ["chives", 1, "tbsp"]],
    steps: [
      "Boil the spaghetti for as long as its box says. Keep half a cup of the water when you drain it.",
      "Stir the peanut butter, soy sauce, hot sauce, brown sugar, garlic powder, sesame oil, and the juice of the lime together in a big bowl.",
      "Stir in the hot water a spoonful at a time, until the sauce is smooth enough to pour.",
      "Toss the noodles in it, and top them with thin strips of the cucumber and the chives."
    ]
  },
  {
    id: "sausage-cabbage-skillet", name: "Sausage And Cabbage Skillet", meals: ["dinner"], tags: ["cheap", "comforting", "one pan"], minutes: 35,
    foods: [["sausage", 4, "oz"], ["potato", 1, ""], ["cabbage", 1.5, "cups"], ["onion", 0.25, ""], ["oil", 1, "tbsp"]],
    extras: [["paprika", 0.25, "tsp"], ["salt", 0.25, "tsp"], ["pepper", 0.125, "tsp"], ["mustard", 1, "tsp"]],
    steps: [
      "Slice the smoked sausage in coins, cut the potato in small cubes, and chop the onion and cabbage.",
      "Brown the sausage in the cooking oil in a big pan on medium heat about 5 minutes, and take it out.",
      "Cook the potato in the same pan with the paprika, salt, and black pepper about 12 minutes, turning it now and then, until it's golden and soft.",
      "Add the onion, cabbage, and 2 tablespoons of water. Cover it 6 minutes, until the cabbage is soft.",
      "Put the sausage back, stir in the mustard, and cook it 2 minutes more, until the sausage is hot all the way through."
    ]
  },
  {
    id: "zucchini-tomato-pasta", name: "Zucchini And Tomato Pasta", meals: ["dinner", "lunch"], tags: ["light", "Italian"], minutes: 25,
    foods: [["macaroni", 3, "oz"], ["zucchini", 1, ""], ["tomato", 2, ""], ["garlic", 2, "cloves"], ["oliveoil", 1.5, "tbsp"]],
    extras: [["salt", 1, "tsp"], ["oregano", 0.25, "tsp"], ["pepperflakes", 0.125, "tsp"], ["parmesan", 2, "tbsp"]],
    steps: [
      "Boil the macaroni in water with half of the salt for as long as its box says. Any short pasta works. Keep half a cup of the water when you drain it.",
      "Slice the zucchini in thin half circles, and chop the tomatoes and garlic.",
      "Cook the zucchini in the olive oil in a pan on medium-high heat about 5 minutes, until it's golden.",
      "Add the garlic, tomatoes, oregano, red pepper flakes, and the rest of the salt. Cook it about 6 minutes, until the tomatoes fall apart.",
      "Toss in the pasta with a splash of the water you kept, and top it with the parmesan."
    ]
  },
  {
    id: "spicy-chicken-tacos", name: "Spicy Chicken Tacos", meals: ["dinner", "lunch"], tags: ["spicy", "one pan", "Mexican"], minutes: 25,
    foods: [["chicken", 5, "oz"], ["corntortilla", 3, ""], ["hotsauce", 1, "tbsp"], ["cabbage", 0.5, "cups"], ["lime", 0.5, ""], ["oil", 1, "tbsp"]],
    extras: [["chilipowder", 1, "tsp"], ["cumin", 0.25, "tsp"], ["garlicpowder", 0.25, "tsp"], ["salt", 0.25, "tsp"], ["sourcream", 1, "tbsp"], ["cilantro", 1, "tbsp"]],
    steps: [
      "Cut the chicken in small pieces, and toss it with the chili powder, cumin, garlic powder, and salt. Slice the cabbage very thin.",
      "Warm the corn tortillas in a dry pan on medium-high heat, 30 seconds on each side, and wrap them in a towel.",
      "Cook the chicken in the cooking oil in the same pan about 7 minutes, until no pink is left.",
      "Take the pan off the heat, and stir in the hot sauce and half of the lime's juice.",
      "Fill the tortillas with the cabbage and chicken. Top them with the sour cream, cilantro, and the rest of the lime."
    ]
  },
  {
    id: "creamy-chicken-mushrooms", name: "Creamy Chicken And Mushrooms", meals: ["dinner"], tags: ["fancy", "comforting", "one pan"], minutes: 30,
    foods: [["chicken", 6, "oz"], ["mushrooms", 4, "oz"], ["milk", 0.5, "cups"], ["flour", 1, "tbsp"], ["butter", 1, "tbsp"], ["oil", 1, "tbsp"], ["garlic", 1, "cloves"]],
    extras: [["thyme", 0.25, "tsp"], ["salt", 0.25, "tsp"], ["pepper", 0.125, "tsp"], ["parmesan", 2, "tbsp"], ["parsley", 1, "tbsp"]],
    steps: [
      "Pat the chicken dry, and season it with the thyme, salt, and black pepper. Slice the mushrooms, and chop the garlic.",
      "Cook the chicken in the cooking oil in a pan on medium-high heat 5 to 6 minutes on each side, until it's golden and cooked through. Take it out.",
      "Turn it down to medium. Melt the butter, and cook the mushrooms about 6 minutes, until they're browned. Add the garlic for the last minute.",
      "Stir in the flour for a minute. Pour in the milk a little at a time, stirring, and let it bubble 2 minutes, until it's thick.",
      "Stir in the parmesan, put the chicken back in the sauce for a minute, and top it with the parsley."
    ]
  },
  {
    id: "bbq-chicken-sandwich", name: "BBQ Chicken Sandwich", also: ["Pulled Chicken Sandwich"], meals: ["dinner", "lunch"], tags: ["comforting", "one pan"], minutes: 30,
    foods: [["chicken", 5, "oz"], ["bbqsauce", 3, "tbsp"], ["bun", 1, ""], ["cabbage", 0.5, "cups"], ["mayonnaise", 1, "tbsp"]],
    extras: [["garlicpowder", 0.25, "tsp"], ["salt", 0.125, "tsp"], ["pepper", 0.125, "tsp"]],
    steps: [
      "Put the chicken in a small pot, cover it with water, and bring it to a simmer. Cook it about 14 minutes, until it's done all the way through.",
      "While it cooks, slice the cabbage very thin, and mix it with the mayonnaise, salt, and black pepper.",
      "Drain the chicken, and pull it apart with two forks.",
      "Put it back in the pot with the BBQ sauce and garlic powder, and warm it on low heat about 3 minutes.",
      "Pile the chicken in the bun, with the cabbage on top."
    ]
  },
  {
    id: "mashed-potatoes", name: "Mashed Potatoes", meals: ["side"], tags: ["cheap", "comforting", "one pan"], minutes: 25,
    foods: [["potato", 1, ""], ["butter", 1, "tbsp"], ["milk", 2, "tbsp"]],
    extras: [["salt", 0.25, "tsp"], ["garlicpowder", 0.125, "tsp"], ["pepper", 0.125, "tsp"], ["chives", 1, "tbsp"]],
    steps: [
      "Peel the potato, and cut it in even chunks.",
      "Cover it with cold water in a pot, bring it to a boil, and cook it about 14 minutes, until a fork goes in easily.",
      "Drain it, and put it back in the hot pot for a minute to dry.",
      "Mash it with the butter, then stir in the milk, salt, garlic powder, and black pepper.",
      "Top it with the chives."
    ]
  },
  {
    id: "roasted-broccoli", name: "Roasted Broccoli With Garlic", meals: ["side"], tags: ["cheap", "light", "one pan"], minutes: 25,
    foods: [["broccoli", 1.5, "cups"], ["oliveoil", 1, "tbsp"], ["garlic", 2, "cloves"]],
    extras: [["salt", 0.25, "tsp"], ["pepper", 0.125, "tsp"], ["lemon", 0.25, ""], ["parmesan", 1, "tbsp"]],
    steps: [
      "Heat the oven to 425°F. Slice the garlic thin.",
      "Toss the broccoli with the olive oil, salt, and black pepper on a baking pan, and spread it out.",
      "Bake it 10 minutes. Stir in the garlic, and bake it 6 to 8 minutes more, until the edges are brown and crisp.",
      "Finish it with a squeeze of the lemon and the parmesan."
    ]
  },
  {
    id: "garlic-green-beans", name: "Garlic Green Beans", meals: ["side"], tags: ["cheap", "light", "one pan"], minutes: 15,
    foods: [["greenbeans", 1.5, "cups"], ["butter", 1, "tbsp"], ["garlic", 2, "cloves"]],
    extras: [["salt", 0.25, "tsp"], ["pepper", 0.125, "tsp"], ["lemon", 0.25, ""], ["almonds", 1, "tbsp"]],
    steps: [
      "Trim the ends off the green beans, and chop the garlic.",
      "Put them in a pan with a quarter of a cup of water. Cover it, and cook them on medium-high heat 4 minutes.",
      "Take the lid off, and let the water cook away.",
      "Add the butter, garlic, salt, and black pepper. Cook it about 2 minutes, stirring, until the garlic smells good.",
      "Top it with a squeeze of the lemon and the almonds."
    ]
  },
  {
    id: "coleslaw", name: "Coleslaw", meals: ["side"], tags: ["cheap", "light", "no cook"], minutes: 10, wait: 30,
    foods: [["cabbage", 1.5, "cups"], ["carrot", 0.5, ""], ["mayonnaise", 2, "tbsp"], ["vinegar", 1, "tsp"], ["sugar", 1, "tsp"]],
    extras: [["salt", 0.125, "tsp"], ["pepper", 0.125, "tsp"]],
    steps: [
      "Slice the cabbage very thin, and grate the carrot.",
      "Stir the mayonnaise, vinegar, sugar, salt, and black pepper together in a bowl.",
      "Toss the cabbage and carrot in it.",
      "Leave it in the fridge at least 30 minutes, and stir it again."
    ]
  },
  {
    id: "roasted-sweet-potato", name: "Roasted Sweet Potato", meals: ["side"], tags: ["cheap", "light", "one pan"], minutes: 35,
    foods: [["sweetpotato", 1, ""], ["oil", 1, "tbsp"]],
    extras: [["paprika", 0.25, "tsp"], ["cinnamon", 0.125, "tsp"], ["salt", 0.25, "tsp"]],
    steps: [
      "Heat the oven to 425°F. Scrub the sweet potato, and cut it in small cubes. The skin can stay on.",
      "Toss it with the cooking oil, paprika, cinnamon, and salt on a baking pan, and spread it out.",
      "Bake it about 25 minutes, turning it halfway, until it's soft with brown edges."
    ]
  },
  {
    id: "cucumber-salad", name: "Cucumber Salad", meals: ["side"], tags: ["cheap", "light", "no cook"], minutes: 10,
    foods: [["cucumber", 1, ""], ["onion", 0.25, ""], ["vinegar", 2, "tbsp"], ["sugar", 1, "tsp"]],
    extras: [["salt", 0.25, "tsp"], ["pepper", 0.125, "tsp"], ["chives", 1, "tbsp"]],
    steps: [
      "Slice the cucumber and onion as thin as you can.",
      "Stir the vinegar, sugar, salt, and black pepper together until the sugar is gone.",
      "Toss everything together with the chives, and let it sit 5 minutes. It's eaten cold."
    ]
  },
  {
    id: "garden-salad", name: "Garden Salad", also: ["Side Salad"], meals: ["side", "lunch"], tags: ["light", "no cook"], minutes: 10,
    foods: [["lettuce", 2, "cups"], ["tomato", 0.5, ""], ["cucumber", 0.25, ""], ["carrot", 0.5, ""], ["oliveoil", 1, "tbsp"], ["vinegar", 2, "tsp"]],
    extras: [["mustard", 0.5, "tsp"], ["salt", 0.125, "tsp"], ["pepper", 0.125, "tsp"], ["feta", 2, "tbsp"]],
    steps: [
      "Tear the lettuce, chop the tomato, slice the cucumber, and grate the carrot.",
      "Shake the olive oil, vinegar, mustard, salt, and black pepper in a small jar until it's mixed.",
      "Toss it all together right before you eat, so it stays crisp, and top it with the feta."
    ]
  },
  {
    id: "stovetop-popcorn", name: "Stovetop Popcorn", meals: ["snack"], tags: ["cheap", "one pan"], minutes: 10,
    foods: [["popcorn", 0.25, "cups"], ["oil", 1, "tbsp"]],
    extras: [["salt", 0.25, "tsp"], ["butter", 1, "tbsp"]],
    steps: [
      "Put the cooking oil and 3 popcorn kernels in a big pot with a lid, on medium-high heat.",
      "When those pop, take the pot off the heat, add the rest of the kernels, and wait 30 seconds, so they all heat evenly.",
      "Put it back on the heat with the lid open just a crack, and shake it now and then.",
      "Take it off when there are 2 seconds between pops, and pour it in a bowl.",
      "Toss it with the salt and the butter, melted."
    ]
  },
  {
    id: "guacamole-chips", name: "Guacamole And Chips", also: ["Guacamole"], meals: ["snack"], tags: ["cheap", "no cook", "Mexican"], minutes: 10,
    foods: [["avocado", 1, ""], ["lime", 0.5, ""], ["tortillachips", 2, "oz"]],
    extras: [["onion", 0.25, ""], ["tomato", 0.25, ""], ["cilantro", 1, "tbsp"], ["salt", 0.25, "tsp"], ["hotsauce", 1, "tsp"]],
    steps: [
      "Chop the onion, tomato, and cilantro small.",
      "Mash the avocado with the juice of the lime and the salt, as smooth or as chunky as you like.",
      "Stir in the onion, tomato, cilantro, and hot sauce.",
      "Dip the tortilla chips in it."
    ]
  },
  {
    id: "apple-peanut-butter", name: "Apple Slices With Peanut Butter", also: ["Apple And Peanut Butter"], meals: ["snack"], tags: ["cheap", "light", "no cook"], minutes: 5,
    foods: [["apple", 1, ""], ["peanutbutter", 2, "tbsp"]],
    extras: [["cinnamon", 0.125, "tsp"], ["raisins", 1, "tbsp"], ["oats", 1, "tbsp"]],
    steps: [
      "Cut the apple in thin slices, and lay them on a plate.",
      "Warm the peanut butter in the microwave about 15 seconds, so it pours, and drizzle it over them.",
      "Top it with the cinnamon, raisins, and oats."
    ]
  },
  {
    id: "nachos", name: "Nachos", meals: ["snack", "lunch"], tags: ["cheap", "comforting", "one pan", "Mexican"], minutes: 15,
    foods: [["tortillachips", 3, "oz"], ["cheese", 0.5, "cups"], ["blackbeans", 0.25, "cups"]],
    extras: [["salsa", 2, "tbsp"], ["sourcream", 1, "tbsp"], ["tomato", 0.25, ""], ["avocado", 0.25, ""], ["hotsauce", 1, "tsp"]],
    steps: [
      "Heat the oven to 400°F. Drain the black beans.",
      "Spread the tortilla chips on a baking pan, and scatter the black beans and shredded cheese over them.",
      "Bake them about 6 minutes, until the cheese is melted.",
      "Top them with the salsa, sour cream, chopped tomato and avocado, and hot sauce."
    ]
  },
  {
    id: "chocolate-mug-cake", name: "Chocolate Mug Cake", meals: ["dessert", "snack"], tags: ["cheap", "comforting"], minutes: 10,
    foods: [["flour", 3, "tbsp"], ["sugar", 2, "tbsp"], ["cocoa", 1.5, "tbsp"], ["bakingpowder", 0.25, "tsp"], ["milk", 3, "tbsp"], ["oil", 1, "tbsp"]],
    extras: [["salt", 0.125, "tsp"], ["vanilla", 0.125, "tsp"], ["chocolatechips", 1, "tbsp"]],
    steps: [
      "Stir the flour, sugar, cocoa powder, baking powder, and salt together in a big mug.",
      "Add the milk, cooking oil, and vanilla extract, and stir until it's smooth. Check the bottom for dry flour.",
      "Push the chocolate chips in the middle.",
      "Microwave it 60 to 80 seconds, until the top is dry and springs back.",
      "Let it sit 2 minutes. It's very hot in the middle."
    ]
  },
  {
    id: "chocolate-chip-cookies", name: "Chocolate Chip Cookies", meals: ["dessert", "snack"], tags: ["comforting"], minutes: 30,
    foods: [["flour", 0.333, "cups"], ["butter", 2, "tbsp"], ["brownsugar", 2, "tbsp"], ["sugar", 1, "tbsp"], ["milk", 1, "tbsp"], ["bakingpowder", 0.25, "tsp"], ["chocolatechips", 3, "tbsp"]],
    extras: [["salt", 0.125, "tsp"], ["vanilla", 0.25, "tsp"], ["walnuts", 1, "tbsp"]],
    steps: [
      "Heat the oven to 350°F, and line a baking pan with parchment paper.",
      "Mash the butter, soft but not melted, with the brown sugar and sugar until it's fluffy. Stir in the milk and vanilla extract.",
      "Stir in the flour, baking powder, and salt, just until no dry flour is left. Fold in the chocolate chips and walnuts.",
      "Roll it in balls, about 2 tablespoons each, and set them well apart on the pan.",
      "Bake them 10 to 12 minutes, until the edges are golden and the middles still look soft.",
      "Leave them on the pan 5 minutes, and they'll firm up."
    ]
  },
  {
    id: "apple-crisp", name: "Apple Crisp", meals: ["dessert"], tags: ["cheap", "comforting"], minutes: 45,
    foods: [["apple", 1, ""], ["oats", 0.25, "cups"], ["flour", 1, "tbsp"], ["brownsugar", 1.5, "tbsp"], ["butter", 1, "tbsp"]],
    extras: [["cinnamon", 0.25, "tsp"], ["salt", 0.125, "tsp"], ["walnuts", 1, "tbsp"]],
    steps: [
      "Heat the oven to 375°F. Slice the apple thin, and put it in a small baking dish with the cinnamon.",
      "Rub the oats, flour, brown sugar, butter, and salt together with your fingers until it's crumbly. Stir in the walnuts.",
      "Spread it over the apple.",
      "Bake it 28 to 32 minutes, until the top is golden and the apple bubbles at the edges.",
      "Let it cool 5 minutes. It's good with a spoonful of yogurt or ice cream."
    ]
  },
  {
    id: "banana-ice-cream", name: "Banana Ice Cream", meals: ["dessert", "snack"], tags: ["cheap", "light", "no cook"], minutes: 10, wait: 120,
    foods: [["banana", 2, ""]],
    extras: [["cocoa", 1, "tbsp"], ["peanutbutter", 1, "tbsp"], ["vanilla", 0.125, "tsp"]],
    steps: [
      "Slice the bananas, lay the slices on a plate, and freeze them at least 2 hours.",
      "Blend them about 3 minutes, scraping down the sides, until it's thick and smooth. A spoonful of water helps if the blender sticks.",
      "Blend in the cocoa powder, peanut butter, or vanilla extract, whichever you like.",
      "Eat it right away while it's soft, or freeze it a little longer for scoops."
    ]
  },
  {
    id: "chocolate-strawberries", name: "Chocolate Covered Strawberries", meals: ["dessert", "snack"], tags: ["fancy"], minutes: 15, wait: 30,
    foods: [["strawberries", 1, "cups"], ["chocolatechips", 0.25, "cups"], ["oil", 0.5, "tsp"]],
    extras: [["salt", 0.125, "tsp"], ["walnuts", 1, "tbsp"]],
    steps: [
      "Wash the strawberries, and dry them very well. Any water makes the chocolate clump.",
      "Microwave the chocolate chips with the cooking oil 30 seconds at a time, stirring each time, until it's smooth.",
      "Dip each strawberry, let the extra drip off, and set it on parchment paper. Sprinkle on the salt and chopped walnuts before it sets.",
      "Leave them in the fridge 30 minutes, until the chocolate is firm."
    ]
  },
  {
    id: "berry-crepes", name: "Crepes With Berries", meals: ["breakfast", "dessert"], tags: ["fancy"], minutes: 25,
    foods: [["flour", 0.333, "cups"], ["egg", 1, ""], ["milk", 0.5, "cups"], ["butter", 1, "tbsp"], ["berries", 0.5, "cups"]],
    extras: [["sugar", 1, "tsp"], ["salt", 0.125, "tsp"], ["vanilla", 0.125, "tsp"], ["honey", 1, "tsp"]],
    steps: [
      "Melt half of the butter, and beat it with the egg, milk, sugar, salt, and vanilla extract. Beat in the flour until it's smooth. It should be as thin as cream.",
      "Let it sit 5 minutes. Warm a pan on medium heat with a little of the rest of the butter.",
      "Pour in about 3 tablespoons, and tilt the pan right away so it runs thin all the way around.",
      "Cook it about a minute, until the edges lift, and flip it for 30 seconds. Do the rest the same way.",
      "Fold the crepes over the berries, and drizzle them with the honey."
    ]
  },
  {
    id: "peanut-butter-banana-toast", name: "Peanut Butter Banana Toast", meals: ["breakfast", "snack"], tags: ["cheap"], minutes: 5,
    foods: [["bread", 2, "slices"], ["peanutbutter", 2, "tbsp"], ["banana", 0.5, ""]],
    extras: [["cinnamon", 0.125, "tsp"], ["maplesyrup", 1, "tsp"]],
    steps: [
      "Toast the bread.",
      "Spread the peanut butter on it while it's warm.",
      "Slice the banana on top, and finish it with the cinnamon and maple syrup."
    ]
  },
  {
    id: "tofu-scramble", name: "Tofu Scramble", meals: ["breakfast", "lunch"], tags: ["light", "one pan"], minutes: 20,
    foods: [["tofu", 6, "oz"], ["bellpepper", 0.5, ""], ["onion", 0.25, ""], ["spinach", 1, "cups"], ["oil", 1, "tbsp"]],
    extras: [["currypowder", 0.25, "tsp"], ["garlicpowder", 0.25, "tsp"], ["paprika", 0.25, "tsp"], ["salt", 0.25, "tsp"], ["salsa", 2, "tbsp"]],
    steps: [
      "Press the tofu between paper towels, and crumble it with your hands. Chop the bell pepper and onion.",
      "Cook the bell pepper and onion in the cooking oil in a pan on medium heat about 5 minutes, until they're soft.",
      "Add the tofu, curry powder, garlic powder, paprika, and salt. Cook it about 6 minutes, stirring now and then, until it's hot and starting to brown.",
      "Stir in the spinach until it's soft, about a minute.",
      "Top it with the salsa."
    ]
  },
  {
    id: "spicy-breakfast-potatoes", name: "Spicy Breakfast Potatoes", meals: ["breakfast", "side"], tags: ["cheap", "spicy", "one pan"], minutes: 25,
    foods: [["potato", 1, ""], ["onion", 0.25, ""], ["bellpepper", 0.5, ""], ["hotsauce", 2, "tsp"], ["oil", 1.5, "tbsp"]],
    extras: [["paprika", 0.5, "tsp"], ["garlicpowder", 0.25, "tsp"], ["salt", 0.25, "tsp"], ["pepper", 0.125, "tsp"]],
    steps: [
      "Cut the potato in small cubes, about half an inch, and pat them dry. Chop the onion and bell pepper.",
      "Cook the potato in the cooking oil in a pan on medium-high heat about 12 minutes, turning it every few minutes, until it's golden and soft.",
      "Add the onion, bell pepper, paprika, garlic powder, salt, and black pepper, and cook 5 minutes more.",
      "Take it off the heat, and toss it with the hot sauce."
    ]
  },
  {
    id: "caprese-salad", name: "Caprese Salad", meals: ["side", "lunch"], tags: ["fancy", "light", "no cook", "Italian"], minutes: 10,
    foods: [["tomato", 1, ""], ["freshmozzarella", 3, "oz"], ["basil", 2, "tbsp"], ["oliveoil", 1, "tbsp"]],
    extras: [["salt", 0.125, "tsp"], ["pepper", 0.125, "tsp"], ["vinegar", 1, "tsp"]],
    steps: [
      "Slice the tomato and fresh mozzarella about a quarter of an inch thick.",
      "Lay them on a plate, taking turns, with the basil between them.",
      "Drizzle them with the olive oil and vinegar, and sprinkle on the salt and black pepper."
    ]
  },
  {
    id: "buffalo-chicken-wrap", name: "Buffalo Chicken Wrap", meals: ["lunch", "dinner"], tags: ["spicy", "one pan"], minutes: 20,
    foods: [["chicken", 5, "oz"], ["hotsauce", 1.5, "tbsp"], ["butter", 0.5, "tbsp"], ["tortilla", 1, ""], ["lettuce", 0.5, "cups"], ["oil", 1, "tsp"]],
    extras: [["garlicpowder", 0.25, "tsp"], ["salt", 0.125, "tsp"], ["celery", 0.25, "cups"], ["sourcream", 1, "tbsp"]],
    steps: [
      "Cut the chicken in thin strips, and season it with the garlic powder and salt. Slice the celery thin.",
      "Warm the tortilla in a dry pan on medium heat, 20 seconds on each side, and set it on a plate.",
      "Cook the chicken in the cooking oil in the same pan on medium-high heat about 7 minutes, until no pink is left.",
      "Take it off the heat, and stir in the butter and hot sauce until the chicken is coated.",
      "Fill the tortilla with the lettuce, celery, chicken, and sour cream. Fold in the sides, and roll it up."
    ]
  },
  {
    id: "spicy-roasted-chickpeas", name: "Spicy Roasted Chickpeas", meals: ["snack", "side"], tags: ["cheap", "light", "spicy", "one pan"], minutes: 40,
    foods: [["chickpeas", 0.5, "cans"], ["oil", 1, "tbsp"], ["hotsauce", 2, "tsp"]],
    extras: [["paprika", 0.25, "tsp"], ["garlicpowder", 0.25, "tsp"], ["salt", 0.25, "tsp"]],
    steps: [
      "Heat the oven to 400°F. Drain the chickpeas, and dry them very well with a towel. Dry ones get crisp.",
      "Toss them with the cooking oil and salt on a baking pan, and spread them out.",
      "Bake them 20 minutes, and shake the pan.",
      "Toss them with the hot sauce, paprika, and garlic powder, and bake them 8 to 10 minutes more, until they're crisp."
    ]
  },
  {
    id: "roasted-asparagus", name: "Roasted Asparagus With Parmesan", also: ["Parmesan Asparagus"], meals: ["side"], tags: ["fancy", "light", "one pan"], minutes: 20,
    foods: [["asparagus", 5, "oz"], ["oliveoil", 1, "tbsp"], ["parmesan", 2, "tbsp"]],
    extras: [["salt", 0.125, "tsp"], ["pepper", 0.125, "tsp"], ["garlic", 1, "cloves"], ["lemon", 0.25, ""]],
    steps: [
      "Heat the oven to 425°F. Snap the tough ends off the asparagus, and chop the garlic.",
      "Toss the asparagus with the olive oil, garlic, salt, and black pepper on a baking pan, in one layer.",
      "Bake it 10 to 12 minutes, until it's soft with brown tips.",
      "Top it with the parmesan while it's hot, and squeeze the lemon over it."
    ]
  },
  {
    id: "chocolate-avocado-pudding", name: "Chocolate Avocado Pudding", meals: ["dessert", "snack"], tags: ["no cook"], minutes: 10,
    foods: [["avocado", 1, ""], ["cocoa", 2, "tbsp"], ["maplesyrup", 2, "tbsp"]],
    extras: [["vanilla", 0.25, "tsp"], ["salt", 0.125, "tsp"], ["strawberries", 0.25, "cups"]],
    steps: [
      "Scoop the avocado in a blender. It should be soft and ripe.",
      "Add the cocoa powder, maple syrup, vanilla extract, salt, and a tablespoon of water.",
      "Blend it about 2 minutes, scraping down the sides, until it's smooth.",
      "Eat it right away with slices of the strawberries, or keep it in the fridge until you want it cold."
    ]
  },
  {
    id: "cinnamon-baked-apple", name: "Cinnamon Baked Apple", meals: ["dessert", "snack"], tags: ["cheap", "comforting", "light"], minutes: 45,
    foods: [["apple", 1, ""], ["oats", 2, "tbsp"], ["brownsugar", 1, "tbsp"], ["oil", 1, "tsp"]],
    extras: [["cinnamon", 0.5, "tsp"], ["salt", 0.125, "tsp"], ["raisins", 1, "tbsp"], ["walnuts", 1, "tbsp"]],
    steps: [
      "Heat the oven to 375°F. Cut out the apple's core from the top, but leave the bottom in, so it holds the filling.",
      "Stir the oats, brown sugar, cooking oil, cinnamon, salt, raisins, and walnuts together, and pack it in the apple.",
      "Set it in a small baking dish with a quarter of a cup of water around it.",
      "Bake it 30 to 35 minutes, until a fork goes in easily, and spoon the juice over it."
    ]
  },
  {
    id: "banana-oat-cookies", name: "Banana Oat Cookies", meals: ["dessert", "snack", "breakfast"], tags: ["cheap", "light"], minutes: 25,
    foods: [["banana", 1, ""], ["oats", 0.5, "cups"], ["peanutbutter", 1, "tbsp"]],
    extras: [["cinnamon", 0.25, "tsp"], ["raisins", 1, "tbsp"], ["salt", 0.125, "tsp"]],
    steps: [
      "Heat the oven to 350°F, and line a baking pan with parchment paper.",
      "Mash the banana very smooth, and stir in the peanut butter.",
      "Stir in the oats, cinnamon, salt, and raisins, and let it sit 3 minutes.",
      "Drop it on the pan in spoonfuls, and press them flat. They keep their shape as they bake.",
      "Bake them 12 to 14 minutes, until the edges are golden. They're soft and chewy."
    ]
  }
]);

// What a recipe's steps say it's made with, besides a stove
const GEAR = { oven: /\boven\b/i, microwave: /\bmicrowave\b/i, blender: /\bblend/i };

// What's worked out from a recipe: { tags (its own, with quick, easy, vegetarian, and vegan), gear (of GEAR), allergens (of its foods; extras: of what's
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
    gear: Object.keys(GEAR).filter(one => recipe.steps.some(step => GEAR[one].test(step))),
    allergens: ALLERGENS.filter(one => inFoods.has(one)), extras: ALLERGENS.filter(one => inExtras.has(one) && !inFoods.has(one)),
    heat: [...new Set(meats)].map(meat => HEAT[meat]).filter(Boolean).join(" ")
  };
}
