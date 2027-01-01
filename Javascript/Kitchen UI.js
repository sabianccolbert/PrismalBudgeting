// Kitchen UI: the kitchen's windows and fields (Kitchen.js has the data and the changes): a recipe's window, a meal's (New
// Entry's Meal, a Meals entry tapped on the calendar, and a recipe's + on the Kitchen tab), the rows of foods a recipe or a
// meal has (amount, unit, and name: the name offers the foods list's names, and a known one fills in the unit it was used
// with last), the list of recipes with a search box as its first line, Ask Bob's plan of meals to look over, a recipe to
// share with him, and What Was Used?, asked the day after a meal. Home, the Kitchen tab, Recurring, Ask Bob, and the Quick
// Calendar page use it.

window.KitchenUI = (() => {
  "use strict";

  const el = (tag, className = "", text = "") => BudgetUI.element(tag, className, text);
  const own = (node) => BudgetUI.noTranslate(node);
  const toast = (message, warning = false) => BudgetUI.showToast(message, warning);
  const NAMES_LIST = "kitchenFoodNames";
  const REPEAT_UNITS = [{ value: "days", label: "Days" }, { value: "weeks", label: "Weeks" }, { value: "months", label: "Months" }];

  // How meals are saved: the budget's (Kitchen.js), or the Quick Calendar page's own (its icon's key: they wait there)
  let store = null;
  const useStore = (given) => { store = given; };

  // =====================================================================
  // #region FOODS
  // =====================================================================

  // The foods list's names (and other names), for any food box to offer as it's typed in (a datalist, made once a page)
  function foodNames() {
    let list = document.getElementById(NAMES_LIST);
    if (!list) {
      list = el("datalist");
      list.id = NAMES_LIST;
      document.body.append(list);
    }
    const names = Kitchen.data().foods.flatMap(row => [row[0], ...(row[2] || [])]);
    list.replaceChildren(...names.map((name) => {
      const option = el("option");
      option.value = name;
      return option;
    }));
    return list;
  }
  document.addEventListener("budget:updated", () => { if (document.getElementById(NAMES_LIST)) foodNames(); });

  // The unit a food was used with last, from the foods list ("" when it isn't there, or has none)
  function unitFor(name) {
    const key = Kitchen.nameKey(name);
    if (!key) return "";
    const row = Kitchen.data().foods.find(item => Kitchen.nameKey(item[0]) === key || (item[2] || []).some(alias => Kitchen.nameKey(alias) === key));
    return row ? row[1] : "";
  }

  // A food's name box: it offers the foods list's names, and a name it knows fills in an empty unit box with the unit used
  // last
  function foodNameBox(value, unitBox, label = "Food") {
    const box = el("input", "textInput foodName");
    box.type = "text";
    box.value = value || "";
    box.placeholder = label;
    box.maxLength = MAX_FOOD_NAME;
    box.autocomplete = "off";
    box.setAttribute("list", NAMES_LIST);
    box.setAttribute("aria-label", label);
    const fill = () => {
      if (unitBox.value.trim()) return;
      const unit = unitFor(box.value);
      if (unit) unitBox.value = unit;
    };
    box.addEventListener("change", fill);
    box.addEventListener("input", () => { if (Kitchen.data().foods.some(row => row[0] === box.value)) fill(); });
    return box;
  }

  // The usual fractions as buttons, under the amount box being typed in on a phone or a tablet: their number keys have no /.
  // One goes after a whole number that's there ("2" is "2 1/2"), or in place of anything else. withFractions: a box that
  // gets them, made again each time (a window turns its buttons off as it saves).
  const FRACTIONS = ["1/4", "1/3", "1/2", "2/3", "3/4"];
  const fractionBoxes = new WeakSet();
  let fractionKeys = null;
  function withFractions(box) {
    fractionBoxes.add(box);
    // (Once the tap that came or went is over, so nothing moves from under it)
    for (const kind of ["focus", "blur"]) box.addEventListener(kind, () => setTimeout(placeFractions, 250));
    return box;
  }
  function placeFractions() {
    const box = document.activeElement;
    if (fractionKeys && (fractionKeys.contains(box) || fractionKeys.box === box)) return;
    if (fractionKeys) fractionKeys.remove();
    fractionKeys = null;
    if (!fractionBoxes.has(box) || !matchMedia("(pointer: coarse)").matches) return;
    fractionKeys = own(el("div", "fractionKeys"));
    fractionKeys.box = box;
    fractionKeys.setAttribute("role", "group");
    fractionKeys.setAttribute("aria-label", "Fractions");
    // (The box keeps its focus, so the keyboard stays up)
    fractionKeys.addEventListener("pointerdown", (event) => event.preventDefault());
    fractionKeys.append(...FRACTIONS.map((part) => {
      const key = el("button", "budgetButton", part);
      key.type = "button";
      key.addEventListener("click", () => typeFraction(box, part));
      return key;
    }));
    const line = box.closest(".foodRow, .usedRow, .scanCodeRow, .scanMuch");
    if (!line) box.after(fractionKeys);
    else line.insertBefore(fractionKeys, line.querySelector(":scope > .foodNeed, :scope > .panelHint"));
  }
  function typeFraction(box, part) {
    const picked = box.value !== "" && box.selectionStart === 0 && box.selectionEnd === box.value.length;
    const whole = picked ? 0 : Number(/^\s*(\d+)(?:\s+\d+\/\d+)?\s*$/.exec(box.value)?.[1] || 0);
    const text = whole > 0 ? `${whole} ${part}` : part;
    if (text.length > box.maxLength) return;
    box.value = text;
    box.focus({ preventScroll: true });
    box.setSelectionRange(text.length, text.length);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  }

  // An amount box (a number, like 2, 0.5, or 1/2) and a unit box (like lbs or g)
  function amountBox(value, label = "Amount") {
    const box = el("input", "textInput foodAmount");
    box.type = "text";
    box.inputMode = "decimal";
    box.autocomplete = "off";
    box.placeholder = "0";
    box.maxLength = 12;
    box.value = value === null || value === undefined ? "" : Kitchen.showAmount(value);
    box.setAttribute("aria-label", label);
    return withFractions(box);
  }
  function unitBox(value, label = "Unit, like lbs or g") {
    const box = el("input", "textInput foodUnit");
    box.type = "text";
    box.autocomplete = "off";
    box.placeholder = "Unit";
    box.maxLength = MAX_FOOD_UNIT;
    box.value = value || "";
    box.setAttribute("aria-label", label);
    return box;
  }

  // A recipe's or a meal's foods: a row for each (amount, unit, name, and × to take it off), and + Food. value(): the rows
  // as typed, [[name, amount, unit]]; set(rows) puts others in. lines(): each row's element, in order. onChange(): runs after
  // a row is added, taken off, or put in (typing in one is the form's own input event).
  function foodRowsField({ rows = [], label = "Foods", onChange = () => {}, hint = "Each one's amount (like 2 or 1/2), its unit (like lbs, g, or cups), and the food. A row without a food is left out." } = {}) {
    foodNames();
    const list = el("div", "foodRows");
    const line = (food = ["", null, ""]) => {
      const row = own(el("div", "foodRow"));
      const amount = amountBox(food[1]);
      const unit = unitBox(food[2]);
      const name = foodNameBox(food[0], unit);
      const remove = el("button", "foodRemove", "×");
      remove.type = "button";
      remove.setAttribute("aria-label", "Take this food off");
      remove.addEventListener("click", () => {
        const next = row.nextElementSibling || row.previousElementSibling;
        row.remove();
        (next ? next.querySelector(".foodAmount") : add).focus();
        onChange();
      });
      row.append(amount, unit, name, remove);
      return row;
    };
    const add = el("button", "budgetButton foodAdd", "+ Food");
    add.type = "button";
    add.addEventListener("click", () => {
      const row = line();
      list.append(row);
      row.querySelector(".foodAmount").focus();
      onChange();
    });
    rows.forEach(food => list.append(line(food)));
    const box = el("div", "foodRowsBox");
    box.append(list, add);
    return {
      el: BudgetUI.field(label, box, { optional: true, hint }),
      value: () => [...list.children].map(row => [row.querySelector(".foodName").value, row.querySelector(".foodAmount").value, row.querySelector(".foodUnit").value]),
      set(foods) {
        list.replaceChildren(...foods.map(line));
        onChange();
      },
      lines: () => [...list.children]
    };
  }

  // A food as words: "2 lbs Chicken"
  const foodWords = (food) => [Kitchen.amountWords(food[1], food[2]), food[0]].filter(Boolean).join(" ");

  //#endregion

  // =====================================================================
  // #region THE RECIPE LIST (a search box as its first line)
  // =====================================================================

  // The recipes in order, under a box that searches their titles. onOpen(recipe, button): a recipe's row was tapped;
  // onAdd(recipe, button), when given: its + (on the row's right). With Settings' Glow Recipes switch on, a recipe the
  // Pantry can't make now glows red. draw() draws it again (after a change).
  function recipeList({ onOpen, onAdd = null, label = "Recipes" }) {
    const box = el("div", "recipeSearch");
    const search = el("input", "textInput recipeSearchBox");
    search.type = "search";
    search.placeholder = "Search recipes";
    search.autocomplete = "off";
    search.setAttribute("aria-label", "Search recipes");
    const list = el("ul", "recipeList");
    list.setAttribute("aria-label", label);
    const empty = el("p", "panelHint recipeListEmpty");
    function draw() {
      const words = cleanString(search.value);
      const glow = Kitchen.settings().glowRecipes;
      const recipes = Kitchen.recipesInOrder().filter(recipe => !words || cleanString(recipe.title).includes(words));
      list.replaceChildren(...recipes.map((recipe) => {
        const item = el("li", "recipeItem");
        const short = glow && !Kitchen.canMake(recipe.foods);
        item.classList.toggle("isShort", short);
        const open = el("button", "recipeOpen");
        open.type = "button";
        const count = recipe.foods.length;
        open.append(own(el("span", "recipeTitle", recipe.title)), el("span", "recipeDetail", `${count === 0 ? "No" : count} food${count === 1 ? "" : "s"}${short ? ", not enough in the Pantry" : ""}`));
        open.addEventListener("click", (event) => onOpen(recipe, event.currentTarget));
        item.append(open);
        if (onAdd) {
          const add = el("button", "budgetButton recipeAdd", "+");
          add.type = "button";
          add.setAttribute("aria-label", `Add ${recipe.title} to the calendar as a meal entry`);
          add.addEventListener("click", (event) => onAdd(recipe, event.currentTarget));
          item.append(add);
        }
        return item;
      }));
      empty.hidden = recipes.length > 0;
      empty.textContent = Kitchen.data().recipes.length === 0 ? "No recipes yet." : "No recipe's title has that in it.";
    }
    search.addEventListener("input", draw);
    box.append(search, list, empty);
    draw();
    return { el: box, draw, search };
  }

  //#endregion

  // =====================================================================
  // #region A RECIPE'S WINDOW
  // =====================================================================

  // How the Pantry stands against a recipe's foods, in lines: what there isn't enough of, and what's there in a unit that
  // can't be compared (a bag of flour against cups), which counts as not enough until the two match
  function pantryLines(foods) {
    const lacks = Kitchen.lacking(foods);
    const unlike = lacks.filter(food => Kitchen.covers(...food) === "check");
    const short = lacks.filter(food => !unlike.includes(food));
    const there = (food) => Kitchen.togetherWords(Kitchen.data().pantry.filter(row => Kitchen.foodKey(row[0]) === Kitchen.foodKey(food[0])));
    return [
      ...(short.length ? [`The Pantry doesn't have enough of: ${short.map(foodWords).join(", ")}.`] : []),
      ...(unlike.length ? [`The Pantry has these in another unit, so it can't tell if there's enough: ${unlike.map(food => `${food[0]} (${there(food)} there, ${Kitchen.amountWords(food[1], food[2])} here)`).join(", ")}. Use the same unit in both, or leave the amount blank here to only check that there's some.`] : [])
    ];
  }

  // A recipe (null for a new one): its title, its foods, and its notes at the bottom. Only the title has to be filled in.
  // draft: a new one to start from ({ title, foods, notes }: Ask Bob's). saved() is called once it's saved.
  function openRecipe(origin, recipe = null, { draft = null, saved = null } = {}) {
    const from = recipe || draft;
    return BudgetUI.openPanel({
      origin,
      size: "large",
      stacked: !!(origin && origin.closest && origin.closest(".budgetPanel")),
      title: recipe ? "Recipe" : "New Recipe",
      help: "recipes",
      build(form, panel) {
        panel.panel.classList.add("kitchenPanel");
        const title = BudgetUI.textField({ label: "Title", value: from ? from.title : "", placeholder: "Like Pancakes or Chili", maxLength: MAX_TITLE });
        const foods = foodRowsField({ rows: from ? from.foods : [] });
        const notes = BudgetUI.textField({ label: "Notes", value: from ? from.notes : "", multiline: true, optional: true, placeholder: "Steps, the oven's heat, where it's from...", maxLength: MAX_KITCHEN_NOTES });
        notes.input.rows = 6;
        own(notes.input);
        const parts = [title.el, foods.el, notes.el];
        // (With Settings' Glow Recipes switch on: what the Pantry doesn't have enough of now)
        if (from && Kitchen.settings().glowRecipes) parts.push(...pantryLines(from.foods).map(line => own(el("p", "panelHint kitchenShortNote", line))));
        const buttons = [{ label: recipe ? "Save" : "Add Recipe", kind: "primary", type: "submit" }];
        if (recipe) {
          buttons.push({ label: "Delete", kind: "danger", onClick: () => {
            if (!window.confirm(`Delete ${recipe.title}? Meal entries filled in from it keep what it has now, as their own.`)) return;
            BudgetUI.submit(panel, () => Kitchen.deleteRecipe(recipe.id)).then((result) => { if (result.ok) toast(`Deleted ${recipe.title}.`); });
          } });
        }
        buttons.push({ label: "Cancel", onClick: () => panel.close() });
        form.append(...parts, BudgetUI.buttonRow(buttons));
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          if (!title.value()) return panel.setError("Give the recipe a title.");
          BudgetUI.submit(panel, () => Kitchen.saveRecipe({ title: title.value(), foods: foods.value(), notes: notes.input.value }, recipe ? recipe.id : null))
            .then((result) => {
              if (!result.ok) return;
              toast(recipe ? `Saved ${title.value()}.` : `${title.value()} is in your recipes.`);
              if (saved) saved();
            });
        });
      }
    });
  }

  // Several new recipes to pick from, each with a switch: [{ title, foods, notes, about (a few words about it) }]. The ones
  // picked are added in one change, so Undo takes them all back at once.
  function openRecipes(origin, drafts, { saved = null } = {}) {
    return BudgetUI.openPanel({
      origin,
      title: "Add To My Recipes",
      help: "recipes",
      build(form, panel) {
        panel.panel.classList.add("kitchenPanel");
        const list = el("ul", "recipePicks");
        const picks = drafts.map((draft) => {
          const pick = BudgetUI.checkboxField({ label: draft.title, checked: true });
          const item = own(el("li", "recipePick"));
          const about = el("p", "panelHint", `${draft.about ? `${draft.about}. ` : ""}${draft.foods.map(food => food[0]).join(", ")}.`);
          about.id = `recipePick${Math.random().toString(36).slice(2, 9)}`;
          pick.input.setAttribute("aria-describedby", about.id);
          pick.input.addEventListener("change", count);
          item.append(pick.el, about);
          list.append(item);
          return { draft, on: pick.value };
        });
        const row = BudgetUI.buttonRow([{ label: "Add", kind: "primary", type: "submit" }, { label: "Cancel", onClick: () => panel.close() }]);
        const add = row.querySelector("button");
        const picked = () => picks.filter(pick => pick.on()).map(pick => pick.draft);
        function count() {
          const many = picked().length;
          add.textContent = many === 0 ? "Add" : `Add ${many} Recipe${many === 1 ? "" : "s"}`;
        }
        form.append(el("p", "panelText", "Turn off any you don't want. Each one can be changed in Kitchen after it's added."), list, row);
        count();
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          const some = picked();
          if (some.length === 0) return panel.setError("Turn on at least one recipe.");
          BudgetUI.submit(panel, () => Kitchen.addRecipes(some)).then((result) => {
            if (!result.ok) return;
            toast(some.length === 1 ? `${some[0].title} is in your recipes.` : `Added ${some.length} recipes.`);
            if (saved) saved();
          });
        });
      }
    });
  }

  //#endregion

  // =====================================================================
  // #region A RECIPE TO SHARE WITH BOB
  // =====================================================================

  // All of what would be sent, to change first: nothing in it changes the budget, or goes anywhere before Send. recipe: one of
  // theirs to start from (null for a new one). cover(text) gives the text with anything that looks like a private detail
  // covered, send(recipe) sends it and resolves to what went wrong ("" for nothing), and sent() is called once it's gone.
  function openShare(origin, { recipe = null, cover = (text) => text, send, sent = null }) {
    return BudgetUI.openPanel({
      origin,
      size: "large",
      title: "Share A Recipe",
      build(form, panel) {
        panel.panel.classList.add("kitchenPanel");
        const title = BudgetUI.textField({ label: "Title", value: cover(recipe ? recipe.title : ""), placeholder: "Like Pancakes or Chili", maxLength: MAX_TITLE });
        const serves = BudgetUI.textField({ label: "How Many It Serves", optional: true, placeholder: "Like 4", maxLength: 3 });
        serves.input.inputMode = "numeric";
        const foods = foodRowsField({ rows: (recipe ? recipe.foods : [["", null, ""]]).map(([name, amount, unit]) => [cover(name), amount, unit]) });
        const steps = BudgetUI.textField({ label: "Steps", value: cover(recipe ? recipe.notes : "").slice(0, LIMITS.sharedSteps), multiline: true, optional: true, placeholder: "How to make it, a step on each line", maxLength: LIMITS.sharedSteps });
        steps.input.rows = 8;
        own(steps.input);
        const says = el("p", "panelHint", "Only what's here is sent, to Prismal Planning, without your name. It's kept for 90 days to be looked over, and it could end up in Bob's recipe book for everyone, in our own words. Send only one that's yours to share, not one copied from a book or a website. The ");
        says.append(Object.assign(el("a", "", "Privacy Policy"), { href: "/privacy%20and%20terms.html#ask-bob" }), " has more.");
        form.append(title.el, serves.el, foods.el, steps.el, says, BudgetUI.buttonRow([{ label: "Send", kind: "primary", type: "submit" }, { label: "Cancel", onClick: () => panel.close() }]));
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          const typed = serves.value();
          const many = typed ? Number(typed) : null;
          if (!title.value()) return panel.setError("Give the recipe a title.");
          if (many !== null && !(Number.isInteger(many) && many > 0 && many <= LIMITS.sharedServes)) return panel.setError(`How many it serves is a whole number from 1 to ${LIMITS.sharedServes}.`);
          let rows;
          try {
            rows = Kitchen.foodRows(foods.value()).map(([name, amount, unit]) => [name, amount || null, unit]);
          } catch (error) {
            return panel.setError(error.message);
          }
          if (rows.length > LIMITS.sharedFoods) return panel.setError(`A shared recipe can have up to ${LIMITS.sharedFoods} foods.`);
          if (rows.length === 0 && !steps.input.value.trim()) return panel.setError("Add its foods, or how to make it.");
          // (Typed here by mistake: covered where it can be seen, and sent only by another tap)
          const covered = { title: cover(title.value()), steps: cover(steps.input.value), foods: rows.map(row => [cover(row[0]), row[1], row[2]]) };
          if (covered.title !== title.value() || covered.steps !== steps.input.value || covered.foods.some((row, at) => row[0] !== rows[at][0])) {
            title.input.value = covered.title;
            steps.input.value = covered.steps;
            foods.set(covered.foods);
            return panel.setError("Something in it looked like a private detail, like an account number, so it's covered now. Look it over, then tap Send again.");
          }
          BudgetUI.submit(panel, async () => {
            const problem = await send({ title: covered.title, serves: many, foods: covered.foods, steps: covered.steps });
            return { ok: !problem, message: problem };
          }).then((result) => {
            if (!result.ok) return;
            toast("Thank you. Your recipe is on its way.");
            if (sent) sent();
          });
        });
      }
    });
  }

  //#endregion

  // =====================================================================
  // #region A MEAL'S WINDOW
  // =====================================================================

  // What the Pantry has for a food it doesn't have enough of (a need: Kitchen.mealNeeds), in words. A later one of its days
  // says which.
  function needWords({ state, day, first, left, usedUp }) {
    const words = state === "short" ? `The Pantry only has ${left} for it.`
      : state === "check" ? `The Pantry has ${left}, in another unit, so it can't tell if there's enough.`
        : usedUp ? "Earlier meals use up what the Pantry has." : "Not in the Pantry.";
    return first ? words : `From ${showWeekdayDate(createSafeMidnight(day, true))} on: ${words}`;
  }

  // Under each of a meal's foods the Pantry doesn't have enough of on its day: what it has, Substitute (another of the
  // Pantry's foods in its place, for this meal), and It's OK, which works like a reminder's bell: tapped, the day doesn't glow
  // red for that food, and tapped again, it does. Kept when the meal is saved. foods: the meal's foodRowsField. fields() and
  // options: the meal as its window has it now (Kitchen.saveMeal's). okay: the names marked already. draw() goes over the
  // foods again, soon() does once typing pauses, okay() is the names marked now, and clear() marks none (another recipe).
  function foodNeeds(foods, { fields, options, okay = [] }) {
    const marked = new Set(okay.map(Kitchen.foodKey));
    const notes = new WeakMap(); // Each row's note: { box, words, swap, fine, back, was (the food a substitute is in place of) }
    const partsOf = (row) => ({ name: row.querySelector(".foodName"), amount: row.querySelector(".foodAmount"), unit: row.querySelector(".foodUnit") });
    const nameOf = (row) => partsOf(row).name.value.trim();
    let timer = 0;

    function noteOf(row) {
      if (notes.has(row)) return notes.get(row);
      const button = (label, onClick) => {
        const made = el("button", "budgetButton", label);
        made.type = "button";
        made.addEventListener("click", onClick);
        return made;
      };
      const words = el("p", "foodNeedWords");
      words.id = `foodNeed${Math.random().toString(36).slice(2, 9)}`;
      const note = { box: el("div", "foodNeed"), words, was: null };
      note.swap = button("Substitute", () => substitute(row));
      note.fine = button("It's OK", () => {
        const key = Kitchen.foodKey(nameOf(row));
        if (!marked.delete(key)) marked.add(key);
        draw();
      });
      note.back = button("Put It Back", () => {
        marked.delete(Kitchen.foodKey(nameOf(row)));
        fill(row, note.was);
        note.was = null;
        draw();
        (note.swap.hidden ? note.fine.hidden ? partsOf(row).name : note.fine : note.swap).focus();
      });
      const buttons = el("div", "foodNeedButtons");
      buttons.append(note.swap, note.fine, note.back);
      note.box.append(words, buttons);
      row.append(note.box);
      // (Another name typed over a substitute is a food of its own)
      partsOf(row).name.addEventListener("input", () => { note.was = null; });
      notes.set(row, note);
      return note;
    }

    function fill(row, [name, amount, unit]) {
      const parts = partsOf(row);
      parts.name.value = name;
      parts.amount.value = amount;
      parts.unit.value = unit;
    }

    // The Pantry's other foods, the likeliest first. One there's enough of goes right in, and so does one kept in another
    // unit, marked OK: the person can tell if a jar is enough, and the Pantry can't.
    function substitute(row) {
      const name = nameOf(row);
      BudgetUI.openPicker({
        origin: noteOf(row).swap,
        title: "Pantry Foods",
        empty: "There's nothing else in the Pantry.",
        items: Kitchen.standIns(fields(), options, foods.lines().indexOf(row)).map((food) => {
          const there = food.there ? `${food.there} in the Pantry` : "In the Pantry";
          return { food, title: food.name, isShort: food.state === "short", detail: `${there}${food.state === "short" ? ", not enough" : food.state === "check" ? ", in another unit" : ""}` };
        }),
        onPick: ({ food }) => {
          const note = noteOf(row);
          const parts = partsOf(row);
          note.was = note.was || [name, parts.amount.value, parts.unit.value];
          parts.name.value = food.name;
          if (food.state === "check") marked.add(Kitchen.foodKey(food.name));
          draw();
          note.back.focus();
        }
      });
    }

    function draw() {
      clearTimeout(timer);
      timer = 0;
      const { glowDays, listMeals } = Kitchen.settings();
      const needs = glowDays || listMeals ? Kitchen.mealNeeds(fields(), options) : [];
      const others = Kitchen.data().pantry.some(row => row[0] !== "-");
      foods.lines().forEach((row, at) => {
        const need = needs[at] || null;
        if (!need && !notes.has(row)) return;
        const note = noteOf(row);
        const name = nameOf(row);
        const fine = !!need && marked.has(Kitchen.foodKey(name));
        note.words.textContent = [note.was ? `In place of ${note.was[0]}.` : "", need ? needWords(need) : "", fine ? "That's OK for this meal." : ""].filter(Boolean).join(" ");
        note.box.hidden = !need && !note.was;
        note.swap.hidden = !need || !others;
        note.fine.hidden = !need;
        note.back.hidden = !note.was;
        note.fine.setAttribute("aria-pressed", String(fine));
        note.swap.setAttribute("aria-label", `Substitute: ${name}`);
        note.fine.setAttribute("aria-label", `It's OK: ${name}`);
        note.back.setAttribute("aria-label", `Put It Back: ${note.was ? note.was[0] : ""}`);
        row.classList.toggle("isShort", !!need && !fine);
        if (note.box.hidden) partsOf(row).name.removeAttribute("aria-describedby");
        else partsOf(row).name.setAttribute("aria-describedby", note.words.id);
      });
    }

    return {
      draw,
      soon() {
        clearTimeout(timer);
        timer = setTimeout(draw, 350);
      },
      // (A note never comes or goes between a press and its tap, which would move the button from under it)
      hold() {
        if (!timer) return;
        clearTimeout(timer);
        timer = setTimeout(draw, 800);
      },
      okay: () => foods.lines().map(nameOf).filter(name => name && marked.has(Kitchen.foodKey(name))),
      clear: () => marked.clear()
    };
  }

  // How often a meal repeats, and its last day: the Repeat switch, Every [number] [Days / Weeks / Months], and End repeat.
  // read(): { repeat, until } or { error }
  function repeatFields(meal, on = false) {
    const repeats = BudgetUI.checkboxField({ label: "Repeat", checked: meal ? !!meal.repeat : on });
    const count = el("input", "frequencyCount");
    count.type = "text";
    count.inputMode = "numeric";
    count.maxLength = String(LIMITS.frequencyCount).length;
    count.value = String(meal && meal.repeat ? meal.repeat.count : 1);
    count.setAttribute("aria-label", "How many days, weeks, or months");
    const unit = el("select", "selectInput frequencyUnit");
    for (const option of REPEAT_UNITS) unit.appendChild(new Option(option.label, option.value));
    unit.value = meal && meal.repeat ? meal.repeat.unit : "weeks";
    unit.setAttribute("aria-label", "Days, weeks, or months");
    const every = el("div", "frequencyRow");
    every.append(el("span", "frequencyEvery", "Every"), count, unit);
    const everyField = BudgetUI.field("Frequency", every, { hint: "Like every day, every week, or every 2 weeks." });
    const until = BudgetUI.dateField({ label: "End repeat", date: meal && meal.until ? createSafeMidnight(meal.until, true) : null, optional: true, hint: "The last day it can land on. Blank: it keeps repeating." });
    const box = el("div", "repeatBox");
    box.append(everyField, until.el);
    const show = () => { box.hidden = !repeats.input.checked; };
    repeats.input.addEventListener("change", show);
    show();
    return {
      els: [repeats.el, box],
      read() {
        if (!repeats.input.checked) return { repeat: null, until: null };
        const number = Number(count.value.trim());
        if (!Number.isInteger(number) || number < 1 || number > LIMITS.frequencyCount) return { error: `Pick how often it repeats: every 1 to ${LIMITS.frequencyCount} days, weeks, or months.` };
        const stop = until.value();
        if (stop === undefined) return { error: "End repeat isn't a date. Clear it, or pick a day." };
        return { repeat: { count: number, unit: unit.value }, until: stop ? formatToYMD(stop) : null };
      }
    };
  }

  // A meal's window. options: meal (one already there, or null for a new one), day (the day of it tapped, YYYY-MM-DD),
  // date (a new one's day, a Date), recipe (a recipe to fill a new one in from), repeat (a new one starts repeating),
  // title (what was typed in another kind of New Entry), kinds (New Entry's three buttons: a budget entry, a calendar
  // entry, or a meal), ownDay (a repeating meal's day changed by itself, opened as it is now: the day it would have
  // landed), draft (a meal as another window had it, Add To Recurring's: a new repeating one starts from it). On Home, a
  // repeating meal's change or Delete is for the day tapped, and Go To Recurring opens it on the Recurring Entries page,
  // where it changes every time; a new one has no Repeat there, and Add To Recurring takes it to that page instead. A meal
  // filled in from a recipe follows it (it changes when the recipe does) until its title, foods, or notes
  // are changed here; then they're its own. Only the title has to be filled in. Its Amount (1 to start) is how many times
  // its foods it makes: three servings in one meal is 3, and the Pantry uses its foods three times. A new one, with the
  // calendar on the page, has More Start Days (days: the other kind's form's): the same meal on other days too, in one
  // change.
  function openMeal(origin, { meal = null, day = null, date = today, recipe = null, repeat = false, title = "", kinds = false, ownDay = null, draft = null, days = [] } = {}) {
    if (draft) {
      repeat = true;
      title = draft.title || "";
      date = createSafeMidnight(draft.start, true);
      recipe = draft.recipe ? Kitchen.recipeById(draft.recipe) : null;
    }
    // (Home's: a repeating meal's day tapped goes to Recurring for every time, and a new one is added there to repeat)
    const toRecurring = !store && window.PAGE !== "recurring" && (meal ? !!(meal.repeat && day) : !repeat);
    const dayMeal = meal && ownDay && meal.own && meal.own[ownDay] ? Kitchen.ownMeal(meal, ownDay) : meal;
    const view = meal ? Kitchen.mealView(dayMeal) : null;
    const locked = !!(meal && store && store.locked && store.locked(meal));
    const panelApi = BudgetUI.openPanel({
      origin,
      size: "large",
      stacked: !!(origin && origin.closest && origin.closest(".budgetPanel")),
      title: kinds ? "New Entry" : meal ? "Meal Entry" : "New Meal Entry",
      help: "meal",
      build(form, panel) {
        panel.panel.classList.add("kitchenPanel", "mealPanel");
        if (meal) {
          const heading = own(el("p", "panelText eventHeading", view.title));
          const color = Kitchen.data().color;
          heading.style.background = color;
          if (window.Fractals) heading.style.color = window.Fractals.textOn(color);
          form.append(heading);
        }
        if (locked) return lockedMeal(form, panel, meal, view, day);

        let followed = meal ? dayMeal.recipe || null : draft ? draft.recipe || null : recipe ? recipe.id : null;
        const start = meal ? (day || meal.start) : formatToYMD(date);
        const titleField = BudgetUI.textField({ label: "Title", value: view ? view.title : recipe ? recipe.title : title, placeholder: "Like Breakfast or Chili", maxLength: MAX_TITLE });
        const dayField = BudgetUI.dateField({ label: "Day", date: createSafeMidnight(start, true) });
        let needs = null; // (Under its foods, once the rest of the form is there: foodNeeds)
        const lookAgain = () => { if (needs) needs.draw(); };
        const more = meal || draft ? null : BudgetUI.moreDaysField({ first: () => dayField.value() || date, onChange: lookAgain });
        if (more) for (const one of days) more.days.set(one.getTime(), one);
        if (more) more.changed();
        const startAmount = draft && typeof draft.amount === "number" ? draft.amount : view ? view.amount : 1;
        const amountField = BudgetUI.textField({ label: "Amount", value: String(startAmount), placeholder: "1", hint: "How many times its foods it makes, like 3 for three servings or 1/2 for half. The Pantry uses its foods that many times." });
        amountField.input.inputMode = "decimal";
        amountField.input.maxLength = String(LIMITS.mealAmount).length + 3; // (Its most, to the hundredth: "100.00")
        amountField.el.classList.add("mealAmount");
        withFractions(amountField.input);
        // (Blank is 1; NaN when it isn't a number more than 0 up to the most)
        const readAmount = () => {
          const text = amountField.value();
          const number = text === "" ? 1 : kitchenAmount(text);
          return number > 0 && number <= LIMITS.mealAmount ? Math.round(number * 100) / 100 : NaN;
        };
        const amountProblem = `Its Amount is how many times its foods it makes: a number more than 0, up to ${LIMITS.mealAmount}.`;
        const repeatParts = repeatFields(meal, repeat);
        if (toRecurring) for (const part of repeatParts.els) part.hidden = true;
        const foods = foodRowsField({ rows: draft ? draft.foods : view ? view.foods : recipe ? recipe.foods : [], onChange: lookAgain });
        const notes = BudgetUI.noteField({ note: draft ? draft.notes : view ? view.notes : recipe ? recipe.notes : "", maxLength: MAX_KITCHEN_NOTES });

        // Recipes: a window of them over this one, with a search box as its first line (BudgetUI.openPicker, the same as New
        // Entry's Prisms and Shards); one picked fills the meal in, and it follows the recipe
        const follows = own(el("p", "panelHint mealFollows"));
        const showFollows = () => {
          const from = followed ? Kitchen.recipeById(followed) : null;
          follows.hidden = !from;
          follows.textContent = from ? `Filled in from ${from.title}: while you leave its title, foods, and notes as they are, it changes when the recipe does. Change any of them, and they're this meal's own.` : "";
        };
        const pickField = BudgetUI.presetButton("Recipes", (button) => {
          const glow = Kitchen.settings().glowRecipes;
          BudgetUI.openPicker({
            origin: button,
            title: "Recipes",
            empty: "No recipes yet. The Kitchen tab adds them.",
            items: Kitchen.recipesInOrder().map(recipe => {
              const count = recipe.foods.length;
              const short = glow && !Kitchen.canMake(recipe.foods);
              return { recipe, title: recipe.title, detail: `${count === 0 ? "No" : count} food${count === 1 ? "" : "s"}${short ? ", not enough in the Pantry" : ""}`, isShort: short };
            }),
            onPick: ({ recipe: picked }) => {
              followed = picked.id;
              if (needs) needs.clear();
              titleField.input.value = picked.title;
              foods.set(picked.foods);
              notes.set(picked.notes);
              showFollows();
              titleField.input.focus();
            }
          });
        });
        pickField.append(follows);
        showFollows();

        // (A repeating one's day tapped on Home: a change or Delete is for that day; anywhere else, for every time)
        const repeating = !!(meal && meal.repeat);
        const oneDay = !!(repeating && day && !store);
        const recurringNote = own(el("p", "panelHint", repeating && day ? `It repeats (${Kitchen.repeatWords(meal.repeat).toLowerCase()}). A change here is for ${showDate(createSafeMidnight(day, true))} only. To change every time, tap Go To Recurring.` : ""));
        recurringNote.hidden = !(toRecurring && meal);

        // The meal as the form has it now, and which one it is (Kitchen.saveMeal's fields and options)
        const options = { id: meal ? meal.id : null, day, scope: oneDay ? "one" : "all", ownDay };
        const typed = () => {
          const { repeat: every = null, until = null } = repeatParts.read();
          const picked = dayField.value();
          return {
            title: titleField.value(), foods: foods.value(), notes: notes.value(), recipe: followed, start: picked ? formatToYMD(picked) : "",
            repeat: every, until, amount: readAmount(), days: more ? more.value().map(formatToYMD) : [], ...(needs ? { okay: needs.okay() } : {})
          };
        };
        // (Not on the Quick Calendar page, which doesn't see the Pantry)
        if (!store) {
          needs = foodNeeds(foods, { fields: typed, options, okay: draft ? draft.okay || [] : meal ? Kitchen.okayOf(dayMeal, day) : [] });
          needs.draw();
          for (const kind of ["input", "change"]) form.addEventListener(kind, needs.soon);
          form.addEventListener("pointerdown", needs.hold);
        }

        const kindPicker = kinds && window.Fractals ? [window.Fractals.kindSwitch("meal", (picked) => {
          const kept = { date: dayField.value() || date, title: titleField.value(), days: more ? more.value() : [] };
          if (picked === "budget") BudgetUI.openNewEntry(origin, { date: kept.date, kind: "budget", days: kept.days });
          if (picked === "calendar") window.Fractals.openNewEvent(origin, { date: kept.date, title: kept.title, days: kept.days });
        })] : [];
        const buttons = [{ label: meal ? "Save" : "Add Meal", kind: "primary", type: "submit" }];
        if (toRecurring && meal) buttons.push({ label: "Go To Recurring", onClick: () => { panel.close(); BudgetUI.goToRecurring({ kind: "meal", id: meal.id }); } });
        if (toRecurring && !meal) buttons.push({ label: "Add To Recurring", onClick: () => {
          if (!titleField.value()) return panel.setError("Give the meal a title.");
          const picked = dayField.value();
          if (!picked) return panel.setError(picked === undefined ? "That day isn't a date. Type one, or pick one." : "Pick the day it's on.");
          const { title: named, foods: rows, notes: says, recipe: from, start: first, amount, okay } = typed();
          if (Number.isNaN(amount)) return panel.setError(amountProblem);
          panel.close();
          BudgetUI.goToRecurring({ kind: "meal", draft: { title: named, foods: rows, notes: says, recipe: from, start: first, amount, okay } });
        } });
        // (Just this day: Negate, since it still repeats, and Restore for one that was moved, or changed on its own day)
        const wasMoved = !!(oneDay && dayMeal !== meal && ownDay !== day);
        if (oneDay && dayMeal !== meal) buttons.push({ label: "Restore", onClick: () => restoreDay(panel, meal, view, day, ownDay) });
        if (meal && !wasMoved) buttons.push({ label: oneDay ? "Negate" : "Delete", kind: "danger", onClick: () => removeMeal(panel, meal, view, day, oneDay, ownDay) });
        buttons.push({ label: "Cancel", onClick: () => panel.close() });
        form.append(...kindPicker, pickField, titleField.el, dayField.el, ...(more ? [more.el] : []), ...repeatParts.els, amountField.el, foods.el, recurringNote, BudgetUI.buttonRow(buttons), notes.el);

        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          panel.setError("");
          if (!titleField.value()) return panel.setError("Give the meal a title.");
          const picked = dayField.value();
          if (!picked) return panel.setError(picked === undefined ? "That day isn't a date. Type one, or pick one." : "Pick the day it's on.");
          const repeatRead = repeatParts.read();
          if (repeatRead.error) return panel.setError(repeatRead.error);
          const { days: moreDays, ...fields } = typed();
          if (Number.isNaN(fields.amount)) return panel.setError(amountProblem);
          if (moreDays.length > 0 && fields.repeat) return panel.setError("A repeating meal can't go on more start days. Turn Repeat off, or take the days off.");
          panel.setBusy(true);
          let result;
          let problem = "";
          if (store) {
            // (The Quick Calendar page: each day's meal waits on its own. One that can't be saved stops the rest, and the
            // ones added stay, like a calendar entry's days)
            result = await store.save(fields, options, meal);
            let added = 1;
            for (const start of moreDays) {
              if (!result.ok) break;
              const made = await store.save({ ...fields, start }, options, null);
              if (!made.ok) {
                problem = `Added ${fields.title} on ${added} of the ${moreDays.length + 1} days, then: ${made.message || "Couldn't save it. Please try again."}`;
                break;
              }
              added++;
            }
          } else {
            result = await Kitchen.saveMeal({ ...fields, days: moreDays }, options);
          }
          panel.setBusy(false);
          if (!result.ok) return panel.setError(result.message || "Couldn't save it. Please try again.");
          panel.close();
          BudgetUI.warnIfUnsaved(result);
          const on = moreDays.length > 0 ? ` on ${moreDays.length + 1} days` : "";
          if (problem) toast(problem, true);
          else if (store && on) toast(`Added ${fields.title}${on}. They join your calendar the next time Prismal Planning opens.`);
          else toast(result.toast || `${meal ? `Saved ${fields.title}.` : `Added ${fields.title} to your calendar${on}.`}${Kitchen.pantryWords(result.moved)}`);
        });
      }
    });
    if (meal) document.dispatchEvent(new CustomEvent("entry:opened", { detail: { panel: panelApi, kind: "event", id: `meal:${meal.id}`, day } }));
    return panelApi;
  }

  // A repeating meal's day like its others again (ownDay: the day it would have landed)
  async function restoreDay(panel, meal, view, day, ownDay) {
    const own = showDate(createSafeMidnight(ownDay, true));
    if (!window.confirm(ownDay === day ? `Restore ${view.title} on ${own}? What was changed for that day goes.` : `Restore ${view.title} to ${own}? The one on ${showDate(createSafeMidnight(day, true))} comes off.`)) return;
    const result = await BudgetUI.submit(panel, () => Kitchen.restoreMealDay(meal.id, ownDay));
    if (result.ok) toast(`Restored ${view.title} on ${own}.${Kitchen.pantryWords(result.moved)}`);
  }

  // A meal's Delete: every time, or its Negate: just the day tapped of a repeating one (ownDay: a day already its own)
  async function removeMeal(panel, meal, view, day, one, ownDay = null) {
    const on = day ? showDate(createSafeMidnight(day, true)) : "";
    if (!window.confirm(one ? `Negate ${view.title} on ${on}? It stays on the other days it repeats on.` : `Delete ${view.title}${meal.repeat ? ", every time it repeats" : ""}?`)) return;
    panel.setError("");
    panel.setBusy(true);
    const options = { day, scope: one ? "one" : "all", ownDay };
    const result = store ? await store.remove(meal, options) : await Kitchen.deleteMeal(meal.id, options);
    panel.setBusy(false);
    if (!result.ok) return panel.setError(result.message || `Couldn't ${one ? "negate" : "delete"} it. Please try again.`);
    panel.close();
    toast(`${one ? `Negated ${view.title} on ${on}.` : `Deleted ${view.title}.`}${Kitchen.pantryWords(result.moved)}`);
  }

  // A meal that only shows here (the Quick Calendar page's, once it's on the calendar): what it has, and Close
  function lockedMeal(form, panel, meal, view, day) {
    const when = day ? showDate(createSafeMidnight(day, true)) : showDate(createSafeMidnight(meal.start, true));
    const lines = [when, meal.repeat ? Kitchen.repeatWords(meal.repeat) : "", view.amount !== 1 ? `Amount: ${view.amount}` : "", ...view.foods.map(foodWords)];
    for (const line of lines.filter(Boolean)) form.append(own(el("p", "panelText", line)));
    if (view.notes) form.append(own(el("p", "panelText eventNotes", view.notes)));
    form.append(el("p", "panelHint", "Sign in to Prismal Planning to change it."), BudgetUI.buttonRow([{ label: "Close", onClick: () => panel.close() }]));
  }

  // New Entry as a meal (Home's and the Quick Calendar page's, with its three buttons across the top)
  function openNewMeal(origin, { date = today, title = "", days = [] } = {}) {
    return openMeal(origin, { date, title, days, kinds: !!window.Fractals });
  }

  // A recipe's + on the Kitchen tab: once, or repeating (also on the Recurring page's Recurring Meal Entries), then the
  // meal's window filled in from it
  function addRecipeAsMeal(origin, recipe) {
    BudgetUI.openPanel({
      origin,
      size: "small",
      title: `Add ${recipe.title}`,
      build(form, panel) {
        form.append(
          own(el("p", "panelText", `Put ${recipe.title} on your calendar as a meal entry, in the Meals fractal.`)),
          BudgetUI.buttonRow([
            { label: "A Meal Entry", kind: "primary", onClick: () => { panel.close(); openMeal(origin, { recipe }); } },
            { label: "A Recurring Meal Entry", onClick: () => { panel.close(); openMeal(origin, { recipe, repeat: true }); } },
            { label: "Cancel", onClick: () => panel.close() }
          ])
        );
      }
    });
  }

  //#endregion

  // =====================================================================
  // #region A PLAN'S WINDOW (Ask Bob's Plan My Week)
  // =====================================================================

  // A plan of meals to look over before any of it is saved: each meal's switch (off leaves it out), its day (a day that has
  // one of the plan's already swaps the two), and Change Recipe, with what the Pantry has for it once the days before it took
  // theirs. The ones left on go on the calendar in one change, and with the switch under them, the recipes that aren't the
  // person's own yet go in their recipes too.
  // plan: { days [YYYY-MM-DD], meals [{ day, meal ("dinner"), title, foods, notes, recipe (its id, for one of their own),
  // amount, time ("20 minutes") }], choices [the same, with meals (["lunch", "dinner"]) for the day and the meal], taken
  // [[day, meal, title]] (what the calendar has already) }. saved() is called once it's on the calendar.
  function openPlan(origin, plan, { saved = null } = {}) {
    const first = formatToYMD(today);
    const days = plan.days.filter(day => day >= first);
    // (One of their own, as it is now. One that's gone keeps what the plan had, as the meal's own)
    const current = (choice) => {
      const recipe = choice.recipe && Kitchen.recipeById(choice.recipe);
      return { ...choice, ...(recipe ? { title: recipe.title, foods: recipe.foods, notes: recipe.notes } : { recipe: null }) };
    };
    const meals = plan.meals.filter(meal => meal.day >= first).map(meal => ({ ...current(meal), on: true }));
    if (meals.length === 0) return toast("That plan's days are over. Ask for a new one.", true);
    const kinds = [...new Set(plan.meals.map(meal => meal.meal))];
    const inOrder = () => meals.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : kinds.indexOf(a.meal) - kinds.indexOf(b.meal)));
    const showDay = (day) => showWeekdayDate(createSafeMidnight(day, true));
    const stocked = Kitchen.data().pantry.some(row => row[0] !== "-");
    // What the Pantry doesn't have for one, in words, and whether that's not enough (some of it in another unit may be)
    const standing = (lacks) => {
      const short = lacks.filter(({ state }) => state !== "check");
      const names = (some) => some.map(({ food, state }) => `${state === "short" ? "more " : ""}${food[0]}`).join(", ");
      if (!stocked) return { words: "", isShort: false };
      if (short.length > 0) return { words: `Needs ${names(short)}.`, isShort: true };
      return { words: lacks.length > 0 ? `Check there's enough ${names(lacks)}: the Pantry's is in another unit.` : "The Pantry has it all.", isShort: false };
    };
    const isNew = (meal) => !meal.recipe && !Kitchen.data().recipes.some(recipe => cleanString(recipe.title) === cleanString(meal.title));

    return BudgetUI.openPanel({
      origin,
      size: "large",
      title: "Your Meal Plan",
      help: "meal",
      build(form, panel) {
        panel.panel.classList.add("kitchenPanel", "planPanel");
        const list = el("ul", "recipePicks");
        const rows = new Map();
        for (const meal of meals) {
          const pick = BudgetUI.checkboxField({ label: meal.title, checked: true });
          const item = own(el("li", "recipePick planMeal"));
          const about = el("p", "panelHint");
          about.id = `planMeal${Math.random().toString(36).slice(2, 9)}`;
          pick.input.setAttribute("aria-describedby", about.id);
          pick.input.addEventListener("change", () => { meal.on = pick.input.checked; draw(); });
          const day = el("select", "selectInput planDay");
          for (const one of days) {
            const taken = plan.taken.find(([on, kind]) => on === one && kind === meal.meal);
            day.append(new Option(`${showDay(one)}${taken ? ` (has ${taken[2]})` : ""}`, one));
          }
          day.addEventListener("change", () => {
            const there = meals.find(other => other !== meal && other.meal === meal.meal && other.day === day.value);
            if (there) there.day = meal.day;
            meal.day = day.value;
            draw();
            day.focus();
          });
          const change = el("button", "budgetButton planChange", "Change Recipe");
          change.type = "button";
          change.addEventListener("click", () => changeRecipe(meal, change));
          const controls = el("div", "planControls");
          controls.append(day, change);
          item.append(pick.el, about, controls);
          rows.set(meal, { item, about, day, change, title: pick.el.querySelector("span") });
        }

        // The recipes a meal can be instead: the plan's choices for that meal, then the rest of their own
        function changeRecipe(meal, button) {
          const stock = Kitchen.stockAfter(days[days.length - 1]);
          for (const other of meals) if (other.on && other !== meal) stock.take(Kitchen.mealFoods(other));
          const choices = plan.choices.filter(choice => choice.meals.includes(meal.meal)).map(current);
          const known = new Set(choices.map(choice => cleanString(choice.title)));
          for (const recipe of Kitchen.recipesInOrder()) if (!known.has(cleanString(recipe.title))) choices.push({ title: recipe.title, foods: recipe.foods, notes: recipe.notes, recipe: recipe.id, amount: 1, time: "" });
          BudgetUI.openPicker({
            origin: button,
            title: "Recipes",
            empty: "No other recipes yet.",
            items: choices.filter(choice => cleanString(choice.title) !== cleanString(meal.title)).map((choice) => {
              const lacks = Kitchen.mealFoods(choice).map(food => ({ food, state: stock.covers(...food) })).filter(({ state }) => state !== "have");
              const { words, isShort } = standing(lacks);
              return { choice, isShort, title: choice.title, detail: [choice.recipe ? "Yours." : "", choice.time ? `${choice.time}.` : "", words].filter(Boolean).join(" ") };
            }),
            onPick: ({ choice }) => {
              const { title, foods, notes, recipe, amount, time } = choice;
              Object.assign(meal, { title, foods, notes, recipe, amount, time });
              draw();
              rows.get(meal).change.focus();
            }
          });
        }

        const keep = BudgetUI.checkboxField({ label: "Add these to my recipes too", checked: true });
        const buttons = BudgetUI.buttonRow([{ label: "Add", kind: "primary", type: "submit" }, { label: "Cancel", onClick: () => panel.close() }]);
        const add = buttons.querySelector("button");
        // Everything as it is now, in the days' order: each meal's Pantry line counts what the ones before it use
        function draw() {
          const stock = Kitchen.stockAfter(days[days.length - 1]);
          for (const meal of inOrder()) {
            const row = rows.get(meal);
            const { words, isShort } = standing(meal.on ? stock.take(Kitchen.mealFoods(meal)) : []);
            row.title.textContent = meal.title;
            row.about.textContent = [kinds.length > 1 ? `${capitalize(meal.meal)}.` : "", meal.amount > 1 ? `For ${meal.amount} people.` : "", meal.time ? `${meal.time}.` : "", meal.on ? words : "Left out."].filter(Boolean).join(" ");
            row.item.classList.toggle("isShort", isShort);
            row.item.classList.toggle("isOut", !meal.on);
            row.day.value = meal.day;
            row.day.setAttribute("aria-label", `Day for ${meal.title}`);
            row.change.setAttribute("aria-label", `Change Recipe: ${meal.title}`);
          }
          const order = meals.map(meal => rows.get(meal).item);
          if (order.some((item, at) => list.children[at] !== item)) list.replaceChildren(...order);
          const on = meals.filter(meal => meal.on);
          const fresh = new Set(on.filter(isNew).map(meal => cleanString(meal.title))).size;
          add.textContent = on.length === 0 ? "Add" : `Add ${on.length} Meal${on.length === 1 ? "" : "s"}`;
          keep.el.hidden = fresh === 0;
          keep.el.querySelector("span").textContent = fresh === 1 ? "Add the new recipe to mine too" : `Add the ${fresh} new recipes to mine too`;
        }
        draw();
        form.append(el("p", "panelText", "Nothing is saved until you add it. Turn off any you don't want, pick another day for one (a day that has one swaps the two), or change its recipe."), list, keep.el, buttons);
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          const on = meals.filter(meal => meal.on);
          if (on.length === 0) return panel.setError("Turn on at least one meal.");
          const fields = on.map(({ day, title, foods, notes, recipe, amount }) => ({ start: day, title, foods, notes, recipe, amount }));
          BudgetUI.submit(panel, () => Kitchen.addPlan(fields, { keep: !keep.el.hidden && keep.value() })).then((result) => {
            if (!result.ok) return;
            const many = result.recipes ? result.recipes.length : 0;
            toast(`Added ${on.length} meal${on.length === 1 ? "" : "s"} to your calendar${many > 0 ? `, and ${many} recipe${many === 1 ? "" : "s"} to yours` : ""}.${Kitchen.pantryWords(result.moved)}`);
            if (saved) saved();
          });
        });
      }
    });
  }

  //#endregion

  // =====================================================================
  // #region WHAT WAS USED? (Kitchen.js, WHAT MEALS USED)
  // =====================================================================

  // One food of a meal's, as rows to pick from: the Pantry's rows of it (food.rows, usedMeals'), each with its switch, its
  // amount, and how much of it there was. What came out by itself is picked to start. One picked instead takes its place:
  // the ones that came out by themselves keep only what's still needed, so nothing is counted twice. What a person picked or
  // typed is never changed for them. { el, start() (none picked: the first one is), used() (the rows picked: settleUsed's),
  // wrong() (the first one picked without an amount: { box, message }, or null) }
  function usedFood({ name, need, rows: given }) {
    const group = own(el("div", "usedFood"));
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", name);
    const rows = given.map(({ row, label, used, there }) => {
      const pick = BudgetUI.checkboxField({ label: row[0], checked: used });
      const words = pick.el.querySelector("span");
      if (label) words.append(" ", el("span", "foodLabel", label));
      if (row[3]) words.append(el("span", "usedExpires", `expires ${showDate(createSafeMidnight(row[3]))}`));
      const box = amountBox(row[1], `How much ${label ? `${row[0]} (${label})` : row[0]} was used`);
      const of = el("span", "usedOf", `of ${Kitchen.amountWords(there, row[2])}`);
      of.id = `usedOf${Math.random().toString(36).slice(2, 9)}`;
      box.setAttribute("aria-describedby", of.id);
      box.dataset.skipFocus = "1"; // (The window can open by itself: a stray key mustn't change an amount)
      const line = el("div", "usedRow");
      line.append(pick.el, box, of);
      group.append(line);
      // (start: what came out of it by itself; by: a person turned it "on" or "off"; typed: they typed its amount)
      return { row, label, there, unit: row[2], input: pick.input, box, line, start: used ? row[1] : 0, amount: row[1], by: "", typed: false };
    });
    const isOn = (one) => one.input.checked;
    const number = (box) => (box.value.trim() === "" ? 0 : kitchenAmount(box.value) ?? NaN);
    // (Does its amount count with what the meal needs, and how much of that is it? A hundredth of it is only rounding)
    const little = need ? need[0] * 0.01 : 0;
    const counts = (one) => !!need && Kitchen.unitOf(one.unit).group === Kitchen.unitOf(need[1]).group;
    const covers = (some) => some.filter(counts).reduce((all, one) => all + Kitchen.inUnit((one.typed ? number(one.box) : one.amount) || 0, one.unit, need[1]), 0);
    const others = (but) => rows.filter(one => one !== but && isOn(one));
    const theirs = (but) => others(but).filter(one => one.by || one.typed);
    const show = (one, amount) => {
      one.amount = amount;
      one.box.value = amount ? Kitchen.showAmount(amount) : "";
    };
    // What one is filled in with as it's picked: what the ones picked don't cover yet, or else what a person's own picks
    // don't, up to what there was (null when the meal doesn't say how much, or its unit isn't like the row's)
    function filled(one) {
      if (!counts(one)) return null;
      const wanted = [need[0] - covers(others(one)), need[0] - covers(theirs(one))].find(amount => amount > little) || need[0];
      return Math.min(Kitchen.inUnit(wanted, need[1], one.unit), one.there) || null;
    }
    // After a change, the rows a person left alone
    function settle() {
      const picked = theirs(null);
      // (Picked in a unit that doesn't count with the meal's, one is all of it)
      let left = picked.length === 0 || !need ? Infinity : picked.every(counts) ? need[0] - covers(picked) : 0;
      for (const one of rows) {
        if (!one.start || one.by || one.typed || (need && !counts(one))) continue;
        const its = need ? Kitchen.inUnit(one.start, one.unit, need[1]) : 0;
        const keeps = its <= left ? one.start : left > little ? Kitchen.inUnit(left, need[1], one.unit) : 0;
        left -= its;
        one.input.checked = keeps > 0;
        show(one, keeps || one.start);
      }
      for (const one of rows) if (!one.start && !one.typed && !isOn(one)) show(one, filled(one));
      for (const one of rows) one.line.classList.toggle("isOut", !isOn(one));
    }
    for (const one of rows) {
      one.input.addEventListener("change", () => {
        if (isOn(one) && !one.start && !one.typed) show(one, filled(one));
        // (What came out by itself, turned off and on again, is as it was. Another one turned off is as if never picked)
        one.by = one.start ? (isOn(one) ? (one.by === "off" ? "" : "on") : "off") : isOn(one) ? "on" : "";
        settle();
        if (isOn(one) && !one.box.value) one.box.focus();
      });
      one.box.addEventListener("input", () => {
        one.typed = true;
        if (one.box.value.trim()) one.input.checked = true;
        settle();
      });
    }
    settle();
    return {
      el: group,
      start() {
        const first = rows[0];
        if (others(null).length > 0 || !filled(first)) return;
        show(first, filled(first));
        first.input.checked = true;
        first.by = "on";
        settle();
      },
      used: () => others(null).map(({ row, box, typed, amount }) => [row[0], typed ? box.value.trim() : amount, row[2], row[3], row[4]]),
      wrong() {
        const blank = others(null).find(one => !one.box.value.trim());
        if (blank) return { box: blank.box, message: `Type how much ${blank.label ? `${blank.row[0]} (${blank.label})` : blank.row[0]} was used, or turn it off.` };
        const bad = others(null).find(one => one.typed && !(number(one.box) >= 0));
        return bad ? { box: bad.box, message: "An amount is a number from 0 up, like 2, 0.5, or 1/2." } : null;
      }
    };
  }

  // What the meals that passed used: each with its switch (off: it wasn't made), and its foods as rows to pick from. Remove
  // takes what's picked out of the Pantry, and puts back the rest of what came out by itself; Later leaves it all for the
  // next day Home opens (or the Kitchen tab's button). all: the last week's, answered for already, to look at again.
  function openUsed(origin, { all = false } = {}) {
    const { meals, through } = Kitchen.usedMeals({ all });
    if (meals.length === 0) return toast("There are no meals to ask about.", true);
    return BudgetUI.openPanel({
      origin,
      size: "large",
      title: "What Was Used?",
      help: "used",
      build(form, panel) {
        panel.panel.classList.add("kitchenPanel", "usedPanel");
        const list = el("ul", "recipePicks");
        const lines = meals.map((meal) => {
          const made = BudgetUI.checkboxField({ label: meal.title, checked: meal.made });
          const item = own(el("li", "recipePick usedMeal"));
          const about = el("p", "panelHint");
          about.id = `usedMeal${Math.random().toString(36).slice(2, 9)}`;
          made.input.setAttribute("aria-describedby", about.id);
          const box = el("div", "usedFoods");
          const foods = meal.foods.map(usedFood);
          box.append(...foods.map(food => food.el));
          if (meal.none.length > 0) box.append(el("p", "panelHint", `Not in the Pantry: ${meal.none.join(", ")}.`));
          const draw = () => {
            box.hidden = !made.value();
            item.classList.toggle("isOut", !made.value());
            about.textContent = `${showWeekdayDate(createSafeMidnight(meal.day, true))}${made.value() ? "" : ": not made, so its foods go back"}`;
          };
          made.input.addEventListener("change", () => {
            // (One said not to be made, made after all: it used what it needs)
            if (made.value() && !meal.made && foods.every(food => food.used().length === 0)) for (const food of foods) food.start();
            draw();
          });
          draw();
          item.append(made.el, about, box);
          list.append(item);
          return { meal, made, foods };
        });
        form.append(
          el("p", "panelText", "What came out of the Pantry for each meal is picked. Pick another of the same food if you used that instead, change an amount, or turn off a meal you didn't make."),
          list,
          BudgetUI.buttonRow([{ label: "Remove", kind: "primary", type: "submit" }, { label: "Later", onClick: () => panel.close() }])
        );
        form.addEventListener("input", () => panel.setError(""));
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          const wrong = lines.filter(({ made }) => made.value()).flatMap(({ foods }) => foods.map(food => food.wrong())).find(Boolean);
          if (wrong) {
            panel.setError(wrong.message);
            return wrong.box.focus();
          }
          const answers = lines.map(({ meal, made, foods }) => ({ id: meal.id, day: meal.day, lands: meal.lands, like: meal.like, made: made.value(), used: foods.flatMap(food => food.used()) }));
          BudgetUI.submit(panel, () => Kitchen.settleUsed(answers, through)).then((result) => { if (result.ok) toast("The Pantry is up to date."); });
        });
      }
    });
  }

  let touched = false; // The page was tapped or typed in
  for (const kind of ["pointerdown", "keydown"]) window.addEventListener(kind, () => { touched = true; }, { once: true, capture: true, passive: true });

  // Home asks by itself, once a day on a device, as it opens the day after a meal (Kitchen.asksNow), once the meals that are
  // due have come out of the Pantry. Never over another window, and never once the page was touched: then it asks the next
  // time Home opens.
  async function askUsed() {
    if (!Kitchen.canAsk()) return;
    await Kitchen.useMeals();
    if (touched || document.querySelector(".budgetPanel") || !Kitchen.asksNow()) return;
    Kitchen.askedToday();
    openUsed(null);
  }

  //#endregion

  return {
    useStore,
    foodNames,
    foodRowsField,
    foodNameBox,
    amountBox,
    unitBox,
    foodWords,
    recipeList,
    openRecipe,
    openRecipes,
    openPlan,
    openShare,
    openUsed,
    askUsed,
    openMeal,
    openNewMeal,
    addRecipeAsMeal
  };
})();
