/* Decks and kits. Deck graphics are cut from the label's own sleeves at load time, so they are the real records. */

import { canvas, coat, crush, loadImage, rng, speck, stamp } from "./textures.js";
import { CELL } from "./rig.js";
import { ISLE, chart } from "./chart.js";
import { SPOTS } from "./places.js";

/* how: unlock rule read by progress.js. No rule = yours from the start. */
export const DECKS = [
  { id: "team", name: "TEAM DECK", note: "Standard issue" },
  { id: "white", name: "WHITE LABEL", note: "Marker on paper", how: { runs: 3 }, hint: "Finish 3 runs" },
  { id: "spy", name: "MODERN SOUNDS", note: "art nouveaux, CC068", release: "modern-sounds", how: { score: 10000 }, hint: "Score 10,000 in a run" },
  { id: "champion", name: "CHAMPION SOUND", note: "LT Drifta, CC001", release: "champion-sound", how: { goals: 3 }, hint: "Complete 3 goals" },
  { id: "blue", name: "YOU DON'T KNOW ME", note: "art nouveaux, CC066", release: "you-dont-know-me", how: { score: 25000 }, hint: "Score 25,000 in a run" },
  { id: "sun", name: "SETTING SUN", note: "LT Drifta, CC018", release: "setting-sun", how: { tricks: 20 }, hint: "Find 20 tricks" },
  { id: "tape", name: "ART NOUVEAUX 2", note: "art nouveaux, CC070", release: "art-nouveaux-2", how: { goals: 7 }, hint: "Complete 7 goals" },
  { id: "love", name: "YOU ARE (LOVE)", note: "Riscape, CC004", release: "you-are-love", how: { score: 60000 }, hint: "Score 60,000 in a run" },
  { id: "wax", name: "LOCKED GROOVE", note: "180 gram", how: { combo: 25000 }, hint: "Bank a 25,000 combo" },
  { id: "press", name: "TEST PRESSING", note: "One of one", how: { goals: 12 }, hint: "Complete 12 goals" },
  { id: "isle", name: "THE ISLAND", note: "Tip to tail, to scale", how: { spots: SPOTS.length }, hint: "Stamp all " + SPOTS.length + " places on the map" },
];

/* hat: beanie | cap | bucket. with: extras the rig puts on (sleeves, hood, phones, chain, back = cap on backwards).
   legs is the cloth: cord, denim, cargo or work. arm: the long sleeve, when it is not the tee's colour. */
export const KITS = [
  { id: "day", name: "DAY SHIFT", note: "Boxy tee, wide work pants", hat: "beanie", with: "sleeves phones", tee: "#6d958d", arm: "#d3cfbd", ink: "#ece8d8", legs: "#97896a", cloth: "work", hatc: "#3b4240", trim: "#3b4240", shoe: "#30353a", sole: "#e4dfcd" },
  { id: "night", name: "NIGHT SHIFT", note: "Black hoodie, baggy denim", hat: "cap", with: "sleeves hood back", tee: "#2b302f", ink: "#cfcbb9", legs: "#74889a", cloth: "denim", hatc: "#a4553f", trim: "#262a2a", shoe: "#cfc9b6", sole: "#8a5a3c", how: { runs: 5 }, hint: "Finish 5 runs" },
  { id: "ship", name: "SHIPPING", note: "Stripes, cords, bucket hat", hat: "bucket", with: "chain", tee: "#d3cfbd", stripe: "#4f6b66", ink: "#a4553f", legs: "#586b57", cloth: "cord", hatc: "#8b7f63", trim: "#8b7f63", shoe: "#8d4a3a", sole: "#e4dfcd", how: { tricks: 12 }, hint: "Find 12 tricks" },
  { id: "press", name: "PRESS ROOM", note: "Orange hoodie, black cargos", hat: "beanie", with: "sleeves hood", tee: "#b5573c", ink: "#ece8d8", legs: "#3a403f", cloth: "cargo", hatc: "#d3cfbd", trim: "#a34b32", shoe: "#d8d4c3", sole: "#3a403f", how: { goals: 9 }, hint: "Complete 9 goals" },
];

const shade = (h, k) => "#" + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(h.slice(i, i + 2), 16) * k))).toString(16).padStart(2, "0")).join("");

/* The rider's 128px sheet. */
export function paintAtlas(kit, logos) {
  const [c, x] = canvas(128, 128);
  const r = rng(404);
  const cell = (k, fn) => { const [a, b, w, h] = CELL[k]; const [c2, x2] = canvas(w, h); fn(x2, w, h); x.drawImage(c2, a, b); };
  const skin = "#c79c7c", skinD = "#a87e62", skinL = "#d7b092";

  /* Head wraps left to right: ear, face at a quarter, ear, back of the head */
  cell("face", (x, w, h) => {
    x.fillStyle = skin; x.fillRect(0, 0, w, h);
    x.fillStyle = skinD; x.fillRect(0, h - 7, w, 7); x.fillRect(30, 0, 34, h - 7);
    x.fillStyle = "#4b3a2f"; x.fillRect(34, 0, 26, 23); x.fillRect(28, 0, 8, 13); x.fillRect(60, 0, 4, 13); x.fillRect(0, 0, 3, 13);
    x.fillStyle = skinL; x.fillRect(12, 13, 9, 6);
    x.fillStyle = "#3a2d26"; x.fillRect(8, 9, 6, 2); x.fillRect(19, 9, 6, 2);
    x.fillStyle = "#e6dfcf"; x.fillRect(9, 12, 5, 3); x.fillRect(19, 12, 5, 3);
    x.fillStyle = "#262b2b"; x.fillRect(11, 12, 2, 3); x.fillRect(20, 12, 2, 3);
    x.fillStyle = skinD; x.fillRect(8, 11, 7, 2); x.fillRect(18, 11, 7, 2); // never in a hurry
    x.fillStyle = "#8d5f4c"; x.fillRect(12, 23, 9, 2); x.fillStyle = "#6d4538"; x.fillRect(13, 23, 7, 1);
    x.fillStyle = "rgba(75,58,47,.35)"; x.fillRect(9, 26, 15, 4); x.fillRect(8, 21, 3, 6); x.fillRect(22, 21, 3, 6);
    x.fillStyle = skinD; x.fillRect(1, 12, 3, 7); x.fillRect(30, 12, 3, 7);
  });
  /* Tee wraps the same way: chest at 16, back at 48. The print on the back is the big one. */
  const cloth = (x, w, h, col) => coat(x, w, h, [shade(col, 0.86), col, shade(col, 1.1)], r, { contrast: 1.2 });
  const stripes = (x, w, h, off) => { if (!kit.stripe) return; x.fillStyle = kit.stripe; for (let y = off; y < h; y += 8) x.fillRect(0, y, w, 3); };
  cell("tee", (x, w, h) => {
    cloth(x, w, h, kit.tee);
    stripes(x, w, h, 5);
    x.fillStyle = shade(kit.tee, 0.76); for (let i = 0; i < 6; i++) x.fillRect((r() * w) | 0, h - 12 - r() * 6, 1, 12);
    x.fillStyle = shade(kit.tee, 0.74); x.fillRect(7, 0, 19, 2);
    if (kit.with.includes("hood")) { x.fillStyle = kit.ink; x.fillRect(13, 2, 1, 9); x.fillRect(19, 2, 1, 7); }
    if (!kit.stripe) { x.drawImage(stamp(logos.mark, 14, 8, kit.ink), 9, 13); x.drawImage(stamp(logos.mark, 27, 15, kit.ink), 34, 10); }
    else x.drawImage(stamp(logos.mark, 11, 6, kit.ink), 17, 9);
  });
  cell("hem", (x, w, h) => {
    cloth(x, w, h, kit.tee);
    stripes(x, w, h, 4);
    if (kit.with.includes("hood")) { x.fillStyle = shade(kit.tee, 0.74); x.fillRect(3, 1, 11, 1); x.fillRect(3, 1, 1, 9); x.fillRect(13, 1, 1, 9); x.fillStyle = shade(kit.tee, 0.8); x.fillRect(0, h - 4, w, 4); }
    x.fillStyle = shade(kit.tee, 0.68); x.fillRect(0, h - 1, w, 1); for (let i = 0; i < 5; i++) x.fillRect((r() * w) | 0, 3, 1, h - 5);
  });
  cell("trim", (x, w, h) => cloth(x, w, h, kit.trim));
  /* Legs: outside seam at the edges, front of the leg at a quarter, back at three. */
  const seam = shade(kit.legs, 0.68), worn = shade(kit.legs, 1.24);
  const leg = (x, w, h) => {
    coat(x, w, h, [shade(kit.legs, 0.84), kit.legs, shade(kit.legs, 1.1)], r, { contrast: 1.3, mid: 7 });
    if (kit.cloth === "cord") { x.fillStyle = shade(kit.legs, 0.84); for (let i = 0; i < w; i += 2) x.fillRect(i, 0, 1, h); }
    x.fillStyle = seam; x.fillRect(0, 0, 1, h); x.fillRect(16, 0, 1, h);
  };
  cell("legs", leg);
  cell("thigh", (x, w, h) => {
    leg(x, w, h);
    if (kit.cloth === "denim") { x.globalAlpha = 0.55; x.fillStyle = worn; x.fillRect(4, 8, 8, 28); x.fillRect(21, 12, 7, 22); x.globalAlpha = 0.5; x.fillStyle = shade(kit.legs, 1.42); x.fillRect(6, 12, 4, 20); x.globalAlpha = 1; x.fillStyle = seam; for (const y of [5, 8, 11]) x.fillRect(2, y, 6, 1); }
    if (kit.cloth === "work") { x.fillStyle = shade(kit.legs, 0.88); x.fillRect(3, 14, 11, 26); x.fillStyle = seam; x.fillRect(3, 14, 11, 1); x.fillRect(3, 14, 1, 26); x.fillRect(13, 14, 1, 26); }
    if (kit.cloth === "cargo") for (const x0 of [12, 28]) { x.fillStyle = shade(kit.legs, 1.2); x.fillRect(x0, 16, 9, 15); x.fillRect(x0 - 32, 16, 9, 15); x.fillStyle = seam; x.fillRect(x0, 20, 9, 1); x.fillRect(x0 - 32, 20, 9, 1); x.fillRect(x0, 30, 9, 1); x.fillRect(x0 - 32, 30, 9, 1); }
  });
  /* Shin: light folds over dark ones where the cloth stacks on the shoe. */
  cell("shin", (x, w, h) => {
    leg(x, w, h);
    if (kit.cloth === "denim") { x.globalAlpha = 0.45; x.fillStyle = worn; x.fillRect(5, 0, 7, 12); x.globalAlpha = 1; }
    if (kit.cloth === "work") { x.fillStyle = shade(kit.legs, 0.88); x.fillRect(3, 0, 11, 9); x.fillStyle = seam; x.fillRect(3, 9, 11, 1); }
    for (const [y, k] of [[21, 0.72], [22, 0.86], [24, 1.16], [28, 0.7], [29, 0.84], [31, 1.18], [35, 0.7], [36, 0.86], [38, 1.08]]) { x.fillStyle = shade(kit.legs, k); x.globalAlpha = 0.75; for (let i = 0; i < w; i += 4) x.fillRect(i, y + ((i / 4 + y) % 3 === 0 ? 1 : 0), 4, 1); }
    x.globalAlpha = 1; x.fillStyle = seam; x.fillRect(0, h - 1, w, 1);
  });
  cell("sleeve", (x, w, h) => { cloth(x, w, h, kit.tee); stripes(x, w, h, 3); x.fillStyle = shade(kit.tee, 0.66); x.fillRect(0, h - 2, w, 2); });
  cell("cuff", (x, w, h) => { const c = kit.arm || kit.tee; cloth(x, w, h, c); x.fillStyle = shade(c, 0.8); for (const y of [9, 14, 18]) x.fillRect(0, y, w, 1); x.fillRect(0, h - 3, w, 3); });
  cell("phones", (x, w, h) => { x.fillStyle = "#202424"; x.fillRect(0, 0, w, h); x.fillStyle = "#c9c4b0"; x.fillRect(5, 2, 6, 4); });
  cell("skin", (x, w, h) => coat(x, w, h, [skinD, skin, skinL], r));
  /* Fat tongue, thick sole, padded collar. */
  cell("shoe", (x, w, h) => { x.fillStyle = kit.shoe; x.fillRect(0, 0, w, h); x.fillStyle = shade(kit.shoe, 1.35); x.fillRect(5, 5, 20, 2); x.fillRect(12, 7, 5, 4); x.fillStyle = shade(kit.shoe, 0.66); x.fillRect(0, h - 2, w, 2); x.fillRect(4, 10, 24, 1); });
  cell("sole", (x, w, h) => { x.fillStyle = kit.sole; x.fillRect(0, 0, w, h); x.fillStyle = shade(kit.sole, 0.72); x.fillRect(0, h - 3, w, 3); });
  cell("hat", (x, w, h) => { coat(x, w, h, [shade(kit.hatc, 0.85), shade(kit.hatc, 1.15)], r); x.fillStyle = shade(kit.hatc, 0.75); for (let i = 0; i < w; i += kit.hat === "cap" ? 11 : 3) x.fillRect(i, 0, 1, h); if (kit.hat === "beanie") { x.fillStyle = shade(kit.hatc, 1.22); x.fillRect(0, h - 9, w, 9); x.fillStyle = shade(kit.hatc, 1.05); for (let i = 1; i < w; i += 3) x.fillRect(i, h - 9, 1, 9); x.fillStyle = kit.ink; x.fillRect(13, h - 7, 6, 4); } else if (kit.hat === "cap") x.drawImage(stamp(logos.mark, 13, 7, kit.ink), 10, h - 12); });
  cell("grip", (x, w, h) => { coat(x, w, h, ["#282c2b", "#363b39"], r); speck(x, w, h, "#4a504d", 90, r); x.save(); x.translate(16, 40); x.rotate(-PI2); x.drawImage(stamp(logos.oval, 40, 11, "#6f7a75"), -20, -5); x.restore(); });
  cell("ply", (x, w, h) => { for (let j = 0; j < h; j++) { x.fillStyle = ["#b89a72", "#8f7350", "#c7ab84", "#a4553f"][j % 4]; x.fillRect(0, j, w, 1); } });
  cell("steel", (x, w, h) => coat(x, w, h, ["#878e89", "#a9afa6"], r));
  cell("wheel", (x, w, h) => { x.fillStyle = "#d8d3bd"; x.fillRect(0, 0, w, h); x.fillStyle = "#b3ae99"; x.fillRect(0, 6, w, 3); });
  return c;
}
const PI2 = Math.PI / 2;

/* The same sheet again as a wetsuit: black rubber with the top's colour let into it. hood: the water is cold enough for one. */
export function paintSuit(kit, logos, hood) {
  const [c, x] = canvas(128, 128), r = rng(77), ink = kit.tee === "#2b302f" ? "#a4553f" : kit.tee; // night shift is black already
  x.drawImage(paintAtlas(kit, logos), 0, 0);
  const cell = (k, fn) => { const [a, b, w, h] = CELL[k]; const [c2, x2] = canvas(w, h); fn(x2, w, h); x.clearRect(a, b, w, h); x.drawImage(c2, a, b); };
  const neo = (x, w, h) => coat(x, w, h, ["#1f2425", "#292f30", "#343b3b"], r, { contrast: 1.1 }), seam = "#454d4c";
  cell("tee", (x, w, h) => {
    neo(x, w, h);
    x.fillStyle = ink; x.fillRect(0, 2, w, 9); x.fillStyle = shade(ink, 0.8); x.fillRect(0, 11, w, 1);
    x.fillStyle = seam; x.fillRect(16, 12, 1, h); x.fillRect(48, 0, 1, h); x.fillRect(0, 12, 1, h); x.fillRect(32, 12, 1, h);
    x.drawImage(stamp(logos.mark, 12, 7, "#d8d4c3"), 10, 14); x.drawImage(stamp(logos.mark, 22, 12, "#d8d4c3"), 37, 15);
  });
  for (const k of ["legs", "thigh", "shin", "sleeve", "cuff"]) cell(k, (x, w, h) => { neo(x, w, h); x.fillStyle = seam; x.fillRect(0, 0, 1, h); x.fillRect(w / 2, 0, 1, h); if (k === "shin") { x.fillStyle = "#4a5251"; x.fillRect(3, 0, 11, 9); x.fillStyle = "#161a1a"; x.fillRect(0, h - 8, w, 8); } if (k === "sleeve") { x.fillStyle = ink; x.fillRect(0, 0, w, 6); } if (k === "cuff") { x.fillStyle = "#161a1a"; x.fillRect(0, h - 5, w, 5); } });
  cell("shoe", (x, w, h) => { neo(x, w, h); x.fillStyle = "#14181a"; x.fillRect(0, h - 5, w, 5); });
  cell("phones", neo);
  if (hood) {
    const [a, b, w, h] = CELL.face, [c2, x2] = canvas(w, h);
    neo(x2, w, h);
    x2.fillStyle = seam; x2.beginPath(); x2.ellipse(16.5, 17, 10.6, 12.2, 0, 0, 7); x2.fill();
    x2.save(); x2.beginPath(); x2.ellipse(16.5, 17, 9.6, 11.2, 0, 0, 7); x2.clip(); x2.drawImage(c, a, b, w, h, 0, 0, w, h); x2.restore();
    x.drawImage(c2, a, b);
    cell("hat", neo);
  } else cell("hat", (x, w, h) => coat(x, w, h, ["#3b2c23", "#4b3a2f", "#594638"], r));
  /* Foam, a stringer, wax where the feet go, and a band of colour at each end of it. */
  cell("grip", (x, w, h) => {
    coat(x, w, h, ["#d3d0c1", "#dedbcd", "#e8e5d8"], r, { contrast: 0.7 });
    x.fillStyle = "rgba(246,245,236,.8)"; for (let i = 0; i < 90; i++) x.fillRect((3 + r() * (w - 6)) | 0, (22 + r() * 50) | 0, 2, 1);
    x.fillStyle = "#a08a68"; x.fillRect(w / 2 - 1, 0, 1, h);
    x.fillStyle = ink; x.fillRect(0, 15, w, 3); x.fillRect(0, h - 5, w, 5);
    x.fillStyle = "#30383a"; x.fillRect(6, h - 17, w - 12, 9); x.fillStyle = "#4a5454"; for (let i = 0; i < 4; i++) x.fillRect(6, h - 16 + i * 2, w - 12, 1);
  });
  cell("ply", (x, w, h) => { coat(x, w, h, ["#cfccbd", "#dcd9cb"], r); x.fillStyle = ink; x.fillRect(0, 6, w, 4); });
  cell("steel", (x, w, h) => coat(x, w, h, ["#2d3536", "#3d4748"], r));
  return c;
}

/* 64x256 deck faces, nose up. */
export async function paintDeck(deck, logos, coverOf) {
  const W = 64, H = 256;
  const [c, x] = canvas(W, H);
  const r = rng(deck.id.length * 71 + deck.id.charCodeAt(0));
  const up = (img, w, h, col, cx, cy) => { x.save(); x.translate(cx, cy); x.rotate(-PI2); x.drawImage(stamp(img, w, h, col), -w / 2, -h / 2); x.restore(); };
  const img = deck.release ? await loadImage(coverOf(deck.release)) : null;
  x.imageSmoothingEnabled = true;

  /* Square sleeve art into a tall deck: crop a band, or repeat it down the board. */
  const band = (sx, sw) => { if (img) x.drawImage(img, img.width * sx, 0, img.width * sw, img.height, 0, 0, W, H); };
  switch (deck.id) {
    case "white":
      coat(x, W, H, ["#d9d5c5", "#e6e2d3", "#efecdf"], r, { contrast: 0.8 });
      x.fillStyle = "#23292b"; x.save(); x.translate(38, 214); x.rotate(-PI2); x.font = '25px "Marker"'; x.fillText("side a / dub 2", 0, 0); x.restore();
      x.strokeStyle = "#a4553f"; x.lineWidth = 2; x.strokeRect(12, 14, 40, 26); up(logos.mark, 34, 18, "#a4553f", 32, 27);
      break;
    case "spy": case "blue":
      if (img) { const k = img.width / 480; x.drawImage(img, 2, 2, 3, 3, 0, 0, W, H); x.drawImage(img, 0, 150 * k, 210 * k, 330 * k, 0, 128, W, 110); x.save(); x.translate(44, 122); x.rotate(-PI2); x.drawImage(img, 22 * k, 58 * k, 440 * k, 84 * k, 0, -32, 112, 26); x.restore(); }
      break;
    case "champion": if (img) { x.save(); x.translate(32, 128); x.rotate(-PI2); x.drawImage(img, img.width * 0.08, img.height * 0.2, img.width * 0.84, img.height * 0.6, -150, -62, 300, 124); x.restore(); } break;
    case "sun": band(0.36, 0.3); break;
    case "tape": x.fillStyle = "#b7c2c4"; x.fillRect(0, 0, W, H); if (img) for (const y of [0, 1]) { x.save(); x.translate(32, 66 + y * 124); x.rotate(-PI2); x.drawImage(img, img.width * 0.05, img.height * 0.22, img.width * 0.9, img.height * 0.56, -58, -31, 116, 62); x.restore(); } break;
    case "love": if (img) { x.fillStyle = "#23262f"; x.fillRect(0, 0, W, H); x.drawImage(img, img.width * 0.34, img.height * 0.06, img.width * 0.3, img.height * 0.88, 0, 0, W, H); } break;
    case "wax":
      x.fillStyle = "#1b1f1f"; x.fillRect(0, 0, W, H);
      for (let i = 0; i < 120; i += 4) { x.strokeStyle = i % 12 ? "#2c3232" : "#434b4a"; x.beginPath(); x.arc(32, 128, 22 + i, 0, 7); x.stroke(); }
      x.fillStyle = "#6f9a92"; x.beginPath(); x.arc(32, 128, 21, 0, 7); x.fill(); x.fillStyle = "#1b1f1f"; x.beginPath(); x.arc(32, 128, 3, 0, 7); x.fill(); x.drawImage(stamp(logos.oval, 32, 8, "#1b1f1f"), 16, 113);
      break;
    case "press":
      coat(x, W, H, ["#c9a64b", "#d9b965", "#e6cd86"], r, { contrast: 1 });
      up(logos.stacked, 120, 54, "#2b2a22", 32, 112); x.fillStyle = "#2b2a22"; x.save(); x.translate(40, 246); x.rotate(-PI2); x.font = '700 15px "Chakra"'; x.fillText("1 / 1", 0, 0); x.restore();
      break;
    case "isle": { // the real map, cropped to the Island, which happens to be board shaped
      const k = 244 / (ISLE[3] - ISLE[1]), m = chart(k, 2.4), [ox, oz] = m.at(ISLE);
      x.drawImage(m.c, -ox + (W - (ISLE[2] - ISLE[0]) * k) / 2, -oz + 6);
      up(logos.oval, 40, 11, "#efecdf", 55, 40);
      break;
    }
    default:
      coat(x, W, H, ["#6d948c", "#7ea39a", "#8fb0a7"], r, { contrast: 1 });
      x.fillStyle = "#d8d4c3"; x.fillRect(0, 60, W, 136); x.fillStyle = "#23292b"; x.fillRect(0, 64, W, 128);
      up(logos.stacked, 118, 54, "#d8d4c3", 32, 128);
      x.fillStyle = "#b5573c"; x.fillRect(0, 40, W, 8); x.fillRect(0, 208, W, 8);
  }
  if (deck.release && !img) { x.fillStyle = "#4b5653"; x.fillRect(0, 0, W, H); up(logos.stacked, 118, 54, "#d8d4c3", 32, 128); }
  else if (deck.id === "sun" || deck.id === "love") up(logos.oval, 46, 12, "#efecdf", 54, 226);
  /* A few honest boardslides */
  x.fillStyle = "rgba(184,154,114,.55)";
  for (let i = 0; i < 26; i++) x.fillRect((r() * W) | 0, 96 + r() * 62, 6 + r() * 26, 1);
  return crush(c, x, 40);
}
