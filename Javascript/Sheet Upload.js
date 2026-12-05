// Sheet Upload: a button on Home (in Business Mode) that brings a budget kept in the old Google Sheets budget (downloaded
// as .xlsx) into the open budget. On standby: it did its job, and its line in Boot.js is commented out, so no page loads
// it and the button isn't there. Leave this file in case it's needed again; putting that line back brings the button
// back.
//   - readXlsx reads the file on this device (nothing is sent anywhere but the budget's own save).
//   - translate turns its tabs into what Settings' Upload A Backup reads (Process Budget.js readBackup's shape): History's
//     weeks and the Budget tab's calendar (every entry line), Recurring, Future Dates, and the Tracker's own rows. Each
//     entry's title starts with its category, the old way ("Expenses: Paper", "LLC Assets: Desk", or an owner's
//     name: "Ann: Supplies"); that becomes Business Mode's category for the title, and the category decides its
//     type: Expenses and Revenue are Regular, an owner's money a Contribution or a Distribution (a Transfer), and an
//     asset bought with money an Asset; a Hidden entry stays Hidden (money that didn't move, like an asset an owner gave).
//     Owners are the tabs headed "<name> Cont/Dist". An owner's entries keep the owner's name in their titles, so two
//     owners' entries with the same title on one day stay two.
//   - Its window shows what was found, the sheet's own totals beside the upload's, and every entry whose type changed,
//     then Upload puts it in with uploadBackup (like Upload A Backup, it has no Undo; Change Logs lists it).

window.SheetUpload = (() => {
  "use strict";

  // =====================================================================
  // #region READING AN .XLSX FILE
  // =====================================================================
  // readXlsx(bytes: Uint8Array) resolves to [{ name, rows: [[value, ...], ...] }] in the workbook's order, each value a
  // string, a number, a boolean, a Date (a cell formatted as a date), or null (empty), with formulas as their last
  // worked-out value. The file's zip is read by hand, each part unpacked with the browser's DecompressionStream.
  async function readXlsx(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let end = -1;
    for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 65557); at--) {
      if (view.getUint32(at, true) === 0x06054b50) { end = at; break; }
    }
    if (end === -1) throw new BudgetInputError("That isn't an .xlsx file. In Google Sheets: File, Download, Microsoft Excel (.xlsx).");
    const count = view.getUint16(end + 10, true);
    let at = view.getUint32(end + 16, true);
    const files = new Map();
    const decoder = new TextDecoder();
    for (let i = 0; i < count; i++) {
      if (view.getUint32(at, true) !== 0x02014b50) throw new BudgetInputError("That .xlsx file is damaged. Download it again.");
      const nameLength = view.getUint16(at + 28, true);
      const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
      files.set(name, { method: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), local: view.getUint32(at + 42, true) });
      at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    const text = async (name) => {
      const file = files.get(name);
      if (!file) return null;
      const start = file.local + 30 + view.getUint16(file.local + 26, true) + view.getUint16(file.local + 28, true);
      const data = bytes.subarray(start, start + file.size);
      if (file.method === 0) return decoder.decode(data);
      if (file.method !== 8) throw new BudgetInputError("That .xlsx file is packed in a way this can't read.");
      return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    };
    const unescape = (value) => value.replace(/&(lt|gt|quot|apos|amp|#(\d+)|#x([0-9a-fA-F]+));/g, (all, name, dec, hex) =>
      dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" }[name]);
    const attr = (tag, name) => {
      const found = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
      return found ? unescape(found[1]) : null;
    };
    const textOf = (xml) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(match => unescape(match[1])).join("");
    const shared = [...((await text("xl/sharedStrings.xml")) || "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map(match => textOf(match[1]));

    // (Which cell styles are dates: built-in formats 14 to 22 and 45 to 47, or one of its own with d, m, or y in it)
    const styles = (await text("xl/styles.xml")) || "";
    const ownFormats = new Map([...styles.matchAll(/<numFmt\s[^>]*>/g)].map(match => [Number(attr(match[0], "numFmtId")), attr(match[0], "formatCode") || ""]));
    const isDateFormat = (id) => (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || (ownFormats.has(id) && /[dmy]/i.test(ownFormats.get(id).replace(/"[^"]*"|\[[^\]]*\]/g, "")));
    const cellXfs = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles);
    const dateStyles = cellXfs ? [...cellXfs[1].matchAll(/<xf\s[^>]*?\/?>/g)].map(match => isDateFormat(Number(attr(match[0], "numFmtId")))) : [];
    const workbook = (await text("xl/workbook.xml")) || "";
    const date1904 = /date1904="(1|true)"/.test(workbook);
    const serialDate = (serial) => {
      const utc = new Date((date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30)) + Math.round(serial * 86400000));
      return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate());
    };
    const rels = (await text("xl/_rels/workbook.xml.rels")) || "";
    const targets = new Map([...rels.matchAll(/<Relationship\s[^>]*>/g)].map(match => [attr(match[0], "Id"), attr(match[0], "Target")]));
    const column = (ref) => {
      let number = 0;
      for (const letter of /^[A-Z]+/.exec(ref)[0]) number = number * 26 + letter.charCodeAt(0) - 64;
      return number - 1;
    };
    const sheets = [];
    for (const match of workbook.matchAll(/<sheet\s[^>]*>/g)) {
      const target = targets.get(attr(match[0], "r:id")) || "";
      const xml = (await text(target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`)) || "";
      const rows = [];
      for (const row of xml.matchAll(/<row\s[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
        const cells = [];
        for (const cell of (row[1] || "").matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const tag = `<c ${cell[1]}>`;
          const ref = attr(tag, "r");
          const type = attr(tag, "t");
          const inner = cell[2] || "";
          const raw = /<v>([\s\S]*?)<\/v>/.exec(inner);
          let value = null;
          if (type === "s") value = raw ? shared[Number(raw[1])] ?? "" : null;
          else if (type === "inlineStr") value = textOf(inner);
          else if (type === "str" || type === "e") value = raw ? unescape(raw[1]) : null;
          else if (type === "b") value = raw ? raw[1] === "1" : null;
          else if (raw) value = dateStyles[Number(attr(tag, "s") || 0)] ? serialDate(Number(raw[1])) : Number(raw[1]);
          cells[ref ? column(ref) : cells.length] = value === "" ? null : value;
        }
        rows[Number(attr(row[0], "r")) - 1] = Array.from(cells, value => (value === undefined ? null : value));
      }
      sheets.push({ name: attr(match[0], "name"), rows: Array.from(rows, row => row || []) });
    }
    return sheets;
  }

  //#endregion

  // =====================================================================
  // #region THE SHEET, AS A BACKUP
  // =====================================================================

  // The old sheet's category names (before a title's ":"), by Business Mode's categories
  const CATEGORY_WORDS = {
    expenses: ["expenses", "expense"],
    revenue: ["revenue", "profits", "profit", "income"],
    assets: ["llc assets", "assets"],
    purchases: ["llc asset purchases", "asset purchases"],
    loans: ["loans", "loan"],
    salesTax: ["sales tax"],
    taxPayments: ["tax payments", "estimated taxes"]
  };
  const TYPE_NAMES = { "❗️": "Regular", "✖️": "Hidden", "⭕️": "Transfer" };

  const cellText = (value) => (value instanceof Date ? showDate(value) : value === null || value === undefined ? "" : String(value));
  const tabOf = (sheets, name) => sheets.find(sheet => sheet.name.trim().toLowerCase() === name.toLowerCase()) || null;
  const round = (amount) => Math.round(amount * 100) / 100;

  // The sheet's tabs as a backup for uploadBackup, with what it found: { backup, report: { weeks, days, entries,
  // recurring, tracker, owners ([names]), changed ([{ date, title, from, to }]), kept ([titles] with a category this
  // doesn't know, kept whole), dropped ([lines] left out, with why), checks ([{ what, sheet, upload }]) } }
  function translate(sheets) {
    const history = tabOf(sheets, "History");
    const calendar = tabOf(sheets, "Budget");
    if (!history && !calendar) throw new BudgetInputError("That file has no History or Budget tab, so it isn't the old budget's spreadsheet.");
    const report = { weeks: 0, days: 0, entries: 0, recurring: 0, tracker: 0, owners: [], changed: [], kept: [], dropped: [], checks: [] };

    // Owners: the tabs headed "<name> Cont/Dist", each kept with the budget's own owner of that name when it has one
    const business = { owners: JSON.parse(JSON.stringify(accountsData.business?.owners || [])), titles: {} };
    const ownerTabs = [];
    for (const sheet of sheets) {
      const heading = (sheet.rows.slice(0, 4).flat().map(cellText).find(text => /\sCont\/Dist$/i.test(text.trim())) || "").trim();
      if (!heading) continue;
      const name = heading.replace(/\s+Cont\/Dist$/i, "").trim();
      if (!name || ownerTabs.some(tab => tab.name.toLowerCase() === name.toLowerCase())) continue;
      ownerTabs.push({ name, sheet });
      if (!business.owners.some(owner => owner.name.toLowerCase() === name.toLowerCase())) business.owners.push({ id: newPresetId(), name: name.slice(0, MAX_OWNER_NAME) });
      report.owners.push(name);
    }
    const ownerOf = (word) => business.owners.find(owner => owner.name.toLowerCase() === word.toLowerCase()) || null;

    // An entry's title and type, the new way: { title, type, category } (category "none" for none)
    const categoryOf = (word) => Object.keys(CATEGORY_WORDS).find(key => CATEGORY_WORDS[key].includes(word.toLowerCase())) || null;
    function translateEntry(fullTitle, type) {
      const colon = fullTitle.indexOf(":");
      if (colon === -1) return { title: fullTitle, type, category: "none" };
      const word = fullTitle.slice(0, colon).trim();
      const rest = fullTitle.slice(colon + 1).trim() || fullTitle;
      const owner = ownerOf(word);
      if (owner) return { title: `${owner.name}: ${rest}`, type: type === "✖️" ? "✖️" : "⭕️", category: `owner:${owner.id}` };
      const category = categoryOf(word);
      if (!category) {
        if (!report.kept.includes(fullTitle)) report.kept.push(fullTitle);
        return { title: fullTitle, type, category: "none" };
      }
      if (category === "expenses" || category === "revenue") return { title: rest, type: type === "✖️" ? "✖️" : "❗️", category };
      if (category === "purchases") return { title: rest, type: "⭕️", category: "assets", bought: true };
      return { title: rest, type: type === "✖️" ? "✖️" : "⭕️", category };
    }
    // (A title kept for one category: another category's entry with that title keeps its whole old title instead, since a
    // title is in one category)
    const placeTitle = (entry, fullTitle) => {
      const key = titleKey(entry.title);
      if (entry.category === "none") return entry;
      if (business.titles[key] && business.titles[key] !== entry.category) return { ...entry, title: fullTitle };
      business.titles[key] = entry.category;
      return entry;
    };

    // A sprite the new way: its mark (✔️, from a recurring entry) where it was, around the new type
    const spriteOf = (old, type) => {
      if (!old.includes("✔️")) return type;
      return old.startsWith("✔️") ? `✔️${type === "❗️" ? "" : type}` : `${type}✔️`;
    };

    // Every entry line on a day
    const days = new Map();
    const lineParts = (line) => {
      const found = /^(\S+)\s+(-?\$[\d,]*\.?\d*)\s+(.+)$/.exec(line.trim());
      return found ? { sprite: found[1], amount: parseAmount(found[2]), title: found[3].trim() } : null;
    };
    const addDay = (date, text) => {
      if (!(date instanceof Date) || isNaN(date.getTime())) return;
      const lines = [];
      const bought = [];
      for (const raw of String(text).split("\n").slice(1)) {
        const line = raw.trim();
        if (!line) continue;
        const parts = lineParts(line);
        if (!parts) { report.dropped.push(`${showDate(date)}: ${line} (not an entry)`); continue; }
        if (systemEmojis.includes(parts.sprite)) continue;
        const oldType = getSpecialType(parts.sprite);
        let entry = translateEntry(parts.title, oldType);
        entry = placeTitle(entry, parts.title);
        if (entry.bought) bought.push({ title: entry.title, amount: parts.amount });
        if (entry.type !== oldType) report.changed.push({ date, title: entry.title, from: TYPE_NAMES[oldType], to: entry.bought || (entry.category === "assets" && entry.type === "⭕️") ? "Asset" : entry.category.startsWith("owner:") && entry.type === "⭕️" ? (parts.amount >= 0 ? "Contribution" : "Distribution") : TYPE_NAMES[entry.type] });
        lines.push({ line: `${spriteOf(parts.sprite, entry.type)} ${formatMoney(parts.amount)} ${entry.title}`, entry, amount: parts.amount });
      }
      // (An asset bought the old way is two entries: the money out, under Asset Purchases, and a Hidden one in Assets for
      // its worth. As an Asset, the one entry is both, so its Hidden twin that day is left out.)
      const kept = lines.filter(({ entry, amount }) => {
        if (entry.type !== "✖️" || entry.category !== "assets") return true;
        const twin = bought.findIndex(item => round(-item.amount) === round(amount));
        if (twin === -1) return true;
        bought.splice(twin, 1);
        report.dropped.push(`${showDate(date)}: ${entry.title} (its worth, already in the Asset bought that day)`);
        return false;
      });
      report.entries += kept.length;
      if (kept.length > 0) report.days++;
      days.set(date.getTime(), { lines: kept.map(item => item.line), inBank: readInBank(String(text)) });
    };

    // History: a week a row, each day "MM/DD/YYYY" on its first line
    let newest = null;
    for (const row of history ? history.rows.slice(1) : []) {
      let week = false;
      for (const cell of row.slice(0, 7)) {
        const text = cellText(cell);
        const date = createSafeMidnight(text.split("\n")[0].trim(), true);
        if (isNaN(date.getTime())) continue;
        week = true;
        if (!newest || date > newest) newest = date;
        addDay(date, text);
      }
      if (week) report.weeks++;
    }
    // The Budget tab's calendar: its days are "MM/DD" (rows of seven, under the weekdays' row), from the Sunday after
    // History's newest day, or the one nearest today
    if (calendar) {
      const weekRow = calendar.rows.findIndex(row => cellText(row[0]).trim() === "Sun");
      const grid = calendar.rows.slice(weekRow + 1).filter(row => /^\d{1,2}\/\d{1,2}/.test(cellText(row[0])));
      const first = /^(\d{1,2})\/(\d{1,2})/.exec(cellText(grid[0]?.[0]));
      if (first) {
        const after = newest ? addDays(newest, 1) : today;
        let start = null;
        for (let year = after.getFullYear() - 1; year <= after.getFullYear() + 1; year++) {
          const candidate = new Date(year, Number(first[1]) - 1, Number(first[2]));
          if (!start || Math.abs(candidate - after) < Math.abs(start - after)) start = candidate;
        }
        grid.forEach((row, r) => row.slice(0, 7).forEach((cell, c) => { if (cellText(cell).trim()) addDay(addDays(start, r * 7 + c), cellText(cell)); }));
      }
    }

    // Recurring: [title, amount, start, frequency, end, type]
    let recurring = null;
    const recurringTab = tabOf(sheets, "Recurring");
    if (recurringTab) {
      recurring = [];
      for (const row of recurringTab.rows.slice(2)) {
        const title = cellText(row[0]).trim();
        if (!title || title === "-") continue;
        const oldType = getSpecialType(cellText(row[5]));
        const entry = placeTitle(translateEntry(title, oldType), title);
        const frequency = parseFrequency(cellText(row[3]));
        const start = row[2] instanceof Date ? row[2] : createSafeMidnight(cellText(row[2]), true);
        const end = row[4] instanceof Date ? formatToMMDDYYYY(row[4]) : cellText(row[4]).trim() || "None";
        if (!frequency || isNaN(start.getTime())) { report.dropped.push(`Recurring: ${title} (its start date or frequency can't be read)`); continue; }
        recurring.push([entry.title, formatMoney(parseAmount(cellText(row[1]))), formatToMMDDYYYY(start), formatFrequency(frequency), end, spriteOf("✔️", entry.type)]);
        report.recurring++;
      }
      recurring = normalizeApiTable([["", "", "", "", "", ""], ["Title", "Amount", "Start Date", "Frequency", "End Date", "Type"], ...recurring], TABLE_SHAPES.recurring).slice(2);
    }

    // Future Dates: [title, amount, day, type]
    let upcoming = null;
    const futureTab = tabOf(sheets, "Future Dates");
    if (futureTab) {
      upcoming = [];
      for (const row of futureTab.rows.slice(1)) {
        const title = cellText(row[0]).trim();
        const date = row[2] instanceof Date ? row[2] : createSafeMidnight(cellText(row[2]), true);
        if (!title || isNaN(date.getTime())) continue;
        const entry = placeTitle(translateEntry(title, getSpecialType(cellText(row[3]))), title);
        upcoming.push([entry.title, formatMoney(parseAmount(cellText(row[1]))), formatToMMDDYYYY(date), entry.type]);
      }
    }

    // The Tracker's own rows (its sections, and rows with their aliases; the ones that fill in by themselves are the
    // budget's), each alias with its old category taken off the way the titles' are
    let tracker = null;
    const trackerTab = tabOf(sheets, "Tracker");
    if (trackerTab) {
      const rows = [];
      for (const row of trackerTab.rows.slice(1)) {
        const name = cellText(row[0]).trim();
        if (!name || TRACKER_AUTO_ROWS.includes(cleanString(name))) continue;
        if (name === "-") { rows.push(["-", cellText(row[1]).trim(), "", "", "-"]); continue; }
        const aliases = cellText(row[4]).split(",").map(alias => alias.trim()).filter(Boolean).map((alias) => {
          const parsed = parseAlias(alias);
          const entry = translateEntry(capitalize(parsed.title), "❗️");
          // (In words, the way a backup keeps them: "rent (costs)")
          const counted = { costs: " (costs)", gains: " (gains)" }[parsed.count] || "";
          return `${entry.title.toLowerCase()}${counted}`;
        });
        rows.push([name, "", "", "", aliases.join(", ")]);
        report.tracker++;
      }
      tracker = normalizeApiTable([["Profits & Expenses", "Last 4 Weeks", "Last 3 Months", "Last 365 Days", "Aliases"], ...rows], TABLE_SHAPES.tracker);
      trackerAliasesFromWords(tracker);
      tracker = tracker.slice(1);
    }

    // The sheet's own totals beside the upload's (for the window, to see they match)
    checks(sheets, ownerTabs, days, business, report);

    const backup = {
      from: { username: "The old spreadsheet", downloaded: null },
      budgets: ["The old spreadsheet"],
      which: 0,
      days,
      upcoming,
      recurring,
      accounts: { ...JSON.parse(JSON.stringify(accountsData)), business },
      tracker,
      sheets: null,
      linked: null,
      calculator: null,
      notes: null,
      logs: null,
      kitchen: null
    };
    return { backup, report };
  }

  // What the sheet's summary tabs say each part comes to, and what the upload's entries do: each owner's total put in
  // (their tab's "Total:"), Expenses and Revenue for each year with its own tab ("Expenses 2026": "Total Expenses:"), and
  // the assets' worth (LLC Assets: "Assets Total:")
  function checks(sheets, ownerTabs, days, business, report) {
    // A summary tab's own rows (under its three heading rows: [day, amount, "type Title"]) beside the upload's entries in
    // its category: the ones only one side has, as words ("01/05/2026 Ann: Supplies $12.00")
    const differences = (sheet, inCategory) => {
      const key = (date, amount) => `${formatToYMD(date)}|${round(amount).toFixed(2)}`;
      const theirs = new Map();
      for (const row of (sheet?.rows || []).slice(3)) {
        const date = row[0] instanceof Date ? row[0] : createSafeMidnight(cellText(row[0]), true);
        const amount = Number(row[1]);
        if (isNaN(date.getTime()) || !Number.isFinite(amount) || amount === 0) continue;
        const k = key(date, amount);
        theirs.set(k, [...(theirs.get(k) || []), cellText(row[2]).replace(/^\S+\s+/, "")]);
      }
      const onlyUpload = [];
      for (const [time, day] of days) {
        for (const line of day.lines.map(each => backupLineNow(each, new Date(time))).filter(Boolean)) {
          const parts = getParts(line);
          const title = parts.slice(2).join(" ");
          const amount = parseAmount(parts[1]);
          if (!inCategory(business.titles[titleKey(title)] || "none")) continue;
          const k = key(new Date(time), amount);
          if (theirs.get(k)?.length) theirs.get(k).shift();
          else onlyUpload.push(`${showDate(new Date(time))} ${title} ${formatMoney(amount)}`);
        }
      }
      const onlySheet = [...theirs].flatMap(([k, titles]) => titles.map(title => `${showDate(createSafeMidnight(k.split("|")[0], true))} ${title} ${formatMoney(Number(k.split("|")[1]))}`));
      return { onlyUpload, onlySheet };
    };
    const labelled = (sheet, label) => {
      for (const row of sheet?.rows || []) {
        const at = row.findIndex(cell => cellText(cell).trim().toLowerCase() === label.toLowerCase());
        if (at === -1) continue;
        const value = row.slice(at + 1).find(cell => cellText(cell).trim() !== "");
        if (value !== undefined) return round(Number(value) || parseAmount(cellText(value)));
      }
      return null;
    };
    const totals = (test, signed = (amount) => amount) => {
      let sum = 0;
      for (const [time, day] of days) {
        // (Only what the upload keeps: from today on, what a recurring entry put on a day lands again by itself)
        for (const line of day.lines.map(each => backupLineNow(each, new Date(time))).filter(Boolean)) {
          const parts = getParts(line);
          const title = parts.slice(2).join(" ");
          const amount = parseAmount(parts[1]);
          if (test(business.titles[titleKey(title)] || "none", new Date(time), parts[0])) sum += signed(amount, parts[0]);
        }
      }
      return round(sum);
    };
    for (const { name } of ownerTabs) {
      const owner = business.owners.find(item => item.name.toLowerCase() === name.toLowerCase());
      report.checks.push({ what: `${name}: put in`, sheet: labelled(tabOf(sheets, name), "Total:"), upload: totals(category => category === `owner:${owner.id}`), ...differences(tabOf(sheets, name), category => category === `owner:${owner.id}`) });
    }
    for (const sheet of sheets) {
      const year = /^(Expenses|Revenue) (\d{4})$/i.exec(sheet.name.trim());
      if (!year) continue;
      const kind = year[1].toLowerCase() === "expenses" ? "expenses" : "revenue";
      report.checks.push({ what: `${year[1]} in ${year[2]}`, sheet: labelled(sheet, kind === "expenses" ? "Total Expenses:" : "Total Revenue:"), upload: totals((category, date) => category === kind && date.getFullYear() === Number(year[2])), ...differences(sheet, category => category === kind) });
    }
    const assets = tabOf(sheets, "LLC Assets");
    if (assets) report.checks.push({ what: "The assets' worth", sheet: labelled(assets, "Assets Total:"), upload: totals(category => category === "assets", (amount, sprite) => (getSpecialType(sprite) === "✖️" ? amount : -amount)) });
  }

  // The parts uploadBackup takes, and how: the sheet's days, recurring entries, Upcoming, and Business categories win
  // where they clash with the budget's; the budget's own tracker rows and Equity accounts stay
  const CHOICES = { history: "uploaded", calendar: "uploaded", upcoming: "uploaded", recurring: "uploaded", business: "uploaded", tracker: "current", accounts: "current" };
  const upload = (backup) => uploadBackup(backup, CHOICES);

  //#endregion

  // =====================================================================
  // #region THE BUTTON AND ITS WINDOW
  // =====================================================================

  function openWindow(origin, file, sheets) {
    let found;
    try {
      found = translate(sheets);
    } catch (error) {
      return BudgetUI.showToast(error.message || "That spreadsheet couldn't be read.", true);
    }
    const { backup, report } = found;
    BudgetUI.openPanel({
      origin,
      size: "large",
      title: "Upload The Old Spreadsheet",
      build(form, panel) {
        const el = (tag, className, text) => BudgetUI.element(tag, className, text);
        const list = (items) => {
          const ul = el("ul", "panelText");
          for (const item of items) ul.append(BudgetUI.noTranslate(el("li", "", item)));
          return ul;
        };
        form.append(
          BudgetUI.noTranslate(el("p", "panelText", `${file.name}: ${report.weeks} weeks of History and the Budget tab's calendar, with ${report.entries} entries on ${report.days} days; ${report.recurring} recurring entries; ${report.tracker} tracker rows; owners: ${report.owners.join(", ") || "none"}.`)),
          el("p", "panelHint", businessOn() ? "Business Mode is on for this budget, so each title goes in its category." : "Business Mode is off for this budget. Turn it on (Budgets, Calendars & Spreadsheets) first, so the categories show.")
        );
        if (report.checks.length > 0) {
          form.append(el("h4", "", "The sheet's totals, and the upload's"));
          form.append(list(report.checks.flatMap(check => [
            `${check.what}: the sheet's tab says ${check.sheet === null ? "nothing" : formatMoney(check.sheet)}, the upload has ${formatMoney(check.upload)}${check.sheet !== null && Math.abs(check.sheet - check.upload) < 0.005 ? " ✓" : ""}`,
            ...(check.onlyUpload || []).map(words => `   In History or the calendar, but not in that tab: ${words}`),
            ...(check.onlySheet || []).map(words => `   In that tab, but not on any day: ${words}`)
          ])));
        }
        if (report.changed.length > 0) {
          form.append(el("h4", "", `${report.changed.length} entries get the type their category calls for`));
          form.append(list(report.changed.map(change => `${showDate(change.date)}: ${change.title}, ${change.from} to ${change.to}`)));
        }
        if (report.kept.length > 0) form.append(el("h4", "", "Titles whose category this doesn't know (kept as they are)"), list(report.kept));
        if (report.dropped.length > 0) form.append(el("h4", "", "Left out"), list(report.dropped));
        form.append(el("p", "panelHint", "Upload adds all of it to this budget, the sheet's winning where an entry is on both. Like Upload A Backup, it has no Undo: to keep a copy of the budget as it is now, use Download My Data in Settings first."), BudgetUI.buttonRow([
          { label: "Upload", kind: "primary", type: "submit" },
          { label: "Cancel", onClick: () => panel.close() }
        ]));
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          BudgetUI.submit(panel, () => upload(backup)).then((result) => {
            if (result && result.ok) BudgetUI.showToast("The old spreadsheet is in this budget.");
          });
        });
      }
    });
  }

  // The button, on Home under its cards (before Help With Business Entries' button, which stays in the page while the
  // Help sections move to the screen layer)
  function addButton() {
    const help = document.getElementById("businessHelpButton");
    if (!help || document.getElementById("sheetUploadButton")) return;
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    input.hidden = true;
    const button = BudgetUI.element("button", "budgetButton sheetUpload", "Upload The Old Spreadsheet (.xlsx)");
    button.type = "button";
    button.id = "sheetUploadButton";
    button.addEventListener("click", () => input.click());
    input.addEventListener("change", async () => {
      const file = input.files && input.files[0];
      input.value = "";
      if (!file) return;
      if (file.size > LIMITS.backupFile) return BudgetUI.showToast("That file is too big for this.", true);
      try {
        const sheets = await readXlsx(new Uint8Array(await file.arrayBuffer()));
        openWindow(button, file, sheets);
      } catch (error) {
        BudgetUI.showToast(error instanceof BudgetInputError ? error.message : "That file couldn't be read as an .xlsx spreadsheet.", true);
      }
    });
    const row = BudgetUI.element("div", "panelButtons sheetUploadRow");
    row.append(button, input);
    help.before(row);
  }

  if (window.PAGE === "home") window.workspaceReady.then((loaded) => { if (loaded) addButton(); });

  //#endregion

  return { readXlsx, translate, upload, CHOICES };
})();
