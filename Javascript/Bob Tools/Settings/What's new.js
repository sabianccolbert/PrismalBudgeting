// What's new on the site: the newest of Settings' Updates, the ones since a day, or the ones about something, in the site's
// own words. (See Bob/Budget.js for what a tool is given and gives back; found.updates is Bob/Ready.js's.)

const ASKING = new Set(("a an the my our your i we me us you it its is are was were be been do does did have has had got get getting to of on in at for from with about and or any anything some something thing things that this those these there here can could would will should "
  + "what what's whats which when how show see tell look list give new news newest update updates updated updating change changes changed changing feature features release releases notes note version versions fix fixes fixed latest lately recent recently last since so far now yet already still again site website app page pages add added adding make made let lets way ways "
  + "track tracking tracks handle handles handled handling work works working group groups grouped grouping sort keep keeps bob they them their hey hi hello ok please thanks know find out during before after between day days week weeks month months year years today yesterday anyone actually even just really different differently lately one two more than up set use used using want wanted trying try think say said budget money much while ago did come came out anything changelog").split(" "));

export function run(details, { asked, read, found = {} }) {
  const said = asked.toLowerCase(), { day, away, plural, list } = read, updates = found.updates || [];
  const lines = [], figures = {}, offers = [{ says: "What Changed In My Budget", way: "Change Logs/What changed", asks: "what changed lately" }, { says: "Something Isn't Working", way: "How It Works/Site trouble", asks: "something isn't working" }], links = [{ name: "All The Updates", url: "/settings.html#updatesHeading" }];
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  if (!updates.length) return { understood: "What's new on the site", text: ["The list of updates didn't load just now. Settings has it, under Updates."], cards: [], offers, figures, links };
  // ("12.28.2026.A": the day it came out)
  const dated = updates.map(one => { const [month, date, year] = one.version.split(".").map(Number); return { ...one, date: read.dateOf(year, month - 1, date) }; }).filter(one => !isNaN(one.date));
  const time = read.period(details.dates, { from: dated[dated.length - 1].date, to: read.today }), those = time.given ? dated.filter(one => time.spans.some(span => one.date >= span.from && one.date <= span.to) && !time.leaves(one.date)) : dated;
  const words = (text) => text.toLowerCase().split(/[^\p{L}\d']+/u).filter(Boolean), dates = words(details.dates.map(one => one.said || "").join(" ")), wanted = [...new Set(words(said))].filter(word => word.length > 2 && !ASKING.has(word) && !["updates", "changed", "features", "fixes", "release", "version", "site"].some(one => word.length > 3 && read.alike(word, one)) && !dates.includes(word) && !/^\d+$/.test(word));
  const items = (some) => some.flatMap(one => [...one.bigger, ...one.smaller].map(text => ({ text, date: one.date, version: one.version }))), hits = (one) => { const mine = words(one.text); return wanted.filter(word => mine.some(other => read.alike(word, other))).length; };
  const near = wanted.length ? items(those).map(one => ({ ...one, hits: hits(one) })).filter(one => one.hits >= Math.min(2, wanted.length)).sort((a, b) => b.hits - a.hits) : [], about = near.length && (near[0].hits > 1 || wanted.length === 1);
  figures.count = those.length; figures.last = those[0]?.date || null;

  if (about) {
    const best = near.filter(one => one.hits === near[0].hits).slice(0, 3); figures.last = best[0].date;
    say(`${plural(near.length, "update")} ${near.length === 1 ? "is" : "are"} about that. The newest came out on ${day(best[0].date)}, ${away(best[0].date)}.`); for (const one of best) say(one.text);
  } else {
    if (wanted.length > 1 && !/\b(what'?s new|whats new|release notes|new features?)\b/.test(said)) say(`No update${time.given ? ` ${time.words}` : ""} is about that, as far as I can find.`);
    if (!those.length) { say(`Nothing new came out ${time.words}.`); say(`The newest update is ${dated[0].version}, from ${day(dated[0].date)}, ${away(dated[0].date)}.`); fill(dated); } else {
      say(those.length === 1 ? `One update came out ${time.given ? time.words : "so far"}: ${those[0].version}.` : time.given ? `${plural(those.length, "update")} came out ${time.words}. The newest is ${those[0].version}, from ${day(those[0].date)}.` : `The newest update is ${those[0].version}, from ${day(those[0].date)}, ${away(those[0].date)}.`); fill(those);
    }
  }
  // The bigger changes first, then the newest smaller ones
  function fill(some) { const large = some.flatMap(one => one.bigger), small = some.flatMap(one => one.smaller), all = [...large.slice(0, 3), ...small]; for (const text of all) if (lines.length < 5 && text.length < 260) say(text); const rest = large.length + small.length - (lines.length - 1); if (rest > 0 && some === those) say(`Settings lists ${rest > 1 ? "the rest" : "one more"}, under Updates.`); }
  const kept = list(wanted.slice(0, 3));
  return { understood: about ? `Updates about ${kept}${time.given ? `, ${time.words}` : ""}` : `What's new on the site${time.given ? `, ${time.words}` : ""}`, text: lines.slice(0, 6), cards: [], offers, figures, links };
}
