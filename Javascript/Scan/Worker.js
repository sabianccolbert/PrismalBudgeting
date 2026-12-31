// The barcode reader, in a thread of its own so the page and the camera's picture never wait on it (vendor/zxing/README.txt
// says what it's made of). It reads the pictures Scan.js sends, one at a time, and keeps and sends none of them.
//
// The page starts it with { files: { reader, engine } }: each file's address with its fingerprint (assetUrl). Then it sends
// { id, width, height, pixels (an ArrayBuffer of red, green, blue, and clear), even (make its light even first) } any number
// of times.
// It answers with messages, each with a kind:
//   ready      it can be sent pictures
//   read       { id, codes }: each code in the picture: { text, format, at (its middle: [across, down], in pixels) }
//   blocked    the site's Content-Security-Policy doesn't let WebAssembly run in this file. (A worker goes by the policy
//              sent with its own file, so only this file's needs 'wasm-unsafe-eval', and no page's does)
//   failed     { why }: it couldn't be downloaded or started
// This file's address has no spaces, since the policy's rule names it.

"use strict";

// The kinds of code on food: UPC and EAN, the small stacked ones on produce and meat, and square ones
const LOOK = { formats: ["EANUPC", "DataBar", "DataMatrix", "QRCode"], tryHarder: true, tryRotate: true, tryInvert: false, maxNumberOfSymbols: 6 };

const say = (kind, more = {}) => self.postMessage({ kind, ...more });

// Whether WebAssembly may run here: the smallest module there is, which does nothing
async function canRun() {
  try {
    await WebAssembly.compile(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]));
    return true;
  } catch {
    return false;
  }
}

// Get the reader and its engine, and say when it can be sent pictures (or why it can't)
async function start(files) {
  if (!(await canRun())) return say("blocked");
  try {
    const answer = await fetch(files.engine);
    if (!answer.ok) throw new Error(`The download stopped (${answer.status})`);
    const engine = await answer.arrayBuffer();
    self.importScripts(files.reader);
    await self.ZXingWASM.prepareZXingModule({ overrides: { wasmBinary: engine }, fireImmediately: true });
    say("ready");
  } catch (error) {
    say("failed", { why: String((error && error.message) || error) });
  }
}

// Say which codes are in a picture. Stripes read as a number they don't look like are left out
async function look({ id, width, height, pixels, even }) {
  let codes = [];
  try {
    const picture = { data: new Uint8ClampedArray(pixels), width, height };
    if (even) evenOut(picture);
    const found = await self.ZXingWASM.readBarcodes(picture, LOOK);
    const sure = found.filter(one => one.isValid && one.text && agrees(picture, one));
    codes = sure.map(({ text, format, position }) => {
      const corners = Object.values(position || {}).filter(corner => corner && typeof corner.x === "number");
      const middle = (side) => corners.reduce((sum, corner) => sum + corner[side], 0) / (corners.length || 1);
      return { text, format, at: [middle("x"), middle("y")] };
    });
  } catch {} // (A picture it can't make out has no codes)
  say("read", { id, codes });
}

// =====================================================================
// #region THE LIGHT ON IT
// =====================================================================

const CELL = 8;     // The picture's light is measured in squares this many pixels wide,
const AROUND = 17;  // and each pixel is held against a square of the picture around it, 2/17 of its longest side

// A shadow or a shine across the stripes made even: each pixel becomes how much lighter or darker it is than what's around
// it (the reader takes one light for the whole line, so half of one in a shadow is all dark to it)
function evenOut({ data, width, height }) {
  const wide = Math.ceil(width / CELL), tall = Math.ceil(height / CELL);
  const reach = Math.max(1, Math.round(Math.max(width, height) / AROUND / CELL));
  // (sums: the light of every square above and to the left of each, so any block of them takes four numbers)
  const sums = new Float64Array((wide + 1) * (tall + 1));
  for (let down = 0; down < tall; down++) {
    let row = 0;
    for (let along = 0; along < wide; along++) {
      let light = 0, dots = 0;
      for (let y = down * CELL; y < Math.min(height, (down + 1) * CELL); y += 2) {
        for (let x = along * CELL; x < Math.min(width, (along + 1) * CELL); x++, dots++) light += data[(y * width + x) * 4 + 1];
      }
      row += light / dots;
      sums[(down + 1) * (wide + 1) + along + 1] = sums[down * (wide + 1) + along + 1] + row;
    }
  }
  for (let down = 0; down < tall; down++) {
    const top = Math.max(0, down - reach), bottom = Math.min(tall, down + reach + 1);
    for (let along = 0; along < wide; along++) {
      const left = Math.max(0, along - reach), right = Math.min(wide, along + reach + 1);
      const all = sums[bottom * (wide + 1) + right] - sums[top * (wide + 1) + right] - sums[bottom * (wide + 1) + left] + sums[top * (wide + 1) + left];
      const around = all / ((bottom - top) * (right - left));
      for (let y = down * CELL; y < Math.min(height, (down + 1) * CELL); y++) {
        for (let x = along * CELL; x < Math.min(width, (along + 1) * CELL); x++) {
          const dot = (y * width + x) * 4;
          data[dot] = data[dot + 1] = data[dot + 2] = 128 + 1.5 * (data[dot + 1] - around);
        }
      }
    }
  }
}

//#endregion

// =====================================================================
// #region WHETHER THE STRIPES SAY SO
// =====================================================================
// A blurry picture can be read as another number that adds up, and as the same one again in the next picture. So the number
// is held against the picture: with its stripes drawn as they'd look that blurred, no other digit may look more like what's
// there, anywhere in it.

const DIGITS = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const swapped = (bits) => [...bits].map(bit => (bit === "1" ? "0" : "1")).join("");
// The three ways a digit is drawn: A and B left of the middle, C right of it
const SETS = { A: DIGITS, B: DIGITS.map(bits => [...swapped(bits)].reverse().join("")), C: DIGITS.map(swapped) };
// (The first of 13 digits isn't drawn: it's which way the next six are. In a small package's short UPC, the last one is)
const FIRST = ["AAAAAA", "AABABB", "AABBAB", "AABBBA", "ABAABB", "ABBAAB", "ABBBAA", "ABABAB", "ABABBA", "ABBABA"];
// (A short UPC is read as the whole number it's short for. Which six digits it was drawn as, by where the zeros are)
const SHORT = [
  [/^(\d\d)([012])0000(\d{3})$/, ([, start, how, end]) => start + end + how],
  [/^(\d{3})00000(\d\d)$/, ([, start, end]) => `${start}${end}3`],
  [/^(\d{4})00000(\d)$/, ([, start, end]) => `${start}${end}4`],
  [/^(\d{5})0000([5-9])$/, ([, start, end]) => start + end]
];
const LAST = ["BBBAAA", "BBABAA", "BBAABA", "BBAAAB", "BABBAA", "BAABBA", "BAAABB", "BABABA", "BABAAB", "BAABAB"];
// (Out of focus, these look alike, their stripes only wider: a run of 7s and 8s can be read as 1s and 2s, all together)
const TWIN = { 1: 7, 7: 1, 2: 8, 8: 2 };
const EACH = 4;   // Places looked at in each stripe's width,
const EDGE = 5;   // and this many stripes past each end
const NEAR = [-4, -3, -2, -1, 0, 1, 2, 3, 4];       // How far from its spot a digit may be, in places (a can bends the stripes, a bag wrinkles them)
const BENDS = [0, -1, 1, -2, 2, -3, 3, -4, 4];      // How far the middle may be from halfway, in stripes (held at an angle, the far side is narrower)
const BLURS = [0.5, 1, 1.4, 1.8, 2.2, 2.6];         // How wide a point is once it's blurred, in stripes

// The ways a number of this kind may be drawn, each { left, right (its digits, by the side of the middle), sets (of the left
// ones) }. None: the kind isn't one of these
function waysOf(number, kind) {
  if (kind === "EAN8") return [{ left: number.slice(0, 4), right: number.slice(4), sets: "AAAA" }];
  const all = number.padStart(13, "0");
  if (/^(EAN13|UPCA)$/.test(kind)) return [{ left: all.slice(1, 7), right: all.slice(7), sets: FIRST[all[0]] }];
  if (kind !== "UPCE") return [];
  const sets = all[1] === "0" ? LAST[all[12]] : LAST[all[12]].replace(/./g, set => (set === "A" ? "B" : "A"));
  return SHORT.map(([shape, digits]) => [shape.exec(all.slice(2, 12)), digits]).filter(([its]) => its).map(([its, digits]) => ({ left: digits(its), right: "", sets }));
}

// A way's stripes, light (0) and dark (1), and its digits: { at (its first stripe), bits, others (what else could be there,
// each with the three stripes before and after it) }. Those are every other digit (left of the middle, drawn either way),
// and its twin beside its neighbors' twins
function stripesOf({ left, right, sets }) {
  const spots = [];
  let bits = "101", twins = "101";
  const add = (digit, set) => {
    const its = SETS[set][digit], all = set === "C" ? SETS.C : [...SETS.A, ...SETS.B];
    spots.push({ at: bits.length, bits: its, twin: digit in TWIN && SETS[set][TWIN[digit]], others: all.filter(one => one !== its) });
    bits += its;
    twins += SETS[set][TWIN[digit] || digit];
  };
  const both = (more) => { bits += more; twins += more; };
  [...left].forEach((digit, at) => add(digit, sets[at]));
  both(right ? "01010" : "010101");
  [...right].forEach(digit => add(digit, "C"));
  if (right) both("101");
  for (const spot of spots) {
    const before = (from) => from.slice(spot.at - 3, spot.at), after = (from) => from.slice(spot.at + 7, spot.at + 10);
    spot.bits = before(bits) + spot.bits + after(bits);
    spot.others = spot.others.map(one => before(bits) + one + after(bits));
    if (spot.twin) for (const [one, next] of [[bits, twins], [twins, bits], [twins, twins]]) spot.others.push(before(one) + spot.twin + after(next));
  }
  return { bits, spots };
}

// Stripes as a lens out of focus shows them, at EACH places a stripe: every point becomes a disc
function blurred(bits, disc) {
  const sharp = [...bits].flatMap(bit => new Array(EACH).fill(Number(bit)));
  const reach = Math.ceil(disc / 2 * EACH), part = [];
  for (let at = -reach; at <= reach; at++) part.push(Math.sqrt(Math.max(0, 1 - (at / (disc / 2 * EACH)) ** 2)));
  const whole = part.reduce((sum, one) => sum + one, 0);
  return sharp.map((_, at) => part.reduce((sum, one, k) => sum + one * (sharp[at + k - reach] || 0), 0) / whole);
}

// How dark the picture is along a code's middle, at EACH places a stripe, from EDGE stripes before it to EDGE past it
function darkness({ data, width, height }, { topLeft, topRight, bottomLeft, bottomRight }, stripes) {
  const line = new Float32Array((stripes + 2 * EDGE) * EACH);
  for (const down of [0.3, 0.4, 0.5, 0.6, 0.7]) {
    const from = [topLeft.x + (bottomLeft.x - topLeft.x) * down, topLeft.y + (bottomLeft.y - topLeft.y) * down];
    const to = [topRight.x + (bottomRight.x - topRight.x) * down, topRight.y + (bottomRight.y - topRight.y) * down];
    for (let at = 0; at < line.length; at++) {
      const share = ((at + 0.5) / EACH - EDGE) / stripes;
      const x = from[0] + (to[0] - from[0]) * share - 0.5, y = from[1] + (to[1] - from[1]) * share;
      const left = Math.max(0, Math.min(width - 2, Math.floor(x))), part = Math.max(0, Math.min(1, x - left));
      const dot = (Math.max(0, Math.min(height - 1, Math.floor(y))) * width + left) * 4;
      line[at] -= data[dot + 1] * (1 - part) + data[dot + 5] * part;
    }
  }
  return line;
}

// How little the line, from start on, looks like a drawing, however dark or strong it is: 0 is just like it, 1 nothing like it
function unlike(line, start, drawn) {
  const n = drawn.length;
  let s = 0, d = 0, sd = 0, ss = 0, dd = 0;
  for (let at = 0; at < n; at++) {
    const seen = line[start + at], one = drawn[at];
    s += seen;
    d += one;
    sd += seen * one;
    ss += seen * seen;
    dd += one * one;
  }
  const same = n * sd - s * d, most = (n * ss - s * s) * (n * dd - d * d);
  return same > 0 && most > 0 ? 1 - (same * same) / most : 1;
}

// Whether what the reader found (its number, kind, and corners) is what the picture shows. A kind that checks itself always is
function agrees(picture, { text, format, position }) {
  const ways = waysOf(text, format);
  return ways.length === 0 || ways.some(way => shows(picture, position, stripesOf(way)));
}

// Whether the picture, along the code, looks more like these stripes than like the same ones with any one digit another
function shows(picture, position, { bits, spots }) {
  const half = bits.length / 2, line = darkness(picture, position, bits.length);
  const drawings = new Map();
  // (A digit is drawn with a stripe and a half of what's on each side of it)
  function drawing(digit, blur) {
    const key = `${digit} ${blur}`;
    if (!drawings.has(key)) drawings.set(key, blurred(digit, blur).slice(1.5 * EACH, -1.5 * EACH));
    return drawings.get(key);
  }
  function miss(spot, digit, blur, bend) {
    const drawn = drawing(digit, blur), off = bend * (1 - ((spot.at + 3.5 - half) / half) ** 2);
    const start = Math.round((EDGE + spot.at - 1.5 + off) * EACH);
    return Math.min(...NEAR.map(by => unlike(line, start + by, drawn)));
  }
  // (How it's held, and how blurred it is: whatever makes the number that was read look the most like the picture)
  const all = (blur, bend) => spots.reduce((sum, spot) => sum + miss(spot, spot.bits, blur, bend), 0);
  const least = (tries, cost) => tries.map(one => [one, cost(one)]).sort((a, b) => a[1] - b[1])[0][0];
  const bend = least(BENDS, one => all(1.4, one)), blur = least(BLURS, one => all(one, bend));
  return spots.every((spot) => {
    const its = miss(spot, spot.bits, blur, bend);
    return spot.others.every(digit => digit === spot.bits || miss(spot, digit, blur, bend) > its);
  });
}

//#endregion

self.onmessage = ({ data }) => {
  if (data.files) start(data.files);
  else if (data.pixels) look(data);
};
