// An idea for the site or for him: thanks, and Suggest this with their words. When the site has it already, that's said first.
// (See Bob/Budget.js for what a tool is given and gives back.)

const HAVE = [
  [/\b(remind\w*|alerts?|notif\w*|warn\w*)\b/, "There's some of that now: entries and list items can remind you, and Settings has a daily update and low-balance warnings.", "how do i get reminders"], [/\b(dark|light|theme|colou?rs?|background)\b/, "Settings has a style and a theme to pick, if one of those is close.", "how do i change the theme"], [/\b(shar(e|ed|ing)|partner|wife|husband|roommate|family|together)\b/, "A budget can be shared already, to look at or to edit, from the budget's name on Home.", "how do i share my budget"],
  [/\b(import|csv|excel|spreadsheets?|sheets?|export)\b/, "A Google spreadsheet can be connected already, on Budgets, Calendars & Spreadsheets.", "how do i connect a spreadsheet"], [/\b(categor\w*|tags?|groups?|labels?)\b/, "Wavelengths sort your spending into groups already, on Bob's page, with a limit for each if you like.", "how do wavelengths work"], [/\b(recurring|repeat\w*|automatic\w*|subscriptions?)\b/, "Recurring Entries puts a repeating bill or paycheck on every day it lands.", "how do i add a recurring entry"],
  [/\b(goals?|save for|saving for)\b/, "Goals, on Bob's page, already work out what to set aside for something by its day.", "how do i add a goal"], [/\b(graphs?|charts?|trends?)\b/, "Snapshot has graphs you can pick from, and so does Bob's page.", "how do i add a graph to snapshot"]
];

export function run(details, { asked }) {
  const said = asked.toLowerCase(), have = HAVE.find(([words]) => words.test(said));
  return { understood: "An idea", text: ["Thank you. I can't add it myself, but the people who make this site read every suggestion.", ...(have ? [have[1]] : []), "Tap Suggest This to send them your words. It doesn't say who you are, or send anything from your budget."], cards: [], offers: have ? [{ says: "How That Works", way: "How It Works/How it works", asks: have[2] }] : [], figures: {}, suggest: true };
}
