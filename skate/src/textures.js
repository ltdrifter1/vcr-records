/* Every surface in the lot, painted at 64-128px and crushed to a small palette the way a CLUT would.
   Release sleeves and the label marks are the only images loaded; everything else is drawn here. */

import { pixelTexture } from "./ps1.js";

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.imageSmoothingEnabled = false;
  return [c, x];
}

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/* Tiling value noise */
function noise(size, cells, r) {
  const g = Array.from({ length: cells * cells }, r);
  return (x, y) => {
    const fx = (x / size) * cells, fy = (y / size) * cells;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    let u = fx - x0, v = fy - y0;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const at = (i, j) => g[(((j % cells) + cells) % cells) * cells + (((i % cells) + cells) % cells)];
    return (at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u) * (1 - v) + (at(x0, y0 + 1) * (1 - u) + at(x0 + 1, y0 + 1) * u) * v;
  };
}

/* Mottled base coat between two or three colours, with grit. */
function coat(x, w, h, cols, r, o = {}) {
  const big = noise(w, o.big || 4, r), mid = noise(w, o.mid || 11, r), fine = noise(w, o.fine || 32, r);
  const pal = cols.map(hex);
  const img = x.getImageData(0, 0, w, h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      let t = big(i, j) * 0.5 + mid(i, j) * 0.32 + fine(i, j) * 0.18 + (r() - 0.5) * (o.grit || 0.12);
      t = Math.max(0, Math.min(0.999, (t - 0.5) * (o.contrast || 1.5) + 0.5)) * (pal.length - 1);
      const k = Math.floor(t), f = t - k, a = pal[k], b = pal[k + 1];
      const p = (j * w + i) * 4;
      for (let c = 0; c < 3; c++) img.data[p + c] = a[c] + (b[c] - a[c]) * f;
      img.data[p + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
}

function speck(x, w, h, col, n, r, s = 1) {
  x.fillStyle = col;
  for (let i = 0; i < n; i++) x.fillRect((r() * w) | 0, (r() * h) | 0, 1 + ((r() * s) | 0), 1);
}

function crack(x, w, h, r, col, len, dir = r() * 6.28) {
  let px = r() * w, py = r() * h;
  x.fillStyle = col;
  for (let i = 0; i < len; i++) {
    x.fillRect((((px | 0) % w) + w) % w, (((py | 0) % h) + h) % h, 1, 1);
    dir += (r() - 0.5) * 1.1;
    px += Math.cos(dir); py += Math.sin(dir);
  }
}

function drips(x, w, y0, r, col, n, max) {
  x.fillStyle = col;
  for (let i = 0; i < n; i++) x.fillRect((r() * w) | 0, y0, 1, 3 + r() * max);
}

/* Crush to n colours: popularity on a 4-bit grid, nearest match, no dithering (the shader does that). */
function crush(c, x, n) {
  const img = x.getImageData(0, 0, c.width, c.height), d = img.data;
  const bins = new Map();
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    const k = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4);
    const b = bins.get(k) || [0, 0, 0, 0];
    b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3]++;
    bins.set(k, b);
  }
  const cand = [...bins.values()].map((b) => [b[0] / b[3], b[1] / b[3], b[2] / b[3], b[3]]).sort((a, b) => b[3] - a[3]);
  const pal = [];
  for (const q of cand) {
    if (pal.length >= n) break;
    if (pal.every((p) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 > 110)) pal.push(q);
  }
  for (let i = 0; i < d.length; i += 4) {
    d[i + 3] = d[i + 3] < 128 ? 0 : 255;
    let best = pal[0], bd = Infinity;
    for (const p of pal) {
      const e = (p[0] - d[i]) ** 2 + (p[1] - d[i + 1]) ** 2 + (p[2] - d[i + 2]) ** 2;
      if (e < bd) { bd = e; best = p; }
    }
    if (best) { d[i] = best[0]; d[i + 1] = best[1]; d[i + 2] = best[2]; }
  }
  x.putImageData(img, 0, 0);
  return c;
}

export function loadImage(src) {
  return new Promise((res) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => res(null);
    i.src = src;
  });
}

/* Tinted stamp of a white-on-alpha mark. */
export function stamp(img, w, h, col) {
  const [c, x] = canvas(w, h);
  if (!img) return c;
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = "high";
  x.drawImage(img, 0, 0, w, h);
  x.globalCompositeOperation = "source-in";
  x.fillStyle = col;
  x.fillRect(0, 0, w, h);
  return c;
}

function wear(x, w, h, r, amount, col = null) {
  /* Knock holes or scuffs into whatever is already painted */
  const n1 = noise(w, 9, r), n2 = noise(w, 26, r);
  const img = x.getImageData(0, 0, w, h), d = img.data, c = col && hex(col);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (n1(i, j) * 0.55 + n2(i, j) * 0.35 + r() * 0.1 < amount) {
      const p = (j * w + i) * 4;
      if (c) { d[p] = c[0]; d[p + 1] = c[1]; d[p + 2] = c[2]; } else d[p + 3] = 0;
    }
  }
  x.putImageData(img, 0, 0);
}

export async function buildTextures(sleeves) {
  const [stacked, oval, mark, word] = await Promise.all(["logo-stacked", "logo-oval", "logo-mark", "logo-word"].map((n) => loadImage(`/skate/img/${n}.webp`)));
  const T = {};
  const add = (name, c, o) => { T[name] = pixelTexture(c, o || { mips: name !== "fence" }); };
  const make = (name, w, h, colours, fn, o) => {
    const [c, x] = canvas(w, h);
    fn(x, rng(name.length * 977 + name.charCodeAt(0) * 131 + name.charCodeAt(name.length - 1) * 17), w, h);
    if (colours) crush(c, x, colours);
    add(name, c, o);
    return c;
  };

  /* ---- ground ---- */
  make("asphalt", 128, 128, 20, (x, r, w, h) => {
    coat(x, w, h, ["#565b59", "#686d6a", "#7b807b"], r, { big: 3, contrast: 1.3, grit: 0.24 });
    speck(x, w, h, "#868a84", 200, r); speck(x, w, h, "#505553", 190, r, 2);
    for (let i = 0; i < 5; i++) crack(x, w, h, r, "#424746", 70 + r() * 60);
    x.fillStyle = "#5a5f5d"; x.fillRect(74, 20, 34, 27); // utility patch
    x.strokeStyle = "#454a49"; x.strokeRect(74.5, 20.5, 34, 27);
  });
  make("slab", 128, 128, 20, (x, r, w, h) => {
    coat(x, w, h, ["#8f938b", "#a3a69c", "#b4b5a9"], r, { big: 4, contrast: 1.4 });
    speck(x, w, h, "#7f837d", 220, r, 2); speck(x, w, h, "#c0c0b3", 160, r);
    for (let i = 0; i < 3; i++) crack(x, w, h, r, "#7d817b", 60);
    x.fillStyle = "#747973"; x.fillRect(0, 0, w, 2); x.fillRect(0, 0, 2, h);
    x.fillStyle = "#bdbdb0"; x.fillRect(0, 2, w, 1); x.fillRect(2, 2, 1, h);
    x.fillStyle = "rgba(60,64,62,.35)"; // wheel marks
    for (let i = 0; i < 6; i++) { const y = r() * h; for (let k = 0; k < 40; k++) x.fillRect((20 + k * 2 + r() * 2) | 0, (y + Math.sin(k / 9 + i) * 5) | 0, 2, 1); }
  });
  make("concrete", 64, 64, 14, (x, r, w, h) => {
    coat(x, w, h, ["#7f847d", "#949890", "#a4a69c"], r, { contrast: 1.3 });
    speck(x, w, h, "#6f746e", 60, r); drips(x, w, 0, r, "rgba(90,95,90,.5)", 9, 22);
    x.fillStyle = "#6c716c"; for (const [a, b] of [[10, 12], [42, 12], [10, 44], [42, 44]]) x.fillRect(a, b, 2, 2);
  });
  make("ledge", 64, 64, 12, (x, r, w, h) => {
    coat(x, w, h, ["#a7a99f", "#b9b9ad", "#c7c6b9"], r, { contrast: 1.2 });
    speck(x, w, h, "#8d9089", 80, r, 2);
    x.fillStyle = "rgba(60,66,64,.55)"; for (let i = 0; i < 90; i++) x.fillRect((r() * w) | 0, ((r() < 0.5 ? 0 : 58) + r() * 6) | 0, 3 + r() * 6, 1); // waxed edges
  });
  make("paint", 32, 32, 6, (x, r, w, h) => { coat(x, w, h, ["#b9b8aa", "#d3d1c2"], r); wear(x, w, h, r, 0.4); }, {});
  make("stain", 64, 64, 0, (x, r, w, h) => {
    const n = noise(w, 6, r), img = x.createImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const d = Math.hypot(i - 32, j - 32) / 32 + (n(i, j) - 0.5) * 0.9, p = (j * w + i) * 4;
      img.data[p] = 40; img.data[p + 1] = 46; img.data[p + 2] = 46; img.data[p + 3] = d < 0.55 ? 90 : d < 0.75 ? 48 : 0;
    }
    x.putImageData(img, 0, 0);
  }, { clamp: true });
  make("shadow", 32, 32, 0, (x, r, w, h) => { x.fillStyle = "rgba(16,20,20,.5)"; x.fillRect(2, 0, w - 4, h - 2); }, { clamp: true });
  make("manhole", 32, 32, 8, (x) => {
    x.fillStyle = "#6a6f6b"; x.beginPath(); x.arc(16, 16, 15, 0, 7); x.fill();
    x.fillStyle = "#4b504e"; x.beginPath(); x.arc(16, 16, 13, 0, 7); x.fill();
    x.fillStyle = "#73786f"; for (let i = 5; i < 28; i += 4) for (let j = 5; j < 28; j += 4) x.fillRect(i, j, 2, 2);
  }, { clamp: true });
  make("stencil", 160, 74, 4, (x, r, w, h) => {
    x.drawImage(stamp(stacked, w - 4, h - 4, "#c9c8b9"), 2, 2);
    wear(x, w, h, r, 0.3);
  }, { clamp: true });

  /* ---- walls ---- */
  const bricks = (x, r, w, h, base, mortar, peel) => {
    x.fillStyle = mortar; x.fillRect(0, 0, w, h);
    const bh = 8, bw = 16;
    for (let j = 0; j < h / bh; j++) for (let i = -1; i < w / bw + 1; i++) {
      const c = base[(r() * base.length) | 0];
      x.fillStyle = c; x.fillRect(i * bw + (j % 2) * 8, j * bh, bw - 1, bh - 1);
      if (r() < 0.5) { x.fillStyle = "rgba(255,255,255,.07)"; x.fillRect(i * bw + (j % 2) * 8, j * bh, bw - 1, 1); }
    }
    if (peel) { const [c2, x2] = canvas(w, h); coat(x2, w, h, peel, r, { contrast: 1.1 }); x2.fillStyle = "rgba(70,78,74,.28)"; for (let j = 0; j < h / bh; j++) { x2.fillRect(0, j * bh + 7, w, 1); for (let i = 0; i < w / bw + 1; i++) x2.fillRect(i * bw + (j % 2) * 8 - 1, j * bh, 1, 8); } wear(x2, w, h, r, 0.31); x.drawImage(c2, 0, 0); }
    drips(x, w, 0, r, "rgba(60,66,62,.22)", 16, 70);
  };
  make("brick", 128, 128, 22, (x, r, w, h) => bricks(x, r, w, h, ["#8a7567", "#93796a", "#7f6b5f", "#9a8574"], "#8f8c80", ["#bcb9a9", "#cbc7b6", "#d6d2c1"]));
  make("brickAqua", 128, 64, 18, (x, r, w, h) => { bricks(x, r, w, h, ["#8a7567", "#7f6b5f"], "#7f827a", ["#5f8782", "#73988f", "#86a79d"]); x.fillStyle = "#4d6d69"; x.fillRect(0, 0, w, 3); });
  make("darkBrick", 64, 64, 14, (x, r, w, h) => bricks(x, r, w, h, ["#5f625d", "#6a6c66", "#555853"], "#474a47", null));
  make("blockwork", 128, 128, 18, (x, r, w, h) => {
    coat(x, w, h, ["#8b9089", "#9ba097", "#a9aca1"], r, { contrast: 1.4 });
    for (let j = 0; j < 8; j++) { x.fillStyle = "#777c76"; x.fillRect(0, j * 16, w, 1); for (let i = 0; i < 5; i++) x.fillRect(i * 32 + (j % 2) * 16, j * 16, 1, 16); x.fillStyle = "rgba(255,255,255,.09)"; x.fillRect(0, j * 16 + 1, w, 1); }
    drips(x, w, 0, r, "rgba(74,82,78,.3)", 24, 80); speck(x, w, h, "#7a7f79", 120, r, 2);
    x.fillStyle = "#6e7d69"; for (let i = 0; i < 160; i++) x.fillRect((r() * w) | 0, h - 1 - ((r() * r() * 14) | 0), 2, 1); // moss line
  });
  const corr = (cols, dark, light, rust) => (x, r, w, h) => {
    coat(x, w, h, cols, r, { contrast: 1.2 });
    for (let i = 0; i < w; i += 8) { x.fillStyle = dark; x.fillRect(i, 0, 3, h); x.fillStyle = light; x.fillRect(i + 5, 0, 1, h); }
    drips(x, w, 0, r, rust, 12, 40); speck(x, w, h, rust, 50, r, 3);
    x.fillStyle = dark; x.fillRect(0, 0, w, 2); x.fillRect(0, h - 2, w, 2);
  };
  make("corrAqua", 64, 64, 14, corr(["#64908a", "#789f97", "#8bada3"], "#4f7470", "#9dbab0", "#8a6f5c"));
  make("corrRust", 64, 64, 14, corr(["#8a6a58", "#977666", "#a58674"], "#6b5247", "#b59988", "#5d4a41"));
  make("rollDoor", 64, 64, 10, (x, r, w, h) => { coat(x, w, h, ["#8d9690", "#9da59d"], r); for (let j = 0; j < h; j += 8) { x.fillStyle = "#6d7671"; x.fillRect(0, j, w, 2); x.fillStyle = "#b2b8ae"; x.fillRect(0, j + 2, w, 1); } });
  make("hazard", 32, 32, 6, (x, r, w, h) => {
    x.fillStyle = "#b8a05a"; x.fillRect(0, 0, w, h); x.fillStyle = "#3d403f";
    for (let i = -32; i < 64; i += 16) { x.beginPath(); x.moveTo(i, h); x.lineTo(i + 8, h); x.lineTo(i + 8 + 32, 0); x.lineTo(i + 32, 0); x.fill(); }
    wear(x, w, h, r, 0.33, "#8d9088");
  });
  make("window", 64, 80, 12, (x, r, w, h) => {
    x.fillStyle = "#50605e"; x.fillRect(0, 0, w, h);
    for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) {
      const v = r();
      x.fillStyle = v < 0.12 ? "#1f2727" : v < 0.3 ? "#8fa39b" : v < 0.6 ? "#5f7672" : "#6d857f";
      x.fillRect(i * 16 + 2, j * 16 + 2, 13, 13);
      if (v > 0.3) { x.fillStyle = "rgba(200,214,205,.35)"; x.beginPath(); x.moveTo(i * 16 + 2, j * 16 + 13); x.lineTo(i * 16 + 9, j * 16 + 2); x.lineTo(i * 16 + 12, j * 16 + 2); x.lineTo(i * 16 + 4, j * 16 + 14); x.fill(); }
      if (v < 0.06) { x.fillStyle = "#9aaea6"; x.fillRect(i * 16 + 3, j * 16 + 3, 4, 3); }
    }
    x.fillStyle = "#b0ad9f"; x.fillRect(0, h - 3, w, 3);
  }, { clamp: true });
  make("racks", 96, 96, 18, (x, r, w, h) => {
    x.fillStyle = "#3b403e"; x.fillRect(0, 0, w, h);
    for (let j = 0; j < 4; j++) { for (let i = 0; i < w; ) { const s = 2 + ((r() * 3) | 0); x.fillStyle = ["#a8a697", "#6f8f88", "#8a6e5d", "#4f5653", "#c0bcab", "#7b8a70"][(r() * 6) | 0]; x.fillRect(i, j * 24 + 4 + ((r() * 3) | 0), s, 18); i += s; } x.fillStyle = "#77694f"; x.fillRect(0, j * 24 + 22, w, 2); }
  });
  make("dark", 16, 16, 4, (x, r, w, h) => coat(x, w, h, ["#2b2f2e", "#393e3c"], r));
  make("rubber", 16, 16, 4, (x, r, w, h) => coat(x, w, h, ["#242827", "#363a39"], r));
  make("lamp", 8, 8, 0, (x, r, w, h) => { x.fillStyle = "#eef2e2"; x.fillRect(0, 0, w, h); });
  make("flat", 8, 8, 0, (x, r, w, h) => { x.fillStyle = "#b4b6ad"; x.fillRect(0, 0, w, h); });

  /* ---- steel and timber ---- */
  const bar = (a, b, c) => (x, r, w, h) => { coat(x, w, h, [a, b], r); x.fillStyle = c; x.fillRect(0, 3, w, 2); speck(x, w, h, "#6a5547", 7, r, 2); };
  make("metal", 16, 16, 8, bar("#7d8480", "#959b94", "#b5b9ae"));
  make("railYellow", 16, 16, 8, (x, r, w, h) => { bar("#ac9352", "#bfa663", "#d6c184")(x, r, w, h); wear(x, w, h, r, 0.34, "#8b918b"); });
  make("railRed", 16, 16, 8, (x, r, w, h) => { bar("#8d4a3a", "#a35a46", "#c08470")(x, r, w, h); wear(x, w, h, r, 0.34, "#8b918b"); });
  make("pipe", 16, 16, 8, bar("#7a8a70", "#8c9b80", "#adb79f"));
  make("plank", 32, 32, 10, (x, r, w, h) => { coat(x, w, h, ["#8a7a63", "#9d8c73", "#ab9b81"], r); for (let i = 0; i < 4; i++) { x.fillStyle = "#6a5d4b"; x.fillRect(i * 8, 0, 1, h); } for (let i = 0; i < 20; i++) { x.fillStyle = "rgba(90,78,60,.6)"; x.fillRect((r() * w) | 0, (r() * h) | 0, 1, 4 + r() * 9); } });
  make("plywood", 64, 64, 14, (x, r, w, h) => {
    coat(x, w, h, ["#97876d", "#a8987c", "#b6a88c"], r, { contrast: 1.2 });
    x.fillStyle = "#7a6b55"; x.fillRect(0, 0, w, 1); x.fillRect(0, 0, 1, h);
    for (let i = 0; i < 46; i++) { x.fillStyle = "rgba(112,98,74,.5)"; x.fillRect((r() * w) | 0, (r() * h) | 0, 1, 5 + r() * 16); }
    x.fillStyle = "rgba(54,56,54,.4)"; for (let i = 0; i < 34; i++) x.fillRect((r() * w) | 0, (r() * h) | 0, 1, 3 + r() * 8);
    x.fillStyle = "#6f6250"; for (const a of [4, 32, 60]) for (const b of [4, 32, 60]) x.fillRect(a, b, 1, 1);
  });
  const ramp = (cols, seam) => (x, r, w, h) => {
    coat(x, w, h, cols, r, { contrast: 1.25 });
    x.fillStyle = seam; x.fillRect(0, 0, 1, h); x.fillRect(64, 0, 1, h); x.fillRect(0, 63, w, 1);
    x.fillStyle = "rgba(48,54,53,.30)"; for (let i = 0; i < 90; i++) { const a = (r() * w) | 0, b = (r() * r() * h) | 0; x.fillRect(a, b, 1, 4 + r() * 16); }
    x.fillStyle = "rgba(222,222,206,.28)"; for (let i = 0; i < 36; i++) x.fillRect((r() * w) | 0, (r() * h) | 0, 1 + r() * 4, 1);
    x.fillStyle = seam; for (let a = 4; a < w; a += 20) for (let b = 4; b < h; b += 28) x.fillRect(a, b, 1, 1);
  };
  make("ramp", 128, 128, 20, ramp(["#6d948d", "#80a59c", "#92b2a8"], "#557571"));
  make("rampGreen", 128, 128, 20, ramp(["#7b8a70", "#8c9a7f", "#9da98e"], "#5f6d57"));
  make("bin", 64, 64, 12, (x, r, w, h) => { corr(["#5f7360", "#6d816c"], "#4d5e4e", "#83957f", "#7d6553")(x, r, w, h); x.fillStyle = "#c4c2b2"; x.fillRect(20, 22, 24, 9); x.fillStyle = "#3f4b40"; for (let i = 0; i < 5; i++) x.fillRect(22 + i * 4, 25, 3, 3); });
  make("binLid", 32, 32, 8, (x, r, w, h) => { coat(x, w, h, ["#4c5a4d", "#5a6a5a"], r); x.fillStyle = "#6d7e6b"; for (let i = 2; i < w; i += 8) x.fillRect(i, 0, 2, h); });
  make("barrier", 96, 32, 12, (x, r, w, h) => { coat(x, w, h, ["#a3a59a", "#b6b6a9", "#c2c1b3"], r); drips(x, w, 0, r, "rgba(90,95,90,.4)", 14, 18); x.fillStyle = "#6f8f88"; x.fillRect(0, 9, w, 5); wear(x, w, h, r, 0.28, "#9b9d93"); });

  /* ---- foliage and wire ---- */
  make("fence", 24, 24, 0, (x, r, w, h) => { x.fillStyle = "#8d948e"; for (let i = 0; i < 24; i++) { x.fillRect(i, (i * 1) % 12, 1, 1); x.fillRect(i, 12 + (i % 12), 1, 1); x.fillRect(i, 11 - (i % 12), 1, 1); x.fillRect(i, 23 - (i % 12), 1, 1); } });
  make("weed", 32, 32, 8, (x, r) => { for (let i = 0; i < 24; i++) { x.strokeStyle = ["#6d7d5c", "#82906d", "#97a07c", "#a09670"][(r() * 4) | 0]; x.beginPath(); const a = 8 + r() * 16; x.moveTo(a, 32); x.quadraticCurveTo(a, 18, a + (r() - 0.5) * 26, 4 + r() * 18); x.stroke(); } }, { clamp: true });

  /* ---- the van ---- */
  const van = (flip) => (x, r, w, h) => {
    coat(x, w, h, ["#c3c0b0", "#d0ccbb", "#d9d5c4"], r, { contrast: 0.9 });
    x.fillStyle = "#6f958e"; x.fillRect(0, 40, w, 9); x.fillStyle = "#4f716c"; x.fillRect(0, 49, w, 2);
    x.drawImage(stamp(oval, 92, 24, "#2f3635"), 18, 10);
    x.fillStyle = "#4b5250"; x.fillRect(0, h - 5, w, 5); x.fillStyle = "#a9a797"; x.fillRect(flip ? 30 : w - 31, 4, 1, h - 10);
    drips(x, w, 46, r, "rgba(110,92,74,.55)", 9, 12);
    x.fillStyle = "#2a2f2e"; for (const c of flip ? [33, 128 - 0] : [w - 33]) { x.beginPath(); x.arc(c, h + 1, 14, 0, 7); x.fill(); }
  };
  make("vanSide", 128, 68, 18, van(false), { clamp: true });
  make("vanSideR", 128, 68, 18, van(true), { clamp: true });
  make("vanBack", 64, 56, 12, (x, r, w, h) => { coat(x, w, h, ["#c3c0b0", "#d3cfbe"], r); x.fillStyle = "#8f8d7f"; x.fillRect(31, 0, 2, h); x.fillStyle = "#55706c"; x.fillRect(6, 6, 20, 14); x.fillRect(38, 6, 20, 14); x.fillStyle = "#8d4a3a"; x.fillRect(1, 34, 4, 9); x.fillRect(59, 34, 4, 9); });
  make("vanFront", 64, 24, 12, (x, r, w, h) => { coat(x, w, h, ["#c3c0b0", "#d3cfbe"], r); x.fillStyle = "#3a403e"; x.fillRect(16, 5, 32, 8); x.fillStyle = "#6a716d"; for (let i = 18; i < 47; i += 3) x.fillRect(i, 5, 1, 8); x.fillStyle = "#e4e2cf"; x.fillRect(5, 5, 8, 8); x.fillRect(51, 5, 8, 8); x.fillStyle = "#4b5250"; x.fillRect(0, 17, w, 7); x.fillStyle = "#d8d4c3"; x.fillRect(25, 17, 14, 5); }, { clamp: true });
  make("vanGlass", 64, 32, 10, (x, r, w, h) => { x.fillStyle = "#c9c5b4"; x.fillRect(0, 0, w, h); x.fillStyle = "#33403f"; x.fillRect(4, 3, 56, 25); x.fillStyle = "#6f8b86"; x.beginPath(); x.moveTo(12, 28); x.lineTo(28, 3); x.lineTo(38, 3); x.lineTo(20, 28); x.fill(); }, { clamp: true });
  make("vanRoof", 32, 32, 8, (x, r, w, h) => { coat(x, w, h, ["#b9b6a7", "#c9c5b5", "#d3cfbe"], r); x.fillStyle = "#a19f91"; x.fillRect(0, 0, 1, h); x.fillRect(16, 0, 1, h); speck(x, w, h, "#7d7f77", 24, r, 3); });
  make("vanPaint", 16, 16, 6, (x, r, w, h) => coat(x, w, h, ["#c3c0b0", "#d0ccbb"], r));

  /* ---- stock, signs, paste-ups ---- */
  make("carton", 32, 32, 10, (x, r, w, h) => { coat(x, w, h, ["#a08e70", "#af9d7f"], r); x.fillStyle = "#7f7058"; x.fillRect(0, 0, w, 1); x.fillRect(0, 0, 1, h); x.fillRect(0, 15, w, 1); x.fillStyle = "#c9b993"; x.fillRect(13, 0, 5, h); x.fillStyle = "#3a3e3c"; x.fillRect(4, 20, 7, 7); x.fillStyle = "#c9c5b4"; x.beginPath(); x.arc(7.5, 23.5, 1.6, 0, 7); x.fill(); });
  make("cartonTop", 32, 32, 8, (x, r, w, h) => { coat(x, w, h, ["#ac9a7c", "#baa98b"], r); x.fillStyle = "#cdbe99"; x.fillRect(13, 0, 5, h); x.fillStyle = "#83745b"; x.fillRect(0, 0, w, 1); x.fillRect(0, 0, 1, h); });
  make("speaker", 64, 64, 8, (x, r, w, h) => { coat(x, w, h, ["#262a29", "#303534"], r); x.strokeStyle = "#4a504e"; x.strokeRect(1.5, 1.5, 61, 61); x.fillStyle = "#141716"; x.beginPath(); x.arc(32, 32, 25, 0, 7); x.fill(); x.fillStyle = "#5b625f"; for (const [a, b] of [[5, 5], [57, 5], [5, 57], [57, 57]]) x.fillRect(a, b, 2, 2); });
  make("cone", 64, 64, 8, (x) => { const ring = (d, c) => { x.fillStyle = c; x.beginPath(); x.arc(32, 32, d, 0, 7); x.fill(); }; ring(30, "#4f5754"); ring(27, "#353b39"); ring(22, "#454c49"); ring(17, "#3a413e"); ring(11, "#767e77"); ring(9, "#aaaea2"); }, { clamp: true });
  make("sign", 256, 50, 8, (x, r, w, h) => {
    x.fillStyle = "#47625e"; x.fillRect(0, 0, w, h); x.strokeStyle = "#c9c5b4"; x.strokeRect(2.5, 2.5, w - 5, h - 5);
    if (stacked) x.drawImage(stamp(stacked, 78, 36, "#d8d4c3"), 9, 7);
    x.fillStyle = "#d8d4c3"; x.font = '700 17px "Chakra"'; x.fillText("COPY HOUSE", 98, 23); x.font = '700 13px "Chakra"'; x.fillText("PRESSING PLANT", 98, 39);
    wear(x, w, h, r, 0.27, "#5d5a50");
  }, { clamp: true });
  make("noSkate", 32, 42, 8, (x) => {
    x.fillStyle = "#d3cfbe"; x.fillRect(0, 0, 32, 42); x.fillStyle = "#8d4a3a"; x.fillRect(0, 0, 32, 8); x.fillStyle = "#d3cfbe"; x.fillRect(4, 3, 24, 2);
    x.fillStyle = "#3a3e3c"; x.fillRect(6, 23, 20, 2); x.fillRect(8, 26, 3, 3); x.fillRect(21, 26, 3, 3); x.fillRect(5, 33, 22, 2); x.fillRect(8, 37, 16, 2);
    x.save(); x.translate(17, 21); x.rotate(-0.3); x.drawImage(stamp(oval, 34, 10, "#1d2120"), -17, -5); x.restore();
  }, { clamp: true });
  make("mural", 256, 100, 10, (x, r, w, h) => {
    x.drawImage(stamp(stacked, 212, 96, "#cfccbb"), 22, 2);
    const [c2, x2] = canvas(w, h); x2.drawImage(stamp(stacked, 212, 96, "#547873"), 25, 5); x2.drawImage(x.canvas, 0, 0);
    x.clearRect(0, 0, w, h); x.drawImage(c2, 0, 0);
    wear(x, w, h, r, 0.21);
  }, { clamp: true });

  /* Posters: the skate club flyer, then real sleeves. */
  const paste = (name, fn) => make(name, 64, 90, 24, (x, r, w, h) => { x.imageSmoothingEnabled = true; fn(x, r, w, h); x.fillStyle = "rgba(255,255,255,.10)"; for (let i = 0; i < 4; i++) x.fillRect(0, (r() * h) | 0, w, 1); x.fillStyle = "rgba(40,46,44,.25)"; x.fillRect(0, h - 3, w, 3); wear(x, w, h, r, 0.2); }, { clamp: true });
  paste("poster0", (x, r, w, h) => { x.fillStyle = "#cfcbb9"; x.fillRect(0, 0, w, h); x.fillStyle = "#24292a"; x.fillRect(4, 26, 56, 38); x.drawImage(stamp(mark, 50, 26, "#cfcbb9"), 7, 32); x.fillStyle = "#24292a"; x.font = "italic 21px Changa"; x.fillText("SKATE", 4, 21); x.fillText("CLUB", 4, 82); x.fillStyle = "#a4553f"; x.fillRect(46, 70, 14, 14); });
  const sleeve = (name, img, bg, ink, line) => paste(name, (x, r, w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); if (img) x.drawImage(img, 3, 3, 58, 58); else x.drawImage(stamp(mark, 54, 28, ink), 5, 18); x.fillStyle = ink; x.font = '700 9px "Chakra"'; x.fillText(line, 4, 73); x.drawImage(stamp(oval, 40, 11, ink), 4, 77); });
  sleeve("poster1", sleeves.spy, "#d0ccbb", "#24292a", "OUT NOW");
  sleeve("poster2", sleeves.champion, "#2b302f", "#cfcbb9", "12 INCH");
  sleeve("poster3", sleeves.sun, "#c4c0b0", "#33403f", "OUT NOW");
  sleeve("poster4", sleeves.modern, "#d0ccbb", "#24292a", "GARAGE");

  T._logos = { stacked, oval, mark, word };
  return T;
}

/* ---- the world past the fence ---- */

export function skyCanvas() {
  const w = 1024, h = 256;
  const [c, x] = canvas(w, h);
  const r = rng(98);
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#98aca8"); g.addColorStop(0.45, "#b4c2ba"); g.addColorStop(0.8, "#d2d5c9"); g.addColorStop(1, "#b7c1ba");
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  const a = noise(w, 7, r), b = noise(w, 19, r), d = noise(w, 47, r);
  const img = x.getImageData(0, 0, w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const v = a(i, j * 3.2) * 0.5 + b(i, j * 3.6) * 0.32 + d(i, j * 4) * 0.18;
    const k = (Math.floor(v * 7) / 7 - 0.5) * 44 * (1 - Math.max(0, j - 150) / 110), p = (j * w + i) * 4;
    for (let q = 0; q < 3; q++) img.data[p + q] += k;
  }
  x.putImageData(img, 0, 0);
  /* Two mountain ridges, then the tree line. Vancouver Island, near enough. */
  const ridge = (base, amp, col, seed, snow) => {
    const n1 = noise(w, 6, rng(seed)), n2 = noise(w, 22, rng(seed + 1)), n3 = noise(w, 80, rng(seed + 2));
    for (let i = 0; i < w; i++) {
      const y = base - (n1(i, 0) * 0.62 + n2(i, 5) * 0.28 + n3(i, 9) * 0.1) * amp;
      x.fillStyle = col; x.fillRect(i, y | 0, 1, h - y);
      if (snow && y < base - amp * 0.5) { x.fillStyle = "#c3cbc4"; x.fillRect(i, y | 0, 1, 3 + n3(i, 3) * 9); }
    }
  };
  ridge(226, 92, "#95a5a1", 5, true);
  ridge(236, 60, "#7d908b", 31, false);
  const t = rng(12);
  for (let k = 0; k < 2; k++) {
    x.fillStyle = k ? "#4d605a" : "#64776f";
    for (let i = 0; i < w; i += k ? 4 : 5) { const th = 12 + t() * (k ? 22 : 16), y = 244 + k * 6; for (let j = 0; j < th; j++) { const hw = (j / th) * 4.5 * (0.6 + 0.4 * ((j % 4) / 4)); x.fillRect((i - hw) | 0, (y - th + j) | 0, Math.max(1, hw * 2), 1); } }
    x.fillRect(0, 243 + k * 6, w, h);
  }
  /* Smokestacks and a crane so the horizon has somewhere to go */
  x.fillStyle = "#74857f"; for (const [i, hh] of [[212, 46], [222, 38], [618, 52]]) { x.fillRect(i, 246 - hh, 5, hh); x.fillStyle = "#a4553f"; x.fillRect(i, 246 - hh, 5, 3); x.fillStyle = "#74857f"; }
  return crush(c, x, 40);
}

export function treeCanvas(seed) {
  const [c, x] = canvas(48, 96);
  const r = rng(seed);
  x.fillStyle = "#5c5347"; x.fillRect(22, 80, 4, 16);
  for (let j = 4; j < 88; j++) {
    const k = (j - 4) / 84, hw = k * 21 * (0.55 + 0.45 * ((j % 9) / 9)) + r() * 2.5;
    for (let i = -hw; i < hw; i++) { x.fillStyle = r() < 0.3 ? "#3f524b" : r() < 0.6 ? "#4b6057" : i < -hw * 0.2 ? "#5b7064" : "#465a51"; x.fillRect((24 + i) | 0, j, 1, 1); }
  }
  return c;
}
export { rng, coat, wear, crush, noise, speck };
