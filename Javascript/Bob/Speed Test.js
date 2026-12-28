// Ask Bob's speed test (/bob-test.html): how long his sentence model takes to download, start, and read a question on this
// device. No page links to it, and it isn't Bob: nobody's budget is read, and the times aren't sent anywhere. The work is done in Worker.js.
// The last two runs' times (the one that downloaded, and the last one that didn't) are kept with his files, so both show
// at once, and Remove The Download takes them too.

const KEPT = "prismal-bob"; // Worker.js's
const TIMES = "prismal-bob-test"; // The times' own Cache Storage, since Worker.js clears out what it doesn't know
const SPOT = "/bob-test-times";

// Made-up questions, long and short, asked in this order
const SENTENCES = [
  "how much did I spend on groceries last month", "rent", "when is my next paycheck", "can I afford a new laptop that costs $900 before the 15th",
  "show me every entry with the word gas in it", "what's my balance", "how do I add a recurring entry that repeats every two weeks",
  "whats the lowest my bank gets this month", "electric bill", "compare what I spent on eating out in June and July", "help",
  "if I put away 50 dollars a week how long until I have 2000", "how do I change the theme", "did I pay the water bill yet",
  "I want to pay off my credit card, it has 3200 on it at 22 percent and I can pay 150 a month, when is it gone",
  "biggest expenses this year", "where do I turn on reminders", "how many paychecks do I get in October", "move money to savings",
  "what counts as a need and what counts as a want", "subscriptions", "why is my balance lower than my bank says it is",
  "how much of my pay goes to taxes", "add coffee for 4.50", "what bills are coming up before friday",
  "is it better to pay extra on the car loan or put the money in savings", "how do I share a budget with my husband or wife",
  "undo that", "how much have I put toward my vacation goal so far", "whats the standard deduction for a married couple",
  "show me last tuesday", "can you make a grocery list from the meals I planned for next week", "thanks",
  "how do I print my calendar", "average spent on gas per month since march", "what is a 1099",
  "how much would a 25000 dollar car loan cost each month over 60 months at 6.5 percent", "delete an entry",
  "what does the glow behind a day mean", "how much is left to spend until payday after all of the bills are paid"
];

const page = document.getElementById("bobTest");
const button = (id) => document.getElementById(id);
const status = document.getElementById("testStatus"), bar = document.getElementById("testProgress"), table = document.getElementById("testTimes");
let running = false;

const seconds = (ms) => ms === undefined ? "" : ms < 100 ? `${ms.toFixed(ms < 10 ? 1 : 0)} ms` : `${(ms / 1000).toFixed(2)} s`;
const ROWS = [
  ["Download", (run) => run.download === undefined ? "Not needed" : `${seconds(run.download)} (${(run.size / 1e6).toFixed(1)} MB)`],
  ["Check and unpack it", (run) => run.unpack === undefined ? "Not needed" : seconds(run.unpack)],
  ["Read it from this device", (run) => run.read === undefined ? "Not needed" : seconds(run.read)],
  ["Get Bob ready", (run) => seconds(run.start)],
  ["From Start until he's ready", (run) => seconds(run.ready)],
  ["The first question", (run) => seconds(run.first)],
  ["A usual question", (run) => seconds(run.usual)],
  ["The slowest question", (run) => seconds(run.slowest)],
  ["The page's longest pause", (run) => seconds(run.pause)],
  ["Same answers as our computer", (run) => run.same ? "Yes" : "No"]
];

// ---- The times kept ----

// The runs' times, as { first, later }: the one that downloaded, and the last one that didn't
async function readTimes() {
  try {
    const kept = await (await caches.open(TIMES)).match(SPOT);
    return kept ? await kept.json() : {};
  } catch {
    return {};
  }
}

// (A private window may refuse: the times still show until the page is closed)
async function keepTimes(runs) {
  try {
    await (await caches.open(TIMES)).put(SPOT, new Response(JSON.stringify(runs)));
  } catch {}
}

// What the device says it is, for reading the times beside another's
const device = () => `${navigator.userAgent} (${navigator.hardwareConcurrency || "?"} cores, ${screen.width} x ${screen.height})`;

// The table, a column for each run, and the buttons that only matter once there is one
let shown = {};
function showTimes(runs) {
  shown = runs;
  const some = Boolean(runs.first || runs.later);
  table.hidden = !some;
  for (const id of ["copyTimes", "removeDownload"]) button(id).hidden = !some;
  if (!some) return;
  table.tBodies[0].replaceChildren(...ROWS.map(([name, of]) => {
    const row = document.createElement("tr"), head = document.createElement("th");
    head.scope = "row";
    head.textContent = name;
    row.append(head, ...[runs.first, runs.later].map(run => {
      const cell = document.createElement("td");
      cell.textContent = run ? of(run) : "Not yet";
      return cell;
    }));
    return row;
  }));
  document.getElementById("testDevice").textContent = device();
}

// ---- A run ----

// The page's longest pause while Bob works: the longest time between two frames
function watchFrames() {
  let last = performance.now(), longest = 0, on = true;
  const next = () => {
    const now = performance.now();
    // (A page that isn't showing gets no frames)
    if (!document.hidden) longest = Math.max(longest, now - last);
    last = now;
    if (on) requestAnimationFrame(next);
  };
  document.addEventListener("visibilitychange", () => { last = performance.now(); });
  requestAnimationFrame(next);
  return () => {
    on = false;
    return longest;
  };
}

// The first sentences' meanings as our computer had them (data-meanings: 384 signed bytes each), against this device's:
// how close the furthest pair is, 1 being the same
function likeOurs(meanings) {
  const bytes = Int8Array.from(atob(page.dataset.meanings), letter => letter.charCodeAt(0));
  const size = meanings[0].length;
  let least = 1;
  for (let at = 0; at * size < bytes.length; at++) {
    const ours = bytes.subarray(at * size, (at + 1) * size), length = Math.hypot(...ours);
    least = Math.min(least, meanings[at].reduce((sum, value, spot) => sum + value * ours[spot] / length, 0));
  }
  return least;
}

// One worker's run, start to finish: its last message
function runWorker() {
  return new Promise((done) => {
    const { worker: address, model, words, engine, runtime } = page.dataset;
    const worker = new Worker(address, { type: "module" });
    const end = (message) => {
      worker.terminate();
      done(message);
    };
    worker.onerror = (event) => {
      event.preventDefault();
      end({ kind: "failed", why: event.message || "Bob's file didn't load" });
    };
    worker.onmessage = ({ data }) => {
      if (data.kind === "downloading") {
        const mb = (bytes) => (bytes / 1e6).toFixed(1);
        status.textContent = data.whole ? `Downloading: ${mb(data.got)} of ${mb(data.whole)} MB` : `Downloading: ${mb(data.got)} MB`;
        if (data.whole) bar.value = 0.8 * data.got / data.whole;
      } else if (data.kind === "starting") {
        status.textContent = "Getting Bob ready...";
        bar.value = 0.85;
      } else if (data.kind === "answering") {
        if (data.done === 1) status.textContent = `Reading ${data.whole} made-up questions...`;
        bar.value = 0.9 + 0.1 * data.done / data.whole;
      } else end(data);
    };
    worker.postMessage({ files: { model, words, engine, runtime }, sentences: SENTENCES });
  });
}

// Start: one run, its times shown and kept, and what to do next
async function run() {
  if (running) return;
  if (!window.DecompressionStream || !window.Worker || !window.WebAssembly) {
    status.textContent = "This browser is too old to run Bob. Update it, then try again.";
    return;
  }
  running = true;
  button("startTest").disabled = button("removeDownload").disabled = true;
  bar.hidden = false;
  bar.value = 0;
  status.textContent = "Starting...";
  const frames = watchFrames();
  let result = await runWorker();
  if (result.kind === "blocked") {
    // The browser may have kept the worker's file from before its policy changed: get it again, once
    await fetch(page.dataset.worker, { cache: "reload" }).catch(() => {});
    result = await runWorker();
  }
  const pause = frames();
  if (result.kind === "finished") {
    const times = { ...result.times, pause, same: likeOurs(result.meanings) > 0.999 };
    const runs = times.download === undefined ? { ...shown, later: times } : { first: times };
    showTimes(runs);
    await keepTimes(runs);
    if (times.kept === false) status.textContent = "Done, but this browser didn't keep the download (a private window, or no room). Take a screenshot: that's all.";
    else if (runs.later) status.textContent = "Done, both times. Take a screenshot of the table and send it: that's all.";
    else status.textContent = "Done, the first time. Now close the browser all the way, open this page again, and tap Start once more.";
  } else if (result.kind === "blocked") status.textContent = "The site's security settings don't let Bob run yet, so nothing was downloaded.";
  else status.textContent = `It stopped: ${result.why}. Check the connection, then tap Start to try again.`;
  bar.hidden = true;
  button("startTest").disabled = button("removeDownload").disabled = false;
  running = false;
}

// ---- The buttons ----

button("startTest").addEventListener("click", run);
button("copyTimes").addEventListener("click", async () => {
  const lines = ROWS.map(([name, of]) => `${name}: ${[shown.first, shown.later].map(run => run ? of(run) : "Not yet").join(" | ")}`);
  try {
    await navigator.clipboard.writeText(["Ask Bob Speed Test (the first time | after that)", ...lines, device()].join("\n"));
    status.textContent = "Copied.";
  } catch {
    status.textContent = "This browser didn't allow copying. A screenshot works too.";
  }
});
button("removeDownload").addEventListener("click", async () => {
  await Promise.all([KEPT, TIMES].map(name => caches.delete(name)));
  showTimes({});
  status.textContent = "Bob's files and these times are off this device.";
  button("startTest").focus();
});

readTimes().then(runs => {
  if (running) return;
  showTimes(runs);
  if (runs.first && !runs.later) status.textContent = "Now tap Start once more, to time Bob from what's kept on this device.";
});
