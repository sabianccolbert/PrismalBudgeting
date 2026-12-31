// Ask Bob: the first card on Bob's page (menu/bob.html #askBob), where someone asks him in their own words, or searches
// their entries. What he says comes from his tools (Bob Tools/), and which tool a question is for from his sentence model
// (Bob/Worker.js, in a thread of its own). Nothing here changes the budget by itself: Add To My Recipes opens the kitchen's
// own window, and what's saved there is the person's change (see KEEPING A RECIPE). Only three things send anything: Suggest
// This, Share A Recipe, and Help Bob Learn, once it's been answered (see LEARNING and SENDING).
//
// A message, step by step:
//   1. hear()     which tool it's for, and the details in it (Bob/Matcher.js's conversation): in the worker, or before his
//                 download is here (or when he can't run), by its words alone on this page
//   2. told()     what that calls for: a tool's answer, "Did you mean ...?", or his last answer again with a detail changed
//   3. answer()   the tool runs, with what Bob/Ready.js brings it, and gives { understood, text, cards, offers, ... }
//                 (Bob/Budget.js says each)
//   4. drawTurn() what it said, as a turn of the conversation
// The conversation is this tab's: its last KEPT_TURNS turns are kept in sessionStorage, for each budget by itself, until the
// tab closes or the account signs out (Layout.js clearTabData).
//
// A turn is { said (what the person asked), blocks: [...] }, and a block is one of these, as kept:
//   { kind: "answer", way, tool, asked, near, sure, section, ...what the tool gave }   (right: what they said of it, and taught: they
//                                                                                      picked it for one like this before)
//   { kind: "choices", lead, asked, ways, details, none, unsure }                      (closed: none of them was it)
//   { kind: "search", words, count, spent, got, some, note }
//   { kind: "parts", parts }                                                           the rest of what one message asked
//   { kind: "note", text, retry }

(() => {
  "use strict";

  const card = document.getElementById("askBob");
  if (window.PAGE !== "bob" || !card) return;

  // =====================================================================
  // #region SETUP
  // =====================================================================

  const KEPT_TURNS = 12;
  const KEPT_KEY = "prismal_ask_bob_"; // And the budget's id (Layout.js clears them)
  const DOWNLOAD_MB = 28; // His whole download, as it's said (site-tests/ask-bob-ui.mjs adds the files up)
  const SHOWN_ROWS = 5; // A search card's entries, and a list's before Show All
  const LONGEST = LIMITS.suggestion;

  // What he's made of: Bob/Worker.js says what each is
  const PACK = "/vendor/ask-bob", TOOLS = "/Javascript/Bob Tools", BOB = "/Javascript/Bob";
  const FILES = {
    model: `${PACK}/model.onnx.gz`, words: `${PACK}/words.txt.gz`, engine: `${PACK}/ort.wasm.bundle.min.js`, runtime: `${PACK}/ort-wasm-simd-threaded.wasm.gz`,
    listener: `${BOB}/Listen.js`, matcher: `${BOB}/Matcher.js`, details: `${BOB}/Details.js`, points: `${TOOLS}/points.bin`, layer: `${TOOLS}/layer.bin`,
    reader: `${BOB}/Reader.js`, passages: `${TOOLS}/passages.json`, meanings: `${TOOLS}/passages.bin`, reading: `${TOOLS}/reading.bin`
  };
  const DOWNLOADS = "prismal-bob"; // The Cache Storage Worker.js keeps them in

  const CRISIS = "About Bob/Crisis", ABLE = "About Bob/What can you do";
  // What to call a way of asking on a button, where its own name wouldn't say it
  const NAMES = {
    "Home/Coming up": "What's Coming Up", "Home/Compare": "Compare Two Times", "Home/Biggest": "The Biggest Ones", "Home/Usual spending": "What's Usual", "Bob/Bob's tips": "A Check-Up", "Bob/Tracker": "The Tracker", "Equity/Equity": "An Account's Balance",
    "Accrual Calculator/Gems": "Your Gems", "Business/Business": "How The Business Did", "How It Works/Site words": "One Of The Site's Words", "How It Works/Site trouble": "Something Isn't Working", "Recurring Entries/Recurring": "Your Recurring Entries",
    "Can't do/Change something": "Changing Something", "Can't do/Advice": "Help Deciding", "Can't do/Do my taxes": "Doing Your Taxes", "About Bob/What can you do": "What I Can Do", "About Bob/Who is Bob": "Who I Am", "About Bob/Ideas": "Sharing An Idea",
    "Lists/List items": "What's On A List", "Recipes/Pantry": "What's In The Pantry", "Recipes/How to make": "How To Make Something", "Recipes/Meals": "The Meals Planned", "Money basics/Calculator": "Some Math", "Money basics/Growth": "What It Grows To", "Page guides/Changing an icon": "Changing A Home Screen Icon"
  };
  // And what to say of it under its name, where the index's own words aren't for the person
  const DOES = {
    "Can't do/Change something": "How to add, change, or delete something yourself.", "Can't do/Advice": "What I can look up to help you decide.", "Can't do/Do my taxes": "What I can do for your taxes, since I can't file them.",
    "About Bob/What can you do": "What you can ask me.", "About Bob/Who is Bob": "What I am, how I work, and what I see and keep.", "About Bob/Ideas": "How to send us an idea for the site, or for me."
  };
  const UNOFFERED = /^(Can't do\/(Off topic|Other languages)|About Bob\/(Hello and thanks|Never mind|That's wrong|Crisis))$/; // Never a button
  const nameOf = (way) => NAMES[way] || (way.split("/")[1] || way).replace(/(^|[\s(&-])\p{Ll}/gu, letter => letter.toUpperCase());

  // Where a card of an answer is from: the page or part that has more
  const CARD_PAGES = [
    [/^(home|calendar)\./, "home"], [/^(recurring\.|graph\.(recurring|bills)$)/, "recurring"], [/^(equity\.|graph\.equity$)/, "accounts"], [/^graph\.gem$/, "payments"], [/^lists\./, "lists"],
    [/^(bob\.goal|graph\.goals)$/, "Goals", "?card=goals"], [/^(bob\.wavelength|graph\.wavelengths?)$/, "Wavelength Planning", "#purposesCard"], [/^(tracker\.row|graph\.tracker)$/, "Bills And The Tracker", "#billsCard"],
    [/^graph\.inBank$/, "In Bank And Equity", "#balancesCard"], [/^graph\.(spent|paydays|purchases|catchups)$/, "Paydays And Spending", "#spendingCard"], [/^graph\.spectrum$/, "Spectrum Graph", "#spectrumCard"], [/^bob\.highlights$/, "Bob's Highlights", "#bobTop"]
  ];
  const BOB_PAGE = PAGE_INFO.bob.href;

  const el = (tag, className = "", text = "") => BudgetUI.element(tag, className, text);
  function button(text, press, className = "") {
    const made = el("button", `budgetButton ${className}`.trim(), text);
    made.type = "button";
    made.addEventListener("click", () => press(made));
    return made;
  }
  const talk = card.querySelector("#askTalk"), form = card.querySelector("#askForm"), box = card.querySelector("#askBox"), setup = card.querySelector("#askSetup");
  const sendButton = card.querySelector("#askSend"), searchButton = card.querySelector("#askSearch"), newer = card.querySelector("#askNewer");

  // His other files, the first time any of them is needed: the index, and what reads a question and the budget
  let parts = null;
  const files = () => (parts ||= Promise.all([
    fetch(assetUrl(`${TOOLS}/index.json`)).then(answer => { if (!answer.ok) throw new Error("Bob's index didn't come"); return answer.json(); }),
    ...["Matcher", "Details", "Listen", "Budget", "Pages", "Ready"].map(name => import(assetUrl(`${BOB}/${name}.js`)))
  ]).then(([index, matcher, details, listener, budget, pages, ready]) => ({ index, matcher, details, listener, budget, pages, ready })).catch(error => { parts = null; throw error; }));
  // What the tools read, a new one for each question
  const reader = ({ matcher, budget, pages }) => pages.pagesReader(budget.budgetReader(matcher), matcher);
  // What finding the details in a question needs to know of the budget
  async function known(made) {
    return { ...reader(made).known(), holidays: await made.ready.holidays(`${today.getFullYear() - 8}-01-01`, `${today.getFullYear() + 12}-12-31`) };
  }

  let turns = []; // The conversation, oldest first
  let busy = false; // He's answering

  //#endregion

  // =====================================================================
  // #region BOB HIMSELF
  // =====================================================================
  // His download is asked for once, with its size. After that he's started when someone first goes to the box each visit, so
  // he's ready by the time they've typed. Until he is, a question waits for him, but one asked with no download on the device
  // is heard by its words alone (alone).

  let worker = null;
  let state = "unknown"; // unknown, needed, downloading, starting, ready, failed, or old (a browser he can't run in)
  let toldBudget = ""; // The budget he was told about, by its day and its changes
  let changes = 0;
  let asked = 0;
  const waiting = new Map(); // Each message still to be answered, by its id

  const canRun = () => !!(window.Worker && window.WebAssembly && window.DecompressionStream && window.caches && window.crypto?.subtle);

  // Whether his model is on this device (the small files beside it come by themselves when they change)
  async function downloaded() {
    try {
      const kept = await caches.open(DOWNLOADS);
      return (await Promise.all([FILES.model, FILES.runtime].map(file => kept.match(assetUrl(file))))).every(Boolean);
    } catch {
      return false;
    }
  }

  async function lookForBob() {
    if (!canRun()) return showState("old");
    // (Drawn at once for someone new to him, who hasn't answered what's asked with his download: on a slow phone the look
    // takes long enough for the page to slide in first, and what he still needs would push the box down from under a finger)
    if (helps() === undefined) showState("needed");
    const found = (await downloaded()) ? "waiting" : "needed";
    if (/^(unknown|needed)$/.test(state) && state !== found) showState(found);
  }

  // He starts (and downloads what isn't here)
  let starting = null; // (A question asked just now waits for it, then for him)
  const startBob = (options) => (starting = begin(options));
  async function begin({ again = false } = {}) {
    if (worker && !again) return;
    showState("starting");
    let made;
    try {
      if (!(await window.workspaceReady)) return;
      made = await files();
    } catch {
      return failed("the files he needs didn't come");
    }
    if (worker) return;
    const mine = worker = new Worker(assetUrl(`${BOB}/Worker.js`), { type: "module" });
    mine.onerror = (event) => { event.preventDefault(); if (worker === mine) failed("one of his files didn't load"); };
    mine.onmessage = ({ data }) => { if (worker === mine) heardFrom(data, again); };
    mine.postMessage({ files: Object.fromEntries(Object.entries(FILES).map(([name, file]) => [name, assetUrl(file)])), index: made.index });
    await tellBudget(made);
    worker?.postMessage({ lessons: lessonsOf(made) });
  }

  async function heardFrom(data, again) {
    lastHeard = performance.now();
    if (data.kind === "fetching") return; // (What he reads is on its way)
    if (data.kind === "downloading") return showState("downloading", data);
    if (data.kind === "starting") return showState("starting");
    if (data.kind === "ready") return showState("ready");
    if (data.kind === "blocked") {
      // (The browser may have kept his file from before the site's rules for it changed: it's fetched again, once)
      stopBob();
      if (again) return showState("old");
      await fetch(assetUrl(`${BOB}/Worker.js`), { cache: "reload" }).catch(() => {});
      return startBob({ again: true });
    }
    if (data.kind === "failed") return failed(data.why);
    waiting.get(data.id)?.(data.kind === "unread" ? null : data);
    waiting.delete(data.id);
  }

  function stopBob() {
    worker?.terminate();
    worker = null;
    toldBudget = "";
    for (const done of waiting.values()) done(null);
    waiting.clear();
  }

  function failed(why) {
    console.warn(`Ask Bob couldn't start: ${why}`);
    stopBob();
    showState("failed");
  }

  // A message to him, and his answer (null when he couldn't). If he's ready and then says nothing at all for this long (a
  // phone short of memory can stop him without a word), he's stopped, so the card doesn't wait for good
  const SILENT_MS = 30000;
  let lastHeard = 0; // When he last said anything
  function tell(message) {
    if (!worker) return Promise.resolve(null);
    const id = ++asked, mine = worker, sent = performance.now();
    return new Promise(done => {
      const watch = (silent) => setTimeout(() => {
        if (!waiting.has(id) || worker !== mine) return;
        const still = state === "ready" && performance.now() - Math.max(sent, lastHeard) >= SILENT_MS;
        if (still && silent) return failed("he stopped answering");
        watch(still); // (Twice in a row: a page that was asleep gives him a moment more)
      }, silent ? SILENT_MS / 6 : SILENT_MS);
      waiting.set(id, done);
      watch(false);
      worker.postMessage({ id, ...message });
    });
  }

  // The budget as it is now, for the names and days in a question
  async function tellBudget(made) {
    const now = `${formatToYMD(today)} ${changes}`;
    if (toldBudget === now) return;
    toldBudget = now;
    const budget = await known(made);
    worker?.postMessage({ budget });
    alone?.know(budget);
  }
  document.addEventListener("budget:updated", () => { changes++; });

  // Hearing by the words alone, on this page
  let alone = null;
  async function byWords(made) {
    if (!alone) {
      alone = made.matcher.conversation(made.details, made.listener, { index: made.index, meaning: () => null });
      alone.know(await known(made));
    }
    return alone;
  }

  async function hear(made, question, before) {
    await looked;
    if (state === "waiting") startBob();
    await starting;
    if (worker) {
      await tellBudget(made);
      const heard = await tell({ question, before });
      if (heard) return heard;
    }
    return { ...await (await byWords(made)).hear(question, before), byWords: true };
  }
  const read = async (made, text, ways) => (worker && (await tell({ details: text, ways }))?.details) || (await byWords(made)).read(text, ways);
  const follow = async (made, last, said, way) => (worker && await tell({ follow: said, last, way })) || (await byWords(made)).follow(last, said, way);
  // What the site's pages say about a question, and the parts of them nearest it (null: he can't say)
  const pagesOn = async (question) => (worker ? tell({ read: question }) : null);
  const placesOn = async (question, page) => (worker ? (await tell({ place: question, page }))?.places || [] : []);

  // What the card says about his download, over the box
  function showState(now, { got = 0, whole = 0 } = {}) {
    if (now === "downloading" && state === "downloading") {
      const all = Math.max(got, whole || DOWNLOAD_MB * 1e6); // (Not every connection says how big a file is)
      setup.querySelector("progress").value = got / all;
      setup.querySelector(".askSetupNote").textContent = `${mb(got)} of ${mb(all)} MB`;
      return;
    }
    const was = state;
    state = now;
    card.dataset.bob = now;
    showHelps();
    // (Starting from what's kept here takes a moment, and says nothing unless a question is waiting)
    const says = {
      needed: ["First, I need a one-time download, so I can understand questions in your own words. It stays on this device, and I work out what you mean right here.", button(`Download (${DOWNLOAD_MB} MB)`, () => { box.focus({ preventScroll: true }); if (helps() === undefined) setHelps(setup.querySelector(".askHelps input").checked); startBob(); }, "primary"), "Until then, Search works, and I go by a question's words alone."],
      downloading: ["Downloading what I need. You can keep using this page.", el("progress"), ""],
      failed: ["I couldn't get ready. Check your connection, then try again.", button("Try Again", () => startBob(), "primary"), "Until then, Search works, and I go by a question's words alone."],
      old: ["This browser can't run the part of me that understands whole questions. Updating it may help.", null, "Search works, and I go by a question's words alone."]
    }[now];
    if (was === "downloading" && now === "starting") return void (setup.querySelector(".askSetupNote").textContent = "Almost ready...");
    setup.hidden = !says;
    if (!says) return void setup.replaceChildren();
    const [text, control, note] = says;
    if (control?.localName === "progress") {
      control.max = 1;
      control.value = 0;
      control.setAttribute("aria-label", "Bob's download");
    }
    setup.replaceChildren(el("p", "", text), ...(now === "needed" && helps() === undefined ? [helpsPart(startsOn())] : []), ...(control ? [control] : []), el("p", "askSetupNote askSmall", note));
  }
  const mb = (bytes) => (bytes / 1e6).toFixed(1);

  //#endregion

  // =====================================================================
  // #region ANSWERING
  // =====================================================================

  // His last answer, for a follow-up, and what's still open: { last, waits, buttons, choices, unsure }
  function where() {
    const blocks = turns.flatMap(turn => turn.blocks), last = blocks.filter(one => (one.kind === "answer" && one.way !== CRISIS) || one.kind === "search").pop() || null;
    const open = turns[turns.length - 1]?.blocks.at(-1), choices = open?.kind === "choices" && !open.closed ? open : null;
    const unsure = open?.kind === "answer" && open.sure === false && open.right === undefined ? open : null;
    return { last, choices, unsure, waits: !!(choices || unsure || open?.ask), buttons: choices ? choices.ways.map(nameOf) : unsure ? ["Yes", "No"] : [] };
  }

  // A message from the box
  async function ask(said) {
    if (busy || !said) return;
    const before = where();
    await turn(said, async (blocks, made) => {
      const heard = await hear(made, said, { waits: before.waits, buttons: before.buttons, after: before.last?.way || "" });
      await told(blocks, made, heard, before, said);
    });
  }

  // A turn of the conversation: what was asked, then what fill() puts in it
  async function turn(said, fill) {
    busy = true;
    const one = { said, blocks: [] };
    turns.push(one);
    if (turns.length > KEPT_TURNS) turns.splice(0, turns.length - KEPT_TURNS).forEach(putAway);
    showTurn(one, { waits: true });
    try {
      await fill(one.blocks, await files());
    } catch (error) {
      console.error(error);
      one.blocks.push({ kind: "note", text: [navigator.onLine === false ? "I can't reach the part of me that answers that while you're offline." : "Something went wrong on my side, and I couldn't answer that."], retry: said });
    }
    busy = false;
    if (one.blocks.some(block => block.fresh)) {
      turns.filter(old => old !== one).forEach(putAway);
      turns = [one];
    }
    showTurn(one);
    keep();
    return one;
  }

  // What a message calls for (heard: Matcher.js's conversation)
  async function told(blocks, made, heard, { last, choices, unsure }, said) {
    // (The crisis line first, whatever else it asks. After it, only an answer he's sure of: a wrong guess has no place there)
    if (heard.crisis) {
      await answer(blocks, made, { way: CRISIS, asked: said });
      const [way] = heard.tools || [], kind = made.index.tools[way]?.kind;
      if (heard.what !== "question" || heard.does !== "run" || !heard.sure || !/^(answer|topic|guide)$/.test(kind)) return;
    }
    const request = heard.said?.ask || said;
    if (heard.what === "reply" && heard.button) {
      if (choices) return chosen(blocks, made, choices, heard.button - 1);
      if (heard.button === 1) return thank(blocks, unsure);
      return wrong(blocks, unsure);
    }
    if (heard.what === "reply" && choices && /^(no+|nope|nah|neither|none|not really|not that|no thanks?)\b[\s\w]{0,20}$/i.test(request)) return blocks.push({ kind: "choices", closed: true, lead: "", asked: choices.asked, ways: [], details: [] });
    // (A detail he asked for, or that changes his last answer)
    if (heard.what === "reply" || heard.what === "followup") {
      if (heard.asks === "why") return why(blocks, made, last);
      const from = choices ? { asked: choices.asked, way: choices.ways[0], near: choices.ways } : last;
      if (from) return again(blocks, made, from, request);
    }
    if (heard.what === "several") {
      const [first, ...rest] = heard.parts;
      await matched(blocks, made, first, first.text);
      return blocks.push({ kind: "parts", parts: rest.map(one => one.text) });
    }
    return matched(blocks, made, heard, heard.text || request);
  }

  // One question, matched to a tool, or to a few, or to none
  async function matched(blocks, made, { does, tools = [], near = [], sure, details = [], taught = false, byWords: words }, text) {
    const others = near.filter(way => !UNOFFERED.test(way));
    if (does === "run") return answer(blocks, made, { way: tools[0], asked: text, details: details[0], near: others, sure, taught });
    const ways = [...new Set([...tools.filter(way => !UNOFFERED.test(way)), ...others])].slice(0, tools.length);
    if (!ways.length) {
      blocks.push({ kind: "note", text: [words ? "I can't tell what that's about from its words alone." : "I can't do that yet."] });
      return answer(blocks, made, { way: ABLE, asked: "what can you do", about: text });
    }
    return blocks.push({ kind: "choices", unsure: !words, lead: does === "ask" ? "Did you mean one of these?" : "I can't do that yet. These come nearest:", none: does !== "ask", asked: text, ways, details: ways.map(way => details[tools.indexOf(way)] || null) });
  }

  // A tool's answer. section: the part of it a button asked for
  async function answer(blocks, made, { way, asked: text, details = null, near = [], sure = true, taught = false, section = "", about = "" }) {
    const tool = made.index.tools[way]?.in || way, { last } = where();
    const [{ run }, found, [its]] = await Promise.all([import(assetUrl(`${TOOLS}/${tool}.js`)), made.ready.ready(tool, { way, question: text, pages: pagesOn, places: placesOn }), details ? [details] : read(made, text, [way])]);
    if (last) found.last = { asked: last.asked, way: last.way, tools: last.near };
    const { figures, ...given } = run(its, { way, asked: text, read: reader(made), named: (list) => made.matcher.sectionsNamed(text, list, section), found, names: Object.fromEntries(Object.keys(made.index.tools).map(one => [one, nameOf(one)])) });
    await made.ready.readyCards(given.cards || []);
    // (The same thing said twice reads like he didn't hear)
    const same = last?.kind === "answer" && last.way === way && last.understood === given.understood && last.text.join() === given.text.join();
    const block = { kind: "answer", way, tool, asked: about || text, near: near.filter(one => one !== way), sure, section, ...given, ...(same ? { same } : {}), ...(taught ? { taught } : {}) };
    blocks.push(block);
    return block;
  }

  // One of "Did you mean ...?", tapped or named
  async function chosen(blocks, made, { asked: text, ways, details, unsure }, at) {
    learn(text, ways[at], { unsure });
    return answer(blocks, made, { way: ways[at], asked: text, details: details?.[at], near: ways });
  }

  // The last question again, with what this message changes in it
  async function again(blocks, made, last, said) {
    const { text, details: [its] } = await follow(made, last.asked, said, last.way);
    return answer(blocks, made, { way: last.way, asked: text, details: its, near: last.near || [] });
  }

  // How the last answer was worked out: In Bank has a tool for that, and each of the others has what it counts
  const COUNTS = [
    [/^Home\/Money$/, "I added up the entries on those days. Regular and Hidden entries count as money in or out, and Transfers between your own accounts don't."],
    [/^Home\/Coming up$/, "That's from your recurring entries, and from what's already on your calendar ahead."],
    [/^Home\/Calendar$/, "That's what's on your Calendar Fractals on those days."],
    [/^Bob\/Goals$/, "Each goal goes by what its account, In Bank, or the Total comes to, now and with everything planned. It's the same math as my Goals card."],
    [/^Bob\/Bob's tips$/, "That's what my cards on this page say today, each from your own entries."],
    [/^Equity\//, "That's each account's balance on the Equity page, with the entries that go to it or come from it."],
    [/^Paycheck Calculator\//, "That's from the paychecks in your budget, and plain math with any figures you gave me."],
    [/^Accrual Calculator\//, "That's from your gems in the Accrual Calculator, with the same math it uses."],
    [/^Business\//, "I added up this budget's entries by the business types they're set to."],
    [/^Taxes\//, "Those are the figures the Taxes page uses. It checks them against the tax agencies' own pages."],
    [/^Recipes\//, "That's from your Pantry, your recipes, the meals you've planned, and my own recipe book."],
    [/^Lists\//, "That's what's on your lists right now."],
    [/^Change Logs\//, "That's from Change Logs, which keeps each change with its time and its device."],
    [/^Money basics\/(Loans|Saving|Calculator|Date math)$/, "That's plain math with the figures you gave me."],
    [/^Money (basics|topics)\//, "That's general information, not anything about your budget. The official page I link has it in full."],
    [/^(Page guides|How It Works|Settings|Snapshot)\//, "That's from the site's own pages, and what I keep about where things are on them."]
  ];
  async function why(blocks, made, last) {
    if (!last) return matched(blocks, made, { does: "decline" }, "why");
    const tool = made.index.tools[last.way]?.in || last.way;
    if (tool === "Home/In Bank") return answer(blocks, made, { way: "Bob/Why this number", asked: /\bwhy\b/.test(last.asked) ? last.asked : `why is that: ${last.asked}` });
    const [, says] = COUNTS.find(([which]) => which.test(tool)) || [null, "I looked it up: I don't guess at an answer."];
    return blocks.push({ kind: "answer", way: last.way, tool, asked: last.asked, near: last.near || [], sure: true, understood: "How I got that", text: [says, "The line at the top of my answer says what I took you to mean. If a day or a name there is off, tell me the right one."], cards: [], offers: [], links: [...(last.links || []).slice(0, 2), { name: "How It Works", url: "/how-it-works.html" }], how: true });
  }

  // Words from a button, as someone would say them
  const spoken = (text) => text.replace(/^./, letter => letter.toUpperCase());
  // A button of his (an offer, a choice, a part of a longer message): a turn of its own
  function press(said, fill) {
    if (busy) return;
    turn(said, fill).then(one => drawn.get(one)?.querySelector(".askBlock")?.focus({ preventScroll: true }));
  }

  //#endregion

  // =====================================================================
  // #region SEARCH
  // =====================================================================
  // The box's words, looked up like Home's Search does (Process Budget.js readSearch, which only reads): History through a
  // month ahead, in any title

  function look(words) {
    const find = (terms) => {
      const { ok, search, message } = readSearch({ terms: terms.map(title => ({ title, match: "all" })) });
      return ok ? search : { results: [], message };
    };
    const all = find([words]), each = words.split(/[\s,]+/).filter(word => word.length > 2);
    if (all.results.length || all.message || each.length < 2) return { found: all, note: all.message || "" };
    const some = find(each);
    return { found: some.results.length ? some : all, note: some.results.length ? `No title has all of "${words}" together, so this is each word by itself.` : "" };
  }
  const entriesOf = ({ results }) => results.map(({ date, amount, title }) => ({ date, amount, title }));

  function searchFor(words) {
    const said = words.trim();
    if (!said || busy) return;
    turn(`Search: ${said}`, async (blocks) => {
      const { found, note } = look(said), counted = found.results.filter(one => one.checked), sum = (some) => Math.round(some.reduce((total, one) => total + one.amount, 0) * 100) / 100;
      blocks.push({ kind: "search", way: "Home/Search", asked: `find ${said}`, near: [], words: said, note, count: found.results.length, days: found.from ? `${found.from} to ${found.to}` : "", spent: sum(counted.filter(one => one.amount < 0)), got: sum(counted.filter(one => one.amount > 0)), left: found.results.length - counted.length, some: entriesOf(found).slice(0, SHOWN_ROWS) });
    });
  }

  //#endregion

  // =====================================================================
  // #region THE CONVERSATION, DRAWN
  // =====================================================================

  const drawn = new Map(); // Each turn's element
  let following = true; // Whether an answer is scrolled to as it comes: until the person scrolls or taps somewhere in it
  const made = new Map(); // Each turn's Snapshot cards, let go of when it's drawn again

  function showTurn(one, { waits = false, quiet = false } = {}) {
    if (waits) following = true;
    const old = drawn.get(one), fresh = drawTurn(one, waits);
    if (old) old.replaceWith(fresh); else talk.append(fresh);
    drawn.set(one, fresh);
    sizes?.observe(fresh);
    fit();
    if (quiet) return;
    // (Someone reading further up is left there, with a button to what's new)
    if (following) toTurn(fresh); else newer.hidden = false;
  }

  function putAway(one) {
    drawn.get(one)?.remove();
    for (const old of made.get(one) || []) old.done();
    for (const kept of [drawn, made]) kept.delete(one);
  }

  function drawTurn(one, waits = false) {
    for (const old of made.get(one) || []) old.done();
    made.set(one, []);
    const turnEl = el("div", "askTurn"), said = BudgetUI.noTranslate(el("p", "askSaid"));
    said.append(el("span", "srOnly", "You asked: "), one.said);
    turnEl.append(said, ...one.blocks.map((block, at) => drawBlock(one, block, at)));
    if (waits) turnEl.append(el("p", "askWaiting", state === "ready" || !worker ? "Looking..." : "Getting ready..."));
    return turnEl;
  }

  // What changes a block (a Yes, a None Of These) draws its turn again
  function change(one, block, how) {
    Object.assign(block, how);
    showTurn(one, { quiet: true });
    keep();
    const now = drawn.get(one).querySelectorAll(".askBlock")[one.blocks.indexOf(block)];
    now?.focus({ preventScroll: true });
    following = false;
    // (What opened in it, like Send, all in view)
    if (now) talk.scrollBy({ top: Math.max(0, Math.min(now.getBoundingClientRect().bottom + 6 - talk.getBoundingClientRect().bottom, now.getBoundingClientRect().top - talk.getBoundingClientRect().top)), behavior: glide() });
  }

  function drawBlock(one, block) {
    const box = el("div", `askBlock ask-${block.kind}${block.way === CRISIS ? " isCrisis" : ""}`);
    box.tabIndex = -1;
    ({ answer: drawAnswer, choices: drawChoices, search: drawSearch, parts: drawParts, note: drawNote })[block.kind](box, one, block);
    return box;
  }

  function drawAnswer(box, one, block) {
    box.append(BudgetUI.noTranslate(el("h3", "askTook", block.understood)));
    if (block.same) box.append(el("p", "askSmall", "That's the same answer as before."));
    for (const line of block.text) box.append(BudgetUI.noTranslate(el("p", "", line)));
    if (block.ask) box.append(el("p", "askWants", block.ask.says));
    for (const wanted of block.cards || []) box.append(drawCard(one, wanted));
    if (block.links?.length) box.append(drawLinks(block.links));
    const offers = el("div", "askRow");
    for (const offer of block.offers || []) offers.append(button(offer.says, () => press(spoken(offer.asks), (blocks, parts) => answer(blocks, parts, { way: offer.way, section: offer.section, asked: offer.asks }))));
    if (offers.childElementCount) box.append(offers);
    const more = el("div", "askRow askMore");
    if (block.show) more.append(button("Show Me", (from) => showMe(block.show, from), "primary"));
    if (block.recipes) more.append(...recipeButton(one, block));
    if (block.plan) more.append(...planButton(one, block));
    if (block.share) more.append(...shareButton(one, block));
    if (block.way === CRISIS || block.how) return void (more.childElementCount && box.append(more));
    if (block.sure === false && block.right === undefined) more.append(el("span", "askAsks", "Did I get that right?"), button("Yes", () => right(one, block)), button("No", () => notThat(one, block)));
    else if (block.right === true) more.append(el("span", "askAsks", "Good to know. I'll remember that."));
    else if (block.right === undefined && (block.taught || !/^(About Bob|Can't do)\//.test(block.way))) more.append(button("Not What I Asked", () => notThat(one, block), "askQuiet"));
    if (block.suggest) more.append(suggestButton(one, block));
    if (more.childElementCount) box.append(more);
    drawSuggest(box, one, block);
  }

  // KEEPING A RECIPE: Add To My Recipes, for the ones in an answer that aren't in their recipes yet. One opens as New Recipe,
  // filled in, and several as a list to pick from
  function recipeButton(one, block) {
    const mine = new Set(Kitchen.data().recipes.map(recipe => cleanString(recipe.title))), left = block.recipes.filter(recipe => !mine.has(cleanString(recipe.title)));
    if (!left.length) return [el("span", "askAsks", block.recipes.length === 1 ? "It's in your recipes." : "They're in your recipes.")];
    const open = async (from) => {
      const { ready } = await files().catch(() => ({}));
      if (!ready || !await ready.kitchen()) return BudgetUI.showToast("The window couldn't open. Check your connection, then try again.", true);
      const saved = () => change(one, block, {});
      if (left.length === 1) KitchenUI.openRecipe(from, null, { draft: left[0], saved }); else KitchenUI.openRecipes(from, left, { saved });
    };
    return [button("Add To My Recipes", open, "primary")];
  }

  // KEEPING A PLAN: Look It Over, for the meals in an answer (Plan My Week), to change before they go on the calendar
  function planButton(one, block) {
    if (block.planned) return [el("span", "askAsks", "It's on your calendar.")];
    const open = async (from) => {
      const { ready } = await files().catch(() => ({}));
      if (!ready || !await ready.kitchen()) return BudgetUI.showToast("The window couldn't open. Check your connection, then try again.", true);
      KitchenUI.openPlan(from, block.plan, { saved: () => change(one, block, { planned: true }) });
    };
    return [button("Look It Over", open, "primary")];
  }

  // SHARING ONE: Share A Recipe, for an answer about sharing one with him. It opens the recipe it's about, or asks which of
  // theirs (the ones that aren't from his book), or a new one, and that window's Send is what sends it (sendRecipe)
  function shareButton(one, block) {
    const open = async (from) => {
      const { ready, details } = await files().catch(() => ({}));
      if (!ready || !await ready.kitchen()) return BudgetUI.showToast("The window couldn't open. Check your connection, then try again.", true);
      const share = (recipe) => KitchenUI.openShare(from, { recipe, cover: details.maskedToShare, send: sendRecipe, sent: () => change(one, block, { shared: true }) });
      const about = !block.shared && block.share.id ? Kitchen.recipeById(block.share.id) : null, mine = Kitchen.recipesInOrder().filter(recipe => !/From Bob's recipe book\.\s*$/.test(recipe.notes));
      if (about || !mine.length) return share(about);
      BudgetUI.openPicker({
        origin: from,
        title: "Recipes",
        empty: "",
        items: [{ title: "A New One", detail: "Fill it in now.", recipe: null }, ...mine.map(recipe => ({ title: recipe.title, detail: "Yours.", recipe }))],
        onPick: ({ recipe }) => share(recipe)
      });
    };
    return [...(block.shared ? [el("span", "askAsks", "Thank you for the recipe.")] : []), button(block.shared ? "Share Another" : "Share A Recipe", open, block.shared ? "askQuiet" : "primary")];
  }

  function drawChoices(box, one, block) {
    if (block.closed) {
      box.append(el("p", "", "Okay. Try it in other words, search for it, or send it to us, so I can learn it."));
    } else {
      box.append(el("p", "", block.ways.length === 1 && !block.none ? block.lead.replace("one of these", "this") : block.lead));
      const list = el("div", "askPicks");
      block.ways.forEach((way, at) => {
        const pick = button("", () => press(nameOf(way), (blocks, parts) => chosen(blocks, parts, block, at)), "askPick"), does = el("span", "askPickDoes");
        pick.append(el("strong", "", nameOf(way)), does);
        files().then(({ index }) => { does.textContent = DOES[way] || index.tools[way]?.does || ""; }).catch(() => {});
        list.append(pick);
      });
      box.append(list);
    }
    const more = el("div", "askRow askMore");
    if (!block.closed && !block.none) more.append(button(block.ways.length === 1 ? "No" : "None Of These", () => change(one, block, { closed: true }), "askQuiet"));
    if (block.closed || block.none) more.append(button("Search For It", () => searchFor(block.asked), "askQuiet"), suggestButton(one, block));
    box.append(more);
    drawSuggest(box, one, block);
  }

  function drawSearch(box, one, block) {
    const { words, count, days, spent, got, left, some, note } = block;
    box.append(BudgetUI.noTranslate(el("h3", "askTook", count ? `${count.toLocaleString("en-US")} ${count === 1 ? "entry" : "entries"} for "${words}"` : `No entries for "${words}"`)));
    if (note) box.append(el("p", "askSmall", note));
    if (!count) return void box.append(el("p", "", "Search looks through your entries' titles. A shorter word can find more."));
    box.append(el("p", "askSmall", `From ${days}`));
    if (spent) box.append(el("p", "", `Costs: ${formatMoney(spent)}`));
    if (got) box.append(el("p", "", `Gains: ${formatMoney(got)}`));
    if (spent && got) box.append(el("p", "", `Together: ${formatMoney(Math.round((spent + got) * 100) / 100)}`));
    if (left) box.append(el("p", "askSmall", `${left.toLocaleString("en-US")} ${left === 1 ? "is a Transfer, which isn't" : "are Transfers, which aren't"} added in.`));
    box.append(entryTable(some));
    if (count > some.length) {
      const row = el("div", "askRow");
      row.append(button("Show All", (from) => { const { found } = look(words); openEntriesWindow(from, `Entries For "${words}"`, entriesOf(found), "None of them are in your budget anymore."); }));
      box.append(row);
    }
  }

  function drawParts(box, one, block) {
    box.append(el("p", "", "You also asked:"));
    const row = el("div", "askPicks");
    for (const part of block.parts) row.append(button(spoken(part), () => press(spoken(part), async (blocks, parts) => told(blocks, parts, await hear(parts, part, {}), where(), part)), "askPick"));
    box.append(row);
  }

  function drawNote(box, one, block) {
    for (const line of block.text) box.append(el("p", "", line));
    if (!block.retry) return;
    const row = el("div", "askRow");
    row.append(button("Try Again", () => { if (busy) return; turns = turns.filter(other => other !== one); putAway(one); ask(block.retry); }));
    box.append(row);
  }

  function drawLinks(links) {
    const line = el("p", "askLinks");
    links.forEach(({ name, url }, at) => {
      const link = el("a", "", name);
      link.href = url;
      if (/^https?:/.test(url)) Object.assign(link, { target: "_blank", rel: "noopener" });
      line.append(at ? " " : "", link);
    });
    return line;
  }

  // ---- Cards ----

  // An answer's card: one of Snapshot's (drawn by the page's own code), a list of entries, a list of figures, or steps
  function drawCard(one, wanted) {
    const box = el("div", "askCard");
    if (wanted.steps) {
      const list = el("ol", "askSteps");
      list.append(...wanted.steps.map(step => el("li", "", step)));
      box.append(cardHead(wanted.title), list);
      return box;
    }
    if (wanted.entries || wanted.rows) {
      box.append(cardHead(wanted.title), wanted.entries ? entryTable(wanted.entries.slice(0, SHOWN_ROWS)) : rowTable(wanted.rows));
      if (wanted.entries && wanted.entries.length > SHOWN_ROWS) {
        const row = el("div", "askRow");
        row.append(button(`Show All ${wanted.entries.length}`, (from) => openEntriesWindow(from, wanted.title, wanted.entries, "")));
        box.append(row);
      }
      return box;
    }
    const drawIt = () => {
      const card = window.SnapshotCards?.make({ type: wanted.type, ref: wanted.ref || "", from: wanted.from || null, to: wanted.to || null });
      if (!card) return box.remove();
      made.get(one)?.push(card);
      card.head.append(...pageLink(wanted.type));
      box.replaceChildren(card.el);
    };
    if (window.SnapshotCards) drawIt();
    // (A conversation from before this page opened: what draws its cards comes first)
    else files().then(({ ready }) => ready.readyCards([wanted])).then(drawIt).catch(() => box.remove());
    return box;
  }
  function cardHead(title) {
    const head = el("div", "askCardHead");
    head.append(BudgetUI.noTranslate(el("h4", "", title)));
    return head;
  }
  function pageLink(type) {
    const [, page, spot] = CARD_PAGES.find(([which]) => which.test(type)) || [];
    if (!page) return [];
    const info = PAGE_INFO[page], name = info?.name || page, link = el("a", "askCardLink", `${name} \u203A`);
    link.href = info ? info.href : `${BOB_PAGE}${spot}`;
    link.setAttribute("aria-label", `Open ${name}`);
    return [link];
  }

  const amountCell = (amount) => BudgetUI.noTranslate(el("td", `askAmount ${BudgetUI.amountClass(amount)}`.trim(), formatMoney(amount)));
  function table(rows) {
    const made = el("table", "askTable"), body = made.createTBody();
    for (const cells of rows) body.insertRow().append(...cells);
    return made;
  }
  const entryTable = (entries) => table(entries.map(({ date, title, amount }) => [BudgetUI.noTranslate(el("td", "askDay", showDay(date))), BudgetUI.noTranslate(el("td", "", capitalize(String(title)))), amountCell(amount)]));
  function rowTable(rows) {
    return table(rows.map(({ name, amount, note }) => {
      const cell = BudgetUI.noTranslate(el("td", "", name));
      if (note) cell.append(el("span", "askSmall", note));
      return [cell, typeof amount === "number" ? amountCell(amount) : BudgetUI.noTranslate(el("td", "askAmount", String(amount ?? "")))];
    }));
  }

  //#endregion

  // =====================================================================
  // #region RIGHT OR NOT
  // =====================================================================

  function right(one, block) {
    learn(block.asked, block.way, { unsure: true });
    change(one, block, { right: true });
  }
  // (Typed, not tapped)
  function thank(blocks, block) {
    learn(block.asked, block.way, { unsure: true });
    block.right = true;
    showTurn(turns.find(one => one.blocks.includes(block)), { quiet: true });
    return blocks.push({ kind: "note", text: ["Good to know. I'll remember that."] });
  }

  // Not what they asked: his next nearest tools, for the same question
  const others = (block) => ({ kind: "choices", lead: "Sorry about that. Was it one of these?", asked: block.asked, ways: block.near.slice(0, 3), details: [], closed: !block.near.length, unsure: block.sure === false });
  function wrong(blocks, block) {
    block.right = false;
    learn(block.asked, "");
    showTurn(turns.find(one => one.blocks.includes(block)), { quiet: true });
    return blocks.push(others(block));
  }
  function notThat(one, block) {
    const next = others(block);
    one.blocks.splice(one.blocks.indexOf(block) + 1, 0, next);
    block.right = false;
    learn(block.asked, "");
    change(one, next, {});
  }

  //#endregion

  // =====================================================================
  // #region LEARNING
  // =====================================================================
  // Two ways, both from what someone picked for a question, or said was right:
  //   - On this device, always: a question nearly the same goes to that tool from then on (Matcher.js's lessons). It's kept as
  //     its meaning, not its words, for whoever uses this browser, through signing out (Layout.js DEVICE_SETTINGS)
  //   - Help Bob Learn, once the account has answered it here, and while it's on: a question he wasn't sure about is sent with
  //     the tool picked (the API's src/suggest.js keeps no name with it), its private details covered and its numbers and the
  //     budget's own names taken out (Details.js nameless)

  const LEARNED_KEY = "prismal_bob_learned", HELPS_KEY = "prismal_bob_helps";
  const kept = (key) => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; } };
  const setKept = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }; // (No room, or a private window: nothing's kept)

  // What's learned here: { model, lessons: [[way, its 384 numbers as letters]] }, for the model it was learned with
  function lessonsOf({ index }) {
    const { model, lessons } = kept(LEARNED_KEY) || {};
    if (model !== index.matching.model || !Array.isArray(lessons)) return [];
    return lessons.flatMap(([way, letters]) => { try { return [{ way, meaning: Int8Array.from(atob(letters), letter => letter.charCodeAt(0) << 24 >> 24) }]; } catch { return []; } }).filter(({ meaning }) => meaning.length === 384);
  }
  // A question goes to this way of asking from now on (with no way, what was learned about it is forgotten)
  async function learn(text, way, { unsure = false } = {}) {
    try {
      const made = await files();
      if (way && unsure) helpLearn(made, text, way);
      const meaning = worker && (await tell({ mean: text }))?.meaning;
      if (!meaning) return;
      const before = lessonsOf(made), lessons = made.matcher.taught(before, meaning, way);
      if (!way && lessons.length === before.length) return;
      setKept(LEARNED_KEY, { model: made.index.matching.model, lessons: lessons.map(one => [one.way, btoa(String.fromCharCode(...new Uint8Array(one.meaning.buffer, one.meaning.byteOffset, 384)))]) });
      worker?.postMessage({ lessons });
    } catch (error) {
      console.warn("Bob couldn't learn that:", error); // (The answer they picked still comes)
    }
  }
  function forget() {
    try { localStorage.removeItem(LEARNED_KEY); } catch {}
    worker?.postMessage({ lessons: [] });
    BudgetUI.showToast("Bob forgot what he learned on this device.");
  }
  // (Learned or forgotten in another tab: here too)
  window.addEventListener("storage", async ({ key }) => {
    if ((key !== LEARNED_KEY && key !== null) || !worker) return;
    const lessons = lessonsOf(await files().catch(() => ({ index: { matching: {} } })));
    worker?.postMessage({ lessons });
  });

  // Whether this account helps Bob learn, on this device: true, false, or undefined before it's answered
  const account = () => String(localStorage.getItem("prismal_username") || "").toLowerCase();
  const helps = () => { const all = kept(HELPS_KEY); return all && Object.hasOwn(all, account()) ? all[account()] === true : undefined; };
  function setHelps(on) {
    setKept(HELPS_KEY, { ...kept(HELPS_KEY), [account()]: on });
    setup.querySelector(".askHelps")?.remove();
    showHelps();
  }
  // The switch starts on in the United States (by this device's time zone), and off anywhere else, where a switch that's
  // already on may not count as a yes, and in a browser that asks sites not to track it
  function startsOn() {
    if (navigator.globalPrivacyControl === true || navigator.doNotTrack === "1" || window.doNotTrack === "1") return false;
    return /^(US\/.+|America\/(New_York|Chicago|Denver|Phoenix|Los_Angeles|Detroit|Boise|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak|Menominee|Puerto_Rico|Fort_Wayne|Indianapolis|Louisville|(Indiana|Kentucky|North_Dakota)\/.+)|Pacific\/(Honolulu|Johnston))$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone || "");
  }
  // The switch, and what it sends
  function helpsPart(on, onChange = null) {
    const part = el("div", "askHelps"), label = el("label", "checkboxField"), input = el("input", "pillSwitch");
    Object.assign(input, { type: "checkbox", checked: on });
    input.setAttribute("role", "switch");
    if (onChange) input.addEventListener("change", () => onChange(input.checked));
    label.append(input, el("span", "", "Help Bob Learn"));
    const says = el("p", "askSmall", `When I'm not sure what you mean, this sends Prismal Planning that question and the answer you picked, so I can learn from it. It leaves out your name, numbers, and the names in your budget.${onChange ? "" : " Change it any time in Options."} The `);
    says.append(Object.assign(el("a", "", "Privacy Policy"), { href: "/privacy%20and%20terms.html#ask-bob" }), " has more.");
    part.append(label, says);
    return part;
  }
  // Asked over the box, until it's answered. (Before his download, it's asked with that: showState)
  const helpsAsk = card.querySelector("#askHelps");
  function showHelps() {
    const asks = /^(waiting|starting|ready)$/.test(state) && helps() === undefined;
    if (asks === !helpsAsk.hidden) return;
    helpsAsk.hidden = !asks;
    if (!asks) return void helpsAsk.replaceChildren();
    const part = helpsPart(startsOn());
    helpsAsk.replaceChildren(part, button("Okay", () => { setHelps(part.querySelector("input").checked); box.focus({ preventScroll: true }); }, "primary"));
  }
  async function helpLearn(made, text, way) {
    if (helps() !== true) return;
    const words = (await byWords(made)).nameless(text).slice(0, LONGEST);
    fetch(`${window.API_BASE_URL}/api/bob/learn`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("prismal_jwt")}` }, body: JSON.stringify({ words, way }), keepalive: true }).catch(() => {}); // (No connection: that one isn't sent)
  }

  //#endregion

  // =====================================================================
  // #region SENDING
  // =====================================================================
  // Suggest This: the question's own words, after they're shown and Send is tapped. Share A Recipe: what its window has, on its
  // Send. (The API's src/suggest.js keeps no name with either)

  // Sent, with the sign-in: { ok, said (its answer) }, or what fetch throws with no connection
  async function sendOff(path, body) {
    const token = localStorage.getItem("prismal_jwt");
    const answer = await fetch(`${window.API_BASE_URL}${path}`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    const said = await answer.json().catch(() => ({}));
    if (said.limitNote) Limits.fromApi(said.limitNote);
    if (answer.status === 401 && typeof signedOutElsewhere === "function") signedOutElsewhere(token);
    return { ok: answer.ok, said };
  }
  // What went wrong with a recipe, or "" once it's sent
  async function sendRecipe(recipe) {
    const failed = "That didn't send. Check your connection, then try again.";
    try {
      const { ok, said } = await sendOff("/api/bob/recipe", recipe);
      return ok ? "" : said.error || failed;
    } catch {
      return failed;
    }
  }

  const suggestButton = (one, block) => {
    const made = button("Suggest This", () => change(one, block, { sending: "asks" }), "askQuiet");
    made.hidden = !!block.sending;
    return made;
  };
  const suggested = (block) => ({ words: String(block.suggest?.words || block.asked).slice(0, LONGEST), about: block.suggest?.about || block.way || block.ways?.[0] || "" });

  function drawSuggest(box, one, block) {
    if (!block.sending) return;
    const part = el("div", "askSend");
    if (block.sending === "asks") {
      const words = el("p", "", ""), row = el("div", "askRow"), send = button("Send", () => sendIt(one, block), "primary");
      files().then(({ details }) => { words.textContent = `Send "${details.masked(suggested(block).words)}" to Prismal Planning, so I can learn it? It goes with nothing from your budget, and without your name.`; });
      row.append(send, button("Cancel", () => change(one, block, { sending: "" })));
      part.append(words, row);
    } else part.append(el("p", "", { going: "Sending...", sent: "Thank you. It's on its way.", failed: "That didn't send. Check your connection, then try again." }[block.sending] || block.sending));
    if (block.sending === "failed") part.append(button("Try Again", () => change(one, block, { sending: "asks" })));
    box.append(part);
  }
  async function sendIt(one, block) {
    const { details } = await files(), { words, about } = suggested(block);
    change(one, block, { sending: "going" });
    let sending = "failed";
    try {
      const { ok, said } = await sendOff("/api/suggest", { words: details.masked(words), about });
      sending = ok ? "sent" : said.full ? said.error : "failed";
    } catch {}
    change(one, block, { sending });
  }

  //#endregion

  // =====================================================================
  // #region SHOW ME
  // =====================================================================
  // An answer about a part of the site opens the page it's on, with a small card there that goes through its steps
  // (Bob/Steps.js, which Layout.js brings in on any page when a tab has some to show)

  function showMe({ page, url, kind, id }, from) {
    try { sessionStorage.setItem("prismal_bob_show", JSON.stringify({ page, kind, id, step: 0 })); } catch { return void (location.href = url); }
    if (page === "bob") return void import(assetUrl(`${BOB}/Steps.js`)).then(steps => steps.begin()).catch(() => BudgetUI.showToast("Bob couldn't open that. Check your connection, then try again."));
    window.transitionTo(url, false, undefined, from);
  }

  //#endregion

  // =====================================================================
  // #region KEEPING IT
  // =====================================================================

  const keyNow = () => `${KEPT_KEY}${budgetInfo?.id ?? ""}`;
  function keep() {
    const kept = JSON.stringify(turns, function (name, value) { return this[name] instanceof Date ? { day: formatToYMD(this[name]) } : value; });
    try { sessionStorage.setItem(keyNow(), kept); } catch {} // (No room, or a private window: it lasts while the page is open)
  }
  function takeKept() {
    try {
      const kept = JSON.parse(sessionStorage.getItem(keyNow()) || "[]", (name, value) => (value && typeof value === "object" && typeof value.day === "string" && Object.keys(value).length === 1 ? createSafeMidnight(value.day, true) : value));
      if (Array.isArray(kept)) turns = kept.filter(one => typeof one?.said === "string" && Array.isArray(one.blocks)).slice(-KEPT_TURNS);
    } catch {}
  }
  function startOver() {
    if (busy) return;
    turns.splice(0).forEach(putAway);
    newer.hidden = true;
    try { sessionStorage.removeItem(keyNow()); } catch {}
    fit();
  }

  //#endregion

  // =====================================================================
  // #region THE CARD'S SIZE, AND WHERE IT'S SCROLLED
  // =====================================================================
  // It grows with the conversation until it's as tall as the screen has room for (over the dock, and over a phone's
  // keyboard), and then the conversation scrolls inside it, so the box and the note under it always show.

  // The part of the screen nothing covers, from its top to its bottom
  function open() {
    const seen = window.visualViewport, page = getComputedStyle(document.documentElement), pad = (side) => parseFloat(page[side]) || 14;
    const high = seen ? seen.height * seen.scale : innerHeight, typing = high < innerHeight - 120; // (The keyboard is over the dock)
    const from = (typing ? seen.offsetTop : 0) + pad("scrollPaddingTop");
    return { from, to: typing ? seen.offsetTop + high - 8 : innerHeight - pad("scrollPaddingBottom") };
  }
  // What the card needs: all that's around the conversation (his download's part can be taller than a small phone's screen),
  // and a few lines of it
  function needs() {
    const page = getComputedStyle(card), size = (name) => parseFloat(page[name]) || 0, shown = [...card.children].filter(one => one.offsetHeight);
    const around = shown.reduce((sum, one) => sum + (one === talk ? Math.min(talk.scrollHeight, 90) : one.offsetHeight), 0);
    return 1 + around + size("rowGap") * (shown.length - 1) + size("paddingTop") + size("paddingBottom") + size("borderTopWidth") + size("borderBottomWidth");
  }
  function fit() {
    const { from, to } = open(), room = to - from;
    card.style.setProperty("--ASK_ROOM", `${Math.ceil(Math.max(300, needs(), matchMedia("(min-width: 900px)").matches ? Math.min(room, innerHeight * 0.8) : room))}px`);
  }
  window.visualViewport?.addEventListener("resize", fit);
  window.addEventListener("resize", fit);
  if (window.ResizeObserver) {
    const around = new ResizeObserver(fit);
    for (const one of card.children) if (one !== talk) around.observe(one);
  }

  const atEnd = () => talk.scrollHeight - talk.scrollTop - talk.clientHeight < 60;
  const glide = () => (window.lessMotion() ? "instant" : "smooth");
  // Where the conversation is scrolled to: a turn (its own top, or as far as there is to scroll), or its end. It stays there
  // while cards further up are still being drawn, which moves everything under them
  let resting = null, gliding = 0;
  const restTop = () => (resting === "end" ? talk.scrollHeight : resting.offsetTop - talk.offsetTop - 6);
  function rest() { if (following && resting && (resting === "end" || resting.isConnected)) talk.scrollTop = restTop(); }
  const sizes = window.ResizeObserver ? new ResizeObserver(() => {
    clearTimeout(sizes.later);
    // (Twice: a long glide can still be going, and what's left of it is added to where this puts it)
    sizes.later = setTimeout(() => { rest(); sizes.later = setTimeout(rest, 150); }, Math.max(0, gliding - performance.now()));
  }) : null;
  // To a turn, with the card itself all in view
  function toTurn(turnEl) {
    newer.hidden = true;
    resting = turnEl;
    gliding = performance.now() + 700;
    talk.scrollTo({ top: restTop(), behavior: glide() });
    requestAnimationFrame(() => {
      const { top, bottom } = card.getBoundingClientRect(), { from, to } = open(), over = bottom - to;
      if (over > 0 || top < from) window.scrollBy({ top: over > 0 ? Math.min(over, top - from) : top - from, behavior: glide() });
    });
  }
  talk.addEventListener("scroll", () => { if (atEnd()) newer.hidden = true; }, { passive: true });
  for (const kind of ["wheel", "touchmove", "keydown"]) talk.addEventListener(kind, () => { following = false; }, { passive: true });
  talk.addEventListener("pointerdown", () => { following = false; });
  newer.addEventListener("click", () => { following = true; toTurn(drawn.get(turns[turns.length - 1])); });

  // The box: as tall as what's typed, up to four lines
  function grow() {
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight + box.offsetHeight - box.clientHeight, 132)}px`;
    const none = !box.value.trim();
    sendButton.disabled = searchButton.disabled = none;
  }

  //#endregion

  // =====================================================================
  // #region HIS OPTIONS
  // =====================================================================

  const optionsButton = card.querySelector("#askOptions");
  function openOptions() {
    openWindow({
      origin: optionsButton,
      title: "Ask Bob Options",
      build(form, panel) {
        form.addEventListener("submit", (event) => event.preventDefault());
        // Each option: what it does, then its button
        const option = (words, label, act, className = "") => {
          const part = el("div", "askOption");
          part.append(el("p", "", words), button(label, () => { panel.close(); act(); }, className));
          form.append(part);
        };
        if (turns.length) option("Clear this conversation. Your budget isn't touched.", "Start Over", startOver);
        if (!/^(old|unknown)$/.test(state)) form.append(helpsPart(helps() ?? startsOn(), setHelps));
        if (kept(LEARNED_KEY)?.lessons?.length) option("When you pick an answer, I remember it on this device for the next question like it.", "Forget What You Learned", forget);
        if (/^(waiting|starting|ready)$/.test(state)) option("Take Bob's download off this device. You can get it again any time.", "Remove The Download", removeBob);
        if (!form.childElementCount) form.append(el("p", "", "Nothing to change yet. Ask me something first."));
        form.append(BudgetUI.buttonRow([{ label: "Done", onClick: () => panel.close(), kind: "primary" }]));
      }
    });
  }
  async function removeBob() {
    stopBob();
    await caches.delete(DOWNLOADS).catch(() => {});
    showState("needed");
    BudgetUI.showToast("Bob's download is off this device.");
  }

  //#endregion

  // =====================================================================
  // #region STARTING
  // =====================================================================

  box.maxLength = LONGEST;
  box.addEventListener("input", grow);
  box.addEventListener("focus", () => { if (state === "waiting") startBob(); });
  // (Enter asks, and Shift+Enter starts a line. An Enter that picks a word from a keyboard's list is that keyboard's)
  box.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    form.requestSubmit();
  });
  const take = (act) => {
    const said = box.value.trim();
    if (!said || busy || !workspaceLoaded) return;
    box.value = "";
    grow();
    if (matchMedia("(pointer: coarse)").matches) box.blur(); // (Its keyboard would cover the answer)
    act(said);
  };
  form.addEventListener("submit", (event) => { event.preventDefault(); take(ask); });
  searchButton.addEventListener("click", () => take(searchFor));
  optionsButton.addEventListener("click", openOptions);

  fit();
  const looked = lookForBob(); // (Before the budget is in: it doesn't need it)
  window.workspaceReady.then(async (loaded) => {
    if (!loaded) {
      await looked;
      return void (setup.hidden = helpsAsk.hidden = true);
    }
    takeKept();
    try {
      for (const one of turns) showTurn(one, { quiet: true });
    } catch (error) {
      console.warn("The last conversation couldn't be shown:", error); // (One an older version of the site kept)
      turns.splice(0).forEach(putAway);
    }
    resting = "end";
    talk.scrollTop = talk.scrollHeight;
    box.disabled = optionsButton.hidden = false;
    card.classList.add("isReady");
    grow();
    await looked;
    if (state === "waiting" && (turns.length || document.activeElement === box)) startBob();
    fit();
    // (What's here already isn't read out: only what's said from now on)
    talk.setAttribute("aria-live", "polite");
  });

  //#endregion
})();
