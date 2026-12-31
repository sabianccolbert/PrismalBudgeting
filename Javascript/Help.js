// Help: what the ? beside a thing opens when there's more to say than a line or two (window.Help). Each topic is a
// heading and a short list, in one place:
//   - one that a window on any page needs (New Entry, Search, the changes) is in TOPICS here;
//   - the rest are in their own page's Help (#helpView), each a <details class="helpTopic" data-topic="its name">.
// A page's Help is a few words about the page, then its topics as rows that open. A row for a topic of TOPICS is written
// empty in the page and filled in here. Anything with data-help="a topic's name" opens that topic by itself, in a window
// over whatever it's in (Layout.js openMadeHelp), and a link to a topic in a topic opens there too, with a way back.
// data-beside="a selector" on a row puts a ? beside that heading on the page (a card drawn later asks with Help.button).
window.Help = (() => {
  "use strict";

  const CLASSIC = window.STYLE === "classic";
  // The words that differ between the two styles
  const say = (modern, classic) => (CLASSIC ? classic : modern);
  const link = (topic, words) => `<button type="button" class="helpLink" data-help="${topic}">${words}</button>`;
  // A topic's list: [what it's about, the rest], or just the words
  const list = (...items) => `<ul>${items.filter(Boolean).map(item => (Array.isArray(item) ? `<li><strong>${item[0]}</strong> ${item[1]}</li>` : `<li>${item}</li>`)).join("")}</ul>`;

  // =====================================================================
  // #region THE SHARED TOPICS
  // =====================================================================

  const TOPICS = {
    entry: {
      title: "New Entry",
      body: () => `<p>An entry is money coming in or going out on a day, like a paycheck or groceries.</p>${list(
        ["Budget Entry, Calendar Entry, Meal", "(the buttons across the top): what kind it is. An appointment or a shift is a calendar entry, and it never changes your money."],
        ["Amount:", "type it from the cents, like a cash register: 1234 is $12.34. Cost is money out, and Gain is money in."],
        ["Refraction Type:", "how it counts. Leave it on Auto for most entries. Its own ? says what each one does."],
        ["Prisms", "fill the form in from an entry you saved, like your usual gas stop."],
        ["More Start Days", "puts the same entry on other days too: tap <strong>Tap To Add</strong>, then each day on the calendar, then <strong>Done</strong>. One Undo takes them all back."],
        ["Already on that day?", "A day has one entry for each title, type, and account, so the form asks whether to add to the one that's there or set it to the new amount."],
        ["Every week, or every payday?", "<strong>Add To Recurring</strong> takes what you typed to Recurring Entries, where it can repeat."],
        ["Add A Note", "is at the bottom. An entry with a note is underlined on its day."]
      )}<p>${link("editing", "Changing an entry")} later, ${link("symbols", "the symbols")} it shows with, and ${link("equity", "entries for savings, cash, and loans")} have help of their own.</p>`
    },
    calendarEntry: {
      title: "Calendar Entries",
      body: () => `<p>A calendar entry is something on your calendar, like a shift, an appointment, or a birthday. It never changes your money.</p>${list(
        ["Calendar Fractal:", `the calendar it goes in. It starts as your Default one. ${link("fractals", "What fractals are")}`],
        ["All day,", "or when it starts and ends. Travel time shows before it, dimmer."],
        ["Alerts", "come before it starts or after, as many as you like. One can be an alarm, which stays on the screen until it's dismissed."],
        ["Share with:", "type someone's username or email, or pick someone from the list. They see it once they join it, and only you can change it."],
        ["Shards", "fill the form in from an entry you saved, like your usual shift."],
        ["More Start Days", "puts it on other days too, like a month of shifts typed once. Tap <strong>Tap To Add</strong>, then each day on the calendar, then <strong>Done</strong>."],
        ["Repeating:", "one that repeats is made on Recurring Entries (<strong>Add To Recurring</strong> takes what you typed there). Tapped on the calendar, a change to it is for that day only, and <strong>Go To Recurring</strong> opens it for every time. <strong>Negate</strong> leaves that day out, and <strong>Restore</strong> brings back a day that was negated or moved."],
        ["Time zones:", "it keeps the time zone it was made in, so away from home it shows at its time where you are."]
      )}`
    },
    meal: {
      title: "Meal Entries",
      body: () => `<p>A meal is what you plan to eat on a day. It shows on the calendar, and it never changes your money.</p>${list(
        ["Foods:", "what's in it, and how much of each. Only the title has to be filled in."],
        ["Amount:", "how many times its foods it makes, like 3 for three servings."],
        ["Recipes", "fills the meal in from a recipe of yours. Left as the recipe has it, the meal changes when the recipe does."],
        ["The Pantry", "goes down by the meal's foods on its day, right away for a meal added to today. Deleting the meal, or moving it to a day ahead, puts them back. Settings' Kitchen Settings can turn that off."],
        ["Not enough?", "A day whose meals the Pantry can't cover has a red top left corner. An orange one is a day when a Pantry food expires. Kitchen Settings can turn either off."],
        ["Missing a food?", "Open the meal. Under the food, <strong>Substitute</strong> puts another one from the Pantry in its place, like Chicken Broth for Broth, and <strong>It's OK</strong> goes without it, so the day stops glowing for it."],
        ["Repeating:", "a meal that repeats is made on Recurring Entries (<strong>Add To Recurring</strong> takes what you typed there). On its day, <strong>Negate</strong> leaves that day out, and <strong>Restore</strong> brings it back."]
      )}`
    },
    used: {
      title: "What Meals Used",
      body: () => `<p>The day after a meal, Home asks which foods it used, so the Pantry stays right.</p>${list(
        ["Picked already:", "what came out of the Pantry on the meal's day. With several of a food, that's the one that expires first."],
        ["Used another one?", "The others of the same food (another brand, size, or expiration day) are under it. Turn one on, and it takes the other's place."],
        ["Amounts", "are filled in with what the meal needs. Change any of them."],
        ["Didn't make it?", "Turn the meal off, and its foods go back in the Pantry."],
        ["Remove", "takes what's picked out of the Pantry, and puts back the rest of what came out. Undo takes that back."],
        ["Later", "asks again the next day. The Kitchen tab's Pantry has <strong>What Was Used?</strong> too, any time, for the last week's meals."],
        ["Don't want it?", "Settings' Kitchen Settings turns it off, on each device."]
      )}`
    },
    editing: {
      title: "Changing An Entry",
      body: () => `${list(
        ["Tap an entry", `on ${say("an open day", "a zoomed day")}, in List Mode, or in Search to change its title, type, account, amount, day, or note, or to delete it.`],
        ["Hold it down", "(or right-click it) for Edit, Move, Copy, and Delete."],
        ["Negate", "is there in Delete's place for one that repeats: that day goes without it, and its other days stay."],
        ["Restore", "brings back a day that was negated or moved, from the dimmed one on its own day or from the one that moved, which comes off. Tapping the dimmed one says where it is now."],
        ["The next one:", "‹ and › at the window's top (or a swipe) go to the entry before it and the one after it, on to the next day."],
        ["One that repeats:", "on the calendar, a change is for that day only. <strong>Go To Recurring</strong> opens the entry itself, for every day it lands on, and its title is changed there too."],
        ["Two the same:", "a new title or type that matches an entry already on the day adds the two together."],
        ["In Bank and past days:", "after a Catchup entry, a change to a day before it leaves In Bank as it is, since your bank already counted what really happened."],
        ["Changed your mind?", `${link("changes", "Undo")} takes back any change made in this tab.`]
      )}`
    },
    icons: {
      title: "Home Screen Icons",
      body: () => `<p>An icon on your phone's home screen opens one part of Prismal Planning right away, with no login.</p>${list(
        ["Quick Budget", "opens a New Entry form. It shows In Bank today and the lowest it gets, and it can only add entries."],
        ["Quick Calendar", "opens your calendar, to see it and add to it. It never shows your money."],
        ["Quick Lists", "opens your lists, and <strong>Snapshot</strong> opens the numbers and graphs you picked."],
        ["Making one:", `${say("the Menu has them", "the buttons beside the calendar make Quick Budget and Quick Calendar, Lists makes Quick Lists")}, and Snapshot's page has its own. Open Prismal Planning in your phone's browser first, not inside another app.`],
        ["What one adds", "joins your budget the next time you open Prismal Planning on the device that made it. From someone else's icon, it waits at the top of Home, for you to <strong>Add</strong> or <strong>Delete</strong>."],
        ["Prisms and shards", "are entries you add often, saved to tap instead of type. Every icon of your budget has them."],
        ["Keep it safe:", "anyone holding the phone can open an icon. Settings' Home Screen Icons turns them off, and so does a new password."]
      )}`
    },
    catchup: {
      title: "Catchup Entries",
      body: () => list(
        ["What makes one:", `tapping In Bank on ${say("an open day", "a zoomed day")} and typing what your bank says adds an entry titled Catchup on that day for the difference, so In Bank matches your bank. It stands for whatever slipped by.`],
        ["What it does:", "from then on, a change to that day or one before it leaves In Bank as it is, since your bank already counted what really happened."],
        ["After it,", "a change to a later day (or to today) changes In Bank from that day on. With no Catchup yet, every change does."],
        ["An entry that's moved", "leaves In Bank as it is on its old day when that day is on or before your last Catchup, and counts on its new day when that one is after it, or is today or later."]
      )
    },
    tables: {
      title: "Edit: Order, Sections, And Deleting",
      body: () => `<p>Tap <strong>Edit</strong> over a table to arrange it, and <strong>Done</strong> when you're finished.</p>${list(
        ["≡", "drags a row to a new place."],
        ["+ Section", "adds a heading, to group the rows under it. Dragging a heading brings its rows along. In Edit, tap its name to change it."],
        ["Checking rows", "picks the ones to delete, and Select All checks them all."],
        ["Out of Edit,", "tapping a heading folds its rows away, or opens them again."]
      )}`
    },
    symbols: {
      title: "Symbols And Refraction Types",
      body: () => `<p>The emoji at an entry's start says how it counts, and where it came from.</p>
        <h5>How It Counts (Its Refraction Type)</h5>${list(
        ["❗️ Regular:", "a normal cost or gain. It changes In Bank."],
        ["✖️ Hidden:", "money outside your bank account, like spending cash. It's a cost or gain, but In Bank stays the same."],
        ["⭕️ Transfer:", "money moving between your own accounts. It changes In Bank, but it isn't a cost or a gain."],
        ["Auto", "(in New Entry) uses the type an entry with that title already has that day, or Regular."]
      )}
        <h5>Where It Came From</h5>${list(
        ["✔️ first:", "a recurring entry, like a paycheck or a bill. (✔️ alone is Regular.)"],
        ["➕ first:", "from a spreadsheet or a work calendar you connected. It works like a recurring entry."],
        ["✔️ or ➕ second,", "like ❗️✔️: one you changed for just that day, or one whose day has passed. It stays as it is when the recurring entry changes."],
        ["A dimmed one", "marked Negated or Moved is a recurring entry's day you took off or moved, so it doesn't come back that day. Tap it for Restore."]
      )}
        <h5>What Else It Can Show</h5>${list(
        ["Yellow", "is a placeholder: a guess that counts until its day passes, then goes away by itself. A recurring entry can be one too."],
        ["Underlined", "is an entry with a note."],
        ["A bell or a square", say("is a reminder: tap the yellow bell once you've seen it, and the day's yellow bar goes away on this device.", "is a reminder: tap the yellow square once you've seen it, and the day stops glowing on this device.")]
      )}`
    },
    equity: {
      title: "Equity Accounts In Entries",
      body: () => `<p>Equity accounts are money outside your budget's bank account that you keep track of, like savings, cash, a car loan, or a credit card. Pick <strong>Hidden</strong> or <strong>Transfer</strong> for an entry, and you can pick one for it.</p>${list(
        ["Transfer", "moves money between In Bank and the account. Moving $100 into savings is a $100 Transfer cost: In Bank goes down, and Savings goes up."],
        ["Hidden", "happens in the account itself, and In Bank stays the same. Paying $30 out of savings is a $30 Hidden cost."],
        ["From", "(for a Transfer) can be another account instead of In Bank, like moving money from Savings into an HSA."],
        ["Paying a loan or card:", "a Transfer cost with it picked. Money owed is a balance below $0.00, and the payment brings it up."],
        ["$ or %:", "the amount can be a percent of the account's balance as that day starts, like 10% of what's on a card."],
        ["On the day,", "the account shows after the title, like \"Payday → Savings\"."]
      )}<p>Balances, limits, and interest are on <a href="/menu/accounts.html">Equity</a>, in the Menu.</p>`
    },
    fractals: {
      title: "Calendar Fractals",
      body: () => `<p>Calendar Fractals are your calendars, each with its own name and color, like Work or Family.</p>${list(
        ["The checks", "pick which ones show on the calendar, on this device."],
        ["New Calendar Fractal", "makes one. With <strong>Per Budget</strong> on, everyone you share this budget with sees it. Off, it's yours alone, in every budget."],
        ["Edit", "changes a fractal's name or color, and shares it: with a person (<strong>Can Edit</strong> lets them add and change entries), or as a private link to add to Apple Calendar, Google Calendar, or another app."],
        ["Holidays", "shows the year's holidays, and <strong>Meals</strong> shows your meals. Only their colors change."],
        ["Shared With You", "has the ones other people share with you. A pink dot means an invitation is waiting."],
        ["Calendars from somewhere else", "are linked under <a href=\"/menu/spreadsheets.html\">Budgets, Calendars &amp; Spreadsheets</a>. They show here, but they're changed where they came from."]
      )}`
    },
    budgets: {
      title: "Your Budgets",
      body: () => `<p>${say("The name at the top left", "The name above Snapshot, Menu, and Logout")} is the budget that's open. Tap it to see them all.</p>${list(
        ["Open one:", "tap its name. The whole site shows that budget until you open another."],
        ["New Budget", "makes another, with its own money, bills, and lists."],
        ["Share", "(beside a budget of yours): type the other person's username or email. Once they join, you both see each other's changes within a few seconds."],
        ["Join", "opens one someone shared with you. A pink dot means an invitation is waiting."],
        ["Manage", "goes to where budgets are renamed, deleted, and left."]
      )}`
    },
    search: {
      title: "Search",
      body: () => `<p>Search finds entries by their title, on any day.</p>${list(
        ["Type a title,", "or part of one. <strong>Exact</strong> finds only that title, and <strong>+ Add Title</strong> looks for more than one."],
        ["The buttons by the word Search", "pick what it looks through: your budget, your calendar, or both."],
        ["All, Costs, Gains, and Tracker", "narrow a title down. The ? before All says what each finds."],
        ["Dates:", "leave them blank for every day through a month from now. Pick a To date to look further ahead."],
        ["What's coming up", "shows first, apart from what's passed. Tap any result to change it."]
      )}`
    },
    changes: {
      title: "Undo, Redo, And Changes",
      body: () => `${list(
        ["Undo", `takes back your newest change, and <strong>Redo</strong> puts it back${say("", " (on Home, Kitchen, and Lists)")}. They cover this tab's changes from any page: entries, meals, lists, and the rest.`],
        ["Changed since?", "If something else changed the same entry after you did, Undo leaves it alone and says so."],
        CLASSIC
          ? ["The round number", "on Home counts changes from your other devices, or from people you share this budget with, since you last looked at the Change Logs. Tap it to see them."]
          : ["On Your Other Devices", "counts changes from your other devices, or from people you share this budget with, since you last looked at the Change Logs."],
        ["Change Logs", "(in the Menu) keeps every change to your budget, and can take back older ones too."]
      )}`
    },
    typing: {
      title: "Typing Dates And Amounts",
      body: () => `${list(
        ["Dates:", "type one in any date box (just the digits work, like 10052026), or tap the calendar beside it to pick one. Its month and year open lists."],
        ["From the big calendar:", "while it has a dashed outline, tapping a day on it fills in the date box."],
        ["Amounts", "fill in from the cents, like a cash register, so there's no decimal point to type: 5 is $0.05, and 1234 is $12.34."],
        ["Cost and Gain", "(or Negative and Positive, for a balance) say which way the money goes."]
      )}`
    },
    pages: {
      title: "Getting Around",
      body: () => (CLASSIC ? list(
        ["The tabs", "at the top open Home and three more pages: Kitchen, Lists, and Bob, unless Settings' Front Page Tabs says otherwise."],
        ["Menu", "(at the top right) has the rest, like Recurring Entries, Equity, and Settings."],
        ["Snapshot,", "beside it, is one page of the numbers and graphs you pick from your whole budget."],
        ["Help,", "at the bottom of each page, is about that page, and a small ? beside something is about just that."]
      ) : list(
        ["The dock", "at the bottom has Home and three more pages (Kitchen, Lists, and Bob, unless Settings' Front Page Tabs says otherwise), then Snapshot and the Menu."],
        ["+", "in its middle adds an entry from any page. On Lists, it adds an item."],
        ["The Menu", "has the rest, like Recurring Entries, Equity, and Settings."],
        ["Snapshot", "is one page of the numbers and graphs you pick from your whole budget."],
        ["The top bar", "has Search, your changes (with Undo), and ?, which is this page's Help. A small ? beside something is about just that."]
      ))
    }
  };

  //#endregion

  // =====================================================================
  // #region A TOPIC'S WINDOW
  // =====================================================================

  // A topic: { title, fill(el) }, from this page's Help or TOPICS, or null
  function findTopic(name) {
    if (TOPICS[name]) return { title: TOPICS[name].title, fill: (el) => { el.innerHTML = TOPICS[name].body(); } };
    const row = document.querySelector(`.helpTopic[data-topic="${CSS.escape(name)}"]`);
    if (!row) return null;
    const summary = row.querySelector("summary");
    return {
      title: summary.textContent.trim(),
      fill: (el) => { el.replaceChildren(...[...row.childNodes].filter(node => node !== summary).map(node => node.cloneNode(true))); }
    };
  }

  let box = null, back, heading, words; // The window topics open in, made the first time
  const trail = []; // The topics opened in it since it opened, the one showing last

  function makeBox() {
    box = document.createElement("section");
    box.id = "topicBox";
    box.className = "budgetCard helpView topicBox";
    box.hidden = true;
    box.setAttribute("aria-labelledby", "topicTitle");
    back = document.createElement("button");
    back.type = "button";
    back.className = "helpLink topicBack";
    back.addEventListener("click", () => {
      trail.pop();
      show();
      heading.focus({ preventScroll: true });
    });
    heading = document.createElement("h3");
    heading.id = "topicTitle";
    heading.tabIndex = -1;
    words = document.createElement("div");
    words.className = "topicWords";
    box.append(back, heading, words);
  }

  // The topic at the trail's end, with the way back to the one before it
  function show() {
    const topic = findTopic(trail[trail.length - 1]);
    const before = trail.length > 1 ? findTopic(trail[trail.length - 2]) : null;
    back.hidden = !before;
    back.textContent = before ? `‹ ${before.title}` : "";
    heading.textContent = topic.title;
    topic.fill(words);
  }

  // Open a topic from its button (or, from a link in the topic showing, go on to it)
  function open(name, button) {
    if (!findTopic(name)) return;
    if (!box) makeBox();
    if (box.contains(button)) {
      trail.push(name);
      show();
      heading.focus({ preventScroll: true });
      box.scrollIntoView({ block: "nearest" });
      return;
    }
    trail.splice(0, trail.length, name);
    show();
    window.openMadeHelp(box, button);
  }

  // A ? that opens a topic
  function button(name) {
    const topic = findTopic(name);
    const el = document.createElement("button");
    el.type = "button";
    el.className = "fieldHelpButton topicHelpButton";
    el.textContent = "?";
    el.dataset.help = name;
    el.title = `Help: ${topic ? topic.title : name}`;
    el.setAttribute("aria-label", el.title);
    el.setAttribute("aria-haspopup", "dialog");
    return el;
  }

  // Put a topic's ? beside a heading, once
  function beside(title, name) {
    if (!title || title.dataset.helped || !findTopic(name)) return;
    title.dataset.helped = "1";
    title.append(" ", button(name));
  }

  //#endregion

  // =====================================================================
  // #region THE PAGE'S HELP
  // =====================================================================

  // A shared topic's row, filled in
  document.querySelectorAll(".helpTopic[data-topic]").forEach((row) => {
    const topic = TOPICS[row.dataset.topic];
    if (!topic || row.querySelector("summary")) return;
    const summary = document.createElement("summary");
    summary.textContent = topic.title;
    const text = document.createElement("div");
    text.innerHTML = topic.body();
    row.append(summary, text);
  });

  document.querySelectorAll(".helpTopic[data-beside]").forEach((row) => {
    beside(document.querySelector(row.dataset.beside), row.dataset.topic);
  });

  document.addEventListener("click", (event) => {
    const asked = event.target.closest?.("[data-help]");
    if (asked) open(asked.dataset.help, asked);
  });

  //#endregion

  return { open, button, beside, has: (name) => !!name && !!findTopic(name) };
})();
