// Budget UI: shared pieces for the budget pages. Panels that expand out of the button or entry
// that opened them (like a cell zoom), form fields, the refraction type picker, date fields
// (type a date, pick one with the calendar button, or tap a day on the calendar), an entry's options (Home's and
// History's), toasts, and entry line rendering.

const BudgetUI = (() => {

  // =====================================================================
  // #region REFRACTION TYPES
  // =====================================================================
  // "Refraction type" is the emoji each entry starts with (the spreadsheet's "special type")

  const REFRACTION_TYPES = [
    { key: "❗️", label: "❗️ Regular" },
    { key: "✖️", label: "✖️ Hidden" },
    { key: "⭕️", label: "⭕️ Transfer" }
  ];

  // Recurring entries store the same types behind a checkmark
  const RECURRING_SPRITES = { "❗️": "✔️", "✖️": "✔️✖️", "⭕️": "✔️⭕️" };

  // Lines the budget writes itself (In Bank, Gains, Costs, Transfers, and the lines about the days after the calendar)
  const isSystemLine = (sprite) => systemEmojis.includes(sprite);

  //#endregion

  // =====================================================================
  // #region PANELS
  // =====================================================================

  let currentPanel = null;
  const panelsUnder = []; // Panels with another one open over them (stacked), newest last
  const prefersReducedMotion = () => window.lessMotion(); // (The device asks, or Settings' Reduced Motion: Boot.js)

  // Open a panel. "large" panels float over the top of the screen: nothing on the page moves, and the
  // page under them can still be scrolled and tapped (like a calendar day for a date field). "small"
  // floats next to its origin. inline: true puts a large one in the page's #panelSlot instead, for a page
  // that is just the panel (Quick Budget). build(form, panel) adds the fields and buttons.
  // closable: false leaves out the × and Escape. stacked: true opens it over the open panel (which waits
  // under it, and comes back when it closes) instead of closing that one.
  function openPanel({ origin, size = "large", title, help = "", build, closable = true, inline = false, stacked = false }) {
    // (From a button in a window of the page's own, like Home's View: it takes that window's place, out of the same button)
    const from = origin?.closest?.(".toolBox");
    if (from) {
      origin = from.helpButton;
      closeHelp(true);
    }
    if (stacked && currentPanel) {
      currentPanel.panel.inert = true;
      currentPanel.panel.classList.add("isUnder");
      panelsUnder.push(currentPanel);
      currentPanel = null;
    } else {
      closeAllPanels(true);
    }

    const floating = size === "large" && !inline;
    const panel = element("section", `budgetPanel ${size}${floating ? " floating" : ""}${panelsUnder.length > 0 ? " stacked" : ""}`);
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", title);
    if (!inline) panel.setAttribute("aria-modal", "true");
    panel.tabIndex = -1; // (Focus can start on the window itself, so a screen reader says what it is)

    const header = element("header", "panelHeader");
    header.setAttribute("role", "none");
    header.appendChild(element("h2", "", title));
    if (help && window.Help?.has(help)) header.appendChild(window.Help.button(help));
    // (The × sits in the window's top right corner, and follows down a long one as the page scrolls, like Help's)
    const corner = element("div", "panelCorner");
    const closeButton = element("button", "panelClose", "×");
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", "Close");
    corner.appendChild(closeButton);

    const form = element("form", "panelBody");
    form.noValidate = true;
    form.autocomplete = "off";
    const error = element("p", "panelError");
    error.hidden = true;
    error.setAttribute("role", "alert");

    if (closable) panel.append(corner);
    panel.append(header, form);
    const api = {
      panel,
      form,
      origin,
      closable,
      close: () => closePanel(),
      setError(message) {
        error.textContent = message || "";
        error.hidden = !message;
      },
      setBusy(busy) {
        panel.classList.toggle("isBusy", busy);
        panel.querySelectorAll("button, input, select, textarea").forEach(control => {
          if (busy) {
            control.dataset.wasDisabled = control.disabled ? "1" : "";
            control.disabled = true;
          } else {
            control.disabled = control.dataset.wasDisabled === "1";
          }
        });
      }
    };

    api.inline = inline;
    build(form, api);
    const buttons = form.querySelector(".panelButtons");
    if (buttons) buttons.parentNode.insertBefore(error, buttons);
    else form.append(error);
    closeButton.addEventListener("click", () => closePanel());
    // The Tab key stays in a floating window: past its last control it goes back to its first
    if (!inline) panel.addEventListener("keydown", (event) => keepTabInside(event, panel));

    // Floating panels go in the screen layer (Layout.js): each opens on the part of the page that's on the screen, then
    // stays put on the page, which can be scrolled and pinch-zoomed with it (the layer isn't in the page's
    // #transitionContainer, which is transformed). A small one is placed again when its size changes (its error
    // showing, say), so it never runs past the screen's bottom.
    if (inline) {
      (document.getElementById("panelSlot") || document.querySelector("main") || document.body).appendChild(panel);
    } else {
      onScreen(panel);
      // (Back closes it, when it's the one on top: Layout.js BACK)
      window.BackLayers?.opened(panel, () => { if (currentPanel && currentPanel.panel === panel) closePanel(); });
      if (size === "small") {
        positionNear(api);
        if (typeof ResizeObserver === "function") {
          api.resizes = new ResizeObserver(() => { if (panel.isConnected && !panel.classList.contains("isClosing")) positionNear(api); });
          api.resizes.observe(panel);
        }
      }
    }
    // It grows out of what opened it (the same zoom as Help and Search: FloatingWindows in Layout.js)
    window.FloatingWindows?.zoomOpen(panel, origin);
    // (One that's part of the page leaves it at its top as it opens, with its bar in sight. Only one put in its place
    // later, like New Prism, is scrolled to)
    if (inline && inlineShown) panel.scrollIntoView({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    if (inline) inlineShown = true;

    // Date fields fill from calendar taps right away (no keyboard needed on phones)
    const firstDate = form.querySelector("input.dateInput");
    if (firstDate && hasCalendar()) setPickTarget(firstDate);
    // (A computer starts in the first box, except one marked data-skip-focus, like an entry's Title, which a stray key
    // would rename)
    if (window.matchMedia("(pointer: fine)").matches) {
      const firstField = form.querySelector("input:not([type=checkbox]):not(:disabled):not([data-skip-focus]), textarea:not(:disabled), select:not(:disabled)");
      if (firstField) firstField.focus({ preventScroll: true });
    }
    // (Nothing in it took the focus, like on a phone: the window does, so it's read out and the Tab key starts in it)
    if (!inline && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true });

    currentPanel = api;
    return api;
  }

  // Close the open panel (the top one); a panel it was opened over comes back
  function closePanel(immediate = false) {
    const api = currentPanel;
    if (!api) return;
    currentPanel = null;
    if (pickTarget && api.panel.contains(pickTarget)) setPickTarget(null);
    if (tapAdd && tapAdd.panel === api.panel) endTapAdd();

    const panel = api.panel;
    api.onClose?.(); // (What the window has to let go of, like Scan.js's camera)
    api.resizes?.disconnect();
    panel.classList.add("isClosing");
    panel.inert = true; // A closing panel can't be clicked, typed in, or picked into
    // It shrinks back into what opened it, then goes (right away when it can't, or shouldn't, zoom)
    if (immediate || !window.FloatingWindows) panel.remove();
    else window.FloatingWindows.zoomClose(panel, api.origin, () => panel.remove());

    const under = panelsUnder.pop();
    if (under) {
      under.panel.inert = false;
      under.panel.classList.remove("isUnder");
      currentPanel = under;
      // (What opened it, in the window under it: found again by its id when that window drew it again meanwhile)
      const origin = api.origin && (api.origin.isConnected ? api.origin : api.origin.id ? document.getElementById(api.origin.id) : null);
      if (origin && under.panel.contains(origin)) origin.focus({ preventScroll: true });
      return;
    }
    // (Back to what opened it, so the Tab key and a screen reader carry on from there)
    if (!immediate && !api.inline) focusBack(api.origin);
  }

  // What opened a window gets the focus back once it closes. One drawn again while the window was open (an entry's line,
  // after its save) is found again by its id, or by the entry and day it was for; and when none can take the focus, the
  // page's main part does, so it never drops to the top of the page (the Tab key would start over from Skip to the page).
  function focusBack(origin) {
    if (!origin) return;
    let target = origin.isConnected ? origin : null;
    if (!target && origin.id) target = document.getElementById(origin.id);
    if (!target && origin.dataset && origin.dataset.event) {
      const day = origin.dataset.day ? `[data-day="${CSS.escape(origin.dataset.day)}"]` : "";
      target = [...document.querySelectorAll(`[data-event="${CSS.escape(origin.dataset.event)}"]${day}`)].find(el => el.getClientRects().length > 0) || null;
    }
    target?.focus?.({ preventScroll: true });
    if (!target || document.activeElement !== target) document.querySelector("main")?.focus({ preventScroll: true });
  }

  // Close every open panel, stacked ones too
  function closeAllPanels(immediate = false) {
    while (currentPanel) closePanel(immediate);
  }

  // Close the open panel when its date box is waiting for a day to be tapped (not Tap To Add's): a zoomed day's × closes
  // it with the day (Process Budget.js), so nothing is left taking the calendar's taps
  function closeWaitingPanel() {
    if (!tapAdd && currentPanel && pickTarget && currentPanel.panel.contains(pickTarget)) closePanel();
  }

  // Into the screen layer (Layout.js), or the page's <body> without one. notes: the layer for notes, which always stays on
  // the screen (Layout.js's ScreenLayer.notes)
  function onScreen(el, notes = false) {
    const layer = window.ScreenLayer;
    if (!notes) layer?.pin();
    (layer ? (notes && layer.notes) || layer.element : document.body).appendChild(el);
    return el;
  }

  // Small panels sit just below their origin (or above it near the bottom of the screen), kept on the screen: in the
  // screen layer's own pixels, placed again when the screen moves (like a phone's keyboard coming up). The panel's size
  // is its layout's (offsetWidth and offsetHeight), not its box on the screen, which is still small while it zooms open.
  // One whose origin was above the screen as it opened (Home's View button, once the page is scrolled down View's
  // window) starts at the screen's top instead (api.highest).
  function positionNear(api) {
    const { panel, origin } = api;
    const margin = 8;
    const layer = window.ScreenLayer;
    const area = layer ? layer.size() : { top: 0, width: document.documentElement.clientWidth, height: window.innerHeight };
    const box = { left: panel.offsetLeft, top: panel.offsetTop, width: panel.offsetWidth, height: panel.offsetHeight };
    // (An origin that's gone, like a redrawn day's entry, leaves the panel where it is, kept on the screen)
    const rect = !origin || !origin.isConnected ? { ...box, bottom: box.top - margin, top: box.top - margin, width: box.width }
      : layer ? layer.rectOf(origin) : origin.getBoundingClientRect();
    if (api.highest === undefined) api.highest = origin?.isConnected && rect.height && rect.bottom < area.top ? area.top + margin : 0;
    let left = rect.left + rect.width / 2 - box.width / 2;
    left = Math.max(margin, Math.min(left, area.width - box.width - margin));
    let top = Math.max(rect.bottom + margin, api.highest);
    if (top + box.height > area.top + area.height - margin) {
      top = rect.top - box.height - margin > area.top + margin ? rect.top - box.height - margin : area.top + Math.max(margin, area.height - box.height - margin);
    }
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
  }

  // The open small panel follows the screen (it stays by its origin while that's still there)
  window.ScreenLayer?.onChange(() => {
    if (currentPanel && currentPanel.panel.classList.contains("small") && currentPanel.origin) positionNear(currentPanel);
  });

  // Run a change from a window's Save (or whatever sends its form): the window waits, busy, while its change is made,
  // and an error stays in it; success closes it. Resolves to the change's result. A change to the budget closes its
  // window as soon as it's made on the page (changeMade, from Process Budget.js), not once the server has it: waiting for
  // that kept the window dimmed for seconds on a slow connection, and for good when a request never got an answer. What
  // the save comes to then shows as a note (warnIfUnsaved). Anything else (Settings, sharing) waits for the server's
  // answer, which it needs.
  async function submit(panel, change) {
    panel.setError("");
    panel.setBusy(true);
    const ask = { panel, closed: false };
    asking = ask;
    let result;
    try {
      result = await change();
    } catch (error) {
      // (A change that broke partway leaves its window usable, saying so, instead of busy for good)
      console.error("A window's change didn't finish:", error);
      result = { ok: false, message: "Something went wrong. Please try again." };
    } finally {
      if (asking === ask) asking = null;
    }
    if (ask.closed) {
      if (!result.ok) showToast(result.message || "That didn't work. Please try again.", true);
      else warnIfUnsaved(result);
      return result;
    }
    panel.setBusy(false);
    if (!result.ok) {
      panel.setError(result.message || "That didn't work. Please try again.");
    } else if (result.notFound) {
      panel.setError("That entry couldn't be found. It may have already changed.");
    } else {
      panel.close();
      warnIfUnsaved(result);
    }
    return result;
  }

  let inlineShown = false; // Whether the page's own form (inline) has been there yet
  let asking = null; // The window whose change is being made (submit)
  // The window asking for the change about to be made (null for none), so Process Budget.js's runBudgetAction can say
  // whose the change is
  function windowAsking() {
    return asking;
  }

  // A change a window asked for (ASK, from windowAsking) is made on the page: the window closes now, while it's still the
  // one open, unless the change found nothing to change or turned out not to work (KEEP), which the window says itself
  function changeMade(ask, keep = false) {
    if (!ask || ask.closed || keep || currentPanel !== ask.panel) return;
    ask.closed = true;
    closePanel();
  }

  // A change that worked but couldn't reach the server yet (offline) says it'll be sent when it can
  function warnIfUnsaved(result) {
    if (result && result.ok && result.saved === false) {
      showToast("Couldn't reach the server, so that change isn't saved yet. It'll be saved as soon as the connection comes back (leaving the page before then asks first).", true);
    }
  }

  // Escape closes the panel
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && currentPanel && currentPanel.closable) closePanel();
  });

  // Leaving the page closes the floating panels, any date box's waiting for a day, and notes, right away, so the
  // browser's Back button never brings the page back with them still up (see FloatingWindows in Layout.js). A panel
  // that's part of the page (inline: the Quick Budget page's form) stays, so coming back (Back, or a phone closing the
  // page it opened over this one) finds it there.
  window.FloatingWindows?.closeOnPageExit(() => {
    while (currentPanel && !currentPanel.inline) closePanel(true);
    setPickTarget(null);
    if (toastStack) toastStack.replaceChildren();
  });

  //#endregion

  // =====================================================================
  // #region FIELDS
  // =====================================================================

  function element(tag, className = "", text = "") {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  // A labeled field: caption, the control, and an optional hint underneath
  function field(labelText, control, { optional = false, hint = "" } = {}) {
    const wrapper = element("div", "panelField");
    const caption = element("span", "fieldLabel", labelText);
    if (optional) caption.appendChild(element("span", "optional", " (optional)"));
    wrapper.append(caption, control);
    if (hint) wrapper.appendChild(element("span", "panelHint", hint));
    const input = control.matches("input, select, textarea") ? control : control.querySelector("input, select, textarea");
    if (input && !input.getAttribute("aria-label")) input.setAttribute("aria-label", labelText);
    return wrapper;
  }

  // A text box with its label. value(): what's typed, tidied (single spaces, trimmed). maxLength: the most
  // characters it takes (titles: MAX_TITLE)
  function textField({ label, value = "", placeholder = "", optional = false, multiline = false, hint = "", disabled = false, maxLength = 0 }) {
    const input = element(multiline ? "textarea" : "input", "textInput");
    if (!multiline) input.type = "text";
    if (multiline) input.rows = 3;
    input.value = value;
    input.placeholder = placeholder;
    input.disabled = disabled;
    if (maxLength) input.maxLength = maxLength;
    return { el: field(label, input, { optional, hint }), input, value: () => input.value.replace(/\s+/g, " ").trim() };
  }

  // The site's colors to pick from (Calendar Fractals, prisms' cards), and a color as "#rrggbb" or null
  const CARD_COLORS = ["#4f8cff", "#00b8a9", "#3fbf5f", "#b8c400", "#f5a623", "#ff6b35", "#ff4d6d", "#d94fd3", "#9b6bff", "#5b6cff", "#8a8fa8", "#c98a5a"];
  const readColor = (value) => (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value.trim()) ? value.trim().toLowerCase() : null);

  // A color to pick: the site's swatches, and a box for any other (the device's own color picker, where it has one).
  // none: the words for a first choice of no color at all (its own look), or "" to always have one. value(): "#rrggbb", or
  // null for none.
  function colorField(value, { label = "Color", hint = "", none = "" } = {}) {
    let current = readColor(value) || (none ? null : CARD_COLORS[0]);
    const row = element("div", "fractalColors");
    row.setAttribute("role", "radiogroup");
    row.setAttribute("aria-label", label);
    const custom = element("input", "fractalColorBox");
    custom.type = "color";
    custom.setAttribute("aria-label", "Another color");
    const choices = CARD_COLORS.map(color => {
      const choice = element("button", "fractalColor");
      choice.type = "button";
      choice.style.background = color;
      choice.setAttribute("role", "radio");
      choice.setAttribute("aria-label", `Color ${color}`);
      choice.addEventListener("click", () => set(color));
      return [color, choice];
    });
    if (none) {
      const plain = element("button", "fractalColor noColor", "");
      plain.type = "button";
      plain.setAttribute("role", "radio");
      plain.setAttribute("aria-label", none);
      plain.title = none;
      plain.addEventListener("click", () => set(null));
      choices.unshift([null, plain]);
    }
    function set(color) {
      current = color === null ? null : readColor(color) || current;
      if (current) custom.value = current;
      for (const [color2, choice] of choices) choice.setAttribute("aria-checked", String(color2 === current));
    }
    custom.addEventListener("input", () => set(custom.value));
    row.append(...choices.map(([, choice]) => choice), custom);
    set(current);
    return { el: field(label, row, { hint }), value: () => current };
  }

  // A color with some of the page showing through it: "rgba(r, g, b, alpha)"
  function colorTint(color, alpha) {
    const hex = readColor(color);
    if (!hex) return "";
    const [r, g, b] = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  // Amount with a Cost/Gain toggle (or another pair of names for the two signs: BALANCE_SIGNS for a balance, which
  // starts on + instead). It's typed like a cash register (cashRegister below), and an amount of 0 shows as a blank
  // box with 0.00 as its hint. value(): signed number, null when blank (callers count that as 0), NaN when unreadable.
  // An entry's amount can be a % of the Equity account picked instead (see PERCENT_MARK in Process Budget.js): a $ / %
  // switch shows while the account field allows it (setPercentAllowed; never with allowPercent false, like for a day
  // that passed), and percent starts it on % (signed). isPercent(): % is picked. percent(): the signed percent typed,
  // null when blank, NaN when unreadable.
  // A recurring entry's % can be of what it picks (percentBase: { base (what it's of to start, or null), pick(origin,
  // base) (opens the window to pick it, resolving with the pick, or undefined for none), words(base) (what the button
  // under the % box says) }): its $ / % switch always shows, and picking %, or tapping it again, opens the window.
  // percentBase() is what's picked (null for none), setPercentBase(base) picks one.
  const ENTRY_SIGNS = ["− Cost", "+ Gain"];
  const BALANCE_SIGNS = ["− Negative", "+ Positive"];

  function amountField({ label = "Amount", amount = null, percent = null, allowPercent = true, optional = false, hint = "", signs = ENTRY_SIGNS, startSign = signs === ENTRY_SIGNS ? -1 : 1, percentBase = null } = {}) {
    const input = element("input", "amountInput");
    input.type = "text";
    input.placeholder = "0.00";
    input.autocomplete = "off";
    if (amount !== null && Math.round(amount * 100) !== 0) input.value = Math.abs(amount).toFixed(2);

    let sign = amount !== null && Math.round(amount * 100) !== 0 ? Math.sign(amount) : startSign;
    if (percent) sign = Math.sign(percent);
    const toggle = segmented([{ key: -1, label: signs[0] }, { key: 1, label: signs[1] }], sign, (key) => setSign(key));
    const percentInput = element("input", "amountInput percentInput");
    const signListeners = [];
    // Cost (-1) or Gain (1); a gain's box shows green
    function setSign(key) {
      sign = key;
      toggle.set(key);
      input.classList.toggle("positive", sign > 0); // Positive entries show green
      percentInput.classList.toggle("positive", sign > 0);
      signListeners.forEach(listener => listener(key));
    }
    setSign(sign);
    cashRegister(input, setSign); // Typing - or + flips the toggle instead

    // The % box: typed as it reads ("3", "12.5"), with - or + flipping the toggle too
    percentInput.type = "text";
    percentInput.inputMode = "decimal";
    percentInput.placeholder = "0%";
    percentInput.autocomplete = "off";
    percentInput.setAttribute("aria-label", "Percent");
    if (percent) percentInput.value = String(Math.abs(percent));
    percentInput.addEventListener("input", (event) => {
      if (event.isComposing) return;
      const typedSigns = percentInput.value.match(/[-+]/g);
      if (typedSigns) setSign(typedSigns[typedSigns.length - 1] === "+" ? 1 : -1);
      const [whole, ...rest] = percentInput.value.replace(/,/g, ".").replace(/[^\d.]/g, "").split(".");
      percentInput.value = (rest.length > 0 ? `${whole}.${rest.join("").slice(0, 2)}` : whole).slice(0, 8);
    });
    // $ or % (picked), shown as % only while the switch is allowed
    let unit = percent ? "%" : "$";
    // (% picked, or tapped again while it's picked: what it's a percent of, for one that picks that)
    const unitToggle = segmented([{ key: "$", label: "$" }, { key: "%", label: "%" }], unit, (key) => {
      setUnit(key);
      if (key === "%") pickBase();
    });
    unitToggle.el.classList.add("unitToggle");
    unitToggle.el.setAttribute("aria-label", percentBase ? "Dollars or a percent" : "Dollars or a percent of the Equity account");
    unitToggle.el.hidden = !percentBase;
    // (What a recurring entry's % is of: a button under the boxes, which opens the window to pick it too)
    let base = percentBase ? percentBase.base : null;
    const baseButton = percentBase ? element("button", "percentBaseButton") : null;
    if (baseButton) {
      baseButton.type = "button";
      baseButton.addEventListener("click", () => pickBase());
    }
    function showBase() {
      if (!baseButton) return;
      baseButton.textContent = percentBase.words(base);
      baseButton.hidden = !isPercent();
    }
    async function pickBase() {
      if (!percentBase) return;
      const picked = await percentBase.pick(baseButton && !baseButton.hidden ? baseButton : unitToggle.el, base);
      if (picked !== undefined) base = picked;
      showBase();
    }
    const isPercent = () => unit === "%" && !unitToggle.el.hidden;
    function showUnit() {
      input.hidden = isPercent();
      percentInput.hidden = !isPercent();
      showBase();
    }
    function setUnit(key) {
      unit = key;
      unitToggle.set(key);
      showUnit();
    }
    showUnit();

    const row = element("div", "amountRow");
    row.append(unitToggle.el, input, percentInput, toggle.el);
    const fieldEl = field(label, row, { optional, hint });
    if (baseButton) row.after(baseButton);
    return {
      el: fieldEl,
      percentBase: () => base,
      setPercentBase(value) {
        base = value || null;
        showBase();
      },
      input,
      setSign,
      // Which sign is picked (-1 or 1), and listener(sign) runs whenever it changes
      sign: () => sign,
      onSign: (listener) => signListeners.push(listener),
      value() {
        if (input.value.trim() === "") return null;
        const number = readMoneyInput(input.value); // "4,50" is 4.50 (see Process Budget.js)
        return Number.isFinite(number) ? sign * Math.abs(number) : NaN;
      },
      isPercent,
      percentShown: () => !unitToggle.el.hidden,
      percent() {
        if (percentInput.value.trim() === "") return null;
        const number = Number(percentInput.value);
        return Number.isFinite(number) ? sign * Math.abs(number) : NaN;
      },
      // A % to put in (signed), picking %; null empties the % box
      setPercent(value) {
        percentInput.value = value ? String(Math.abs(value)) : "";
        if (!value) return;
        setSign(value > 0 ? 1 : -1);
        setUnit("%");
      },
      // The $ / % switch shows (allowed) or not (the amount is in $ then). One that picks what its % is of always has it.
      setPercentAllowed(allowed) {
        unitToggle.el.hidden = percentBase ? !allowPercent : !allowed || !allowPercent;
        showUnit();
      }
    };
  }

  // The window for what a recurring entry's % is of (amountField's percentBase): two cards that drop open, Recurring
  // Entries (each one's amount: this entry is that percent of it each time it lands) and Equity Accounts (each one's
  // balance on the day it lands). recurring: [{ title, type, amount }] (ones with an amount of their own); accounts:
  // [{ name, balance }]; picked: what's picked now (null for none). Resolves with the one tapped, or undefined when it's
  // closed without one.
  function openPercentBase({ origin, recurring = [], accounts = [], picked = null }) {
    return new Promise((resolve) => {
      let done = false;
      const finish = (value) => {
        if (done) return;
        done = true;
        resolve(value);
      };
      const isPicked = (base) => !!picked && picked.of === base.of && (base.of === "recurring"
        ? cleanString(picked.title) === cleanString(base.title) && picked.type === base.type
        : cleanString(picked.name) === cleanString(base.name));
      const panel = openPanel({
        origin,
        size: "small",
        stacked: true,
        title: "A Percent Of",
        build(form, api) {
          form.addEventListener("submit", (event) => event.preventDefault());
          form.append(element("p", "panelHint", "Pick what this entry is a percent of. A recurring entry: each time this one lands, it's that percent of the one picked. An Equity account: that percent of its balance on the day it lands."));
          const card = (title, items, empty) => {
            const box = element("details", "percentBaseCard");
            box.open = items.some(item => isPicked(item.base)) || (!picked && items.length > 0 && title === "Recurring Entries");
            const summary = element("summary", "percentBaseTitle", title);
            box.append(summary);
            if (items.length === 0) box.append(element("p", "panelHint", empty));
            const list = element("div", "percentBaseList");
            for (const item of items) {
              const button = element("button", "budgetButton percentBaseItem");
              button.type = "button";
              button.setAttribute("aria-pressed", String(isPicked(item.base)));
              button.append(noTranslate(element("span", "percentBaseName", item.name)), noTranslate(element("span", "percentBaseAmount", item.amount)));
              button.addEventListener("click", () => {
                finish(item.base);
                api.close();
              });
              list.append(button);
            }
            box.append(list);
            return box;
          };
          form.append(
            card("Recurring Entries", recurring.map(row => ({ name: `${row.type} ${row.title}`, amount: formatMoney(row.amount), base: { of: "recurring", title: row.title, type: row.type } })), "No other recurring entries with an amount of their own yet."),
            card("Equity Accounts", accounts.map(account => ({ name: account.name, amount: formatMoney(account.balance), base: { of: "account", name: account.name } })), "No Equity accounts yet. Add one on the Equity page.")
          );
          form.append(buttonRow([{ label: "Cancel", onClick: () => api.close() }]));
        }
      });
      // (Closed any other way: nothing picked)
      const watch = new MutationObserver(() => {
        if (!panel.panel.isConnected) {
          watch.disconnect();
          finish(undefined);
        }
      });
      watch.observe(panel.panel.parentNode || document.body, { childList: true });
    });
  }

  // An amount field's % for a change, checked: { percent } (null when it's on $), or { error }
  function readPercentField(amount) {
    if (!amount.isPercent()) return { percent: null };
    const percent = amount.percent();
    if (percent === null || percent === 0) return { error: "Enter the percent, like 3 or 12.5." };
    if (Number.isNaN(percent)) return { error: "Enter the percent as a number, like 3 or 12.5." };
    if (Math.abs(percent) > MAX_PERCENT) return { error: `A percent can be up to ${MAX_PERCENT}%.` };
    return { percent };
  }

  // A money box typed like a cash register: digits fill in from the cents, so the decimal point never needs typing
  // ("5" is 0.05, "1234" is 12.34, and each digit after moves it along). A pasted or filled-in amount ("12.50",
  // "$1,200") is read as it is. Nothing but zero shows as a blank box. A - or + typed anywhere goes to onSign(-1 or
  // 1) instead (a box with no sign of its own just drops it). Tapping into a box with an amount in it selects it,
  // so typing replaces it. A keyboard still putting a character together (composing) is left to finish first.
  const MAX_DIGITS = String(LIMITS.amount).length + 2; // $1,000,000,000.00, its cents counted
  function cashRegister(input, onSign = null) {
    input.inputMode = "numeric";
    const digits = (text) => String(text).replace(/\D/g, "").replace(/^0+/, "").slice(0, MAX_DIGITS);
    const tidy = (inputType = "") => {
      const typedSigns = input.value.match(/[-+]/g);
      if (typedSigns && onSign) onSign(typedSigns[typedSigns.length - 1] === "+" ? 1 : -1);
      const text = input.value.replace(/[-+]/g, "");
      let cents = Number(digits(text) || 0);
      if (/^insert(FromPaste|FromDrop|ReplacementText)$/.test(inputType)) {
        const pasted = readMoneyInput(text);
        if (Number.isFinite(pasted)) cents = Math.round(Math.abs(pasted) * 100);
      }
      input.value = cents ? (cents / 100).toFixed(2) : "";
      try { input.setSelectionRange(input.value.length, input.value.length); } catch (e) {}
    };
    input.addEventListener("input", (event) => {
      if (!event.isComposing) tidy(event.inputType);
    });
    input.addEventListener("compositionend", () => tidy());
    input.addEventListener("focus", () => {
      if (!input.value) return;
      requestAnimationFrame(() => {
        try { if (document.activeElement === input) input.setSelectionRange(0, input.value.length); } catch (e) {}
      });
    });
  }

  // Refraction type picker. value(): "" (Auto), "❗️", "✖️", or "⭕️". onChange(key) runs when one is tapped.
  // A tiny ? next to its label shows what each type does. business: a form that makes or changes an entry, which in a
  // budget with Business Mode on also offers Business Mode's types (Asset, Contribution, Distribution: see BUSINESS_TYPES
  // in Process Budget.js), each its key to businessType() and a Transfer to value(), or a Hidden entry with the "No money
  // went through the business's account" switch under the types on (shown while one is picked). linkBusinessType keeps
  // the form's Owner choice and the amount's sign with them. It says which was picked with a "refraction:pick" event.
  function refractionField({ value = "", allowAuto = true, optional = allowAuto, onChange = null, business = false } = {}) {
    const extra = business && typeof businessOn === "function" && businessOn() ? BUSINESS_TYPES.map(type => ({ key: type.key, label: `${type.icon} ${type.name}` })) : [];
    const options = [...(allowAuto ? [{ key: "", label: "Auto" }] : []), ...REFRACTION_TYPES, ...extra];
    let el = null;
    let noMoney = null;
    const showNoMoney = () => {
      if (noMoney) noMoney.box.hidden = !isBusinessType(picker.value());
    };
    const picked = (key) => {
      showNoMoney();
      if (onChange) onChange(key); // (A business type's key: no Equity account, since isAccountType is false for it)
      el.dispatchEvent(new CustomEvent("refraction:pick", { detail: { key } }));
    };
    const picker = segmented(options, value || (allowAuto ? "" : "❗️"), picked);
    picker.el.classList.toggle("businessTypes", extra.length > 0);
    // (Auto's button, the first: autoAs shows on it what Auto comes to, like "Auto (❗️)")
    const autoButton = allowAuto ? picker.el.querySelector("button") : null;
    const hint = allowAuto ? "Auto matches an entry that's already there, or uses Regular." : "";
    el = field("Refraction Type", picker.el, { optional, hint });
    addFieldHelp(el, "What the refraction types do", refractionHelp(allowAuto, extra.length > 0));
    if (extra.length > 0) {
      const toggle = checkboxField({ label: "No money went through the business's account" });
      const box = element("div", "businessNoMoney");
      box.append(toggle.el, element("p", "panelHint", "Like something an owner gave the business, a cost an owner paid with their own money, or an asset written off. It's Hidden: In Bank stays the same."));
      noMoney = { box, input: toggle.input };
      el.append(box);
      showNoMoney();
    }
    // set(key) picks a type the way a tap does (onChange runs too; quiet: without the "refraction:pick" event, for the
    // type a form starts on)
    const set = (key, { quiet = false } = {}) => {
      picker.set(key);
      if (quiet) {
        showNoMoney();
        if (onChange) onChange(key);
        return;
      }
      picked(key);
    };
    return {
      el,
      // (A business type is a Transfer here, or Hidden with its switch on)
      value: () => (isBusinessType(picker.value()) ? (noMoney && noMoney.input.checked ? "✖️" : "⭕️") : picker.value()),
      businessType: () => (isBusinessType(picker.value()) ? picker.value() : null),
      // (The type's own key: "" for Auto, a sprite, or a business type's)
      key: () => picker.value(),
      setNoMoney(on) {
        if (noMoney) noMoney.input.checked = !!on;
      },
      // Auto's button with the type it comes to, by its symbol ("❗️", "✖️", or "⭕️"; a screen reader hears its name, like
      // "Auto (Regular)"), or just "Auto" (anything else: it can't tell)
      autoAs(sprite) {
        if (!autoButton) return;
        const type = REFRACTION_TYPES.find(item => item.key === sprite);
        autoButton.textContent = type ? `Auto (${type.key})` : "Auto";
        if (type) autoButton.setAttribute("aria-label", `Auto (${type.label.replace(/^\S+\s+/, "")})`);
        else autoButton.removeAttribute("aria-label");
      },
      set
    };
  }

  const isBusinessType = (key) => typeof BUSINESS_TYPES !== "undefined" && BUSINESS_TYPES.some(type => type.key === key);

  // A form's Business Mode types kept with the rest of it (refraction: refractionField's, business: businessField's,
  // amount: amountField's): the type picked goes to the Owner choice (businessField, shown for Contribution and
  // Distribution), and those two set the amount's sign. start: the type it starts on (an entry's, see businessTypeOf),
  // picked without changing anything, with its switch on for a Hidden one. follow: a new entry's form, where a title
  // typed that's in Assets or an owner's picks its type, like Auto does (until a type is picked by hand): an owner's goes
  // the way its newest entry went (businessTitleNewest), Contribution or Distribution with the amount's sign to match,
  // and its switch on if that one was Hidden.
  function linkBusinessType({ refraction, business, amount, start = null, follow = false }) {
    if (!refraction.businessType || !business || !business.shown) return;
    let handPicked = !!start;
    let followed = null; // (The type the form had before a title picked one: put back once the title isn't one)
    // (A type picked here runs the form's onChange, which follows the title again: the second time is let be)
    let following = false;
    let signPicked = false; // (The amount's sign changed by hand: a title followed after keeps it)
    let ownSign = false;
    const setSign = (sign) => {
      ownSign = true;
      try {
        amount.setSign(sign);
      } finally {
        ownSign = false;
      }
    };
    if (start) {
      const hidden = refraction.value() === "✖️";
      refraction.set(start, { quiet: true });
      refraction.setNoMoney(hidden);
    }
    business.setType(refraction.businessType(), { start: true });
    refraction.el.addEventListener("refraction:pick", (event) => {
      handPicked = true;
      followed = null;
      business.setType(refraction.businessType());
      const type = BUSINESS_TYPES.find(item => item.key === event.detail.key);
      if (type && type.sign && amount) setSign(type.sign);
    });
    // (And the other way: the amount's sign changed by hand makes a Contribution a Distribution, or back, as it's saved)
    if (amount && amount.onSign) amount.onSign((sign) => {
      if (ownSign || following) return;
      signPicked = true;
      const picked = refraction.key();
      const other = picked === "contribution" && sign < 0 ? "distribution" : picked === "distribution" && sign > 0 ? "contribution" : null;
      if (!other) return;
      following = true;
      try {
        refraction.set(other, { quiet: true });
        business.setType(other, { start: true });
      } finally {
        following = false;
      }
    });
    if (!follow) return;
    business.onTitle((title) => {
      if (handPicked || following) return;
      const category = businessOf(title);
      // (An owner's title goes the way its newest entry went: a Contribution or a Distribution, with the amount's sign
      // to match unless it was picked by hand, and Hidden again if it was)
      const owner = category.startsWith("owner:");
      const newest = owner ? businessTitleNewest(title) : null;
      const sign = newest && !signPicked ? newest.sign : amount ? amount.sign() : -1;
      const key = category === "assets" ? "asset" : owner ? (sign > 0 ? "contribution" : "distribution") : null;
      following = true;
      try {
        if (key && refraction.key() !== key) {
          if (followed === null) followed = refraction.key();
          refraction.set(key, { quiet: true });
          refraction.setNoMoney(!!newest?.hidden);
          if (newest && amount && !signPicked) setSign(newest.sign);
          business.setType(key, { start: true });
        } else if (!key && followed !== null) {
          const back = followed;
          followed = null;
          refraction.set(back, { quiet: true });
          refraction.setNoMoney(false);
          business.setType(null, { start: true });
        }
      } finally {
        following = false;
      }
    });
  }

  // What each refraction type does (the same as Home's Help, in short)
  function refractionHelp(allowAuto, business = false) {
    const list = element("ul");
    list.appendChild(element("li", "", "An entry's refraction type says how it counts: Regular for most, Hidden and Transfer for money outside your budget's bank account or moving between your accounts."));
    const item = (sprite, name, text) => {
      const li = element("li", "", sprite ? `${sprite} ` : "");
      li.append(element("strong", "", name), `: ${text}`);
      list.appendChild(li);
    };
    item("❗️", "Regular", "a normal cost or gain. It changes In Bank, and the tracker counts it.");
    item("✖️", "Hidden", "money spent or received outside your budget's account, like spending cash. It's a cost or gain (the day's Gains and Costs show it, and the tracker counts it), but In Bank stays the same. With an Equity account picked, that account changes by the same amount: a cost takes from it, and a gain adds to it.");
    item("⭕️", "Transfer", "money moving between your own accounts, like depositing cash. It changes In Bank, but it isn't a cost or gain, so the day's Gains and Costs leave it out (its Transfers line adds up the day's transfers instead), and in the tracker only the Transfers row (and rows set to count transfers) count it. With an Equity account picked, that account gets the opposite: a cost here adds to it, and a gain takes from it.");
    const example = element("li");
    example.append(element("strong", "", "Paying a loan or card"), " from your bank account (a car payment, say): a ⭕️ Transfer, as a cost, with its Equity account picked. In Bank goes down by the payment, and the loan comes up by it, toward $0.00.");
    list.appendChild(example);
    if (business) {
      list.appendChild(element("li", "", "In Business Mode, the Business page (in the Menu) counts every Regular or Hidden gain as revenue and every cost as an expense. A Transfer counts as neither: money moving between the business's own accounts, a loan borrowed or paid back (its interest is a Regular cost), or sales tax collected or paid."));
      item("🏷️", "Asset", "(Business Mode) something the business owns, like a laptop or a truck, bought with its money (a cost) or sold (a gain). In Bank changes, but it's never an expense or revenue, and the Business page's asset value goes up by what was paid.");
      item("📥", "Contribution", "(Business Mode) an owner putting money into the business: In Bank and their capital go up, but it isn't revenue.");
      item("📤", "Distribution", "(Business Mode) an owner taking money out (a draw): In Bank and their capital go down, but it isn't an expense.");
      list.appendChild(element("li", "", "No money went through the business's account (the switch under these three): an owner gave the business something they own (an Asset gain and a Contribution), paid a business cost with their own money (a Hidden cost and a Contribution), or kept money a customer paid them (a Hidden gain and a Distribution), or an asset was written off (an Asset cost and a Hidden cost). In Bank stays the same."));
    }
    if (allowAuto) item("", "Auto", "uses the type of an entry with this title already on that day, or Regular if there isn't one. Its button shows which, like Auto (❗️) for Regular.");
    else list.appendChild(element("li", "", "Recurring entries show these behind a ✔️ (✔️ is Regular), and connected spreadsheets' entries behind a ➕."));
    return list;
  }

  // A "?" explanation's content: a list, one item for each [lead, text] pair (the lead in bold) or plain text
  function helpList(items) {
    const list = element("ul");
    for (const item of items) {
      const li = element("li");
      if (Array.isArray(item)) li.append(element("strong", "", item[0]), item[1]);
      else li.textContent = item;
      list.append(li);
    }
    return list;
  }

  // A tiny ? button after a field's label that shows (or hides) a short explanation under the field
  let fieldHelpCount = 0;
  function addFieldHelp(fieldEl, label, content) {
    const help = element("div", "fieldHelp");
    help.id = `fieldHelp${++fieldHelpCount}`;
    help.hidden = true;
    help.appendChild(content);
    const button = element("button", "fieldHelpButton", "?");
    button.type = "button";
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-controls", help.id);
    button.setAttribute("aria-expanded", "false");
    button.title = label;
    button.addEventListener("click", () => {
      help.hidden = !help.hidden;
      button.setAttribute("aria-expanded", String(!help.hidden));
    });
    fieldEl.querySelector(".fieldLabel").appendChild(button);
    fieldEl.insertBefore(help, fieldEl.children[1].nextSibling);
  }

  // The same ? beside a switch (checkboxField's el, a label: the ? goes beside it, not in it, so tapping it never flips the
  // switch), with its explanation under them
  function addSwitchHelp(switchEl, label, content) {
    const row = element("div", "switchWithHelp");
    switchEl.replaceWith(row);
    const help = element("div", "fieldHelp");
    help.id = `fieldHelp${++fieldHelpCount}`;
    help.hidden = true;
    help.appendChild(content);
    const button = element("button", "fieldHelpButton", "?");
    button.type = "button";
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-controls", help.id);
    button.setAttribute("aria-expanded", "false");
    button.title = label;
    button.addEventListener("click", () => {
      help.hidden = !help.hidden;
      button.setAttribute("aria-expanded", String(!help.hidden));
    });
    row.append(switchEl, button);
    row.after(help);
  }

  // A table row that opens something, for keyboards: a stop for the Tab key that Enter or Space presses (Layout.js's ACCESSIBILITY)
  function makePressable(row) {
    row.tabIndex = 0;
    row.dataset.pressable = "1";
  }

  // A ≡ handle for keyboards: a stop for the Tab key whose up and down arrow keys move its item (at, of count), and move(to) does it
  function keyMoves(handle, at, count, move) {
    handle.tabIndex = 0;
    handle.setAttribute("role", "button");
    handle.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      event.preventDefault();
      const to = at + (event.key === "ArrowUp" ? -1 : 1);
      if (to >= 0 && to < count) move(to);
    });
  }

  // Buttons where exactly one is picked (like segmented's), each with its words and, when it has one, a second line under
  // them (an account's balance). options: [{ key, label, detail (the second line, or none), negative (the detail is below
  // $0, so it's red), own (the person's words, kept out of the browser's translation) }]. onChange(key) runs when one is
  // tapped. set(key) picks one (without onChange); setOptions(options) puts in new ones, keeping the pick.
  function choiceList(options, value, onChange, label = "") {
    const group = element("div", "choiceList");
    group.setAttribute("role", "radiogroup");
    if (label) group.setAttribute("aria-label", label);
    let current = value;
    let buttons = [];
    function set(key) {
      current = key;
      for (const [optionKey, button] of buttons) button.setAttribute("aria-checked", String(optionKey === key));
    }
    function setOptions(list) {
      buttons = list.map(option => {
        const button = element("button", "budgetButton choice");
        button.type = "button";
        button.setAttribute("role", "radio");
        const name = element("span", "choiceName", option.label);
        button.appendChild(option.own ? noTranslate(name) : name);
        if (option.detail) button.appendChild(noTranslate(element("span", `choiceDetail${option.negative ? " negative" : ""}`, option.detail)));
        button.addEventListener("click", () => {
          set(option.key);
          if (onChange) onChange(option.key);
        });
        return [option.key, button];
      });
      group.replaceChildren(...buttons.map(([, button]) => button));
      set(current);
    }
    setOptions(options);
    return { el: group, value: () => current, set, setOptions };
  }

  // The site's themes (Boot.js Themes), each with a few words about it, and its two styles (Boot.js, STYLE)
  const THEME_INFO = [
    { key: "prismal", name: "Prismal", about: "The neon starfield" },
    { key: "professional", name: "Professional", about: "Light and plain" },
    { key: "dark", name: "Dark", about: "Professional, dark" },
    { key: "spooky", name: "Spooky", about: "Sharp, dark, and red" },
    { key: "elements", name: "Elements", about: "Fire, water, air, and earth" },
    { key: "poison", name: "Poison", about: "Purple and green" },
    { key: "blue", name: "Blue", about: "A medium blue" },
    { key: "fall", name: "Fall", about: "Pumpkins and falling leaves" },
    { key: "winter", name: "Winter", about: "Whites, blues, and snow" },
    { key: "festive", name: "Festive", about: "Red, green, gold, and lights" },
    { key: "floral", name: "Floral", about: "Pastel flowers" },
    { key: "digital", name: "Digital", about: "Blocky, black and green" },
    { key: "love", name: "Love", about: "Pastel pinks, reds, and hearts" },
    { key: "clovers", name: "Clovers", about: "Dark green, light grey, and clovers" },
    { key: "playful", name: "Playful", about: "Spring pastels, eggs, and chicks" },
    { key: "mechanical", name: "Mechanical", about: "Steel, brass, and gears" }
  ];
  const STYLE_INFO = [
    { key: "modern", name: "Modern", about: "A dock at the bottom, and your balance as water across the calendar" },
    { key: "classic", name: "Classic", about: "A header with a button for each page, and tabs" }
  ];

  // A button with a picture over its name and a few words, one of several to pick from: a theme's colors (swatch: its name;
  // custom: a Custom theme's parts, painted in its own colors), or a style's drawing (style)
  function pictureChoice({ name, about = "", swatch = "", custom = null, style = "" }, onPick) {
    const button = element("button", "budgetButton choice themeChoice");
    button.type = "button";
    button.setAttribute("role", "radio");
    const picture = element("span", `themeSwatch${style ? " styleSwatch" : ""}`);
    if (style) picture.append(window.Icons.styleDrawing(style));
    else picture.dataset.swatch = swatch;
    if (custom) picture.style.background = `linear-gradient(135deg, ${custom.background} 0%, ${custom.cards} 40%, ${custom.glow} 75%, ${custom.chosen} 100%)`;
    button.append(picture, element("span", "choiceName", name));
    if (about) button.append(element("span", "choiceDetail", about));
    button.addEventListener("click", () => onPick(button));
    return button;
  }

  // A list of them: choices are pictureChoice's, each with its key, and picked is the one that's on. className is what else
  // the list is (an icon's smaller ones: "quickIconColors").
  function pictureChoices({ label, choices, picked, onPick, className = "" }) {
    const list = element("div", `choiceList themeChoices ${className}`.trim());
    list.setAttribute("role", "radiogroup");
    list.setAttribute("aria-label", label);
    list.append(...choices.map((choice) => {
      const button = pictureChoice(choice, () => {
        list.querySelectorAll(".themeChoice").forEach(other => other.setAttribute("aria-checked", String(other === button)));
        onPick(choice.key);
      });
      button.setAttribute("aria-checked", String(choice.key === picked));
      return button;
    }));
    return list;
  }

  // The two styles to pick from (Settings, the window that asks once, and an icon page's Customize). Picking the other one
  // opens the page again in it (Boot.js setStyle), at spot, an element's id there; before runs just before that. With
  // onPick, it's only told which was picked.
  function styleChoices({ spot = "", before = null, onPick = null } = {}) {
    return pictureChoices({
      label: "Style",
      className: "styleChoices",
      picked: window.STYLE,
      choices: STYLE_INFO.map(style => ({ ...style, style: style.key })),
      onPick(style) {
        if (onPick) return onPick(style);
        if (style === window.STYLE) return;
        if (before) before();
        if (!window.setStyle(style, spot)) showToast("This browser isn't keeping site data, so the style can't be saved.", true);
      }
    });
  }

  // An Equity account in a choiceList: its name, with its balance today under it (and the most it can hold, when it has a
  // max: "$500.00/$2000.00"), or just its name when there's no balance to show (Quick Budget with balances off)
  function accountChoice({ name, balance = null, max = null }, key = name) {
    const hasBalance = typeof balance === "number";
    const detail = hasBalance ? formatMoney(balance) + (max ? `/${formatMoney(max)}` : "") : "";
    return { key, label: name, own: true, detail, negative: hasBalance && balance < 0 };
  }

  // A dropdown for choices with a second line (an Equity account's balance, see accountChoice), which a select box can't
  // show: a box with the picked one in it and, under it while it's open, the list of them, each its words over its
  // second line. A tap or a click (or Enter, Space, or an arrow key) opens it, and a tap, Enter, or Space picks;
  // Escape, Tab, or a tap anywhere else closes it, and typing a name's first letters moves to it. options, onChange,
  // set, and setOptions work like choiceList's, and a pick (any way) sends a "pick" event from el too.
  let dropdownCount = 0;
  function dropdownList(options, value, onChange, label = "") {
    const wrap = element("div", "dropdown");
    const box = element("button", "dropdownBox");
    box.type = "button";
    box.setAttribute("role", "combobox");
    box.setAttribute("aria-haspopup", "listbox");
    box.setAttribute("aria-expanded", "false");
    const list = element("ul", "pickerList dropdownList");
    list.id = `dropdownList${++dropdownCount}`;
    list.setAttribute("role", "listbox");
    list.hidden = true;
    box.setAttribute("aria-controls", list.id);
    if (label) {
      box.setAttribute("aria-label", label);
      list.setAttribute("aria-label", label);
    }
    wrap.append(box, list);
    let current = value;
    let choices = [];
    let active = -1;
    let typed = "";
    let typedAt = 0;

    // A choice's words, over its second line (red below $0)
    const lines = (option) => {
      const name = element("span", "choiceName", option.label);
      const parts = [option.own ? noTranslate(name) : name];
      if (option.detail) parts.push(noTranslate(element("span", `choiceDetail${option.negative ? " negative" : ""}`, option.detail)));
      return parts;
    };
    const mark = () => {
      [...list.children].forEach((item, i) => item.classList.toggle("isActive", i === active));
      const item = list.children[active];
      if (item) box.setAttribute("aria-activedescendant", item.id);
      else box.removeAttribute("aria-activedescendant");
      if (item) showInList(list, item);
    };
    const outside = (event) => {
      if (!wrap.contains(event.target)) close();
    };
    const open = () => {
      if (!list.hidden || choices.length === 0) return;
      list.hidden = false;
      box.setAttribute("aria-expanded", "true");
      active = Math.max(0, choices.findIndex(choice => choice.key === current));
      mark();
      document.addEventListener("pointerdown", outside, true);
    };
    function close() {
      if (list.hidden) return;
      list.hidden = true;
      box.setAttribute("aria-expanded", "false");
      box.removeAttribute("aria-activedescendant");
      document.removeEventListener("pointerdown", outside, true);
    }
    const choose = (index) => {
      const option = choices[index];
      close();
      box.focus({ preventScroll: true });
      if (!option) return;
      set(option.key);
      if (onChange) onChange(option.key);
      wrap.dispatchEvent(new CustomEvent("pick", { bubbles: true }));
    };

    function set(key) {
      current = key;
      [...list.children].forEach((item, i) => item.setAttribute("aria-selected", String(choices[i].key === key)));
      const picked = choices.find(choice => choice.key === key) || choices[0];
      const arrow = element("span", "dropdownArrow", "▾");
      arrow.setAttribute("aria-hidden", "true");
      const words = element("span", "dropdownPicked");
      if (picked) words.append(...lines(picked));
      box.replaceChildren(words, arrow);
    }
    function setOptions(next) {
      choices = next;
      list.replaceChildren(...choices.map((option, i) => {
        const item = element("li", "pickerOption dropdownOption");
        item.id = `${list.id}-${i}`;
        item.setAttribute("role", "option");
        item.append(...lines(option));
        item.addEventListener("click", () => choose(i));
        return item;
      }));
      set(current);
      if (!list.hidden) {
        active = Math.max(0, choices.findIndex(choice => choice.key === current));
        mark();
      }
    }

    box.addEventListener("click", () => (list.hidden ? open() : close()));
    // (The box keeps its focus while the list is pressed, so the keys keep working after a tap)
    list.addEventListener("pointerdown", (event) => event.preventDefault());
    box.addEventListener("keydown", (event) => {
      const isOpen = !list.hidden;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (!isOpen) return open();
        active = Math.min(choices.length - 1, Math.max(0, active + (event.key === "ArrowDown" ? 1 : -1)));
        mark();
      } else if ((event.key === "Home" || event.key === "End") && isOpen) {
        event.preventDefault();
        active = event.key === "Home" ? 0 : choices.length - 1;
        mark();
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault(); // (Not the button's own click as well)
        if (isOpen) choose(active);
        else open();
      } else if (event.key === "Escape" && isOpen) {
        event.preventDefault();
        event.stopPropagation(); // Only the list closes, not the box it's in
        close();
      } else if (event.key === "Tab") {
        close();
      } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        // The first one (after the one it's on, for a first letter) whose name starts with what's typed
        const now = Date.now();
        typed = now - typedAt < 700 ? typed + event.key.toLocaleLowerCase() : event.key.toLocaleLowerCase();
        typedAt = now;
        const from = typed.length === 1 ? active + 1 : Math.max(active, 0);
        const order = choices.map((_, i) => (from + i) % choices.length);
        const found = order.find(i => choices[i].label.toLocaleLowerCase().startsWith(typed));
        if (found === undefined) return;
        open();
        active = found;
        mark();
      }
    });

    setOptions(options);
    return { el: wrap, value: () => current, set, setOptions, close };
  }

  // The Equity account an entry moves money into or out of, shown while Hidden or Transfer is picked. It's picked on
  // its own and never changes the title: the entry is saved as "Title → Account" (withAccount in Process Budget.js).
  // Only a picked account links the entry: a title that's an account's name doesn't pick it. A Transfer changes the
  // account by the opposite of its amount (the money moved from or to In Bank), a Hidden entry by its own amount
  // (accountChange). It's a dropdown of the accounts, each with its balance today on a second line (accountChoice).
  // A Transfer with an account picked can come From another Equity account instead of In Bank (a second dropdown, In Bank
  // to start): then that account plays In Bank's part ("Move ← Savings → HSA", see fromAccount), and In Bank doesn't
  // change. accounts: in order, [{ name, balance, max }], or just names.
  // amount: the form's amountField. type(): the picked refraction type. account and from: picked to start.
  // value(): the account picked ("" for none); from(): the account it comes from ("" for In Bank, and for anything but a
  // Transfer).
  function accountField({ accounts = [], amount, type = () => "⭕️", account = "", from = "" }) {
    let list = [];
    let shown = false; // Hidden or Transfer is picked (see setVisible)
    const choices = dropdownList([], "", () => describe(), "Equity Account");
    choices.el.classList.add("accountDropdown");
    const wrapper = field("Equity Account", choices.el, { optional: true });
    addFieldHelp(wrapper, "What picking an Equity account does", helpList([
      ["Equity accounts ", "are money outside your budget's bank account that you keep track of: savings, cash, a car loan, a credit card (set them up on the Equity tab)."],
      ["Hidden: ", "the account changes by the entry's own amount, and In Bank stays the same: a cost takes from the account (like paying with cash), and a gain adds to it."],
      ["Transfer: ", "money moves between In Bank and the account: a cost leaves In Bank and goes into the account (putting money in savings, or a car payment), and a gain comes out of the account into In Bank."],
      ["A loan or card ", "is below $0.00 (money owed), so paying it is a Transfer cost with it picked, which brings it up toward $0.00."],
      ["From: ", "a Transfer can come from another of your accounts instead of In Bank (like Savings to an HSA). In Bank doesn't change then."],
      ["$ or %: ", "with an account picked, the amount can be a percent of what's in it as that day starts."]
    ]));
    const fromChoices = dropdownList([], "", () => describe(), "From");
    fromChoices.el.classList.add("accountDropdown");
    const fromField = field("From", fromChoices.el);
    fromField.classList.add("fromField");
    const hint = element("span", "panelHint");
    wrapper.append(fromField, hint);
    wrapper.hidden = true;

    const accountTitled = (text) => list.find(account => cleanString(account.name) === cleanString(text))?.name || "";

    // The accounts to pick from, each with its balance; the ones picked stay picked while they're still there
    function setAccounts(accounts) {
      const picked = choices.value();
      const pickedFrom = fromChoices.value();
      list = accounts.map(account => (typeof account === "string" ? { name: account, balance: null } : account));
      choices.setOptions([{ key: "", label: "None" }, ...list.map(account => accountChoice(account))]);
      choices.set(accountTitled(picked));
      fromChoices.setOptions([{ key: "", label: "In Bank" }, ...list.map(account => accountChoice(account))]);
      fromChoices.set(accountTitled(pickedFrom));
      wrapper.hidden = !shown || list.length === 0;
      if (shown) describe();
    }
    setAccounts(accounts);

    // The account a Transfer comes from: one picked under From, while it's a Transfer with an account to go to
    const fromName = () => (!wrapper.hidden && type() === "⭕️" && choices.value() ? fromChoices.value() : "");

    // The hint under the pickers: what the entry does to the account (and, from another account, to that one). With an
    // account picked, the amount can be a % of its balance instead.
    function describe() {
      const name = choices.value();
      const isTransfer = type() === "⭕️";
      fromField.hidden = !isTransfer || !name;
      if (fromField.hidden) fromChoices.close();
      const source = fromName() || "In Bank";
      amount.setPercentAllowed?.(shown && !wrapper.hidden && !!name);
      const value = amount.value();
      const percent = amount.isPercent?.() ? amount.percent() : null;
      if (!name) hint.textContent = "Pick an account if this money moves into or out of it.";
      else if (isTransfer && cleanString(source) === cleanString(name)) hint.textContent = "Pick another account to move it from, or In Bank.";
      else if (amount.isPercent?.()) {
        const share = `${Math.abs(percent)}% of what's in ${name} as that day starts`;
        if (!percent || Number.isNaN(percent)) hint.textContent = `A percent of what's in ${name} as that day starts, worked out again whenever it changes. Once the day passes, it stays what it came to.`;
        else if (isTransfer) hint.textContent = percent < 0 ? `Moves ${share}, from ${source} into ${name}.` : `Moves ${share}, from ${name} into ${source}.`;
        else hint.textContent = percent < 0 ? `Takes ${share}, out of ${name}.` : `Adds ${share}, to ${name}.`;
      } else if (value === null || Number.isNaN(value) || value === 0) {
        hint.textContent = isTransfer
          ? `A cost moves money from ${source} into ${name}, and a gain moves it back.${fromName() ? " In Bank stays the same." : ""}`
          : `A cost takes from ${name}, and a gain adds to it (In Bank stays the same).`;
      } else if (isTransfer) {
        hint.textContent = value < 0 ? `Moves ${formatMoney(-value)} from ${source} into ${name}.` : `Moves ${formatMoney(value)} from ${name} into ${source}.`;
      } else {
        hint.textContent = value < 0 ? `Takes ${formatMoney(-value)} out of ${name}.` : `Adds ${formatMoney(value)} to ${name}.`;
      }
    }

    // Pick an account by name (any capitals), or none; and the one a Transfer comes from ("" for In Bank)
    const pick = (name) => {
      choices.set(accountTitled(name));
      describe();
    };
    const pickFrom = (name) => {
      fromChoices.set(accountTitled(name));
      describe();
    };
    choices.set(accountTitled(account));
    fromChoices.set(accountTitled(from));

    amount.el.addEventListener("input", describe);
    amount.el.addEventListener("click", describe); // The Cost / Gain and $ / % buttons

    return {
      el: wrapper,
      pick,
      pickFrom,
      setAccounts,
      // Shown for Hidden and Transfer (when there are accounts to pick)
      setVisible(visible) {
        shown = visible;
        wrapper.hidden = !visible || list.length === 0;
        if (wrapper.hidden) {
          choices.close();
          fromChoices.close();
        }
        describe();
      },
      value: () => (wrapper.hidden ? "" : choices.value()),
      from: fromName
    };
  }

  const isAccountType = (key) => key === "✖️" || key === "⭕️";

  // Date field. value(): Date, null when blank, undefined when it isn't a real date. The calendar button opens a calendar to pick one
  // (Dates.js), from min to max when they're given. With the calendar (or History) on the page, tapping a day while the
  // box is waiting fills it too. hint: what's under it (it says how to fill it in, unless one is given).
  function dateField({ label = "Date", date = null, optional = false, min = null, max = null, hint = "" } = {}) {
    const input = element("input", "dateInput");
    input.type = "text";
    input.inputMode = "numeric";
    input.placeholder = datePattern(); // This device's date format, like DD/MM/YYYY
    input.translate = false;
    if (date) input.value = showDate(date);
    input.addEventListener("focus", () => setPickTarget(input));
    const control = element("div", "dateRow");
    control.append(input, datePickerButton(input, label, { min, max }));
    if (!hint) hint = hasCalendar() ? "Type a date, use the calendar button, or tap a day on the calendar." : "Type a date, or use the calendar button to pick one.";
    return {
      el: field(label, control, { optional, hint }),
      input,
      touched: () => input.dataset.touched === "1",
      value() {
        const text = input.value.trim();
        if (!text) return null;
        const parsed = parseTypedDate(text);
        return isNaN(parsed.getTime()) ? undefined : parsed;
      }
    };
  }

  // How often a recurring entry lands: "Every [number] [Days / Weeks / Months]". value(): the stored text
  // ("Every 2 Weeks"), or null when the number isn't a whole number from 1 to 999. A row with the
  // spreadsheet's Semi-Monthly keeps it as an extra choice (the 1st and 15th have no every-N version).
  const FREQUENCY_UNITS = [{ key: "days", label: "Days" }, { key: "weeks", label: "Weeks" }, { key: "months", label: "Months" }];

  function frequencyField({ value = "Every Month" } = {}) {
    const current = parseFrequency(value) || { count: 1, unit: "months" };
    const count = element("input", "frequencyCount");
    count.type = "text";
    count.inputMode = "numeric";
    count.value = String(current.count);
    count.setAttribute("aria-label", "How many days, weeks, or months");
    const unit = element("select", "selectInput frequencyUnit");
    for (const option of FREQUENCY_UNITS) unit.appendChild(new Option(option.label, option.key));
    if (current.unit === "semimonthly") unit.appendChild(new Option("1st and 15th", "semimonthly"));
    unit.value = current.unit;
    unit.setAttribute("aria-label", "Days, weeks, or months");
    const showUnit = () => { count.disabled = unit.value === "semimonthly"; };
    unit.addEventListener("change", showUnit);
    showUnit();

    const row = element("div", "frequencyRow");
    row.append(element("span", "frequencyEvery", "Every"), count, unit);
    return {
      el: field("Frequency", row, { hint: "Like every 2 weeks, every month, or every 12 months for once a year." }),
      value() {
        if (unit.value === "semimonthly") return "Semi-Monthly";
        const number = Number(count.value.trim());
        if (!Number.isInteger(number) || number < 1 || number > MAX_FREQUENCY_COUNT) return null;
        return formatFrequency({ count: number, unit: unit.value });
      }
    };
  }

  // A drop-down list of plain text options
  // A list to pick one from. options: words (each its own value), or { value, label }; hint: words under it
  function selectField({ label, options, value, hint = "" }) {
    const select = element("select", "selectInput");
    for (const option of options) {
      const optionEl = element("option", "", typeof option === "object" ? option.label : option);
      optionEl.value = typeof option === "object" ? String(option.value) : option;
      select.appendChild(optionEl);
    }
    select.value = String(value);
    return { el: field(label, select, hint ? { hint } : undefined), input: select, value: () => select.value };
  }

  // An on/off choice: a pill switch (stylesheet.css .pillSwitch) and its words, which turn it on and off too
  function checkboxField({ label, checked = false, disabled = false }) {
    const wrapper = element("label", "checkboxField");
    const input = element("input", "pillSwitch");
    input.type = "checkbox";
    input.setAttribute("role", "switch");
    input.checked = checked;
    input.disabled = disabled;
    wrapper.append(input, element("span", "", label));
    return { el: wrapper, input, value: () => input.checked };
  }

  // The Placeholder switch: a placeholder stands in for an entry that's expected (like an estimate). It counts like any
  // entry and shows in yellow, and the budget deletes it once its last day has passed (see PLACEHOLDER_MARK in Process
  // Budget.js): its own day, or while the switch is on, a day picked under it (Delete it after: any day, before or after
  // its own), or for a recurring entry (days: true), how many days ahead of the current day each one goes (deleted that
  // many days early; one kept days behind it, from before, still is until it's saved again). It's offered for
  // a day from today on (and for an entry that's a placeholder already: keepShown): setDate(date) hides it for a day
  // before today (date: a Date, or null for today). until: the last day to start with (a Date, or with days, a number,
  // below 0 for days before; null for its own day). value(): on and shown. until(): the last day picked (a Date, or null
  // for its own day; undefined when it isn't a real day), or with days, how many after (below 0 for before; NaN when it
  // isn't a whole number).
  const PLACEHOLDER_HINT = "A stand-in for an entry you expect, like an estimate. It counts like any entry and shows in yellow, and it's deleted once its day passes (or the day you pick under it).";
  function placeholderField({ checked = false, until = null, days = false, keepShown = false, hint = PLACEHOLDER_HINT } = {}) {
    const toggle = checkboxField({ label: "Placeholder", checked });
    const el = element("div", "panelField placeholderField");
    let untilBox;
    if (days) {
      // Delete each one [3] days ahead of the current day, laid out like Frequency: the current day and the days after it,
      // that many in all, don't have it (stored as below 0). An older recurring entry kept days behind the current day
      // instead shows blank, with a note that saving it keeps each one until its own day passes.
      const count = element("input", "frequencyCount placeholderDays");
      count.type = "text";
      count.inputMode = "numeric";
      count.placeholder = "0";
      count.maxLength = String(LIMITS.placeholderDays).length;
      count.setAttribute("aria-label", "How many days ahead of the current day");
      const behindNote = element("p", "panelHint placeholderBehind");
      const show = (value) => {
        count.value = typeof value === "number" && value < 0 ? String(-value) : "";
        behindNote.textContent = typeof value === "number" && value > 0 ? `Each one was kept ${value} ${value === 1 ? "day" : "days"} behind the current day, which isn't offered anymore. Saved as it is, each one goes once its own day passes.` : "";
        behindNote.hidden = !behindNote.textContent;
      };
      show(until);
      const row = element("div", "frequencyRow");
      row.append(count, element("span", "rangeWord", "days ahead of the current day"));
      untilBox = {
        el: field("Delete each one", row, { optional: true, hint: "Counted from the current day. Blank or 0: once its own day passes. Otherwise the current day and the days after it, that many in all, don't have it." }),
        set: show,
        value() {
          const text = count.value.trim();
          const number = text === "" ? 0 : Number(text);
          if (!Number.isInteger(number) || number < 0) return NaN;
          return number === 0 ? 0 : -number;
        }
      };
      untilBox.el.append(behindNote);
    } else {
      const box = dateField({ label: "Delete it after", date: until instanceof Date ? until : null, optional: true, hint: "Blank: once its own day passes. Or pick any day, before or after its own: it's deleted once that day passes." });
      untilBox = {
        el: box.el,
        set(value) { box.input.value = value instanceof Date ? showDate(value) : ""; },
        value: () => box.value()
      };
    }
    untilBox.el.classList.add("placeholderUntil");
    const showUntil = () => { untilBox.el.hidden = !toggle.input.checked; };
    toggle.input.addEventListener("change", showUntil);
    showUntil();
    el.append(toggle.el, element("span", "panelHint", hint), untilBox.el);
    addSwitchHelp(toggle.el, "What a placeholder is", helpList([
      ["What it's for: ", "an entry you expect but don't know exactly yet, like an electric bill you guess will be $120.00. Put your best guess in, and fix it when you know."],
      ["How it counts: ", "like any entry: In Bank, Lowest, and Bob count it. It shows in yellow, so it's easy to spot."],
      ["When it goes: ", "the budget deletes it by itself once its own day passes, so a guess never stays behind as if it were real. Delete it after picks another day for that instead."],
      ["When you know the real amount: ", "tap it, change its amount, and turn Placeholder off, so it stays."]
    ]));
    return {
      el,
      input: toggle.input,
      setDate(date) { el.hidden = !keepShown && date instanceof Date && !isNaN(date.getTime()) && date < today; },
      // On or off, and (when it's given) the last day to show
      set(on, newUntil) {
        toggle.input.checked = !!on;
        if (newUntil !== undefined) untilBox.set(newUntil);
        showUntil();
      },
      value: () => !el.hidden && toggle.input.checked,
      until: () => untilBox.value()
    };
  }

  // An entry's reminders (see ENTRY REMINDERS in Process Budget.js): a pill switch, and while it's on, each reminder's days
  // before the entry's day (0, or left blank: on its day), with × to take one off and + Add Reminder for another (up to
  // LIMITS.entryReminders), like a calendar entry's alerts. Each comes at the reminder time, as a push notification or on
  // the calendar link, while entries' reminders are on in Settings. They're for a day after today: setDate(date) greys the
  // switch out for any other, with offNote under it (date: a Date, or null for none picked). days: the reminders to start
  // with (a number, a list, or null for none). value(): the days (a list, most first, each once), null while it's off,
  // hidden, or has none, NaN when any one can't be read.
  const REMINDER_HINT = "Notifications at your reminder time, that many days before its day (0 or blank: on its day). Settings has the reminders' switches and time.";
  function reminderField({ days = null, offNote = "Change date to use reminders" } = {}) {
    const start = days === null || days === undefined ? [] : Array.isArray(days) ? days : [days];
    let usable = true; // (A day after today is picked)
    const toggle = checkboxField({ label: "Remind me", checked: start.length > 0 });
    const rows = element("div", "alertRows reminderRows");
    const addRow = (value = null) => {
      const row = element("div", "frequencyRow reminderRow");
      const count = element("input", "frequencyCount reminderDays");
      count.type = "text";
      count.inputMode = "numeric";
      count.maxLength = String(LIMITS.reminderDays).length;
      count.placeholder = "0";
      count.value = Number.isInteger(value) ? String(value) : "";
      count.setAttribute("aria-label", "How many days before its day");
      const remove = element("button", "panelClose termRemove", "×");
      remove.type = "button";
      remove.setAttribute("aria-label", "Remove this reminder");
      remove.addEventListener("click", () => {
        const next = row.nextElementSibling || row.previousElementSibling;
        row.remove();
        if (rows.childElementCount === 0) {
          toggle.input.checked = false;
          showDays();
          toggle.input.focus({ preventScroll: true });
        } else {
          next.querySelector("input")?.focus({ preventScroll: true });
        }
      });
      row.append(count, element("span", "rangeWord", "days before"), remove);
      rows.append(row);
      return count;
    };
    start.forEach(addRow);
    const add = element("button", "budgetButton termAdd", "+ Add Reminder");
    add.type = "button";
    add.addEventListener("click", () => {
      if (rows.childElementCount >= LIMITS.entryReminders) return showToast(`An entry can have up to ${LIMITS.entryReminders} reminders.`, true);
      const count = addRow();
      Limits.near("entryReminders", rows.childElementCount);
      if (window.matchMedia("(pointer: fine)").matches) count.focus({ preventScroll: true });
    });
    const box = element("div", "alertBox reminderBox");
    box.append(rows, add);
    const daysField = field("Reminders", box, { hint: REMINDER_HINT });
    const el = element("div", "panelField reminderField");
    const note = element("p", "panelHint reminderOffNote", offNote);
    note.hidden = true;
    const showDays = () => { daysField.hidden = !usable || !toggle.input.checked; };
    toggle.input.addEventListener("change", () => {
      // (Turned on with none yet: one, blank, which is its day)
      const first = toggle.input.checked && rows.childElementCount === 0 ? addRow() : rows.querySelector("input");
      showDays();
      if (toggle.input.checked && first && window.matchMedia("(pointer: fine)").matches) first.focus({ preventScroll: true });
    });
    showDays();
    el.append(toggle.el, note, daysField);
    addSwitchHelp(toggle.el, "How an entry's reminders work", helpList([
      ["What they do: ", "a reminder naming the entry, at your reminder time, that many days before its day (0 or blank: on its day). + Add Reminder adds another, like a week before and the day before."],
      ["They need: ", "notifications on for one of your devices, or the calendar link, with 🔔 Entry reminders on (all in Settings' Reminders). Without either, they have nowhere to go."],
      ["A recurring entry's ", "come before each day it lands on."]
    ]));
    return {
      el,
      setDate(date) {
        usable = date instanceof Date && !isNaN(date.getTime()) && date > today;
        toggle.input.disabled = !usable;
        el.classList.toggle("isOff", !usable);
        note.hidden = usable;
        showDays();
      },
      // On with those days (a number or a list), or off (null)
      set(value) {
        const list = value === null || value === undefined ? [] : Array.isArray(value) ? value : [value];
        rows.replaceChildren();
        list.forEach(addRow);
        toggle.input.checked = list.length > 0;
        showDays();
      },
      value() {
        if (el.hidden || !usable || !toggle.input.checked) return null;
        const list = [...rows.querySelectorAll("input")].map(input => (input.value.trim() === "" ? 0 : Number(input.value.trim())));
        if (list.length === 0) return null;
        if (list.length > LIMITS.entryReminders || !list.every(number => Number.isInteger(number) && number >= 0 && number <= MAX_REMINDER_DAYS)) return NaN;
        return [...new Set(list)].sort((a, b) => b - a);
      }
    };
  }
  // An entry's bell, beside its line on the open day (and in List Mode), while its day has the yellow bar for its reminders
  // (REMINDER SQUARES in Process Budget.js): filled in until it's tapped (seen). Every bell on a day has to be tapped for
  // its bar to go, any of them can be tapped again to bring it back, and a reminder that comes on a later day brings it
  // back by itself. Each tap is kept at once, on this device. In Classic it's a square, yellow with a black square in it
  // while its day glows yellow, and blue with a white one once it's seen.
  const REMINDER_SQUARES = { glowing: "/Resources/Sprites/ReminderOn.webp", seen: "/Resources/Sprites/ReminderOff.webp" };
  function reminderSquare(date, title, sprite) {
    const button = element("button", "reminderSquare");
    button.type = "button";
    if (CLASSIC_STYLE) button.append(Object.assign(element("img", "reminderSquareImage"), { alt: "", draggable: false }));
    else button.append(window.Icons.mark("bell"));
    button.reminderOf = { date, title, sprite };
    showReminderSquare(button);
    button.addEventListener("click", (event) => {
      // On a Classic day sliding away or shrinking back, a tap is the day's, as on its entries: it zooms back in (Classic
      // Days.js)
      if (button.closest("td")?.classList.contains("isZoomClosing")) return;
      event.preventDefault();
      event.stopPropagation();
      const glow = reminderGlow(date, title, sprite);
      if (!glow) return;
      setReminderOk(date, title, sprite, !glow.ok, { squares: true });
    });
    return button;
  }

  // A square as its entry's glow is now
  function showReminderSquare(button) {
    const { date, title, sprite } = button.reminderOf;
    const glow = reminderGlow(date, title, sprite);
    const seen = !!glow && glow.ok;
    const picture = button.firstElementChild;
    const src = CLASSIC_STYLE ? assetUrl(REMINDER_SQUARES[seen ? "seen" : "glowing"]) : "";
    if (!CLASSIC_STYLE) picture.dataset.mark = seen ? "seen" : "bell";
    else if (picture.getAttribute("src") !== src) picture.src = src;
    button.classList.toggle("isSeen", seen);
    button.setAttribute("aria-pressed", String(seen));
    button.setAttribute("aria-label", `Reminder seen: ${title}`);
    button.title = !seen ? "Tap once you've seen it" : CLASSIC_STYLE ? "Seen: tap to glow its day again" : "Seen: tap to put its day's yellow bar back";
  }

  // Every square on the page (or in root) as its entry's glow is now (after a tap, here or on another copy of the day)
  function refreshReminderSquares(root = document) {
    root.querySelectorAll(".reminderSquare").forEach(showReminderSquare);
  }

  // A day's line for the calendar and List Mode: its entry's line (renderEntryLine), in a row after its reminder square
  // while its entry glows its day for its reminders
  function renderDayLine(line, lineIndex, date) {
    const el = renderEntryLine(line, lineIndex, date);
    if (lineIndex === 0 || !(date instanceof Date) || typeof reminderGlow !== "function" || !el.classList.contains("lineEntry")) return el;
    const read = readLine(line);
    if (read.blank || read.system || read.title === "" || !reminderGlow(date, read.title, read.sprite)) return el;
    const row = element("div", "lineRow");
    row.append(reminderSquare(date, read.title, read.sprite), el);
    return row;
  }

  // (Worked out when it's needed: the Menu page has this file without Process Budget.js, which has MAX_REMINDER_DAYS)
  const reminderError = () => `Enter how many days before its day to be reminded: a whole number from 0 to ${MAX_REMINDER_DAYS}.`;

  // A placeholder's last day as a form gives it (placeholderField's until()), checked: { until } (a Date, or null for its
  // own day), or { error }
  function readPlaceholderUntil(placeholder) {
    const until = placeholder.until();
    if (until === undefined) return { error: `That Delete it after date isn't a real day. Use ${datePattern()}.` };
    return { until };
  }

  // Wavelength: what an entry's money is for (its purpose, one of the budget's wavelengths, or Undefined: see WAVELENGTH
  // PLANNING in Process Budget.js), at the bottom of every form that makes or changes an entry once Bob's Wavelength
  // Planning card is on (shown), with a button for each wavelength and Undefined. It's the entry's own, unless its Per
  // Title switch is on (perTitle): then it's its title's, for every entry with that title (except one with a wavelength of
  // its own). own: the entry's own ("" for none: it goes by its title's, lookup). It starts on the entry's, and while
  // nothing's tapped, follows the title as it's typed (follow): its title's, with Per Title on when the title has one.
  // With no budget to look in (the Quick Budget page: lookup null, and wavelengths from the API), nothing's picked to
  // start, and it's always the entry's own (no switch). value(): a wavelength's id or "none"; undefined when it isn't
  // shown or nothing's picked. perTitle(): the switch.
  function purposeField({ shown = false, title = "", lookup = purposeOf, wavelengths = null, own = "" } = {}) {
    let touched = false;
    const choices = [...(wavelengths || wavelengthList()).map(wave => ({ key: wave.id, label: wave.name })), { key: "none", label: "Undefined" }];
    const titleWave = (text) => (lookup ? lookup(text) : "");
    const picker = segmented(choices, own || titleWave(title), () => { touched = true; });
    picker.el.classList.add("purposeChoices");
    noTranslate(picker.el); // (Their own names)
    showWaveMaxes(picker.el, choices);
    const hint = lookup
      ? "Bob's Wavelength Planning card adds up what each one costs, and its Add Or Change Wavelengths button makes your own."
      : "It's this entry's own.";
    const el = field("Wavelength", picker.el, { hint });
    el.classList.add("purposeField");
    el.hidden = !shown;
    const perTitle = checkboxField({ label: "Per Title", checked: !!lookup && !own && titleWave(title) !== "none" && titleWave(title) !== "" });
    perTitle.input.addEventListener("change", () => { touched = true; });
    if (lookup) {
      el.append(perTitle.el);
      const help = element("div", "");
      help.append(
        element("p", "", "Off (to start), the wavelength is this entry's alone."),
        element("p", "", "On, it's its title's: every entry with this title is on it, the ones already there and the ones to come, so you only pick it once (like Rent, always on Needs)."),
        element("p", "", "An entry given a wavelength of its own (with Per Title off) stays on its own, even when its title is on another one.")
      );
      addSwitchHelp(perTitle.el, "What Per Title does", help);
    }
    return {
      el,
      follow(newTitle) {
        if (touched || !lookup) return;
        const wave = titleWave(newTitle);
        picker.set(wave);
        perTitle.input.checked = wave !== "none" && wave !== "";
      },
      has: (purpose) => choices.some(choice => choice.key === purpose),
      set(purpose) {
        touched = true;
        picker.set(purpose);
      },
      value: () => (el.hidden || !picker.value() ? undefined : picker.value()),
      perTitle: () => !!lookup && perTitle.input.checked
    };
  }

  // Under each wavelength's button that has a max, where it stands in the days Bob's Wavelength Planning card adds up
  // ("$250.00/$300.00 · 45%/50%", orange near it and red past it: Bob Page.js waveMaxStanding). Only where his page's code
  // is loaded (Home, Snapshot, his page), and only when some wavelength has a max.
  function showWaveMaxes(group, choices) {
    if (typeof waveMaxStanding !== "function" || typeof purposeTotals !== "function" || typeof waveMaxes !== "function" || Object.keys(waveMaxes()).length === 0) return;
    try {
      const range = purposeRangeOf({ waveDays: waveDaysOf("bob") });
      const totals = purposeTotals(range.from, range.to);
      const sum = totals.slices.reduce((all, slice) => all + slice.total, 0);
      choices.forEach((choice, at) => {
        const button = group.children[at];
        const standing = waveMaxStanding(choice.key, totals.slices.find(slice => slice.key === choice.key)?.total ?? 0, sum);
        if (!button || !standing.max) return;
        const words = [standing.max.amount ? standing.amount : "", standing.max.percent ? standing.share : ""].filter(Boolean).join(" · ");
        button.classList.add("hasWaveMax");
        if (standing.level) button.classList.add(standing.level);
        button.append(element("span", "waveMaxFigure", words));
        button.setAttribute("aria-label", `${choice.label}: ${standing.words}, from ${showDate(range.from)} to ${showDate(range.to)}`);
      });
    } catch (error) {
      console.error("A wavelength's max couldn't be shown:", error);
    }
  }

  // Business Mode's Owner: who a Contribution or Distribution is for (see BUSINESS_TYPES in Process Budget.js), in every
  // form that makes or changes an entry while Business Mode is on. It shows for those two types only, and only with more
  // than one owner (with one, it's theirs; with none, it says to add them). Like a wavelength, it's the title's, so it
  // starts on the title's owner (or the first) and follows the title as it's typed, until one is picked. The form's type
  // comes from linkBusinessType (setType). value(): the category its title goes in, "assets" or an owner's, for Business
  // Mode's types; "none" when a type picked by hand takes a title out of Assets or an owner's (every entry with that
  // title goes with it, since the category is the title's); undefined otherwise (its category stays as it is), and
  // while Business Mode is off. problem(): what's missing before it can be saved, or "".
  function businessField({ title = "" } = {}) {
    const shown = typeof businessOn === "function" && businessOn();
    const owners = shown ? businessCategories().filter(category => category.id.startsWith("owner:")) : [];
    let current = String(title ?? "");
    let type = null;
    let changed = false;
    let touched = false;
    let titleHook = null;
    const ownerOf = (text) => (owners.some(owner => owner.id === businessOf(text)) ? businessOf(text) : null);
    const select = element("select", "selectInput businessPick");
    noTranslate(select); // (Owners' names)
    select.append(...owners.map(owner => new Option(owner.name, owner.id)));
    if (owners.length > 0) select.value = ownerOf(current) || owners[0].id;
    select.addEventListener("change", () => { touched = true; });
    const el = field("Owner", select, { hint: "Who put it in, or took it out." });
    const note = element("p", "panelHint businessNote", "Add the business's owners on the Business page (in the Menu) first, then pick this type.");
    el.append(note);
    const forOwner = () => type === "contribution" || type === "distribution";
    const show = () => {
      el.hidden = !shown || !forOwner() || owners.length === 1;
      select.hidden = owners.length === 0;
      note.hidden = owners.length > 0;
    };
    show();
    return {
      el,
      shown,
      // The type the form has picked (a business type's key, or null), by hand or (start) as it opens
      setType(key, { start = false } = {}) {
        type = key || null;
        if (!start) changed = true;
        show();
      },
      onTitle(hook) {
        titleHook = hook;
      },
      follow(newTitle) {
        current = String(newTitle ?? "");
        if (shown && !touched && ownerOf(current)) select.value = ownerOf(current);
        if (shown && titleHook) titleHook(current);
      },
      // An owner's category picked (Add To Recurring's, from the entry it came from), as if picked here
      set(category) {
        if (!shown || !owners.some(owner => owner.id === category)) return;
        select.value = category;
        touched = true;
      },
      problem: () => (shown && forOwner() && owners.length === 0 ? "Add the business's owners on the Business page (in the Menu) first." : ""),
      value() {
        if (!shown) return undefined;
        if (type === "asset") return "assets";
        if (forOwner()) return owners.length > 0 ? select.value : undefined;
        const kept = businessOf(current);
        return changed && (kept === "assets" || kept.startsWith("owner:")) ? "none" : undefined;
      }
    };
  }

  // An entry's note (see ENTRY NOTES in Process Budget.js), as long as it needs to be: the very last thing in its form,
  // under the form's buttons, a button that shows or hides it, with the note right under it (so the button stays put as
  // it opens and closes). It starts closed, and the button says whether there's one. maxLength: 0 for none (the Quick
  // Entry page has one). value(): the note ("" for none).
  let noteCount = 0;
  function noteField({ note = "", maxLength = 0 } = {}) {
    const el = element("div", "noteField");
    const button = element("button", "budgetButton noteToggle");
    button.type = "button";
    const box = element("textarea", "noteBox");
    box.id = `entryNote${++noteCount}`;
    box.value = note;
    box.rows = 5;
    box.placeholder = "Anything to remember about it";
    box.setAttribute("aria-label", "Note");
    if (maxLength) box.maxLength = maxLength;
    box.hidden = true;
    button.setAttribute("aria-controls", box.id);
    const show = () => {
      button.textContent = !box.hidden ? "Hide Note ▴" : box.value.trim() ? "Show Note ▾" : "Add A Note ▾";
      button.setAttribute("aria-expanded", String(!box.hidden));
    };
    button.addEventListener("click", () => {
      box.hidden = !box.hidden;
      show();
      if (!box.hidden && window.matchMedia("(pointer: fine)").matches) box.focus();
    });
    show();
    el.append(button, box);
    return {
      el,
      input: box,
      value: () => box.value,
      set(text) {
        box.value = String(text ?? "");
        show();
      }
    };
  }

  // A list of titles, one per line, each with its own buttons (like All / Costs / Gains) and an ×.
  // The tracker's aliases and the search bar use it. A comma starts the next line (so a pasted list
  // splits up), and Enter adds a line. Only the buttons pick what a line finds: a title is kept as it's
  // typed, so one like "Disney+" stays a title.
  //   items: [{ title, mode, exact }]. options: [{ key, label }] (the first is the default for new lines).
  //   placeholder and suggestions (a datalist id) can be functions of the line's mode. onEnterEmpty: runs
  //   when Enter is pressed on an empty line. exact: each line gets an Exact switch beside its box (Search: off
  //   finds titles with the words in them, on only the title itself), except for the modes in noExact.
  //   help: { label, content }, a tiny ? before the first line's buttons that shows (or hides) what they do, in a box
  //   that goes wherever the caller puts it (helpBox)
  // Returns { el (the lines, the help box, and the add button), lines, helpBox (or null), addButton, items():
  // [{ title, mode, exact }] for every line, blank ones too }
  function termList({ items = [], options, label, lineLabel, addLabel, placeholder = "", suggestions = null, onEnterEmpty = null, exact = false, noExact = [], help = null }) {
    const list = element("div", "termList");
    list.setAttribute("role", "group");
    list.setAttribute("aria-label", label);
    const lines = [];
    const defaultMode = options[0].key;
    const forMode = (setting, mode) => (typeof setting === "function" ? setting(mode) : setting);
    const tidy = (text) => String(text ?? "").replace(/\s+/g, " ").trim();

    // The explanation the ? shows (every line has one, but only the first line's shows: see .termHelpButton)
    const helpBox = help ? element("div", "fieldHelp termHelp") : null;
    const helpButtons = [];
    if (helpBox) {
      helpBox.id = `fieldHelp${++fieldHelpCount}`;
      helpBox.hidden = true;
      helpBox.appendChild(help.content);
    }
    const helpButton = () => {
      const button = element("button", "fieldHelpButton termHelpButton", "?");
      button.type = "button";
      button.title = help.label;
      button.setAttribute("aria-label", help.label);
      button.setAttribute("aria-controls", helpBox.id);
      button.setAttribute("aria-expanded", String(!helpBox.hidden));
      button.addEventListener("click", () => {
        helpBox.hidden = !helpBox.hidden;
        helpButtons.forEach(each => each.setAttribute("aria-expanded", String(!helpBox.hidden)));
      });
      helpButtons.push(button);
      return button;
    };

    // A line goes after the line `after`, or at the end
    function addLine(item = { title: "", mode: defaultMode, exact: false }, after = null) {
      const row = element("div", "termRow");
      const input = element("input", "termInput");
      input.type = "text";
      input.value = item.title;
      input.setAttribute("aria-label", lineLabel);
      const modes = segmented(options, item.mode, (mode) => showMode(mode));
      modes.el.setAttribute("aria-label", `${lineLabel}: find`);
      const remove = element("button", "panelClose termRemove", "×");
      remove.type = "button";
      remove.setAttribute("aria-label", `Remove ${lineLabel.toLowerCase()}`);
      // The buttons and × stay together, × right after the last button, when the line wraps (and the ? before them)
      const controls = element("div", "termControls");
      controls.append(...(helpBox ? [helpButton()] : []), modes.el, remove);
      const exactSwitch = exact ? checkboxField({ label: "Exact", checked: !!item.exact }) : null;
      if (exactSwitch) {
        exactSwitch.el.classList.add("termExact");
        exactSwitch.input.setAttribute("aria-label", `${lineLabel}: exact match`);
        exactSwitch.el.title = "On: only this exact title. Off: any title with these words in it.";
      }
      row.append(input, ...(exactSwitch ? [exactSwitch.el] : []), controls);

      // Placeholder and suggestions for the line's button (the search bar's Tracker suggests rows), and its Exact
      // switch only where it means something
      function showMode(mode) {
        input.placeholder = forMode(placeholder, mode);
        const listId = suggestions ? suggestions(mode) : null;
        if (listId) input.setAttribute("list", listId);
        else input.removeAttribute("list");
        if (exactSwitch) exactSwitch.el.hidden = noExact.includes(mode);
      }
      showMode(item.mode);

      const line = { input, modes, exactSwitch };
      if (after) {
        lines.splice(lines.indexOf(after) + 1, 0, line);
        after.input.closest(".termRow").after(row);
      } else {
        lines.push(line);
        list.appendChild(row);
      }

      input.addEventListener("input", () => {
        if (!input.value.includes(",")) return;
        const [first, ...rest] = input.value.split(",");
        if (!input.value.replace(/,/g, "").trim()) {
          input.value = ""; // Just commas: nothing to split
          return;
        }
        input.value = first.trim();
        let last = line;
        rest.forEach((piece, i) => {
          if (!piece.trim() && i < rest.length - 1) return; // ",," leaves no empty line
          last = addLine({ title: tidy(piece), mode: defaultMode }, last);
        });
        last.input.focus();
        last.input.setSelectionRange(last.input.value.length, last.input.value.length);
      });

      // Enter starts the next line instead of sending the form
      input.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" || event.isComposing) return;
        event.preventDefault();
        if (!input.value.trim()) {
          if (onEnterEmpty) onEnterEmpty();
          return;
        }
        const next = lines[lines.indexOf(line) + 1];
        (next && !next.input.value.trim() ? next : addLine(undefined, line)).input.focus();
      });

      remove.addEventListener("click", () => {
        lines.splice(lines.indexOf(line), 1);
        row.remove();
        const helpAt = helpButtons.indexOf(controls.querySelector(".termHelpButton"));
        if (helpAt >= 0) helpButtons.splice(helpAt, 1);
        if (lines.length === 0) addLine();
        addButton.focus();
      });
      return line;
    }

    const addButton = element("button", "budgetButton termAdd", addLabel);
    addButton.type = "button";
    addButton.addEventListener("click", () => {
      (lines.find(line => !line.input.value.trim()) || addLine()).input.focus();
    });

    for (const item of items) addLine(item);
    if (lines.length === 0) addLine();

    const el = element("div", "termField");
    el.append(list, ...(helpBox ? [helpBox] : []), addButton);
    return {
      el,
      lines: list,
      helpBox,
      addButton,
      items: () => lines.map(line => ({ title: tidy(line.input.value), mode: line.modes.value(), exact: !!line.exactSwitch?.value() }))
    };
  }

  // Tracker row aliases: one entry title per line, each counting All of its amounts, only Costs, or
  // only Gains.
  // aliases: [{ title, count }]. value(): [{ title, count }] (blank lines left out)
  const ALIAS_COUNTS = [{ key: "all", label: "All" }, { key: "costs", label: "Costs" }, { key: "gains", label: "Gains" }];

  function aliasField({ aliases = [], hint = "Entry titles this row counts. All counts every amount, Costs only costs, and Gains only gains." } = {}) {
    const terms = termList({
      items: aliases.map(alias => ({ title: alias.title, mode: alias.count })),
      options: ALIAS_COUNTS,
      label: "Aliases",
      lineLabel: "Alias",
      addLabel: "+ Add Alias",
      placeholder: "Entry title"
    });
    return {
      el: field("Aliases", terms.el, { optional: true, hint }),
      value: () => terms.items()
        .filter(item => cleanString(item.title))
        .map(item => ({ title: item.title, count: item.mode }))
    };
  }

  // Pill buttons where exactly one is chosen
  function segmented(options, value, onChange) {
    const group = element("div", "segmented");
    group.setAttribute("role", "radiogroup");
    let current = value;
    const buttons = options.map(option => {
      const button = element("button", "budgetButton", option.label);
      button.type = "button";
      button.setAttribute("role", "radio");
      if (option.name) button.setAttribute("aria-label", option.name); // (What a screen reader says for a symbol)
      button.addEventListener("click", () => {
        set(option.key);
        if (onChange) onChange(option.key);
      });
      group.appendChild(button);
      return [option.key, button];
    });
    // Pick one (without running onChange)
    function set(key) {
      current = key;
      for (const [optionKey, button] of buttons) button.setAttribute("aria-checked", String(optionKey === key));
    }
    set(value);
    return { el: group, value: () => current, set };
  }

  // The New Entry form's fields: title, amount (cost or gain: with an Equity account, it can be a % of it), date, optional
  // refraction type, for Hidden or Transfer the Equity account it moves money into or out of (accounts: [{ name, balance,
  // max }], or names), Placeholder (for a day from today on), and its Wavelength (purposes: whether to ask, see
  // purposeField; purposeLookup: null where there's no budget to look in, with the wavelengths passed in). The calendar's
  // New Entry panel and the Quick Budget page share it, so they always match. autoType(title, day): the type Auto comes to
  // for a title on a day ("❗️", "✖️", or "⭕️", a promise of one, or null when it can't tell), shown on Auto's button and
  // asked again as the title and date change (null: Auto's button just says Auto). Its note (noteEl, see noteField) goes
  // under the form's buttons. noteMax: the longest a note can be (0 for no limit). read(): { entry: { title, amount, date,
  // sprite, placeholder, purpose, note } } when it's filled in right, otherwise
  //   { error }. The title carries the Equity account picked: "Title → Account" (or just the account's name when no title
  //   is typed).
  // values(): what's in it now, filled in or not: { title, amount (signed, null when blank, NaN when
  //   unreadable), sprite ("" for Auto), account ("" for none), date (null when blank, undefined when it isn't a day),
  //   placeholder, purpose, note }
  // fill({ title, amount, sprite, account, placeholder, purpose, note }): puts these in, leaving the fields they don't
  //   have as they are (the Quick Budget page's prisms). dateEl and purposeEl: those fields, for a form that doesn't need
  //   them.
  // setAccounts(accounts): new balances for the Equity account list (the Quick Budget page's, after an Undo or Redo)
  // showAuto(): what Auto comes to, asked again (once the entries it goes by may have changed)
  function newEntryFields({ date = today, accounts = [], purposes = bobCardOn("purposes"), purposeLookup = purposeOf, wavelengths = null, noteMax = 0, autoType = null } = {}) {
    const title = textField({ label: "Title", placeholder: "Coffee, paycheck, gas...", maxLength: MAX_TITLE });
    const amount = amountField();
    const dateInput = dateField({ label: "Date", date });
    const account = accountField({ accounts, amount, type: () => refraction.value() });
    const refraction = refractionField({ business: true, onChange: (key) => { account.setVisible(isAccountType(key)); followTitle(); } });
    const placeholder = placeholderField();
    const reminder = reminderField();
    const purpose = purposeField({ shown: purposes, lookup: purposeLookup, wavelengths });
    const business = businessField();
    linkBusinessType({ refraction, business, amount, follow: true });
    const note = noteField({ maxLength: noteMax });
    // (The placeholder and reminder follow the day picked: one from today on can be a placeholder, and one after today
    // can have a reminder)
    const showPlaceholder = () => {
      const picked = dateInput.value() ?? date;
      placeholder.setDate(picked);
      reminder.setDate(picked);
    };
    dateInput.input.addEventListener("input", showPlaceholder);
    dateInput.input.addEventListener("change", showPlaceholder);
    showPlaceholder();
    // The purpose shown is the title's (one with no title of its own goes by its account's name)
    const followTitle = () => {
      purpose.follow(withAccount(title.value(), account.value(), account.from()));
      business.follow(withAccount(title.value(), account.value(), account.from()));
    };
    title.input.addEventListener("input", followTitle);
    account.el.addEventListener("pick", followTitle);
    // What Auto comes to for the title and day filled in (the title alone: with Auto picked, no Equity account is), the
    // newest answer shown
    let autoAsked = 0;
    const showAuto = () => {
      if (!autoType) return;
      const asked = ++autoAsked;
      const picked = dateInput.value();
      const answer = picked === undefined ? null : autoType(title.value(), picked || date);
      Promise.resolve(answer).then((sprite) => {
        if (asked === autoAsked) refraction.autoAs(sprite);
      }, () => {
        if (asked === autoAsked) refraction.autoAs(null);
      });
    };
    title.input.addEventListener("input", showAuto);
    dateInput.input.addEventListener("input", showAuto);
    dateInput.input.addEventListener("change", showAuto);
    showAuto();
    return {
      els: [title.el, amount.el, dateInput.el, refraction.el, account.el, placeholder.el, reminder.el, purpose.el, business.el],
      showAuto,
      dateEl: dateInput.el,
      purposeEl: purpose.el,
      noteEl: note.el,
      inputs: { title: title.input, amount: amount.input },
      values: () => ({ title: title.value(), amount: amount.value(), percent: amount.isPercent() ? amount.percent() : null, sprite: refraction.value(), account: account.value(), from: account.from(), date: dateInput.value(), placeholder: placeholder.value(), until: placeholder.until(), reminder: reminder.value(), purpose: purpose.value(), purposePerTitle: purpose.perTitle(), business: business.value(), note: note.value() }),
      setAccounts: account.setAccounts,
      fill({ title: newTitle = "", amount: newAmount = null, percent = null, sprite = "", account: newAccount = "", from: newFrom = "", placeholder: newPlaceholder = false, until: newUntil = null, reminder: newReminder, purpose: newPurpose, note: newNote } = {}) {
        if (newTitle) title.input.value = newTitle;
        if (typeof newAmount === "number" && Number.isFinite(newAmount)) {
          amount.input.value = Math.round(newAmount * 100) !== 0 ? Math.abs(newAmount).toFixed(2) : "";
          amount.setSign(newAmount > 0 ? 1 : -1);
        }
        if (sprite) refraction.set(sprite);
        if (newAccount) account.pick(newAccount);
        if (newFrom) account.pickFrom(newFrom);
        if (newPlaceholder) placeholder.set(true, newUntil);
        if (Number.isInteger(newReminder) || Array.isArray(newReminder)) reminder.set(newReminder);
        title.input.dispatchEvent(new Event("input", { bubbles: true }));
        account.setVisible(isAccountType(refraction.value())); // Shown for Hidden or Transfer
        if (typeof percent === "number" && percent !== 0) amount.setPercent(percent);
        if (purpose.has(newPurpose)) purpose.set(newPurpose);
        if (typeof newNote === "string") note.set(newNote);
      },
      read() {
        if (hasTitleArrow(title.value())) return { error: TITLE_ARROW };
        const entry = { title: withAccount(title.value(), account.value(), account.from()), amount: amount.value() ?? 0, date: dateInput.value(), sprite: refraction.value(), purpose: purpose.value(), purposePerTitle: purpose.perTitle(), business: business.value(), note: note.value() };
        if (!entry.title) return { error: "Give the entry a title." };
        if (business.problem()) return { error: business.problem() };
        if (account.from() && cleanString(account.from()) === cleanString(account.value())) return { error: SAME_ACCOUNT };
        const { percent, error } = readPercentField(amount);
        if (error) return { error };
        if (percent !== null) {
          entry.percent = percent;
          entry.amount = 0;
        }
        if (Number.isNaN(entry.amount)) return { error: "Enter an amount, like 12.50." };
        if (Math.abs(entry.amount) > MAX_AMOUNT) return { error: AMOUNT_TOO_BIG };
        if (entry.date === undefined) return { error: `That date isn't a real day. Use ${datePattern()}.` };
        entry.date = entry.date || date;
        if (percent !== null && entry.date < today) return { error: PERCENT_PAST_DAY };
        entry.placeholder = placeholder.value() && entry.date >= today;
        if (entry.placeholder) {
          const { until, error: untilError } = readPlaceholderUntil(placeholder);
          if (untilError) return { error: untilError };
          if (until) entry.until = until;
        }
        const remind = entry.date > today ? reminder.value() : null;
        if (Number.isNaN(remind)) return { error: reminderError() };
        if (remind !== null) entry.reminder = remind;
        return { entry };
      }
    };
  }

  // An entry's Copy (a budget entry's window, or a calendar entry's): a small window over it asks for the day to copy it to,
  // then copy(date) makes the copy ({ ok, message }), and both windows close. hint: what the copy is, in words.
  function openCopyTo(origin, { hint, copy }) {
    openPanel({
      origin,
      size: "small",
      stacked: true,
      title: "Copy To Another Day",
      build(form, panel) {
        const day = dateField({ label: "Copy to" });
        form.append(element("p", "panelHint", hint), day.el, buttonRow([
          { label: "Copy", kind: "primary", type: "submit" },
          { label: "Cancel", onClick: () => panel.close() }
        ]));
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          panel.setError("");
          const picked = day.value();
          if (picked === null) return panel.setError("Pick the day to copy it to.");
          if (picked === undefined) return panel.setError(`That date isn't a real day. Use ${datePattern()}.`);
          panel.setBusy(true);
          const result = await copy(picked);
          panel.setBusy(false);
          if (!result.ok) return panel.setError(result.message || "Couldn't copy it. Please try again.");
          closeAllPanels();
          warnIfUnsaved(result);
          showToast(`Copied to ${showDay(picked)}.`);
        });
      }
    });
  }

  // An entry's Move (its quick menu's): a small window asks for the day to move it to (and, for a repeating calendar entry,
  // scope: the segmented Just this day or Every time, which move(date) reads), then move(date) moves it ({ ok, message }),
  // and both windows close. hint: what moving it does, in words. date: the day it's on, where the picker starts (Move on
  // that day just closes). past: the day it's on is before today, which asks first (confirmPastMove).
  function openMoveTo(origin, { hint, move, date = null, scope = null, past = false }) {
    openPanel({
      origin,
      size: "small",
      stacked: true,
      title: "Move To Another Day",
      build(form, panel) {
        const day = dateField({ label: "Move to", date });
        form.append(element("p", "panelHint", hint), ...(scope ? [scope] : []), day.el, buttonRow([
          { label: "Move", kind: "primary", type: "submit" },
          { label: "Cancel", onClick: () => panel.close() }
        ]));
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          panel.setError("");
          const picked = day.value();
          if (picked === null) return panel.setError("Pick the day to move it to.");
          if (picked === undefined) return panel.setError(`That date isn't a real day. Use ${datePattern()}.`);
          if (date && picked.getTime() === date.getTime()) return closeAllPanels();
          const go = async () => {
            panel.setBusy(true);
            const result = await move(picked);
            panel.setBusy(false);
            if (!result.ok) return panel.setError(result.message || "Couldn't move it. Please try again.");
            closeAllPanels();
            warnIfUnsaved(result);
            showToast(`Moved to ${showDay(picked)}.`);
          };
          if (past) confirmPastMove(form.querySelector('button[type="submit"]'), go);
          else go();
        });
      }
    });
  }

  // A budget entry's Copy (its window's, and its quick menu's): the entry as it's saved (its title, type, Equity account,
  // amount or %, placeholder, note, and its own wavelength) goes on another day too, adding into an entry with its title
  // and type there (which keeps its own wavelength, when it has one). A % one copied to a day before today is what it comes
  // to, and a placeholder copied there is an ordinary entry (see PLACEHOLDERS in Process Budget.js).
  function copyBudgetEntry(origin, line, date) {
    const parts = getParts(line);
    const refraction = getSpecialType(parts[0]);
    const title = parts.slice(2).join(" ");
    const currentPercent = percentOf(parts[0]);
    const ownPurpose = noteText("purposes", entryNoteKey(date, title, refraction)) ||
      (entryMark(parts[0]) === "✔️" ? noteText("recurringPurposes", recurringNoteKey(title, parts[0])) : "");
    openCopyTo(origin, {
      hint: `A copy of ${shownLine(line)} goes on the day you pick, with its note, adding into an entry with the same title and type already there. It's a copy: changing one later doesn't change the other.`,
      copy: (target) => addCalendarEntry({
        title,
        sprite: refraction,
        amount: parseAmount(parts[1]),
        ...(currentPercent !== null && target >= today ? { percent: currentPercent } : {}),
        date: target,
        placeholder: isPlaceholder(parts[0]) && target >= today,
        note: entryNote(date, title, refraction) || undefined,
        ...(ownPurpose && !noteText("purposes", entryNoteKey(target, title, refraction)) ? { purpose: ownPurpose } : {})
      })
    });
  }

  // What asks before a Restore (see restoreOf in Process Budget.js): what comes back, and what comes off. "" for a negated
  // day, which only comes back.
  function restoreQuestion(restore, line, date) {
    if (restore.kind === "negated") return "";
    const names = restore.from.map(own => `${own.title} on ${showDay(own.date)}`).join(" and ");
    if (restore.kind === "changed") return `Restore ${names} to ${formatMoney(restore.from[0].lands.amount)}? It's ${formatMoney(parseAmount(getParts(line)[1]))} now.`;
    const off = restore.from.map(({ place }) => {
      const there = place && entryOnDay(place.clean, place.special, place.date);
      if (!there) return "";
      return place.share === null ? ` ${there.title} on ${showDay(place.date)} comes off.` : ` ${formatMoney(place.share)} comes off ${there.title} on ${showDay(place.date)}.`;
    });
    return `Restore ${names}?${off.join("")}`;
  }

  // What asks before a Negate: the day goes without it, and what it comes from stays
  function negateQuestion(line, date) {
    const parts = getParts(line);
    const from = entryMark(parts[0]) === RECURRING_MARK ? "The recurring entry stays, and so do its other days." : "The spreadsheet or calendar it comes from isn't changed.";
    return `Negate ${parts.slice(2).join(" ")} on ${showDay(date)}? ${from}`;
  }

  // Restore an entry (its line, on date), after asking. run(change) makes it ({ ok, message }): a window's submit, or by itself.
  async function restoreLine(restore, line, date, run) {
    const question = restoreQuestion(restore, line, date);
    if (question && !window.confirm(question)) return;
    const parts = getParts(line);
    const result = await run(() => restoreEntry({ title: parts.slice(2).join(" "), sprite: parts[0], date }));
    if (result.ok) showToast(`Restored ${restore.from.map(own => `${own.title} on ${showDay(own.date)}`).join(" and ")}.`);
    return result;
  }

  // Where a greyed-out day's entry is now, as it is there ({ amount, sprite, title }), or null when it was negated or is gone
  function movedEntry(own) {
    return own.place ? entryOnDay(own.place.clean, own.place.special, own.place.date) : null;
  }

  // Move for a greyed-out day's entry: from the day it's on now to another one
  function moveAgain(origin, own, there) {
    const { date, special } = own.place;
    openMoveTo(origin, {
      hint: `${there.title} moves from ${showDay(date)}, where it is now, to the day you pick, with its note and reminders. ${showDay(own.date)} is its own day: picking that puts it back.`,
      date,
      past: date < today,
      move: (to) => (to.getTime() === date.getTime() ? Promise.resolve({ ok: true })
        : (date < gridStartDate ? changeHistoryEntry : changeCalendarEntry)({ title: there.title, sprite: special, date, action: "set", amount: "", moveDate: to }))
    });
  }

  // A greyed-out entry's window: a recurring entry's own day (or a connected spreadsheet's or calendar's) that was negated,
  // moved, or made another type by itself (see WHERE A RECURRING DAY WENT in Process Budget.js). It says where its entry is
  // now, however many times that moved, with Restore, Move (from there), and Go To Recurring. restore: restoreOf's.
  function openGoneEntry(origin, line, date, restore, { lineIndex = 1, stacked = false } = {}) {
    const [own] = restore.from;
    const there = movedEntry(own);
    const fromRecurring = recurringOf(line);
    const sameDay = !!own.place && own.place.date.getTime() === date.getTime();
    const where = !own.place
      ? `Negated: ${own.title} doesn't count on this day. ${fromRecurring ? "Its recurring entry is still there, and so are its other days." : "The spreadsheet or calendar it comes from isn't changed."}`
      : !there ? `It was moved to ${showDay(own.place.date)}, and it isn't there anymore.`
      : sameDay ? `Changed to ${there.title} (${REFRACTION_NAMES.get(own.place.special)}) on this day, ${formatMoney(there.amount)}.`
      : own.place.share === null ? `Moved to ${showDay(own.place.date)}, where it's ${formatMoney(there.amount)}.`
      : `Moved to ${showDay(own.place.date)}, into the ${there.title} there (${formatMoney(own.place.share)} of its ${formatMoney(there.amount)}).`;
    const opened = openPanel({
      origin,
      size: "small",
      stacked,
      title: `${showDay(date)} Entry`,
      help: "editing",
      build(form, panel) {
        const display = renderEntryLine(line, lineIndex, date);
        display.classList.add("panelEntry");
        form.append(display, noTranslate(element("p", "panelText goneWhere", where)),
          element("p", "panelHint", `Restore puts it back on this day, ${formatMoney(own.lands.amount)}${there ? `, and takes it off ${sameDay ? "as it is now" : showDay(own.place.date)}` : ""}.`),
          buttonRow([
            { label: "Restore", kind: "primary", onClick: () => restoreLine(restore, line, date, (change) => submit(panel, change)) },
            ...(there && !sameDay ? [{ label: "Move", onClick: (event) => moveAgain(event.currentTarget, own, there) }] : []),
            ...(fromRecurring ? [{ label: "Go To Recurring", onClick: () => goToRecurring(fromRecurring) }] : []),
            { label: "Close", onClick: () => panel.close() }
          ]));
        form.addEventListener("submit", (event) => event.preventDefault()); // (Nothing to send)
      }
    });
    if (!stacked) document.dispatchEvent(new CustomEvent("entry:opened", { detail: { panel: opened, kind: "budget", date, line } }));
  }

  // A budget entry held down or right-clicked (its line as its day stores it, on date): Edit (its window, as a tap opens),
  // Move, Copy, and what takes it off its day (see entryOff in Process Budget.js): Delete, Negate for one from a recurring
  // entry, or Restore for one that was moved. A greyed-out one has Restore, and Move when it was moved. inHistory: a day in History, where the same changes keep the Equity accounts' balances.
  // stacked: its window opens over the one that's open (an account's Entries).
  function entryQuickMenu(target, line, date, { lineIndex = 1, inHistory = false, stacked = false, point = null } = {}) {
    const parts = getParts(line);
    const refraction = getSpecialType(parts[0]);
    const title = parts.slice(2).join(" ");
    const changeEntry = inHistory ? changeHistoryEntry : changeCalendarEntry;
    const name = `${capitalize(title)} on ${showDay(date)}`;
    const off = entryOff(line, date);
    // (Made by itself, with no window: it says when it couldn't be)
    const alone = async (change) => {
      const result = await change();
      if (!result.ok) showToast(result.message || "That didn't work. Please try again.", true);
      else warnIfUnsaved(result);
      return result;
    };
    const restoreItem = { label: "Restore", onClick: () => restoreLine(off.restore, line, date, alone) };
    const recurring = inHistory ? null : recurringOf(line);
    if (off.kind === "restore" && goneWords(date, line)) {
      const [own] = off.restore.from;
      const there = movedEntry(own);
      quickMenu(target, [
        restoreItem,
        ...(there && own.place.date.getTime() !== date.getTime() ? [{ label: "Move", onClick: () => moveAgain(target, own, there) }] : []),
        ...(recurring ? [{ label: "Go To Recurring", onClick: () => goToRecurring(recurring) }] : [])
      ], { label: name, point });
      return;
    }
    quickMenu(target, [
      { label: "Edit", onClick: () => openEntryOptions(target, line, date, { lineIndex, inHistory, stacked }) },
      { label: "Move", onClick: () => openMoveTo(target, {
        hint: `${shownLine(line)} moves from ${showDay(date)} to the day you pick, with its note and reminders, adding into an entry with the same title and type already there.`,
        date,
        past: date < today,
        move: (to) => (to.getTime() === date.getTime() ? Promise.resolve({ ok: true }) : changeEntry({ title, sprite: refraction, date, action: "set", amount: "", moveDate: to }))
      }) },
      { label: "Copy", onClick: () => copyBudgetEntry(target, line, date) },
      ...(recurring ? [{ label: "Go To Recurring", onClick: () => goToRecurring(recurring) }] : []),
      ...(off.restore ? [restoreItem] : []),
      ...(off.kind === "restore" ? [] : [{ label: off.kind === "negate" ? "Negate" : "Delete", danger: true, onClick: async () => {
        const negates = off.kind === "negate";
        if (!window.confirm(negates ? negateQuestion(line, date) : `Delete ${title} on ${showDay(date)}?`)) return;
        const result = await alone(() => changeEntry({ title, sprite: refraction, date, action: "delete" }));
        if (result.ok) showToast(`${negates ? "Negated" : "Deleted"} ${title} on ${showDay(date)}.`);
      } }])
    ], { label: name, point });
  }

  // =====================================================================
  // #region QUICK MENU (an entry held down, or right-clicked)
  // =====================================================================
  // A small menu where it was pressed (point: { x, y } on the screen, or under the element for the keyboard's menu key),
  // over everything: items [{ label, onClick(), danger }], each a button. The arrow keys (and Home and End) move between
  // them, Escape or a tap anywhere else closes it, and closing it without picking one puts the focus back on the element.
  // One at a time.
  let shownMenu = null; // { el, anchor, close }

  // Close the quick menu that's showing, if one is
  function closeQuickMenu() {
    if (shownMenu) shownMenu.close(false);
  }

  // Show one (see above) for anchor, the element it's about
  function quickMenu(anchor, items, { label = "Options", point = null } = {}) {
    closeQuickMenu();
    const menu = element("div", "quickMenu");
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", label);
    const buttons = items.map(item => {
      const button = element("button", `quickMenuItem${item.danger ? " danger" : ""}`, item.label);
      button.type = "button";
      button.setAttribute("role", "menuitem");
      button.tabIndex = -1;
      button.addEventListener("click", () => {
        close(true);
        item.onClick();
      });
      return button;
    });
    menu.append(...buttons);
    onScreen(menu);
    // Where it goes: at the press (in the screen layer's own pixels), kept on the screen
    const layer = window.ScreenLayer;
    const area = layer ? layer.size() : { top: 0, width: document.documentElement.clientWidth, height: window.innerHeight };
    const scale = layer ? layer.scale() : 1;
    const layerBox = layer ? layer.element.getBoundingClientRect() : { left: 0, top: 0 };
    const anchorBox = layer ? layer.rectOf(anchor) : anchor.getBoundingClientRect();
    const at = point ? { x: (point.x - layerBox.left) * scale, y: (point.y - layerBox.top) * scale } : { x: anchorBox.left, y: anchorBox.bottom };
    // (Without room under it, it goes over: its bottom at the press, or for the menu key, at the element's top)
    const over = point ? at.y : anchorBox.top;
    const margin = 8;
    menu.style.left = `${Math.max(margin, Math.min(at.x, area.width - menu.offsetWidth - margin))}px`;
    menu.style.top = `${at.y + menu.offsetHeight + margin > area.top + area.height ? Math.max(area.top + margin, over - menu.offsetHeight) : at.y}px`;

    const outside = (event) => {
      if (!menu.contains(event.target)) close(false);
    };
    const keys = (event) => {
      const at = buttons.indexOf(document.activeElement);
      const to = { ArrowDown: at + 1, ArrowRight: at + 1, ArrowUp: at - 1, ArrowLeft: at - 1, Home: 0, End: buttons.length - 1 }[event.key];
      if (event.key === "Escape") {
        // (Only the menu closes, not the zoomed day or the window under it)
        event.preventDefault();
        event.stopPropagation();
        close(false);
      } else if (event.key === "Tab") {
        close(false);
      } else if (to !== undefined) {
        event.preventDefault();
        buttons[(to + buttons.length) % buttons.length].focus();
      }
    };
    const away = () => close(false);
    // (A new width, like a phone turned sideways: a phone's toolbar sliding away only changes the height)
    const width = window.innerWidth;
    const resized = () => {
      if (window.innerWidth !== width) close(false);
    };
    function close(picked) {
      if (!shownMenu || shownMenu.el !== menu) return;
      shownMenu = null;
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", keys, true);
      window.removeEventListener("scroll", away);
      window.removeEventListener("resize", resized);
      menu.remove();
      if (!picked && anchor.isConnected) anchor.focus({ preventScroll: true });
    }
    shownMenu = { el: menu, anchor, close };
    window.BackLayers?.opened(menu, () => close(false)); // (Back closes it: Layout.js BACK)
    // (A frame later: the press that opened it isn't a tap outside it)
    requestAnimationFrame(() => {
      if (shownMenu?.el !== menu) return;
      document.addEventListener("pointerdown", outside, true);
      window.addEventListener("scroll", away, { passive: true });
      window.addEventListener("resize", resized);
    });
    // (From the whole page: after a finger's press, the focus may not be in the menu)
    window.addEventListener("keydown", keys, true);
    buttons[0]?.focus({ preventScroll: true });
  }

  const LONG_PRESS_MS = 500; // How long a finger holds an entry down before its menu opens
  const PRESS_SLOP = 10;     // Pixels it can move meanwhile (more is a swipe or a scroll)

  // Holding a finger (or a pen) down on one of root's elements matching selector, without moving, or right-clicking one
  // (or the keyboard's menu key on it) calls open(element, point) for its quick menu. The tap that ends a long press
  // doesn't also do what a tap does, however long it was (unless open returned false: it opened nothing), and a phone's own long press (its
  // contextmenu, after ours) doesn't open it twice. under(target, x, y), when given, finds an element the finger is over
  // that takes no touches itself (a line on a calendar day that isn't zoomed: dayLineUnder). A hold on one is the menu's,
  // never its card's Share (Layout.js takeHold).
  function wireQuickMenus(root, selector, open, under = null) {
    if (!root) return;
    let press = null;
    let swallowClick = 0; // (Until when, or Infinity while the finger that opened a menu is still down)
    const cancel = () => {
      if (press) clearTimeout(press.timer);
      press = null;
    };
    const heldOn = (event) => {
      const hit = event.target.closest && event.target.closest(selector);
      if (hit && root.contains(hit)) return hit;
      return under ? under(event.target, event.clientX, event.clientY) : null;
    };
    root.addEventListener("pointerdown", (event) => {
      if (event.isPrimary && swallowClick === Infinity) swallowClick = 0;
      if (event.pointerType === "mouse" || !event.isPrimary) return cancel();
      const target = heldOn(event);
      // (A finger held on a day's mark magnifies the day instead: Calendar Look.js)
      if (!target || target.classList.contains("dayMark")) return;
      cancel();
      if (typeof window.takeHold === "function") window.takeHold(event);
      const started = { target, x: event.clientX, y: event.clientY, id: event.pointerId };
      started.timer = setTimeout(() => {
        press = null;
        if (!target.isConnected || (shownMenu && shownMenu.anchor === target)) return;
        if (open(target, { x: started.x, y: started.y }) === false) return;
        swallowClick = Infinity;
        const letGo = (event) => {
          if (event.pointerId !== started.id) return;
          for (const type of ["pointerup", "pointercancel"]) window.removeEventListener(type, letGo, true);
          if (swallowClick === Infinity) swallowClick = Date.now() + 900;
        };
        for (const type of ["pointerup", "pointercancel"]) window.addEventListener(type, letGo, true);
      }, LONG_PRESS_MS);
      press = started;
    }, { passive: true });
    root.addEventListener("pointermove", (event) => {
      if (press && event.pointerId === press.id && Math.hypot(event.clientX - press.x, event.clientY - press.y) > PRESS_SLOP) cancel();
    }, { passive: true });
    for (const type of ["pointerup", "pointercancel"]) {
      root.addEventListener(type, (event) => {
        if (press && event.pointerId === press.id) cancel();
      }, { passive: true });
    }
    root.addEventListener("click", (event) => {
      if (Date.now() > swallowClick) return;
      swallowClick = 0;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
    root.addEventListener("contextmenu", (event) => {
      const target = heldOn(event);
      if (!target) return;
      event.preventDefault();
      cancel();
      if (shownMenu && shownMenu.anchor === target) return;
      // (The keyboard's menu key: no point, so it opens under the element)
      const fromKeys = event.button !== 2 && event.clientX === 0 && event.clientY === 0;
      open(target, fromKeys ? null : { x: event.clientX, y: event.clientY });
    });
  }

  const LINE_REACH = 6; // Pixels above or below a day's line a finger can be and still be on it (a fingertip is wider)

  // wireQuickMenus' under for the calendar's weeks, whose days' lines and marks take no touches (the day takes them, and a tap
  // opens it): the one matching selector that's nearest the finger, when that's within LINE_REACH and it's nearer than any
  // other (the day's date, or In Bank). A Classic day that's zoomed takes its own touches, and the buttons it shows then
  // (its view buttons and + and x) aren't lines.
  function dayLineUnder(selector) {
    return (target, x, y) => {
      const td = target.closest && target.closest("td");
      if (!td || (CLASSIC_STYLE && td.classList.contains("is-editing"))) return null;
      let nearest = null;
      let gap = LINE_REACH + 1;
      for (const line of td.querySelectorAll(".cell-content > :not(.dayMarks, .cell-action-btn, .cellView), .dayMarks > *")) {
        const box = line.getBoundingClientRect();
        if (box.height === 0) continue;
        const away = Math.max(box.top - y, y - box.bottom, 0) + (line.classList.contains("dayMark") ? Math.max(box.left - x, x - box.right, 0) : 0);
        if (away < gap) {
          nearest = line;
          gap = away;
        }
      }
      return nearest && nearest.matches(selector) ? nearest : null;
    };
  }

  //#endregion

  // An entry's options (an entry tapped on a zoomed day on Home or History, an account's Entries, or Search's
  // results): line is the entry as its day stores it ("❗️ -$4.50 Coffee") on date. Its title (see renameEntry in Process
  // Budget.js: any entry before today, and from today on one that doesn't land by itself from a recurring entry or a
  // connected spreadsheet), its refraction type and Equity account, Set to or Add to it, Move to another day, whether it's a
  // placeholder (for a day from today on), its reminder (for a day after today), its title's Wavelength (once Bob's card
  // for it is on), what takes it off its day (see entryOff in Process Budget.js: Delete, Negate for one from a recurring
  // entry, or Restore for one that was moved), Copy (to another day, as it is), and its note (under the buttons). A
  // greyed-out one has a window of its own (openGoneEntry). Changing its type or account
  // takes it off as it is and puts it on as the new one,
  // adding into an entry already on that day with the same title and type (changeEntryKind). One that lands
  // by itself on a day after the calendar (Search's, which isn't in the budget yet) goes into Upcoming for that day once
  // it's changed, the way a changed day on the calendar does. inHistory: a day in History, where the same changes keep
  // the Equity accounts' balances (see changeHistoryEntry). Moving an entry off a day before today asks first (confirmPastMove),
  // stacked: it opens over the panel that's open (an account's Entries), which comes back when it closes. The panel
  // shows the whole entry, however long its title.
  function openEntryOptions(origin, line, date, { lineIndex = 1, inHistory = false, stacked = false } = {}) {
    const parts = getParts(line);
    const refraction = getSpecialType(parts[0]);
    const wasPlaceholder = isPlaceholder(parts[0]);
    const currentAmount = parseAmount(parts[1]);
    const currentPercent = percentOf(parts[0]); // A % entry's (see PERCENT_MARK)
    const title = parts.slice(2).join(" ");
    const changeEntry = inHistory ? changeHistoryEntry : changeCalendarEntry;
    const changeKind = inHistory ? changeHistoryEntry : changeEntryKind;
    const renamable = canRenameEntry(parts[0], date);
    // (One from a recurring entry: a change here is for this day, and Go To Recurring changes every day it lands on)
    const fromRecurring = inHistory ? null : recurringOf(line);
    const off = entryOff(line, date);
    const offLabel = { restore: "Restore", negate: "Negate", delete: "Delete" }[off.kind];
    if (off.kind === "restore" && goneWords(date, line)) return openGoneEntry(origin, line, date, off.restore, { lineIndex, stacked });

    const opened = openPanel({
      origin,
      size: "small",
      stacked,
      title: `${inHistory ? showDate(date) : showDay(date)} Entry`,
      help: "editing",
      build(form, panel) {
        const display = renderEntryLine(line, lineIndex, date);
        display.classList.add("panelEntry");
        // An entry for an Equity account changes it: a Transfer by the opposite amount, a Hidden entry by its own (and a
        // Transfer from another Equity account changes that one by its amount, and In Bank not at all)
        const account = linkedAccount(parts[0], title);
        const source = account ? fromAccount(parts[0], title) : null;
        const accountNote = !account ? null : element("p", "panelHint", source
          ? `${account.name} (Equity) gets the opposite of this entry's amount, and ${source.name} gets its amount, since the money moves between them. In Bank doesn't change.`
          : refraction === "⭕️"
            ? `${account.name} (Equity) gets the opposite of this entry's amount, since the money moves between it and In Bank.`
            : `${account.name} (Equity) changes by this entry's amount, and In Bank doesn't.`);
        // What a change here does to In Bank (see IN BANK AND THE LAST CATCHUP in Process Budget.js)
        const catchupDay = date < today ? lastCatchupDay() : null;
        const heldByCatchup = !!catchupDay && date <= catchupDay;
        const accountsStay = inHistory ? " Your Equity accounts' balances today stay as they are." : "";
        const historyNote = heldByCatchup
          ? element("p", "panelHint", `Your last Catchup is on ${showDate(catchupDay)}, so a change on this day doesn't change In Bank.${accountsStay} The tracker and Search count the change.`)
          : inHistory
            ? element("p", "panelHint", `${catchupDay ? `This day is after your last Catchup (${showDate(catchupDay)})` : "You don't have a Catchup entry yet"}, so a change on this day changes In Bank from this day on.${accountsStay} The tracker and Search count the change.`)
            : null;

        let mode = "set";
        const amount = amountField({ label: "Amount", amount: currentAmount, percent: currentPercent, allowPercent: !inHistory && date >= today });
        const modeToggle = segmented(
          [{ key: "set", label: "Set to" }, { key: "add", label: "Add to it" }],
          "set",
          (key) => {
            mode = key;
            amount.input.value = key === "set" && Math.round(currentAmount * 100) !== 0 ? Math.abs(currentAmount).toFixed(2) : "";
            amount.setSign(key === "set" && currentAmount > 0 ? 1 : -1);
            amount.setPercent(key === "set" ? currentPercent : null);
          }
        );
        const moveTo = inHistory
          ? dateField({ label: "Move to", date, optional: true, min: oldestHistoryDay(), hint: "Any day from History's first on, even one still to come: type it, or use the calendar button to pick one." })
          : dateField({ label: "Move to", date, optional: true });

        // Its title of its own (the Equity account stays after it), where it can change
        const { title: ownTitle, account: ownAccount } = splitAccount(title);
        const titleBox = renamable
          ? textField({ label: "Title", value: ownTitle, placeholder: ownAccount ? "None of its own" : "Coffee, paycheck, gas...", maxLength: MAX_TITLE })
          : null;
        if (titleBox) titleBox.input.dataset.skipFocus = "1";
        // (One that was moved here from its own day says which)
        const movedNote = off.kind !== "restore" || !off.restore.from[0].place ? null : element("p", "panelHint movedFrom",
          off.restore.from[0].place.date.getTime() === off.restore.from[0].date.getTime() ? "It was changed from its recurring entry's for this day. Restore puts that back."
            : `Moved here from ${off.restore.from.map(own => showDay(own.date)).join(" and ")}. Restore puts it back there.`);
        const titleNote = renamable ? null : element("p", "panelHint", "Its title comes from its recurring entry or connected spreadsheet, so from today on it's changed there.");

        // Its refraction type and Equity account can change too. Then it comes off as it is and goes on as the new
        // one, adding into an entry already on that day with the same title and type.
        const type = refractionField({ value: refraction, allowAuto: false, business: true, onChange: (key) => accountPicker.setVisible(isAccountType(key)) });
        const accountPicker = accountField({ accounts: otherAccounts(), amount, type: () => type.value(), account: account ? account.name : "", from: source ? source.name : "" });
        accountPicker.setVisible(isAccountType(refraction));
        const startAccount = accountPicker.value();
        const startFrom = accountPicker.from();
        // A placeholder (for a day from today on, and one that's a placeholder already, kept past its day): it follows Move
        // to's day. Its last day shows under it when one was picked.
        const ends = placeholderEnds(parts[0], date);
        const startUntil = ends && ends.getTime() !== date.getTime() ? ends : null;
        const placeholder = placeholderField({ checked: wasPlaceholder, until: startUntil, keepShown: wasPlaceholder });
        // Its reminder (for a day after today, see ENTRY REMINDERS): it follows Move to's day too
        const currentReminder = inHistory ? null : entryReminder(date, title, refraction);
        const reminder = reminderField({ days: currentReminder });
        // (Its recurring entry's reminders come for this day too, wherever it's moved to, unless it has its own)
        const givenReminder = fromRecurring && !currentReminder && date > today ? recurringReminder(title, parts[0]) : null;
        const givenNote = Array.isArray(givenReminder) ? element("p", "panelHint givenReminder", `Its recurring entry already reminds you: ${reminderWords(givenReminder)}. Reminders set here take their place for this day.`) : null;
        const showPlaceholder = () => {
          const move = moveTo.value();
          const target = move instanceof Date ? move : date;
          placeholder.setDate(target);
          reminder.setDate(target);
          if (inHistory && !wasPlaceholder && target < today) placeholder.el.hidden = true;
        };
        moveTo.input.addEventListener("input", showPlaceholder);
        moveTo.input.addEventListener("change", showPlaceholder);
        showPlaceholder();
        // Its Wavelength (once Bob's card for it is on): its title's, following a new title as it's typed
        // (Its own wavelength, or the recurring entry's own on a day it landed on)
        const ownPurpose = noteText("purposes", entryNoteKey(date, title, refraction)) ||
          (entryMark(parts[0]) === "✔️" ? noteText("recurringPurposes", recurringNoteKey(title, parts[0])) : "");
        const purpose = purposeField({ shown: bobCardOn("purposes"), title, own: ownPurpose });
        const startPurpose = entryWavelength(date, title, parts[0]);
        const business = businessField({ title });
        linkBusinessType({ refraction: type, business, amount, start: businessTypeOf(parts[0], title, currentAmount) });
        const newTitleNow = () => withAccount(titleBox ? titleBox.value() : ownTitle, accountPicker.value(), accountPicker.from());
        const followTitle = () => {
          purpose.follow(newTitleNow());
          business.follow(newTitleNow());
        };
        titleBox?.input.addEventListener("input", followTitle);
        accountPicker.el.addEventListener("pick", followTitle);
        // Its note, under the buttons (it goes wherever the entry goes)
        const currentNote = entryNote(date, title, refraction);
        const note = noteField({ note: currentNote });

        form.append(display, ...[movedNote, accountNote, historyNote, titleBox?.el, titleNote].filter(Boolean), type.el, accountPicker.el, field("Change the amount", modeToggle.el), amount.el, moveTo.el, placeholder.el, reminder.el, ...(givenNote ? [givenNote] : []), purpose.el, business.el, buttonRow([
          { label: "Save", kind: "primary", type: "submit" },
          ...(fromRecurring ? [{ label: "Go To Recurring", onClick: () => goToRecurring(fromRecurring) }] : []),
          ...(off.restore ? [{ label: "Restore", onClick: () => restoreLine(off.restore, line, date, (change) => submit(panel, change)) }] : []),
          ...(off.kind === "restore" ? [] : [{ label: offLabel, kind: "danger", onClick: deleteEntry }]),
          { label: "Copy", onClick: (event) => copyEntry(event.currentTarget) },
          { label: "Cancel", onClick: () => panel.close() }
        ]), note.el);

        form.addEventListener("submit", (event) => {
          event.preventDefault();
          const newOwn = titleBox ? titleBox.value() : ownTitle;
          if (hasTitleArrow(newOwn)) return panel.setError(TITLE_ARROW);
          const renamed = newOwn !== ownTitle;
          const { percent: newPercent, error: percentError } = readPercentField(amount);
          if (percentError) return panel.setError(percentError);
          const newAmount = newPercent !== null ? 0 : amount.value() ?? 0; // A blank box is 0 (Set to 0, or nothing added)
          const move = moveTo.value();
          if (Number.isNaN(newAmount)) return panel.setError("Enter an amount, like 12.50.");
          if (Math.abs(newAmount) > MAX_AMOUNT) return panel.setError(AMOUNT_TOO_BIG);
          if (move === undefined) return panel.setError(`That date isn't a real day. Use ${datePattern()}.`);
          if (newPercent !== null && (move instanceof Date ? move : date) < today) return panel.setError(PERCENT_PAST_DAY);
          // (Left as it is when the switch isn't there: a day before today never has one, unless it was kept past its day)
          const newPlaceholder = placeholder.el.hidden ? undefined : placeholder.value();
          // Its last day, when that changed (a Date, or null for its own day)
          let newUntil;
          if (newPlaceholder) {
            const { until, error: untilError } = readPlaceholderUntil(placeholder);
            if (untilError) return panel.setError(untilError);
            if ((until ? until.getTime() : null) !== (startUntil ? startUntil.getTime() : null)) newUntil = until;
          }
          const newPurpose = purpose.value();
          const newPerTitle = purpose.perTitle();
          if (business.problem()) return panel.setError(business.problem());
          const newBusiness = business.value();
          // (Left out when it didn't change, so the entry keeps its own wherever it goes)
          const newNote = note.value() !== currentNote ? note.value() : undefined;
          // (Hidden for a day that isn't after today: one it had goes, see followEntryNote)
          const pickedReminder = reminder.value();
          if (Number.isNaN(pickedReminder)) return panel.setError(reminderError());
          const newReminder = JSON.stringify(pickedReminder) !== JSON.stringify(currentReminder) ? pickedReminder : undefined;

          const newSprite = type.value();
          const newAccount = accountPicker.value();
          const newFrom = accountPicker.from();
          if (newFrom && cleanString(newFrom) === cleanString(newAccount)) return panel.setError(SAME_ACCOUNT);
          if (newSprite !== refraction || newAccount !== startAccount || newFrom !== startFrom) {
            if (newPercent !== null && mode === "add") return panel.setError("To add a percent to it, save its new type or account first.");
            const total = mode === "set" ? newAmount : currentAmount + newAmount;
            if (Math.abs(total) > MAX_AMOUNT) return panel.setError(AMOUNT_TOO_BIG);
            const newTitle = withAccount(newOwn, newAccount, newFrom);
            // "→ Savings" has no title of its own, so it can't leave its account without one
            if (!newTitle) return panel.setError(titleBox ? "Give the entry a title, or keep its Equity account." : `This entry has no title of its own, so it needs an Equity account. To take it off, tap ${offLabel}.`);
            const kind = { title, sprite: refraction, date, newTitle, newSprite, amount: total, percent: newPercent, placeholder: newPlaceholder, ...(newUntil !== undefined ? { until: newUntil } : {}), purpose: newPurpose, purposePerTitle: newPerTitle, business: newBusiness, note: newNote, reminder: newReminder };
            if (move && move.getTime() !== date.getTime()) kind.moveDate = move;
            return send(kind, () => changeKind(kind));
          }

          const change = { title, sprite: refraction, date, action: "set", amount: "", placeholder: newPlaceholder, purpose: newPurpose, purposePerTitle: newPerTitle, business: newBusiness, note: newNote, reminder: newReminder };
          // (A % entry set to dollars becomes a plain amount, even the same one)
          const amountChanged = mode === "set"
            ? (newPercent !== null ? newPercent !== currentPercent : newAmount !== currentAmount || (currentPercent !== null && amount.percentShown()))
            : (newPercent !== null || newAmount !== 0);
          if (amountChanged) {
            const signed = newPercent ?? newAmount;
            change.action = mode === "set" ? "set" : (signed > 0 ? "add" : "subtract");
            change.amount = newPercent !== null ? "" : mode === "set" ? String(newAmount) : String(Math.abs(newAmount));
            change.percent = newPercent;
          }
          if (move && move.getTime() !== date.getTime()) change.moveDate = move;
          if (newUntil !== undefined) change.until = newUntil;
          const placeholderChanged = (newPlaceholder !== undefined && newPlaceholder !== wasPlaceholder) || newUntil !== undefined;
          if (renamed) {
            if (!withAccount(newOwn, ownAccount)) return panel.setError("Give the entry a title.");
            change.renameTo = newOwn;
          }
          if (!renamed && !amountChanged && !change.moveDate && !placeholderChanged) {
            // Only its title's purpose, its note, or its reminder changed, or nothing did
            const purposeChanged = newPurpose !== undefined && (newPurpose !== startPurpose || newPerTitle !== (!ownPurpose && purposeOf(title) !== "none"));
            const businessChanged = newBusiness !== undefined && newBusiness !== businessOf(title);
            if (purposeChanged || businessChanged || newNote !== undefined || newReminder !== undefined) {
              return submit(panel, () => saveEntryExtras(date, title, refraction, { purpose: purposeChanged ? newPurpose : undefined, purposePerTitle: newPerTitle, business: businessChanged ? newBusiness : undefined, note: newNote, reminder: newReminder }));
            }
            return panel.close();
          }

          send(change, () => changeEntry(change));
        });

        // A change is saved, after asking first when it moves the entry off a day before today
        function send(change, work) {
          if (change.moveDate && date < today) confirmPastMove(form.querySelector('button[type="submit"]') || moveTo.input, () => submit(panel, work));
          else submit(panel, work);
        }

        // Delete, or Negate: it comes off its day (one that landed there by itself leaves a $0.00 temp, greyed out)
        function deleteEntry() {
          if (!window.confirm(off.kind === "negate" ? negateQuestion(line, date) : `Delete ${title} on ${showDay(date)}?`)) return;
          submit(panel, () => changeEntry({ title, sprite: refraction, date, action: "delete" }));
        }

        // Copy: the entry as it's saved goes on another day too (copyBudgetEntry)
        function copyEntry(button) {
          copyBudgetEntry(button, line, date);
        }
      }
    });
    // (Home gives the window ‹ and › to the entries before and after this one: Calendar Page.js)
    if (!stacked) document.dispatchEvent(new CustomEvent("entry:opened", { detail: { panel: opened, kind: "budget", date, line } }));
  }

  // An entry is about to move off a day before today: a window over the form says what happens to In Bank (its ? is on
  // Catchup entries), and Okay (only) goes on with the move
  function confirmPastMove(origin, okay) {
    openPanel({
      origin,
      size: "small",
      stacked: true,
      title: "Moving This Entry",
      help: "catchup",
      build(form, panel) {
        const note = field("In Bank", element("p", "panelText", 'The "In Bank" amount for any day before the last "Catchup" entry will not be changed.'));
        form.append(note, buttonRow([
          { label: "Okay", kind: "primary", type: "submit" },
          { label: "Cancel", onClick: () => panel.close() }
        ]));
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          panel.close();
          okay();
        });
      }
    });
  }

  // A window over the form it's opened from, to pick one of a list: New Entry's Prisms and Shards, and a meal's Recipes,
  // so all three look the same. A search box is its first line, then a button for each. items: [{ title, detail (a
  // second line, or none), color (its edge, or none), isPlaceholder (yellow), isShort (red) }]; onPick(item) runs
  // once one is tapped, after the window closes. empty: what it says with none at all. add: { label, hint, run } for a
  // button that saves one more from the form it was opened from (New Entry's Add Prism and Add Shard): run resolves to
  // { message } (said once the window closes) or { error } (said in the window).
  function openPicker({ origin, title, items, empty, onPick, add = null }) {
    return openPanel({
      origin,
      size: "small",
      stacked: !!(origin && origin.closest && origin.closest(".budgetPanel")),
      title,
      build(form, panel) {
        panel.panel.classList.add("pickerPanel");
        form.addEventListener("submit", (submitted) => submitted.preventDefault());
        const box = element("div", "recipeSearch presetPicker");
        const search = element("input", "textInput recipeSearchBox");
        search.type = "search";
        search.placeholder = `Search ${title.toLowerCase()}`;
        search.autocomplete = "off";
        search.setAttribute("aria-label", search.placeholder);
        const list = element("ul", "recipeList");
        list.setAttribute("aria-label", title);
        const none = element("p", "panelHint recipeListEmpty");
        const draw = () => {
          const words = cleanString(search.value);
          const shown = items.filter(item => !words || cleanString(`${item.title} ${item.detail || ""}`).includes(words));
          list.replaceChildren(...shown.map(item => {
            const row = element("li", `recipeItem${item.isShort ? " isShort" : ""}`);
            const pick = element("button", `recipeOpen presetOpen${item.isPlaceholder ? " isPlaceholder" : ""}`);
            pick.type = "button";
            pick.append(noTranslate(element("span", "recipeTitle", item.title)), ...(item.detail ? [element("span", "recipeDetail", item.detail)] : []));
            const color = readColor(item.color);
            row.classList.toggle("hasColor", !!color);
            if (color) {
              row.style.setProperty("--cardColor", color);
              row.style.setProperty("--cardTint", colorTint(color, 0.3));
            }
            pick.addEventListener("click", () => {
              panel.close();
              onPick(item);
            });
            row.append(pick);
            return row;
          }));
          none.hidden = shown.length > 0;
          none.textContent = items.length === 0 ? empty : `None of your ${title.toLowerCase()} has that in it.`;
        };
        search.addEventListener("input", draw);
        box.append(search, list, none);
        const adding = add ? [{ label: add.label, onClick: async () => {
          panel.setError("");
          panel.setBusy(true);
          let done;
          try {
            done = await add.run();
          } catch (error) {
            console.error(`${add.label} didn't work:`, error);
            done = { error: "That didn't work. Please try again." };
          } finally {
            panel.setBusy(false);
          }
          if (done.error) return panel.setError(done.error);
          panel.close();
          showToast(done.message);
        } }] : [];
        form.append(box, ...(add && add.hint ? [element("p", "panelHint presetAddHint", add.hint)] : []), buttonRow([...adding, { label: "Close", onClick: () => panel.close() }]));
        draw();
      }
    });
  }

  let presetsKept = null; // (New Entry's prisms and shards, once read: see presets)

  // New Entry's Prisms and Shards: the open budget's prisms and the account's shards (made on the Quick Budget and Quick
  // Calendar pages), read once a page: { prisms, shards }, or null when they can't be read
  function presets() {
    if (!presetsKept) {
      presetsKept = budgetApi("/api/quick/presets", {}).then(result => {
        if (result.ok && result.data && Array.isArray(result.data.prisms)) return result.data;
        presetsKept = null; // (Asked again next time)
        return null;
      });
    }
    return presetsKept;
  }

  // The button that opens a picker (Prisms, Shards, or Recipes), at the top of a form
  function presetButton(label, onOpen) {
    const button = element("button", "budgetButton presetPickButton", label);
    button.type = "button";
    button.setAttribute("aria-haspopup", "dialog");
    button.addEventListener("click", () => onOpen(button));
    const row = element("div", "presetPickRow");
    row.append(button);
    return row;
  }

  // One more prism or shard saved from New Entry (signed in: the API's /api/quick/presets/prism and /shard, which answer
  // with both lists, kept as presets' from then on). Resolves to { message } or { error }.
  async function addPreset(kind, made, label) {
    const result = await budgetApi(`/api/quick/presets/${kind}`, { [kind]: made });
    if (!result.ok || !result.data || !Array.isArray(result.data.prisms)) {
      return { error: result.data?.error || (result.status === 0 ? "Couldn't reach the server. Check your connection and try again." : `Couldn't save the ${kind}. Please try again.`) };
    }
    presetsKept = Promise.resolve(result.data);
    const count = result.data[`${kind}s`].length;
    Limits.near(`${kind}s`, count);
    return { message: `${kind === "prism" ? "Prism" : "Shard"} saved: ${label}.` };
  }

  // Add Prism in New Entry's Prisms: what New Entry's form has filled in or picked now (Auto counts as nothing picked), and
  // at least one thing, the way the Quick Budget page's New Prism keeps one (never its date, Wavelength, or note)
  function prismFromForm(fields) {
    const { title, amount: typedAmount, percent, sprite, account, placeholder } = fields.values();
    if (hasTitleArrow(title)) return { error: TITLE_ARROW };
    if (Number.isNaN(percent)) return { error: "Enter the percent as a number, like 3 or 12.5, or leave it blank." };
    if (percent !== null && percent !== undefined && Math.abs(percent) > MAX_PERCENT) return { error: `A percent can be up to ${MAX_PERCENT}%.` };
    const amount = percent !== null && percent !== undefined ? null : typedAmount;
    if (Number.isNaN(amount)) return { error: "Enter an amount, like 12.50, or leave it blank." };
    if (amount !== null && amount !== undefined && Math.abs(amount) > MAX_AMOUNT) return { error: AMOUNT_TOO_BIG };
    const type = sprite ? (Object.entries(QUICK_ENTRY_TYPES).find(([, mark]) => mark === sprite) || [null])[0] : null;
    const prism = { title: title || "", amount: amount ?? null, type: type === "auto" ? null : type, account: account || null, ...(placeholder ? { placeholder: true } : {}), ...(percent ? { percent } : {}) };
    if (!prism.title && prism.amount === null && !prism.percent && !prism.type && !prism.account) {
      return { error: "Fill in or pick at least one thing in New Entry first (a title, an amount, a type, or an account), then tap Add Prism." };
    }
    return { prism };
  }

  // New Entry's Prisms: tapping one puts what it keeps into the form (an account it names that's gone says so). Add Prism
  // saves what the form has now as one more.
  async function pickPrism(origin, fields) {
    const got = await presets();
    if (!got) return showToast("Couldn't read your prisms just now. Check your connection and try again.", true);
    const types = { regular: "Regular", hidden: "Hidden", transfer: "Transfer" };
    openPicker({
      origin,
      title: "Prisms",
      add: {
        label: "Add Prism",
        hint: "Add Prism keeps what New Entry has filled in now (its title, amount, type, account, and Placeholder) as a prism, here and on Quick Budget icons.",
        run: () => {
          const { prism, error } = prismFromForm(fields);
          if (error) return { error };
          if (got.prisms.length >= LIMITS.prisms) return { error: `You can have up to ${LIMITS.prisms} prisms. Delete one on a Quick Budget icon's page first.` };
          return addPreset("prism", prism, withAccount(prism.title, prism.account) || types[prism.type] || (typeof prism.percent === "number" ? `${prism.percent}%` : formatMoney(prism.amount)));
        }
      },
      empty: "No prisms yet. Fill in New Entry and tap Add Prism, or make them on a Quick Budget icon's page.",
      items: got.prisms.map(prism => ({
        prism,
        title: withAccount(prism.title, prism.account) || types[prism.type] || "A prism",
        detail: [prism.type ? types[prism.type] : "", typeof prism.percent === "number" ? `${prism.percent}%` : prism.amount === null ? "" : formatMoney(prism.amount), prism.placeholder ? "Placeholder" : ""].filter(Boolean).join(", "),
        color: prism.color,
        isPlaceholder: !!prism.placeholder
      })),
      onPick: ({ prism }) => {
        fields.fill({ title: prism.title, amount: prism.amount, percent: prism.percent ?? null, sprite: prism.type ? QUICK_ENTRY_TYPES[prism.type] : "", account: prism.account || "", placeholder: !!prism.placeholder });
        if (prism.account && !otherAccounts().some(account => cleanString(account.name) === cleanString(prism.account))) {
          showToast(`${prism.account} isn't one of your Equity accounts anymore. Pick one under Equity Account, or leave it as None.`, true);
        }
        fields.els[0]?.querySelector("input")?.focus({ preventScroll: true });
      }
    });
  }

  // New Entry (Home's button, and a zoomed day's + on Home or History, with that day in its date box): title, refraction
  // type (Auto to start), for Hidden or Transfer an Equity account, the amount (cost or gain), date, Placeholder, Remind me
  // (for a day after today), once Bob's card for it is on, its Wavelength, and a note under its buttons. A day has one
  // entry per title, type,
  // and Equity account, so when one is already there (its own, or a recurring or connected spreadsheet's entry landing
  // there), the form says so and asks whether to add the new amount to it or set it to the new amount. Either way a
  // recurring or spreadsheet entry becomes a temp for that day (like ❗️✔️), the same as changing it on the calendar.
  // On Home, long buttons across its top switch between a budget entry (this form), a calendar entry (Fractals.js
  // openNewEvent), and a meal (Kitchen UI.js openNewMeal). kind: which it opens as; left out, a calendar entry while the calendar shows only calendar entries, or
  // for a day before the budget's History starts (where a budget entry can't go), and a budget entry otherwise. Its
  // Prisms button fills it in from one of the budget's prisms (pickPrism).
  function openNewEntry(origin, { date = today, kind = "", days = [] } = {}) {
    // (The Quick Calendar page has no budget: a zoomed day's + there is always a calendar entry)
    if (window.Fractals && window.Fractals.isQuick()) return window.Fractals.openNewEvent(origin, { date, days });
    const calendar = !!(window.Fractals && window.Fractals.data());
    if (calendar && !kind) kind = window.Fractals.view() === "calendar" || (date < gridStartDate && !historyHasDay(date)) ? "calendar" : "budget";
    if (calendar && kind === "calendar") return window.Fractals.openNewEvent(origin, { date, days });
    openPanel({
      origin,
      size: "large",
      title: "New Entry",
      help: "entry",
      build(form, panel) {
        const fields = newEntryFields({ date, accounts: otherAccounts(), autoType: autoTypeOn });
        // More Start Days (with the calendar on the page): the same entry on other days too, in one change
        const more = moreDaysField({ first: () => fields.values().date || date });
        if (more) for (const day of days) more.days.set(day.getTime(), day);
        if (more) more.changed();
        const els = [...fields.els];
        if (more) els.splice(els.indexOf(fields.dateEl) + 1, 0, more.el);
        if (calendar) {
          form.append(window.Fractals.kindSwitch("budget", (picked) => {
            const typed = fields.values();
            const moreDays = more ? more.value() : [];
            if (picked === "calendar") window.Fractals.openNewEvent(origin, { date: typed.date || date, title: typed.title || "", days: moreDays });
            if (picked === "meal") window.KitchenUI.openNewMeal(origin, { date: typed.date || date, title: typed.title || "", days: moreDays });
          }));
        }
        form.append(presetButton("Prisms", (button) => pickPrism(button, fields)));
        let mode = "add";
        const modeToggle = segmented([{ key: "add", label: "Add to it" }, { key: "set", label: "Set to this" }], mode, (key) => { mode = key; });
        const matchNote = element("div", "panelText matchNote");
        const matchBox = element("div", "matchBox");
        matchBox.append(matchNote, modeToggle.el);
        const matchField = field("Already on that day", matchBox);
        matchField.hidden = true;
        // (A day before today, on or before the last Catchup: see IN BANK AND THE LAST CATCHUP in Process Budget.js)
        const keptNote = element("p", "panelHint");
        keptNote.hidden = true;
        form.append(...els, matchField, keptNote, buttonRow([
          { label: "Add Entry", kind: "primary", type: "submit" },
          { label: "Add To Recurring", onClick: addToRecurring },
          { label: "Cancel", onClick: () => panel.close() }
        ]), fields.noteEl);

        // Add To Recurring: what's typed becomes a new recurring entry on the Recurring Entries page, starting on its day,
        // ready to save there (its amount is a cost or a gain as typed; a % one's is typed again there). In Business Mode
        // its Business category goes too, so an Asset, Contribution, or Distribution picked here is that type there.
        function addToRecurring() {
          const typed = fields.values();
          if (!typed.title) return panel.setError("Give the entry a title.");
          if (typed.date === undefined) return panel.setError("That day isn't a date. Type one, or pick one.");
          const start = typed.date instanceof Date ? typed.date : date;
          goToRecurring({ kind: "budget", draft: { title: typed.title, account: typed.account || "", sprite: typed.sprite || "❗️", amount: Number.isFinite(typed.amount) ? typed.amount : null, start: formatToYMD(start), business: typeof typed.business === "string" ? typed.business : null } });
        }

        // The entry already there, if there's one (looked up again as the form changes; not while it's being added, when
        // it would find the new entry itself)
        let match = null;
        const findMatch = () => {
          if (panel.panel.classList.contains("isBusy")) return;
          const { title, sprite, account, from, date: picked } = fields.values();
          const day = picked || date;
          keptNote.hidden = !(day instanceof Date) || !bankKeptOn(day);
          if (!keptNote.hidden) keptNote.textContent = `Your last Catchup is on ${showDate(lastCatchupDay())}, so an entry on this day won't change In Bank.`;
          match = title && !hasTitleArrow(title) ? entryOnDay(withAccount(title, account, from), sprite, day) : null;
          matchField.hidden = !match;
          if (!match) return;
          const mark = entryMark(match.sprite);
          const landed = mark === RECURRING_MARK ? " (a recurring entry)" : mark === SHEET_MARK ? " (from a connected spreadsheet)" : "";
          matchNote.replaceChildren(renderEntryLine(`${match.sprite} ${formatMoney(match.amount)} ${capitalize(withAccount(title, account, from))}`, 1, day), ` is already on ${showDay(day)}${landed}. Add this amount to it, or set it to this amount?`);
        };
        let pending = 0;
        const queueFind = () => {
          cancelAnimationFrame(pending);
          pending = requestAnimationFrame(findMatch);
        };
        form.addEventListener("input", queueFind);
        form.addEventListener("change", queueFind);
        form.addEventListener("click", queueFind); // The refraction type's and account's buttons
        findMatch();

        form.addEventListener("submit", (event) => {
          event.preventDefault();
          const { entry, error } = fields.read();
          if (error) return panel.setError(error);
          findMatch();
          // (Each other day's: the same entry, a placeholder only from today on and then for its own day)
          const moreDays = more ? more.value() : [];
          if (typeof entry.percent === "number" && moreDays.some(day => day < today)) return panel.setError(PERCENT_PAST_DAY);
          const copies = moreDays.map((day) => {
            const { until, ...rest } = entry;
            return { ...rest, date: day, placeholder: entry.placeholder === true && day >= today };
          });
          if (match && mode === "set") {
            const sprite = entry.sprite || getSpecialType(match.sprite);
            const amount = typeof entry.percent === "number" ? { amount: "", percent: entry.percent } : { amount: String(entry.amount) };
            // (A note goes after the one the entry has, like adding to it does)
            const note = entry.note.trim() ? joinNotes(entryNote(entry.date, entry.title, sprite), entry.note) : undefined;
            const set = () => changeCalendarEntry({ title: entry.title, sprite, date: entry.date, action: "set", ...amount, placeholder: entry.placeholder, ...(entry.until ? { until: entry.until } : {}), purpose: entry.purpose, purposePerTitle: entry.purposePerTitle, business: entry.business, note, ...(entry.reminder !== undefined ? { reminder: entry.reminder } : {}) });
            // (Set to this is for its first day; the other days' are added, as a change of their own)
            return submit(panel, copies.length === 0 ? set : async () => {
              const first = await set();
              return first.ok ? addCalendarEntries(copies) : first;
            });
          }
          submit(panel, () => addCalendarEntries([entry, ...copies]));
        });
      }
    });
  }

  // In Bank tapped on a zoomed calendar day (Home's, or one zoomed in as a guest): type what the bank says, and the
  // difference goes on that day as a Regular entry titled Catchup (adding into one that's already there), so that day and
  // the ones after it follow. It's the purchases (or gains) that slipped by, so it counts as a cost or gain like they
  // would have: in the day's Gains and Costs, and in the tracker.
  function openInBankOptions(lineEl, date) {
    const spot = calendarSpot(date);
    const current = spot ? readInBank(calendarData[spot.r][spot.c]) : null;
    if (current === null) return;
    // (A Catchup keeps In Bank from changing on the days before it, so an older day's stays as it is)
    const catchup = date < today ? lastCatchupDay() : null;
    if (catchup && date < catchup) {
      openPanel({
        origin: lineEl,
        size: "small",
        title: `${showDay(date)} In Bank`,
        help: "catchup",
        build(form, panel) {
          form.append(element("p", "panelText", `Your last Catchup is on ${showDate(catchup)}, so In Bank on the days before it stays as it is. To match your bank, tap In Bank on that day or a later one.`), buttonRow([{ label: "Okay", kind: "primary", onClick: () => panel.close() }]));
        }
      });
      return;
    }
    openPanel({
      origin: lineEl,
      size: "small",
      title: `${showDay(date)} In Bank`,
      help: "catchup",
      build(form, panel) {
        // (Negative is for a bank account that's below zero)
        const balance = amountField({
          label: "In Bank",
          amount: current,
          signs: BALANCE_SIGNS,
          hint: `What your bank says for this day. The difference goes on it as a ❗️ Regular entry titled ${CATCHUP_TITLE}, and the days after it follow.`
        });
        form.append(balance.el, buttonRow([
          { label: "Save", kind: "primary", type: "submit" },
          { label: "Cancel", onClick: () => panel.close() }
        ]));
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          const typed = balance.value() ?? 0;
          if (!Number.isFinite(typed)) return panel.setError("Enter what's in the bank, like 1250.00 (tap Negative when it's below zero).");
          if (Math.abs(typed) > MAX_AMOUNT) return panel.setError(AMOUNT_TOO_BIG);
          const difference = Math.round((typed - current) * 100) / 100;
          if (difference === 0) return panel.close(); // Already right
          submit(panel, () => addCalendarEntry({ title: CATCHUP_TITLE, sprite: "❗️", amount: difference, date }));
        });
      }
    });
  }

  // Buttons: [{ label, kind: "primary" | "danger" | "", type: "submit" | "button", onClick }]
  function buttonRow(buttons) {
    const row = element("div", "panelButtons");
    for (const config of buttons) {
      const button = element("button", `budgetButton ${config.kind || ""}`.trim(), config.label);
      button.type = config.type || "button";
      if (config.onClick) button.addEventListener("click", config.onClick);
      row.appendChild(button);
    }
    return row;
  }

  //#endregion

  // =====================================================================
  // #region DATE PICKING
  // =====================================================================
  // The calendar button next to a date box opens a calendar to pick a day (DatePicker, in Dates.js). And with the calendar (or History)
  // on the page, while a date box is the "pick target", tapping a day fills it in: panels (and the search box) keep
  // their date box as the target while they're open; other date boxes stop when you tap somewhere else.

  const DAY_TABLES = ".elastic-table"; // Tables whose days can be tapped to pick them (Home's and History's)
  let pickTarget = null;
  const hasCalendar = () => !!document.querySelector(DAY_TABLES);

  // The calendar button for a typed date box: it opens a calendar on the typed date (or this month), and the day picked is written into
  // the box in this device's date format. options: { min, max } (Dates) when only those days can be picked.
  function datePickerButton(textInput, label = "Date", options = {}) {
    return DatePicker.button(textInput, { label, ...options });
  }

  // The date box a calendar tap fills: the calendar gets a dashed outline, so it's clear
  // tapping a day works
  function setPickTarget(input) {
    if (pickTarget) pickTarget.classList.remove("isPickTarget");
    pickTarget = input && input.isConnected && !input.closest(".isClosing") ? input : null;
    if (pickTarget) pickTarget.classList.add("isPickTarget");
    document.body.classList.toggle("datePicking", !!pickTarget && hasCalendar());
  }

  // Is a date box waiting for a day to be tapped (or Tap To Add on)?
  function datePickActive() {
    return !!tapAdd || (!!pickTarget && pickTarget.isConnected && hasCalendar());
  }

  // A calendar day was tapped while picking (or while Tap To Add is on: it's added to that list, or taken off it)
  function pickDate(date, cellEl) {
    if (tapAdd) return tapAddDay(date, cellEl);
    if (!datePickActive()) return false;
    const input = pickTarget;
    input.value = showDate(date);
    input.dataset.touched = "1";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    // (Its flash, from the start again, off once it says it's done: Layout.js)
    if (cellEl) playClassOnce(cellEl, "pickedFlash", { subtree: true });
    // e.g. search From -> To
    const next = input.dataset.nextPick && document.getElementById(input.dataset.nextPick);
    if (next && !next.value.trim()) setPickTarget(next);
    return true;
  }

  // A tap on a calendar's day while a date box waits for one (the weeks' click, heard before the day's): the day fills the
  // box instead of opening (Calendar Page.js and Quick Calendar.js). A zoomed Classic day's own buttons (+, x, and what the
  // calendar shows) still do what they say, so the day can always be closed with a window open, except in Tap To Add:
  // there every tap on a day adds it, and a + would put a new New Entry in place of the one being made.
  function pickTappedDay(event) {
    if (!datePickActive() || (!tapAdd && event.target.closest(".cell-action-btn, .cellView"))) return;
    const td = event.target.closest("td");
    const time = td ? dayTime(td) : null;
    if (time === null) return;
    event.stopPropagation();
    event.preventDefault();
    pickDate(new Date(time), td);
  }

  document.addEventListener("input", (event) => {
    if (event.target.matches && event.target.matches("input.dateInput")) event.target.dataset.touched = "1";
  });

  let tapAdd = null; // While Tap To Add is on: { field (More Start Days), panel, bar, count (the bar's words), opener }

  // New Entry's More Start Days (with the calendar on the page: Home and the Quick Calendar page): the same entry on other
  // days too, each listed with × to take it off, up to LIMITS.startDays in all. Tap To Add brings the calendar to the
  // front: the window steps out of the way, and a bar at the bottom of the screen says how many days are added, with
  // Done (or Escape). Each day tapped then is added (and tapped again, taken off) instead of zooming in, and the added
  // days are outlined on the calendar (markTapAdded, which the calendar calls as it's drawn). first(): the form's own day
  // (a Date, or null), which is never added twice. value(): the added days (Dates, in order), not the first. null where
  // there's no calendar to tap. onChange(): runs after a day is added or taken off.
  function moreDaysField({ first, onChange = null }) {
    if (!hasCalendar()) return null;
    const days = new Map();
    const list = element("ul", "moreDaysList");
    const button = element("button", "budgetButton tapToAdd", "Tap To Add");
    button.type = "button";
    const box = element("div", "moreDaysBox");
    box.append(list, button);
    const fieldEl = field("More Start Days", box, { optional: true, hint: "Tap To Add, then tap each day on the calendar it's on too (tap one again to take it off). It's added on every one, the same as on its first day." });
    fieldEl.classList.add("moreDaysField");
    const show = () => {
      const sorted = [...days.values()].sort((a, b) => a - b);
      list.replaceChildren(...sorted.map((date) => {
        const item = element("li", "moreDay");
        const remove = element("button", "panelClose termRemove", "×");
        remove.type = "button";
        remove.setAttribute("aria-label", `Take off ${showDate(date)}`);
        remove.addEventListener("click", () => {
          days.delete(date.getTime());
          show();
          markTapAdded();
          button.focus({ preventScroll: true });
        });
        item.append(noTranslate(element("span", "", showDate(date))), remove);
        return item;
      }));
      list.hidden = sorted.length === 0;
      if (tapAdd && tapAdd.field === api) tapAdd.count.textContent = `${sorted.length} ${sorted.length === 1 ? "day" : "days"} added`;
      if (onChange) onChange();
    };
    const api = {
      el: fieldEl,
      days,
      first,
      changed: show,
      value: () => [...days.values()].filter(date => { const one = first(); return !one || date.getTime() !== one.getTime(); }).sort((a, b) => a - b)
    };
    button.addEventListener("click", () => startTapAdd(api, button));
    show();
    return api;
  }

  // Tap To Add on, for a More Start Days field (opener: its button, which gets the focus back when it's Done)
  function startTapAdd(field, opener) {
    const panel = field.el.closest(".budgetPanel");
    if (!panel) return;
    endTapAdd();
    // (The weeks are shorter over an open day, and a zoomed one covers the days around it)
    if (typeof activeEditCell !== "undefined" && activeEditCell && typeof closeZoomedDay === "function") closeZoomedDay(true);
    const bar = element("div", "tapAddBar");
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Tap To Add");
    const words = element("p", "tapAddWords", "Tap the days to add it on");
    const count = element("p", "tapAddCount");
    count.setAttribute("role", "status");
    const done = element("button", "budgetButton primary", "Done");
    done.type = "button";
    done.addEventListener("click", () => endTapAdd());
    bar.append(words, count, done);
    tapAdd = { field, panel, bar, count, opener };
    field.changed();
    panel.classList.add("isTapAdding");
    document.body.classList.add("tapAdding", "datePicking");
    onScreen(bar, true);
    markTapAdded();
    // (The calendar comes into view: its days, or List Mode's list)
    const calendar = document.querySelector(".calendarCard");
    if (calendar) {
      const box = calendar.getBoundingClientRect();
      if (box.top < 0 || box.top > window.innerHeight * 0.5) calendar.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    }
    done.focus({ preventScroll: true });
  }

  // Tap To Add off: the window comes back (with the days added listed), and the bar goes
  function endTapAdd() {
    if (!tapAdd) return;
    const { panel, bar, opener } = tapAdd;
    tapAdd = null;
    bar.remove();
    panel.classList.remove("isTapAdding");
    document.body.classList.remove("tapAdding");
    document.body.classList.toggle("datePicking", !!pickTarget && hasCalendar());
    markTapAdded();
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
  }

  // A day tapped while Tap To Add is on: added, or taken off when it's there already (its own first day stays as it is)
  function tapAddDay(date, cellEl) {
    const { field } = tapAdd;
    const day = createSafeMidnight(date);
    const first = field.first();
    if (first && first.getTime() === day.getTime()) {
      showToast(`${showDate(day)} is its first day already.`);
      return true;
    }
    if (field.days.has(day.getTime())) {
      field.days.delete(day.getTime());
    } else {
      if (field.days.size + 1 >= LIMITS.startDays) {
        showToast(`One New Entry can go on up to ${LIMITS.startDays} days at once.`, true);
        return true;
      }
      field.days.set(day.getTime(), day);
    }
    field.changed();
    markTapAdded();
    if (cellEl) playClassOnce(cellEl, "pickedFlash", { subtree: true });
    return true;
  }

  // Is Tap To Add on? (List Mode's taps ask: in the table, datePickActive says it)
  const tapAddActive = () => !!tapAdd;

  // Outline the days Tap To Add has added (the calendar calls this each time it's drawn): the table's days and List Mode's
  function markTapAdded() {
    // (Off: only what's still outlined is looked at, since every draw of the calendar asks)
    if (!tapAdd) {
      document.querySelectorAll(".isTapAdded").forEach(el => el.classList.remove("isTapAdded"));
      return;
    }
    const added = tapAdd.field.days;
    document.querySelectorAll(".elastic-table td").forEach((td) => {
      const time = typeof dayTime === "function" ? dayTime(td) : null;
      td.classList.toggle("isTapAdded", time !== null && added.has(time));
    });
    document.querySelectorAll(".calendarList .listDay").forEach((section) => {
      section.classList.toggle("isTapAdded", added.has(createSafeMidnight(section.dataset.date, true).getTime()));
    });
  }

  document.addEventListener("keydown", (event) => {
    if (tapAdd && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      endTapAdd();
    }
  }, true);

  document.addEventListener("pointerdown", (event) => {
    if (!pickTarget) return;
    if (event.target.closest(DAY_TABLES)) return;
    const owner = pickTarget.closest(".budgetPanel, .searchBox");
    if (owner) return; // Open panels (and the search box) keep picking
    setPickTarget(null);
  }, true);

  //#endregion

  // =====================================================================
  // #region ENTRY LINES + TOASTS
  // =====================================================================

  // One line of a day cell: the date (as people read it: the caller passes it shown), a system line (In
  // Bank, Costs, Gains, in the day's own light grey), or an entry. Entries with a cost show red, a gain green, and $0.00 a
  // darker grey, and placeholders yellow whatever their amount (without their ⏳, which is only how they're stored).
  // Given its day, an entry with a note is underlined (its reminder square is renderDayLine's). A browser translating the
  // page leaves entries, amounts, and dates as they are (they're the person's own words and numbers); only the budget's
  // own words, like In Bank, get translated.
  function renderEntryLine(line, lineIndex, date = null) {
    if (lineIndex === 0) return dateLine(line, date);
    const parts = getParts(line);
    const amount = parseAmount(parts[1]);
    if (isSystemLine(parts[0])) {
      const el = element("div", "lineSystem");
      // "✅ $812.40 Lowest: 11/14": the day shows in this device's date format
      const words = parts.slice(2).join(" ");
      // The day's In Bank can be tapped on a zoomed calendar day to set it (openInBankOptions)
      if (lineIndex === 1 && words === "In Bank") el.classList.add("lineInBank");
      const day = words.match(/^(.*?)(\d{1,2}\/\d{1,2})$/);
      el.append(noTranslate(element("span", "lineSprite", parts[0])), " ", noTranslate(element("span", "lineAmount", parts[1])), " ", element("span", "lineName", day ? day[1] : words));
      if (day) el.appendChild(noTranslate(element("span", "", showStoredDate(day[2]))));
      return el;
    }
    // (A recurring entry's day negated or moved by itself: "⭕️✔️ Negated • Rent", or the day it's on now, "Moved 12/05 • Rent";
    // changed by itself: "⭕️✔️ -$30.00 Changed • Rent", after a percent when it has one: "-$30.00 (10%) Changed •
    // Rent")
    const gone = date ? goneWords(date, line) : "";
    const changed = !gone && !!date && changedRecurringDay(date, line);
    const words = shownLine(line).split(" ");
    const head = percentOf(parts[0]) === null ? 2 : 3;
    const el = noTranslate(element("div", "lineEntry"));
    // (Its parts are elements of their own, for the open day to lay out as a row; read together, they're the line)
    el.append(element("span", "lineSprite", words[0]), " ", element("span", "lineAmount", gone || words.slice(1, head).join(" ")), " ",
      element("span", "lineName", gone ? `• ${parts.slice(2).join(" ")}` : `${changed ? "Changed • " : ""}${words.slice(head).join(" ")}`));
    el.dataset.line = lineIndex;
    el.classList.add(amountClass(amount));
    if (gone) el.classList.add("isGone");
    if (isPlaceholder(parts[0])) el.classList.add("isPlaceholder");
    if (date && lineHasNote(date, line)) el.classList.add("hasNote");
    return el;
  }

  // A day's first line: its date, then its day of the week, shortened ("10/05 Mon"), and in full on a zoomed day
  // ("10/05 Monday": budgetStyle.css ENTRY LINES shows one or the other). The date stays as it is when a browser
  // translates the page; the day of the week is translated, like the weekdays over the calendar.
  const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  function dateLine(text, date) {
    const el = element("div", "lineDate");
    el.appendChild(noTranslate(element("span", "", text)));
    if (date instanceof Date && !isNaN(date.getTime())) {
      const name = DAY_NAMES[date.getDay()];
      el.append(" ", element("span", "lineWeekday", name.slice(0, 3)), element("span", "lineWeekday lineWeekdayFull", name));
    }
    return el;
  }

  // An entry's color by its amount: "negative" (red) for a cost, "positive" (green) for a gain, "isZero" (darker grey) for
  // $0.00
  function amountClass(amount) {
    const cents = Math.round(amount * 100);
    return cents < 0 ? "negative" : cents > 0 ? "positive" : "isZero";
  }

  // A table's neon bar under its column titles runs as one gradient across the whole row (see .dataTable
  // th in budgetStyle.css): each title gets the row's width and its own spot in it. Measured from the layout
  // (offsetLeft and offsetWidth, which a zoom animation's transform doesn't change), and again whenever the
  // table changes size. A table can be passed in before it's on the page.
  const headerBarObserver = typeof ResizeObserver === "function"
    ? new ResizeObserver(entries => entries.forEach(entry => placeHeaderBar(entry.target)))
    : null;

  // Measure one table's column titles and give each its piece of the bar
  function placeHeaderBar(table) {
    if (!table.isConnected) {
      headerBarObserver?.unobserve(table); // Gone from the page (redrawn)
      return;
    }
    const titles = [...(table.tHead?.rows[0]?.cells || [])];
    if (titles.length === 0) return;
    const start = titles[0].offsetLeft;
    const last = titles[titles.length - 1];
    const width = last.offsetLeft + last.offsetWidth - start;
    for (const title of titles) {
      title.style.setProperty("--barWidth", `${width}px`);
      title.style.setProperty("--barX", `${start - title.offsetLeft}px`);
    }
  }

  // One bar across a table's column titles, placed now and whenever the table changes size
  function spanHeaderBar(table) {
    if (headerBarObserver) headerBarObserver.observe(table);
    else requestAnimationFrame(() => placeHeaderBar(table));
    return table;
  }

  // Kept out of the browser's translation: entries, names, amounts, and dates show as they are
  function noTranslate(el) {
    el.translate = false;
    return el;
  }

  // Notes at the bottom of the screen. Two at once stack (newest at the bottom) instead of one covering
  // the other, and one whose words are showing already isn't shown twice (a request the API held back can be said by
  // the page that sent it and by Limits.js both). A longer note stays longer, so there's time to read it (4.5 to 12
  // seconds).
  let toastStack = null;
  let firstToastWords = null; // (The first note's words, until it's in its stack a frame later)
  function showToast(message, isWarning = false) {
    const words = String(message);
    // (A live region has to be there before its words are, for a screen reader to say them)
    const firstOne = !toastStack || !toastStack.isConnected;
    if (!firstOne && (words === firstToastWords || [...toastStack.children].some(shown => !shown.classList.contains("leaving") && shown.textContent === words))) return;
    if (firstOne) {
      toastStack = onScreen(element("div", "toastStack"), true);
      toastStack.setAttribute("role", "status");
      toastStack.setAttribute("aria-live", "polite");
    }
    const stack = toastStack;
    const toast = element("div", `budgetToast${isWarning ? " warning" : ""}`, message);
    if (firstOne) {
      firstToastWords = words;
      requestAnimationFrame(() => {
        stack.prepend(toast); // (Over any said right after it)
        firstToastWords = null;
      });
    } else {
      Moves.glide(() => stack.children, () => stack.appendChild(toast));
    }
    // (Long enough to read, then it fades, and goes once its fade says it's done; the ones over it come down)
    const shownMs = Math.min(12000, Math.max(4500, String(message).length * 60));
    setTimeout(() => {
      toast.classList.add("leaving");
      whenAnimationsDone(toast).then(() => Moves.glide(() => stack.children, () => toast.remove()));
    }, shownMs);
  }

  //#endregion

  // =====================================================================
  // #region THE WEEKS MOVING, AND WHAT LANDED ON THEM (Home's and the Quick Calendar page's)
  // =====================================================================

  // The calendar went to other weeks: they slide in from the side they come from. by: how much later (or, below 0,
  // earlier) they start than the ones that showed.
  function slideWeeks(by) {
    if (!by) return;
    const list = document.getElementById("calendarList");
    if (list && !list.hidden) return Moves.slideIn(list, Math.sign(by), { within: true });
    const table = pageDayTable();
    // (Modern's card cuts its weeks off at its edges)
    if (table) Moves.slideIn(CLASSIC_STYLE ? table : table.tBodies[0], Math.sign(by), { within: CLASSIC_STYLE });
    window.CalendarLook?.slosh(Math.sign(by));
  }

  // A change made here lands on its days: each new line or mark pops into place, the water under it splashes (Calendar
  // Look.js land), and a ring goes out through the stars. Undo and Redo light up the days they change instead, wherever
  // something came back, changed, or went (and Undo has the water go the other way). Which days those are comes
  // from the days themselves, as they were last drawn: the same weeks showing the same things (the calendar's entries come
  // in after the budget's, and View's checks change them all, which is no change of anyone's). The days can be drawn before
  // the change is one of Undo's steps or after it, so the two wait for each other, for LAND_MS at most.
  const LAND_MS = 4000;
  const LANDS = ":scope > .dayMarks > .dayMark, :scope > .lineEntry, :scope > .lineRow, :scope > .lineEvent";
  const days = { seen: null, first: 0, view: "", changed: null, changedAt: -Infinity, stepAt: -Infinity, steps: null };

  // The weeks were just drawn, starting with first (a time)
  function daysDrawn(first) {
    const cells = [...(pageDayTable()?.tBodies[0].querySelectorAll("td") || [])];
    const seen = cells.map(td => {
      const content = td.querySelector(".cell-content");
      return content ? [...content.querySelectorAll(LANDS)].map(el => `${el.className} ${el.textContent}`) : [];
    });
    const view = JSON.stringify([!!window.Fractals?.data(), window.Fractals?.view?.(), typeof shownAccountName === "function" ? shownAccountName() : ""]);
    const before = days.seen;
    const same = before && days.first === first && days.view === view;
    Object.assign(days, { seen, first, view });
    if (days.steps === null) days.steps = newestStep();
    if (!same) {
      days.changed = null;
      return;
    }
    const changed = [];
    cells.forEach((td, at) => {
      const left = [...before[at]];
      const fresh = seen[at].map((key, i) => ({ key, i })).filter(({ key }) => {
        const known = left.indexOf(key);
        if (known >= 0) left.splice(known, 1);
        return known < 0;
      }).map(({ i }) => i);
      if (fresh.length > 0 || left.length > 0) changed.push({ at, td, fresh, added: fresh.length > 0 && left.length === 0, money: window.CalendarLook?.moneyOn(at) ?? 0 });
    });
    if (changed.length === 0) return;
    days.changed = changed;
    days.changedAt = performance.now();
    // (A Quick Calendar icon's page has no Undo: what's new there just lands)
    if (historyBusy || days.changedAt - days.stepAt < LAND_MS || window.Fractals?.isQuick()) landDays();
  }

  function landDays() {
    const changed = days.changed;
    days.changed = null;
    days.stepAt = -Infinity;
    if (!changed || !Moves.allowed()) return;
    // (Once they're drawn: a glow reads the page's styles as it starts, which has it all laid out in the middle of the change)
    const undone = historyBusy === "undo";
    window.CalendarLook?.land(changed, { undone });
    afterNextPaint().then(() => Moves.ringStars(changed[0].td, undone));
    if (historyBusy) return afterNextPaint().then(() => changed.forEach(({ td }) => playClassOnce(td, "pickedFlash", { subtree: true })));
    changed.forEach(({ td, fresh }, order) => {
      const lines = [...td.querySelector(".cell-content").querySelectorAll(LANDS)];
      for (const i of fresh) Moves.play(lines[i], [{ transform: "scale(0.4)", opacity: 0 }, { transform: "scale(1.18)", opacity: 1, offset: 0.6 }, { transform: "none", opacity: 1 }], { duration: 420, delay: Math.min(order, 12) * 30, fill: "backwards" });
    });
  }

  // Undo has one more step to take back: something was changed here
  const newestStep = () => JSON.stringify(readUndoHistory().undo.at(-1) ?? "");
  document.addEventListener("history:changed", () => {
    const newest = newestStep();
    const isNew = days.steps !== null && newest !== '""' && newest !== days.steps;
    days.steps = newest;
    if (!isNew || historyBusy) return;
    days.stepAt = performance.now();
    if (days.changed && days.stepAt - days.changedAt < LAND_MS) landDays();
  });

  //#endregion

  // =====================================================================
  // #region UNDO + REDO (Modern's bar has them on every page, and Classic's Home, Kitchen, and Lists: the same steps, kept in Process Budget.js)
  // =====================================================================
  // A change to the calendar (its entries and quick entries) or the kitchen (recipes, the Pantry, meals, and foods) is one
  // step: Undo takes back the newest, whichever it was.

  let historyBusy = ""; // "undo" or "redo", while one is on its way

  // Each button says what it would do ("Undo: added Coffee (-$4.50) on 10/05"), or is off with nothing to do
  function renderUndoButtons() {
    const info = undoInfo();
    for (const [id, label, verb] of [["undoButton", info.undo, "Undo"], ["redoButton", info.redo, "Redo"]]) {
      const button = document.getElementById(id);
      if (!button) continue;
      button.disabled = !!historyBusy || !label;
      button.title = label ? `${verb}: ${label}` : `Nothing to ${verb.toLowerCase()}`;
      button.setAttribute("aria-label", button.title);
    }
  }

  // The Undo and Redo buttons, and their keyboard shortcuts
  function wireUndoButtons() {
    document.getElementById("undoButton")?.addEventListener("click", () => takeHistoryStep("undo"));
    document.getElementById("redoButton")?.addEventListener("click", () => takeHistoryStep("redo"));
    // Ctrl+Z (⌘Z on a Mac) undoes, and Ctrl+Shift+Z (⌘⇧Z) or Ctrl+Y redoes, except while typing in a box
    // (where they undo the typing) or with a panel open
    document.addEventListener("keydown", (event) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      const redo = (key === "z" && event.shiftKey) || (key === "y" && !event.shiftKey);
      if (key !== "z" && !redo) return;
      if (event.target.closest?.("input, textarea, select, [contenteditable]") || document.querySelector(".budgetPanel")) return;
      event.preventDefault();
      takeHistoryStep(redo ? "redo" : "undo");
    });
  }

  // Undo or Redo one step, with a note saying what it did (or why it couldn't)
  async function takeHistoryStep(direction) {
    if (historyBusy || !undoInfo()[direction]) return;
    historyBusy = direction;
    renderUndoButtons();
    const history = readUndoHistory();
    const step = (direction === "undo" ? history.undo : history.redo).at(-1);
    const result = step && step.calendar ? await takeCalendarStep(step, direction) : await (direction === "undo" ? undoCalendarChange() : redoCalendarChange());
    historyBusy = "";
    renderUndoButtons();
    if (!result.ok) return showToast(result.message || "That didn't work. Please try again.", true);
    if (result.saved === false) return warnIfUnsaved(result);
    showToast(`${direction === "undo" ? "Undone" : "Redone"}: ${result.historyStep.label}.`);
  }

  // A step of changes to Calendar Fractals' entries: taken through the API (Fractals.js takeStep), then moved to the other
  // list, or let go when it can't be taken anymore
  async function takeCalendarStep(step, direction) {
    if (!window.Fractals && !(window.Frame && await window.Frame.entryScripts())) return { ok: false, message: "That's a change to your calendar, which couldn't be loaded. Please try again." };
    const result = await window.Fractals.takeStep(step, direction);
    if (result.ok) moveHistoryStep(direction, result.step);
    else if (result.stale) dropHistoryStep(direction);
    return { ...result, historyStep: { direction, label: step.label } };
  }

  //#endregion

  // =====================================================================
  // #region GO TO RECURRING (Home's windows, to the Recurring Entries page)
  // =====================================================================
  // A repeating entry is changed every time on the Recurring Entries page: Go To Recurring (a budget entry from a recurring
  // entry, a repeating calendar entry, or a repeating meal) slides there and opens it, and New Entry's Add To Recurring
  // takes what's typed there as a new one, ready to save. go: { kind: "budget" | "event" | "meal", then the one to open
  // (budget: title, with its Equity account, and sprite, its type; event and meal: id), or draft (what's typed, as that
  // kind's form reads it, dates as YYYY-MM-DD) }. It's kept for this tab until the Recurring page takes it (Budget
  // Pages.js takeRecurringGo), and the page opens on its section.
  const RECURRING_GO_KEY = "prismal_recurring_go";
  const RECURRING_SECTIONS = { budget: "recurringBudgetCard", event: "calendarRepeatsCard", meal: "mealsCard" };
  function goToRecurring(go) {
    try { sessionStorage.setItem(RECURRING_GO_KEY, JSON.stringify(go)); } catch (e) {}
    closeAllPanels();
    const url = `/menu/recurring.html#${RECURRING_SECTIONS[go.kind] || "recurringBudgetCard"}`;
    if (window.PAGE === "recurring") return window.takeRecurringGo && window.takeRecurringGo();
    if (typeof window.transitionTo === "function") window.transitionTo(url);
    else location.href = url;
  }

  // Does this budget entry (its line as its day stores it) land from a recurring entry that's still there? Its title and
  // type, for Go To Recurring, or null.
  function recurringOf(line) {
    const parts = getParts(line);
    if (entryMark(parts[0]) !== RECURRING_MARK) return null;
    const title = parts.slice(2).join(" ");
    const sprite = getSpecialType(parts[0]);
    const found = recurringData.some((row, index) => index >= 2 && String(row[0] ?? "").trim() !== "-" && cleanString(row[0]) === cleanString(title) && getSpecialType(String(row[5] ?? "")) === sprite);
    return found ? { kind: "budget", title, sprite } : null;
  }

  //#endregion

  return {
    goToRecurring,
    recurringOf,
    slideWeeks,
    daysDrawn,
    renderUndoButtons,
    wireUndoButtons,
    openCopyTo,
    openMoveTo,
    quickMenu,
    closeQuickMenu,
    wireQuickMenus,
    dayLineUnder,
    entryQuickMenu,
    businessField,
    REFRACTION_TYPES,
    RECURRING_SPRITES,
    isSystemLine,
    openPanel,
    closePanel,
    closeAllPanels,
    submit,
    windowAsking,
    changeMade,
    warnIfUnsaved,
    element,
    field,
    textField,
    CARD_COLORS,
    readColor,
    colorField,
    colorTint,
    amountField,
    openPercentBase,
    readPercentField,
    BALANCE_SIGNS,
    cashRegister,
    refractionField,
    helpList,
    addFieldHelp,
    addSwitchHelp,
    dateField,
    selectField,
    checkboxField,
    placeholderField,
    reminderField,
    purposeField,
    noteField,
    frequencyField,
    accountField,
    accountChoice,
    choiceList,
    THEME_INFO,
    pictureChoice,
    pictureChoices,
    styleChoices,
    dropdownList,
    isAccountType,
    termList,
    aliasField,
    segmented,
    keyMoves,
    openPicker,
    addPreset,
    presets,
    presetButton,
    makePressable,
    newEntryFields,
    openNewEntry,
    openEntryOptions,
    openInBankOptions,
    buttonRow,
    linkBusinessType,
    setPickTarget,
    datePickerButton,
    datePickActive,
    pickDate,
    pickTappedDay,
    closeWaitingPanel,
    moreDaysField,
    tapAddActive,
    markTapAdded,
    endTapAdd,
    renderEntryLine,
    renderDayLine,
    refreshReminderSquares,
    amountClass,
    noTranslate,
    spanHeaderBar,
    showToast
  };
})();
