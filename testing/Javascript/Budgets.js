// Budgets: which budget a page opens, and the budget picker above the header's buttons on every signed-in page. The
// picker shows the budget that's open; tapping it drops down the account's budgets and the ones shared with it (each opens
// with a tap), its invitations (Join or Decline), and New Budget. Each budget the account owns has a small Share beside
// it; one shared with the account doesn't (only its owner can share it, and the API refuses anyone else too). The
// Budgets card on the Budgets, Calendars & Spreadsheets page does the rest: rename, delete, and leave (renderManager).
//   - A tab keeps the budget it has open (sessionStorage, for the account signed in), so two tabs can each have their own.
//     A new tab opens the one the account opened last (the API's ?budget=last), and a reminder's notification can name
//     one (?budget=<id> in its link).
//   - Every request about the budget says which one (query(): Process Budget.js adds it to the address). Once the page has
//     loaded its budget, that's the one it saves to until it's opened again, whatever another tab picks.
//   - Picking another budget makes it the one the account opened last (POST /api/budgets/open), then opens this page again
//     with it.
//   - On the Testing side (Boot.js TESTING_SIDE) the budget it has open is its own, kept for this browser (OWN_KEY), and the
//     one the site opens never changes. The first visit asks for one: a new budget called Testing (a copy of the one open,
//     or empty), or one of the account's as it is (THE TESTING SIDE'S OWN BUDGET, below).

window.Budgets = (() => {
  "use strict";

  const TAB_KEY = "prismal_testing_budget"; // This tab's budget: { user, id, name }
  const OWN_KEY = "prismal_testing_open_budget"; // The Testing side's budget in this browser, like the tab's
  const COPY_KEY = "prismal_testing_copy_from"; // The budget a new one is waiting to be filled from (its id), for this tab
  const OWN_NAME = "Testing"; // What the Testing side's own budget is called
  const BUSINESS_SAVE_WAIT_MS = 8000; // Business Mode's reopening waits for a change still saving, this long at the most

  // The account signed in here (a tab's budget is only for the account it was opened by)
  function username() {
    try { return localStorage.getItem("prismal_username") || ""; } catch { return ""; }
  }

  // The budget this tab has open (for the account signed in now), or null
  function readTab() {
    const from = (storage, key) => {
      try {
        const stored = JSON.parse(storage.getItem(key) || "null");
        return stored && stored.user === username() && Number.isSafeInteger(stored.id) && stored.id > 0 ? stored : null;
      } catch {
        return null;
      }
    };
    try {
      return from(sessionStorage, TAB_KEY) || (window.TESTING_SIDE ? from(localStorage, OWN_KEY) : null);
    } catch {
      return null;
    }
  }

  // Keep the budget this tab has open (id null: none, so the tab opens the account's last one next). Nothing is kept while
  // the Testing side still has no budget picked.
  function writeTab(id, name) {
    if (picking && id) return;
    try {
      const kept = JSON.stringify({ user: username(), id, name: String(name || "") });
      if (id) sessionStorage.setItem(TAB_KEY, kept);
      else sessionStorage.removeItem(TAB_KEY);
      if (!window.TESTING_SIDE) return;
      if (id) localStorage.setItem(OWN_KEY, kept);
      else localStorage.removeItem(OWN_KEY);
    } catch {}
  }

  let picking = false; // The Testing side hasn't picked its budget yet

  // A link that names a budget (a reminder's notification) opens it in this tab, and the address loses it
  (function budgetFromLink() {
    const params = new URLSearchParams(location.search);
    const named = params.get("budget");
    if (named === null) return;
    if (/^\d{1,15}$/.test(named) && Number(named) > 0) writeTab(Number(named), "");
    params.delete("budget");
    const rest = params.toString();
    try { history.replaceState(history.state, "", `${location.pathname}${rest ? `?${rest}` : ""}${location.hash}`); } catch {}
  })();

  const tabBudget = readTab(); // As this page opened
  let opened = null;           // The budget this page loaded ({ id, name, first, owned, owner, shared }), once it has
  let listed = null;           // GET /api/budgets ({ current, budgets, invitations }), once it's in
  let listing = null;          // That request, while it's on its way
  picking = !!window.TESTING_SIDE && !tabBudget && !!username();
  // (It's picked on Home, where every page's first visit goes)
  if (picking && window.PAGE && window.PAGE !== "home" && pickerPlace()) window.location.replace("/testing/");

  // ---------- Which budget ----------

  // What a request about the budget says: ?budget= the one this page loaded, or before it has, the one this tab has open,
  // or the one the account opened last
  function query() {
    return `budget=${opened ? opened.id : tabBudget ? tabBudget.id : "last"}`;
  }

  // The budget's number this page is on (null before it's known)
  function id() {
    return opened ? opened.id : tabBudget ? tabBudget.id : listed ? listed.current : null;
  }

  // Process Budget.js loaded the budget: it's this tab's from now on
  function loaded(budget) {
    if (!budget || !Number.isSafeInteger(budget.id)) return;
    if (!opened) opened = { ...budget };
    else Object.assign(opened, { name: budget.name, shared: budget.shared });
    writeTab(opened.id, opened.name);
    showPicker();
    if (picking) pickOwn();
    else if (window.TESTING_SIDE) fillOwn();
  }

  // Whether anyone has joined the open budget, as the page's last check saw it (see LIVE UPDATES in Process Budget.js)
  function sharedNow(shared) {
    if (opened && typeof shared === "boolean") opened.shared = shared;
  }

  let leaving = false; // The page is opening another budget (see gone)

  // This page opens again, with the budget this tab has now (writeTab): fresh from its top, sliding down into view, like
  // a page opened from the header. (A reload puts the page back where it was scrolled to while the new budget draws,
  // which jumps around until it settles; and with a #spot in its address, the same address only scrolls to it.) Nothing
  // more saves to the budget that was open.
  function reopenPage() {
    if (typeof workspaceLoaded !== "undefined") workspaceLoaded = false;
    if (typeof leaveNote === "function") leaveNote(window.PAGE, "down");
    window.location.replace(window.location.pathname + window.location.search);
  }

  // Back (or Forward) can show a page just as it was left, on the budget this tab had then: it opens again with the one the
  // tab has now (a page still holding changes that weren't saved stays as it is)
  window.addEventListener("pageshow", (event) => {
    const now = event.persisted && opened ? readTab() : null;
    if (now && now.id !== opened.id && !(typeof hasChangesToSave === "function" && hasChangesToSave())) reopenPage();
  });

  // The budget this page asked for isn't the account's to open anymore (it was deleted, or isn't shared with it): the page
  // opens the account's last (or first) budget instead, and says why
  function gone() {
    if (leaving) return;
    leaving = true;
    writeTab(null);
    try { sessionStorage.setItem("prismal_testing_budget_notice", "gone"); } catch {}
    reopenPage();
  }

  // ---------- The API ----------

  // One request (a POST of JSON with a body, a GET without): { ok, status, data }, never throwing (status 0: no answer)
  async function call(path, body) {
    let token = null;
    try { token = localStorage.getItem("prismal_jwt"); } catch {}
    if (!token) return { ok: false, status: 401, data: null };
    try {
      const response = await fetch(`${window.API_BASE_URL}${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      let data = null;
      try { data = await response.json(); } catch {}
      if (response.status === 401 && typeof signedOutElsewhere === "function") signedOutElsewhere(token);
      return { ok: response.ok, status: response.status, data };
    } catch {
      return { ok: false, status: 0, data: null };
    }
  }

  // The list, from the API (again, when fresh); resolves to it, or null when it couldn't load
  function list(fresh = false) {
    if (listed && !fresh) return Promise.resolve(listed);
    if (listing) return listing;
    listing = call("/api/budgets").then((result) => {
      if (result.ok && result.data && Array.isArray(result.data.budgets)) took(result.data);
      return listed;
    }).finally(() => { listing = null; });
    return listing;
  }

  // A new list from the API (any route under /api/budgets answers with one)
  function took(data) {
    listed = { current: data.current, budgets: data.budgets, invitations: Array.isArray(data.invitations) ? data.invitations : [] };
    const shown = listed.budgets.find(budget => budget.id === id());
    if (shown && opened && shown.id === opened.id) opened.name = shown.name;
    if (shown && (opened || tabBudget)) writeTab(shown.id, shown.name);
    showPicker();
    showBusinessLink();
    document.dispatchEvent(new CustomEvent("budgets:changed"));
  }

  // The Menu's Business link, and Home's Help With Business Entries, show for a budget with Business Mode on (the one
  // this tab has open)
  function showBusinessLink() {
    if (!listed) return;
    const on = !!listed.budgets.find(budget => budget.id === id())?.business;
    for (const shown of [document.getElementById("businessLink"), document.getElementById("businessHelpButton")]) {
      if (shown) shown.hidden = !on;
    }
  }

  // Business Mode on or off for one of the account's own budgets. A page with it open loads again, so its Business page
  // and Bob's card follow.
  async function turnBusiness(budget, on, target) {
    target.disabled = true;
    const result = await call("/api/budgets/business", { budget: budget.id, on });
    if (target.isConnected) target.disabled = false;
    if (!result.ok || !result.data) return toast(problem(result, "That didn't work. Please try again."), true);
    took(result.data);
    if (budget.id !== id() || typeof rememberBudgetNotice !== "function") {
      return toast(on ? `Business Mode is on for ${budget.name}: its Business page is in the Menu, and Bob has a Business card.` : `Business Mode is off for ${budget.name}.`);
    }
    // (The open budget: the page opens again once any change still saving has said it's done, and says so there)
    rememberBudgetNotice(on ? "businessOn" : "businessOff");
    if (typeof whenChangesSaved === "function") await whenChangesSaved(BUSINESS_SAVE_WAIT_MS);
    reopenPage();
  }

  // What went wrong with a request, in words
  function problem(result, fallback) {
    if (result.status === 0) return "Couldn't reach the server. Please check your connection and try again.";
    return (result.data && result.data.error) || fallback;
  }

  const toast = (message, warning = false) => {
    if (typeof BudgetUI !== "undefined") BudgetUI.showToast(message, warning);
    else window.alert(message);
  };

  // ---------- Opening one ----------

  // Open another budget: it's the account's last one from now on, and this page opens again with it
  async function switchTo(budget) {
    if (!budget) return;
    if (opened && budget.id === opened.id) {
      if (typeof BudgetUI !== "undefined") BudgetUI.closeAllPanels();
      return;
    }
    if (typeof hasChangesToSave === "function" && hasChangesToSave() && !window.confirm("Some of your changes haven't been saved yet (they'll save once you're back online). Open the other budget anyway and lose them?")) return;
    // (The Testing side's is its own: the site keeps opening the one it had)
    const result = window.TESTING_SIDE ? { ok: true } : await call("/api/budgets/open", { budget: budget.id });
    if (!result.ok) {
      toast(problem(result, "Couldn't open that budget. Please try again."), true);
      list(true);
      return;
    }
    writeTab(budget.id, budget.name);
    reopenPage();
  }

  // ---------- The picker ----------

  let picker = null;

  // Where it goes on a signed-in page: first in Modern's bar, or above Classic's header buttons
  function pickerPlace() {
    return document.querySelector(".topBar .topLeft") || document.querySelector("#transitionContainer > header .navButtons");
  }

  function placePicker() {
    const place = pickerPlace();
    if (!place || picker) return;
    picker = document.createElement("button");
    picker.type = "button";
    picker.id = "budgetPicker";
    picker.className = "budgetPicker";
    picker.setAttribute("aria-haspopup", "dialog");
    picker.setAttribute("aria-expanded", "false");
    picker.innerHTML = '<span class="budgetPickerName" translate="no"></span><span class="budgetPickerDot" hidden></span>';
    if (window.STYLE === "classic") picker.append(Object.assign(el("span", "budgetPickerArrow", "▾"), { ariaHidden: "true" }));
    else picker.append(window.Icons.icon("down", 14));
    picker.addEventListener("click", openList);
    if (window.STYLE === "classic") {
      const side = el("div", "headerSide");
      place.replaceWith(side);
      side.append(picker, place);
    } else place.prepend(picker);
    showPicker();
  }

  // The open budget's name (or, before it's known, "Budgets"), and a dot while invitations wait
  function showPicker() {
    if (!picker) return;
    const shownId = id();
    const known = listed && listed.budgets.find(budget => budget.id === shownId);
    const name = (known && known.name) || (opened && opened.name) || (tabBudget && tabBudget.name) || "";
    const invitations = listed ? listed.invitations.length : 0;
    picker.querySelector(".budgetPickerDot").hidden = invitations === 0;
    // (One shared with the account that it can only look at says so, beside its name)
    const viewOnly = (known && known.canEdit === false) || (opened && opened.id === shownId && opened.canEdit === false);
    picker.querySelector(".budgetPickerName").textContent = name ? `${name}${viewOnly ? " (view only)" : ""}` : "Budgets";
    picker.setAttribute("aria-label", `${name ? `Budget: ${name}${viewOnly ? ", view only" : ""}.` : "Budgets."}${invitations > 0 ? ` ${invitations} invitation${invitations === 1 ? "" : "s"}.` : ""} Switch budgets`);
  }

  // ---------- The list that drops down ----------

  const el = (tag, className = "", text = "") => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };

  // A small button
  function button(label, kind, onClick, ariaLabel = "") {
    const node = el("button", `budgetButton ${kind}`.trim(), label);
    node.type = "button";
    if (ariaLabel) node.setAttribute("aria-label", ariaLabel);
    node.addEventListener("click", onClick);
    return node;
  }

  // Who a budget is shared with, in a few words: "Shared with Ben", "Shared with 3 people", "Invited: ben@example.com",
  // "From Ana" (one shared with the account), or "" (just the account's)
  function sharedWords(budget) {
    if (!budget.owned) return `From ${budget.owner}${budget.canEdit === false ? ", to look at" : ""}`;
    const joined = budget.people.filter(person => person.joined);
    const invited = budget.people.filter(person => !person.joined);
    if (joined.length === 1) return `Shared with ${joined[0].name}${invited.length > 0 ? `, ${invited.length} invited` : ""}`;
    if (joined.length > 1) return `Shared with ${joined.length} people${invited.length > 0 ? `, ${invited.length} invited` : ""}`;
    if (invited.length === 1) return `Invited: ${invited[0].name}`;
    if (invited.length > 1) return `${invited.length} invited`;
    return "";
  }

  // One budget in the list: its name (a tap opens it) and what it's shared as, with Share beside one of the account's own
  function budgetItem(budget) {
    const item = el("li", "budgetItem");
    const isOpen = budget.id === id();
    if (isOpen) item.classList.add("isOpen");
    const open = el("button", "budgetOpen");
    open.type = "button";
    if (isOpen) open.setAttribute("aria-current", "true");
    const name = el("span", "budgetName", budget.name);
    name.translate = false;
    open.append(name);
    const words = [isOpen ? "Open now" : "", sharedWords(budget)].filter(Boolean).join(" · ");
    if (words) open.append(el("span", "budgetDetail", words));
    open.addEventListener("click", () => switchTo(budget));
    item.append(open);
    if (budget.owned) item.append(button("Share", "budgetShare", (event) => openShare(budget, event.currentTarget), `Share ${budget.name}`));
    return item;
  }

  // An invitation: whose budget, and Join or Decline
  function invitationItem(invitation) {
    const item = el("li", "budgetItem isInvitation");
    const about = el("div", "budgetOpen");
    const name = el("span", "budgetName", invitation.name);
    name.translate = false;
    about.append(name, el("span", "budgetDetail", `From ${invitation.owner}, for you to join`));
    const buttons = el("div", "budgetInvitationButtons");
    buttons.append(
      button("Join", "primary", () => answerInvitation(invitation, "join"), `Join ${invitation.name}`),
      button("Decline", "", () => answerInvitation(invitation, "decline"), `Decline ${invitation.name}`)
    );
    item.append(about, buttons);
    return item;
  }

  // The list's sections (the account's own, the ones shared with it, invitations), into a box
  function fillList(box) {
    box.replaceChildren();
    if (!listed) {
      box.append(el("p", "panelHint", "Loading your budgets..."));
      return;
    }
    const section = (heading, items) => {
      if (items.length === 0) return;
      box.append(el("h4", "budgetListHeading", heading));
      const ul = el("ul", "budgetList");
      ul.append(...items);
      box.append(ul);
    };
    section("Yours", listed.budgets.filter(budget => budget.owned).map(budgetItem));
    section("Shared With You", listed.budgets.filter(budget => !budget.owned).map(budgetItem));
    section("Invitations", listed.invitations.map(invitationItem));
  }

  let listPanel = null;

  // The picker's list: it drops down under the picker (a small panel, Budget UI.js)
  function openList() {
    if (typeof BudgetUI === "undefined") {
      window.location.href = "/testing/menu/spreadsheets.html#budgets";
      return;
    }
    if (listPanel && listPanel.panel.isConnected && !listPanel.panel.classList.contains("isClosing")) {
      BudgetUI.closeAllPanels();
      return;
    }
    let refill = null;
    listPanel = BudgetUI.openPanel({
      origin: picker,
      size: "small",
      title: "Budgets",
      build(form, panel) {
        panel.panel.classList.add("budgetsPanel");
        const box = el("div", "budgetLists");
        fillList(box);
        form.append(box, BudgetUI.buttonRow([
          { label: "New Budget", kind: "primary", onClick: (event) => openNewBudget(event.currentTarget) },
          { label: "Manage", onClick: () => { window.location.href = "/testing/menu/spreadsheets.html#budgets"; } }
        ]));
        refill = () => fillList(box);
        document.addEventListener("budgets:changed", refill);
      }
    });
    picker.setAttribute("aria-expanded", "true");
    watchClosed(listPanel, () => {
      picker.setAttribute("aria-expanded", "false");
      document.removeEventListener("budgets:changed", refill);
    });
    list(true); // (Shown as it was, then as it is now)
  }

  // Run done once the panel has closed (Budget UI.js takes it off the page)
  function watchClosed(panelApi, done) {
    const watcher = new MutationObserver(() => {
      if (panelApi.panel.isConnected && !panelApi.panel.classList.contains("isClosing")) return;
      watcher.disconnect();
      done();
    });
    watcher.observe(panelApi.panel, { attributes: true, attributeFilter: ["class"] });
    if (panelApi.panel.parentNode) watcher.observe(panelApi.panel.parentNode, { childList: true });
  }

  // Join (it's in the list from now on, ready to open) or Decline an invitation
  async function answerInvitation(invitation, answer) {
    const result = await call(`/api/budgets/${answer}`, { budget: invitation.id });
    if (!result.ok || !result.data) return toast(problem(result, "That didn't work. Please try again."), true);
    took(result.data);
    if (result.data.error) return toast(result.data.error, true);
    toast(answer === "join" ? `You joined ${invitation.name}. Tap it in the list to open it.` : `You declined ${invitation.name}.`);
  }

  // ---------- Sharing ----------

  // Share one of the account's budgets: their username or email, and everyone it's shared with (each with Stop Sharing)
  function openShare(budget, origin) {
    if (typeof BudgetUI === "undefined") return;
    let refresh = null;
    const sharePanel = BudgetUI.openPanel({
      origin,
      size: "small",
      stacked: !!origin.closest(".budgetPanel"),
      title: `Share ${budget.name}`,
      build(form, panel) {
        panel.panel.classList.add("budgetsPanel");
        form.append(el("p", "panelText", `Type the username or email of their Prismal Planning account. Once they join, they can open this budget and see anything in it, its connected spreadsheets and calendars too, and with Can Edit on, change anything in it, like you can (off, they only look). Only you can share it, change who can edit it, rename it, or delete it.${budget.first ? "" : " Give It To Them (beside someone who joined) makes them its owner instead, and you stay in it."}`));
        const to = BudgetUI.textField({ label: "Username or email", placeholder: "Their username or email" });
        to.input.maxLength = LIMITS.email;
        to.input.autocomplete = "off";
        to.input.spellcheck = false;
        to.input.setAttribute("autocapitalize", "none");
        const canEdit = BudgetUI.checkboxField({ label: "Can Edit", checked: true });
        BudgetUI.addSwitchHelp(canEdit.el, "What Can Edit does", BudgetUI.helpList([
          ["On: ", "they can change anything in the budget, like you can."],
          ["Off: ", "they can open it and see everything, but nothing they do changes it."],
          ["Later: ", "change it beside their name here, or in Shared Users (on the Budgets, Calendars & Spreadsheets page)."]
        ]));
        const people = el("ul", "budgetList budgetPeople");
        const showPeople = () => {
          const now = listed && listed.budgets.find(item => item.id === budget.id);
          people.replaceChildren(...(now ? now.people : []).map(person => personItem(budget, person, panel)));
          people.hidden = people.childElementCount === 0;
        };
        showPeople();
        form.append(to.el, canEdit.el, BudgetUI.buttonRow([
          { label: "Share", kind: "primary", type: "submit" },
          { label: "Done", onClick: () => panel.close() }
        ]), people);
        refresh = showPeople;
        document.addEventListener("budgets:changed", refresh);
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          panel.setError("");
          const typed = to.value();
          if (!typed) return panel.setError("Type their username or email.");
          panel.setBusy(true);
          const result = await call("/api/budgets/share", { budget: budget.id, to: typed, canEdit: canEdit.input.checked });
          panel.setBusy(false);
          if (!result.ok || !result.data) return panel.setError(problem(result, "Couldn't share it. Please try again."));
          took(result.data);
          const shared = listed && listed.budgets.find(item => item.id === budget.id);
          if (result.data.invited && shared && Array.isArray(shared.people)) Limits.near("budgetPeople", shared.people.length);
          to.input.value = "";
          if (result.data.already === "joined") toast("It's already shared with them.");
          else if (result.data.already === "invited") toast("They're already invited. It's in their budget list for them to join.");
          else toast(`Invited ${result.data.invited}. It shows in their budget list for them to join.`);
        });
      }
    });
    watchClosed(sharePanel, () => document.removeEventListener("budgets:changed", refresh));
  }

  // Someone a budget is shared with (or invited to it), with their Can Edit switch and Stop Sharing (and Give It To Them).
  // panel: the window it's in, which says what went wrong.
  function personItem(budget, person, panel) {
    const item = el("li", "budgetItem");
    const about = el("div", "budgetOpen");
    const name = el("span", "budgetName", person.name);
    name.translate = false;
    about.append(name, el("span", "budgetDetail", `${person.joined ? "Joined" : "Invited, hasn't joined yet"}${person.canEdit === false ? ", can only look" : ""}`));
    item.append(about, canEditSwitch(person, async (on) => {
      const result = await call("/api/budgets/people", { budget: budget.id, person: person.id, canEdit: on });
      if (!result.ok || !result.data || result.data.error) {
        panel.setError(problem(result, result.data?.error || "That didn't work. Please try again."));
        return false;
      }
      took(result.data);
      return true;
    }));
    // Someone who joined can be given the budget (never the account's first, which is always its own)
    if (person.joined && !budget.first) {
      item.append(button("Give It To Them", "budgetShare", async (event) => {
        if (!window.confirm(`Give ${budget.name} to ${person.name}? They'll own it: only they can share it, rename it, or delete it. You stay in it, like anyone it's shared with, and can leave it any time. Only they can give it back.`)) return;
        const target = event.currentTarget;
        target.disabled = true;
        const result = await call("/api/budgets/transfer", { budget: budget.id, person: person.id });
        if (target.isConnected) target.disabled = false;
        if (!result.ok || !result.data || result.data.error) return panel.setError(problem(result, result.data?.error || "That didn't work. Please try again."));
        took(result.data);
        panel.close();
        toast(`${budget.name} is ${person.name}'s now. You're still in it.`);
        // (The page that has it open reloads, so it shows what an owner can't do anymore)
        if (budget.id === id()) reopenPage();
      }, `Give It To Them: ${budget.name}, to ${person.name}`));
    }
    item.append(button(person.joined ? "Stop Sharing" : "Cancel Invite", "danger budgetShare", async (event) => {
      const what = person.joined ? `Stop sharing ${budget.name} with ${person.name}? They won't be able to open it anymore. What they added stays in it.` : `Take back the invitation to ${person.name}?`;
      if (!window.confirm(what)) return;
      const target = event.currentTarget;
      target.disabled = true;
      const result = await call("/api/budgets/unshare", { budget: budget.id, person: person.id });
      if (target.isConnected) target.disabled = false;
      if (!result.ok || !result.data) return panel.setError(problem(result, "That didn't work. Please try again."));
      took(result.data);
    }, `${person.joined ? "Stop Sharing with" : "Cancel Invite for"} ${person.name}`));
    return item;
  }

  // A person's Can Edit, as a small pill switch beside their name: send(on) resolves to whether it was saved (when it
  // wasn't, the switch goes back). Calendar Fractals' people use it too (Fractals.js).
  function canEditSwitch(person, send) {
    const label = el("label", "canEditSwitch");
    const input = el("input", "pillSwitch");
    input.type = "checkbox";
    input.checked = person.canEdit !== false;
    input.setAttribute("aria-label", `${person.name} can edit`);
    input.addEventListener("change", async () => {
      input.disabled = true;
      const saved = await send(input.checked);
      if (input.isConnected) {
        input.disabled = false;
        if (!saved) input.checked = !input.checked;
      }
    });
    label.append(input, el("span", "canEditWords", "Can Edit"));
    return label;
  }

  // ---------- New, rename, delete, leave ----------

  // New Budget: its name, then it opens
  function openNewBudget(origin) {
    if (typeof BudgetUI === "undefined") return;
    BudgetUI.openPanel({
      origin,
      size: "small",
      stacked: !!(listPanel && listPanel.panel.isConnected && !listPanel.panel.classList.contains("isClosing")),
      title: "New Budget",
      build(form, panel) {
        form.append(el("p", "panelText", "It starts empty, with its own calendar, entries, Equity, and Bob. You can share it once it's made."));
        const name = BudgetUI.textField({ label: "Name", placeholder: "Like Household or Vacation" });
        name.input.maxLength = LIMITS.budgetName;
        form.append(name.el, BudgetUI.buttonRow([
          { label: "Make It", kind: "primary", type: "submit" },
          { label: "Cancel", onClick: () => panel.close() }
        ]));
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          panel.setError("");
          if (!name.value()) return panel.setError("Give the budget a name.");
          panel.setBusy(true);
          const result = await call("/api/budgets/new", { name: name.value() });
          if (!result.ok || !result.data) {
            panel.setBusy(false);
            return panel.setError(problem(result, "Couldn't make it. Please try again."));
          }
          took(result.data);
          // (Opening it reloads the page: the next one says so when budgets of its own come near their limit)
          Limits.nearNext("ownBudgets", listed.budgets.filter(item => item.owned).length);
          const made = listed.budgets.find(budget => budget.id === result.data.made);
          if (made) await switchTo(made);
          panel.setBusy(false);
        });
      }
    });
  }

  // Rename one of the account's budgets
  function openRename(budget, origin) {
    BudgetUI.openPanel({
      origin,
      size: "small",
      title: `Rename ${budget.name}`,
      build(form, panel) {
        const name = BudgetUI.textField({ label: "Name", value: budget.name });
        name.input.maxLength = LIMITS.budgetName;
        form.append(name.el, BudgetUI.buttonRow([
          { label: "Rename", kind: "primary", type: "submit" },
          { label: "Cancel", onClick: () => panel.close() }
        ]));
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          panel.setError("");
          if (!name.value()) return panel.setError("Give the budget a name.");
          panel.setBusy(true);
          const result = await call("/api/budgets/rename", { budget: budget.id, name: name.value() });
          panel.setBusy(false);
          if (!result.ok || !result.data) return panel.setError(problem(result, "Couldn't rename it. Please try again."));
          took(result.data);
          panel.close();
          toast(`It's called ${name.value()} now.`);
        });
      }
    });
  }

  // Delete one of the account's budgets (never its first) after asking, or leave one shared with it: either way, a page that
  // has it open opens another
  async function deleteOrLeave(budget, target) {
    const question = budget.owned
      ? `Delete ${budget.name} and everything in it${budget.people.some(person => person.joined) ? ", for you and everyone it's shared with" : ""}? This can't be undone. To keep a copy, use Download My Data first.`
      : `Leave ${budget.name}? You won't be able to open it unless ${budget.owner} shares it with you again. What you added stays in it.`;
    if (!window.confirm(question)) return;
    target.disabled = true;
    const result = await call(budget.owned ? "/api/budgets/delete" : "/api/budgets/leave", { budget: budget.id });
    if (target.isConnected) target.disabled = false;
    if (!result.ok || !result.data) return toast(problem(result, "That didn't work. Please try again."), true);
    took(result.data);
    if (result.data.error) return toast(result.data.error, true);
    if (budget.id === id()) {
      writeTab(null);
      reopenPage();
      return;
    }
    toast(budget.owned ? `${budget.name} was deleted.` : `You left ${budget.name}.`);
  }

  // The Budgets card (on the Budgets, Calendars & Spreadsheets page): every budget with what can be done to it (Open, Share, Rename, Delete, Leave), invitations,
  // and New Budget. container: the card's list; it's drawn again whenever the list changes.
  function renderManager(container) {
    const draw = () => {
      container.replaceChildren();
      if (!listed) {
        container.append(el("p", "panelHint", "Couldn't load your budgets. Please refresh to try again."));
        return;
      }
      const ul = el("ul", "budgetList budgetManager");
      for (const budget of listed.budgets) {
        const item = el("li", "budgetItem");
        const about = el("div", "budgetOpen");
        const name = el("span", "budgetName", budget.name);
        name.translate = false;
        const words = [budget.id === id() ? "Open now" : "", budget.first ? "Your first budget" : "", budget.business ? "Business Mode" : "", sharedWords(budget)].filter(Boolean).join(" · ");
        about.append(name);
        if (words) about.append(el("span", "budgetDetail", words));
        const buttons = el("div", "budgetInvitationButtons");
        if (budget.id !== id()) buttons.append(button("Open", "", () => switchTo(budget), `Open ${budget.name}`));
        if (budget.owned) {
          buttons.append(button("Share", "", (event) => openShare(budget, event.currentTarget), `Share ${budget.name}`));
          buttons.append(button("Rename", "", (event) => openRename(budget, event.currentTarget), `Rename ${budget.name}`));
          const businessWords = budget.business ? "Business Mode: On" : "Business Mode: Off";
          const business = button(businessWords, budget.business ? "primary" : "", (event) => turnBusiness(budget, !budget.business, event.currentTarget), `${businessWords} for ${budget.name}`);
          business.setAttribute("aria-pressed", String(!!budget.business));
          business.title = "Business Mode: a Business page (revenue, expenses, assets, and owners) and a Business card on Bob's page, for this budget alone";
          buttons.append(business);
          if (!budget.first) buttons.append(button("Delete", "danger", (event) => deleteOrLeave(budget, event.currentTarget), `Delete ${budget.name}`));
        } else {
          buttons.append(button("Leave", "danger", (event) => deleteOrLeave(budget, event.currentTarget), `Leave ${budget.name}`));
        }
        item.append(about, buttons);
        ul.append(item);
      }
      for (const invitation of listed.invitations) ul.append(invitationItem(invitation));
      container.append(ul);
    };
    draw();
    document.addEventListener("budgets:changed", draw);
  }

  // ---------- The Testing side's own budget ----------
  // Its entries are its own, so trying things there never changes a real budget: a budget like any other the account makes,
  // in the picker on both sides. Reminders aren't copied, so no phone gets one twice.

  // The first visit: the account's Testing budget when it has one already (from another browser), or the window that asks
  let asked = false;
  async function pickOwn() {
    if (asked) return;
    asked = true;
    await list();
    const own = listed && listed.budgets.find(budget => budget.owned && budget.name === OWN_NAME);
    if (own) {
      picking = false;
      writeTab(own.id, own.name);
      if (own.id !== opened.id) reopenPage();
      return;
    }
    if (typeof BudgetUI === "undefined") return;
    const here = opened;
    const canMake = !listed || listed.budgets.filter(budget => budget.owned).length < LIMITS.ownBudgets;
    BudgetUI.openPanel({
      origin: null,
      size: "small",
      closable: false,
      title: "Welcome to Testing",
      build(form, panel) {
        panel.panel.classList.add("ownBudgetPanel");
        const text = (words) => el("p", "panelText", words);
        const choices = el("div", "ownBudgetChoices");
        const choice = (label, about, kind, onClick) => {
          const node = el("button", `ownBudgetChoice ${kind}`.trim());
          node.type = "button";
          node.append(el("strong", "", label), el("span", "", about));
          node.addEventListener("click", onClick);
          choices.append(node);
        };
        form.append(text("This is the whole site in its new look, and everything in it works. It keeps a budget of its own, so trying things here never changes your real one."));
        if (canMake && here.owned) choice(`Start With a Copy of ${here.name}`, `A new budget called ${OWN_NAME}, with the same entries, Equity, and Bob. Reminders aren't copied.`, "primary", () => make(panel, here.id));
        if (canMake) choice("Start Empty", `A new budget called ${OWN_NAME}, with nothing in it yet.`, here.owned ? "" : "primary", () => make(panel, null));
        if (!canMake) form.append(text("You have as many budgets as an account can, so there's no room for one of Testing's own."));
        choice(`Use ${here.name} Itself`, "No copy: what you change here changes your real budget.", "", () => {
          picking = false;
          writeTab(opened.id, opened.name);
          panel.close();
          toast(`${opened.name} is open. Pick another budget any time from its name at the top.`);
        });
        form.append(choices, BudgetUI.buttonRow([{ label: "Back to the Site", onClick: () => { window.location.href = "/"; } }]));
      }
    });
  }

  // Make it (from: the budget to copy into it, or null for an empty one), and open it
  async function make(panel, from) {
    panel.setError("");
    panel.setBusy(true);
    const result = await call("/api/budgets/new", { name: OWN_NAME });
    if (!result.ok || !result.data || !result.data.made) {
      panel.setBusy(false);
      return panel.setError(problem(result, "Couldn't make it. Please try again."));
    }
    picking = false;
    writeTab(result.data.made, OWN_NAME);
    try {
      if (from) sessionStorage.setItem(COPY_KEY, String(from));
      localStorage.setItem(WELCOME_KEY, "1"); // (Like a new account's: Calendar Page.js showWelcome)
    } catch {}
    reopenPage();
  }

  // The new budget is open and still waiting for its copy: read the other one from Download My Data's file, and put it in
  let filling = false;
  async function fillOwn() {
    let from = 0;
    try { from = Number(sessionStorage.getItem(COPY_KEY)); } catch {}
    if (!from || filling || typeof uploadBackup !== "function" || typeof BudgetUI === "undefined") return;
    filling = true;
    const done = () => { try { sessionStorage.removeItem(COPY_KEY); } catch {} };
    BudgetUI.openPanel({
      origin: null,
      size: "small",
      closable: false,
      title: "Copying Your Budget",
      build(form, panel) {
        const status = el("p", "panelText", "One moment, while your budget is copied into Testing...");
        status.setAttribute("role", "status");
        const again = BudgetUI.buttonRow([
          { label: "Try Again", kind: "primary", onClick: () => copy() },
          { label: "Start Empty", onClick: () => { done(); panel.close(); if (typeof showWelcome === "function") showWelcome(); } }
        ]);
        form.append(status, again);
        async function copy() {
          again.hidden = true;
          panel.setError("");
          panel.setBusy(true);
          const [account] = await Promise.all([call("/api/account/export"), list(), whenReady()]);
          let problemSaid = account.ok && account.data ? "" : problem(account, "Couldn't read your budget. Please try again.");
          if (!problemSaid) {
            try {
              // (The file has the account's own budgets in the list's order, its first one first)
              const which = (listed ? listed.budgets.filter(budget => budget.owned) : []).findIndex(budget => budget.id === from);
              const backup = readBackup(JSON.stringify(account.data), Math.max(0, which));
              if (backup.notes) Object.assign(backup.notes, { reminders: {}, recurringReminders: {} });
              const choices = Object.fromEntries(backupPlans(backup).map(part => [part.id, "remove"]));
              const result = await uploadBackup(backup, choices);
              if (!result.ok) problemSaid = result.message || "Couldn't copy it. Please try again.";
            } catch (error) {
              problemSaid = "Couldn't copy it. Please try again.";
            }
          }
          panel.setBusy(false);
          if (problemSaid) {
            again.hidden = false;
            return panel.setError(problemSaid);
          }
          done();
          panel.close();
          toast("Your budget is copied. What you change here stays in Testing.");
          if (typeof showWelcome === "function") showWelcome();
        }
        copy();
      }
    });
  }

  // Once the page has drawn its budget (its daily update is done)
  const whenReady = () => new Promise((resolve) => {
    const wait = () => (typeof workspaceLoaded !== "undefined" && workspaceLoaded && typeof isDailyUpdate !== "undefined" && !isDailyUpdate ? resolve() : setTimeout(wait, 100));
    wait();
  });

  // ---------- Start ----------

  placePicker();
  list();

  return {
    TAB_KEY,
    query,
    id,
    info: () => opened,
    // Is one of the Testing side's own windows up (which budget to use, or its copy on the way)?
    busy() {
      let copying = null;
      try { copying = sessionStorage.getItem(COPY_KEY); } catch {}
      return picking || !!copying;
    },
    loaded,
    sharedNow,
    gone,
    list,
    switchTo,
    openNewBudget,
    renderManager,
    sharedWords,
    // (Shared Users, on the Budgets, Calendars & Spreadsheets page: each budget's people, their Can Edit, Stop Sharing, and Share to add someone)
    openShare,
    personItem,
    canEditSwitch,
    listed: () => listed
  };
})();
