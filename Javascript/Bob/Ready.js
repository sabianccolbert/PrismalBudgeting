// What some of Ask Bob's tools need that his page doesn't have until they're asked: the calendar, the year's tax figures,
// the site's updates, what How It Works says, his reference, and what an answer's cards are drawn with. Each is brought in the first time
// it's needed, and only reads.
//   const found = await ready("Home/Calendar", { way, question, pages, places });
//     the tool's id and the way it was asked (index.json); pages(question) is his worker's read(), what the site's pages say
//     about the question, and places(question, page) its place(), the parts and how-tos nearest it
//     found: { pages, places, updates, knows, daysOff, book } for the tool's run(), each only for the tools that use it
//     places: { page (those of the page whose guide was picked), all (any page's) }
//     knows: Reference.js's { words, pairs, figures (each one's work by its id), site }; daysOff(from, to): Holidays.js's
//     book: Cook.js's cookbook, of the recipes in Recipes.js
//   await readyCards(answer.cards);      before they're drawn (SnapshotCards.make, Snapshot Page.js)
//   await kitchen();                     whether the kitchen's windows are here, for Add To My Recipes and a plan (Kitchen UI.js)
//   await holidays(from, to);            the holidays' days, which Details.js knows their names by
// A part that couldn't come (no connection) is left out, and the tool says what it can without it.
// It imports nothing: assetUrl is Boot.js's, which gives a file's address with its fingerprint.

const coming = new Map();
const once = (key, bring) => {
  if (!coming.has(key)) coming.set(key, bring().catch(() => { coming.delete(key); return null; }));
  return coming.get(key);
};
// One of the site's scripts, unless the page has it already (there: whether what it makes is here)
const script = (name, there) => once(name, () => new Promise((done, fail) => {
  if (there()) return done(true);
  const tag = document.createElement("script");
  tag.src = window.assetUrl(`/Javascript/${name}.js`);
  tag.onload = () => done(true);
  tag.onerror = () => { tag.remove(); fail(new Error(`${name} didn't come`)); };
  document.body.append(tag);
}));

async function calendar() {
  if (await script("Holidays", () => !!window.Holidays) && await script("Fractals", () => !!window.Fractals)) await Fractals.load();
}
// The plan's year, and this calendar year when it's another one: each checked against the IRS's own pages once a visit
async function taxes() {
  if (!await script("Calendars", () => typeof Calendars !== "undefined") || !await script("Taxes", () => typeof Taxes !== "undefined")) return;
  const now = today.getFullYear(), years = [today.getMonth() === 11 ? now : now - 1, now].filter((year, at, all) => Taxes.YEARS[year] && all.indexOf(year) === at);
  for (const year of years) await once(`checked ${year}`, () => Taxes.checkLive(year));
}
// Settings' Updates, newest first: [{ version, bigger [words], smaller [words] }]
const updates = () => once("updates", async () => {
  const page = new DOMParser().parseFromString(await (await fetch("/settings.html")).text(), "text/html");
  return [...page.querySelectorAll(".updatesRelease")].map(release => {
    const kinds = Object.fromEntries([...release.querySelectorAll(".updatesKind")].map(kind => [kind.textContent.startsWith("Bigger") ? "bigger" : "smaller", [...(kind.nextElementSibling?.children || [])].map(item => item.textContent.replace(/\s+/g, " ").trim())]));
    return { version: release.querySelector("h4")?.textContent.trim() || "", bigger: kinds.bigger || [], smaller: kinds.smaller || [] };
  }).filter(release => release.version && release.version !== "Coming Next");
});

const knows = () => once("knows", async () => {
  const { WORDS, PAIRS, FIGURES, SITE } = await import(window.assetUrl("/Javascript/Bob/Reference.js"));
  return { words: WORDS, pairs: PAIRS, figures: Object.fromEntries(FIGURES.map(one => [one.id, one.work])), site: SITE };
});

const book = () => once("book", async () => {
  const [recipes, { cookbook }] = await Promise.all(["Recipes", "Cook"].map(name => import(window.assetUrl(`/Javascript/Bob/${name}.js`))));
  return cookbook(recipes);
});

// The calendar's and the lists' cards need those pages' scripts too
export async function readyCards(cards) {
  const types = cards.filter(one => !one.entries && !one.rows && !one.steps).map(one => one.type);
  if (types.some(type => type.startsWith("calendar."))) await calendar();
  if (types.some(type => type.startsWith("lists."))) await script("Lists", () => !!window.Lists);
  if (types.length) await script("Snapshot Page", () => !!window.SnapshotCards);
}
export const kitchen = () => script("Kitchen UI", () => !!window.KitchenUI);
export async function holidays(from, to) {
  return await script("Holidays", () => !!window.Holidays) ? Holidays.between(from, to) : [];
}

export async function ready(tool, { way = "", question = "", pages = null, places = null } = {}) {
  const found = {};
  if (tool === "Home/Calendar") await calendar();
  if (tool.startsWith("Taxes/")) await taxes();
  if (tool === "Recipes/Kitchen") found.book = await book();
  if (tool === "Settings/What's new") found.updates = await updates();
  if (/^(How It Works\/How it works|Money basics\/Words)$/.test(tool) && pages) found.pages = await pages(question).catch(() => null);
  if (/^(Money basics|Page guides)\//.test(tool)) found.knows = await knows();
  if (tool === "Page guides/Guide" && places) {
    const mine = way === "Page guides/Changing an icon" ? "quick" : found.knows?.site.find(one => way === `Page guides/${one.guide}`)?.page;
    const [page, all] = await Promise.all([mine ? places(question, mine) : [], places(question)].map(asked => Promise.resolve(asked).catch(() => [])));
    found.places = { page, all };
  }
  if (tool === "Money basics/Date math") found.daysOff = await script("Holidays", () => !!window.Holidays) ? window.Holidays.daysOff : null;
  return found;
}
