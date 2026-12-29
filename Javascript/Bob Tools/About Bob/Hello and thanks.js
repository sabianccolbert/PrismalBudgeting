// A hello, a thank-you, kind words, or a goodbye, answered in a line. (See Bob/Budget.js for what a tool is given and gives back.)

export function run(details, { asked }) {
  const said = asked.toLowerCase().replace(/\u2019/g, "'"), hour = /\b(morning|afternoon|evening)\b/.exec(said)?.[1];
  const [kind, line] = /\b(bye|goodbye|good ?night|see (you|ya)|later|talk (soon|later)|cya|night)\b/.test(said) ? ["bye", "Bye for now. I'll be right here."] : /\b(thanks?|thank you|thx|ty|appreciate\w*|grateful)\b/.test(said) ? ["thanks", "You're welcome."] : /\b(good (job|work|bot|stuff)|great|nice|awesome|love|best|perfect|amazing|cool|smart|helpful|well done|wow)\b/.test(said) ? ["praise", "Thank you. That's good to hear."] : /\b(how are|how's it|hows it|how is it|what's up|whats up|sup|how you|how have you)\b/.test(said) ? ["how", "I'm doing well, thanks for asking."] : ["hello", hour ? `Good ${hour}.` : "Hi there."];
  const text = [line, ...(kind === "hello" || kind === "how" ? ["Ask me about your budget, this site, money, or taxes, in your own words."] : [])];
  const offers = kind === "bye" ? [] : [{ says: "A Quick Check-Up", way: "Bob/Bob's tips", asks: "any tips for me today" }, { says: "What's Due", way: "Home/Coming up", asks: "what's due in the next 2 weeks" }, { says: "What Can You Do?", way: "About Bob/What can you do", asks: "what can you do" }];
  return { understood: { bye: "A goodbye", thanks: "A thank-you", praise: "Kind words", how: "How I am", hello: "A hello" }[kind], text, cards: [], offers, figures: { kind } };
}
