// Where something is on the site, how to do it, what a page is for, and a walk through one: every page's guide, answered from
// Bob's reference (Bob/Reference.js's SITE), in the open style's own places. Asked to change something himself, he says he
// can't, and how to. (See Bob/Budget.js for what a tool is given and gives back; found.places is Bob/Ready.js's: the parts and
// how-tos nearest the question, on the page that was picked and on any page.)

const WALK = /\bwalk ?-?(me |us )?(through|thru)|\bwalk ?-?throughs?\b|\bshow (me|us) (around|how (this|the) (page|site))|\btours?\b|\b(use|using|understand|work) (this|the|my|bob'?s?)?( [a-z]+){0,2} (page|section|calculator|tab|screen|logs)\b|\bget(ting)? started\b|\bguide (me|us)\b|\bhelp (me|us)? ?(with|understand|use) (this|the|my) ([a-z]+ ){0,2}(page|section|calculator|tab)?$/;
// (What a page is called in a sentence, when its name alone won't do)
const CALLED = { payments: "the Accrual Calculator", calculator: "the Paycheck Calculator", recipes: "the Kitchen", menu: "the Menu", how: "How It Works", privacy: "the Privacy Policy & Terms", bob: "Bob's page" };
const WHERE = /\b(where|wheres|find|locate|located|which (page|part|screen|tab)|see|look at|view|open|pull up|take me|bring me|go to|get to)\b/;
const HOW = /\b(how (do|can|to|would|should|does|did)|can (i|we|you)|could (i|we|you)|help (me|us)|i (want|need|would like|'?d like|wanna) to|i'?m trying to|trying to|set ?up|add|make|create|put|change|edit|delete|remove|move|turn (on|off)|switch|connect|link|sync|share)\b/;
const HOW_TO = /\bhow (do|can|to|would|should)\b|\bwhat (do|should|can) (i|we) do\b/, ABOUT = /\bwhat('?s| is| does| are| do (?!i\b|we\b))\b.*\b(for|do|show|shows|on it|in it|in the|about|tell me)\b|\btell me about\b|\bexplain\b|\bhow (does|do) .* works?\b/;
// Asked for an icon itself, not what's done with one
const ICON = /\b(make|get|set ?up|install|new|put|create|another|download)\b.*\b(icons?|app|phone|home ?screen)\b|\badd (it|this|that|an? \w+|the \w+|\w+)?( icon)? ?(to|on) (my |the )?(i?phone|home ?screen|android)\b|\badd .*\bicon\b/;
const HELP = /\b(help (button|page|section)|question mark|the help)\b|^(where'?s?|where is|show me) (the )?help\b/;

// What people ask him to change, and the how-to it comes to, the first that fits: [words, page, how-to, but not with these]
const SIDE = "(?:goals?|pot|savings?|equity|401k|ira|hsa|stash|nest egg|emergency|rainy day|vacation fund|fund|loan|debt|credit card|visa|mastercard|amex)";
const DOES = [
  [/\bremind(ers?)?( me| us)?\b|\bdon'?t let (me|us) forget\b/, "home", "set-reminder"],
  [/\b(birthday|appointments?|appt|meeting|shifts?|event|party|recital|game|practice|class)\b/, "home", "add-appointment", /\b(spent|paid|cost|bill|fund|goal|\$ ?\d)/],
  [/\b(on|to|off|onto|from) (my |our |the |a )?([a-z]+ )?(list|shopping|groceries list|grocery list|to-?do)\b|\bneed to (buy|pick up)\b|\bcheck off\b/, "lists", "add-item", /\b(subscriptions?|memberships?|cancel\w*|charge|bills?|spending|delete|entry)\b/],
  [/\b(new|another|start an?|make an?|set up an?|create an?)( [a-z]+){0,2} list\b/, "lists", "new-list"],
  [/\bpantry|we have .* left\b|\b(ran|run|running) out of\b/, "recipes", "stock-pantry"], [/\brecipes?\b/, "recipes", "add-recipe"],
  [/\b(dinner|lunch|breakfast|supper|meal)s?\b/, "home", "add-meal", /\b(spent|paid|cost|charge|bill|\$ ?\d)/],
  [/\bgoals?\b/, "bob", "change-goal", /\b(new|set ?up|start|create|make|another|transfer|move|put|send|shift|add)\b/], [/\bgoals?\b/, "bob", "set-goal", /\b(transfer|move|put|send|shift|add) (\S+ ){0,4}(to|into|in|towards?|from)\b.*\bgoal/],
  [new RegExp(`\\b(transfer|move|moved|put|send|shift|add|take|pull|sock|stash|throw|toss)\\b.*\\b(to|into|in|from|out of|towards?|over)\\b.*\\b${SIDE}\\b|\\btransfer|\\b(pay|paid)\\b.*\\b(credit card|visa|mastercard|amex|loan)\\b`), "home", "use-savings", /\b(move|moved) (?!.*\$?\d).*\b(date|day|payment|bill|charge|entry)\b/],
  [/\b(theme|dark mode|classic|modern|colou?rs?)\b/, "settings", "change-look"], [/\b(notifications?|alerts?)\b/, "settings", "add-reminders"], [/\bpassword\b/, "settings", "change-password"],
  [/\bshare\b.*\bbudget|\bbudget\b.*\bwith (my|our)\b/, "home", "share-budget"], [/\bundo\b|\bput (it|that|them) back\b/, "home", "undo-change"],
  [/\b(limit|cap|max|budget('?s)?)\b.*\b(raise|lower|bump|increase|decrease|to|by)\b|\b(raise|lower|bump|increase|set)\b.*\b(limit|cap|max|budget)\b/, "bob", "use-wavelengths"],
  [/\b(cancel|cancell?ed|stop|end|quit|drop)\b/, "recurring", "change-recurring"], [/\bskip\b/, "recurring", "skip-one"],
  [/\b(recurring|repeat\w*|subscriptions?|memberships?|monthly|weekly|yearly|every (month|week|year|two weeks|other week|payday)|each (month|week|year)|auto-?pay|rent payment|my (rent|mortgage)|my paychecks?)\b/, "recurring", "add-recurring", /\b(delete|remove|rename|edit|change|lower|fix|update|take|get rid|move|adjust|instead)\b/],
  [/\b(recurring|repeat\w*|subscriptions?|memberships?|monthly|weekly|yearly|every (month|week|year)|auto-?pay|rent payment|my (rent|mortgage)|my paychecks?)\b/, "recurring", "change-recurring"],
  [/\b(accounts?)\b/, "accounts", "add-account", /\b(checking|bank) account\b/],
  [/\b(delete|remove|rename|edit|change|fix|correct|update|move|moved|scratch|take (out|off|that)|get rid|erase|clear|mark|mess(ed)? up|wrong|instead of|supposed to be|adjust|copy|duplicate)\b/, "home", "change-entry"],
  [/\b(spent|spend|paid|pay|bought|buy|got|received|log|record|charged?|cost|purchases?|refund|rebate|gift card|bucks|dollars|deposit(ed)?)\b|\$ ?\d|\bput (it |that |this )?(down|in)\b/, "home", "add-entry"]
];
const KEYS = "delete remove cancel transfer recurring subscription membership recipe reminder pantry snapshot calculator equity settings".split(" ");
// What else to know about some of them
const NOTES = [
  [/\b(mark|check|cross)\b.*\b(paid|off|done|cleared)\b|\bas paid\b/, "change-entry", "Nothing has to be marked as paid here: an entry counts on its own day. If it was paid on another day, or for another amount, change the entry."],
  [/\b(cancel|stop|end|quit)\b/, "change-recurring", "This only takes it out of your budget. Canceling with the company itself is up to you."],
  [/./, "use-wavelengths", "A limit here belongs to a wavelength, like Wants, and it's called its max."],
  [/\bpay\b(?!(day|check))/, "add-entry", "This only writes it in your budget. It doesn't pay anyone."]
];


const lower = (text) => text[0].toLowerCase() + text.slice(1), titled = (text) => text.replace(/(^|\s)(\p{L})/gu, (all, space, letter) => space + letter.toUpperCase()).replace(/\bI\b/g, "I");

export function run(details, { way, asked, read, named, found = {} }) {
  const site = found.knows?.site || [], { style, tabs, business } = read.site(), typed = asked.toLowerCase().replace(/\u2019/g, "'").trim();
  // (The words that decide what's asked, spelled right)
  const said = typed.replace(/[a-z]{5,}/g, word => (/^(remainders?)$/.test(word) ? word : KEYS.find(key => word !== key && read.alike(word, key) && Math.abs(word.length - key.length) < 2) || word));
  const called = (home) => CALLED[home.page] || home.name, told = (step) => step[style]?.says || (typeof step[style] === "string" && step[style]) || step.says; // (In this style's words, when it has its own)
  const change = way.startsWith("Can't do/"), icons = way.endsWith("Changing an icon"), page = (id) => site.find(one => one.page === id);
  const guided = icons ? page("quick") : site.find(one => way === `Page guides/${one.guide}`) || null;
  if (!site.length) return { understood: "Finding something on the site", text: ["I couldn't bring in what I know about the pages. Please try again with a connection.", "How It Works, linked at the bottom of every page, has every part of the site."], cards: [], offers: [], figures: {}, links: [{ name: "How It Works", url: "/how-it-works.html" }] };

  // Where a part is in this style: what's on the page, or null (told in words only, or this style doesn't have it)
  const placed = (part) => (part && part[style] !== null && (part[style]?.at || part.at) ? part : null);
  const missing = (part) => !!part?.at && part[style] === null;
  const { kind, home, one } = pick();
  if (kind === "how") return task(home, one);
  if (kind === "part") return part(home, one);
  return whole(home, kind === "tour");

  // ---- Which of them it's about ----

  function pick() {
    // (A button says exactly which)
    const all = site.flatMap(home => [{ id: "page", home, kind: "page" }, { id: "tour", home, kind: "tour" }, ...home.parts.map(one => ({ id: `part ${one.id}`, home, kind: "part", one })), ...home.howTos.map(one => ({ id: `how ${one.id}`, home, kind: "how", one }))]);
    const tapped = guided && named(all.filter(one => one.home === guided).map(one => ({ id: one.id, words: [], one })))[0];
    if (tapped) return tapped.one;
    // (The page's own name and nothing else: the page. "Walk me through" it: the walk)
    const walks = WALK.test(said), bare = said.replace(/[^a-z0-9&' ]/g, "").replace(/'/g, "").replace(/^(hey|hi|ok|okay|so|um|bob|please|can you|could you|just)\b */g, "").replace(/^((where|wheres|whats|what|show|take|open|tell|bring|pull|go|find|how|get|see|i|do|does|is|are|the|me|us|we|to|up|on|my|our|about|can|need|want|in|a|an|this|here|it|use|at|look|looking|for) )+(?=.)/, "");
    const plain = strip(bare), same = (name) => { const its = name.split(" "), mine = plain.split(" "); return its.length === mine.length && its.every((word, at) => word === mine[at] || (word.length > 5 && read.alike(word, mine[at]))); }, full = site.find(home => [home.name, ...home.names].some(name => same(strip(name.toLowerCase().replace(/[^a-z0-9& ]/g, "")))));
    if (full && !change && (!guided || full === guided || plain.length > 6)) return { kind: walks || /\b(how (do|to|can)|help|explain|use)\b/.test(said) ? "tour" : "page", home: full };
    if (/\bpass ?keys?\b|\bface ?id\b|\btouch ?id\b|\bfingerprint\b|\bwindows hello\b/.test(said) && !change) return { kind: "how", home: page("settings"), one: page("settings").howTos.find(one => one.id === "add-passkey") };
    if (guided?.page === "how" && /^(where|show|open|read|find|see|take)\b.*\bhow (it|this|the site|everything|prismal planning)( all)? works\b/.test(said)) return { kind: "page", home: guided };
    // (The help or the instructions for something: that page's, whose section of How It Works is linked)
    const wanted = guided?.page === "how" && /\b(?:for|on|about|of|use|with|how) (?!to\b|how\b|the (?:site|page|whole)\b)([a-z' ]+?)(?: works?| page| section| part)?[?.!]*$/.exec(said)?.[1].replace(/\b(the|my|our|this|that|to|use|using|on|here|site|website|bob'?s?)\b/g, " ").trim().split(/\s+/).filter(Boolean);
    if (wanted?.length) {
      const has = (name) => { const its = name.toLowerCase().split(/[^a-z0-9]+/); return wanted.every(word => its.some(one => read.alike(one, word))); }, others = site.filter(home => !["how", "privacy", "login", "menu"].includes(home.page));
      const about = others.find(home => [home.name, ...home.names].some(has)) || others.find(home => home.parts.some(one => one.id !== "help" && [one.name, ...one.names].some(has)));
      if (about) return { kind: "tour", home: about };
    }
    if (icons) return { kind: "how", home: guided, one: guided.howTos.find(one => one.id === "icon-look") };
    // (Every one that's near, each a little nearer when it's the kind that's asked for)
    const where = WHERE.test(said) && !HOW_TO.test(said), how = !where && HOW.test(said) && !ABOUT.test(said), help = HELP.test(said), near = new Map(), icon = ICON.test(said) && !/\bfrom (my |the )/.test(said), acts = /\b(add|put|enter|type|log|change|fix|edit|turn|set|make|delete|remove|connect|link|start|share)\b/.test(said);
    const says = (name) => name.includes(" ") && said.replace(/[^a-z0-9& ]/g, "").includes(name.toLowerCase().replace(/[^a-z0-9& ]/g, ""));
    const add = ({ page: id, kind, id: own, near: at }, more = 0) => {
      const home = page(id), one = kind === "how" ? home?.howTos.find(item => item.id === own) : home?.parts.find(item => item.id === own); if (!home || (kind !== "page" && !one)) return;
      const key = `${id} ${kind} ${own || ""}`, worth = at + more + weigh(home, kind, own, one);
      if (!near.has(key) || near.get(key).worth < worth) near.set(key, { kind, home, one, worth, at: at + more });
    };
    function weigh(home, kind, own, one) {
      const all = says(home.name) ? 0.15 : 0;
      if (kind === "how") return all + (/icon/.test(own) && !icon ? -0.1 : own === "delete-account" && !/\b(account|everything|profile)\b/.test(said) ? -0.3 : how || change ? 0.12 : where && !acts ? -0.03 : 0.05);
      if (kind === "part") return all + (own === "help" && (!help || home !== guided) ? -0.4 : (where ? 0.03 : 0) + ([one.name, ...one.names].some(says) ? 0.08 : 0));
      return all + (where || ABOUT.test(said) ? 0.02 : how ? -0.12 : 0);
    }
    // (The page that was picked goes first, unless another's part is plainly nearer. Login is for someone who isn't signed in)
    for (const one of found.places?.page || []) add(one, /^(privacy|login|how)$/.test(guided?.page) ? 0.2 : 0.08);
    for (const one of found.places?.all || []) add(one, one.page === "login" ? -0.25 : change && one.kind !== "how" ? -0.2 : 0);
    const does = change && DOES.find(([words, , , not]) => words.test(said) && !not?.test(said));
    if (does) return { kind: "how", home: page(does[1]), one: page(does[1]).howTos.find(one => one.id === does[2]) };
    if (change) add({ page: "home", kind: "how", id: "add-entry", near: 0.78 });
    let [best] = [...near.values()].sort((a, b) => b.worth - a.worth);
    // (Asked how, and a part is nearer than any how-to: the first one that starts with it)
    const [closest] = [...near.values()].sort((a, b) => b.at - a.at), starts = how && closest?.kind === "part" && closest.home.howTos.find(item => item.steps[0].part === closest.one.id);
    if (starts && (best.one === closest.one || (best.kind === "how" && closest.at > best.at + 0.03))) best = { ...closest, kind: "how", one: starts };
    if (walks && guided && (!best || best.worth < 1.08 || best.kind !== "how")) return { kind: "tour", home: guided };
    if (ABOUT.test(said) && !where && guided && (!best || best.worth < 0.95 || /\b(page|for)\b/.test(said) || /^quick/.test(guided.page))) return { kind: "page", home: guided };
    if (/^quick/.test(guided?.page) && /\b(use|using)\b/.test(said) && !icon) return { kind: "page", home: guided };
    if (best && best.worth >= 0.7) return missing(best.one) ? { kind: "how", home: best.home, one: best.home.howTos.find(item => item.steps.some(step => step.part === best.one.id)) } : best;
    return { kind: "page", home: guided || page("home"), unsure: true };
  }
  function strip(text) { return text.replace(/^(the|my|our|a|this|bobs?) (?=.)/, "").replace(/ (page|pages|section|screen|tab|button|here|on here|for|located|please|at|thing|is|work|works|do|show|again)$/g, "").replace(/ (page|section|screen|tab|for|do|work)$/, "").trim(); }

  // ---- The way there ----

  // How to get to a page from any other, as this account's tabs have it: said after its name
  function wayTo(home) {
    const id = home.page, bar = tabs.includes(id) || id === "snapshot" || id === "menu";
    if (id === "bob") return "this page";
    if (bar) return style !== "classic" ? "its tab is at the bottom of every page" : `its ${tabs.includes(id) ? "tab" : "button"} is at the top of every page`;
    if (id === "how" || id === "privacy") return "it's linked at the bottom of every page";
    const group = { recurring: "Money", accounts: "Money", calculator: "Money", payments: "Money", business: "Money", taxes: "Money", settings: "More" }[id] || "Your Budget"; // (A page that isn't a tab goes there too)
    return `tap Menu, then ${home.name}${style !== "classic" ? `, under ${group}` : ""}`;
  }
  // Business's page is only there with Business Mode on
  function shut(home) { return home.page === "business" && !business; }
  function shutSays(home, id = "") { return id === "turn-on" ? (business ? "It's on for this budget already." : "") : shut(home) ? "Business Mode is off for this budget, so the page isn't in the Menu yet. The budget's owner can turn it on." : "";
  }
  function on(home) {
    if (/^quick/.test(home.page)) return home.page === "quicklists" ? "with the Quick Lists icon" : `with the ${home.name} icon`;
    if (home.page === "login") return "on the Login page";
    return home.page === "bob" ? "on this page" : `${/^(payments|calculator|recipes|menu|how|privacy|settings|taxes|logs)$/.test(home.page) ? "in" : "on"} ${called(home)} (${wayTo(home)})`;
  }
  function addressOf(home, id = "") { return `${home.href || read.site().address(home.page)}${id ? `#${id}` : ""}`; }

  // ---- What he says ----

  function answer(home, understood, lines, { show = null, offers = [], links = [], figures }) {
    // (A page that can't be opened from here, like an icon's, is told in words)
    const its = home.parts.some(placed) && show && !shut(home) ? { show: { page: home.page, url: addressOf(home), ...show } } : {};
    const some = [...(home.parts.some(one => one.at) || ["how", "privacy"].includes(home.page) ? [{ name: titled(called(home).replace(/^the /, "")), url: addressOf(home) }] : []), ...links];
    return { understood, text: lines.filter(Boolean).slice(0, 6), cards: [], offers: offers.filter((one, at, all) => one && one.says.length <= 30 && all.findIndex(other => other?.says === one.says) === at).slice(0, 4), figures: { page: home.page, ...figures }, links: some.slice(0, 3), ...its };
  }
  function toTask(home, how) { const [name] = how.names; return { says: titled(name), way: `Page guides/${home.guide}`, section: `how ${how.id}`, asks: /^(i |my |forgot|sign in|use)/.test(name) ? name : `how do i ${name}` }; }
  function toTour(home) { return home.tour.length > 2 && home.parts.some(placed) ? { says: titled(`Around ${called(home)}`), way: `Page guides/${home.guide}`, section: "tour", asks: `walk me through the ${home.name.toLowerCase()} page` } : null; }
  function reads(id, name) { return id ? [{ name: `${name}, in How It Works`, url: `/how-it-works.html#${id}` }] : []; }

  // A task's steps, every one of them (seven lines at most: what else to know gives way to a step)
  function task(home, how) {
    const steps = how.steps.map((step, at) => `${how.steps.length > 1 ? `${at + 1}. ` : ""}${told(step)}`), note = change && NOTES.find(([words, id]) => id === how.id && words.test(said))?.[2];
    const shown = how.steps.some(step => placed(home.parts.find(one => one.id === step.part))), lead = `${change ? "I can't change anything myself. Here's how to" : "To"} ${lower(how.name)}${shown ? `, ${on(home)}` : ""}:`;
    const rest = nearFirst(home).filter(one => one !== how);
    return answer(home, `How to ${lower(how.name)}`, [lead, ...steps, steps.length + (shut(home) ? 1 : 0) < 6 && note, shutSays(home, how.id)].filter(Boolean), {
      show: shown ? { kind: "how", id: how.id } : null, links: reads(how.read, how.name), figures: { kind: "how", id: how.id },
      offers: [...rest.slice(0, 3).map(one => toTask(home, one)), toTour(home)]
    });
  }
  // A page's how-tos, the ones nearest the question first
  function nearFirst(home) { const near = (found.places?.page || []).concat(found.places?.all || []).filter(one => one.kind === "how" && one.page === home.page), at = (how) => { const place = near.findIndex(one => one.id === how.id); return place < 0 ? 99 : place; }; return [...home.howTos].sort((a, b) => at(a) - at(b)); }
  // A part of a page: where it is, and what it does
  function part(home, one) {
    const does = home.howTos.filter(how => how.steps.some(step => step.part === one.id)), own = !placed(one), where = on(home);
    const lead = /icon$/.test(where) ? `It's part of ${home.name}, the icon for your phone's home screen: ${one.name}.` : `It's ${where}: ${one.name}.`;
    const [how] = does, steps = how && how.steps.length <= 3 && how.steps.length > 1 ? [`To ${lower(how.name)}: ${how.steps.map(told).join(" ")}`] : [];
    return answer(home, `Where to find ${one.name}`, [lead, told(one), ...steps, shutSays(home)], {
      show: own ? null : { kind: "part", id: one.id }, links: one.link ? [{ name: one.name, url: `/how-it-works.html#${one.link}` }] : reads(how?.read, how?.name), figures: { kind: "part", id: one.id },
      offers: [...does, ...nearFirst(home).filter(item => !does.includes(item))].slice(0, 3).map(item => toTask(home, item)).concat(toTour(home) || [])
    });
  }
  // A page: what it's for, how to get to it, and what's on it; or a walk through it
  function whole(home, tour) {
    const names = home.tour.filter(id => id !== "help").map(id => home.parts.find(one => one.id === id)).filter(one => one && !missing(one)).map(one => one.name), quick = /^quick/.test(home.page), login = home.page === "login";
    const lines = [home.says];
    if (quick) lines.push(style === "classic" ? `To get it, tap ${home.name} on ${home.page === "quicklists" ? "Lists" : "Home"}.` : `To get it, tap Menu, then ${home.name}, under For Your Home Screen.`);
    else if (login) lines.push("Login shows when you're signed out, so you're past it now. Logout takes you back to it.");
    else if (home.page === "bob") lines.push("You're on it now.");
    else { const path = wayTo(home); lines.push(`${path[0].toUpperCase()}${path.slice(1)}.`); }
    if (shut(home)) lines.push(shutSays(home));
    lines.push(`${tour && home.parts.some(placed) && !shut(home) ? "Show Me goes through" : "It has"} ${read.few(names, 8)}.`);
    return answer(home, tour ? `A walk through ${called(home)}` : `What ${called(home)} is for`, lines, {
      show: tour ? { kind: "tour", id: "tour" } : { kind: "part", id: home.tour[0] }, links: reads(home.read, home.name), figures: { kind: tour ? "tour" : "page", id: home.page },
      offers: [tour ? null : toTour(home), ...nearFirst(home).slice(0, 4).map(how => toTask(home, how))]
    });
  }
}
