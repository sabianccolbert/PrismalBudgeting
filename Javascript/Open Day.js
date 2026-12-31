// Open Day: how a day of the calendar looks and opens in the Modern style (Boot.js STYLE; Classic's is Classic Days.js).
// A tapped day opens under the calendar's five weeks (#openDay, on Home and the Quick Calendar page), so the weeks stay
// together, and its own day in them shows which one it is. The open day has its In Bank and entries, its calendar entries
// beside their hours, and its meals. It's a cell of a table of its own (table.guestDays), drawn from wherever the budget
// has the day: History, the calendar, or the days after it (Process Budget.js THE CALENDAR'S DAYS, which has what both
// styles do with a day). activeEditCell is that cell while a day is open. Tapping its day again, its ×, or Escape closes it.

let openedDay = null; // { cell (the open day's), time (its date, as a number) }, while a day is open

// Draw one of the weeks' days in its cell: its lines, then its calendar entries (Fractals.js), and how it looks all the
// way out (Calendar Look.js). text: the day as its budget stores it.
function drawDay(td, date, text) {
  td.querySelector('.cell-content').replaceChildren(...dayLines(date, text));
  markDay(td, date, text);
  td.classList.toggle('isPicked', !!openedDay && openedDay.time === date.getTime());
  if (window.Fractals) window.Fractals.renderDay(td, date);
  window.CalendarLook?.dress(td, date, shownDayText(text, date));
  labelDay(td, date, shownDayText(text, date));
}

// 1. THE OPEN DAY

// Its place on the page, made the first time a day opens: { box (the section), cell }
let openDayParts = null;
function openDayPlace() {
  if (openDayParts && openDayParts.box.isConnected) return openDayParts;
  let box = document.getElementById('openDay');
  if (!box) {
    const card = pageDayTable()?.closest('.budgetCard');
    if (!card) return null;
    box = document.createElement('section');
    box.id = 'openDay';
    box.className = 'openDay';
    card.after(box);
  }
  const table = document.createElement('table');
  table.className = 'elastic-table guestDays';
  table.setAttribute('role', 'presentation');
  const cell = table.createTBody().insertRow().insertCell();
  cell.appendChild(Object.assign(document.createElement('div'), { className: 'cell-content' }));
  table.addEventListener('click', openDayTap);
  // An entry held down, or right-clicked: its quick menu (Edit, Move, Copy, Delete)
  BudgetUI.wireQuickMenus(table, '.lineEntry, .fractalEvent', openDayQuickMenu);
  wireDaySwipe(box);
  box.replaceChildren(table);
  openDayParts = { box, cell };
  return openDayParts;
}

// The open day drawn: its name between ‹ and ›, what the calendar shows with its + ? and × buttons, then its money, its
// calendar entries, and its meals (Fractals.js puts the last two in)
function drawOpenDay(td, day) {
  const content = td.querySelector('.cell-content');
  const icon = window.Icons.icon;
  const make = (tag, className, words) => Object.assign(document.createElement(tag), { className, textContent: words ?? '' });
  const button = (className, label, face) => {
    const made = make('button', className);
    made.type = 'button';
    made.setAttribute('aria-label', label);
    made.title = label;
    made.append(face);
    return made;
  };
  // (Which of its buttons had the focus, to give it back once it's drawn again)
  const focused = content.contains(document.activeElement) ? document.activeElement.closest('[data-stop]')?.dataset.stop : null;

  const step = (by, label, name) => {
    const made = button('iconButton dayStep', label, icon(name, 22));
    made.dataset.step = by;
    made.dataset.stop = `step${by}`;
    made.disabled = !nextOpenDay(day.date, by);
    return made;
  };
  const name = make('h2', 'openDate');
  name.tabIndex = -1;
  name.append(longDate(day.date));
  if (day.date.getTime() === today.getTime()) name.append(' ', make('span', 'todayTag', 'Today'));
  const names = make('div', 'openName');
  names.append(step(-1, 'The day before', 'left'), name, step(1, 'The next day', 'right'));

  const tools = make('div', 'openTools');
  const view = cellViewButtons();
  if (view) tools.append(view);
  for (const [kind, label, face] of [['cellAdd', 'New entry on this day', icon('plus', 22)], ['cellHelp', 'Open day help', '?'], ['cellClose', 'Close day', icon('close', 22)]]) {
    const made = button(`cell-action-btn ${kind} ${kind === 'cellHelp' ? 'helpButton' : 'iconButton'}`, label, face);
    made.dataset.stop = kind;
    if (kind === 'cellHelp') {
      made.setAttribute('aria-haspopup', 'dialog');
      made.setAttribute('aria-expanded', 'false');
    }
    tools.append(made);
  }
  const head = make('div', 'openHead');
  head.append(names, tools);

  const body = make('div', 'openBody');
  const shows = window.Fractals ? window.Fractals.view() : 'budget';
  if (shows !== 'calendar' && !window.Fractals?.isQuick()) {
    const money = make('div', 'openMoney');
    const lines = dayLines(day.date, day.text).slice(1);
    const system = lines.filter(line => line.classList.contains('lineSystem'));
    const entries = lines.filter(line => !line.classList.contains('lineSystem'));
    const bank = system.shift();
    if (bank) {
      bank.classList.add('openBank');
      money.append(bank);
    }
    if (system.length) {
      const totals = make('div', 'openTotals');
      totals.append(...system);
      money.append(totals);
    }
    for (const row of entries) aboutEntry(row, day.text);
    money.append(...(entries.length ? entries : [make('p', 'panelHint', day.kind === 'blank' ? "This day is before your budget's History." : 'No entries on this day.')]));
    body.append(money);
  }
  content.replaceChildren(head, body);
  markDay(td, day.date, day.text);
  // (The bank's words say whose balance it is, and that it's the day's last)
  td.closest('.openDay').setAttribute('aria-label', longDate(day.date));
  if (window.Fractals) window.Fractals.renderDay(td, day.date);
  labelDay(td, day.date, shownDayText(day.text, day.date));
  if (focused) content.querySelector(`[data-stop="${focused}"]:not(:disabled)`)?.focus({ preventScroll: true });
}

// "Thursday, December 24", with its year in another year
function longDate(date) {
  const parts = { weekday: 'long', month: 'long', day: 'numeric' };
  if (date.getFullYear() !== today.getFullYear()) parts.year = 'numeric';
  return date.toLocaleDateString(undefined, parts);
}

// What an open day's entry is, in small words under its title (its type, and anything else about it), for the page's style to
// show: they're not part of the entry's own words
function aboutEntry(row, text) {
  const line = row.classList.contains('lineEntry') ? row : row.querySelector('.lineEntry');
  if (!line) return;
  const read = readLine(String(text).split('\n')[Number(line.dataset.line)]);
  const business = businessTypeOf(read.sprite, read.title, read.amount);
  const type = business ? BUSINESS_TYPES.find(one => one.key === business)?.name : read.sprite.includes('✖') ? 'Hidden' : read.sprite.includes('⭕') ? 'Transfer' : 'Regular';
  line.dataset.about = [type, read.sprite.includes('✔') ? 'repeats' : '', read.sprite.includes('➕') ? 'from a spreadsheet or calendar' : '', isPlaceholder(read.sprite) ? 'placeholder' : '', line.classList.contains('hasNote') ? 'has a note' : ''].filter(Boolean).join(', ');
}

// Open a day of the calendar's (closing any other). animate: false puts it there without moving the page or the focus.
function zoomDay(cell, animate = true) {
  const time = dayTime(cell);
  if (time !== null) openDayOf(new Date(time), animate);
}

// Open any day of the budget: the weeks go to it first when they don't have it
function zoomBudgetDay(date) {
  openDayOf(date);
}

// Open a day (a Date) under the weeks: animate: with the page moved so the weeks and the day both show, and the focus on it
function openDayOf(date, animate = true) {
  const place = openDayPlace();
  const table = pageDayTable();
  if (!place || !table) return;
  if (!dayCellOn(table, date)) window.showWeeksOf?.(date);
  const day = budgetDayAt(date);
  if (!day) return;
  const wasOpen = !!activeEditCell;
  const { box, cell } = place;
  const glide = animate ? pageGlide(table) : null;
  window.editingCell = true;
  activeEditCell = cell;
  openedDay = { cell, time: day.date.getTime() };
  dropDaySwipe();
  cell.classList.add('is-editing');
  fillGuestDay(cell, day);
  box.hidden = false;
  box.classList.toggle('isOpening', !wasOpen && !reducedMotion());
  showPickedDay();
  if (!wasOpen) afterOpenChange();
  if (window.Fractals) window.Fractals.dayZoomed(cell);
  if (!animate) return;
  if (!document.querySelector('.budgetPanel')) box.querySelector('.openDate').focus({ preventScroll: true });
  showOpenDay(box, table);
  glide();
}

// The weeks are shorter over an open day, and the page scrolls to show both. Both are done at once, and then everything
// glides there from where it was, together: the page's scroll, each week, and what's under them, which goes with the
// calendar's edge. (The weeks' heights easing while the browser scrolled by itself had the days going down and back up on
// their way.) Called before the change, it gives what to call after it.
const PAGE_GLIDE = { duration: 240, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' };
let gliding = []; // What's gliding now
function pageGlide(table) {
  const page = document.getElementById('transitionContainer');
  if (!page?.animate || reducedMotion() || document.visibilityState !== 'visible') return () => {};
  const card = table.closest('.budgetCard') || table;
  const weeks = [...table.tBodies[0].rows];
  const places = () => ({ page: page.getBoundingClientRect().top, edge: card.getBoundingClientRect().bottom, weeks: weeks.map(row => row.getBoundingClientRect()) });
  const was = places(); // (With any glide still on its way: it goes on from there)
  gliding.forEach(one => one.cancel());
  gliding = [];
  // (The browser's own keeping of a page's place, as what's above it changes, would move it again a frame later)
  const root = document.documentElement;
  root.style.overflowAnchor = 'none';
  // (Nor does the calendar's edge cut off the weeks still on their way up to it)
  table.parentElement.style.overflow = card.classList.contains('isZoomed') ? '' : 'visible';
  return () => {
    const now = places();
    const scrolled = was.page - now.page;
    const move = (el, frames) => gliding.push(el.animate([frames, { transform: 'none' }], PAGE_GLIDE));
    if (Math.abs(scrolled) >= 1) move(page, { transform: `translateY(${scrolled}px)` });
    weeks.forEach((row, at) => {
      const [from, to] = [was.weeks[at], now.weeks[at]];
      if (!from.height || !to.height) return;
      const by = from.top - to.top - scrolled;
      if (Math.abs(by) >= 1) move(row, { transform: `translateY(${by}px)` });
      const water = row.querySelector(':scope > .water');
      if (water && Math.abs(from.height - to.height) >= 1) move(water, { transform: `scaleY(${from.height / to.height})` });
    });
    const by = was.edge - now.edge - scrolled;
    if (Math.abs(by) >= 1) for (const el of Moves.below(card)) {
      const place = el.getBoundingClientRect();
      if (place.height && place.top < window.innerHeight + Math.abs(by) && place.bottom > 0) move(el, { transform: `translateY(${by}px)` });
    }
    const ended = gliding;
    Promise.allSettled(ended.map(one => one.finished)).then(() => {
      if (gliding !== ended) return; // (Another's on its way)
      root.style.overflowAnchor = '';
      table.parentElement.style.overflow = '';
    });
  };
}

// The page goes where the weeks are at the top of the screen with the open day under them, or further on a short screen
// (never up past where they are already)
const OPEN_DAY_SHOWS = 330; // Pixels of the open day to have on the screen, or a little under half of a short one
function showOpenDay(box, table) {
  const above = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  const weeks = (table.closest('.budgetCard') || table).getBoundingClientRect().top - above;
  const day = box.getBoundingClientRect().top - window.innerHeight + Math.min(OPEN_DAY_SHOWS, window.innerHeight * 0.45);
  const by = Math.max(weeks, day);
  if (Math.abs(by) > 1) window.scrollBy({ top: by, behavior: 'instant' }); // (pageGlide moves it there)
}

// Which of the weeks' days is open, on the days
function showPickedDay() {
  const table = pageDayTable();
  if (!table) return;
  const cell = openedDay ? dayCellOn(table, new Date(openedDay.time)) : null;
  table.querySelectorAll('td.isPicked').forEach(td => {
    if (td === cell) return;
    td.classList.remove('isPicked');
    updateDayAccess(td);
  });
  if (cell && !cell.classList.contains('isPicked')) {
    cell.classList.add('isPicked');
    updateDayAccess(cell);
  }
}

// A day opened, or closed: the weeks are shorter over an open one, and so is their water
function afterOpenChange() {
  document.documentElement.classList.toggle('dayZoomed', !!activeEditCell);
  window.CalendarLook?.showZoom();
  document.dispatchEvent(new CustomEvent('openday:changed'));
}

// Close the open day. immediate: with nothing else moving (the calendar going somewhere else, or the page being left)
function closeZoomedDay(immediate = false) {
  const cell = activeEditCell;
  const time = openedDay?.time;
  window.editingCell = false;
  activeEditCell = null;
  openedDay = null;
  dropDaySwipe();
  if (!cell) return;
  const box = cell.closest('.openDay');
  const table = pageDayTable();
  const glide = !immediate && table ? pageGlide(table) : null;
  const hadFocus = box.contains(document.activeElement) || document.activeElement === document.body;
  cell.classList.remove('is-editing');
  box.hidden = true;
  cell.querySelector('.cell-content').replaceChildren();
  showPickedDay();
  afterOpenChange();
  if (immediate) return;
  // (The Tab key carries on from its day in the weeks)
  const own = table && time !== undefined ? dayCellOn(table, new Date(time)) : null;
  if (hadFocus && own) {
    own.querySelector('.cell-content').focus({ preventScroll: true });
    own.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }
  glide?.();
}

// The day step days from a day (1: the next day, -1: the day before), or null past the calendar's first or last day
function nextOpenDay(date, step) {
  return budgetDayAt(addDays(date, step));
}

// The open day moves to the next day (step 1) or the day before it (-1), sliding across; the page stays where it is, since
// the open day is always in the same place. dragged: how far a finger had already moved it sideways. The day it swiped away
// goes on off its side as the new one comes in beside it; a button or a key just slides the new one in a little.
const DAY_SLIDE_MS = 240;
function slideToDay(step, dragged = 0) {
  if (!activeEditCell || !openedDay) return;
  const next = nextOpenDay(new Date(openedDay.time), step);
  if (!next) return;
  window.Sounds?.play('soft');
  const content = activeEditCell.querySelector('.cell-content');
  const hadFocus = content.contains(document.activeElement);
  const slides = !reducedMotion() && !!content.animate;
  const leaving = slides && dragged ? content.cloneNode(true) : null;
  openDayOf(next.date, false);
  // (The button tapped keeps the focus; from anywhere else on the day it goes to the new day's name, so that's read out)
  if (hadFocus && !content.contains(document.activeElement)) content.querySelector('.openDate').focus({ preventScroll: true });
  if (!slides) return;
  const how = { duration: DAY_SLIDE_MS, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' };
  if (!leaving) return content.animate([{ transform: `translateX(${step * 70}px)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], how);
  const { box } = openDayParts;
  const across = step * box.clientWidth;
  box.querySelectorAll('.isLeaving').forEach(day => day.remove());
  leaving.classList.add('isLeaving');
  leaving.inert = true;
  leaving.setAttribute('aria-hidden', 'true');
  leaving.style.transform = '';
  leaving.querySelectorAll('[id]').forEach(part => part.removeAttribute('id'));
  content.after(leaving);
  leaving.animate([{ transform: `translateX(${dragged}px)` }, { transform: `translateX(${-across}px)` }], { ...how, fill: 'forwards' }).finished.catch(() => {}).then(() => leaving.remove());
  content.animate([{ transform: `translateX(${across + dragged}px)` }, { transform: 'none' }], how);
}

// After a change, the open day shows its day as it is now. Not under a finger, though: drawn again, what the finger is on would
// be gone, and the rest of its swipe with it. It's drawn once the finger lifts (wireDaySwipe).
function refreshGuestDay() {
  if (!activeEditCell || !openedDay) return;
  if (daySwipe?.on.isConnected) {
    daySwipe.redraw = true;
    return;
  }
  const day = budgetDayAt(new Date(openedDay.time));
  if (day) fillGuestDay(activeEditCell, day);
  else closeZoomedDay(true);
}

document.addEventListener('budget:updated', refreshGuestDay);

// The open day goes away when the page is left (so Back never shows it still open)
window.FloatingWindows?.closeOnPageExit(() => closeZoomedDay(true));

// 2. TAPS, KEYS, AND SWIPES

const wiredTables = new WeakSet();

// Tapping a day opens it, and holding one down magnifies it (Calendar Look.js), on this table (once)
function wireElasticTable(table) {
  if (!table || wiredTables.has(table)) return;
  wiredTables.add(table);
  table.addEventListener('click', zoomTappedDay);
  window.CalendarLook?.wireGlass(table);
}

// A tap on one of the weeks' days: it opens, or closes when it's the one that's open
function zoomTappedDay(e) {
  const cell = e.target.closest('td');
  if (!cell || window.CalendarLook?.glassOn() || !cell.querySelector('.cell-content > :not(.loading)')) return; // (Not one still loading)
  window.CalendarLook?.touch(e);
  if (openedDay && dayTime(cell) === openedDay.time) closeZoomedDay();
  else zoomDay(cell);
}

// A tap on the open day: its buttons, an entry (its options open; History's keep the balances), or a calendar day's In Bank
// (it's set). Its calendar entries' taps are Fractals.js's.
function openDayTap(event) {
  const td = activeEditCell;
  if (!td) return;
  // (With Tap To Add on, a tap anywhere on a day is that day's)
  if (BudgetUI.tapAddActive()) return BudgetUI.pickDate(new Date(openedDay.time), td);
  const step = event.target.closest('.dayStep');
  if (step) return slideToDay(Number(step.dataset.step));
  const action = event.target.closest('.cell-action-btn');
  if (action) {
    if (action.classList.contains('cellHelp')) openDayHelp(action, td);
    else if (action.classList.contains('cellAdd')) BudgetUI.openNewEntry(action, { date: new Date(openedDay.time) });
    else {
      BudgetUI.closeWaitingPanel();
      closeZoomedDay();
    }
    return;
  }
  const lineEl = event.target.closest('.lineEntry, .lineInBank');
  const day = lineEl ? budgetDayAt(new Date(openedDay.time)) : null;
  if (!day) return;
  if (lineEl.classList.contains('lineInBank')) {
    if (day.kind === 'calendar') BudgetUI.openInBankOptions(lineEl, day.date);
    return;
  }
  const lineIndex = Number(lineEl.dataset.line);
  const line = day.text.split('\n')[lineIndex];
  if (line) BudgetUI.openEntryOptions(lineEl, line, day.date, { lineIndex, inHistory: day.kind === 'history' });
}

// An open day's entry's quick menu (a budget entry's, or a calendar entry's)
function openDayQuickMenu(target, point) {
  if (target.classList.contains('fractalEvent')) return window.Fractals?.quickMenu(target, point);
  const day = openedDay ? budgetDayAt(new Date(openedDay.time)) : null;
  const lineIndex = Number(target.dataset.line);
  const line = day ? String(day.text).split('\n')[lineIndex] : '';
  if (!line) return false;
  return BudgetUI.entryQuickMenu(target, line, day.date, { lineIndex, inHistory: day.kind === 'history', point });
}

// The arrow keys: on an open day, ← and → go to the day before and the next day; on one of the weeks' days, all four go to
// the day that way. Escape closes the open day (not while typing, or with a window open).
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, [contenteditable], [role="radio"]') || document.querySelector('.budgetPanel, .datePicker, .timePicker, .helpView:not([hidden])')) return;
  if (activeEditCell && e.key === 'Escape') return closeZoomedDay();
  const across = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  const days = across || { ArrowUp: -7, ArrowDown: 7 }[e.key];
  if (!days) return;
  const from = e.target.closest?.('.elastic-table:not(.guestDays) td');
  if (from) {
    const to = dayTime(from) === null ? null : dayCellOn(from.closest('table'), addDays(new Date(dayTime(from)), days));
    if (!to) return;
    e.preventDefault();
    to.querySelector('.cell-content').focus();
  } else if (activeEditCell && across) {
    e.preventDefault();
    slideToDay(across);
  }
});

// A finger moving sideways across the open day: the day moves with it, and letting go goes to the next day or the day
// before. A finger on something that scrolls sideways (many calendar entries side by side) scrolls that first, and so does a
// page zoomed in with two fingers.
const DAY_SWIPE_PX = 50;
const DAY_DRAG_START_PX = 12;
const DAY_DRAG_STRETCH = 0.3; // How much of a drag a day with none after it (or before it) gives
let daySwipe = null; // { on (what the finger is on), content, x, y, atLeft, atRight, dragging, offset, redraw (refreshGuestDay) } for the finger on the open day
// The day under a finger closed, or another opened: the swipe is over, and what's open next is in its place
function dropDaySwipe() {
  if (daySwipe) daySwipe.content.style.transform = '';
  daySwipe = null;
}

function wireDaySwipe(box) {
  const settle = (swipe) => {
    swipe.content.style.transform = '';
    if (swipe.offset && !reducedMotion()) swipe.content.animate?.([{ transform: `translateX(${swipe.offset}px)` }, { transform: 'none' }], { duration: DAY_SLIDE_MS, easing: 'ease-out' });
  };
  // The finger is done with the day. A change that came in meanwhile is drawn a moment later, so a tap still lands
  const letGo = () => {
    const swipe = daySwipe;
    daySwipe = null;
    if (swipe?.redraw) setTimeout(refreshGuestDay, 100);
    return swipe;
  };
  box.addEventListener('touchstart', (e) => {
    const last = letGo();
    if (last?.dragging) settle(last); // (A second finger came down)
    if (e.touches.length !== 1 || !activeEditCell) return;
    const scroller = e.target.closest('.dayTimesScroll');
    const most = scroller ? scroller.scrollWidth - scroller.clientWidth : 0;
    const touch = e.touches[0];
    const page = pageAtEdges();
    daySwipe = { on: e.target, content: activeEditCell.querySelector('.cell-content'), x: touch.clientX, y: touch.clientY, atLeft: page.left && (!scroller || scroller.scrollLeft <= 1), atRight: page.right && (!scroller || scroller.scrollLeft >= most - 1), dragging: false, offset: 0, redraw: false };
  }, { passive: true });
  box.addEventListener('touchmove', (e) => {
    const swipe = daySwipe;
    if (!swipe || !openedDay || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - swipe.x;
    const dy = e.touches[0].clientY - swipe.y;
    if (!swipe.dragging) {
      const free = dx < 0 ? swipe.atRight : swipe.atLeft;
      if (Math.hypot(dx, dy) < DAY_DRAG_START_PX) {
        // Sideways so far: the move stays the day's (the page doesn't take it for a scroll)
        if (free && Math.abs(dx) > Math.abs(dy) && e.cancelable) e.preventDefault();
        return;
      }
      if (Math.abs(dx) < Math.abs(dy) * 1.5 || !free) {
        letGo(); // (A scroll, not a swipe)
        return;
      }
      swipe.dragging = true;
    }
    if (e.cancelable) e.preventDefault();
    const moved = dx - Math.sign(dx) * DAY_DRAG_START_PX;
    swipe.offset = nextOpenDay(new Date(openedDay.time), dx < 0 ? 1 : -1) ? moved : moved * DAY_DRAG_STRETCH;
    if (!reducedMotion()) swipe.content.style.transform = `translateX(${swipe.offset}px)`;
  }, { passive: false });
  box.addEventListener('touchend', () => {
    const swipe = letGo();
    if (!swipe || !swipe.dragging || !openedDay) return;
    const step = swipe.offset < 0 ? 1 : -1;
    if (Math.abs(swipe.offset) < DAY_SWIPE_PX - DAY_DRAG_START_PX || !nextOpenDay(new Date(openedDay.time), step)) return settle(swipe);
    swipe.content.style.transform = '';
    slideToDay(step, swipe.offset);
  });
  box.addEventListener('touchcancel', () => {
    const swipe = letGo();
    if (swipe?.dragging) settle(swipe);
  });
}

wireElasticTable(document.querySelector('.elastic-table')); // The calendar on this page
