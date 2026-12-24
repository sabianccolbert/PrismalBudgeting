// Classic's page. The pages are written in Modern's layout, and this puts them in Classic's as the browser reads them,
// before anything shows (Boot.js loads it first, in Classic only):
//   - Modern's own parts (data-style="modern") come out, and Classic's (<template data-style="classic">) go in.
//   - Its header: the site's name or the page's, and round buttons, in place of Modern's bar. And its Help button, which
//     Layout.js puts in the footer.
//   - Its tabs, at the top of Home and the three pages the account picked. A page that's a tab has its info card (its icon,
//     name, and what it's for) squeezed in beside them, and Snapshot and Menu in its header. Any other page is one of the
//     Menu's, with its info card across the top and Back and Home in its header. Each page's info card is made here from
//     PAGE_INFO, around what the page has for it (data-page-info).
// Layout.js asks it (PageFrame) which part of a page slides from one tab to another, and how; Modern's is Dock.js, with the
// same names.

window.PageFrame = (() => {
  "use strict";

  // An element with its class and words, and a picture of the site's at its fingerprinted address
  function make(TAG, CLASS, TEXT = "") {
    const EL = document.createElement(TAG);
    if (CLASS) EL.className = CLASS;
    if (TEXT) EL.textContent = TEXT;
    return EL;
  }
  function image(PATH, CLASS) {
    const IMG = make("img", CLASS);
    IMG.src = window.assetUrl(PATH);
    IMG.alt = "";
    return IMG;
  }

  // Home and the account's three (Layout.js keeps them once it's in, and changes them when Settings does)
  const tabs = () => (typeof BUDGET_TABS === "undefined" ? window.TAB_PAGES : BUDGET_TABS);

  // ---------- Sliding from one tab to another ----------

  // The first part of the page that slides between the tabs' pages (classic.css), of the ones showing: a hidden one (like
  // Home's front page, for anyone signed in) never slides, so the page would leave at once. TO: the page it's going to,
  // which has to have a tab here.
  function slidingPart(TO) {
    if (TO && !tabFor(TO)) return null;
    return [...document.querySelectorAll("#transitionContainer > main > :not(.pageTop), #transitionContainer .pageTop > :not(.pageTabs)")]
      .find(PART => PART.getClientRects().length > 0) || null;
  }

  // This page's tab for page TO, or null
  const tabFor = (TO) => [...document.querySelectorAll(".pageTabs a.pageTab")].find(TAB => pageOf(TAB.getAttribute("href")) === TO) || null;

  // How much later the cards under the top one start sliding in (html.cardsFollow, Boot.js)
  function extraSeconds() {
    if (!document.documentElement.classList.contains("cardsFollow")) return 0;
    return parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--CARD_FOLLOW")) || 0;
  }

  // While the page under the tabs slides out, the glow on the tab that's showing slides up or down to the tab that was
  // tapped, where the next page has it already: a copy of its bright edge, glow, and dot does the moving (the tabs keep
  // their places), and the light inside fades from the tab it left into the tapped one in the same time (classic.css
  // .isGliding), so the tapped one looks just like the next page's when it comes.
  function glideGlow(TAB, DURATION_MS) {
    const TABS = TAB.closest(".pageTabs");
    const CURRENT = TABS && TABS.querySelector('.pageTab[aria-current="page"]');
    if (!CURRENT || CURRENT === TAB || !TABS.animate) return;
    const BOX = (EL) => ({ left: EL.offsetLeft, top: EL.offsetTop, width: EL.offsetWidth, height: EL.offsetHeight });
    const FROM = BOX(CURRENT);
    const TO = BOX(TAB);
    // It gets there a little before the page leaves, so it rests on its tab for a moment
    const GLIDE_MS = Math.max(200, DURATION_MS * 0.75);
    const GLOW = document.createElement("span");
    GLOW.className = "tabGlow";
    GLOW.setAttribute("aria-hidden", "true");
    Object.assign(GLOW.style, { left: `${FROM.left}px`, top: `${FROM.top}px`, width: `${FROM.width}px`, height: `${FROM.height}px` });
    TABS.style.setProperty("--GLIDE_TIME", `${GLIDE_MS}ms`);
    TABS.appendChild(GLOW);
    TABS.classList.add("isGliding");
    TAB.classList.add("isGlideTarget");
    GLOW.animate([
      { transform: "translate(0, 0)", width: `${FROM.width}px`, height: `${FROM.height}px` },
      { transform: `translate(${TO.left - FROM.left}px, ${TO.top - FROM.top}px)`, width: `${TO.width}px`, height: `${TO.height}px` }
    ], { duration: GLIDE_MS, easing: "cubic-bezier(0.45, 0, 0.25, 1)", fill: "forwards" });
  }

  // ---------- The header ----------

  const ICONS = "/Resources/Icons/";
  const BUTTONS = {
    Snapshot: ["/testing/snapshot.html", "Snapshot.svg"],
    Menu: ["/testing/menu/", "Menu.webp"],
    Back: ["/testing/menu/", "BackNav.webp"],
    Home: ["/testing/", "HomeNav.webp"],
    Logout: ["logout", "Logout.webp"]
  };
  // The pages with their name in their info card: the header has the site's there
  const NAMED_BELOW = ["home", "recipes", "lists", "bob", "snapshot"];

  // Its two buttons beside Logout: Snapshot and Menu on a tab, Back (#menuBack) and Home on the Menu's pages
  function buttonsFor(PAGE, AS_TAB) {
    if (PAGE === "menu") return ["Snapshot", "Home"];
    if (PAGE === "snapshot") return ["Home", "Menu"];
    return AS_TAB ? ["Snapshot", "Menu"] : ["Back", "Home"];
  }

  function headerButton(NAME) {
    const [HREF, ICON] = BUTTONS[NAME];
    const LINK = make("a", "navButton");
    LINK.href = HREF;
    if (NAME === "Back") LINK.id = "menuBack";
    if (NAME === "Logout") {
      LINK.id = "logoutButton";
      LINK.classList.add("logoutButton");
    }
    // (The one a Snapshot icon's page keeps: Snapshot Page.js)
    if (NAME === "Home" && window.PAGE === "snapshot") LINK.classList.add("snapshotHome");
    LINK.append(image(ICONS + ICON, "navIcon"), make("span", "", NAME));
    return LINK;
  }

  function makeHeader(BAR) {
    const PAGE = window.PAGE;
    const AS_TAB = tabs().includes(PAGE);
    const LOGO = image("/Resources/Prismal.webp", "brand-icon");
    LOGO.alt = "Prismal Logo";
    const BELOW = NAMED_BELOW.includes(PAGE);
    const WORDS = make("div", BELOW ? "brandText" : "brandText stacked");
    const SITE = make(PAGE === "home" ? "h2" : BELOW ? "p" : "h2", BELOW ? "logo" : "", BELOW ? "" : "Prismal Planning");
    SITE.setAttribute("translate", "no");
    if (BELOW) SITE.append(make("span", "logoStrong", "Prismal"), " Planning");
    WORDS.append(...(BELOW ? [SITE, make("p", "tagline", "Track • Plan • Learn")] : [make("h1", "", BAR.querySelector("h1").textContent), SITE]));
    const BRAND = make("div", "brand");
    BRAND.append(LOGO, WORDS);
    const NAV = make("nav", "navButtons");
    NAV.append(...buttonsFor(PAGE, AS_TAB).map(headerButton), headerButton("Logout"));
    NAV.setAttribute("aria-label", AS_TAB ? "Snapshot, menu, and logout" : "Pages");
    const HEADER = make("header");
    HEADER.append(BRAND, NAV);
    return HEADER;
  }

  // The header's buttons when Settings makes this page a tab, or not one anymore
  function setHeaderButtons(AS_TAB) {
    const NAV = document.querySelector("header .navButtons");
    const LOGOUT = NAV && NAV.querySelector(".logoutButton");
    if (!LOGOUT || AS_TAB === !NAV.querySelector("#menuBack")) return;
    NAV.replaceChildren(...buttonsFor(window.PAGE, AS_TAB).map(headerButton), LOGOUT);
    NAV.setAttribute("aria-label", AS_TAB ? "Snapshot, menu, and logout" : "Pages");
  }

  // ---------- The page, as the browser reads it ----------

  // Has the browser read all of an element? (Something comes after it)
  const isRead = (EL) => document.readyState !== "loading" || !!EL.nextSibling;

  function dress() {
    document.querySelectorAll('[data-style="modern"]').forEach(PART => PART.remove());
    document.querySelectorAll('template[data-style="classic"]').forEach((PART) => { if (isRead(PART)) PART.replaceWith(PART.content); });
    const BAR = document.querySelector("header.topBar");
    if (BAR && isRead(BAR)) BAR.replaceWith(makeHeader(BAR));
    // (The pages with no login keep their header, with Classic's pictures on its buttons)
    document.querySelectorAll("header.pageBar .navButton > svg").forEach((ICON) => {
      const NAME = ICON.parentElement.querySelector("span")?.textContent;
      if (BUTTONS[NAME]) ICON.replaceWith(image(ICONS + BUTTONS[NAME][1], "navIcon"));
    });
    // The tabs are in place from the start, since they stay while a page slides in from another tab
    const MAIN = document.querySelector("#transitionContainer > main");
    if (MAIN && window.PAGE !== "home" && window.PAGE_INFO[window.PAGE] && tabs().includes(window.PAGE) && !MAIN.querySelector(":scope > .pageTop")) {
      MAIN.prepend(makeTop());
    }
  }
  const WATCHER = new MutationObserver(dress);
  WATCHER.observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", () => {
    dress();
    WATCHER.disconnect();
    // The Help button: this page's help, floating over the page (Layout.js puts it just under the footer's line)
    const HELP = document.getElementById("helpView");
    if (!HELP || document.querySelector('.helpButton[data-toggle="helpView"]')) return;
    const BUTTON = make("button", "helpButton", "Help");
    BUTTON.type = "button";
    BUTTON.dataset.toggle = "helpView";
    BUTTON.setAttribute("aria-controls", "helpView");
    BUTTON.setAttribute("aria-expanded", "false");
    (document.querySelector("main .helpButton") || HELP).before(BUTTON);
  }, { once: true });

  // ---------- The tabs, and the info card ----------

  function makeTop() {
    const TOP = make("div", "pageTop");
    const NAV = make("nav");
    drawTabs(NAV);
    TOP.append(NAV);
    return TOP;
  }

  // The tabs, with this page's showing
  function drawTabs(NAV) {
    NAV.className = "pageTabs";
    NAV.setAttribute("aria-label", "Budget pages");
    NAV.replaceChildren(...tabs().map((PAGE) => {
      const INFO = window.PAGE_INFO[PAGE];
      const TAB = make("a", "pageTab");
      TAB.href = INFO.href;
      if (PAGE === window.PAGE) TAB.setAttribute("aria-current", "page");
      TAB.append(image(imageOf(INFO), `tabIcon${INFO.picture ? " tabPicture" : ""}`), make("span", "", INFO.short || INFO.name));
      return TAB;
    }));
  }

  const imageOf = (INFO) => INFO.picture || INFO.image;

  // A page's info card: what the page has for it (data-page-info: its buttons), or none, under its icon, name, and words
  function infoCard(PAGE, CARD) {
    const INFO = window.PAGE_INFO[PAGE];
    if (!CARD) {
      CARD = make("div", "controlsCard pageControls pageInfo");
      CARD.dataset.pageInfo = "";
    }
    if (CARD.querySelector(".cardHeader")) return CARD;
    const HEADER = make("div", "cardHeader");
    const ICON = make("span", `cardIcon${INFO.picture ? " pictureIcon" : ""}`);
    ICON.append(image(imageOf(INFO), ""));
    const HEADING = make("div", "cardHeading");
    const TITLE = make(NAMED_BELOW.includes(PAGE) ? "h1" : "h2", "cardTitle", INFO.name);
    const ABOUT = make("p", "cardSubtitle", INFO.line || INFO.about);
    HEADING.append(TITLE, ABOUT);
    // (Budget Pages.js writes the budget's name or an Equity count there on the pages with buttons of their own)
    if (!document.getElementById("pageTitle") && !CARD.matches(".pageInfo")) {
      TITLE.id = "pageTitle";
      ABOUT.id = "pageSubtitle";
    }
    HEADER.append(ICON, HEADING);
    CARD.prepend(HEADER);
    return CARD;
  }

  // This page laid out for the tabs (see the top): before it shows, and again when Settings changes them
  function arrange() {
    const PAGE = window.PAGE;
    const MAIN = document.querySelector("#transitionContainer main") || document.querySelector("main");
    if (!MAIN || !window.PAGE_INFO[PAGE] || window.PUBLIC_PAGE) return;
    // (Home is always a tab, with its own buttons beside them)
    if (PAGE === "home") {
      const HOME_TABS = MAIN.querySelector(":scope > .pageTop > .pageTabs");
      if (HOME_TABS) drawTabs(HOME_TABS);
      return;
    }
    const IS_TAB = tabs().includes(PAGE);
    let TOP = MAIN.querySelector(":scope > .pageTop");
    const INFO = infoCard(PAGE, MAIN.querySelector("[data-page-info]"));
    if (!INFO.isConnected) MAIN.prepend(INFO);
    if (IS_TAB) {
      if (!TOP) {
        TOP = makeTop();
        MAIN.prepend(TOP);
      } else drawTabs(TOP.querySelector(":scope > .pageTabs"));
      if (INFO.parentElement !== TOP) TOP.append(INFO);
    } else if (TOP) {
      TOP.before(INFO);
      TOP.remove();
    }
    document.documentElement.classList.toggle("isTabPage", IS_TAB);
    setHeaderButtons(IS_TAB);
  }

  return {
    slideIn: "tabSlide",       // html's class while a page slides in that way, and the container's while it slides out
    slideOut: "tab-slide-out",
    isWay: (WAY) => WAY === "tab",
    wayBetween: (FROM, TO) => tabs().includes(FROM) && tabs().includes(TO) ? "tab" : null,
    slidingPart,
    extraSeconds,
    // The page under the tabs, from where it's scrolled to below the screen. The header and the tabs stay: scrolled
    // down, they glide back to the top while the page slides out, so they're right where the next page's are.
    setDistance(SCROLL) {
      document.documentElement.style.setProperty("--SLIDE_DISTANCE", `${(window.innerHeight * 1.1) + SCROLL}px`);
      if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    },
    leave(CONTAINER, WAY, TO, DURATION_MS) {
      CONTAINER.classList.add("tab-slide-out");
      glideGlow(tabFor(TO), DURATION_MS);
    },
    // A glow that was sliding over when the page was left goes back where it belongs
    stay() {
      document.querySelectorAll(".tabGlow").forEach(GLOW => GLOW.remove());
      document.querySelectorAll(".pageTabs.isGliding").forEach(TABS => TABS.classList.remove("isGliding"));
      document.querySelectorAll(".isGlideTarget").forEach(TAB => TAB.classList.remove("isGlideTarget"));
    },
    arrange,
    // Where the Menu lists the pages that aren't tabs (null on other pages), and one's link: before Settings'
    menuLinks: () => document.querySelector(".menuLinks"),
    addMenuLink(LINKS, LINK, INFO) {
      // (Bob's has his picture beside his name, like Taxes')
      const NAME = make("span", INFO.picture ? "menuLinkName hasPicture" : "menuLinkName", INFO.picture ? "" : INFO.name);
      if (INFO.picture) NAME.append(image(INFO.picture, "menuLinkPicture"), make("span", "", INFO.name));
      LINK.append(NAME, make("span", "menuLinkAbout", INFO.about));
      LINKS.insertBefore(LINK, LINKS.querySelector('a.menuLink[href="/testing/settings.html"]'));
    }
  };
})();
