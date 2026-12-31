// The barcode reader, in a thread of its own so the page and the camera's picture never wait on it (vendor/zxing/README.txt
// says what it's made of). It reads the pictures Scan.js sends, one at a time, and keeps and sends none of them.
//
// The page starts it with { files: { reader, engine } }: each file's address with its fingerprint (assetUrl). Then it sends
// { id, width, height, pixels (an ArrayBuffer of red, green, blue, and clear) } any number of times.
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

async function look({ id, width, height, pixels }) {
  let codes = [];
  try {
    const found = await self.ZXingWASM.readBarcodes({ data: new Uint8ClampedArray(pixels), width, height }, LOOK);
    codes = found.filter(one => one.isValid && one.text).map(({ text, format, position }) => {
      const corners = Object.values(position || {}).filter(corner => corner && typeof corner.x === "number");
      const middle = (side) => corners.reduce((sum, corner) => sum + corner[side], 0) / (corners.length || 1);
      return { text, format, at: [middle("x"), middle("y")] };
    });
  } catch {} // (A picture it can't make out has no codes)
  say("read", { id, codes });
}

self.onmessage = ({ data }) => {
  if (data.files) start(data.files);
  else if (data.pixels) look(data);
};
