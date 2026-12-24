// Frame: what the buttons around every signed-in page do. In Modern's bar and dock (Dock.js): + (New Entry, or a new item
// on Lists), Search, and the round counter, whose window has Undo, Redo, this visit's changes, and the changes other
// devices made. In Classic, New Entry and the count of other devices' changes on Home, and Undo and Redo on Home, Kitchen,
// and Lists. What's in Home's bar besides (the month, In Bank, Lowest, and View) is Calendar Page.js's. A page loads only
// the scripts it needs, so the ones New Entry, Search, and Undo need are brought in the first time one of them is tapped
// where they aren't.

window.Frame = (() => {
  "use strict";

  const { element } = BudgetUI;
  const byId = (id) => document.getElementById(id);

  // ---------- Scripts brought in when they're needed ----------

  // The calendar and the kitchen's windows (New Entry's calendar entries and meals, and undoing them), in order
  const ENTRY_SCRIPTS = [
    [() => typeof Calendars !== "undefined", "/testing/Javascript/Calendars.js"],
    [() => window.Holidays, "/testing/Javascript/Holidays.js"],
    [() => window.Fractals, "/testing/Javascript/Fractals.js"],
    [() => window.KitchenUI, "/testing/Javascript/Kitchen UI.js"]
  ];

  const loading = new Map(); // A script's address -> the promise it's in
  function bring(path) {
    if (!loading.has(path)) {
      loading.set(path, new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = window.assetUrl(path);
        script.addEventListener("load", resolve);
        script.addEventListener("error", () => { loading.delete(path); script.remove(); reject(new Error(path)); });
        document.body.append(script);
      }));
    }
    return loading.get(path);
  }

  // The calendar's entries, ready to add to or change on any page (false when they couldn't be loaded: a budget entry
  // still can be)
  async function entryScripts() {
    try {
      for (const [has, path] of ENTRY_SCRIPTS) if (!has()) await bring(path);
      return !!(await window.Fractals.load());
    } catch (error) {
      console.warn("Couldn't load the calendar's scripts:", error);
      return false;
    }
  }

  // Runs something a button does, with the button held while what it needs comes in
  async function busy(button, run) {
    if (button.getAttribute("aria-busy") === "true") return;
    button.setAttribute("aria-busy", "true");
    try {
      if (await window.workspaceReady) await run();
      else BudgetUI.showToast("Your budget hasn't loaded. Refresh to try again.", true);
    } finally {
      button.removeAttribute("aria-busy");
    }
  }

  // ---------- New Entry ----------

  // On Lists it's a new item, in the group showing. In the Kitchen it starts as a meal, and everywhere else as a budget
  // entry (its long buttons switch it).
  function wireNewEntry() {
    const button = byId("addEntryButton");
    if (!button) return;
    if (window.PAGE === "lists") {
      button.setAttribute("aria-label", "New Item");
      button.title = "New Item";
    }
    button.addEventListener("click", () => busy(button, async () => {
      if (window.PAGE === "lists") return window.Lists.openItem(button, { group: window.Lists.shownGroup().id });
      await entryScripts();
      if (window.PAGE === "recipes" && window.Fractals?.data()) return window.KitchenUI.openNewMeal(button, { date: today });
      BudgetUI.openNewEntry(button, { kind: "budget" });
    }));
  }

  // ---------- Search ----------

  // Home has it already (Budget Search.js). Elsewhere the first tap brings it in, and opens it.
  function wireSearchButton() {
    const button = byId("searchButton");
    if (!button || byId("searchBox")) return;
    const first = () => busy(button, async () => {
      await entryScripts();
      try {
        await bring("/testing/Javascript/Budget Search.js");
      } catch (error) {
        return BudgetUI.showToast("Couldn't open Search. Please try again.", true);
      }
      button.removeEventListener("click", first);
      button.click();
    });
    button.addEventListener("click", first);
  }

  // ---------- The counter, and its window ----------

  let box = null; // The window: Undo, Redo, and the changes

  function makeBox() {
    box = element("section", "budgetCard helpView toolBox changesBox");
    box.id = "changesBox";
    box.hidden = true;
    box.setAttribute("aria-labelledby", "changesTitle");
    const title = element("h3", "", "Changes");
    title.id = "changesTitle";
    const steps = element("div", "historyButtons");
    for (const [id, icon, word] of [["undoButton", "undo", "Undo"], ["redoButton", "redo", "Redo"]]) {
      const button = element("button", "budgetButton");
      button.type = "button";
      button.id = id;
      button.append(window.Icons.icon(icon, 20), element("span", "", word));
      steps.append(button);
    }
    const mine = element("div");
    mine.id = "myChanges";
    const others = element("a", "otherEdits");
    others.id = "otherEdits";
    others.href = "/testing/menu/logs.html";
    const logs = element("a", "budgetButton", "Open Change Logs");
    logs.href = "/testing/menu/logs.html";
    const links = element("div", "panelButtons");
    links.append(logs);
    box.append(title, steps, element("h4", "", "Here, Since This Tab Opened"), mine, element("h4", "", "On Your Other Devices"), others, links);
  }

  const MOST_SHOWN = 8; // This visit's changes listed at most (the rest are in the Change Logs)

  // The changes Undo can take back, newest first
  function drawMine() {
    const steps = readUndoHistory().undo;
    const list = element("ul", "changesList");
    for (const step of steps.slice(-MOST_SHOWN).reverse()) list.append(element("li", "", capitalize(step.label)));
    const rest = steps.length - MOST_SHOWN;
    byId("myChanges").replaceChildren(...(steps.length === 0
      ? [element("p", "panelHint", "Nothing yet. What you add, change, or delete shows here, and Undo takes it back.")]
      : [list, ...(rest > 0 ? [element("p", "panelHint", `And ${rest} before ${rest === 1 ? "it" : "them"}.`)] : [])]));
  }

  const shown = (count) => (count > 99 ? "99+" : String(count));

  // The counter: this tab's changes, and the ones other devices made since the Change Logs were last looked at in this
  // browser (by another device, or anyone the budget is shared with; the daily update doesn't count). Classic's Home has a
  // count of the other devices' alone, a grey 0 or a red count, which opens the Change Logs (that sets it back to 0). And
  // Undo and Redo, on or off.
  function drawCounter() {
    if (!workspaceLoaded) return;
    const theirs = otherDevicesEdits();
    const button = byId("changesButton");
    if (button) {
      const count = readUndoHistory().undo.length + theirs;
      byId("changesCount").textContent = shown(count);
      button.classList.toggle("some", count > 0);
      button.classList.toggle("hasEdits", theirs > 0);
      // (Its name starts with the number it shows, for voice control)
      button.setAttribute("aria-label", `${shown(count)} ${count === 1 ? "change" : "changes"}: Undo, Redo, and the Change Logs`);
      drawMine();
    }
    const link = byId("otherEdits");
    if (link) {
      const words = `${shown(theirs)} ${theirs === 1 ? "edit" : "edits"} from other devices since you last looked at the Change Logs`;
      link.classList.toggle("hasEdits", theirs > 0);
      link.textContent = button ? words : shown(theirs);
      if (!button) {
        link.title = words;
        link.setAttribute("aria-label", `${words}. Opens the Change Logs.`);
      }
    }
    BudgetUI.renderUndoButtons();
  }

  function wireCounter() {
    const button = byId("changesButton");
    if (button) {
      makeBox();
      ScreenLayer.element.append(box);
      button.addEventListener("click", () => {
        drawCounter();
        window.openMadeHelp(box, button);
      });
    } else if (!byId("undoButton")) return;
    BudgetUI.wireUndoButtons();
    document.addEventListener("budget:updated", drawCounter);
    document.addEventListener("history:changed", drawCounter);
    window.workspaceReady.then(drawCounter);
  }

  // ---------- The Testing side's own button ----------

  // What Testing is, and the way back to the site
  function wireTesting() {
    // (Modern's bar, or Classic's header)
    const tools = document.querySelector(".topTools") || document.querySelector("header .brandText");
    if (!window.TESTING_SIDE || !tools) return;
    const button = element("button", "testingTag", "Testing");
    button.type = "button";
    button.setAttribute("aria-haspopup", "dialog");
    const about = element("section", "budgetCard helpView toolBox");
    about.id = "testingBox";
    about.hidden = true;
    about.setAttribute("aria-labelledby", "testingTitle");
    const title = element("h3", "", "You're In Testing");
    title.id = "testingTitle";
    const back = element("a", "budgetButton primary", "Back To The Site");
    back.href = "/";
    const links = element("div", "panelButtons");
    links.append(back);
    about.append(title,
      element("p", "", "This is the site's new look, working (Style And Theme, in Settings, switches this device between it and the look the site has now). It has a budget and settings of its own, picked the first time it opened, so what you change here stays here."),
      element("p", "", "If you picked one of the site's own budgets instead (its name is at the top), changes to it are real ones, on both sides."),
      element("p", "", "Your account, and who you share budgets with, are the same on both sides, and so are the reminders your phone gets: they come from the site's budget."),
      links);
    ScreenLayer.element.append(about);
    button.addEventListener("click", () => window.openMadeHelp(about, button));
    tools.append(button);
  }

  // The Menu shows nothing of the budget, but the buttons around it need it
  function wireMenuStatus() {
    const status = window.PAGE === "menu" ? byId("dataStatus") : null;
    if (!status) return;
    window.workspaceReady.then((loaded) => {
      if (loaded) return;
      status.textContent = "Couldn't load your budget data. Please refresh to try again.";
      status.hidden = false;
    });
  }

  wireTesting();
  wireMenuStatus();
  wireCounter();
  wireSearchButton();
  wireNewEntry();

  return { entryScripts, drawCounter };
})();
