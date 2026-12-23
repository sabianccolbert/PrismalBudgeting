// Quick Icon: how each home screen icon looks (Quick Budget, Quick Calendar, Quick Lists, and Snapshot's no-login icon).
// Each icon keeps its own look with its key on the server (the API's icons.js): { colors (a theme's name, or "custom" for
// this device's Custom theme), icon (one of ICONS), emoji, picture (the finished icon as a PNG's data address, or a
// JPEG's for an uploaded image, "" for the site's own), theme (the icon's own, { theme, custom }, or none: its page follows
// its device's) }.
// The window that picks its picture (openEditor) comes first when an icon is made (Home's Quick Budget and Quick Calendar
// buttons, the Lists page's Quick Lists button, Snapshot's Add To Home Screen). The icon's page puts the picture in its icon
// links (apply), so a phone saves it when the page is added to its home screen. An icon that's already there keeps the
// picture it was added with, and no page can change it, so Customize at the bottom of the icon's own page (openPageTheme)
// has what does change there: the theme that page shows (Boot.js Themes.keepIconOwn).

(function () {
  const SIZE = 180; // Pixels on a side: what a phone's home screen asks for
  const ICONS = ["prismal", "minimal", "calendar", "snapshot", "lists", "blank", "emoji", "image"];
  const ICON_LABELS = { prismal: "Prismal", minimal: "Minimal", calendar: "Calendar", snapshot: "Snapshot", lists: "List", blank: "Blank", emoji: "Emoji", image: "Image" };
  // A picture uploaded for an icon is kept as a JPEG this good (0 to 1): at an icon's size it looks the same as a PNG, at a
  // small share of the data the icon's key keeps and each page sends
  const IMAGE_QUALITY = 0.8;
  // Each kind of icon: its name and the icon it starts with
  const KINDS = {
    quick: { name: "Quick Budget", icon: "prismal" },
    calendar: { name: "Quick Calendar", icon: "calendar" },
    snapshot: { name: "Snapshot", icon: "prismal" },
    lists: { name: "Quick Lists", icon: "lists" }
  };
  const PRISM_PICTURE = "/Favicon/apple-touch-icon.png";
  const IMAGE_DATA = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
  const MAX_IMAGE_FILE = LIMITS.imageFile; // The biggest image it reads (it's cut down to the icon's size)

  // The look a new icon of this kind starts with
  function defaultLook(kind) {
    return { colors: "prismal", icon: (KINDS[kind] || KINDS.quick).icon, emoji: "", picture: "" };
  }

  // A look with every part as it should be (one that's missing or broken is the kind's own)
  function tidy(look, kind) {
    const given = look && typeof look === "object" ? look : null;
    if (!given) return defaultLook(kind);
    const colors = window.Themes && Themes.list.includes(given.colors) ? given.colors : "prismal";
    return {
      colors: colors === "custom" && window.Themes && !Themes.custom() && !given.picture ? "prismal" : colors,
      icon: ICONS.includes(given.icon) ? given.icon : defaultLook(kind).icon,
      emoji: typeof given.emoji === "string" ? firstCharacter(given.emoji) : "",
      picture: IMAGE_DATA.test(given.picture || "") ? given.picture : "",
      theme: window.Themes ? Themes.readLook(given.theme) : null
    };
  }

  // The first character typed, whole: an emoji can be several code points (a flag, a family, a skin tone)
  function firstCharacter(text) {
    const trimmed = String(text).trim();
    if (!trimmed) return "";
    if (typeof Intl !== "undefined" && Intl.Segmenter) return new Intl.Segmenter().segment(trimmed)[Symbol.iterator]().next().value.segment;
    return Array.from(trimmed)[0];
  }

  // A theme's five colors (Custom's are the ones this device keeps)
  function palette(colors) {
    if (colors === "custom") return Themes.custom() || Themes.palettes.prismal;
    return Themes.palettes[colors] || Themes.palettes.prismal;
  }

  // An image from its address, once it's loaded
  function loadImage(address) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("That image couldn't be read."));
      image.src = address;
    });
  }

  // The tile: the theme's page color into its card color, with its glow in the top left corner
  function paintBackground(c, colors) {
    const fill = c.createLinearGradient(0, 0, SIZE, SIZE);
    fill.addColorStop(0, colors.background);
    fill.addColorStop(1, colors.cards);
    c.fillStyle = fill;
    c.fillRect(0, 0, SIZE, SIZE);
    const glow = c.createRadialGradient(SIZE * 0.2, SIZE * 0.15, 0, SIZE * 0.2, SIZE * 0.15, SIZE * 0.9);
    glow.addColorStop(0, `${colors.glow}66`);
    glow.addColorStop(1, `${colors.glow}00`);
    c.fillStyle = glow;
    c.fillRect(0, 0, SIZE, SIZE);
  }

  // The site's usual icon, in the theme's colors (Prismal's own are the picture as it is)
  async function paintPrism(c, look, colors) {
    const picture = await loadImage(PRISM_PICTURE);
    c.drawImage(picture, 0, 0, SIZE, SIZE);
    if (look.colors === "prismal") return;
    const tint = c.createLinearGradient(0, 0, SIZE, SIZE);
    tint.addColorStop(0, colors.background);
    tint.addColorStop(0.5, colors.glow);
    tint.addColorStop(1, colors.chosen);
    c.globalCompositeOperation = "color";
    c.fillStyle = tint;
    c.fillRect(0, 0, SIZE, SIZE);
    c.globalCompositeOperation = "source-over";
  }

  // A plain prism, drawn like the site's icon as a "P": the prism on its side (pointing right) is the P's round, a beam of
  // light coming up from the bottom is its line, bending a little inside the glass, and the chosen, words, and glow colors
  // spread out of its top toward the top right. All in the theme's colors, the outline in its words color.
  function paintMinimal(c, colors) {
    const at = (share) => SIZE * share;
    const [top, bottom, point] = [[0.24, 0.14], [0.24, 0.66], [0.7, 0.4]];
    // Where the beam goes in (on the bottom side) and comes out (on the top side)
    const along = ([x1, y1], [x2, y2], x) => [x, y1 + (y2 - y1) * (x - x1) / (x2 - x1)];
    const into = along(bottom, point, 0.32);
    const out = along(top, point, 0.4);
    c.lineCap = "round";
    c.lineJoin = "round";
    c.strokeStyle = colors.words;
    c.lineWidth = at(0.028);
    c.beginPath();
    c.moveTo(at(0.32), at(0.92));
    c.lineTo(at(into[0]), at(into[1]));
    c.stroke();
    c.globalAlpha = 0.45;
    c.beginPath();
    c.moveTo(at(into[0]), at(into[1]));
    c.lineTo(at(out[0]), at(out[1]));
    c.stroke();
    c.globalAlpha = 1;
    c.lineWidth = at(0.034);
    [[colors.chosen, 0.58, 0.07], [colors.words, 0.72, 0.1], [colors.glow, 0.84, 0.17]].forEach(([color, x, y]) => {
      c.strokeStyle = color;
      c.beginPath();
      c.moveTo(at(out[0]), at(out[1]));
      c.lineTo(at(x), at(y));
      c.stroke();
    });
    c.strokeStyle = colors.words;
    c.lineWidth = at(0.05);
    c.beginPath();
    c.moveTo(at(top[0]), at(top[1]));
    c.lineTo(at(point[0]), at(point[1]));
    c.lineTo(at(bottom[0]), at(bottom[1]));
    c.closePath();
    c.stroke();
  }

  // A rounded rectangle's path (canvas's own roundRect is too new for some phones)
  function roundedRect(c, x, y, width, height, radius) {
    c.beginPath();
    c.moveTo(x + radius, y);
    c.arcTo(x + width, y, x + width, y + height, radius);
    c.arcTo(x + width, y + height, x, y + height, radius);
    c.arcTo(x, y + height, x, y, radius);
    c.arcTo(x, y, x + width, y, radius);
    c.closePath();
  }

  // A calendar page: its outline in the theme's words color, a band across the top in its glow, two rings holding it, and
  // a grid of days, with one day marked in the chosen color
  function paintCalendar(c, colors) {
    const at = (share) => SIZE * share;
    const [left, top, width, height] = [at(0.19), at(0.22), at(0.62), at(0.58)];
    c.lineJoin = "round";
    c.lineCap = "round";
    roundedRect(c, left, top, width, height, at(0.07));
    c.fillStyle = `${colors.cards}cc`;
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = colors.glow;
    c.fillRect(left, top, width, at(0.15));
    c.restore();
    roundedRect(c, left, top, width, height, at(0.07));
    c.strokeStyle = colors.words;
    c.lineWidth = at(0.035);
    c.stroke();
    c.lineWidth = at(0.045);
    [0.36, 0.64].forEach((x) => {
      c.beginPath();
      c.moveTo(at(x), at(0.16));
      c.lineTo(at(x), at(0.28));
      c.stroke();
    });
    const dot = at(0.055);
    for (let row = 0; row < 3; row++) {
      for (let column = 0; column < 4; column++) {
        const x = at(0.285 + column * 0.143);
        const y = at(0.48 + row * 0.11);
        c.fillStyle = row === 1 && column === 2 ? colors.chosen : colors.words;
        roundedRect(c, x - dot / 2, y - dot / 2, dot, dot, dot * 0.25);
        c.fill();
      }
    }
  }

  // Snapshot's four cards, the way Minimal draws the prism: each card's outline in the theme's words color, one filled in
  // its glow, and a line going up across another in the chosen color
  function paintSnapshot(c, colors) {
    const at = (share) => SIZE * share;
    const cards = [[0.17, 0.17, 0.3, 0.38], [0.53, 0.17, 0.3, 0.24], [0.17, 0.61, 0.3, 0.22], [0.53, 0.47, 0.3, 0.36]];
    c.lineJoin = "round";
    c.lineCap = "round";
    cards.forEach(([x, y, width, height], index) => {
      roundedRect(c, at(x), at(y), at(width), at(height), at(0.05));
      if (index === 1) {
        c.fillStyle = colors.glow;
        c.fill();
      }
      c.strokeStyle = colors.words;
      c.lineWidth = at(0.035);
      c.stroke();
    });
    c.strokeStyle = colors.chosen;
    c.lineWidth = at(0.035);
    c.beginPath();
    c.moveTo(at(0.59), at(0.75));
    c.lineTo(at(0.65), at(0.66));
    c.lineTo(at(0.71), at(0.7));
    c.lineTo(at(0.77), at(0.57));
    c.stroke();
  }

  // A list on a card, the way the calendar is drawn: the card's outline in the theme's words color, and three items, each a
  // box and a line, the first two checked off (their boxes filled in its glow, with a check in the chosen color)
  function paintLists(c, colors) {
    const at = (share) => SIZE * share;
    c.lineJoin = "round";
    c.lineCap = "round";
    roundedRect(c, at(0.2), at(0.17), at(0.6), at(0.66), at(0.07));
    c.fillStyle = `${colors.cards}cc`;
    c.fill();
    c.strokeStyle = colors.words;
    c.lineWidth = at(0.035);
    c.stroke();
    const box = at(0.11);
    [0.33, 0.5, 0.67].forEach((y, index) => {
      const checked = index < 2;
      roundedRect(c, at(0.3), at(y) - box / 2, box, box, box * 0.22);
      if (checked) {
        c.fillStyle = colors.glow;
        c.fill();
      }
      c.strokeStyle = colors.words;
      c.lineWidth = at(0.028);
      c.stroke();
      if (checked) {
        c.strokeStyle = colors.chosen;
        c.lineWidth = at(0.032);
        c.beginPath();
        c.moveTo(at(0.325), at(y));
        c.lineTo(at(0.35), at(y + 0.03));
        c.lineTo(at(0.395), at(y - 0.035));
        c.stroke();
      }
      c.strokeStyle = colors.words;
      c.lineWidth = at(0.035);
      c.beginPath();
      c.moveTo(at(0.48), at(y));
      c.lineTo(at(0.7), at(y));
      c.stroke();
    });
  }

  // An emoji, big, in the middle (drawn with the device's own emoji)
  function paintEmoji(c, emoji) {
    c.font = `${SIZE * 0.62}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(emoji, SIZE / 2, SIZE * 0.54);
  }

  // The finished icon for a look, as a PNG's data address (a JPEG's for an uploaded image; "" when it's the site's own:
  // Prismal's colors and icon). An
  // image is drawn from image (an upload just read) or, when the look already has one, its own picture.
  async function draw(look, image = "") {
    if (look.colors === "prismal" && look.icon === "prismal") return "";
    if (look.icon === "image" && !image) return look.picture;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const c = canvas.getContext("2d");
    const colors = palette(look.colors);
    paintBackground(c, colors);
    if (look.icon === "prismal") await paintPrism(c, look, colors);
    if (look.icon === "minimal") paintMinimal(c, colors);
    if (look.icon === "calendar") paintCalendar(c, colors);
    if (look.icon === "snapshot") paintSnapshot(c, colors);
    if (look.icon === "lists") paintLists(c, colors);
    if (look.icon === "emoji" && look.emoji) paintEmoji(c, look.emoji);
    if (look.icon === "image" && image) {
      c.drawImage(await loadImage(image), 0, 0, SIZE, SIZE);
      return canvas.toDataURL("image/jpeg", IMAGE_QUALITY);
    }
    return canvas.toDataURL("image/png");
  }

  // An image file picked to upload, cut to a square from its middle at the icon's size, as a JPEG's data address (see
  // IMAGE_QUALITY)
  function readImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("That file couldn't be read."));
      reader.onload = async () => {
        try {
          const image = await loadImage(reader.result);
          const side = Math.min(image.naturalWidth, image.naturalHeight);
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = SIZE;
          const c = canvas.getContext("2d");
          c.fillStyle = "#ffffff"; // (A JPEG has no see-through parts: a see-through picture shows on white)
          c.fillRect(0, 0, SIZE, SIZE);
          c.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, SIZE, SIZE);
          resolve(canvas.toDataURL("image/jpeg", IMAGE_QUALITY));
        } catch (error) {
          reject(error);
        }
      };
      reader.readAsDataURL(file);
    });
  }

  // The page's own icon links, as it came (apply("") puts them back)
  const SITE_LINKS = Array.from(document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]')).map(link => ({ rel: link.rel, type: link.type, sizes: link.getAttribute("sizes"), href: link.getAttribute("href") }));

  // On an icon's page: its picture, in the links a phone reads when the page is added to its home screen ("" puts the
  // site's own back)
  function apply(picture) {
    document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]').forEach(link => link.remove());
    const links = picture
      ? [{ rel: "apple-touch-icon", sizes: "180x180", href: picture }, { rel: "icon", type: picture.startsWith("data:image/jpeg") ? "image/jpeg" : "image/png", href: picture }]
      : SITE_LINKS;
    links.forEach((given) => {
      const link = document.createElement("link");
      link.rel = given.rel;
      if (given.type) link.type = given.type;
      if (given.sizes) link.setAttribute("sizes", given.sizes);
      link.href = given.href;
      document.head.appendChild(link);
    });
  }

  // The look an icon's page has, drawn when it has none saved (a Quick Calendar icon's calendar), then put in its links
  async function show(look, kind) {
    const tidied = tidy(look, kind);
    if (!tidied.picture && !(tidied.colors === "prismal" && tidied.icon === "prismal")) {
      try { tidied.picture = await draw(tidied); } catch (e) {}
    }
    apply(tidied.picture);
    return tidied;
  }

  const nameOf = (theme) => theme.charAt(0).toUpperCase() + theme.slice(1);
  // Buttons with a swatch over a name, one picked at a time: a theme's colors for the picture, or a theme for the page.
  // choices: [{ key, name, swatch (a theme's name), custom (a Custom theme's parts, for its swatch) }]
  function swatchChoices({ label, choices, picked, onPick }) {
    const list = BudgetUI.element("div", "choiceList themeChoices quickIconColors");
    list.setAttribute("role", "radiogroup");
    list.setAttribute("aria-label", label);
    list.append(...choices.map(({ key, name, swatch: colors, custom }) => {
      const button = BudgetUI.element("button", "budgetButton choice themeChoice");
      button.type = "button";
      button.setAttribute("role", "radio");
      button.setAttribute("aria-checked", String(key === picked));
      const swatch = BudgetUI.element("span", "themeSwatch");
      swatch.dataset.swatch = colors;
      if (custom) swatch.style.background = `linear-gradient(135deg, ${custom.background} 0%, ${custom.cards} 40%, ${custom.glow} 75%, ${custom.chosen} 100%)`;
      button.append(swatch, BudgetUI.element("span", "choiceName", name));
      button.addEventListener("click", () => {
        list.querySelectorAll(".themeChoice").forEach(other => other.setAttribute("aria-checked", String(other === button)));
        onPick(key);
      });
      return button;
    }));
    return list;
  }

  // Customize on an icon's own page: the theme that page shows, by itself. Automatic follows its device's, as every icon does
  // until one is picked here. A theme tapped shows behind the window at once, until it closes. onSave gets { theme, custom }
  // (null for Automatic), and resolves to { ok, message }; the window closes once it's ok.
  function openPageTheme({ origin, kind, own, onSave }) {
    const follows = Themes.iconFollows();
    const custom = Themes.custom() || own?.custom || follows.custom || null;
    let picked = own;
    BudgetUI.openPanel({
      origin,
      size: "large",
      title: "Customize This Icon",
      build(form, panel) {
        const themes = swatchChoices({
          label: "This icon's theme",
          picked: own ? own.theme : "",
          choices: [
            { key: "", name: "Automatic", swatch: follows.theme, custom: follows.custom },
            ...Themes.list.filter(theme => theme !== "custom" || custom).map(theme => ({ key: theme, name: nameOf(theme), swatch: theme, custom: theme === "custom" ? custom : null }))
          ],
          onPick(theme) {
            picked = !theme ? null : theme === "custom" ? { theme, custom } : { theme };
            const shows = picked || follows;
            Themes.preview(shows.theme === "custom" ? shows.custom : shows.theme);
          }
        });
        form.append(
          BudgetUI.element("p", "panelHint", `Pick how this ${(KINDS[kind] || KINDS.quick).name} icon's page looks. Only this icon changes, wherever it's opened. Automatic follows the theme picked in Settings.`),
          BudgetUI.field("Theme", themes),
          BudgetUI.element("p", "panelHint", "Its picture on your home screen can't be changed from here: a phone keeps the one the icon was added with. For another picture, make a new icon."),
          BudgetUI.buttonRow([
            { label: "Save", kind: "primary", type: "submit" },
            { label: "Cancel", onClick: () => panel.close() }
          ])
        );
        // (Closed, by Save or without it: the page shows what it keeps)
        new MutationObserver((changes, watching) => {
          if (!panel.panel.classList.contains("isClosing")) return;
          watching.disconnect();
          Themes.endPreview();
        }).observe(panel.panel, { attributes: true, attributeFilter: ["class"] });
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          panel.setError("");
          panel.setBusy(true);
          const result = await onSave(picked);
          panel.setBusy(false);
          if (!result.ok) return panel.setError(result.message);
          panel.close();
        });
      }
    });
  }

  // A new icon's window: a preview of the icon beside a few words, then its Icon (with the emoji's box or the image's button
  // while one of those is picked) and its Colors (one for each theme, and this device's Custom one). saveLabel's button
  // calls onSave(look), which resolves to { ok, message }; the window closes once it's ok. Starts from the kind's own look,
  // so a new icon can be accepted as it is.
  function openEditor({ origin, kind = "quick", look = null, title = "Customize", intro = "", saveLabel = "Save", onSave }) {
    const name = (KINDS[kind] || KINDS.quick).name;
    let chosen = tidy(look, kind);
    let image = chosen.icon === "image" ? chosen.picture : "";
    BudgetUI.openPanel({
      origin,
      size: "large",
      title,
      build(form, panel) {
        const preview = BudgetUI.element("img", "quickIconPreview");
        preview.alt = `How the ${name} icon will look`;
        preview.src = chosen.picture || PRISM_PICTURE;

        // Draws what's picked and shows it (only the latest of several quick changes counts)
        let latest = 0;
        async function redraw() {
          const mine = ++latest;
          let picture = "";
          try {
            picture = await draw({ ...chosen, picture: chosen.icon === "image" ? image : "" }, chosen.icon === "image" ? image : "");
          } catch (error) {
            panel.setError("That icon couldn't be drawn. Please try another one.");
            return;
          }
          if (mine !== latest) return;
          panel.setError("");
          chosen.picture = picture;
          preview.src = picture || PRISM_PICTURE;
        }

        // Colors: a button for each theme (Custom's once this device has one), its swatch over its name
        const custom = window.Themes ? Themes.custom() : null;
        const lostCustom = chosen.colors === "custom" && !custom; // (Drawn in another device's Custom colors)
        if (lostCustom) chosen.colors = "prismal";
        const colorChoices = swatchChoices({
          label: "The icon's colors",
          picked: chosen.colors,
          choices: Themes.list.filter(theme => theme !== "custom" || custom).map(theme => ({ key: theme, name: nameOf(theme), swatch: theme, custom: theme === "custom" ? custom : null })),
          onPick(theme) {
            chosen.colors = theme;
            redraw();
          }
        });

        // Icon: what's on it
        const emoji = BudgetUI.textField({ label: "Emoji", value: chosen.emoji, placeholder: "Type one, like 🍕", maxLength: LIMITS.emoji });
        emoji.input.addEventListener("input", () => {
          chosen.emoji = firstCharacter(emoji.input.value);
          redraw();
        });
        const file = BudgetUI.element("input", "quickIconFile");
        file.type = "file";
        file.accept = "image/png,image/jpeg,image/webp,image/gif";
        file.setAttribute("aria-label", "Upload an image for the icon");
        const upload = BudgetUI.element("div", "quickIconUpload");
        upload.append(file, BudgetUI.element("p", "panelHint", "It's cut to a square from its middle, and a small copy is kept with this icon."));
        file.addEventListener("change", async () => {
          const picked = file.files[0];
          if (!picked) return;
          if (picked.size > MAX_IMAGE_FILE) return panel.setError("That image is too big. Pick one under 15 MB.");
          try {
            image = await readImage(picked);
          } catch (error) {
            return panel.setError("That image couldn't be read. Pick a PNG or JPEG.");
          }
          redraw();
        });
        const showIconParts = () => {
          emoji.el.hidden = chosen.icon !== "emoji";
          upload.hidden = chosen.icon !== "image";
          colorField.hidden = chosen.icon === "image"; // (An image covers the whole tile)
        };
        const icons = BudgetUI.segmented(ICONS.map(key => ({ key, label: ICON_LABELS[key] })), chosen.icon, (key) => {
          chosen.icon = key;
          showIconParts();
          redraw();
        });

        const colorField = BudgetUI.field("Colors", colorChoices);
        const top = BudgetUI.element("div", "quickIconTop");
        const words = BudgetUI.element("div", "quickIconWords");
        words.append(BudgetUI.element("p", "panelHint", intro || `How this ${name} icon looks on a home screen. A phone keeps the picture it's added with.`));
        top.append(preview, words);
        form.append(top, BudgetUI.field("Icon", icons.el), colorField, emoji.el, upload, BudgetUI.buttonRow([
          { label: saveLabel, kind: "primary", type: "submit" },
          { label: "Cancel", onClick: () => panel.close() }
        ]));
        showIconParts();
        if (lostCustom || (!chosen.picture && !(chosen.colors === "prismal" && chosen.icon === "prismal"))) redraw();

        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          if (chosen.icon === "image" && !image) return panel.setError("Pick an image to upload, or another icon.");
          if (chosen.icon === "emoji" && !chosen.emoji) return panel.setError("Type an emoji, or pick another icon.");
          panel.setError("");
          panel.setBusy(true);
          const result = await onSave({ ...chosen });
          panel.setBusy(false);
          if (!result || !result.ok) return panel.setError((result && result.message) || "That didn't work. Please try again.");
          if (!result.keepOpen) panel.close();
        });
      }
    });
  }

  let pageLook = null; // (The look the icon's page has now: its Customize window changes only the theme in it)

  // An icon's own page, once its key checks out: its look in its links, and its Customize button (#customizeIcon) shown.
  // The button opens the window and saves with send(look), a request with the icon's key that resolves to { ok, status,
  // data: { look } or { error } }, then kept(look) puts it in what the page keeps for the next time it opens (keepIconCopy).
  // Called again (the page checked its key again), it only takes the newer look.
  async function wirePage({ kind, look, send, kept }) {
    pageLook = await show(look, kind);
    const button = document.getElementById("customizeIcon");
    if (!button || !button.hidden) return;
    button.hidden = false;
    button.addEventListener("click", () => openPageTheme({
      origin: button,
      kind,
      own: pageLook.theme,
      onSave: async (theme) => {
        const chosen = { ...pageLook, theme };
        const result = await send(chosen);
        if (!result.ok) {
          const message = result.status === 0 ? "Couldn't reach the server. Please try again." : (result.data && result.data.error) || "Couldn't save it. Please try again.";
          return { ok: false, message };
        }
        const saved = result.data && result.data.look ? result.data.look : chosen;
        pageLook = await show(saved, kind);
        Themes.keepIconOwn(pageLook.theme);
        kept?.(saved);
        BudgetUI.showToast(pageLook.theme ? "Saved. This icon has its own theme now." : "Saved. This icon follows the theme in Settings.");
        return { ok: true };
      }
    }));
  }

  window.QuickIcon = { ICONS, KINDS, defaultLook, tidy, draw, readImage, apply, show, openEditor, wirePage, firstCharacter };
})();
