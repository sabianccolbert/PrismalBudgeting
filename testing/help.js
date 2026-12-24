// Testing, Help: what each page's ? at the top says, a line for each thing that can be done there.
"use strict";

const HELP = {
  home: ["Home", [
    ["Read a day", "The top right number is In Bank at the end of the day. The marks under it are its entries, with how many of each: red ones point down for costs, and green ones up for gains. A triangle is Regular, an arrowhead Hidden, and two bars a Transfer."],
    ["A day's colors", "Red from the bottom ends below $0. An orange corner is a meal the Pantry is short for, and a yellow one a placeholder. A yellow bar with a bell is a reminder. View has the whole key."],
    ["Open a day", "Tap it, and it opens under the five weeks. ‹ and ›, the arrow keys, or a swipe go to the next day. Tap it again to close it."],
    ["See more without opening it", "With a mouse, hold a day down and slide across the others to magnify each one. On a phone, pinch, or hold a day and slide. View's Zoom lists every line of every day."],
    ["Go somewhere else", "‹ and › go a month at a time, Today comes back, and the month's name opens a calendar to pick any day."],
    ["Add something", "The + in the dock starts on today. An open day's + starts on that day."],
    ["Undo something", "The counter at the top has Undo, Redo, and what your other devices changed. Ctrl+Z and Ctrl+Y work too."]]],
  day: ["An Open Day", [
    ["In Bank", "Tap the big number to type what the bank says. The difference goes on that day as an entry titled Catchup."],
    ["An entry", "Tap one to change it. Hold it down, or right-click it, for Edit, Move, Copy, and Delete."],
    ["A bell", "It has a reminder. Tap the bell once you've seen it."],
    ["The three checks", "Show or hide the budget, the calendar, and meals."],
    ["The hours", "Entries at the same time sit side by side. The dashed part above one is how long it takes to get there. List shows them as a list."]]],
  kitchen: ["Kitchen", [
    ["The Pantry", "What you have. Give a food a Low At number, and it goes on the Shopping list once it's that low."],
    ["Recipes", "Tap + on one to put it on the calendar, once or repeating."],
    ["Short", "An empty bowl means the Pantry doesn't have enough: for a meal that's coming, or to make that recipe now. What's missing is on the Shopping list."],
    ["Your Foods", "Every food you've used. Give one other names, and they all count as the same food."]]],
  lists: ["Lists", [
    ["Groups", "The buttons at the top pick which lists show. Edit Groups adds, renames, and moves them."],
    ["Checking off", "Tap the box. It stays, crossed out, until Remove Checked. One that repeats comes back on its next day."],
    ["From the kitchen", "The Shopping list also shows foods that are low, and foods your meals need. They come off once the Pantry has enough."]]],
  bob: ["Bob", [
    ["Highlights", "A line from each of his cards that's on."],
    ["Bob's Bits", "Tap one to open it. Its switches turn it on, and let it warn you on Home."],
    ["Wavelength Planning", "What your money is for: Needs, Wants, and Future to start. The longer the stretch, the more went there."],
    ["Spectrum Graph", "Add any lines to compare them. Tap a line's name to color it or hide it."]]],
  snapshot: ["Snapshot", [
    ["Edit", "The pencil at the top lets you add cards, drag them by their bars, and take them off."],
    ["Compacted", "One card that holds others, each on one line. Drop a card on another's middle to make one."],
    ["On your home screen", "Add To Home Screen makes an icon that opens this page with no login."]]],
  menu: ["Menu", [["What's here", "Every page that isn't in the dock, the pages for your phone's home screen, and Logout. Settings' Dock And Tabs picks what's in the dock."]]],
  recurring: ["Recurring", [
    ["Add one", "Say how often it comes and when it starts, and it lands on every day it should."],
    ["Change one day", "Change that day's entry on Home. A change here is for every day from today on."],
    ["Until $0", "For a payment to an account: it ends the payments on the day the account is paid off."],
    ["Edit", "Drag rows into order, add sections, and delete what's checked."]]],
  equity: ["Equity", [
    ["Balances", "Type what an account holds today, and its Hidden and Transfer entries change it from then on."],
    ["Transfer or Hidden", "A Transfer goes between In Bank and the account. A Hidden entry changes only the account, like paying with cash."],
    ["Interest", "Add its rate, and the interest lands by itself on the day it's added."]]],
  budgets: ["Budgets & Calendars", [
    ["Budgets", "Each is whole on its own. Share one, and you both see changes within seconds."],
    ["Calendar Fractals", "Your calendars. Per Budget makes one the budget's, so everyone in it sees it."],
    ["Paychecks from shifts", "Add your work calendar and your pay, and each paycheck lands on its payday."],
    ["Spreadsheets", "Pick which cells hold the dates and amounts. The calendar follows the sheet as it changes."]]],
  paycheck: ["Paycheck Calculator", [["Work one out", "Fill in what you know, and tap Calculate. A blank box counts as 0."], ["Crystals", "Save the boxes under a name to fill them in with a tap."], ["In Bank with it", "See what the paycheck does to In Bank, in place of one you have or on top of it."]]],
  accrual: ["Accrual Calculator", [["Owed or Saved", "Owed says when it's paid off. Saved says when it reaches your goal."], ["Extra", "Type a little more each time to see how much sooner, and what it saves."], ["Gems", "Save the boxes under a name. A goal can follow a gem."]]],
  logs: ["Change Logs", [["What's new", "Changes your other devices made are marked New until you leave the page."], ["Undo any of them", "Undo puts back what was there before that change, on every device."], ["Look closer", "Tap a row to see what it changed. The magnifying glass searches them."]]],
  business: ["Business", [["Where it comes from", "Your entries. A gain is revenue and a cost is an expense. Transfers count nowhere."], ["Assets", "Things the business keeps. They're not expenses by themselves."], ["Owners", "Contributions add to an owner's capital, and Distributions come off it."]]],
  taxes: ["Taxes", [["Answer what you can", "Not Sure skips a question. The plan follows your answers."], ["What stays private", "Your answers and your W-2 stay on this device."], ["The estimate", "It's only an estimate. Your real tax can be different."]]],
  settings: ["Settings", [["Find a card", "Go To opens it. Each card also folds by its title."], ["This device, or your account", "Themes, sounds, and motion are this device's. The rest goes with your account."]]],
  stars: ["The Stars", [["W A S D, and Q E Z X", "Push them up, left, down, or right, and the four ways between."], ["Y U I, H J K, B N M", "Pull them toward a spot on the screen, laid out like the keys. O is the same around your pointer."], ["V and G", "Slow them down, or speed them up."], ["P", "Turns their drift around."], ["L", "Breaks the lines. They grow back in a few seconds."], ["R T F C", "Pong: the paddles on the four sides move left, right, up, or down, and one star is the ball."], ["Your pointer, and a tap", "Moving it stirs the stars near it. A tap makes them burst away."]]],
  "quick-budget": ["Quick Budget", [["What it's for", "Adding an entry in seconds, with no login."], ["When it joins", "Right away on your next visit from this phone. Until then, Waiting can change it or take it back."], ["One tap from your Lock Screen", `On an iPhone, open Shortcuts, make one with Open URLs, and paste this page's link. Then add it to the Lock Screen, the Action button, or Back Tap. ${btn("Copy Link", "say|This copies your icon's private link. The preview has none", "small")}`], ["In Bank on your watch", "Send yourself the link and tap it on an Apple Watch: it shows In Bank today and the Lowest, big."], ["Offline", "It shows what it had last, and sends what you add once you're back."]]],
  "quick-calendar": ["Quick Calendar", [["What it's for", "Your calendar with no login, and none of your budget."], ["Shards", "Entries you add often, saved to fill the form in with a tap. Each keeps its times, or leaves them to you."], ["Another device's changes", "They join on their own when that device's budget opens, or right away with Full Editing on in Settings."]]],
  "quick-lists": ["Quick Lists", [["What it's for", "Your lists with no login, like at the store. It can't see your budget."]]]
};
WINDOWS.help = (topic) => {
  const [title, lines] = HELP[topic] || HELP.home;
  return { title: `Help: ${title}`, body: `<dl class="helpLines">${lines.map(([name, words]) => `<div><dt>${name}</dt><dd>${words}</dd></div>`).join("")}</dl>
    ${topic === "home" || topic === "day" ? `<details class="keyBox"><summary>What The Marks Mean ${icon("down", 16)}</summary>${marksKey()}</details>` : ""}
    ${buttons(link("How Prismal Planning Works", "guide", "btn"), topic === "business" || inBusiness() ? btn("Help With Business Entries", "open|bizHelp") : "", btn("Close", "close", "plain"))}` };
};
