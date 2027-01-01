// Boot: the first script on every page (in its <head>). It names the release and the files' fingerprints, works out
// which page this is and whether the browser is signed in (sending it to the login page, or on to Home, when it
// needs to), gives the starfield a head start, and then adds the scripts the page needs, in order.

(function boot(){
  "use strict";

  // JavaScript is on: drop the "turn on JavaScript" fallback first, so redirects below never show it
  document.documentElement.classList.remove("noJs");

  /* ===============================
   * 0) VERSIONS
   * =============================== */
  // The release's name, shown in the corner (and in How It Works). Change it with each release.
  const SITE_VERSION = "12.31.2026.B";
  window.SITE_VERSION = SITE_VERSION;

  // How updates reach browsers without making them download everything again:
  //   - Pages and this file are always checked for a newer copy (Cloudflare sends them with
  //     Cache-Control: no-cache), which costs a quick "nothing changed" answer when there's nothing new.
  //   - Every other file's address carries its fingerprint (?v=, a short hash of its contents), so browsers
  //     keep their saved copy until the file really changes, and the new address gets the new copy right away.
  // The fingerprints are written by `node _tools/stamp.mjs` (pages' and stylesheets' links, and this list of
  // the files loaded from here); the pre-commit hook refuses a commit whose fingerprints are out of date.
  // <stamp:files> (written by _tools/stamp.mjs)
  const FILE_VERSIONS = {
    "/Javascript/Active Starfield.js": "db29eb14cd",
    "/Javascript/Analytics.js": "2e26ee1f3d",
    "/Javascript/Ask Bob.js": "0a16452772",
    "/Javascript/Barcodes.js": "50167a4bb1",
    "/Javascript/Bob Page.js": "b485d6bf18",
    "/Javascript/Bob Tools/About Bob/Crisis.js": "62f8510a2d",
    "/Javascript/Bob Tools/About Bob/Hello and thanks.js": "a2d9e57aa0",
    "/Javascript/Bob Tools/About Bob/Ideas.js": "c75e1945bd",
    "/Javascript/Bob Tools/About Bob/Never mind.js": "4938562d01",
    "/Javascript/Bob Tools/About Bob/That's wrong.js": "fbc2b1078e",
    "/Javascript/Bob Tools/About Bob/What can you do.js": "b260916662",
    "/Javascript/Bob Tools/Accrual Calculator/Gems.js": "a219dd890a",
    "/Javascript/Bob Tools/Bob/Bob's tips.js": "b52de1bf13",
    "/Javascript/Bob Tools/Bob/Goals.js": "020bedef73",
    "/Javascript/Bob Tools/Business/Business.js": "df3cb8639e",
    "/Javascript/Bob Tools/Can't do/Advice.js": "cf176b76ce",
    "/Javascript/Bob Tools/Can't do/Do my taxes.js": "8dd072aa89",
    "/Javascript/Bob Tools/Can't do/Off topic.js": "3f6286fff4",
    "/Javascript/Bob Tools/Can't do/Other languages.js": "f414442a43",
    "/Javascript/Bob Tools/Change Logs/What changed.js": "2d73cda51e",
    "/Javascript/Bob Tools/Equity/Equity.js": "9b130679ec",
    "/Javascript/Bob Tools/Home/Calendar.js": "7a5b2e5b24",
    "/Javascript/Bob Tools/Home/Coming up.js": "e5db5760c6",
    "/Javascript/Bob Tools/Home/In Bank.js": "626112624a",
    "/Javascript/Bob Tools/Home/Money.js": "63e8b3cbe7",
    "/Javascript/Bob Tools/How It Works/How it works.js": "cb973cd0be",
    "/Javascript/Bob Tools/Lists/List items.js": "4b12629b7b",
    "/Javascript/Bob Tools/Money basics/Calculator.js": "61ac0755db",
    "/Javascript/Bob Tools/Money basics/Date math.js": "7d2ccf4b1d",
    "/Javascript/Bob Tools/Money basics/Loans.js": "89f1a114e6",
    "/Javascript/Bob Tools/Money basics/Money trouble.js": "69396d5104",
    "/Javascript/Bob Tools/Money basics/Saving.js": "d4a7ac0d44",
    "/Javascript/Bob Tools/Money basics/Words.js": "cae23df104",
    "/Javascript/Bob Tools/Money topics/Topics.js": "6ffb1294fe",
    "/Javascript/Bob Tools/Page guides/Guide.js": "de9c4a1127",
    "/Javascript/Bob Tools/Paycheck Calculator/Paychecks.js": "e088e3935a",
    "/Javascript/Bob Tools/Recipes/Kitchen.js": "3bc77db0a6",
    "/Javascript/Bob Tools/Settings/What's new.js": "01178dc432",
    "/Javascript/Bob Tools/Snapshot/Show a card.js": "22135e4424",
    "/Javascript/Bob Tools/Taxes/Figures.js": "e7ee6d6273",
    "/Javascript/Bob Tools/Taxes/Filing.js": "f78bc9f570",
    "/Javascript/Bob Tools/Taxes/My estimate.js": "d254f571c7",
    "/Javascript/Bob Tools/index.json": "a9ea1f2286",
    "/Javascript/Bob Tools/layer.bin": "277ecbe712",
    "/Javascript/Bob Tools/passages.bin": "be17339296",
    "/Javascript/Bob Tools/passages.json": "b576ea1c02",
    "/Javascript/Bob Tools/points.bin": "851bd25e46",
    "/Javascript/Bob Tools/reading.bin": "41a4f3aaf9",
    "/Javascript/Bob/Budget.js": "82cc49763e",
    "/Javascript/Bob/Cook.js": "e983ed15a8",
    "/Javascript/Bob/Details.js": "2c1916f239",
    "/Javascript/Bob/Listen.js": "25e3673368",
    "/Javascript/Bob/Matcher.js": "7f2359e7a6",
    "/Javascript/Bob/Pages.js": "63794ddad9",
    "/Javascript/Bob/Reader.js": "a79d2b1a4d",
    "/Javascript/Bob/Ready.js": "aef960d4e9",
    "/Javascript/Bob/Recipes.js": "b6d362d4aa",
    "/Javascript/Bob/Reference.js": "8689617463",
    "/Javascript/Bob/Show.js": "b1604af3e6",
    "/Javascript/Bob/Steps.js": "ab5b17fd79",
    "/Javascript/Bob/Worker.js": "fc1caf87b1",
    "/Javascript/Budget Pages.js": "b61e28d997",
    "/Javascript/Budget Search.js": "5b196ced60",
    "/Javascript/Budget UI.js": "bac37e53d9",
    "/Javascript/Budgets.js": "af85f81eca",
    "/Javascript/Calendar Look.js": "1f7db1e6d8",
    "/Javascript/Calendar Page.js": "b7ab2b5606",
    "/Javascript/Calendars Page.js": "aa43e3070e",
    "/Javascript/Calendars.js": "ffdf76bd23",
    "/Javascript/Classic Days.js": "af88cf0528",
    "/Javascript/Classic Page.js": "4a33b874a3",
    "/Javascript/Dates.js": "81ebc43540",
    "/Javascript/Debug.js": "8ebdd719db",
    "/Javascript/Dock.js": "54494429b4",
    "/Javascript/Fractals.js": "17c6b5bf4e",
    "/Javascript/Frame.js": "ed7c28130e",
    "/Javascript/Help.js": "9f95c4acd8",
    "/Javascript/Holidays.js": "4ddf43464b",
    "/Javascript/Icons.js": "e0f0f5c704",
    "/Javascript/Keyboard Starfield.js": "7dea1b413a",
    "/Javascript/Kitchen UI.js": "99e078d274",
    "/Javascript/Kitchen.js": "0146399ffd",
    "/Javascript/Layout.js": "4b45d0c178",
    "/Javascript/Limits.js": "f69da12cc5",
    "/Javascript/Line Graph.js": "cb6d07efc0",
    "/Javascript/Lists.js": "1ba080af42",
    "/Javascript/Login.js": "80867d9737",
    "/Javascript/Moves.js": "dc27cbb6ed",
    "/Javascript/Notifications.js": "0cad206366",
    "/Javascript/Open Day.js": "c1b8009ea3",
    "/Javascript/Passkeys.js": "5bb712fb48",
    "/Javascript/Process Budget.js": "a667b341b7",
    "/Javascript/Quick Calendar.js": "c8f6601f8a",
    "/Javascript/Quick Entry.js": "40be22e474",
    "/Javascript/Quick Icon.js": "0f413748a8",
    "/Javascript/Quick Lists.js": "63eb06ed1d",
    "/Javascript/Recipes Page.js": "331778bb09",
    "/Javascript/Scan.js": "909728bc48",
    "/Javascript/Scan/Worker.js": "d814b4b955",
    "/Javascript/Session.js": "a58b340796",
    "/Javascript/Settings Page.js": "62cc44fa39",
    "/Javascript/Sheet Upload.js": "8d5448e66f",
    "/Javascript/Snapshot Page.js": "07d15c5da4",
    "/Javascript/Sounds.js": "8bfdf488a6",
    "/Javascript/Spreadsheets Page.js": "f1d1b54cfb",
    "/Javascript/Spreadsheets.js": "796342cd5c",
    "/Javascript/Sprites.js": "09b7f6c93b",
    "/Javascript/Starfield Setup.js": "9430fbc089",
    "/Javascript/Taxes.js": "8e64115071",
    "/Resources/Bob.webp": "63c7f6554d",
    "/Resources/Icons/Accounts.webp": "ced77c103a",
    "/Resources/Icons/BackNav.webp": "5fc649006a",
    "/Resources/Icons/Calendar.webp": "d6ac912434",
    "/Resources/Icons/Home.webp": "995586f434",
    "/Resources/Icons/HomeNav.webp": "8adf7194df",
    "/Resources/Icons/Lists.svg": "d351162b6f",
    "/Resources/Icons/Logout.webp": "38a63f5bfb",
    "/Resources/Icons/Menu.webp": "d60f1cd0ff",
    "/Resources/Icons/NewEntryRing.webp": "9c8bd5e752",
    "/Resources/Icons/QuickEntry.webp": "a219571ba6",
    "/Resources/Icons/Recipes.svg": "5583bfc710",
    "/Resources/Icons/Recurring.webp": "6724e4afad",
    "/Resources/Icons/Redo.webp": "7f58fc6f43",
    "/Resources/Icons/Search.webp": "46152f5765",
    "/Resources/Icons/Settings.webp": "edc4359acb",
    "/Resources/Icons/Snapshot.svg": "fe2019cd62",
    "/Resources/Icons/Undo.webp": "e50d463c17",
    "/Resources/Icons/Wallet.webp": "41dca9f9c0",
    "/Resources/Sounds/Ambient1.mp3": "06aafa32d7",
    "/Resources/Sounds/Ambient2.mp3": "aab38039a1",
    "/Resources/Sounds/Ambient3.mp3": "4b81f3efe0",
    "/Resources/Sounds/Ambient4.mp3": "d45ab25404",
    "/Resources/Sounds/Ambient5.mp3": "6c45b4defc",
    "/Resources/Sounds/Ding.mp3": "8784ee2a6b",
    "/Resources/Sounds/Shatter.mp3": "27051e78fe",
    "/Resources/Sounds/Soft1.mp3": "6e0c25ed91",
    "/Resources/Sounds/Soft2.mp3": "8d8289f61e",
    "/Resources/Sounds/Transition.mp3": "4b7e0e51c3",
    "/Resources/Sounds/Twinkle1.mp3": "5f9b9a22de",
    "/Resources/Sounds/Twinkle2.mp3": "23912ae518",
    "/Resources/Sounds/Twinkle3.mp3": "053548a0e8",
    "/Resources/Sprites/Costs.webp": "d2a34fae6e",
    "/Resources/Sprites/Gains.webp": "a5e3b75e17",
    "/Resources/Sprites/Hidden.webp": "cb92741fc5",
    "/Resources/Sprites/InBank.webp": "40a6bd5f60",
    "/Resources/Sprites/Negative.webp": "4f6dda7720",
    "/Resources/Sprites/Recurring.webp": "6cb875e72a",
    "/Resources/Sprites/Regular.webp": "660dede305",
    "/Resources/Sprites/ReminderOff.webp": "d9a869bf12",
    "/Resources/Sprites/ReminderOn.webp": "3cb5a21cb4",
    "/Resources/Sprites/Spreadsheet.webp": "dc1ebacc81",
    "/Resources/Sprites/Transfer.webp": "e62e14338d",
    "/Resources/Sprites/Transfers.webp": "c7e365c6b7",
    "/Resources/Star.webp": "f2d3021d0b",
    "/budgetStyle.css": "01702cc5b5",
    "/classic.css": "93ee4e4fe3",
    "/stylesheet.css": "a1fec524b3",
    "/themes.css": "74b5299476",
    "/vendor/ask-bob/model.onnx.gz": "04d5be276a",
    "/vendor/ask-bob/ort-wasm-simd-threaded.wasm.gz": "c3c9024ba5",
    "/vendor/ask-bob/ort.wasm.bundle.min.js": "51bd716817",
    "/vendor/ask-bob/words.txt.gz": "98c11209ab",
    "/vendor/zxing/zxing-reader.min.js": "456a27a109",
    "/vendor/zxing/zxing-reader.wasm": "98354cd653"
  };
  // </stamp:files>

  // A file's address with its fingerprint ("/Javascript/Layout.js?v=1a2b3c4d5e"), for scripts and images
  window.assetUrl = function assetUrl(path) {
    return FILE_VERSIONS[path] ? `${path}?v=${FILE_VERSIONS[path]}` : path;
  };

  /* ===============================
   *  1) PAGE DETECTION
   * =============================== */
  // Which page an address is (Layout.js asks too, for the page a link goes to)
  function pageKeyOf(pathname){
    let p = pathname.toLowerCase();

    if (p.endsWith("/")) p = p.slice(0, -1);
    if (p.endsWith(".html")) p = p.slice(0, -5);
    if (p === "") p = "/";

    if (p === "/" || p === "/index") return "home";
    if (p === "/404") return "notfound";
    if (p === "/login") return "login";
    if (p === "/privacy%20and%20terms") return "privacy";
    if (p === "/settings") return "settings";
    if (p === "/snapshot") return "snapshot";
    if (p === "/quick") return "quick";
    if (p === "/quickcal") return "quickcal";
    if (p === "/quicklists") return "quicklists";
    if (p === "/how-it-works") return "guide";

    // Menu pages (folder: /menu/)
    if (p === "/menu" || p === "/menu/index") return "menu";
    if (p === "/menu/recurring") return "recurring";
    if (p === "/menu/recipes") return "recipes";
    if (p === "/menu/accounts") return "accounts";
    if (p === "/menu/lists") return "lists";
    if (p === "/menu/spreadsheets") return "spreadsheets";
    if (p === "/menu/calculator") return "calculator";
    if (p === "/menu/payments") return "payments";
    if (p === "/menu/logs") return "logs";
    if (p === "/menu/business") return "business";
    if (p === "/menu/taxes") return "taxes";
    if (p === "/menu/bob") return "bob";

    return "generic";
  }
  window.pageKeyOf = pageKeyOf;

  // Cloudflare shows 404.html at whatever address was asked for, so that page says what it is
  window.PAGE = document.documentElement.dataset.page === "notfound" ? "notfound" : pageKeyOf(location.pathname);

  // A page that's gone sends an old bookmark on to where it is now (search engines still get the 404, so they drop the old
  // address): the menu folder's old capital M, the Tracker and History pages (on Bob's page and Home now), Jeremy's (Bob's
  // now), the site notes (How It Works), and the new look's preview (testing/), whose every page is the site's own now
  const MOVED = { "/menu/tracker": "/menu/bob.html", "/menu/jeremy": "/menu/bob.html", "/menu/history": "/", "/future-proofing": "/how-it-works.html" };
  const FOLDERS_MOVED = [[/^\/Menu(?=\/|$)/, "/menu"], [/^\/testing(?=\/|$)/i, ""]];
  let forwarded = false; // (Then the rest of this page's start is skipped: the browser stops reading it to go on)
  if (window.PAGE === "notfound") {
    const path = location.pathname;
    const bare = path.replace(/\.html$/, "").replace(/\/$/, "");
    const folder = FOLDERS_MOVED.find(([was]) => was.test(path));
    // (One slash at its start, whatever was typed: two would name another site)
    const moved = MOVED[bare.toLowerCase()] || (folder ? `${folder[1]}${path.replace(folder[0], "")}`.replace(/^\/*/, "/") : null);
    if (moved && moved !== path) {
      forwarded = true;
      location.replace(`${moved}${location.search}${location.hash}`);
    }
  }

  // A Snapshot icon (snapshot.html?key=): its key, not a login, reads the budget it was made in, to look at only (the API's
  // snapshot.js). Its page works signed out, and never loads analytics (its link carries the key).
  const SNAPSHOT_KEY = (() => {
    if (window.PAGE !== "snapshot") return null;
    const key = new URLSearchParams(location.search).get("key");
    return key && /^[A-Za-z0-9_-]{43}$/.test(key) ? key : null;
  })();
  window.SNAPSHOT_KEY = SNAPSHOT_KEY;
  if (SNAPSHOT_KEY) document.documentElement.classList.add("snapshotKey");

  // Pages that work without logging in (Quick Budget, Quick Calendar, and Quick Lists use the key in their links instead,
  // and so does a Snapshot icon's; How It Works and the Not Found page are for anyone, search engines included)
  const PUBLIC_PAGES = ["login", "privacy", "quick", "quickcal", "quicklists", "guide", "notfound"];

  /* ===============================
   *  2) SITE DATA
   * =============================== */
  // Signing in lives in this browser's storage. A browser that blocks site data throws on any use of it,
  // so the pages that need it say how to fix that (stylesheet.css .noStorage) instead of breaking quietly.
  let storage = null;
  try {
    storage = window.localStorage;
    storage.getItem("prismal_jwt");
  } catch (e) {
    storage = null;
  }

  /* ===============================
   *  2a) THE SIGNED-IN PAGES
   * =============================== */
  // The tabs: Home, then the three pages the account picked in Settings (Layout.js TABS keeps this device's copy of them
  // in TABS_KEY, so a page knows them before it shows), or Kitchen, Lists, and Bob. TAB_CHOICES: the pages that can be
  // one (the Menu's pages; the API's themes.js has the same list).
  const TAB_CHOICES = ["recipes", "lists", "bob", "recurring", "accounts", "calculator", "payments", "logs", "spreadsheets", "business", "taxes", "settings"];
  const DEFAULT_TABS = ["recipes", "lists", "bob"];
  const TABS_KEY = "prismal_tabs";
  const keptTabs = (() => {
    try {
      const kept = JSON.parse(storage.getItem(TABS_KEY) || "null");
      return Array.isArray(kept) && kept.length === 3 && kept.every(page => TAB_CHOICES.includes(page)) && new Set(kept).size === 3 ? kept : DEFAULT_TABS;
    } catch (e) {
      return DEFAULT_TABS;
    }
  })();
  const TAB_PAGES = ["home", ...keptTabs];
  // Each of them: its name (and a short one for its tab), what it's for (in the Menu, Settings, and Classic's info cards, where a line of its own is shorter),
  // and its icon, Modern's (Icons.js) and Classic's image (picture: a picture of Bob, in both)
  const PAGE_INFO = {
    home: { name: "Home", href: "/", icon: "home", image: "/Resources/Icons/Home.webp" },
    recipes: { name: "Kitchen", href: "/menu/recipes.html", icon: "kitchen", image: "/Resources/Icons/Recipes.svg", about: "Your Pantry, your recipes, and the foods you use" },
    lists: { name: "Lists", href: "/menu/lists.html", icon: "lists", image: "/Resources/Icons/Lists.svg", about: "Shopping and anything else to keep track of, in groups" },
    bob: { name: "Bob", href: "/menu/bob.html", picture: "/Resources/Bob.webp", about: "What to keep in mind, worked out from your budget" },
    recurring: { name: "Recurring Entries", short: "Recurring", href: "/menu/recurring.html", icon: "repeat", image: "/Resources/Icons/Recurring.webp", about: "Everything that repeats: your paychecks and bills, your calendar entries, and your meals" },
    accounts: { name: "Equity", href: "/menu/accounts.html", icon: "scale", image: "/Resources/Icons/Accounts.webp", about: "Savings, cash, loans, and cards outside your budget's account, and what they'll have in six months", line: "Savings, cash, loans, and cards outside your budget's account" },
    spreadsheets: { name: "Budgets, Calendars & Spreadsheets", short: "Budgets", href: "/menu/spreadsheets.html", icon: "folder", image: "/Resources/Icons/Calendar.webp", about: "Your budgets and calendar fractals, and connecting a spreadsheet's bills or the calendar your shifts are on" },
    calculator: { name: "Paycheck Calculator", short: "Paycheck", href: "/menu/calculator.html", icon: "calc", image: "/Resources/Icons/Wallet.webp", about: "Take-home pay from your hours and taxes" },
    payments: { name: "Accrual Calculator", short: "Accrual", href: "/menu/payments.html", icon: "graph", image: "/Resources/Icons/Accounts.webp", about: "When a loan or card is paid off, or savings reach a goal, and what paying extra does" },
    logs: { name: "Change Logs", short: "Logs", href: "/menu/logs.html", icon: "log", image: "/Resources/Icons/Undo.webp", about: "Every change to your budget" },
    business: { name: "Business", href: "/menu/business.html", icon: "store", image: "/Resources/Icons/Wallet.webp", about: "Revenue, expenses, profit, assets, taxes, and what each owner put in and took out, year by year" },
    taxes: { name: "Taxes", href: "/menu/taxes.html", picture: "/Resources/Bob.webp", about: "Bob's questions about your year, then a step-by-step plan for filing your taxes" },
    settings: { name: "Settings", href: "/settings.html", icon: "gear", image: "/Resources/Icons/Settings.webp", about: "Reminders, home screen icons, the style and theme, sounds, signing in, and your account" }
  };
  Object.assign(window, { PAGE_INFO, TAB_PAGES, TAB_CHOICES, DEFAULT_TABS, TABS_KEY });

  /* ===============================
   *  2b) STYLE (this device)
   * =============================== */
  // The site has two styles, picked in Settings beside the theme and kept on this device: Modern (a bar at the top, a dock at
  // the bottom, and the calendar's water: tide.css) and Classic (a header with a button for each page, the tabs, and cards:
  // classic.css). They share the pages, the scripts, and everything the budget does. What only one of them has is marked:
  //   - In a page, Modern's parts have data-style="modern", and Classic's are in a <template data-style="classic"> beside
  //     them. The page is Modern's as it's written, and Classic Page.js swaps them as the browser reads it, before it shows.
  //   - The stylesheets are the page's own links for Modern, and CLASSIC_SHEETS for Classic.
  //   - The scripts ask window.STYLE where they differ, and STYLE_SCRIPTS (section 6) are the ones only one of them loads.
  // A home screen icon's app that keeps its own storage (an iPhone's) takes the style its address was made with.
  const STYLES = ["modern", "classic"];
  const DEFAULT_STYLE = "modern";
  const STYLE_KEY = "prismal_style";
  window.LOOK_SEEN_KEY = "prismal_look_seen"; // This device's style was picked, or its window for picking it was shown (Calendar Page.js showWelcome)
  function savedStyle() {
    let kept = null;
    try { kept = storage.getItem(STYLE_KEY); } catch (e) {}
    const style = kept || pageParams.get("style");
    return STYLES.includes(style) ? style : DEFAULT_STYLE;
  }
  const pageParams = new URLSearchParams(location.search);
  const STYLE = savedStyle();
  const CLASSIC = STYLE === "classic";
  window.STYLE = STYLE;
  document.documentElement.classList.add(`${STYLE}Style`);
  // (404, the Privacy Policy, and signing in need only the first, and How It Works only the first two: they have no theme)
  const CLASSIC_SHEETS = ["/stylesheet.css", "/budgetStyle.css", "/themes.css"]
    .slice(0, { notfound: 1, privacy: 1, login: 1, guide: 2 }[window.PAGE] || 3).concat("/classic.css");
  function dressClassic() {
    // (Written in rather than added, so the browser waits for them before it goes on, like the page's own)
    document.write(CLASSIC_SHEETS.map(sheet => `<link rel="stylesheet" href="${window.assetUrl(sheet)}">`).join("")
      + `<script src="${window.assetUrl("/Javascript/Classic Page.js")}"></scr` + "ipt>");
  }
  // Modern's dock is written with Kitchen, Lists, and Bob. With other tabs picked, its script goes in before the page is
  // read too, and puts them on it before it shows.
  const OWN_DOCK = !CLASSIC && !!storage && !!storage.getItem("prismal_jwt") && keptTabs.join() !== DEFAULT_TABS.join();
  const OWN_DOCK_SCRIPTS = ["/Javascript/Icons.js", "/Javascript/Dock.js"];
  if (OWN_DOCK) document.write(OWN_DOCK_SCRIPTS.map(src => `<script src="${window.assetUrl(src)}"></scr` + "ipt>").join(""));
  if (CLASSIC) dressClassic();
  else document.addEventListener("DOMContentLoaded", () => document.querySelectorAll('template[data-style="classic"]').forEach(part => part.remove()), { once: true });
  // Keeps a style on this device, and opens the page again in it, at spot when it's given (an element's id there). False when
  // this browser won't keep it.
  window.setStyle = function setStyle(style, spot = "") {
    if (!STYLES.includes(style)) return false;
    try {
      storage.setItem(STYLE_KEY, style); // (Modern too: an icon's address can have the other one in it)
      storage.setItem(window.LOOK_SEEN_KEY, "1");
    } catch (e) {
      return false;
    }
    if (style === STYLE) return true;
    if (spot) history.replaceState(history.state, "", `${location.pathname}${location.search}#${spot}`);
    location.reload();
    return true;
  };
  // (A page the browser kept, shown again after the style changed)
  window.addEventListener("pageshow", (event) => { if (event.persisted && savedStyle() !== STYLE) location.reload(); });

  // Settings' Reduced Motion, kept on this device whoever signs in on it: the starfield holding still (STILL_STARS_KEY),
  // and the other animations off (LESS_MOTION_KEY: pages sliding, windows zooming open, days zooming). A
  // device that asks for less motion on its own gets both, and no starfield at all (stylesheet.css section 11).
  // html.lessMotion turns the animations off in the CSS, and the scripts ask lessMotion() and stillStars().
  const STILL_STARS_KEY = "prismal_still_stars";
  const LESS_MOTION_KEY = "prismal_less_motion";
  // Always-Gentle Waves, on the same card: the water never quite stops moving (off to start, and off with less motion)
  const GENTLE_WAVES_KEY = "prismal_gentle_waves";
  const MOTION_KEYS = { stars: STILL_STARS_KEY, animations: LESS_MOTION_KEY, waves: GENTLE_WAVES_KEY };
  const deviceAsksLessMotion = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  // (A switch is read once and kept here, since every animation asks, many times a change. applyMotion has it read again)
  let motionSwitches = {};
  const motionSwitch = (key) => {
    if (!(key in motionSwitches)) {
      try { motionSwitches[key] = !!storage && storage.getItem(key) === "1"; } catch (e) { return false; }
    }
    return motionSwitches[key];
  };
  window.lessMotion = () => deviceAsksLessMotion() || motionSwitch(LESS_MOTION_KEY);
  window.stillStars = () => deviceAsksLessMotion() || motionSwitch(STILL_STARS_KEY);
  // The page as Reduced Motion has it: html.lessMotion, and the starfield moving or held still
  function applyMotion() {
    motionSwitches = {};
    document.documentElement.classList.toggle("lessMotion", window.lessMotion());
    document.documentElement.classList.toggle("gentleWaves", motionSwitch(GENTLE_WAVES_KEY) && !window.lessMotion());
    if (window.STARFIELD && typeof window.STARFIELD.setStill === "function") window.STARFIELD.setStill(window.stillStars());
  }
  applyMotion();
  // (A page the browser kept, shown again after a switch changed)
  window.addEventListener("pageshow", (event) => { if (event.persisted) applyMotion(); });
  window.Motion = {
    deviceAsks: deviceAsksLessMotion,
    // Whether a switch is on: the starfield's ("stars"), the other animations' ("animations"), or Always-Gentle Waves ("waves")
    isOn: (which) => motionSwitch(MOTION_KEYS[which]),
    // Turns a switch on or off (false when this browser won't keep it)
    set(which, on) {
      try {
        if (on) storage.setItem(MOTION_KEYS[which], "1");
        else storage.removeItem(MOTION_KEYS[which]);
      } catch (e) {
        return false;
      }
      applyMotion();
      return true;
    }
  };

  // What lights up under the pointer is for a mouse (body.hasMouse, which every :hover in the sheets asks for): a finger
  // that touches a row to scroll would leave it lit. The last pointer used says which, on a computer with both. While a
  // mouse's wheel scrolls, nothing it passes over lights up, until the page has stopped. (On the body: a change on html
  // has Chrome and Edge work out the screen's width again)
  let mouse = !!(window.matchMedia && window.matchMedia("(hover: hover)").matches);
  let wheeledAt = -Infinity;
  let passing = 0; // The wait for the page to stop
  const showLights = () => { if (document.body) document.body.classList.toggle("hasMouse", mouse && !passing); };
  if (document.body) showLights(); else document.addEventListener("DOMContentLoaded", showLights);
  const quietly = { capture: true, passive: true };
  for (const type of ["pointerdown", "pointermove"]) {
    window.addEventListener(type, (event) => {
      if ((event.pointerType === "mouse") === mouse) return;
      mouse = !mouse;
      showLights();
    }, quietly);
  }
  window.addEventListener("wheel", () => { wheeledAt = performance.now(); }, quietly);
  window.addEventListener("scroll", () => {
    if (!mouse || performance.now() - wheeledAt > 400) return;
    const already = passing;
    clearTimeout(passing);
    passing = setTimeout(() => { passing = 0; showLights(); }, 150);
    if (!already) showLights();
  }, quietly);

  const isLoggedIn = !!(storage && storage.getItem("prismal_jwt"));
  // A sign-in that's over but not signed out yet: left 15 minutes without activity (idleOver: Session.js signs it out once
  // a signed-in page opens), or past the end its token gives. The login page shows for it instead of sending it Home.
  // (The token's end is read by this device's clock, which can be off by a day: a signed-in page leaves that one to the
  // server, whose answer signs the page out, Process Budget.js signedOutElsewhere.)
  const idleOver = (() => {
    if (!isLoggedIn) return false;
    const lastActivity = Number(storage.getItem("prismal_last_activity") || 0);
    return !!lastActivity && Date.now() - lastActivity >= 15 * 60 * 1000;
  })();
  const signInOver = (() => {
    if (!isLoggedIn) return false;
    if (idleOver) return true;
    try {
      const claims = JSON.parse(atob(storage.getItem("prismal_jwt").split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      return typeof claims.exp === "number" && claims.exp * 1000 <= Date.now();
    } catch (e) {
      return false;
    }
  })();

  // Home is the budget for anyone signed in, and the front page (what Prismal Planning is, with Sign In and
  // Create Account) for anyone else, search engines included. index.html starts as the front page, so it
  // reads the same without JavaScript.
  const FRONT_PAGE = PAGE === "home" && !isLoggedIn;
  window.FRONT_PAGE = FRONT_PAGE;
  document.documentElement.classList.toggle("frontPage", FRONT_PAGE);
  if (PAGE === "home" && !FRONT_PAGE) document.title = "Prismal Planning - Home";
  const IS_PUBLIC = FRONT_PAGE || PUBLIC_PAGES.includes(PAGE) || !!SNAPSHOT_KEY;
  window.PUBLIC_PAGE = IS_PUBLIC;

  if (!storage && (PAGE === "login" || !IS_PUBLIC)) {
    document.documentElement.classList.add("noStorage");
    return;
  }

  /* ===============================
   *  3) AUTHENTICATION REDIRECT
   * =============================== */
  // The local API while testing on this computer; the real one everywhere else (a Cloudflare tunnel too).
  // (The test harnesses swap the local address by its exact text, quotes included.)
  window.API_BASE_URL = (location.hostname === "localhost" || location.hostname === "127.0.0.1")
    ? 'http://127.0.0.1:8787'
    : "https://prismal-budget-api.prismalbudget.workers.dev";

  // The links in a password reset email (/login.html?reset=...), an email verification email
  // (/login.html?verify=...), and the email that confirms another email of the account's (Other Emails,
  // /login.html?sheet-email=...) open the login page even when signed in. Login.js moves a reset code into this
  // tab's session storage, so a reload of that page still counts.
  let hasResetCode = false;
  try { hasResetCode = !!sessionStorage.getItem("prismal_reset_token"); } catch (e) {}
  const isEmailLink = PAGE === "login" && (pageParams.has("reset") || pageParams.has("verify") || pageParams.has("sheet-email") || hasResetCode);

  // Where a page goes when it can't stay signed in (signed out, or its sign-in over): the login page, or in a home screen
  // icon's app (Quick Budget's, Quick Calendar's, Quick Lists', or a Snapshot icon's: Layout.js), straight back to the
  // icon's page the app opened on. There the app goes to the login page only after a sign-out chosen on the page (Logout,
  // Sign Out Everywhere), and on the way from the icon's page to signing in (ICON_SIGN_IN_KEY: set as the icon's page is
  // left, and taken off by the next page that opens signed in, below, or the icon's page showing again). Worked out when
  // it's asked: Layout.js asks too, for a page signed out while it's open.
  const ICON_SIGN_IN_KEY = "prismal_icon_signin";
  const RUNNING_AS_APP = !!(window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
  // (An icon's page's own address, with its key and nothing else: Layout.js ICON_PAGE)
  const isIconPage = (path) => typeof path === "string" && /^\/(quick|quickcal|quicklists|snapshot)\.html\?key=[A-Za-z0-9%_.!~*'()-]+$/.test(path);
  function iconAppHome() {
    if (!RUNNING_AS_APP) return null;
    let home = null;
    try { home = sessionStorage.getItem("prismal_quick_app"); } catch (e) {}
    // (A phone that closed the app took the app's session along: the icon's page is kept with where it was left too)
    if (!home && storage) {
      try { home = (JSON.parse(storage.getItem("prismal_app_place")) || {}).home; } catch (e) {}
    }
    return isIconPage(home) ? home : null;
  }
  function signedOutPlace() {
    const home = iconAppHome();
    let why = null;
    let toSignIn = false;
    try {
      why = sessionStorage.getItem("prismal_signed_out");
      toSignIn = !!sessionStorage.getItem(ICON_SIGN_IN_KEY);
    } catch (e) {}
    return home && !toSignIn && why !== "logout" && why !== "everywhere" ? home : "/login.html";
  }
  window.signedOutPlace = signedOutPlace;

  // A page that can't stay signed in, and doesn't work without it, goes there before anything on it runs. Signing in
  // comes back to it (kept for this tab: Login.js goToBudget), like the Snapshot page opened from a home screen icon, and
  // so does Quick Budget's Back. A sign-in left idle is signed out where it lands (Layout.js: the server's session too).
  if ((!isLoggedIn || idleOver) && !IS_PUBLIC) {
    const here = location.pathname + location.search + location.hash;
    const place = signedOutPlace();
    try {
      sessionStorage.setItem("prismal_return_to", here);
      if (place !== "/login.html") {
        // (The icon's page then knows its app, even one the phone opened again without its session, so it doesn't take
        // the app back here)
        sessionStorage.setItem("prismal_quick_app", place);
        sessionStorage.setItem("prismal_quick_return", here);
        sessionStorage.removeItem("prismal_app_left");
      }
    } catch (e) {}
    window.location.replace(place);
    return;
  }
  // (Opened signed in, it isn't on the way to signing in: from here, a sign-in that ends goes back to the icon's page. Only
  // the server knows of one ended on another device, so until a budget comes in the page keeps that it came from there:
  // Process Budget.js signedOutElsewhere)
  if (isLoggedIn && !signInOver) {
    try {
      window.FROM_ICON_PAGE = !!sessionStorage.getItem(ICON_SIGN_IN_KEY);
      sessionStorage.removeItem(ICON_SIGN_IN_KEY);
    } catch (e) {}
  }
  if (isLoggedIn && PAGE === "login" && !isEmailLink && !signInOver) {
    window.location.replace("/index.html");
    return;
  }

  /* ===============================
   *  3b) THEME (this device)
   * =============================== */
  // The theme picked in Settings, kept on this device (so two devices on the same budget can each have their own):
  // html[data-theme] sets the colors, edges, background, icons, and font (themes.css), and the starfield's look (Active
  // Starfield.js). Only the pages behind a sign-in, Quick Budget, and Quick Calendar have one: the login page, the front page, and the
  // pages for anyone (How It Works, the Privacy Policy) always look like Prismal, which has no data-theme.
  // Custom is a theme of the person's own (Settings' Custom window): one of the others to start from (its data-theme),
  // with five colors of their own (the page behind the cards, the cards, the words, the glow, and what's chosen) worked
  // out into the tokens on html itself (customTokens), and if they like, small or sharp corners, another font, other
  // stars, and gray or glowing icons. (themes.css's header lists
  // everything a new theme needs.)
  const THEMES = ["prismal", "professional", "dark", "spooky", "elements", "poison", "blue", "fall", "winter", "festive", "floral", "digital", "love", "clovers", "playful", "mechanical", "custom"];
  const BASE_THEMES = THEMES.filter(theme => theme !== "custom");
  // The themes with dark words on light cards (html gets lightCards, as it does for a Custom theme with light cards)
  const LIGHT_THEMES = ["professional", "winter", "floral", "love", "playful"];
  const THEME_KEY = "prismal_theme";
  const CUSTOM_KEY = "prismal_custom_theme";
  // Each theme's five colors (Custom starts from them; the first is also what the browser paints around the page, like a
  // phone's status bar, except Prismal's black)
  const THEME_PALETTES = {
    prismal:      { background: "#05041d", cards: "#181a46", words: "#f2f3ff", glow: "#6070ff", chosen: "#e8230a" },
    professional: { background: "#eef2f7", cards: "#ffffff", words: "#0f172a", glow: "#2563eb", chosen: "#2563eb" },
    dark:         { background: "#0f1115", cards: "#1b1f26", words: "#f0f3f6", glow: "#388bfd", chosen: "#388bfd" },
    spooky:       { background: "#070405", cards: "#150708", words: "#f5ebe6", glow: "#dc141e", chosen: "#ff5a14" },
    elements:     { background: "#1e1b18", cards: "#2e2924", words: "#f6f0e7", glow: "#3a87a8", chosen: "#d0643b" },
    poison:       { background: "#0d0714", cards: "#241036", words: "#f3ecff", glow: "#963ce6", chosen: "#46dc28" },
    blue:         { background: "#2457a0", cards: "#24528f", words: "#ffffff", glow: "#96d2ff", chosen: "#ffbe28" },
    fall:         { background: "#1a0f08", cards: "#3a2010", words: "#fff3e4", glow: "#ff8a2a", chosen: "#e8432e" },
    winter:       { background: "#e3effb", cards: "#ffffff", words: "#0c2440", glow: "#3a9be0", chosen: "#2747c9" },
    festive:      { background: "#06190f", cards: "#103a24", words: "#fffaf0", glow: "#f2c14e", chosen: "#e63946" },
    floral:       { background: "#fde8f1", cards: "#fffcfe", words: "#3d1a35", glow: "#f472b6", chosen: "#9b6dff" },
    digital:      { background: "#020805", cards: "#04160c", words: "#e4ffee", glow: "#00ff88", chosen: "#ffb000" },
    love:         { background: "#ffe3ea", cards: "#fffbfc", words: "#44101f", glow: "#f27a94", chosen: "#d92944" },
    clovers:      { background: "#0a2117", cards: "#163e2c", words: "#f2f6f3", glow: "#9be8a8", chosen: "#d6e0da" },
    playful:      { background: "#e6f6ff", cards: "#fffef6", words: "#2a275a", glow: "#4aa8e0", chosen: "#f05d96" },
    mechanical:   { background: "#141210", cards: "#34302d", words: "#f1ece4", glow: "#c49a5a", chosen: "#aab2ba" }
  };
  // A Custom theme's other choices ("theme": the one it starts from keeps its own)
  const CUSTOM_CHOICES = {
    corners: ["theme", "small", "sharp"],
    font: ["theme", "prismal", "plain", "sharp", "rounded", "digital"],
    stars: ["theme", "stars", "dots", "embers", "elements", "bubbles", "leaves", "snow", "ornaments", "flowers", "pixels", "hearts", "clovers", "eggs", "gears"],
    icons: ["theme", "gray", "glowing"]
  };
  const CUSTOM_FONTS = {
    prismal: "'Main Font', sans-serif",
    plain: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    sharp: '"Palatino Linotype", Palatino, "Book Antiqua", Georgia, "Times New Roman", serif',
    rounded: "ui-rounded, 'SF Pro Rounded', 'Main Font', sans-serif",
    digital: 'ui-monospace, "Cascadia Mono", "Cascadia Code", Consolas, "SF Mono", Menlo, "Roboto Mono", "DejaVu Sans Mono", monospace'
  };
  const CUSTOM_CORNERS = { small: "0.45", sharp: "0" }; // How round: tide.css's --round
  // Which theme's stars each Stars choice borrows (dots: Professional's on light cards, Dark's on dark ones)
  const CUSTOM_STARS = { stars: "prismal", embers: "spooky", elements: "elements", bubbles: "poison", leaves: "fall", snow: "winter", ornaments: "festive", flowers: "floral", pixels: "digital", hearts: "love", clovers: "clovers", eggs: "playful", gears: "mechanical" };
  const ICON_PAGE_KIND = PAGE === "quick" || PAGE === "quickcal" || PAGE === "quicklists" || !!SNAPSHOT_KEY;
  const THEMED = !IS_PUBLIC || ICON_PAGE_KIND;
  const HEX_COLOR = /^#[0-9a-f]{6}$/i;
  const THEME_ID = /^[a-z0-9]{8,16}$/;
  // A browser's storage that a signed-in page has used (an icon's page sharing it follows that browser's theme), and the
  // theme the browser last sent an icon whose home screen app keeps its own storage (see iconPageLook)
  const BROWSER_KEY = "prismal_browser";
  const ICON_THEME_KEY = "prismal_icon_theme";
  // The icons with a theme of their own (picked in their page's Customize: Quick Icon.js), as this browser last knew them,
  // so a page opens in it: { an icon's name here (iconName): { theme, custom } }. The server keeps it with the icon's look.
  const OWN_THEMES_KEY = "prismal_icon_own_themes";
  if (isLoggedIn && !IS_PUBLIC) {
    try { storage.setItem(BROWSER_KEY, "1"); } catch (e) {}
  }

  // The theme this device keeps (Prismal when it has none, or one it doesn't know)
  function savedTheme() {
    try {
      const theme = storage.getItem(THEME_KEY);
      return THEMES.includes(theme) ? theme : "prismal";
    } catch (e) {
      return "prismal";
    }
  }

  // The look a link hands on (an icon page's Home, to the login page, and a Quick Budget, Quick Calendar, Quick Lists, or
  // Snapshot icon's own address, for a phone whose home screen app keeps its own storage): { theme, custom (a Custom
  // theme's parts) }, or null
  let lookGiven = null;
  function readLookGiven() {
    if (PAGE !== "login" && PAGE !== "quick" && PAGE !== "quickcal" && PAGE !== "quicklists" && !SNAPSHOT_KEY) return null;
    const params = new URLSearchParams(location.search);
    const theme = params.get("look");
    if (!THEMES.includes(theme) || theme === "prismal") return null;
    if (theme !== "custom") return { theme };
    try {
      return { theme, custom: tidyCustom(JSON.parse(params.get("custom") || "")) };
    } catch (e) {
      return null;
    }
  }

  // Does this device keep a theme of its own?
  function keepsTheme() {
    try {
      return storage.getItem(THEME_KEY) !== null;
    } catch (e) {
      return false;
    }
  }

  // An icon's page follows the theme of the browser on this device whenever it can: when it shares that browser's storage
  // (a phone's shortcut, or an app that opens in the browser) or keeps a theme of its own. A home screen app with storage
  // of its own (an iPhone's) can't read the browser's, so it shows the theme the browser last sent its icon (its check or
  // load brings it: Themes.fromIcon), or else the look its address was made with. null: follow this storage's own.
  function sharesBrowser() {
    try {
      return storage.getItem(BROWSER_KEY) !== null;
    } catch (e) {
      return false;
    }
  }
  // The theme this icon's app was last sent (ICON_THEME_KEY), or null
  function storedIconLook() {
    try {
      return readLook(JSON.parse(storage.getItem(ICON_THEME_KEY) || "null"));
    } catch (e) {
      return null;
    }
  }
  // This page's icon, by a short hash of its key (the key itself is never kept). Icons on one device share its storage.
  const iconName = (() => {
    const key = ICON_PAGE_KIND ? new URLSearchParams(location.search).get("key") || "" : "";
    let hash = 0x811c9dc5;
    for (const letter of key) hash = Math.imul(hash ^ letter.charCodeAt(0), 0x01000193);
    return key ? `${PAGE}-${(hash >>> 0).toString(36)}` : "";
  })();
  // Every icon's own theme this browser knows, and this page's icon's (null when it follows the device's)
  function ownThemes() {
    try {
      const kept = JSON.parse(storage.getItem(OWN_THEMES_KEY) || "{}");
      return kept && typeof kept === "object" && !Array.isArray(kept) ? kept : {};
    } catch (e) {
      return {};
    }
  }
  const ownIconLook = () => (iconName ? readLook(ownThemes()[iconName]) : null);
  // The look an icon's page shows instead of this storage's own theme (see above), or null: the icon's own comes first
  function iconPageLook() {
    return ownIconLook() || followedLook();
  }
  // The same for an icon with no theme of its own: null follows this storage's theme
  function followedLook() {
    if (!ICON_PAGE_KIND || keepsTheme() || sharesBrowser()) return null;
    return storedIconLook() || lookGiven;
  }
  // { theme, custom } from what an icon's check sent or this device kept, tidied (null when it isn't a theme)
  function readLook(given) {
    if (!given || typeof given !== "object" || !THEMES.includes(given.theme)) return null;
    return given.theme === "custom" ? { theme: "custom", custom: tidyCustom(given.custom) } : { theme: given.theme };
  }
  // The look this page was handed (the login page's, or an icon page's: see above), or null
  function handedLook() {
    if (PAGE === "login") return lookGiven;
    return iconPageLook();
  }

  // The theme this page shows
  function shownTheme() {
    if (PAGE === "login") return lookGiven ? lookGiven.theme : "prismal";
    const handed = iconPageLook();
    if (handed) return handed.theme;
    return THEMED ? savedTheme() : "prismal";
  }

  // A Custom theme with every part as it should be (what's missing or odd comes from the theme it starts from)
  function tidyCustom(custom) {
    const given = custom && typeof custom === "object" ? custom : {};
    const base = BASE_THEMES.includes(given.base) ? given.base : "prismal";
    const tidy = { base };
    // (One kept with the account has its id and name: Settings Page.js)
    if (typeof given.id === "string" && THEME_ID.test(given.id)) tidy.id = given.id;
    if (typeof given.name === "string" && given.name.trim()) tidy.name = given.name.trim().slice(0, 40);
    for (const part of Object.keys(THEME_PALETTES.prismal)) {
      tidy[part] = HEX_COLOR.test(given[part]) ? given[part].toLowerCase() : THEME_PALETTES[base][part];
    }
    for (const [part, choices] of Object.entries(CUSTOM_CHOICES)) tidy[part] = choices.includes(given[part]) ? given[part] : "theme";
    return tidy;
  }

  // The Custom theme this device keeps (null when it has none yet)
  function savedCustom() {
    try {
      const text = storage.getItem(CUSTOM_KEY);
      return text ? tidyCustom(JSON.parse(text)) : null;
    } catch (e) {
      return null;
    }
  }

  // Colors as numbers: "#rrggbb" as [r, g, b], how light one is (0 to 1), SHARE of the way from one to another, and
  // back to "r, g, b" for rgba(var(--NAME), alpha)
  const rgbOf = (hex) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
  const lightness = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const mix = (from, to, share) => from.map((value, at) => value + (to[at] - value) * share);
  const rgbText = (rgb) => rgb.map(Math.round).join(", ");
  const rgba = (rgb, alpha) => `rgba(${rgbText(rgb)}, ${alpha})`;
  const rgbColor = (rgb) => `rgb(${rgbText(rgb)})`;
  const WHITE = [255, 255, 255];
  const BLACK = [0, 0, 0];
  // How easy one color is to read on another (the contrast ratio of the accessibility guidelines: 1 to 21)
  const luminance = (rgb) => rgb.map(value => value / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, at) => sum + c * [0.2126, 0.7152, 0.0722][at], 0);
  const contrast = (a, b) => {
    const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (high + 0.05) / (low + 0.05);
  };

  // Are a Custom theme's cards light (dark words and a pale red, whichever theme it starts from)?
  const lightCards = (custom) => lightness(rgbOf(custom.cards)) > 0.6;
  // ---------- Classic's colors for a Custom theme ----------

  // Is a Custom theme's lightness the other one from the theme it starts from's (light cards on a dark theme, or dark ones on
  // a light theme)? Its icons are its choice, or gray when it keeps the theme's but is flipped (the theme's icons are
  // made for its own cards).
  const SLATE = [15, 23, 42];
  const flipped = (custom) => lightCards(custom) !== LIGHT_THEMES.includes(custom.base);
  const iconsFor = (custom) => (custom.icons === "theme" && flipped(custom) ? "gray" : custom.icons);
  // Costs, gains, placeholders, and Delete's words for light cards (Professional's) and for dark ones (Prismal's)
  const CLASSIC_LIGHT_SHADES = {
    "--NEGATIVE_TEXT": "#b91c1c", "--POSITIVE_TEXT": "#047857", "--ZERO_TEXT": "#94a3b8", "--PLACEHOLDER_TEXT": "#9a4708", "--DANGER_TEXT": "#b91c1c",
    "--YELLOW_RGB": "202, 138, 4", "--PLACEHOLDER_COLOR": "rgba(100, 116, 139, 0.7)",
    "--NEGATIVE_DAY_FILL": "linear-gradient(180deg, #fee2e2, #fff1f2)", "--NEGATIVE_DAY_SOLID": "linear-gradient(180deg, #fee2e2, #fff1f2)",
    "--NEGATIVE_DAY_EDGE": "rgba(220, 38, 38, 0.55)", "--NEGATIVE_GLOW_FILL": "linear-gradient(rgba(220, 38, 38, 0.1), rgba(220, 38, 38, 0.1))"
  };
  const CLASSIC_DARK_SHADES = {
    "--NEGATIVE_TEXT": "#ff8a95", "--NEGATIVE_ON_RED": "#ffb0b9", "--POSITIVE_TEXT": "#5ee39a", "--ZERO_TEXT": "#6f7396", "--PLACEHOLDER_TEXT": "#ffd447", "--DANGER_TEXT": "#d98a94",
    "--YELLOW_RGB": "255, 205, 40", "--PLACEHOLDER_COLOR": "rgba(90, 90, 90, 0.5)",
    "--NEGATIVE_DAY_FILL": "linear-gradient(180deg, rgba(122, 14, 48, 0.68) 0%, rgba(122, 14, 48, 0) 50%)",
    "--NEGATIVE_DAY_SOLID": "linear-gradient(180deg, rgb(112, 12, 44), rgb(42, 6, 24))", "--NEGATIVE_DAY_EDGE": "rgba(255, 80, 100, 0.6)",
    "--NEGATIVE_GLOW_FILL": "radial-gradient(ellipse at center, rgba(255, 70, 90, 0.5) 0%, rgba(200, 20, 50, 0.28) 50%, rgba(90, 0, 30, 0.1) 85%, transparent 100%)"
  };

  // Its tokens (stylesheet.css section 1, and budgetStyle.css's), worked out from its five colors
  function classicTokens(custom) {
    const page = rgbOf(custom.background);
    const card = rgbOf(custom.cards);
    const text = rgbOf(custom.words);
    const glow = rgbOf(custom.glow);
    const pick = rgbOf(custom.chosen);
    const light = lightCards(custom);
    const glowLight = mix(glow, WHITE, 0.4);
    const pickLight = mix(pick, WHITE, 0.45);
    const pickDark = mix(pick, BLACK, 0.35);
    const cardDeep = mix(card, BLACK, light ? 0.04 : 0.35);
    const button = mix(card, light ? WHITE : BLACK, 0.1);
    // (A recommended button is its glow over the card, --GLOW_FILL over --RECOMMENDED_FILL: brightest in its middle, under
    // the glow's halo, and darkest at its ends, where only the fill's 65% is, the right one a little the chosen color.
    // Its words are black or white, whichever reads better where each is hardest to read: black at the darkest spot,
    // white at the lightest.)
    const over = (color, alpha, under) => mix(under, color, alpha);
    const recommendedSpots = [
      over(glow, 0.5, over(mix(glow, pick, 0.15), 0.65, card)),
      over(glow, 0.04, over(glow, 0.65, card)),
      over(glow, 0.04, over(mix(glow, pick, 0.3), 0.65, card))
    ].sort((a, b) => luminance(a) - luminance(b));
    const darkWords = contrast(BLACK, recommendedSpots[0]) > contrast(WHITE, recommendedSpots[recommendedSpots.length - 1]);
    const tokens = {
      "--BASE_COLOR": rgbColor(mix(text, card, 0.12)),
      "--TEXT_BRIGHT": rgbColor(text),
      // (Dim, but still easy to read: a little closer to the words on light cards)
      "--TEXT_DIM": rgbColor(mix(text, card, light ? 0.25 : 0.35)),
      "--TEXT_HOT": rgbColor(light ? mix(text, BLACK, 0.3) : mix(text, WHITE, 0.5)),
      "--PRIMARY_TEXT": darkWords ? "#000000" : "#ffffff",
      "--LINK_LIGHT": rgbColor(pick),
      "--LINK_DARK": rgbColor(pickDark),
      "--GLASS": `linear-gradient(180deg, ${rgba(card, light ? 1 : 0.86)}, ${rgba(cardDeep, light ? 1 : 0.9)})`,
      "--GLASS_BUTTON": rgba(button, light ? 1 : 0.8),
      "--GLASS_LINE": rgba(light ? SLATE : glowLight, light ? 0.14 : 0.26),
      "--GLASS_LINE_BRIGHT": rgba(light ? SLATE : glowLight, light ? 0.26 : 0.48),
      "--GLASS_SHADOW": light ? "0 1px 2px rgba(15, 23, 42, 0.06), 0 4px 14px rgba(15, 23, 42, 0.08)" : "0 10px 28px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.06)",
      "--HOVER_GRADIENT": `linear-gradient(160deg, ${rgba(mix(card, glow, light ? 0.04 : 0.14), 0.98)}, ${rgba(cardDeep, 0.98)})`,
      "--FLOAT_SHADOW": `0 16px 40px rgba(0, 0, 0, ${light ? 0.2 : 0.7}), 0 0 26px ${rgba(glow, 0.28)}`,
      "--GLOW_RGB": rgbText(glow),
      "--GLOW_LIGHT_RGB": rgbText(glowLight),
      "--GLOW_FILL": `radial-gradient(ellipse at center, ${rgba(glow, 0.5)} 0%, ${rgba(glow, 0.26)} 45%, ${rgba(glow, 0.1)} 75%, ${rgba(glow, 0.04)} 100%)`,
      "--GLOW_EDGE": rgba(light ? glow : glowLight, 0.92),
      "--GLOW_SHADOW": `0 0 16px ${rgba(glow, 0.55)}, inset 0 0 12px ${rgba(glow, 0.25)}`,
      "--HOVER_SHADOW": `0 0 12px ${rgba(glow, 0.55)}`,
      "--TITLE_GLOW": light ? "none" : `0 0 14px ${rgba(glow, 0.45)}`,
      "--RECOMMENDED_FILL": `linear-gradient(90deg, ${rgba(glow, 0.65)}, ${rgba(mix(glow, pick, 0.3), 0.65)})`,
      "--PICK_RGB": rgbText(pick),
      "--PICK_EDGE": rgbColor(mix(pick, WHITE, 0.15)),
      "--PICK_FILL": `radial-gradient(ellipse at center, ${rgba(pickLight, 0.42)} 0%, ${rgba(pick, 0.22)} 50%, ${rgba(pickDark, 0.08)} 85%, transparent 100%)`,
      "--EDGE_GRADIENT": `linear-gradient(135deg, ${rgbColor(pickDark)} 0%, ${rgbColor(pick)} 55%, ${rgbColor(pickLight)} 100%)`,
      "--SHADOW": `0 0 20px ${rgba(pick, 1)}`,
      "--PICK_SHADOW": `0 0 16px ${rgba(pick, 0.75)}`,
      "--DARK_BUTTON": rgba(mix(card, light ? SLATE : BLACK, light ? 0.06 : 0.6), 0.9),
      "--DAY_FILL": light ? `linear-gradient(180deg, ${rgbColor(card)}, ${rgbColor(cardDeep)})` : `linear-gradient(180deg, ${rgba(mix(card, glow, 0.12), 0.62)} 0%, ${rgba(mix(card, glow, 0.12), 0)} 50%)`,
      "--DAY_SOLID": `linear-gradient(180deg, ${rgbColor(mix(card, glow, light ? 0.03 : 0.1))}, ${rgbColor(cardDeep)})`,
      "--DAY_EDGE": rgba(light ? SLATE : glowLight, light ? 0.14 : 0.24),
      "--LIST_FILL": rgbColor(light ? card : mix(card, BLACK, 0.2)),
      "--BOX_FILL": light ? "#ffffff" : rgba(mix(card, BLACK, 0.6), 0.6),
      "--WELL_RGB": light ? "255, 255, 255" : rgbText(mix(card, BLACK, 0.6)),
      "--INSET_RGB": light ? rgbText(mix(card, SLATE, 0.14)) : "0, 0, 0",
      "--SHADE_RGB": light ? "15, 23, 42" : "0, 0, 0",
      "--HALO_RGB": light ? "255, 255, 255" : "0, 0, 0",
      "--TINT_RGB": light ? "15, 23, 42" : "255, 255, 255",
      "--PANEL_DEEP": rgba(mix(card, glow, light ? 0.08 : 0.25), light ? 1 : 0.7),
      "--PANEL_SOFT": rgba(mix(card, glow, 0.1), light ? 0.4 : 0.35),
      "--PANEL_DARK": rgba(cardDeep, light ? 1 : 0.62),
      "--PANEL_LINE": rgba(light ? SLATE : glowLight, light ? 0.08 : 0.16),
      "--PANEL_BORDER": rgba(light ? SLATE : glowLight, light ? 0.16 : 0.36),
      "--TILE_FILL": `radial-gradient(circle at 50% 40%, ${rgba(glow, 0.35)}, ${rgba(cardDeep, 0.92)})`,
      "--LINE_GRADIENT": `linear-gradient(90deg, transparent, ${rgba(glow, 0.65)} 25%, ${rgba(mix(glow, pick, 0.4), 0.65)} 75%, transparent)`,
      "--BAR_FILL": `linear-gradient(90deg, ${rgbColor(glow)}, ${rgbColor(glowLight)})`,
      // New Entry's ring in the glow's colors (the theme it starts from may have its own), and Quick Budget's bolt the
      // color of its words
      "--RING_FILL": `conic-gradient(from 200deg, ${rgbColor(glow)}, ${rgbColor(glowLight)}, ${rgbColor(mix(glow, pick, 0.35))}, ${rgbColor(glow)})`,
      "--PRIMARY_ICON": darkWords ? "brightness(0) invert(0.08)" : "brightness(0) invert(1)",
      // The page behind the cards (classic.css's Custom: a glow at the top left, darker at the bottom right)
      "--CUSTOM_BG": rgbColor(page),
      "--CUSTOM_BG_GLOW": rgba(glow, light ? 0.1 : 0.22),
      "--CUSTOM_BG_DEEP": rgbColor(mix(page, BLACK, light ? 0.06 : 0.35))
    };
    // Cards lighter or darker than the theme it starts from take costs, gains, placeholders, and Delete's words in shades
    // made for them (a dark theme's are too pale on light cards, and a light theme's too dark on dark ones)
    if (flipped(custom)) Object.assign(tokens, light ? CLASSIC_LIGHT_SHADES : CLASSIC_DARK_SHADES);
    if (custom.font !== "theme") tokens["--FONT"] = CUSTOM_FONTS[custom.font];
    // Gray icons: dark on light cards, light on dark ones; glowing: the same, with the glow around them
    const iconGray = light ? "grayscale(1) brightness(0.32)" : "grayscale(1) brightness(1.7)";
    const icons = iconsFor(custom);
    if (icons === "gray") tokens["--ICON_FILTER"] = iconGray;
    if (icons === "glowing") tokens["--ICON_FILTER"] = `${iconGray} drop-shadow(0 0 6px ${rgba(glow, 0.8)})`;
    return tokens;
  }

  // ---------- Modern's ----------

  // The colors that say something (costs, gains, a day's glows, the graphs' lines) for light cards (Professional's) and for
  // dark ones (Prismal's): a Custom theme takes them by how light its cards are, not by the theme it starts from
  const LIGHT_CARD_SHADES = {
    "--cost": "#83270e", "--gain": "#085130", "--down": "#c8202f", "--up": "#0b7a41", "--low": "#8f0e25", "--meal": "#6c3b00", "--yellow": "#624000",
    "--blue": "#184389", "--pink": "#82155c", "--gold": "#5d4100", "--teal": "#074e4b", "--gray": "#434753",
    "--redGlow": "rgba(255, 70, 100, 0.44)", "--orangeGlow": "rgba(255, 140, 20, 0.62)", "--yellowGlow": "rgba(255, 204, 0, 0.66)",
    "--below": "rgba(150, 18, 50, 0.95)", "--onBelow": "#ffe3e7", "--shade": "rgba(24, 24, 48, 0.5)", "--lift": "0 2px 12px rgba(15, 23, 42, 0.16)",
    "--s1": "#3557d6", "--s2": "#c2571a", "--s3": "#0f8768", "--s4": "#b03fb0", "--s5": "#8a6d00",
    "--TINT_RGB": "15, 23, 42", "--YELLOW_RGB": "98, 64, 0", "--SHADE_RGB": "24, 24, 48"
  };
  const DARK_CARD_SHADES = {
    "--cost": "#ffb3a6", "--gain": "#86ecb8", "--down": "#ff7272", "--up": "#3fdc85", "--low": "#ff9aa5", "--meal": "#ffcf96", "--yellow": "#ffe14a",
    "--blue": "#a9d0ff", "--pink": "#ffa6dc", "--gold": "#ffd98a", "--teal": "#8fe6e0", "--gray": "#d2d2de",
    "--redGlow": "rgba(212, 20, 64, 0.82)", "--orangeGlow": "rgba(255, 132, 20, 0.56)", "--yellowGlow": "rgba(255, 214, 40, 0.58)",
    "--below": "rgba(122, 16, 52, 0.88)", "--onBelow": "#ffc2c9", "--shade": "rgba(3, 2, 20, 0.66)", "--lift": "0 4px 22px rgba(0, 0, 0, 0.45)",
    "--s1": "#5a78f5", "--s2": "#d9702a", "--s3": "#1fa884", "--s4": "#c653c6", "--s5": "#a8891a",
    "--TINT_RGB": "255, 255, 255", "--YELLOW_RGB": "255, 225, 74", "--SHADE_RGB": "0, 0, 0"
  };

  // COLOR a little at a time toward another until it reads on every one of UNDER by at least ENOUGH (or is that other)
  function readableOn(color, toward, under, enough) {
    for (let share = 0; share < 1; share += 0.05) {
      const tried = mix(color, toward, share);
      if (under.every(one => contrast(tried, one) >= enough)) return tried;
    }
    return toward;
  }

  // A Custom theme's colors (tide.css section 1's names, which give the older sheets theirs), worked out from its five
  function customTokens(custom) {
    const card = rgbOf(custom.cards);
    const text = rgbOf(custom.words);
    // (Words sit right on the page as well as on cards, so a page they don't read on goes toward the cards until they do)
    const page = readableOn(rgbOf(custom.background), card, [text], 8);
    const glow = rgbOf(custom.glow);
    const pick = rgbOf(custom.chosen);
    const light = lightCards(custom);
    // What's raised, picked, or chosen is the card with some of the words or the glow in it, never so much that the words
    // stop reading on it
    const raised = mix(card, text, 0.08);
    const picked = readableOn(mix(card, glow, 0.35), card, [text], 4.5);
    const words = readableOn(mix(text, card, 0.12), text, [page, card, raised], 7);
    // (Quieter words and links sit on the page's picture too, which is a little lighter or darker than the page's color)
    const soft = readableOn(readableOn(mix(text, card, 0.3), text, [card, raised, picked], 4.5), text, [page], 6);
    // The recommended button is the glow, its words black or white, whichever reads better (and the glow a little lighter or
    // darker where neither does)
    const ink = contrast(BLACK, glow) > contrast(WHITE, glow) ? [16, 16, 20] : WHITE;
    const act = readableOn(glow, ink === WHITE ? BLACK : WHITE, [ink], 4.6);
    const edge = readableOn(glow, text, [page, card, raised], 4.5);
    const link = readableOn(edge, text, [page], 6);
    const chosen = readableOn(pick, text, [page, card], 3);
    const line = mix(card, text, 0.24);
    const field = mix(card, light ? WHITE : BLACK, light ? 0.6 : 0.4);
    const tokens = {
      ...(light ? LIGHT_CARD_SHADES : DARK_CARD_SHADES),
      "--bg": rgbColor(page),
      "--panel": rgbColor(card),
      "--raised": rgbColor(raised),
      "--field": rgbColor(field),
      "--line": rgbColor(line),
      "--edges": rgbColor(readableOn(mix(card, text, 0.4), text, [page, card, field], 3)),
      "--text": rgbColor(words),
      "--bright": rgbColor(text),
      "--soft": rgbColor(soft),
      "--act": rgbColor(act),
      "--onAct": rgbColor(ink),
      "--link": rgbColor(link),
      "--focus": rgbColor(readableOn(light ? [10, 102, 200] : [70, 200, 255], text, [page, card], 3)),
      "--water": rgba(glow, 0.3),
      "--waterEdge": rgbColor(edge),
      "--deep": rgba(pick, 0.24),
      "--accent": rgbColor(chosen),
      "--icons": rgbColor(custom.icons === "gray" ? soft : edge),
      "--picked": rgbColor(picked),
      "--ring": `conic-gradient(${rgbColor(glow)}, ${rgbColor(mix(glow, WHITE, 0.4))}, ${rgbColor(pick)}, ${rgbColor(glow)})`,
      "--GLOW_RGB": rgbText(edge),
      "--GLOW_LIGHT_RGB": rgbText(edge),
      "--PICK_RGB": rgbText(pick),
      "--HALO_RGB": rgbText(page),
      "--WELL_RGB": rgbText(field),
      "--INSET_RGB": rgbText(light ? raised : field)
    };
    if (custom.icons === "glowing") tokens["--iconGlow"] = `drop-shadow(0 0 5px ${rgba(glow, 0.9)})`;
    if (custom.font !== "theme") tokens["--font"] = CUSTOM_FONTS[custom.font];
    if (custom.corners !== "theme") tokens["--round"] = CUSTOM_CORNERS[custom.corners];
    return tokens;
  }

  // The starfield's look on this page: { name: the theme whose stars it has, colors: lines, ring, and paddles, or null
  // for that theme's own }
  function starLook(custom, base) {
    if (!custom) return { name: base, colors: null };
    const glow = rgbOf(custom.glow);
    const name = custom.stars === "theme" ? custom.base
      : custom.stars === "dots" ? (lightCards(custom) ? "professional" : "dark")
      : CUSTOM_STARS[custom.stars];
    return { name, colors: { link: rgbText(mix(glow, [110, 110, 110], 0.55)), ring: rgbText(mix(glow, WHITE, 0.35)), paddle: rgbText(rgbOf(custom.words)) } };
  }

  // What Settings is showing before it's kept (a theme's name, or a Custom theme), or null
  let previewing = null;
  const CUSTOM_SET = new Set(); // The tokens a Custom theme set on html, taken off when it isn't shown
  let shownLook = { name: "prismal", colors: null };

  // Show this page's theme: its data-theme, a Custom theme's tokens and choices, the browser's color around the page,
  // and the starfield's look
  // The cards' waves (classic.css CARD WAVES): soft waves like the Lowest card's, in four shapes, each in the theme's
  // glow over its chosen color, made here so every theme (a Custom one too) colors them itself. On html, as
  // --CARD_WAVE_1 to --CARD_WAVE_4.
  const CARD_WAVES = [
    { box: "0 0 400 60", paths: ["M0 38 C 70 18, 130 56, 210 34 S 340 12, 400 30 L 400 60 L 0 60 Z", "M0 48 C 90 30, 160 62, 240 44 S 350 30, 400 42 L 400 60 L 0 60 Z"] },
    { box: "0 0 400 60", paths: ["M0 46 C 120 40, 230 20, 400 6 L 400 60 L 0 60 Z", "M0 54 C 150 50, 270 36, 400 26 L 400 60 L 0 60 Z"] },
    { box: "0 0 400 60", paths: ["M0 40 C 40 26, 90 54, 133 40 S 226 26, 266 40 S 360 54, 400 40 L 400 60 L 0 60 Z", "M0 50 C 50 40, 100 62, 150 50 S 250 38, 300 50 S 370 60, 400 52 L 400 60 L 0 60 Z"] },
    { box: "0 0 200 120", paths: ["M200 0 C 172 58, 112 100, 0 120 L 200 120 Z", "M200 42 C 180 82, 138 110, 56 120 L 200 120 Z"] }
  ];
  // The four waves on html, in GLOW over CHOSEN (fainter on light cards), faint enough that words over them stay
  // readable (theme-sweep)
  function setCardWaves(root, glow, chosen, light) {
    const fill = (hex, alpha) => `rgba(${rgbText(rgbOf(hex))}, ${alpha})`;
    const colors = [fill(glow, light ? 0.09 : 0.11), fill(chosen, light ? 0.06 : 0.08)];
    CARD_WAVES.forEach((wave, at) => {
      const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${wave.box}' preserveAspectRatio='none'>${wave.paths.map((path, layer) => `<path d='${path}' fill='${colors[layer]}'/>`).join("")}</svg>`;
      root.style.setProperty(`--CARD_WAVE_${at + 1}`, `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`);
    });
  }

  function applyTheme() {
    const shown = previewing || shownTheme();
    const custom = typeof shown === "object" ? shown : shown === "custom" ? handedLook()?.custom || savedCustom() || tidyCustom(null) : null;
    const base = custom ? custom.base : shown;
    const root = document.documentElement;
    if (base === "prismal") delete root.dataset.theme;
    else root.dataset.theme = base;
    root.classList.toggle("customTheme", !!custom);
    root.classList.toggle("lightCards", custom ? lightCards(custom) : LIGHT_THEMES.includes(base));
    const tokens = custom ? (CLASSIC ? classicTokens(custom) : customTokens(custom)) : {};
    CUSTOM_SET.forEach(name => { if (!(name in tokens)) root.style.removeProperty(name); });
    CUSTOM_SET.clear();
    Object.entries(tokens).forEach(([name, value]) => {
      root.style.setProperty(name, value);
      CUSTOM_SET.add(name);
    });
    if (CLASSIC) {
      const palette = custom || THEME_PALETTES[base] || THEME_PALETTES.prismal;
      setCardWaves(root, palette.glow, palette.chosen, custom ? lightCards(custom) : LIGHT_THEMES.includes(base));
      const choices = { corners: custom ? custom.corners : "theme", icons: custom ? iconsFor(custom) : "theme" };
      for (const [part, choice] of Object.entries(choices)) {
        if (choice !== "theme") root.dataset[part] = choice;
        else delete root.dataset[part];
      }
    }
    root.style.colorScheme = custom ? (lightCards(custom) ? "light" : "dark") : "";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = custom ? custom.background : base === "prismal" ? "#000000" : THEME_PALETTES[base].background;
    shownLook = starLook(custom, base);
    if (window.STARFIELD && typeof window.STARFIELD.setTheme === "function") window.STARFIELD.setTheme(shownLook.name, shownLook.colors);
  }
  lookGiven = readLookGiven();
  // (The login page has no theme of its own: its stylesheet comes only when a look is handed to it)
  if (PAGE === "login" && lookGiven) {
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = window.assetUrl("/themes.css");
    document.head.appendChild(sheet);
  }
  applyTheme();

  window.Themes = {
    list: THEMES,
    palettes: THEME_PALETTES,
    choices: CUSTOM_CHOICES,
    // The one this device keeps, and the one this page shows (Prismal on a page that isn't themed)
    saved: savedTheme,
    shown: shownTheme,
    // The Custom theme this device keeps (null when it has none yet), and one with every part as it should be
    custom: savedCustom,
    tidyCustom,
    // What a link from this page adds to hand on its look ("look=fall", and a Custom theme's parts; "" for Prismal's), and its
    // style ("style=classic")
    lookQuery() {
      const shown = shownTheme();
      const custom = shown === "custom" ? handedLook()?.custom || savedCustom() : null;
      const theme = shown === "prismal" || (shown === "custom" && !custom) ? "" : custom ? `look=custom&custom=${encodeURIComponent(JSON.stringify(custom))}` : `look=${shown}`;
      return [theme, CLASSIC ? "style=classic" : ""].filter(Boolean).join("&");
    },
    // The starfield's look on this page (Starfield Setup.js): { name, colors }
    starLook: () => shownLook,
    // An icon's page, once its check or load answers: the theme its browser last sent the icon (null for none), which it
    // shows when it can't follow that browser's own (see iconPageLook), and keeps for the next time it opens; and the
    // icon's look, whose own theme (if it has one) comes before both
    fromIcon(given, iconLook) {
      this.keepIconOwn(iconLook?.theme);
      if (!ICON_PAGE_KIND || keepsTheme() || sharesBrowser()) return;
      const look = readLook(given);
      try {
        if (look) storage.setItem(ICON_THEME_KEY, JSON.stringify(look));
        else storage.removeItem(ICON_THEME_KEY);
      } catch (e) {}
      applyTheme();
    },
    // An icon's own theme (Quick Icon.js): one tidied ({ theme, custom }, or null when it isn't one), what its page shows
    // without one, and this page's icon's kept here (null: none, so it follows the device's) once the server has it
    readLook,
    iconFollows() {
      const followed = followedLook() || { theme: savedTheme() };
      return followed.theme === "custom" ? { theme: "custom", custom: followed.custom || savedCustom() || tidyCustom(null) } : followed;
    },
    keepIconOwn(given) {
      if (!iconName) return;
      const own = readLook(given);
      const kept = ownThemes();
      if (JSON.stringify(kept[iconName] ?? null) === JSON.stringify(own)) return;
      if (own) kept[iconName] = own;
      else delete kept[iconName];
      try {
        if (Object.keys(kept).length > 0) storage.setItem(OWN_THEMES_KEY, JSON.stringify(kept));
        else storage.removeItem(OWN_THEMES_KEY);
      } catch (e) {}
      applyTheme();
    },
    // Keeps THEME on this device and shows it (false when this browser won't keep it)
    set(theme) {
      if (!THEMES.includes(theme)) return false;
      try {
        if (theme === "prismal") storage.removeItem(THEME_KEY);
        else storage.setItem(THEME_KEY, theme);
      } catch (e) {
        return false;
      }
      previewing = null;
      applyTheme();
      return true;
    },
    // Keeps a Custom theme as this device's without showing it (one changed on another device: Settings Page.js), and
    // forgets this device's (one deleted on another)
    keepCustom(custom) {
      try {
        storage.setItem(CUSTOM_KEY, JSON.stringify(tidyCustom(custom)));
      } catch (e) {}
    },
    forgetCustom() {
      try {
        storage.removeItem(CUSTOM_KEY);
      } catch (e) {}
    },
    // Keeps a Custom theme on this device, and shows it
    saveCustom(custom) {
      try {
        storage.setItem(CUSTOM_KEY, JSON.stringify(tidyCustom(custom)));
        storage.setItem(THEME_KEY, "custom");
      } catch (e) {
        return false;
      }
      previewing = null;
      applyTheme();
      return true;
    },
    // Shows a theme (a name, or a Custom theme) without keeping it, until endPreview
    preview(theme) {
      previewing = theme && typeof theme === "object" ? tidyCustom(theme) : THEMES.includes(theme) ? theme : null;
      applyTheme();
    },
    endPreview() {
      previewing = null;
      applyTheme();
    }
  };

  // Another tab on this device changed the theme or Reduced Motion: this one follows
  window.addEventListener("storage", (event) => {
    if (event.key === THEME_KEY || event.key === CUSTOM_KEY || event.key === OWN_THEMES_KEY) applyTheme();
    if (event.key === STILL_STARS_KEY || event.key === LESS_MOTION_KEY) applyMotion();
  });

  /* ===============================
   *  4) STARFIELD HEAD START
   * =============================== */
  // The starfield's engine (a worker running Active Starfield.js) and its star image start loading now, while
  // the page itself is still loading, instead of after it: Starfield Setup.js picks them both up, so the stars
  // are drawn as soon as the page shows instead of a moment later. Not when the device asks for reduced motion
  // (there's no starfield then), or in a browser that can't hand the canvas to a worker (Setup draws on the page).
  // (Settings' Reduced Motion switch for the starfield doesn't stop it from starting: it draws the stars once, and they
  // hold still.)
  if (!deviceAsksLessMotion() && typeof Worker === "function" && window.HTMLCanvasElement && "transferControlToOffscreen" in HTMLCanvasElement.prototype) {
    try {
      window.STARFIELD_HEAD_START = {
        worker: new Worker(window.assetUrl("/Javascript/Active Starfield.js")),
        // The star image, decoded and ready to hand over (null if it couldn't be: the engine fetches it then)
        starImage: typeof createImageBitmap === "function"
          ? fetch(window.assetUrl("/Resources/Star.webp"))
              .then(response => (response.ok ? response.blob() : null))
              .then(blob => (blob ? createImageBitmap(blob) : null))
              .catch(() => null)
          : Promise.resolve(null)
      };
    } catch (e) {
      window.STARFIELD_HEAD_START = null;
    }
  }

  /* ===============================
   *  5) CSS mode flip
   * =============================== */
  document.documentElement.classList.add(PAGE === "home" ? "homeJs" : "otherJs");

  // Which way this page slides in. A link or button of the site's that opened it left a note for this tab (Layout.js
  // slideWay): the page slides in the way the last one slid out, from the right, the left, or the top, or (from another
  // page with the same frame) the frame is already in place and only the rest slides in: what's between Modern's bar and
  // dock, or what's under Classic's tabs. Layout.js takes the class off once it's in. Anything else (Back, Forward, a
  // reload, or a link from somewhere else) slides it up into view.
  const SLIDE_CLASSES = { left: "fromRight", right: "fromLeft", down: "fromTop",
    ...(CLASSIC ? { tab: "tabSlide" } : { frameLeft: "frameSlide dockStays fromRight", frameRight: "frameSlide dockStays fromLeft" }) };
  let slide = null;
  try {
    slide = JSON.parse(sessionStorage.getItem("prismal_slide") || "null");
    sessionStorage.removeItem("prismal_slide");
  } catch (e) {}
  let navigationType = "navigate";
  try { navigationType = performance.getEntriesByType("navigation")[0].type; } catch (e) {}
  const slideClass = slide && slide.page === PAGE && navigationType === "navigate" && Math.abs(Date.now() - slide.at) < 30000 && SLIDE_CLASSES[slide.way];
  const inFrame = !!slideClass && /^(tab|frame)/.test(slide.way);
  if (slideClass && !(inFrame && (FRONT_PAGE || (CLASSIC && !TAB_PAGES.includes(PAGE))))) document.documentElement.classList.add(...slideClass.split(" "));
  // On Classic's tabs, the top card slides in first and the cards under it follow (classic.css section 1)
  if (CLASSIC && TAB_PAGES.includes(PAGE) && !FRONT_PAGE && !window.lessMotion()) document.documentElement.classList.add("cardsFollow");

  /* ===============================
   *  6) Append page scripts at END
   * =============================== */
  // Starfield Setup goes first, so the stars start right away (Boot.js has already started its worker, see
  // above), and it has to come before Keyboard and Layout, which use window.STARFIELD. Limits next: every limit,
  // which the scripts after it name theirs from. Then Icons (the line drawings), and Sprites, so the emoji's images (the
  // entry types, and In Bank, Gains, Costs, and Transfers) are in before the page slides in. Moves is the small animations
  // the scripts after it use. The style's frame goes just before Layout, which asks it how pages slide and where their tabs
  // go (Classic's is in already: section 2b). Sounds plays the site's sound effects and music.
  // STYLE_SCRIPTS: the ones only this style has. Its frame; how the weeks look (before Process Budget.js, which wires
  // them); and a day's cell and the day that's open (after it).
  const STYLE_SCRIPTS = CLASSIC
    ? { frame: [], weeks: [], days: ["/Javascript/Classic Days.js"] }
    : { frame: ["/Javascript/Dock.js"], weeks: ["/Javascript/Calendar Look.js"], days: ["/Javascript/Open Day.js"] };
  const GLOBAL_SCRIPTS = [
    "/Javascript/Starfield Setup.js",
    "/Javascript/Limits.js",
    "/Javascript/Icons.js",
    "/Javascript/Sprites.js",
    "/Javascript/Moves.js",
    ...STYLE_SCRIPTS.frame,
    "/Javascript/Layout.js",
    "/Javascript/Sounds.js",
    "/Javascript/Keyboard Starfield.js",
    "/Javascript/Analytics.js"
  ];

  // Quick Budget, Quick Calendar, and Quick Lists borrow the budget helpers and forms without loading a budget (see Quick
  // Entry.js, Quick Calendar.js, and Quick Lists.js)
  const BUDGET_PAGES = ["home", "menu", "recurring", "recipes", "lists", "accounts", "spreadsheets", "calculator", "payments", "logs", "business", "taxes", "bob", "settings", "snapshot", "quick", "quickcal", "quicklists"];

  // The script that draws each budget page (the menu data pages share Budget Pages.js)
  const PAGE_SCRIPTS = {
    home: "/Javascript/Calendar Page.js",
    settings: "/Javascript/Settings Page.js",
    snapshot: "/Javascript/Snapshot Page.js",
    spreadsheets: "/Javascript/Spreadsheets Page.js",
    bob: "/Javascript/Bob Page.js",
    quick: "/Javascript/Quick Entry.js",
    quickcal: "/Javascript/Quick Calendar.js",
    quicklists: "/Javascript/Quick Lists.js",
    recipes: "/Javascript/Recipes Page.js",
    lists: "/Javascript/Lists.js",
    taxes: "/Javascript/Taxes.js"
  };

  // Add a script at the end of the page, at its fingerprinted address (they run in the order they're added)
  function appendScript(src){
    const s = document.createElement("script");
    s.src = window.assetUrl(src);
    s.async = false;
    document.body.appendChild(s);
  }

  // The scripts a page needs, in order: the shared ones, sign-in, then the budget and the page's own
  function scriptsFor(page, signedIn){
    const frontPage = page === "home" && !signedIn;
    // (A Snapshot icon's page: this page, opened with its key)
    const keyed = page === "snapshot" && page === PAGE && !!SNAPSHOT_KEY;
    const isPublic = frontPage || PUBLIC_PAGES.includes(page) || keyed;
    // Quick Budget's, Quick Calendar's, Quick Lists', and Snapshot icons' links carry their keys, so those pages never load
    // analytics
    const keyPage = page === "quick" || page === "quickcal" || page === "quicklists" || keyed;
    // (Nor does the Taxes page, so nothing about anyone's taxes is ever in an analytics event)
    const scripts = GLOBAL_SCRIPTS.filter(src => !(keyPage || page === "taxes") || !src.endsWith("/Analytics.js"));

    // Passkeys (Face ID, Touch ID, Windows Hello): signing in on the login page, managing them in Settings
    if (page === "login" || page === "settings") {
      scripts.push("/Javascript/Passkeys.js");
    }
    if (page === "login") {
      scripts.push("/Javascript/Dates.js"); // The birth date's box and its calendar
      scripts.push("/Javascript/Login.js");
    }
    else if (!isPublic) {
      scripts.push("/Javascript/Session.js"); // Sends signed-out visitors to login, so public pages skip it
      // Which budget the page opens, and the budget picker over the header's buttons (before Process Budget, which asks
      // it which budget to load)
      scripts.push("/Javascript/Budgets.js");
    }
    if (page === "notfound") {
      scripts.push("/Javascript/Debug.js");
    }
    // Every page that shows budget data loads + saves it through Process Budget,
    // then draws itself: the calendar page, settings, or the menu data pages (the front page shows none)
    if (BUDGET_PAGES.includes(page) && !frontPage) {
      scripts.push("/Javascript/Dates.js"); // Days stored, shown, typed, and picked (Process Budget.js uses it)
      scripts.push(...STYLE_SCRIPTS.weeks.filter(() => page === "home" || page === "quickcal"));
      scripts.push("/Javascript/Process Budget.js");
      scripts.push(...STYLE_SCRIPTS.days);
      scripts.push("/Javascript/Help.js"); // What the ? beside things opens (before the scripts that draw them)
      scripts.push("/Javascript/Budget UI.js");
      // The budget's recipes, Pantry, and meals: every signed-in budget page (a meal's day uses the Pantry, and the
      // reminders' plan counts them), and the Quick Calendar page, which shows the Meals fractal
      if (!keyPage || page === "quickcal") scripts.push("/Javascript/Kitchen.js");
      // Connected spreadsheets' reading (Quick Budget and Quick Calendar never read them)
      if (!keyPage) scripts.push("/Javascript/Spreadsheets.js");
      // Connected calendars' reading and pay, on the pages that keep them up to date, and the Quick Calendar page, which reads
      // its budget's linked Calendar Fractals with it
      // (The Taxes page uses its state tax tables for an estimate)
      if (page === "home" || page === "spreadsheets" || page === "quickcal" || page === "taxes") scripts.push("/Javascript/Calendars.js");
      // Search (Home's): before the page script, which opens it
      if (page === "home") scripts.push("/Javascript/Budget Search.js");
      // On standby: Home's Upload The Old Spreadsheet button (Sheet Upload.js, in Business Mode), which brings a budget
      // kept in the older Google Sheets version (downloaded as .xlsx) into the open budget. It did that job and is put
      // away, not deleted: leave it here in case it's needed again, and bring the button back by putting this line back.
      // if (page === "home") scripts.push("/Javascript/Sheet Upload.js");
      // The Holidays fractal's days, where linked fractals show (before Fractals.js, which shows them)
      if (page === "home" || page === "spreadsheets" || page === "quickcal") scripts.push("/Javascript/Holidays.js");
      // The calendar (Calendar Fractals and their entries): Home shows it, the Budgets, Calendars & Spreadsheets page
      // manages it (and its links), Settings counts its icons, the Quick Calendar page is it, Snapshot can show its
      // entries, Recurring lists its repeating ones, and the Kitchen tab's Undo takes back changes to them, like Home's
      if (page === "home" || page === "spreadsheets" || page === "settings" || page === "quickcal" || page === "snapshot" || page === "recurring" || page === "recipes") scripts.push("/Javascript/Fractals.js");
      // The kitchen's windows (a recipe, a meal, New Entry's Meal): where recipes and meals are added and changed
      if (page === "home" || page === "recipes" || page === "recurring" || page === "quickcal") scripts.push("/Javascript/Kitchen UI.js");
      // Groceries scanned into the Pantry by their barcodes (the reader itself is only downloaded once the camera opens)
      if (page === "recipes") scripts.push("/Javascript/Barcodes.js", "/Javascript/Scan.js");
      // Home screen icons' looks: the window for the picture when Home, Snapshot, or the Lists page makes one, and
      // Customize on each icon's own page (its theme)
      if (page === "home" || page === "quick" || page === "quickcal" || page === "quicklists" || page === "snapshot" || page === "lists") scripts.push("/Javascript/Quick Icon.js");
      // The line graphs (Bob's page, the Accrual Calculator, and Snapshot)
      if (page === "bob" || page === "payments" || page === "calculator" || page === "snapshot") scripts.push("/Javascript/Line Graph.js");
      // Push notifications on this device: Settings turns them on and off, and Home asks once after a sign-in
      if (page === "home" || page === "settings") scripts.push("/Javascript/Notifications.js");
      // Bob's page works out his warnings for Home too (Calendar Page.js renderBobWarnings), and his page borrows the menu data
      // pages' tables, New Row, and Edit for the tracker in his Data card (the Kitchen tab, for the Pantry and its foods).
      // Snapshot draws its cards with both.
      if (page === "home" || page === "snapshot") scripts.push("/Javascript/Bob Page.js");
      if (page === "bob") scripts.push("/Javascript/Ask Bob.js");
      if (page === "bob" || page === "snapshot" || page === "recipes") scripts.push("/Javascript/Budget Pages.js");
      // The Lists page's windows and its card on Recurring (after Budget Pages.js, which draws the rest of that page)
      if (page === "recurring") scripts.push("/Javascript/Budget Pages.js", "/Javascript/Lists.js");
      // (Snapshot's List cards show the Shopping list's kitchen foods with it, on a signed-in page: an icon's reads no lists)
      if (page === "snapshot" && !keyed) scripts.push("/Javascript/Lists.js");
      // (A Quick Lists icon's page draws and changes its lists with it)
      if (page === "quicklists") scripts.push("/Javascript/Lists.js");
      if (page !== "recurring" && page !== "menu") scripts.push(PAGE_SCRIPTS[page] || "/Javascript/Budget Pages.js");
      // The Budgets, Calendars & Spreadsheets page's calendars
      if (page === "spreadsheets") scripts.push("/Javascript/Calendars Page.js");
      // What the buttons around the page do: New Entry, Undo, and Modern's Search and count of changes
      if (!isPublic) scripts.push("/Javascript/Frame.js");
    }
    return scripts;
  }

  // Another page's scripts, at their fingerprinted addresses: Layout.js loads them early, while this page slides out
  window.pageScripts = function pageScripts(page){
    let signedIn = false;
    try { signedIn = !!storage.getItem("prismal_jwt"); } catch (e) {}
    return scriptsFor(page, signedIn).map(window.assetUrl);
  };

  // This page's scripts
  function loadPageScripts(){
    // (With the dock's own tabs, two are in already: section 2b)
    scriptsFor(PAGE, isLoggedIn).filter(src => !(OWN_DOCK && OWN_DOCK_SCRIPTS.includes(src))).forEach(appendScript);
  }

  /* ===============================
   *  7) Add version badge
   * =============================== */
  function addVersionBadge(){
    if (document.getElementById("versionBadge")) return;
    const badge = document.createElement("div");
    badge.id = "versionBadge";
    badge.textContent = `v${SITE_VERSION}`;
    document.body.appendChild(badge);
  }

  /* ===============================
   *  8) Init
   * =============================== */
  function onDOMReady(fn) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", fn, { once: true });
    } else {
      fn();
    }
  }

  onDOMReady(() => {
    if (forwarded || !document.body) return;
    // The page holds still until it has slid in (Layout.js gives scrolling back)
    const CONTAINER = document.getElementById("transitionContainer");
    if (CONTAINER) {
      document.documentElement.style.overflowY = "hidden";
      document.body.style.overflowY = "hidden";
      CONTAINER.style.overflowY = "visible";
    }

    loadPageScripts();
    addVersionBadge();
    applyTheme(); // (Its color for the browser's bar: the page's <meta> is in now)
  });
})();
