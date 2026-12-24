// Testing, the Menu's money pages: Recurring, Equity, the Paycheck and Accrual Calculators, and Change Logs.
"use strict";

/* ===============================
 *  RECURRING
 * =============================== */
const recurringRow = (entry, i) => editRow(editing.recurring, entry.title, row({ lead: mark(kindOf(entry), 18), name: entry.title, about: `${entry.often}, from ${day(entry.start)}${entry.end ? ` to ${day(entry.end)}` : ""}${entry.account ? `, ${toOrFrom(entry)} ${entry.account}` : ""}${entry.placeholder ? ", placeholder" : ""}`, right: money(entry.amount), tone: toneFor(entry), action: `open|recurring|${i}` }));
const REPEATING = Object.values(EVENTS).flat().filter((event) => event.often);
PAGES.recurring = {
  title: "Recurring",
  about: "What comes back, and how often",
  draw: () => `${stats(stat("Monthly, without transfers", "-$2264.89"), stat("Yearly, without transfers", "-$27178.68"), stat("Monthly, all entries", "-$2698.22"), stat("Yearly, all entries", "-$32378.68"))}
    <div class="columns uneven"><div>
      ${part("Budget Entries", `<div class="invite"><p><b>Needs a look:</b> two entries are both called Phone and are both Regular, so only the first lands on a day both do.</p>${buttons(btn("Look At Phone", "open|recurring|5", "small"))}</div>
        <ul class="rows" id="recurringRows">${RECURRING.map((entry, i) => entry.section ? sectionRow(entry.section, editing.recurring) : recurringRow(entry, i)).join("")}</ul>${editing.recurring ? buttons(btn(`${icon("plus", 16)}Section`, "open|section"), btn("Delete Selected", "deletePicked|recurringRows", "no")) : ""}`, { fold: true, id: "money", tools: `${btn(`${icon("plus", 16)}New Entry`, "open|recurring|new", "main small")}${editBtn("recurring")}` })}
    </div><div>
      ${part("Calendar Entries", rows(REPEATING.filter((event, i, all) => all.findIndex((one) => one.title === event.title) === i).map((event) => row({ lead: `<span class="${CALENDARS[event.on].ink}">${mark("event", 18)}</span>`, name: event.title, about: `${event.often.replace(/^e/, "E")}, ${HOURS(event.from)}, ${CALENDARS[event.on].name}`, action: "open|repeating|event" }))), { fold: true, id: "calendar", tools: btn(`${icon("plus", 16)}New Calendar Entry`, "open|repeating|event|new", "small") })}
      ${part("Meals", rows(row({ lead: mark("meal", 18), name: "Stir Fry", about: `Every 4 weeks. Next: ${mmdd(7 - TODAYS_PLACE)}`, action: "open|repeating|meal" })), { fold: true, id: "meals", tools: btn(`${icon("plus", 16)}New Meal`, "open|repeating|meal|new", "small") })}
      ${part("List Items", rows(row({ lead: icon("lists", 18), name: "Furnace Filter", about: `Hardware, every 3 months. Next: ${mmdd(12)}`, action: "open|item|Shopping|Hardware|1" }), row({ lead: icon("lists", 18), name: "Water The Plants", about: `To Do, every week. Next: ${mmdd(1)}`, action: "open|item|Home|To Do|2" })), { fold: true, id: "items" })}
    </div></div>`
};
WINDOWS.recurring = (i, title = "") => {
  const entry = RECURRING[i];
  return { title: entry ? entry.title : "New Recurring Entry", body: `
    ${titlesList}${titleBox(entry ? entry.title : title, "Title", "Rent")}
    ${typeFields({ picked: entry?.type === "transfer" ? "Transfer" : "Regular", account: entry?.account || "None" })}
    ${amountField(entry ? entry.amount : "")}
    ${toggle("A percent of something", false, "Of an account's balance, or of another recurring entry, like 10% of a paycheck", "of")}<div class="two" data-when="of=on">${field("Percent", box("10", "10", `inputmode="decimal"`))}${field("Of", list(["Paycheck, $1240.00", "Rent, -$1350.00", ...ACCOUNT_NAMES]))}</div>
    ${group("Frequency", everyFields(entry?.often || "Every month"))}
    <div class="two">${field("Start date", dateBox(day(entry ? entry.start : 0), "Start date"))}${field("End date (if it ends)", dateBox(entry?.end ? day(entry.end) : "", "End date"))}</div>
    <div data-when="type=Hidden,Transfer">${buttons(btn("Until $0", "open|untilZero", "small"), ask("Finds the day the account gets to $0.00, ends the payments there, and makes the last one only what's left."))}</div>
    ${repeatingPlaceholder(!!entry?.placeholder)}${remindFields()}${waveField()}
    ${buttons(btn(entry ? "Save" : "Add Entry", `save|${entry ? `Changed ${entry.title}` : "Added a recurring entry"}`, "main"), entry ? btn("Delete", `open|sure|Delete ${entry.title}?|It stops from today on. The days that passed keep theirs.|Delete|Deleted ${entry.title}`, "no") : "", btn("Cancel", "close", "plain"))}${noteFields()}` };
};
WINDOWS.untilZero = () => ({ title: "Until $0", body: `<p>With everything planned, Visa gets to <b>$0.00</b> on <b>${day(231)}</b>. End the payments the day before, and pay the last <b>$41.80</b> that day?</p>${buttons(btn("Yes, End Them There", "saveAll|Ended the payments when Visa is paid off", "main"), btn("No, Keep Going", "close"))}` });
WINDOWS.repeating = (kind, isNew) => ({ title: isNew ? (kind === "meal" ? "New Meal Entry" : "New Calendar Entry") : kind === "meal" ? "Stir Fry" : "Book Club", body: `${titlesList}${kind === "meal" ? mealFields(isNew ? {} : { ...MEALS[7][0], often: "" }, 7 + SLIDE, false) : eventFields(isNew ? {} : { ...EVENTS[9][0], often: "" }, 9, false)}${repeatFields(isNew ? "Every week" : kind === "meal" ? "Every 4 weeks" : "Every 3 weeks")}${isNew ? "" : hint("What's changed here is for every time it lands.")}${buttons(btn("Save", `save|${isNew ? "Added a repeating" : "Changed a repeating"} ${kind === "meal" ? "meal" : "entry"}`, "main"), isNew ? "" : btn("Delete", "open|sure|Delete every one?|The days that passed go too.|Delete Them|Deleted a repeating entry", "no"), btn("Cancel", "close", "plain"))}${noteFields()}` });

/* ===============================
 *  EQUITY
 * =============================== */
PAGES.equity = {
  title: "Equity",
  about: "Money outside your budget's account",
  draw: () => `${stats(stat("Total today, with In Bank", "-$2033.15", "", "tone-below"), stat("Total in 6 months", "$2301.95"), stat("In Bank today", money(IN_BANK[TODAYS_PLACE])))}
    ${part("Accounts", `<ul class="rows" id="accountRows">${ACCOUNTS.map((account, i) => account.section ? sectionRow(account.section, editing.equity, "-$6760.00 now, -$4528.75 in 6 months") : editRow(editing.equity && !account.fixed, account.name, `<li class="row"><button type="button" class="rowMain" data-do="open|account|${i}"><span class="rowWords"><span class="rowName">${account.name}${account.fixed && editing.equity ? ` ${icon("lock", 15)}` : ""}</span>${account.max ? bar(-account.now / account.max * 100, `${-account.now / account.max * 100}% of its limit`) : ""}<span class="rowAbout">${account.about}${account.max ? `. ${money(-account.now)} of ${money(account.max)}` : ""}</span></span><span class="rowRight ${account.now < 0 ? "tone-below" : ""}">${money(account.now)}<small class="later">${money(account.later)} in 6 months</small></span>${icon("right", 16)}</button></li>`)).join("")}</ul>
      ${editing.equity ? buttons(btn(`${icon("plus", 16)}Section`, "open|section"), btn("Delete Selected", "deletePicked|accountRows", "no")) : ""}
      ${hint("An account's balance is what you typed for it, plus every Hidden and Transfer entry made for it since.")}`, { id: "accounts", tools: `${btn(`${icon("plus", 16)}New Account`, "open|account|new", "main small")}${editBtn("equity")}` })}
    ${graph("Accounts", [{ name: "Savings", points: GRAPH.savings }, { name: "Visa", points: GRAPH.visa }])}`
};
const KIND_TIPS = { Car: "Type what's still owed. A car loan's interest is usually added every month.", Mortgage: "Type what's still owed, without escrow. Its interest and escrow have their own switches below.", "Credit Card": "Type what's owed as a negative balance, and its limit as Max.", Debit: "Another debit card or checking account.", Other: "Anything else: savings, cash, or investments." };
WINDOWS.account = (i) => {
  const account = ACCOUNTS[i];
  const made = account ? [["Rainy Day", "+$200.00", mmdd(-9)], ["Interest", "+$11.07", mmdd(-22)], ["Rainy Day", "+$200.00", mmdd(-23)]] : [];
  return { title: account ? account.name : "New Account", wide: !!account, body: `<div class="${account ? "columns" : ""}"><div class="stack">
    ${account ? "" : field("Start from a gem", list(["None", "Car Loan", "Visa", "Rainy Day"]))}
    ${account?.fixed ? "" : field("Kind", list(Object.keys(KIND_TIPS), account ? account.kind : "Other", "", "kindOf")) + `<p class="hint" id="kindTip">${KIND_TIPS[account ? account.kind : "Other"]}</p>`}
    ${field("Name", box(account ? account.name : "", "Emergency Fund", `maxlength="60"`))}
    ${group("Balance today", `<div class="amountRow">${choice("sign", ["Positive", "Negative"], account?.now < 0 ? "Negative" : "Positive", "Above or below zero")}${moneyBox(account ? Math.abs(account.now).toFixed(2) : "", "Balance today")}</div>`, account ? "A new balance adds the difference today, as a Hidden entry titled Catchup" : "")}
    ${field("Max (if it has a limit)", moneyBox(account?.max ? account.max.toFixed(2) : "", "Max"))}
    ${toggle("Add interest", !!account && account.name !== "Cash", "", "interest")}
    <div class="stack inset" data-when="interest=on"><div class="two">${field("Interest rate, a year", box(account ? /[\d.]+(?=%)/.exec(account.about)?.[0] || "" : "", "4.1", `inputmode="decimal"`))}${field("Compounds", list(["Every day", "Every month", "Never (simple)"]))}${field("Interest added", list(["Every month", "Every 3 months", "Every 6 months", "Every year"]))}${field("On day", box("1", "1", `inputmode="numeric"`))}</div>${toggle("Separate Interest", account?.name === "Car", "Kept as its own balance, like a mortgage's", "apart")}<div data-when="apart=on">${field("Interest today", moneyBox("14.20", "Interest today"))}</div></div>
    ${toggle("Escrow", false, "The part of a mortgage's payment for taxes and insurance", "escrow")}<div class="two" data-when="escrow=on">${field("Escrow each month", moneyBox("", "Escrow each month"))}${field("Due on day", box("1", "1", `inputmode="numeric"`))}</div>
    ${account ? "" : `<div class="two">${field("Payment each month (if it has one)", moneyBox("", "Payment each month"))}${field("Next one due", dateBox("", "Next one due"))}</div>`}
    ${buttons(btn(account ? "Save" : "Add Account", account ? `save|Changed ${account.name}` : "swap|firstPayment", "main"), account && !account.fixed ? btn("Delete", `open|sure|Delete ${account.name}?|Its entries stay where they are.|Delete|Deleted ${account.name}`, "no") : "", btn("Cancel", "close", "plain"))}
    ${account?.fixed ? hint(`${account.name} comes with every budget, so it can be renamed but not deleted.`) : ""}</div>
    ${account ? `<div class="stack"><h3>Its Entries</h3>${account.name === "Cash" ? "" : graph(account.name, [{ name: account.name, points: GRAPH[account.name.toLowerCase()] || GRAPH.savings }])}<h4>Coming Up</h4>${rows(row({ lead: mark("transferIn", 18), name: "Rainy Day", about: day(4), right: "+$200.00" }))}<h4>Today And Before</h4>${rows(made.map(([name, amount, when]) => row({ lead: mark(name === "Interest" ? "bank" : amount.startsWith("-") ? "transferOut" : "transferIn", 18), name, about: when, right: amount })))}${buttons(btn("Open In The Accrual Calculator", "go|accrual"))}</div>` : ""}</div>` };
};
document.addEventListener("change", (event) => {
  if (event.target.dataset?.name === "kindOf") $("#kindTip").textContent = KIND_TIPS[event.target.value];
});
WINDOWS.firstPayment = () => ({ title: "Add Recurring Entry?", body: `<p>The account is ready. Add what goes into it each time, like a payment, so your calendar has it on every day it lands?</p>${buttons(btn("Yes, Add It", "addPayment", "main"), btn("Not Now", "save|Added an account"))}` });
ACTIONS.addPayment = () => closeAllBut(() => { showWindow("recurring", "new", "Car Payment"); });

/* ===============================
 *  THE PAYCHECK CALCULATOR
 * =============================== */
const presets = (name, one, all, page) => part(name, `<div class="chips">${all.map(([title, about], i) => `<span class="preset">${editing[page] ? grip(title) : ""}<button type="button" class="filler" data-do="say|Filled in ${title}">${icon("bolt", 15)}<b>${title}</b> ${about}</button>${editing[page] ? iconBtn("close", `Delete ${title}`, `open|sure|Delete ${title}?|Only the ${one} goes.|Delete|Deleted ${title}`) : ""}</span>`).join("")}</div>${buttons(btn(`${icon("plus", 16)}Add ${one[0].toUpperCase()}${one.slice(1)}`, `open|preset|${one}`, "small"), page === "accrual" ? btn("Save Changes To Car Loan", "changed|Saved Car Loan's changes", "small") : "", editBtn(page), ask(`A ${one} keeps the boxes you've filled in under a name, so a tap fills them in again.`))}`, { id: name.toLowerCase() });
WINDOWS.preset = (one, goal) => ({ title: goal ? "Save Gem And Add Goal" : `Add A ${one[0].toUpperCase()}${one.slice(1)}`, body: `${field("Name (if you like)", box("", one === "gem" ? "Car Loan" : "Usual Week"))}${hint("It keeps every box that's filled in now.")}${buttons(btn("Save", `save|${goal ? "Added a gem, and a goal that follows it" : `Added a ${one}`}`, "main"), btn("Cancel", "close", "plain"))}` });
const numberField = (label, value, unit = "") => field(label, `<span class="unitBox">${unit === "$" ? moneyBox(value, label) : box(value, "0", `inputmode="decimal"`)}${unit && unit !== "$" ? `<span>${unit}</span>` : ""}</span>`);
PAGES.paycheck = {
  title: "Paycheck Calculator",
  about: "What you take home",
  draw: () => `<div class="columns uneven"><div>
      ${stats(stat("Take home", "$1240.00", "", "tone-gain"), stat("Taxes", "$278.42", "", "tone-cost"), stat("Gross", "$1614.50"))}
      ${part("How It Adds Up", rows([["Regular pay", "76 hours at $20.00", "$1520.00", "tone-gain"], ["Overtime", "3.15 hours at 1.5x", "$94.50", "tone-gain"], ["Medical", "Before taxes", "-$42.00", "tone-cost"], ["Retirement", "4%, before income taxes", "-$54.08", "tone-cost"], ["FICA", "7.65%", "-$120.29", "tone-cost"], ["Federal", "8%", "-$117.47", "tone-cost"], ["State", "2.77%", "-$40.66", "tone-cost"]].map(([name, about, right, tone]) => row({ name, about, right, tone }))), { fold: true, id: "adds" })}
      ${part("Over A Year", table(["Paid", "Take home", "Gross"], [["Every 2 weeks", "$32240.00", "$41977.00"], ["Every week", "$64480.00", "$83954.00"], ["Twice a month", "$29760.00", "$38748.00"], ["Every month", "$14880.00", "$19374.00"]]), { fold: false, id: "year" })}
      ${part("In Bank With This Paycheck", `<div class="two">${field("In place of", list(["Nothing: it's extra", "Paycheck, $1240.00"]))}${field("Payday", dateBox(day(5 - TODAYS_PLACE + 14), "Payday"))}${field("How often", list(["Every 2 weeks", "Every week", "Every month", "Once"]))}</div>${graph("In Bank with this paycheck", [{ name: "As it is", points: GRAPH.bankAhead }, { name: "With this paycheck", points: GRAPH.bankWith }], { first: 0, last: 90 })}`, { fold: true, id: "with" })}
      ${presets("Crystals", "crystal", [["Usual", "76 hours"], ["Busy Week", "44 + 10"]], "paycheck")}
    </div><div>
      <section class="part" id="calculate" data-card="Calculate A Paycheck"><div class="partHead"><h2>Calculate A Paycheck</h2></div>
        <h3>Earnings</h3><div class="two">${numberField("Base pay", "20.00", "$")}${numberField("Regular hours", "76", "hours")}${numberField("Overtime pay", "1.5", "times")}${numberField("Overtime hours", "3.15", "hours")}${numberField("Premium pay", "2", "times")}${numberField("Premium hours", "0", "hours")}${numberField("Taxable allowances", "", "$")}</div>
        <h3>Before Taxes</h3><div class="two">${numberField("Medical", "0", "%")}${numberField("Medical, fixed", "42.00", "$")}${numberField("Retirement", "4", "%")}${numberField("Retirement, fixed", "", "$")}</div>
        <h3>Taxes</h3><div class="two">${numberField("FICA", "7.65", "%")}${numberField("Federal", "8", "%")}${numberField("State", "2.77", "%")}</div>
        <h3>After Taxes</h3><div class="two">${numberField("Deductions", "0", "%")}${numberField("Deductions, fixed", "", "$")}${numberField("Reimbursements", "", "$")}</div>
        ${buttons(btn("Calculate", "calculated", "main"), btn("Clear", "clearForm|calculate"))}</section>
    </div></div>`
};
ACTIONS.calculated = () => { window.scrollTo({ top: 0, behavior: lessMotion() ? "auto" : "smooth" }); say("Worked out. The preview's answer is always the same"); };
ACTIONS.clearForm = (button, id) => { for (const input of $$(`#${id} input`)) input.value = ""; $(`#${id} input`).focus(); };

/* ===============================
 *  THE ACCRUAL CALCULATOR
 * =============================== */
PAGES.accrual = {
  title: "Accrual Calculator",
  about: "Paying it off, or saving up",
  draw: () => `${graph("The balance", [{ name: "What's owed", points: GRAPH.car }], { first: 0, last: 630 })}
    <div class="columns"><div class="form">
      ${presets("Gems", "gem", [["Car Loan", "$6120.00"], ["Visa", "$640.00"], ["Rainy Day", "saving"]], "accrual")}
      <section class="part" id="balance" data-card="The Balance"><div class="partHead"><h2>The Balance</h2></div><div class="stack">
        ${group("It's", choice("owed", ["Owed", "Saved"]))}${field("Account", list(["None", "In Bank, $1401.85", "Savings, $3240.00", "Visa, -$640.00", "Car, -$6120.00"], "Car, -$6120.00"))}
        <div class="two">${numberField("Balance now", "6120.00", "$")}<div data-when="owed=Saved">${numberField("Goal amount", "5000.00", "$")}</div>${numberField("Interest rate, a year", "5.9", "%")}${field("Compounds", list(["Every month", "Every day", "Never (simple)"]))}${field("Interest added", list(["Every month", "Every 3 months", "Every 6 months", "Every year"]))}${numberField("On day", "15")}</div></div></section>
      <section class="part" id="payments" data-card="Payments"><div class="partHead"><h2><span data-when="owed=Owed">Payments</span><span data-when="owed=Saved">Deposits</span></h2></div>
        <div class="two">${numberField("Each one", "312.00", "$")}${field("Every", list(["Every month", "Every 2 weeks", "Every week"]))}${field("First one", dateBox(day(26 - TODAYS_PLACE), "First one"))}${numberField("Extra each time", "25.00", "$")}${field("Done by (if there's a day)", dateBox("", "Done by"))}</div></section>
    </div><div>
      ${part("When It's Paid Off", `${stats(stat("Paid off", day(630), "21 payments"), stat("Interest", "$331.40"), stat("Paid in all", "$6451.40"))}<p>With the extra $25.00 each time, it's paid off <b>${day(569)}</b>: 2 months sooner, with <b>$27.10</b> less interest.</p><h3>Each Payment</h3>${table(["Day", "Paid", "Interest", "Left"], [[day(3), "$312.00", "$30.09", "$5838.09"], [day(33), "$312.00", "$28.70", "$5554.79"], [day(64), "$312.00", "$27.31", "$5270.10"], [day(94), "$312.00", "$25.91", "$4984.01"], ["...", "", "", ""], [day(630), "$211.40", "$1.03", "$0.00"]])}${buttons(btn("Add To Goals", "open|goal|new", "main"), btn("Save Gem And Add Goal", "open|preset|gem|goal"), btn("Add To Recurring", "open|recurring|new|Car Payment"))}`, { id: "when" })}
      ${part("Car At Your Budget's Pace", `<p>With what your budget has planned for it, Car is paid off on <b>${day(640)}</b>.</p><h3>Its Entries</h3>${rows(row({ lead: mark("transferIn", 18), name: "Car Payment", about: `Coming up, ${day(26 - TODAYS_PLACE)}`, right: "+$312.00" }), row({ lead: mark("bank", 18), name: "Interest", about: day(-8), right: "-$14.20" }), row({ lead: mark("transferIn", 18), name: "Car Payment", about: day(-5), right: "+$312.00" }))}`, { fold: true, id: "pace" })}
    </div></div>`
};

/* ===============================
 *  CHANGE LOGS
 * =============================== */
let logsShown = 1;
const logRow = (one, i) => `<li class="row logRow ${one.fresh && state.theirs ? "fresh" : ""}"><button type="button" class="rowMain" data-do="open|log|${i}"><span class="rowLead">${mark(one.kind, 18)}</span><span class="rowWords"><span class="rowName">${one.fresh && state.theirs ? `<b class="newTag">New</b> ` : ""}${one.what}</span><span class="rowAbout">${one.details}</span><span class="rowAbout">${one.when}, took ${one.took}, ${one.by}</span></span></button><span class="rowSide">${one.undone ? `<span class="hint">Undone</span>` : one.plain ? "" : btn("Undo", `open|sure|Undo this change?|${esc(one.details)} goes back to how it was, on every device.|Undo It|Undid: ${esc(one.what)}`, "small")}</span></li>`;
PAGES.logs = {
  title: "Change Logs",
  about: "Every change, newest first",
  draw: () => `<ul class="rows logs" id="logRows">${Array.from({ length: logsShown }, () => LOGS.map(logRow).join("")).join("")}</ul>${buttons(btn("Show Older Changes", "olderLogs"))}`
};
ACTIONS.olderLogs = () => { logsShown += 1; redraw(`[data-do="olderLogs"]`); };
WINDOWS.log = (i) => {
  const one = LOGS[i];
  return { title: one.what, body: `${stats(stat("When", one.when), stat("Took", one.took), stat("Added by", one.by))}<h3>Details</h3><p>${one.details}</p><h3>What It Changed</h3><ul class="plainList"><li><s>${mmdd(0)}: nothing with that title</s></li><li class="tone-gain">${mmdd(0)}: ${esc(one.details)}</li></ul>${buttons(btn("Close", "close"))}` };
};
WINDOWS.searchLogs = () => ({ title: "Search The Logs", body: `${field("Find", box("", "Groceries", `id="logFind"`))}<ul class="rows" id="logsFound">${LOGS.map(logRow).join("")}</ul>` });
document.addEventListener("input", (event) => {
  if (event.target.id !== "logFind") return;
  const words = event.target.value.toLowerCase().split(/\s+/).filter(Boolean);
  for (const one of $$("#logsFound .row")) one.hidden = !words.every((word) => one.textContent.toLowerCase().includes(word));
});
