// Sprites: the site's special emoji show as its own marks everywhere, on every page, instead of each device's own emoji
// (which look different everywhere). The entry types: ❗️ (Regular), ✖️ (Hidden), ⭕️ (Transfer), ✔️ (Recurring), and ➕ (a
// connected spreadsheet's); Business Mode's 🏷️ (Asset), 📥 (Contribution), and 📤 (Distribution); and the lines the budget
// writes itself: ✅ and ⛔️ (In Bank), ❇️ (Gains), ✴️ (Costs), and ♦️ (Transfers). Only what's shown changes: the stored
// budget, the text in boxes, and anything copied or read aloud still have the emoji (each image's alt text is its emoji).
//
// Each is an empty image whose shape and color are the page's style's (tide.css MARKS, by its data-mark), so it's in the
// theme's colors, and an entry's own points down or up for a cost or a gain. Text that can't hold an image (dialogs,
// suggestion lists, text boxes) shows the device's own emoji, so the site words those spots instead where it can (like
// "(counts transfers)" in Search's suggestions).

(function sprites() {
  "use strict";

  // Each emoji's character (without the U+FE0F that asks for emoji style) and its mark
  const SPRITES = new Map([
    ["\u2757", "regular"],         // ❗️
    ["\u2716", "hidden"],          // ✖️
    ["\u2B55", "transfer"],        // ⭕️
    ["\u2714", "repeat"],          // ✔️
    ["\u2795", "sheet"],           // ➕
    ["\u2705", "bank"],            // ✅
    ["\u26D4", "bank"],            // ⛔️
    ["\u2747", "gains"],           // ❇️
    ["\u2734", "costs"],           // ✴️
    ["\u2666", "transfers"],       // ♦️
    ["\u{1F3F7}", "asset"],        // 🏷️
    ["\u{1F4E5}", "putin"],        // 📥
    ["\u{1F4E4}", "tookout"]       // 📤
  ]);
  const NOTHING = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
  const EMOJI = "\u2757\u2716\u2B55\u2714\u2795\u2705\u26D4\u2747\u2734\u2666\u{1F3F7}\u{1F4E5}\u{1F4E4}";
  const FIND = new RegExp(`([${EMOJI}])\\uFE0F?`, "gu");
  const HAS = new RegExp(`[${EMOJI}]`, "u");

  // Text that can't hold an image (or shouldn't change): page titles, scripts, form controls, and the
  // words a missing image shows instead (Layout.js)
  const SKIP = "title, script, style, noscript, textarea, select, option, datalist, svg, .missingImage, [data-no-sprites]";

  // The image for one emoji (its alt text is the emoji, so copying and screen readers still get it)
  function spriteImage(character) {
    const img = document.createElement("img");
    img.className = "sprite";
    img.src = NOTHING;
    img.dataset.mark = SPRITES.get(character);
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
  const ONLY_ICONS = new RegExp(`^[${EMOJI}\\uFE0F]+$`, "u");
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
