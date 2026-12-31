// Barcodes: a product's number, from the code on its package or as it's typed. It only works with numbers and words: the
// camera and its windows are Scan.js's.
//   - Every kind of code comes to one 14-digit number, so a product is itself however it's printed: a UPC (12 digits, or a
//     small package's 8), an EAN (13 or 8), and the number inside a stacked or square code (GS1's)
//   - A square or stacked code can hold more: the day it expires, and a weight (the store's meat and cheese)
//   - What a store weighs and prices itself has a number that starts with 2 and holds the price, so it's another one on
//     every package: only the part that says which item it is counts (itemOf)
// A code as it's read here: { code (the 14 digits), day (a Date, or null), amount, unit (what's in the package, or null and
// ""), weighed (the store weighed it, so the amount is different every time) }.

window.Barcodes = (() => {
  "use strict";

  const CODE = /^\d{14}$/;

  // The last digit of a number, which makes it add up: each digit from the right counts 3 times, then once, and so on
  function checkDigit(body) {
    let sum = 0;
    for (let at = body.length - 1, times = 3; at >= 0; at--, times = 4 - times) sum += Number(body[at]) * times;
    return String((10 - (sum % 10)) % 10);
  }
  const addsUp = (digits) => checkDigit(digits.slice(0, -1)) === digits.slice(-1);

  // A small package's 8-digit UPC as the 12 digits it's short for ("" when it isn't one)
  function longUpc(short) {
    if (!/^[01]\d{7}$/.test(short)) return "";
    const [system, a, b, c, d, e, how, check] = short;
    const body = how <= "2" ? `${a}${b}${how}0000${c}${d}${e}`
      : how === "3" ? `${a}${b}${c}00000${d}${e}`
      : how === "4" ? `${a}${b}${c}${d}00000${e}`
      : `${a}${b}${c}${d}${e}0000${how}`;
    return `${system}${body}${check}`;
  }

  // A number of 8, 12, 13, or 14 digits as its 14, or "" when it isn't one or doesn't add up. (8 digits can add up both as a
  // short UPC and as a short EAN. kind: the camera's reader knows which it was)
  function fourteen(digits, kind = "") {
    if (!/^(\d{8}|\d{12,14})$/.test(digits) || !/[1-9]/.test(digits)) return "";
    if (digits.length === 8 && kind !== "EAN8") {
      const long = longUpc(digits);
      if (long && addsUp(long)) return long.padStart(14, "0");
    }
    return addsUp(digits) ? digits.padStart(14, "0") : "";
  }

  // Whether a store weighed and priced it (a UPC that starts with 2, or an EAN with 20 to 29), and the number it goes by
  // then: the item's own part, with zeros where the price goes
  const inStore = (code) => /^0(02|2\d)/.test(code);
  const itemOf = (code) => (inStore(code) ? `${code.slice(0, 8)}000000` : code);

  // =====================================================================
  // #region WHAT A SQUARE OR STACKED CODE HOLDS
  // =====================================================================
  // Its parts each start with a number that says what they are (GS1's Application Identifiers): 01 the product, 17 the day
  // it expires, 15 the day it's best before, 310 to 361 how much is in it (the last digit is how many decimal places).

  // How long each part is. One that isn't here runs to the next part's start.
  const PART_LENGTHS = [[/^(00)/, 18], [/^(01|02)/, 14], [/^(11|12|13|15|16|17)/, 6], [/^(20)/, 2], [/^(31\d\d|32\d\d|33\d\d|34\d\d|35\d\d|36\d\d)/, 6], [/^(41\d)/, 13]];
  // The parts that say how much, by their first three digits: the unit, and how many of it one is
  const AMOUNTS = { 310: ["kg", 1], 315: ["L", 1], 320: ["lb", 1], 357: ["oz", 1], 360: ["qt", 1], 361: ["gal", 1] };
  const SEPARATOR = String.fromCharCode(29); // Between parts whose length isn't fixed

  // A code's parts by their numbers: Map("17" -> "270115"), from "(01)...(17)..." as the reader writes it, or run together
  // as a scanner that types sends it. Reading stops at the first thing that isn't a part.
  function partsOf(text) {
    const parts = new Map();
    const marked = text.startsWith("(");
    let rest = text;
    while (rest) {
      if (rest[0] === SEPARATOR) { rest = rest.slice(1); continue; }
      let name = "";
      if (marked) {
        name = (rest.match(/^\((\d{2,4})\)/) || [])[1] || "";
        if (!name) break;
        rest = rest.slice(name.length + 2);
      } else {
        name = (rest.match(/^(31\d\d|32\d\d|33\d\d|34\d\d|35\d\d|36\d\d|39\d\d|4\d\d|7\d\d\d|8\d\d\d|2[3-5]\d|\d\d)/) || [])[1] || "";
        if (!name) break;
        rest = rest.slice(name.length);
      }
      const fixed = PART_LENGTHS.find(([start]) => start.test(name));
      let value;
      if (fixed) {
        value = rest.slice(0, fixed[1]);
        if (value.length < fixed[1] || !/^\d+$/.test(value)) break;
      } else {
        const next = marked ? rest.search(/\(\d{2,4}\)/) : rest.indexOf(SEPARATOR);
        value = next === -1 ? rest : rest.slice(0, next);
      }
      rest = rest.slice(value.length);
      if (!parts.has(name)) parts.set(name, value);
    }
    return parts;
  }

  // YYMMDD as a Date, or null. The year is the one nearest now with those two digits, and a day of 00 is the month's last.
  function dayOf(text, now = new Date()) {
    if (!/^\d{6}$/.test(text || "")) return null;
    const [year, month, day] = [text.slice(0, 2), text.slice(2, 4), text.slice(4, 6)].map(Number);
    if (month < 1 || month > 12) return null;
    let full = Math.floor(now.getFullYear() / 100) * 100 + year;
    if (full - now.getFullYear() > 50) full -= 100;
    else if (now.getFullYear() - full >= 50) full += 100;
    const date = day === 0 ? new Date(full, month, 0) : new Date(full, month - 1, day);
    return day === 0 || (date.getMonth() === month - 1 && date.getDate() === day) ? date : null;
  }

  // What a code's parts say, or null when there's no product in them
  function fromParts(parts) {
    const code = fourteen(parts.get("01") || "") || fourteen(parts.get("02") || "");
    if (!code) return null;
    const read = { code: itemOf(code), day: dayOf(parts.get("17")) || dayOf(parts.get("15")), amount: null, unit: "", weighed: inStore(code) };
    for (const [name, value] of parts) {
      const unit = /^\d{4}$/.test(name) && /^\d{6}$/.test(value) && AMOUNTS[name.slice(0, 3)]; // (A web address can say anything)
      const amount = unit ? Math.round((Number(value) / 10 ** Number(name[3])) * 1000) / 1000 : 0;
      if (!(amount > 0)) continue;
      Object.assign(read, { amount, unit: unit[0], weighed: true });
      break;
    }
    return read;
  }

  // The parts in a square code's web address (GS1's Digital Link: https://id.gs1.org/01/09506000134352?17=270115), or null.
  // Any site can have one, so only its shape counts, and nothing is ever opened.
  function fromLink(text) {
    let link;
    try { link = new URL(text); } catch { return null; }
    if (!/^https?:$/.test(link.protocol)) return null;
    const steps = link.pathname.split("/");
    const at = steps.findIndex((step, i) => step === "01" && /^(\d{8}|\d{12,14})$/.test(steps[i + 1] || ""));
    if (at === -1) return null;
    const parts = new Map();
    for (let i = at; i + 1 < steps.length; i += 2) if (/^\d{2,4}$/.test(steps[i])) parts.set(steps[i], steps[i + 1]);
    for (const [name, value] of link.searchParams) if (/^\d{2,4}$/.test(name) && !parts.has(name)) parts.set(name, value);
    return fromParts(parts);
  }

  //#endregion

  // What a code says, from the camera's reader (text, and kind: the reader's name for the kind of code), or null when no
  // product's number is in it (a square code that opens a web page)
  function read(text, kind = "") {
    const words = String(text ?? "").trim();
    if (/^(DataMatrix|QRCode)$/.test(kind) || words.startsWith("(")) return words.startsWith("(") ? fromParts(partsOf(words)) : fromLink(words);
    const code = fourteen(words, kind);
    return code ? { code: itemOf(code), day: null, amount: null, unit: "", weighed: inStore(code) } : null;
  }

  // A number as it's typed under the stripes, or as a scanner that types sends it: what read gives, or { error: words }
  function typed(text) {
    const words = String(text ?? "").trim().replace(/^\][A-Za-z]\d/, "");
    if (/^https?:/i.test(words)) return fromLink(words) || { error: "That code opens a web page, with no product's number in it. Scan the stripes instead." };
    if (words.startsWith("(")) return fromParts(partsOf(words)) || { error: "That code has no product's number in it. Scan the stripes instead." };
    const digits = words.replace(/[\s-]/g, "");
    if (/^\d{8}$|^\d{12,14}$/.test(digits)) {
      return read(digits) || { error: "That number doesn't add up, so a digit is off. Check it against the package." };
    }
    if (/^01\d{14}/.test(digits)) {
      const parts = fromParts(partsOf(words));
      if (parts) return parts;
    }
    return { error: "A barcode's number has 8, 12, 13, or 14 digits. Type all of them, with the small ones at the ends." };
  }

  // A code as it's printed under the stripes ("0 49000 02891 1"), or what a store's weighed item goes by
  function show(code) {
    if (!CODE.test(code)) return "";
    if (inStore(code)) return `${code.startsWith("002") ? code.slice(2, 8) : code.slice(1, 8)} (weighed)`;
    if (code.startsWith("000000")) return `${code.slice(6, 10)} ${code.slice(10)}`;
    if (code.startsWith("00")) return `${code[2]} ${code.slice(3, 8)} ${code.slice(8, 13)} ${code[13]}`;
    if (code.startsWith("0")) return `${code[1]} ${code.slice(2, 8)} ${code.slice(8)}`;
    return `${code[0]} ${code.slice(1, 3)} ${code.slice(3, 8)} ${code.slice(8, 13)} ${code[13]}`;
  }

  return { read, typed, show };
})();
