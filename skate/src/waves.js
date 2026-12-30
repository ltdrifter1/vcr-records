/* The surf, drawn. Every wave at a break is one strip of water, one of white water and one of the lace it leaves behind,
   rebuilt each frame from the same numbers the surfer rides (swell.js), so what you see is what you are standing on. */

import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, Mesh } from "../vendor/three.min.js";
import { material, pixelTexture } from "./ps1.js";
import { canvas, coat, crush, rng, speck } from "./textures.js";
import { MEAN_TIDE, SEA } from "./swell.js";

const STEP = 4.6, WIDE = 34, WAVES = 9; // metres between rows, metres of fading swell past each end, most waves at once
const FACE = [0.95, 0.84, 0.7, 0.54, 0.38, 0.22, 0.08], BACK = [6, 3, 1.5, 0.5];
const NW = BACK.length + 1 + FACE.length + 1, NF = 6, NL = 4, NT = 4; // points across: water, foam, lace, lip
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const hash = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

function waterCanvas() {
  const [c, x] = canvas(128, 128), r = rng(83);
  coat(x, 128, 128, ["#5c7876", "#6b8783", "#7d9a92"], r, { big: 4, mid: 11, contrast: 1.4 });
  for (let i = 0; i < 70; i++) { const y = (r() * 128) | 0, a = (r() * 128) | 0, n = 6 + r() * 18; x.fillStyle = i % 3 ? "#93ada3" : "#4f6a6a"; for (let k = 0; k < n; k++) x.fillRect((a + k) % 128, (y + Math.sin(k / 4) * 1.4 + 128) % 128 | 0, 1, 1); }
  return crush(c, x, 12);
}
function foamCanvas() {
  const [c, x] = canvas(64, 64), r = rng(17);
  coat(x, 64, 64, ["#b9c6c0", "#d3dbd3", "#eaeee5"], r, { big: 7, mid: 15, contrast: 1.5 });
  speck(x, 64, 64, "#f5f7ef", 150, r, 2); speck(x, 64, 64, "#9fb1ac", 90, r, 2);
  return crush(c, x, 8);
}
/* Holes that open up as the foam goes flat: thick at the top of the picture, a few threads at the bottom. */
function laceCanvas() {
  const [c, x] = canvas(128, 64), r = rng(29);
  x.fillStyle = "#dfe6de"; x.fillRect(0, 0, 128, 64);
  x.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 1500; i++) { const v = r() ** 0.62, y = v * 64, s = 0.7 + v * 2.9 * (0.35 + r()), a = r() * 128; x.fillStyle = "#000"; for (const o of [-128, 0, 128]) { x.beginPath(); x.ellipse(a + o, y, s * 1.5, s * 0.75, 0, 0, 7); x.fill(); } }
  x.globalCompositeOperation = "source-over";
  return c;
}

class Strip {
  constructor(rows, across, mat, order) {
    this.rows = rows; this.across = across;
    const n = rows * across * WAVES, idx = [];
    for (let w = 0; w < WAVES; w++) for (let i = 0; i + 1 < rows; i++) for (let j = 0; j + 1 < across; j++) { const k = (w * rows + i) * across + j; idx.push(k, k + 1, k + across + 1, k, k + across + 1, k + across); }
    this.pos = new Float32Array(n * 3); this.uv = new Float32Array(n * 2); this.col = new Float32Array(n * 3).fill(1);
    const g = (this.geo = new BufferGeometry());
    for (const [k, a, s] of [["position", this.pos, 3], ["uv", this.uv, 2], ["aCol", this.col, 3]]) g.setAttribute(k, new BufferAttribute(a, s).setUsage(DynamicDrawUsage));
    g.setIndex(idx);
    this.mesh = new Mesh(g, mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }

  put(i, x, y, z, u, v, c = 1, c2 = c, c3 = c) { const p = i * 3; this.pos[p] = x; this.pos[p + 1] = y; this.pos[p + 2] = z; this.uv[i * 2] = u; this.uv[i * 2 + 1] = v; this.col[p] = c; this.col[p + 1] = c2; this.col[p + 2] = c3; }
  done(waves) { for (const k of ["position", "uv", "aCol"]) this.geo.attributes[k].needsUpdate = true; this.geo.setDrawRange(0, waves * (this.rows - 1) * (this.across - 1) * 6); }
}

class Surf {
  constructor(brk, mats) {
    this.brk = brk;
    this.group = new Group();
    this.z = [];
    for (let z = brk.z0 - WIDE; z <= brk.z1 + WIDE; z += STEP) this.z.push(z);
    const n = this.z.length;
    this.water = new Strip(n, NW, mats.water, 0);
    this.lip = new Strip(n, NT, mats.water, 0);
    this.foam = new Strip(n, NF, mats.foam, 1);
    this.lace = new Strip(n, NL, mats.lace, 1);
    for (const s of [this.water, this.lip, this.foam, this.lace]) this.group.add(s.mesh);
  }

  update(time) {
    const { brk: q, z: Z, water, lip, foam, lace } = this, tick = Math.floor(time * 9), dim = 1 - q.c.chop * 0.16, lvl = q.level;
    let n = 0;
    for (const w of q.waves) {
      if (n === WAVES - 1) break;
      Z.forEach((z, i) => {
        const edge = clamp((Math.min(z - q.z0, q.z1 - z) + WIDE) / WIDE), L = q.look(w, z), H = w.h * edge * edge * (3 - 2 * edge), ahead = L.ahead, steep = L.steep, X = q.crest(w, z);
        const sh = q.shape(w, steep), W = sh.L, e = sh.e, live = w.X < w.Xb;
        const covered = q.deep && live ? clamp((ahead + q.deep) * 0.8) * clamp((3.4 - ahead) * 0.6) : 0;
        const br = live ? clamp((-ahead - q.deep) / 3.2) : 0, F = H * 0.52 * Math.exp(Math.min(0, ahead + q.deep) / 45);
        const far = -w.X, row = (n * Z.length + i);
        /* Water: up the back, over, and down the front. */
        let k = row * NW;
        const wet = (a, y, s) => { const r = s * dim; water.put(k++, X + a, lvl + y, z, z / 13, (X + a - far * 0) / 13 + y / 9, r * 0.93, r, r * 0.99); };
        const low = -0.16;
        BACK.forEach((m, j) => { const a = -(H * m + m * 0.8), g = H * Math.exp(-((a / (H * 2.6 + 1.5)) ** 2)), f = F * Math.exp(a / (H * 3 + 2)); wet(a, j ? g + (f - g) * br : low, 0.86 + j * 0.03); });
        wet(0, H + (F - H) * br, 1.12);
        for (const p of FACE) { const a0 = (1 - p) * W, a1 = (1 - p) * H * 1.3, a = a0 + (a1 - a0) * br, g = H * p ** e, f = F * clamp(1 - a / (H * 1.3 + 0.01)); wet(a, g + (f - g) * br, 0.95 - 0.27 * Math.sin(Math.min(1, p * 1.2) * 3.1416) - steep * 0.05 + p ** 5 * 0.24); }
        wet(W * 1.12 + 0.4, low, 0.84);
        /* The lip: thrown out over the front on a hollow day, a bit of a hook on any other. */
        k = row * NT;
        const throwing = live && br < 1 ? Math.max(covered, clamp((steep - 0.6) * 1.9) * clamp(q.c.hollow * 0.8) * 0.6) : 0, t = throwing * (1 - br);
        const drop = covered;
        lip.put(k++, X - 0.05, lvl + H, z, z / 13, 0, 1.12 * dim);
        lip.put(k++, X + W * 0.46 * t, lvl + H * (1 + 0.06 * t), z, z / 13, 0.2, 1.2 * dim);
        lip.put(k++, X + W * (0.68 + 0.32 * drop) * t, lvl + H * (1 - 0.16 * t - 0.26 * drop), z, z / 13, 0.4, 1.02 * dim);
        lip.put(k++, X + W * (0.74 + 0.5 * drop) * t, lvl + H * (1 - 0.3 * t - 0.62 * drop), z, z / 13, 0.6, 0.92 * dim);
        /* White water, never the same twice; or just the feather along the top as it gets ready to go. */
        k = row * NF;
        const j1 = hash(i, tick + n), j2 = hash(i + 7, tick + n), j3 = hash(i + 13, tick * 2 + n);
        if (br > 0.02) {
          const R = H * 1.3, y = F * br, u = z / 5 + j1 * 0.2;
          foam.put(k++, X + R + 0.5 + j3 * 0.8, lvl - 0.05, z, u, 0, 0.86);
          foam.put(k++, X + R * (0.86 + j1 * 0.2), lvl + y * (0.5 + j2 * 0.35), z, u, 0.25, 0.95);
          foam.put(k++, X + R * 0.42, lvl + y * (1.05 + j1 * 0.42), z, u, 0.5, 1.05);
          foam.put(k++, X - H * 0.3, lvl + y * (1.02 + j3 * 0.26), z, u, 0.75, 1.02);
          foam.put(k++, X - H * 1.6 - 1, lvl + y * 0.62 + 0.05, z, u, 1, 0.92);
          foam.put(k++, X - H * 2.6 - 1.6, lvl + y * 0.3 + 0.02, z, u, 1.2, 0.84);
        } else {
          const cap = clamp((steep - 0.5) * 2) * (w.X < w.Xb * 1.15 ? 1 : 0) * Math.min(1, H), a = X + W * 0.66 * t, s = cap * (0.16 + j1 * 0.2) + (covered ? 0.12 : 0), top = lvl + H * (1 - 0.24 * t - 0.5 * covered * t);
          if (covered > 0.1) { const b = X + W * (0.74 + 0.5 * drop) * t, by = lvl + H * (1 - 0.3 * t - 0.62 * drop); foam.put(k++, b + 0.25 + j2 * 0.3, Math.min(by, lvl + 0.05), z, z / 5, 0); foam.put(k++, b + 0.2, by - 0.05, z, z / 5, 0.3); foam.put(k++, b - 0.05, by + 0.12 * H, z, z / 5, 0.6); for (let m = 0; m < 3; m++) foam.put(k++, b - 0.06, by + 0.12 * H, z, z / 5, 0.7); }
          else { foam.put(k++, a + s, top - s * 1.5, z, z / 5, 0); foam.put(k++, a + s * 0.8, top + s * 0.7, z, z / 5, 0.3); foam.put(k++, a - s, top + s * 0.5, z, z / 5, 0.6); for (let m = 0; m < 3; m++) foam.put(k++, a - s * 1.4, top - s * 0.4, z, z / 5, 0.7); }
        }
        /* What is left on the water after it has gone by. */
        k = row * NL;
        const len = br > 0.02 ? Math.min(26, 5 + (w.Xb - w.X) * 0.7) * br : 0, x0 = X - H * 2 - 1.2;
        for (let m = 0; m < NL; m++) { const v = m / (NL - 1); lace.put(k++, x0 - len * v, len ? lvl + 0.07 + F * 0.4 * (1 - v) ** 3 : lvl - 2, z, z / 16, 1 - v * 0.96, 0.98 - v * 0.1); }
      });
      n++;
    }
    /* Where the sea stops: a last line of foam running up the sand and back. */
    const run = (Math.sin((time / Math.max(6, q.c.T)) * 6.283) * 0.5 + 0.5) * (1.2 + Math.min(3, q.c.H) * 1.3);
    Z.forEach((z, i) => {
      const s = Math.sin(z * 0.13 + time * 0.31) * 0.7 + Math.sin(z * 0.047) * 1.1 + run;
      for (const strip of [water, lip, foam]) for (let j = 0; j < strip.across; j++) strip.put((n * Z.length + i) * strip.across + j, 0, -50, 0, 0, 0);
      for (let m = 0; m < NL; m++) { const v = m / (NL - 1); const x = q.edge + s - v * (5 + run); lace.put((n * Z.length + i) * NL + m, x, Math.max(lvl + 0.06, q.floor(x) + 0.05), z, z / 11, 0.55 + 0.45 * (1 - Math.abs(v * 2 - 0.5)) - 0.1, 1); }
    });
    for (const s of [water, lip, foam, lace]) s.done(n + 1);
  }
}

export class Sea {
  constructor(park, parent) {
    const lace = pixelTexture(laceCanvas());
    this.mats = {
      water: material(pixelTexture(waterCanvas(), { mips: true }), { warp: 0.1, double: true }),
      foam: material(pixelTexture(foamCanvas(), { mips: true }), { warp: 0.1, double: true }),
      lace: material(lace, { warp: 0, cut: true, double: true, decal: true }),
    };
    this.list = park.breaks.map((brk) => ({ brk, on: null })); // drawn the first time you are near enough to see them
    this.parent = parent;
  }

  /* How far the sheet of still water has gone up or down with the tide, for somebody standing here. */
  tide(x, z) {
    if (!this.list.length) return 0;
    const near = clamp((-1240 - x) / 80) * Math.max(clamp((190 - z) / 60) * clamp((z + 430) / 60), clamp((z - 500) / 40));
    return near * (this.list[0].brk.level - SEA);
  }

  update(time, x, z) {
    for (const s of this.list) {
      const q = s.brk, near = x < -1235 && z > q.z0 - 200 && z < q.z1 + 200;
      if (near && !s.on) { s.on = new Surf(q, this.mats); this.parent.add(s.on.group); }
      if (!s.on) continue;
      s.on.group.visible = near;
      if (near) s.on.update(time);
    }
  }
}
export { MEAN_TIDE };
