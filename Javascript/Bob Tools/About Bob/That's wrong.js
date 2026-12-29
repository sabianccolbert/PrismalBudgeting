// Told his last answer missed: his next nearest tools for the last question, and Suggest this with its words. found.last is
// what his card keeps of it: { asked, way, tools [the ways nearest it, the first the one that answered] }. (See Bob/Budget.js
// for what a tool is given and gives back.)

export function run(details, { found = {}, names = {} }) {
  const { last } = found, others = (last?.tools || []).filter(one => one !== last.way).slice(0, 3);
  if (!last) return { understood: "Something I got wrong", text: ["Sorry about that. Ask me again in other words, and I'll have another go.", "The line at the top of each answer says what I took you to mean. If that's off, a word like \"spent\", \"due\", or \"goal\" usually sets me straight."], cards: [], offers: [{ says: "What Can You Do?", way: "About Bob/What can you do", asks: "what can you do" }], figures: {} };
  return { understood: "Something I got wrong", text: [`Sorry, I missed what you meant by "${last.asked.slice(0, 120)}".`, others.length ? "Was it one of these? If not, try it in other words." : "Try it in other words, and I'll have another go."], cards: [], offers: others.map(way => ({ says: (names[way] || way.split("/")[1]).slice(0, 30), way, asks: last.asked })), figures: { others: others.length }, suggest: { words: last.asked, about: last.way } };
}
