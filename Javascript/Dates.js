// Dates: how a day is stored, shown, and typed (in this device's date format), and the calendar that picks one (the
// calendar button beside a date box). The login page uses it for the birth date, and every budget page (before
// Process Budget.js, which keeps the budget's own day, today) for its date boxes.

// =====================================================================
// #region STORED DAYS
// =====================================================================
// Stored dates never depend on the device's language, region, or time zone: a day is always stored as MM/DD/YYYY
// (MM/DD on a calendar day's first line, YYYY-MM-DD for the API) and read back as that same calendar day wherever the
// device is.

// A day (a Date, or stored text: "MM/DD", "MM/DD/YYYY", or "YYYY-MM-DD") as local midnight in this device's
// time zone. Text it can't read is today, or an invalid Date when failable.
function createSafeMidnight(input, failable = false) {
  if (!input) input = new Date();

  const getLocalMidnight = (year, monthIndex, day) => {
    return new Date(year, monthIndex, day, 0, 0, 0, 0);
  };

  if (input instanceof Date) {
    if (isNaN(input)) {
      return failable ? new Date("invalid") : getLocalMidnight(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
    }
    return getLocalMidnight(input.getFullYear(), input.getMonth(), input.getDate());
  }

  if (typeof input === 'string') {
    let trimmed = input.trim();

    // "MM/DD" (a calendar day's first line): the nearest year, around New Year's too
    if (/^\d{1,2}\/\d{1,2}$/.test(trimmed)) {
      let [m, d] = trimmed.split("/").map(Number);
      let now = new Date();
      let currentYear = now.getFullYear();
      let currentMonth = now.getMonth() + 1;

      let targetYear = currentYear;
      if (m === 12 && currentMonth === 1) targetYear--;
      else if (m === 1 && currentMonth === 12) targetYear++;

      return getLocalMidnight(targetYear, m - 1, d);
    }

    // "MM/DD/YYYY" (or "M/D/YYYY")
    if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(trimmed)) {
      let [m, d, y] = trimmed.split("/").map(Number);
      return getLocalMidnight(y, m - 1, d);
    }

    // "YYYY-MM-DD"
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      let [y, m, d] = trimmed.split("-").map(Number);
      return getLocalMidnight(y, m - 1, d);
    }

    // Words, like "Oct 12, 2026"
    let parsedDate = new Date(trimmed);
    if (!isNaN(parsedDate.getTime())) {
      return getLocalMidnight(parsedDate.getFullYear(), parsedDate.getMonth(), parsedDate.getDate());
    }
  }

  // (A caller that can fail says so itself, like a spreadsheet cell that isn't a date)
  if (failable) return new Date("invalid");
  console.warn("createSafeMidnight couldn't read:", input);

  let now = new Date();
  return getLocalMidnight(now.getFullYear(), now.getMonth(), now.getDate());
}

// A day as stored: MM/DD/YYYY
function formatToMMDDYYYY(dateObj) {
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getDate()).padStart(2, '0');
  const yyyy = dateObj.getFullYear();
  return `${mm}/${dd}/${yyyy}`;
}

// "YYYY-MM-DD" (local date), the API's format
function formatToYMD(dateObj) {
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getDate()).padStart(2, '0');
  return `${dateObj.getFullYear()}-${mm}-${dd}`;
}

// Local midnight N days after date (handles month/year/DST rollover)
function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

// The same day, this many months later (the 31st goes to a shorter month's last day)
function addMonths(date, months = 1) {
  const lastDay = new Date(date.getFullYear(), date.getMonth() + months + 1, 0).getDate();
  return new Date(date.getFullYear(), date.getMonth() + months, Math.min(date.getDate(), lastDay));
}

// The 1st of a day's month, or of the month this many after it
function firstOfMonth(date, months = 0) {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

//#endregion

// =====================================================================
// #region DATES PEOPLE SEE AND TYPE
// =====================================================================
// Only what people see and type follows their date format: this device's own (from its language and region), or the
// one picked in Settings. So 05/10/2026 is October 5 to someone who writes the day first, and YYYY-MM-DD can always be
// typed too.

const DATE_FORMATS = {
  mdy: { pattern: "MM/DD/YYYY" },
  dmy: { pattern: "DD/MM/YYYY" },
  ymd: { pattern: "YYYY-MM-DD" }
};
const DATE_FORMAT_KEY = "prismal_date_format"; // This device's pick ("mdy", "dmy", "ymd"); none = its own

// The device's own order, from its language and region (en-US: mdy, en-GB and most of the world: dmy,
// ja, zh, ko, sv, and others: ymd)
let deviceFormatCache = null;
function deviceDateFormat() {
  if (deviceFormatCache) return deviceFormatCache;
  deviceFormatCache = "mdy";
  try {
    const order = new Intl.DateTimeFormat(undefined, { year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(new Date(2026, 9, 5))
      .map(part => part.type)
      .filter(type => type === "year" || type === "month" || type === "day");
    if (order[0] === "year") deviceFormatCache = "ymd";
    else if (order[0] === "day") deviceFormatCache = "dmy";
  } catch (e) {}
  return deviceFormatCache;
}

let formatPicks = null; // (What readFormatPicks read, for the work at hand)

// This device's picks for dates and times ({ date, time }, as kept), read once for the work at hand and again after it (a
// microtask): every date and time drawn asks, hundreds of times a calendar. Settings forgets them as it changes one.
function readFormatPicks() {
  if (!formatPicks) {
    formatPicks = { date: null, time: null };
    try { formatPicks.date = localStorage.getItem(DATE_FORMAT_KEY); } catch (e) {}
    try { formatPicks.time = localStorage.getItem(TIME_FORMAT_KEY); } catch (e) {}
    Promise.resolve().then(() => { formatPicks = null; });
  }
  return formatPicks;
}

// Forget the picks read for the work at hand (Settings, as it changes one, so what it shows next uses the new one)
function formatPicksChanged() {
  formatPicks = null;
}

// "mdy", "dmy", or "ymd": picked in Settings on this device, or the device's own
function dateFormat() {
  const picked = readFormatPicks().date;
  return Object.prototype.hasOwnProperty.call(DATE_FORMATS, picked) ? picked : deviceDateFormat();
}

// What a date box asks for, like "DD/MM/YYYY"
function datePattern() {
  return DATE_FORMATS[dateFormat()].pattern;
}

// Times of day: 12-hour (1:00 PM) or 24-hour (13:00), as picked in Settings on this device, or the device's own
const TIME_FORMAT_KEY = "prismal_time_format"; // This device's pick ("12" or "24"); none = its own

let deviceTwelve = null; // (Worked out once a page: every time on the calendar asks)

// Does the device itself show times as 1:00 PM (not 13:00)?
function deviceTwelveHour() {
  if (deviceTwelve === null) {
    try { deviceTwelve = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hour12 !== false; } catch (e) { deviceTwelve = true; }
  }
  return deviceTwelve;
}

// Are times shown as 1:00 PM here (the pick, or the device's own)?
function twelveHourClock() {
  const picked = readFormatPicks().time;
  return picked === "12" ? true : picked === "24" ? false : deviceTwelveHour();
}

// A moment's time of day as people read it: "1:05 PM" or "13:05"
function showClockTime(date) {
  if (!(date instanceof Date) || isNaN(date.getTime())) return "";
  const hour = date.getHours();
  const minute = String(date.getMinutes()).padStart(2, "0");
  return twelveHourClock() ? `${((hour + 11) % 12) + 1}:${minute} ${hour < 12 ? "AM" : "PM"}` : `${String(hour).padStart(2, "0")}:${minute}`;
}

// A stored time of day ("18:35"), the same way: "6:35 PM" or "18:35"
function showTimeOfDay(hhmm) {
  const [hour, minute] = String(hhmm).split(":").map(Number);
  return showClockTime(new Date(2000, 0, 1, hour, minute || 0));
}

// A day as people read it: "10/05/2026", "05/10/2026", or "2026-10-05"
function showDate(date) {
  if (!(date instanceof Date) || isNaN(date.getTime())) return "";
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const format = dateFormat();
  if (format === "ymd") return `${date.getFullYear()}-${mm}-${dd}`;
  return format === "dmy" ? `${dd}/${mm}/${date.getFullYear()}` : `${mm}/${dd}/${date.getFullYear()}`;
}

// A day with its weekday, shortened: "Fri 11/12/2026"
function showWeekdayDate(date) {
  if (!(date instanceof Date) || isNaN(date.getTime())) return "";
  return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][date.getDay()]} ${showDate(date)}`;
}

// A day without its year: "10/05", "05/10", or "10-05"
function showDay(date) {
  if (!(date instanceof Date) || isNaN(date.getTime())) return "";
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const format = dateFormat();
  if (format === "ymd") return `${mm}-${dd}`;
  return format === "dmy" ? `${dd}/${mm}` : `${mm}/${dd}`;
}

// A calendar day's date as its day shows it: without the year in this year ("10/05"), so the weekday beside it fits, and
// with it in any other year ("01/04/2027")
function showDayInYear(date) {
  if (!(date instanceof Date) || isNaN(date.getTime())) return "";
  const NOW = typeof today !== "undefined" && today instanceof Date ? today : new Date();
  return date.getFullYear() === NOW.getFullYear() ? showDay(date) : showDate(date);
}

// A stored date ("10/05/2026", or "10/05" on a calendar day) as people read it. Anything that isn't a
// date (like "None") is shown as it is.
function showStoredDate(text) {
  const trimmed = String(text ?? "").trim();
  if (/^\d{1,2}\/\d{1,2}$/.test(trimmed)) return showDay(createSafeMidnight(trimmed));
  if (!/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(trimmed)) return trimmed;
  const date = createSafeMidnight(trimmed, true);
  return isNaN(date.getTime()) ? trimmed : showDate(date);
}

// A typed date as local midnight, or an invalid Date when it isn't a real day (31/02 doesn't quietly roll
// over into March). Numbers go in this device's date order (dateFormat), split by /, ., -, or spaces, or as digits
// alone, the way a phone's number pad types them (it has no / or -): 8 digits are the whole date, 6 the same with a
// 2-digit year, and 4 just the month and the day. A 4-digit year first is always year-month-day. Without a year, it's
// the nearest one (12/30 typed in January is last December). A 2-digit year is in the 2000s, or with pastYears (a birth
// date) the latest one that isn't after this year (90 is 1990). Month names work too, either way around and with or
// without a year or a weekday ("Oct 5", "5 October 2026", "Mon, Oct 5, 2026"), the same in every browser.
function parseTypedDate(text, { pastYears = false } = {}) {
  const trimmed = String(text || "").trim();
  const invalid = new Date("invalid");
  if (!trimmed) return invalid;
  let year, month, day;
  let numbers = trimmed.match(/^(\d{4})[\/.\-\s](\d{1,2})[\/.\-\s](\d{1,2})$/);
  const named = numbers ? null : namedDate(trimmed);
  if (numbers) {
    [year, month, day] = numbers.slice(1).map(Number);
  } else if (named) {
    ({ month, day } = named);
    year = named.year ?? nearestYear(month);
  } else {
    const parts = trimmed.match(/^(\d{1,2})[\/.\-\s](\d{1,2})(?:[\/.\-\s](\d{2}|\d{4}))?\.?$/)?.slice(1) || splitDigits(trimmed);
    if (!parts) {
      // Anything else only when it says its year (browsers guess one differently, like 2001)
      if (/^[\d\s\/.\-]+$/.test(trimmed) || !/\d{4}/.test(trimmed)) return invalid;
      return createSafeMidnight(trimmed, true);
    }
    const [first, second] = [Number(parts[0]), Number(parts[1])];
    [month, day] = dateFormat() === "dmy" ? [second, first] : [first, second];
    year = parts[2] ? fullYear(parts[2], pastYears) : nearestYear(month);
  }
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return invalid;
  return createSafeMidnight(date);
}

// Digits alone as [first, second, year], the way they'd be typed with / between them (in this device's order), or null:
// 10052026, 100526, or 1005 (20261005 where the year comes first)
function splitDigits(text) {
  if (!/^(\d{4}|\d{6}|\d{8})$/.test(text)) return null;
  const yearDigits = text.length - 4;
  if (yearDigits && dateFormat() === "ymd") return [text.slice(yearDigits, yearDigits + 2), text.slice(yearDigits + 2), text.slice(0, yearDigits)];
  return [text.slice(0, 2), text.slice(2, 4), text.slice(4)];
}

// A typed year as a number: a 2-digit one is in the 2000s, or with pastYears the latest one that isn't after this year
function fullYear(text, pastYears = false) {
  const year = Number(text);
  if (text.length !== 2) return year;
  return pastYears && 2000 + year > currentDay().getFullYear() ? 1900 + year : 2000 + year;
}

// The year a date typed without one is in: this one, or next or last year around New Year's (month: 1-12)
function nearestYear(month) {
  const now = currentDay();
  if (month === 12 && now.getMonth() === 0) return now.getFullYear() - 1;
  if (month === 1 && now.getMonth() === 11) return now.getFullYear() + 1;
  return now.getFullYear();
}

// Today: the budget's (today, in Process Budget.js) where there's a budget, and the device's otherwise
function currentDay() {
  return typeof today !== "undefined" && today instanceof Date ? today : new Date();
}

// "Oct 5", "October 5th, 2026", "5 Oct 2026", or "Monday, Oct 5" -> { month (1-12), day, year (or null) };
// null when it isn't a date written with its month's name
const MONTH_NAMES = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
function namedDate(text) {
  const words = text.replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+/i, "");
  const monthFirst = words.match(/^([a-z]{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?$/i);
  const dayFirst = monthFirst ? null : words.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,})\.?,?(?:\s+(\d{4}))?$/i);
  if (!monthFirst && !dayFirst) return null;
  const [name, dayText] = monthFirst ? [monthFirst[1], monthFirst[2]] : [dayFirst[2], dayFirst[1]];
  const month = MONTH_NAMES.findIndex(full => full.startsWith(name.toLowerCase())) + 1;
  if (month === 0) return null;
  const yearText = (monthFirst || dayFirst)[3];
  return { month, day: Number(dayText), year: yearText ? Number(yearText) : null };
}

//#endregion

// =====================================================================
// #region THE CALENDAR THAT PICKS A DAY (the calendar button beside a date box)
// =====================================================================
// The calendar button opens a small calendar under its date box, drawn like Home's: a month of square days, each with
// its number (today glowing, the picked day in red), under the month and the year. Each of those is a box to type in,
// with a list that drops down under it while it's being typed in (or tapped), which scrolls on its own, and ‹ and ›, on
// either side of the month, step a month. Picking a month or a year shows it, and the calendar stays open. Tapping a day writes it into the date
// box in this device's date format and closes the calendar; so do Today, Clear (which empties the box), a tap outside it,
// Close, and Escape. It
// starts on the date typed in the box (or this month), and lives in the screen layer (Layout.js), so it stays in view
// however the page is zoomed or scrolled.

// Scroll a list (a picker's, or a dropdown's) just enough to show one of its items. (scrollIntoView would move the page
// too, when the list isn't all on the screen.)
function showInList(list, item) {
  const listBox = list.getBoundingClientRect();
  const itemBox = item.getBoundingClientRect();
  if (itemBox.top < listBox.top) list.scrollTop -= listBox.top - itemBox.top;
  else if (itemBox.bottom > listBox.bottom) list.scrollTop += itemBox.bottom - listBox.bottom;
}

// Time zones: a calendar entry with times keeps the zone it was made in (its zone: the API's alerts and calendar link go
// by it), and a device in another zone shows it at the device's own time (Fractals.js shownOccurrences). Each zone's
// clock is read with one formatter, made once.
const Zones = (() => {
  const formatters = new Map();
  // This device's zone ("America/Chicago"), or UTC when the browser won't say. Each entry drawn asks, and the formatter
  // that says it was made each time (most of a calendar's drawing), so it's read once for the work at hand and again
  // after it (a microtask), where a device that moved to another zone (a trip) is seen.
  let deviceZone = null;
  const device = () => {
    if (deviceZone === null) {
      try { deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { deviceZone = "UTC"; }
      Promise.resolve().then(() => { deviceZone = null; });
    }
    return deviceZone;
  };
  // What reads a zone's wall clock (one for each zone, made once)
  function formatter(zone) {
    if (!formatters.has(zone)) {
      formatters.set(zone, new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    }
    return formatters.get(zone);
  }
  // Can this browser read a zone's clock?
  function known(zone) {
    try {
      formatter(zone);
      return true;
    } catch {
      return false;
    }
  }
  // How far a zone's clock is ahead of UTC at an instant (ms)
  function offset(zone, ms) {
    const parts = {};
    for (const part of formatter(zone).formatToParts(new Date(ms))) parts[part.type] = Number(part.value);
    return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute, parts.second) - Math.floor(ms / 1000) * 1000;
  }
  // The instant a zone's clock shows a wall time ("YYYY-MM-DD" and minutes after midnight): worked out with the zone's
  // offsets a day before and a day after, keeping the ones whose clock really shows it. A time its clocks show twice
  // (moving back) is the first; one they skip (moving ahead) counts from before the move, so it lands that much after it
  // (2:30 on the morning clocks go from 2:00 to 3:00 is 3:30).
  function instant(ymd, minutes, zone) {
    const [year, month, day] = ymd.split("-").map(Number);
    const wall = Date.UTC(year, month - 1, day, 0, minutes);
    const before = wall - offset(zone, wall - 86400000);
    const after = wall - offset(zone, wall + 86400000);
    const shows = [before, after].filter(ms => wall - offset(zone, ms) === ms);
    return shows.length > 0 ? Math.min(...shows) : before;
  }
  // A wall time in one zone as this device's: { ymd, minutes }
  function toDevice(ymd, minutes, zone) {
    const here = new Date(instant(ymd, minutes, zone));
    return { ymd: formatToYMD(here), minutes: here.getHours() * 60 + here.getMinutes() };
  }
  // Is a zone another one than this device's (and one it can read)?
  const differs = (zone) => typeof zone === "string" && !!zone && zone !== device() && known(zone);
  // A zone's short name at an instant ("CST", or "GMT+1" where there isn't one), for a note
  function shortName(zone, ms = Date.now()) {
    try {
      return new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "short" }).formatToParts(new Date(ms)).find(part => part.type === "timeZoneName")?.value || zone;
    } catch {
      return zone;
    }
  }
  // A zone as people read it: "America/New_York" -> "New York"
  const place = (zone) => String(zone).split("/").pop().replace(/_/g, " ");
  return { device, differs, toDevice, instant, shortName, place };
})();
window.Zones = Zones;

// When something that repeats happens: a calendar entry (Fractals.js) or a meal (Kitchen.js), worked out the same way
// for both, and the same way the API's fractals.js works out a calendar entry's (change one and change the other). Days
// are YYYY-MM-DD. An entry: { start, end (its last day; start for one day), repeat ({ count, unit: "days" | "weeks" |
// "months" } or null), until (the last day it can start, or null), skip ([days left out]) }.
const Repeats = (() => {
  const dayOf = (ymd) => createSafeMidnight(ymd, true);
  // (A written day's own numbers are all these need, as UTC's days, which are all 24 hours. A Date of the device's looks its
  // time zone up each time, and a calendar asks for thousands of these as it draws. Anything not written as a day goes the
  // long way.)
  const WRITTEN_DAY = /^\d{4}-\d{2}-\d{2}$/;
  const isWritten = (ymd) => typeof ymd === "string" && WRITTEN_DAY.test(ymd);
  const utcOf = (ymd) => Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10)));
  const writtenDay = (ms) => {
    const day = new Date(ms);
    return `${day.getUTCFullYear()}-${String(day.getUTCMonth() + 1).padStart(2, "0")}-${String(day.getUTCDate()).padStart(2, "0")}`;
  };
  const plusDays = (ymd, days) => (isWritten(ymd) && Number.isInteger(days) ? writtenDay(utcOf(ymd) + days * 86400000) : formatToYMD(addDays(dayOf(ymd), days)));
  const daysBetween = (from, to) => (isWritten(from) && isWritten(to) ? (utcOf(to) - utcOf(from)) / 86400000 : Math.round((dayOf(to) - dayOf(from)) / 86400000));

  // The day an entry's occurrence starts (0: its first). A monthly one on the 31st lands on a shorter month's last day.
  function occurrenceDay(event, index) {
    if (!event.repeat || index === 0) return event.start;
    const steps = event.repeat.count * index;
    if (event.repeat.unit === "months") return formatToYMD(addMonths(dayOf(event.start), steps));
    return plusDays(event.start, event.repeat.unit === "weeks" ? steps * 7 : steps);
  }

  // The first occurrence that starts on or after a day
  function firstOccurrenceFrom(event, ymd) {
    if (!event.repeat || ymd <= event.start) return 0;
    if (event.repeat.unit !== "months") {
      const period = event.repeat.count * (event.repeat.unit === "weeks" ? 7 : 1);
      return Math.ceil(daysBetween(event.start, ymd) / period);
    }
    const months = (Number(ymd.slice(0, 4)) - Number(event.start.slice(0, 4))) * 12 + Number(ymd.slice(5, 7)) - Number(event.start.slice(5, 7));
    let index = Math.max(0, Math.floor(months / event.repeat.count) - 1);
    while (occurrenceDay(event, index) < ymd) index++;
    return index;
  }

  // A repeating entry's day changed by itself, as it is now: a copy of the entry with that day's own title, times, and so
  // on, and ownDay (the day it would have landed: its key in own)
  const ownView = (event, day) => ({ ...event, ...event.own[day], ownDay: day });

  // Each time an entry happens on the days from one through another: [{ event, day (it starts), last (it ends) }]. One
  // that's over before the first of them isn't one (an entry that happens once, on a day before them). A repeating entry
  // lands only from its from day (the days before are entries of their own: the API's settleEvent), and a day of its own
  // (own: changed, moved, or deleted by itself) is that day's: a changed or moved one shows as it is now (ownView), on its
  // day (changed: true for one still on its own day, which says "Changed •": it doesn't follow changes to the entry).
  // marks: a deleted or moved one also leaves a mark on the day it would have landed ({ event, day, last, gone:
  // "deleted", or the day it moved to }), for that day's lines.
  function occurrences(event, from, to, { marks = false } = {}) {
    // (One that happens once, wholly before or after these days, has none: told from its days as written, since the
    // calendar asks this of every entry and meal each time it draws, and a kitchen's passed meals can be thousands)
    if (!event.repeat && ((event.end || event.start) < from || event.start > to)) return [];
    // (Most last one day, and skip the date work of how many days they take and how far before from to look)
    const span = event.end && event.end !== event.start ? daysBetween(event.start, event.end) : 0;
    const own = event.repeat && event.own ? event.own : null;
    const since = event.repeat && event.from ? event.from : "";
    const list = [];
    const earliest = span ? plusDays(from, -span) : from;
    let index = firstOccurrenceFrom(event, since > earliest ? since : earliest);
    for (let tries = 0; tries < 4000; tries++, index++) {
      if (!event.repeat && index > 0) break;
      const day = occurrenceDay(event, index);
      if (day > to || (event.until && day > event.until)) break;
      if (day < since || (event.skip && event.skip.includes(day))) continue;
      const kept = own && own[day];
      if (kept) {
        if (marks && day >= from && (kept.deleted || kept.moved || kept.start !== day)) list.push({ event, day, last: day, gone: kept.deleted ? "deleted" : kept.moved || kept.start });
        continue;
      }
      const last = span ? plusDays(day, span) : day;
      if (last < from) continue;
      list.push({ event, day, last });
    }
    for (const [day, kept] of Object.entries(own || {})) {
      if (kept.deleted || kept.moved) continue;
      const last = plusDays(kept.start, daysBetween(kept.start, kept.end));
      if (kept.start > to || last < from) continue;
      list.push({ event: ownView(event, day), day: kept.start, last, ...(kept.start === day ? { changed: true } : {}) });
    }
    return list;
  }

  // The first day it happens on or after a day (YYYY-MM-DD), or null when it doesn't anymore (its days of their own count,
  // on the days they're on now)
  function nextDay(event, ymd) {
    const own = event.repeat && event.own ? event.own : {};
    const since = event.repeat && event.from && event.from > ymd ? event.from : ymd;
    let found = null;
    let index = firstOccurrenceFrom(event, since);
    for (let tries = 0; tries < 4000; tries++, index++) {
      const day = occurrenceDay(event, index);
      if ((!event.repeat && index > 0) || (event.until && day > event.until)) break;
      if (day >= since && !(event.skip && event.skip.includes(day)) && !own[day]) {
        found = day;
        break;
      }
    }
    for (const kept of Object.values(own)) {
      if (!kept.deleted && !kept.moved && kept.start >= ymd && (found === null || kept.start < found)) found = kept.start;
    }
    return found;
  }

  return { occurrenceDay, firstOccurrenceFrom, occurrences, nextDay, ownView, plusDays, daysBetween };
})();

// A picker's ? (at the left of its foot), for how to use it: a short list at its bottom, until it's tapped again. label:
// what the button says it's for. items: the list's lines. place: the picker's own place, run again as it grows or shrinks.
let pickerHelpCount = 0;
function pickerHelp(label, items, place) {
  const id = `pickerHelp${++pickerHelpCount}`;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "pickerHelpButton";
  button.textContent = "?";
  button.setAttribute("aria-label", label);
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", id);
  const help = document.createElement("div");
  help.className = "pickerHelp";
  help.id = id;
  help.hidden = true;
  const list = document.createElement("ul");
  for (const words of items) {
    const item = document.createElement("li");
    item.textContent = words;
    list.append(item);
  }
  help.append(list);
  button.addEventListener("click", () => {
    help.hidden = !help.hidden;
    button.setAttribute("aria-expanded", String(!help.hidden));
    place();
    // (In a picker that scrolls, down to it)
    if (!help.hidden) help.parentElement.scrollTop = help.offsetTop;
  });
  return { button, help };
}

// The screen a picker is placed on, in the screen layer's own pixels (Layout.js): its size, and its top, which stays where
// it was when the picker opened (shown.down), so the picker scrolls with the page instead of following the screen
function pickerArea(shown) {
  const area = window.ScreenLayer ? window.ScreenLayer.size() : { top: 0, width: document.documentElement.clientWidth, height: window.innerHeight };
  shown.down ??= area.top;
  return { ...area, top: shown.down };
}

// A picker taller than the screen (each picker's place, before it finds its spot): its how-to, while it shows, scrolls
// inside it, and one that's too tall even so (a phone turned sideways) scrolls itself, so its buttons can be reached.
// area: the screen's size. margin: what the picker keeps from its edges.
function fitPicker(el, area, margin) {
  const room = Math.max(120, area.height - 2 * margin);
  const help = el.querySelector(".pickerHelp:not([hidden])");
  // (Measured at its whole height, which would lose where each was scrolled to)
  const scrolled = [el.scrollTop, help ? help.scrollTop : 0];
  el.style.maxHeight = "";
  el.style.overflowY = "";
  if (help) {
    help.style.maxHeight = "";
    const over = el.offsetHeight - room;
    if (over > 0) help.style.maxHeight = `${Math.max(48, help.offsetHeight - over)}px`;
  }
  if (el.offsetHeight > room + 1) {
    el.style.maxHeight = `${room}px`;
    el.style.overflowY = "auto";
  }
  el.scrollTop = scrolled[0];
  if (help) help.scrollTop = scrolled[1];
}

const DatePicker = (() => {
  const MONTH_LABELS = MONTH_NAMES.map(name => name[0].toUpperCase() + name.slice(1));
  const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const YEARS_AROUND = 10; // Years listed before and after this one, without a min or max of its own
  const MARGIN = 8;        // Space kept between the calendar and the edges of the screen
  let shown = null;        // The open calendar: { el, input, button, options, view: { year, month }, days, monthBox, yearBox }

  const make = (tag, className = "", text = "") => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  };
  const midnight = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
  // Less motion: the device asks, or Settings' Reduced Motion (Boot.js; a page without it asks the device)
  const reducedMotion = () => (window.lessMotion ? window.lessMotion() : window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  // The calendar button for a typed date box: a glass button with the site's calendar icon (stylesheet.css
  // .iconCalendar). options: { label (what the box is, like "End Date"), min, max (Dates, or null), today (false leaves
  // out the Today button, like for a birth date), pastYears (the box reads a 2-digit year as a past one, see
  // parseTypedDate) }
  function button(input, options = {}) {
    const el = make("button", "budgetButton pickDay");
    const icon = make("span", "buttonIcon iconCalendar");
    icon.setAttribute("aria-hidden", "true");
    el.append(icon);
    el.type = "button";
    el.title = "Pick a date";
    el.setAttribute("aria-label", `Pick the ${String(options.label || "date").toLowerCase()}`);
    el.setAttribute("aria-haspopup", "dialog");
    el.setAttribute("aria-expanded", "false");
    el.addEventListener("click", () => (shown && shown.input === input ? close() : open(input, el, options)));
    return el;
  }

  // Open the calendar for a date box, under it (above it when there's no room below)
  function open(input, opener, options = {}) {
    close(true);
    window.TimePicker?.close(true);
    const min = options.min ? midnight(options.min) : null;
    const max = options.max ? midnight(options.max) : null;
    const typed = input.value.trim() ? parseTypedDate(input.value, { pastYears: !!options.pastYears }) : new Date(NaN);
    const picked = isNaN(typed.getTime()) ? null : typed;
    let start = picked || midnight(new Date());
    if (max && start > max) start = max;
    if (min && start < min) start = min;

    const el = make("div", "datePicker");
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", `Pick the ${String(options.label || "date").toLowerCase()}`);
    shown = { el, input, opener, options: { ...options, min, max }, picked, view: { year: start.getFullYear(), month: start.getMonth() } };

    // The month between ‹ and ›, then the year, each typed or picked from its list
    const step = (by, label, text) => {
      const stepButton = make("button", "pickerStep", text);
      stepButton.type = "button";
      stepButton.setAttribute("aria-label", label);
      stepButton.addEventListener("click", () => showMonth(shown.view.year, shown.view.month + by));
      return stepButton;
    };
    shown.monthBox = choiceBox({
      className: "pickerMonth",
      label: "Month",
      items: monthItems,
      pick: (month) => showMonth(shown.view.year, month),
      text: () => MONTH_LABELS[shown.view.month]
    });
    shown.yearBox = choiceBox({
      className: "pickerYear",
      label: "Year",
      inputMode: "numeric",
      items: yearItems,
      pick: (year) => showMonth(year, shown.view.month),
      text: () => String(shown.view.year)
    });
    const head = make("div", "pickerHead");
    head.append(step(-1, "Month before", "‹"), shown.monthBox.el, step(1, "Next month", "›"), shown.yearBox.el);

    const weekdays = make("div", "pickerWeekdays");
    weekdays.setAttribute("aria-hidden", "true");
    for (const day of WEEKDAYS) weekdays.append(make("span", "", day));

    // Six weeks of days, always, so the calendar keeps its size from month to month
    const grid = make("div", "pickerDays");
    grid.setAttribute("role", "grid");
    shown.days = [];
    for (let i = 0; i < 42; i++) {
      const day = make("button", "pickerDay");
      day.type = "button";
      day.addEventListener("click", () => choose(day.date));
      grid.append(day);
      shown.days.push(day);
    }
    grid.addEventListener("keydown", moveWithKeys);

    const foot = make("div", "pickerFoot");
    const now = midnight(new Date());
    const hasToday = options.today !== false && (!min || now >= min) && (!max || now <= max);
    const help = pickerHelp("How to pick a date", [
      "‹ and › go to the month before and the next one. Tap the month or the year to pick another from its list, or type it.",
      `Tap a day to pick it${min || max ? " (a faded one can't be picked here)" : ""}.`,
      `${hasToday ? "Today picks today, and " : ""}Clear empties the date box. Close, a tap outside, or Escape leaves it as it was.`,
      "With a keyboard, the arrow keys go a day or a week, Page Up and Page Down a month, Home and End to the week's ends, and Enter picks the day.",
      "You can type the date in its box instead."
    ], place);
    foot.append(help.button);
    if (hasToday) {
      const todayButton = make("button", "budgetButton", "Today");
      todayButton.type = "button";
      todayButton.addEventListener("click", () => choose(now));
      foot.append(todayButton);
    }
    const clearButton = make("button", "budgetButton pickerClear", "Clear");
    clearButton.type = "button";
    clearButton.addEventListener("click", () => choose(null));
    foot.append(clearButton);
    const closeButton = make("button", "budgetButton", "Close");
    closeButton.type = "button";
    closeButton.addEventListener("click", () => close());
    foot.append(closeButton);

    el.append(head, weekdays, grid, foot, help.help);
    (window.ScreenLayer ? window.ScreenLayer.element : document.body).append(el);
    opener.setAttribute("aria-expanded", "true");
    showMonth(shown.view.year, shown.view.month);
    place();
    window.FloatingWindows?.zoomOpen(el, opener);
    // A keyboard starts on the picked day (or today); a finger shouldn't get a phone's keyboard
    if (window.matchMedia("(pointer: fine)").matches) (grid.querySelector(".isPicked") || grid.querySelector(".isToday") || shown.days[0]).focus({ preventScroll: true });
  }

  // Close it (immediately: with no shrinking back into its button)
  function close(immediately = false) {
    if (!shown) return;
    const { el, opener } = shown;
    shown = null;
    opener.setAttribute("aria-expanded", "false");
    el.inert = true;
    if (immediately || !window.FloatingWindows || reducedMotion()) el.remove();
    else window.FloatingWindows.zoomClose(el, opener, () => el.remove());
  }

  // Show a month (it rolls into the year before or after), and mark today, the picked day, and days that can't be picked
  function showMonth(year, month) {
    const first = new Date(year, month, 1);
    shown.view = { year: first.getFullYear(), month: first.getMonth() };
    shown.monthBox.refresh();
    shown.yearBox.refresh();
    const { min, max } = shown.options;
    const now = midnight(new Date());
    const start = addDays(first, -first.getDay());
    shown.days.forEach((day, i) => {
      const date = addDays(start, i);
      day.date = date;
      // (A number is only written when it changes: Safari drops a tap on a day whose text was swapped under the finger)
      if (day.textContent !== String(date.getDate())) day.textContent = String(date.getDate());
      day.disabled = (!!min && date < min) || (!!max && date > max);
      day.classList.toggle("isOtherMonth", date.getMonth() !== shown.view.month);
      day.classList.toggle("isToday", date.getTime() === now.getTime());
      const isPicked = !!shown.picked && date.getTime() === shown.picked.getTime();
      day.classList.toggle("isPicked", isPicked);
      day.setAttribute("aria-pressed", String(isPicked));
      day.setAttribute("aria-label", showDate(date));
      day.tabIndex = -1;
    });
    const focusable = shown.days.find(day => day.classList.contains("isPicked") && !day.classList.contains("isOtherMonth"))
      || shown.days.find(day => day.classList.contains("isToday") && !day.classList.contains("isOtherMonth"))
      || shown.days.find(day => !day.classList.contains("isOtherMonth"));
    focusable.tabIndex = 0;
  }

  // A day was picked: into the date box, in this device's date format (an "input" and a "change" go with it, like typing)
  function choose(date) {
    if (!shown || !(date === null || date instanceof Date)) return;
    const { input } = shown;
    const text = date ? showDate(date) : "";
    close();
    if (input.value === text) return;
    input.value = text;
    input.dataset.touched = "1";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // The keyboard on the days: arrows move a day or a week, Page Up and Page Down a month, Home and End to the week's
  // ends, and Enter or Space picks (the browser's own for a button)
  function moveWithKeys(event) {
    const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const from = event.target.date;
    if (!from) return;
    let to = null;
    if (event.key in moves) to = addDays(from, moves[event.key]);
    else if (event.key === "PageUp") to = addMonths(from, -1);
    else if (event.key === "PageDown") to = addMonths(from, 1);
    else if (event.key === "Home") to = addDays(from, -from.getDay());
    else if (event.key === "End") to = addDays(from, 6 - from.getDay());
    if (!to) return;
    event.preventDefault();
    if (to.getMonth() !== shown.view.month || to.getFullYear() !== shown.view.year) showMonth(to.getFullYear(), to.getMonth());
    const target = shown.days.find(day => day.date.getTime() === to.getTime());
    if (!target) return;
    shown.days.forEach(day => { day.tabIndex = day === target ? 0 : -1; });
    target.focus({ preventScroll: true });
  }

  // The months that match what's typed: by name ("oc" is October) or number ("10")
  function monthItems(text) {
    const typed = text.trim().toLowerCase();
    return MONTH_LABELS.map((label, month) => ({ value: month, label, current: month === shown.view.month }))
      .filter(item => !typed || item.label.toLowerCase().startsWith(typed) || String(item.value + 1).startsWith(typed.replace(/^0/, "")));
  }

  // The years that match what's typed (the years it can show, or any four-digit year typed in full)
  function yearItems(text) {
    const typed = text.trim();
    const { min, max } = shown.options;
    const thisYear = new Date().getFullYear();
    const first = min ? min.getFullYear() : Math.min(thisYear - YEARS_AROUND, shown.view.year);
    const last = max ? max.getFullYear() : Math.max(thisYear + YEARS_AROUND, shown.view.year);
    const items = [];
    for (let year = first; year <= last; year++) {
      if (!typed || String(year).startsWith(typed)) items.push({ value: year, label: String(year), current: year === shown.view.year });
    }
    if (/^\d{4}$/.test(typed) && items.length === 0 && Number(typed) >= 1000) items.push({ value: Number(typed), label: typed, current: false });
    return items;
  }

  // The click that follows a finger's tap in a list, swallowed (the list is gone by then, so it would land on whatever
  // was under it). A click that never comes stops being waited for.
  function swallowNextClick() {
    const swallow = (event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => document.removeEventListener("click", swallow, { capture: true }), 700);
  }

  // A box to type the month or the year in, with the list that drops down under it while it's in use. items(text): the
  // choices that match ([{ value, label, current }]); pick(value): one was chosen; text(): what it says otherwise. Enter
  // (or leaving it with just one match, or an exact one) picks; the arrow keys move through the list; Escape puts it back.
  let choiceCount = 0;
  function choiceBox({ className, label, inputMode = "", items, pick, text }) {
    const wrap = make("div", "pickerChoice");
    const input = make("input", `pickerInput ${className}`);
    input.type = "text";
    input.autocomplete = "off";
    input.spellcheck = false;
    if (inputMode) input.inputMode = inputMode;
    input.setAttribute("aria-label", label);
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-expanded", "false");
    const list = make("ul", "pickerList");
    list.id = `pickerList${++choiceCount}`;
    list.setAttribute("role", "listbox");
    list.hidden = true;
    input.setAttribute("aria-controls", list.id);
    let options = [];
    let active = -1;
    let pressedWith = ""; // What pressed the list last: "mouse", "touch", or "pen"
    let pressedAt = null; // Where a finger or pen went down on the list ({ x, y }), until it lifts
    list.addEventListener("pointerdown", (event) => {
      pressedWith = event.pointerType;
      pressedAt = event.pointerType === "mouse" ? null : { x: event.clientX, y: event.clientY };
      event.preventDefault(); // (The box keeps its focus, so its list stays open)
    });
    // A finger's tap picks as it lifts: Safari lets the box go (and its list hides) before the tap's click, which would
    // land on whatever was under the list, so that click is swallowed. A finger that slid scrolled the list instead.
    list.addEventListener("pointerup", (event) => {
      const start = pressedAt;
      pressedAt = null;
      const item = event.target.closest?.(".pickerOption");
      if (!start || !item || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) return;
      swallowNextClick();
      done(options[[...list.children].indexOf(item)]?.value);
      input.blur(); // (The phone's keyboard goes away)
    });
    list.addEventListener("pointercancel", () => { pressedAt = null; });

    const mark = () => {
      [...list.children].forEach((item, i) => item.classList.toggle("isActive", i === active));
      const item = list.children[active];
      if (item) showInList(list, item);
    };
    const fill = (typed) => {
      options = items(typed);
      active = typed ? (options.length ? 0 : -1) : options.findIndex(option => option.current);
      list.replaceChildren(...options.map(option => {
        const item = make("li", "pickerOption", option.label);
        item.setAttribute("role", "option");
        // A click picks it, and the calendar stays open on that month or year (a finger's tap picks as it lifts, above)
        item.addEventListener("click", () => {
          done(option.value);
          if (pressedWith && pressedWith !== "mouse") input.blur();
        });
        return item;
      }));
      list.hidden = options.length === 0;
      input.setAttribute("aria-expanded", String(!list.hidden));
      mark();
    };
    const done = (value) => {
      list.hidden = true;
      input.setAttribute("aria-expanded", "false");
      if (value !== undefined) pick(value);
      input.value = text();
      input.select();
    };

    // (Nothing to do once the calendar is closed: a box taken off the page can still lose its focus)
    input.addEventListener("focus", () => {
      if (!shown) return;
      fill("");
      requestAnimationFrame(() => { if (document.activeElement === input) input.select(); });
    });
    // (Clicked again after picking, while it still has the focus: its list opens again)
    input.addEventListener("click", () => { if (shown && list.hidden) fill(""); });
    input.addEventListener("input", () => { if (shown) fill(input.value); });
    input.addEventListener("keydown", (event) => {
      if (!shown) return;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (list.hidden) fill("");
        if (options.length) active = (active + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
        mark();
      } else if (event.key === "Enter") {
        event.preventDefault();
        done(options[active]?.value);
      } else if (event.key === "Escape" && !list.hidden) {
        event.stopPropagation(); // Only the list closes
        done();
      }
    });
    input.addEventListener("blur", () => {
      if (!shown) return;
      const typed = input.value.trim().toLowerCase();
      const exact = options.find(option => option.label.toLowerCase() === typed);
      list.hidden = true;
      input.setAttribute("aria-expanded", "false");
      // (Only a different one: the calendar is left as it is otherwise, so a day tapped as this box lets go still counts)
      const chosen = typed ? exact || (options.length === 1 ? options[0] : null) : null;
      if (chosen && !chosen.current) pick(chosen.value);
      input.value = text();
    });
    wrap.append(input, list);
    return {
      el: wrap,
      // Say what the calendar shows (not while it's being typed in)
      refresh() { if (document.activeElement !== input) input.value = text(); }
    };
  }

  // Under the date box (its row, with the calendar button), at the left of it, or above it when it doesn't fit below. In the screen
  // layer's own pixels (Layout.js). Its own size is its layout's, not its box on the screen, which is still small while it
  // zooms open.
  function place() {
    if (!shown) return;
    const { el, input } = shown;
    const layer = window.ScreenLayer;
    const anchor = input.closest(".dateRow") || input;
    const area = pickerArea(shown);
    fitPicker(el, area, MARGIN);
    const rect = layer ? layer.rectOf(anchor) : anchor.getBoundingClientRect();
    const box = { width: el.offsetWidth, height: el.offsetHeight };
    const left = Math.min(Math.max(rect.left, MARGIN), Math.max(MARGIN, area.width - box.width - MARGIN));
    let top = rect.bottom + 6;
    if (top + box.height > area.top + area.height - MARGIN) {
      top = rect.top - box.height - 6 >= area.top + MARGIN ? rect.top - box.height - 6 : area.top + Math.max(MARGIN, area.height - box.height - MARGIN);
    }
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }

  // A tap anywhere else closes it (the button that opened it toggles it itself), and Escape does too (only the calendar,
  // not a box it's over)
  document.addEventListener("pointerdown", (event) => {
    if (shown && !shown.el.contains(event.target) && !shown.opener.contains(event.target)) close();
  }, true);
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !shown) return;
    // (A month or year list that's open closes by itself first: choiceBox)
    if (event.target.matches?.(".pickerInput[aria-expanded='true']")) return;
    event.stopImmediatePropagation();
    const opener = shown.opener;
    close();
    opener.focus({ preventScroll: true });
  }, true);
  // Leaving the page closes it right away (see FloatingWindows in Layout.js); the screen moving, or the page (or the panel
  // the box is in) scrolling, keeps it by its box
  window.FloatingWindows?.closeOnPageExit(() => close(true));
  window.ScreenLayer?.onChange(() => {
    if (shown) shown.down = undefined;
    place();
  });
  document.addEventListener("scroll", (event) => {
    if (shown && !shown.el.contains(event.target)) place();
  }, { capture: true, passive: true });

  return { button, open, close, isOpen: () => !!shown };
})();

window.DatePicker = DatePicker;

// The site's own time picker, in place of the device's: a window under a time box with the hour at its top left and the
// minutes at its top right, a colon between, and a round wheel of numbers under each. A tap or a slide anywhere on a
// wheel picks the number nearest the finger; a slide up or down on the hour or the minutes at the top moves it one at a
// time (so do the arrow keys and a mouse's wheel). On a 12-hour clock (twelveHourClock) AM and PM sit under the wheels;
// on a 24-hour one the hour wheel has two rings, 00 to 11 outside and 12 to 23 inside. The time box stays as it was, only
// read-only so the device's picker never opens: its value is "HH:MM", an "input" goes with each change, and a "change"
// when the window closes changed, so what reads it works as before. attach(input, { label, required }) gives a time box
// the picker (required: no Clear).
const TimePicker = (() => {
  const MARGIN = 8;    // Space kept between the window and the edges of the screen
  const SLIDE_PX = 14; // How far a slide up or down on the hour or the minutes moves it one
  const WHEEL_PX = 50; // How much of a mouse wheel's turning moves it one (one notch is about 100)
  const OUTER = 40;    // Where the wheels' numbers sit, in % of the wheel's width from its middle (the inner ring: INNER)
  const INNER = 25;
  // The open window: { el, input, was (the box's value when it opened), step (minutes), twelve, value ({ hour, minute },
  // or null for none), hour, minute (the numbers at the top), wheels: { hour, minute }, am, pm }
  let shown = null;

  const make = (tag, className = "", text = "") => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  };
  const pad = (number) => String(number).padStart(2, "0");
  const reducedMotion = () => (window.lessMotion ? window.lessMotion() : window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  // "HH:MM" (a time box's value) as { hour, minute }, or null
  const read = (text) => {
    const found = /^(\d{2}):(\d{2})/.exec(text || "");
    if (!found) return null;
    const hour = Number(found[1]);
    const minute = Number(found[2]);
    return hour < 24 && minute < 60 ? { hour, minute } : null;
  };
  // The minutes it moves by: the box's step (in seconds: 300 is 5 minutes), 1 to 30
  const stepOf = (input) => {
    const seconds = Number(input.step);
    return seconds >= 60 ? Math.min(30, Math.round(seconds / 60)) : 1;
  };
  const hourWords = (hour) => (shown.twelve ? String(((hour + 11) % 12) + 1) : pad(hour));

  // Give a time box the picker. (It says it opens a window, but not whether it's open: a time box can't be "expanded",
  // and the window takes the focus when it opens.) It's read-only, so nothing of the device's opens for it, except in
  // Firefox on a computer, where the keyboard can't get to a read-only time box: there the keys that would change it do
  // nothing instead.
  const keysNeedItOpen = () => CSS.supports("-moz-appearance", "none") && window.matchMedia("(any-pointer: fine)").matches;
  const EDITS = ["Backspace", "Delete", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"];
  function attach(input, { label = input.getAttribute("aria-label") || "Time", required = false } = {}) {
    input.readOnly = !keysNeedItOpen();
    input.classList.add("hasTimePicker");
    input.setAttribute("aria-haspopup", "dialog");
    input.timePicker = { label, required };
    input.addEventListener("click", (event) => {
      if (input.disabled) return;
      event.preventDefault();
      if (shown && shown.input === input) close();
      else open(input);
    });
    // (Enter opens it too, instead of sending the form)
    input.addEventListener("keydown", (event) => {
      if (input.disabled || (shown && shown.input === input)) return;
      if ([" ", "Enter", "ArrowDown", "ArrowUp"].includes(event.key)) {
        event.preventDefault();
        open(input);
      } else if (EDITS.includes(event.key) || (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey)) {
        event.preventDefault();
      }
    });
    for (const type of ["paste", "cut"]) input.addEventListener(type, (event) => event.preventDefault());
    return input;
  }

  // The window for one time box: the hour and the minutes with their wheels, AM and PM on a 12-hour clock, then Clear
  // (unless the box needs a time) and Done. One shows at a time, so an open one (or the date picker) closes first.
  function open(input) {
    close(true);
    window.DatePicker?.close(true);
    const el = make("div", "timePicker");
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", `Pick the ${String(input.timePicker.label).toLowerCase()}`);
    shown = { el, input, was: input.value, step: stepOf(input), twelve: twelveHourClock(), value: read(input.value) };

    shown.hour = number("hour");
    shown.minute = number("minute");
    shown.wheels = { hour: wheel("hour"), minute: wheel("minute") };
    const hourSide = make("div", "timeSide");
    hourSide.append(shown.hour, shown.wheels.hour);
    const minuteSide = make("div", "timeSide");
    minuteSide.append(shown.minute, shown.wheels.minute);
    const colon = make("span", "timeColon", ":");
    colon.setAttribute("aria-hidden", "true");
    const columns = make("div", "timeColumns");
    columns.append(hourSide, colon, minuteSide);
    el.append(columns);

    if (shown.twelve) {
      const half = make("div", "timeHalf");
      half.setAttribute("role", "group");
      half.setAttribute("aria-label", "AM or PM");
      shown.am = halfButton("AM", false);
      shown.pm = halfButton("PM", true);
      half.append(shown.am, shown.pm);
      el.append(half);
    }

    const foot = make("div", "pickerFoot");
    const help = pickerHelp("How to pick a time", [
      "Tap or slide a finger on a wheel to pick the hour, then the minutes.",
      shown.twelve ? "AM and PM, under the wheels, pick the half of the day." : "The hour wheel's outside ring is 00 to 11, and its inside ring 12 to 23.",
      "Or slide up or down on the hour or the minutes at the top (or turn a mouse's wheel over them) to move it one at a time.",
      ...(shown.step > 1 ? [`The minutes go by ${shown.step}.`] : []),
      `${input.timePicker.required ? "" : "Clear empties the time box. "}What's picked goes in the box right away: Done, a tap outside, or Escape keeps it.`,
      "With a keyboard, the arrow keys, Page Up and Page Down, and Home and End move the hour or the minutes, and Tab goes between them."
    ], place);
    foot.append(help.button);
    if (!input.timePicker.required) {
      const clearButton = make("button", "budgetButton pickerClear", "Clear");
      clearButton.type = "button";
      clearButton.addEventListener("click", () => set(null));
      foot.append(clearButton);
    }
    const doneButton = make("button", "budgetButton", "Done");
    doneButton.type = "button";
    doneButton.addEventListener("click", () => {
      close();
      input.focus({ preventScroll: true });
    });
    foot.append(doneButton);
    el.append(foot, help.help);

    (window.ScreenLayer ? window.ScreenLayer.element : document.body).append(el);
    show();
    place();
    window.FloatingWindows?.zoomOpen(el, input);
    shown.hour.focus({ preventScroll: true });
  }

  // Close it (immediately: with no shrinking back into its box). A box it changed gets its "change".
  function close(immediately = false) {
    if (!shown) return;
    const { el, input, was } = shown;
    shown = null;
    el.inert = true;
    if (input.value !== was) input.dispatchEvent(new Event("change", { bubbles: true }));
    if (immediately || !window.FloatingWindows || reducedMotion()) el.remove();
    else window.FloatingWindows.zoomClose(el, input, () => el.remove());
  }

  // The time so far, or (none yet) this hour on the hour, to change
  const current = () => (shown.value ? { ...shown.value } : { hour: new Date().getHours(), minute: 0 });

  // A new time (null: none) into the box, with an "input", and on the window
  function set(value) {
    if (!shown) return;
    shown.value = value;
    shown.input.value = value ? `${pad(value.hour)}:${pad(value.minute)}` : "";
    shown.input.dispatchEvent(new Event("input", { bubbles: true }));
    show();
  }

  // The hour (part "hour") or the minutes moved by steps (a minute's step at a time), going around past either end
  function nudge(part, steps) {
    const value = current();
    if (part === "hour") {
      value.hour = (((value.hour + steps) % 24) + 24) % 24;
    } else {
      const minute = Math.round(value.minute / shown.step) * shown.step + steps * shown.step;
      value.minute = ((minute % 60) + 60) % 60;
    }
    set(value);
  }

  // The hour or the minutes at the top: a spin button (the arrow keys, Page Up and Page Down, Home and End), which a
  // slide up or down, or a mouse's wheel, moves one at a time
  function number(part) {
    const box = make("div", `timeNumber ${part === "hour" ? "timeHour" : "timeMinute"}`);
    box.tabIndex = 0;
    box.setAttribute("role", "spinbutton");
    box.setAttribute("aria-label", part === "hour" ? "Hour" : "Minutes");
    box.addEventListener("keydown", (event) => {
      const big = part === "hour" ? 3 : Math.max(1, Math.round(15 / shown.step));
      const moves = { ArrowUp: 1, ArrowDown: -1, PageUp: big, PageDown: -big };
      if (event.key in moves) {
        event.preventDefault();
        nudge(part, moves[event.key]);
      } else if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        const value = current();
        if (part === "hour") value.hour = event.key === "Home" ? 0 : 23;
        else value.minute = event.key === "Home" ? 0 : 60 - shown.step;
        set(value);
      } else if (event.key === "Enter") {
        event.preventDefault();
        const input = shown.input;
        close();
        input.focus({ preventScroll: true });
      }
    });
    let slide = null; // { id, y, moved }: a finger or the mouse sliding on it
    box.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      box.focus({ preventScroll: true });
      slide = { id: event.pointerId, y: event.clientY, moved: 0 };
      try { box.setPointerCapture(event.pointerId); } catch (e) {} // (A pointer already gone can't be held)
    });
    box.addEventListener("pointermove", (event) => {
      if (!slide || event.pointerId !== slide.id) return;
      const moved = Math.trunc((slide.y - event.clientY) / SLIDE_PX);
      if (moved === slide.moved) return;
      nudge(part, moved - slide.moved);
      slide.moved = moved;
    });
    const stop = (event) => { if (slide && event.pointerId === slide.id) slide = null; };
    box.addEventListener("pointerup", stop);
    box.addEventListener("pointercancel", stop);
    let turned = 0;
    box.addEventListener("wheel", (event) => {
      event.preventDefault();
      turned += event.deltaY;
      while (Math.abs(turned) >= WHEEL_PX) {
        nudge(part, turned < 0 ? 1 : -1);
        turned -= Math.sign(turned) * WHEEL_PX;
      }
    }, { passive: false });
    return box;
  }

  // A round wheel of numbers (the hours, or the minutes by fives) with a hand to the time's; a tap or a slide anywhere on
  // it picks the nearest. Only a pointer uses it: the numbers at the top are what a keyboard and a screen reader use.
  function wheel(part) {
    const el = make("div", `timeWheel ${part === "hour" ? "hourWheel" : "minuteWheel"}`);
    el.setAttribute("aria-hidden", "true");
    el.append(make("span", "timeHand"));
    const ring = (values, words, radius, inner) => values.forEach((value, i) => {
      const mark = make("span", inner ? "timeMark isInner" : "timeMark", words(value));
      const angle = (i * 30 * Math.PI) / 180;
      mark.style.left = `${50 + radius * Math.sin(angle)}%`;
      mark.style.top = `${50 - radius * Math.cos(angle)}%`;
      mark.dataset.value = String(value);
      el.append(mark);
    });
    const twelve = Array.from({ length: 12 }, (_, i) => i);
    if (part === "minute") ring(twelve.map(i => i * 5), pad, OUTER, false);
    else if (shown.twelve) ring(twelve, (slot) => String(slot || 12), OUTER, false);
    else {
      ring(twelve, pad, OUTER, false);
      ring(twelve.map(i => i + 12), pad, INNER, true);
    }

    const pick = (event) => {
      const box = el.getBoundingClientRect();
      const x = event.clientX - (box.left + box.width / 2);
      const y = event.clientY - (box.top + box.height / 2);
      const angle = ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360;
      const value = current();
      if (part === "minute") {
        value.minute = (Math.round(angle / 6 / shown.step) * shown.step) % 60;
      } else {
        const slot = Math.round(angle / 30) % 12;
        if (shown.twelve) value.hour = slot + (value.hour >= 12 ? 12 : 0);
        else value.hour = Math.hypot(x, y) < (box.width * (OUTER + INNER)) / 200 ? slot + 12 : slot;
      }
      if (!shown.value || value.hour !== shown.value.hour || value.minute !== shown.value.minute) set(value);
    };
    let held = null;
    el.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      held = event.pointerId;
      try { el.setPointerCapture(event.pointerId); } catch (e) {} // (A pointer already gone can't be held)
      pick(event);
    });
    el.addEventListener("pointermove", (event) => { if (event.pointerId === held) pick(event); });
    const stop = (event) => { if (event.pointerId === held) held = null; };
    el.addEventListener("pointerup", stop);
    el.addEventListener("pointercancel", stop);
    return el;
  }

  // AM or PM: moves the hour into that half of the day, keeping its minutes
  function halfButton(words, afternoon) {
    const button = make("button", "budgetButton timeHalfButton", words);
    button.type = "button";
    button.addEventListener("click", () => {
      const value = current();
      if (afternoon !== value.hour >= 12) value.hour = afternoon ? value.hour + 12 : value.hour - 12;
      set(value);
    });
    return button;
  }

  // The window as the time is now: the numbers at the top (-- for none), each wheel's hand and picked number, and AM or PM
  function show() {
    const { value } = shown;
    shown.hour.textContent = value ? hourWords(value.hour) : "--";
    shown.minute.textContent = value ? pad(value.minute) : "--";
    shown.hour.setAttribute("aria-valuemin", "0");
    shown.hour.setAttribute("aria-valuemax", "23");
    shown.minute.setAttribute("aria-valuemin", "0");
    shown.minute.setAttribute("aria-valuemax", "59");
    for (const box of [shown.hour, shown.minute]) {
      if (!value) {
        box.removeAttribute("aria-valuenow");
        box.setAttribute("aria-valuetext", "None");
      }
    }
    if (value) {
      shown.hour.setAttribute("aria-valuenow", String(value.hour));
      shown.hour.setAttribute("aria-valuetext", shown.twelve ? `${hourWords(value.hour)} ${value.hour < 12 ? "AM" : "PM"}` : pad(value.hour));
      shown.minute.setAttribute("aria-valuenow", String(value.minute));
      shown.minute.setAttribute("aria-valuetext", pad(value.minute));
    }
    for (const [part, el] of Object.entries(shown.wheels)) {
      el.classList.toggle("hasValue", !!value);
      if (!value) continue;
      const inner = part === "hour" && !shown.twelve && value.hour >= 12;
      const angle = part === "hour" ? (value.hour % 12) * 30 : value.minute * 6;
      const hand = el.querySelector(".timeHand");
      hand.style.setProperty("--HAND_ANGLE", `${angle}deg`);
      hand.style.setProperty("--HAND_LENGTH", `${inner ? INNER : OUTER}%`);
      const picked = part === "hour" ? (shown.twelve ? value.hour % 12 : value.hour) : value.minute;
      el.querySelectorAll(".timeMark").forEach(mark => mark.classList.toggle("isPicked", Number(mark.dataset.value) === picked));
    }
    if (shown.twelve) {
      shown.am.setAttribute("aria-pressed", String(!!value && value.hour < 12));
      shown.pm.setAttribute("aria-pressed", String(!!value && value.hour >= 12));
    }
  }

  // Under its time box, at the box's left, or above it when it doesn't fit below (like DatePicker's place)
  function place() {
    if (!shown) return;
    const { el, input } = shown;
    const layer = window.ScreenLayer;
    const area = pickerArea(shown);
    fitPicker(el, area, MARGIN);
    const rect = layer ? layer.rectOf(input) : input.getBoundingClientRect();
    const box = { width: el.offsetWidth, height: el.offsetHeight };
    const left = Math.min(Math.max(rect.left, MARGIN), Math.max(MARGIN, area.width - box.width - MARGIN));
    let top = rect.bottom + 6;
    if (top + box.height > area.top + area.height - MARGIN) {
      top = rect.top - box.height - 6 >= area.top + MARGIN ? rect.top - box.height - 6 : area.top + Math.max(MARGIN, area.height - box.height - MARGIN);
    }
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }

  // A tap anywhere else closes it (its own box toggles it itself), and so does Escape (only the window, not one it's over)
  document.addEventListener("pointerdown", (event) => {
    if (shown && !shown.el.contains(event.target) && event.target !== shown.input) close();
  }, true);
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !shown) return;
    event.stopImmediatePropagation();
    const input = shown.input;
    close();
    input.focus({ preventScroll: true });
  }, true);
  window.FloatingWindows?.closeOnPageExit(() => close(true));
  window.ScreenLayer?.onChange(() => {
    if (shown) shown.down = undefined;
    place();
  });
  document.addEventListener("scroll", (event) => {
    if (shown && !shown.el.contains(event.target)) place();
  }, { capture: true, passive: true });

  return { attach, open, close, isOpen: () => !!shown };
})();

window.TimePicker = TimePicker;

//#endregion

// =====================================================================
// #region SEPARATORS AS A DATE IS TYPED
// =====================================================================
// A phone's number pad (a date box is inputmode numeric) often has no / or -, so a date box (input.dateInput) puts this
// device's separator in as the digits are typed: after a full month, day, or year, or after a first digit that can't
// start a two-digit one (a month's 2 to 9, a day's 4 to 9). Only while typing at the end of the box, and only digits and
// separators: deleting takes one out like any other character, a separator typed by hand stays (one typed right after
// another is dropped), and a month's name is left alone.
const DATE_GROUPS = { mdy: ["month", "day", "year"], dmy: ["day", "month", "year"], ymd: ["year", "month", "day"] };
const DATE_GROUP_SIZES = { month: 2, day: 2, year: 4 };
const DATE_GROUP_MOST_FIRST = { month: 1, day: 3 }; // (The highest first digit of a two-digit one)
document.addEventListener("input", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || !input.matches("input.dateInput:not(.timeInput)")) return;
  if (event.isComposing || event.inputType !== "insertText" || !/^[\d/.\-]$/.test(event.data || "")) return;
  const text = input.value;
  if (input.selectionStart !== text.length || !/^[\d/.\-]*$/.test(text)) return;
  const separator = dateFormat() === "ymd" ? "-" : "/";
  if (/[/.\-]{2}$/.test(text)) {
    input.value = text.slice(0, -1);
    return;
  }
  if (!/\d/.test(event.data)) return;
  const groups = DATE_GROUPS[dateFormat()];
  const parts = text.split(/[/.\-]/);
  const at = parts.length - 1;
  if (at >= groups.length - 1) return; // (The last part: nothing comes after it)
  const kind = groups[at];
  const part = parts[at];
  // (A digit past a full part starts the next one)
  if (part.length > DATE_GROUP_SIZES[kind]) {
    parts.splice(at, 1, part.slice(0, DATE_GROUP_SIZES[kind]), part.slice(DATE_GROUP_SIZES[kind]));
    input.value = parts.join(separator);
    return;
  }
  const full = part.length === DATE_GROUP_SIZES[kind] || (part.length === 1 && kind in DATE_GROUP_MOST_FIRST && Number(part) > DATE_GROUP_MOST_FIRST[kind]);
  if (full) input.value = parts.join(separator) + separator;
});

//#endregion
