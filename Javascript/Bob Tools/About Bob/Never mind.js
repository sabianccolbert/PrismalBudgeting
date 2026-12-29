// "Never mind", or "start over": he drops what he asked, and clears the conversation when that's what's meant (fresh: true, which
// his card acts on). (See Bob/Budget.js for what a tool is given and gives back.)

export function run(details, { asked }) {
  const said = asked.toLowerCase(), fresh = /\b(start(ing)? (over|again|fresh)|reset|clear (this|it|all|everything|the (chat|conversation|screen))|new (chat|conversation)|wipe)\b/.test(said), undo = /\b(entry|entries|bill|payment|charge|purchase|undo)\b/.test(said);
  const text = [fresh ? "Okay, starting over." : "Okay, never mind that."]; if (undo) text.push("If you meant something in your budget, I can't take it back myself: Undo is on Home, and Change Logs has the older changes.");
  return { understood: fresh ? "Starting over" : "Never mind", text, cards: [], offers: [{ says: "What Can You Do?", way: "About Bob/What can you do", asks: "what can you do" }], figures: { fresh }, ...(fresh && !undo ? { fresh: true } : {}) };
}
