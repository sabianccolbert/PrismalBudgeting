// Modern's frame: the bar at the top and the dock at the bottom of every signed-in page (Home, the three pages the account
// picked, New Entry, Snapshot, and the Menu). Layout.js asks it which part of a page slides between them, how, and which
// of the dock's pages to mark; Classic's is Classic Page.js, with the same names. What the bar's and the dock's buttons do is
// Frame.js's.

window.PageFrame = (() => {
  "use strict";

  // ---------- Sliding from one page to another ----------

  // Every signed-in page has the bar and the dock, and going from one to another only what's between them slides, as if the
  // pages sat side by side in the dock's order: Home, the account's three, Snapshot, the Menu, then the Menu's pages. Going
  // to one further along slides left, and coming back slides right.
  const WAYS = { frameLeft: "toLeft", frameRight: "toRight" };

  // Does this page show the bar and the dock? (Not the front page, nor a Snapshot icon's page)
  const hasFrame = () => !!document.getElementById("dock") && !window.FRONT_PAGE && !document.documentElement.classList.contains("snapshotKey");

  function wayBetween(FROM, TO) {
    const IN_ORDER = [...BUDGET_TABS, "snapshot", ...MENU_PAGES];
    if (!hasFrame() || !IN_ORDER.includes(FROM) || !IN_ORDER.includes(TO)) return null;
    return IN_ORDER.indexOf(TO) > IN_ORDER.indexOf(FROM) ? "frameLeft" : "frameRight";
  }

  // ---------- The dock ----------

  // Home and the account's three (Layout.js keeps them once it's in, and changes them when Settings does)
  const tabs = () => (typeof BUDGET_TABS === "undefined" ? window.TAB_PAGES : BUDGET_TABS);

  // Its three pages, with this page's marked (the Menu's, on a page of the Menu's)
  function arrange() {
    const DOCK = document.querySelector("#dock .dockIn");
    if (!DOCK) return;
    const NOW = [...DOCK.querySelectorAll("a.dockTab")].slice(1, 4);
    tabs().slice(1).forEach((PAGE, SPOT) => {
      const TAB = NOW[SPOT];
      if (!TAB || TAB.dataset.page === PAGE) return;
      const INFO = window.PAGE_INFO[PAGE];
      const NAME = document.createElement("span");
      NAME.textContent = INFO.short || INFO.name;
      TAB.dataset.page = PAGE;
      TAB.href = INFO.href;
      TAB.replaceChildren(pageIcon(INFO, 21, "dockPicture"), NAME);
    });
    mark(window.PAGE);
  }

  // With other tabs picked than the page is written with, this file is in before the page is read (Boot.js OWN_DOCK): the
  // dock has them as soon as it's there, before it shows
  if (document.readyState === "loading") {
    const WATCHER = new MutationObserver(() => {
      if (!document.querySelector('#dock a.dockTab[data-page="menu"]')) return;
      WATCHER.disconnect();
      arrange();
    });
    WATCHER.observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener("DOMContentLoaded", () => WATCHER.disconnect(), { once: true });
  }

  // leaving: the page is on its way to that one, so the mark slides there from the tab it's on
  function mark(PAGE, leaving = false) {
    const TABS = [...document.querySelectorAll("#dock a.dockTab")];
    const WAS = leaving ? TABS.find(TAB => TAB.hasAttribute("aria-current")) : null;
    const OWN = TABS.find(TAB => TAB.dataset.page === PAGE) || (!tabs().includes(PAGE) && window.TAB_CHOICES.includes(PAGE) ? TABS.find(TAB => TAB.dataset.page === "menu") : null);
    for (const TAB of TABS) {
      if (TAB === OWN) TAB.setAttribute("aria-current", TAB.dataset.page === PAGE ? "page" : "true");
      else TAB.removeAttribute("aria-current");
    }
    if (!WAS || !OWN || WAS === OWN) return;
    const FROM = WAS.getBoundingClientRect();
    const TO = OWN.getBoundingClientRect();
    // (The mark is the tab's ::before: tide.css)
    window.Moves.play(OWN, [{ transform: `translateX(${FROM.left - TO.left}px)` }, { transform: "none" }], { duration: 320, pseudoElement: "::before" });
  }

  // A page's icon, or its picture (Bob's and Taxes')
  function pageIcon(INFO, SIZE, CLASS) {
    if (!INFO.picture) return window.Icons.icon(INFO.icon, SIZE);
    const IMG = document.createElement("img");
    if (CLASS) IMG.className = CLASS;
    IMG.src = window.assetUrl(INFO.picture);
    IMG.alt = "";
    return IMG;
  }

  return {
    slideIn: "frameSlide",       // html's class while a page slides in that way, and the container's while it slides out
    slideOut: "frame-slide-out",
    isWay: (WAY) => WAY in WAYS,
    wayBetween,
    slidingPart: () => document.querySelector("#transitionContainer > main"),
    // Just past the screen's side
    setDistance() {
      document.documentElement.style.setProperty("--SLIDE_DISTANCE", `${window.innerWidth * 1.1}px`);
    },
    // While a page slides out, the dock marks the one it's going to
    leave(CONTAINER, WAY, TO) {
      CONTAINER.classList.add("frame-slide-out", WAYS[WAY]);
      mark(TO, true);
    },
    stay: arrange, // (The page it was leaving stays after all, so the dock marks it again)
    arrange,
    // Where the Menu lists the pages that aren't on the dock (null on other pages), and one's link: first under Your Budget
    menuLinks: () => document.querySelector(".menuGroups"),
    addMenuLink(LINKS, LINK, INFO) {
      const WORDS = tabsElement("span", "menuLinkWords");
      WORDS.append(tabsElement("span", "menuLinkName", INFO.name), tabsElement("span", "menuLinkAbout", INFO.about));
      LINK.append(pageIcon(INFO, 26, "menuLinkPicture"), WORDS);
      const ITEM = tabsElement("li", "");
      ITEM.append(LINK);
      const YOURS = LINKS.querySelector("#menuBudget .menuLinks");
      YOURS.insertBefore(ITEM, [...YOURS.children].find(OTHER => !OTHER.querySelector("[data-tab-page]")) || null);
    }
  };
})();
