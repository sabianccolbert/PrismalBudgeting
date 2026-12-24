// Sprites: the site's special emoji show as its own small images everywhere, on every page, instead of each
// device's own emoji (which look different everywhere, and some are black on the dark background). The entry types:
// ❗️ (Regular), ✖️ (Hidden), ⭕️ (Transfer), ✔️ (Recurring), and ➕ (a connected spreadsheet's); and the lines the
// budget writes itself: ✅ (In Bank), ⛔️ (In Bank below $0), ❇️ (Gains), ✴️ (Costs), and ♦️ (Transfers). Only what's
// shown changes: the stored budget, the text in boxes, and anything copied or read aloud still have the emoji (each
// image's alt text is its emoji).
//
// The images are Resources/Sprites/*.webp. The entry types are round: Regular a red circle with a !, Hidden a
// purple circle with an X, Transfer a green circle with an =, Recurring a blue ring (just the ring), and Spreadsheet a
// yellow plus. The budget's own lines are triangles: In Bank a green one with a check, below $0 a red
// one with a no sign, Gains a blue one with a plus, and Costs an orange one with a minus; and Transfers is a purple
// diamond (a square turned on its corner) with a white =. (The reminder squares, ReminderOn and ReminderOff, are buttons
// of their own: Budget UI.js renderDayLine.) To change one, replace its
// file (any square image with a transparent background works; around 90x90 is plenty), then stamp the site
// (node _tools/stamp.mjs) so browsers get the new one.
// If an image can't load, its emoji shows instead. Text that can't hold an image (dialogs, suggestion lists,
// text boxes) shows the device's own emoji in its own colors, so the site words those spots instead where it
// can (like "(counts transfers)" in Search's suggestions).

(function sprites() {
  "use strict";

  // Each emoji's character (without the U+FE0F that asks for emoji style) and its image
  const SPRITES = new Map([
    ["\u2757", "/Resources/Sprites/Regular.webp"],     // ❗️
    ["\u2716", "/Resources/Sprites/Hidden.webp"],      // ✖️
    ["\u2B55", "/Resources/Sprites/Transfer.webp"],    // ⭕️
    ["\u2714", "/Resources/Sprites/Recurring.webp"],   // ✔️
    ["\u2795", "/Resources/Sprites/Spreadsheet.webp"], // ➕
    ["\u2705", "/Resources/Sprites/InBank.webp"],      // ✅
    ["\u26D4", "/Resources/Sprites/Negative.webp"],    // ⛔️
    ["\u2747", "/Resources/Sprites/Gains.webp"],       // ❇️
    ["\u2734", "/Resources/Sprites/Costs.webp"],       // ✴️
    ["♦", "/Resources/Sprites/Transfers.webp"]    // ♦️
  ]);
  const FIND = /([\u2757\u2716\u2B55\u2714\u2795\u2705\u26D4\u2747\u2734\u2666])\uFE0F?/g;
  const HAS = /[\u2757\u2716\u2B55\u2714\u2795\u2705\u26D4\u2747\u2734\u2666]/;

  // Text that can't hold an image (or shouldn't change): page titles, scripts, form controls, and the
  // words a missing image shows instead (Layout.js)
  const SKIP = "title, script, style, noscript, textarea, select, option, datalist, svg, .missingImage, [data-no-sprites]";

  const url = (path) => (typeof window.assetUrl === "function" ? window.assetUrl(path) : path);

  // The image for one emoji (its alt text is the emoji, so copying and screen readers still get it)
  function spriteImage(character) {
    const img = document.createElement("img");
    img.className = "sprite";
    img.src = url(SPRITES.get(character));
    img.alt = character + "\uFE0F";
    img.draggable = false;
    img.decoding = "async";
    return img;
  }

  // Punctuation that touches an emoji: a line can break on either side of an image, which would leave a period by itself
  // at the start of the next line, so it's held with its image (stylesheet.css .spriteHold)
  const OPENS = /[([{"'\u201C\u2018]+$/;
  const CLOSES = /^[.,;:!?)\]}"'\u201D\u2019\u2026]+/;

  // The same for icons alone in a <code> (How It Works), whose punctuation is in the text beside it
  const ONLY_ICONS = /^[\u2757\u2716\u2B55\u2714\u2795\u2705\u26D4\u2747\u2734\u2666\uFE0F]+$/;
  function holdCode(code) {
    const [before, after] = [code.previousSibling, code.nextSibling];
    const opens = before && before.nodeType === Node.TEXT_NODE ? (OPENS.exec(before.data) || [""])[0] : "";
    const closes = after && after.nodeType === Node.TEXT_NODE ? (CLOSES.exec(after.data) || [""])[0] : "";
    if (opens) before.data = before.data.slice(0, -opens.length);
    if (closes) after.data = after.data.slice(closes.length);
    const held = document.createElement("span");
    held.className = "spriteHold";
    code.replaceWith(held);
    held.append(opens, code, closes);
  }

  // One text node: its emoji become images (the text around them stays text)
  function swap(textNode) {
    const text = textNode.data;
    const parent = textNode.parentNode;
    if (!HAS.test(text) || !parent || parent.nodeType !== Node.ELEMENT_NODE || parent.closest(SKIP)) return;
    const pieces = document.createDocumentFragment();
    let from = 0;
    for (const match of text.matchAll(FIND)) {
      const end = match.index + match[0].length;
      const opens = (OPENS.exec(text.slice(from, match.index)) || [""])[0];
      const closes = (CLOSES.exec(text.slice(end)) || [""])[0];
      if (match.index - opens.length > from) pieces.append(text.slice(from, match.index - opens.length));
      if (opens || closes) {
        const held = document.createElement("span");
        held.className = "spriteHold";
        held.append(opens, spriteImage(match[1]), closes);
        pieces.append(held);
      } else pieces.append(spriteImage(match[1]));
      from = end + closes.length;
    }
    if (from < text.length) pieces.append(text.slice(from));
    parent.replaceChild(pieces, textNode);
    if (parent.nodeName === "CODE" && ONLY_ICONS.test(text) && parent.parentNode) holdCode(parent);
  }

  // Every text node with an emoji under (or at) node
  function swapAll(node) {
    if (node.nodeType === Node.TEXT_NODE) return swap(node);
    if (node.nodeType !== Node.ELEMENT_NODE || node.closest(SKIP)) return;
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, {
      acceptNode: (text) => (HAS.test(text.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT)
    });
    const found = [];
    while (walker.nextNode()) found.push(walker.currentNode);
    found.forEach(swap);
  }

  // The page as it is now, then everything the page (or a browser translating it) adds or changes later
  swapAll(document.body);
  new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "characterData") swap(record.target);
      else record.addedNodes.forEach(swapAll);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
})();
