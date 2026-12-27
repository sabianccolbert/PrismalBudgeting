// Active Starfield: the starfield engine. Owns state, physics, rendering, pointer math, and the loop.
// Runs inside a Web Worker on an OffscreenCanvas, started by Starfield Setup.js.
// Workers can't see the page (no window/document/localStorage), so ALL input arrives as messages (region 6).
// If OffscreenCanvas is unsupported, Setup loads this file on the main thread instead (same message path).

/*======================================================================
 *  MENU
 *----------------------------------------------------------------------
 *  0) ENGINE STATE + HELPERS
 *     - State, keyboard impulses, utilities, sprites, themes, holding still
 *  1) PHYSICS
 *     - Forces + movement
 *  2) RENDERING
 *     - Drawing stars + links + ring
 *  3) USER INPUT
 *     - Pointer events (sent by Setup) -> speed + poke
 *  4) INIT: RESTORE OR CREATE STARS
 *     - Adopt saved stars or build fresh ones
 *  5) RESIZE + ANIMATION LOOP
 *     - Canvas sizing, scaling, loop, snapshots
 *  6) MESSAGES
 *     - Setup <-> engine message handling
 *====================================================================*/

// Wrap the engine so its names (S, KEYBOARD, helpers) never clash with page globals
// when the main-thread fallback loads this file as a normal <script>.
(function STARFIELD_ENGINE() {


/*======================================================================
 * #region 0) ENGINE STATE + HELPERS
 *====================================================================*/

/* GROUP: Where are we running? */
// True inside the Web Worker, false when Setup loaded us on the main thread as a fallback.
const IS_WORKER =
  typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope; // Only workers have WorkerGlobalScope

/* GROUP: Engine state */
// The engine's own STARFIELD state. In the worker this is NOT window.STARFIELD
// (the worker can't see the page); Setup only reaches it through messages.
const S = {};

/* GROUP: Canvas wiring (filled by the INIT message) */
// OffscreenCanvas in the worker, or the real <canvas> in the fallback.
S.constellationCanvas = null;

// 2D drawing context for the canvas above.
S.drawingContext = null;

// Record whether canvas drawing is actually available.
S.isCanvasReady = false;

// Track whether the simulation should pause (Setup sends FREEZE on page hide/transition).
S.isFrozen = false;

// True when the page has debug readouts (404 page), so we post DEBUG values each frame.
S.wantsDebug = false;

/* GROUP: Pointer state (pointer events update these) */
// Track the current pointer X position in client coordinates.
S.pointerClientX = 0;

// Track the current pointer Y position in client coordinates.
S.pointerClientY = 0;

// Track the last pointer timestamp baseline in "perf-style ms".
S.lastPointerTimeMs = 0;

// Track the current pointer speed in normalized "energy" units.
S.pointerSpeedUnits = 0;

// Track the poke impulse timer used by the poke burst effect.
S.pokeImpulseTimer = 0;

// Track the ring timer used to animate the pointer ring.
S.pointerRingTimer = 0;

/* GROUP: Canvas metrics (resize updates these) */
// Track current canvas pixel width used for physics + drawing.
S.canvasWidth = 0;

// Track current canvas pixel height used for physics + drawing.
S.canvasHeight = 0;

// Track a "screen size" proxy used for scaling (width + height).
S.screenPerimeter = 0;

// Track the scale-up factor used to grow values on large screens.
S.screenScaleUp = 0;

// Track the scale-down factor used to normalize values on small screens.
S.screenScaleDown = 0;

// Track the computed maximum number of stars allowed for this screen size.
S.starCountLimit = 0;

// Track the computed maximum link distance for this screen size.
S.maxLinkDistance = 0;

// Track the current target link distance (lets physics animate link distance smoothly).
S.goalLinkDistance = 0;

// Track the timer used to rebuild links after certain effects.
S.linkRebuildTimer = 0;

/* GROUP: Precomputed physics scaling powers */
// Store scaling multipliers so physics stays screen-consistent.
// Resize writes these, physics reads them each frame.
S.screenScalePowers = {

  // Scales attraction radius math for larger screens.
  attractionGradient: 1,

  // Scales repulsion radius math for larger screens.
  repulsionGradient: 1,

  // Scales attraction falloff curve shaping.
  attractionShape: 1,

  // Scales repel falloff curve shaping.
  repulsionShape: 1,

  // Scales attraction force strength across screens.
  attractionForce: 1,

  // Scales repulsion force strength across screens.
  repulsionForce: 1,

  // Scales the global momentum clamp across screens.
  forceClamp: 1
};

/* GROUP: Slider settings */
// Defaults only; Setup owns the sliders and sends the real values (INIT + SETTINGS messages).
S.interactionSettings = {
  attractStrength: 50,
  attractRadius: 50,
  attractScale: 5,
  clamp: 5,
  repelStrength: 50,
  repelRadius: 50,
  repelScale: 5,
  pokeStrength: 5
};

/* GROUP: Star storage */
// Store the active star objects array.
S.starList = [];

// Saved stars/meta from localStorage (sent in INIT), held until the canvas has a usable size.
S.pendingSave = null;

// Last time we posted a SNAPSHOT back to Setup for saving.
S.lastSnapshotMs = 0;

/* GROUP: Bootstrap guards */
// Prevent starting the animation loop more than once.
S.hasAnimationLoopStarted = false;

// Prevent restoring/creating stars more than once.
S.hasStarsInitialized = false;

/* GROUP: Keyboard impulses */
// One-frame forces from Keyboard Starfield.js (arrive as KEYBOARD messages).
// Physics reads these each frame, then resets the one-shot ones.
const KEYBOARD = {

  // Multiply star passive velocity X by this factor (ex: slow/fast modes).
  multX: 1,

  // Multiply star passive velocity Y by this factor (ex: slow/fast modes).
  multY: 1,

  // Add a global drift impulse on X (ex: WASD movement).
  addX: 0,

  // Add a global drift impulse on Y (ex: WASD movement).
  addY: 0,

  // Paddles: X position (0..100 style "percent" space the pong paddles use).
  paddlesX: 50,

  // Paddles: Y position (0..100 style "percent" space the pong paddles use).
  paddlesY: 50,

  // Paddles: timer that keeps paddles "active" briefly after input.
  paddlesTimer: 0,

  // When true, magnet targets pointer instead of quadrant coordinates.
  magnetPointer: false,

  // Magnet target X in percent space (0..100).
  magnetX: 0,

  // Magnet target Y in percent space (0..100).
  magnetY: 0
};

/* GROUP: Time base */
// Return a high-resolution timestamp in milliseconds when possible.
S.getNowMs = function getNowMs() {

  // Prefer performance.now() for stable frame deltas (exists in workers too).
  if (typeof performance !== "undefined" && performance.now) return performance.now();

  // Fallback to Date.now() when performance.now is unavailable.
  return Date.now();
};

/* GROUP: Pointer timestamp normalization */
/**
 * Convert pointer event timestamps into the same "perf-style ms" space as performance.now().
 * Setup sends epoch-style ms (the worker's clock starts at a different time than the page's),
 * and some browsers provide epoch-style timestamps anyway; this normalizes both.
 */
S.normalizePointerTimestampMs = function normalizePointerTimestampMs(RAW_TIMESTAMP) {

  // If missing/invalid, use "now" so time deltas stay safe.
  if (!Number.isFinite(RAW_TIMESTAMP) || RAW_TIMESTAMP <= 0) return S.getNowMs();

  // Epoch ms is usually huge (ex: 1700000000000).
  // If we detect epoch-style values, translate to perf-space when possible.
  if (RAW_TIMESTAMP > 1e12) {

    // Use timeOrigin to convert epoch ms into performance.now() space.
    if (typeof performance !== "undefined" && Number.isFinite(performance.timeOrigin)) {
      return RAW_TIMESTAMP - performance.timeOrigin;
    }

    // If timeOrigin is unavailable, fall back to "now".
    return S.getNowMs();
  }

  // Otherwise it already looks like performance.now() space.
  return RAW_TIMESTAMP;
};

/* GROUP: Random helpers */
// Return a random float between MIN_VALUE and MAX_VALUE.
S.randomBetween = (MIN_VALUE, MAX_VALUE) =>
  Math.random() * (MAX_VALUE - MIN_VALUE) + MIN_VALUE;

/* GROUP: Talking back to Setup */
// Worker: postMessage to the page. Fallback: call Setup's handler directly.
function postToMain(MESSAGE) {
  if (IS_WORKER) self.postMessage(MESSAGE);
  else if (self.STARFIELD) self.STARFIELD.handleEngineMessage(MESSAGE);
}

/* GROUP: Sprite stars (WebP) */
// Hold sprite loading state so rendering can bail until the image is ready.
const STAR_SPRITES = {

  // True once the star image is fully loaded.
  ready: false,

  // The ImageBitmap used by drawImage().
  img: null,

  // True while it's downloading (so it's only asked for once).
  loading: false
};

// Load the star sprite as soon as INIT says where it is (its fingerprinted address), so it's ready by the
// time rendering starts. Workers have no Image(), so fetch the file and decode it into an ImageBitmap.
function loadStarSprite(URL) {
  if (STAR_SPRITES.img || STAR_SPRITES.loading) return;                   // Once is enough
  STAR_SPRITES.loading = true;
  fetch(URL || "/Resources/Star.webp")                                    // Sprite path (same origin as the worker)
    .then((RESPONSE) => {                                                 // Check the download
      if (!RESPONSE.ok) throw new Error("HTTP " + RESPONSE.status);       // Treat 404 etc. as a failure
      return RESPONSE.blob();                                             // Raw image bytes
    })
    .then((BLOB) => createImageBitmap(BLOB))                              // Decode off the render path
    .then((BITMAP) => {                                                   // Decoded and ready
      STAR_SPRITES.img = BITMAP;                                          // Save bitmap into sprite state
      STAR_SPRITES.ready = true;                                          // Flip ready flag on success
    })
    .catch((ERROR) => {                                                   // Download or decode failed
      STAR_SPRITES.ready = false;                                         // Keep ready false on error
      STAR_SPRITES.loading = false;                                       // A later INIT can try again
      console.warn("Could not load star sprite:", ERROR);                 // Say why stars aren't drawing
    });
}

/* GROUP: Themes */
// Each theme (Settings, Boot.js: the page sends its name) has its own stars and colors: which sprites the stars are
// (each star keeps one, picked by its own random "kind", so a theme's mix stays put as the stars move), and the colors of
// the lines between stars, the ring around the pointer, and the keyboard's paddles ("r, g, b"), and on a light page, the
// color a star fades toward as it dims (shade; black otherwise). Prismal and Blue use the star image; the rest are drawn
// here, once, on a small canvas each (SPRITE_KINDS; a kind with a color is [kind, "r, g, b"]).
const THEME_LOOKS = {
  prismal:      { sprites: ["star"], link: "100, 100, 100", ring: "189, 189, 189", paddle: "255, 255, 255" },
  professional: { sprites: [["dot", "100, 116, 139"]], link: "148, 163, 184", ring: "100, 116, 139", paddle: "71, 85, 105" },
  dark:         { sprites: [["dot", "200, 208, 218"]], link: "75, 85, 99", ring: "156, 163, 175", paddle: "229, 231, 235" },
  spooky:       { sprites: ["ember", "ember", "bat"], link: "80, 12, 16", ring: "190, 30, 30", paddle: "230, 210, 200" },
  elements:     { sprites: ["flame", "drop", "leaf", "wind"], link: "110, 98, 84", ring: "214, 196, 160", paddle: "240, 230, 210" },
  poison:       { sprites: ["bubble", "spore", "bubble"], link: "84, 52, 120", ring: "140, 255, 100", paddle: "200, 255, 180" },
  blue:         { sprites: ["star"], link: "160, 195, 240", ring: "225, 238, 255", paddle: "255, 255, 255" },
  fall:         { sprites: [["maple", "232, 67, 46"], ["maple", "255, 138, 42"], ["maple", "242, 178, 52"], ["maple", "180, 86, 28"], "acorn", "pumpkin"],
                  link: "130, 72, 36", ring: "255, 170, 90", paddle: "255, 225, 190" },
  winter:       { sprites: [["snowflake", "110, 160, 215"], ["snowflake", "110, 160, 215"], ["snow", "120, 170, 220"], ["snow", "120, 170, 220"]],
                  link: "140, 180, 220", ring: "58, 130, 200", paddle: "30, 80, 140", shade: "210, 228, 248" },
  festive:      { sprites: [["bauble", "230, 57, 70"], ["bauble", "242, 193, 78"], ["bauble", "46, 158, 91"], "holly", ["snowflake", "200, 230, 255"], "goldStar", "candyCane"],
                  link: "120, 100, 50", ring: "242, 193, 78", paddle: "255, 240, 210" },
  floral:       { sprites: [["blossom", "255, 158, 200"], ["blossom", "196, 170, 255"], ["blossom", "255, 196, 160"], ["petal", "255, 170, 205"], ["petal", "214, 190, 255"], ["heart", "255, 150, 190"]],
                  link: "214, 150, 190", ring: "236, 110, 170", paddle: "150, 70, 120", shade: "255, 238, 246" },
  digital:      { sprites: [["pixel", "0, 255, 136"], ["pixel", "125, 255, 185"], ["pixel", "0, 196, 106"], "bit0", "bit1"],
                  link: "0, 120, 64", ring: "0, 255, 136", paddle: "125, 255, 185" },
  love:         { sprites: [["heart", "255, 120, 150"], ["heart", "230, 50, 80"], ["heart", "255, 175, 195"], ["petal", "255, 160, 180"]],
                  link: "230, 150, 170", ring: "217, 41, 68", paddle: "150, 40, 70", shade: "255, 236, 241" },
  clovers:      { sprites: [["clover", "155, 232, 168"], ["clover", "110, 200, 135"], ["fourLeaf", "190, 245, 200"], ["clover", "205, 213, 209"]],
                  link: "60, 110, 82", ring: "190, 240, 200", paddle: "230, 238, 232" },
  playful:      { sprites: [["egg", "255, 190, 90"], ["egg", "120, 200, 245"], ["egg", "255, 150, 190"], ["egg", "170, 225, 150"], "chick", ["bunny", "206, 188, 240"]],
                  link: "170, 200, 235", ring: "240, 93, 150", paddle: "90, 80, 150", shade: "233, 247, 255" },
  mechanical:   { sprites: [["gear", "176, 128, 74"], ["gear", "150, 156, 162"], ["nut", "130, 120, 108"], ["gear", "110, 100, 90"]],
                  link: "96, 88, 78", ring: "196, 154, 90", paddle: "224, 218, 208" }
};

// A maple leaf's outline (a SPRITE_PX square, its stem at the bottom), and a holly leaf's (pointing right from its base)
const MAPLE_LEAF = [[32, 4], [36, 14], [42, 11], [40, 22], [50, 17], [48, 24], [58, 26], [52, 32], [55, 36], [44, 38], [46, 44], [36, 40],
  [34, 48], [30, 48], [28, 40], [18, 44], [20, 38], [9, 36], [12, 32], [6, 26], [16, 24], [14, 17], [24, 22], [22, 11], [28, 14]];
const HOLLY_LEAF = [[0, 0], [4, -5], [7, -3], [10, -8], [13, -5], [17, -9], [19, -5], [24, -6], [27, 0], [24, 6], [19, 5], [17, 9],
  [13, 5], [10, 8], [7, 3], [4, 5]];
// A 0 and a 1 in blocks, five wide and seven tall
const BIT_ROWS = {
  0: ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  1: ["00100", "01100", "00100", "00100", "00100", "00100", "01110"]
};

// A path through POINTS ([x, y] pairs), closed
function outline(C, POINTS) {
  C.beginPath();
  POINTS.forEach(([X, Y], AT) => (AT ? C.lineTo(X, Y) : C.moveTo(X, Y)));
  C.closePath();
}

// A digit from BIT_ROWS in glowing green blocks
function drawBit(C, ROWS) {
  C.shadowColor = "rgba(0, 255, 136, 0.8)";
  C.shadowBlur = 6;
  C.fillStyle = "rgb(0, 255, 136)";
  ROWS.forEach((ROW, Y) => [...ROW].forEach((ON, X) => {
    if (ON === "1") C.fillRect(17 + X * 6, 11 + Y * 6, 5, 5);
  }));
}

// A clover in COLOR: its heart-shaped LEAVES around the middle, and a stem curving down
function drawClover(C, COLOR, LEAVES) {
  C.strokeStyle = `rgba(${COLOR}, 0.85)`;
  C.lineWidth = 2.6;
  C.lineCap = "round";
  C.beginPath();
  C.moveTo(32, 32);
  C.quadraticCurveTo(35, 48, 44, 58);
  C.stroke();
  C.save();
  C.translate(32, 32);
  for (let LEAF = 0; LEAF < LEAVES; LEAF++) {
    C.save();
    C.rotate((LEAF * Math.PI * 2) / LEAVES);
    C.beginPath();
    C.moveTo(0, 0);
    C.bezierCurveTo(-14, -8, -14, -24, -6, -24);
    C.bezierCurveTo(-3, -24, 0, -21, 0, -17);
    C.bezierCurveTo(0, -21, 3, -24, 6, -24);
    C.bezierCurveTo(14, -24, 14, -8, 0, 0);
    C.closePath();
    const FILL = C.createLinearGradient(0, -24, 0, 0);
    FILL.addColorStop(0, "rgba(255, 255, 255, 0.5)");
    FILL.addColorStop(0.3, `rgb(${COLOR})`);
    FILL.addColorStop(1, `rgb(${COLOR})`);
    C.fillStyle = FILL;
    C.fill();
    C.restore();
  }
  C.restore();
}

// How each drawn sprite looks (on a SPRITE_PX square, centered), how big it is next to a star its size (scale), and
// whether it stays upright (a flame, a drop, or a bat only tilts a little) or level (a pixel or a digit doesn't turn at
// all) instead of turning with its star
const SPRITE_PX = 64;
const SPRITE_KINDS = {
  // A soft round dot, in COLOR
  dot: { scale: 0.75, draw(C, COLOR) {
    const GLOW = C.createRadialGradient(32, 32, 0, 32, 32, 30);
    GLOW.addColorStop(0, `rgba(${COLOR}, 1)`);
    GLOW.addColorStop(0.35, `rgba(${COLOR}, 0.75)`);
    GLOW.addColorStop(1, `rgba(${COLOR}, 0)`);
    C.fillStyle = GLOW;
    C.fillRect(0, 0, SPRITE_PX, SPRITE_PX);
  } },
  // A glowing ember: white-hot, then orange, then red
  ember: { scale: 0.9, draw(C) {
    const GLOW = C.createRadialGradient(32, 32, 0, 32, 32, 30);
    GLOW.addColorStop(0, "rgba(255, 244, 200, 1)");
    GLOW.addColorStop(0.2, "rgba(255, 170, 60, 0.95)");
    GLOW.addColorStop(0.5, "rgba(220, 40, 20, 0.5)");
    GLOW.addColorStop(1, "rgba(120, 0, 0, 0)");
    C.fillStyle = GLOW;
    C.fillRect(0, 0, SPRITE_PX, SPRITE_PX);
  } },
  // A bat: a dark shape with a red glow around its edge, and red eyes
  bat: { scale: 2.4, upright: true, draw(C) {
    C.beginPath();
    C.moveTo(4, 26);
    C.quadraticCurveTo(12, 18, 22, 24);
    C.lineTo(27, 22);
    C.lineTo(28.5, 16);
    C.lineTo(30.5, 22.5);
    C.lineTo(33.5, 22.5);
    C.lineTo(35.5, 16);
    C.lineTo(37, 22);
    C.lineTo(42, 24);
    C.quadraticCurveTo(52, 18, 60, 26);
    C.quadraticCurveTo(58, 32, 53, 33);
    C.quadraticCurveTo(50, 30, 45, 35);
    C.quadraticCurveTo(41, 34, 37, 40);
    C.lineTo(32, 45);
    C.lineTo(27, 40);
    C.quadraticCurveTo(23, 34, 19, 35);
    C.quadraticCurveTo(14, 30, 11, 33);
    C.quadraticCurveTo(6, 32, 4, 26);
    C.closePath();
    C.shadowColor = "rgba(255, 40, 40, 0.9)";
    C.shadowBlur = 5;
    C.fillStyle = "#16030a";
    C.fill();
    C.fill(); // (Twice, for a stronger glow)
    C.shadowBlur = 0;
    C.fillStyle = "#ff3030";
    C.fillRect(29.6, 25, 1.8, 1.6);
    C.fillRect(32.6, 25, 1.8, 1.6);
  } },
  // A flame, flat and matte: gold at its base to red at its tip, with a paler core
  flame: { scale: 1.7, upright: true, draw(C) {
    C.beginPath();
    C.moveTo(32, 6);
    C.bezierCurveTo(40, 20, 50, 30, 46, 44);
    C.bezierCurveTo(43, 54, 36, 58, 32, 58);
    C.bezierCurveTo(28, 58, 21, 54, 18, 44);
    C.bezierCurveTo(14, 30, 24, 20, 32, 6);
    C.closePath();
    const FILL = C.createLinearGradient(0, 58, 0, 6);
    FILL.addColorStop(0, "#f0b24a");
    FILL.addColorStop(0.45, "#e0703a");
    FILL.addColorStop(1, "#b5432a");
    C.fillStyle = FILL;
    C.fill();
    C.beginPath();
    C.moveTo(32, 28);
    C.bezierCurveTo(37, 36, 40, 44, 37, 50);
    C.bezierCurveTo(35, 54, 29, 54, 27, 50);
    C.bezierCurveTo(24, 44, 27, 36, 32, 28);
    C.closePath();
    C.fillStyle = "#f6d27a";
    C.fill();
  } },
  // A drop of water, with a little shine
  drop: { scale: 1.4, upright: true, draw(C) {
    C.beginPath();
    C.moveTo(32, 6);
    C.bezierCurveTo(36, 18, 48, 30, 48, 40);
    C.arc(32, 40, 16, 0, Math.PI, false);
    C.bezierCurveTo(16, 30, 28, 18, 32, 6);
    C.closePath();
    const FILL = C.createLinearGradient(0, 6, 0, 56);
    FILL.addColorStop(0, "#9fd3e3");
    FILL.addColorStop(0.6, "#3a87a8");
    FILL.addColorStop(1, "#2a5f7a");
    C.fillStyle = FILL;
    C.fill();
    C.fillStyle = "rgba(255, 255, 255, 0.45)";
    C.beginPath();
    C.ellipse(26, 40, 3, 6, -0.3, 0, Math.PI * 2);
    C.fill();
  } },
  // A leaf, moss green, with its vein
  leaf: { scale: 1.6, draw(C) {
    C.beginPath();
    C.moveTo(10, 54);
    C.bezierCurveTo(10, 24, 30, 8, 56, 8);
    C.bezierCurveTo(56, 34, 40, 54, 10, 54);
    C.closePath();
    const FILL = C.createLinearGradient(10, 54, 56, 8);
    FILL.addColorStop(0, "#5f6d34");
    FILL.addColorStop(1, "#8a9a4e");
    C.fillStyle = FILL;
    C.fill();
    C.strokeStyle = "rgba(230, 225, 190, 0.55)";
    C.lineWidth = 2;
    C.beginPath();
    C.moveTo(13, 51);
    C.lineTo(50, 14);
    C.stroke();
  } },
  // A gust of air: two pale curls
  wind: { scale: 1.8, draw(C) {
    C.strokeStyle = "rgba(205, 225, 232, 0.9)";
    C.lineWidth = 3.5;
    C.lineCap = "round";
    C.beginPath();
    C.moveTo(8, 26);
    C.bezierCurveTo(24, 20, 40, 32, 50, 24);
    C.bezierCurveTo(58, 18, 52, 8, 44, 12);
    C.stroke();
    C.beginPath();
    C.moveTo(14, 40);
    C.bezierCurveTo(28, 34, 42, 46, 54, 40);
    C.stroke();
  } },
  // A toxic green bubble, with a shine
  bubble: { scale: 1.3, draw(C) {
    const FILL = C.createRadialGradient(28, 26, 2, 32, 32, 26);
    FILL.addColorStop(0, "rgba(190, 255, 160, 0.35)");
    FILL.addColorStop(0.8, "rgba(90, 230, 60, 0.18)");
    FILL.addColorStop(1, "rgba(90, 230, 60, 0)");
    C.fillStyle = FILL;
    C.beginPath();
    C.arc(32, 32, 26, 0, Math.PI * 2);
    C.fill();
    C.strokeStyle = "rgba(140, 255, 100, 0.95)";
    C.lineWidth = 2.5;
    C.beginPath();
    C.arc(32, 32, 24, 0, Math.PI * 2);
    C.stroke();
    C.strokeStyle = "rgba(255, 255, 255, 0.8)";
    C.beginPath();
    C.arc(32, 32, 17, 3.6, 4.6);
    C.stroke();
  } },
  // A purple spore
  spore: { scale: 0.9, draw(C) {
    const GLOW = C.createRadialGradient(32, 32, 0, 32, 32, 30);
    GLOW.addColorStop(0, "rgba(240, 200, 255, 1)");
    GLOW.addColorStop(0.3, "rgba(170, 80, 240, 0.8)");
    GLOW.addColorStop(1, "rgba(100, 20, 160, 0)");
    C.fillStyle = GLOW;
    C.fillRect(0, 0, SPRITE_PX, SPRITE_PX);
  } },
  // A maple leaf in COLOR, lighter at its top and darker at its base, with its veins and stem
  maple: { scale: 1.9, draw(C, COLOR) {
    outline(C, MAPLE_LEAF);
    C.fillStyle = `rgb(${COLOR})`;
    C.fill();
    C.globalCompositeOperation = "source-atop";
    const SHADE = C.createLinearGradient(0, 4, 0, 48);
    SHADE.addColorStop(0, "rgba(255, 255, 255, 0.2)");
    SHADE.addColorStop(1, "rgba(60, 20, 0, 0.35)");
    C.fillStyle = SHADE;
    C.fillRect(0, 0, SPRITE_PX, SPRITE_PX);
    C.globalCompositeOperation = "source-over";
    C.strokeStyle = "rgba(90, 30, 10, 0.5)";
    C.lineWidth = 1.2;
    C.beginPath();
    for (const [X, Y] of [[32, 8], [54, 27], [10, 27], [44, 41], [20, 41]]) {
      C.moveTo(32, 44);
      C.lineTo(X, Y);
    }
    C.stroke();
    C.strokeStyle = "rgb(110, 60, 25)";
    C.lineWidth = 2;
    C.lineCap = "round";
    C.beginPath();
    C.moveTo(32, 46);
    C.lineTo(32, 58);
    C.stroke();
  } },
  // An acorn: its brown cap and stem over a tan nut, with a shine
  acorn: { scale: 1.3, upright: true, draw(C) {
    const NUT = C.createLinearGradient(20, 28, 44, 58);
    NUT.addColorStop(0, "#d99c58");
    NUT.addColorStop(1, "#8a5426");
    C.fillStyle = NUT;
    C.beginPath();
    C.ellipse(32, 40, 11, 15, 0, 0, Math.PI * 2);
    C.fill();
    C.fillStyle = "rgba(255, 240, 210, 0.35)";
    C.beginPath();
    C.ellipse(27, 41, 2.5, 6, 0.2, 0, Math.PI * 2);
    C.fill();
    C.fillStyle = "#6b4423";
    C.beginPath();
    C.moveTo(17, 31);
    C.bezierCurveTo(17, 17, 47, 17, 47, 31);
    C.quadraticCurveTo(32, 35, 17, 31);
    C.fill();
    C.strokeStyle = "rgba(40, 24, 10, 0.55)";
    C.lineWidth = 1;
    C.beginPath();
    for (const X of [22, 27, 32, 37, 42]) {
      C.moveTo(X - 2, 24);
      C.lineTo(X + 2, 30);
    }
    C.stroke();
    C.strokeStyle = "#5a3a1c";
    C.lineWidth = 2.5;
    C.lineCap = "round";
    C.beginPath();
    C.moveTo(32, 21);
    C.quadraticCurveTo(33, 15, 36, 12);
    C.stroke();
  } },
  // A pumpkin: orange ribs, a shine, and its green stem and leaf
  pumpkin: { scale: 1.6, upright: true, draw(C) {
    for (const [X, WIDTH, COLOR] of [[17, 11, "#c2410c"], [47, 11, "#c2410c"], [24, 12, "#e8661a"], [40, 12, "#e8661a"], [32, 12, "#ff8a2a"]]) {
      C.fillStyle = COLOR;
      C.beginPath();
      C.ellipse(X, 40, WIDTH, 15, 0, 0, Math.PI * 2);
      C.fill();
    }
    C.fillStyle = "rgba(255, 220, 160, 0.35)";
    C.beginPath();
    C.ellipse(28, 34, 3, 6, -0.3, 0, Math.PI * 2);
    C.fill();
    C.fillStyle = "#5b6b2a";
    C.beginPath();
    C.moveTo(30, 27);
    C.lineTo(34, 27);
    C.quadraticCurveTo(35, 20, 39, 17);
    C.lineTo(37, 15);
    C.quadraticCurveTo(31, 19, 30, 27);
    C.fill();
    C.fillStyle = "#6f8f2f";
    C.beginPath();
    C.ellipse(25, 22, 6, 3, -0.5, 0, Math.PI * 2);
    C.fill();
  } },
  // A snowflake: six white arms with branches, edged in COLOR so it shows on a light page too
  snowflake: { scale: 1.5, draw(C, COLOR) {
    const ARMS = (STYLE, WIDTH) => {
      C.strokeStyle = STYLE;
      C.lineWidth = WIDTH;
      C.lineCap = "round";
      for (let ARM = 0; ARM < 6; ARM++) {
        C.save();
        C.translate(32, 32);
        C.rotate((ARM * Math.PI) / 3);
        C.beginPath();
        C.moveTo(0, 0);
        C.lineTo(0, -26);
        for (const [ALONG, OUT] of [[10, 7], [18, 5]]) {
          C.moveTo(0, -ALONG);
          C.lineTo(-OUT, -ALONG - OUT);
          C.moveTo(0, -ALONG);
          C.lineTo(OUT, -ALONG - OUT);
        }
        C.stroke();
        C.restore();
      }
    };
    ARMS(`rgba(${COLOR}, 0.55)`, 5);
    ARMS("rgba(255, 255, 255, 0.98)", 2.4);
  } },
  // A soft flake of snow: white, with an edge of COLOR
  snow: { scale: 0.8, draw(C, COLOR) {
    const GLOW = C.createRadialGradient(32, 32, 0, 32, 32, 30);
    GLOW.addColorStop(0, "rgba(255, 255, 255, 1)");
    GLOW.addColorStop(0.45, "rgba(255, 255, 255, 0.9)");
    GLOW.addColorStop(0.62, `rgba(${COLOR}, 0.55)`);
    GLOW.addColorStop(1, `rgba(${COLOR}, 0)`);
    C.fillStyle = GLOW;
    C.fillRect(0, 0, SPRITE_PX, SPRITE_PX);
  } },
  // An ornament in COLOR: a shiny ball with a gold band, cap, and hook
  bauble: { scale: 1.3, upright: true, draw(C, COLOR) {
    const BALL = C.createRadialGradient(26, 31, 1, 32, 38, 20);
    BALL.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    BALL.addColorStop(0.25, `rgb(${COLOR})`);
    BALL.addColorStop(1, `rgb(${COLOR})`);
    C.fillStyle = BALL;
    C.beginPath();
    C.arc(32, 38, 19, 0, Math.PI * 2);
    C.fill();
    C.globalCompositeOperation = "source-atop";
    const SHADE = C.createRadialGradient(28, 33, 8, 32, 38, 22);
    SHADE.addColorStop(0, "rgba(0, 0, 0, 0)");
    SHADE.addColorStop(1, "rgba(0, 0, 0, 0.4)");
    C.fillStyle = SHADE;
    C.fillRect(0, 0, SPRITE_PX, SPRITE_PX);
    C.globalCompositeOperation = "source-over";
    C.strokeStyle = "rgba(255, 236, 170, 0.75)";
    C.lineWidth = 1.6;
    C.beginPath();
    C.ellipse(32, 38, 19, 5, 0, 0, Math.PI);
    C.stroke();
    const CAP = C.createLinearGradient(27, 0, 37, 0);
    CAP.addColorStop(0, "#b8892a");
    CAP.addColorStop(0.5, "#ffe08a");
    CAP.addColorStop(1, "#b8892a");
    C.fillStyle = CAP;
    C.fillRect(27, 15, 10, 6);
    C.strokeStyle = "#d9b44a";
    C.lineWidth = 1.5;
    C.beginPath();
    C.arc(32, 12, 3.5, Math.PI * 0.9, Math.PI * 2.1);
    C.stroke();
  } },
  // Holly: two spiky green leaves and three red berries
  holly: { scale: 1.5, draw(C) {
    for (const [X, Y, TURN] of [[30, 34, -2.6], [34, 34, -0.55]]) {
      C.save();
      C.translate(X, Y);
      C.rotate(TURN);
      outline(C, HOLLY_LEAF);
      C.fillStyle = "#1d7a3c";
      C.fill();
      C.strokeStyle = "rgba(150, 230, 170, 0.6)";
      C.lineWidth = 1;
      C.beginPath();
      C.moveTo(1, 0);
      C.lineTo(25, 0);
      C.stroke();
      C.restore();
    }
    for (const [X, Y] of [[28, 38], [36, 38], [32, 32]]) {
      const BERRY = C.createRadialGradient(X - 1.5, Y - 1.5, 0.5, X, Y, 5);
      BERRY.addColorStop(0, "#ff8a8a");
      BERRY.addColorStop(0.4, "#e01e2e");
      BERRY.addColorStop(1, "#8a0a14");
      C.fillStyle = BERRY;
      C.beginPath();
      C.arc(X, Y, 4.6, 0, Math.PI * 2);
      C.fill();
    }
  } },
  // A glowing gold star with five points
  goldStar: { scale: 1.2, draw(C) {
    C.beginPath();
    for (let POINT = 0; POINT < 10; POINT++) {
      const REACH = POINT % 2 ? 9 : 22;
      const ANGLE = -Math.PI / 2 + (POINT * Math.PI) / 5;
      C.lineTo(32 + REACH * Math.cos(ANGLE), 32 + REACH * Math.sin(ANGLE));
    }
    C.closePath();
    C.shadowColor = "rgba(255, 210, 90, 0.9)";
    C.shadowBlur = 8;
    const FILL = C.createLinearGradient(0, 10, 0, 54);
    FILL.addColorStop(0, "#fff1b0");
    FILL.addColorStop(0.5, "#f2c14e");
    FILL.addColorStop(1, "#c8901a");
    C.fillStyle = FILL;
    C.fill();
  } },
  // A candy cane: white, striped red
  candyCane: { scale: 1.6, upright: true, draw(C) {
    const CANE = () => {
      C.beginPath();
      C.moveTo(38, 56);
      C.lineTo(38, 22);
      C.arc(30, 22, 8, 0, Math.PI, true);
      C.lineTo(22, 28);
    };
    C.lineCap = "round";
    C.lineWidth = 7.5;
    C.strokeStyle = "#fffaf0";
    CANE();
    C.stroke();
    C.lineCap = "butt";
    C.setLineDash([4.5, 4.5]);
    C.strokeStyle = "#e01e2e";
    CANE();
    C.stroke();
    C.setLineDash([]);
  } },
  // A flower in COLOR: five petals, white toward its middle, around a yellow center
  blossom: { scale: 1.4, draw(C, COLOR) {
    C.translate(32, 32);
    for (let PETAL = 0; PETAL < 5; PETAL++) {
      C.save();
      C.rotate((PETAL * Math.PI * 2) / 5);
      const FILL = C.createRadialGradient(0, -5, 1, 0, -12, 14);
      FILL.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      FILL.addColorStop(0.45, `rgb(${COLOR})`);
      FILL.addColorStop(1, `rgb(${COLOR})`);
      C.fillStyle = FILL;
      C.beginPath();
      C.ellipse(0, -13, 8.5, 13, 0, 0, Math.PI * 2);
      C.fill();
      C.strokeStyle = "rgba(150, 60, 110, 0.22)";
      C.lineWidth = 1;
      C.stroke();
      C.restore();
    }
    C.fillStyle = "#ffd77a";
    C.beginPath();
    C.arc(0, 0, 5.5, 0, Math.PI * 2);
    C.fill();
  } },
  // A petal in COLOR, paler toward its notched tip
  petal: { scale: 1, draw(C, COLOR) {
    C.beginPath();
    C.moveTo(32, 54);
    C.bezierCurveTo(14, 44, 16, 18, 28, 10);
    C.lineTo(32, 15);
    C.lineTo(36, 10);
    C.bezierCurveTo(48, 18, 50, 44, 32, 54);
    C.closePath();
    const FILL = C.createLinearGradient(0, 54, 0, 10);
    FILL.addColorStop(0, `rgb(${COLOR})`);
    FILL.addColorStop(1, "rgb(255, 245, 250)");
    C.fillStyle = FILL;
    C.fill();
    C.strokeStyle = "rgba(200, 90, 140, 0.35)";
    C.lineWidth = 1.2;
    C.stroke();
  } },
  // A heart in COLOR, with a shine at its top
  heart: { scale: 1, upright: true, draw(C, COLOR) {
    C.beginPath();
    C.moveTo(32, 52);
    C.bezierCurveTo(10, 38, 10, 16, 24, 16);
    C.bezierCurveTo(29, 16, 32, 20, 32, 24);
    C.bezierCurveTo(32, 20, 35, 16, 40, 16);
    C.bezierCurveTo(54, 16, 54, 38, 32, 52);
    C.closePath();
    const FILL = C.createLinearGradient(0, 16, 0, 52);
    FILL.addColorStop(0, "rgba(255, 255, 255, 0.9)");
    FILL.addColorStop(0.35, `rgb(${COLOR})`);
    FILL.addColorStop(1, `rgb(${COLOR})`);
    C.fillStyle = FILL;
    C.fill();
    C.strokeStyle = "rgba(200, 80, 140, 0.35)";
    C.lineWidth = 1.2;
    C.stroke();
  } },
  // A glowing square pixel in COLOR, its top edge lit
  pixel: { scale: 0.7, level: true, draw(C, COLOR) {
    C.shadowColor = `rgba(${COLOR}, 0.9)`;
    C.shadowBlur = 10;
    C.fillStyle = `rgb(${COLOR})`;
    C.fillRect(20, 20, 24, 24);
    C.shadowBlur = 0;
    C.fillStyle = "rgba(255, 255, 255, 0.35)";
    C.fillRect(20, 20, 24, 5);
  } },
  // A 0 and a 1, in green blocks
  bit0: { scale: 1.5, level: true, draw(C) { drawBit(C, BIT_ROWS[0]); } },
  bit1: { scale: 1.5, level: true, draw(C) { drawBit(C, BIT_ROWS[1]); } },
  // A clover in COLOR: three leaves, or four, and a stem
  clover: { scale: 1.5, draw(C, COLOR) { drawClover(C, COLOR, 3); } },
  fourLeaf: { scale: 1.6, draw(C, COLOR) { drawClover(C, COLOR, 4); } },
  // A painted egg in COLOR, with a white stripe, a zigzag, and dots
  egg: { scale: 1.4, upright: true, draw(C, COLOR) {
    C.beginPath();
    C.ellipse(32, 34, 16, 22, 0, 0, Math.PI * 2);
    const SHELL = C.createLinearGradient(0, 12, 0, 56);
    SHELL.addColorStop(0, "rgba(255, 255, 255, 0.92)");
    SHELL.addColorStop(0.3, `rgb(${COLOR})`);
    SHELL.addColorStop(1, `rgb(${COLOR})`);
    C.fillStyle = SHELL;
    C.fill();
    C.strokeStyle = "rgba(90, 80, 150, 0.3)";
    C.lineWidth = 1.2;
    C.stroke();
    C.save();
    C.clip();
    C.strokeStyle = "rgba(255, 255, 255, 0.95)";
    C.lineWidth = 3;
    C.lineCap = "round";
    C.beginPath();
    C.moveTo(14, 30);
    C.quadraticCurveTo(32, 38, 50, 30);
    C.stroke();
    C.lineWidth = 2.2;
    C.beginPath();
    C.moveTo(15, 44);
    for (let STEP = 1; STEP <= 6; STEP++) C.lineTo(15 + STEP * 6, STEP % 2 ? 39 : 44);
    C.stroke();
    C.fillStyle = "rgba(255, 255, 255, 0.95)";
    for (const [X, Y] of [[26, 20], [34, 18], [40, 23]]) {
      C.beginPath();
      C.arc(X, Y, 1.9, 0, Math.PI * 2);
      C.fill();
    }
    C.restore();
  } },
  // A little yellow chick: a round body, its head, an eye, a beak, and a wing
  chick: { scale: 1.3, upright: true, draw(C) {
    C.fillStyle = "#ffd65c";
    C.beginPath();
    C.arc(32, 40, 16, 0, Math.PI * 2);
    C.fill();
    C.beginPath();
    C.arc(40, 24, 11, 0, Math.PI * 2);
    C.fill();
    C.fillStyle = "#f0b93a";
    C.beginPath();
    C.ellipse(28, 40, 8, 6, 0.3, 0, Math.PI * 2);
    C.fill();
    C.fillStyle = "#ef8a2c";
    C.beginPath();
    C.moveTo(50, 22);
    C.lineTo(58, 25);
    C.lineTo(50, 28);
    C.closePath();
    C.fill();
    C.fillStyle = "#3a2c5c";
    C.beginPath();
    C.arc(43, 22, 1.8, 0, Math.PI * 2);
    C.fill();
  } },
  // A bunny's head in COLOR: two long ears, pink inside, and a face
  bunny: { scale: 1.5, upright: true, draw(C, COLOR) {
    C.fillStyle = `rgb(${COLOR})`;
    for (const [X, TURN] of [[24, -0.14], [40, 0.14]]) {
      C.beginPath();
      C.ellipse(X, 18, 6, 15, TURN, 0, Math.PI * 2);
      C.fill();
    }
    C.beginPath();
    C.arc(32, 41, 15, 0, Math.PI * 2);
    C.fill();
    C.fillStyle = "#ffb6cc";
    for (const [X, TURN] of [[24, -0.14], [40, 0.14]]) {
      C.beginPath();
      C.ellipse(X, 19, 2.8, 10, TURN, 0, Math.PI * 2);
      C.fill();
    }
    C.beginPath();
    C.arc(32, 44, 2.2, 0, Math.PI * 2);
    C.fill();
    C.fillStyle = "#3a2c5c";
    for (const X of [26, 38]) {
      C.beginPath();
      C.arc(X, 38, 1.9, 0, Math.PI * 2);
      C.fill();
    }
  } },
  // A gear in COLOR: eight teeth around a ring with a hole, lighter on one side like metal
  gear: { scale: 1.9, draw(C, COLOR) {
    C.save();
    C.translate(32, 32);
    C.fillStyle = `rgb(${COLOR})`;
    for (let TOOTH = 0; TOOTH < 8; TOOTH++) {
      C.save();
      C.rotate((TOOTH * Math.PI) / 4);
      C.fillRect(-5, -28, 10, 11);
      C.restore();
    }
    C.beginPath();
    C.arc(0, 0, 20, 0, Math.PI * 2);
    C.fill();
    C.globalCompositeOperation = "source-atop";
    const SHINE = C.createLinearGradient(-22, -22, 22, 22);
    SHINE.addColorStop(0, "rgba(255, 245, 225, 0.45)");
    SHINE.addColorStop(1, "rgba(0, 0, 0, 0.3)");
    C.fillStyle = SHINE;
    C.fillRect(-32, -32, 64, 64);
    C.globalCompositeOperation = "destination-out";
    C.beginPath();
    C.arc(0, 0, 8, 0, Math.PI * 2);
    C.fill();
    C.restore();
  } },
  // A hex nut in COLOR
  nut: { scale: 1.2, draw(C, COLOR) {
    const CORNERS = Array.from({ length: 6 }, (_, AT) => [32 + 24 * Math.cos((AT * Math.PI) / 3), 32 + 24 * Math.sin((AT * Math.PI) / 3)]);
    outline(C, CORNERS);
    const FACE = C.createLinearGradient(10, 10, 54, 54);
    FACE.addColorStop(0, `rgba(${COLOR}, 1)`);
    FACE.addColorStop(1, "rgba(30, 26, 22, 1)");
    C.fillStyle = FACE;
    C.fill();
    C.strokeStyle = "rgba(255, 245, 225, 0.35)";
    C.lineWidth = 1.5;
    C.stroke();
    C.globalCompositeOperation = "destination-out";
    C.beginPath();
    C.arc(32, 32, 10, 0, Math.PI * 2);
    C.fill();
    C.globalCompositeOperation = "source-over";
  } }
};

// Drawn sprites, by kind and color, so each is drawn once
const DRAWN_SPRITES = new Map();

// A sprite of KIND (with COLOR, for one drawn in a color), drawn on its own canvas: { image, scale, upright, level }, or
// null when this browser has no canvas to draw it on
function drawnSprite(KIND, COLOR) {
  const KEY = `${KIND}:${COLOR || ""}`;
  if (DRAWN_SPRITES.has(KEY)) return DRAWN_SPRITES.get(KEY);
  let SPRITE = null;
  try {
    const CANVAS = typeof OffscreenCanvas === "function"
      ? new OffscreenCanvas(SPRITE_PX, SPRITE_PX)
      : Object.assign(self.document.createElement("canvas"), { width: SPRITE_PX, height: SPRITE_PX });
    const KIND_LOOK = SPRITE_KINDS[KIND];
    KIND_LOOK.draw(CANVAS.getContext("2d"), COLOR);
    SPRITE = { image: CANVAS, scale: KIND_LOOK.scale, upright: !!KIND_LOOK.upright, level: !!KIND_LOOK.level };
  } catch (ERROR) {
    console.warn("Could not draw a star sprite:", ERROR);
  }
  DRAWN_SPRITES.set(KEY, SPRITE);
  return SPRITE;
}

// The theme in use: its look, and its sprites ("star" for the star image, which may still be loading)
S.look = THEME_LOOKS.prismal;
S.sprites = ["star"];

// Use theme NAME's stars (Prismal's for a name it doesn't know), in its colors, or a Custom theme's COLORS ({ link, ring,
// paddle })
S.useTheme = function useTheme(NAME, COLORS) {
  S.look = { ...(THEME_LOOKS[NAME] || THEME_LOOKS.prismal), ...(COLORS || {}) };
  S.sprites = S.look.sprites
    .map((KIND) => (KIND === "star" ? "star" : Array.isArray(KIND) ? drawnSprite(KIND[0], KIND[1]) : drawnSprite(KIND)))
    .filter(Boolean);
  if (!S.sprites.length) S.sprites = ["star"];
  S.stillDirty = true;
};

// The star image as a sprite, made once for each image (every star draws it, every frame)
let STAR_SPRITE = null;

// The sprite STAR draws as ({ image, scale, upright, level }), or null while the star image it needs is still loading
function spriteFor(STAR) {
  if (typeof STAR.kind !== "number") STAR.kind = Math.random();          // Its own kind, kept as it moves (and saved)
  const SPRITE = S.sprites[Math.floor(STAR.kind * S.sprites.length) % S.sprites.length];
  if (SPRITE !== "star") return SPRITE;
  if (!STAR_SPRITES.ready) return null;
  if (!STAR_SPRITE || STAR_SPRITE.image !== STAR_SPRITES.img) STAR_SPRITE = { image: STAR_SPRITES.img, scale: 1, upright: false, level: false };
  return STAR_SPRITE;
}

// Can every star be drawn now? (The star image has loaded, when the theme uses it)
function spritesReady() {
  return STAR_SPRITES.ready || !S.sprites.includes("star");
}

/* GROUP: Holding still */
// Settings' Reduced Motion can hold the starfield still: it's drawn once (and again when its size, theme, or star image
// changes), and nothing moves. stillDirty: it needs drawing again.
S.isStill = false;
S.stillDirty = true;

/* GROUP: Link throttle state */
// Count frames so we can rebuild link geometry every N frames.
let LINK_FRAME = 0;

// Flag used to force an immediate link rebuild (ex: fast pointer movement).
let LINKS_DIRTY = true;

/* GROUP: Links fade near the edges */
// Faster edge fade helper for links (keeps rendering logic light).
function getEdgeFadeFactorFast(STAR) {

  // Approximate star "radius" based on how large it draws on screen.
  const STAR_RADIUS = (STAR.whiteValue * 2 + STAR.size) || 0;

  // Measure padded distance to each edge (radius avoids visible popping at wrap).
  const DIST_LEFT = STAR.x + STAR_RADIUS;
  const DIST_RIGHT = (S.canvasWidth + STAR_RADIUS) - STAR.x;              // Distance to right edge including radius
  const DIST_TOP = STAR.y + STAR_RADIUS;                                  // Distance to top edge including radius
  const DIST_BOTTOM = (S.canvasHeight + STAR_RADIUS) - STAR.y;            // Distance to bottom edge including radius

  // Find the closest edge distance (the "most at risk" direction).
  const MIN_EDGE_DISTANCE = Math.min(DIST_LEFT, DIST_RIGHT, DIST_TOP, DIST_BOTTOM);

  // Define fade band width (cap it so it stays cheap).
  const FADE_BAND = Math.min(90, S.screenPerimeter * 0.03) || 1;

  // Convert closest distance into 0..1 fade factor.
  const T =
    MIN_EDGE_DISTANCE <= 0 ? 0 :                                          // At/over edge => fully faded
    MIN_EDGE_DISTANCE >= FADE_BAND ? 1 :                                  // Safely inside => full strength
    (MIN_EDGE_DISTANCE / FADE_BAND);                                      // Otherwise scale proportionally

  // Square for quick easing (cheap "smooth-ish" curve).
  return T * T;
}

/* GROUP: Time scaling helpers */
// Define how many ms one 60fps frame represents (conversion constant).
const SIXTY_FPS_FRAME_MS = 1000 / 60;

// Clamp dt (ms) to prevent tab-sleep teleports and clock weirdness.
function clampDtMs(DT_MS) {

  // Prevent negative dt (clock weirdness) from producing inverted updates.
  if (DT_MS < 0) return 0;

  // Cap dt so tab sleep / lag spikes don't cause massive forces and teleports.
  if (DT_MS > 50) return 50;

  // Return dt unchanged when it is in a safe range.
  return DT_MS;
}

// Convert a per-frame decay constant into a time-based decay.
function decayPerFrameToDt(BASE_PER_FRAME, DT_FRAMES) {
  // Example: 0.98 per frame becomes 0.98^DT_FRAMES for variable FPS.
  return Math.pow(BASE_PER_FRAME, DT_FRAMES);
}

/* #endregion 0) ENGINE STATE + HELPERS */



/*======================================================================
 * #region 1) PHYSICS
 *====================================================================*/

/* GROUP: Physics entry point */
// Decide how each star should move.
S.updateStarPhysics = function updateStarPhysics() {

  // Bail early if we have no stars to simulate.
  if (!S.starList.length) return;

  // Sample time from Setup helper (performance.now when possible).
  const NOW_MS = S.getNowMs();

  // Mark start time for per-frame debug timing.
  const FRAME_START_MS = NOW_MS;

  // Use previous timestamp, or default to NOW on first frame.
  const LAST_PHYSICS_MS = S.lastPhysicsMs || NOW_MS;

  // Compute elapsed time and clamp to avoid huge simulation jumps.
  const DT_MS = clampDtMs(NOW_MS - LAST_PHYSICS_MS);

  // Store this frame's timestamp for next update.
  S.lastPhysicsMs = NOW_MS;

  // Normalize elapsed time into "60fps frames".
  const DT_FRAMES = DT_MS / SIXTY_FPS_FRAME_MS;                           // dt in "frames"

  // Bail if dt is zero so we don't waste work.
  if (DT_FRAMES <= 0) return;

  /* GROUP: Ranges + settings */
  // Define maximum range where pointer forces can affect stars.
  const INFLUENCE_RANGE = S.screenPerimeter * 0.2;

  // Precompute squared range for cheap comparisons.
  const INFLUENCE_RANGE_SQ = INFLUENCE_RANGE * INFLUENCE_RANGE;

  // Local distance threshold for wrap vs bounce behavior.
  const WRAP_DISTANCE_SQ = 200 * 200;

  // Grab UI-tunable settings.
  const SETTINGS = S.interactionSettings;

  // Grab precomputed screen scaling powers.
  const SCALE = S.screenScalePowers;

  /* GROUP: Time-based decays */
  // Turn each "per frame at 60 FPS" decay into one for this frame's real length.
  const MOMENTUM_DECAY = decayPerFrameToDt(0.98, DT_FRAMES);
  const WHITE_DECAY = decayPerFrameToDt(0.98, DT_FRAMES);                 // White flash decay per dt
  const POINTER_SPEED_DECAY = decayPerFrameToDt(0.5, DT_FRAMES);          // Pointer energy decay per dt
  const RING_DECAY = decayPerFrameToDt(0.95, DT_FRAMES);                  // Ring timer decay per dt
  const POKE_DECAY = decayPerFrameToDt(0.85, DT_FRAMES);                  // Poke timer decay per dt

  /* GROUP: Update each star */
  for (const STAR of S.starList) {                                        // Iterate all stars

    // Prevent paddle bounce and normal bounce from fighting each other.
    let DID_BOUNCE = false;

    // Compute pointer delta vector (pointer minus star).
    const POINTER_DELTA_X = S.pointerClientX - STAR.x;
    const POINTER_DELTA_Y = S.pointerClientY - STAR.y;                    // dy to pointer

    // Compute squared distance for range checks.
    const DISTANCE_TO_POINTER_SQ =
      POINTER_DELTA_X * POINTER_DELTA_X + POINTER_DELTA_Y * POINTER_DELTA_Y; // dx^2 + dy^2

    /* GROUP: Proximity-only forces */
    if (DISTANCE_TO_POINTER_SQ < INFLUENCE_RANGE_SQ) {                    // Only compute expensive forces in range

      // Compute true distance and add epsilon to prevent divide-by-zero.
      const DISTANCE_TO_POINTER = Math.sqrt(DISTANCE_TO_POINTER_SQ) + 0.0001;

      // Normalize delta into a unit vector toward pointer.
      const UNIT_TO_POINTER_X = POINTER_DELTA_X / DISTANCE_TO_POINTER;
      const UNIT_TO_POINTER_Y = POINTER_DELTA_Y / DISTANCE_TO_POINTER;    // uy

      /* GROUP: Attraction */
      // Convert distance into 0..1 gradient inside attraction radius.
      let ATTRACTION_GRADIENT =
        1 - (DISTANCE_TO_POINTER / ((SETTINGS.attractRadius * SCALE.attractionGradient) || 1)); // Invert normalized distance

      // Clamp so it never goes negative outside radius.
      ATTRACTION_GRADIENT = Math.max(0, ATTRACTION_GRADIENT);

      // Shape attraction falloff curve.
      const ATTRACTION_SHAPE = Math.pow(
        ATTRACTION_GRADIENT,                                             // Base gradient
        Math.max(0.1, (SETTINGS.attractScale * SCALE.attractionShape)) // Exponent (never below 0.1)
      );

      // Compute attraction force (settings + screen scale + pointer energy + shape).
      const ATTRACTION_FORCE =
        (SETTINGS.attractStrength * SCALE.attractionForce) *  // Base strength scaled
        S.pointerSpeedUnits *                                            // Pointer energy multiplier
        ATTRACTION_SHAPE;                                                // Curve-shaped falloff

      /* GROUP: Repulsion */
      // Convert distance into 0..1 gradient inside repulsion radius.
      let REPULSION_GRADIENT =
        1 - (DISTANCE_TO_POINTER / ((SETTINGS.repelRadius * SCALE.repulsionGradient) || 1)); // Invert normalized distance

      // Clamp so it never goes negative outside radius.
      REPULSION_GRADIENT = Math.max(0, REPULSION_GRADIENT);

      // Shape repulsion falloff curve.
      const REPULSION_SHAPE = Math.pow(
        REPULSION_GRADIENT,                                               // Base gradient
        Math.max(0.1, (SETTINGS.repelScale * SCALE.repulsionShape))                        // Exponent (never below 0.1)
      );

      // Compute repulsion force (settings + screen scale + pointer energy + shape).
      const REPULSION_FORCE =
        (SETTINGS.repelStrength * SCALE.repulsionForce) *      // Base strength scaled
        S.pointerSpeedUnits *                                             // Pointer energy multiplier
        REPULSION_SHAPE;                                                  // Curve-shaped falloff

      /* GROUP: Poke */
      // Define poke radius as a fraction of screen size.
      const POKE_RADIUS = S.screenPerimeter * 0.2;

      // Convert distance into 0..1 poke gradient inside poke radius.
      const POKE_GRADIENT = 1 - (DISTANCE_TO_POINTER / POKE_RADIUS);

      // Shape poke so it ramps sharply near pointer.
      const POKE_SHAPE = Math.pow(Math.max(0, POKE_GRADIENT), 2);

      // Compute poke force (settings + impulse timer + shape).
      const POKE_FORCE =
        (0.01 * SETTINGS.pokeStrength) *                                  // Poke strength base
        S.pokeImpulseTimer *                                              // Impulse timer multiplier
        POKE_SHAPE;                                                       // Shape falloff

      /* GROUP: Apply proximity-only forces */
      STAR.momentumX += (ATTRACTION_FORCE * UNIT_TO_POINTER_X) * DT_FRAMES; // Pull toward pointer (x)
      STAR.momentumY += (ATTRACTION_FORCE * UNIT_TO_POINTER_Y) * DT_FRAMES; // Pull toward pointer (y)

      STAR.momentumX += (REPULSION_FORCE * -UNIT_TO_POINTER_X) * DT_FRAMES; // Push away from pointer (x)
      STAR.momentumY += (REPULSION_FORCE * -UNIT_TO_POINTER_Y) * DT_FRAMES; // Push away from pointer (y)

      STAR.momentumX += (POKE_FORCE * -UNIT_TO_POINTER_X) * DT_FRAMES;      // Poke burst away (x)
      STAR.momentumY += (POKE_FORCE * -UNIT_TO_POINTER_Y) * DT_FRAMES;      // Poke burst away (y)
    }

    /* GROUP: Global forces */
    const DRIFT_BOOST = Math.min(7, 0.01 * (S.pointerSpeedUnits + 0.0001)); // Drift boost increases with pointer energy (capped)

    STAR.momentumX += (STAR.vx * DRIFT_BOOST) * DT_FRAMES;                // Add baseline drift (x) into momentum
    STAR.momentumY += (STAR.vy * DRIFT_BOOST) * DT_FRAMES;                // Add baseline drift (y) into momentum

    /* GROUP: Keyboard influence */
    STAR.momentumX += KEYBOARD.addX + (KEYBOARD.multX * STAR.vx * 0.05); // Add keyboard impulse + drift assist (x)
    STAR.momentumY += KEYBOARD.addY + (KEYBOARD.multY * STAR.vy * 0.05); // Add keyboard impulse + drift assist (y)

    STAR.momentumX *= KEYBOARD.multX;                               // Multiply momentum (x) for speed scaling keys
    STAR.momentumY *= KEYBOARD.multY;                               // Multiply momentum (y) for speed scaling keys

    /* GROUP: Magnet orbit */
    if (KEYBOARD.magnetY > 0 || KEYBOARD.magnetPointer) {    // If magnet mode is active

      const CANVAS = S.constellationCanvas;                               // Canvas ref for bounding rect conversions

      if (CANVAS) {                                                       // Proceed only if canvas exists

        const RECT = { left: 0, top: 0 };                                 // Canvas is position:fixed + inset:0 (no DOM rect in a worker)

        // Magnet target in CANVAS space.
        let MAGNET_X_CANVAS, MAGNET_Y_CANVAS;

        if (KEYBOARD.magnetPointer) {                              // Pointer-centered magnet mode
          MAGNET_X_CANVAS = S.pointerClientX - RECT.left;                 // Pointer x relative to canvas
          MAGNET_Y_CANVAS = S.pointerClientY - RECT.top;                  // Pointer y relative to canvas
        } else {                                                          // Grid magnet mode
          MAGNET_X_CANVAS = (KEYBOARD.magnetX / 100) * S.canvasWidth;  // Percent -> canvas x
          MAGNET_Y_CANVAS = (KEYBOARD.magnetY / 100) * S.canvasHeight; // Percent -> canvas y
        }

        // Vector from star -> magnet.
        const DELTA_TO_MAGNET_X = MAGNET_X_CANVAS - STAR.x;
        const DELTA_TO_MAGNET_Y = MAGNET_Y_CANVAS - STAR.y;               // dy to magnet

        // Distance to magnet (epsilon prevents divide-by-zero).
        const DIST_TO_MAGNET = Math.sqrt(
          DELTA_TO_MAGNET_X * DELTA_TO_MAGNET_X + DELTA_TO_MAGNET_Y * DELTA_TO_MAGNET_Y
        ) + 0.0001;                                                       // Add epsilon

        // Unit vector toward magnet (scaled up for "snappy" feel).
        const UNIT_TOWARD_MAGNET_X = (DELTA_TO_MAGNET_X / DIST_TO_MAGNET) * 5;
        const UNIT_TOWARD_MAGNET_Y = (DELTA_TO_MAGNET_Y / DIST_TO_MAGNET) * 5; // uy * gain

        // Orbit direction (default clockwise).
        const ORBIT_DIR = (KEYBOARD.magnetDir === -1) ? -1 : 1;

        // Perpendicular orbit vector (rotate 90 degrees).
        const UNIT_ORBIT_X = (-UNIT_TOWARD_MAGNET_Y) * ORBIT_DIR;
        const UNIT_ORBIT_Y = ( UNIT_TOWARD_MAGNET_X) * ORBIT_DIR;         // Rotate (ux,uy) -> (-uy,ux)

        const MAGNET_STRENGTH = KEYBOARD.magnetStrength || 1;      // Optional external strength knob (default 1)

        const FALLOFF = 0.35;                                             // Distance falloff constant

        const FALL_FACTOR =
          1 / (1 + FALLOFF * DIST_TO_MAGNET / (S.screenPerimeter || 1));  // Soft falloff vs distance and screen size

        const BASE_FORCE =
          (0.08 * SETTINGS.clamp * SCALE.forceClamp) * MAGNET_STRENGTH * FALL_FACTOR; // Base force tied to clamp and scale

        const PULL_FORCE = BASE_FORCE * 0.55;                             // Portion of force used to pull inward
        const SPIN_FORCE = BASE_FORCE * 0.95;                             // Portion of force used to spin/orbit

        STAR.momentumX += (UNIT_TOWARD_MAGNET_X * PULL_FORCE + UNIT_ORBIT_X * SPIN_FORCE) * DT_FRAMES; // Apply pull+spin (x)
        STAR.momentumY += (UNIT_TOWARD_MAGNET_Y * PULL_FORCE + UNIT_ORBIT_Y * SPIN_FORCE) * DT_FRAMES; // Apply pull+spin (y)

        LINKS_DIRTY = true;                                               // Force link rebuild since geometry changed strongly
      }
    }

    /* GROUP: Momentum clamp */
    const MOMENTUM_LIMIT = 2 * SETTINGS.clamp * SCALE.forceClamp;         // Max allowed momentum magnitude

    const MOMENTUM_MAG = Math.sqrt(                                       // Compute |momentum|
      STAR.momentumX * STAR.momentumX + STAR.momentumY * STAR.momentumY
    );

    if (MOMENTUM_MAG > MOMENTUM_LIMIT) {                                  // If momentum exceeds cap
      const MOMENTUM_SCALE = MOMENTUM_LIMIT / MOMENTUM_MAG;               // Scale factor to bring magnitude down to cap
      STAR.momentumX *= MOMENTUM_SCALE;                                   // Clamp momentum (x)
      STAR.momentumY *= MOMENTUM_SCALE;                                   // Clamp momentum (y)
    }

    /* GROUP: Integration */
    STAR.x += (STAR.vx + STAR.momentumX) * DT_FRAMES;                     // Integrate x position
    STAR.y += (STAR.vy + STAR.momentumY) * DT_FRAMES;                     // Integrate y position

    /* GROUP: Momentum friction with floor */
    const MIN_MOM = 0.01;                                                 // Minimum momentum floor to avoid "stuck" micro jitter

    STAR.momentumX *= MOMENTUM_DECAY;                                     // Apply momentum decay (x)
    STAR.momentumY *= MOMENTUM_DECAY;                                     // Apply momentum decay (y)

    if (STAR.momentumX !== 0) {                                           // If non-zero momentum exists (x)
      STAR.momentumX = Math.sign(STAR.momentumX) * Math.max(MIN_MOM, Math.abs(STAR.momentumX)); // Keep at least MIN_MOM
    }

    if (STAR.momentumY !== 0) {                                           // If non-zero momentum exists (y)
      STAR.momentumY = Math.sign(STAR.momentumY) * Math.max(MIN_MOM, Math.abs(STAR.momentumY)); // Keep at least MIN_MOM
    }

    /* GROUP: Paddle star physics */
    if (KEYBOARD.paddlesTimer > 0 && STAR === S.starList[0]) {      // If paddles active and this is the special "ball" star

      STAR.whiteValue = 1;                                                // Force the ball star to appear bright
      STAR.opacity = 1;                                                   // Force full opacity for ball visibility

      const CANVAS = S.constellationCanvas;                               // Canvas ref for view bounds mapping

      if (CANVAS) {                                                       // Proceed only if canvas exists

        const RECT = { left: 0, top: 0 };                                 // Canvas is position:fixed + inset:0 (no DOM rect in a worker)

        const VIEW_LEFT = -RECT.left;                                     // Visible left bound in canvas space
        const VIEW_TOP = -RECT.top;                                       // Visible top bound in canvas space
        const VIEW_RIGHT = VIEW_LEFT + S.canvasWidth;                     // Visible right bound in canvas space
        const VIEW_BOTTOM = VIEW_TOP + S.canvasHeight;                    // Visible bottom bound in canvas space

        const PADDLE_CENTER_X =
          VIEW_LEFT + (KEYBOARD.paddlesX / 100) * S.canvasWidth;          // Paddle x (percent -> view/canvas space)
        const PADDLE_CENTER_Y =
          VIEW_TOP + (KEYBOARD.paddlesY / 100) * S.canvasHeight;          // Paddle y (percent -> view/canvas space)

        const PADDLE_W = S.canvasWidth * 0.10;                            // Paddle width as % of viewport
        const PADDLE_H = S.canvasHeight * 0.10;                           // Paddle height as % of viewport

        const HALF_PW = PADDLE_W * 0.5;                                   // Half paddle width
        const HALF_PH = PADDLE_H * 0.5;                                   // Half paddle height

        const PADDLE_THICKNESS = Math.max(                                // Paddle stroke thickness
          2,                                                              // Minimum thickness
          Math.min(S.canvasWidth, S.canvasHeight) * 0.03                  // Thickness scaled to viewport
        );

        const HALF_T = PADDLE_THICKNESS * 0.5;                            // Half thickness for collision padding

        const BALL_RADIUS = Math.max(2, (2 + STAR.size) || 2);            // Collision radius for ball star

        const TOTAL_VEL_X = (STAR.vx || 0) + (STAR.momentumX || 0);        // Current x velocity (drift + momentum)
        const TOTAL_VEL_Y = (STAR.vy || 0) + (STAR.momentumY || 0);        // Current y velocity (drift + momentum)

        const BALL_SPEED = Math.sqrt(TOTAL_VEL_X * TOTAL_VEL_X + TOTAL_VEL_Y * TOTAL_VEL_Y); // Speed magnitude

        if (BALL_SPEED > 0.0001) {                                        // Only bounce if moving

          const clamp = (V, A, B) => (V < A ? A : V > B ? B : V);          // Clamp helper for bounce angles

          const MAX_ANGLE = 1.25;                                         // Max deflection angle in radians (~71.6°)

          const PUSH_OUT_X = BALL_RADIUS + HALF_T + 0.5;                  // Push-out distance for left/right hits
          const PUSH_OUT_Y = BALL_RADIUS + HALF_T + 0.5;                  // Push-out distance for top/bottom hits

          const TOUCH_LEFT   = STAR.x <= VIEW_LEFT   + (BALL_RADIUS + HALF_T); // Is ball touching left wall zone
          const TOUCH_RIGHT  = STAR.x >= VIEW_RIGHT  - (BALL_RADIUS + HALF_T); // Is ball touching right wall zone
          const TOUCH_TOP    = STAR.y <= VIEW_TOP    + (BALL_RADIUS + HALF_T); // Is ball touching top wall zone
          const TOUCH_BOTTOM = STAR.y >= VIEW_BOTTOM - (BALL_RADIUS + HALF_T); // Is ball touching bottom wall zone

          const WITHIN_LR_PADDLE =
            (STAR.y >= (PADDLE_CENTER_Y - HALF_PH) && STAR.y <= (PADDLE_CENTER_Y + HALF_PH)); // Within vertical span for L/R paddles

          const WITHIN_TB_PADDLE =
            (STAR.x >= (PADDLE_CENTER_X - HALF_PW) && STAR.x <= (PADDLE_CENTER_X + HALF_PW)); // Within horizontal span for T/B paddles

          const HIT_COOLDOWN_MS = 60;                                     // Bounce cooldown to prevent rapid double-hits

          if (TOUCH_LEFT && WITHIN_LR_PADDLE && TOTAL_VEL_X < 0) {         // Left wall hit, within paddle, moving left

            const OFFSET = clamp((STAR.y - PADDLE_CENTER_Y) / (HALF_PH || 1), -1, 1); // Normalize contact point (-1..1)
            const ANG = OFFSET * MAX_ANGLE;                                // Convert offset into bounce angle

            const OUT_VEL_X = +1 * BALL_SPEED * Math.cos(ANG);            // Bounce to the right with angled component
            const OUT_VEL_Y = BALL_SPEED * Math.sin(ANG);                  // Y component based on angle

            DID_BOUNCE = bounceVertical(                                   // Apply vertical-wall bounce
              STAR, VIEW_LEFT, +1, OUT_VEL_X, OUT_VEL_Y, PUSH_OUT_X, NOW_MS, HIT_COOLDOWN_MS, true
            ) || DID_BOUNCE;                                               // Preserve bounce flag
          } else if (TOUCH_RIGHT && WITHIN_LR_PADDLE && TOTAL_VEL_X > 0) {  // Right wall hit, within paddle, moving right

            const OFFSET = clamp((STAR.y - PADDLE_CENTER_Y) / (HALF_PH || 1), -1, 1); // Normalize contact point
            const ANG = OFFSET * MAX_ANGLE;                                // Convert offset into bounce angle

            const OUT_VEL_X = -1 * BALL_SPEED * Math.cos(ANG);             // Bounce to the left
            const OUT_VEL_Y = BALL_SPEED * Math.sin(ANG);                  // Y component

            DID_BOUNCE = bounceVertical(                                   // Apply vertical-wall bounce
              STAR, VIEW_RIGHT, -1, OUT_VEL_X, OUT_VEL_Y, PUSH_OUT_X, NOW_MS, HIT_COOLDOWN_MS, true
            ) || DID_BOUNCE;                                               // Preserve bounce flag
          } else if (TOUCH_TOP && WITHIN_TB_PADDLE && TOTAL_VEL_Y < 0) {    // Top wall hit, within paddle, moving up

            const OFFSET = clamp((STAR.x - PADDLE_CENTER_X) / (HALF_PW || 1), -1, 1); // Normalize contact point
            const ANG = OFFSET * MAX_ANGLE;                                // Convert offset into bounce angle

            const OUT_VEL_Y = +1 * BALL_SPEED * Math.cos(ANG);             // Bounce downward
            const OUT_VEL_X = BALL_SPEED * Math.sin(ANG);                  // X component based on angle

            DID_BOUNCE = bounceHorizontal(                                 // Apply horizontal-wall bounce
              STAR, VIEW_TOP, +1, OUT_VEL_X, OUT_VEL_Y, PUSH_OUT_Y, NOW_MS, HIT_COOLDOWN_MS, true
            ) || DID_BOUNCE;                                               // Preserve bounce flag
          } else if (TOUCH_BOTTOM && WITHIN_TB_PADDLE && TOTAL_VEL_Y > 0) { // Bottom wall hit, within paddle, moving down

            const OFFSET = clamp((STAR.x - PADDLE_CENTER_X) / (HALF_PW || 1), -1, 1); // Normalize contact point
            const ANG = OFFSET * MAX_ANGLE;                                // Convert offset into bounce angle

            const OUT_VEL_Y = -1 * BALL_SPEED * Math.cos(ANG);             // Bounce upward
            const OUT_VEL_X = BALL_SPEED * Math.sin(ANG);                  // X component based on angle

            DID_BOUNCE = bounceHorizontal(                                 // Apply horizontal-wall bounce
              STAR, VIEW_BOTTOM, -1, OUT_VEL_X, OUT_VEL_Y, PUSH_OUT_Y, NOW_MS, HIT_COOLDOWN_MS, true
            ) || DID_BOUNCE;                                               // Preserve bounce flag
          }
        }
      }
    }

    /* GROUP: Edge behavior (wrap vs bounce) */
    if (S.pointerRingTimer === 0 || DISTANCE_TO_POINTER_SQ > WRAP_DISTANCE_SQ || S.pokeImpulseTimer > 10) { // Decide wrap mode

      const STAR_RADIUS = (STAR.whiteValue * 2 + STAR.size) || 0;          // Radius padding for wrap

      if (STAR.x < -STAR_RADIUS) STAR.x = S.canvasWidth + STAR_RADIUS;     // Wrap from left to right
      else if (STAR.x > S.canvasWidth + STAR_RADIUS) STAR.x = -STAR_RADIUS; // Wrap from right to left

      if (STAR.y < -STAR_RADIUS) STAR.y = S.canvasHeight + STAR_RADIUS;    // Wrap from top to bottom
      else if (STAR.y > S.canvasHeight + STAR_RADIUS) STAR.y = -STAR_RADIUS; // Wrap from bottom to top

    } else {                                                               // Bounce mode (ring active + close to pointer)

      if (!DID_BOUNCE) {                                                   // Only bounce if we didn't already bounce via paddles

        const STAR_RADIUS = (STAR.whiteValue * 2 + STAR.size) || 0;         // Radius padding for bounce

        const TOTAL_VEL_X = (STAR.vx || 0) + (STAR.momentumX || 0);         // Current x velocity
        const TOTAL_VEL_Y = (STAR.vy || 0) + (STAR.momentumY || 0);         // Current y velocity

        const PUSH_OUT_X = STAR_RADIUS + 0.5;                               // Push-out for x bounces
        const PUSH_OUT_Y = STAR_RADIUS + 0.5;                               // Push-out for y bounces

        if (STAR.x < STAR_RADIUS) {                                         // Left edge collision
          const OUT_VEL_X = Math.abs(TOTAL_VEL_X);                          // Reflect to positive x
          const OUT_VEL_Y = TOTAL_VEL_Y;                                    // Keep y component
          bounceVertical(STAR, STAR_RADIUS, +1, OUT_VEL_X, OUT_VEL_Y, PUSH_OUT_X, NOW_MS, 0); // Apply bounce
        } else if (STAR.x > S.canvasWidth - STAR_RADIUS) {                  // Right edge collision
          const OUT_VEL_X = -Math.abs(TOTAL_VEL_X);                         // Reflect to negative x
          const OUT_VEL_Y = TOTAL_VEL_Y;                                    // Keep y component
          bounceVertical(STAR, S.canvasWidth - STAR_RADIUS, -1, OUT_VEL_X, OUT_VEL_Y, PUSH_OUT_X, NOW_MS, 0); // Apply bounce
        }

        if (STAR.y < STAR_RADIUS) {                                         // Top edge collision
          const OUT_VEL_X = TOTAL_VEL_X;                                    // Keep x component
          const OUT_VEL_Y = Math.abs(TOTAL_VEL_Y);                          // Reflect to positive y
          bounceHorizontal(STAR, STAR_RADIUS, +1, OUT_VEL_X, OUT_VEL_Y, PUSH_OUT_Y, NOW_MS, 0); // Apply bounce
        } else if (STAR.y > S.canvasHeight - STAR_RADIUS) {                 // Bottom edge collision
          const OUT_VEL_X = TOTAL_VEL_X;                                    // Keep x component
          const OUT_VEL_Y = -Math.abs(TOTAL_VEL_Y);                         // Reflect to negative y
          bounceHorizontal(STAR, S.canvasHeight - STAR_RADIUS, -1, OUT_VEL_X, OUT_VEL_Y, PUSH_OUT_Y, NOW_MS, 0); // Apply bounce
        }
      }
    }

    /* GROUP: White flash decay */
    if (STAR.whiteValue > 0) {                                             // If star is in white-flash state
      STAR.whiteValue *= WHITE_DECAY;                                      // Decay the white value over time
      if (STAR.whiteValue < 0.001) STAR.whiteValue = 0;                    // Snap to 0 when tiny
    }

    /* GROUP: Opacity / twinkle cycle */
    if (STAR.opacity <= 0.005) {                                           // If twinkle faded out
      STAR.opacity = 1;                                                    // Reset opacity to full
      if (Math.random() < 0.07) STAR.whiteValue = 1;                       // Occasional white "spark" on reset
    } else if (STAR.opacity > 0.02) {                                      // If still in main fade stage
      STAR.opacity -= (0.005 * STAR.fadeSpeed) * DT_FRAMES;                // Fade down faster early
    } else {                                                               // If nearly faded out
      STAR.opacity -= 0.0001 * DT_FRAMES;                                  // Fade slowly at the tail
    }
  }

  /* GROUP: Reset keyboard impulses */
  KEYBOARD.multX = 1;                                               // Reset speed multiplier x
  KEYBOARD.multY = 1;                                               // Reset speed multiplier y
  KEYBOARD.addX = 0;                                                // Reset impulse add x
  KEYBOARD.addY = 0;                                                // Reset impulse add y
  KEYBOARD.magnetX = 0;                                             // Clear magnet target x
  KEYBOARD.magnetY = 0;                                             // Clear magnet target y
  KEYBOARD.magnetPointer = false;                                   // Clear pointer magnet flag

  /* GROUP: Pointer energy decay */
  S.pointerSpeedUnits *= POINTER_SPEED_DECAY;                              // Decay pointer energy
  if (S.pointerSpeedUnits < 0.001) S.pointerSpeedUnits = 0;                // Snap to 0 when tiny

  /* GROUP: Ring timer decay */
  S.pointerRingTimer *= RING_DECAY;                                        // Decay ring timer
  if (S.pointerRingTimer < 1) S.pointerRingTimer = 0;                      // Snap to 0 when small

  /* GROUP: Poke timer decay */
  S.pokeImpulseTimer *= POKE_DECAY;                                        // Decay poke timer
  if (S.pokeImpulseTimer < 1) S.pokeImpulseTimer = 0;                      // Snap to 0 when small

  /* GROUP: Debug readouts (only when present) */
  if (S.wantsDebug) {                                                      // Only when the page has debug readouts
    postToMain({                                                           // Setup writes these into the DOM
      type: "DEBUG",                                                       // Message type
      misc: (S.getNowMs() - FRAME_START_MS).toFixed(3),                    // Frame time (ms)
      circle: S.pointerRingTimer.toFixed(3),                               // Ring timer
      speed: S.pointerSpeedUnits.toFixed(3),                               // Pointer energy
      poke: S.pokeImpulseTimer.toFixed(1)                                  // Poke timer
    });
  }

  /* GROUP: Adaptive link-distance "lag buster" */
  const FRAME_TIME_MS = S.getNowMs() - FRAME_START_MS;                     // Measure how long this physics frame took

  const TARGET_MS = 3;                                                     // Desired max budget for physics (ms)
  const SHRINK = 0.95;                                                     // Factor to shrink link distance when slow
  const GROW = 1.05;                                                       // Factor to grow link distance when fast

  const MIN_LINK_DISTANCE = S.goalLinkDistance * 0.3;                      // Minimum allowed maxLinkDistance
  const MAX_LINK_DISTANCE = S.goalLinkDistance;                            // Maximum allowed maxLinkDistance

  if (FRAME_TIME_MS > TARGET_MS) {                                         // If we're over budget
    S.maxLinkDistance *= SHRINK;                                           // Shrink link distance to reduce render cost
  } else {                                                                 // If we're under budget
    S.maxLinkDistance *= GROW;                                             // Grow link distance toward goal

    if (S.linkRebuildTimer > 0) {                                          // If we're in a rebuild animation window
      const T = 1 - (S.linkRebuildTimer / 300);                            // Normalize rebuild progress 0..1
      S.maxLinkDistance = S.goalLinkDistance * T;                          // Ramp link distance up over time
      LINKS_DIRTY = true;                                                  // Force link rebuild while ramping
    }
  }

  if (S.linkRebuildTimer > 0) S.linkRebuildTimer -= 0.1 * DT_MS;           // Decrease rebuild timer over time
  if (S.linkRebuildTimer < 0) S.linkRebuildTimer = 0;                      // Clamp rebuild timer at 0

  if (S.maxLinkDistance < MIN_LINK_DISTANCE) {                             // If link distance got too small
    S.maxLinkDistance = MIN_LINK_DISTANCE;                                 // Clamp to minimum
  } else if (S.maxLinkDistance > MAX_LINK_DISTANCE) {                      // If link distance overshot
    S.maxLinkDistance = MAX_LINK_DISTANCE;                                 // Clamp to maximum
  }
};

/* GROUP: Bounce helpers (momentum-only, no hard stop) */
function bounceVertical(
  STAR,
  WALL_X,
  WALL_SIGN,
  OUT_VEL_X,
  OUT_VEL_Y,
  PUSH_OUT,
  NOW_MS,
  COOLDOWN_MS = 0,
  IS_PERMANENT = false
) {
  if (COOLDOWN_MS > 0) {
    const LAST = STAR.lastBounceV_Ms || 0;
    if (NOW_MS - LAST < COOLDOWN_MS) return false;
    STAR.lastBounceV_Ms = NOW_MS;
  }

  // Snapshot original base drift
  const BASE_VX = STAR.vx || 0;
  const BASE_VY = STAR.vy || 0;

  // If permanent, rotate base drift to match the OUT direction (includes angle),
  // while preserving the original base drift magnitude.
  if (IS_PERMANENT) {
    const BASE_SPEED = Math.hypot(BASE_VX, BASE_VY);            // keep drift speed
    const OUT_SPEED  = Math.hypot(OUT_VEL_X, OUT_VEL_Y) || 1;   // direction source
    STAR.vx = (OUT_VEL_X / OUT_SPEED) * BASE_SPEED;
    STAR.vy = (OUT_VEL_Y / OUT_SPEED) * BASE_SPEED;
  }

  // Set momentum so (base + momentum) == OUT exactly
  STAR.momentumX = OUT_VEL_X - (STAR.vx || 0);
  STAR.momentumY = OUT_VEL_Y - (STAR.vy || 0);

  // Push out of wall to avoid re-colliding
  STAR.x = WALL_X + WALL_SIGN * PUSH_OUT;

  return true;
}

// The same bounce for a horizontal wall (the top or bottom edge)
function bounceHorizontal(
  STAR,
  WALL_Y,
  WALL_SIGN,
  OUT_VEL_X,
  OUT_VEL_Y,
  PUSH_OUT,
  NOW_MS,
  COOLDOWN_MS = 0,
  IS_PERMANENT = false
) {
  if (COOLDOWN_MS > 0) {
    const LAST = STAR.lastBounceH_Ms || 0;
    if (NOW_MS - LAST < COOLDOWN_MS) return false;
    STAR.lastBounceH_Ms = NOW_MS;
  }

  // Snapshot original base drift
  const BASE_VX = STAR.vx || 0;
  const BASE_VY = STAR.vy || 0;

  // If permanent, rotate base drift to match the OUT direction (includes angle),
  // while preserving the original base drift magnitude.
  if (IS_PERMANENT) {
    const BASE_SPEED = Math.hypot(BASE_VX, BASE_VY);
    const OUT_SPEED  = Math.hypot(OUT_VEL_X, OUT_VEL_Y) || 1;
    STAR.vx = (OUT_VEL_X / OUT_SPEED) * BASE_SPEED;
    STAR.vy = (OUT_VEL_Y / OUT_SPEED) * BASE_SPEED;
  }

  // Set momentum so (base + momentum) == OUT exactly
  STAR.momentumX = OUT_VEL_X - (STAR.vx || 0);
  STAR.momentumY = OUT_VEL_Y - (STAR.vy || 0);

  // Push out of wall to avoid re-colliding
  STAR.y = WALL_Y + WALL_SIGN * PUSH_OUT;

  return true;
}

/* #endregion 1) PHYSICS */



/*======================================================================
 * #region 2) RENDERING
 *====================================================================*/

/* GROUP: Link bucket constants */
const LINK_BUCKET_COUNT = 18;                                             // Number of alpha buckets for batching strokes

let LINK_PATHS_BY_BUCKET = Array.from({ length: LINK_BUCKET_COUNT }, () => new Path2D()); // One Path2D per alpha bucket

function resetLinkPaths() {                                               // Clears link paths each rebuild
  for (let BUCKET_INDEX = 0; BUCKET_INDEX < LINK_BUCKET_COUNT; BUCKET_INDEX++) { // Loop buckets
    LINK_PATHS_BY_BUCKET[BUCKET_INDEX] = new Path2D();                    // Replace path with empty Path2D
  }
}

/* GROUP: Render entry point */
S.renderStarsAndLinks = function renderStarsAndLinks() {                  // Install render function onto STARFIELD

  const CONTEXT = S.drawingContext;                                       // Canvas 2D context alias

  CONTEXT.clearRect(0, 0, S.canvasWidth, S.canvasHeight);                 // Clear full canvas each frame

  /* GROUP: Paddles overlay */
  if (KEYBOARD.paddlesTimer > 0) {                                 // Draw paddles only when active

    KEYBOARD.paddlesX = Math.max(0, Math.min(100, KEYBOARD.paddlesX)); // Clamp paddlesX to 0..100
    KEYBOARD.paddlesY = Math.max(0, Math.min(100, KEYBOARD.paddlesY)); // Clamp paddlesY to 0..100

    const CANVAS = S.constellationCanvas;                                 // Canvas ref
    if (!CANVAS) return;                                                  // Bail if missing (safety)

    const RECT = { left: 0, top: 0 };                                     // Canvas is position:fixed + inset:0 (no DOM rect in a worker)

    const VIEW_LEFT = -RECT.left;                                         // View left in canvas space
    const VIEW_TOP = -RECT.top;                                           // View top in canvas space
    const VIEW_RIGHT = VIEW_LEFT + S.canvasWidth;                         // View right in canvas space
    const VIEW_BOTTOM = VIEW_TOP + S.canvasHeight;                        // View bottom in canvas space

    const ALPHA = Math.min(1, Math.max(0, KEYBOARD.paddlesTimer)); // Map timer into alpha 0..1

    const PADDLE_CENTER_X =
      VIEW_LEFT + (KEYBOARD.paddlesX / 100) * S.canvasWidth;              // Paddle center x
    const PADDLE_CENTER_Y =
      VIEW_TOP + (KEYBOARD.paddlesY / 100) * S.canvasHeight;              // Paddle center y

    const PADDLE_W = S.canvasWidth * 0.10;                                // Paddle width
    const PADDLE_H = S.canvasHeight * 0.10;                               // Paddle height

    CONTEXT.save();                                                       // Save canvas state
    CONTEXT.globalAlpha = ALPHA;                                          // Apply fade
    CONTEXT.lineWidth = Math.max(2, Math.min(S.canvasWidth, S.canvasHeight) * 0.03); // Paddle thickness
    CONTEXT.lineCap = "round";                                            // Rounded ends
    CONTEXT.strokeStyle = `rgba(${S.look.paddle}, 1)`;                    // Paddle color (the theme's)

    CONTEXT.beginPath();                                                  // Begin paddle path

    CONTEXT.moveTo(VIEW_LEFT, Math.max(VIEW_TOP, PADDLE_CENTER_Y - PADDLE_H / 2)); // Left paddle start
    CONTEXT.lineTo(VIEW_LEFT, Math.min(VIEW_BOTTOM, PADDLE_CENTER_Y + PADDLE_H / 2)); // Left paddle end
    CONTEXT.moveTo(VIEW_RIGHT, Math.max(VIEW_TOP, PADDLE_CENTER_Y - PADDLE_H / 2)); // Right paddle start
    CONTEXT.lineTo(VIEW_RIGHT, Math.min(VIEW_BOTTOM, PADDLE_CENTER_Y + PADDLE_H / 2)); // Right paddle end

    CONTEXT.moveTo(Math.max(VIEW_LEFT, PADDLE_CENTER_X - PADDLE_W / 2), VIEW_TOP); // Top paddle start
    CONTEXT.lineTo(Math.min(VIEW_RIGHT, PADDLE_CENTER_X + PADDLE_W / 2), VIEW_TOP); // Top paddle end
    CONTEXT.moveTo(Math.max(VIEW_LEFT, PADDLE_CENTER_X - PADDLE_W / 2), VIEW_BOTTOM); // Bottom paddle start
    CONTEXT.lineTo(Math.min(VIEW_RIGHT, PADDLE_CENTER_X + PADDLE_W / 2), VIEW_BOTTOM); // Bottom paddle end

    CONTEXT.stroke();                                                     // Draw paddles
    CONTEXT.restore();                                                    // Restore canvas state

    KEYBOARD.paddlesTimer -= 0.1;                                  // Decrease paddles visibility timer
  }

  /* GROUP: Links */
  CONTEXT.lineWidth = 1;                                                  // Link stroke width

  const STAR_COUNT = S.starList.length;                                   // Cache star count

  if (STAR_COUNT) {                                                       // Only render links if stars exist

    LINK_FRAME++;                                                         // Increment link frame counter

    if (S.pointerSpeedUnits > 10) LINKS_DIRTY = true;                     // Fast motion forces more frequent link rebuilds

    const SHOULD_REBUILD_LINKS = LINKS_DIRTY || (LINK_FRAME % 2 === 0);    // Rebuild now if dirty or every other frame

    if (SHOULD_REBUILD_LINKS) {                                           // Rebuild link geometry

      LINKS_DIRTY = false;                                                // Clear dirty flag (we are rebuilding now)

      for (let I = 0; I < STAR_COUNT; I++) {                              // Precompute edge fade for all stars
        S.starList[I].edge = getEdgeFadeFactorFast(S.starList[I]);        // Cache edge fade factor
      }

      const LINK_DISTANCE_SCALE = S.screenPerimeter / 500;                // Scale factor for distance normalization

      const RAW_LINK_CUTOFF = S.maxLinkDistance / LINK_DISTANCE_SCALE;    // Convert screen-scaled link distance into raw canvas cutoff
      const LINK_CUTOFF_SQ = RAW_LINK_CUTOFF * RAW_LINK_CUTOFF;           // Square cutoff for fast rejection

      resetLinkPaths();                                                   // Clear bucket paths

      for (let A_INDEX = 0; A_INDEX < STAR_COUNT; A_INDEX++) {            // Outer loop over stars

        const STAR_A = S.starList[A_INDEX];                               // Star A reference

        const AX = STAR_A.x;                                              // Cache A x
        const AY = STAR_A.y;                                              // Cache A y

        const OPACITY_A = STAR_A.opacity;                                 // Cache A opacity
        const EDGE_A = STAR_A.edge;                                       // Cache A edge fade

        for (let B_INDEX = A_INDEX + 1; B_INDEX < STAR_COUNT; B_INDEX++) { // Inner loop for unique pairs (A<B)

          const STAR_B = S.starList[B_INDEX];                             // Star B reference

          const DELTA_X = AX - STAR_B.x;                                  // dx between stars
          const DELTA_Y = AY - STAR_B.y;                                  // dy between stars

          const DISTANCE_SQ = DELTA_X * DELTA_X + DELTA_Y * DELTA_Y;      // Squared distance

          if (DISTANCE_SQ > LINK_CUTOFF_SQ) continue;                     // Skip pairs beyond cutoff

          const SCALED_DISTANCE = Math.sqrt(DISTANCE_SQ) * LINK_DISTANCE_SCALE; // Convert to scaled distance

          const MIN_OPACITY = OPACITY_A < STAR_B.opacity ? OPACITY_A : STAR_B.opacity; // Min opacity between endpoints
          const MIN_EDGE = EDGE_A < STAR_B.edge ? EDGE_A : STAR_B.edge;   // Min edge fade between endpoints

          const DISTANCE_FADE = 1 - (SCALED_DISTANCE / S.maxLinkDistance); // Fade based on distance
          const DISTANCE_CLAMP = DISTANCE_FADE > 0 ? DISTANCE_FADE : 0;   // Clamp at 0

          let LINK_ALPHA = DISTANCE_CLAMP * MIN_OPACITY * MIN_EDGE;       // Combine distance fade + opacity + edges
          LINK_ALPHA = Math.min(1, (LINK_ALPHA * (LINK_ALPHA + 1)));      // Boost low alpha a bit, clamp to 1

          if (LINK_ALPHA <= 0.002) continue;                              // Skip nearly invisible links

          let BUCKET_INDEX = (LINK_ALPHA * (LINK_BUCKET_COUNT - 1)) | 0;  // Convert alpha to bucket index using bitwise floor
          if (BUCKET_INDEX < 0) BUCKET_INDEX = 0;                         // Clamp low
          if (BUCKET_INDEX >= LINK_BUCKET_COUNT) BUCKET_INDEX = LINK_BUCKET_COUNT - 1; // Clamp high

          LINK_PATHS_BY_BUCKET[BUCKET_INDEX].moveTo(AX, AY);              // Begin link at star A
          LINK_PATHS_BY_BUCKET[BUCKET_INDEX].lineTo(STAR_B.x, STAR_B.y);  // Draw link to star B
        }
      }
    }

    for (let I = 0; I < LINK_BUCKET_COUNT; I++) {                         // Draw each bucket path once
      const BUCKET_ALPHA = I / (LINK_BUCKET_COUNT - 1);                   // Map bucket index to alpha 0..1
      if (BUCKET_ALPHA <= 0) continue;                                    // Skip fully transparent bucket

      CONTEXT.strokeStyle = `rgba(${S.look.link}, ${BUCKET_ALPHA})`;      // The theme's line color, at this bucket's alpha
      CONTEXT.stroke(LINK_PATHS_BY_BUCKET[I]);                            // Stroke the bucket path
    }
  }

  /* GROUP: Stars */
  const SHADE_COLOR = `rgb(${S.look.shade || "0, 0, 0"})`;               // What a dim star fades toward (the theme's)
  for (const STAR of S.starList) {                                        // Draw each star

    const SPRITE = spriteFor(STAR);                                       // The theme's sprite for this star
    if (!SPRITE) continue;                                                // (The star image is still loading)

    const BASE_RADIUS = (STAR.whiteValue * 2 + STAR.size) || 1;           // Base radius influenced by whiteValue
    const SPRITE_SIZE = Math.max(2, BASE_RADIUS * 2.4) * SPRITE.scale;    // Sprite size in pixels

    const STAR_CENTER_X = STAR.x;                                         // Star center x
    const STAR_CENTER_Y = STAR.y;                                         // Star center y

    const OVERLAY_RADIUS = SPRITE_SIZE * 0.48;                            // Radius for darkness/white overlays

    let RED_T = (STAR.redValue - 50) / 150;                               // Normalize redValue into 0..1
    if (RED_T < 0) RED_T = 0;                                             // Clamp low
    if (RED_T > 1) RED_T = 1;                                             // Clamp high

    const DARKNESS = 0.15 + 0.55 * (1 - RED_T);                           // Darkness factor (less red => darker)

    CONTEXT.save();                                                      // Save state for per-star transforms

    CONTEXT.globalAlpha = STAR.opacity;                                   // Apply star opacity (twinkle)

    CONTEXT.translate(STAR_CENTER_X, STAR_CENTER_Y);                      // Move origin to star center
    const TURN = STAR.rotation || 0;                                      // Rotate sprite for variation
    CONTEXT.rotate(SPRITE.level ? 0 : SPRITE.upright ? (TURN - Math.PI) * 0.06 : TURN); // (Upright: only tilts a little)
    CONTEXT.drawImage(SPRITE.image, -SPRITE_SIZE / 2, -SPRITE_SIZE / 2, SPRITE_SIZE, SPRITE_SIZE); // Draw sprite centered

    CONTEXT.globalCompositeOperation = "source-atop";                     // Restrict overlay to sprite pixels
    CONTEXT.globalAlpha = STAR.opacity * DARKNESS;                        // Alpha for darkness overlay
    CONTEXT.fillStyle = SHADE_COLOR;                                      // Black, or a light page's shade
    CONTEXT.beginPath();                                                  // Begin overlay circle
    CONTEXT.arc(0, 0, OVERLAY_RADIUS, 0, Math.PI * 2);                    // Circle at center
    CONTEXT.fill();                                                       // Fill overlay

    if (STAR.whiteValue > 0.01) {                                         // If star is flashing white
      CONTEXT.globalCompositeOperation = "lighter";                       // Additive blend for glow
      CONTEXT.globalAlpha = STAR.opacity * (STAR.whiteValue > 1 ? 1 : STAR.whiteValue); // Scale glow by whiteValue
      CONTEXT.fillStyle = "rgba(255, 255, 255, 1)";                       // White glow color
      CONTEXT.beginPath();                                                // Begin glow circle
      CONTEXT.arc(0, 0, OVERLAY_RADIUS, 0, Math.PI * 2);                  // Circle at center
      CONTEXT.fill();                                                     // Fill glow
    }

    CONTEXT.restore();                                                    // Restore state so transforms don't stack
  }

  /* GROUP: User pointer ring */
  const TARGET_RING_RADIUS = Math.max(0, S.screenScaleUp * 100 - 40);      // Base ring radius based on screen size

  let RING_RADIUS = TARGET_RING_RADIUS * (S.pointerRingTimer / 50);       // Ring radius based on timer
  let RING_WIDTH = S.pointerRingTimer * 0.15;                             // Ring stroke width based on timer
  let RING_ALPHA = Math.min(S.pointerRingTimer * 0.07, 1);                // Ring alpha based on timer

  if (S.pointerSpeedUnits < 1) {                                         // If pointer is mostly "still"

    const NORMALIZED_POKE = Math.min(1, Math.max(0, S.pokeImpulseTimer / 200)); // Map poke timer into 0..1
    const INVERTED_POKE = 1 - NORMALIZED_POKE;                            // Invert so ring expands as poke fades

    RING_RADIUS = TARGET_RING_RADIUS * INVERTED_POKE;                     // Poke ring radius behavior
    RING_WIDTH = NORMALIZED_POKE * 7;                                     // Poke ring thickness behavior
    RING_ALPHA = NORMALIZED_POKE;                                         // Poke ring alpha behavior
  }

  if (RING_ALPHA > 0.001) {                                               // Only draw if visible
    CONTEXT.save();                                                       // Save state
    CONTEXT.lineWidth = RING_WIDTH;                                       // Set ring stroke width
    CONTEXT.strokeStyle = `rgba(${S.look.ring}, 1)`;                      // Ring color (the theme's)
    CONTEXT.globalAlpha = RING_ALPHA;                                     // Ring alpha
    CONTEXT.beginPath();                                                  // Begin ring path
    CONTEXT.arc(S.pointerClientX, S.pointerClientY, RING_RADIUS, 0, Math.PI * 2); // Ring centered on pointer
    CONTEXT.stroke();                                                     // Stroke ring
    CONTEXT.restore();                                                    // Restore state
  }
};

/* #endregion 2) RENDERING */



/*======================================================================
 * #region 3) USER INPUT
 *====================================================================*/

/* GROUP: Pointer speed energy */
S.updatePointerSpeed = function updatePointerSpeed(CURRENT_X, CURRENT_Y, EVENT_TIME_MS) { // Update pointer position + compute energy

  // Use the event's own timestamp, not arrival time: messages can reach the worker bunched up,
  // and two moves "1ms apart" would read as a huge speed spike.
  const NOW_MS = S.normalizePointerTimestampMs(EVENT_TIME_MS);            // Event time in this thread's perf space

  if (!S.lastPointerTimeMs) {                                             // If this is the first pointer sample

    S.pointerClientX = CURRENT_X;                                         // Initialize pointer x
    S.pointerClientY = CURRENT_Y;                                         // Initialize pointer y

    S.lastPointerTimeMs = NOW_MS;                                         // Initialize last pointer time
    S.pointerSpeedUnits = 0;                                              // Start with 0 speed/energy

    return;                                                               // Done for first sample
  }

  const DT_MS = Math.max(1, NOW_MS - S.lastPointerTimeMs);                // Time delta (min 1ms to avoid divide-by-zero)

  const DELTA_X = CURRENT_X - S.pointerClientX;                           // Pointer dx
  const DELTA_Y = CURRENT_Y - S.pointerClientY;                           // Pointer dy

  const RAW_SPEED = Math.sqrt(DELTA_X * DELTA_X + DELTA_Y * DELTA_Y) / DT_MS; // Pixels per ms

  S.pointerSpeedUnits = S.screenScaleDown * Math.min(RAW_SPEED * 50, 50); // Convert speed into energy units (scaled + clamped)

  S.pointerRingTimer = Math.max(S.pointerRingTimer, S.pointerSpeedUnits); // Ensure ring timer is at least as big as current energy

  if (S.pointerSpeedUnits > 10) LINKS_DIRTY = true;                       // Fast pointer movement triggers link rebuild

  S.pointerClientX = CURRENT_X;                                           // Store pointer x
  S.pointerClientY = CURRENT_Y;                                           // Store pointer y

  S.lastPointerTimeMs = NOW_MS;                                           // Store pointer time
};

/* GROUP: Begin interaction */
S.beginPointerInteraction = function beginPointerInteraction(START_X, START_Y, EVENT_TIME_MS) { // Called on click/tap start
  S.pokeImpulseTimer = 200;                                               // Kick poke timer to full impulse
  S.lastPointerTimeMs = 0;                                                // Force pointer speed to re-init cleanly
  S.updatePointerSpeed(START_X, START_Y, EVENT_TIME_MS);                  // Seed pointer position and energy
};


/* #endregion 3) USER INPUT */



/*======================================================================
 * #region 4) INIT: RESTORE OR CREATE STARS
 *====================================================================*/

/* GROUP: Restore or create */
// Adopt saved stars if possible, otherwise create a fresh random field.
// Setup reads + parses localStorage (workers can't) and sends the result in INIT.
S.restoreOrCreateStars = function restoreOrCreateStars(SAVED) {

  // Bail if canvas isn't active so we don't create unusable state.
  if (!S.isCanvasReady) return;

  // If there is no usable saved data, generate a new starfield.
  if (!SAVED || !Array.isArray(SAVED.stars) || !SAVED.stars.length) {
    S.createNewStars();
    return;
  }

  // Adopt saved stars (keep object shape stable for compatibility).
  S.starList = SAVED.stars;

  // If meta is missing, keep stars and exit.
  const SAVED_META = SAVED.meta;
  if (!SAVED_META) return;

  /* GROUP: Rescale stars */
  // Rescale stars to current canvas so they don't "corner spawn" after resize.
  if (SAVED_META.width > 0 && SAVED_META.height > 0) {

    // Compute X scale ratio from old canvas to new canvas.
    const SCALE_X = S.canvasWidth / SAVED_META.width;

    // Compute Y scale ratio from old canvas to new canvas.
    const SCALE_Y = S.canvasHeight / SAVED_META.height;

    // Compute a size scale ratio from old perimeter to new perimeter.
    const SIZE_SCALE =
      (S.canvasWidth + S.canvasHeight) / (SAVED_META.width + SAVED_META.height);

    // Apply rescale to each star position and size.
    for (const STAR of S.starList) {
      STAR.x *= SCALE_X;        // Scale X into new canvas space.
      STAR.y *= SCALE_Y;        // Scale Y into new canvas space.
      STAR.size *= SIZE_SCALE;  // Scale size for consistent feel.
    }
  }

  /* GROUP: Restore interaction state */
  // (Slider settings are restored by Setup, which owns the sliders.)
  // Restore poke timer (fallback to 0).
  S.pokeImpulseTimer = SAVED_META.pokeTimer ?? 0;

  // Restore pointer speed "energy" (fallback to 0).
  S.pointerSpeedUnits = SAVED_META.userSpeed ?? 0;

  // Restore ring timer (fallback to 0).
  S.pointerRingTimer = SAVED_META.ringTimer ?? 0;

  /* GROUP: Restore pointer position */
  // Restore pointer X when saved as a number.
  if (typeof SAVED_META.userX === "number") S.pointerClientX = SAVED_META.userX;

  // Restore pointer Y when saved as a number.
  if (typeof SAVED_META.userY === "number") S.pointerClientY = SAVED_META.userY;

  /* GROUP: Reset pointer time baseline */
  // Reset timing baseline to "now" so next delta is sane.
  S.lastPointerTimeMs = S.getNowMs();
};

/* GROUP: Create new stars */
// Create a fresh randomized set of stars sized for the current screen.
S.createNewStars = function createNewStars() {

  // Bail if canvas isn't active so we don't create unusable state.
  if (!S.isCanvasReady) return;

  // Clear any existing stars before rebuilding.
  S.starList = [];

  /* GROUP: Star size limits */
  // Define minimum allowed star size.
  const MIN_SIZE = 3;

  // Define maximum allowed star size (scaled by screen).
  const MAX_SIZE = Math.min(10, S.screenPerimeter / 400 || 3);

  /* GROUP: Build stars */
  // Create each star object (keep fields stable for storage compatibility).
  for (let STAR_INDEX = 0; STAR_INDEX < S.starCountLimit; STAR_INDEX++) {
    S.starList.push({

      // Spawn X uniformly across the canvas.
      x: Math.random() * S.canvasWidth,

      // Spawn Y uniformly across the canvas.
      y: Math.random() * S.canvasHeight,

      // Passive drift velocity X.
      vx: S.randomBetween(-0.15, 0.15),

      // Passive drift velocity Y.
      vy: S.randomBetween(-0.15, 0.15),

      // Base size used by rendering.
      size: S.randomBetween(
        Math.min(MIN_SIZE, MAX_SIZE),
        Math.max(MIN_SIZE, MAX_SIZE)
      ),

      // Rotation (used by line-y sprite / starburst style).
      rotation: Math.random() * Math.PI * 2,

      // Twinkle opacity baseline.
      opacity: S.randomBetween(0.005, 1.8),

      // Twinkle fade speed multiplier.
      fadeSpeed: S.randomBetween(1, 2.1),

      // Redness used by darkness overlay.
      redValue: S.randomBetween(50, 200),

      // White flash intensity (physics updates this).
      whiteValue: 0,

      // Accumulated momentum X (forces add here).
      momentumX: 0,

      // Accumulated momentum Y (forces add here).
      momentumY: 0,

      // Cached edge fade factor used by link brightness.
      edge: 1
    });
  }

  /* GROUP: Pong ball consistency */
  // Force star[0] to have a consistent velocity for the paddles ball.
  if (S.starList.length) {
    S.starList[0].vx = 0.25;
    S.starList[0].vy = 0.25;
  }
};

/* #endregion 4) INIT */



/*======================================================================
 * #region 5) RESIZE + ANIMATION LOOP
 *====================================================================*/

/* GROUP: Resize canvas + recompute scaling */
// Resize canvas, recompute scaling, and rescale stars to match new viewport.
// Width/height come from Setup (the worker has no window.innerWidth).
S.resizeStarfieldCanvas = function resizeStarfieldCanvas(WIDTH, HEIGHT) {

  // Bail if canvas isn't active so we don't work with null refs.
  if (!S.isCanvasReady) return;

  /* GROUP: Capture old state for rescale */
  const OLD_WIDTH = S.canvasWidth;
  const OLD_HEIGHT = S.canvasHeight;
  const OLD_SCREEN_PERIMETER = S.screenPerimeter || 1;

  /* GROUP: Read new viewport size */
  S.canvasWidth = WIDTH || 0;
  S.canvasHeight = HEIGHT || 0;

  /* GROUP: Resize canvas backing store */
  // On an OffscreenCanvas this also resizes the on-page <canvas> it came from.
  S.constellationCanvas.width = S.canvasWidth;
  S.constellationCanvas.height = S.canvasHeight;

  /* GROUP: Recompute scaling helpers */
  S.screenPerimeter = S.canvasWidth + S.canvasHeight;
  S.screenScaleUp = Math.pow(S.screenPerimeter / 1200, 0.35);
  S.screenScaleDown = Math.pow(1200 / S.screenPerimeter, 0.35);

  /* GROUP: Recompute caps */
  S.starCountLimit = Math.min(400, S.screenScaleUp * 80);
  S.maxLinkDistance = S.screenScaleUp ** 6.5 * 275;
  S.goalLinkDistance = S.maxLinkDistance;

  /* GROUP: Recompute physics scaling powers */
  S.screenScalePowers.attractionGradient = 5.51 * S.screenScaleUp ** 0.5;
  S.screenScalePowers.repulsionGradient = 2.8 * S.screenScaleUp ** 0.66;
  S.screenScalePowers.attractionShape = 0.48 * S.screenScaleDown ** 8.89;
  S.screenScalePowers.repulsionShape = 0.64;
  S.screenScalePowers.attractionForce = 0.0053 * S.screenScaleDown ** 6.46;
  S.screenScalePowers.repulsionForce = 0.0171 * S.screenScaleDown ** 0.89;
  S.screenScalePowers.forceClamp = S.screenScaleUp ** 1.8;

  /* GROUP: Rescale existing stars */
  if (OLD_WIDTH !== 0 && OLD_HEIGHT !== 0 && S.starList.length) {

    const SCALE_X = S.canvasWidth / OLD_WIDTH;
    const SCALE_Y = S.canvasHeight / OLD_HEIGHT;
    const SIZE_SCALE = S.screenPerimeter / OLD_SCREEN_PERIMETER;

    for (const STAR of S.starList) {
      STAR.x *= SCALE_X;
      STAR.y *= SCALE_Y;
      STAR.size *= SIZE_SCALE;
    }
  }
};

/* GROUP: Frame scheduling */
// requestAnimationFrame exists in modern workers; fall back to a ~60fps timer if not.
function requestFrame(CALLBACK) {
  if (typeof requestAnimationFrame === "function") return requestAnimationFrame(CALLBACK);
  return setTimeout(() => CALLBACK(S.getNowMs()), SIXTY_FPS_FRAME_MS);
}

/* GROUP: Snapshots for saving */
// How often to send Setup a fresh copy of the stars. Setup keeps the latest one so it can
// save synchronously on pagehide (it can't wait for a worker reply while the page unloads).
const SNAPSHOT_INTERVAL_MS = 500;

// Send current stars + meta to Setup, which writes them to localStorage.
function postSnapshot() {
  if (!S.hasStarsInitialized) return;

  postToMain({
    type: "SNAPSHOT",
    stars: S.starList,
    meta: {

      /* CANVAS SIZE */
      // Save canvas width so we can rescale X later on restore.
      width: S.canvasWidth,

      // Save canvas height so we can rescale Y later on restore.
      height: S.canvasHeight,

      /* POINTER + TIMERS */
      // Save poke timer so poke resumes smoothly after reload.
      pokeTimer: S.pokeImpulseTimer,

      // Save pointer speed so interaction "energy" resumes smoothly.
      userSpeed: S.pointerSpeedUnits,

      // Save pointer X so ring resumes at correct position.
      userX: S.pointerClientX,

      // Save pointer Y so ring resumes at correct position.
      userY: S.pointerClientY,

      // Save ring timer so ring resumes smoothly.
      ringTimer: S.pointerRingTimer,

      // When it was taken (epoch ms, the same clock on every page), so the next page can move the stars on by the
      // time since (catchUpStars)
      at: Date.now()
    }
  });
}

/* GROUP: Catching up after a page change */
// The stars the last page kept are moved on by the time between its snapshot and now (the page change), the way they'd
// have moved, so they carry on from where they'd be instead of pausing: the physics run in steps of CATCH_UP_STEP_MS
// without drawing. Only a short gap (CATCH_UP_MOST_MS) is caught up; after longer (a page opened later), they start
// where they were, as always.
const CATCH_UP_STEP_MS = 50;
const CATCH_UP_MOST_MS = 4000;

// The stars just restored from SAVED (the last page's snapshot) moved on by the time since it was taken
function catchUpStars(SAVED) {
  const AT = SAVED && SAVED.meta && SAVED.meta.at;
  if (!Number.isFinite(AT) || S.isStill) return;
  const GAP_MS = Date.now() - AT;
  if (GAP_MS <= 0 || GAP_MS > CATCH_UP_MOST_MS) return;
  for (let DONE = 0; DONE < GAP_MS; DONE += CATCH_UP_STEP_MS) {
    S.lastPhysicsMs = S.getNowMs() - Math.min(CATCH_UP_STEP_MS, GAP_MS - DONE);
    S.updateStarPhysics();
  }
  S.lastPhysicsMs = S.getNowMs();
}

/* GROUP: Animation loop */
// Main animation loop that runs physics + render each frame.
/* GROUP: Rings through the stars */
// A ring sent by the page (something landed on the calendar) goes out from its spot and the stars bob as it passes, or
// closes in on it (Undo). It only moves where they're drawn: a star's own place and drift never change.
const STAR_RINGS = [];                                                    // Each { x, y, inward, start }
const RING_LASTS_MS = 1000;
const RINGS_MOST = 4;

function carryStars(NOW_MS) {
  while (STAR_RINGS.length && NOW_MS - STAR_RINGS[0].start >= RING_LASTS_MS) STAR_RINGS.shift();
  if (!STAR_RINGS.length) return null;
  const MOVED = [];                                                       // Each star moved: { STAR, x, y }, its own place
  const REACH = Math.min(S.canvasWidth + S.canvasHeight, 2600) * 0.5;     // How far a ring goes
  const WIDE = REACH * 0.16;                                              // How wide it is
  const FAR = REACH * 0.028;                                              // How far it moves a star
  for (const RING of STAR_RINGS) {
    RING.along = (NOW_MS - RING.start) / RING_LASTS_MS;
    RING.radius = REACH * (RING.inward ? 1 - RING.along : 1 - Math.pow(1 - RING.along, 1.6));
    RING.fade = RING.inward ? Math.sin(Math.PI * RING.along) : 1 - RING.along;
  }
  for (const STAR of S.starList) {
    let ACROSS = 0;
    let DOWN = 0;
    for (const RING of STAR_RINGS) {
      const DX = STAR.x - RING.x;
      const DY = STAR.y - RING.y;
      const AWAY = Math.sqrt(DX * DX + DY * DY) + 0.001;
      const OFF = (AWAY - RING.radius) / WIDE;
      if (OFF < -2 || OFF > 2) continue;
      const PUSH = FAR * RING.fade * Math.exp(-OFF * OFF * 1.5) * Math.cos(OFF * 1.6);
      ACROSS += DX / AWAY * PUSH;
      DOWN += DY / AWAY * PUSH;
    }
    if (!ACROSS && !DOWN) continue;
    MOVED.push({ STAR, x: STAR.x, y: STAR.y });
    STAR.x += ACROSS;
    STAR.y += DOWN;
  }
  LINKS_DIRTY = true;                                                     // Their lines go with them
  return MOVED;
}

function runAnimationLoop() {

  if (!S.isCanvasReady) return;

  if (S.isFrozen) {
    requestFrame(runAnimationLoop);
    return;
  }

  // Held still (Settings' Reduced Motion): drawn once its sprites are ready, then only when something changes how it looks
  if (S.isStill) {
    if (S.stillDirty && spritesReady()) {
      S.stillDirty = false;
      LINKS_DIRTY = true;
      S.renderStarsAndLinks();
    }
    requestFrame(runAnimationLoop);
    return;
  }

  S.updateStarPhysics();
  const CARRIED = carryStars(S.getNowMs());
  S.renderStarsAndLinks();
  if (CARRIED) CARRIED.forEach(ONE => { ONE.STAR.x = ONE.x; ONE.STAR.y = ONE.y; });

  // Periodically hand Setup a copy of the stars for saving.
  const NOW_MS = S.getNowMs();
  if (NOW_MS - S.lastSnapshotMs > SNAPSHOT_INTERVAL_MS) {
    S.lastSnapshotMs = NOW_MS;
    postSnapshot();
  }

  requestFrame(runAnimationLoop);
}

/* GROUP: Canvas usability check */
// Return true when canvas size is stable enough to run starfield.
function isCanvasSizeUsable() {
  return (
    Number.isFinite(S.canvasWidth) &&
    Number.isFinite(S.canvasHeight) &&
    S.canvasWidth > 50 &&
    S.canvasHeight > 50
  );
}

/* GROUP: Start once the canvas is usable */
// Called after INIT and after every RESIZE; does nothing until the size is usable.
function startEngineIfReady() {

  if (!S.isCanvasReady || !isCanvasSizeUsable()) return;

  /* GROUP: Stars init */
  if (!S.hasStarsInitialized) {
    S.hasStarsInitialized = true;
    S.restoreOrCreateStars(S.pendingSave);
    if (S.starList.length) catchUpStars(S.pendingSave);
    S.pendingSave = null;
  }

  /* GROUP: Start loop */
  // The first frame is drawn right away (not on the next frame), so the stars show as soon as they can
  if (!S.hasAnimationLoopStarted) {
    S.hasAnimationLoopStarted = true;
    runAnimationLoop();
  }
}

/* #endregion 5) RESIZE + ANIMATION LOOP */



/*======================================================================
 * #region 6) MESSAGES
 *====================================================================*/

/* =========================================================
 * Engine message handler
 * Everything from the page arrives here: Setup forwards pointer, resize,
 * slider and freeze events; Keyboard Starfield forwards key impulses.
 * ========================================================= */
function handleMainMessage(MESSAGE) {
  const { type, x, y, time, width, height, canvas } = MESSAGE;

  switch (type) {
    case "INIT":
      // Take ownership of the canvas and the saved state, then start once sized.
      S.constellationCanvas = canvas;
      S.drawingContext = canvas ? canvas.getContext("2d") : null;
      S.isCanvasReady = !!S.drawingContext;
      if (!S.isCanvasReady) console.warn("Starfield engine: no 2D context; starfield disabled.");

      Object.assign(S.interactionSettings, MESSAGE.settings);
      S.wantsDebug = !!MESSAGE.wantsDebug;
      S.pendingSave = MESSAGE.saved || null;
      // The star image: on its way from the page already decoded (STAR_IMAGE), or fetched here
      S.starImageUrl = MESSAGE.starImage;
      if (!MESSAGE.starImagePending) loadStarSprite(S.starImageUrl);
      // The page's theme, and whether Settings holds the stars still
      S.useTheme(MESSAGE.theme, MESSAGE.themeColors);
      S.isStill = !!MESSAGE.still;

      S.resizeStarfieldCanvas(width, height);
      startEngineIfReady();
      break;

    case "RESIZE":
      S.resizeStarfieldCanvas(width, height);
      S.stillDirty = true;
      startEngineIfReady();
      break;

    case "THEME":
      // Settings picked another theme (or another tab did): the stars and colors change right away
      S.useTheme(MESSAGE.theme, MESSAGE.colors);
      break;

    case "STILL":
      // Settings' Reduced Motion switch for the starfield: hold still (drawn as it is, with no pointer ring), or move again
      S.isStill = !!MESSAGE.still;
      S.stillDirty = true;
      if (S.isStill) S.pointerRingTimer = S.pokeImpulseTimer = 0;
      break;

    case "POINTER_DOWN":
      S.beginPointerInteraction(x, y, time);
      break;

    case "POINTER_MOVE":
      S.updatePointerSpeed(x, y, time);
      break;

    case "RING":
      // Something landed on the calendar: a ring goes through the stars (Moves.js ringStars)
      if (STAR_RINGS.length >= RINGS_MOST) STAR_RINGS.shift();
      STAR_RINGS.push({ x: MESSAGE.x, y: MESSAGE.y, inward: !!MESSAGE.inward, start: S.getNowMs() });
      break;

    case "KEYBOARD":
      // Merge this key's impulse; physics consumes and resets it next frame.
      Object.assign(KEYBOARD, MESSAGE.impulse);
      break;

    case "SETTINGS":
      Object.assign(S.interactionSettings, MESSAGE.settings);
      break;

    case "FREEZE":
      S.isFrozen = !!MESSAGE.frozen;
      // Send a fresh snapshot right away so the save on leave is up to date.
      if (S.isFrozen) postSnapshot();
      break;

    case "SNAPSHOT_NOW":
      // The page is leaving for another: a fresh snapshot for it to keep, while the stars go on moving
      postSnapshot();
      break;

    case "INVERT_DRIFT":
      // Immediately flips base drift velocity for every star (permanent, not an impulse).
      for (const STAR of S.starList) {
        STAR.vx = -STAR.vx; // Invert X drift
        STAR.vy = -STAR.vy; // Invert Y drift
      }
      break;

    case "REBUILD_LINKS":
      // Forces links to disappear and fade back in over time.
      S.linkRebuildTimer = 300;
      break;

    case "STAR_IMAGE":
      // The star image the page decoded while it loaded (Boot.js's head start), or null when it couldn't
      if (MESSAGE.bitmap) {
        STAR_SPRITES.img = MESSAGE.bitmap;
        STAR_SPRITES.ready = true;
        S.stillDirty = true;
      } else {
        loadStarSprite(S.starImageUrl);
      }
      break;
  }
}

/* GROUP: Wire the handler */
// Worker: listen for postMessage. Fallback: give Setup a direct function to call.
if (IS_WORKER) {
  self.onmessage = (EVENT) => handleMainMessage(EVENT.data);
} else if (self.STARFIELD) {
  self.STARFIELD.engineReceive = handleMainMessage;
}

/* #endregion 6) MESSAGES */

})();
