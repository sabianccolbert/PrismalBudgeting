// Quick Lists: the page a home screen icon opens (/quicklists.html?key=...), with no login. The key in its link (made by
// the Lists page's Quick Lists button, while signed in) reads the lists of the budget it was made in and changes them,
// and nothing else of that budget (the API's lists.js). Lists.js draws them and makes each change as on the Lists page;
// here each change goes to the server with the key (Lists.useStore), and is made again on the newest lists when they
// changed somewhere else first. It has no Undo, and the Shopping list shows only its own items (the Pantry's low foods
// and what the meals need show on the Lists page). An item's reminders join the plan when Prismal Planning next opens.

(() => {
  "use strict";

  const params = new URLSearchParams(location.search);
  const key = params.get("key") || "";
  const KIND = "quicklists"; // (What the page showed last is kept under this: readIconCopy)
  const TRIES = 3; // How many times one change is made again on lists that changed somewhere else first
  const CHECK_MS = 30000; // How often the lists are read again while the page is on the screen
  const COPY_WORDS = "This shows your lists as they were the last time it opened: they can be changed once it's back in touch with Prismal Planning.";
  const VIEW_WORDS = "This icon can only show these lists: changing them needs Can Edit on this budget.";
  const status = document.getElementById("dataStatus");
  const controls = document.getElementById("quickListsControls");
  let answer = null; // The last load's answer as it's kept for next time: { budget, canEdit, lists, revision, look, theme }
  let revision = 0; // The budget's revision the lists were read at (each save sends it: the API's lists.js)

  // Just set up from the Lists page: show how to add it to the home screen, and drop setup=1 from the address (so the
  // icon's link is only the page, its key, and this device's theme: a phone's home screen app can keep its own storage,
  // and starts from this link)
  if (key && params.has("setup")) {
    document.getElementById("setupCard").hidden = RUNNING_AS_APP; // (Opened from the icon, it's on the home screen already)
    const look = window.Themes ? Themes.lookQuery() : "";
    history.replaceState(null, "", `${location.pathname}?key=${encodeURIComponent(key)}${look ? `&${look}` : ""}`);
  }

  // Home goes on when this browser is signed in, and straight to the login page when it isn't, keeping this page's theme
  // (like Quick Calendar's), worked out as it's tapped, since this page can stay open for days
  const homeLink = document.querySelector('.navButtons a[href="/"]');
  const loginLink = () => {
    const look = window.Themes ? Themes.lookQuery() : "";
    return look ? `/login.html?${look}` : "/login.html";
  };
  if (homeLink && !signedInNow()) homeLink.setAttribute("href", loginLink());
  homeLink?.addEventListener("click", () => {
    homeLink.setAttribute("href", signedInNow() ? "/" : loginLink());
  });

  // One request with the key: { ok, status, data }, never throwing (status 0: no answer)
  // (A small save goes on even if the app is closed right then, like the budget's: Process Budget.js budgetApi)
  async function call(route, body = {}) {
    try {
      const sent = JSON.stringify({ key, ...body });
      const response = await fetch(`${window.API_BASE_URL}/api/listskey/${route}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: sent,
        keepalive: route === "save" && new TextEncoder().encode(sent).length < KEEPALIVE_BYTES
      });
      let data = null;
      try { data = await response.json(); } catch (e) {}
      return { ok: response.ok, status: response.status, data };
    } catch (e) {
      return { ok: false, status: 0, data: null };
    }
  }
  const problem = (result, fallback) => (result.status === 0 ? "Couldn't reach the server. Please check your connection and try again." : (result.data && result.data.error) || fallback);
  // (The key stopped working, or its budget was deleted or isn't shared with the account anymore)
  const keyGone = (result) => result.status === 401 || result.status === 410;
  const loaded = (result) => result.ok && result.data && "lists" in result.data && Number.isInteger(result.data.revision);

  // The lists as the server has them (from a load, a save, or a save refused because they changed meanwhile), drawn
  // again when they aren't the ones showing
  function took(lists, at) {
    const fresh = normalizeLists(lists);
    const same = !!kitchenData && JSON.stringify(kitchenData.lists) === JSON.stringify(fresh);
    kitchenData = { ...emptyKitchen(), lists: fresh };
    revision = at;
    if (answer) {
      answer = { ...answer, lists: fresh, revision };
      keepIconCopy(KIND, key, answer); // (What it shows now, for the next time it opens: see WHAT AN ICON'S PAGE SHOWED LAST)
    }
    if (!same) notifyBudgetChanged();
  }

  // A load's answer: the lists, the budget's name, and whether this icon can change them
  function tookLoad(data) {
    answer = { budget: typeof data.budget === "string" ? data.budget : "", canEdit: data.canEdit === true, lists: data.lists, revision: data.revision, look: data.look || null, theme: data.theme ?? null };
    if ("theme" in data) window.Themes?.fromIcon(data.theme, data.look); // (The theme its browser last sent it, or its own: Boot.js)
    took(data.lists, data.revision);
    showCanEdit();
  }

  // The icon's look, for its page's links and its Customize button (Quick Icon.js)
  function wireLook(look) {
    window.QuickIcon?.wirePage({
      kind: "lists",
      look,
      send: (picked) => call("look", { look: picked }),
      kept: (saved) => { answer = { ...answer, look: saved }; keepIconLook(KIND, key, saved); }
    });
  }

  // Whose lists they are, and whether this icon can change them (New Item only when it can)
  function showCanEdit() {
    const note = document.getElementById("quickListsNote");
    note.textContent = answer.budget ? `${answer.budget}'s lists.${answer.canEdit ? "" : ` ${VIEW_WORDS}`}` : answer.canEdit ? "" : VIEW_WORDS;
    note.hidden = !note.textContent;
    document.getElementById("newItemButton").hidden = !answer.canEdit;
  }

  // While the page shows what it had last (the server's answer is on its way, or can't come), nothing on it can be changed,
  // and the Groups card and the lists are greyed like the top card
  let showingCopy = false;
  function showCopy(state) {
    showingCopy = state !== "fresh";
    showIconFreshness(controls, state);
    controls.inert = showingCopy;
    for (const id of ["listsTools", "listsView"]) {
      const part = document.getElementById(id);
      part.inert = showingCopy;
      part.classList.toggle("isStale", showingCopy);
    }
  }

  // The key stopped working: the page says so, as it would have at the start
  function stop(result) {
    answer = null;
    forgetIconCopy(KIND, key);
    controls.hidden = true;
    document.getElementById("listsTools").hidden = true;
    document.getElementById("listsView").replaceChildren();
    status.hidden = false;
    status.textContent = `${problem(result, "This Quick Lists icon doesn't work anymore.")} Sign in, then use the Quick Lists button on the Lists page to make a new icon.`;
  }

  // A change from Lists.js. Those asked for while a save is on its way wait for it, then go together in the next one, in
  // order, so quick taps on a slow connection never fall far behind. change() makes one on the lists here, and the page
  // shows it at once (a window that asked for it closes then, as on the Lists page: BudgetUI.changeMade). Then the lists
  // go to the server with the revision they were read at. Refused because they changed somewhere else meanwhile, the
  // answer has them as they are now, and the changes are made again on those (up to TRIES times; refused once more, the
  // page shows them as they are now). Anything else puts the lists back as they were. Either way it says why. Resolves
  // like runBudgetAction: { ok, ...what the change returned } or { ok: false, message }.
  const BROKE = "Something went wrong. Please try again.";
  let waiting = []; // The changes not started yet: { change, asker (the window that asked), done (its answer, given) }
  let saving = false; // (Changes are waiting or being sent: the lists aren't read again meanwhile)
  let started = 0; // (Changes started since the page opened: a read that one began during is older than its save)
  function run(change) {
    const asker = BudgetUI.windowAsking ? BudgetUI.windowAsking() : null;
    started++;
    return new Promise((done) => {
      waiting.push({ change, asker, done });
      if (!saving) saveWaiting();
    });
  }
  async function saveWaiting() {
    const allSaved = changeWaits(); // (The page isn't left before then without asking: Process Budget.js)
    saving = true;
    await null; // (What the same tap asks for goes together)
    while (waiting.length > 0) {
      const changes = waiting;
      waiting = [];
      try {
        await attempt(changes);
      } catch (error) {
        console.error("A change to the lists didn't finish:", error);
        refuse(changes, BROKE);
      }
    }
    saving = false;
    allSaved();
  }
  const refuse = (changes, message) => changes.forEach(({ done }) => done({ ok: false, message }));

  // Changes made together, and saved
  async function attempt(changes) {
    if (showingCopy) return refuse(changes, COPY_WORDS);
    if (!answer || !answer.canEdit) return refuse(changes, VIEW_WORDS);
    for (let tries = 0; ; tries++) {
      const before = JSON.stringify(kitchenData.lists);
      const made = new Map(); // (Each one's own answer. One that can't be made leaves the others as they are)
      for (const one of changes) {
        const soFar = JSON.stringify(kitchenData.lists);
        try {
          made.set(one, one.change());
        } catch (error) {
          kitchenData.lists = JSON.parse(soFar);
          refuse([one], error instanceof BudgetInputError ? error.message : BROKE);
        }
      }
      changes = [...made.keys()];
      notifyBudgetChanged();
      if (changes.length === 0) return;
      for (const { asker } of changes) BudgetUI.changeMade(asker);
      const result = await call("save", { lists: kitchenData.lists, revision });
      if (loaded(result)) {
        took(result.data.lists, result.data.revision);
        for (const one of changes) one.done({ ok: true, ...made.get(one) });
        return;
      }
      const conflict = result.status === 409 && result.data && result.data.conflict && "lists" in result.data;
      if (conflict && tries < TRIES) {
        took(result.data.lists, result.data.revision);
        continue;
      }
      // (Put back as it was; after the last try's conflict, the lists as they are now, which its answer has)
      if (conflict) took(result.data.lists, result.data.revision);
      else {
        kitchenData.lists = JSON.parse(before);
        notifyBudgetChanged();
      }
      if (keyGone(result)) stop(result);
      // (Can Edit was taken back since the lists were read: from now on the page only shows them, as its next read would)
      else if (result.status === 403 && result.data && result.data.viewOnly && answer) {
        answer = { ...answer, canEdit: false };
        keepIconCopy(KIND, key, answer);
        showCanEdit();
      }
      return refuse(changes, problem(result, "Couldn't save that change. Please try again."));
    }
  }
  Lists.useStore({ run });

  // Read the lists again: on a timer while the page is on the screen, and when it's looked at again (a home screen app
  // back from the background). Its top card says "Loading..." only when the answer takes longer than ICON_COPY_WAIT_MS,
  // and "Viewing offline, may be out of date" when none comes (followAnswer then asks again).
  let rechecking = false;
  async function recheck() {
    if (document.visibilityState !== "visible" || !answer || showingCopy || rechecking || saving) return;
    rechecking = true;
    const startedBefore = started;
    const slow = setTimeout(() => showCopy("loading"), ICON_COPY_WAIT_MS);
    const result = await call("load");
    clearTimeout(slow);
    rechecking = false;
    // (A change made while it was on its way, even one saved already, waits for the next one)
    if (started !== startedBefore && loaded(result)) return showCopy("fresh");
    followAnswer(Promise.resolve(result));
  }
  document.addEventListener("visibilitychange", recheck);
  setInterval(recheck, CHECK_MS);

  // Start: the key checks out (its lists show), or the page says why not
  (async () => {
    if (!/^[A-Za-z0-9_-]{43}$/.test(key)) {
      status.textContent = "This page opens from a Quick Lists icon. Sign in, then use the Quick Lists button on the Lists page to make one.";
      return;
    }
    // (What it showed last, while a slow answer is on its way or none can come: see WHAT AN ICON'S PAGE SHOWED LAST in
    // Process Budget.js)
    const copy = readIconCopy(KIND, key);
    const asked = call("load");
    const result = copy ? await Promise.race([asked, new Promise(done => setTimeout(() => done(null), ICON_COPY_WAIT_MS))]) : await asked;
    if (copy && (!result || result.status === 0)) {
      startShowing(copy);
      showCopy(result ? "offline" : "loading");
      followAnswer(result ? null : asked);
      return;
    }
    if (!loaded(result)) {
      if (keyGone(result)) forgetIconCopy(KIND, key);
      // (Held back by the API's caps against bot accounts, its words say why and when to try again: the icon still works)
      status.textContent = result.data && result.data.capped ? result.data.error : keyGone(result) || result.status === 429
        ? `${problem(result, "This Quick Lists icon doesn't work anymore.")} Sign in, then use the Quick Lists button on the Lists page to make a new icon.`
        : "Couldn't reach the server. Check your connection, then open this page again.";
      return;
    }
    startShowing(result.data);
  })();

  // The server's answer after the page showed what it had last (asked: on its way, or null to ask again): the lists as
  // they are now, or "Viewing offline, may be out of date" until the device is back online, the page is looked at again,
  // or ICON_COPY_RETRY_MS has passed. A key that stopped working says so.
  function followAnswer(asked) {
    const again = () => {
      window.removeEventListener("online", again);
      document.removeEventListener("visibilitychange", onVisible);
      clearTimeout(timer);
      showCopy("loading");
      followAnswer(call("load"));
    };
    const onVisible = () => { if (document.visibilityState === "visible") again(); };
    let timer = 0;
    const wait = () => {
      showCopy("offline");
      window.addEventListener("online", again);
      document.addEventListener("visibilitychange", onVisible);
      timer = setTimeout(again, ICON_COPY_RETRY_MS);
    };
    if (!asked) return wait();
    asked.then((result) => {
      if (loaded(result)) {
        tookLoad(result.data);
        wireLook(result.data.look);
        showCopy("fresh");
        return;
      }
      if (keyGone(result)) return stop(result);
      wait();
    });
  }

  // The lists show (data: a load's answer, or what the page kept of one)
  function startShowing(data) {
    tookLoad(data);
    status.hidden = true;
    controls.hidden = false;
    // This icon's own look (a list until another is picked), in the links a phone reads when the page is added to its
    // home screen, and its Customize button
    wireLook(data.look);
    // (This device's own: Settings sends it this browser's theme)
    rememberListsIcon(key);
    document.getElementById("newItemButton").addEventListener("click", (event) => Lists.openItem(event.currentTarget, { group: Lists.shownGroup().id }));
    document.addEventListener("budget:updated", Lists.render);
    Lists.render();
  }
})();
