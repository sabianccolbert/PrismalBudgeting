// Ask Bob's sentence model, in a thread of its own so the page never waits on it. A sentence becomes 384 numbers that
// stand for its meaning; it reads nothing else and sends nothing. Its files (vendor/ask-bob/) are downloaded once, checked,
// and kept on the device (Cache Storage). Bob's speed test (/bob-test.html) is the only page that uses it.
//
// The page sends { files: { model, words, engine, runtime }, sentences }: each file's address with its fingerprint (?v=).
// It answers with one message after another, each with a kind:
//   blocked    the site's Content-Security-Policy doesn't let WebAssembly run in this file. (A worker goes by the policy
//              sent with its own file, so only this file's needs 'wasm-unsafe-eval', and no page's does)
//   downloading  { got, whole }   how many bytes have come, of how many (0 when it isn't said)
//   starting   the files are here, and Bob is getting ready
//   answering  { done, whole }    how many sentences are done
//   finished   { times, meanings }: milliseconds, and each sentence's 384 numbers
//   failed     { why }
// This file's name has no spaces, since the policy's rule names it.

const KEPT = "prismal-bob"; // The Cache Storage its files are kept in
const LONGEST = 512; // Word pieces the model reads
const PACKED = /\.gz\?/;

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

// A file's bytes as they come, told to got(bytes so far, its whole size)
async function download(address, got) {
  // (Not the browser's own copy: it's kept below, once)
  const answer = await fetch(address, { cache: "no-store" });
  if (!answer.ok) throw new Error(`The download stopped (${answer.status})`);
  const whole = Number(answer.headers.get("Content-Length")) || 0;
  const reader = answer.body.getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got(size += value.length, whole);
  }
  return new Blob(parts);
}

// A downloaded file, once its contents match its fingerprint (the start of their SHA-256: _tools/stamp.mjs), unpacked
async function checked(address, blob) {
  const print = new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
  const hex = [...print].map(byte => byte.toString(16).padStart(2, "0")).join("");
  if (!hex.startsWith(new URL(address, self.location.href).searchParams.get("v") || "none")) throw new Error("The download didn't arrive whole");
  const plain = PACKED.test(address) ? blob.stream().pipeThrough(new DecompressionStream("gzip")) : blob.stream();
  return new Response(plain).arrayBuffer();
}

// The model's, its word list's, and the runtime's bytes: from this device, or downloaded and then kept
async function load(addresses, times) {
  // (A private window may not keep anything: then it's only used, and downloaded again next time)
  const cache = await (async () => self.caches.open(KEPT))().catch(() => null);
  let from = performance.now();
  const here = await Promise.all(addresses.map(address => cache?.match(address)));
  if (here.every(Boolean)) {
    const bytes = await Promise.all(here.map(answer => answer.arrayBuffer()));
    times.read = performance.now() - from;
    return bytes;
  }
  const sizes = addresses.map(() => [0, 0]);
  const blobs = await Promise.all(addresses.map((address, at) => download(address, (got, whole) => {
    sizes[at] = [got, whole];
    say("downloading", { got: sizes.reduce((sum, one) => sum + one[0], 0), whole: sizes.every(one => one[1]) ? sizes.reduce((sum, one) => sum + one[1], 0) : 0 });
  })));
  times.download = performance.now() - from;
  times.size = blobs.reduce((sum, blob) => sum + blob.size, 0);
  say("starting");
  from = performance.now();
  const bytes = await Promise.all(addresses.map((address, at) => checked(address, blobs[at])));
  try {
    await Promise.all(addresses.map((address, at) => cache.put(address, new Response(bytes[at]))));
    // An older model's files go
    const mine = addresses.map(address => new URL(address, self.location.href).href);
    for (const request of await cache.keys()) if (!mine.includes(request.url)) await cache.delete(request);
    times.kept = true;
  } catch {
    times.kept = false; // No room, or a private window
  }
  times.unpack = performance.now() - from;
  return bytes;
}

// A sentence as the model's word pieces (lowercase, accents off, punctuation apart, the longest piece first)
function pieces(text, words) {
  const plain = text.toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "")
    .replace(/[\p{P}$+<=>^`|~]|[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/gu, " $& ");
  const found = [];
  for (const word of plain.split(/\s+/).filter(Boolean)) {
    const mine = [];
    for (let from = 0; from < word.length;) {
      let to = word.length;
      while (to > from && !words.has((from ? "##" : "") + word.slice(from, to))) to--;
      if (to === from) {
        mine.length = 0;
        break;
      }
      mine.push(words.get((from ? "##" : "") + word.slice(from, to)));
      from = to;
    }
    found.push(...(mine.length ? mine : [words.get("[UNK]")]));
  }
  return [words.get("[CLS]"), ...found.slice(0, LONGEST - 2), words.get("[SEP]")];
}

// A sentence's meaning: 384 numbers, their length 1
async function meaningOf(text, { ort, session, words }) {
  const ids = pieces(text, words);
  const row = (values) => new ort.Tensor("int64", BigInt64Array.from(values, BigInt), [1, ids.length]);
  const { last_hidden_state: hidden } = await session.run({ input_ids: row(ids), attention_mask: row(ids.map(() => 1)), token_type_ids: row(ids.map(() => 0)) });
  const first = hidden.data.slice(0, hidden.dims[2]); // The first piece's numbers are the sentence's
  const length = Math.hypot(...first);
  return first.map(value => value / length);
}

self.onmessage = async ({ data: { files, sentences } }) => {
  const times = {}, began = performance.now();
  try {
    if (!await canRun()) return say("blocked");
    const [model, list, runtime] = await load([files.model, files.words, files.runtime], times);
    say("starting");
    let from = performance.now();
    const ort = await import(files.engine);
    ort.env.wasm.numThreads = 1; // The site isn't cross-origin isolated, so there's one thread
    ort.env.wasm.wasmBinary = runtime;
    ort.env.logLevel = "error";
    const session = await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ["wasm"] });
    const words = new Map(new TextDecoder().decode(list).split("\n").map((piece, at) => [piece, at]));
    times.start = performance.now() - from;
    times.ready = performance.now() - began;
    const each = [], meanings = [];
    for (const sentence of sentences) {
      from = performance.now();
      meanings.push(await meaningOf(sentence, { ort, session, words }));
      each.push(performance.now() - from);
      say("answering", { done: each.length, whole: sentences.length });
    }
    times.first = each[0];
    const sorted = each.slice(1).sort((a, b) => a - b);
    times.usual = sorted[Math.floor(sorted.length / 2)];
    times.slowest = sorted[sorted.length - 1];
    say("finished", { times, meanings });
  } catch (error) {
    say("failed", { why: String(error?.message || error) });
  }
};
