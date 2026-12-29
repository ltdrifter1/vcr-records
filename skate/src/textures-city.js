/* The rest of town: same brushes as the lot, same small muted palettes. Nothing here is a real shop, sign or brand. */

import { canvas, coat, crack, crush, drips, noise, rng, speck, stamp, wear } from "./textures.js";
import { SPOTS } from "./places.js";

const rect = (x, c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
const pick = (r, l) => l[(r() * l.length) | 0];

export function cityTextures(make, logos) {
  const clamp = { clamp: true };
  const plain = (name, cols, n = 8, more) => make(name, 32, 32, n, (x, r, w, h) => { coat(x, w, h, cols, r); if (more) more(x, r, w, h); });

  /* ---- underfoot ---- */
  make("road", 128, 128, 16, (x, r, w, h) => {
    coat(x, w, h, ["#565b5a", "#646967", "#71766f"], r, { big: 3, contrast: 1.2, grit: 0.2 });
    speck(x, w, h, "#7f847d", 150, r); for (let i = 0; i < 3; i++) crack(x, w, h, r, "#4a504f", 32);
    x.fillStyle = "rgba(48,54,53,.16)"; for (const a of [32, 86]) x.fillRect(a, 0, 11, h); // tyre lines
    x.fillStyle = "#b7a566"; for (const a of [62, 66]) x.fillRect(a, 0, 1, h);
    x.fillStyle = "#b9b9ab"; for (const a of [6, 121]) x.fillRect(a, 0, 1, h);
    wear(x, w, h, r, 0.22, "#5f6462");
  });
  make("tarmac", 128, 128, 14, (x, r, w, h) => { coat(x, w, h, ["#5a5f5d", "#676c6a", "#747973"], r, { big: 4, contrast: 1.1, grit: 0.22 }); speck(x, w, h, "#7f847d", 190, r); speck(x, w, h, "#535856", 170, r, 2); for (let i = 0; i < 2; i++) crack(x, w, h, r, "#4c5150", 60); });
  make("laneY", 32, 32, 5, (x, r, w, h) => { coat(x, w, h, ["#a59659", "#bdac6b"], r); }, {});
  make("sidewalk", 64, 64, 14, (x, r, w, h) => { coat(x, w, h, ["#868a82", "#94978e", "#a1a297"], r, { contrast: 1.2 }); speck(x, w, h, "#777c75", 70, r, 2); for (const a of [0, 32]) { rect(x, "#70756e", a, 0, 1, h); rect(x, "#70756e", 0, a, w, 1); rect(x, "#acac9f", a + 1, 0, 1, h); } });
  make("pavers", 64, 64, 14, (x, r, w, h) => { rect(x, "#767970", 0, 0, w, h); for (let j = 0; j < 8; j++) for (let i = -1; i < 8; i++) { rect(x, pick(r, ["#8f9087", "#97968a", "#898b82", "#9b998c", "#93897d"]), i * 8 + (j % 2) * 4, j * 8, 7, 7); } speck(x, w, h, "#7f827a", 90, r, 2); speck(x, w, h, "#a5a497", 40, r); });
  make("cobble", 64, 64, 14, (x, r, w, h) => { rect(x, "#63605a", 0, 0, w, h); for (let j = 0; j < 8; j++) for (let i = -1; i < 9; i++) rect(x, pick(r, ["#8a7467", "#7c6a60", "#94806f", "#77706a", "#867a70"]), i * 8 + (j % 2) * 4, j * 8, 7, 7); speck(x, w, h, "#a3937f", 40, r); });
  make("path", 64, 64, 10, (x, r, w, h) => { coat(x, w, h, ["#8f8f82", "#9f9d8e", "#aaa797"], r); speck(x, w, h, "#7d7f73", 80, r); rect(x, "#c1bfae", 31, 0, 2, h); wear(x, w, h, r, 0.2, "#9a998b"); });
  make("grass", 64, 64, 12, (x, r, w, h) => { coat(x, w, h, ["#5d7059", "#6d7f62", "#7f8d6c"], r, { contrast: 1.5 }); speck(x, w, h, "#8f9a75", 90, r); speck(x, w, h, "#4f6150", 90, r, 2); });
  make("lawn", 64, 64, 12, (x, r, w, h) => { coat(x, w, h, ["#6b7f63", "#7a8c6a", "#8a9974"], r, { contrast: 1.2 }); speck(x, w, h, "#9aa67e", 70, r); speck(x, w, h, "#5f7259", 70, r); });
  make("forest", 64, 64, 12, (x, r, w, h) => { coat(x, w, h, ["#46564c", "#55645a", "#67705a"], r, { contrast: 1.6 }); speck(x, w, h, "#7a7a5c", 60, r, 2); speck(x, w, h, "#3b4a43", 90, r, 3); });
  make("sand", 64, 64, 12, (x, r, w, h) => { coat(x, w, h, ["#a79f88", "#b6ad95", "#c4bba3"], r, { contrast: 1.2 }); speck(x, w, h, "#d0c8b0", 80, r); speck(x, w, h, "#938c78", 60, r, 2); x.fillStyle = "rgba(140,132,112,.4)"; for (let i = 0; i < 6; i++) for (let k = 0; k < 40; k++) x.fillRect(k * 2, (i * 11 + Math.sin(k / 5 + i) * 2) | 0, 2, 1); });
  make("snow", 64, 64, 10, (x, r, w, h) => { coat(x, w, h, ["#95a5a8", "#a7b5b5", "#b8c3c0"], r, { contrast: 1.2 }); x.fillStyle = "rgba(120,140,146,.35)"; for (let i = 0; i < 16; i++) x.fillRect(i * 4, 0, 1, h); speck(x, w, h, "#cdd5d0", 60, r); });
  make("rock", 128, 128, 16, (x, r, w, h) => { coat(x, w, h, ["#565e59", "#6c726b", "#858880"], r, { big: 5, mid: 14, contrast: 2 }); for (let i = 0; i < 9; i++) crack(x, w, h, r, "#454d49", 90, 0.4); speck(x, w, h, "#6d7c62", 260, r, 4); speck(x, w, h, "#9a9c92", 70, r, 2); });
  make("planks", 64, 64, 12, (x, r, w, h) => { coat(x, w, h, ["#7c7568", "#8b8475", "#989080"], r); for (let j = 0; j < 8; j++) { rect(x, "#645d52", 0, j * 8, w, 1); rect(x, "#645d52", (j * 23) % 64, j * 8, 1, 8); } for (let i = 0; i < 50; i++) rect(x, "rgba(92,84,72,.55)", (r() * w) | 0, (r() * h) | 0, 4 + r() * 10, 1); });
  make("deckPlate", 64, 64, 10, (x, r, w, h) => { coat(x, w, h, ["#5c6d68", "#697a74", "#75867f"], r); x.fillStyle = "#87968e"; for (let i = 0; i < 64; i += 8) for (let j = 0; j < 64; j += 8) x.fillRect(i + ((j / 8) % 2) * 4, j + 3, 3, 1); drips(x, w, 0, r, "rgba(120,92,74,.4)", 8, 30); });
  make("track", 64, 64, 12, (x, r, w, h) => { coat(x, w, h, ["#8b8f88", "#999c94", "#a5a79d"], r); for (const a of [14, 48]) { rect(x, "#5a605e", a, 0, 3, h); rect(x, "#b9bdb4", a + 1, 0, 1, h); } rect(x, "#6f7571", 29, 0, 6, h); for (let j = 0; j < h; j += 16) { rect(x, "#737973", 0, j, w, 1); rect(x, "#c0ab60", 30, j + 6, 4, 3); } speck(x, w, h, "#7a7f79", 60, r, 2); });
  make("poolBlue", 64, 64, 12, (x, r, w, h) => { coat(x, w, h, ["#83a9ab", "#95b8b7", "#a7c5c1"], r, { contrast: 1.2 }); for (let i = 0; i < 64; i += 16) { rect(x, "#77999b", i, 0, 1, h); rect(x, "#77999b", 0, i, w, 1); } speck(x, w, h, "#6f8f90", 60, r, 4); drips(x, w, 0, r, "rgba(110,120,96,.35)", 10, 40); });
  make("poolEdge", 32, 32, 8, (x, r, w, h) => { coat(x, w, h, ["#a9aaa0", "#bab9ad"], r); rect(x, "#8b8f87", 0, 0, w, 1); rect(x, "#8b8f87", 0, 0, 1, h); });
  make("bowl", 64, 64, 12, (x, r, w, h) => { coat(x, w, h, ["#959990", "#a3a59b", "#b1b2a6"], r, { contrast: 1.2 }); x.fillStyle = "rgba(74,82,80,.35)"; for (let i = 0; i < 40; i++) x.fillRect((r() * w) | 0, (r() * h) | 0, 1, 4 + r() * 14); speck(x, w, h, "#8f948c", 60, r, 3); });
  make("roofing", 64, 64, 10, (x, r, w, h) => { coat(x, w, h, ["#737871", "#80847c", "#8c8f86"], r, { contrast: 1.4 }); speck(x, w, h, "#9a9c92", 120, r); rect(x, "#686d67", 0, 0, w, 1); speck(x, w, h, "#66735e", 40, r, 4); });
  make("foam", 64, 16, 6, (x, r, w, h) => { coat(x, w, h, ["#7d9896", "#8fa9a5"], r); const n = noise(w, 8, r); for (let i = 0; i < w; i++) rect(x, "#dfe6df", i, 0, 1, 2 + n(i, 3) * 8); }, {});

  /* ---- fronts. Two metres of texture is about sixteen pixels ---- */
  const WORDS = ["RECORDS", "COFFEE", "SUSHI", "BIKES", "PHO", "BOOKS", "VIDEO", "PIZZA"];
  make("shops", 256, 64, 28, (x, r, w, h) => {
    x.textAlign = "center";
    for (let i = 0; i < 4; i++) {
      const a = i * 64, c = ["#4f716c", "#8d4a3a", "#5f6d57", "#a08a52"][i];
      rect(x, ["#8a8578", "#7b7f78", "#96897a", "#83827a"][i], a, 0, 64, 64);
      rect(x, "#2f3938", a + 4, 18, 35, 34); rect(x, "#2b3231", a + 44, 18, 15, 46);
      rect(x, "#5e7672", a + 6, 20, 31, 30); rect(x, "#4b605d", a + 46, 21, 11, 36);
      x.fillStyle = "rgba(214,224,212,.32)"; for (const q of [10, 22]) { x.beginPath(); x.moveTo(a + q, 50); x.lineTo(a + q + 14, 20); x.lineTo(a + q + 19, 20); x.lineTo(a + q + 5, 50); x.fill(); }
      for (let k = 0; k < 7; k++) rect(x, pick(r, ["#c0b48c", "#a4553f", "#8fa39b", "#d0ccbb"]), a + 8 + k * 4, 43 - r() * 5, 3, 8);
      rect(x, "#c9c5b4", a + 21, 18, 1, 34);
      for (let k = 0; k < 8; k++) rect(x, k % 2 ? c : "#cbc7b6", a + 2 + k * 7.5, 11, 8, 8); // awning
      rect(x, "#3a403e", a, 1, 64, 10); x.fillStyle = "#d8d4c3"; x.font = '700 9px "Chakra"'; x.fillText(WORDS[i], a + 32, 9);
      rect(x, "#66695f", a, 0, 1, 64); rect(x, "#6f7169", a, 58, 43, 6);
    }
    x.textAlign = "left";
  });
  make("clubShop", 256, 64, 24, (x, r, w, h) => {
    for (let i = 0; i < 2; i++) {
      const a = i * 128;
      rect(x, "#47625e", a, 0, 128, 64); rect(x, "#24292a", a + 5, 14, 74, 40); rect(x, "#24292a", a + 88, 14, 30, 50); rect(x, "#53696a", a + 91, 17, 24, 36);
      for (let j = 0; j < 2; j++) for (let k = 0; k < 7; k++) rect(x, pick(r, ["#c0b48c", "#a4553f", "#8fa39b", "#d0ccbb", "#6f9a92", "#33403f"]), a + 8 + k * 10, 17 + j * 19, 9, 9); // sleeves in the window
      for (let k = 0; k < 7; k++) rect(x, "#6a5d4b", a + 7 + k * 10, 27, 10, 2);
      if (logos.stacked) x.drawImage(stamp(logos.stacked, 34, 16, "#d8d4c3"), a + 25, 36);
      if (logos.oval) x.drawImage(stamp(logos.oval, 60, 12, "#d8d4c3"), a + 12, 1);
      rect(x, "#33403f", a, 56, 84, 8);
    }
  });
  make("heritage", 64, 64, 18, (x, r, w, h) => {
    rect(x, "#8a7d70", 0, 0, w, h); for (let j = 0; j < 16; j++) for (let i = -1; i < 9; i++) rect(x, pick(r, ["#92776a", "#866c60", "#9d8272", "#7d685e"]), i * 8 + (j % 2) * 4, j * 4, 7, 3);
    for (const a of [8, 38]) { rect(x, "#b9b2a0", a - 2, 12, 22, 3); x.fillStyle = "#b9b2a0"; x.beginPath(); x.arc(a + 9, 16, 11, Math.PI, 0); x.fill(); x.fillStyle = "#35413f"; x.beginPath(); x.arc(a + 9, 17, 8, Math.PI, 0); x.fill(); rect(x, "#35413f", a + 1, 17, 16, 32); rect(x, "#6c827d", a + 3, 18, 5, 14); rect(x, "#6c827d", a + 10, 18, 5, 14); rect(x, "#566a67", a + 3, 34, 5, 13); rect(x, "#566a67", a + 10, 34, 5, 13); rect(x, "#b9b2a0", a - 1, 49, 20, 3); }
    rect(x, "#a59c8b", 0, 60, w, 4); drips(x, w, 0, r, "rgba(60,62,58,.25)", 9, 40);
  });
  make("glass", 64, 64, 18, (x, r, w, h) => {
    for (let j = 0; j < 6; j++) for (let i = 0; i < 8; i++) { const v = r(); rect(x, v < 0.1 ? "#b2c4bd" : v < 0.34 ? "#7fa09c" : v < 0.7 ? "#6b8d8b" : "#5a7a7a", i * 8, j * 11, 8, 11); if (v > 0.93) rect(x, "#c9bb86", i * 8 + 2, j * 11 + 4, 4, 5); }
    for (let j = 0; j < 6; j++) { rect(x, "#a9b5ad", 0, j * 11, w, 2); rect(x, "#4a6263", 0, j * 11 + 2, w, 1); } for (let i = 0; i < 8; i++) rect(x, "#8aa09b", i * 8, 0, 1, h);
    for (let j = 0; j < 3; j++) rect(x, "#c4ccc2", 40, j * 22 + 8, 18, 2); // balconies
  });
  make("tower", 64, 64, 16, (x, r, w, h) => { coat(x, w, h, ["#a3a296", "#b1afa1"], r); for (let j = 0; j < 3; j++) { for (let i = 0; i < 4; i++) { rect(x, "#4a5958", i * 16 + 2, j * 21 + 5, 9, 11); rect(x, pick(r, ["#6f8581", "#8a9b94", "#5a6d6b"]), i * 16 + 3, j * 21 + 6, 7, 6); } rect(x, "#8b8b80", 0, j * 21 + 18, w, 2); rect(x, "#c5c3b4", 30, j * 21 + 13, 20, 4); rect(x, "#7b7d74", 30, j * 21 + 17, 20, 1); } drips(x, w, 0, r, "rgba(80,84,78,.3)", 10, 50); });
  make("office", 64, 64, 14, (x, r, w, h) => { coat(x, w, h, ["#938d80", "#a29b8c"], r); for (let j = 0; j < 4; j++) { rect(x, "#36413f", 0, j * 16 + 4, w, 9); for (let i = 0; i < 8; i++) rect(x, pick(r, ["#5f7571", "#6f8580", "#526663", "#82968f"]), i * 8 + 1, j * 16 + 5, 6, 7); rect(x, "#b5ae9e", 0, j * 16 + 13, w, 1); } });
  make("officeBand", 64, 32, 10, (x, r, w, h) => { rect(x, "#4d6462", 0, 0, w, h); for (let i = 0; i < 8; i++) { rect(x, pick(r, ["#7c9793", "#6a8683", "#91aaa4", "#5b7674"]), i * 8 + 1, 3, 6, 26); } rect(x, "#aab4ab", 0, 0, w, 2); rect(x, "#aab4ab", 0, 30, w, 2); });
  make("siding", 64, 64, 10, (x, r, w, h) => { coat(x, w, h, ["#b7b4a5", "#c6c2b2"], r, { contrast: 0.9 }); for (let j = 0; j < h; j += 5) { rect(x, "#989688", 0, j, w, 1); } drips(x, w, 0, r, "rgba(110,110,98,.25)", 8, 40); });
  make("houseFront", 64, 80, 18, (x, r, w, h) => {
    coat(x, w, h, ["#b7b4a5", "#c6c2b2"], r, { contrast: 0.9 }); for (let j = 0; j < h; j += 5) rect(x, "#989688", 0, j, w, 1);
    for (const [a, b, c, d] of [[7, 9, 16, 17], [40, 9, 16, 17], [36, 38, 22, 16]]) { rect(x, "#dcd9c9", a - 2, b - 2, c + 4, d + 4); rect(x, "#3c4a48", a, b, c, d); rect(x, "#7d938d", a + 1, b + 1, c / 2 - 2, d - 6); rect(x, "#7d938d", a + c / 2 + 1, b + 1, c / 2 - 2, d - 6); }
    rect(x, "#6d6a5f", 0, 31, w, 4); rect(x, "#dcd9c9", 10, 38, 16, 28); rect(x, "#8d4a3a", 12, 40, 12, 26); rect(x, "#c9b46c", 21, 53, 1, 2);
    for (const a of [2, 29, 60]) rect(x, "#dcd9c9", a, 35, 2, 32); rect(x, "#8b8a7e", 6, 66, 24, 14); for (let j = 68; j < 80; j += 4) rect(x, "#6f6f65", 6, j, 24, 1); rect(x, "#5a6d56", 34, 60, 30, 20); speck(x, w, h, "#b98f94", 0, r);
  }, clamp);
  make("special", 64, 64, 18, (x, r, w, h) => {
    coat(x, w, h, ["#c0bdad", "#cdc9b8"], r, { contrast: 0.8 }); rect(x, "#8c7668", 0, 34, w, 30); for (let j = 34; j < 64; j += 4) for (let i = -1; i < 8; i++) rect(x, pick(r, ["#947b6c", "#876f62", "#9f8776"]), i * 8 + ((j / 4) % 2) * 4, j, 7, 3);
    rect(x, "#e0dccb", 4, 5, 34, 24); rect(x, "#41504e", 6, 7, 30, 21); rect(x, "#7f958f", 7, 8, 13, 16); rect(x, "#7f958f", 22, 8, 13, 16); rect(x, "#e0dccb", 44, 5, 14, 27); rect(x, "#6d8a84", 46, 7, 10, 25);
    rect(x, "#e0dccb", 6, 39, 20, 14); rect(x, "#41504e", 8, 41, 16, 10); rect(x, "#8d4a3a", 40, 40, 13, 24); rect(x, "#d4c07a", 50, 51, 1, 2);
  }, clamp);
  make("shingle", 64, 64, 10, (x, r, w, h) => { coat(x, w, h, ["#5e645f", "#6c716a", "#787c73"], r); for (let j = 0; j < h; j += 6) { rect(x, "#4d5450", 0, j, w, 1); for (let i = 0; i < 9; i++) rect(x, "#535a55", i * 8 + ((j / 6) % 2) * 4, j, 1, 6); } speck(x, w, h, "#73806a", 60, r, 4); });
  make("falseFront", 64, 64, 14, (x, r, w, h) => { coat(x, w, h, ["#a9a08c", "#b7ae99", "#c2b9a3"], r); for (let i = 0; i < w; i += 6) rect(x, "#8d8572", i, 0, 1, h); rect(x, "#d2cbb7", 0, 0, w, 6); rect(x, "#857d6b", 0, 6, w, 2); for (const a of [11, 39]) { rect(x, "#ddd7c4", a - 2, 20, 18, 26); rect(x, "#3f4c4a", a, 22, 14, 22); rect(x, "#7d918b", a + 1, 23, 12, 9); rect(x, "#667a76", a + 1, 34, 12, 9); } wear(x, w, h, r, 0.2, "#9a917d"); });
  make("stone", 128, 176, 20, (x, r, w, h) => {
    coat(x, w, h, ["#a3a095", "#b1ada0", "#bcb8a9"], r); for (let j = 0; j < h; j += 11) { rect(x, "#8e8c82", 0, j, w, 1); for (let i = 0; i < 9; i++) rect(x, "#8e8c82", i * 16 + ((j / 11) % 2) * 8, j, 1, 11); }
    for (let k = 0; k < 4; k++) for (const [b, d, arch] of [[20, 34, 0], [70, 38, 0], [124, 46, 1]]) { const a = k * 32 + 9; rect(x, "#cbc7b7", a - 3, b - 3, 20, d + 6); rect(x, "#3b4846", a, b, 14, d); rect(x, "#677c78", a + 1, b + 1, 5, d - 4); rect(x, "#677c78", a + 8, b + 1, 5, d - 4); if (arch) { x.fillStyle = "#cbc7b7"; x.beginPath(); x.arc(a + 7, b, 10, Math.PI, 0); x.fill(); x.fillStyle = "#3b4846"; x.beginPath(); x.arc(a + 7, b + 1, 7, Math.PI, 0); x.fill(); } }
    rect(x, "#c9c5b5", 0, 0, w, 6); rect(x, "#87857b", 0, 6, w, 2); rect(x, "#c1bdae", 0, 112, w, 3);
  });
  make("stone1", 64, 64, 12, (x, r, w, h) => { coat(x, w, h, ["#a3a095", "#b1ada0", "#bcb8a9"], r); for (let j = 0; j < h; j += 16) { rect(x, "#8e8c82", 0, j, w, 1); for (let i = 0; i < 3; i++) rect(x, "#8e8c82", i * 32 + ((j / 16) % 2) * 16, j, 1, 16); } });
  make("chateau", 64, 64, 18, (x, r, w, h) => { coat(x, w, h, ["#8f7a6c", "#9c8778"], r); for (let j = 0; j < h; j += 4) rect(x, "rgba(110,92,80,.6)", 0, j, w, 1); for (const [a, b] of [[8, 6], [38, 6], [8, 37], [38, 37]]) { rect(x, "#d2cdbb", a - 2, b - 2, 20, 24); rect(x, "#3b4846", a, b, 16, 20); rect(x, "#71857f", a + 1, b + 1, 6, 9); rect(x, "#71857f", a + 9, b + 1, 6, 9); } const n = noise(w, 7, r); const img = x.getImageData(0, 0, w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (n(i, j) > 0.6 && r() < 0.8) { const p = (j * w + i) * 4, k = r() < 0.5; img.data[p] = k ? 86 : 104; img.data[p + 1] = k ? 108 : 124; img.data[p + 2] = k ? 84 : 92; } x.putImageData(img, 0, 0); });
  make("bastion", 64, 96, 12, (x, r, w, h) => { coat(x, w, h, ["#c5c2b2", "#d3cfbf", "#dcd8c8"], r); for (let j = 0; j < h; j += 8) rect(x, "#a3a092", 0, j, w, 1); for (const b of [18, 60]) { rect(x, "#3a4240", 28, b, 8, 12); rect(x, "#8f8c7e", 26, b - 2, 12, 2); } drips(x, w, 0, r, "rgba(120,116,100,.4)", 10, 50); });
  make("tileWall", 64, 64, 12, (x, r, w, h) => { coat(x, w, h, ["#a9b5ad", "#b9c3b9"], r); for (let i = 0; i < 64; i += 8) { rect(x, "#95a29b", i, 0, 1, h); rect(x, "#95a29b", 0, i, w, 1); } rect(x, "#4f716c", 0, 24, w, 8); rect(x, "#39494a", 10, 34, 16, 26); rect(x, "#39494a", 40, 38, 16, 14); rect(x, "#7b948f", 41, 39, 14, 6); });
  make("ferrySide", 64, 64, 12, (x, r, w, h) => { coat(x, w, h, ["#c8c8ba", "#d5d4c5"], r, { contrast: 0.8 }); rect(x, "#4f716c", 0, 30, w, 4); for (let i = 0; i < 4; i++) { rect(x, "#35413f", i * 16 + 2, 10, 12, 11); rect(x, "#74908b", i * 16 + 3, 11, 10, 6); } for (const a of [8, 40]) { rect(x, "#9da096", a, 42, 14, 22); rect(x, "#868a81", a + 6, 42, 2, 22); } drips(x, w, 21, r, "rgba(130,100,78,.45)", 9, 14); });
  make("hull", 128, 64, 12, (x, r, w, h) => { rect(x, "#d0cfc0", 0, 0, w, 24); rect(x, "#4f716c", 0, 20, w, 8); rect(x, "#36474a", 0, 28, w, 26); rect(x, "#7c4a3c", 0, 54, w, 10); for (let i = 4; i < w; i += 16) { x.fillStyle = "#2a3132"; x.beginPath(); x.arc(i, 11, 3, 0, 7); x.fill(); } drips(x, w, 28, r, "rgba(140,104,80,.55)", 16, 24); speck(x, w, h, "rgba(255,255,255,.1)", 60, r, 3); });
  make("seabus", 128, 40, 12, (x, r, w, h) => { rect(x, "#d2d1c2", 0, 0, w, h); rect(x, "#a08a52", 0, 24, w, 4); rect(x, "#4f716c", 0, 28, w, 5); rect(x, "#33403f", 5, 7, w - 10, 13); for (let i = 7; i < w - 10; i += 11) rect(x, "#708a86", i, 8, 9, 8); rect(x, "#3a4240", 0, 34, w, 6); }, clamp);

  /* ---- landmarks ---- */
  make("clock", 64, 64, 10, (x) => { rect(x, "#4a5d52", 0, 0, 64, 64); rect(x, "#6d8070", 2, 2, 60, 2); x.fillStyle = "#b8a05a"; x.beginPath(); x.arc(32, 32, 27, 0, 7); x.fill(); x.fillStyle = "#e0dccb"; x.beginPath(); x.arc(32, 32, 23, 0, 7); x.fill(); x.fillStyle = "#24292a"; for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; x.fillRect(31 + Math.cos(a) * 19, 31 + Math.sin(a) * 19, 3, 3); } x.fillRect(31, 15, 3, 18); x.fillRect(31, 31, 12, 3); }, clamp);
  make("dome", 32, 32, 8, (x, r, w, h) => { coat(x, w, h, ["#a7b4ae", "#c0cac2"], r); x.fillStyle = "rgba(230,236,228,.7)"; x.beginPath(); x.moveTo(8, 24); x.lineTo(16, 10); x.lineTo(18, 24); x.fill(); x.strokeStyle = "#5e6d69"; x.lineWidth = 2; x.beginPath(); x.moveTo(0, 32); x.lineTo(16, 0); x.lineTo(32, 32); x.closePath(); x.stroke(); }, clamp);
  make("glassDome", 32, 32, 8, (x, r, w, h) => { for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) rect(x, pick(r, ["#8fb0a6", "#a4c0b4", "#7c9d94", "#b9cfc2"]), i * 8, j * 8, 8, 8); x.fillStyle = "#d3d9cd"; for (let i = 0; i < 32; i += 8) { x.fillRect(i, 0, 1, h); x.fillRect(0, i, w, 1); } });
  make("sail", 32, 32, 8, (x, r, w, h) => { coat(x, w, h, ["#d3d5ca", "#e0e1d6", "#e9e9df"], r, { contrast: 0.9 }); for (let i = 0; i < 32; i += 8) rect(x, "#c2c6bc", i, 0, 1, h); });
  make("gatePanel", 64, 32, 10, (x, r, w, h) => { rect(x, "#47625e", 0, 0, w, h); rect(x, "#b8a05a", 0, 0, w, 3); rect(x, "#b8a05a", 0, h - 3, w, 3); for (let i = 4; i < w; i += 12) { rect(x, "#8d3f33", i, 7, 8, 18); rect(x, "#b8a05a", i + 2, 10, 4, 4); rect(x, "#b8a05a", i + 1, 18, 6, 2); } });
  make("lantern", 16, 16, 4, (x, r, w, h) => { rect(x, "#a8402f", 0, 0, w, h); for (let i = 1; i < w; i += 4) rect(x, "#c65b40", i, 2, 2, h - 4); rect(x, "#c8a955", 0, 0, w, 2); rect(x, "#c8a955", 0, h - 2, w, 2); });
  make("bigQ", 64, 64, 4, (x) => { rect(x, "#9c3d30", 0, 0, 64, 64); x.strokeStyle = "#e6e2d0"; x.lineWidth = 10; x.beginPath(); x.arc(31, 30, 18, 0, 7); x.stroke(); x.beginPath(); x.moveTo(36, 36); x.lineTo(52, 54); x.stroke(); }, clamp);
  const silo = (f) => (x, r, w, h) => { coat(x, w, h, ["#a7a89c", "#b6b5a8"], r); f(x, r, w, h); drips(x, w, 0, r, "rgba(90,94,88,.3)", 10, 50); };
  make("siloA", 64, 64, 14, silo((x) => { rect(x, "#6f958e", 0, 0, 64, 20); rect(x, "#a4553f", 0, 20, 64, 8); rect(x, "#c0b48c", 14, 30, 34, 30); for (const a of [21, 37]) rect(x, "#24292a", a, 38, 5, 7); rect(x, "#24292a", 22, 51, 19, 3); }));
  make("siloB", 64, 64, 14, silo((x) => { rect(x, "#a08a52", 0, 0, 64, 16); rect(x, "#4f716c", 0, 16, 64, 10); rect(x, "#a4553f", 12, 30, 38, 28); for (const a of [20, 36]) { rect(x, "#e0dccb", a, 36, 8, 8); rect(x, "#24292a", a + 3, 38, 4, 4); } rect(x, "#e0dccb", 22, 50, 18, 4); }));
  make("mural1", 256, 128, 20, (x, r, w, h) => {
    coat(x, w, h, ["#878b84", "#959990"], r); const blob = (c, n, s) => { x.fillStyle = c; for (let i = 0; i < n; i++) { x.beginPath(); x.ellipse(r() * w, 60 + (r() - 0.5) * 80, s + r() * s, s * 0.5 + r() * s * 0.5, r() * 3, 0, 7); x.fill(); } };
    blob("#5f8782", 7, 18); blob("#a4553f", 6, 14); blob("#c0ab60", 6, 11); blob("#d3cfbe", 5, 9); blob("#33403f", 5, 8);
    x.save(); x.rotate(-0.05); x.font = "italic 40px Changa"; for (const [t, a, b, c] of [["SHRED", 14, 74, "#d8d4c3"], ["OR DIE", 134, 88, "#b8a05a"]]) { x.lineWidth = 8; x.strokeStyle = "#24292a"; x.strokeText(t, a, b); x.fillStyle = c; x.fillText(t, a, b); } x.restore();
    if (logos.mark) x.drawImage(stamp(logos.mark, 40, 22, "#d8d4c3"), 104, 100); drips(x, w, 70, r, "rgba(60,66,64,.4)", 30, 50); wear(x, w, h, r, 0.18, "#8d918a");
  });
  make("trestle", 32, 64, 5, (x, r, w, h) => { x.strokeStyle = "#cfcbbb"; x.lineWidth = 2; for (let j = 0; j < h; j += 32) { x.beginPath(); x.moveTo(0, j); x.lineTo(32, j + 32); x.moveTo(32, j); x.lineTo(0, j + 32); x.stroke(); rect(x, "#bdb9a8", 0, j, w, 2); } rect(x, "#d8d4c3", 0, 0, 2, h); rect(x, "#d8d4c3", 15, 0, 2, h); }, {});
  make("barBase", 16, 16, 5, (x, r, w, h) => { coat(x, w, h, ["#54443a", "#6b574a"], r); speck(x, w, h, "#b9a98a", 12, r); }); plain("barCustard", ["#d2bf82", "#e0cf95"], 4); make("barTop", 32, 32, 5, (x, r, w, h) => { coat(x, w, h, ["#3d302a", "#4d3d35"], r); speck(x, w, h, "#75645a", 20, r, 4); });
  for (const [i, a, b] of [[0, "#6f958e", "#d8d4c3"], [1, "#a4553f", "#d8d4c3"], [2, "#c0ab60", "#33403f"]]) make("board" + i, 16, 32, 5, (x, r, w, h) => { rect(x, b, 0, 0, w, h); rect(x, a, 0, 8, w, 9); rect(x, a, 7, 0, 2, h); });

  /* ---- steel, paint, cloth ---- */
  plain("steelGreen", ["#5b7566", "#6a8473", "#7a9280"], 8, (x, r, w) => drips(x, w, 0, r, "rgba(122,98,78,.35)", 5, 16));
  plain("ironGreen", ["#3f5248", "#4c6055"], 6); plain("steelRust", ["#7a6a5f", "#897669", "#97867a"], 8, (x, r, w, h) => speck(x, w, h, "#6a4e40", 30, r, 3));
  plain("craneOrange", ["#a9623f", "#b9704a"], 6); plain("gold", ["#a88f4c", "#c2a962"], 6); plain("paintWhite", ["#cbcabc", "#dbd9ca"], 7, (x, r, w) => drips(x, w, 0, r, "rgba(140,120,98,.3)", 4, 14)); plain("paintRed", ["#8d4236", "#a05043"], 7);
  plain("domeGreen", ["#64867a", "#749689", "#86a698"], 8, (x, r, w, h) => { for (let i = 0; i < w; i += 8) rect(x, "#567669", i, 0, 1, h); });
  plain("tileGreen", ["#4d6b5d", "#5b7a6a"], 8, (x, r, w, h) => { for (let i = 0; i < w; i += 4) rect(x, "#3f5a4e", i, 0, 1, h); for (let j = 0; j < h; j += 8) rect(x, "#6f8d7c", 0, j, w, 1); });
  make("guard", 32, 16, 6, (x, r, w, h) => { coat(x, w, h, ["#8f9690", "#a3a9a1"], r); rect(x, "#c0c4b9", 0, 2, w, 2); rect(x, "#6d7570", 0, 6, w, 3); rect(x, "#c0c4b9", 0, 10, w, 2); rect(x, "#6d7570", 0, 14, w, 2); });
  make("lattice", 32, 16, 5, (x, r, w, h) => { rect(x, "#6b8474", 0, 0, w, 2); rect(x, "#6b8474", 0, 13, w, 3); for (let i = 0; i < w; i += 8) rect(x, "#7a9280", i + 1, 0, 2, h); rect(x, "#6b8474", 0, 7, w, 1); }, {});
  make("railWhite", 32, 16, 4, (x, r, w, h) => { rect(x, "#d2d0c1", 0, 0, w, 2); for (let i = 0; i < w; i += 4) rect(x, "#c6c4b5", i, 0, 1, h); }, {});
  make("hedge", 32, 32, 8, (x, r, w, h) => { coat(x, w, h, ["#4f6250", "#5f7359", "#738565"], r, { contrast: 2 }); speck(x, w, h, "#8b9a72", 40, r); });

  /* ---- traffic ---- */
  make("carSide", 128, 24, 14, (x, r, w, h) => { coat(x, w, h, ["#b9b9ae", "#c6c5b9"], r, { contrast: 0.7 }); rect(x, "#9a9b92", 0, 12, w, 1); rect(x, "#5a605e", 0, 19, w, 5); for (const a of [42, 74]) rect(x, "#97988f", a, 0, 1, 18); for (const c of [24, 104]) { x.fillStyle = "#2a2f2e"; x.beginPath(); x.arc(c, 19, 10, 0, 7); x.fill(); x.fillStyle = "#8a8f89"; x.beginPath(); x.arc(c, 19, 4, 0, 7); x.fill(); } rect(x, "#e2dfc8", 1, 5, 5, 4); rect(x, "#a04a3a", 122, 5, 5, 4); }, clamp);
  make("carGlass", 64, 16, 8, (x) => { rect(x, "#bdbdb1", 0, 0, 64, 16); rect(x, "#33403f", 3, 2, 27, 13); rect(x, "#33403f", 34, 2, 27, 13); x.fillStyle = "#6f8b86"; for (const a of [7, 39]) { x.beginPath(); x.moveTo(a, 15); x.lineTo(a + 9, 2); x.lineTo(a + 14, 2); x.lineTo(a + 5, 15); x.fill(); } }, clamp);
  make("carTop", 16, 16, 4, (x, r, w, h) => coat(x, w, h, ["#bcbcb0", "#c9c8bb"], r, { contrast: 0.7 }));
  make("busSide", 160, 40, 14, (x, r, w, h) => { rect(x, "#cfcdbd", 0, 0, w, h); rect(x, "#4f716c", 0, 22, w, 10); rect(x, "#a08a52", 0, 20, w, 2); for (let i = 0; i < 9; i++) { rect(x, "#2f3a39", 4 + i * 17, 5, 15, 13); rect(x, "#6c8782", 5 + i * 17, 6, 13, 7); } for (const a of [30, 106]) { rect(x, "#2f3a39", a, 5, 12, 28); rect(x, "#5d7672", a + 1, 6, 4, 25); rect(x, "#5d7672", a + 7, 6, 4, 25); } rect(x, "#4b5250", 0, 35, w, 5); for (const c of [22, 132]) { x.fillStyle = "#24292a"; x.beginPath(); x.arc(c, 37, 9, 0, 7); x.fill(); } }, clamp);
  make("busEnd", 40, 48, 10, (x) => { rect(x, "#cfcdbd", 0, 0, 40, 48); rect(x, "#24292a", 4, 2, 32, 7); x.fillStyle = "#d3b75f"; x.font = '700 8px "Chakra"'; x.fillText("99 ALL", 6, 8); rect(x, "#33403f", 3, 11, 34, 17); rect(x, "#6f8b86", 6, 12, 10, 12); rect(x, "#4f716c", 0, 31, 40, 7); rect(x, "#e4e2cf", 4, 38, 6, 4); rect(x, "#e4e2cf", 30, 38, 6, 4); rect(x, "#4b5250", 0, 44, 40, 4); }, clamp);
  make("trainSide", 160, 36, 12, (x, r, w, h) => { rect(x, "#c8c9bd", 0, 0, w, h); rect(x, "#4f6d86", 0, 24, w, 3); rect(x, "#b8a05a", 0, 27, w, 2); rect(x, "#2f3a39", 3, 7, w - 6, 14); for (let i = 0; i < 12; i++) rect(x, "#6c8782", 5 + i * 13, 8, 10, 8); for (const a of [34, 86, 128]) { rect(x, "#a3a69b", a, 4, 14, 28); rect(x, "#2f3a39", a + 2, 7, 4, 15); rect(x, "#2f3a39", a + 8, 7, 4, 15); } }, clamp);
  make("trainEnd", 32, 36, 8, (x) => { rect(x, "#c8c9bd", 0, 0, 32, 36); rect(x, "#2f3a39", 3, 5, 26, 15); rect(x, "#6c8782", 5, 6, 9, 10); rect(x, "#4f6d86", 0, 24, 32, 5); rect(x, "#e4e2cf", 3, 30, 5, 3); rect(x, "#e4e2cf", 24, 30, 5, 3); }, clamp);

  /* ---- growing things ---- */
  make("bark", 32, 64, 10, (x, r, w, h) => { coat(x, w, h, ["#5f5449", "#716456", "#837565"], r, { contrast: 1.6 }); for (let i = 0; i < 26; i++) rect(x, "#4b4239", (r() * w) | 0, (r() * h) | 0, 1, 8 + r() * 20); speck(x, w, h, "#6d7c5e", 40, r, 2); });
  make("logEnd", 32, 32, 8, (x) => { for (const [q, c] of [[16, "#6a5d4f"], [14, "#a3927a"], [11, "#8f7f69"], [8, "#a89881"], [4, "#8f7f69"]]) { x.fillStyle = c; x.beginPath(); x.arc(16, 16, q, 0, 7); x.fill(); } }, clamp);
  const leafy = (cols, trunk) => (x, r, w, h) => {
    rect(x, trunk, w / 2 - 2, h * 0.5, 4, h * 0.5); rect(x, trunk, w / 2 - 9, h * 0.52, 8, 2); rect(x, trunk, w / 2 + 2, h * 0.46, 9, 2);
    for (let i = 0; i < 260; i++) { const a = r() * 6.28, q = Math.sqrt(r()), px = w / 2 + Math.cos(a) * q * w * 0.44, py = h * 0.34 + Math.sin(a) * q * h * 0.31; x.fillStyle = cols[Math.min(cols.length - 1, ((1 - (py / h - 0.03) / 0.64) * cols.length + (r() - 0.5) * 1.6) | 0)] || cols[0]; x.fillRect(px | 0, py | 0, 2 + r() * 4, 2 + r() * 3); }
  };
  make("maple", 64, 64, 10, leafy(["#4b5f4d", "#5b7058", "#6f8263", "#87966f"], "#5c5347"), clamp);
  make("cherry", 64, 64, 10, leafy(["#a07f80", "#b89495", "#caa9a7", "#dcc1bc"], "#5a4d49"), clamp);
  make("fern", 48, 32, 8, (x, r) => { for (let i = 0; i < 20; i++) { x.strokeStyle = pick(r, ["#4f6a4e", "#61795a", "#7a8c62"]); x.lineWidth = 2; x.beginPath(); x.moveTo(24, 32); x.quadraticCurveTo(24 + (r() - 0.5) * 20, 6, 24 + (r() - 0.5) * 48, 12 + r() * 18); x.stroke(); } }, clamp);
  make("palm", 48, 64, 8, (x, r) => { x.strokeStyle = "#7a6b58"; x.lineWidth = 4; x.beginPath(); x.moveTo(23, 64); x.quadraticCurveTo(26, 40, 24, 18); x.stroke(); for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.28; x.strokeStyle = pick(r, ["#55694f", "#677b59", "#7f8d66"]); x.lineWidth = 2; x.beginPath(); x.moveTo(24, 17); x.quadraticCurveTo(24 + Math.cos(a) * 14, 12 + Math.sin(a) * 9 - 5, 24 + Math.cos(a) * 22, 19 + Math.sin(a) * 13); x.stroke(); } }, clamp);

  /* Place names, one row each. */
  const N = SPOTS.length;
  make("signs", 128, N * 32, 8, (x, r, w) => {
    x.textAlign = "center";
    SPOTS.forEach((s, i) => {
      const y = i * 32; rect(x, "#3f5a56", 0, y, w, 32); x.strokeStyle = "#cfcbb9"; x.strokeRect(1.5, y + 1.5, w - 3, 29);
      const name = s.n.replace(/^THE /, ""); let z = 17; do { x.font = `700 ${z}px "Chakra"`; z--; } while (x.measureText(name).width > w - 12 && z > 8);
      x.fillStyle = "#dedac9"; x.fillText(name, w / 2, y + 16 + z * 0.36);
    });
    x.textAlign = "left";
  }, clamp);
  plain("signBack", ["#8a8f89", "#9a9e96"], 5);
}

/* One turn of horizon. u = 0.5 is north: the Lions and the North Shore wall. West is the Island, low and far off.
   South-east, on its own, the volcano over the border.
   Two of them come back: this one, and the same sky from the west coast. */
export function panorama() {
  const w = 2048, h = 256, [c, x] = canvas(w, h), r = rng(604);
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#98aca8"); g.addColorStop(0.45, "#b2c0b9"); g.addColorStop(0.8, "#cfd3c8"); g.addColorStop(1, "#b9c2bb");
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  const a = noise(w, 9, r), b = noise(w, 27, r), d = noise(w, 71, r), img = x.getImageData(0, 0, w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const v = a(i, j * 5) * 0.5 + b(i, j * 6) * 0.32 + d(i, j * 7) * 0.18, k = (Math.floor(v * 7) / 7 - 0.5) * 44 * (1 - Math.max(0, j - 150) / 110), p = (j * w + i) * 4; for (let q = 0; q < 3; q++) img.data[p + q] += k; }
  x.putImageData(img, 0, 0);
  const open = document.createElement("canvas"); open.width = w; open.height = h;
  const z = open.getContext("2d", { willReadFrequently: true }); z.drawImage(c, 0, 0);
  return [skyline(c, x, w, h), skyline(open, z, w, h, true)];
}

function skyline(c, x, w, h, sky) {
  /* Next stop, Japan: from the open side of the Island there is no land from south round to north-west. The hills go down into it. */
  const from = 0.635 * w, to = 0.985 * w, sink = (u) => { const d = Math.min(u * w - from, to - u * w); return sky && d > 0 ? Math.max(0, 1 - d / 170) ** 1.7 : 1; };
  const near = (u, m, s) => { const q = Math.min(Math.abs(u - m), 1 - Math.abs(u - m)); return Math.exp(-((q / s) ** 2)); };
  const ridge = (base, amp, col, seed, high, snow) => {
    const n1 = noise(w, 14, rng(seed)), n2 = noise(w, 46, rng(seed + 1)), n3 = noise(w, 150, rng(seed + 2));
    for (let i = 0; i < w; i++) {
      const u = i / w, k = high(u) * sink(u), y = base - (n1(i, 0) * 0.55 + n2(i, 5) * 0.31 + n3(i, 9) * 0.14) * amp * k;
      rect(x, col, i, y | 0, 1, h - y);
      const deep = snow * k * (0.6 + n3(i, 3)) - Math.max(0, y - (base - amp * 0.62 * k)) * 0.8;
      if (snow && deep > 1) for (let q = 0; q < deep; q++) if ((i + q) % 5 || q < deep * 0.5) rect(x, q < deep * 0.6 ? "#d3dad4" : "#b9c4be", i, (y + q) | 0, 1, 1);
    }
  };
  /* volcano */
  for (let i = -120; i <= 120; i++) { const u = 0.128 * w + i, y = 226 - 52 * Math.pow(1 - Math.abs(i) / 120, 1.25); rect(x, "#a9b8b4", u | 0, y | 0, 1, h - y); const s = 30 * (1 - Math.abs(i) / 74) + ((i * 7) % 5); if (s > 0) rect(x, "#dbe0d9", u | 0, y | 0, 1, s); }
  ridge(232, 96, "#9dada9", 5, (u) => 0.18 + 0.95 * near(u, 0.5, 0.17) + 0.4 * near(u, 0.78, 0.12), 15);
  /* the two peaks everybody can name */
  for (const [u, hh, a, b] of [[0.424, 112, 62, 26], [0.4465, 100, 22, 66]]) for (let i = -a; i <= b; i++) { const q = i < 0 ? -i / a : i / b, y = 232 - hh + hh * 0.86 * Math.pow(q, 0.95) + ((i * 13 + 91) % 5) * q * 1.6, X = (u * w + i) | 0; rect(x, i > 3 ? "#8b9c98" : "#97a8a4", X, y | 0, 1, h - y); for (let s = 0; s < 32 * (1 - q); s++) if ((i * 3 + s * 2 + 400) % 7 > (s / 7 | 0)) rect(x, i > 3 ? "#c3ccc6" : "#dee3dc", X, (y + s) | 0, 1, 1); }
  ridge(238, 74, "#83958f", 31, (u) => 0.16 + 0.9 * near(u, 0.52, 0.15) + 0.25 * near(u, 0.76, 0.1), 5);
  ridge(243, 42, "#6d807a", 57, (u) => 0.22 + 0.85 * near(u, 0.5, 0.16), 0);
  const t = rng(12);
  for (let i = 0; i < w; i += 4) { const u = i / w, th = (4 + t() * 12) * (0.35 + 0.75 * near(u, 0.5, 0.2)), y = 249; for (let j = 0; j < th; j++) { const q = (j / th) * 3.4; rect(x, "#5b6e67", (i - q) | 0, (y - th + j) | 0, Math.max(1, q * 2), 1); } }
  rect(x, "#64776f", 0, 248, w, 8);
  if (!sky) return crush(c, x, 44);
  for (let i = from | 0; i < to; i++) {
    const end = Math.min(i - from, to - i), y = Math.max(227, 236 - Math.max(0, end - 20) * 0.12) | 0; // the water's edge comes up to meet them
    rect(x, "#a3b3ae", i, y, 1, 3); rect(x, "#adb9b3", i, y + 3, 1, 3); rect(x, "#b3beb8", i, y + 6, 1, h - y - 6);
  }
  return crush(c, x, 44);
}

export function seaCanvas() {
  const [c, x] = canvas(128, 128), r = rng(49);
  coat(x, 128, 128, ["#566f6f", "#637d7b", "#728c87"], r, { big: 5, mid: 13, contrast: 1.5 });
  for (let i = 0; i < 90; i++) { const y = (r() * 128) | 0, a = (r() * 128) | 0, n = 4 + r() * 13; for (let k = 0; k < n; k++) rect(x, i % 3 ? "#839c95" : "#4b6364", (a + k) % 128, (y + Math.sin(k / 3) * 1.2 + 128) % 128 | 0, 1, 1); }
  speck(x, 128, 128, "#a9bbb1", 26, r, 3);
  return crush(c, x, 12);
}
