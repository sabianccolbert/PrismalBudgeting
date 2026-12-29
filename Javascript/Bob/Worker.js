// Ask Bob's sentence model, in a thread of its own so the page never waits on it. A sentence becomes 384 numbers that
// stand for its meaning. Listen.js finds the request in what's said, Matcher.js says which tool it's for, and Details.js
// finds the days, amounts, and names in it. It reads nothing else and sends nothing. Its files are downloaded once,
// checked, and kept on the device (Cache Storage).
//
// The page starts it with { files, index }: each file's address with its fingerprint (assetUrl), and Bob Tools/index.json.
//   files: model, words, engine, runtime (vendor/ask-bob/), listener, matcher, and details (Listen.js, Matcher.js, and
//   Details.js), and points and layer (beside the index). And what's only fetched when it's first needed: reader
//   (Reader.js), passages, meanings, and reading (passages.json, passages.bin, and reading.bin, beside the index)
// It sends { budget } (what Details.js needs to know of the person's, and nothing more), again when that changes, and then
// { id, question, before } any number of times, even before he's ready. before is what came just before the question
// (Matcher.js's hear). { id, read: a question } asks what How It Works and the Privacy and Terms page say about it, and
// { id, place: a question, page } which part of a page it means (any page's, with no page). { id, details: a question, ways }
// asks only for the details in it, and { id, follow: a follow-up, last: the last question, way } for the last question with
// what the follow-up changes (Matcher.js's conversation). { lessons } is what the person taught him (Matcher.js), sent again when
// that changes, and { id, mean: a question } asks for its meaning as a lesson keeps it.
// The speed test (/bob-test.html) sends { files, sentences } instead, with only the first four files.
// It answers with messages, each with a kind:
//   blocked    the site's Content-Security-Policy doesn't let WebAssembly run in this file. (A worker goes by the policy
//              sent with its own file, so only this file's needs 'wasm-unsafe-eval', and no page's does)
//   downloading  { got, whole }   how many bytes have come, of how many (0 when it isn't said)
//   starting   the files are here, and Bob is getting ready
//   ready      { times }          he can be asked
//   heard      { id, asked, said, what, details, near, crisis, ..., took }: what Matcher.js's conversation hears, and the
//              milliseconds it took
//   detailed   { id, details, took }, one for each of the ways
//   followed   { id, text, details, took }: the question it makes, and its details
//   meant      { id, meaning, took }: a question's meaning, 384 whole numbers
//   read       { id, sure, passages, word, took }: Reader.js's ask, and the glossary's entry for a word in it (or null)
//   placed     { id, places, took }: Reader.js's place
//   fetching   what he reads is downloading, the first time it's needed (so the page knows he hasn't stopped)
//   unread     { id, why }        what he reads couldn't be downloaded. Everything else still works, and the next one tries again
//   answering  { done, whole }    how many of the speed test's sentences are done
//   finished   { times, meanings }: milliseconds, and each sentence's 384 numbers
//   failed     { why }            he can't run: the page has the keywords (Matcher.js with no points) and Details.js
// This file's name has no spaces, since the policy's rule names it.

const KEPT = "prismal-bob"; // The Cache Storage its files are kept in
const LONGEST = 512; // Word pieces the model reads
const PACKED = /\.gz\?/, WRITTEN = /\.json\?/;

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
async function checked(address, downloaded) {
  // (Text's line endings don't count in a fingerprint)
  const blob = WRITTEN.test(address) ? new Blob([(await downloaded.text()).replace(/\r\n/g, "\n")]) : downloaded;
  const print = new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
  const hex = [...print].map(byte => byte.toString(16).padStart(2, "0")).join("");
  if (!hex.startsWith(new URL(address, self.location.href).searchParams.get("v") || "none")) throw new Error("The download didn't arrive whole");
  const plain = PACKED.test(address) ? blob.stream().pipeThrough(new DecompressionStream("gzip")) : blob.stream();
  return new Response(plain).arrayBuffer();
}

// The files' bytes: from this device, or downloaded and then kept (tell hears how the download goes)
async function load(addresses, times, tell = say) {
  // (A private window may not keep anything: then it's only used, and downloaded again next time)
  const cache = await (async () => self.caches.open(KEPT))().catch(() => null);
  let from = performance.now();
  const bytes = await Promise.all(addresses.map(async (address) => (await cache?.match(address))?.arrayBuffer()));
  times.read = performance.now() - from;
  const missing = addresses.filter((address, at) => !bytes[at]);
  if (!missing.length) return bytes;
  delete times.read;
  from = performance.now();
  const sizes = missing.map(() => [0, 0]);
  const blobs = await Promise.all(missing.map((address, at) => download(address, (got, whole) => {
    sizes[at] = [got, whole];
    tell("downloading", { got: sizes.reduce((sum, one) => sum + one[0], 0), whole: sizes.every(one => one[1]) ? sizes.reduce((sum, one) => sum + one[1], 0) : 0 });
  })));
  times.download = performance.now() - from;
  times.size = blobs.reduce((sum, blob) => sum + blob.size, 0);
  tell("starting");
  from = performance.now();
  const fresh = await Promise.all(missing.map((address, at) => checked(address, blobs[at])));
  missing.forEach((address, at) => { bytes[addresses.indexOf(address)] = fresh[at]; });
  try {
    await Promise.all(missing.map((address, at) => cache.put(address, new Response(fresh[at]))));
    // An older copy of a file goes. (Only of these: the speed test uses fewer of them than Bob does)
    const mine = missing.map(address => new URL(address, self.location.href));
    for (const request of await cache.keys()) if (mine.some(one => one.pathname === new URL(request.url).pathname && one.href !== request.url)) await cache.delete(request);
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

// A sentence's meaning, two ways: 384 numbers each, their length 1. first is its first piece's, which the model learned to
// pick tools by; middle is the middle of every piece's, which Reader.js starts from
async function meaningOf(text, { ort, session, words }) {
  const ids = pieces(text, words);
  const row = (values) => new ort.Tensor("int64", BigInt64Array.from(values, BigInt), [1, ids.length]);
  const { last_hidden_state: hidden } = await session.run({ input_ids: row(ids), attention_mask: row(ids.map(() => 1)), token_type_ids: row(ids.map(() => 0)) });
  const size = hidden.dims[2], middle = new Float32Array(size);
  for (let at = 0; at < ids.length * size; at++) middle[at % size] += hidden.data[at];
  const whole = (numbers) => { const length = Math.hypot(...numbers); return numbers.map(value => value / length); };
  return { first: whole(hidden.data.slice(0, size)), middle: whole(middle) };
}

// Bob, ready to be asked: { meaning(text), know, hear, read, follow, teach, and meant (Matcher.js's conversation), pages(question), and
// place(question, page) }, or nothing when WebAssembly may not run
async function start({ files, index }, times) {
  const began = performance.now();
  if (!await canRun()) return say("blocked");
  // (The points and the layer mean nothing beside another model than the one they were made with)
  if (index && new URL(files.model, self.location.href).searchParams.get("v") !== index.matching.model) throw new Error("Bob's index was made with another model");
  const [model, list, runtime, points, layer] = await load([files.model, files.words, files.runtime, ...(index ? [files.points, files.layer] : [])], times);
  say("starting");
  const from = performance.now();
  const [ort, tools, finders, ears] = await Promise.all([import(files.engine), index && import(files.matcher), index && import(files.details), index && import(files.listener)]);
  ort.env.wasm.numThreads = 1; // The site isn't cross-origin isolated, so there's one thread
  ort.env.wasm.wasmBinary = runtime;
  ort.env.logLevel = "error";
  const session = await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ["wasm"] });
  const words = new Map(new TextDecoder().decode(list).split("\n").map((piece, at) => [piece, at]));
  // (The last one's are kept: a question is often heard, and then read)
  let last = {};
  const both = async (text) => (last.text === text ? last : last = { text, ...await meaningOf(text, { ort, session, words }) });
  const meaning = async (text) => (await both(text)).first, middle = async (text) => (await both(text)).middle, isWord = (word) => words.has(word);
  times.start = performance.now() - from;
  times.ready = performance.now() - began;
  return { meaning, ...(index && tools.conversation(finders, ears, { index, points: new Int8Array(points), layer: new Float32Array(layer), isWord, meaning })), ...(index && reading(files, tools, finders, ears, middle)) };
}

// Finding what the pages say, once its files are here (they're fetched the first time something is read)
function reading(files, tools, finders, ears, middle) {
  let ready = null;
  async function open() {
    const [passages, rows, layer] = await load([files.passages, files.meanings, files.reading], {}, () => say("fetching"));
    const { reader } = await import(files.reader);
    return reader(JSON.parse(new TextDecoder().decode(passages)), { rows: new Int8Array(rows), layer }, tools);
  }
  async function opened(question) {
    const reads = await (ready ||= open()).catch(error => { ready = null; throw error; });
    const asked = ears.listen(finders.clean(question)).ask;
    return { reads, asked, from: reads.meaning(await middle(asked)) };
  }
  async function read(question) {
    const { reads, asked, from } = await opened(question);
    return { ...reads.ask(asked, from), word: reads.word(asked) };
  }
  async function place(question, page) {
    const { reads, asked, from } = await opened(question);
    return { places: reads.place(asked, from, page) };
  }
  return { pages: read, place };
}

// The speed test: each sentence read and timed
async function measure(bob, sentences, times) {
  const each = [], meanings = [];
  for (const sentence of sentences) {
    const from = performance.now();
    meanings.push(await bob.meaning(sentence));
    each.push(performance.now() - from);
    say("answering", { done: each.length, whole: sentences.length });
  }
  times.first = each[0];
  const sorted = each.slice(1).sort((a, b) => a - b);
  times.usual = sorted[Math.floor(sorted.length / 2)];
  times.slowest = sorted[sorted.length - 1];
  say("finished", { times, meanings });
}

let bob = null; // Once he's ready

async function begin(data) {
  const times = {};
  bob = await start(data, times);
  if (bob && data.sentences) await measure(bob, data.sentences, times);
  else if (bob) say("ready", { times });
}

async function answer({ id, question, before, budget, lessons, details, ways, follow, last, way, mean, read, place, page }) {
  if (!bob) return; // (He couldn't start, and the page was told)
  if (budget) return bob.know(budget);
  if (lessons) return bob.teach(lessons);
  const from = performance.now(), tell = (kind, more) => say(kind, { id, ...more, took: performance.now() - from });
  if (question !== undefined) return tell("heard", await bob.hear(question, before));
  if (details !== undefined) return tell("detailed", { details: bob.read(details, ways) });
  if (follow !== undefined) return tell("followed", bob.follow(last, follow, way));
  if (mean !== undefined) return tell("meant", { meaning: await bob.meant(mean) });
  try {
    if (read !== undefined) tell("read", await bob.pages(read));
    else tell("placed", await bob.place(place, page));
  } catch (error) {
    say("unread", { id, why: String(error?.message || error) });
  }
}

// One message at a time, in the order they came, so a question sent early waits for him
let turn = Promise.resolve();
self.onmessage = ({ data }) => {
  turn = turn.then(() => data.files ? begin(data) : answer(data)).catch(error => say("failed", { why: String(error?.message || error) }));
};
