// Asked to do, fill in, or file someone's taxes: he can't, and says what helps instead. (See Bob/Budget.js for what a tool is
// given and gives back.)

export function run(details, { asked }) {
  const said = asked.toLowerCase(), state = /\bstate\b/.test(said), amend = /\b(amend|redo|fix|correct)\w*\b/.test(said), offers = [{ says: "How To File For Free", way: "Taxes/Free filing", asks: "how can i file for free" }, amend ? { says: "Fixing A Filed Return", way: "Taxes/Refund status", asks: "how do i amend my return" } : { says: "What To Gather", way: "Taxes/What to gather", asks: "what do i need to file my taxes" }, { says: "Tax Deadlines", way: "Taxes/Deadlines", asks: "when are taxes due" }, { says: "My Estimate", way: "Taxes/My estimate", asks: "what will i owe this year" }];
  return {
    understood: "Doing your taxes", cards: [], offers, figures: {}, links: [{ name: "Taxes", url: "/menu/taxes.html" }],
    text: ["I can't do your taxes, fill in a form, or file anything. I only read what's in your budget.", "The Taxes page is the next best thing: it asks about your year, then lays out each step for filing them yourself.", ...(state ? ["Its plan has a step for your state's return too."] : []), "For someone to do them with you at no cost, the IRS trains volunteers (VITA) who help people with low or middle incomes, and people 60 and older."]
  };
}
