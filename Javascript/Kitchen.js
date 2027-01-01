// Kitchen: the budget's recipes, Pantry, meals, and foods (kitchenData, kept and checked by Process Budget.js's THE
// KITCHEN), worked with on every signed-in budget page, and on the Quick Calendar page from its icon's answer:
//   - Foods by name: a name, one of a food's other names (its row in the foods list), and a plural ("eggs" and "egg") are
//     one food (foodKey)
//   - Units: grams, ounces, pounds, and the rest of mass go together, cups, spoons, liters, and the rest of volume, and a
//     count (blank, each, dozen); any other unit only with itself (unitOf)
//   - The Pantry against the meals: the meals from today on (after the last day that already came out of it) use it up in
//     order, and a day whose meals it doesn't have enough for is short (walk), which glows red on Home while this
//     device's switch is on (Settings' Kitchen Settings card)
//   - Several of a food: the Pantry can have a name more than once (brands, sizes, expiration days), each with a label;
//     they're one food to everything else here (labelRows, lowFoods, take)
//   - Barcodes: each food in the list can have several, each with how much is in one (foodByCode), and a scan puts its food in
//     the Pantry (scanned). Scan.js has the camera and its windows, and Barcodes.js reads the numbers.
//   - Expirations: a food near its day, or past it, glows orange in the Pantry, its day glows on Home, and it goes on the
//     Shopping list, each with a switch there too (dayNeeds, expiringToBuy)
//   - A meal's day: with Use Meals From The Pantry on (this device), its foods come out of the Pantry (useMeals)
//   - Every change runs like any change to the budget (runBudgetAction), and Home's Undo (and the Kitchen tab's, the same
//     steps) can take it back
// Kitchen UI.js has the windows, and Recipes Page.js the page.

window.Kitchen = (() => {
  "use strict";

  const MEALS_ID = "meals";          // The Meals fractal's id on the calendar (Fractals.js)
  const SETTINGS_KEY = "prismal_kitchen"; // This device's Kitchen settings (kept through a sign-out: Layout.js DEVICE_SETTINGS)
  const SETTING_NAMES = ["glowDays", "glowRecipes", "glowPantry", "glowExpiring", "useMeals", "askUsed", "listLow", "listMeals", "listExpiring"];
  const EXPIRES_SOON_DAYS = 7;       // The Pantry marks a food this many days before it expires
  const EXPIRES_AHEAD_DAYS = 3;      // Its reminder comes this many days before, and again on the day
  const WALK_AHEAD_DAYS = 120;       // The fewest days the Pantry is walked ahead (more when a later day is asked about)
  const COUNTED_DAYS = 7;            // A meal this many days back still puts its foods back in the Pantry, or takes them out
  const KITCHEN_FULL = "Your recipes, Pantry, and meals are full (about 1.9 MB together). Delete some, or make some notes shorter, first.";

  // =====================================================================
  // #region THE KITCHEN'S DATA
  // =====================================================================

  let given = null;  // The Quick Calendar page's kitchen (from its icon's answer), which has no budget
  let version = 0;   // Moves on with every change, so what's worked out from the kitchen is worked out again
  let kept = { version: -1 };

  // The kitchen this page has: the budget's, or the Quick Calendar page's (an empty one until either is in)
  let empty = null;
  const data = () => given || (typeof kitchenData !== "undefined" && kitchenData) || (empty = empty || emptyKitchen());

  // The Quick Calendar page's kitchen, as its icon's answer has it (checked like a load's), with the meals the icon queued
  // that haven't joined the budget yet (waiting: [meals, each with its id "waiting" and its number, and waiting: its number])
  function useData(stored, waiting = []) {
    const kept = stored && typeof stored === "object" ? stored : {};
    given = normalizeApiKitchen({ ...kept, meals: [...(Array.isArray(kept.meals) ? kept.meals : []), ...waiting] });
    changed();
  }

  // Is this a meal a Quick Calendar icon queued that hasn't joined the budget yet (on the Quick Calendar page)?
  const isWaiting = (meal) => !!given && String(meal.id).startsWith("waiting");

  // Something in the kitchen (or the day) changed: work it out again the next time it's asked. A budget change that says
  // which of its tables changed (processBudgetAction's) counts only when the kitchen is one of them, so the Pantry's walk
  // isn't done again for a change elsewhere in the budget; nor for one to the Lists page's lists alone, which it doesn't
  // read (kitchenParts says which of the kitchen's lists changed; usedThrough, which it also reads, is checked by index).
  function changed(event) {
    const detail = event && event.detail;
    const tables = detail && detail.tables;
    if (tables && !tables.has("kitchen")) return;
    if (tables && detail.kitchenParts && [...detail.kitchenParts].every(part => part === "lists")) return;
    version++;
  }
  document.addEventListener("budget:updated", changed);

  // What's worked out once per change (and again for another kitchen: the budget's once it's in, or one an Undo put back):
  // the foods' names (name, other names -> the food's key), each name's food (foodKey), the Pantry as amounts (stock), the
  // Pantry's walk, the days its foods expire (expires), its rows' labels (labels), the foods that are low (low), and each
  // barcode's food (codes)
  function index() {
    const source = data();
    if (kept.version === version && kept.source === source && kept.usedThrough === source.usedThrough) return kept;
    const keys = new Map();
    const foods = source.foods;
    for (const row of foods) {
      const key = nameKey(row[0]);
      if (key && !keys.has(key)) keys.set(key, key);
    }
    for (const row of foods) {
      for (const alias of row[2] || []) {
        const key = nameKey(alias);
        if (key && !keys.has(key)) keys.set(key, nameKey(row[0]));
      }
    }
    kept = { version, source, usedThrough: source.usedThrough, keys, foodKeys: new Map(), stock: null, walk: null, expires: null, labels: null, low: null, codes: null };
    return kept;
  }

  const recipeById = (id) => data().recipes.find(recipe => recipe.id === id) || null;

  // (One collator for every comparison: localeCompare with options makes one each time it's called, which held up each
  // key typed in the recipes' search)
  const TITLE_ORDER = new Intl.Collator(undefined, { sensitivity: "base" });

  // Recipes in order by title
  function recipesInOrder() {
    return [...data().recipes].sort((a, b) => TITLE_ORDER.compare(a.title, b.title));
  }

  // What a meal shows: its own title, foods, and notes, or (while it follows one) its recipe's as the recipe is now, and
  // its Amount (its own, even while it follows a recipe). { title, foods, notes, recipe (the recipe it follows, or
  // null), amount }
  function mealView(meal) {
    const recipe = meal.recipe ? recipeById(meal.recipe) : null;
    const from = recipe || meal;
    return { title: from.title || "Meal", foods: from.foods || [], notes: from.notes || "", recipe, amount: mealAmount(meal) };
  }

  // A meal's Amount: how many times its foods (its recipe's) it makes, like 3 for three servings in one meal (1 unless
  // it's kept with another)
  const mealAmount = (meal) => (typeof meal.amount === "number" && meal.amount > 0 && meal.amount <= LIMITS.mealAmount ? meal.amount : 1);

  // The foods a meal uses from the Pantry: each food's amount times the meal's Amount (a food without an amount, as it is)
  function mealFoods(meal, foods = mealView(meal).foods) {
    const times = mealAmount(meal);
    return times === 1 ? foods : foods.map(food => (typeof food[1] === "number" ? [food[0], Math.round(food[1] * times * 1000) / 1000, food[2]] : food));
  }

  // A meal's title as the calendar shows it: with its Amount after it, like "Pancakes ×3", when it isn't 1 (view: its
  // mealView, when the caller has it already)
  function mealTitle(meal, view = mealView(meal)) {
    return view.amount === 1 ? view.title : `${view.title} ×${view.amount}`;
  }

  // A meal's days, the way Dates.js's Repeats reads them: a repeating one's from day, and its days of their own (own:
  // deleted, an entry of its own now, or the day as it is: { start })
  const mealDays = (meal) => ({
    start: meal.start, end: meal.start, repeat: meal.repeat || null, until: meal.until || null, skip: meal.skip || [],
    ...(meal.repeat && meal.from ? { from: meal.from } : {}),
    ...(meal.repeat && meal.own ? { own: Object.fromEntries(Object.entries(meal.own).map(([day, kept]) => [day, kept.deleted || kept.moved ? kept : { start: kept.start, end: kept.start }])) } : {})
  });

  // A repeating meal's day changed by itself, as a meal: its own title, foods, and notes (or the recipe it follows), on its
  // day, with ownDay (the day it would have landed)
  function ownMeal(meal, day) {
    const kept = meal.own[day];
    const shown = { id: meal.id, start: kept.start, repeat: meal.repeat, ownDay: day, ...(meal.waiting ? { waiting: meal.waiting } : {}), ...(typeof kept.amount === "number" ? { amount: kept.amount } : {}), ...(kept.okay ? { okay: kept.okay } : {}), ...(meal.took ? { took: meal.took } : {}) };
    if (kept.recipe && recipeById(kept.recipe)) shown.recipe = kept.recipe;
    else Object.assign(shown, { title: kept.title || "Meal", foods: kept.foods || [], notes: kept.notes || "" });
    return shown;
  }

  // The foods a meal is marked OK without on a day (their names): its day's own list when it has one (okayDays, a repeating
  // meal's), or else the meal's. A food marked OK still comes out of the Pantry as far as there's any, but running short of
  // it isn't a shortage: no red day, no reminder, and nothing on the Shopping list.
  const okayOf = (meal, day) => (meal.okayDays && meal.okayDays[day]) || meal.okay || [];

  // What a meal took from the Pantry on a day (its rows: takeOut), or null when its foods haven't come out
  const tookOn = (meal, day) => (meal.repeat ? (meal.took || {})[meal.ownDay || day] : meal.took) || null;

  // Every meal on the days from one through another (YYYY-MM-DD), in order: [{ meal, day }] (one day's in the meals' order;
  // a repeating meal's day of its own is that day's, ownMeal). meals: the budget's, or as they'd be with a change (mealNeeds)
  function mealsBetween(from, to, meals = data().meals) {
    const list = [];
    meals.forEach((meal, order) => {
      for (const { day, event } of Repeats.occurrences(mealDays(meal), from, to)) list.push({ meal: event.ownDay ? ownMeal(meal, event.ownDay) : meal, day, order });
    });
    return list.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.order - b.order));
  }

  //#endregion

  // =====================================================================
  // #region FOODS AND UNITS
  // =====================================================================

  // Each unit people write, by the kind of amount it is and how many of that kind's smallest unit it is (grams,
  // milliliters, or one)
  const UNITS = new Map();
  const units = (group, factor, names) => names.forEach(name => UNITS.set(name, { group, factor }));
  units("mass", 1, ["g", "gs", "gram", "grams", "gr", "grs"]);
  units("mass", 1000, ["kg", "kgs", "kilo", "kilos", "kilogram", "kilograms"]);
  units("mass", 0.001, ["mg", "mgs", "milligram", "milligrams"]);
  units("mass", 28.349523125, ["oz", "ozs", "ounce", "ounces"]);
  units("mass", 453.59237, ["lb", "lbs", "pound", "pounds"]);
  units("volume", 1, ["ml", "mls", "milliliter", "milliliters", "millilitre", "millilitres", "cc"]);
  units("volume", 1000, ["l", "ls", "liter", "liters", "litre", "litres", "ltr"]);
  units("volume", 4.92892159375, ["tsp", "tsps", "teaspoon", "teaspoons"]);
  units("volume", 14.78676478125, ["tbsp", "tbsps", "tbs", "tablespoon", "tablespoons"]);
  units("volume", 29.5735295625, ["fl oz", "floz", "fluid ounce", "fluid ounces", "fl ounce", "fl ounces", "fluid oz"]);
  units("volume", 236.5882365, ["c", "cup", "cups"]);
  units("volume", 473.176473, ["pt", "pts", "pint", "pints"]);
  units("volume", 946.352946, ["qt", "qts", "quart", "quarts"]);
  units("volume", 3785.411784, ["gal", "gals", "gallon", "gallons"]);
  units("count", 1, ["", "each", "ea", "count", "ct", "item", "items", "piece", "pieces", "pc", "pcs", "whole"]);
  units("count", 12, ["dozen", "dozens", "doz"]);

  // A word without a plural's ending ("berries" berry, "tomatoes" tomato, "boxes" box, "leaves" leaf, "eggs" egg; "hummus"
  // stays). It's only for comparing, never shown, so a word whose plural could be another's comes to the same thing from
  // either: "cookies" and "cookie" are both cooky, and "quiches" and "quiche" both quich.
  function singular(word) {
    if (/(lea|loa|hal|cal|kni|shea)ves$/.test(word)) return `${word.slice(0, -3)}f`;
    if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
    if (word.length > 3 && word.endsWith("ie")) return `${word.slice(0, -2)}y`;
    if (word.length > 4 && /(ss|x|z|ch|sh|o)es$/.test(word)) return word.slice(0, -2);
    if (word.length > 4 && /(ss|x|z|ch|sh|o)e$/.test(word)) return word.slice(0, -1);
    if (word.length > (word.endsWith("is") ? 4 : 2) && word.endsWith("s") && !/(ss|us)$/.test(word)) return word.slice(0, -1);
    return word;
  }

  // A food's name as names are compared: like titles (cleanString), with its last word without a plural's ending
  function nameKey(name) {
    const words = cleanString(name).split(" ");
    words[words.length - 1] = singular(words[words.length - 1]);
    return words.join(" ");
  }

  // Which food a name is: the foods list's row it's the name or one of the other names of, or else its own (each name
  // worked out once per change)
  function foodKey(name) {
    const known = index();
    const text = String(name ?? "");
    let key = known.foodKeys.get(text);
    if (key === undefined) {
      const own = nameKey(text);
      key = known.keys.get(own) || own;
      known.foodKeys.set(text, key);
    }
    return key;
  }

  // A unit: { group ("mass", "volume", "count", or "unit:" and itself), factor (how many of its group's smallest) }, each
  // worked out once
  const unitsRead = new Map();
  function unitOf(unit) {
    const typed = String(unit ?? "");
    if (unitsRead.has(typed)) return unitsRead.get(typed);
    const text = typed.toLowerCase().replace(/\./g, "").replace(/\s+/g, " ").trim();
    const read = UNITS.get(text) || UNITS.get(singular(text)) || { group: `unit:${singular(text)}`, factor: 1 };
    if (unitsRead.size < 5000) unitsRead.set(typed, read);
    return read;
  }

  // An amount as it's shown: up to three decimal places, without trailing zeros
  function showAmount(amount) {
    if (amount === null || amount === undefined) return "";
    return String(Math.round(amount * 1000) / 1000);
  }

  // A food's amount and unit as words ("2 lbs", "3"), or "" for neither. One of a unit that's a word is said without its s
  // ("1 can", from a Pantry that counts cans).
  const WORD_UNITS = new Set(["bags", "bars", "bottles", "boxes", "bunches", "cans", "cartons", "cloves", "containers", "cups", "dozens", "gallons", "grams", "heads", "items", "jars", "jugs", "liters", "loaves", "ounces", "packages", "packets", "packs", "pieces", "pints", "pounds", "quarts", "rolls", "slices", "sticks", "tablespoons", "teaspoons", "tubs"]);
  function amountWords(amount, unit) {
    const shown = showAmount(amount);
    const name = shown === "1" && WORD_UNITS.has(String(unit).toLowerCase()) ? singular(unit) : unit;
    return [shown, name || ""].filter(Boolean).join(" ");
  }

  //#endregion

  // =====================================================================
  // #region SEVERAL OF A FOOD
  // =====================================================================
  // The Pantry can have a name more than once: different brands or sizes, told apart by a label (a row's sixth part: a brand,
  // a size, or a number, which it gets when nothing's typed), and more of the same one, with the same label and another
  // expiration day. A label is only for telling them apart: recipes, meals, Low At, and the Shopping list count them all
  // together, as one food.

  const isFood = (row) => !!row && !!row[0] && String(row[0]).trim() !== "-";
  const isNumberLabel = (label) => /^\d+$/.test(label);
  const sameLabel = (a, b) => cleanString(a) === cleanString(b);

  // Every Pantry food's label: Map(its row -> its label), each name's rows without one numbered from 1 up, in order (last: a
  // row just typed, numbered after the ones that were there, whatever its own label is). A name that's there once has only
  // the label it was given.
  function labelRows(rows, last = null) {
    const names = new Map();
    for (const row of rows) {
      if (!isFood(row)) continue;
      const key = nameKey(row[0]);
      if (!names.has(key)) names.set(key, []);
      names.get(key).push(row);
    }
    const labels = new Map();
    for (const alike of names.values()) {
      if (alike.length === 1) {
        if (alike[0][5]) labels.set(alike[0], alike[0][5]);
        continue;
      }
      const taken = new Set(alike.filter(row => row !== last).map(row => row[5]).filter(Boolean));
      let next = 1;
      for (const row of [...alike.filter(row => row !== last), ...alike.filter(row => row === last)]) {
        let label = row[5];
        if (!label) {
          while (taken.has(String(next))) next++;
          label = String(next);
          taken.add(label);
        }
        labels.set(row, label);
      }
    }
    return labels;
  }

  // A Pantry row's label as it's shown, in small text after its name: "Great Value", "64 oz", or "#2"; "" for none, or for a
  // number that tells nothing apart (the only one of its name, or all of them the same one on different days)
  function labelOf(row) {
    const known = index();
    if (!known.labels) {
      known.labels = labelRows(data().pantry);
      known.apart = new Map();
      for (const [each, label] of known.labels) {
        const key = nameKey(each[0]);
        known.apart.set(key, (known.apart.get(key) || new Set()).add(cleanString(label)));
      }
    }
    const label = known.labels.get(row);
    if (!label) return "";
    if (!isNumberLabel(label)) return label;
    return known.apart.get(nameKey(row[0])).size > 1 ? `#${label}` : "";
  }

  // A Pantry row's name with its label, where there's no small text: "Milk (#2)"
  const rowName = (row) => (labelOf(row) ? `${row[0]} (${labelOf(row)})` : row[0]);

  // The labels the Pantry has for a food's name (or will, once there's another), each once: [label] (but: the row asking)
  function labelsFor(name, but = null) {
    const key = nameKey(name);
    const alike = key ? data().pantry.filter(row => isFood(row) && row !== but && nameKey(row[0]) === key) : [];
    const labels = alike.length === 1 ? [alike[0][5] || "1"] : [...labelRows(alike).values()];
    return [...new Map(labels.map(label => [cleanString(label), label])).values()];
  }

  // An amount in another unit of its kind, to a thousandth (a cup as tablespoons)
  const inUnit = (amount, from, to) => Math.round(((amount * unitOf(from).factor) / unitOf(to).factor) * 1000) / 1000;

  // What Pantry rows of one food come to together, in words ("3 cartons and 1 gal"): each kind of unit added up, in its first
  // row's unit, without what's used up (all of it used up is "0 gal"; an amount left blank adds nothing)
  function togetherWords(rows) {
    if (rows.length > 0 && rows.every(row => row[1] === 0)) return amountWords(0, rows[0][2]);
    const kinds = new Map();
    for (const row of rows) {
      if (row[1] === null || (row[1] === 0 && rows.some(other => other[1] !== 0))) continue;
      const { group } = unitOf(row[2]);
      const kind = kinds.get(group);
      if (kind) kind.amount += inUnit(row[1], row[2], kind.unit);
      else kinds.set(group, { amount: row[1], unit: row[2] });
    }
    return [...kinds.values()].map(kind => amountWords(kind.amount, kind.unit)).join(" and ");
  }

  // A food's Low At is one for all of it: the row's goes on its others (in their own units; an amount of another kind, like
  // cartons beside gallons, keeps its own). theirs: a row just added, or changed, takes the others' first.
  function shareLowAt(row, theirs = false) {
    const key = foodKey(row[0]);
    const group = unitOf(row[2]).group;
    const others = kitchenData.pantry.filter(other => other !== row && isFood(other) && unitOf(other[2]).group === group && foodKey(other[0]) === key);
    const has = others.find(other => typeof other[4] === "number");
    if (theirs && has) row[4] = inUnit(has[4], has[2], row[2]);
    if (theirs && row[4] === null) return;
    for (const other of others) if (other !== has || !theirs) other[4] = row[4] === null ? null : inUnit(row[4], row[2], other[2]);
  }

  // The Pantry's low foods, in its order: Map(a food's key -> { name, amount (all of it together), unit, lowAt }). One is low
  // once all of it, in units of its Low At's kind, is at or below it (no amount counts as 0).
  function lowFoods() {
    const known = index();
    if (known.low) return known.low;
    known.low = new Map();
    const totals = new Map();
    const totalKey = (row) => `${foodKey(row[0])}|${unitOf(row[2]).group}`;
    for (const row of data().pantry) if (isFood(row)) totals.set(totalKey(row), (totals.get(totalKey(row)) || 0) + (row[1] || 0) * unitOf(row[2]).factor);
    for (const row of data().pantry) {
      if (!isFood(row) || typeof row[4] !== "number" || known.low.has(foodKey(row[0]))) continue;
      const amount = totals.get(totalKey(row)) / unitOf(row[2]).factor;
      if (amount <= row[4] + NONE_LEFT) known.low.set(foodKey(row[0]), { name: row[0], amount, unit: row[2], lowAt: row[4] });
    }
    return known.low;
  }

  // Is a Pantry row's food low?
  const isLow = (row) => isFood(row) && lowFoods().has(foodKey(row[0]));

  //#endregion

  // =====================================================================
  // #region THE PANTRY AGAINST THE MEALS
  // =====================================================================

  // Less than this much of a food (a millionth of a gram, a milliliter, or one) is none: what's left of a food used up
  // exactly can come out a hair over 0
  const NONE_LEFT = 1e-6;

  // The Pantry as amounts to use: Map(a food's key -> [{ unit, amount (in its group's smallest unit; null for one without
  // an amount, which is never used up), said (its unit as it's typed), row (its index in the Pantry) }], each food's by its
  // expiration day, the soonest first, then the ones without a day in the Pantry's order)
  function stockOf(pantry) {
    const stock = new Map();
    pantry.forEach((row, at) => {
      if (String(row[0]).trim() === "-" || !row[0]) return;
      const unit = unitOf(row[2]);
      const key = foodKey(row[0]);
      if (!stock.has(key)) stock.set(key, []);
      stock.get(key).push({ unit, amount: row[1] === null ? null : row[1] * unit.factor, said: row[2], row: at });
    });
    const day = (lot) => (pantry[lot.row][3] ? formatToYMD(createSafeMidnight(pantry[lot.row][3], true)) : "9999");
    for (const lots of stock.values()) if (lots.length > 1 && lots.some(lot => pantry[lot.row][3])) lots.sort((a, b) => (day(a) < day(b) ? -1 : day(a) > day(b) ? 1 : a.row - b.row));
    return stock;
  }

  // The Pantry as it is now, to use up: a copy of each food's amounts, made as the food is first asked for (base: the
  // stock to copy; to start, the kitchen's, worked out once per change). lots(key) is a food's.
  function stockToUse(base = null) {
    const known = index();
    const from = base || (known.stock = known.stock || stockOf(data().pantry));
    const copied = new Map();
    return {
      lots(key) {
        if (!copied.has(key)) copied.set(key, (from.get(key) || []).map(lot => ({ ...lot })));
        return copied.get(key);
      }
    };
  }

  // Take a food ([name, amount, unit]) from what's left, in order (what's there is used even when it isn't enough): true
  // when there was enough. One without an amount only has to be there. Amounts in another kind of unit (grams against
  // cups) don't count; the Pantry's without an amount never runs out, so it covers any, in any unit. A recipe's amount is
  // rounded to a thousandth of its unit (8 tsp is 2.667 tbsp), so less than half of one short is enough, and what the
  // rounding leaves behind is none (three meals with 0.333 of a cup use up a cup, not all but 0.001 of it).
  function take(stock, food) {
    const lots = stock.lots(foodKey(food[0]));
    if (!food[1]) return lots.some(lot => lot.amount === null || lot.amount > NONE_LEFT);
    if (lots.some(lot => lot.amount === null)) return true;
    const unit = unitOf(food[2]);
    const same = lots.filter(lot => lot.unit.group === unit.group);
    const need = food[1] * unit.factor;
    // (An amount to the hundredth isn't a rounded one. Each use is off by up to half a thousandth, so this is about ten's)
    const crumb = Math.abs(food[1] * 100 - Math.round(food[1] * 100)) < 1e-6 ? 0 : Math.min(need / 100, unit.factor * 0.0055);
    let left = need;
    for (const lot of same) {
      const used = Math.min(lot.amount, left);
      lot.amount = lot.amount - used <= crumb ? 0 : lot.amount - used;
      left -= used;
      if (left <= need * 1e-9 + unit.factor / 2000) return true;
    }
    return false;
  }

  // How the Pantry stands against an amount of a food, for a recipe that isn't the person's own, so its units may not be
  // theirs: "have" (enough, or one kept without an amount), "check" (some is there, in a unit this can't be compared with),
  // "short" (some, but not enough), or "missing". stock: the amounts to go by, left as they are (to start, the whole Pantry)
  function covers(name, amount, unit, stock = stockToUse()) {
    const all = stock.lots(foodKey(name)).map(lot => ({ ...lot }));
    const lots = all.filter(lot => lot.amount === null || lot.amount > NONE_LEFT);
    if (lots.length === 0) return "missing";
    if (take({ lots: () => all }, [name, amount, unit])) return "have";
    return lots.every(lot => lot.unit.group === unitOf(unit).group) ? "short" : "check";
  }

  // What there is to plan more meals with: the Pantry once the calendar's meals through a day (YYYY-MM-DD) took theirs.
  // { covers(name, amount, unit) (covers' words, for what's left), take(foods) (uses them up as far as there's any, and
  // gives the ones there isn't enough of: [{ food, state }]) }
  function stockAfter(through) {
    const stock = stockToUse();
    for (const { meal, day } of mealsBetween(formatToYMD(today), through)) for (const food of foodsToCome(meal, day)) take(stock, food);
    const left = (name, amount, unit) => covers(name, amount, unit, stock);
    return {
      covers: left,
      take: (foods) => foods.map(food => ({ food, state: left(...food), enough: take(stock, food) })).filter(({ enough }) => !enough).map(({ food, state }) => ({ food, state }))
    };
  }

  // The foods a meal on a day still needs from the Pantry (foods: its mealFoods, when the caller has them): all of them
  // until they come out of it, and then what there wasn't enough of
  function foodsToCome(meal, day, foods = mealFoods(meal)) {
    const took = day > formatToYMD(today) ? null : tookOn(meal, day);
    return took ? notTaken(foods, took) : foods;
  }

  // Foods less what a meal took of them (takeOut's rows). What it found in the Pantry without using any up (one it needs
  // no amount of, or one kept without an amount) isn't needed anymore, even once that's not in the Pantry.
  function notTaken(foods, took) {
    const there = new Set(); // The foods' keys it needed no amount of, that were there
    const any = new Set();   // The ones kept without an amount, which cover any
    const had = new Map();   // A food's key and its kind of unit -> { amount, slack }
    for (const [name, amount, unit] of took) {
      if (!amount) {
        (amount === null ? there : any).add(foodKey(name));
        continue;
      }
      const { group, factor } = unitOf(unit);
      const kind = had.get(`${foodKey(name)}|${group}`) || { amount: 0, slack: 0 };
      kind.amount += amount * factor;
      kind.slack += factor / 1000; // (Each was rounded to a thousandth of the Pantry's unit)
      had.set(`${foodKey(name)}|${group}`, kind);
    }
    return foods.flatMap((food) => {
      const key = foodKey(food[0]);
      if (any.has(key) || (!food[1] && there.has(key))) return [];
      const { group, factor } = unitOf(food[2]);
      const kind = food[1] ? had.get(`${key}|${group}`) : null;
      if (!kind) return [food];
      const need = food[1] * factor;
      const used = Math.min(need, kind.amount);
      kind.amount -= used;
      return need - used <= kind.slack + need * 1e-9 ? [] : [[food[0], (need - used) / factor, food[2]]];
    });
  }

  // The Pantry against the meals from today through a day (at least WALK_AHEAD_DAYS): { start, through, short (a Set
  // of the days without enough), foods (Map: a food's key -> { day: the first day it runs short, name }), meals (Map: a
  // day and a meal's id -> the names of the foods it runs short of), stock (what it
  // left in the Pantry) }. Worked out once per change of the kitchen. A later day asked about goes on from where the walk
  // stopped, with what it left (the meals are walked in their days' order, so that's the same as walking it all again).
  function walk(through = formatToYMD(today)) {
    const known = index();
    if (known.walk && known.walk.through >= through) return known.walk;
    const start = formatToYMD(today);
    const least = Repeats.plusDays(start, WALK_AHEAD_DAYS);
    // (Past that, as far again as the least, so the days drawn after it don't each walk it again)
    const end = through > least ? Repeats.plusDays(through, WALK_AHEAD_DAYS) : least;
    const kept = known.walk && known.walk.start === start ? known.walk : null;
    const stock = kept ? kept.stock : stockToUse();
    const short = new Set(kept ? kept.short : []);
    const foods = new Map(kept ? kept.foods : []);
    const meals = new Map(kept ? kept.meals : []);
    // (Each recipe found by its id once, not by looking through the recipes for every meal's day)
    const recipes = new Map();
    for (const recipe of data().recipes) if (!recipes.has(recipe.id)) recipes.set(recipe.id, recipe);
    const foodsOf = (meal) => mealFoods(meal, ((meal.recipe && recipes.get(meal.recipe)) || meal).foods || []);
    for (const { meal, day } of mealsBetween(kept ? Repeats.plusDays(kept.through, 1) : start, end)) {
      const okay = okayOf(meal, day).map(foodKey);
      for (const food of foodsToCome(meal, day, foodsOf(meal))) {
        if (take(stock, food) || okay.includes(foodKey(food[0]))) continue;
        short.add(day);
        const mealDay = `${day} ${meal.id}`;
        meals.set(mealDay, [...(meals.get(mealDay) || []), food[0]]);
        const key = foodKey(food[0]);
        if (!foods.has(key)) foods.set(key, { day, name: food[0] });
      }
    }
    known.walk = { start, through: end, short, foods, meals, stock };
    return known.walk;
  }

  // Is a day (a Date) one the Pantry doesn't have enough for?
  function shortOn(date) {
    const ymd = formatToYMD(date);
    return walk(ymd).short.has(ymd);
  }

  // The foods a meal runs short of on a day (YYYY-MM-DD): their names, or none. Only where a short day glows (dayGlows).
  function mealShortOf(id, ymd) {
    if (given || !settings().glowDays) return [];
    return walk(ymd).meals.get(`${ymd} ${id}`) || [];
  }

  // A meal as its window has it, before it's saved (fields and options: saveMeal's), against what the Pantry has left once
  // the meals before it took theirs. see({ at (the food's place in fields.foods, or null for another meal's), food (with the
  // meal's Amount), day, first (is that its first day?), stock (what's left then) }) runs for each food of every meal, in
  // their days' order, just before it's used. A repeating meal's every time goes through as many days as Home shows, from
  // its next one. Nothing to see: its day passed, or something else in the form can't be read yet (a food's row that can't
  // is left out). What it took from the Pantry already is there for it again (stockWithout).
  function walkMeal(fields, options, see) {
    if (given) return;
    const rows = [];
    const read = (work) => {
      try {
        return work();
      } catch (error) {
        if (error instanceof BudgetInputError) return null;
        throw error;
      }
    };
    fields.foods.forEach((row, at) => (read(() => foodRows([row])) || []).forEach(food => rows.push({ at, food })));
    const placed = read(() => placeMeal(data().meals, { ...fields, title: fields.title || "Meal", foods: rows.map(row => row.food), okay: [] }, options));
    if (!placed) return;
    const start = formatToYMD(today);
    const one = !!(options.id && options.scope === "one" && options.day);
    const its = placed.meals.filter(meal => placed.ids.includes(meal.id));
    const next = its.map(meal => Repeats.nextDay(mealDays(meal), start)).filter(Boolean).sort()[0];
    if (!next || (one && fields.start < start)) return;
    const end = fields.repeat && !one ? Repeats.plusDays(next, CALENDAR_DAYS - 1) : [fields.start, ...(fields.days || [])].sort().pop();
    const isIts = (meal, day) => placed.ids.includes(meal.id) && (one ? day === fields.start && (meal.ownDay || day) === (options.ownDay || options.day) : !meal.ownDay);
    const stock = stockWithout(options);
    const found = tookSoFar(options).filter(row => !row[1]);
    const days = mealsBetween(start, end, placed.meals);
    // (On today it comes out as it's saved, so before what today's other meals are still short of)
    const now = settings().useMeals ? days.filter(({ meal, day }) => day === start && isIts(meal, day)) : [];
    let first = "";
    for (const { meal, day } of [...now, ...days.filter(item => !now.includes(item))]) {
      const its = isIts(meal, day);
      if (its) first = first || day;
      for (const [order, food] of (its ? mealFoods(meal) : foodsToCome(meal, day)).entries()) {
        // (Found in the Pantry on today already, with none of it used up: notTaken)
        if (its && day === start && notTaken([food], found).length === 0) continue;
        see({ at: its ? rows[order].at : null, food, day, first: day === first, stock });
        take(stock, food);
      }
    }
  }

  // What a meal took that a change to it (options: saveMeal's) puts back in the Pantry first: takeOut's rows, or none. A
  // change to every time leaves the days that passed, and the ones of their own.
  function tookSoFar({ id = null, day = null, scope = "all", ownDay = null } = {}) {
    const meal = id ? data().meals.find(item => item.id === id) : null;
    if (!meal || !meal.took) return [];
    if (!meal.repeat) return meal.took;
    if (scope === "one" && day) return meal.took[ownDay || day] || [];
    return Object.entries(meal.took).filter(([on]) => on >= formatToYMD(today) && !(meal.own && meal.own[on])).flatMap(([, rows]) => rows);
  }

  // The Pantry to use up as if a meal (options: saveMeal's) hadn't taken anything from it yet
  function stockWithout(options) {
    const took = tookSoFar(options).filter(row => row[1]);
    return took.length > 0 ? stockToUse(stockOf([...data().pantry, ...took])) : stockToUse();
  }

  // What's left of a food in the Pantry, in words ("2 cups"; "" for none, or for one kept without an amount)
  const leftWords = (stock, name) => togetherWords(stock.lots(foodKey(name)).filter(lot => lot.amount > NONE_LEFT).map(lot => [name, lot.amount / lot.unit.factor, lot.said]));

  // Which of a meal's foods the Pantry doesn't have enough for, as its window has it (fields and options: saveMeal's): for
  // each of fields.foods, null (there's enough, or there's no food in the row), or { state (covers' "short", "missing", or
  // "check"), day (the first of its days without enough: YYYY-MM-DD), first (is that its first day?), left (what there is
  // for it then, in words), usedUp (the Pantry has some now, but the meals before it use it all) }
  function mealNeeds(fields, options = {}) {
    const needs = fields.foods.map(() => null);
    walkMeal(fields, options, ({ at, food, day, first, stock }) => {
      if (at === null || needs[at]) return;
      const state = covers(...food, stock);
      if (state !== "have") needs[at] = { state, day, first, left: leftWords(stock, food[0]), usedUp: state === "missing" && covers(...food) !== "missing" };
    });
    return needs;
  }

  // The Pantry's other foods that could go in place of one of its foods (at: its place in fields.foods): [{ name, there (how
  // much is left for its first day, in words), state ("have" when there's enough on each of its days, "check" when it's in
  // another unit, or "short") }], each food once. The ones that share its last word are first ("Broth": Chicken Broth), then
  // the ones that share another, then the rest, and in each, the ones there's enough of first.
  function standIns(fields, options, at) {
    const words = (name) => nameKey(name).split(" ").map(singular);
    const wanted = words(fields.foods[at][0]);
    const near = (name) => {
      const its = words(name);
      if (its[its.length - 1] === wanted[wanted.length - 1]) return 0;
      return its.some(word => word.length > 2 && wanted.includes(word)) ? 1 : 2;
    };
    const foods = new Map();
    for (const [name] of data().pantry.filter(isFood)) if (foodKey(name) !== foodKey(fields.foods[at][0]) && !foods.has(foodKey(name))) foods.set(foodKey(name), { name, near: near(name), place: foods.size });
    // (Each one's tried in its place on every one of its days, all in one walk: they don't use each other up)
    const trial = stockWithout(options);
    walkMeal(fields, options, ({ at: which, food }) => {
      if (which !== at) return take(trial, food);
      for (const one of foods.values()) {
        const state = covers(one.name, food[1], food[2], trial);
        if (!one.state) Object.assign(one, { state, there: leftWords(trial, one.name) });
        else if (one.state === "have" && state !== "have") one.state = "short";
        take(trial, [one.name, food[1], food[2]]);
      }
    });
    const order = ["have", "check", "short"];
    return [...foods.values()].filter(({ state }) => order.includes(state))
      .sort((a, b) => a.near - b.near || order.indexOf(a.state) - order.indexOf(b.state) || a.place - b.place)
      .map(({ name, there, state }) => ({ name, there, state }));
  }

  // The foods the meals from today through a day (YYYY-MM-DD) run short of: Map(a food's key -> { day, name })
  function shortFoods(through) {
    return new Map([...walk(through).foods].filter(([, food]) => food.day <= through));
  }

  // Could the Pantry as it is now make these foods ([[name, amount, unit]])?
  function canMake(foods) {
    const stock = stockToUse();
    return foods.every(food => take(stock, food));
  }

  // The foods it doesn't have enough for, each after the ones before it took theirs (none when canMake says it can)
  function lacking(foods) {
    const stock = stockToUse();
    return foods.filter(food => !take(stock, food));
  }

  // The reminders' plan's days from one day through another (YYYY-MM-DD): { day: { meals (true: the Pantry is short
  // that day), expired (how many of the Pantry's foods expire that day, less any used up, each once), expiring ({ foods: how
  // many expire in a few days, days: how many days }) } }, only the days with any
  function planDays(from, to) {
    const days = {};
    const day = (ymd) => (days[ymd] = days[ymd] || {});
    for (const ymd of walk(to).short) if (ymd >= from && ymd <= to) day(ymd).meals = true;
    const counted = new Set();
    for (const row of data().pantry) {
      if (!isFood(row) || !row[3] || row[1] === 0) continue;
      const ymd = formatToYMD(createSafeMidnight(row[3], true));
      if (counted.has(`${ymd} ${foodKey(row[0])}`)) continue;
      counted.add(`${ymd} ${foodKey(row[0])}`);
      if (ymd >= from && ymd <= to) day(ymd).expired = (day(ymd).expired || 0) + 1;
      const ahead = Repeats.plusDays(ymd, -EXPIRES_AHEAD_DAYS);
      if (ahead >= from && ahead <= to) day(ahead).expiring = { foods: (day(ahead).expiring?.foods || 0) + 1, days: EXPIRES_AHEAD_DAYS };
    }
    return days;
  }

  //#endregion

  // =====================================================================
  // #region THIS DEVICE'S SETTINGS
  // =====================================================================
  // Settings' Kitchen Settings card (each on to start, until it's turned off on the device): glowDays (Home's days the Pantry is
  // short on glow red, while Meals shows), glowRecipes (recipes the Pantry can't make glow on the Kitchen tab),
  // glowPantry (the Pantry's foods the calendar's meals run short of glow), glowExpiring (the Pantry's foods near their
  // expiration day, or past it, glow, and so do Home's days they expire on), useMeals (a meal's foods come out of the
  // Pantry on its day, or as it's added to today, from useSince: the day it was turned on, or first read on), askUsed (the
  // day after, Home asks what they used: WHAT MEALS USED; asked is the last day it did, by budget), and the Lists page's
  // Shopping list taking in what's low in the Pantry (listLow), what the meals are short of (listMeals), and what's about to
  // expire (listExpiring). Its two reminders are the account's (Settings Page.js), like the Reminders card's, and stay off
  // to start.

  let settingsRead = null;

  function settings() {
    if (settingsRead) return settingsRead;
    let stored = null;
    try { stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null"); } catch {}
    const read = {};
    for (const name of SETTING_NAMES) read[name] = stored && typeof stored[name] === "boolean" ? stored[name] : true;
    read.useSince = read.useMeals ? (stored && kitchenDay(stored.useSince)) || "" : "";
    read.asked = stored && stored.asked && typeof stored.asked === "object" ? stored.asked : {};
    // (On without a first day yet, as it is to start: from today, kept so it doesn't move each day)
    if (read.useMeals && !read.useSince) {
      read.useSince = formatToYMD(today instanceof Date ? today : new Date());
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(read)); } catch {}
    }
    settingsRead = read;
    return read;
  }

  // Turn one on or off (this device), and draw again
  function setSetting(name, on) {
    if (!SETTING_NAMES.includes(name)) return;
    const next = { ...settings(), [name]: !!on };
    if (name === "useMeals") next.useSince = on ? formatToYMD(today) : "";
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch {}
    settingsRead = null;
    document.dispatchEvent(new CustomEvent("kitchen:settings"));
    if (name === "useMeals" && on) useMeals();
  }

  // (Another tab changed them)
  window.addEventListener("storage", (event) => {
    if (event.key !== SETTINGS_KEY) return;
    settingsRead = null;
    document.dispatchEvent(new CustomEvent("kitchen:settings"));
  });

  // What a day of Home's calendar glows for, while the calendar shows Meals, each with its switch: { short (the
  // Pantry doesn't have enough for its meals), expires (the names of the Pantry's foods that expire on it, from today on) },
  // or null for neither. Never on the Quick Calendar page, which doesn't see the Pantry. Whether Meals shows is read once,
  // until what the calendar shows changes, not for every day drawn.
  let mealsShown = null;
  document.addEventListener("fractals:changed", () => { mealsShown = null; });
  function dayNeeds(date) {
    if (given || !window.Fractals) return null;
    const { glowDays, glowExpiring } = settings();
    if (!glowDays && !glowExpiring) return null;
    if (mealsShown === null) mealsShown = window.Fractals.shows().meals;
    if (!mealsShown) return null;
    const short = glowDays && shortOn(date);
    const expires = (glowExpiring && date >= today && expireDays().get(formatToYMD(date))) || [];
    return short || expires.length > 0 ? { short, expires } : null;
  }
  // How it glows: "short" (red, whatever else it needs), "expiring" (orange), or "" for not at all
  function dayGlows(date) {
    const needs = dayNeeds(date);
    return !needs ? "" : needs.short ? "short" : "expiring";
  }

  // And in words, after a day's others for a screen reader (Process Budget.js labelDay): "" when it doesn't glow
  function dayWords(date) {
    const needs = dayNeeds(date);
    if (!needs) return "";
    return `${needs.short ? " The Pantry doesn't have enough for its meals." : ""}${needs.expires.length > 0 ? ` Expires in the Pantry: ${needs.expires.join(", ")}.` : ""}`;
  }

  //#endregion

  // =====================================================================
  // #region CHANGES
  // =====================================================================
  // Each runs like any change to the budget (logged, saved, and drawn again), and can be undone with Home's Undo and the
  // Kitchen tab's (the same steps). Each resolves to { ok, message, ... }.

  // (again: one that gives the same on a newer copy of the budget, so it's made again there when another device saved
  // first: Process Budget.js makeChangesAgain)
  const run = (logType, label, work, again = false) => runBudgetAction(logType, work, { label, dates: [], again });

  // Everything in the kitchen has to fit in one part of the budget
  const tooBig = () => new TextEncoder().encode(JSON.stringify(kitchenData)).length > MAX_TABLE_BYTES;
  function fits() {
    if (tooBig()) throw new BudgetInputError(KITCHEN_FULL);
  }

  // The foods list learns the foods a change used: a new name goes at its end with its unit, and one it has keeps the
  // unit used last (a blank one leaves it as it was)
  function learnFoods(foods) {
    const list = kitchenData.foods;
    for (const [name, , unit] of foods) {
      const key = nameKey(name);
      if (!key) continue;
      const found = list.find(row => nameKey(row[0]) === key || (row[2] || []).some(alias => nameKey(alias) === key));
      if (found) {
        if (unit) found[1] = unit;
      } else if (list.length < MAX_FOOD_ROWS) {
        list.push([kitchenText(name, MAX_FOOD_NAME), kitchenText(unit, MAX_FOOD_UNIT), []]);
      }
    }
  }

  // A food's name, checked
  function foodName(value) {
    const name = kitchenText(value, MAX_FOOD_NAME);
    if (!name) throw new BudgetInputError("Give the food a name.");
    if (name === "-") throw new BudgetInputError("A food's name can't be only a dash.");
    return name;
  }

  // A typed amount, checked: a number from 0 up, or null for none
  function foodAmount(value) {
    if (value === null || value === undefined || String(value).trim() === "") return null;
    const amount = kitchenAmount(value);
    if (amount === null) throw new BudgetInputError("An amount is a number from 0 up, like 2, 0.5, or 1/2.");
    return amount;
  }

  // A recipe's or a meal's food rows as typed ([[name, amount, unit]]), checked (rows without a name are left out)
  function foodRows(rows) {
    const list = (rows || []).filter(row => kitchenText(row[0], MAX_FOOD_NAME))
      .map(row => [foodName(row[0]), foodAmount(row[1]), kitchenText(row[2], MAX_FOOD_UNIT)]);
    if (list.length > MAX_RECIPE_FOODS) throw new BudgetInputError(`A recipe or a meal can have up to ${MAX_RECIPE_FOODS} foods.`);
    return list;
  }

  /* ---------- Recipes ---------- */

  // A recipe's fields as typed ({ title, foods ([[name, amount, unit]]), notes }), checked
  function recipeOf(fields, id = null) {
    const title = kitchenText(fields.title, MAX_TITLE);
    if (!title) throw new BudgetInputError("Give the recipe a title.");
    return { id: id || newKitchenId(), title, foods: foodRows(fields.foods), notes: String(fields.notes ?? "").slice(0, MAX_KITCHEN_NOTES) };
  }

  // New recipes put in, inside a change, each its fields: all of them, or none when there isn't room. Gives them back as kept
  function putRecipes(recipes) {
    const list = kitchenData.recipes;
    if (list.length + recipes.length > MAX_RECIPES) throw new BudgetInputError(`You can keep up to ${MAX_RECIPES} recipes, and there's room for ${Math.max(0, MAX_RECIPES - list.length)} more. Pick fewer, or delete some first.`);
    const added = recipes.map(fields => recipeOf(fields));
    list.push(...added);
    for (const recipe of added) learnFoods(recipe.foods);
    return added;
  }

  // Several new recipes in one change
  function addRecipes(recipes) {
    const count = `${recipes.length} recipe${recipes.length === 1 ? "" : "s"}`;
    return run("🍳 Recipes", `added ${count}`, () => {
      const added = putRecipes(recipes);
      fits();
      formEntryRow[3] = `Added: ${added.map(recipe => recipe.title).join(", ")}`;
      formEntryRow[4] = `Recipes: ${added.length}`;
      return { recipes: added.map(recipe => recipe.id) };
    });
  }

  // A new recipe (id null) or a changed one, its fields as recipeOf's
  function saveRecipe(fields, id = null) {
    const title = kitchenText(fields.title, MAX_TITLE);
    return run("🍳 Recipes", `${id ? "changed" : "added"} the recipe ${title}`, () => {
      const list = kitchenData.recipes;
      const recipe = recipeOf(fields, id);
      const at = id ? list.findIndex(recipe => recipe.id === id) : -1;
      if (id && at === -1) throw new BudgetInputError("That recipe isn't there anymore.");
      if (!id && list.length >= MAX_RECIPES) throw new BudgetInputError(`You can keep up to ${MAX_RECIPES} recipes. Delete one first.`);
      const before = countMeals();
      if (at === -1) list.push(recipe);
      else list[at] = recipe;
      learnFoods(recipe.foods);
      const { pantry } = foodsFollow(before, { recipes: true });
      fits();
      formEntryRow[3] = `${id ? "Changed" : "Added"}: ${title}`;
      formEntryRow[4] = `Foods: ${recipe.foods.length}`;
      formEntryRow[5] = pantry;
      return { recipe: recipe.id };
    });
  }

  // Delete a recipe. The meals that follow it keep what it has, as meals of their own.
  function deleteRecipe(id) {
    const recipe = recipeById(id);
    return run("🍳 Recipes", `deleted the recipe ${recipe ? recipe.title : ""}`, () => {
      const at = kitchenData.recipes.findIndex(item => item.id === id);
      if (at === -1) throw new BudgetInputError("That recipe isn't there anymore.");
      const gone = kitchenData.recipes[at];
      kitchenData.meals = kitchenData.meals.map(meal => mealOnItsOwn(meal, new Map([[id, gone]])));
      kitchenData.recipes.splice(at, 1);
      formEntryRow[3] = `Deleted: ${gone.title}`;
      return {};
    });
  }

  /* ---------- The Pantry ---------- */

  // A new food in the Pantry (index null: at its end) or a changed one: fields { name, amount, unit, expires (a Date, or
  // null for none), label (blank for a number, once there's another with its name) }. The same food with the same label and
  // the same day is more of what's there: its amount is added to it (joined: that one's name).
  function savePantryFood(fields, index = null) {
    const name = kitchenText(fields.name, MAX_FOOD_NAME);
    return run("🥫 Pantry", `${index === null ? "added" : "changed"} ${name} in the Pantry`, () => {
      const rows = kitchenData.pantry;
      const was = index === null ? null : rows[index];
      if (index !== null && (!was || String(was[0]).trim() === "-")) throw new BudgetInputError("That food isn't in the Pantry anymore.");
      if (index === null && rows.filter(row => String(row[0]).trim() !== "-").length >= MAX_PANTRY_ROWS) {
        throw new BudgetInputError(`The Pantry can hold up to ${MAX_PANTRY_ROWS} foods. Delete some first.`);
      }
      const lowAt = fields.lowAt !== undefined ? lowAtAmount(fields.lowAt) : was ? was[4] : null;
      const label = fields.label !== undefined ? kitchenText(fields.label, MAX_FOOD_LABEL).replace(/^#(?=\d+$)/, "") : (was && was[5]) || "";
      const row = [foodName(fields.name), foodAmount(fields.amount), kitchenText(fields.unit, MAX_FOOD_UNIT), kitchenExpires(fields.expires), lowAt, ...(label ? [label] : [])];
      if (was) rows[index] = row;
      else rows.push(row);
      // (Each with its name keeps the number it's shown with, so taking one out never renumbers the rest)
      for (const [each, own] of labelRows(rows, row)) if (nameKey(each[0]) === nameKey(row[0])) each[5] = own;
      shareLowAt(row, fields.lowAt === undefined);
      learnFoods([[row[0], row[1], row[2]]]);
      const joined = joinTwin(rows, row);
      fits();
      formEntryRow[3] = `${was ? "Changed" : "Added"}: ${row[0]}${row[5] ? ` (${isNumberLabel(row[5]) ? "#" : ""}${row[5]})` : ""}`;
      formEntryRow[4] = amountWords(row[1], row[2]) ? `Amount: ${amountWords(row[1], row[2])}` : "";
      formEntryRow[5] = row[3] ? `Expires: ${showStoredDate(row[3])}` : "";
      return joined ? { joined } : {};
    });
  }

  // A row that's the same food, label, and day as another is more of it: its amount goes on that one, and its row comes out.
  // The other's amount in words, or "" when there isn't one (or their units don't add up: a gallon and a carton stay two).
  function joinTwin(rows, row) {
    const twin = rows.find(other => other !== row && isFood(other) && nameKey(other[0]) === nameKey(row[0]) && sameLabel(other[5] || "", row[5] || "") && other[3] === row[3] && unitOf(other[2]).group === unitOf(row[2]).group);
    if (!twin) return "";
    if (twin[1] === null || row[1] === null) throw new BudgetInputError(`${row[0]} is in the Pantry already with that label${row[3] ? " and day" : ""}. Change that one, or give this one another label${row[3] ? " or day" : ", or an expiration day"}.`);
    twin[1] = foodAmount(inUnit(twin[1], twin[2], twin[2]) + inUnit(row[1], row[2], twin[2]));
    rows.splice(rows.indexOf(row), 1);
    return amountWords(twin[1], twin[2]);
  }

  // A Pantry food's Low At (a number, or null for none), for all of that food in the Pantry: once it's all together at or
  // below it, it's low (red, and on the Lists page's Shopping list). Everyone the budget is shared with sees it.
  function setLowAt(index, value) {
    const row = data().pantry[index];
    const name = row ? row[0] : "";
    const lowAt = lowAtAmount(value);
    return run("🥫 Pantry", `set ${name}'s Low At to ${lowAt === null ? "none" : showAmount(lowAt)}`, () => {
      const now = kitchenData.pantry[index];
      if (!now || String(now[0]).trim() === "-" || now[0] !== name) throw new BudgetInputError("That food isn't in the Pantry anymore.");
      now[4] = lowAt;
      shareLowAt(now);
      formEntryRow[3] = `Low At: ${name}`;
      formEntryRow[4] = lowAt === null ? "None" : `At or below ${showAmount(lowAt)}${now[2] ? " " + now[2] : ""}`;
      return {};
    });
  }

  // A typed Low At: a number from 0 up, or null for none (blank, or anything else)
  function lowAtAmount(value) {
    if (value === null || value === undefined || String(value).trim() === "") return null;
    const amount = kitchenAmount(value);
    return amount !== null && amount >= 0 ? amount : null;
  }

  // How many days until a Pantry food expires (0 today, less than 0 once its day passed), or null for one with no day, or
  // that's used up
  function expiresIn(row) {
    if (!isFood(row) || !row[3] || row[1] === 0) return null;
    return Repeats.daysBetween(formatToYMD(today), formatToYMD(createSafeMidnight(row[3], true)));
  }
  const expiresWords = (days) => (days < 0 ? "expired" : days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`);

  // The Pantry's foods past their day, and the ones that expire within EXPIRES_SOON_DAYS, each soonest first: { expired, soon },
  // each [{ name (with its label), key (its food's), days }]
  function expiringFoods() {
    const dated = data().pantry.filter(isFood).map(row => ({ name: rowName(row), key: foodKey(row[0]), days: expiresIn(row) })).filter(food => food.days !== null && food.days <= EXPIRES_SOON_DAYS).sort((a, b) => a.days - b.days);
    return { expired: dated.filter(food => food.days < 0), soon: dated.filter(food => food.days >= 0) };
  }

  // The days the Pantry's foods expire (YYYY-MM-DD -> their names, each once, with its label unless all of it there expires
  // that day), less any used up, worked out once per change
  function expireDays() {
    const known = index();
    if (known.expires) return known.expires;
    known.expires = new Map();
    const there = new Map();
    for (const row of data().pantry) if (isFood(row) && row[1] !== 0) there.set(nameKey(row[0]), [...(there.get(nameKey(row[0])) || []), row]);
    for (const alike of there.values()) {
      for (const row of alike) {
        if (expiresIn(row) === null) continue;
        const ymd = formatToYMD(createSafeMidnight(row[3], true));
        const names = known.expires.get(ymd) || [];
        const name = alike.every(other => other[3] === row[3]) ? alike[0][0] : rowName(row);
        if (!names.includes(name)) known.expires.set(ymd, [...names, name]);
      }
    }
    return known.expires;
  }

  // The foods to buy again because of their day (the Shopping list's): each past it or within EXPIRES_SOON_DAYS of it, by
  // when the last of it in the Pantry expires, soonest first: [{ key, name (as its first row has it), days }]. One the Pantry
  // also has more of that lasts longer, or has no day, isn't one.
  function expiringToBuy() {
    const foods = new Map(), names = new Map();
    for (const row of data().pantry) {
      if (!isFood(row)) continue;
      const key = foodKey(row[0]);
      if (!names.has(key)) names.set(key, row[0]);
      if (row[1] === 0) continue;
      const days = expiresIn(row) ?? Infinity;
      if (!foods.has(key) || days > foods.get(key).days) foods.set(key, { key, name: names.get(key), days });
    }
    return [...foods.values()].filter(food => food.days <= EXPIRES_SOON_DAYS).sort((a, b) => a.days - b.days);
  }

  /* ---------- Your foods ---------- */

  // A new food in the list (index null) or a changed one: fields { name, unit, aliases ([other names]), codes (its barcodes,
  // [[code, amount, unit, label]]; left out, it keeps the ones it has) }. A name (or other name) or a barcode another food in
  // the list has already is refused.
  function saveFood(fields, index = null) {
    const name = kitchenText(fields.name, MAX_FOOD_NAME);
    return run("🧺 Foods", `${index === null ? "added" : "changed"} ${name} in your foods`, () => {
      const list = kitchenData.foods;
      if (index !== null && !list[index]) throw new BudgetInputError("That food isn't in your list anymore.");
      if (index === null && list.length >= MAX_FOOD_ROWS) throw new BudgetInputError(`Your list can have up to ${MAX_FOOD_ROWS} foods. Delete some first.`);
      const row = [foodName(fields.name), kitchenText(fields.unit, MAX_FOOD_UNIT), []];
      // (A name of only punctuation compares as nothing, so it's never kept)
      const own = nameKey(row[0]);
      if (!own) throw new BudgetInputError("Give the food a name, like Eggs or Flour.");
      for (const alias of fields.aliases || []) {
        const text = kitchenText(alias, MAX_FOOD_NAME);
        const key = nameKey(text);
        if (!key || key === own || row[2].some(known => nameKey(known) === key)) continue;
        row[2].push(text);
      }
      if (row[2].length > MAX_FOOD_ALIASES) throw new BudgetInputError(`A food can have up to ${MAX_FOOD_ALIASES} other names.`);
      for (const key of [own, ...row[2].map(nameKey)]) {
        const other = list.find((item, at) => at !== index && (nameKey(item[0]) === key || (item[2] || []).some(alias => nameKey(alias) === key)));
        if (other) throw new BudgetInputError(`${other[0]} in your list has that name already. Change that one instead, or give this one another name.`);
      }
      const codes = fields.codes ? checkedCodes(fields.codes, list[index]) : (index !== null && list[index][3]) || [];
      if (codes.length > 0) row.push(codes);
      if (index === null) list.push(row);
      else list[index] = row;
      fits();
      formEntryRow[3] = `${index === null ? "Added" : "Changed"}: ${row[0]}`;
      formEntryRow[4] = row[1] ? `Unit: ${row[1]}` : "";
      formEntryRow[5] = [row[2].length > 0 ? `Other Names: ${row[2].join(", ")}` : "", codes.length > 0 ? `Barcodes: ${codes.length}` : ""].filter(Boolean).join(". ");
      return {};
    });
  }

  /* ---------- Barcodes ---------- */

  // The food a barcode is (Barcodes.js's 14 digits), or null: { name, amount (how much is in one: 1 when it wasn't said),
  // unit, label }
  function foodByCode(code) {
    const known = index();
    if (!known.codes) {
      known.codes = new Map();
      for (const row of data().foods) {
        for (const [own, amount, unit, label] of row[3] || []) if (!known.codes.has(own)) known.codes.set(own, { name: row[0], amount: amount || 1, unit, label });
      }
    }
    return known.codes.has(code) ? { ...known.codes.get(code) } : null;
  }

  // A food's barcodes as given ([[code, amount, unit, label]]), checked (food: its row now, or undefined for a new one). One
  // that's another food's is refused, and says whose it is.
  function checkedCodes(list, food) {
    const codes = [];
    for (const [code, amount, unit, label] of list) {
      if (!FOOD_CODE.test(code)) throw new BudgetInputError("That isn't a barcode's number.");
      if (codes.some(own => own[0] === code)) continue;
      const other = kitchenData.foods.find(row => row !== food && (row[3] || []).some(own => own[0] === code));
      if (other) throw new BudgetInputError(`${window.Barcodes ? Barcodes.show(code) : code} is a barcode of ${other[0]} already. Take it off ${other[0]} first.`);
      codes.push([code, foodAmount(amount), kitchenText(unit, MAX_FOOD_UNIT), kitchenText(label, MAX_FOOD_LABEL).replace(/^#(?=\d+$)/, "")]);
    }
    if (codes.length > MAX_FOOD_CODES) throw new BudgetInputError(`A food can have up to ${MAX_FOOD_CODES} barcodes.`);
    return codes;
  }

  // The food in the list a new barcode is said to be, by its name or another of its names (undefined: a new food), and what
  // the barcode's label is. One of its other names is its label, when it has none ("chicken thighs").
  function foodForCode(name, label) {
    const key = nameKey(foodName(name));
    if (!key) throw new BudgetInputError("Give the food a name, like Eggs or Flour.");
    const row = kitchenData.foods.find(row => nameKey(row[0]) === key || (row[2] || []).some(alias => nameKey(alias) === key));
    if (!row && kitchenData.foods.length >= MAX_FOOD_ROWS) throw new BudgetInputError(`Your list can have up to ${MAX_FOOD_ROWS} foods. Delete some first.`);
    return { row, called: kitchenText(label, MAX_FOOD_LABEL) || (!row || nameKey(row[0]) === key ? "" : kitchenText(name, MAX_FOOD_LABEL)) };
  }

  // A new barcode, kept with the food it's said to be. Gives back what it is, like foodByCode.
  function keepCode(name, [code, amount, unit, label]) {
    const { called } = foodForCode(name, label);
    learnFoods([[name, amount, unit]]);
    const { row } = foodForCode(name, label);
    const codes = checkedCodes([...(row[3] || []), [code, amount, unit, called]], row);
    row[3] = codes;
    const [, inOne, itsUnit, itsLabel] = codes.find(own => own[0] === code);
    return { name: row[0], amount: inOne || 1, unit: itsUnit, label: itsLabel };
  }

  // What a food scanned in with a new barcode (scanned's now and code) will be called: { name, label }, or { problem }: why it
  // can't be, in words. Asked before the question about it closes, so what's wrong is said there.
  function scannedAs(food, code) {
    try {
      const { row, called } = foodForCode(food.name, food.label);
      checkedCodes([...((row && row[3]) || []), code], row);
      const its = { name: row ? row[0] : foodName(food.name), label: called };
      if (!scannedRow({ ...food, ...its })) roomInPantry();
      return its;
    } catch (error) {
      if (error instanceof BudgetInputError) return { problem: error.message };
      throw error;
    }
  }

  // The Pantry's row for a scanned food ({ name, unit, label, expires (MM/DD/YYYY, or "") }), or undefined. One without a
  // label is one that has none there, or only a number (the Pantry's own: labelRows).
  const scannedRow = (food) => kitchenData.pantry.find(row => isFood(row) && nameKey(row[0]) === nameKey(food.name) && row[3] === food.expires
    && unitOf(row[2]).group === unitOf(food.unit).group && (food.label ? sameLabel(row[5] || "", food.label) : !row[5] || isNumberLabel(row[5])));

  // Refuses a food the Pantry has no room for
  function roomInPantry() {
    if (kitchenData.pantry.filter(row => String(row[0]).trim() !== "-").length >= MAX_PANTRY_ROWS) throw new BudgetInputError(`The Pantry can hold up to ${MAX_PANTRY_ROWS} foods. Delete some first.`);
  }

  // Two amounts of a scanned food, apart, in a Pantry row's unit: from one in all to another. (Each scan is worked out from all
  // of it that's in so far, food.had, so what's rounded off never adds up: all of it back out leaves what was there before)
  const between = (food, from, to, unit) => inUnit(to, food.unit, unit) - inUnit(from, food.unit, unit);

  // Put a scanned food in the Pantry: more of what's there, or a row of its own beside its others (one of made, then: the
  // rows these scans made). Gives back its row. One the Pantry keeps without an amount stays that way: it never runs out.
  function putIn(food, made) {
    const rows = kitchenData.pantry;
    const there = scannedRow(food);
    if (there) {
      if (there[1] !== null) there[1] = kitchenAmount(there[1] + between(food, food.had, food.had + food.amount, there[2]));
      return there;
    }
    roomInPantry();
    // (More of one that has no label but its number is the same one, with another day)
    const alike = rows.filter(row => isFood(row) && nameKey(row[0]) === nameKey(food.name));
    const plain = food.label ? null : alike.find(row => !row[5] || isNumberLabel(row[5]));
    if (plain && !plain[5]) plain[5] = labelRows(rows).get(plain) || "1";
    const label = food.label || (plain ? plain[5] : "");
    const row = [food.name, food.amount, food.unit, food.expires, null, ...(label ? [label] : [])];
    rows.splice(alike.length > 0 ? rows.lastIndexOf(alike.at(-1)) + 1 : rows.length, 0, row);
    for (const [each, own] of labelRows(rows, row)) if (nameKey(each[0]) === nameKey(row[0])) each[5] = own;
    shareLowAt(row, true);
    made.push({ name: row[0], unit: row[2], label: row[5] || "", expires: row[3] });
    return row;
  }

  // Take a scanned food back out, never below 0 (a meal may have used some since). A row the scans made goes once nothing's
  // left in it, whichever scan was its last.
  function takeBack(food, made) {
    const row = scannedRow(food);
    if (!row || row[1] === null) return;
    row[1] = Math.max(0, Math.round((row[1] - between(food, Math.max(0, food.had - food.amount), food.had, row[2])) * 1000) / 1000);
    const its = row[1] === 0 ? made.findIndex(one => scannedRow(one) === row) : -1;
    if (its === -1) return;
    made.splice(its, 1);
    kitchenData.pantry.splice(kitchenData.pantry.indexOf(row), 1);
  }

  // Scans, as one change. steps: each { now (put in the Pantry), was (taken back out: both are a move, to another day or
  // amount), code (a new barcode to keep with now's food first: [code, amount (in one), unit, label]) }. now and was are
  // { name, amount (all of it), unit, label, expires (a Date, MM/DD/YYYY, or null), had (how much of it these scans had in the
  // Pantry before this step; left out: none for now, and just the amount for was) }, and now's name can be one of the food's
  // others when there's a code. made: a list the caller keeps for all its scans, of the rows they made in the Pantry. It
  // resolves with scans, for each step: { food (now, as the Pantry has it), together (all the Pantry has of it there, in
  // words) }. Someone else saving first doesn't stop it: it's made again on the newest budget.
  function scanned(steps, made = []) {
    const kind = steps.every(step => !step.was) ? "in" : steps.every(step => !step.now) ? "out" : "moved";
    const several = steps.length > 1;
    const what = several ? `${steps.length} foods` : kitchenText((steps[0].now || steps[0].was).name, MAX_FOOD_NAME);
    const label = kind === "in" ? `scanned ${what} into the Pantry` : kind === "out" ? `took ${what} back out of the Pantry` : several ? `changed ${what} that were scanned` : `changed the ${what} that was scanned`;
    let madeBefore = null;
    return runBudgetAction("🥫 Pantry", () => {
      madeBefore ??= [...made];
      const rowsMade = [...madeBefore];
      const whole = (food, before = 0) => ({ ...food, had: food.had ?? before, name: foodName(food.name), amount: foodAmount(food.amount) || 1, unit: kitchenText(food.unit, MAX_FOOD_UNIT), label: kitchenText(food.label, MAX_FOOD_LABEL).replace(/^#(?=\d+$)/, ""), expires: kitchenExpires(food.expires) });
      const foods = steps.map(({ now, code }) => {
        if (!now) return null;
        const food = whole(now);
        if (!code) return food;
        const { name, label: called } = keepCode(food.name, code);
        return { ...food, name, label: called };
      });
      // (All in before any out, so a row that only changes its amount never goes and comes back)
      const rows = foods.map(food => food && putIn(food, rowsMade));
      for (const step of steps) if (step.was) takeBack(whole(step.was, step.was.amount), rowsMade);
      fits();
      made.splice(0, made.length, ...rowsMade);
      const said = steps.map((step, i) => foods[i] || whole(step.was));
      const called = (food) => `${food.name}${food.label ? ` (${isNumberLabel(food.label) ? "#" : ""}${food.label})` : ""}`;
      formEntryRow[3] = `${kind === "in" ? "Scanned" : kind === "out" ? "Took Back Out" : "Changed"}: ${said.slice(0, 12).map(called).join(", ")}${said.length > 12 ? `, and ${said.length - 12} more` : ""}`;
      formEntryRow[4] = several ? `Foods: ${said.length}` : `Amount: ${amountWords(said[0].amount, said[0].unit)}`;
      formEntryRow[5] = !several && said[0].expires ? `Expires: ${showStoredDate(said[0].expires)}` : "";
      return { scans: rows.map((row, i) => (row ? { food: { name: row[0], amount: foods[i].amount, unit: foods[i].unit, label: row[5] || "", expires: row[3] }, together: amountWords(row[1], row[2]) } : {})) };
    }, { label, dates: [], again: true });
  }

  /* ---------- Meals ---------- */

  // A meal as it's kept, from what a form has: fields { title, foods, notes, recipe (the recipe it was filled in from, or
  // null), start (YYYY-MM-DD), repeat ({ count, unit } or null), until (YYYY-MM-DD or null), amount (its Amount: a number
  // more than 0 up to LIMITS.mealAmount, to the hundredth; 1, or left out, keeps none), okay (the names of its foods it's OK
  // without: okayOf) }. It follows the recipe while its title, foods, and notes are the recipe's; changed at all, they're its
  // own from then on. keep: { id, skip, own, from, waiting, took } to keep. A repeating one lands from its from day (kept), or a new
  // one from its own first day, even one in the past: its days that passed become meals of their own (settleMeals), like a
  // repeating calendar entry's.
  function mealFrom(fields, keep = {}) {
    const start = kitchenDay(fields.start);
    if (!start) throw new BudgetInputError("Pick the day it's on.");
    const recipe = fields.recipe ? recipeById(fields.recipe) : null;
    const title = kitchenText(fields.title, MAX_TITLE);
    if (!title) throw new BudgetInputError("Give the meal a title.");
    const foods = foodRows(fields.foods);
    const notes = String(fields.notes ?? "").slice(0, MAX_KITCHEN_NOTES);
    const meal = { id: keep.id || newKitchenId(), start };
    const amount = fields.amount === undefined || fields.amount === null || fields.amount === "" ? 1 : Math.round(Number(fields.amount) * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0 || amount > LIMITS.mealAmount) throw new BudgetInputError(`Its Amount is how many times its foods it makes: a number more than 0, up to ${LIMITS.mealAmount}.`);
    if (amount !== 1) meal.amount = amount;
    if (fields.repeat) {
      meal.repeat = kitchenRepeat(fields.repeat);
      if (!meal.repeat) throw new BudgetInputError(`Pick how often it repeats: every 1 to ${LIMITS.frequencyCount} days, weeks, or months.`);
      const until = fields.until ? kitchenDay(fields.until) : "";
      if (fields.until && (!until || until < start)) throw new BudgetInputError("It can stop repeating on its first day or any day after.");
      if (until) meal.until = until;
      const skip = (keep.skip || []).filter(day => day >= start && (!until || day <= until));
      if (skip.length > 0) meal.skip = skip;
      if (keep.from) meal.from = keep.from;
      if (keep.own && Object.keys(keep.own).length > 0) meal.own = keep.own;
      if (keep.took) meal.took = keep.took;
    }
    const same = recipe && title === recipe.title && JSON.stringify(foods) === JSON.stringify(recipe.foods) && notes.trim() === recipe.notes.trim();
    if (same) {
      meal.recipe = recipe.id;
    } else {
      meal.title = title;
      meal.foods = foods;
      meal.notes = notes;
    }
    if (keep.waiting) meal.waiting = keep.waiting;
    const okay = okayIn(fields.okay, foods);
    if (okay.length > 0) meal.okay = okay;
    return meal;
  }

  // The foods marked OK that a meal still has, by the names it has them by
  function okayIn(okay, foods) {
    const marked = new Set((okay || []).map(foodKey));
    const names = new Map();
    for (const [name] of foods) if (marked.has(foodKey(name)) && !names.has(foodKey(name))) names.set(foodKey(name), name);
    return [...names.values()];
  }

  // A day changed by itself, as a repeating meal keeps it: its day, and what the form has (the recipe it follows, or its own
  // title, foods, and notes, and the foods it's OK without)
  const ownFrom = (made) => ({ start: made.start, ...(made.recipe ? { recipe: made.recipe } : { title: made.title, foods: made.foods, notes: made.notes }), ...(made.amount ? { amount: made.amount } : {}), ...(made.okay ? { okay: made.okay } : {}) });

  // A repeating meal's days of their own (or with foods marked OK by themselves), moved by as many days as the whole meal
  // (Every time, a new first day)
  const shiftOwn = (own, moved) => (own ? Object.fromEntries(Object.entries(own).map(([day, kept]) => [Repeats.plusDays(day, moved), kept])) : null);

  // The days repeating meals passed become meals of their own (a repeating entry never changes the past; each day before
  // today is an entry by itself): each day one landed on from its from day (its first, before it
  // had one) through yesterday is added as a one-time meal, as it showed then (a recipe's title, foods, and notes, kept as
  // its own), and it lands only from today on. Its days of their own that passed go with them (a changed one as it was, a
  // deleted one not at all); one whose last day passed goes once they're added (a day of its own still ahead stays, as a
  // meal by itself). Days more than a year back aren't added (roomForMeals lets those go first anyway), and the oldest
  // added go first past MAX_MEALS. What a day took from the Pantry goes with it, and is kept as long as it counts
  // (COUNTED_DAYS). Runs inside a change (the load's daily update, and before a meal is changed or deleted). Returns
  // whether anything changed.
  function settleMeals() {
    const now = formatToYMD(today);
    const yearAgo = formatToYMD(addDays(today, -365));
    const counted = Repeats.plusDays(now, -COUNTED_DAYS);
    const added = [];
    const past = (meal, day) => {
      const shown = mealView(meal);
      const took = day >= counted ? tookOn(meal, day) : null;
      return { id: newKitchenId(), start: day, title: shown.title, foods: shown.foods, notes: shown.notes, ...(shown.amount !== 1 ? { amount: shown.amount } : {}), ...(day >= now && meal.okay ? { okay: meal.okay } : {}), ...(took ? { took } : {}) };
    };
    let changed = false;
    for (const meal of kitchenData.meals) if (trimTook(meal, day => day >= counted)) changed = true;
    for (const meal of [...kitchenData.meals]) {
      if (!meal.repeat) continue;
      const from = meal.from || meal.start;
      const ended = !!meal.until && meal.until < now;
      if (from >= now && !ended) continue;
      changed = true;
      const days = mealDays(meal);
      const earliest = from > yearAgo ? from : yearAgo;
      if (earliest < now) {
        for (const { day, event } of Repeats.occurrences(days, earliest, Repeats.plusDays(now, -1))) if (!event.ownDay) added.push(past(meal, day));
      }
      const own = { ...(meal.own || {}) };
      for (const [day, kept] of Object.entries(own)) {
        if (!kept.deleted && !kept.moved && kept.start < now) {
          if (kept.start >= yearAgo) added.push(past(ownMeal(meal, day), kept.start));
          own[day] = { moved: kept.start };
        }
        if (day < now && (own[day].deleted || own[day].moved < now)) delete own[day];
      }
      if (ended) {
        for (const day of Object.keys(own)) if (!own[day].deleted && !own[day].moved) added.push({ ...past(ownMeal({ ...meal, own }, day), own[day].start) });
        kitchenData.meals = kitchenData.meals.filter(item => item !== meal);
        continue;
      }
      meal.from = now;
      if (Object.keys(own).length > 0) meal.own = own;
      else delete meal.own;
      const took = Object.entries(meal.took || {}).filter(([day]) => (own[day] ? !own[day].deleted && !own[day].moved : day >= now));
      if (took.length > 0) meal.took = Object.fromEntries(took);
      else delete meal.took;
      const skip = (meal.skip || []).filter(day => day >= now);
      if (skip.length > 0) meal.skip = skip;
      else delete meal.skip;
      const okayDays = Object.entries(meal.okayDays || {}).filter(([day]) => day >= now);
      if (okayDays.length > 0) meal.okayDays = Object.fromEntries(okayDays);
      else delete meal.okayDays;
    }
    if (!changed) return false;
    kitchenData.meals.push(...added);
    // (Past MAX_MEALS: the oldest that happened once go first)
    if (kitchenData.meals.length > MAX_MEALS) {
      const old = kitchenData.meals.filter(meal => !meal.repeat && meal.start < now).sort((a, b) => (a.start < b.start ? -1 : 1));
      const drop = new Set(old.slice(0, kitchenData.meals.length - MAX_MEALS).map(meal => meal.id));
      kitchenData.meals = kitchenData.meals.filter(meal => !drop.has(meal.id));
    }
    return true;
  }

  // Past MAX_MEALS, the oldest meals that happened once, more than a year ago, are let go first
  function roomForMeals() {
    if (kitchenData.meals.length <= MAX_MEALS) return;
    const yearAgo = formatToYMD(addDays(today, -365));
    const old = kitchenData.meals.filter(meal => !meal.repeat && meal.start < yearAgo).sort((a, b) => (a.start < b.start ? -1 : 1));
    const drop = new Set(old.slice(0, kitchenData.meals.length - MAX_MEALS).map(meal => meal.id));
    kitchenData.meals = kitchenData.meals.filter(meal => !drop.has(meal.id));
    if (kitchenData.meals.length > MAX_MEALS) throw new BudgetInputError(`You can have up to ${MAX_MEALS} meal entries. Delete some first.`);
  }

  // The foods a list of names marks OK, one list with another's change: before and after, a repeating meal's own list as
  // it was and as it is now, made to a list one of its days has
  function okayLike(list, before, after) {
    const has = (names, name) => names.some(other => foodKey(other) === foodKey(name));
    return [...list.filter(name => has(after, name) || !has(before, name)), ...after.filter(name => !has(before, name) && !has(list, name))];
  }
  const sameOkay = (a, b) => JSON.stringify(a.map(foodKey).sort()) === JSON.stringify(b.map(foodKey).sort());

  // Everything a meal shows but its day, to tell whether one is like another
  const looksOf = (meal) => {
    const { title, foods, notes, amount } = mealView(meal);
    return JSON.stringify([meal.recipe || null, title, foods, notes, amount]);
  };

  // The meals with one added or changed (saveMeal's fields and options), the ones given left as they are: { meals, ids (of
  // the one, or each day's, it is now) }
  function placeMeal(meals, fields, { id = null, day = null, scope = "all", ownDay = null } = {}) {
    if (!id) {
      const more = Array.isArray(fields.days) ? fields.days.filter(kitchenDay) : [];
      const made = [fields.start, ...more].map(start => mealFrom({ ...fields, start }));
      return { meals: [...meals, ...made], ids: made.map(meal => meal.id) };
    }
    const at = meals.findIndex(meal => meal.id === id);
    if (at === -1) throw new BudgetInputError("That meal isn't there anymore.");
    const old = meals[at];
    let meal;
    if (old.repeat && scope === "one" && day) {
      const its = ownDay && old.own && old.own[ownDay] ? ownMeal(old, ownDay) : old;
      const made = mealFrom({ ...fields, okay: fields.okay || okayOf(its, day), repeat: null, until: null });
      const okayDays = { ...(old.okayDays || {}) };
      delete okayDays[ownDay || day];
      meal = { ...old };
      if (its === old && made.start === day && looksOf(made) === looksOf(old)) {
        if (!sameOkay(made.okay || [], old.okay || [])) okayDays[day] = made.okay || [];
      } else {
        meal.own = { ...(old.own || {}), [ownDay || day]: ownFrom(made) };
      }
      if (Object.keys(okayDays).length > 0) meal.okayDays = okayDays;
      else delete meal.okayDays;
      if (Math.max(Object.keys(meal.own || {}).length, Object.keys(okayDays).length) > MAX_MEAL_SKIPS) throw new BudgetInputError(`A repeating meal can have up to ${MAX_MEAL_SKIPS} days changed by themselves.`);
    } else if (old.repeat && fields.repeat) {
      // (Opened from the Recurring page, the form shows its first day)
      const moved = Repeats.daysBetween(day || old.start, fields.start);
      const start = Repeats.plusDays(old.start, moved);
      const skip = (old.skip || []).map(skipped => Repeats.plusDays(skipped, moved));
      meal = mealFrom({ ...fields, okay: fields.okay || old.okay, start }, { id, skip, own: shiftOwn(old.own, moved), from: old.from, waiting: old.waiting, took: shiftOwn(old.took, moved) });
      const okayDays = Object.entries(shiftOwn(old.okayDays, moved) || {}).map(([on, list]) => [on, okayLike(list, old.okay || [], meal.okay || [])]).filter(([, list]) => !sameOkay(list, meal.okay || []));
      if (okayDays.length > 0) meal.okayDays = Object.fromEntries(okayDays);
    } else {
      // (One that happened once and repeats now lands from today: turning Repeat on never fills in days that passed)
      meal = mealFrom({ ...fields, okay: fields.okay || old.okay }, { id, waiting: old.waiting, ...(fields.repeat && !old.repeat ? { from: formatToYMD(today) } : {}) });
    }
    return { meals: meals.map((other, place) => (place === at ? meal : other)), ids: [id] };
  }

  // A new meal (id null), or a changed one. A repeating one's change is for every time (scope "all"), or for just the day
  // tapped (scope "one", day: YYYY-MM-DD; ownDay: the day it would have landed, for a day already its own), which is kept
  // in it as the form has it (own), the rest of its days as they are. For every time, the form shows the tapped day: the
  // days it moved by move the whole meal, and its days of their own stay as they are. The days that passed are meals of
  // their own first (settleMeals), so a change never reaches them.
  // A new meal (no id) can go on more days at once too: fields.days, its other days (YYYY-MM-DD, New Entry's More Start
  // Days), each the same meal on that day, all in the same change. A day of a repeating one that only had foods marked OK
  // (okayOf) stays like its others, with its list in okayDays. fields.okay left out keeps what was marked. Resolves with
  // moved too (foodsFollow's), for what's said about the Pantry, as every change to a meal does.
  function saveMeal(fields, { id = null, day = null, scope = "all", ownDay = null } = {}) {
    const title = kitchenText(fields.title, MAX_TITLE);
    const on = kitchenDay(fields.start) ? showDate(createSafeMidnight(fields.start, true)) : "";
    const more = !id && Array.isArray(fields.days) ? fields.days.filter(kitchenDay) : [];
    return run("🍽️ Meal Entries", `${id ? "changed" : "added"} ${title}${more.length > 0 ? ` on ${more.length + 1} days` : on ? ` on ${on}` : ""}`, () => {
      settleMeals();
      const before = countMeals();
      kitchenData.meals = placeMeal(kitchenData.meals, fields, { id, day, scope, ownDay }).meals;
      roomForMeals();
      learnFoods(foodRows(fields.foods));
      const { pantry, moved } = foodsFollow(before);
      fits();
      formEntryRow[3] = `${id ? "Changed" : "Added"}: ${title}`;
      const days = [on, ...more.map(start => showDate(createSafeMidnight(start, true)))].filter(Boolean);
      formEntryRow[4] = days.length > 0 ? `${fields.repeat ? "From" : "On"}: ${days.slice(0, 7).join(", ")}${days.length > 7 ? ` and ${days.length - 7} more` : ""}` : "";
      const okay = okayIn(fields.okay, foodRows(fields.foods));
      formEntryRow[5] = [fields.repeat ? `Repeats: ${repeatWords(fields.repeat)}` : "", okay.length > 0 ? `OK Without: ${okay.join(", ")}` : "", pantry].filter(Boolean).join(". ");
      return { moved };
    });
  }

  // A plan's meals (Ask Bob's Plan My Week), all in one change, so one Undo takes the plan back: each has a meal's fields
  // (mealFrom), happens once, and follows its recipe when it has one. keep: the ones that don't are put in the recipes too,
  // each title once (one the recipes have already isn't added again), and follow them from then on.
  function addPlan(meals, { keep = false } = {}) {
    const words = `${meals.length} meal${meals.length === 1 ? "" : "s"}`;
    return run("🍽️ Meal Entries", `planned ${words}`, () => {
      if (meals.length === 0) throw new BudgetInputError("Pick at least one meal.");
      settleMeals();
      const before = countMeals();
      const known = new Map(kitchenData.recipes.map(recipe => [cleanString(recipe.title), recipe.id]));
      const fresh = new Map();
      for (const meal of keep ? meals : []) {
        const title = cleanString(meal.title);
        if (!meal.recipe && !known.has(title) && !fresh.has(title)) fresh.set(title, meal);
      }
      const added = fresh.size > 0 ? putRecipes([...fresh.values()]) : [];
      for (const recipe of added) known.set(cleanString(recipe.title), recipe.id);
      for (const meal of meals) kitchenData.meals.push(mealFrom({ ...meal, recipe: meal.recipe || (keep && known.get(cleanString(meal.title))) || null, repeat: null, until: null }));
      roomForMeals();
      for (const meal of meals) learnFoods(foodRows(meal.foods));
      const { pantry, moved } = foodsFollow(before);
      fits();
      const days = [...new Set(meals.map(meal => meal.start))].sort().map(day => showDate(createSafeMidnight(day, true)));
      formEntryRow[3] = `Planned: ${meals.map(meal => kitchenText(meal.title, MAX_TITLE)).join(", ")}`;
      formEntryRow[4] = `On: ${days.slice(0, 7).join(", ")}${days.length > 7 ? ` and ${days.length - 7} more` : ""}`;
      formEntryRow[5] = [added.length > 0 ? `Recipes Added: ${added.map(recipe => recipe.title).join(", ")}` : "", pantry].filter(Boolean).join(". ");
      return { recipes: added.map(recipe => recipe.id), moved };
    });
  }

  // A repeating meal's day like its others again (at: the day it would have landed), whatever it was changed to, moved to, or
  // negated
  function restoreMealDay(id, at) {
    const meal = data().meals.find(item => item.id === id);
    const title = meal ? mealView(meal).title : "";
    const on = showDate(createSafeMidnight(at, true));
    return run("🍽️ Meal Entries", `restored ${title} on ${on}`, () => {
      settleMeals();
      const now = kitchenData.meals.find(item => item.id === id);
      if (!now || !now.own || !now.own[at]) throw new BudgetInputError("That meal's day can't be restored anymore. It may already be back.");
      const before = countMeals();
      const own = { ...now.own };
      delete own[at];
      if (Object.keys(own).length > 0) now.own = own;
      else delete now.own;
      const { pantry, moved } = foodsFollow(before);
      formEntryRow[3] = `Restored: ${title}`;
      formEntryRow[4] = `On: ${on}`;
      formEntryRow[5] = pantry;
      return { moved };
    });
  }

  // And moved to another day, as it is (day: the one it's on, ownDay: the one it would have landed, for a day already its own)
  function moveMealDay(id, { day, ownDay = null, to }) {
    const meal = data().meals.find(item => item.id === id);
    const its = meal && ownDay ? ownMeal(meal, ownDay) : meal;
    const shown = its ? mealView(its) : null;
    if (!shown) return Promise.resolve({ ok: false, message: "That meal isn't there anymore." });
    // (Back on its own day with nothing else about it changed, it's like the others again)
    const okay = okayOf(its, day);
    if (to === ownDay && looksOf(its) === looksOf(meal) && sameOkay(okay, meal.okay || [])) return restoreMealDay(id, ownDay);
    return saveMeal({ title: shown.title, start: to, foods: shown.foods, notes: shown.notes, amount: shown.amount, recipe: its.recipe || null, okay, repeat: null, until: null }, { id, day, scope: "one", ownDay });
  }

  // Delete a meal: every time (scope "all": the days that passed stay, as meals of their own), or just one day of a
  // repeating one, its Negate (kept in it as deleted, own, and its day says so; one with no days left from today on goes)
  function deleteMeal(id, { day = null, scope = "all", ownDay = null } = {}) {
    const meal = data().meals.find(item => item.id === id);
    const title = meal ? mealView(meal).title : "";
    const one = !!(meal && meal.repeat && scope === "one" && day);
    return run("🍽️ Meal Entries", `${one ? "negated" : "deleted"} ${title}${one ? ` on ${showDate(createSafeMidnight(day, true))}` : ""}`, () => {
      settleMeals();
      const at = kitchenData.meals.findIndex(item => item.id === id);
      if (at === -1) throw new BudgetInputError("That meal isn't there anymore.");
      const before = countMeals();
      const now = kitchenData.meals[at];
      if (one) {
        now.own = { ...(now.own || {}), [ownDay || day]: { deleted: true } };
        if (Object.keys(now.own).length > MAX_MEAL_SKIPS) throw new BudgetInputError(`A repeating meal can have up to ${MAX_MEAL_SKIPS} days changed by themselves.`);
        if (Repeats.nextDay(mealDays(now), formatToYMD(today)) === null) kitchenData.meals.splice(at, 1);
      } else {
        kitchenData.meals.splice(at, 1);
      }
      const { pantry, moved } = foodsFollow(before);
      formEntryRow[3] = `${one ? "Negated" : "Deleted"}: ${title}`;
      formEntryRow[4] = one ? `On: ${showDate(createSafeMidnight(day, true))}` : "";
      formEntryRow[5] = pantry;
      return { moved };
    });
  }

  // "Every 2 Weeks"
  function repeatWords(repeat) {
    const unit = repeat.unit.slice(0, -1);
    return repeat.count === 1 ? `Every ${capitalize(unit)}` : `Every ${repeat.count} ${capitalize(repeat.unit)}`;
  }

  // The Meals fractal's color (the budget's, like Holidays')
  function saveColor(color) {
    return runBudgetAction("🍽️ Meals", () => {
      const picked = String(color ?? "").toLowerCase();
      if (!/^#[0-9a-f]{6}$/.test(picked)) throw new BudgetInputError("Pick a color for it.");
      kitchenData.color = picked;
      formEntryRow[3] = "New color";
      return {};
    });
  }

  // Meals Quick Calendar icons queued (the API's fractal_waiting: [{ id, meal }]) join the budget's Meals. One already in it
  // (a meal keeps the number it waited under) isn't added again. Resolves to { ok }.
  function takeWaitingMeals(items) {
    const fresh = items.filter(item => !data().meals.some(meal => meal.waiting === item.id));
    if (fresh.length === 0) return Promise.resolve({ ok: true });
    const named = fresh.length === 1 ? kitchenText(fresh[0].meal.title, MAX_TITLE) : `${fresh.length} meals`;
    return run("🍽️ Meal Entries", `added ${named} from Quick Calendar`, () => {
      const adding = fresh.filter(item => !kitchenData.meals.some(meal => meal.waiting === item.id));
      const before = countMeals();
      for (const item of adding) kitchenData.meals.push(mealFrom(item.meal, { waiting: item.id }));
      roomForMeals();
      learnFoods(adding.flatMap(item => foodRows(item.meal.foods)));
      const { pantry, moved } = foodsFollow(before);
      fits();
      formEntryRow[3] = `Added From Quick Calendar: ${adding.map(item => kitchenText(item.meal.title, MAX_TITLE)).join(", ")}`;
      formEntryRow[5] = pantry;
      return { moved };
    });
  }

  /* ---------- A meal's foods, out of the Pantry and back in it ---------- */
  // The Pantry counts meals the way In Bank counts entries. One on a day ahead has its foods come out once its day is here
  // (useMeals). One added to today, or moved to it, has them come out in the same change, and deleted, or moved to a day
  // ahead, they go back in with that change (foodsFollow), so one Undo takes back both. The last week's days
  // (COUNTED_DAYS) work like today; a meal before that was eaten long ago, so tidying up old ones never fills the Pantry.
  // What a meal took is kept with it (took), since the Pantry may not have had all it needed: rows of [name, amount, unit,
  // expires, label], like the Pantry's rows it came from. A food that was there with none of it used up is a row too: null
  // for one the meal needs no amount of, and 0 for one the Pantry keeps without an amount. A repeating meal keeps each
  // day's by the day it landed ({ day: rows }), until that day's a meal of its own (settleMeals).
  const keepTook = (meal, lands, took) => { meal.took = lands ? { ...meal.took, [lands]: took } : took; };

  // Keep only what a meal took on the days that pass (keep: a day's test). A repeating meal's day of its own goes by the day
  // it's on; one that's deleted, or a meal of its own by now, has none. Returns whether any went.
  function trimTook(meal, keep) {
    if (!meal.took || (!meal.repeat && keep(meal.start))) return false;
    const all = meal.repeat ? Object.entries(meal.took) : [];
    const kept = all.filter(([lands]) => {
      const { start } = (meal.own && meal.own[lands]) || { start: lands };
      return !!start && keep(start);
    });
    if (kept.length > 0) meal.took = Object.fromEntries(kept);
    else delete meal.took;
    return !meal.repeat || kept.length < all.length;
  }

  // Take a meal's foods out of the Pantry, each from the one that expires soonest on, as far as there's any, never below 0
  // (stock: the Pantry's as it is now, for as many meals as come out together). Returns what it took.
  function takeOut(stock, foods) {
    const took = [];
    for (const food of foods) {
      const there = take(stock, food);
      const lots = stock.lots(foodKey(food[0]));
      if (!food[1] || lots.some(lot => lot.amount === null)) {
        if (there) took.push([food[0], food[1] ? 0 : null, "", "", ""]);
        continue;
      }
      for (const lot of lots) {
        const row = kitchenData.pantry[lot.row];
        const left = lot.amount > NONE_LEFT ? Math.round((lot.amount / lot.unit.factor) * 1000) / 1000 : 0;
        const used = Math.round((row[1] - left) * 1000) / 1000;
        if (used <= 0) continue;
        took.push([row[0], used, row[2], row[3], row[5] || ""]);
        row[1] = left;
      }
    }
    return took;
  }

  // The Pantry's row that what a meal took came from: the same food, day, label, and unit, or else the nearest to it of the
  // same food and day (undefined when there's none)
  function rowOf(rows, name, unit, expires, label) {
    const alike = rows.filter(row => isFood(row) && foodKey(row[0]) === foodKey(name) && row[3] === expires && unitOf(row[2]).group === unitOf(unit).group);
    const labeled = alike.filter(row => nameKey(row[0]) === nameKey(name) && sameLabel(row[5] || "", label));
    return labeled.find(row => row[2] === unit) || labeled[0] || alike.find(row => row[2] === unit) || alike[0];
  }

  // Put what a meal took back in the Pantry, on the rows it came from (rowOf). One that isn't there anymore is a food there
  // again (when the Pantry has room).
  function putBack(took) {
    const rows = kitchenData.pantry;
    for (const [name, amount, unit, expires, label] of took) {
      if (!amount) continue;
      const its = rowOf(rows, name, unit, expires, label);
      if (its) {
        if (its[1] !== null) its[1] = kitchenAmount(its[1] + inUnit(amount, unit, its[2]));
        continue;
      }
      if (rows.filter(isFood).length >= MAX_PANTRY_ROWS) continue;
      const row = [name, amount, unit, expires, null, ...(label ? [label] : [])];
      const last = rows.findLastIndex(other => isFood(other) && foodKey(other[0]) === foodKey(name));
      rows.splice(last === -1 ? rows.length : last + 1, 0, row);
      for (const [each, own] of labelRows(rows, row)) if (nameKey(each[0]) === nameKey(name)) each[5] = own;
      shareLowAt(row, true);
    }
  }

  // The meals the Pantry counts as they are now, for foodsFollow: { meals: [{ meal, day, lands (a repeating one's day it
  // would have landed, or "" for one that happens once), foods (as text), took }], due (are any still to come out?) }
  function countMeals() {
    const now = formatToYMD(today);
    const meals = mealsBetween(Repeats.plusDays(now, -COUNTED_DAYS), now, kitchenData.meals).map(({ meal, day }) => (
      { meal, day, lands: landsOf(meal, day), foods: JSON.stringify(mealFoods(meal)), took: tookOn(meal, day) }));
    return { meals, due: dueMeals().length > 0 };
  }

  // The day a repeating meal's day would have landed, or "" for a meal that happens once
  function landsOf(meal, day) {
    return meal.repeat ? meal.ownDay || day : "";
  }

  // After a change to the meals, their foods follow them (before: countMeals, from just before it): what each one that's
  // gone, or needs other foods now, took goes back in the Pantry, and what the new and changed ones need comes out, with
  // this device's switch on (a changed one's always, when it had come out). One that stayed keeps what it took, and one
  // that never came out on its day (the switch was off, or an Undo put its foods back) stays that way on that day. recipes:
  // the change was to a recipe, so only today's meals follow it, not the days that passed. undone: it was an Undo (or a
  // Redo) without the Pantry, so a meal it put back that used none of it up is as it was, and so is every one when the
  // change moved nothing (moved: it did, but the Pantry has changed since; traded: it didn't, and its meals are just as it
  // left them, so each one it put back has its record as it was). Returns { pantry (what moved, in words, for Change Logs),
  // moved ("out", "back", "both", or "") }.
  function foodsFollow(before, { recipes = false, undone = false, moved = false, traded = false } = {}) {
    const set = settings();
    const now = formatToYMD(today);
    const { meals } = countMeals();
    const byId = new Map();
    for (const one of meals) {
      if (!byId.has(one.meal.id)) byId.set(one.meal.id, []);
      byId.get(one.meal.id).push(one);
    }
    // (Each with the one it was: a repeating meal's by the day it landed, one that repeats now, or stopped, by its id, and a
    // day of its own that stayed where it is as the rest of them moved, by its day)
    const was = new Map();
    const back = [];
    for (const old of before.meals) {
      const its = (byId.get(old.meal.id) || []).filter(one => !was.has(one));
      const one = its.find(one => one.lands === old.lands) || its.find(one => !one.lands || !old.lands) || its.find(one => one.day === old.day && one.foods === old.foods);
      if (one) was.set(one, old);
      // (One that used nothing, like one that wasn't made, needs its foods on the day it's moved to, and an Undo of that puts
      // them back)
      const nothing = undone ? one && one.took : old.took;
      const again = !!one && !!old.took && !!nothing && one.day !== old.day && usedUp(nothing) === "" && (!undone || usedUp(old.took) !== "");
      // (So does one from before the switch was turned on, moved to a day since)
      const fresh = !undone && !!one && !old.took && one.day !== old.day && old.day < set.useSince;
      if (one && !again && !fresh && (one.foods === old.foods || (recipes && one.day < now))) one.stays = true;
      else if (old.took) back.push(...old.took);
    }
    // (What the meals that go took is just what the ones put back had: they trade it, and the Pantry stays)
    const trade = traded || undone && !moved && usedUp(back) === usedUp(meals.flatMap(one => (!one.stays && one.took) || []));
    if (trade) back.length = 0;
    putBack(back);
    const stock = stockToUse(stockOf(kitchenData.pantry));
    const out = [];
    for (const one of meals) {
      const old = was.get(one);
      if (undone && !one.stays && one.took && (trade || usedUp(one.took) === "")) continue;
      // (Put back by an Undo with a record of its own that used just as much of the same, it keeps that one)
      const same = undone && one.stays && one.took && old.took && usedUp(one.took) === usedUp(old.took);
      if (!same && !(traded && one.stays)) one.took = one.stays ? old.took : null;
      if (one.stays) continue;
      const neverDid = old && !old.took && old.foods !== "[]" && old.day === one.day && old.day <= kitchenData.usedThrough;
      if (!(old && old.took) && (neverDid || !set.useMeals || one.day < set.useSince)) continue;
      one.took = takeOut(stock, mealFoods(one.meal));
      // (What it found there before the change, using none of it up, it still found: notTaken)
      const still = (name) => mealFoods(one.meal).some(food => foodKey(food[0]) === foodKey(name)) && !one.took.some(row => foodKey(row[0]) === foodKey(name));
      if (old && old.took && !undone) one.took.push(...old.took.filter(row => !row[1] && still(row[0])));
      out.push(...one.took);
    }
    const kept = new Map(kitchenData.meals.map(meal => [meal.id, meal]));
    const counted = Repeats.plusDays(now, -COUNTED_DAYS);
    for (const meal of kitchenData.meals) trimTook(meal, day => undone && day < counted); // (Undo puts older ones back as they were)
    for (const { meal, lands, took } of meals) if (took) keepTook(kept.get(meal.id), lands, took);
    // (Every meal through today came out now, unless some are still to: useMeals does those)
    if (set.useMeals && !before.due && now > kitchenData.usedThrough) kitchenData.usedThrough = now;
    return movedWords(out, back);
  }

  // How much of the Pantry's rows was used up (takeOut's rows), as text to compare: "" for none
  function usedUp(rows) {
    const used = new Map();
    for (const [name, amount, unit, expires, label] of rows) {
      if (!amount) continue;
      const row = [nameKey(name), unit, expires, label].join("|");
      used.set(row, (used.get(row) || 0) + Math.round(amount * 1000));
    }
    return [...used].map(([row, amount]) => `${row}|${amount}`).sort().join("\n");
  }

  // What came out of the Pantry and went back in, less what did both: foodsFollow's { pantry, moved } (apart: each of a
  // food's rows by itself, named with its label)
  function movedWords(out, back, apart = false) {
    const kinds = new Map();
    for (const [rows, sign] of [[out, 1], [back, -1]]) {
      for (const [name, amount, unit, expires, label] of rows) {
        if (!amount) continue;
        const key = `${foodKey(name)}|${unitOf(unit).group}${apart ? `|${expires}|${label}` : ""}`;
        if (!kinds.has(key)) kinds.set(key, { name: apart && label ? `${name} ${isNumberLabel(label) ? "#" : ""}${label}` : name, unit, amount: 0 });
        const kind = kinds.get(key);
        kind.amount += sign * inUnit(amount, unit, kind.unit);
      }
    }
    const words = (sign) => [...kinds.values()].map(({ name, unit, amount }) => ({ name, unit, amount: Math.round(sign * amount * 1000) / 1000 }))
      .filter(({ amount }) => amount > 0).map(({ name, unit, amount }) => `${name} (${amountWords(amount, unit)})`).join(", ");
    const [went, came] = [words(1), words(-1)];
    return {
      pantry: [went ? `Out Of The Pantry: ${went}` : "", came ? `Back In The Pantry: ${came}` : ""].filter(Boolean).join(". "),
      moved: went && came ? "both" : went ? "out" : came ? "back" : ""
    };
  }

  // What's said about the Pantry after a change to a meal (moved: foodsFollow's), or ""
  const pantryWords = (moved) => ({ out: " Its foods came out of the Pantry.", back: " Its foods are back in the Pantry.", both: " The Pantry changed with it." }[moved] || "");

  // The meals whose foods are due to come out of the Pantry: from the day after the last day that did (or the day this
  // device turned Use Meals From The Pantry on, when that's later) through today, each once
  function dueMeals() {
    const set = settings();
    if (!set.useMeals) return [];
    const last = formatToYMD(today);
    const used = data().usedThrough;
    let from = set.useSince || last;
    if (used && Repeats.plusDays(used, 1) > from) from = Repeats.plusDays(used, 1);
    if (from > last) return [];
    return mealsBetween(from, last).filter(({ meal, day }) => !tookOn(meal, day) && mealView(meal).foods.length > 0);
  }

  // Take the meals that are due out of the Pantry (with this device's switch on). Logged as a change of its own.
  let using = null;
  function useMeals() {
    if (using) return using;
    if (typeof workspaceLoaded === "undefined" || !workspaceLoaded || SNAPSHOT_KEY || given || dueMeals().length === 0) return Promise.resolve(null);
    using = runBudgetAction("🍽️ Meals From The Pantry", () => {
      settleMeals();
      const due = dueMeals();
      if (due.length === 0) throw new BudgetInputError("");
      const now = formatToYMD(today);
      const counted = Repeats.plusDays(now, -COUNTED_DAYS);
      const stock = stockToUse(stockOf(kitchenData.pantry));
      const kept = new Map(kitchenData.meals.map(meal => [meal.id, meal]));
      for (const { meal, day } of due) {
        const took = takeOut(stock, mealFoods(meal));
        if (day >= counted) keepTook(kept.get(meal.id), landsOf(meal, day), took);
      }
      // (A kitchen too full to keep what each took still has its foods come out)
      if (tooBig()) for (const meal of kitchenData.meals) delete meal.took;
      kitchenData.usedThrough = now;
      const days = [...new Set(due.map(item => item.day))];
      formEntryRow[3] = `Meals: ${due.length}`;
      formEntryRow[4] = `Days: ${days.slice(0, 7).map(ymd => showDay(createSafeMidnight(ymd, true))).join(", ")}${days.length > 7 ? ", ..." : ""}`;
      return {};
    }).finally(() => { using = null; });
    return using;
  }

  /* ---------- What meals used ---------- */
  // The day after a meal, Home asks which foods it used (Kitchen UI.js openUsed), with this device's switch on (askUsed).
  // What came out of the Pantry for it is picked, and the Pantry's others of the same food (another label, or another
  // expiration day) can be picked instead. The answer changes what the meal took (took), and the Pantry by the difference.
  // The budget keeps the last day answered for (askedThrough), so it's asked once, on one device.

  const likeOf = (meal) => JSON.stringify([mealTitle(meal), mealFoods(meal)]);

  // The meals to ask about, through yesterday and no further back than the days the Pantry counts (COUNTED_DAYS): the ones
  // not answered for yet, or with all, every one of them. Left out: a meal whose foods never came out, and one with nothing
  // to change. { through (the last day: yesterday), meals: [{ id, day, lands (landsOf: two days of a repeating one can be
  // moved to the same day), like (its title and foods, as text), title, made (false: answered for, and it used nothing),
  // foods, none (the names of its foods the Pantry has none of) }] }. foods: [{ name, need ([amount, unit] for all of it, or
  // null), rows (what expires first is first) }], and rows: [{ row ([name, amount, unit, expires, label]: which of the
  // Pantry's it is, and how much of it came out), label (as it's shown), used (did any?), there (how much it had before any
  // of these meals) }].
  function usedMeals({ all = false } = {}) {
    const through = Repeats.plusDays(formatToYMD(today), -1);
    let from = Repeats.plusDays(through, 1 - COUNTED_DAYS);
    const asked = data().askedThrough;
    if (!all && asked && asked >= from) from = Repeats.plusDays(asked, 1);
    if (given || from > through) return { through, meals: [] };
    const pantry = data().pantry;
    const those = mealsBetween(from, through).map(({ meal, day }) => ({ meal, day, took: tookOn(meal, day) })).filter(({ took }) => took);
    // (What each of the Pantry's rows had before them: what it has now, and what they took from it)
    const had = new Map();
    const its = ([name, , unit, expires, label]) => rowOf(pantry, name, unit, expires, label);
    for (const { took } of those) for (const row of took) if (row[1] && its(row)) had.set(its(row), (had.get(its(row)) || 0) + inUnit(row[1], row[2], its(row)[2]));
    const round = (amount) => Math.round(amount * 1000) / 1000;
    const until = ({ row }) => (row[3] ? formatToYMD(createSafeMidnight(row[3], true)) : "9999");
    const meals = those.map(({ meal, day, took }) => {
      const foods = new Map();
      const food = (name) => {
        if (!foods.has(foodKey(name))) foods.set(foodKey(name), { name, needs: [], rows: [] });
        return foods.get(foodKey(name));
      };
      for (const [name, amount, unit] of mealFoods(meal)) food(name).needs.push([amount, unit]);
      for (const row of took) if (row[1]) food(row[0]);
      const none = [];
      for (const [key, { name, needs, rows }] of foods) {
        const from = took.filter(row => row[1] && foodKey(row[0]) === key);
        for (const one of pantry) {
          if (!isFood(one) || foodKey(one[0]) !== key || one[1] === null) continue;
          const used = round(from.filter(row => its(row) === one).reduce((sum, row) => sum + inUnit(row[1], row[2], one[2]), 0));
          const there = round(one[1] + (had.get(one) || 0));
          if (there > 0) rows.push({ row: [one[0], used || null, one[2], one[3], one[5] || ""], label: labelOf(one), used: used > 0, there });
        }
        // (One that's gone from the Pantry since is still what it used)
        for (const row of from) if (!its(row)) rows.push({ row: [...row], label: isNumberLabel(row[4] || "") ? "" : row[4] || "", used: true, there: row[1] });
        if (rows.length === 0 && !pantry.some(one => isFood(one) && foodKey(one[0]) === key)) none.push(name);
        const group = needs.length > 0 && needs[0][0] ? unitOf(needs[0][1]).group : null;
        const known = group !== null && needs.every(([amount, unit]) => amount && unitOf(unit).group === group);
        const need = known ? [round(needs.reduce((sum, [amount, unit]) => sum + inUnit(amount, unit, needs[0][1]), 0)), needs[0][1]] : null;
        rows.sort((a, b) => (until(a) < until(b) ? -1 : until(a) > until(b) ? 1 : 0));
        foods.set(key, { name, need, rows });
      }
      return { id: meal.id, day, lands: landsOf(meal, day), like: likeOf(meal), title: mealTitle(meal), made: day > asked || took.some(row => row[1]), foods: [...foods.values()].filter(({ rows }) => rows.length > 0), none };
    });
    return { through, meals: meals.filter(({ foods }) => foods.length > 0) };
  }

  // Does Home ask now? Only with both switches on, once a day on a device (answered or not), and never someone who can only
  // look at the budget.
  const canAsk = () => settings().useMeals && settings().askUsed && !given && !budgetViewOnly();
  const asksNow = () => canAsk() && settings().asked[budgetInfo?.id] !== formatToYMD(today) && usedMeals().meals.length > 0;

  // Home asked, on this device: not again until another day
  function askedToday() {
    const now = formatToYMD(today);
    const asked = Object.fromEntries(Object.entries(settings().asked).filter(([, day]) => day === now));
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...settings(), asked: { ...asked, [budgetInfo?.id]: now } })); } catch {}
    settingsRead = null;
  }

  // Keep what meals used. answers: [{ id, day, lands, like, made (false: it wasn't, so it used nothing), used ([[name,
  // amount, unit, expires, label]]: how much of which of the Pantry's rows) }]; through: usedMeals'. Only the difference
  // moves: what a meal took and didn't use goes back, and what it used and hadn't taken comes out, never below 0. Run again
  // on a newer copy of the budget, it gives the same: a repeating meal's passed day is a meal of its own there, with an id of
  // its own, so one that isn't found by its id is found by its day and what it's like.
  function settleUsed(answers, through) {
    return run("🍽️ What Meals Used", "What meals used", () => {
      const knew = new Set(kitchenData.meals.map(meal => meal.id));
      settleMeals();
      const days = answers.map(answer => answer.day).sort();
      const those = answers.length > 0 ? mealsBetween(days[0], days[days.length - 1], kitchenData.meals) : [];
      const same = (row) => JSON.stringify([nameKey(row[0]), row[2], row[3], cleanString(row[4] || "")]);
      const kept = new Map(kitchenData.meals.map(meal => [meal.id, meal]));
      const found = new Map(answers.map(({ id, day, lands }, at) => [at, those.find(({ meal, day: on }) => meal.id === id && on === day && landsOf(meal, on) === lands)]));
      const back = [];
      const changes = [];
      for (const [at, { day, like, made, used }] of answers.entries()) {
        if (!found.get(at)) {
          // (With two alike that day, it's the one that only just became a meal of its own)
          const alike = those.filter(item => item.day === day && likeOf(item.meal) === like && ![...found.values()].includes(item));
          found.set(at, alike.find(item => !knew.has(item.meal.id)) || alike[0]);
        }
        const one = found.get(at);
        const took = one && tookOn(one.meal, day);
        if (!took) continue; // (Deleted, moved, or changed, since)
        const now = new Map();
        for (const [name, typed, unit, expires, label] of made ? used : []) {
          const row = [kitchenText(name, MAX_FOOD_NAME), foodAmount(typed), unit, expires, label];
          if (!row[1]) continue;
          if (now.has(same(row))) now.get(same(row))[1] = kitchenAmount(now.get(same(row))[1] + row[1]);
          else now.set(same(row), row);
        }
        const next = [];
        for (const row of took) {
          if (!row[1]) {
            if (made) next.push(row);
            continue;
          }
          const still = now.get(same(row));
          const stays = still ? Math.min(still[1], row[1]) : 0;
          if (stays > 0) next.push([row[0], stays, ...row.slice(2)]);
          if (still) still[1] = Math.round((still[1] - stays) * 1000) / 1000;
          const left = Math.round((row[1] - stays) * 1000) / 1000;
          if (left > 0) back.push([row[0], left, ...row.slice(2)]);
        }
        changes.push({ one, next, more: [...now.values()].filter(row => row[1] > 0) });
      }
      putBack(back);
      const out = [];
      for (const { one, next, more } of changes) {
        for (const row of more) {
          const its = rowOf(kitchenData.pantry, row[0], row[2], row[3], row[4]);
          if (!its || !its[1]) continue;
          const wanted = inUnit(row[1], row[2], its[2]);
          const used = Math.min(wanted, its[1]);
          its[1] = Math.round((its[1] - used) * 1000) / 1000;
          const taken = [its[0], used, its[2], its[3], its[5] || ""];
          out.push(taken);
          const there = next.find(old => old[1] && same(old) === same(taken));
          if (there) there[1] = kitchenAmount(there[1] + used);
          else next.push(taken);
        }
        keepTook(kept.get(one.meal.id), landsOf(one.meal, one.day), next);
      }
      if (through > kitchenData.askedThrough && through < formatToYMD(today)) kitchenData.askedThrough = through;
      fits();
      const { pantry, moved } = movedWords(out, back, true);
      const which = [...new Set(changes.map(({ one }) => one.day))];
      formEntryRow[3] = `Meals: ${changes.length}`;
      formEntryRow[4] = `Days: ${which.map(ymd => showDay(createSafeMidnight(ymd, true))).join(", ")}`;
      formEntryRow[5] = pantry || "Just what came out of the Pantry";
      return { moved };
    }, true);
  }

  // Once the budget's in (and on the day it changes), the meals that are due come out of the Pantry
  if (window.workspaceReady) window.workspaceReady.then((loaded) => { if (loaded) useMeals(); });

  //#endregion

  return {
    MEALS_ID,
    EXPIRES_SOON_DAYS,
    data,
    useData,
    isWaiting,
    checkMeal: (fields) => mealFrom(fields),
    ownMeal,
    settleMeals,
    takeWaitingMeals,
    changed,
    recipeById,
    recipesInOrder,
    mealView,
    mealAmount,
    mealFoods,
    mealTitle,
    mealDays,
    mealsBetween,
    nameKey,
    foodKey,
    unitOf,
    inUnit,
    showAmount,
    amountWords,
    foodRows,
    shortOn,
    shortFoods,
    canMake,
    lacking,
    planDays,
    settings,
    setSetting,
    dayNeeds,
    dayGlows,
    dayWords,
    mealShortOf,
    countMeals,
    foodsFollow,
    pantryWords,
    mealNeeds,
    standIns,
    okayOf,
    saveRecipe,
    addRecipes,
    addPlan,
    stockAfter,
    deleteRecipe,
    savePantryFood,
    setLowAt,
    isLow,
    lowFoods,
    labelOf,
    labelsFor,
    togetherWords,
    covers,
    rowName,
    expiresIn,
    expiresWords,
    expiringFoods,
    expiringToBuy,
    saveFood,
    foodByCode,
    scanned,
    scannedAs,
    saveMeal,
    deleteMeal,
    restoreMealDay,
    moveMealDay,
    repeatWords,
    saveColor,
    useMeals,
    usedMeals,
    canAsk,
    asksNow,
    askedToday,
    settleUsed
  };
})();
