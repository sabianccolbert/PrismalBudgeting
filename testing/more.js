// Testing, the rest of the pages: Budgets & Calendars, Business, Taxes, Settings, the home screen icons' quick pages, the
// front page, How It Works and the Privacy Policy (the site's own pages, read and shown in this look), and Not Found.
"use strict";

/* ===============================
 *  BUDGETS, CALENDARS, SPREADSHEETS, AND SHARING
 * =============================== */
const onOff = (name, on = true) => toggle(`<span class="sr">${name}: </span>On`, on, "", "", `changed|Turned ${name} on or off`);
const LINK = "https://prismalplanning.org/calendar/example-link.ics";
PAGES.budgets = {
  title: "Budgets & Calendars",
  about: "Budgets, calendars, spreadsheets, and sharing",
  draw: () => `<div class="columns"><div>
    ${part("Budgets", `${rows(BUDGETS.map(([name, about]) => `<li class="row"><button type="button" class="rowMain" data-do="open|oneBudget|${name}"><span class="rowLead">${icon("folder", 20)}</span><span class="rowWords"><span class="rowName">${name}</span><span class="rowAbout">${about}${name === state.budget ? ". Open now" : ""}</span></span>${icon("right", 16)}</button><span class="rowSide">${name === state.budget ? "" : btn("Open", `pickBudget|${name}`, "small")}</span></li>`))}
      <div class="invite"><p><b>Jordan</b> invited you to <b>Lake Trip</b></p>${buttons(btn("Join", "answered|Joined Lake Trip", "main small"), btn("Decline", "answered|Declined Lake Trip", "small"))}</div>`, { fold: true, id: "budgets", tools: btn(`${icon("plus", 16)}New Budget`, "open|newBudget", "main small") })}
    ${part("Calendar Fractals", `<div class="two">${field("Hours from", dateBox(day(-TODAY_AT), "Hours from"))}${field("To", dateBox(day(6 - TODAY_AT), "Hours to"))}</div>
      <ul class="rows" id="fractalRows">${Object.entries(CALENDARS).filter(([key]) => key !== "shared").map(([key, one]) => editRow(editing.fractals, one.name, `<li class="row"><button type="button" class="rowMain" data-do="open|fractal|${key}"><span class="rowLead"><span class="${one.ink}">${mark("event", 18)}</span></span><span class="rowWords"><span class="rowName">${one.name}</span><span class="rowAbout">${{ mine: "6.5 hours", family: "3 hours", days: "All day", work: "40 hours" }[key]}, ${one.count} entries. ${one.linked ? "Linked" : one.fixed ? "In every budget" : one.group === "Yours" ? "Yours, in every budget" : "This budget's"}</span></span>${icon("right", 16)}</button></li>`)).join("")}${editRow(editing.fractals, "Meals", row({ lead: mark("meal", 18), name: "Meals", about: "From the Kitchen, 8 entries", action: "open|fractal|meals" }))}</ul>
      <div class="invite"><p><b>Alex</b> shared the calendar <b>Soccer Team</b> with you</p>${buttons(btn("Join", "answered|Joined Soccer Team", "main small"), btn("Decline", "answered|Declined Soccer Team", "small"))}</div>`, { fold: true, id: "fractals", tools: `${btn(`${icon("plus", 16)}New Calendar Fractal`, "open|fractal|new", "main small")}${editBtn("fractals")}` })}
    ${part("Calendar Links", `${hint("A private link that shows your calendar in Apple Calendar, Google Calendar, or Outlook.")}${rows(row({ name: "Every calendar", about: "No link yet", side: btn("Make A Link", "open|calendarLink|Every calendar", "small") }), row({ name: "My Calendar", about: "Link is on", side: btn("Open", "open|calendarLink|My Calendar", "small") }), row({ name: "Family", about: "No link yet", side: btn("Make A Link", "open|calendarLink|Family", "small") }))}`, { fold: false, id: "links" })}
  </div><div>
    ${part("Sharing", `<h3>My Budget</h3>${rows(sharedRow("Alex", "Joined", true))}<h3>Family</h3>${rows(sharedRow("Alex", "Joined", true), sharedRow("Jordan", "Invited, hasn't joined yet", false))}`, { fold: true, id: "sharing", tools: btn("Share", "open|shareWith|My Budget", "main small") })}
    ${part("Automated Calendars & Paychecks", `${hint("Work shifts on a calendar can become paychecks on their paydays, worked out like a paystub.")}<ul class="rows"><li class="row"><button type="button" class="rowMain" data-do="open|payCalendar"><span class="rowLead"><span class="event-teal">${mark("event", 18)}</span></span><span class="rowWords"><span class="rowName">Work Shifts</span><span class="rowAbout">3 paychecks from today on. Next: $1240.00 on ${mmdd(5 - TODAYS_PLACE)}</span></span>${icon("right", 16)}</button><span class="rowSide">${onOff("Work Shifts")}</span></li></ul>
      <p class="itsNote">${icon("bolt", 18)}Needs a look: a shift on ${mmdd(2)} has no end time, so it counts as 0 hours.</p>${buttons(btn("Paychecks And Shifts", "open|shifts"), btn("Delete", "open|sure|Delete Work Shifts?|Its paychecks come off from today on.|Delete|Deleted Work Shifts", "no"))}`, { fold: true, id: "calendars", tools: btn(`${icon("plus", 16)}Add Calendar`, "open|addCalendar", "main small") })}
    ${part("Connected Spreadsheets", `${hint("A sheet of bills or paydays you already keep can land on your calendar, and follow the sheet as it changes.")}<ul class="rows"><li class="row"><button type="button" class="rowMain" data-do="open|sheet"><span class="rowLead">${icon("sheet", 20)}</span><span class="rowWords"><span class="rowName">Bills</span><span class="rowAbout">4 entries from today on. Read 2 minutes ago</span></span>${icon("right", 16)}</button><span class="rowSide">${onOff("Bills")}</span></li></ul>${buttons(btn("Delete", "open|sure|Delete Bills?|Its entries come off from today on. The spreadsheet isn't touched.|Delete|Disconnected Bills", "no"))}${hint(`One shared from another email of yours works once that email is added in ${link("Settings", "settings/email")}.`)}`, { fold: true, id: "spreadsheets", tools: btn(`${icon("plus", 16)}Add Spreadsheet`, "open|addSheet", "main small") })}
  </div></div>`
};
// A person a budget is shared with, and whether they can edit it
function sharedRow(name, about, can) {
  return `<li class="row"><div class="rowMain"><span class="rowLead">${icon("user", 20)}</span><span class="rowWords"><span class="rowName">${name}</span><span class="rowAbout">${about}</span></span></div><span class="rowSide">${toggle("Can Edit", can, "", "", `changed|Changed what ${name} can do`)}${btn("Remove", `open|sure|Stop sharing with ${name}?|What they added stays.|Remove|Stopped sharing with ${name}`, "small no")}</span></li>`;
}
WINDOWS.oneBudget = (name) => {
  const mine = name !== "Household";
  return { title: name, body: mine ? `${field("Name", box(name, "", `maxlength="30"`))}${toggle("Business Mode", name === "The Shop", "The Business page, and refraction types for owners and assets")}<h3>Shared With</h3>${rows(sharedRow("Alex", "Joined", true))}
    ${buttons(btn("Save", `save|Changed ${name}`, "main"), btn("Open It", `pickBudget|${name}`), btn("Share", `open|shareWith|${name}`), name === "My Budget" ? "" : btn("Delete", `open|sure|Delete ${name}?|Everything in it goes, for everyone it's shared with. This can't be undone.|Delete|Deleted ${name}`, "no"), btn("Cancel", "close", "plain"))}` : `<p>Alex shares this one with you, and you can change it.</p>${buttons(btn("Open It", `pickBudget|${name}`, "main"), btn("Leave", `open|sure|Leave ${name}?|What you added stays in it.|Leave|Left ${name}`, "no"), btn("Close", "close", "plain"))}` };
};
WINDOWS.shareWith = (name) => ({ title: `Share ${name}`, body: `${field("Their username or email", box("", "alex", ""))}${toggle("Can Edit", true, "Off, they can look at everything but change nothing")}${buttons(btn("Share", `save|Invited someone to ${name}`, "main"), btn("Cancel", "close", "plain"))}<h3>Shared With Now</h3>${rows(sharedRow("Alex", "Joined", true))}${name === "My Budget" ? "" : buttons(btn("Give It To Alex", `open|sure|Give ${name} to Alex?|Alex owns it from then on.|Give It To Them|Gave ${name} to Alex`))}` });
const INKS = ["Blue", "Pink", "Gold", "Teal", "Gray", "Red", "Green", "Violet", "Orange", "Brown", "Navy", "Lime"];
const fractalInk = { "event-blue": "Blue", "event-pink": "Pink", "event-gold": "Gold", "event-teal": "Teal", "event-gray": "Gray" };
WINDOWS.fractal = (key) => {
  const one = CALENDARS[key] || (key === "meals" ? { name: "Meals", ink: "tone-meal", fixed: true } : null);
  const theirs = key === "shared"; // (Someone else's, shared with this account)
  const mine = !one || !(one.fixed || one.linked || theirs);
  const about = one?.fixed ? `${one.name} comes with every budget. It can't be renamed or deleted, and its color is yours to pick.` : theirs ? "Entries other people shared with you, each changed only by who made it." : "";
  return { title: one ? one.name : "New Calendar Fractal", body: `${about ? hint(about) : ""}${one?.fixed || theirs ? "" : field("Name", box(one ? one.name : "", "Birthdays", `maxlength="30"`))}
    <div class="two">${field("Color", list(INKS, one ? fractalInk[one.ink] || "Orange" : "Green"))}${field("Or any color", `<input type="color" class="colorBox" value="#7f9cff">`)}</div>
    ${one ? "" : toggle("Follow a calendar's link", false, "From Apple, Google, or Outlook: its entries come from there, and are changed there", "follow") + `<div data-when="follow=on">${field("Link", box("", "webcal://"))}</div>`}
    ${mine ? toggle("Per Budget", key === "family", "On, everyone in this budget sees it. Off, it's yours alone, in every budget") + toggle("Default", key === "mine", "New calendar entries start on it") : ""}
    ${one && mine ? `<h3>Its Entries</h3>${buttons(btn("Export .ics", "say|This saves a calendar file. The preview has nothing to save", "small"), btn("Export .csv", "say|This saves a spreadsheet. The preview has nothing to save", "small"), btn("Upload", "say|This adds a .ics or .csv file's entries. The preview takes no files", "small"), btn("Its Calendar Link", `open|calendarLink|${one.name}`, "small"))}
      <h3>Shared With</h3>${rows(sharedRow("Alex", "Joined", true))}${field("Share the whole calendar", `<span class="withButton">${PEOPLE}${box("", "A username or an email", `list="people" aria-label="Share the whole calendar with"`)}${btn("Share", "say|Invited. Preview only: nothing was sent")}</span>`)}` : ""}
    ${one?.linked ? `${field("Link", box("webcal://example.com/shifts.ics"))}${hint("Its entries come from there. Last read 4 minutes ago, and again every 15 minutes.")}${buttons(btn("Read Again", "say|Read it again: 40 entries, nothing new", "small"), btn("Its Calendar Link", `open|calendarLink|${one.name}`, "small"), btn("Unlink", `open|sure|Unlink ${one.name}?|Its entries stop coming from there. The calendar there isn't touched.|Unlink|Unlinked ${one.name}`, "small no"))}` : ""}
    ${theirs ? `<h3>Calendars Shared Whole</h3>${rows(row({ lead: `<span class="event-gray">${mark("event", 18)}</span>`, name: "Trail Group", about: "Alex's. You can look, not change", side: btn("Leave", "open|sure|Leave Trail Group?|Its entries come off your calendar.|Leave|Left Trail Group", "small no") }))}` : ""}
    ${buttons(btn("Save", `save|${one ? `Changed ${one.name}` : "Added a calendar"}`, "main"), one && mine ? btn("Delete", `open|sure|Delete ${one.name}?|Its entries go too.|Delete|Deleted ${one.name}`, "no") : "", btn("Cancel", "close", "plain"))}` };
};
WINDOWS.calendarLink = (name) => ({ title: `Link For ${name}`, body: `<p>Anyone with this link can see its entries. It updates about every hour.</p>${field("Link", box(LINK, "", "readonly"))}${buttons(btn("Copy", `copy|${LINK}`, "main"), btn("Apple Calendar", "say|This opens your calendar app. The preview stays here"), btn("Google Calendar", "say|This opens Google Calendar. The preview stays here"), btn("Outlook", "say|This copies the link, for Outlook's Subscribe From Web"), btn("New Link", "save|Made a new link"), btn("Turn Off", "save|Turned the link off", "no"))}` });
const STATES = "Alabama, Alaska, Arizona, Arkansas, California, Colorado, Connecticut, Delaware, District of Columbia, Florida, Georgia, Hawaii, Idaho, Illinois, Indiana, Iowa, Kansas, Kentucky, Louisiana, Maine, Maryland, Massachusetts, Michigan, Minnesota, Mississippi, Missouri, Montana, Nebraska, Nevada, New Hampshire, New Jersey, New Mexico, New York, North Carolina, North Dakota, Ohio, Oklahoma, Oregon, Pennsylvania, Rhode Island, South Carolina, South Dakota, Tennessee, Texas, Utah, Vermont, Virginia, Washington, West Virginia, Wisconsin, Wyoming".split(", ");
const fold = (title, body) => `<details class="keyBox"><summary>${title} ${icon("down", 16)}</summary>${body}</details>`;
// (The rules are tried in order, so each can be moved)
const ruleRow = (name, about) => `<li class="row">${grip(name)}<button type="button" class="rowMain" data-do="open|payRule|${name}"><span class="rowWords"><span class="rowName">${name}</span><span class="rowAbout">${about}</span></span>${icon("right", 16)}</button></li>`;
const PAY = () => `<h3>Its Paychecks</h3><div class="two">${field("Paychecks' title", box("Paycheck"))}${field("Who is paid", list(["You (Gain)", "Someone you pay (Cost)"]))}</div>${typeFields()}${toggle("Placeholder", false, "Each one an estimate, in yellow")}
  ${fold("Which Events", `<div class="two">${field("Only events with", box("", "shift"))}${field("Leave out events with", box("", "lunch"))}${field("Look ahead", `<span class="unitBox">${box("21", "21", `inputmode="numeric"`)}<span>days</span></span>`)}</div>`)}
  ${fold("Pay", `<div class="two">${numberField("Base pay", "20.00", "$")}${numberField("Night pay", "22.00", "$")}${group("Night hours from", timeBox("10:00 PM", "Night hours from"))}${group("Night hours to", timeBox("6:00 AM", "Night hours to"))}${numberField("Taxable allowances", "", "$")}${field("Premium word", box("", "premium"))}${numberField("Premium pay", "2", "times")}${field("Bonus word", box("bonus"))}${field("Fill in from a crystal", list(["None", "Usual", "Busy Week"]))}</div>`)}
  ${fold("Paydays", `<div class="two">${field("How often", list(["Every other week", "Every week", "Days of the month"], "Every other week", "", "payOften"))}${field("One of its paydays", dateBox(day(5 - TODAYS_PLACE), "Payday"))}${field("On a weekend", list(["That day", "The Friday before", "The Monday after"]))}${field("Each paycheck pays", list(["The full weeks that ended before it", "The days up to some before it"]))}${field("Its pay period ends", `<span class="unitBox">${box("7", "7", `inputmode="numeric"`)}<span>days before</span></span>`)}</div><div data-when="payOften=Days of the month">${group("Paid on the", `<div class="chips">${["1st", "15th"].map((one) => `<span class="dayChip">${one}${iconBtn("close", `Take off the ${one}`, "changed|Took off a payday")}</span>`).join("")}${btn("Add A Payday", "say|A box opens here for one more day of the month", "small")}</div>`)}</div>`)}
  ${fold("Hours And Overtime", `<div class="two">${field("Workweek starts", list(DAY_NAMES))}${numberField("Overtime after", "40", "hours a week")}${numberField("Daily limit", "0", "hours")}${numberField("Overtime pay", "1.5", "times")}${numberField("Double time after", "0", "hours a day")}${numberField("Double time pay", "2", "times")}${field("Overtime is paid on", list(["The week's blended rate", "Each hour's own rate"]))}${field("A shift past midnight", list(["Counts on the day it starts", "Is split at midnight"]))}${numberField("Unpaid break", "30", "minutes")}${numberField("For shifts over", "6", "hours")}</div>`)}
  ${fold("Deductions", `<div class="two">${numberField("Medical", "0", "%")}${numberField("Medical, fixed", "42.00", "$")}${numberField("Retirement", "4", "%")}${numberField("Retirement, fixed", "", "$")}${numberField("After-tax deductions", "0", "%")}${numberField("After-tax deductions, fixed", "", "$")}${numberField("Reimbursements, not taxed", "", "$")}</div>${toggle("Retirement comes out before state tax", true)}`)}
  ${fold("Taxes", `<div class="two">${numberField("FICA", "7.65", "%")}${field("Federal", list(["From my W-4", "A percentage", "None"], "From my W-4", "", "federal"))}</div>
    <div data-when="federal=A percentage">${numberField("Federal percentage", "8", "%")}</div>
    <div data-when="federal=From my W-4"><div class="two">${field("Filing status (Step 1c)", list(["Single, or married filing apart", "Married filing together", "Head of household"]))}${numberField("Dependents (Step 3)", "", "$")}${numberField("Other income (Step 4a)", "", "$")}${numberField("Deductions (Step 4b)", "", "$")}${numberField("Extra withholding (Step 4c)", "", "$")}</div>${toggle("Step 2's box is checked", false)}</div>
    <div class="two">${field("State", list(["None", "A percentage", ...STATES], "A percentage", "", "state"))}${field("Overtime and taxes", list(["Taxed like the rest", "Its extra isn't taxed", "None of it is taxed"]))}</div>
    <div data-when="state=A percentage">${numberField("State percentage", "2.77", "%")}</div>
    <div data-when="state=Arizona">${field("Arizona A-4 share", list(["0.5%", "1.0%", "1.5%", "2.0%", "2.5%", "3.0%", "3.5%"], "2.0%"))}</div>
    <div data-when="state=${STATES.filter((one) => one !== "Arizona").join(",")}"><div class="two">${field("State filing status", list(["Single", "Married", "Head of household"]))}${numberField("State allowances or dependents", "0", "")}${numberField("Extra state withholding", "", "$")}</div></div>
    ${numberField("City or county tax", "", "%")}`)}
  ${fold("Pay Rules", `${hint("The first rule a shift matches is the one it's paid by. Drag them into order.")}<ul class="rows">${ruleRow("Training", "A shift with this in its title pays $18.00 an hour")}${ruleRow("Weekend", "Saturday and Sunday, $1.50 more an hour")}</ul>${buttons(btn("Add A Rule By Title", "open|payRule|By title", "small"), btn("Add A Rule By Time Or Day", "open|payRule|By time", "small"))}`)}
  ${fold("Pay Changes", `${rows(row({ name: "To start", about: "Everything above", right: "$20.00" }), row({ name: `From ${day(40)}`, about: "Only the base pay is new", right: "$21.50", action: "open|payRule|Pay change" }))}${buttons(btn("Add A Pay Change", "open|payRule|Pay change", "small"), ask("A raise, or a new deduction, from a day on. Older paychecks keep what they had."))}`)}`;
WINDOWS.payCalendar = () => ({ title: "Work Shifts", wide: true, body: `${field("Name", box("Work Shifts"))}${group("What it adds", choice("adds", [["pay", "$", "Paychecks"], ["both", `$ ${icon("calendar", 16)}`, "Both"], ["cal", icon("calendar", 16), "Just the calendar"]].map(([, , words]) => words), "Both"))}${field("Calendar link", box("webcal://example.com/shifts.ics"))}${buttons(btn("Read It Now", "say|Read it again: 3 paychecks, nothing new", "small"))}${PAY()}<h3>What It Finds</h3>${rows([5, 19, 33].map((n) => n + SLIDE).map((n) => row({ lead: mark("gain", 18), name: `$1240.00 on ${shortDate(dateAt(n))}`, about: "76 hours, 3.15 of them overtime", action: "open|onePaycheck" })))}${buttons(btn("Save Calendar", "save|Changed Work Shifts", "main"), btn("Cancel", "close", "plain"))}` });
WINDOWS.payRule = (name) => {
  const change = name === "Pay change", byTitle = name === "Training" || name === "By title", made = ["Training", "Weekend"].includes(name);
  return { title: name, body: `${change ? field("Starts with the paycheck on or after", dateBox(day(40), "Starts")) + hint("A blank box stays as it was before.") : byTitle ? field("Words in the title", box(name === "Training" ? "training" : "", "training")) : `${field("Name", box(name === "Weekend" ? name : "", "Weekend"))}${group("Days", `<div class="chips">${DAY_NAMES.map((one) => tick(one.slice(0, 3), one.startsWith("S"))).join("")}</div>`)}<div class="two">${group("From", timeBox("", "From"))}${group("To", timeBox("", "To"))}</div>`}
    <div class="two">${numberField(change ? "Base pay" : "Hourly rate", change ? "21.50" : byTitle ? "18.00" : "", "$")}${numberField(change ? "Night pay" : "Night rate", "", "$")}${numberField("Extra an hour", byTitle || change ? "" : "1.50", "$")}${numberField("Extra a shift", "", "$")}${numberField("Times", "1", "times")}${change ? numberField("Medical, fixed", "", "$") : numberField("Its own unpaid break", "", "minutes")}</div>
    ${change ? "" : toggle("The extra a shift isn't taxed", false)}
    ${buttons(btn("Done", "save|Changed a pay rule", "main"), made || change ? btn("Delete", `open|sure|Delete ${change ? "this pay change" : name}?|Its paychecks from today on are worked out again.|Delete|Deleted a pay rule`, "no") : "", btn("Cancel", "close", "plain"))}` };
};
WINDOWS.onePaycheck = () => ({ title: `Paycheck, ${shortDate(dateAt(5 + SLIDE))}`, body: `${field("Paycheck", list([5, 19, 33].map((n) => n + SLIDE).map((n) => dateText(dateAt(n)))))}${rows([["Hours", "76 regular, 3.15 overtime, 0 double time, 0 premium", ""], ["Gross", "", "$1614.50"], ["Medical", "", "-$42.00"], ["Retirement", "4%", "-$54.08"], ["Taxes", "FICA, federal, and state", "-$278.42"], ["Take home", "", "$1240.00"]].map(([name, about, right]) => row({ name, about, right })))}${buttons(btn("Close", "close"))}` });
WINDOWS.shifts = () => ({ title: "Paychecks And Shifts", wide: true, body: `${stats(stat("Take home, this year", "$14880.00"), stat("Gross", "$19374.00"), stat("Taxes", "$3341.04"), stat("Hours worked", "912"))}<h3>Next Paycheck</h3>${rows(row({ lead: mark("gain", 18), name: `$1240.00 on ${shortDate(dateAt(5 + SLIDE))}`, about: "How it adds up", action: "open|onePaycheck" }))}<div class="partHead"><h3>Schedule</h3>${iconBtn("left", "Four weeks earlier", "say|The four weeks before these")}${iconBtn("right", "Four weeks later", "say|The four weeks after these")}</div>${table(["Day", "Shift", "Hours", "Pay"], [1, 2, 3, 4, 5, 8, 9].map((n) => [`${DAY_NAMES[n % 7].slice(0, 3)} ${shortDate(dateAt(n))}`, "9:00 AM to 5:00 PM", "7.6", "$152.00"]))}` });
WINDOWS.addCalendar = () => ({ title: "Add Calendar", wide: true, body: `${group("What to add", choice("adds", ["Paychecks", "Both", "Just the calendar"], "Both"))}${field("Calendar", list(["Type a link", "My Calendar", "Family"]))}${field("Its link", box("", "webcal://"), "From Apple, Google, Outlook, or a work scheduling app")}${toggle("Open an example", false, "See the form it grows into", "opened")}<div class="stack" data-when="opened=on">${hint("Found: Shifts, 212 events")}${PAY()}</div>${buttons(btn("Save Calendar", "save|Added a calendar", "main"), btn("Cancel", "close", "plain"))}` });
const cellField = (label, value, note) => field(label, `<span class="withButton">${box(value)}${iconBtn("sheet", `Pick ${label.toLowerCase()} cells`, "open|cells")}</span>`, note);
const SHEET = () => `<div class="two">${cellField("Date", "Bills!A2:A30", "Each date makes one entry")}${cellField("Title", "Bills!B2:B30", "Or type one for every entry")}</div>${typeFields()}${cellField("Amount", "Bills!C2:C30")}${group("Read the amounts as", choice("amountsRead", ["As written", "All costs", "All gains"], "All costs"))}${toggle("Placeholder", false, "Every entry it adds is one")}`;
WINDOWS.sheet = () => ({ title: "Bills", wide: true, body: `${buttons(btn("Open Spreadsheet", "say|This opens the sheet in a new tab. The preview has none", "small"), btn("Read It Now", "say|Read it again: 4 entries, nothing new", "small"))}${field("Tab", list(["Bills", "Paydays", "Old Bills (hidden)"]))}${SHEET()}<h3>What It Finds</h3>${rows(row({ lead: mark("cost", 18), name: "Water Bill", about: day(8), right: "-$46.20" }), row({ lead: mark("cost", 18), name: "Car Registration", about: day(64), right: "-$142.00" }))}<p class="itsNote">${icon("bolt", 18)}Needs a look: Bills!A14 says "soon", which isn't a date.</p>${buttons(btn("Save Spreadsheet", "save|Changed Bills", "main"), btn("Cancel", "close", "plain"))}` });
WINDOWS.addSheet = () => ({ title: "Add Spreadsheet", wide: true, body: `${field("Its link", box("", "https://docs.google.com/spreadsheets/..."), "Google Sheets, or Excel in OneDrive or SharePoint, shared so anyone with the link can view it, or shared with admin@prismalplanning.org")}${toggle("Open an example", false, "See the form it grows into", "opened")}<div class="stack" data-when="opened=on">${hint("Found: Bills, 2 tabs, shared with a link")}${SHEET()}</div>${buttons(btn("Save Spreadsheet", "save|Connected a spreadsheet", "main"), btn("Cancel", "close", "plain"))}` });
WINDOWS.cells = () => ({ title: "Pick Cells", wide: true, body: `${hint("Tap a column's letter for all of it, or cells one by one.")}<div class="tableBox"><table class="cells"><thead><tr><th scope="col"></th>${["A", "B", "C"].map((name) => `<th scope="col"><button type="button" class="linkBtn" data-do="pickColumn|${name}">${name}</button></th>`).join("")}</tr></thead><tbody>${[["Due", "Bill", "Amount"], [day(8), "Water Bill", "$46.20"], [day(64), "Car Registration", "$142.00"], [day(95), "Water Bill", "$46.20"]].map((cells, i) => `<tr><th scope="row">${i + 1}</th>${cells.map((cell, at) => `<td><button type="button" class="cellBtn" aria-pressed="${at === 0 && i > 0}" data-column="${"ABC"[at]}" data-do="pickCell">${cell}</button></td>`).join("")}</tr>`).join("")}</tbody></table></div>${buttons(btn("Use These Cells", "close", "main"), btn("Clear", "pickColumn|"), btn("Type It Instead", "typeCells"))}` });
// (For a title or an amount that's the same for every entry)
ACTIONS.typeCells = () => closeAllBut(() => say("Type it in the box, and every entry gets it"));
ACTIONS.pickCell = (button) => button.setAttribute("aria-pressed", String(button.getAttribute("aria-pressed") !== "true"));
ACTIONS.pickColumn = (button, name) => { for (const cell of $$(".cellBtn", button.closest("dialog"))) cell.setAttribute("aria-pressed", String(cell.dataset.column === name && !["Due", "Bill", "Amount"].includes(cell.textContent))); };

/* ===============================
 *  BUSINESS
 * =============================== */
PAGES.business = {
  title: "Business",
  about: "The Shop's books, from its budget",
  draw: () => `${inBusiness() ? "" : `<div class="invite"><p>These are The Shop's examples. In your own budgets, this page shows once Business Mode is on.</p>${buttons(btn("Open The Shop", "pickBudget|The Shop", "small"))}</div>`}
    <div class="groupBar">${choice("year", [String(TODAY.getFullYear()), String(TODAY.getFullYear() - 1)])}</div>
    ${stats(stat("Profit", "$9862.40", "", "tone-gain"), stat("Revenue", "$25680.00"), stat("Expenses", "-$15817.60"))}
    <div class="columns"><div>
      ${part("Revenue And Expenses", `<h3>Revenue</h3>${rows(["Sales, $22140.00", "Repairs, $3540.00"].map((words) => row({ lead: mark("gain", 18), name: words.split(", ")[0], right: words.split(", ")[1], tone: "tone-gain" })))}<h3>Expenses</h3>${rows([["Supplies", "-$8420.10", "Schedule C line 22"], ["Shop Rent", "-$6000.00", "Schedule C line 20b"], ["Website", "-$297.50", "Schedule C line 27b"], ["Refunds Given", "-$1100.00", "Schedule C line 2"]].map(([name, right, about]) => row({ lead: mark("cost", 18), name, about, right, tone: "tone-cost", action: `open|bizTitle|${name}` })))}`, { id: "titles" })}
      ${part("Assets", rows(row({ lead: mark("asset", 18), name: "Workbench", about: `Bought ${day(-140)}`, right: "$1450.00" }), row({ lead: mark("asset", 18), name: "Label Printer", about: `Bought ${day(-60)}`, right: "$389.00" })), { fold: true, id: "assets" })}
    </div><div>
      ${part("Taxes", `${rows([["Revenue", "$25680.00"], ["Expenses", "-$15817.60"], ["Net profit", "$9862.40"], ["Paid for assets", "$1839.00"], ["Borrowed, and paid back", "$5000.00, $1250.00"], ["Sales tax collected, and paid", "$1771.20, $1310.00"], ["Owners' estimated taxes", "$1200.00"]].map(([name, right]) => row({ name, right })))}${hint("Ready for Schedule C. Assets are usually written off over years, so they're on their own.")}${buttons(btn("Go To Taxes", "go|taxes", "small"))}`, { id: "taxes" })}
      ${part("Owners", `${rows(row({ lead: icon("user", 20), name: "Sam, 60%", about: "Put in $4000.00, took out $2700.00", right: "$7217.44", action: "open|owner|Sam|60" }), row({ lead: icon("user", 20), name: "Alex, 40%", about: "Put in $2500.00, took out $1800.00", right: "$4644.96", action: "open|owner|Alex|40" }))}${hint("The year before, The Shop made $8204.10.")}${hint("Each owner's capital: what they put in, plus their share of the profit, less what they took out.")}`, { id: "owners", tools: btn(`${icon("plus", 16)}Add Owner`, "open|owner||0", "main small") })}
      ${buttons(btn("Download The Year", "say|This saves the year as a spreadsheet. The preview has nothing to save"), btn("Help With Business Entries", "open|bizHelp"))}
    </div></div>`
};
const SCHEDULE_C = ["Not sure yet", "Advertising", "Car and truck expenses", "Commissions and fees", "Contract labor", "Depreciation and section 179", "Employee benefit programs", "Insurance (other than health)", "Mortgage interest", "Other interest", "Legal and professional services", "Office expense", "Pension and profit-sharing plans", "Rent or lease: vehicles, machinery, equipment", "Rent or lease: other business property", "Repairs and maintenance", "Supplies", "Taxes and licenses", "Travel", "Meals (usually half counts)", "Utilities", "Wages", "Other expenses", "Returns and allowances", "Cost of goods sold (Part III)", "Not a business expense"];
const LINE_OF = { Supplies: "Supplies", "Shop Rent": "Rent or lease: other business property", Website: "Other expenses", "Refunds Given": "Returns and allowances" };
WINDOWS.bizTitle = (name) => ({ title: name, body: `${field("Schedule C line", list(SCHEDULE_C, LINE_OF[name]), "Every entry with this title goes on it, on Taxes too")}${graph(name, [{ name, points: GRAPH.spent }])}${buttons(btn("Save", `save|Changed ${name}'s line`, "main"), btn("Cancel", "close", "plain"))}` });
WINDOWS.owner = (name, share) => ({ title: name || "Add Owner", body: `<div class="two">${field("Name", box(name, "Sam"))}${numberField("Share", share, "%")}</div>${field("Capital to start", moneyBox("", "Capital to start"))}${hint("The shares should add up to 100%.")}${buttons(btn("Save", `save|${name ? `Changed ${name}` : "Added an owner"}`, "main"), name ? btn("Delete", `open|sure|Take ${name} out?|Their entries stay.|Take Out|Took out ${name}`, "no") : "", btn("Cancel", "close", "plain"))}` });
const BIZ = { "A sale, or work you were paid for": ["gain", "A Regular gain. It's revenue."], "Supplies, rent, or a bill": ["cost", "A Regular cost. It's an expense."], "Something the shop will keep for years": ["asset", "An Asset. It isn't an expense by itself: it's written off over time."], "An owner's own money put in": ["putin", "A Contribution. It adds to that owner's capital, and isn't revenue."], "Money an owner takes out": ["tookout", "A Distribution. It comes off that owner's capital, and isn't an expense."], "A loan, or paying one back": ["transfer", "A Transfer. Only its interest is an expense, as a Regular cost of its own."] };
WINDOWS.bizHelp = () => ({ title: "Business Entries", body: `${field("What happened?", list(Object.keys(BIZ), Object.keys(BIZ)[0], "", "bizWhat"))}<div id="bizAnswer">${bizAnswer(Object.keys(BIZ)[0])}</div>` });
const bizAnswer = (what) => `<p class="itsNote">${mark(BIZ[what][0], 22)}${BIZ[what][1]}</p>${buttons(btn("Start It", `swap|newEntry|Budget Entry|${TODAY_AT}`, "main"))}`;
document.addEventListener("change", (event) => { if (event.target.dataset?.name === "bizWhat") $("#bizAnswer").innerHTML = bizAnswer(event.target.value); });

/* ===============================
 *  TAXES
 * =============================== */
const QUESTIONS = [
  ["How will you file?", ["Single", "Married, together", "Married, apart", "Head of household"], "It sets your standard deduction and your brackets."],
  ["Did anyone else live with you that you supported?", ["Yes", "No"], "Children and others you support can bring credits."],
  ["What kinds of income did you have?", ["A job (W-2)", "My own business", "Interest", "Something else"], "Each kind has a form of its own."],
  ["Did you have health coverage from the Marketplace?", ["Yes", "No"], "It means Form 8962, which has to match your 1095-A."]
];
let asked = 0;
PAGES.taxes = {
  title: "Taxes",
  about: "Get ready to file, with Bob",
  draw: () => `<p class="itsNote">${icon("note", 18)}Bob and Prismal Planning aren't tax or legal experts, and may make mistakes. Check everything with the IRS, your state, or a tax professional before you file.</p>
    <div class="columns"><div>
      <section class="part form" id="questions" data-card="Bob's Questions"><div class="partHead"><h2>Bob's Questions</h2><span class="hint">${asked + 1} of ${QUESTIONS.length}</span></div>
        ${bar((asked + 1) / QUESTIONS.length * 100, `Question ${asked + 1} of ${QUESTIONS.length}`)}
        <h3 id="taxQuestion" tabindex="-1">${QUESTIONS[asked][0]}</h3>${choice("answer", QUESTIONS[asked][1], "", QUESTIONS[asked][0])}
        <details class="keyBox"><summary>Why Bob Asks ${icon("down", 16)}</summary><p>${QUESTIONS[asked][2]}</p></details>
        ${buttons(btn("Back", "askNext|-1", "", asked ? "" : `aria-disabled="true"`), btn("Not Sure", "askNext|1"), btn(asked === QUESTIONS.length - 1 ? "Done" : "Next", "askNext|1", "main"))}</section>
      ${part("Your W-2", `${hint("A PDF from your employer's payroll site is read on your device. It's never sent or kept.")}${buttons(btn("Upload Your W-2", "say|This reads a W-2 on your device. The preview takes no files", "main"), btn("Type It In", "open|typeW2"), btn("I Don't Have It Yet", "say|Bob uses your last paystub's year so far until it comes"))}<h3>What It Read</h3>${rows([["Wages (box 1)", "$38160.00", true], ["Federal tax withheld (box 2)", "$3052.80", true], ["Social Security wages (box 3)", "$39750.00", false]].map(([name, right, seen]) => `<li class="row"><div class="rowMain"><span class="rowWords"><span class="rowName">${name}</span><span class="rowAbout">${right}</span></span></div><span class="rowSide">${tick("Looks right", seen)}${iconBtn("pencil", `Fix ${name}`, "open|typeW2")}</span></li>`))}`, { fold: true, id: "w2" })}
      ${part("Income With No Form", `${hint("Gains in your budget that aren't a paycheck. Mark what each one was.")}<ul class="rows">${[["Refund", "$28.40"], ["Yard Sale", "$140.00"]].map(([name, right]) => `<li class="row"><div class="rowMain"><span class="rowWords"><span class="rowName">${name}</span><span class="rowAbout">${right}</span></span></div><span class="rowSide">${list(["Pick one", "Income", "A gift", "Paid back", "A refund", "Something else"], name === "Refund" ? "A refund" : "Pick one", `What ${name} was`)}</span></li>`).join("")}</ul>`, { fold: false, id: "other" })}
    </div><div>
      ${part("Your Filing Plan", `<ol class="planSteps">${[["Get your papers together", "Your W-2 and any 1099s, by the end of January."], ["Look at your IRS account", "Its transcript lists the forms the IRS already has."], ["Fill in Form 1040", "Wages go on line 1a: $38160.00."], ["Pick how to file", "Free File covers most incomes, or use a tax professional."], ["File and pay by April 15", "Or send Form 4868 for six more months to file."]].map(([name, about], i) => `<li>${tick(`<b>${name}</b><br><span class="hint">${about}</span>`, i === 0)}</li>`).join("")}</ol>${buttons(btn("Print Or Save", "say|This opens your device's print window. The preview stays here"), btn("Save My Plan", "say|This downloads your plan. The preview has nothing to save"), btn("Add The Dates", "saveAll|Added the plan's dates to My Calendar"))}`, { id: "plan" })}
      ${part("Forms You Owe Others", `${rows(row({ name: "1099-NEC, for Pat's Repairs", about: "Paid $840.00 for work this year. To them, and to the IRS, by the end of January" }), row({ name: "W-2, for someone who works in your home", about: "Only past the year's limit. You're under it" }))}`, { fold: false, id: "owed" })}
      ${part("What Bob Isn't Sure About", `<ul class="plainList"><li>Whether Alex counts as a dependent: the question is still on Not Sure.</li><li>Your city's own tax, which the estimate leaves out.</li></ul>${buttons(btn("Go To That Question", "jump|questions", "small"))}`, { fold: false, id: "unsure" })}
      ${part("Estimate Only: Not Your Real Tax", `${stats(stat("Federal refund, about", "$412.00", "", "tone-gain"), stat("State, roughly", "-$38.00", "", "tone-cost"))}${hint("It counts only the answers so far, and leaves out credits it can't check.")}${fold("The Pages Bob Checked", `<ul class="plainList"><li>The IRS's figures for the year: brackets, the standard deduction, and credits</li><li>The mileage rate, and Social Security's wage base</li><li>Free File, and free help near you</li></ul>`)}`, { id: "estimate" })}
      ${part("Your Answers", `${hint("They stay in this browser, for your account.")}${buttons(btn("Save My Answers", "say|This downloads your answers. The preview has none to save"), btn("Open Saved Answers", "say|This opens a saved file. The preview takes no files"), btn("Change My Answers", "backToStart"), btn("Delete My Answers", "open|sure|Delete your answers?|Every answer is cleared from this browser.|Delete|Cleared the answers", "no"))}`, { fold: true, id: "answers" })}
    </div></div>`
};
ACTIONS.backToStart = () => { asked = 0; redraw("#taxQuestion"); goToPart("questions"); };
WINDOWS.typeW2 = () => ({ title: "Your W-2", wide: true, body: `<div class="two">${field("Whose is it?", list(["Mine", "My spouse's"]))}${field("Employer's name (box c)", box("", "The Corner Store"))}${[["Wages (box 1)", "38160.00"], ["Federal tax withheld (box 2)", "3052.80"], ["Social Security wages (box 3)", "39750.00"], ["Social Security tax (box 4)", "2464.50"], ["Medicare wages (box 5)", "39750.00"], ["Medicare tax (box 6)", "576.38"], ["Dependent care (box 10)", ""], ["State wages (box 16)", "38160.00"], ["State tax (box 17)", "763.20"], ["Local tax (box 19)", ""]].map(([label, value]) => numberField(label, value, "$")).join("")}${field("State (box 15)", list(["Pick a state", ...STATES]))}${field("Locality (box 20)", box("", "If there is one"))}</div>
  ${group("Box 12", `<div class="withButton">${box("DD", "D", `aria-label="Box 12's code" maxlength="2"`)}${moneyBox("1092.00", "Box 12's amount")}</div>`)}${toggle("Box 13: Retirement plan is checked", true)}
  ${buttons(btn("Looks Right", "save|Kept the W-2", "main"), btn("I Don't Have This One Yet", "close"), btn("Cancel", "close", "plain"))}` });
ACTIONS.askNext = (button, step) => {
  if (asked + +step >= QUESTIONS.length) { asked = 0; redraw("#taxQuestion"); return goToPart("plan"); }
  asked += +step;
  redraw("#taxQuestion");
};

/* ===============================
 *  SETTINGS
 * =============================== */
const THEMES = [["prismal", "Prismal"], ["professional", "Professional"], ["dark", "Dark"], ["spooky", "Spooky"], ["elements", "Elements"], ["poison", "Poison"], ["blue", "Blue"], ["fall", "Fall"], ["winter", "Winter"], ["festive", "Festive"], ["floral", "Floral"], ["digital", "Digital"], ["love", "Love"], ["clovers", "Clovers"], ["playful", "Playful"], ["mechanical", "Mechanical"]];
const themeNow = () => document.documentElement.dataset.look || "prismal";
const offBox = (label) => field(label, box("", "Not needed in the preview", "readonly")); // (Nobody's real password belongs in a preview)
const card = (title, id, body) => part(title, body, { fold: false, id });
const SETTINGS = {
  "Budget And Calendar": [
    ["Reminders", "reminders", () => `${hint("A Check Budget reminder at a time you pick, on the days your budget needs a look.")}${toggle("Notifications on this device", true, "", "push")}${btn("Send A Test", "say|🗓️ Check Budget: this is how one looks", "small")}${toggle("Calendar link", false, "Each reminder as a 30-minute event in your calendar app", "calLink")}<div data-when="calLink=on">${field("Link", box(LINK, "", "readonly"))}${buttons(btn("Copy", `copy|${LINK}`, "small"), btn("New Link", "changed|Made a new link", "small"))}</div>
      <h3>What Gets A Reminder</h3>${[["Entries with a reminder", true], ["Days In Bank goes below $0", true], ["Uncommon bills coming up", true], ["Days with a cost", false], ["Days the Pantry is short", true], ["Foods that expire that day", true]].map(([words, on]) => toggle(words, on)).join("")}<div class="two">${group("Reminder time", timeBox("8:00 AM", "Reminder time"))}${field("Reminders are about", list(BUDGETS.map(([name]) => name)))}</div>`],
    ["Kitchen Settings", "kitchen", () => `${toggle("Days the Pantry is short glow", true)}${toggle("Recipes the Pantry can't make glow", true)}${toggle("Foods meals run short of glow", true)}${toggle("Low foods go on the Shopping list", true)}${toggle("Foods meals need go on the Shopping list", true)}${toggle("Use meals from the Pantry", false, "On its day, a meal's foods come out of the Pantry")}`]
  ],
  "This Device": [
    ["Theme", "theme", () => `<div class="themes" role="radiogroup" aria-label="Theme" data-name="theme">${THEMES.map(([key, name]) => `<button type="button" class="themeBtn" role="radio" aria-checked="${themeNow() === key}" tabindex="${themeNow() === key ? 0 : -1}" data-value="${key}" data-do="choose"><span class="themeFace look-${key}" aria-hidden="true"><i></i><i></i><i></i></span>${name}</button>`).join("")}</div><h3>Your Custom Themes</h3>${rows(row({ lead: `<span class="themeFace look-poison" aria-hidden="true"><i></i><i></i><i></i></span>`, name: "Evening", about: "Started from Poison. On every device you sign in on", action: "open|customTheme|Evening" }))}${buttons(btn(`${icon("plus", 16)}New Custom Theme`, "open|customTheme"))}${hint("A theme is this device's own: pick it again on your others. The preview keeps one only until the page closes.")}`],
    ["Language And Dates", "language", () => `<p>Prismal Planning is in English, and your browser can show it in your language: look for Translate in its menu or address bar. Your entries, names, amounts, and dates stay as you typed them.</p><div class="two">${field("Date format", list(["This device's", "12/31/2026", "31/12/2026", "2026-12-31"]))}${field("Time format", list(["This device's", "9:00 PM", "21:00"]))}</div>`],
    ["Sounds", "sounds", () => `${toggle("Music", state.music, "Quiet, far-off twinkles", "", "sounds|music")}${toggle("Sound effects", state.effects, "Soft crystal sounds for what you tap", "", "sounds|effects")}`],
    ["Reduced Motion", "motion", () => `${toggle("Hold the starfield still", document.documentElement.classList.contains("holdStars"), "", "", "motion|holdStars")}${toggle("Turn off other animations", document.documentElement.classList.contains("still"), "", "", "motion|still")}`],
    ["Device Name", "device", () => `${field("This device's name", box("This Phone", "Kitchen Laptop"), "Change Logs show it beside each change made here")}${btn("Save", "changed|Named this device", "main")}`]
  ],
  "Your Account": [
    ["Dock And Tabs", "tabs", () => `${hint("Home, New Entry, Snapshot, and the Menu are always in the dock. Pick the three beside them.")}<div class="three">${state.tabs.map((tab, i) => field(["First", "Second", "Third"][i], list(Object.values(PLACES).filter((one) => one.dock).map((one) => one.name), PLACES[tab].name, "", `tab${i}`))).join("")}</div>${btn("Back To Kitchen, Lists, And Bob", "resetTabs")}`],
    ["Email", "email", () => `${rows(row({ name: "sam@example.com", about: "Default, verified" }), row({ name: "sam.shop@example.com", about: "Verified", side: btn("Make Default", "open|sure|Make this your Default?|Password reset links go there from then on. Your password is asked for.|Make Default|Changed the Default email", "small") + btn("Remove", "open|sure|Remove this email?|It stops signing in to your account.|Remove|Removed an email", "small no") }), row({ name: "sam.old@example.com", about: "Waiting for its link to be opened", side: btn("Send Again", "say|No email is sent from the preview", "small") + btn("Remove", "open|sure|Remove this email?|Its link stops working.|Remove|Removed an email", "small no") }))}${buttons(btn("Add Email", "open|addEmail"))}<h3>Change Your Default</h3>${offBox("New email")}${offBox("Your password")}${btn("Change Email", "say|Your account's email can't be changed from the preview", "main")}`],
    ["Birth Date", "birth", () => `${offBox("Your birth date")}${btn("Save Birth Date", "say|Your birth date can't be changed from the preview", "main")}`],
    ["Password", "password", () => `${hint("A new password signs out your other devices and turns off your home screen icons.")}${offBox("Current password")}${offBox("New password (at least 8 characters)")}${offBox("New password again")}${buttons(btn("Change Password", "say|Your password can't be changed from the preview", "main"), btn("Email Me A Reset Link", "say|This emails you a link to pick a new one"))}`],
    ["Passkeys", "passkeys", () => `${toggle("Sign in with passkeys", true, "Your face, your fingerprint, or your device's PIN")}${rows(row({ lead: icon("lock", 20), name: "This Phone", about: `Made ${day(-60)}, used today`, side: btn("Remove", "open|sure|Remove this passkey?|You can still sign in with your password.|Remove|Removed a passkey", "small no") }))}${field("Passkey name", box("", "My Laptop"))}${btn("Add Passkey", "say|Your browser would ask for your face or fingerprint here", "main")}`],
    ["Signed-In Devices", "devices", () => `${rows([["This Phone", "Here, now"], ["Kitchen Laptop", "12 minutes ago"], ["Alex's Tablet", "2 days ago"]].map(([name, about], i) => row({ lead: icon("user", 20), name, about, side: i ? btn("Sign Out", `changed|Signed out ${name}`, "small") : "" })))}<h3>Home Screen Icons</h3>${[["Quick Budget", 2], ["Quick Calendar", 1], ["Quick Lists", 1], ["Snapshot", 0]].map(([name, many]) => row({ name, about: `${many} working`, side: many ? btn("Turn Off", `open|sure|Turn off ${name} icons?|They stop working on every device.|Turn Off|Turned off ${name} icons`, "small") : "" })).join("").replace(/^/, `<ul class="rows">`)}</ul>${toggle("Show balances on Quick Budget icons", true)}${toggle("Full Editing on Quick Calendar icons", true)}<h3>Sign Out Everywhere</h3>${hint("Signs out every device, this one too, and turns off your icons and outside apps' keys.")}${btn("Sign Out Everywhere", "open|sure|Sign out everywhere?|You'll need your password to sign in again.|Sign Out|Signed out everywhere", "no")}`],
    ["Outside Apps", "apps", () => `<p>Let another app read your budget, calendar, and lists, and add to them, with a key you make here.</p>${rows(row({ name: "Kitchen Display", about: "My Budget, only read. Used today", side: btn("Turn Off", "open|sure|Turn off this key?|The app stops working right away.|Turn Off|Turned off a key", "small no") }))}<h3>Make A Key</h3>${field("Key name", box("", "The app it's for"))}<div class="two">${field("Budget", list(BUDGETS.map(([name]) => name)))}${field("It can", list(["Only read", "Read and add", "Read, add, change, and delete"]))}</div>${offBox("Your password")}${btn("Make Key", "open|newKey", "main")}`],
    ["Your Data And Privacy", "privacy", () => `<p>Download a copy of everything stored for your account, or bring a budget back from one.</p>${buttons(btn("Download My Data", "say|This saves a file of your account. The preview has nothing to save", "main"), btn("Upload A Backup", "open|backup"))}${toggle("Analytics on this device", false, "Counts visits, never what's in your budget")}${link("Privacy Policy & Terms of Use", "privacy", "textLink")}`],
    ["Delete Account", "delete", () => `<p>This permanently deletes your account and everything in your budgets, for everyone they're shared with too. It can't be undone.</p>${offBox("Your password")}${btn("Delete Account", "say|Your account can't be deleted from the preview", "no")}`]
  ],
  Updates: [
    ["What's New", "updates", () => `<p>You're on <b>the Testing preview</b>.</p><h3>Bigger Changes</h3><ul class="plainList"><li>A new look: the calendar's money is water, and a day opens under the five weeks.</li><li>A dock at the bottom, with + for anything new.</li></ul><h3>Smaller Changes</h3><ul class="plainList"><li>One counter for Undo, Redo, and your other devices' changes.</li><li>Search is on every page.</li></ul>${hint("The working site's own updates are in its Settings.")}`]
  ]
};
PAGES.settings = {
  title: "Settings",
  about: "Reminders, themes, and your account",
  draw: () => {
    const groupHtml = (name) => `<section class="settingsGroup"><h2>${name}</h2>${SETTINGS[name].map(([title, id, body]) => card(title, id, `<div class="form stack">${body()}</div>`)).join("")}</section>`;
    return `${field("Go to", `<select class="box" id="goTo"><option value="">Pick a card</option>${Object.entries(SETTINGS).map(([name, cards]) => `<optgroup label="${name}">${cards.map(([title, id]) => `<option value="${id}">${title}</option>`).join("")}</optgroup>`).join("")}</select>`)}
    <div class="columns settings"><div>${groupHtml("Budget And Calendar")}${groupHtml("This Device")}</div><div>${groupHtml("Your Account")}${groupHtml("Updates")}</div></div>`;
  }
};
document.addEventListener("change", (event) => {
  if (event.target.id === "goTo" && event.target.value) goToPart(event.target.value);
  const spot = /^tab(\d)$/.exec(event.target.dataset?.name || "");
  if (!spot) return;
  const key = Object.keys(PLACES).find((one) => PLACES[one].name === event.target.value);
  const other = state.tabs.indexOf(key);
  if (other >= 0) state.tabs[other] = state.tabs[+spot[1]]; // (Picked for two: they trade places)
  state.tabs[+spot[1]] = key;
  drawDock();
  for (const [i, tab] of state.tabs.entries()) $(`[data-name=tab${i}]`).value = PLACES[tab].name;
  changed(`Put ${PLACES[key].name} in the dock`);
});
ACTIONS.resetTabs = () => { state.tabs = ["kitchen", "lists", "bob"]; drawDock(); for (const [i, tab] of state.tabs.entries()) $(`[data-name=tab${i}]`).value = PLACES[tab].name; changed("Put Kitchen, Lists, and Bob in the dock"); };
ACTIONS.motion = (button, name) => { document.documentElement.classList.toggle(name, button.getAttribute("aria-checked") === "true"); runStars(); };
document.addEventListener("chosen", (event) => { if (event.target.dataset.name === "theme") { dropCustom(); useTheme(event.detail); } });
// A custom theme: five colors, and its corners, font, stars, and icons. What's picked shows right away behind its window.
const COLORS = [["Background", "bg", "#05041d"], ["Cards", "panel", "#11113a"], ["Words", "bright", "#ffffff"], ["Glow", "waterEdge", "#8fa2ff"], ["Chosen", "act", "#4453e0"]];
const CORNERS = { "The theme's": "", Small: "0.5", Sharp: "0" };
const FONTS = { "The theme's": "", "Prismal's": `"Main Font", sans-serif`, Plain: "system-ui, sans-serif", Sharp: `"Palatino Linotype", Georgia, serif`, Rounded: `ui-rounded, "Main Font", sans-serif`, Digital: `ui-monospace, Consolas, monospace` };
const STAR_CHOICES = { "The theme's": "", Stars: "prismal", Dots: "dark", "Embers and bats": "spooky", Elements: "elements", Bubbles: "poison", Leaves: "fall", Snow: "winter", Ornaments: "festive", Flowers: "floral", Pixels: "digital", Hearts: "love", Clovers: "clovers", Eggs: "playful", Gears: "mechanical" };
const ICON_LOOKS = { "The theme's": "", Gray: "var(--soft)", Glowing: "var(--accent, var(--waterEdge))" };
const setStyle = (name, value) => value ? document.documentElement.style.setProperty(name, value) : document.documentElement.style.removeProperty(name);
const colorNow = (key, otherwise) => { const now = getComputedStyle(document.documentElement).getPropertyValue(`--${key}`).trim(); return /^#[0-9a-f]{6}$/i.test(now) ? now : otherwise; };
let themeBefore = null; // The theme to go back to when the window closes without Save
WINDOWS.customTheme = (name) => {
  themeBefore = themeNow();
  return { title: name || "New Custom Theme", shut: leaveTheme, body: `${field("Name", box(name, "Evening", `maxlength="30"`))}${field("Start from", list(THEMES.map(([, one]) => one), THEMES.find(([key]) => key === themeNow())[1], "", "startTheme"))}
  <div class="three colorsRow">${COLORS.map(([label, key, value]) => field(label, `<input type="color" value="${colorNow(key, value)}" data-color="${key}">`)).join("")}</div>
  <div class="two">${field("Corners", list(Object.keys(CORNERS), "", "", "corners"))}${field("Font", list(Object.keys(FONTS), "", "", "font"))}${field("Stars", list(Object.keys(STAR_CHOICES), "", "", "starKind"))}${field("Icons", list(Object.keys(ICON_LOOKS), "", "", "iconKind"))}</div>
  ${hint("It shows behind this window as you pick. The rest is worked out from the five colors.")}
  ${buttons(btn("Save Theme", `saveTheme|${name ? `Changed ${name}` : "Made a custom theme"}`, "main"), name ? btn("Delete Theme", `open|sure|Delete ${name}?|Devices using it go back to the theme it started from.|Delete|Deleted ${name}`, "no") : "", btn("Cancel", "close", "plain"))}` };
};
ACTIONS.saveTheme = (button, words) => { themeBefore = null; ACTIONS.save(button, words); };
function leaveTheme() {
  if (!themeBefore) return;
  dropCustom();
  useTheme(themeBefore);
}
document.addEventListener("input", (event) => {
  const key = event.target.dataset?.color;
  if (!key) return;
  setStyle(`--${key}`, event.target.value);
  if (key === "bg") document.documentElement.classList.add("customLook");
});
document.addEventListener("change", (event) => {
  const { name } = event.target.dataset || {}, value = event.target.value;
  if (name === "startTheme") {
    dropCustom();
    useTheme(THEMES.find(([, one]) => one === value)[0]);
    for (const [, key, otherwise] of COLORS) $(`[data-color="${key}"]`).value = colorNow(key, otherwise);
  }
  if (name === "corners") setStyle("--round", CORNERS[value]);
  if (name === "font") setStyle("--font", FONTS[value]);
  if (name === "starKind") useStars(STAR_CHOICES[value] || themeNow());
  if (name === "iconKind") setStyle("--icons", ICON_LOOKS[value]);
});
// Puts back what the theme's own has
function dropCustom() {
  for (const name of [...COLORS.map(([, key]) => `--${key}`), "--round", "--font", "--icons"]) setStyle(name, "");
  document.documentElement.classList.remove("customLook");
  useStars(themeNow());
}
WINDOWS.newKey = () => ({ title: "Your New Key", body: `<p>Copy it now: it shows only this once.</p>${field("Key", box("example-key-not-a-real-one", "", "readonly"))}${hint("Whoever has it can do what you picked, until you turn it off here.")}${buttons(btn("Copy Key", "copy|example-key-not-a-real-one", "main"), btn("Done", "close"))}` });
WINDOWS.addEmail = () => ({ title: "Add Email", body: `${hint("We send it a link to open. Then it signs in to your account too, and spreadsheets shared from it can be connected.")}${offBox("Email")}${offBox("Your password")}${buttons(btn("Send The Link", "say|No email is sent from the preview", "main"), btn("Cancel", "close", "plain"))}` });
// (Each part of a backup, and what to do where the budget has its own)
const BACKUP = [["History", "212 entries"], ["Recurring Entries", "9"], ["Equity", "4 accounts"], ["Kitchen And Lists", "6 recipes, 8 lists"], ["Notes", "14"], ["Goals And The Tracker", "3 goals, 6 rows"]];
const PREFER = ["Leave it alone", "Add, and prefer what's here", "Add, and prefer the file", "Replace what's here"];
WINDOWS.backup = () => ({ title: "Upload A Backup", wide: true, body: `${hint("From a file Download My Data saved. Pick what to do with each part.")}<div class="two">${field("Budget from the file", list(["My Budget", "The Shop"]))}${field("Set all to", list(["Pick one", ...PREFER], "Pick one", "", "setAll"))}</div>
  <div class="two">${BACKUP.map(([name, about]) => field(`${name} <span class="hint">${about}</span>`, list(PREFER, PREFER[1], name, "backupPart"))).join("")}</div>${buttons(btn("Bring It Back", "open|sure|Bring back this backup?|Undo can take it back.|Bring It Back|Brought back a backup", "main"), btn("Cancel", "close", "plain"))}` });
document.addEventListener("change", (event) => {
  if (event.target.dataset?.name === "setAll" && event.target.value !== "Pick one") for (const one of $$("[data-name=backupPart]")) one.value = event.target.value;
});

/* ===============================
 *  THE HOME SCREEN ICONS' PAGES
 * =============================== */
const quickFoot = (name) => buttons(btn("Help", `open|help|quick-${name.toLowerCase()}`), btn("Customize", `open|customize|${name}`), btn("Add To Home Screen", `open|homeScreen|Quick ${name}`));
const quickTools = () => `<button type="button" class="btn small" data-do="go|home">${icon("home", 17)}Home</button>`;
let quickMore = false;
PAGES["quick-budget"] = {
  title: "Quick Budget",
  about: "Adding to My Budget",
  bare: true,
  tools: quickTools,
  draw: () => `<div class="quick form">${stats(stat("In Bank today", money(IN_BANK[TODAYS_PLACE])), stat(`Lowest, ${shortDate(dateAt(LOWEST_PLACE + SLIDE))}`, money(IN_BANK[LOWEST_PLACE]), "", "tone-below"))}
    ${buttons(btn(`${icon("undo", 17)}Undo`, "undo", "small"), btn(`${icon("redo", 17)}Redo`, "redo", "small"), btn("Waiting (2)", "open|quickWaiting", "small"))}
    <section class="part" id="entry" data-card="New Entry"><div class="partHead"><h2>New Entry</h2></div><div class="stack">${titlesList}${titleBox("")}${amountField()}${field("Date", dateBox(day(0), "Date"))}${typeFields({ picked: "Auto", auto: true })}${placeholderFields()}${remindFields()}${buttons(btn("Add Entry", "quickAdd", "main"))}${noteFields()}</div></section>
    ${part("Prisms", `<div class="chips">${PRISMS.map(([title, extra]) => `<span class="preset"><button type="button" class="filler" data-do="fill|${title}|${extra}"><b>${title}</b> ${typeof extra === "number" ? money(extra) : ""}</button>${quickMore ? iconBtn("close", `Delete ${title}`, `open|sure|Delete ${title}?|Entries made with it stay.|Delete|Deleted ${title}`) : ""}</span>`).join("")}</div>${buttons(btn(`${icon("plus", 16)}Add Prism`, "open|prism|Prism", "small"), btn(quickMore ? "Done" : "Edit Prisms", "quickEdit", "small"), ask("An entry you add often, saved to fill the form in with a tap."))}`)}
    ${quickFoot("Budget")}</div>`
};
ACTIONS.quickEdit = (button) => { quickMore = !quickMore; redraw(`[data-do="quickEdit"]`); };
ACTIONS.quickAdd = (button) => {
  const title = typedTitle(button);
  if (!title) return;
  changed(`Added ${title}`);
  $("[data-title]", button.closest(".form")).value = "";
};
WINDOWS.quickWaiting = () => ({ title: "Waiting", body: `${hint("These join the budget the next time it opens on this phone.")}${rows([["Coffee", "-$4.50"], ["Parking", "-$3.00"]].map(([name, right]) => row({ lead: mark("cost", 18), name, about: `${day(0)}, ${right}`, side: btn("Change", "close", "small") + btn("Take Back", `save|Took back ${name}`, "small no") })))}` });
WINDOWS.prism = (name) => ({ title: `Add ${name}`, body: name === "Prism" ? `${titleBox("")}${amountField()}${typeFields()}${toggle("Placeholder", false)}${buttons(btn("Save", "save|Added a prism", "main"), btn("Cancel", "close", "plain"))}` : `${titleBox("", "Title", "Morning Shift")}<div class="two">${group("Starts", timeBox("8:00 AM", "Start time"))}${group("Ends", timeBox("4:00 PM", "End time"))}</div>${field("Calendar Fractal", list(["My Calendar", "Family"]))}${field("Location", box("", "123 Main Street"))}${buttons(btn("Save", "save|Added a shard", "main"), btn("Cancel", "close", "plain"))}` });
PAGES["quick-calendar"] = {
  title: "Quick Calendar",
  about: "Your calendar, with no login",
  bare: true,
  tools: quickTools,
  draw: () => `<div class="quick wideQuick">${buttons(btn(`${icon("plus", 17)}New Entry`, `open|newEntry|Calendar Entry|${TODAY_AT}`, "main"), btn("Calendar Fractals", "open|view"), toggle("List Mode", cal.asList, "", "", "listMode"))}
    <div class="fillers"><span class="hint">Shards</span>${SHARDS.map(([title, extra]) => `<button type="button" class="filler" data-do="open|newEntry|Calendar Entry|${TODAY_AT}">${title} <b>${extra}</b></button>`).join("")}${btn(`${icon("plus", 16)}Add Shard`, "open|prism|Shard", "small")}</div>
    <div class="topTitle">${PAGES.home.top().replace(/h1>/g, "h2>")}</div>
    <div id="calendar" class="noBudget" data-card="Calendar">${calendarHtml()}</div>${quickFoot("Calendar")}</div>`
};
PAGES["quick-lists"] = {
  title: "Quick Lists",
  about: "Your lists, with no login",
  bare: true,
  tools: quickTools,
  draw: () => `<div class="quick">${buttons(btn(`${icon("plus", 17)}New Item`, `open|newEntry|List Item|${TODAY_AT}`, "main"))}${PAGES.lists.draw().replace(/<div class="buttons"><button[^>]*data-do="go\|settings[\s\S]*$/, "")}${quickFoot("Lists")}</div>`
};
WINDOWS.customize = (name) => ({ title: `Customize ${name}`, body: `<h3>The Icon</h3>${group("Picture", choice("face", ["Prismal", "Minimal", "Calendar", "Four Cards", "List", "Blank", "An Emoji", "Your Own"]))}<div data-when="face=An Emoji">${field("Emoji", box("🌙"))}</div><div data-when="face=Your Own">${buttons(btn("Upload An Image", "say|This takes a picture from your device. The preview takes no files"))}</div><div class="two">${field("Colors", list(THEMES.map(([, one]) => one)))}${field("Its name", box(`Quick ${name}`))}</div><h3>The Page</h3>${field("Theme", list(["This device's", ...THEMES.map(([, one]) => one)]))}${buttons(btn("Save", "save|Changed the icon's look", "main"), btn("Cancel", "close", "plain"))}` });
const PHONES = { "iPhone or iPad (Safari)": ["Tap Share, at the bottom or top of Safari", "Scroll down, and tap Add To Home Screen", "Tap Add"], "Android (Chrome)": ["Tap the three dots at the top right", "Tap Add To Home Screen", "Tap Add, then Add again"], "Computer (Edge or Chrome)": ["Open the browser's menu", "Pick Apps, then Install This Site", "Pin it to your taskbar"] };
const phoneSteps = (name) => `<ol class="planSteps">${PHONES[name].map((words) => `<li>${words}</li>`).join("")}</ol>`;
WINDOWS.homeScreen = (name) => ({ title: "Add To Home Screen", body: `<p>${name === "Snapshot" ? "A no-login icon opens this page right away. Anyone holding the phone can see it." : "The icon opens this page with no login. Anyone holding the phone can use it."}</p>${name === "Snapshot" ? `${group("Which icon", choice("which", ["No login", "Keep the login"]))}<div data-when="which=Keep the login">${hint("The icon opens this page the way it is, and asks for your password when you're signed out.")}</div>` : ""}${buttons(btn("Set It Up", "say|This makes a private link for the icon. The preview makes none", "main"), btn("Its Look", `open|customize|${name.replace("Quick ", "")}`))}${field("Steps for", list(Object.keys(PHONES), Object.keys(PHONES)[0], "", "phoneSteps"))}<div id="phoneSteps">${phoneSteps(Object.keys(PHONES)[0])}</div>` });
document.addEventListener("change", (event) => { if (event.target.dataset?.name === "phoneSteps") $("#phoneSteps").innerHTML = phoneSteps(event.target.value); });

/* ===============================
 *  THE PUBLIC PAGES
 * =============================== */
const signIn = () => btn("Sign In", "go|home", "main") + btn("Create Account", "open|createAccount");
WINDOWS.createAccount = () => ({ title: "Create Account", body: `<p>The preview has no accounts, so this goes straight to a new budget's first day.</p>${buttons(btn("Go On", "demo|start", "main"), btn("Cancel", "close", "plain"))}` });
const FEATURES = [["In Bank, every day", "Each day shows what your bank account will hold at the end of it. A day that would go below $0 turns red weeks before it happens."], ["Bills and paychecks fill in", "Add each one once, with how often it comes."], ["Your spreadsheet, connected", "Keep bills in Google Sheets or Excel, and they land on your calendar."], ["Paychecks from your shifts", "Connect your work calendar with your pay, and each paycheck lands on its payday."], ["Bob keeps an eye on it", "He points out tight days, and helps with goals."], ["Accounts outside your bank", "Savings, cash, cards, and loans, with their interest."], ["The kitchen", "Meals, recipes, a pantry, and a shopping list that fills itself."], ["Shared, live", "Two people, one budget, each with their own login."]];
PAGES.front = {
  title: "Prismal Planning",
  bare: true,
  tools: () => signIn(),
  draw: () => `<div class="front"><p class="hint">Prismal Planning (formerly Prismal Budget) is not in any way affiliated with Prism Wallet, Prism Data, Prism Financial, Prism Money, Prism Bill Pay, Prism Planning, or any other entity not named exactly "Prismal Planning".</p>
    <section class="hero"><h2>Know what's in your bank account every day, years ahead</h2><p>A budget built around a calendar. Add what you spend and what you earn, and see a tight week coming long before it gets here.</p>${buttons(btn("Create Account", "open|createAccount", "main"), btn("See How It Works", "jump|how"))}
      <div class="heroWater" aria-hidden="true"><div class="calGrid"><div class="week">${water(14 + SLIDE)}${[14, 15, 16, 17, 18, 19, 20].map((n) => `<div class="day ${IN_BANK[n] < 0 ? "below" : ""}">${`<span class="dayTop"><span class="dayBank"><span class="exact">${money(IN_BANK[n])}</span><span class="about">${whole(IN_BANK[n])}</span></span></span>`}</div>`).join("")}</div></div></div></section>
    ${part("What It Does", `<ul class="features">${FEATURES.map(([name, about]) => `<li><h3>${name}</h3><p>${about}</p></li>`).join("")}</ul>`, { id: "what" })}
    ${part("How It Works", `<ol class="planSteps"><li>Create an account with a username, your email, your birth date, and a password (it's for people 18 and older).</li><li>Set your starting balance.</li><li>Add your recurring entries once each.</li><li>Add what you spend as you go. In Bank updates for every day ahead.</li></ol>`, { id: "how" })}
    ${part("Three Kinds Of Entries", rows(row({ lead: mark("regular", 22), name: "Regular", about: "Everyday costs and gains. They change In Bank." }), row({ lead: mark("hidden", 22), name: "Hidden", about: "Spent or received outside your bank, like cash. It counts, but In Bank stays the same." }), row({ lead: mark("transfer", 22), name: "Transfer", about: "Between your own accounts. It changes In Bank, but isn't a cost or gain." })), { id: "kinds" })}
    <p>${link("How Prismal Planning Works", "guide")} explains every page, rule, and feature.</p>${buttons(signIn())}</div>`
};

// The site's own How It Works and Privacy Policy, read from their pages and shown in this look, each part folded
const readPages = {};
// A page of the site's words, without its scripts, styles, and buttons
async function readPage(name, address) {
  if (!readPages[name]) {
    const answer = await fetch(address);
    if (!answer.ok) throw new Error(String(answer.status));
    const page = new DOMParser().parseFromString(await answer.text(), "text/html");
    const main = page.querySelector("main") || page.body;
    for (const extra of main.querySelectorAll("script, style, button, input, select, canvas, iframe, nav, header, footer, .helpView")) extra.remove();
    for (const coded of main.querySelectorAll("[data-cfemail]")) coded.textContent = readCoded(coded.dataset.cfemail);
    for (const one of main.querySelectorAll("*")) for (const { name: attribute } of [...one.attributes]) if (!["id", "href", "colspan", "rowspan", "scope", "alt", "src", "width", "height"].includes(attribute)) one.removeAttribute(attribute);
    for (const one of main.querySelectorAll("a[href]")) if (!/^[#/]|^https:|^mailto:/.test(one.getAttribute("href"))) one.setAttribute("href", `/${one.getAttribute("href")}`);
    for (const one of main.querySelectorAll("a[href*='cdn-cgi']")) one.setAttribute("href", `mailto:${one.textContent}`);
    readPages[name] = splitParts(main);
  }
  return readPages[name];
}
// (An email address on them arrives encoded, and is put back here)
const readCoded = (code) => Array.from({ length: code.length / 2 - 1 }, (_, i) => String.fromCharCode(parseInt(code.slice(2 + i * 2, 4 + i * 2), 16) ^ parseInt(code.slice(0, 2), 16))).join("");
// Its parts, one for each of its headings
function splitParts(main) {
  const parts = [{ title: "", html: "" }];
  const flat = (holder) => [...holder.children].flatMap((one) => one.querySelector("h2") && !one.matches("h2") ? flat(one) : [one]);
  for (const one of flat(main)) {
    if (one.matches("h1")) continue;
    if (one.matches("h2")) parts.push({ title: one.textContent.trim(), id: one.id, html: "" });
    else parts[parts.length - 1].html += one.outerHTML;
  }
  return parts;
}
const readShown = (name, address) => ({
  bare: true,
  tools: () => btn("Back", "leaveReading", "small"),
  draw: () => `<div class="reading" id="reading"><p class="loading" role="status"><span class="loadingRing"></span>Loading</p></div>`,
  shown: async () => {
    const show = (html) => { if (state.page === name && $("#reading")) $("#reading").innerHTML = html; };
    try {
      const parts = await readPage(name, address);
      show(`${field("Find", box("", "Pantry", `id="readFind"`))}${parts.map(({ title, id, html }) => title ? `<details class="part" id="part-${id || title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}"><summary class="partHead"><h2>${esc(title)}</h2>${icon("down", 18)}</summary><div class="stack">${html}</div></details>` : `<div class="stack">${html}</div>`).join("")}`);
    } catch {
      show(`<p class="empty">This page couldn't be read just now. ${`<a href="${address}">Open it on the site</a>`} instead.</p>`);
    }
  }
});
PAGES.guide = { title: "How It Works", about: "Every page, rule, and feature", ...readShown("guide", "/how-it-works.html") };
PAGES.privacy = { title: "Privacy & Terms", about: "What's kept, and what isn't", ...readShown("privacy", "/privacy%20and%20terms.html") };
ACTIONS.leaveReading = () => go(state.from && !["guide", "privacy"].includes(state.from) ? state.from : "home");
document.addEventListener("input", (event) => {
  if (event.target.id !== "readFind") return;
  const words = event.target.value.trim().toLowerCase();
  for (const one of $$("#reading details.part")) one.hidden = !!words && !one.textContent.toLowerCase().includes(words);
});

PAGES.missing = {
  title: "Not Found",
  bare: true,
  tools: () => "",
  draw: () => `<div class="missing"><p class="missingNumber" aria-hidden="true">404</p><h2>Nothing's here but stars</h2><p>The page may have moved, or its address was typed a little differently.</p>${buttons(btn("Go Home", "go|home", "main"), btn("Open The Menu", "go|menu"))}
    <section class="part form" id="stars-controls"><div class="partHead"><h2>Since You're Here: The Stars</h2></div>${field("Controller", `<input class="box" id="starKeys" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Type to move them">`, "Letters push, pull, and turn them")}<p class="hint" id="starReads">Live numbers show here</p>
      <h3>How Many, And How Fast</h3>${tuner("Stars", "many", 160, 1, 10)}${tuner("Speed", "speed", 12)}${tuner("Top speed", "fastest", 10, 0.1)}
      <h3>Your Pointer Pulls Them In</h3>${tuner("Strength", "pull", 100)}${tuner("Reach", "pullFar", 100)}${tuner("Fade", "pullFade", 10, 0.1)}
      <h3>And Pushes Them Away</h3>${tuner("Strength", "push", 100)}${tuner("Reach", "pushFar", 100)}${tuner("Fade", "pushFade", 10, 0.1)}${tuner("A tap", "poke", 10, 0.1)}
      ${buttons(btn("What Each Letter Does", "open|help|stars", "small"))}${toggle("Hold them still", document.documentElement.classList.contains("holdStars"), "", "", "motion|holdStars")}</section></div>`
};

