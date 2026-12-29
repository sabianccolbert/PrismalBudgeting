// How the site works, in How It Works' and the Privacy and Terms page's own words (the part nearest the question, and the
// next ones as buttons); what to do when something isn't working; and what's set up in this budget (its reminders, whether
// it's shared, what's connected). (See Bob/Budget.js for what a tool is given and gives back; found.pages is Bob/Ready.js's.)

const CONTACT = { name: "Contact", url: "/privacy%20and%20terms.html#contact" };
// What goes wrong, the nearest first: the words for it, and what helps
const TROUBLE = [
  { id: "bank", name: "A Bank That Won't Sync", words: /\b(linked|link|sync\w*|connect\w*|pull\w*|import\w*)\b.*\b(bank|chase|checking|credit union|venmo|paypal)\b|\b(bank|chase|checking)\b.*\b(sync\w*|linked|connect\w*|link)\b/, steps: ["Prismal Planning doesn't connect to a bank, so nothing comes from one by itself: In Bank is what your own entries add up to.", "If it isn't what your bank says, tap today's In Bank on Home and type the bank's number. A Catchup entry makes up the difference."] },
  { id: "signin", name: "Trouble Signing In", words: /\b(sign(ing|ed|s)?|log(ging|ged|s)?|get(ting)?|kick(ed|ing|s)?|lock(ed|ing)?)\b.{0,16}\b(in|out|into)\b|\bpasswords?\b|\bpasskeys?\b|\blogin\b/, steps: ["A sign-in lasts up to 24 hours, and 15 minutes without a tap or a key ends it, so signing in again on the next visit is normal.", "If your password doesn't work, Forgot Password? on the login page emails a link that sets a new one."], links: [{ name: "Login", url: "/how-it-works.html#login" }] },
  { id: "reminders", name: "Reminders That Don't Come", words: /\b(remind\w*|notif\w*|alerts?|push|daily (budget )?update)\b/, steps: ["Notifications are turned on for each device by itself, in Settings' Reminders, and the status there says why when they can't work.", "An iPhone or iPad only gets them once the site is on its home screen and opened from there."], links: [{ name: "Settings", url: "/settings.html" }] },
  { id: "sync", name: "A Calendar Or Sheet Not Syncing", words: /\b(google|apple|outlook|icloud|sheets?|spreadsheets?|calendars?)\b.*\b(sync\w*|connect\w*|updat\w*|import\w*|pull\w*|refresh\w*)\b|\b(sync\w*|connect\w*|import\w*|refresh\w*|pull)\b.*\b(google|apple|outlook|icloud|sheets?|spreadsheets?|calendars?)\b/, steps: ["Budgets, Calendars & Spreadsheets has a box for each calendar and spreadsheet you've connected, and one that couldn't be read says why.", "Sharing that was turned off, or a link that changed, is the usual reason. What it added last stays until it can be read again."], links: [{ name: "Budgets, Calendars & Spreadsheets", url: "/menu/spreadsheets.html" }] },
  { id: "icon", name: "An Icon That Won't Open", words: /\b(icons?|icno|shortcuts?|widgets?|home screen)\b/, steps: ["Settings' Home Screen Icons says how many of your icons work. One that was turned off there stays off, and a new one takes its place.", "If the icon is only an old picture or a blank page, take it off your home screen and add it again."], links: [{ name: "Settings", url: "/settings.html" }] },
  { id: "missing", name: "An Entry That's Missing", words: /\b(missing|mssiing|disappear\w*|vanish\w*|gone|lost|went away|not show\w*|(doesn'?t|don'?t|won'?t|isn'?t|aren'?t|didn'?t|can'?t|not) (show\w*|see|find)|where (did|is|are))\b/, steps: ["Search, on Home, finds an entry on any day by its title, and Change Logs shows what was deleted, when, and from which device.", "In Change Logs, Undo at the right of a row puts back what was there before that change."], links: [{ name: "Change Logs", url: "/menu/logs.html" }] },
  { id: "numbers", name: "A Total That Looks Wrong", words: /\b(totals?|balances?|numbers?|numers|amounts?|figures?|in bank|savings?|goals?|loans?|spending|paychecks?)\b/, steps: ["Every total is worked out again with each change, so one that looks stuck is usually an entry's day or type: a Transfer isn't spending, and a Hidden entry leaves In Bank as it is.", "A change to a day before your newest Catchup doesn't move In Bank either, since the Catchup already says what the bank had."] },
  { id: "load", name: "A Page That Won't Load", words: /./, steps: ["Closing the page and opening it again loads the newest version of the site, which fixes most of what gets stuck.", "Your budget is kept on the server, not on this device, so what was saved is still there. A change made with no connection is sent once it's back, while its page stays open."] }
];
// Questions about what's set up here, before how it works in general
const MINE = [
  { id: "reminders", words: /\b(my|i have|do i have|have i|are there|coming|set( up)?|scheduled)\b.*\breminders?\b|\breminders?\b.*\b(do i|i have|are set|set up|coming)\b/ }, { id: "shared", words: /\b(is|are|who)\b.*\b(budget|this|account)\b.*\bshar(ed|ing)\b|\bwho('?s| is| else)?\b.*\b(see|shared?|access)\b.*\b(my|this|our) (budget|entries|account)\b|\bwho can see my (budget|entries|bills|spending)\b/ },
  { id: "sheets", words: /\b(how many|do i have|my|is|are|which)\b.*\b(spreadsheets?|sheets?)\b.*\bconnected\b|\bwhat('?s| is) connected\b|\bconnected (spreadsheets?|sheets?)\b/ }, { id: "budget", words: /\b(which|what) budget (is|am|are|do)\b|\bname of (my|this) budget\b/ }
];

// (Parts of How It Works for whoever builds with the site, not for using it)
const BUILT = /\b(API|Architecture|Storage|Whoever Writes|Files|Why It Works)\b/;
// A sentence that only makes sense after the one before it
const LEANS = /^(it|its|it's|they|their|this|that|those|these|then|also|but|and|so|blank|with (one|it|them)|without (one|it|them)|changed at all|redo is|undo can't|the (days|ones?|rest|other|same) (after|of)? ?(that|it|them)?)\b/i;

export function run(details, { way, asked, read, found = {} }) {
  const said = asked.toLowerCase().replace(/\u2019/g, "'"), { today, weekday, away, few, plural, addDays, addMonths } = read;
  const lines = [], cards = [], offers = [], links = [], figures = {};
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); }, offer = (says, asks, to = "How It Works/How it works") => { if (asks !== said && !offers.some(one => one.says === says)) offers.push({ says, way: to, asks }); };
  const link = (one) => { if (!links.some(other => other.url === one.url)) links.push(one); };
  const pages = found.pages, words = (text) => text.toLowerCase().split(/[^\p{L}\d']+/u).filter(Boolean);
  const mine = way.endsWith("Site trouble") ? null : MINE.find(one => one.words.test(said));
  let understood = "";
  if (mine) setup(mine.id);
  const write = /\b(e-?mail|contact|write to|reach|message|talk to|get (a )?hold of)\b.{0,12}\b(you( guys)?|support|someone|somebody|a (person|human)|the (site|developers?|owners?|people|creators?|makers?))\b|\b(customer )?support (e-?mail|number|line)\b/.test(said);
  if (way.endsWith("Site trouble")) trouble(); else says();

  // ---- What the pages say ----

  // The sentences of a passage nearest the question, in their own order, a few hundred letters at most
  function best(passage) {
    const wanted = words(said).filter(word => word.length > 3 && !/^(what|when|where|which|does|will|would|could|should|that|this|with|from|have|happens?|work|works|site|about|just|like|keep|they|them|there)$/.test(word)), list = passage.text.flatMap(part => part.replace(/([.!?]["')]?)\s+(?=[A-Z"(])/g, "$1\n").split("\n")).map(one => one.trim().replace(/([.!?])\.$/, "$1")).filter(one => /[.!?)"']$/.test(one) && /^["(\p{Lu}\d]/u.test(one) && !/https?:|\/api\/|[{}]/.test(one));
    const hits = list.map(one => { const its = words(one); return wanted.filter(word => its.some(other => read.alike(word, other))).length; }), top = hits.indexOf(Math.max(...hits)), some = [];
    // (From the best one on, or from the one before it when it leans on that: "It's one change", "The days after that")
    let start = Math.max(0, top); for (let back = 0; back < 2 && start > 0 && LEANS.test(list[start]); back++) start--;
    // (And how the passage opens, which is what it's about)
    if (start > 0 && list[0].length <= 240) some.push(list[0]);
    for (let at = start; at < list.length && some.length < 3; at++) { if (some.join(" ").length + list[at].length > 520 && some.length) break; some.push(list[at]); }
    while (some.length > 1 && some.at(-1).split(" ").length < 5) some.pop();
    return some.length ? some : listed(passage, wanted);
  }
  // A passage that's only a list ("You agree not to:"): the ones on it nearest the question, or its first few
  function listed(passage, wanted) {
    const items = [passage, ...(pages.passages || []).filter(one => one !== passage && one.address === passage.address)].flatMap(one => one.text).flatMap(part => part.split("\u2022")).map(one => one.trim().replace(/[.;]$/, "")).filter(one => one && !/https?:|\/api\/|[{}]/.test(one));
    const opens = /:$/.test(items[0] || "") ? `${items.shift()} ` : "", near = items.filter(one => wanted.some(word => words(one).some(other => read.alike(word, other)))), some = [];
    for (const one of near.length ? near : items) if (some.length < 4 && some.join("; ").length + one.length <= 460) some.push(one);
    return some.length ? [`${opens}${some.join("; ")}${some.length < items.length ? "; and more" : ""}.`] : [];
  }
  function title(passage) { return (passage.name || passage.heads[passage.heads.length - 1] || passage.page).replace(/^[\dA-Z]+[.)] /, ""); }
  function says() {
    if (mine && !pages?.sure) return;
    if (write) { understood ||= "Writing to the people who make this"; say("The address to write to is in the Privacy and Terms page's Contact section, linked at the bottom of every page."); link(CONTACT); return; }
    const nearest = pages?.word && /\b(what('?s| is| are| does)|mean|meaning)\b/.test(said) && !pages.sure ? pages.word : forUse(pages?.passages || []); figures.sure = !!pages?.sure;
    if (!nearest) { understood ||= "How the site works"; say("How It Works, linked at the bottom of every page, has every part of the site with a list of its topics at the top."); link({ name: "How It Works", url: "/how-it-works.html" }); return; }
    const name = pageOf(nearest); understood ||= `From ${name}: ${title(nearest)}`; if (!pages.sure) say(`I'm not sure ${name} says exactly that. This is the nearest it comes.`);
    for (const one of best(nearest)) if (lines.length < (mine ? 3 : 5)) say(one);
    if (!lines.length) say(`${name.replace(/^t/, "T")} has a part about that: ${title(nearest).replace(/[?.]+$/, "")}.`);
    link({ name: `${title(nearest)}, in ${name}`, url: nearest.address });
    for (const one of pages.passages || []) if (one.address !== nearest.address && title(one) !== title(nearest) && !BUILT.test(one.heads.join(" "))) { link({ name: `${title(one)}, in ${pageOf(one)}`, url: one.address }); if (title(one).length <= 30) offer(title(one), /^(how|what|why|when|where|can|does|do|is|who)\b/i.test(title(one)) ? title(one).toLowerCase() : `how does ${title(one).replace(/[?.]+$/, "").toLowerCase()} work`); }
  }
  // (What's for using the site before what's for building with it)
  function forUse(some) { return (!/\b(api|apps?|code|build|built|key|storage|stored|files?)\b/.test(said) && some.find(one => !BUILT.test(one.heads.join(" ")))) || some[0]; }
  function pageOf(one) { return /privacy/.test(one.address) ? "the Privacy and Terms page" : "How It Works"; }

  // ---- When something isn't working ----

  function trouble() {
    const those = TROUBLE.filter(one => one.words.test(said)), [first, second] = those; understood = first.name; figures.trouble = first.id;
    if (first.id === "missing" || first.id === "numbers" || second?.id === "missing") entry();
    for (const step of first.steps) say(step); if (second && second.id !== "load" && (second.id !== "numbers" || first.id === "missing") && lines.length < 4) say(second.steps[0]);
    if (lines.length < 5) say("If it still isn't right, the address to write to is in the Privacy and Terms page's Contact section.");
    for (const one of [...(first.links || []), CONTACT]) link(one);
    for (const one of TROUBLE) if (one !== first && offers.length < 2 && ["load", "missing", "signin"].includes(one.id)) offer(one.name, { load: "a page won't load", missing: "an entry is missing", signin: "i can't sign in" }[one.id], "How It Works/Site trouble");
    offer("What Changed In My Budget", "what changed lately", "Change Logs/What changed");
  }
  // The entry it's about: where it is, or when it was deleted
  function entry() {
    const wanted = [...details.names.map(one => one.name), ...details.words].join(" ").replace(/\b(bills?|charges?|entr(y|ies)|payments?|total|balance|numbers?|page|app|site|screen|calendar|list|day|today|yesterday|missing|gone|cost|again|time|whole|store|budget|category|categories|under|from|future|amount)\b/gi, " ").trim(); if (!wanted) return;
    const every = read.entries(read.oldest(), addMonths(today, 12)), hits = read.named(every, wanted, one => one.title, 0.6), titles = [...new Set(hits.map(one => one.title))]; if (!titles.length || titles.length > 2) return;
    const [name] = titles, its = hits.filter(one => one.title === name), last = its.filter(one => one.date <= today).pop(), next = its.find(one => one.date > today); Object.assign(figures, { last: last?.date || null, next: next?.date || null });
    say(`${name} is in this budget: ${read.list([last && `the last one was on ${weekday(last.date)}`, next && `the next is on ${weekday(next.date)}`].filter(Boolean))}.`);
    const gone = read.changes().find(one => /delete/i.test(one.action) && read.named([one], name, item => item.details.join(" "), 1).length); if (gone) say(`Change Logs has "${gone.action}" for ${name} on ${weekday(gone.date)}, ${away(gone.date)}.`);
    offer(`Find ${name}`.slice(0, 30), `find ${name.toLowerCase()}`, "Home/Search");
  }

  // ---- What's set up in this budget ----

  function setup(id) {
    const its = read.setup();
    if (id === "reminders") {
      const some = its.reminders.filter(one => one.date >= today && one.date <= addDays(today, 60)); understood = "Your reminders"; figures.reminders = some.length;
      say(some.length ? `${plural(some.length, "reminder")} ${some.length === 1 ? "is" : "are"} set for the next 60 days: ${few(some, 4, one => `${one.title} on ${weekday(one.date)}`)}.` : "No entry or list item has a reminder set in the next 60 days."); if (some.length) cards.push({ type: "rows", title: "Your Reminders", rows: some.slice(0, 12).map(one => ({ name: one.title, note: `${weekday(one.date)}, ${one.words}`, amount: null })) });
    } else if (id === "shared") { understood = "Who sees this budget"; figures.shared = its.shared; say(its.shared ? "This budget is shared: Budgets, Calendars & Spreadsheets lists who's on it, and whether each one can edit." : "This budget isn't shared with anyone, so only you see it."); }
    else if (id === "sheets") { understood = "What's connected"; figures.sheets = its.sheets; say(its.sheets ? `${plural(its.sheets, "spreadsheet")} ${its.sheets === 1 ? "is" : "are"} connected and on.` : "No spreadsheet is connected to this budget."); }
    else { understood = "The budget that's open"; say(`The budget that's open is ${its.budget || "your first one"}${its.shared ? ", and it's shared" : ""}${its.business ? ", with Business Mode on" : ""}.`); }
  }

  if (!way.endsWith("Site trouble")) { offer("Something Isn't Working", "something isn't working", "How It Works/Site trouble"); offer("My Reminders", "what reminders do i have set"); offer("Who Sees This Budget", "is my budget shared with anyone"); }
  return { understood, text: lines.slice(0, 6), cards, offers: offers.slice(0, 4), figures, links: links.slice(0, 3) };
}
