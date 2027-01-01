// Scan: groceries into the Kitchen's Pantry by their barcodes, one after another (the Kitchen tab's Scan button). The camera
// stays open: a code it knows (a food's in Your Foods) puts that food in the Pantry at once, with a ding, and it goes in
// the list under the camera, where its count, amount, and expiration day can be changed. A code it doesn't know is asked
// about in the same window: one of Your Foods, or a new one, kept for next time.
//   - camera: the picture, what it's doing or why it can't, and the codes it reads (also in a food's window, to give it one)
//   - Scan/Worker.js reads the pictures, Barcodes.js the numbers, and Kitchen.js makes the changes (scanned)
//   - The number can be typed instead, and a scanner that types (USB or Bluetooth) works the same way
// The pictures stay on the device: each is read, then gone.

window.Scan = (() => {
  "use strict";

  const WORKER = "/Javascript/Scan/Worker.js";
  const FILES = { reader: "/vendor/zxing/zxing-reader.min.js", engine: "/vendor/zxing/zxing-reader.wasm" };
  const LONGEST_SIDE = 1280;    // A picture is read at most this many pixels wide or tall
  const SHARP = { width: { ideal: 3840 }, height: { ideal: 2160 } }; // Sharp enough for small stripes held well back
  const CLOSER = [3, 1, 2];     // How much larger than life the picture can show things: most phones can't focus nearer than
                                // about 8 inches, and this much larger, a barcode fills the picture from there
  const LENS_KEY = "prismal_scan_lens"; // The camera and how much closer, as last picked on this device: { label, closer }
  const LOOK_EVERY_MS = 70;     // The least time from one picture to the next
  const LOOK_LIMIT_MS = 5000;   // A picture that takes longer than this is given up on
  const START_LIMIT_MS = 20000; // The camera (once it's allowed) and the reader have this long to start
  const TELL_LIMIT_MS = 1500;   // and to do what it's told, before it's on anyway
  const STRIPES_TWICE = 2;      // Stripes have to read the same this many times (square codes check themselves)
  const AWAY_MS = 1200;         // A code counts again once it's been out of sight this long,
  const AWAY_LOOKS = 7;         // and in this many pictures: there can be six ways to look (picture), and what only one of them
                                // reads doesn't count again while it's held still
  const HINT_MS = 8000;         // With no code this long, the picture says what to try
  const IDLE_MS = 120000;       // With no code this long, the camera rests
  const TOGETHER_MS = 1500;     // Scans go in the Pantry at most this often: the ones in between go in together
  const SHOWN_FIRST_MS = 40;    // and never before the list has shown them (a full Kitchen takes a moment to change)
  const SQUARE = /^(DataMatrix|QRCode|DataBar)/; // The kinds of code that check themselves

  const el = (tag, className = "", text = "") => BudgetUI.element(tag, className, text);
  const own = (node) => BudgetUI.noTranslate(node);
  const button = (label, kind, onClick) => {
    const made = el("button", `budgetButton ${kind}`.trim(), label);
    made.type = "button";
    made.addEventListener("click", onClick);
    return made;
  };

  // =====================================================================
  // #region THE READER AND THE CAMERA
  // =====================================================================

  // The reader, in its worker: ready resolves to "" (or "blocked" or "failed"), and look(picture) to the codes in it
  function startReader() {
    const worker = new Worker(window.assetUrl(WORKER));
    let last = 0, waiting = null;
    const answer = (codes) => {
      const asked = waiting;
      waiting = null;
      if (!asked) return;
      clearTimeout(asked.timer);
      asked.done(codes);
    };
    const ready = new Promise((resolve) => {
      worker.addEventListener("message", ({ data }) => {
        if (data.kind === "read") {
          if (waiting && waiting.id === data.id) answer(data.codes);
        } else {
          resolve(data.kind === "ready" ? "" : data.kind);
        }
      });
      worker.addEventListener("error", () => {
        resolve("failed");
        answer([]);
      });
    });
    worker.postMessage({ files: { reader: window.assetUrl(FILES.reader), engine: window.assetUrl(FILES.engine) } });
    return {
      ready,
      look: ({ data, width, height }, even) => new Promise((done) => {
        waiting = { id: ++last, done, timer: setTimeout(() => answer([]), LOOK_LIMIT_MS) };
        worker.postMessage({ id: last, width, height, pixels: data.buffer, even }, [data.buffer]);
      }),
      stop() {
        worker.terminate();
        answer([]);
      }
    };
  }

  // Why there's no picture, in words. Each has a button that tries again.
  const WHY = {
    refused: "The camera isn't allowed for this site. Allow it in your browser's settings for prismalplanning.org, then tap Try Again. You can also type the number under the stripes.",
    missing: "There's no camera on this device. Type the number under the stripes instead.",
    busy: "Something else is using the camera. Close it, then tap Try Again.",
    old: "This browser can't use a camera here. Update it, or type the number under the stripes instead.",
    failed: "What reads the barcodes couldn't be downloaded. Check the connection, then tap Try Again.",
    blocked: "This browser didn't let the barcode reader run. Type the number under the stripes instead.",
    idle: "The camera is resting, since nothing was scanned for a while.",
    stopped: "The camera stopped."
  };
  const whyNot = (error) => ({ NotAllowedError: "refused", SecurityError: "refused", NotFoundError: "missing", OverconstrainedError: "missing", NotReadableError: "busy", AbortError: "busy" }[error && error.name] || "stopped");

  // While the camera's on, its window stays the way it was opened when the phone is turned. A phone that can keep the page from
  // turning is asked to (Android, from the Home Screen). On any other, the browser turns the page, so the window is turned
  // back: it covers the screen, and scrolls by itself. The phone's keyboard turns whatever the page does, so while a box is
  // typed in, the window goes along with the phone.
  // start(), stop(), and turned(): how far the window is turned back, in degrees (0, 90, 180, or 270). onTurn: it changed.
  function steady(box, onTurn) {
    const TYPED = "textarea, input:not([type=checkbox], [type=radio], [type=button])";
    const LEFT_MS = 400; // A box was left, maybe for a button: its tap is done before the window moves from under it
    let panel = null, opened = 0, turned = 0, locked = false, later = 0;
    // (Safari had only the first of these until iOS 16.4)
    const angle = () => (typeof window.orientation === "number" ? window.orientation : screen.orientation ? screen.orientation.angle : 0);

    function place() {
      if (!panel) return;
      const typing = panel.contains(document.activeElement) && document.activeElement.matches(TYPED);
      const zoomed = window.visualViewport && window.visualViewport.scale > 1.01;
      const next = typing || zoomed || panel.classList.contains("isUnder") ? 0 : (((angle() - opened) % 360) + 360) % 360;
      const down = turned ? panel.scrollTop : Math.max(0, -panel.getBoundingClientRect().top);
      const was = turned;
      turned = next;
      panel.classList.toggle("isHeld", turned !== 0);
      if (turned) {
        panel.dataset.held = turned;
        if (!was) panel.scrollTop = down;
      } else if (was) {
        delete panel.dataset.held;
        // (As far down it as it was)
        if (typing) document.activeElement.scrollIntoView({ block: "center" });
        else if (down) window.scrollBy(0, panel.getBoundingClientRect().top + down);
      }
      if (turned !== was) onTurn();
    }
    const soon = () => {
      clearTimeout(later);
      later = setTimeout(place, LEFT_MS);
    };
    const entered = ({ target }) => (target.matches(TYPED) ? place() : soon());

    return {
      turned: () => turned,
      start() {
        if (panel) return;
        panel = box.closest(".budgetPanel.floating");
        if (!panel) return;
        opened = angle();
        // (Most browsers say no, by a promise or right away)
        try {
          screen.orientation.lock(screen.orientation.type).then(() => {
            locked = true;
            if (!panel) screen.orientation.unlock();
          }, () => {});
        } catch {}
        window.addEventListener("orientationchange", place);
        window.addEventListener("resize", place);
        document.addEventListener("focusin", entered);
        document.addEventListener("focusout", soon);
      },
      stop() {
        if (!panel) return;
        window.removeEventListener("orientationchange", place);
        window.removeEventListener("resize", place);
        document.removeEventListener("focusin", entered);
        document.removeEventListener("focusout", soon);
        clearTimeout(later);
        if (locked) screen.orientation.unlock();
        locked = false;
        opened = angle();
        place();
        panel = null;
      }
    };
  }

  // The camera's picture, with the codes it reads told to onCode (what Barcodes.read gives), each once while it's in sight.
  // One read again with a day it didn't have (a package with stripes and a square code) is told to onDay. el: its box;
  // start() (the first time, from a tap), stop(), and rest(on): it keeps its picture, but reads nothing while it's on.
  function camera({ onCode, onDay = () => {} }) {
    const box = el("div", "scanView");
    box.tabIndex = -1; // (It takes the focus from Try Again, which goes once it's tapped)
    const video = el("video", "scanVideo");
    // (Without these, an iPhone opens the video over the whole screen, or doesn't play it)
    video.muted = true;
    video.playsInline = true;
    video.setAttribute("aria-label", "The camera's picture");
    const aim = el("div", "scanAim");
    aim.setAttribute("aria-hidden", "true");
    const note = el("div", "scanNote");
    note.setAttribute("role", "status");
    const words = el("p");
    const again = button("Try Again", "primary", () => start());
    note.append(words, again);
    const light = button("Light", "scanLight", () => setLight(light.getAttribute("aria-pressed") !== "true"));
    light.setAttribute("aria-pressed", "false");
    // (A phone's back has several lenses, and which one can focus this near is only known by trying)
    const swapLens = button("Next Camera", "scanLens", () => nextLens());
    const zoom = button("", "scanZoom", () => setCloser(CLOSER[(CLOSER.indexOf(closer) + 1) % CLOSER.length], true));
    const tools = el("div", "scanTools");
    tools.append(swapLens, zoom, light);
    light.hidden = swapLens.hidden = zoom.hidden = true;
    const hint = el("p", "scanHint");
    hint.setAttribute("role", "status");
    box.append(video, aim, hint, note, tools);

    const canvas = document.createElement("canvas");
    let turn = 0;           // Which start this is: what an earlier one was waiting for is dropped
    let stream = null, reader = null, wake = null;
    let resting = false;
    let asleep = false;     // Let go of because the page is hidden, until it's back
    let lastRead = 0, flash = 0;
    let lenses = [];        // The cameras on the back, once it's allowed: [{ id, label }]
    let lens = "";          // The one that's on (its label)
    let closer = CLOSER[0], cut = 1; // How much larger things are shown, and how much of that is cut from the picture here
    const hold = steady(box, () => frame());
    let told = {};          // What the camera was told to do (tell)
    let way = 0;            // Which way the next picture is looked at (picture)
    let seen = new Map();   // Each code in sight: { reads, told (onCode heard of it), day, away (ms), missed (pictures) }

    function say(text, retry = "") {
      words.textContent = text;
      if (!retry && document.activeElement === again) box.focus({ preventScroll: true });
      again.textContent = retry || "Try Again";
      again.hidden = !retry;
      note.hidden = !text;
    }
    say("");

    function letGo() {
      turn++;
      for (const track of stream ? stream.getTracks() : []) track.stop();
      stream = null;
      video.srcObject = null;
      reader?.stop();
      reader = null;
      wake?.release().catch(() => {});
      wake = null;
      told = {};
      if (tools.contains(document.activeElement)) box.focus({ preventScroll: true });
      light.hidden = swapLens.hidden = zoom.hidden = true;
      hint.textContent = "";
      box.classList.remove("isOn");
    }

    // ---------- Which camera, and how close ----------
    function kept() {
      try { return JSON.parse(localStorage.getItem(LENS_KEY) || "null") || {}; } catch { return {}; }
    }
    function keep(more) {
      try { localStorage.setItem(LENS_KEY, JSON.stringify({ ...kept(), ...more })); } catch {}
    }

    const ask = (which) => navigator.mediaDevices.getUserMedia({ audio: false, video: { ...which, ...SHARP } });

    // The camera told to focus by itself, zoom, or light up: all of it every time, since one forgets what it isn't told again
    async function tell(more) {
      const [track] = stream.getVideoTracks(), before = told;
      told = { ...told, ...more };
      try {
        await track.applyConstraints({ advanced: [told] });
      } catch (error) {
        told = before;
        throw error;
      }
    }

    // The cameras on the back (they have names only once the camera's allowed). A name is in the device's own language, so
    // what a camera says of itself goes first.
    async function backLenses() {
      let all = [];
      try { all = await navigator.mediaDevices.enumerateDevices(); } catch {}
      return all.filter(one => one.kind === "videoinput" && one.deviceId).map((one) => {
        let can = {};
        try { can = one.getCapabilities ? one.getCapabilities() : {}; } catch {}
        const faces = can.facingMode || [];
        const back = faces.length ? faces.includes("environment") : !/front|user|selfie|face ?time/i.test(one.label);
        return { id: one.deviceId, label: one.label, back };
      }).filter(one => one.back);
    }

    // The one most likely to focus this near, by its name, or null when their names don't say. An iPhone's are the ones that
    // change lens by themselves as something comes near. Android numbers its cameras, and 0 is the main one; the browser may
    // give another first, like a wide one that can't focus at all.
    function likeliest() {
      const itself = lenses.find(one => /triple/i.test(one.label)) || lenses.find(one => /dual wide/i.test(one.label));
      const number = (one) => Number((/(\d+), facing back/i.exec(one.label) || [])[1]);
      return itself || lenses.filter(one => number(one) >= 0).sort((a, b) => number(a) - number(b))[0] || null;
    }

    // Whether the camera that's on can focus by itself, or doesn't say
    function focuses(track) {
      const { focusMode } = track.getCapabilities ? track.getCapabilities() : {};
      return !focusMode || focusMode.includes("continuous");
    }

    // The camera to scan with, on: the one picked before, the likeliest, or the first that can focus. MINE: this start.
    async function openBest(mine) {
      const back = { facingMode: { ideal: "environment" } }, known = lenses.find(one => one.label === kept().label);
      // (Just let go of, some take a moment before the next can be on)
      const only = async ({ id }) => {
        const its = { deviceId: { exact: id } };
        try {
          return await ask(its);
        } catch (error) {
          if (whyNot(error) === "refused") throw error;
          await new Promise(resolve => setTimeout(resolve, 400));
          if (mine !== turn) throw error;
        }
        return ask(its).catch(() => ask(back));
      };
      if (known) return only(known);
      let got = await ask(back);
      const now = () => got.getVideoTracks()[0];
      if (mine !== turn) return got;
      lenses = await backLenses();
      // (A phone has one on at a time, so each is let go of before the next)
      const change = async (to) => {
        now().stop();
        got = await only(to);
      };
      const picked = lenses.find(one => one.label === kept().label), first = picked || likeliest();
      if (mine === turn && first && first.label !== now().label) await change(first);
      if (picked) return got;
      const tried = new Set([now().label]);
      while (mine === turn && !focuses(now())) {
        const next = lenses.find(one => !tried.has(one.label));
        if (!next) break;
        tried.add(next.label);
        await change(next);
      }
      return got;
    }

    async function nextLens() {
      const at = lenses.findIndex(one => one.label === lens);
      const next = lenses[(at + 1) % lenses.length];
      if (!next) return;
      keep({ label: next.label });
      await start();
      if (document.activeElement === box) swapLens.focus({ preventScroll: true });
    }

    // Things shown this much larger: by the camera itself when its picture isn't a very large one (it has more to give), and
    // otherwise by cutting out the middle
    async function setCloser(times, picked = false) {
      closer = times;
      if (picked) keep({ closer });
      zoom.textContent = `${closer}×`;
      zoom.setAttribute("aria-label", `Closer: ${closer} times`);
      const [track] = stream ? stream.getVideoTracks() : [];
      const can = track && track.getCapabilities ? track.getCapabilities() : {};
      cut = closer;
      if (can.zoom && can.zoom.max > 1) {
        const large = Math.max(video.videoWidth, video.videoHeight) >= 3000;
        const least = Math.max(1, can.zoom.min || 1);
        const itself = large ? least : Math.min(can.zoom.max, least * closer);
        try {
          await tell({ zoom: itself });
          cut = Math.max(1, closer / (itself / least));
        } catch {}
      }
      frame();
    }

    // The picture in its box: that much larger, and upright when the window is turned back (the browser turns the camera's
    // picture with the page)
    function frame() {
      const turned = hold.turned(), side = turned % 180 !== 0;
      box.classList.toggle("isSideways", side);
      video.style.width = side ? `${box.clientHeight}px` : "";
      video.style.height = side ? `${box.clientWidth}px` : "";
      video.style.transform = [side && "translate(-50%, -50%)", turned && `rotate(${turned}deg)`, cut > 1 && `scale(${cut})`].filter(Boolean).join(" ");
    }
    if (typeof ResizeObserver === "function") new ResizeObserver(() => { if (hold.turned()) frame(); }).observe(box);

    // No picture, and why (one of WHY's). (With no camera to hold up to anything, the window's a window like any other)
    function off(why) {
      letGo();
      if (why !== "idle" && why !== "stopped") hold.stop();
      say(WHY[why], why === "missing" || why === "old" || why === "blocked" ? "" : why === "idle" ? "Go On" : "Try Again");
    }

    async function start() {
      letGo();
      const mine = turn;
      asleep = false;
      seen = new Map();
      document.addEventListener("visibilitychange", shown);
      hold.start();
      say("Starting the camera...");
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return off("old");
      if (typeof Worker !== "function" || typeof WebAssembly !== "object") return off("old");
      try {
        reader = startReader();
      } catch {
        return off("blocked");
      }
      const readerReady = reader.ready;
      let got;
      try {
        got = await openBest(mine);
      } catch (error) {
        if (mine === turn) off(whyNot(error));
        return;
      }
      // (Closed, or started over, while the browser was asking)
      if (mine !== turn) return got.getTracks().forEach(track => track.stop());
      stream = got;
      const [track] = stream.getVideoTracks();
      lens = track.label;
      video.srcObject = stream;
      video.play().catch(() => {});
      const can = track.getCapabilities ? track.getCapabilities() : {};
      if (can.focusMode && can.focusMode.includes("continuous")) tell({ focusMode: "continuous" }).catch(() => {});
      light.hidden = !can.torch;
      light.setAttribute("aria-pressed", "false");
      if (navigator.wakeLock) navigator.wakeLock.request("screen").then((lock) => { if (mine === turn) wake = lock; else lock.release(); }).catch(() => {});

      const late = new Promise(resolve => setTimeout(resolve, START_LIMIT_MS, "failed"));
      const wrong = await Promise.race([readerReady, late]);
      if (mine !== turn) return;
      if (wrong) return off(wrong);
      lastRead = performance.now();
      const deadline = lastRead + START_LIMIT_MS;
      while (mine === turn && video.readyState < 2) {
        if (performance.now() > deadline) return off("stopped");
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      if (mine !== turn) return;
      // (One that never answers what it's told still shows its picture)
      await Promise.race([setCloser(CLOSER.includes(kept().closer) ? kept().closer : CLOSER[0]), new Promise(resolve => setTimeout(resolve, TELL_LIMIT_MS))]);
      if (mine !== turn) return;
      zoom.hidden = false;
      swapLens.hidden = lenses.length < 2;
      box.classList.add("isOn");
      say("");
      watch(mine);
    }

    function stop() {
      asleep = false;
      document.removeEventListener("visibilitychange", shown);
      clearTimeout(flash);
      letGo();
      hold.stop();
      say("");
    }

    function setLight(on) {
      if (!stream) return;
      tell({ torch: on }).then(() => light.setAttribute("aria-pressed", String(on))).catch(() => { light.hidden = true; });
    }

    // What to look at next, or null when there's no picture yet: { shot, even, size }. The first way is the part that shows in
    // the box (the picture's cut to fit). While nothing's found, the next ones are its middle, when the camera has it sharper
    // than that part can be read (a package held far off), or more than what shows (one held near), and then each again
    // with its light made even. size: how many times wider than the part that shows it is.
    function picture() {
      const { videoWidth: wide, videoHeight: tall } = video;
      const side = hold.turned() % 180 !== 0, across = side ? box.clientHeight : box.clientWidth, down = side ? box.clientWidth : box.clientHeight;
      if (!wide || !tall || !across || !down) return null;
      const scale = Math.max(across / wide, down / tall);
      const shown = { width: Math.min(wide, across / scale) / cut, height: Math.min(tall, down / scale) / cut };
      const sharper = Math.max(shown.width, shown.height) / LONGEST_SIDE;
      const sizes = [1, ...(sharper > 1.3 ? [1 / sharper] : []), ...(cut > 1 ? [cut] : [])];
      const size = sizes[way % sizes.length], even = Math.floor(way / sizes.length) % 2 === 1;
      const part = { width: shown.width * size, height: shown.height * size };
      const less = Math.min(1, LONGEST_SIDE / Math.max(part.width, part.height));
      canvas.width = Math.max(1, Math.round(part.width * less));
      canvas.height = Math.max(1, Math.round(part.height * less));
      const pen = canvas.getContext("2d", { willReadFrequently: true });
      pen.drawImage(video, (wide - part.width) / 2, (tall - part.height) / 2, part.width, part.height, 0, 0, canvas.width, canvas.height);
      return { shot: pen.getImageData(0, 0, canvas.width, canvas.height), even, size };
    }

    // Read one picture after another, until the camera's let go of
    async function watch(mine) {
      let before = performance.now();
      while (mine === turn) {
        if (!box.isConnected) return stop();
        // (Taken by something else, like a call. Not every browser says so by itself)
        if (stream.getVideoTracks()[0].readyState === "ended") return off("stopped");
        const from = performance.now();
        const next = resting ? null : picture();
        if (next) {
          const { width, height } = next.shot;
          const found = await reader.look(next.shot, next.even);
          if (mine !== turn) return;
          // (What doesn't show isn't being scanned, even when it was looked at)
          const reach = Math.max(1, next.size);
          const codes = found.filter(({ at }) => Math.abs(at[0] / width - 0.5) * reach <= 0.5 && Math.abs(at[1] / height - 0.5) * reach <= 0.5);
          if (codes.length === 0) way++;
          if (!resting) hear(codes, width, height, Math.min(250, performance.now() - before));
        }
        before = performance.now();
        if (resting) lastRead = before;
        else if (before - lastRead > IDLE_MS) return off("idle");
        const tip = before - lastRead < HINT_MS ? "" : `Not reading? Hold it 8 to 10 inches away, ${swapLens.hidden ? "until its stripes look sharp" : "or tap Next Camera"}.`;
        if (hint.textContent !== tip) hint.textContent = tip;
        await new Promise(resolve => setTimeout(resolve, Math.max(10, LOOK_EVERY_MS - (before - from))));
      }
    }

    // The codes in one picture (gone: how long since the one before it). The one nearest the middle is the one being
    // scanned; any others only stay in sight, so what's beside it on the counter doesn't count.
    function hear(codes, width, height, gone) {
      const now = new Map();
      for (const { text, format, at } of codes) {
        const read = Barcodes.read(text, format);
        if (!read) continue;
        const far = Math.hypot(at[0] - width / 2, at[1] - height / 2);
        const its = now.get(read.code);
        // (Stripes and a square code on one package say the same product: what either adds is kept)
        const sure = SQUARE.test(format);
        now.set(read.code, !its ? { read, far, sure } : {
          read: { ...its.read, day: its.read.day || read.day, ...(its.read.amount ? {} : { amount: read.amount, unit: read.unit }) },
          far: Math.min(its.far, far),
          sure: its.sure || sure
        });
      }
      for (const [code, one] of seen) {
        if (now.has(code)) continue;
        one.away += gone;
        one.missed++;
        if (one.away >= AWAY_MS && one.missed >= AWAY_LOOKS) seen.delete(code);
      }
      if (now.size === 0) return;
      lastRead = performance.now();
      const [nearest] = [...now].sort((a, b) => a[1].far - b[1].far)[0];
      for (const [code, { read, sure }] of now) {
        if (!seen.has(code)) seen.set(code, { reads: 0, told: false, day: null });
        const one = seen.get(code);
        one.away = one.missed = 0;
        if (code !== nearest) continue;
        one.reads++;
        if (one.told) {
          if (read.day && !one.day) {
            one.day = read.day;
            onDay(read);
          }
        } else if (sure || one.reads >= STRIPES_TWICE) {
          one.told = true;
          one.day = read.day;
          way = 0; // (A square code beside it, which may have its day, is read best as it is)
          onCode(read);
        }
      }
    }

    // A code was taken: the box lights up for a moment
    function taken() {
      clearTimeout(flash);
      box.classList.add("isRead");
      flash = setTimeout(() => box.classList.remove("isRead"), 350);
    }

    // The page was hidden or shown: the camera is let go of, and started again (unless it had stopped by itself)
    function shown() {
      if (!box.isConnected) return stop();
      if (document.visibilityState === "hidden") {
        if (!stream && !reader) return;
        letGo();
        asleep = true;
        say("Starting the camera...");
      } else if (asleep) {
        start();
      }
    }

    return { el: box, start, stop, taken, rest(on) { resting = on; box.classList.toggle("isResting", on); } };
  }

  //#endregion

  // =====================================================================
  // #region SCANNING INTO THE PANTRY
  // =====================================================================

  const dayText = (day) => (day ? formatToMMDDYYYY(day) : "");

  // A box to type a number in, for when there's no camera (and for a scanner that types it, then Enter). onCode hears what
  // Barcodes.typed gives, and gives back words when it can't take one; what's wrong shows under it. hint: the words in the
  // empty box.
  function numberBox(label, onCode, hint = "The number under the stripes") {
    const field = BudgetUI.textField({ label, placeholder: hint, maxLength: 200 });
    const box = own(field.input);
    box.inputMode = "numeric";
    const wrong = el("p", "panelHint scanWrong");
    wrong.setAttribute("role", "alert");
    wrong.hidden = true;
    const row = el("div", "scanTyped");
    const add = button("Add", "", () => use());
    box.replaceWith(row);
    row.append(box, add);
    field.el.append(wrong);
    const say = (words) => {
      wrong.textContent = words;
      wrong.hidden = !words;
    };
    // Take what's typed (nothing typed is fine too). Gives back whether nothing's wrong with it.
    function use() {
      if (!box.value.trim()) return true;
      const read = Barcodes.typed(box.value);
      const problem = read.error || onCode(read) || "";
      say(problem);
      if (!problem) box.value = "";
      return !problem;
    }
    box.addEventListener("input", () => say(""));
    return { el: field.el, box, use, say };
  }

  // The window that scans. Everything it takes is saved as it goes, so closing it is all there is to finishing.
  function open(origin) {
    // (Someone who can only look at the budget isn't asked for their camera)
    if (budgetViewOnly()) return BudgetUI.showToast(VIEW_ONLY_WORDS, true);
    let view = null;
    const made = [];    // The Pantry rows these scans made (Kitchen.js scanned)
    // The list's lines: { code, name, label, unit, wants: { count, each (how much is in one), expires (MM/DD/YYYY, or "") }, has
    // (the same, as the Pantry was last told), alone (never joined by another), isNew (its barcode was just answered, and
    // isn't kept yet), and its parts on the page }
    const lines = [];
    BudgetUI.openPanel({
      origin,
      size: "large",
      title: "Scan Groceries",
      help: "scan",
      build(form, panel) {
        panel.panel.classList.add("kitchenPanel", "scanPanel");
        view = camera({ onCode: take, onDay: dayFor });
        const typed = numberBox("Or type the number", take);
        const asking = el("section", "scanAsk");
        asking.hidden = true;
        const heard = el("p", "srOnly");
        heard.setAttribute("role", "status");
        const heading = el("h3", "scanListHead", "Scanned");
        const list = own(el("ul", "scanList"));
        const empty = el("p", "panelHint", "Hold a barcode 8 to 10 inches from the camera. Each one goes in the Pantry as it dings, and a new one is asked about once.");
        form.append(view.el, typed.el, asking, heading, empty, list, heard, BudgetUI.buttonRow([{ label: "Done", kind: "primary", onClick: () => panel.close() }]));
        // (Enter in any of its boxes: the question's, while there is one, or the number typed)
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          if (asking.hidden) typed.use();
          else asking.save();
        });

        // A scanner that types works wherever the focus is: it types far faster than anyone, and ends with Enter
        let keys = "", lastKey = 0;
        panel.panel.addEventListener("keydown", (event) => {
          if (event.target.matches("input, textarea, select")) return;
          if (event.timeStamp - lastKey > 100) keys = "";
          lastKey = event.timeStamp;
          if (event.key === "Enter" && keys.length >= 8) {
            event.preventDefault();
            if (asking.hidden) {
              typed.box.value = keys;
              typed.use();
            } else {
              asking.say("Add this one first, or tap Skip. Then scan the next one again.");
              window.Sounds?.play("shatter");
            }
            keys = "";
          } else if (event.key.length === 1) {
            keys += event.key;
          }
        });

        // What couldn't go in: refused: [[its line, why]]. (Said over the page when this window's gone)
        function failed(refused) {
          const names = refused.slice(0, 3).map(([line]) => wordsOf(line)).join(", "), more = refused.length - 3;
          const words = `${names}${more > 0 ? `, and ${more} more` : ""} couldn't be saved. ${refused[0][1] || "Please try again."}`;
          if (panel.panel.isConnected && !panel.panel.classList.contains("isClosing")) panel.setError(words);
          else BudgetUI.showToast(words, true);
          window.Sounds?.play("shatter");
        }

        // =================================================================
        // Into the Pantry: the lines that want something else than it has, all as one change. The first scan goes at once.
        // While it's being saved, and for a moment after, the next ones wait and go together, so a slow connection never
        // falls behind quick hands. The page knows they're waiting (changeWaits), so one left meanwhile saves them first.
        // =================================================================
        let turn = Promise.resolve();
        const inTurn = (task) => (turn = turn.then(task, task).finally(changeWaits()));
        let timer = 0, lastAt = -TOGETHER_MS, asked = null;
        function keep() {
          if (timer) return;
          asked = changeWaits();
          timer = setTimeout(keepNow, Math.max(SHOWN_FIRST_MS, lastAt + TOGETHER_MS - performance.now()));
        }
        function keepNow() {
          clearTimeout(timer);
          timer = 0;
          inTurn(() => {
            // (Only here, with nothing on its way: a line taken back to none while its scan is saved still has that to undo)
            for (const line of lines.filter(({ wants, has, isNew }) => !isNew && wants.count === 0 && has.count === 0)) lines.splice(lines.indexOf(line), 1);
            return putAway(lines.filter(isDue));
          });
          asked?.();
          asked = null;
        }
        const same = (a, b) => a.each === b.each && a.expires === b.expires;
        const isDue = ({ wants, has, isNew }) => !isNew && (wants.count !== has.count || (wants.count > 0 && !same(wants, has)));

        // What a line's change is: some more of it, some less, or all of it as something else
        function stepOf({ name, label, unit, wants, has }) {
          const food = (part, count, had) => (count > 0 ? { name, label, unit, expires: part.expires, amount: part.each * count, had: part.each * had } : null);
          if (same(wants, has)) return { now: food(wants, wants.count - has.count, has.count), was: food(has, has.count - wants.count, has.count) };
          return { now: food(wants, wants.count, 0), was: food(has, has.count, has.count) };
        }

        async function putAway(due) {
          const refused = await tryAll(due);
          if (refused.length > 0) failed(refused);
        }

        // (Gives back the lines that couldn't be, each with why)
        async function tryAll(due) {
          if (due.length === 0) return [];
          lastAt = performance.now();
          const sent = due.map(line => ({ ...line.wants }));
          const result = await Kitchen.scanned(due.map(stepOf), made);
          if (result.ok) {
            due.forEach((line, i) => {
              line.has = sent[i];
              const { food, together } = result.scans[i];
              if (food) Object.assign(line, { name: food.name, label: food.label, together });
              show(line);
            });
            BudgetUI.warnIfUnsaved(result);
            return [];
          }
          // (One that can't be made stops them all, so each is tried by itself)
          if (due.length > 1) {
            const refused = [];
            for (const line of due) refused.push(...await tryAll([line]));
            return refused;
          }
          due[0].wants = { ...due[0].has };
          show(due[0]);
          return [[due[0], result.message]];
        }

        // (Closed, or the page is hidden: nothing waits for its moment)
        const hiding = () => { if (document.visibilityState === "hidden") keepNow(); };
        document.addEventListener("visibilitychange", hiding);
        panel.onClose = () => {
          document.removeEventListener("visibilitychange", hiding);
          view.stop();
          keepNow();
        };

        // =================================================================
        // A code, and its line
        // =================================================================
        function take(read) {
          panel.setError("");
          window.updateActivity?.(); // (Scanning is being here: the idle sign-out waits)
          view.taken();
          navigator.vibrate?.(40);
          const known = foodOf(read);
          if (!known) return ask(read);
          window.Sounds?.play("ding", { detune: false });
          const line = add(read, known);
          heard.textContent = `${wordsOf(line)}, ${Kitchen.amountWords(line.wants.each, line.unit)}, scanned: ${line.wants.count}`;
          // (What the store weighed has another amount each time, and its code doesn't say how much)
          if (line.alone) line.more(true);
        }

        // The food a code is, as Kitchen.foodByCode gives it (one just answered is known before it's in the Pantry), or null
        const answered = new Map();
        const foodOf = ({ code }) => Kitchen.foodByCode(code) || answered.get(code) || null;

        // One more of the line that's there for the same thing, or a new line. It goes to the top.
        function add(read, { name, label, unit, amount }) {
          const wants = { count: 0, each: read.amount || amount, expires: dayText(read.day) };
          const alone = read.weighed && !read.amount;
          const itsUnit = read.amount ? read.unit : unit;
          let line = alone ? null : lines.find(one => one.code === read.code && !one.alone && one.unit === itsUnit && same(one.wants, wants));
          if (!line) line = draw({ code: read.code, name, label, unit: itsUnit, alone, wants, has: { ...wants }, together: "" });
          list.prepend(line.el);
          count(line, 1);
          return line;
        }

        function count(line, by) {
          line.wants.count = Math.max(0, line.wants.count + by);
          show(line);
          keep();
        }

        // All of a line, as another amount of each or on another day. One that comes to the same as another line joins it.
        function turnInto(line, each, expires) {
          const wants = { ...line.wants, each, expires };
          const there = line.alone ? null : lines.find(one => one !== line && one.code === line.code && !one.alone && one.unit === line.unit && one.wants.count > 0 && same(one.wants, wants));
          if (there) {
            count(there, line.wants.count);
            count(line, -line.wants.count);
          } else {
            line.wants = wants;
            count(line, 0);
          }
        }

        // The square code beside the stripes that were just counted has the day it expires: that one's is known now
        function dayFor(read) {
          const line = lines.find(one => one.code === read.code && one.wants.count > 0 && !one.wants.expires);
          const known = foodOf(read);
          if (!line || !known) return;
          count(line, -1);
          add({ ...read, amount: line.wants.each, unit: line.unit, weighed: false }, known);
        }

        // =================================================================
        // The list. A line: the food, how much is in each, its count with − and +, and Change (its amount and its day)
        // =================================================================
        const wordsOf = ({ name, label }) => (label && !/^\d+$/.test(label) ? `${name} (${label})` : name);
        function draw(line) {
          lines.push(line);
          line.el = el("li", "scanLine");
          const about = el("div", "scanAbout");
          line.title = el("span", "scanName");
          line.words = el("span", "panelHint");
          about.append(line.title, line.words);
          const counts = el("div", "scanCounts");
          line.less = button("−", "scanStep", () => count(line, -1));
          line.shown = el("span", "scanCount");
          line.plus = button("+", "scanStep", () => count(line, 1));
          line.edit = button("Change", "scanEdit", () => line.more(line.part.hidden));
          line.edit.setAttribute("aria-expanded", "false");
          counts.append(line.less, line.shown, line.plus, line.edit);
          line.part = el("div", "scanMore");
          line.part.hidden = true;
          line.more = (on) => {
            line.part.hidden = !on;
            line.edit.setAttribute("aria-expanded", String(on));
            line.part.replaceChildren();
            if (!on) return;
            const amount = own(KitchenUI.amountBox(line.wants.each));
            const day = BudgetUI.dateField({ label: "Expires", date: line.wants.expires ? createSafeMidnight(line.wants.expires, true) : null, optional: true, hint: "Blank for none." });
            const save = () => {
              const each = kitchenAmount(amount.value), expires = day.value();
              if (!each) return panel.setError("Amount is a number more than 0, like 1.5 or 1/2.");
              if (expires === undefined) return panel.setError("Expires isn't a date. Clear it, or pick a day.");
              panel.setError("");
              line.more(false);
              line.edit.focus({ preventScroll: true });
              turnInto(line, each, dayText(expires));
            };
            // (Enter in its boxes is its Save, not the window's)
            line.part.onkeydown = (event) => {
              if (event.key !== "Enter" || !event.target.matches("input")) return;
              event.preventDefault();
              save();
            };
            line.part.append(BudgetUI.field(line.unit ? `Amount in each (${line.unit})` : "Amount in each", amount), day.el, button("Save", "primary", save));
          };
          line.el.append(about, counts, line.part);
          return line;
        }

        // A line as it is now. One with none left isn't shown.
        function show(line) {
          const { wants, unit, together } = line;
          if (wants.count === 0) {
            if (line.el.contains(document.activeElement)) panel.panel.focus({ preventScroll: true });
            line.more(false);
            line.el.remove();
          } else {
            if (!line.el.isConnected) list.prepend(line.el);
            const name = wordsOf(line);
            line.title.textContent = name;
            line.words.textContent = [`${Kitchen.amountWords(wants.each, unit)} each`, wants.expires ? `expires ${showStoredDate(wants.expires)}` : "", together ? `${together} in the Pantry now` : ""].filter(Boolean).join(", ");
            line.shown.textContent = String(wants.count);
            line.less.setAttribute("aria-label", `One fewer ${name}`);
            line.plus.setAttribute("aria-label", `One more ${name}`);
            line.edit.setAttribute("aria-label", `Change ${name}'s amount or expiration day`);
          }
          const all = lines.reduce((sum, one) => sum + one.wants.count, 0);
          heading.textContent = all > 0 ? `Scanned: ${all}` : "Scanned";
          empty.hidden = all > 0;
        }

        // =================================================================
        // A code that isn't any food's yet: which one is it? The camera waits meanwhile.
        // =================================================================
        function ask(read) {
          window.Sounds?.play("twinkle");
          view.rest(true);
          const title = el("h3", "scanAskHead", "A New Barcode: What Is It?");
          title.tabIndex = -1;
          const number = own(el("p", "panelHint", Barcodes.show(read.code)));
          const unit = KitchenUI.unitBox(read.unit);
          const name = KitchenUI.foodNameBox("", unit, "Food");
          name.removeAttribute("list"); // (The buttons under it offer the foods)
          const amount = KitchenUI.amountBox(read.amount || 1);
          const label = BudgetUI.textField({ label: "Label", optional: true, maxLength: MAX_FOOD_LABEL, hint: "Tells it from another one with the same name, like a brand or a size." });
          own(label.input);
          const expires = BudgetUI.dateField({ label: "Expires", date: read.day, optional: true, hint: "Only this one's. Blank for none." });
          const picks = own(el("div", "scanPicks"));
          picks.setAttribute("role", "group");
          picks.setAttribute("aria-label", "Your Foods");
          const which = own(el("p", "panelHint"));
          which.setAttribute("role", "status");
          const wrong = el("p", "panelError");
          wrong.setAttribute("role", "alert");
          const sayWrong = (words) => {
            wrong.textContent = words;
            wrong.hidden = !words;
          };
          sayWrong("");
          asking.say = sayWrong;

          // The foods that match what's typed (or, with nothing typed, the newest without a barcode), to tap
          const namesOf = (row) => [row[0], ...(row[2] || [])];
          const offer = () => {
            const words = cleanString(name.value), key = Kitchen.nameKey(name.value);
            const foods = kitchenData.foods;
            const is = key ? foods.find(row => namesOf(row).some(each => Kitchen.nameKey(each) === key)) : null;
            const order = (row) => (cleanString(row[0]).startsWith(words) ? 0 : 1);
            const some = !words ? foods.filter(row => !row[3]).slice(-8).reverse()
              : foods.filter(row => row !== is && namesOf(row).some(each => cleanString(each).includes(words))).sort((a, b) => order(a) - order(b)).slice(0, 8);
            picks.replaceChildren(...some.map(row => button(row[0], "", () => {
              name.value = row[0];
              if (!read.unit) unit.value = row[1] || "";
              sayWrong("");
              offer();
              amount.focus();
            })));
            picks.hidden = some.length === 0;
            which.textContent = !words ? (some.length > 0 ? "Tap one of Your Foods, or type its name." : "Type its name. It goes in Your Foods too.")
              : is ? `This barcode will be ${is[0]}'s, in Your Foods.` : `${name.value.trim()} is new, so it goes in Your Foods too.`;
          };
          name.addEventListener("input", () => {
            sayWrong("");
            offer();
          });

          const finish = () => {
            asking.hidden = true;
            asking.replaceChildren();
            form.classList.remove("isAsking");
            typed.el.hidden = false;
            view.rest(false);
            (window.matchMedia("(pointer: fine)").matches ? typed.box : panel.panel).focus({ preventScroll: true });
          };
          // Add: it's in the list at once, like a code that was known, and goes in the Pantry in its turn
          asking.save = async () => {
            const called = name.value.trim(), each = kitchenAmount(amount.value.trim() || 1), day = expires.value();
            if (!called || !Barcodes.typed(called).error) {
              name.focus();
              // (A scanner that types put the next one's number here)
              return sayWrong(called ? "That's a barcode's number. Give this food a name first, or tap Skip." : "Give the food a name, or tap Skip.");
            }
            if (!each) return sayWrong("Amount is a number more than 0, like 2, 0.5, or 1/2.");
            if (day === undefined) return sayWrong("Expires isn't a date. Clear it, or pick a day.");
            const wants = { count: 1, each, expires: dayText(day) };
            const food = { name: called, amount: each, unit: unit.value.trim(), label: label.value(), expires: wants.expires };
            // (What the store weighs is another amount next time, so its code only keeps the unit)
            const code = [read.code, read.weighed ? null : each, food.unit, food.label];
            const { problem, name: its, label: itsLabel } = Kitchen.scannedAs(food, code);
            if (problem) return sayWrong(problem);
            window.Sounds?.play("ding", { detune: false });
            const line = draw({ code: read.code, name: its, label: itsLabel, unit: food.unit, alone: read.weighed && !read.amount, wants, has: { ...wants, count: 0 }, isNew: true, together: "" });
            show(line);
            heard.textContent = `${wordsOf(line)} is in the Pantry, and its barcode is kept.`;
            answered.set(read.code, { name: its, label: itsLabel, unit: food.unit, amount: read.weighed ? 1 : each });
            finish();
            await inTurn(async () => {
              const result = await Kitchen.scanned([{ now: food, code }], made);
              answered.delete(read.code);
              line.isNew = false;
              if (result.ok) {
                const [{ food: now, together }] = result.scans;
                Object.assign(line, { name: now.name, label: now.label, unit: now.unit, together, has: { ...wants, count: 1 } });
                BudgetUI.warnIfUnsaved(result);
              } else {
                line.wants = { ...line.wants, count: 0 };
                failed([[line, result.message]]);
              }
              show(line);
              if (isDue(line)) keep();
            });
          };
          const much = el("div", "scanMuch");
          much.append(BudgetUI.field("Amount", own(amount)), BudgetUI.field("Unit", own(unit), { optional: true }),
            el("span", "panelHint", read.weighed ? "How much there is, and its unit, like lbs. The store weighs this one, so its amount can be changed each time." : "How much is in one, and its unit, like lbs, g, cups, or cans."));
          asking.replaceChildren(title, number, BudgetUI.field("Food", own(name)), picks, which, much, label.el, expires.el, wrong,
            BudgetUI.buttonRow([{ label: "Add", kind: "primary", type: "submit" }, { label: "Skip", onClick: finish }]));
          asking.hidden = false;
          form.classList.add("isAsking");
          typed.el.hidden = true;
          offer();
          // (A phone's keyboard waits until a box is tapped, so the foods to tap can be seen)
          (window.matchMedia("(pointer: fine)").matches ? name : title).focus({ preventScroll: true });
          title.scrollIntoView({ block: "nearest" });
        }
      }
    });
    // (After the window is open: an app on an iPhone's Home Screen drops a camera that started before Back was given its step)
    view.start();
  }


  //#endregion

  // =====================================================================
  // #region A FOOD'S BARCODES (Your Foods)
  // =====================================================================

  // A food's barcodes, in its window: a row for each (how much is in one, its unit, its label, and × to take it off), and a new
  // one typed or scanned. value(): the rows as typed, [[code, amount, unit, label]]; stop() lets go of the camera.
  function codesField(row, { unit = () => "" } = {}) {
    const box = el("div", "scanCodes");
    const list = own(el("div", "scanCodeRows"));
    const line = ([code, amount, itsUnit, label]) => {
      const item = el("div", "scanCodeRow");
      item.dataset.code = code;
      const number = el("span", "scanCodeNumber", Barcodes.show(code));
      const much = KitchenUI.amountBox(amount, `${Barcodes.show(code)}: amount in one`);
      much.placeholder = "1";
      const kind = KitchenUI.unitBox(itsUnit, `${Barcodes.show(code)}: unit`);
      const called = el("input", "textInput foodLabelBox");
      Object.assign(called, { type: "text", autocomplete: "off", placeholder: "Label", maxLength: MAX_FOOD_LABEL, value: label || "" });
      called.setAttribute("aria-label", `${Barcodes.show(code)}: label`);
      const off = el("button", "foodRemove", "×");
      off.type = "button";
      off.setAttribute("aria-label", `Take ${Barcodes.show(code)} off`);
      off.addEventListener("click", () => {
        item.remove();
        typed.box.focus({ preventScroll: true });
      });
      item.append(number, off, much, kind, called);
      return item;
    };
    // A code for this food: gives back words when it can't be
    const add = (read) => {
      const there = [...list.children].find(item => item.dataset.code === read.code);
      const its = Kitchen.foodByCode(read.code);
      if (there) return "That one's on it already.";
      if (its && !(row && its.name === row[0])) return `That's a barcode of ${its.name} already. Take it off ${its.name} first.`;
      window.Sounds?.play("ding", { detune: false });
      const item = line([read.code, read.weighed ? null : read.amount || 1, read.unit || unit(), ""]);
      list.append(item);
      item.querySelector(".foodAmount").focus({ preventScroll: true });
      return "";
    };
    // (Scanned, not typed: the camera's done after one)
    const scannedOne = (read) => {
      view.taken();
      typed.say(add(read));
      showCamera(false);
    };
    const view = camera({ onCode: scannedOne });
    const typed = numberBox("New barcode", add, "Its number");
    const look = button("Scan It", "", () => showCamera(view.el.hidden));
    typed.box.parentElement.append(look);
    view.el.hidden = true;
    function showCamera(on) {
      if (view.el.hidden !== on) return;
      view.el.hidden = !on;
      look.textContent = on ? "Close The Camera" : "Scan It";
      if (on) view.start();
      else view.stop();
    }
    list.append(...((row && row[3]) || []).map(line));
    box.append(list, typed.el, view.el);
    return {
      el: BudgetUI.field("Barcodes", box, { optional: true, hint: "Scanning one puts this food in the Pantry, with the amount beside it. Boxes of another size each have their own." }),
      value: () => [...list.children].map(item => [item.dataset.code, item.querySelector(".foodAmount").value, item.querySelector(".foodUnit").value, item.querySelector(".foodLabelBox").value]),
      // The food is about to be saved: a number typed and not added yet is added first. True when the window should wait for
      // it instead: it was Enter in the number's box, or something's wrong with it.
      waits() {
        if (!typed.box.value.trim()) return false;
        const inIt = document.activeElement === typed.box;
        return !typed.use() || inIt;
      },
      stop: () => view.stop()
    };
  }

  //#endregion

  return { open, codesField, camera };
})();
