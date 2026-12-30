// Lists: the Lists page (menu/lists.html, the third of the budget's four tabs) and the Recurring page's Recurring List
// Items card. Lists are kept with the budget's kitchen (kitchenData.lists, checked by Process Budget.js normalizeLists),
// so everyone the budget is shared with sees them, and every change is a step for Undo like the kitchen's.
//   - Groups, each with its lists, each with its items. The Shopping group and its Shopping list are always there.
//   - The Shopping list also shows, by itself, the Pantry's low foods (at or below their Low At: red), the foods the meals
//     on the calendar's five weeks are short of (orange), and the ones about to expire, or past their day (orange), each
//     switch in Settings' Kitchen Settings card (Kitchen.js listLow, listMeals, listExpiring). They're worked out from the
//     Kitchen's own figures (Kitchen.isLow, Kitchen.shortFoods, Kitchen.expiringToBuy), never kept, so they come off once
//     the Pantry has enough.
//   - An item has a title, and can have a day, reminders (each some days before its day, sent like an entry's: Process
//     Budget.js listReminders), and a repeat. Its box checks it off and stays checked (item.checked, kept with the
//     budget, so everyone it's shared with sees the same checks; tapped again, it's unchecked). Once anything on a list
//     is checked, Remove beside its Add takes the checked items off (Undo brings them back), and one that repeats moves
//     on to its next day, unchecked, instead.
//   - The page's top card: Undo, Redo, and + (New Item: a list in any group). Under it, the Groups card: Groups (which
//     group shows, kept for this tab), Edit Lists (the group's lists shut, each with its order and Delete), and Edit
//     Groups (a window doing the same for groups).
//   - Quick Lists, in the page's top card, makes a no-login icon of the lists for the home screen
//     (openQuickListsSetup). Its page (Quick Lists.js) draws and changes the lists with the same code, sending each
//     change with its key instead of making it a step for Undo (useStore).

window.Lists = (() => {
  "use strict";

  const GROUP_KEY = "prismal_lists_group"; // The group showing, for this tab
  const REPEAT_UNITS = [{ value: "days", label: "Days" }, { value: "weeks", label: "Weeks" }, { value: "months", label: "Months" }];
  const LISTS_FULL = "Your recipes, Pantry, meals, and lists are full (about 1.9 MB together). Delete some first.";
  const el = (tag, className, text) => BudgetUI.element(tag, className, text);
  const toast = (message, problem = false) => BudgetUI.showToast(message, problem);
  let editingLists = false;

  // A change made from the page (not a window): a toast says when it couldn't be made
  async function act(work) {
    const result = await work();
    if (!result.ok) toast(result.message || "That didn't work. Please try again.", true);
    else BudgetUI.warnIfUnsaved(result);
    return result;
  }

  // Before parts of the page are drawn again: where the keyboard is, when it's in one of them. The function it gives
  // puts the keyboard back once they're drawn: on what has the same id (the button beside it when that one can't be
  // pressed now, like ↓ on what moved to the end), or on fallback() when that's gone, so it never drops to the page's top.
  // When the drawing already put it somewhere (fillListCard, on an item's box drawn again), it stays there
  function keyboardPlace(parts, fallback) {
    const active = document.activeElement;
    const inside = !!active && active !== document.body && parts.some(part => part && part.contains(active));
    return () => {
      if (!inside || active.isConnected) return;
      if (document.activeElement && document.activeElement !== document.body) return;
      let again = active.id ? document.getElementById(active.id) : null;
      if (again && again.disabled) again = again.parentElement.querySelector("button:not(:disabled)");
      if (!again && fallback) again = fallback();
      if (again) again.focus({ preventScroll: true });
    };
  }

  // =====================================================================
  // #region THE LISTS' DATA
  // =====================================================================

  const data = () => {
    if (!kitchenData.lists) kitchenData.lists = emptyLists();
    return kitchenData.lists;
  };
  const groupById = (id) => data().groups.find(group => group.id === id) || null;
  const listIn = (group, id) => (group ? group.lists.find(list => list.id === id) || null : null);
  const todayYmd = () => formatToYMD(today);

  // Where a change goes: into the budget (the Lists page), or, on a Quick Lists icon's page, to the server with its key
  // (Quick Lists.js useStore: store.run(change) makes it, and resolves like runBudgetAction)
  let store = null;
  // (Quick Lists.js hands its store over here as its page starts)
  function useStore(given) {
    store = given;
  }
  // Where the items that repeat are listed (an icon's page can't open the Recurring page)
  const recurringPage = () => (store ? "Prismal Planning's Recurring page" : "the Recurring page");

  // A change to the lists: one step for Undo, logged as "📝 Lists" (work can run more than once, each time on the lists as
  // they are then: on an icon's page, and when someone else saved first)
  const run = (label, work) => {
    const change = () => {
      const result = work();
      if (new TextEncoder().encode(JSON.stringify(kitchenData)).length > MAX_TABLE_BYTES) throw new BudgetInputError(LISTS_FULL);
      return result || {};
    };
    return store ? store.run(change) : runBudgetAction("📝 Lists", change, { label, dates: [], again: true });
  };

  // The group, list, and item a change is about, as they are when it runs (each throws when it's gone)
  function findGroup(id) {
    const group = groupById(id);
    if (!group) throw new BudgetInputError("That group isn't there anymore.");
    return group;
  }
  function findList(groupId, listId) {
    const list = listIn(findGroup(groupId), listId);
    if (!list) throw new BudgetInputError("That list isn't there anymore.");
    return list;
  }

  // A name for a group or a list: typed, checked
  function nameOf(typed, what) {
    const name = kitchenText(typed, MAX_LIST_NAME);
    if (!name) throw new BudgetInputError(`Give the ${what} a name.`);
    return name;
  }

  // An item's fields as a form gives them: { title, day (YYYY-MM-DD or ""), reminder (a list of days, or null), repeat
  // ({ count, unit }, or null) }, checked like a stored one
  function itemFrom(fields, id) {
    const [item] = normalizeListItems([{ ...fields, id }]);
    if (!item) throw new BudgetInputError("Give the item a title.");
    return item;
  }

  // A new item at the end of a list (fields: see itemFrom)
  function addItem(groupId, listId, fields) {
    const list = listIn(groupById(groupId), listId);
    return run(`added ${fields.title} to ${list ? list.name : "a list"}`, () => {
      const into = findList(groupId, listId);
      if (into.items.length >= MAX_LIST_ITEMS) throw new BudgetInputError(`A list can hold up to ${MAX_LIST_ITEMS} items. Check some off first.`);
      const item = itemFrom(fields, newKitchenId());
      into.items.push(item);
      formEntryRow[3] = `Added: ${item.title}`;
      formEntryRow[4] = `To: ${into.name}`;
    });
  }

  // A changed item (it can move to another list: to = { group, list })
  function saveItem(groupId, listId, itemId, fields, to = null) {
    return run(`changed ${fields.title}`, () => {
      const from = findList(groupId, listId);
      const at = from.items.findIndex(item => item.id === itemId);
      if (at === -1) throw new BudgetInputError("That item isn't there anymore.");
      // (A checked item stays checked when it's changed)
      const item = itemFrom({ ...fields, checked: from.items[at].checked === true }, itemId);
      const into = to && (to.group !== groupId || to.list !== listId) ? findList(to.group, to.list) : from;
      if (into === from) {
        from.items[at] = item;
      } else {
        if (into.items.length >= MAX_LIST_ITEMS) throw new BudgetInputError(`${into.name} can hold up to ${MAX_LIST_ITEMS} items.`);
        from.items.splice(at, 1);
        into.items.push(item);
      }
      formEntryRow[3] = `Changed: ${item.title}`;
      formEntryRow[4] = `On: ${into.name}`;
    });
  }

  // An item checked off (checked: true), or unchecked (false): it stays on its list either way
  function setChecked(groupId, listId, itemId, checked) {
    const list = listIn(groupById(groupId), listId);
    const item = list ? list.items.find(entry => entry.id === itemId) : null;
    return run(`${checked ? "checked off" : "unchecked"} ${item ? item.title : "an item"}`, () => {
      const now = findList(groupId, listId).items.find(entry => entry.id === itemId);
      if (!now) throw new BudgetInputError("That item isn't there anymore.");
      if (checked) now.checked = true;
      else delete now.checked;
      formEntryRow[3] = `${checked ? "Checked Off" : "Unchecked"}: ${now.title}`;
      formEntryRow[4] = `On: ${findList(groupId, listId).name}`;
    });
  }

  // Remove: a list's checked items come off it, and one that repeats moves on to its next day (after today), unchecked,
  // and waits for it. { ok, ..., moved: [{ title, day }] } says which came back later.
  async function removeChecked(groupId, listId) {
    const moved = [];
    const result = await run("removed the checked items", () => {
      moved.length = 0;
      const from = findList(groupId, listId);
      const checked = from.items.filter(item => item.checked);
      if (checked.length === 0) throw new BudgetInputError("Nothing on this list is checked.");
      for (const item of checked) {
        if (item.repeat && item.day) {
          item.day = nextDay(item);
          delete item.checked;
          moved.push({ title: item.title, day: item.day });
        }
      }
      from.items = from.items.filter(item => !item.checked);
      const titles = checked.slice(0, 5).map(item => item.title).join(", ");
      formEntryRow[3] = `Removed: ${titles}${checked.length > 5 ? ` and ${checked.length - 5} more` : ""}`;
      formEntryRow[4] = `From: ${from.name}`;
      if (moved.length) formEntryRow[5] = `Next: ${moved.map(item => `${item.title} ${showDate(createSafeMidnight(item.day, true))}`).join(", ")}`;
    });
    return { ...result, moved };
  }

  // A repeating item's next day after today (or after its own day, when that's later)
  function nextDay(item) {
    const event = { start: item.day, repeat: item.repeat };
    const after = Repeats.plusDays(item.day > todayYmd() ? item.day : todayYmd(), 1);
    return Repeats.occurrenceDay(event, Repeats.firstOccurrenceFrom(event, after));
  }

  function deleteItem(groupId, listId, itemId) {
    return run("deleted an item", () => {
      const from = findList(groupId, listId);
      const at = from.items.findIndex(item => item.id === itemId);
      if (at === -1) throw new BudgetInputError("That item isn't there anymore.");
      formEntryRow[3] = `Deleted: ${from.items[at].title}`;
      from.items.splice(at, 1);
    });
  }

  // Lists in a group: a new one at its end, renamed, deleted (never the Shopping list), and moved up or down (by: -1, 1)
  function addList(groupId, name) {
    return run(`added the list ${name}`, () => {
      const group = findGroup(groupId);
      if (group.lists.length >= MAX_LISTS) throw new BudgetInputError(`A group can have up to ${MAX_LISTS} lists.`);
      const list = { id: newKitchenId(), name: nameOf(name, "list"), items: [] };
      group.lists.push(list);
      formEntryRow[3] = `New List: ${list.name}`;
      return { id: list.id };
    });
  }
  function renameList(groupId, listId, name) {
    return run(`renamed a list to ${name}`, () => {
      const list = findList(groupId, listId);
      list.name = nameOf(name, "list");
      formEntryRow[3] = `Renamed List: ${list.name}`;
    });
  }
  function deleteList(groupId, listId) {
    return run("deleted a list", () => {
      if (listId === LISTS_SHOPPING) throw new BudgetInputError("The Shopping list can't be deleted.");
      const group = findGroup(groupId);
      const at = group.lists.findIndex(list => list.id === listId);
      if (at === -1) throw new BudgetInputError("That list isn't there anymore.");
      formEntryRow[3] = `Deleted List: ${group.lists[at].name}`;
      group.lists.splice(at, 1);
    });
  }
  function moveList(groupId, listId, by) {
    return run("moved a list", () => {
      const group = findGroup(groupId);
      const at = group.lists.findIndex(list => list.id === listId);
      const to = at + by;
      if (at === -1 || to < 0 || to >= group.lists.length) return;
      const [list] = group.lists.splice(at, 1);
      group.lists.splice(to, 0, list);
      formEntryRow[3] = `Moved List: ${list.name}`;
    });
  }

  // Groups: the same (never the Shopping group)
  function addGroup(name) {
    return run(`added the group ${name}`, () => {
      if (data().groups.length >= MAX_LIST_GROUPS) throw new BudgetInputError(`You can have up to ${MAX_LIST_GROUPS} groups.`);
      const group = { id: newKitchenId(), name: nameOf(name, "group"), lists: [] };
      group.lists.push({ id: newKitchenId(), name: group.name, items: [] });
      data().groups.push(group);
      formEntryRow[3] = `New Group: ${group.name}`;
      return { id: group.id };
    });
  }
  function renameGroup(groupId, name) {
    return run(`renamed a group to ${name}`, () => {
      const group = findGroup(groupId);
      group.name = nameOf(name, "group");
      formEntryRow[3] = `Renamed Group: ${group.name}`;
    });
  }
  function deleteGroup(groupId) {
    return run("deleted a group", () => {
      if (groupId === LISTS_SHOPPING) throw new BudgetInputError("The Shopping group can't be deleted.");
      const at = data().groups.findIndex(group => group.id === groupId);
      if (at === -1) throw new BudgetInputError("That group isn't there anymore.");
      formEntryRow[3] = `Deleted Group: ${data().groups[at].name}`;
      data().groups.splice(at, 1);
    });
  }
  function moveGroup(groupId, by) {
    return run("moved a group", () => {
      const groups = data().groups;
      const at = groups.findIndex(group => group.id === groupId);
      const to = at + by;
      if (at === -1 || to < 0 || to >= groups.length) return;
      const [group] = groups.splice(at, 1);
      groups.splice(to, 0, group);
      formEntryRow[3] = `Moved Group: ${group.name}`;
    });
  }

  // What the Shopping list shows from the kitchen, by itself: [{ key, name, kind ("low": at or below its Low At, red;
  // "short": the meals need more, orange; "expiring": near its expiration day, or past it, orange), mark (the word at its
  // left), detail }]. Each food is there once, as the first of those it is.
  function fromKitchen() {
    if (!window.Kitchen) return [];
    const set = Kitchen.settings();
    const found = new Map();
    if (set.listLow) {
      for (const row of kitchenData.pantry) {
        if (!Kitchen.isLow(row)) continue;
        const key = Kitchen.foodKey(row[0]);
        if (found.has(key)) continue;
        const amount = `${Kitchen.showAmount(row[1] ?? 0)}${row[2] ? ` ${row[2]}` : ""}`;
        found.set(key, { key, name: row[0], kind: "low", mark: "Low", detail: `${amount} left, low at ${Kitchen.showAmount(row[4])}` });
      }
    }
    if (set.listMeals) {
      for (const [key, food] of Kitchen.shortFoods(formatToYMD(gridEndDate))) {
        if (found.has(key)) continue;
        found.set(key, { key, name: food.name, kind: "short", mark: "Meals", detail: `The meals need more by ${showDate(createSafeMidnight(food.day, true))}` });
      }
    }
    if (set.listExpiring) {
      for (const { key, name, days } of Kitchen.expiringToBuy()) {
        if (found.has(key)) continue;
        const past = days < 0;
        found.set(key, { key, name, kind: "expiring", mark: past ? "Expired" : "Expires", detail: past ? `Expired ${showDate(addDays(today, days))}` : `Expires ${Kitchen.expiresWords(days)}` });
      }
    }
    return [...found.values()];
  }

  // Does an item show on its list now? One that repeats waits for its day; any other always shows.
  const showsNow = (item) => !item.repeat || !item.day || item.day <= todayYmd();

  //#endregion

  // =====================================================================
  // #region THE PAGE
  // =====================================================================

  // The group showing: the one picked in this tab, or Shopping
  function shownGroup() {
    let id = null;
    try { id = sessionStorage.getItem(GROUP_KEY); } catch (e) {}
    return groupById(id) || groupById(LISTS_SHOPPING) || data().groups[0];
  }
  function showGroup(id) {
    try { sessionStorage.setItem(GROUP_KEY, id); } catch (e) {}
    editingLists = false;
    render();
  }

  // Draw the page: the Groups card, then a card for each of the group's lists
  function render() {
    const view = document.getElementById("listsView");
    const top = document.getElementById("listsTools");
    if (!view || !top || typeof kitchenData === "undefined" || !kitchenData) return;
    const group = shownGroup();
    // (Its buttons and the Groups box keep their ids each time, so the keyboard stays on the one it was on)
    const keyboardBack = keyboardPlace([top, view], () => document.getElementById("editListsButton"));

    const groups = BudgetUI.selectField({ label: "Groups", options: data().groups.map(item => ({ value: item.id, label: item.name })), value: group.id });
    BudgetUI.noTranslate(groups.input);
    groups.input.id = "listsGroupPick";
    groups.input.addEventListener("change", () => showGroup(groups.value()));
    const buttons = BudgetUI.buttonRow([
      { label: editingLists ? "Done" : "Edit Lists", onClick: () => { editingLists = !editingLists; render(); } },
      { label: "Edit Groups", onClick: (event) => openGroups(event.currentTarget) }
    ]);
    buttons.classList.add("listsButtons");
    const [editLists, editGroups] = buttons.querySelectorAll("button");
    editLists.id = "editListsButton";
    editGroups.id = "editGroupsButton";
    top.replaceChildren(groups.el, buttons);
    top.hidden = false;
    const settings = document.getElementById("shoppingSettings"); // (Not on a Quick Lists icon's page)
    if (settings) settings.hidden = group.id !== LISTS_SHOPPING;
    const newItem = document.getElementById("newItemButton");
    if (newItem) newItem.disabled = false;

    // (The same lists showing: each card's name and items are drawn again in place, so a box being typed in keeps its
    // words and the focus when a change from elsewhere comes in)
    const shownCards = [...view.querySelectorAll(":scope > .listCard")];
    if (!editingLists && group.lists.length > 0 && shownCards.length === group.lists.length && shownCards.every((card, at) => card.id === `list-${group.lists[at].id}` && !card.classList.contains("isEditing"))) {
      group.lists.forEach((list, at) => fillListCard(shownCards[at], group, list));
      BudgetUI.renderUndoButtons();
      keyboardBack();
      return;
    }

    const cards = group.lists.map((list, index) => listCard(group, list, index));
    if (editingLists) {
      const add = BudgetUI.buttonRow([{ label: "+ List", kind: "primary", onClick: (event) => askName(event.currentTarget, { title: "New List", label: "Its name", save: (name) => addList(group.id, name) }) }]);
      add.querySelector("button").id = "addListButton";
      cards.push(add);
    }
    if (group.lists.length === 0) cards.unshift(el("p", "panelHint", "This group has no lists yet. Tap Edit Lists, then + List."));
    // (A list moved up or down passes the one it trades places with)
    Moves.glide(() => view.querySelectorAll(":scope > .listCard"), () => view.replaceChildren(...cards), { key: (card) => card.id });
    BudgetUI.renderUndoButtons();
    keyboardBack();
  }

  // A list's card: its name, its items (the Shopping list's from the kitchen first: fillListCard), and a box to add one at
  // its end. In Edit Lists, only its name, with ↑, ↓, Rename, and Delete.
  function listCard(group, list, index) {
    const card = el("section", "budgetCard pageCard listCard");
    card.id = `list-${list.id}`;
    card.dataset.cardName = list.name;
    const heading = BudgetUI.noTranslate(el("h2", "listHeading", list.name));
    heading.id = `listHeading-${list.id}`;
    card.setAttribute("aria-labelledby", heading.id);
    card.append(heading);
    if (group.id === LISTS_SHOPPING && list.id === LISTS_SHOPPING) window.Help.beside(heading, "shopping");
    if (editingLists) {
      card.classList.add("isEditing");
      const shopping = group.id === LISTS_SHOPPING && list.id === LISTS_SHOPPING;
      const row = BudgetUI.buttonRow([
        { label: "↑", onClick: () => act(() => moveList(group.id, list.id, -1)) },
        { label: "↓", onClick: () => act(() => moveList(group.id, list.id, 1)) },
        { label: "Rename", onClick: (event) => askName(event.currentTarget, { title: `Rename ${list.name}`, label: "Its name", value: list.name, save: (name) => renameList(group.id, list.id, name) }) },
        ...(shopping ? [] : [{ label: "Delete", kind: "danger", onClick: () => {
          if (window.confirm(`Delete ${list.name} and its ${list.items.length} ${list.items.length === 1 ? "item" : "items"}?`)) act(() => deleteList(group.id, list.id));
        } }])
      ]);
      const [up, down, rename, remove] = row.querySelectorAll("button");
      up.disabled = index === 0;
      down.disabled = index === group.lists.length - 1;
      up.setAttribute("aria-label", `Move ${list.name} up`);
      down.setAttribute("aria-label", `Move ${list.name} down`);
      up.id = `listUp-${list.id}`;
      down.id = `listDown-${list.id}`;
      rename.id = `listRename-${list.id}`;
      if (remove) remove.id = `listDelete-${list.id}`;
      card.append(row);
      return card;
    }

    card.append(el("div", "listBody"));

    // Add one here: a box and Add, and Remove beside it once anything on the list is checked (fillListCard shows it)
    const form = el("form", "listAdd");
    const box = el("input", "textInput listAddBox");
    box.type = "text";
    box.maxLength = MAX_TITLE;
    box.placeholder = "Add an item";
    const add = el("button", "budgetButton", "Add");
    add.type = "submit";
    const remove = el("button", "budgetButton danger listRemove", "Remove");
    remove.type = "button";
    remove.hidden = true;
    remove.addEventListener("click", async () => {
      remove.disabled = true;
      const result = await removeChecked(group.id, list.id);
      remove.disabled = false;
      if (!result.ok) return toast(result.message || "That didn't work. Please try again.", true);
      BudgetUI.warnIfUnsaved(result);
      if (result.moved.length === 1) toast(`${result.moved[0].title} comes back on ${showDate(createSafeMidnight(result.moved[0].day, true))}.`);
      else if (result.moved.length > 1) toast(`${result.moved.length} that repeat come back on their next days (${recurringPage()} lists them).`);
      // (Remove hides once nothing's checked, so the keyboard's place goes to the box to add one)
      requestAnimationFrame(() => document.querySelector(`#list-${list.id} .listAddBox`)?.focus({ preventScroll: true }));
    });
    form.append(box, add, remove);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const title = box.value.trim();
      if (!title) return box.focus();
      add.disabled = true;
      // (The box empties at once, ready for the next one while this one saves, and gets it back if it couldn't be added)
      box.value = "";
      const result = await addItem(group.id, list.id, { title, day: "", reminder: null, repeat: null });
      add.disabled = false;
      if (!result.ok) {
        if (!box.value) box.value = title;
        return toast(result.message || "Couldn't add it. Please try again.", true);
      }
      BudgetUI.warnIfUnsaved(result);
      requestAnimationFrame(() => document.querySelector(`#list-${list.id} .listAddBox`)?.focus());
    });
    card.append(form);
    fillListCard(card, group, list);
    return card;
  }

  // A list card's name and items, drawn again in place: its box to add one (and what's typed in it) stays as it is
  function fillListCard(card, group, list) {
    card.dataset.cardName = list.name;
    card.querySelector(".listHeading").textContent = list.name;
    card.querySelector(".listAddBox").setAttribute("aria-label", `Add an item to ${list.name}`);
    const items = el("ul", "listItems");
    const kitchen = group.id === LISTS_SHOPPING && list.id === LISTS_SHOPPING ? fromKitchen() : [];
    for (const food of kitchen) items.append(kitchenRow(food));
    const shown = list.items.filter(showsNow);
    for (const item of shown) items.append(itemRow(group, list, item));
    const waiting = list.items.length - shown.length;
    if (kitchen.length === 0 && shown.length === 0) items.append(el("li", "panelHint listEmpty", "Nothing on it right now."));
    const parts = [items];
    if (waiting > 0) parts.push(el("p", "panelHint", `${waiting} that ${waiting === 1 ? "repeats is" : "repeat are"} waiting for ${waiting === 1 ? "its" : "their"} next day (${recurringPage()} lists them).`));
    // (The keyboard's place on an item's box or title stays on that item's as it's drawn again)
    const body = card.querySelector(".listBody");
    const active = document.activeElement;
    const was = active && body.contains(active) && active.closest(".listItem[data-id]")
      ? { id: active.closest(".listItem").dataset.id, part: active.classList.contains("listCheck") ? ".listCheck" : ".listItemTitle" } : null;
    // (Checked ones that were removed slide off, and the box to add one and the lists after this one follow the rest up)
    const after = [card.querySelector(".listAdd"), ...(card.parentElement?.children || [])].filter(other => other && other !== card);
    Moves.glide(() => [...body.querySelectorAll(".listItem"), ...after], () => body.replaceChildren(...parts), { key: (row) => row.dataset.id || row.id || row.textContent, fresh: true, leaving: (row) => (row.classList.contains("isChecked") ? card : null) });
    if (was) body.querySelector(`.listItem[data-id="${CSS.escape(was.id)}"] ${was.part}`)?.focus({ preventScroll: true });
    const checked = shown.filter(item => item.checked).length;
    const remove = card.querySelector(".listRemove");
    remove.hidden = checked === 0;
    remove.setAttribute("aria-label", `Remove the ${checked === 1 ? "checked item" : `${checked} checked items`} from ${list.name}`);
  }

  // An item: a box to check it off (it stays, checked, until Remove), its title (tap it to open its window), and its
  // day, reminder, and repeat in short
  function itemRow(group, list, item) {
    const li = el("li", "listItem");
    li.dataset.id = item.id;
    li.classList.toggle("isChecked", !!item.checked);
    const box = el("input", "listCheck");
    box.type = "checkbox";
    box.checked = !!item.checked;
    box.setAttribute("aria-label", `Check off ${item.title}`);
    box.addEventListener("change", async () => {
      const checked = box.checked;
      const focused = document.activeElement === box;
      box.disabled = true;
      li.classList.toggle("isChecked", checked);
      if (checked) Moves.strike(words, item.id, true);
      const result = await setChecked(group.id, list.id, item.id, checked);
      box.disabled = false;
      // (Its box let go of the keyboard while it waited, or was drawn again: the keyboard goes back to this item's)
      if (focused && (!document.activeElement || document.activeElement === document.body)) {
        (box.isConnected ? box : document.querySelector(`#list-${list.id} .listItem[data-id="${CSS.escape(item.id)}"] .listCheck`))?.focus({ preventScroll: true });
      }
      if (!result.ok) {
        box.checked = !checked;
        li.classList.toggle("isChecked", !checked);
        return toast(result.message || "That didn't work. Please try again.", true);
      }
      BudgetUI.warnIfUnsaved(result);
    });
    const open = el("button", "listItemTitle");
    open.type = "button";
    const words = BudgetUI.noTranslate(el("span", "", item.title));
    if (item.checked) Moves.strike(words, item.id);
    open.append(words);
    const about = [item.day ? showDate(createSafeMidnight(item.day, true)) : "", item.repeat ? `every ${item.repeat.count > 1 ? `${item.repeat.count} ` : ""}${item.repeat.count > 1 ? item.repeat.unit : item.repeat.unit.slice(0, -1)}` : "", item.reminder !== null ? "🔔" : ""].filter(Boolean).join(" • ");
    if (about) open.append(el("span", "listItemAbout", about));
    open.addEventListener("click", () => openItem(open, { group: group.id, list: list.id, item }));
    li.append(box, open);
    return li;
  }

  // One the kitchen puts on the Shopping list: red (low) or orange (the meals need more, or it's about to expire) at its
  // left, like the Pantry's rows; tapping it goes to the Pantry, where it's changed
  function kitchenRow(food) {
    const li = el("li", `listItem kitchenItem ${{ low: "isLow", short: "isShort", expiring: "isExpiring" }[food.kind]}`);
    const link = el("a", "listItemTitle");
    link.href = "/menu/recipes.html#pantryCard";
    // (Its name is the words it shows, then what a screen reader also needs: a name that leaves them out, or says them in
    // another order, doesn't match what's seen)
    link.append(BudgetUI.noTranslate(el("span", "", food.name)), el("span", "srOnly", ": "), el("span", "listItemAbout", food.detail), el("span", "srOnly", `${{ low: ". Low in the Pantry", short: ". The meals need more" }[food.kind] || ""}. Opens the Pantry.`));
    li.append(el("span", "kitchenMark", food.mark), link);
    return li;
  }

  //#endregion

  // =====================================================================
  // #region WINDOWS
  // =====================================================================

  // A small window asking for a name (a new list or group, or a new name for one): save(name) is the change
  function askName(origin, { title, label, value = "", save }) {
    BudgetUI.openPanel({
      origin,
      size: "small",
      stacked: !!(origin && origin.closest && origin.closest(".budgetPanel")),
      title,
      build(form, panel) {
        const name = BudgetUI.textField({ label, value, maxLength: MAX_LIST_NAME });
        form.append(name.el, BudgetUI.buttonRow([
          { label: "Save", kind: "primary", type: "submit" },
          { label: "Cancel", onClick: () => panel.close() }
        ]));
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          if (!name.value()) return panel.setError("Give it a name.");
          BudgetUI.submit(panel, () => save(name.value()));
        });
      }
    });
  }

  // How often an item comes back: a Repeat switch, then Every (a number) and Days, Weeks, or Months. read(): { repeat } or
  // { error }.
  function repeatField(repeat) {
    const toggle = BudgetUI.checkboxField({ label: "Repeat", checked: !!repeat });
    const count = el("input", "frequencyCount");
    count.type = "text";
    count.inputMode = "numeric";
    count.maxLength = String(LIMITS.frequencyCount).length;
    count.value = String(repeat ? repeat.count : 1);
    count.setAttribute("aria-label", "How many days, weeks, or months");
    const unit = el("select", "selectInput frequencyUnit");
    for (const option of REPEAT_UNITS) unit.appendChild(new Option(option.label, option.value));
    unit.value = repeat ? repeat.unit : "weeks";
    unit.setAttribute("aria-label", "Days, weeks, or months");
    const row = el("div", "frequencyRow");
    row.append(el("span", "frequencyEvery", "Every"), count, unit);
    const every = BudgetUI.field("Frequency", row, { hint: "Checked and removed, it comes back on its next day. Its Day is the first one." });
    const show = () => { every.hidden = !toggle.input.checked; };
    toggle.input.addEventListener("change", show);
    show();
    return {
      els: [toggle.el, every],
      read() {
        if (!toggle.input.checked) return { repeat: null };
        const number = Number(count.value.trim());
        if (!Number.isInteger(number) || number < 1 || number > LIMITS.frequencyCount) return { error: `Pick how often it repeats: every 1 to ${LIMITS.frequencyCount} days, weeks, or months.` };
        return { repeat: { count: number, unit: unit.value } };
      }
    };
  }

  // An item's window: a new one (New Item: which group and list, picked from the group showing), or one that's there (it
  // can move to another list). Title, Day, Repeat, and Remind me (for a day after today), then Save (or Add), Delete, and
  // Cancel.
  function openItem(origin, { group = LISTS_SHOPPING, list = null, item = null } = {}) {
    BudgetUI.openPanel({
      origin,
      size: "large",
      title: item ? "List Item" : "New Item",
      help: "items",
      build(form, panel) {
        const groupPick = BudgetUI.selectField({ label: "Group", options: data().groups.map(one => ({ value: one.id, label: one.name })), value: group });
        const listPick = BudgetUI.selectField({ label: "List", options: [], value: "" });
        BudgetUI.noTranslate(groupPick.input);
        BudgetUI.noTranslate(listPick.input);
        const fillLists = (keep) => {
          const lists = groupById(groupPick.value())?.lists || [];
          listPick.input.replaceChildren(...lists.map(one => new Option(one.name, one.id)));
          listPick.input.value = lists.some(one => one.id === keep) ? keep : lists[0]?.id || "";
        };
        fillLists(list);
        groupPick.input.addEventListener("change", () => fillLists(null));
        const title = BudgetUI.textField({ label: "Title", value: item ? item.title : "", placeholder: "Milk, batteries, call the dentist...", maxLength: MAX_TITLE });
        const day = BudgetUI.dateField({ label: "Day", date: item && item.day ? createSafeMidnight(item.day, true) : null, optional: true, hint: "When it's for. Blank: no day." });
        const repeat = repeatField(item ? item.repeat : null);
        const reminder = BudgetUI.reminderField({ days: item ? item.reminder : null, offNote: "Pick a day after today to use reminders" });
        const showReminder = () => reminder.setDate(day.value() || null);
        day.input.addEventListener("input", showReminder);
        day.input.addEventListener("change", showReminder);
        showReminder();
        const buttons = [{ label: item ? "Save" : "Add", kind: "primary", type: "submit" }];
        if (item) buttons.push({ label: "Delete", kind: "danger", onClick: () => {
          if (window.confirm(`Delete ${item.title}?`)) BudgetUI.submit(panel, () => deleteItem(group, list, item.id));
        } });
        buttons.push({ label: "Cancel", onClick: () => panel.close() });
        form.append(groupPick.el, listPick.el, title.el, day.el, ...repeat.els, reminder.el, BudgetUI.buttonRow(buttons));

        form.addEventListener("submit", (event) => {
          event.preventDefault();
          panel.setError("");
          if (!title.value()) return panel.setError("Give the item a title.");
          if (!listPick.value()) return panel.setError("Pick a list (Edit Lists adds one to a group).");
          const picked = day.value();
          if (picked === undefined) return panel.setError("That day isn't a date. Type one, or pick one.");
          const repeatRead = repeat.read();
          if (repeatRead.error) return panel.setError(repeatRead.error);
          if (repeatRead.repeat && !picked) return panel.setError("An item that repeats needs its first day.");
          const days = reminder.value();
          if (Number.isNaN(days)) return panel.setError(`Remind me is 0 to ${MAX_REMINDER_DAYS} days before its day.`);
          const fields = { title: title.value(), day: picked ? formatToYMD(picked) : "", reminder: picked ? days : null, repeat: repeatRead.repeat };
          const to = { group: groupPick.value(), list: listPick.value() };
          BudgetUI.submit(panel, () => (item ? saveItem(group, list, item.id, fields, to) : addItem(to.group, to.list, fields)));
        });
      }
    });
  }

  // Edit Groups: each group with ↑, ↓, Rename, and Delete (never Shopping), and New Group, in a window over the page
  function openGroups(origin) {
    const panelApi = BudgetUI.openPanel({
      origin,
      size: "small",
      title: "Edit Groups",
      help: "groups",
      build(form, panel) {
        const box = el("div", "listGroups");
        const draw = () => {
          const groups = data().groups;
          const keyboardBack = keyboardPlace([box], () => document.getElementById("newGroupButton"));
          const rows = groups.map((group, index) => {
            const row = el("div", "listGroupRow");
            row.dataset.id = group.id;
            row.append(BudgetUI.noTranslate(el("span", "listGroupName", group.name)));
            const buttons = BudgetUI.buttonRow([
              { label: "↑", onClick: () => act(() => moveGroup(group.id, -1)) },
              { label: "↓", onClick: () => act(() => moveGroup(group.id, 1)) },
              { label: "Rename", onClick: (event) => askName(event.currentTarget, { title: `Rename ${group.name}`, label: "Its name", value: group.name, save: (name) => renameGroup(group.id, name) }) },
              ...(group.id === LISTS_SHOPPING ? [] : [{ label: "Delete", kind: "danger", onClick: () => {
                if (window.confirm(`Delete ${group.name} and its ${group.lists.length} ${group.lists.length === 1 ? "list" : "lists"}?`)) act(() => deleteGroup(group.id));
              } }])
            ]);
            const [up, down, rename, remove] = buttons.querySelectorAll("button");
            up.disabled = index === 0;
            down.disabled = index === groups.length - 1;
            up.setAttribute("aria-label", `Move ${group.name} up`);
            down.setAttribute("aria-label", `Move ${group.name} down`);
            up.id = `groupUp-${group.id}`;
            down.id = `groupDown-${group.id}`;
            rename.id = `groupRename-${group.id}`;
            if (remove) remove.id = `groupDelete-${group.id}`;
            row.append(buttons);
            return row;
          });
          Moves.glide(() => box.children, () => box.replaceChildren(...rows), { key: (row) => row.dataset.id, fresh: true });
          keyboardBack();
        };
        draw();
        // (Drawn again after each change while it's open)
        const follow = () => {
          if (!panel.panel.isConnected || panel.panel.classList.contains("isClosing")) return document.removeEventListener("budget:updated", follow);
          draw();
        };
        document.addEventListener("budget:updated", follow);
        form.addEventListener("submit", (event) => event.preventDefault());
        const tools = BudgetUI.buttonRow([
          { label: "New Group", kind: "primary", onClick: (event) => askName(event.currentTarget, { title: "New Group", label: "Its name", save: (name) => addGroup(name) }) },
          { label: "Close", onClick: () => panel.close() }
        ]);
        tools.querySelector("button").id = "newGroupButton";
        form.append(box, tools);
      }
    });
    return panelApi;
  }

  //#endregion

  // =====================================================================
  // #region THE RECURRING PAGE'S CARD
  // =====================================================================

  // Recurring List Items: every item that repeats, in any list, with its list, how often, and its next day; tapping one
  // opens its window
  function renderRecurringCard() {
    const card = document.getElementById("listsRepeatsCard");
    const view = document.getElementById("listsRepeatsView");
    if (!card || !view || typeof kitchenData === "undefined" || !kitchenData) return;
    card.hidden = false;
    const rows = [];
    for (const group of data().groups) {
      for (const list of group.lists) {
        for (const item of list.items) if (item.repeat && item.day) rows.push({ group, list, item });
      }
    }
    if (rows.length === 0) {
      view.replaceChildren(el("p", "panelHint", "No list items repeat yet. Give one a Day and Repeat on the Lists page."));
      return;
    }
    rows.sort((a, b) => a.item.day.localeCompare(b.item.day) || a.item.title.localeCompare(b.item.title));
    const table = el("table", "dataTable repeatsTable");
    const head = el("thead");
    const headRow = el("tr");
    for (const name of ["Title", "List", "Frequency", "Next Day"]) headRow.append(el("th", "", name));
    head.append(headRow);
    const body = el("tbody");
    for (const { group, list, item } of rows) {
      const tr = el("tr", "clickable");
      tr.tabIndex = 0;
      const every = `Every ${item.repeat.count > 1 ? `${item.repeat.count} ` : ""}${item.repeat.count > 1 ? item.repeat.unit : item.repeat.unit.slice(0, -1)}`;
      tr.append(BudgetUI.noTranslate(el("td", "titleCell", item.title)), BudgetUI.noTranslate(el("td", "", `${group.name}: ${list.name}`)), el("td", "frequencyCell", every.replace(/\b\w/g, (letter) => letter.toUpperCase())), el("td", "dateCell", showDate(createSafeMidnight(item.day, true))));
      const open = () => openItem(tr, { group: group.id, list: list.id, item });
      tr.addEventListener("click", open);
      tr.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        open();
      });
      body.append(tr);
    }
    table.append(head, body);
    const scroll = el("div", "dataScroll");
    scroll.append(table);
    view.replaceChildren(scroll);
  }

  // Quick Lists: an icon for the phone's home screen that opens these lists with no login. First how it looks (Quick
  // Icon.js's window for its picture, a list to start, so Next keeps it as it is), then what the icon can do, and Set It Up
  // makes its key with that look (the API's lists.js) and opens its page, showing how to add it to the home screen.
  function openQuickListsSetup(origin) {
    QuickIcon.openEditor({
      origin,
      kind: "lists",
      title: "Quick Lists Icon",
      saveLabel: "Next",
      intro: "First, how the icon looks on your home screen. Tap Next to keep this one, or pick its picture and colors. A phone keeps the picture an icon is added with, so for another one later, make a new icon.",
      onSave: (look) => {
        showQuickListsSetup(origin, look);
        return { ok: true, keepOpen: true }; // (The next window takes this one's place)
      }
    });
  }

  // Its second window: what the icon does and who can use it, then Set It Up makes its key
  function showQuickListsSetup(origin, look) {
    BudgetUI.openPanel({
      origin,
      size: "large",
      title: "Quick Lists Icon",
      build(form, panel) {
        const text = (line) => el("p", "panelText", line);
        // (An account with more than one budget hears whose lists the icon opens)
        const named = budgetInfo && (budgetInfo.shared || !budgetInfo.owned || !budgetInfo.first) ? ` They're this budget's, ${budgetInfo.name}.` : "";
        form.append(
          text(`Put an icon on your phone's home screen that opens your lists, with no login needed.${named}`),
          text("The icon shows every group and list, and changes them like this page: it adds, checks off, changes, and removes items, and adds, renames, moves, and deletes lists and groups. It has no Undo, and it never sees your budget's money, calendar, or Kitchen. If your password changes, you turn icons off in Settings, or this budget is deleted or stops being shared with you, it stops working."),
          text("Anyone holding the phone can open it, so only make one on a phone you keep locked."),
          BudgetUI.buttonRow([
            { label: "Set It Up", kind: "primary", type: "submit" },
            { label: "Cancel", onClick: () => panel.close() }
          ])
        );
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          panel.setError("");
          panel.setBusy(true);
          const result = await budgetApi("/api/lists/key", { look });
          if (!result.ok || !result.data || !result.data.key) {
            panel.setBusy(false);
            panel.setError(result.status === 0 ? "Couldn't reach the server. Please try again." : result.data && result.data.viewOnly ? VIEW_ONLY_WORDS : "Couldn't set it up. Please try again.");
            return;
          }
          Limits.nearNext("listIcons", result.data.icons);
          const url = `/quicklists.html?key=${encodeURIComponent(result.data.key)}&setup=1`;
          if (typeof window.transitionTo === "function") window.transitionTo(url);
          else window.location.href = url;
        });
      }
    });
  }

  //#endregion

  // The Lists page draws itself once the budget is in, and again after each change (or a change to the kitchen
  // settings); the Recurring page draws its card the same way
  if (window.PAGE === "lists" || window.PAGE === "recurring") {
    const draw = () => (window.PAGE === "lists" ? render() : renderRecurringCard());
    if (window.PAGE === "lists") {
      document.getElementById("newItemButton")?.addEventListener("click", (event) => openItem(event.currentTarget, { group: shownGroup().id }));
      document.getElementById("quickListsButton")?.addEventListener("click", (event) => openQuickListsSetup(event.currentTarget));
    }
    window.workspaceReady.then((loaded) => {
      // (The Recurring page says so itself: Budget Pages.js)
      const status = window.PAGE === "lists" ? document.getElementById("dataStatus") : null;
      if (!loaded) {
        if (status) status.textContent = "Couldn't load your budget data. Please refresh to try again.";
        return;
      }
      if (status) status.hidden = true;
      const quick = document.getElementById("quickListsButton");
      if (quick && window.PAGE === "lists") quick.hidden = budgetViewOnly();
      // (An address naming a list, #list-<id>, like a list item's reminder's, shows that list's group)
      const named = window.PAGE === "lists" ? /^#list-([a-z0-9]+)$/.exec(location.hash) : null;
      const withList = named ? data().groups.find(group => group.lists.some(list => list.id === named[1])) : null;
      if (withList) {
        try { sessionStorage.setItem(GROUP_KEY, withList.id); } catch (e) {}
      }
      draw();
      document.addEventListener("budget:updated", draw);
      document.addEventListener("kitchen:settings", draw);
    });
  }

  return { useStore, render, shownGroup, renderRecurringCard, openItem, openGroups, addItem, saveItem, setChecked, removeChecked, deleteItem, addList, renameList, deleteList, moveList, addGroup, renameGroup, deleteGroup, moveGroup, fromKitchen, nextDay };
})();
