// Testing, the examples: a made-up month, written out by hand. Nothing here is worked out, and nothing is anyone's: the
// amounts are already added up, and the days are places in five weeks, 0 to 34, with today always the one at 3 (SLIDE
// moves them along on any day but a Wednesday). Every other five weeks shows the same month again.
"use strict";

// What In Bank holds at the end of each of the five weeks' days
const IN_BANK = [1540.95, 1518.45, 1492.95, 1401.85, 1401.85, 2641.85, 2603.85, 2603.85, 2558.85, 2558.85, 2358.85, 2296.35, 946.35, 946.35, 854.25, 854.25, 735.85, 571.85, -38.15, 1201.85, 1201.85, 1113.65, 1067.45, 1007.45, 807.45, 807.45, 495.45, 495.45, 415.55, 415.55, 415.55, 400.06, 400.06, 1640.06, 1659.06];
// (An Equity account's balance only changes on a few days: from the day named on, it holds the amount beside it)
const HOLDS = {
  Savings: [[0, 3240], [10, 3440], [24, 3640], [34, 3580]],
  Cash: [[0, 85], [9, 71], [13, 51], [20, 85]],
  Visa: [[0, -640], [10, -440], [24, -240]]
};
const TODAYS_PLACE = 3;
const LOWEST_PLACE = 18;
const SLIDE = TODAY.getDay() - TODAYS_PLACE; // An example's place and this many days more is its day on the calendar

// The budget's entries. type: regular, hidden, or transfer. often: it repeats. bell: it has a reminder.
const ENTRIES = {
  1: [{ title: "Pharmacy", amount: -22.5 }],
  2: [{ title: "Haircut", amount: -25.5 }],
  3: [{ title: "Groceries", amount: -84.35 }, { title: "Coffee", amount: -6.75, note: "With Sam, before the library" }],
  5: [{ title: "Paycheck", amount: 1240, often: "every 2 weeks" }],
  6: [{ title: "Gas", amount: -38 }],
  8: [{ title: "Phone", amount: -45, often: "every month" }],
  9: [{ title: "Lunch", amount: -14, type: "hidden", account: "Cash" }],
  10: [{ title: "Rainy Day", amount: -200, type: "transfer", account: "Savings", often: "every 2 weeks" }],
  11: [{ title: "Dinner Out", amount: -62.5, placeholder: true }],
  12: [{ title: "Rent", amount: -1350, often: "every month", bell: "3 days before" }],
  13: [{ title: "Market", amount: -28.4 }, { title: "Refund", amount: 28.4 }, { title: "Gift", amount: -20, type: "hidden", account: "Cash" }],
  14: [{ title: "Groceries", amount: -92.1 }],
  16: [{ title: "Electric", amount: -118.4, often: "every month" }],
  17: [{ title: "Car Insurance", amount: -164, often: "every month" }],
  18: [{ title: "Dentist", amount: -610, bell: "A week before" }],
  19: [{ title: "Paycheck", amount: 1240, often: "every 2 weeks" }],
  20: [{ title: "Yard Sale", amount: 34, type: "hidden", account: "Cash" }],
  21: [{ title: "Groceries", amount: -88.2 }],
  22: [{ title: "Water Bill", amount: -46.2, from: "Bills, a connected spreadsheet" }],
  23: [{ title: "Internet", amount: -60, often: "every month" }],
  24: [{ title: "Rainy Day", amount: -200, type: "transfer", account: "Savings", often: "every 2 weeks" }],
  26: [{ title: "Car Payment", amount: -312, often: "every month" }],
  28: [{ title: "Groceries", amount: -79.9 }],
  31: [{ title: "Streaming", amount: -15.49, often: "every month" }],
  33: [{ title: "Paycheck", amount: 1240, often: "every 2 weeks" }],
  34: [{ title: "Gas", amount: -41 }, { title: "Tires", amount: 60, type: "transfer", account: "Savings" }]
};

// The calendars (Calendar Fractals). shown: checked to start.
const CALENDARS = {
  mine: { name: "My Calendar", ink: "event-blue", group: "Yours", shown: true, count: 214 },
  family: { name: "Family", ink: "event-pink", group: "This budget's", shown: true, count: 87 },
  days: { name: "Holidays", ink: "event-gold", group: "This budget's", shown: true, count: 12, fixed: true },
  work: { name: "Work Shifts", ink: "event-teal", group: "Linked", shown: false, count: 40, linked: true },
  shared: { name: "Shared With You", ink: "event-gray", group: "Shared", shown: true, count: 1 }
};

// The calendar's entries: when they start and end in hours (none for all day), and how long it takes to get there
const EVENTS = {
  3: [{ title: "Library", on: "family", from: 16, to: 17, place: "Main Street Library" }],
  5: [{ title: "A Holiday", on: "days" }],
  9: [{ title: "Book Club", on: "mine", from: 19, to: 21, place: "Sam's house", often: "every 3 weeks" }],
  13: [{ title: "Hike", on: "mine", from: 9, to: 12, place: "North Trail", travel: 0.75 }, { title: "Picnic", on: "shared", from: 11, to: 13, place: "North Trail", whose: "Alex" }, { title: "Movie Night", on: "family", from: 19, to: 21.5 }],
  18: [{ title: "Dentist", on: "mine", from: 10, to: 11, place: "12 Oak Avenue", travel: 0.5, alarm: true }, { title: "Pick Up Kids", on: "family", from: 15, to: 15.5 }],
  25: [{ title: "School Play", on: "family", from: 18, to: 20, place: "The school's hall" }],
  30: [{ title: "Book Club", on: "mine", from: 19, to: 21, place: "Alex's house", often: "every 3 weeks" }]
};
// Repeating ones changed for a single day, which that day still says
const GONE = { 16: [{ title: "Morning Walk", moved: 17 }], 23: [{ title: "Morning Walk" }] };
const SHIFT = { title: "Shift", on: "work", from: 9, to: 17 }; // Work Shifts, once it's checked: every weekday

// Meals. short: the Pantry doesn't have enough for it.
const MEALS = {
  3: [{ title: "Tacos" }], 4: [{ title: "Tomato Soup" }], 7: [{ title: "Stir Fry", often: "every 4 weeks" }], 10: [{ title: "Chili" }], 13: [{ title: "Sandwiches" }],
  15: [{ title: "Pasta", short: "tomatoes and pasta" }], 18: [{ title: "Leftovers" }], 22: [{ title: "Tacos", times: 2, short: "tortillas" }], 29: [{ title: "Curry" }]
};

const HOURS = (time) => `${Math.floor(time) % 12 || 12}:${two(Math.round(time % 1 * 60))} ${time >= 12 && time < 24 ? "PM" : "AM"}`;
const hoursShort = (time) => `${Math.floor(time) % 12 || 12}${time % 1 ? `:${two(Math.round(time % 1 * 60))}` : ""}${time >= 12 ? "p" : "a"}`;

// The kind of mark an entry gets (its refraction type, and which way its money goes), its color, and both in words
const kindOf = (entry) => ({ hidden: ["hiddenDown", "hiddenUp"], transfer: ["transferOut", "transferIn"] })[entry.type]?.[entry.amount < 0 ? 0 : 1] || entry.kind || (entry.amount < 0 ? "cost" : "gain");
const toneFor = (entry) => entry.placeholder ? "tone-placeholder" : entry.amount < 0 ? "tone-cost" : "tone-gain";
const typeWords = (entry) => ({ hidden: `Hidden ${entry.amount < 0 ? "cost" : "gain"}`, transfer: "Transfer", asset: "Asset", putin: "Contribution", tookout: "Distribution" })[entry.type] || `Regular ${entry.amount < 0 ? "cost" : "gain"}`;

// Equity: the accounts outside In Bank
const ACCOUNTS = [
  { name: "Savings", now: 3240, later: 5840, about: "Interest: 4.1% a year, added every month", kind: "Other", fixed: true },
  { name: "Cash", now: 85, later: 85, about: "No interest", kind: "Other", fixed: true },
  { section: "Owed" },
  { name: "Visa", now: -640, later: -118.2, max: 2000, about: "Interest: 24.99% a year. Paid off in 8 months", kind: "Credit Card" },
  { name: "Car", now: -6120, later: -4410.55, about: "Interest: 5.9% a year. Paid off in 21 months", kind: "Car", interest: -14.2 }
];
const RECURRING = [
  { section: "Coming In" },
  { title: "Paycheck", amount: 1240, often: "Every 2 weeks", start: -23 },
  { section: "Home" },
  { title: "Rent", amount: -1350, often: "Every month", start: -330 },
  { title: "Electric", amount: -118.4, often: "Every month", start: -330 },
  { title: "Internet", amount: -60, often: "Every month", start: -330 },
  { title: "Phone", amount: -45, often: "Every month", start: -330 },
  { section: "Everything Else" },
  { title: "Car Insurance", amount: -164, often: "Every month", start: -200 },
  { title: "Car Payment", amount: -312, often: "Every month", start: -400, end: 640 },
  { title: "Phone", amount: -45, often: "Every month", start: -60, end: 300 },
  { title: "Streaming", amount: -15.49, often: "Every month", start: -90 },
  { title: "Rainy Day", amount: -200, type: "transfer", account: "Savings", often: "Every 2 weeks", start: -46 },
  { title: "Garden Club", amount: -90, often: "Every 12 months", start: 120, placeholder: true }
];

// The kitchen
const PANTRY = [
  { section: "Fridge" },
  { food: "Eggs", amount: "8", unit: "each", until: 9, low: 4 },
  { food: "Milk", amount: "0.5", unit: "gallons", until: 4, low: 1, state: "low" },
  { food: "Cheddar", amount: "12", unit: "oz", until: 20, low: "" },
  { section: "Shelves" },
  { food: "Rice", amount: "4", unit: "lbs", low: 1 },
  { food: "Pasta", amount: "6", unit: "oz", low: "", state: "short" },
  { food: "Tomatoes", amount: "1", unit: "can", low: 2, state: "both" },
  { food: "Black Beans", amount: "3", unit: "cans", low: 1 },
  { food: "Salt", amount: "", unit: "", low: "" }
];
const RECIPES = [
  { title: "Chili", foods: ["2 cans Black Beans", "1 can Tomatoes", "1 lb Ground Beef"], note: "Simmer for an hour." },
  { title: "Curry", foods: ["1 lb Chicken", "2 cups Rice", "1 can Coconut Milk"], note: "" },
  { title: "Pancakes", foods: ["2 Eggs", "1 cup Milk", "2 cups Flour"], note: "Makes 8." },
  { title: "Pasta", foods: ["16 oz Pasta", "2 cans Tomatoes"], note: "Salt the water.", short: true },
  { title: "Stir Fry", foods: ["1 lb Chicken", "2 cups Rice", "Soy Sauce"], note: "" },
  { title: "Tacos", foods: ["8 Tortillas", "1 lb Ground Beef", "4 oz Cheddar"], note: "", short: true }
];
const FOODS = [["Black Beans", "cans"], ["Cheddar", "oz"], ["Chicken", "lbs"], ["Eggs", "each"], ["Flour", "cups"], ["Ground Beef", "lbs"], ["Milk", "gallons"], ["Pasta", "oz"], ["Rice", "lbs"], ["Tomatoes", "cans", "Diced Tomatoes"], ["Tortillas", "each"]];

// Lists: groups of lists
const LISTS = {
  Shopping: {
    Shopping: [{ title: "Milk", from: "low" }, { title: "Tomatoes, 3 cans", from: "both" }, { title: "Pasta, 10 oz", from: "short" }, { title: "Tortillas, 8", from: "short" }, { title: "Paper Towels" }, { title: "Dish Soap", done: true }],
    Hardware: [{ title: "Light Bulbs" }, { title: "Furnace Filter", often: "every 3 months", on: 12, bell: true }]
  },
  Home: { "To Do": [{ title: "Call The Plumber", on: 2, bell: true }, { title: "Return Library Books", on: 6 }, { title: "Water The Plants", often: "every week", on: 1 }], Someday: [{ title: "Paint The Hallway" }] },
  Trip: { Packing: [{ title: "Chargers" }, { title: "Rain Coat", done: true }], Bookings: [{ title: "Cabin", done: true }, { title: "Car Rental", on: 20 }] }
};

// What other devices changed since this one last looked, and what this one did
const LOGS = [
  { when: "8:12 AM", took: "0.4 s", what: "Create Unique", kind: "cost", details: "Groceries, -$84.35, on today", by: "Kitchen Laptop", fresh: true },
  { when: "7:55 AM", took: "0.3 s", what: "Change Entry", kind: "hiddenDown", details: "Lunch: was -$12.00, now -$14.00", by: "Alex's Phone", fresh: true },
  { when: "7:40 AM", took: "0.6 s", what: "Snapshot", kind: "bank", details: "Added a card: Upcoming", by: "Kitchen Laptop", fresh: true },
  { when: "12:01 AM", took: "1.1 s", what: "Daily Update", kind: "bank", details: "Brought the calendar up to today", by: "This Phone" },
  { when: "Yesterday", took: "0.3 s", what: "Create Recurring", kind: "cost", details: "Streaming, -$15.49, every month", by: "This Phone" },
  { when: "Yesterday", took: "0.5 s", what: "New Account", kind: "transfer", details: "Car, -$6120.00", by: "This Phone" },
  { when: "2 days ago", took: "0.2 s", what: "Search", kind: "bank", details: "Groceries, the last 3 months", by: "This Phone", plain: true },
  { when: "3 days ago", took: "0.4 s", what: "Undo", kind: "cost", details: "Took back: added Coffee (-$4.50)", by: "Kitchen Laptop", undone: true }
];

// Points for the graphs, one every ten days
const GRAPH = {
  bank: [920, 1410, 780, 1530, 690, 1320, 1580, 860, 1490, 1401.85],
  bankAhead: [1401.85, 2603.85, 946.35, -38.15, 1113.65, 495.45, 1640.06, 720.4, 1310.2, 905.7],
  bankWith: [1401.85, 2741.6, 1084.1, 99.6, 1389.15, 770.95, 2053.31, 1133.65, 1861.2, 1456.7],
  savings: [1900, 2100, 2110, 2310, 2520, 2530, 2740, 2950, 2960, 3240],
  visa: [-980, -940, -1020, -860, -910, -790, -840, -700, -720, -640],
  spent: [0, 210, 395, 610, 790, 1015, 1180, 1420, 1610, 1845],
  car: [-6120, -5540, -4950, -4350, -3740, -3120, -2490, -1850, -1200, 0]
};
