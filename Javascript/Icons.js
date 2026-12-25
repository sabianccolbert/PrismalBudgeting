// Icons: the small line drawings the bar, the dock, and the pages' buttons use, in the color of the words beside them. A
// page's markup has its own already drawn; scripts make theirs here. The entry types' marks are Sprites.js's and
// tide.css's (MARKS).

window.Icons = (() => {
  "use strict";

  // Each is a 24 by 24 drawing, all in lines
  const DRAWN = {
    home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
    snapshot: "M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z",
    kitchen: "M5 11h14v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM2.5 13H5M19 13h2.5M9 8c-1-1.5 1-2.5 0-4M14 8c-1-1.5 1-2.5 0-4",
    lists: "M10 6h10M10 12h10M10 18h10M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17",
    menu: "M4 7h16M4 12h16M4 17h16",
    plus: "M12 5v14M5 12h14",
    minus: "M5 12h14",
    left: "M14.5 6l-6 6 6 6",
    right: "M9.5 6l6 6-6 6",
    down: "M6 9.5l6 6 6-6",
    up: "M6 14.5l6-6 6 6",
    close: "M6 6l12 12M18 6L6 18",
    check: "M5 12.5l4.5 4.5L19 7.5",
    undo: "M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3",
    redo: "M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h3",
    search: "M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM16 16l4.5 4.5",
    eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
    calendar: "M4 6h16v14H4zM4 10h16M8 3.5V7M16 3.5V7",
    clock: "M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0zM12 7.5V12l3 2",
    bolt: "M13 3L5 13.5h6L10 21l8.5-11H12z",
    bell: "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4",
    share: "M12 15V4M8 7.5L12 3.5l4 4M6 11.5H5v9h14v-9h-1",
    gear: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8",
    logout: "M10 4H5v16h5M14 8l4 4-4 4M18 12H9",
    lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
    drag: "M5 9h14M5 15h14",
    trash: "M5 7h14M9.5 7V4.5h5V7M7 7l1 13h8l1-13",
    pencil: "M5 19l1-4L16.5 4.5l3 3L9 18z",
    copy: "M8.5 8.5H20V20H8.5zM15.5 8.5V4H4v11.5h4.5",
    user: "M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM5 20c.5-4 3.5-6 7-6s6.5 2 7 6",
    sheet: "M4 4h16v16H4zM4 9.5h16M4 14.5h16M10 4v16",
    repeat: "M5 11V9.5A3.5 3.5 0 0 1 8.5 6H19M16 3l3 3-3 3M19 13v1.5a3.5 3.5 0 0 1-3.5 3.5H5M8 21l-3-3 3-3",
    scale: "M12 4v16M8 20h8M5 7h14M5 7l-2.5 6a3 3 0 0 0 5 0zM19 7l-2.5 6a3 3 0 0 0 5 0z",
    calc: "M5 3.5h14v17H5zM8 7h8M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01M8.5 15.5h.01M12 15.5h.01M15.5 15.5h.01",
    graph: "M4 4v16h16M7 15l4-5 3 3 5-7",
    log: "M6 3.5h9l4 4v13H6zM9 11h7M9 15h7M14.5 3.5V8H19",
    store: "M4 10v10h16V10M3 10l2-6h14l2 6zM9.5 20v-6h5v6",
    folder: "M3.5 6h6l2 2.5h9V19h-17z",
    more: "M6 12h.01M12 12h.01M18 12h.01",
    pin: "M12 21s6.5-6 6.5-11a6.5 6.5 0 0 0-13 0c0 5 6.5 11 6.5 11zM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z",
    note: "M5 4h14v10l-5 6H5zM14 20v-6h5",
    grip: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"
  };
  const SVG = "http://www.w3.org/2000/svg";

  // The two styles, each a 72 by 40 drawing of a page: Modern's bar, weeks with the water across them, and dock; and
  // Classic's header, tabs, and calendar
  const STYLES_DRAWN = {
    modern: "M4 5h14M58 5h10M6 10h60v18H6zM21 10v18M36 10v18M51 10v18M6 22c7-5 12 3 20 0s12-6 20-2 13 2 20-2M20 32.5h32a2.5 2.5 0 0 1 0 5H20a2.5 2.5 0 0 1 0-5z",
    classic: "M6 3h60v8H6zM28 7h16M9 14h12v5H9zM23 14h12v5H23zM37 14h12v5H37zM51 14h12v5H51zM6 22h60v15H6zM6 29.5h60M21 22v15M36 22v15M51 22v15"
  };

  // A drawing's lines, for the words' color
  function drawing(className, lines, width, height) {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("class", className);
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    const path = document.createElementNS(SVG, "path");
    path.setAttribute("d", lines || "");
    svg.append(path);
    return svg;
  }

  // An icon, size pixels wide and tall
  function icon(name, size = 22) {
    const svg = drawing("icon", DRAWN[name], 24, 24);
    svg.setAttribute("width", size);
    svg.setAttribute("height", size);
    return svg;
  }

  // A style's drawing ("modern" or "classic")
  const styleDrawing = (name) => drawing("styleDrawing", STYLES_DRAWN[name], 72, 40);

  // An entry's mark by its kind ("cost", "hiddenUp"...), which says nothing by itself: the words beside it do
  function mark(kind, className = "") {
    const span = document.createElement("span");
    span.className = `mark${className ? ` ${className}` : ""}`;
    span.dataset.mark = kind;
    span.setAttribute("aria-hidden", "true");
    return span;
  }

  return { icon, mark, styleDrawing, has: (name) => name in DRAWN };
})();
