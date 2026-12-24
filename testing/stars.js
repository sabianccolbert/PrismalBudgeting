// Testing, the stars behind every page: each theme's own (THEME_STARS), drifting and joined by faint lines, and moved by
// the pointer, a tap, or the site's hidden keys. It's only decoration: it holds still when less motion is asked for.
"use strict";

/* ===============================
 *  WHAT EACH THEME'S STARS ARE
 * =============================== */
// sprites: the drawings its stars are, each star keeping one (a kind with a color is [kind, "r, g, b"]; none: plain dots
// in the theme's color); link: the lines between stars; ring: around the pointer and a tap; paddle: the keys' paddles
const THEME_STARS = {
  prismal: { ring: "189, 196, 255", paddle: "255, 255, 255" },
  professional: { sprites: [["dot", "100, 116, 139"]], link: "148, 163, 184", ring: "100, 116, 139", paddle: "71, 85, 105" },
  dark: { sprites: [["dot", "200, 208, 218"]], link: "95, 106, 122", ring: "156, 163, 175", paddle: "229, 231, 235" },
  spooky: { sprites: ["ember", "ember", "bat"], link: "120, 24, 30", ring: "190, 30, 30", paddle: "230, 210, 200" },
  elements: { sprites: ["flame", "drop", "leaf", "wind"], link: "130, 116, 100", ring: "214, 196, 160", paddle: "240, 230, 210" },
  poison: { sprites: ["bubble", "spore", "bubble"], link: "112, 74, 156", ring: "140, 255, 100", paddle: "200, 255, 180" },
  blue: { ring: "225, 238, 255", paddle: "255, 255, 255" },
  fall: { sprites: [["maple", "232, 67, 46"], ["maple", "255, 138, 42"], ["maple", "242, 178, 52"], ["maple", "180, 86, 28"], "acorn", "pumpkin"], link: "150, 88, 46", ring: "255, 170, 90", paddle: "255, 225, 190" },
  winter: { sprites: [["snowflake", "110, 160, 215"], ["snowflake", "110, 160, 215"], ["snow", "120, 170, 220"], ["snow", "120, 170, 220"]], link: "120, 165, 212", ring: "58, 130, 200", paddle: "30, 80, 140" },
  festive: { sprites: [["bauble", "230, 57, 70"], ["bauble", "242, 193, 78"], ["bauble", "46, 158, 91"], "holly", ["snowflake", "200, 230, 255"], "goldStar", "candyCane"], link: "140, 118, 62", ring: "242, 193, 78", paddle: "255, 240, 210" },
  floral: { sprites: [["blossom", "255, 158, 200"], ["blossom", "196, 170, 255"], ["blossom", "255, 196, 160"], ["petal", "255, 170, 205"], ["petal", "214, 190, 255"], ["heart", "255, 150, 190"]], link: "214, 150, 190", ring: "236, 110, 170", paddle: "150, 70, 120" },
  digital: { sprites: [["pixel", "0, 255, 136"], ["pixel", "125, 255, 185"], ["pixel", "0, 196, 106"], "bit0", "bit1"], link: "0, 150, 80", ring: "0, 255, 136", paddle: "125, 255, 185" },
  love: { sprites: [["heart", "255, 120, 150"], ["heart", "230, 50, 80"], ["heart", "255, 175, 195"], ["petal", "255, 160, 180"]], link: "230, 150, 170", ring: "217, 41, 68", paddle: "150, 40, 70" },
  clovers: { sprites: [["clover", "155, 232, 168"], ["clover", "110, 200, 135"], ["fourLeaf", "190, 245, 200"], ["clover", "205, 213, 209"]], link: "78, 134, 102", ring: "190, 240, 200", paddle: "230, 238, 232" },
  playful: { sprites: [["egg", "255, 190, 90"], ["egg", "120, 200, 245"], ["egg", "255, 150, 190"], ["egg", "170, 225, 150"], "chick", ["bunny", "206, 188, 240"]], link: "150, 186, 228", ring: "240, 93, 150", paddle: "90, 80, 150" },
  mechanical: { sprites: [["gear", "176, 128, 74"], ["gear", "150, 156, 162"], ["nut", "130, 120, 108"], ["gear", "110, 100, 90"]], link: "116, 106, 94", ring: "196, 154, 90", paddle: "224, 218, 208" }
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

// A path through points ([x, y] pairs), closed
function outline(pen, points) {
  pen.beginPath();
  points.forEach(([x, y], at) => (at ? pen.lineTo(x, y) : pen.moveTo(x, y)));
  pen.closePath();
}

// A digit from BIT_ROWS in glowing green blocks
function drawBit(pen, digit) {
  pen.shadowColor = "rgba(0, 255, 136, 0.8)";
  pen.shadowBlur = 6;
  pen.fillStyle = "rgb(0, 255, 136)";
  digit.forEach((blocks, y) => [...blocks].forEach((on, x) => {
    if (on === "1") pen.fillRect(17 + x * 6, 11 + y * 6, 5, 5);
  }));
}

// A clover in color: its heart-shaped leaves around the middle, and a stem curving down
function drawClover(pen, color, leaves) {
  pen.strokeStyle = `rgba(${color}, 0.85)`;
  pen.lineWidth = 2.6;
  pen.lineCap = "round";
  pen.beginPath();
  pen.moveTo(32, 32);
  pen.quadraticCurveTo(35, 48, 44, 58);
  pen.stroke();
  pen.save();
  pen.translate(32, 32);
  for (let leaf = 0; leaf < leaves; leaf++) {
    pen.save();
    pen.rotate((leaf * Math.PI * 2) / leaves);
    pen.beginPath();
    pen.moveTo(0, 0);
    pen.bezierCurveTo(-14, -8, -14, -24, -6, -24);
    pen.bezierCurveTo(-3, -24, 0, -21, 0, -17);
    pen.bezierCurveTo(0, -21, 3, -24, 6, -24);
    pen.bezierCurveTo(14, -24, 14, -8, 0, 0);
    pen.closePath();
    const fill = pen.createLinearGradient(0, -24, 0, 0);
    fill.addColorStop(0, "rgba(255, 255, 255, 0.5)");
    fill.addColorStop(0.3, `rgb(${color})`);
    fill.addColorStop(1, `rgb(${color})`);
    pen.fillStyle = fill;
    pen.fill();
    pen.restore();
  }
  pen.restore();
}

// How each drawn sprite looks (on a SPRITE_PX square, centered), how big it is next to a star its size (scale), and
// whether it stays upright (a flame, a drop, or a bat only tilts a little) or level (a pixel or a digit doesn't turn at
// all) instead of turning with its star
const SPRITE_PX = 64;
const SPRITE_KINDS = {
  // A soft round dot, in color
  dot: { scale: 0.75, draw(pen, color) {
    const glow = pen.createRadialGradient(32, 32, 0, 32, 32, 30);
    glow.addColorStop(0, `rgba(${color}, 1)`);
    glow.addColorStop(0.35, `rgba(${color}, 0.75)`);
    glow.addColorStop(1, `rgba(${color}, 0)`);
    pen.fillStyle = glow;
    pen.fillRect(0, 0, SPRITE_PX, SPRITE_PX);
  } },
  // A glowing ember: white-hot, then orange, then red
  ember: { scale: 0.9, draw(pen) {
    const glow = pen.createRadialGradient(32, 32, 0, 32, 32, 30);
    glow.addColorStop(0, "rgba(255, 244, 200, 1)");
    glow.addColorStop(0.2, "rgba(255, 170, 60, 0.95)");
    glow.addColorStop(0.5, "rgba(220, 40, 20, 0.5)");
    glow.addColorStop(1, "rgba(120, 0, 0, 0)");
    pen.fillStyle = glow;
    pen.fillRect(0, 0, SPRITE_PX, SPRITE_PX);
  } },
  // A bat: a dark shape with a red glow around its edge, and red eyes
  bat: { scale: 2.4, upright: true, draw(pen) {
    pen.beginPath();
    pen.moveTo(4, 26);
    pen.quadraticCurveTo(12, 18, 22, 24);
    pen.lineTo(27, 22);
    pen.lineTo(28.5, 16);
    pen.lineTo(30.5, 22.5);
    pen.lineTo(33.5, 22.5);
    pen.lineTo(35.5, 16);
    pen.lineTo(37, 22);
    pen.lineTo(42, 24);
    pen.quadraticCurveTo(52, 18, 60, 26);
    pen.quadraticCurveTo(58, 32, 53, 33);
    pen.quadraticCurveTo(50, 30, 45, 35);
    pen.quadraticCurveTo(41, 34, 37, 40);
    pen.lineTo(32, 45);
    pen.lineTo(27, 40);
    pen.quadraticCurveTo(23, 34, 19, 35);
    pen.quadraticCurveTo(14, 30, 11, 33);
    pen.quadraticCurveTo(6, 32, 4, 26);
    pen.closePath();
    pen.shadowColor = "rgba(255, 40, 40, 0.9)";
    pen.shadowBlur = 5;
    pen.fillStyle = "#16030a";
    pen.fill();
    pen.fill(); // (Twice, for a stronger glow)
    pen.shadowBlur = 0;
    pen.fillStyle = "#ff3030";
    pen.fillRect(29.6, 25, 1.8, 1.6);
    pen.fillRect(32.6, 25, 1.8, 1.6);
  } },
  // A flame, flat and matte: gold at its base to red at its tip, with a paler core
  flame: { scale: 1.7, upright: true, draw(pen) {
    pen.beginPath();
    pen.moveTo(32, 6);
    pen.bezierCurveTo(40, 20, 50, 30, 46, 44);
    pen.bezierCurveTo(43, 54, 36, 58, 32, 58);
    pen.bezierCurveTo(28, 58, 21, 54, 18, 44);
    pen.bezierCurveTo(14, 30, 24, 20, 32, 6);
    pen.closePath();
    const fill = pen.createLinearGradient(0, 58, 0, 6);
    fill.addColorStop(0, "#f0b24a");
    fill.addColorStop(0.45, "#e0703a");
    fill.addColorStop(1, "#b5432a");
    pen.fillStyle = fill;
    pen.fill();
    pen.beginPath();
    pen.moveTo(32, 28);
    pen.bezierCurveTo(37, 36, 40, 44, 37, 50);
    pen.bezierCurveTo(35, 54, 29, 54, 27, 50);
    pen.bezierCurveTo(24, 44, 27, 36, 32, 28);
    pen.closePath();
    pen.fillStyle = "#f6d27a";
    pen.fill();
  } },
  // A drop of water, with a little shine
  drop: { scale: 1.4, upright: true, draw(pen) {
    pen.beginPath();
    pen.moveTo(32, 6);
    pen.bezierCurveTo(36, 18, 48, 30, 48, 40);
    pen.arc(32, 40, 16, 0, Math.PI, false);
    pen.bezierCurveTo(16, 30, 28, 18, 32, 6);
    pen.closePath();
    const fill = pen.createLinearGradient(0, 6, 0, 56);
    fill.addColorStop(0, "#9fd3e3");
    fill.addColorStop(0.6, "#3a87a8");
    fill.addColorStop(1, "#2a5f7a");
    pen.fillStyle = fill;
    pen.fill();
    pen.fillStyle = "rgba(255, 255, 255, 0.45)";
    pen.beginPath();
    pen.ellipse(26, 40, 3, 6, -0.3, 0, Math.PI * 2);
    pen.fill();
  } },
  // A leaf, moss green, with its vein
  leaf: { scale: 1.6, draw(pen) {
    pen.beginPath();
    pen.moveTo(10, 54);
    pen.bezierCurveTo(10, 24, 30, 8, 56, 8);
    pen.bezierCurveTo(56, 34, 40, 54, 10, 54);
    pen.closePath();
    const fill = pen.createLinearGradient(10, 54, 56, 8);
    fill.addColorStop(0, "#5f6d34");
    fill.addColorStop(1, "#8a9a4e");
    pen.fillStyle = fill;
    pen.fill();
    pen.strokeStyle = "rgba(230, 225, 190, 0.55)";
    pen.lineWidth = 2;
    pen.beginPath();
    pen.moveTo(13, 51);
    pen.lineTo(50, 14);
    pen.stroke();
  } },
  // A gust of air: two pale curls
  wind: { scale: 1.8, draw(pen) {
    pen.strokeStyle = "rgba(205, 225, 232, 0.9)";
    pen.lineWidth = 3.5;
    pen.lineCap = "round";
    pen.beginPath();
    pen.moveTo(8, 26);
    pen.bezierCurveTo(24, 20, 40, 32, 50, 24);
    pen.bezierCurveTo(58, 18, 52, 8, 44, 12);
    pen.stroke();
    pen.beginPath();
    pen.moveTo(14, 40);
    pen.bezierCurveTo(28, 34, 42, 46, 54, 40);
    pen.stroke();
  } },
  // A toxic green bubble, with a shine
  bubble: { scale: 1.3, draw(pen) {
    const fill = pen.createRadialGradient(28, 26, 2, 32, 32, 26);
    fill.addColorStop(0, "rgba(190, 255, 160, 0.35)");
    fill.addColorStop(0.8, "rgba(90, 230, 60, 0.18)");
    fill.addColorStop(1, "rgba(90, 230, 60, 0)");
    pen.fillStyle = fill;
    pen.beginPath();
    pen.arc(32, 32, 26, 0, Math.PI * 2);
    pen.fill();
    pen.strokeStyle = "rgba(140, 255, 100, 0.95)";
    pen.lineWidth = 2.5;
    pen.beginPath();
    pen.arc(32, 32, 24, 0, Math.PI * 2);
    pen.stroke();
    pen.strokeStyle = "rgba(255, 255, 255, 0.8)";
    pen.beginPath();
    pen.arc(32, 32, 17, 3.6, 4.6);
    pen.stroke();
  } },
  // A purple spore
  spore: { scale: 0.9, draw(pen) {
    const glow = pen.createRadialGradient(32, 32, 0, 32, 32, 30);
    glow.addColorStop(0, "rgba(240, 200, 255, 1)");
    glow.addColorStop(0.3, "rgba(170, 80, 240, 0.8)");
    glow.addColorStop(1, "rgba(100, 20, 160, 0)");
    pen.fillStyle = glow;
    pen.fillRect(0, 0, SPRITE_PX, SPRITE_PX);
  } },
  // A maple leaf in color, lighter at its top and darker at its base, with its veins and stem
  maple: { scale: 1.9, draw(pen, color) {
    outline(pen, MAPLE_LEAF);
    pen.fillStyle = `rgb(${color})`;
    pen.fill();
    pen.globalCompositeOperation = "source-atop";
    const shade = pen.createLinearGradient(0, 4, 0, 48);
    shade.addColorStop(0, "rgba(255, 255, 255, 0.2)");
    shade.addColorStop(1, "rgba(60, 20, 0, 0.35)");
    pen.fillStyle = shade;
    pen.fillRect(0, 0, SPRITE_PX, SPRITE_PX);
    pen.globalCompositeOperation = "source-over";
    pen.strokeStyle = "rgba(90, 30, 10, 0.5)";
    pen.lineWidth = 1.2;
    pen.beginPath();
    for (const [x, y] of [[32, 8], [54, 27], [10, 27], [44, 41], [20, 41]]) {
      pen.moveTo(32, 44);
      pen.lineTo(x, y);
    }
    pen.stroke();
    pen.strokeStyle = "rgb(110, 60, 25)";
    pen.lineWidth = 2;
    pen.lineCap = "round";
    pen.beginPath();
    pen.moveTo(32, 46);
    pen.lineTo(32, 58);
    pen.stroke();
  } },
  // An acorn: its brown cap and stem over a tan nut, with a shine
  acorn: { scale: 1.3, upright: true, draw(pen) {
    const nut = pen.createLinearGradient(20, 28, 44, 58);
    nut.addColorStop(0, "#d99c58");
    nut.addColorStop(1, "#8a5426");
    pen.fillStyle = nut;
    pen.beginPath();
    pen.ellipse(32, 40, 11, 15, 0, 0, Math.PI * 2);
    pen.fill();
    pen.fillStyle = "rgba(255, 240, 210, 0.35)";
    pen.beginPath();
    pen.ellipse(27, 41, 2.5, 6, 0.2, 0, Math.PI * 2);
    pen.fill();
    pen.fillStyle = "#6b4423";
    pen.beginPath();
    pen.moveTo(17, 31);
    pen.bezierCurveTo(17, 17, 47, 17, 47, 31);
    pen.quadraticCurveTo(32, 35, 17, 31);
    pen.fill();
    pen.strokeStyle = "rgba(40, 24, 10, 0.55)";
    pen.lineWidth = 1;
    pen.beginPath();
    for (const x of [22, 27, 32, 37, 42]) {
      pen.moveTo(x - 2, 24);
      pen.lineTo(x + 2, 30);
    }
    pen.stroke();
    pen.strokeStyle = "#5a3a1c";
    pen.lineWidth = 2.5;
    pen.lineCap = "round";
    pen.beginPath();
    pen.moveTo(32, 21);
    pen.quadraticCurveTo(33, 15, 36, 12);
    pen.stroke();
  } },
  // A pumpkin: orange ribs, a shine, and its green stem and leaf
  pumpkin: { scale: 1.6, upright: true, draw(pen) {
    for (const [x, width, color] of [[17, 11, "#c2410c"], [47, 11, "#c2410c"], [24, 12, "#e8661a"], [40, 12, "#e8661a"], [32, 12, "#ff8a2a"]]) {
      pen.fillStyle = color;
      pen.beginPath();
      pen.ellipse(x, 40, width, 15, 0, 0, Math.PI * 2);
      pen.fill();
    }
    pen.fillStyle = "rgba(255, 220, 160, 0.35)";
    pen.beginPath();
    pen.ellipse(28, 34, 3, 6, -0.3, 0, Math.PI * 2);
    pen.fill();
    pen.fillStyle = "#5b6b2a";
    pen.beginPath();
    pen.moveTo(30, 27);
    pen.lineTo(34, 27);
    pen.quadraticCurveTo(35, 20, 39, 17);
    pen.lineTo(37, 15);
    pen.quadraticCurveTo(31, 19, 30, 27);
    pen.fill();
    pen.fillStyle = "#6f8f2f";
    pen.beginPath();
    pen.ellipse(25, 22, 6, 3, -0.5, 0, Math.PI * 2);
    pen.fill();
  } },
  // A snowflake: six white arms with branches, edged in color so it shows on a light page too
  snowflake: { scale: 1.5, draw(pen, color) {
    const arms = (style, width) => {
      pen.strokeStyle = style;
      pen.lineWidth = width;
      pen.lineCap = "round";
      for (let arm = 0; arm < 6; arm++) {
        pen.save();
        pen.translate(32, 32);
        pen.rotate((arm * Math.PI) / 3);
        pen.beginPath();
        pen.moveTo(0, 0);
        pen.lineTo(0, -26);
        for (const [along, out] of [[10, 7], [18, 5]]) {
          pen.moveTo(0, -along);
          pen.lineTo(-out, -along - out);
          pen.moveTo(0, -along);
          pen.lineTo(out, -along - out);
        }
        pen.stroke();
        pen.restore();
      }
    };
    arms(`rgba(${color}, 0.55)`, 5);
    arms("rgba(255, 255, 255, 0.98)", 2.4);
  } },
  // A soft flake of snow: white, with an edge of color
  snow: { scale: 0.8, draw(pen, color) {
    const glow = pen.createRadialGradient(32, 32, 0, 32, 32, 30);
    glow.addColorStop(0, "rgba(255, 255, 255, 1)");
    glow.addColorStop(0.45, "rgba(255, 255, 255, 0.9)");
    glow.addColorStop(0.62, `rgba(${color}, 0.55)`);
    glow.addColorStop(1, `rgba(${color}, 0)`);
    pen.fillStyle = glow;
    pen.fillRect(0, 0, SPRITE_PX, SPRITE_PX);
  } },
  // An ornament in color: a shiny ball with a gold band, cap, and hook
  bauble: { scale: 1.3, upright: true, draw(pen, color) {
    const ball = pen.createRadialGradient(26, 31, 1, 32, 38, 20);
    ball.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    ball.addColorStop(0.25, `rgb(${color})`);
    ball.addColorStop(1, `rgb(${color})`);
    pen.fillStyle = ball;
    pen.beginPath();
    pen.arc(32, 38, 19, 0, Math.PI * 2);
    pen.fill();
    pen.globalCompositeOperation = "source-atop";
    const shade = pen.createRadialGradient(28, 33, 8, 32, 38, 22);
    shade.addColorStop(0, "rgba(0, 0, 0, 0)");
    shade.addColorStop(1, "rgba(0, 0, 0, 0.4)");
    pen.fillStyle = shade;
    pen.fillRect(0, 0, SPRITE_PX, SPRITE_PX);
    pen.globalCompositeOperation = "source-over";
    pen.strokeStyle = "rgba(255, 236, 170, 0.75)";
    pen.lineWidth = 1.6;
    pen.beginPath();
    pen.ellipse(32, 38, 19, 5, 0, 0, Math.PI);
    pen.stroke();
    const cap = pen.createLinearGradient(27, 0, 37, 0);
    cap.addColorStop(0, "#b8892a");
    cap.addColorStop(0.5, "#ffe08a");
    cap.addColorStop(1, "#b8892a");
    pen.fillStyle = cap;
    pen.fillRect(27, 15, 10, 6);
    pen.strokeStyle = "#d9b44a";
    pen.lineWidth = 1.5;
    pen.beginPath();
    pen.arc(32, 12, 3.5, Math.PI * 0.9, Math.PI * 2.1);
    pen.stroke();
  } },
  // Holly: two spiky green leaves and three red berries
  holly: { scale: 1.5, draw(pen) {
    for (const [x, y, turn] of [[30, 34, -2.6], [34, 34, -0.55]]) {
      pen.save();
      pen.translate(x, y);
      pen.rotate(turn);
      outline(pen, HOLLY_LEAF);
      pen.fillStyle = "#1d7a3c";
      pen.fill();
      pen.strokeStyle = "rgba(150, 230, 170, 0.6)";
      pen.lineWidth = 1;
      pen.beginPath();
      pen.moveTo(1, 0);
      pen.lineTo(25, 0);
      pen.stroke();
      pen.restore();
    }
    for (const [x, y] of [[28, 38], [36, 38], [32, 32]]) {
      const berry = pen.createRadialGradient(x - 1.5, y - 1.5, 0.5, x, y, 5);
      berry.addColorStop(0, "#ff8a8a");
      berry.addColorStop(0.4, "#e01e2e");
      berry.addColorStop(1, "#8a0a14");
      pen.fillStyle = berry;
      pen.beginPath();
      pen.arc(x, y, 4.6, 0, Math.PI * 2);
      pen.fill();
    }
  } },
  // A glowing gold star with five points
  goldStar: { scale: 1.2, draw(pen) {
    pen.beginPath();
    for (let point = 0; point < 10; point++) {
      const reach = point % 2 ? 9 : 22;
      const angle = -Math.PI / 2 + (point * Math.PI) / 5;
      pen.lineTo(32 + reach * Math.cos(angle), 32 + reach * Math.sin(angle));
    }
    pen.closePath();
    pen.shadowColor = "rgba(255, 210, 90, 0.9)";
    pen.shadowBlur = 8;
    const fill = pen.createLinearGradient(0, 10, 0, 54);
    fill.addColorStop(0, "#fff1b0");
    fill.addColorStop(0.5, "#f2c14e");
    fill.addColorStop(1, "#c8901a");
    pen.fillStyle = fill;
    pen.fill();
  } },
  // A candy cane: white, striped red
  candyCane: { scale: 1.6, upright: true, draw(pen) {
    const cane = () => {
      pen.beginPath();
      pen.moveTo(38, 56);
      pen.lineTo(38, 22);
      pen.arc(30, 22, 8, 0, Math.PI, true);
      pen.lineTo(22, 28);
    };
    pen.lineCap = "round";
    pen.lineWidth = 7.5;
    pen.strokeStyle = "#fffaf0";
    cane();
    pen.stroke();
    pen.lineCap = "butt";
    pen.setLineDash([4.5, 4.5]);
    pen.strokeStyle = "#e01e2e";
    cane();
    pen.stroke();
    pen.setLineDash([]);
  } },
  // A flower in color: five petals, white toward its middle, around a yellow center
  blossom: { scale: 1.4, draw(pen, color) {
    pen.translate(32, 32);
    for (let petal = 0; petal < 5; petal++) {
      pen.save();
      pen.rotate((petal * Math.PI * 2) / 5);
      const fill = pen.createRadialGradient(0, -5, 1, 0, -12, 14);
      fill.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      fill.addColorStop(0.45, `rgb(${color})`);
      fill.addColorStop(1, `rgb(${color})`);
      pen.fillStyle = fill;
      pen.beginPath();
      pen.ellipse(0, -13, 8.5, 13, 0, 0, Math.PI * 2);
      pen.fill();
      pen.strokeStyle = "rgba(150, 60, 110, 0.22)";
      pen.lineWidth = 1;
      pen.stroke();
      pen.restore();
    }
    pen.fillStyle = "#ffd77a";
    pen.beginPath();
    pen.arc(0, 0, 5.5, 0, Math.PI * 2);
    pen.fill();
  } },
  // A petal in color, paler toward its notched tip
  petal: { scale: 1, draw(pen, color) {
    pen.beginPath();
    pen.moveTo(32, 54);
    pen.bezierCurveTo(14, 44, 16, 18, 28, 10);
    pen.lineTo(32, 15);
    pen.lineTo(36, 10);
    pen.bezierCurveTo(48, 18, 50, 44, 32, 54);
    pen.closePath();
    const fill = pen.createLinearGradient(0, 54, 0, 10);
    fill.addColorStop(0, `rgb(${color})`);
    fill.addColorStop(1, "rgb(255, 245, 250)");
    pen.fillStyle = fill;
    pen.fill();
    pen.strokeStyle = "rgba(200, 90, 140, 0.35)";
    pen.lineWidth = 1.2;
    pen.stroke();
  } },
  // A heart in color, with a shine at its top
  heart: { scale: 1, upright: true, draw(pen, color) {
    pen.beginPath();
    pen.moveTo(32, 52);
    pen.bezierCurveTo(10, 38, 10, 16, 24, 16);
    pen.bezierCurveTo(29, 16, 32, 20, 32, 24);
    pen.bezierCurveTo(32, 20, 35, 16, 40, 16);
    pen.bezierCurveTo(54, 16, 54, 38, 32, 52);
    pen.closePath();
    const fill = pen.createLinearGradient(0, 16, 0, 52);
    fill.addColorStop(0, "rgba(255, 255, 255, 0.9)");
    fill.addColorStop(0.35, `rgb(${color})`);
    fill.addColorStop(1, `rgb(${color})`);
    pen.fillStyle = fill;
    pen.fill();
    pen.strokeStyle = "rgba(200, 80, 140, 0.35)";
    pen.lineWidth = 1.2;
    pen.stroke();
  } },
  // A glowing square pixel in color, its top edge lit
  pixel: { scale: 0.7, level: true, draw(pen, color) {
    pen.shadowColor = `rgba(${color}, 0.9)`;
    pen.shadowBlur = 10;
    pen.fillStyle = `rgb(${color})`;
    pen.fillRect(20, 20, 24, 24);
    pen.shadowBlur = 0;
    pen.fillStyle = "rgba(255, 255, 255, 0.35)";
    pen.fillRect(20, 20, 24, 5);
  } },
  // A 0 and a 1, in green blocks
  bit0: { scale: 1.5, level: true, draw(pen) { drawBit(pen, BIT_ROWS[0]); } },
  bit1: { scale: 1.5, level: true, draw(pen) { drawBit(pen, BIT_ROWS[1]); } },
  // A clover in color: three leaves, or four, and a stem
  clover: { scale: 1.5, draw(pen, color) { drawClover(pen, color, 3); } },
  fourLeaf: { scale: 1.6, draw(pen, color) { drawClover(pen, color, 4); } },
  // A painted egg in color, with a white stripe, a zigzag, and dots
  egg: { scale: 1.4, upright: true, draw(pen, color) {
    pen.beginPath();
    pen.ellipse(32, 34, 16, 22, 0, 0, Math.PI * 2);
    const shell = pen.createLinearGradient(0, 12, 0, 56);
    shell.addColorStop(0, "rgba(255, 255, 255, 0.92)");
    shell.addColorStop(0.3, `rgb(${color})`);
    shell.addColorStop(1, `rgb(${color})`);
    pen.fillStyle = shell;
    pen.fill();
    pen.strokeStyle = "rgba(90, 80, 150, 0.3)";
    pen.lineWidth = 1.2;
    pen.stroke();
    pen.save();
    pen.clip();
    pen.strokeStyle = "rgba(255, 255, 255, 0.95)";
    pen.lineWidth = 3;
    pen.lineCap = "round";
    pen.beginPath();
    pen.moveTo(14, 30);
    pen.quadraticCurveTo(32, 38, 50, 30);
    pen.stroke();
    pen.lineWidth = 2.2;
    pen.beginPath();
    pen.moveTo(15, 44);
    for (let step = 1; step <= 6; step++) pen.lineTo(15 + step * 6, step % 2 ? 39 : 44);
    pen.stroke();
    pen.fillStyle = "rgba(255, 255, 255, 0.95)";
    for (const [x, y] of [[26, 20], [34, 18], [40, 23]]) {
      pen.beginPath();
      pen.arc(x, y, 1.9, 0, Math.PI * 2);
      pen.fill();
    }
    pen.restore();
  } },
  // A little yellow chick: a round body, its head, an eye, a beak, and a wing
  chick: { scale: 1.3, upright: true, draw(pen) {
    pen.fillStyle = "#ffd65c";
    pen.beginPath();
    pen.arc(32, 40, 16, 0, Math.PI * 2);
    pen.fill();
    pen.beginPath();
    pen.arc(40, 24, 11, 0, Math.PI * 2);
    pen.fill();
    pen.fillStyle = "#f0b93a";
    pen.beginPath();
    pen.ellipse(28, 40, 8, 6, 0.3, 0, Math.PI * 2);
    pen.fill();
    pen.fillStyle = "#ef8a2c";
    pen.beginPath();
    pen.moveTo(50, 22);
    pen.lineTo(58, 25);
    pen.lineTo(50, 28);
    pen.closePath();
    pen.fill();
    pen.fillStyle = "#3a2c5c";
    pen.beginPath();
    pen.arc(43, 22, 1.8, 0, Math.PI * 2);
    pen.fill();
  } },
  // A bunny's head in color: two long ears, pink inside, and a face
  bunny: { scale: 1.5, upright: true, draw(pen, color) {
    pen.fillStyle = `rgb(${color})`;
    for (const [x, turn] of [[24, -0.14], [40, 0.14]]) {
      pen.beginPath();
      pen.ellipse(x, 18, 6, 15, turn, 0, Math.PI * 2);
      pen.fill();
    }
    pen.beginPath();
    pen.arc(32, 41, 15, 0, Math.PI * 2);
    pen.fill();
    pen.fillStyle = "#ffb6cc";
    for (const [x, turn] of [[24, -0.14], [40, 0.14]]) {
      pen.beginPath();
      pen.ellipse(x, 19, 2.8, 10, turn, 0, Math.PI * 2);
      pen.fill();
    }
    pen.beginPath();
    pen.arc(32, 44, 2.2, 0, Math.PI * 2);
    pen.fill();
    pen.fillStyle = "#3a2c5c";
    for (const x of [26, 38]) {
      pen.beginPath();
      pen.arc(x, 38, 1.9, 0, Math.PI * 2);
      pen.fill();
    }
  } },
  // A gear in color: eight teeth around a ring with a hole, lighter on one side like metal
  gear: { scale: 1.9, draw(pen, color) {
    pen.save();
    pen.translate(32, 32);
    pen.fillStyle = `rgb(${color})`;
    for (let tooth = 0; tooth < 8; tooth++) {
      pen.save();
      pen.rotate((tooth * Math.PI) / 4);
      pen.fillRect(-5, -28, 10, 11);
      pen.restore();
    }
    pen.beginPath();
    pen.arc(0, 0, 20, 0, Math.PI * 2);
    pen.fill();
    pen.globalCompositeOperation = "source-atop";
    const shine = pen.createLinearGradient(-22, -22, 22, 22);
    shine.addColorStop(0, "rgba(255, 245, 225, 0.45)");
    shine.addColorStop(1, "rgba(0, 0, 0, 0.3)");
    pen.fillStyle = shine;
    pen.fillRect(-32, -32, 64, 64);
    pen.globalCompositeOperation = "destination-out";
    pen.beginPath();
    pen.arc(0, 0, 8, 0, Math.PI * 2);
    pen.fill();
    pen.restore();
  } },
  // A hex nut in color
  nut: { scale: 1.2, draw(pen, color) {
    const corners = Array.from({ length: 6 }, (_, at) => [32 + 24 * Math.cos((at * Math.PI) / 3), 32 + 24 * Math.sin((at * Math.PI) / 3)]);
    outline(pen, corners);
    const face = pen.createLinearGradient(10, 10, 54, 54);
    face.addColorStop(0, `rgba(${color}, 1)`);
    face.addColorStop(1, "rgba(30, 26, 22, 1)");
    pen.fillStyle = face;
    pen.fill();
    pen.strokeStyle = "rgba(255, 245, 225, 0.35)";
    pen.lineWidth = 1.5;
    pen.stroke();
    pen.globalCompositeOperation = "destination-out";
    pen.beginPath();
    pen.arc(32, 32, 10, 0, Math.PI * 2);
    pen.fill();
    pen.globalCompositeOperation = "source-over";
  } }
};

// Each drawing is made once, and kept: { image, scale, upright, level }
const drawn = new Map();
function spriteOf(sprite) {
  const [kind, color = ""] = [sprite].flat();
  const key = `${kind}:${color}`;
  if (!drawn.has(key)) {
    const image = Object.assign(document.createElement("canvas"), { width: SPRITE_PX, height: SPRITE_PX });
    SPRITE_KINDS[kind].draw(image.getContext("2d"), color);
    drawn.set(key, { image, ...SPRITE_KINDS[kind] });
  }
  return drawn.get(key);
}

/* ===============================
 *  THE STARS
 * =============================== */
const STARS = [];
// What Not Found's controls set. The pull and the push are each how hard, how far, and how sharply that fades.
const tune = { many: 70, speed: 3, pull: 50, pullFar: 50, pullFade: 5, push: 50, pushFar: 50, pushFade: 5, fastest: 5, poke: 5 };
const sky = {
  look: "prismal",                 // Whose stars (THEME_STARS)
  timer: 0, last: 0, cost: 0,      // The next frame, when the last was, and how long it took to work out
  keys: new Set(),                 // The star keys that are down
  hand: { x: -999, y: -999, speed: 0, ring: 0 },
  taps: [],                        // Rings still spreading from taps: { x, y, age }
  lines: 1,                        // How strong the lines are (L breaks them, and they grow back)
  bats: { x: 50, y: 50, left: 0 }  // Pong's paddles: where they are, and how long they'll still show
};
const PUSHES = { w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0], q: [-1, -1], e: [1, -1], z: [-1, 1], x: [1, 1] };
const MAGNETS = { y: [0.17, 0.17], u: [0.5, 0.17], i: [0.83, 0.17], h: [0.17, 0.5], j: [0.5, 0.5], k: [0.83, 0.5], b: [0.17, 0.83], n: [0.5, 0.83], m: [0.83, 0.83] };
const BATS = { r: [-1, 0], t: [1, 0], f: [0, -1], c: [0, 1] };
const STAR_KEYS = new Set([...Object.keys(PUSHES), ...Object.keys(MAGNETS), ...Object.keys(BATS), "o", "v", "g", "p", "l"]);

const newStar = () => ({ x: Math.random(), y: Math.random(), size: 0.6 + Math.random() * 1.3, kind: Math.random(), dx: (Math.random() - 0.5) / 180, dy: (Math.random() - 0.5) / 180, turn: Math.random() * 7, spin: (Math.random() - 0.5) / 60, glow: Math.random() * 7, px: 0, py: 0 });
// How many stars show: fewer on a small screen, where they'd crowd the words, and fewer drawings than dots
const starsShown = () => Math.ceil(tune.many * Math.min(1, 0.2 + innerWidth * innerHeight / 1600000) * (THEME_STARS[sky.look].sprites ? 0.62 : 1));

// Draws the stars where they are now, making any that are missing
function drawStars() {
  const canvas = $("#stars");
  const pen = canvas.getContext("2d");
  const sharp = Math.min(2, devicePixelRatio || 1);
  const wide = Math.round(innerWidth * sharp), tall = Math.round(innerHeight * sharp);
  if (canvas.width !== wide || canvas.height !== tall) Object.assign(canvas, { width: wide, height: tall });
  while (STARS.length < tune.many) STARS.push(newStar());
  const look = THEME_STARS[sky.look];
  const ink = getComputedStyle(document.documentElement).getPropertyValue("--stars");
  pen.setTransform(sharp, 0, 0, sharp, 0, 0);
  pen.clearRect(0, 0, innerWidth, innerHeight);
  const spots = STARS.slice(0, starsShown()).map((star) => ({ star, x: star.x * innerWidth, y: star.y * innerHeight }));
  pen.strokeStyle = look.link ? `rgb(${look.link})` : ink;
  const near = 120;
  for (const [i, spot] of sky.lines > 0.02 ? spots.entries() : []) {
    for (const other of spots.slice(i + 1)) {
      const far = Math.hypot(spot.x - other.x, spot.y - other.y);
      if (far > near) continue;
      pen.globalAlpha = (1 - far / near) * (look.link ? 0.5 : 0.14) * sky.lines;
      pen.beginPath();
      pen.moveTo(spot.x, spot.y);
      pen.lineTo(other.x, other.y);
      pen.stroke();
    }
  }
  for (const [i, { star, x, y }] of spots.entries()) {
    const ball = !i && sky.bats.left > 0; // (Pong's ball)
    const shine = 0.75 + 0.25 * Math.sin(star.glow);
    if (ball || !look.sprites) {
      pen.globalAlpha = ball ? 1 : 0.62 * shine;
      pen.fillStyle = ball ? `rgb(${look.paddle})` : ink;
      pen.beginPath();
      pen.arc(x, y, ball ? 6 : star.size, 0, 7);
      pen.fill();
      continue;
    }
    const sprite = spriteOf(look.sprites[Math.floor(star.kind * look.sprites.length)]);
    const size = (9 + star.size * 6) * sprite.scale;
    pen.save();
    pen.globalAlpha = 0.72 * shine;
    pen.translate(x, y);
    if (!sprite.level) pen.rotate(sprite.upright ? Math.sin(star.turn) * 0.25 : star.turn);
    pen.drawImage(sprite.image, -size / 2, -size / 2, size, size);
    pen.restore();
  }
  drawRings(pen, look);
}
// The ring around a moving pointer, the ones spreading from taps, and Pong's paddles
function drawRings(pen, look) {
  pen.strokeStyle = pen.fillStyle = `rgb(${look.ring})`;
  pen.lineWidth = 1.5;
  const circle = (x, y, radius, alpha) => { pen.globalAlpha = alpha; pen.beginPath(); pen.arc(x, y, radius, 0, 7); pen.stroke(); };
  if (sky.hand.ring > 0) circle(sky.hand.x, sky.hand.y, 14 + sky.hand.speed * 0.5, sky.hand.ring * 0.4);
  for (const tap of sky.taps) circle(tap.x, tap.y, 8 + tap.age * 5, Math.max(0, 1 - tap.age / 26) * 0.5);
  if (sky.bats.left > 0) {
    pen.globalAlpha = Math.min(1, sky.bats.left / 60);
    pen.fillStyle = `rgb(${look.paddle})`;
    const { x, y, top, bottom, left, right } = batSpots();
    pen.fillRect(x - BAT / 2, top - 4, BAT, 4);
    pen.fillRect(x - BAT / 2, bottom, BAT, 4);
    pen.fillRect(left - 4, y - BAT / 2, 4, BAT);
    pen.fillRect(right, y - BAT / 2, 4, BAT);
  }
  pen.globalAlpha = 1;
  pen.lineWidth = 1;
}
const BAT = 130; // A paddle's length
const batSpots = () => ({ x: sky.bats.x / 100 * innerWidth, y: sky.bats.y / 100 * innerHeight, top: 78, bottom: innerHeight - 104, left: 10, right: innerWidth - 10 });

// Moves the stars on by so many sixtieths of a second
function stepStars(frames) {
  const { keys, hand, bats } = sky;
  const magnets = [...keys].filter((key) => MAGNETS[key]).map((key) => [MAGNETS[key][0] * innerWidth, MAGNETS[key][1] * innerHeight]);
  if (keys.has("o") && hand.x >= 0) magnets.push([hand.x, hand.y]);
  const pushes = [...keys].filter((key) => PUSHES[key]).map((key) => PUSHES[key]);
  const pace = Math.pow(keys.has("v") ? 0.9 : keys.has("g") ? 1.05 : 1, frames);
  const reach = { pull: 30 + tune.pullFar * 4, push: 16 + tune.pushFar * 1.8 };
  const moving = Math.min(hand.speed, 40) / 40;
  const fastest = 1 + tune.fastest * 2.4;
  const slowing = Math.pow(0.965, frames);
  for (const [i, star] of STARS.entries()) {
    let x = star.x * innerWidth, y = star.y * innerHeight;
    for (const [across, down] of pushes) { star.px += across * 0.32 * frames; star.py += down * 0.32 * frames; }
    for (const [atX, atY] of magnets) {
      const far = Math.hypot(atX - x, atY - y) + 40;
      const toX = (atX - x) / far, toY = (atY - y) / far;
      star.px += (toX * 0.42 - toY * 0.3) * frames; // (Toward it, and around it)
      star.py += (toY * 0.42 + toX * 0.3) * frames;
    }
    if (moving > 0.02) {
      const far = Math.hypot(hand.x - x, hand.y - y) + 1;
      const pull = far < reach.pull ? tune.pull / 50 * 0.3 * Math.pow(1 - far / reach.pull, tune.pullFade / 4) : 0;
      const push = far < reach.push ? tune.push / 50 * 0.9 * Math.pow(1 - far / reach.push, tune.pushFade / 4) : 0;
      star.px += (hand.x - x) / far * (pull - push) * moving * frames;
      star.py += (hand.y - y) / far * (pull - push) * moving * frames;
    }
    star.px *= pace * slowing;
    star.py *= pace * slowing;
    const fast = Math.hypot(star.px, star.py);
    if (fast > fastest) { star.px *= fastest / fast; star.py *= fastest / fast; }
    if (!i && bats.left > 0) { moveBall(star, frames); continue; }
    const drift = tune.speed * frames * (keys.has("v") ? 0.2 : keys.has("g") ? 3 : 1);
    x += star.px * frames + star.dx * drift * 12;
    y += star.py * frames + star.dy * drift * 12;
    star.x = (x / innerWidth % 1 + 1) % 1;
    star.y = (y / innerHeight % 1 + 1) % 1;
    star.turn += (star.spin + star.px * 0.004) * frames;
    star.glow += 0.014 * frames;
  }
  hand.speed *= Math.pow(0.86, frames);
  hand.ring = Math.max(0, hand.ring - 0.03 * frames);
  for (const tap of sky.taps) tap.age += frames;
  sky.taps = sky.taps.filter((tap) => tap.age < 26);
  if (sky.lines < 1) sky.lines = Math.min(1, sky.lines + 0.006 * frames);
  for (const key of keys) if (BATS[key]) {
    bats.x = Math.max(0, Math.min(100, bats.x + BATS[key][0] * 1.6 * frames));
    bats.y = Math.max(0, Math.min(100, bats.y + BATS[key][1] * 1.6 * frames));
    bats.left = 240;
  }
  bats.left = Math.max(0, bats.left - frames);
}
// Pong's ball: straight ahead, and back off any paddle it meets
function moveBall(star, frames) {
  if (!star.ball) star.ball = { x: 3.4, y: 2.6 };
  const { x: batX, y: batY, top, bottom, left, right } = batSpots();
  let x = star.x * innerWidth + star.ball.x * frames, y = star.y * innerHeight + star.ball.y * frames;
  if (Math.abs(x - batX) < BAT / 2 + 6) {
    if (y < top + 6 && star.ball.y < 0) { star.ball.y *= -1; y = top + 6; }
    if (y > bottom - 6 && star.ball.y > 0) { star.ball.y *= -1; y = bottom - 6; }
  }
  if (Math.abs(y - batY) < BAT / 2 + 6) {
    if (x < left + 6 && star.ball.x < 0) { star.ball.x *= -1; x = left + 6; }
    if (x > right - 6 && star.ball.x > 0) { star.ball.x *= -1; x = right - 6; }
  }
  star.x = (x / innerWidth % 1 + 1) % 1;
  star.y = (y / innerHeight % 1 + 1) % 1;
}

const starsHeld = () => lessMotion() || document.documentElement.classList.contains("holdStars");
const lively = () => sky.keys.size || sky.taps.length || sky.bats.left > 0 || sky.hand.speed > 0.5;
// Starts the stars drifting, or draws them once when they're held still
function runStars() {
  cancelAnimationFrame(sky.timer);
  drawStars();
  if (starsHeld()) return;
  sky.last = 0;
  const step = (time) => {
    sky.timer = requestAnimationFrame(step);
    if (time - sky.last < (lively() ? 15 : 48) || document.hidden) return; // (20 times a second is plenty for a slow drift)
    const start = performance.now();
    stepStars(Math.min(4, (time - (sky.last || time)) / 16.7));
    sky.last = time;
    drawStars();
    sky.cost = performance.now() - start;
    readStars();
  };
  sky.timer = requestAnimationFrame(step);
}
// A theme's stars (or another's, for a custom theme)
function useStars(look) {
  sky.look = THEME_STARS[look] ? look : "prismal";
  drawStars();
}
window.addEventListener("resize", drawStars);

/* ===============================
 *  WHAT MOVES THEM
 * =============================== */
document.addEventListener("pointermove", (event) => {
  const { hand } = sky;
  if (hand.x >= 0) hand.speed = Math.min(60, hand.speed + Math.hypot(event.clientX - hand.x, event.clientY - hand.y) * 0.4);
  Object.assign(hand, { x: event.clientX, y: event.clientY, ring: 1 });
}, { passive: true });
document.documentElement.addEventListener("pointerleave", () => Object.assign(sky.hand, { x: -999, y: -999, ring: 0 }));
// A tap pokes them: the near ones burst away from it
document.addEventListener("pointerdown", (event) => {
  if (starsHeld()) return;
  sky.taps.push({ x: event.clientX, y: event.clientY, age: 0 });
  for (const star of STARS) {
    const x = star.x * innerWidth - event.clientX, y = star.y * innerHeight - event.clientY;
    const far = Math.hypot(x, y) + 1;
    if (far > 230) continue;
    star.px += x / far * (1 - far / 230) * tune.poke * 2.4;
    star.py += y / far * (1 - far / 230) * tune.poke * 2.4;
  }
}, { passive: true });
// A star key, down: some happen once, and the rest for as long as they're held
function starKey(key) {
  if (key === "p") for (const star of STARS) for (const way of ["dx", "dy", "px", "py"]) star[way] *= -1;
  if (key === "l") sky.lines = 0;
  sky.keys.add(key);
}
document.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (event.ctrlKey || event.metaKey || event.altKey || !STAR_KEYS.has(key) || sky.keys.has(key) || starsHeld()) return;
  starKey(key);
});
document.addEventListener("keyup", (event) => sky.keys.delete(event.key.toLowerCase()));
window.addEventListener("blur", () => sky.keys.clear());

// Not Found's Controller: each letter typed in it is that key, held for a moment (a phone's keyboard says no more)
document.addEventListener("input", (event) => {
  if (event.target.id !== "starKeys") return;
  const key = event.target.value.slice(-1).toLowerCase();
  event.target.value = "";
  if (!STAR_KEYS.has(key) || starsHeld()) return;
  sky.keys.delete(key);
  starKey(key);
  setTimeout(() => sky.keys.delete(key), 420);
});
// Its sliders, each with a box for the number beside it
document.addEventListener("input", (event) => {
  const key = event.target.dataset?.tune;
  if (!key) return;
  const low = +event.target.min, high = +event.target.max;
  tune[key] = Math.max(low, Math.min(high, +event.target.value || low));
  for (const other of $$(`[data-tune="${key}"]`)) if (other !== event.target) other.value = tune[key];
  if (key !== "many") return;
  STARS.length = Math.min(STARS.length, tune.many);
  drawStars();
});
const tuner = (label, key, high, step = 1, low = 0) => `<div class="tuner"><span>${label}</span><input type="range" min="${low}" max="${high}" step="${step}" value="${tune[key]}" data-tune="${key}" aria-label="${label}"><input type="number" class="box" min="${low}" max="${high}" step="${step}" value="${tune[key]}" data-tune="${key}" aria-label="${label}, typed"></div>`;
// Its live numbers
function readStars() {
  const box = $("#starReads");
  if (box) box.textContent = `Each frame ${sky.cost.toFixed(1)} ms, pointer ${sky.hand.speed.toFixed(1)}, ring ${sky.hand.ring.toFixed(2)}, taps ${sky.taps.length}`;
}
