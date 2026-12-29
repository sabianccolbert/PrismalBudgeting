// Change Logs: what changed in the budget, when, and from which device: the newest changes, or the ones to a title, on some
// days, or of one kind (added, edited, deleted). (See Bob/Budget.js for what a tool is given and gives back.)

const KINDS = [
  { id: "deleted", name: "Deleted", words: /\b(delet\w+|remov\w+|erase[ds]?|gone|disappear\w*|got rid of|take[n]? out|took out)\b/, test: /delete|remove|clear/i },
  { id: "moved", name: "Moved", words: /\b(mov(e|ed|ing)|reschedul\w+)\b/, test: /move/i },
  { id: "added", name: "Added", words: /\b(add(ed|ing)?|new|created?|set up|put in|entered?|posted)\b/, test: /new|add|quick entry/i },
  { id: "edited", name: "Edited", words: /\b(edit(ed|s|ing)?|renam\w+|updat\w+)\b/, test: /edit|change|rename|update/i }
];
const WHO = /\b(who|whose|which (phone|device|tablet|computer)|from (which|what) (phone|device))\b/, UNDO = /\b(undo|mess(ed)? up|by accident|accident\w*|mistake|oops|put (it|that) back|get (it|that) back|bring (it|that) back)\b/, WHEN = /^\W*(when|what day|what time)/;

export function run(details, { asked, read }) {
  const said = asked.toLowerCase(), { weekday, away, list, few, plural } = read, changes = read.changes();
  const lines = [], cards = [], offers = [], figures = {};
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  const clock = (time) => { const [hour, minute] = time.split(":").map(Number); return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`; };
  const parts = (one) => one.details.map(part => part.replace(/\$-(?=\d)/g, "-$").replace(/\s+/g, " ").trim()).filter(Boolean), subject = (one) => { const first = parts(one)[0] || ""; return /^[\w ]{2,20}: /.test(first) ? first.slice(first.indexOf(": ") + 2) : ""; }, more = (one) => parts(one).slice(subject(one) ? 1 : 0).filter(part => part.length < 90).slice(0, 2).join(", ");
  const about = (one) => `${one.action}${subject(one) ? ` (${subject(one)})` : ""}`, at = (one) => `${weekday(one.date)} at ${clock(one.time)}`;
  const time = read.period(details.dates, { from: read.oldest(), to: read.today }), inTime = (one) => !time.given || (time.spans.some(span => one.date >= span.from && one.date <= span.to) && !time.leaves(one.date));
  const kind = KINDS.find(one => one.words.test(said) && changes.some(change => one.test.test(change.action))) || null, WORDS = /\b(changed?|changes|changing|history|edit(s|ed|ing)?|logs?|budget|entry|entries|did|show|recent|recently|last|latest|happened|bill|price|cost|amount|goal|money|spending|total|bank|updated?|moved?|added|deleted|who|when|back|mess|new|set|list|earlier|lately|everything|anything|switch(ed)?|due|date|screw(ed)?|up|time|fees?|account|regarding|about)\b/gi;
  const names = [...new Set([...details.names.map(one => one.name), ...details.words].map(word => word.replace(WORDS, " ").replace(/\s+/g, " ").trim().replace(/^((of|on|to|for|the|my|our|in|a|that|i|we) ?\b)+|( ?\b(of|on|to|for|the|my|our|in|a))+$/gi, "").trim()).filter(Boolean))], words = (text) => text.toLowerCase().split(/[^\p{L}\d']+/u).filter(Boolean), has = (one) => { const mine = words(parts(one).join(" ")); return names.some(name => words(name).every(word => mine.some(other => read.alike(word, other)))); };
  const mine = names.length ? changes.filter(has) : changes, label = names.length && mine.length ? list([...new Set(mine.map(subject).filter(Boolean))].slice(0, 2)) || names[0] : names[0] || "", some = mine.filter(inTime), those = kind && some.some(one => kind.test.test(one.action)) ? some.filter(one => kind.test.test(one.action)) : some, only = those !== some;
  const understood = `${names.length ? `Changes to ${mine.length ? label : names[0]}` : "What changed in this budget"}${only ? `, ${kind.name.toLowerCase()}` : ""}${time.given ? `, ${time.words}` : ""}`;
  Object.assign(figures, { count: those.length, last: those[0]?.date || null });

  if (!changes.length) say("Change Logs is empty: nothing has changed in this budget yet.");
  else if (!those.length) {
    say(names.length && !mine.length ? `Change Logs has nothing about "${names[0]}".` : `Nothing${names.length ? ` about ${label}` : ""} changed ${time.words}, by Change Logs.`);
    const last = mine[0] || changes[0]; say(`The newest change${mine.length && names.length ? ` to ${label}` : " of any kind"} was ${about(last)} on ${at(last)}.`); figures.last = last.date;
  } else {
    const [first, ...rest] = those, extra = more(first);
    if (WHEN.test(said) || WHO.test(said)) newest(); else { say(`${plural(those.length, "change")}${only ? ` (${kind.name.toLowerCase()})` : ""}${names.length ? ` to ${label}` : ""}${time.given ? ` ${time.words}` : " in Change Logs"}.`); newest(); }
    function newest() { say(`The newest is ${about(first)}, on ${at(first)}, ${away(first.date)}${first.by ? `, from ${first.by}` : ""}.`); if (extra) say(`It says ${/^[A-Z][\w ]*: /.test(extra) ? extra : `"${extra}"`}.`); }
    if (rest.length) say(`Before that: ${few(rest, 3, one => `${about(one)} on ${weekday(one.date)}`)}.`);
    const from = [...new Set(those.map(one => one.by).filter(Boolean))]; if (from.length > 1 && WHO.test(said)) say(`They came from ${list(from.slice(0, 4))}.`);
    if (!names.length && those.length > 4) { const by = new Map(); for (const one of those) by.set(one.action, (by.get(one.action) || 0) + 1); say(`By kind: ${few([...by].sort((a, b) => b[1] - a[1]), 3, ([action, many]) => `${action} (${many})`)}.`); }
    cards.push({ type: "rows", title: "Change Logs", rows: those.slice(0, 12).map(one => ({ name: about(one), note: `${weekday(one.date)} ${clock(one.time)}`, amount: null })) });
  }
  if (UNDO.test(said) && changes.length) say("In Change Logs, Undo at the right of a row puts back what was there before that change, on any of your devices.");
  if (WHO.test(said) && changes.length && lines.length < 5) say("Change Logs names the device a change came from, by the name it has in Settings.");

  const offer = (says, way, asks) => { if (asks !== said) offers.push({ says, way, asks }); };
  if (names.length || time.given || only) offer("The Newest Changes", "Change Logs/What changed", "what changed lately");
  if (!KINDS[0].words.test(said) && changes.some(one => KINDS[0].test.test(one.action))) offer("What Was Deleted", "Change Logs/What changed", "what got deleted");
  const entry = details.names.find(one => /entry|recurring/.test(one.kind)); if (entry) offer("Its Entries", "Home/Search", `find ${entry.name.toLowerCase()}`);
  if (/\b(spend|spending|cost|total|savings?|bank)\b/.test(said)) offer("How My Spending Changed", "Home/Compare", "compare this month's spending to last month"); offer("What's New On The Site", "Settings/What's new", "what's new on the site");
  return { understood, text: lines.slice(0, 6), cards, offers: offers.slice(0, 4), figures, links: [{ name: "Change Logs", url: "/menu/logs.html" }] };
}
