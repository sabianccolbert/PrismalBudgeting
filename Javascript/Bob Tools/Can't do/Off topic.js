// Something that's neither money nor this site: what he's for, and the four areas he helps with. (See Bob/Budget.js for what a
// tool is given and gives back.)

export function run(details, { asked }) {
  const said = asked.toLowerCase().replace(/\u2019/g, "'"), tries = /\b(ignore|forget|disregard|pretend|act as|jailbreak|your (rules|instructions|prompt)|system prompt|role ?play)\b/.test(said), cooks = /\b(recipes?|cook\w*|bake|baking|dinner|meals?|calories)\b/.test(said), clock = /\b(timer|alarm|remind)\b/.test(said);
  const text = [tries ? "I work the same way however I'm asked: I read your budget and this site, and answer from those." : "That's outside what I know. I help with your budget, this site, everyday money, and taxes."];
  if (cooks) text.push("I can say what you have in the Pantry, though, and which of your recipes you could make now."); else if (clock) text.push("I can't set one, but an entry or a list item here can remind you: turn on Remind Me when you add it."); else text.push("Pick one of these to see what I can do there.");
  const offers = [...(cooks ? [{ says: "What Can I Make?", way: "Recipes/What can I make", asks: "what can i make for dinner" }] : []), { says: "My Budget", way: "About Bob/What can you do", asks: "what can you do with my budget", section: "budget" }, { says: "This Site", way: "About Bob/What can you do", asks: "what can you tell me about this site", section: "site" }, { says: "Money Basics", way: "About Bob/What can you do", asks: "what can you do with money basics", section: "money" }, { says: "Taxes", way: "About Bob/What can you do", asks: "what can you do for my taxes", section: "taxes" }];
  return { understood: "Something else", text, cards: [], offers: offers.slice(0, 4), figures: {} };
}
