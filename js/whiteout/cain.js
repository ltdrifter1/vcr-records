/* WHITEOUT — Mount Cain, for real.
   The ground is the federal elevation model of the actual mountain at true
   scale, the trees stand where a canopy survey found them, and the runs,
   T-bars, rope line and buildings sit on their surveyed positions.
   x is metres east, d is metres north, y is metres above sea level. */
import * as THREE from "../vendor/three.module.min.js";
import { OB, PAL, hash2, vnoise, paint, merge, box, flat, sstep } from "./world.js";
import { makeRig, camp, boards, RIG_NAMES } from "./rigs.js";
import { loadedTree, loadedTreeFar, snowGhost, oldGrowth, parkProfile, railGeo, RAILS, KICKERS } from "./props.js";

const S = 2.5; // metres between ridden height samples
const C = 40, CM = C * S; // chunk: 40 quads, 100 m
const NEAR_R = 400, TREE_R = 470;
const PILLOW = 2.4; // canopy lower than this is under the snowpack: it makes a pillow
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/* The lower hill gets groomed; everything else is left as it fell. */
const GROOMED = (r) => r.d === 0 || r.n === "The Face" || r.n === "Tobago" || r.n === "Cat Track" || !!r.park;
/* The chutes out of bounds: how deep they are cut, and how high the walls stand. Shape is
   ours (the survey is too coarse to hold it); the line on the ground is real. */
const CUT = { "Death Chute": [2.6, 3.6], "The Chimney": [3, 3.4], "Dream Chute": [1.8, 2.2], Hell: [2.2, 3.8] };
const BENCH = { Traverse: 0.9, "4 x 4": 0.9, "Cat Track": 0.9, "Andy's Way": 0.9, Ridge: 0.65, Kokanee: 0.6, "Back Alley": 0.5 };

function rockGeo() {
  const g = new THREE.IcosahedronGeometry(1, 0);
  return merge([paint(g, (t, x, y, z, cx, cy) => t.copy(cy > 0.35 ? PAL.snow : cy > 0 ? PAL.rock2 : PAL.rock))]);
}
function tbarGeo() {
  const steel = new THREE.Color(0x2c3436);
  return merge([box(0.09, 5.2, 0.09, 0, -2.6, 0, flat(steel)), box(1.3, 0.14, 0.14, 0, -5.2, 0, flat(new THREE.Color(0x7d3326)))]);
}
function towerGeo() {
  const steel = new THREE.Color(0x4d5b5c);
  return merge([box(0.42, 10, 0.42, 0, 4, 0, flat(steel)), box(4.4, 0.3, 0.3, 0, 8.6, 0, flat(steel)), box(0.5, 0.2, 0.5, 0, 9.1, 0, flat(PAL.snow)), box(0.7, 1.6, 0.7, 0, 0.7, 0, flat(PAL.straw || new THREE.Color(0xc49a3c)))]);
}

/* Fresh snow has no grit in it: soft drifts and the odd sparkle. */
function powTexture() {
  const N = 64, cv = document.createElement("canvas");
  cv.width = cv.height = N;
  const cx = cv.getContext("2d"), img = cx.createImageData(N, N);
  for (let i = 0; i < N * N; i++) {
    const x = i % N, y = (i / N) | 0, k = Math.sin((x / N) * 6.283) * 0.5 + Math.sin((y / N) * 12.566 + Math.sin((x / N) * 6.283) * 1.4);
    const v = 236 + k * 7 + hash2(x, y, 91) * 12 + (hash2(x, y, 92) < 0.02 ? 12 : 0);
    img.data[i * 4] = v - 5; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = Math.min(255, v + 4); img.data[i * 4 + 3] = 255;
  }
  cx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const SNOW = new THREE.Color(0xf4f7f8), SHADE = new THREE.Color(0x9fb4c0);

export class CainWorld {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.ready = false;
    this.slopeScale = 1;
  }
  load() { return this._p || (this._p = this._load().catch((e) => { this._p = null; throw e; })); }
  async _load() {
    const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(u + " " + r.status); return r; };
    const [m, buf] = await Promise.all([get("/data/whiteout/cain.json?v=2").then((r) => r.json()), get("/data/whiteout/cain.bin?v=2").then((r) => r.arrayBuffer())]);
    this.m = m;
    // one list to look a run up in: the hill's own, then the park, then the lines out of bounds
    m.park.park = true;
    this.inRuns = m.runs.concat([m.park]);
    m.runs = this.inRuns.concat(m.lines);
    const { nx, ny } = m.near;
    this.w = (nx - 1) * m.near.step; this.l = (ny - 1) * m.near.step;
    let o = 0;
    const H = Float32Array.from(new Uint16Array(buf, o, nx * ny), (v) => v / m.near.k + m.near.off); o += nx * ny * 2;
    const F = new Uint16Array(buf, o, m.far.n * m.far.n); o += F.length * 2;
    const T = m.trees;
    const tx = new Uint16Array(buf, o, T); o += T * 2;
    const ty = new Uint16Array(buf, o, T); o += T * 2;
    const th = new Uint8Array(buf, o, T);
    this.H = H;
    this._heights(tx, ty, th);
    this._materials();
    this._coarse();
    this._far(F);
    this._trees(tx, ty, th);
    this.runLen = {}; this.medLen = {}; // shortest piece to tick it, the whole of it for a medal
    for (const r of m.runs) { let q = 0; for (let i = 1; i < r.p.length; i++) q += Math.hypot(r.p[i][0] - r.p[i - 1][0], r.p[i][1] - r.p[i - 1][1]); this.medLen[r.n] = Math.min(900, (this.medLen[r.n] || 0) + q); this.runLen[r.n] = Math.min(this.runLen[r.n] || 1e9, Math.max(q, 90)); }
    this._rocks();
    this._lifts();
    this._buildings();
    this._lot();
    this._rope();
    this._signs();
    this._skinTracks();
    this._park();
    this.chunks = new Map();
    this.ready = true;
    return this;
  }

  /* --- ground ----------------------------------------------------------------- */
  _heights(tx, ty, th) {
    const { nx, ny } = this.m.near, H = this.H;
    const W = (this.W = (nx - 1) * 4 + 1), L = (this.L = (ny - 1) * 4 + 1);
    // the 10 m survey grid, carried to 2.5 m with a Catmull-Rom spline
    const wt = [0, 0.25, 0.5, 0.75].map((t) => [(-t + 2 * t * t - t * t * t) / 2, (2 - 5 * t * t + 3 * t * t * t) / 2, (t + 4 * t * t - 3 * t * t * t) / 2, (-t * t + t * t * t) / 2]);
    const tmp = new Float32Array(W * ny), G = (this.G = new Float32Array(W * L));
    for (let j = 0; j < ny; j++) for (let i = 0; i < W; i++) {
      const a = i >> 2, w = wt[i & 3], r = j * nx;
      tmp[j * W + i] = w[0] * H[r + Math.max(0, a - 1)] + w[1] * H[r + a] + w[2] * H[r + Math.min(nx - 1, a + 1)] + w[3] * H[r + Math.min(nx - 1, a + 2)];
    }
    for (let j = 0; j < L; j++) {
      const a = j >> 2, w = wt[j & 3];
      const r0 = Math.max(0, a - 1) * W, r1 = a * W, r2 = Math.min(ny - 1, a + 1) * W, r3 = Math.min(ny - 1, a + 2) * W;
      for (let i = 0; i < W; i++) G[j * W + i] = w[0] * tmp[r0 + i] + w[1] * tmp[r1 + i] + w[2] * tmp[r2 + i] + w[3] * tmp[r3 + i];
    }
    const base = G.slice();
    const cover = (this.cover = new Uint8Array(nx * ny));
    for (let i = 0; i < th.length; i++) if (th[i] / 8 > 3) { const q = Math.floor(ty[i] / 200) * nx + Math.floor(tx[i] / 200); if (cover[q] < 250) cover[q]++; }
    const at = (x, d) => this._bil(base, x, d);
    // which run is this, and how far off its centre line
    const N = W * L;
    this.rid = new Uint8Array(N).fill(255);
    const rd = new Float32Array(N).fill(9), bd = new Float32Array(N).fill(99), bh = new Float32Array(N), bk = new Float32Array(N);
    const stamp = (P, reach, fn) => {
      for (let s = 0; s < P.length - 1; s++) {
        const [ax, ad] = P[s], [bx, bd_] = P[s + 1], dx = bx - ax, dd = bd_ - ad, L2 = dx * dx + dd * dd || 1;
        const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach) / S)), i1 = Math.min(W - 1, Math.ceil((Math.max(ax, bx) + reach) / S));
        const j0 = Math.max(0, Math.floor((Math.min(ad, bd_) - reach) / S)), j1 = Math.min(L - 1, Math.ceil((Math.max(ad, bd_) + reach) / S));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const u = clamp(((i * S - ax) * dx + (j * S - ad) * dd) / L2, 0, 1), px = ax + dx * u, pd = ad + dd * u;
          const q = Math.hypot(i * S - px, j * S - pd);
          if (q <= reach) fn(j * W + i, q, px, pd);
        }
      }
    };
    this.m.runs.forEach((r, k) => {
      r.g = GROOMED(r);
      stamp(r.p, r.w + 5, (c, q, px, pd) => {
        const f = q / r.w;
        if (f < 1.15 && f < rd[c]) { rd[c] = f; this.rid[c] = k; }
        const b = BENCH[r.n] || 0;
        if (b && q < bd[c]) { bd[c] = q; bh[c] = at(px, pd); bk[c] = b * (1 - sstep((q - r.w * 0.5) / (r.w * 0.5 + 5))); }
      });
    });
    for (const l of this.m.lifts) stamp(l.p, 7, (c, q, px, pd) => { if (bk[c] === 0) { bh[c] = at(px, pd); bk[c] = 0.5 * (1 - sstep((q - 2) / 5)); } });
    // small relief the survey is too coarse to hold: wind texture, rolls, pillows
    this.powg = new Uint8Array(N);
    for (let j = 0; j < L; j++) for (let i = 0; i < W; i++) {
      const c = j * W + i, x = i * S, d = j * S;
      const r = this.rid[c] < 255 ? this.m.runs[this.rid[c]] : null;
      const groomed = r && r.g ? 1 - sstep((rd[c] - 0.75) / 0.35) : 0;
      this.powg[c] = Math.round(255 * (1 - 0.82 * groomed));
      let h = base[c] + (bh[c] - base[c]) * bk[c];
      const I = clamp(i, 4, W - 5), J = clamp(j, 4, L - 5), o = J * W + I;
      const sl = Math.hypot(base[o + 1] - base[o - 1], base[o + W] - base[o - W]) / (2 * S), open = !cover[Math.min(ny - 1, d / 10 | 0) * nx + Math.min(nx - 1, x / 10 | 0)];
      if (open && bk[c] < 0.05 && !(r && !r.z)) {
        const soft = r ? (CUT[r.n] ? 0.3 : 0) : 1;
        // steep open ground breaks into ledges and drops
        if (sl > 0.8 && soft) { const q = (base[c] + vnoise(x / 34, d / 34, 12) * 9) / 6.5, f = q - Math.floor(q); h += (sstep((f - 0.4) / 0.24) - f) * 2.5 * soft * Math.min(1, (sl - 0.8) / 0.35); }
        // and the wind builds a lip along every crest
        const bump = base[o] - (base[o - 4] + base[o + 4] + base[o - 4 * W] + base[o + 4 * W]) / 4;
        if (bump > 0.5) h += Math.min(1.5, (bump - 0.5) * 0.8);
        // sastrugi: ribs combed out by the southeasterly
        if (h > 1440) h += (vnoise((x + d) / 5, (x - d) / 26, 71) - 0.5) * 0.7;
      }
      const n1 = vnoise(x / 15, d / 15, 31) - 0.5, n2 = vnoise(x / 6.3, d / 6.3, 47) - 0.5;
      h += (1 - groomed) * (n1 * 1.7 + n2 * 0.4) + groomed * n1 * 0.45;
      G[c] = h;
    }
    const mound = (x, d, r, a) => {
      const i0 = Math.max(0, Math.floor((x - r) / S)), i1 = Math.min(W - 1, Math.ceil((x + r) / S)), j0 = Math.max(0, Math.floor((d - r) / S)), j1 = Math.min(L - 1, Math.ceil((d + r) / S));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const q = Math.hypot(i * S - x, j * S - d) / r;
        if (q < 1) G[j * W + i] += a * (1 - q * q) * (1 - q * q);
      }
    };
    for (let i = 0; i < th.length; i++) if (th[i] / 8 < PILLOW) mound(tx[i] / 20, ty[i] / 20, 4.2, 0.8 + 0.7 * hash2(i, 3, 9));
    // snow piles up round the trunks: a glade is never flat
    const first = th.length - this.m.big;
    for (let i = 0; i < th.length; i++) if (i >= first) mound(tx[i] / 20, ty[i] / 20, 5.4, 1.15); else if (th[i] > 72 && hash2(i, 6, 2) < 0.6) mound(tx[i] / 20, ty[i] / 20, 3.6, 0.55 + 0.4 * hash2(i, 5, 2));
    for (const r of this.m.lines) {
      const cut = CUT[r.n], a = r.p[0], b = r.p[r.p.length - 1];
      if (!cut) continue;
      const near = new Map();
      stamp(r.p, r.w * 2.3, (c, q) => { const o = near.get(c); if (o === undefined || q < o) near.set(c, q); });
      for (const [c, q] of near) {
        const x = (c % W) * S, d = Math.floor(c / W) * S, f = q / r.w, e = Math.min(1, Math.hypot(x - a[0], d - a[1]) / 34, Math.hypot(x - b[0], d - b[1]) / 70);
        G[c] += e * (f < 1 ? -cut[0] * (1 - f * f) : cut[1] * Math.sin((Math.PI * (f - 1)) / 1.3) * (0.55 + 0.6 * vnoise(x / 11, d / 11, 88)));
      }
    }
    // the tarn under Heaven, frozen flat
    for (let j = 412; j < 460; j++) for (let i = 1036; i < 1110; i++) { const c = j * W + i; if (G[c] < 1444.6) G[c] = 1444.6; }
    this._parkGround();
    this._lotGround();
    // the up-tracks are stamped in: a steady grade on their own small bench
    for (const id in this.m.skins) {
    const pts = [];
    this._along(this.m.skins[id], 3, (x, d) => pts.push([x, d, at(x, d)]));
    const sm = pts.map((q, i) => { let a = 0, n = 0; const R = Math.min(12, i, pts.length - 1 - i); for (let k = i - R; k <= i + R; k++) { a += pts[k][2]; n++; } return a / n; });
    const best = new Map();
    pts.forEach((q, i) => {
      const i0 = Math.floor((q[0] - 7) / S), j0 = Math.floor((q[1] - 7) / S);
      for (let j = j0; j < j0 + 7; j++) for (let k = i0; k < i0 + 7; k++) { const c = j * W + k, r = Math.hypot(k * S - q[0], j * S - q[1]), b = best.get(c); if (r < 7 && (!b || r < b[0])) best.set(c, [r, sm[i]]); }
    });
    for (const [c, [r, y]] of best) G[c] += (y - G[c]) * (1 - sstep((r - 2.6) / 4.4));
    }
    // Stump & Jump earned its name
    for (const r of this.m.runs) if (r.n === "Stump & Jump") this._along(r.p, 13, (x, d, sn, cs, k) => { const s = (hash2(k, 1, 5) - 0.5) * 15; mound(x + cs * s, d - sn * s, 5.2, 1.3 + 0.8 * hash2(k, 2, 5)); });
  }
  _along(P, step, fn) {
    let left = 0, k = 0;
    for (let s = 0; s < P.length - 1; s++) {
      const dx = P[s + 1][0] - P[s][0], dd = P[s + 1][1] - P[s][1], len = Math.hypot(dx, dd);
      while (left < len) { fn(P[s][0] + (dx * left) / len, P[s][1] + (dd * left) / len, dx / len, dd / len, k++); left += step; }
      left -= len;
    }
  }
  _bil(A, x, d) {
    const W = this.W;
    const fx = clamp(x / S, 0, W - 1.001), fd = clamp(d / S, 0, this.L - 1.001);
    const i = fx | 0, j = fd | 0, u = fx - i, v = fd - j, o = j * W + i;
    const a = A[o] + (A[o + 1] - A[o]) * u, b = A[o + W] + (A[o + W + 1] - A[o + W]) * u;
    return a + (b - a) * v;
  }
  heightAt(x, d) { return this._bil(this.G, x, d); }
  speedScale() { return 1; }
  _cell(x, d) { return clamp(Math.round(d / S), 0, this.L - 1) * this.W + clamp(Math.round(x / S), 0, this.W - 1); }
  /* 1 = untouched storm snow, down to about 0.2 on the groomers. */
  powAt(x, d) { return this.powg[this._cell(x, d)] / 255; }
  runAt(x, d) { const k = this.rid[this._cell(x, d)]; return k < 255 ? k : -1; }

  /* --- drawing the ground -------------------------------------------------------- */
  _materials() {
    this.snowTex = powTexture();
    const capFog = (mat, cap) => {
      mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <fog_fragment>", "float fogFactor = min( smoothstep( fogNear, fogFar, vFogDepth ), " + cap + " );\n gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );"); };
      mat.customProgramCacheKey = () => "cap" + cap;
      return mat;
    };
    this.nearMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, map: this.snowTex });
    this.coarseMat = capFog(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), "0.86");
    this.farMat = capFog(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), "0.9");
    this.propMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this._idx = {};
  }
  _index(n) {
    if (this._idx[n]) return this._idx[n];
    const a = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * (n + 1) + i; a.push(o, o + 1, o + n + 1, o + 1, o + n + 2, o + n + 1); }
    return (this._idx[n] = new THREE.BufferAttribute(new Uint16Array(a), 1));
  }
  _tint(c, x, d, forest) {
    const i = Math.round(x / S), j = Math.round(d / S), W = this.W, G = this.G;
    const o = clamp(j, 2, this.L - 3) * W + clamp(i, 2, W - 3), h = G[o];
    const gx = (G[o + 1] - G[o - 1]) / (2 * S), gd = (G[o + W] - G[o - W]) / (2 * S), sl = Math.hypot(gx, gd);
    // hollows hold blue shade, crests catch what light there is
    const curve = (G[o + 2] + G[o - 2] + G[o + 2 * W] + G[o - 2 * W]) / 4 - h;
    c.copy(SNOW).lerp(SHADE, clamp(0.12 + curve * 0.6, 0, 0.85));
    if (sl > 1.0) c.lerp(((h * 0.45) | 0) % 3 ? PAL.rock : PAL.rock2, clamp((sl - 1.0) * 3, 0, 0.92) * (0.45 + 0.55 * hash2(i, j, 21)));
    const p = this.powg[o] / 255;
    if (p < 0.6) c.lerp(PAL.ice, 0.16 + ((i + j) & 1) * 0.1); // groomer cord
    if (forest) c.lerp(PAL.pine2, forest);
    return c;
  }
  _patch(cx, cd, n, step, forest) {
    const V = (n + 1) * (n + 1), pos = new Float32Array(V * 3), col = new Uint8Array(V * 3), uv = new Float32Array(V * 2), c = new THREE.Color();
    let k = 0;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++, k++) {
      const x = cx * CM + i * step, d = cd * CM + j * step;
      pos[k * 3] = x; pos[k * 3 + 1] = this.G[Math.min(this.L - 1, Math.round(d / S)) * this.W + Math.min(this.W - 1, Math.round(x / S))]; pos[k * 3 + 2] = -d;
      this._tint(c, x, d, forest ? this._forest(x, d) : 0);
      col[k * 3] = c.r * 255; col[k * 3 + 1] = c.g * 255; col[k * 3 + 2] = c.b * 255;
      uv[k * 2] = x / 9; uv[k * 2 + 1] = d / 9;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3, true));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(this._index(n));
    g.computeBoundingSphere();
    return g;
  }
  _forest(x, d) {
    const i = Math.floor(x / 10), j = Math.floor(d / 10);
    return Math.min(0.85, (this.dens && this.dens[j * 330 + i] ? this.dens[j * 330 + i] : 0) * 0.4);
  }
  _coarse() {
    this.coarse = new Map();
    this.dens = new Uint8Array(330 * 310);
  }
  _buildCoarse() {
    for (let cd = 0; cd < this.l / CM; cd++) for (let cx = 0; cx < this.w / CM; cx++) {
      const m = new THREE.Mesh(this._patch(cx, cd, 10, 10, true), this.coarseMat);
      this.group.add(m);
      this.coarse.set(cd * 100 + cx, m);
    }
  }
  /* The real skyline: sixteen kilometres of the surrounding range. */
  _far(F) {
    const f = this.m.far, n = f.n, pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), c = new THREE.Color(), idx = [];
    const inside = (x, d) => x > -20 && x < this.w + 20 && d > -20 && d < this.l + 20;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const o = j * n + i, x = f.x0 + i * f.step, d = f.y0 + j * f.step, h = F[o] / f.k;
      pos[o * 3] = x; pos[o * 3 + 1] = inside(x, d) ? h - 60 : h; pos[o * 3 + 2] = -d;
      const tree = clamp((1450 - h) / 350, 0, 1) * (0.45 + 0.5 * hash2(i, j, 77));
      c.copy(PAL.snow).lerp(PAL.pine2, tree * 0.85).lerp(PAL.rock, h > 1400 ? 0.35 * hash2(i, j, 5) : 0);
      col[o * 3] = c.r; col[o * 3 + 1] = c.g; col[o * 3 + 2] = c.b;
      if (i < n - 1 && j < n - 1 && !(inside(x, d) && inside(x + f.step, d + f.step) && x > 60 && d > 60 && x < this.w - 160 && d < this.l - 160)) idx.push(o, o + 1, o + n, o + 1, o + n + 1, o + n);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, this.farMat);
    m.frustumCulled = false; m.renderOrder = -4;
    this.group.add(m);
  }

  /* --- things standing on it ------------------------------------------------------- */
  _put(o) { const k = Math.floor(o.d / 20) * 200 + Math.floor(o.x / 20); const a = this.obs.get(k); if (a) a.push(o); else this.obs.set(k, [o]); return o; }
  near(d, out, x) {
    out.length = 0;
    const ci = Math.floor(x / 20), cj = Math.floor(d / 20);
    for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) { const a = this.obs.get(j * 200 + i); if (a) out.push(a); }
    return out;
  }
  _trees(tx, ty, th) {
    this.obs = new Map();
    const cells = new Map(), geos = [loadedTree(), snowGhost(), oldGrowth()], lite = loadedTreeFar(), first = th.length - this.m.big;
    for (let i = 0; i < th.length; i++) {
      const x = tx[i] / 20, d = ty[i] / 20, h0 = th[i] / 8;
      const q = Math.floor(d / 10) * 330 + Math.floor(x / 10);
      if (h0 >= PILLOW) this.dens[q] = Math.min(9, this.dens[q] + 1);
      else continue;
      const h = h0 * 1.2, y = this.heightAt(x, d), old = i >= first;
      const kind = old ? 2 : hash2(i, 9, 3) < (y > 1500 ? 0.85 : y > 1400 ? 0.4 : 0.06) && h < 13 ? 1 : 0;
      const k = (Math.floor(d / 200) * 20 + Math.floor(x / 200)) * 3 + kind;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push([x, y, d, h, i]);
      this._put({ t: OB.TREE, x, d, y, r: old ? 1.15 : 0.3 + 0.022 * h, h: h * 0.85, s: old ? 1.1 : Math.max(0.55, h / 7), top: h, flag: 0 });
    }
    this.treeCells = [];
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Z = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    for (const [q, a] of cells) {
      const kind = q % 3, k = (q - kind) / 3, m = new THREE.InstancedMesh(geos[kind], this.propMat, a.length);
      a.forEach(([x, y, d, h, i], n) => {
        const w = kind === 2 ? h * (0.95 + 0.2 * hash2(i, 1, 8)) : h * (0.85 + 0.45 * hash2(i, 1, 8)) * (h < 5 ? 1.25 : 1);
        M.compose(P.set(x, y - 0.15, -d), Q.setFromAxisAngle(Y, hash2(i, 2, 8) * 6.28), Z.set(w, h, w));
        m.setMatrixAt(n, M);
        m.setColorAt(n, c.setScalar(0.9 + 0.18 * hash2(i, 4, 8)));
      });
      m.computeBoundingSphere();
      m.visible = false;
      m.userData = { lite: kind === 0 ? lite : null, full: geos[kind], x: ((k % 20) + 0.5) * 200, d: (Math.floor(k / 20) + 0.5) * 200 };
      this.group.add(m);
      this.treeCells.push(m);
    }
    this._buildCoarse();
  }
  _rocks() {
    // rock shows where the survey says it is too steep to hold snow
    const spots = [], skins = Object.values(this.m.skins).flat();
    for (let d = 20; d < this.l - 20; d += 14) for (let x = 20; x < this.w - 20; x += 14) {
      const i = x | 0, j = d | 0, X = x + hash2(i, j, 1) * 10, D = d + hash2(i, j, 2) * 10;
      const sl = Math.hypot(this.heightAt(X + 6, D) - this.heightAt(X - 6, D), this.heightAt(X, D + 6) - this.heightAt(X, D - 6)) / 12;
      if (sl > 0.98 && hash2(i, j, 3) < (sl - 0.9) * 1.6 && this.runAt(X, D) < 0 && !skins.some((q) => Math.abs(q[0] - X) < 12 && Math.abs(q[1] - D) < 12)) spots.push([X, D, 1 + 1.8 * hash2(i, j, 4)]);
    }
    // the walls of the chutes: broken ribs of it, open at the top and the runout
    for (const r of this.m.lines) {
      if (!CUT[r.n]) continue;
      const len = this.runLen[r.n];
      let q = 0;
      this._along(r.p, 7, (x, d, sn, cs) => {
        q += 7;
        if (q < 24 || q > len - 90) return;
        for (const e of [-1, 1]) {
          const i = Math.round(q) * 2 + e, z = r.w * (1.55 + 0.75 * hash2(i, 1, 91));
          if (hash2(i, 3, 91) < 0.34) continue;
          const X = x + cs * z * e, D = d - sn * z * e;
          if (this.runAt(X, D) >= 0 && hash2(i, 4, 91) < 0.5) continue;
          if (!skins.some((k) => Math.abs(k[0] - X) < 10 && Math.abs(k[1] - D) < 10)) spots.push([X, D, 1.7 + 2.2 * hash2(i, 5, 91), 1.3 + 1.5 * hash2(i, 6, 91)]);
        }
      });
    }
    const m = new THREE.InstancedMesh(rockGeo(), this.propMat, Math.max(1, spots.length));
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), Z = new THREE.Vector3();
    spots.forEach(([x, d, r, t = 0.75], n) => {
      const y = this.heightAt(x, d);
      M.compose(P.set(x, y, -d), Q.setFromEuler(E.set(0, n * 1.7, 0)), Z.set(r, r * t, r * (t > 0.75 ? 1.35 : 1)));
      m.setMatrixAt(n, M);
      this._put({ t: OB.ROCK, x, d, y, r: r * 0.85, h: r * t * 0.93, flag: 0 });
    });
    m.count = spots.length; m.computeBoundingSphere();
    this.group.add(m);
  }
  _lifts() {
    const towers = [], wires = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), Z = new THREE.Vector3(1, 1, 1);
    this.lifts = this.m.lifts.map((l) => {
      const a = l.p[0], b = l.p[l.p.length - 1], up = this.heightAt(b[0], b[1]) > this.heightAt(a[0], a[1]);
      const A = up ? a : b, B = up ? b : a, dx = B[0] - A[0], dd = B[1] - A[1], len = Math.hypot(dx, dd);
      const L = { n: l.n, tow: l.k === "rope_tow", x0: A[0], d0: A[1], x1: B[0], d1: B[1], len, sn: dx / len, cs: dd / len, pts: [] };
      const N = Math.max(2, Math.round(len / (L.tow ? 30 : 62)));
      for (let i = 0; i <= N; i++) {
        const x = A[0] + (dx * i) / N, d = A[1] + (dd * i) / N, y = this.heightAt(x, d);
        L.pts.push([x, y + (L.tow ? 1.1 : 8.5), d]);
        if (!L.tow) { towers.push([x, y, d, Math.atan2(dx, dd)]); this._put({ t: OB.TREE, x, d, y, r: 0.45, h: 9, s: 0.3, flag: 0, pole: true }); }
      }
      for (const s of L.tow ? [0] : [-2, 2]) for (let i = 0; i < N; i++) for (const e of [L.pts[i], L.pts[i + 1]]) wires.push(e[0] + L.cs * s, e[1], -(e[2] - L.sn * s));
      return L;
    });
    const tm = new THREE.InstancedMesh(towerGeo(), this.propMat, towers.length);
    towers.forEach(([x, y, d, a], i) => tm.setMatrixAt(i, M.compose(P.set(x, y, -d), Q.setFromAxisAngle(Y, -a), Z)));
    tm.computeBoundingSphere();
    const wg = new THREE.BufferGeometry();
    wg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(wires), 3));
    this.group.add(tm, new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x2a3234, fog: true })));
    this.bars = new THREE.InstancedMesh(tbarGeo(), this.propMat, 220);
    this.bars.frustumCulled = false;
    this.group.add(this.bars);
  }
  _bars(t) {
    const M = this._bm || (this._bm = new THREE.Matrix4()), Q = this._bq || (this._bq = new THREE.Quaternion()), P = this._bp || (this._bp = new THREE.Vector3()), Z = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
    let n = 0;
    for (const L of this.lifts) {
      if (L.tow) continue;
      const v = L.n.startsWith("Upper") ? 2.7 : 2.4, gap = 20; // the real ride times: four and six minutes
      Q.setFromAxisAngle(Y, -Math.atan2(L.sn, L.cs));
      for (const s of [1, -1]) for (let q = (((s * v * t) % gap) + gap) % gap; q < L.len && n < 220; q += gap) {
        const f = (q / L.len) * (L.pts.length - 1), i = Math.min(L.pts.length - 2, f | 0), a = L.pts[i], b = L.pts[i + 1], k = f - i;
        P.set(a[0] + (b[0] - a[0]) * k + L.cs * 2 * s, a[1] + (b[1] - a[1]) * k - 0.1, -(a[2] + (b[2] - a[2]) * k - L.sn * 2 * s));
        this.bars.setMatrixAt(n++, M.compose(P, Q, Z));
      }
    }
    this.bars.count = n;
    this.bars.instanceMatrix.needsUpdate = true;
  }
  _buildings() {
    const parts = [], red = new THREE.Color(0xb8322a), white = new THREE.Color(0xe9ebe2);
    // the trail map shows first aid at the top of each T-bar; the huts themselves are not surveyed
    const aid = [{ n: "First Aid", x: 1772, y: 2181, l: 4.6, w: 3.4, a: 0.2 }, { n: "First Aid", x: 1074, y: 2094, l: 4.6, w: 3.4, a: -0.3 }];
    for (const b of this.m.buildings.concat(aid)) {
      const lodge = b.n === "Kapitany Lodge", wall = lodge ? 5.2 : b.l > 9 ? 3.8 : 2.9, y = this.heightAt(b.x, b.y), rise = b.w * 0.42;
      const g = [];
      g.push(box(b.l, wall + 2, b.w, 0, wall / 2 - 1, 0, (t, x, yy, z, cx, cy, cz) => t.copy(PAL.wood).lerp(PAL.wood2, hash2(Math.round(yy * 2.2), Math.round(cx * 3 + cz * 5), 3))));
      for (const s of [1, -1]) {
        const w = b.w / 2 + 0.9, sl = Math.hypot(w, rise), r = new THREE.BoxGeometry(b.l + 1.6, 0.75, sl);
        r.rotateX(Math.atan2(rise, w) * s); r.translate(0, wall + rise / 2 + 0.25, (w / 2) * s);
        g.push(paint(r, (t, x, yy, z, cx, cy) => t.copy(PAL.snow).lerp(PAL.snowShade, s > 0 ? 0.08 : 0.4)));
        const e = new THREE.BufferGeometry(), X = (b.l / 2) * s, hw = b.w / 2;
        e.setAttribute("position", new THREE.BufferAttribute(new Float32Array(s > 0 ? [X, wall, hw, X, wall, -hw, X, wall + rise, 0] : [X, wall, -hw, X, wall, hw, X, wall + rise, 0]), 3));
        g.push(paint(e, flat(PAL.wood2)));
        for (let q = -b.l / 2 + 1.6; q < b.l / 2 - 1; q += 2.8) g.push(box(1.2, 1.1, 0.12, q, 1.9, (b.w / 2 + 0.03) * s, flat(hash2(q * 10 | 0, b.x | 0, 2) < 0.6 ? new THREE.Color(0xd9b45c) : PAL.glass)));
      }
      if (b.n === "First Aid") for (const s of [1, -1]) g.push(box(1.3, 1.3, 0.1, 0.9, 1.9, (b.w / 2 + 0.1) * s, flat(white)), box(1, 0.3, 0.1, 0.9, 1.9, (b.w / 2 + 0.16) * s, flat(red)), box(0.3, 1, 0.1, 0.9, 1.9, (b.w / 2 + 0.16) * s, flat(red)));
      const m = merge(g);
      m.rotateY(b.a); m.translate(b.x, y, -b.y);
      parts.push(m);
      this._put({ t: OB.CABIN, x: b.x, d: b.y, y, hx: b.l / 2, hd: b.w / 2, a: b.a, r: Math.max(b.l, b.w) / 2, h: wall + rise * 0.5, flag: 0 });
    }
    this.group.add(new THREE.Mesh(merge(parts), this.propMat));
  }
  /* --- the parking lot -----------------------------------------------------------------
     The open gravel along Mount Cain Road between the way in and the lower T-bar. The hill
     puts campers on the uphill side, tight together, with tarps and cooking behind them, and
     day traffic below. Who is parked there is ours. */
  _lotLine() {
    const L = [[628, 1300.4], [573.5, 1317], [521.2, 1327.9], [489.7, 1343], [472.8, 1346.6]], out = [];
    let s = 0;
    for (let i = 1; i < L.length; i++) {
      const [ax, ad] = L[i - 1], dx = L[i][0] - ax, dd = L[i][1] - ad, q = Math.hypot(dx, dd);
      out.push({ s, q, ax, ad, tx: dx / q, td: dd / q }); s += q;
    }
    this.lotLen = s;
    return (this.lotSeg = out);
  }
  /* a spot s metres along the road from the lift end, o metres up the hill from its middle */
  _lotAt(s, o) {
    const g = this.lotSeg.find((q) => s <= q.s + q.q) || this.lotSeg[this.lotSeg.length - 1], u = s - g.s;
    return { x: g.ax + g.tx * u + g.td * o, d: g.ad + g.td * u - g.tx * o, nx: g.td, nd: -g.tx };
  }
  /* Ploughed, so near enough level across, falling gently with the road. */
  _lotGround() {
    const G = this.G, W = this.W, seg = this._lotLine(), h = [];
    for (let s = 0; s <= this.lotLen; s += 5) { const q = this._lotAt(s, 0); h.push(this.heightAt(q.x, q.d)); }
    const road = (s) => { let a = 0, n = 0; const i = Math.round(s / 5); for (let k = Math.max(0, i - 4); k <= Math.min(h.length - 1, i + 4); k++) { a += h[k]; n++; } return a / n; };
    const smooth = h.map((_, i) => road(i * 5)), at = (s) => { const f = clamp(s / 5, 0, smooth.length - 1.001), i = Math.floor(f); return smooth[i] + (smooth[i + 1] - smooth[i]) * (f - i); };
    for (let j = 508; j <= 548; j++) for (let i = 180; i <= 258; i++) {
      const x = i * S, d = j * S;
      let bq = 1e9, bs = 0, bo = 0, end = 0;
      for (const g of seg) {
        const u = (x - g.ax) * g.tx + (d - g.ad) * g.td, c = clamp(u, 0, g.q), q = Math.hypot(x - g.ax - g.tx * c, d - g.ad - g.td * c);
        if (q < bq) { bq = q; bs = g.s + c; bo = (x - g.ax) * g.td - (d - g.ad) * g.tx; end = Math.abs(u - c); }
      }
      const up = bs < 38 ? 5 : 15, m = (1 - sstep((bo > 0 ? bo - up : -bo - 13) / 7)) * (1 - sstep(end / 14));
      if (m <= 0) continue;
      const c = j * W + i;
      G[c] += (at(bs) + bo * 0.045 - G[c]) * m;
      this.powg[c] = Math.round(this.powg[c] * (1 - m) + 70 * m);
    }
  }
  _lot() {
    let k = 7;
    const R = () => hash2(k++, 41, 5), group = (this.lot = new THREE.Group()), solid = [], glow = [];
    this.rigs = []; this.chim = [];
    const P = new THREE.Vector3(), N = new THREE.Vector3(), M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
    const park = (kind, s, side, live, out) => {
      const r = makeRig(kind, R, live), o = side * (side > 0 ? 5.2 + r.L / 2 : 5 + r.L / 2) + (R() - 0.5) * 0.7, q = this._lotAt(s + r.W / 2, o), a = Math.atan2(-side * q.nd, -side * q.nx) + (R() - 0.5) * 0.09;
      if (out) camp(r, R);
      // sat on all four wheels: along the truck and across it
      const c = Math.cos(a), n = Math.sin(a), h = (l, w) => this.heightAt(q.x + c * l - n * w, q.d + n * l + c * w), l = r.L * 0.3, w = r.W * 0.45;
      const f = (h(l, 0) - h(-l, 0)) / (2 * l), e = (h(0, w) - h(0, -w)) / (2 * w), y = (h(l, w) + h(l, -w) + h(-l, w) + h(-l, -w)) / 4 - 0.1;
      X.set(c, f, -n).normalize(); N.set(-n, e, -c).normalize(); Z.copy(N).negate(); Y.crossVectors(Z, X).normalize(); Z.crossVectors(X, Y);
      M.makeBasis(X, Y, Z).setPosition(q.x, y, -q.d);
      const g = merge(r.p); g.applyMatrix4(M); solid.push(g);
      if (r.g.length) { const b = merge(r.g); b.applyMatrix4(M); glow.push(b); }
      if (r.smoke && live) { P.fromArray(r.smoke).applyMatrix4(M); this.chim.push([P.x, P.y, P.z]); }
      this.rigs.push(this._put({ t: OB.CABIN, n: RIG_NAMES[kind], rig: true, x: q.x, d: q.d, y, hx: r.L / 2, hd: r.W / 2, a, r: r.L / 2, h: r.H - 0.25, flag: 0 }));
      return r.W;
    };
    // uphill, from the lift to the way in: the people who live here. The gap is Ridge Road.
    let s = 66;
    const row = "delica*! camper*! bus*! | oldvan*! sprinter* delica pickup camper* . cargo* sprinter*! suv oldvan* delica*! cargo pickup sprinter camper*! . oldvan suv cargo* delica sprinter* pickup camper* oldvan".split(" ");
    const late = row.slice(row.indexOf("|") + 1), first = row.slice(0, row.indexOf("|"));
    const lay = (list, side, gap, stop) => { for (const w of list) { if (w === ".") { s += 4; continue; } if (s > stop) break; s += park(w.replace(/[*!]/g, ""), s, side, w.includes("*"), w.includes("!")) + gap + R() * 0.7; } };
    lay(first, 1, 1.1, 90); lay(late, 1, 0.9, this.lotLen - 3);
    // below the road: drove up this morning
    s = 6;
    lay("pickup suv cargo . delica pickup oldvan suv . . sprinter pickup cargo suv delica . pickup cargo oldvan pickup suv . sprinter pickup".split(" "), -1, 1.5, this.lotLen - 8);
    // boards stood in the bank behind the bus
    for (const u of [58, 74, 96, 121]) { const q = this._lotAt(u, 17), b = merge(boards(R)); b.rotateY(Math.atan2(q.nd, q.nx) + Math.PI / 2); b.translate(q.x, this.heightAt(q.x, q.d), -q.d); solid.push(b); }
    // a few at a time, so a glance at one end does not draw the other
    for (let i = 0; i < solid.length; i += 9) group.add(new THREE.Mesh(merge(solid.slice(i, i + 9)), this.propMat));
    this.glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
    group.add(new THREE.Mesh(merge(glow), this.glowMat));
    // stoves are on
    const n = this.chim.length * 9, g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.reek = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xaeb9bd, size: 0.85, sizeAttenuation: true, transparent: true, opacity: 0.42, depthWrite: false, fog: true }));
    this.reek.frustumCulled = false;
    group.add(this.reek);
    this.group.add(group);
  }
  _lotLive(x, d, t) {
    const on = Math.hypot(x - 550, d - 1325) < 620;
    this.lot.visible = on;
    if (!on) return;
    const k = 0.62 + 0.38 * (this.dim || 0); // lamps look dull until the light goes
    this.glowMat.color.setRGB(k, k, k);
    const p = this.reek.geometry.attributes.position, a = p.array;
    this.chim.forEach(([cx, cy, cz], c) => { for (let i = 0; i < 9; i++) { const u = (t * 0.17 + i / 9 + c * 0.31) % 1, o = (c * 9 + i) * 3; a[o] = cx + u * 3.4 + Math.sin(t * 0.9 + i * 2 + c) * 0.35 * u; a[o + 1] = cy + 0.15 + u * 2.9; a[o + 2] = cz + Math.cos(t * 0.7 + i * 3) * 0.4 * u; } });
    p.needsUpdate = true;
  }
  /* --- the rope ---------------------------------------------------------------------- */
  _rope() {
    const B = this.m.bound.slice(0, -1);
    this.poly = B;
    // no rope across the bottom, where the lodge, the parking lot and the cabin roads are
    const open = (a, b) => (a[1] < 1470 && b[1] < 1470 && a[0] < 850 && b[0] < 850);
    this.ropes = [];
    const line = [], poles = [], M = new THREE.Matrix4();
    B.forEach((a, i) => {
      const b = B[(i + 1) % B.length];
      if (open(a, b)) return;
      this.ropes.push([a[0], a[1], b[0], b[1]]);
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / 9));
      let px, py, pd;
      for (let k = 0; k <= n; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / n, d = a[1] + ((b[1] - a[1]) * k) / n, y = this.heightAt(x, d);
        if (k < n) poles.push([x, y, d]);
        if (k) { const mx = (x + px) / 2, md = (d + pd) / 2, my = Math.max((y + py) / 2 + 0.78, this.heightAt(mx, md) + 0.7); line.push(px, py + 1.05, -pd, mx, my, -md, mx, my, -md, x, y + 1.05, -d); }
        px = x; py = y; pd = d;
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(line), 3));
    this.group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xe0a326, fog: true })));
    const straw = new THREE.Color(0xc9a54a), rust = new THREE.Color(0xb8502c);
    const pm = new THREE.InstancedMesh(merge([box(0.1, 2.1, 0.1, 0, 0.7, 0, flat(straw)), box(0.42, 0.3, 0.05, 0.22, 1.5, 0, flat(rust))]), this.propMat, poles.length);
    poles.forEach(([x, y, d], i) => pm.setMatrixAt(i, M.makeTranslation(x, y, -d)));
    pm.computeBoundingSphere();
    this.group.add(pm);
  }
  inside(x, d) {
    const P = this.poly;
    let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > d !== P[j][1] > d && x < ((P[j][0] - P[i][0]) * (d - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
    return c;
  }
  /* Distance to the rope, and whether this step went through it. */
  ropeDist(x, d) {
    let m = 1e9;
    for (const [ax, ad, bx, bd] of this.ropes) {
      const dx = bx - ax, dd = bd - ad, u = clamp(((x - ax) * dx + (d - ad) * dd) / (dx * dx + dd * dd), 0, 1), q = Math.hypot(x - ax - dx * u, d - ad - dd * u);
      if (q < m) { m = q; this.ropeX = ax + dx * u; this.ropeD = ad + dd * u; }
    }
    return m;
  }
  crosses(x0, d0, x1, d1) {
    for (const [ax, ad, bx, bd] of this.ropes) {
      const s = (x, d) => (bx - ax) * (d - ad) - (bd - ad) * (x - ax);
      const t = (x, d) => (x1 - x0) * (d - d0) - (d1 - d0) * (x - x0);
      if (s(x0, d0) > 0 !== s(x1, d1) > 0 && t(ax, ad) > 0 !== t(bx, bd) > 0) return true;
    }
    return false;
  }
  /* --- signs, drawn on one small sheet ------------------------------------------------- */
  _signs() {
    const list = [], seen = new Set();
    for (const r of this.m.runs) {
      if (r.n === "Cat Track" || r.z || seen.has(r.n + r.d)) continue;
      seen.add(r.n + r.d);
      const [a, b] = [r.p[0], r.p[Math.min(2, r.p.length - 1)]], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, sn = (b[0] - a[0]) / len, cs = (b[1] - a[1]) / len;
      const off = Math.min(9, r.w * 0.75), k = 12 + list.length % 3 * 3;
      list.push({ x: a[0] + sn * k + cs * off, d: a[1] + cs * k - sn * off, sn, cs, l: [r.n.toUpperCase()], g: r.park ? 4 : r.d });
    }
    // boundary boards along the ridge, facing the riders coming down it
    const warn = (x, d) => { const q = this.ropeDist(x, d); void q; list.push({ x: this.ropeX, d: this.ropeD, sn: 0, cs: 1, l: ["AREA BOUNDARY", "AVALANCHE TERRAIN"], g: 3 }); };
    warn(1690, 2190); warn(1600, 2170); warn(1330, 2105); warn(1100, 2125); warn(905, 2137); warn(760, 2140); warn(600, 2215); warn(1830, 2110); warn(1815, 1900);
    const CW = 128, CH = 32, cv = document.createElement("canvas");
    cv.width = CW * 2; cv.height = CH * Math.ceil(list.length / 2);
    const cx = cv.getContext("2d"), pos = [], uv = [], posts = [], M = new THREE.Matrix4();
    list.forEach((s, i) => {
      const X = (i % 2) * CW, Yc = Math.floor(i / 2) * CH;
      cx.fillStyle = s.g === 3 ? "#d9a52b" : "#e9ebe2"; cx.fillRect(X, Yc, CW, CH);
      cx.fillStyle = "#14201f"; cx.strokeStyle = "#14201f"; cx.lineWidth = 2; cx.strokeRect(X + 1, Yc + 1, CW - 2, CH - 2);
      cx.textBaseline = "middle"; cx.textAlign = "left";
      if (s.g === 3) { cx.textAlign = "center"; cx.font = '17px "Jersey 10", monospace'; cx.fillText(s.l[0], X + 64, Yc + 10); cx.fillText(s.l[1], X + 64, Yc + 23); }
      else {
        cx.font = '24px "Jersey 10", monospace'; cx.fillText(s.l[0], X + 28, Yc + 17, CW - 34);
        const mx = X + 15, my = Yc + 16;
        cx.fillStyle = ["#2f8a4a", "#2f6fb0", "#14201f", "", "#d9732b"][s.g]; cx.beginPath();
        if (s.g === 0) cx.arc(mx, my, 8, 0, 7); else if (s.g === 4) cx.ellipse(mx, my, 10, 6, 0, 0, 7); else if (s.g === 1) cx.rect(mx - 7, my - 7, 14, 14); else { cx.moveTo(mx, my - 10); cx.lineTo(mx + 9, my); cx.lineTo(mx, my + 10); cx.lineTo(mx - 9, my); }
        cx.fill();
      }
      const y = this.heightAt(s.x, s.d), w = s.g === 3 ? 1.7 : 1.9, h = 0.95, rx = s.cs, rd = -s.sn; // reads left to right when you look down the run
      const q = (u, v) => [s.x + rx * w * u, y + 1.7 + h * v, -(s.d + rd * w * u)];
      const u0 = X / cv.width, u1 = (X + CW) / cv.width, v1 = 1 - Yc / cv.height, v0 = 1 - (Yc + CH) / cv.height;
      for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { pos.push(...q(a, b)); uv.push(a < 0 ? u0 : u1, b ? v1 : v0); }
      for (const e of [-0.8, 0.8]) posts.push([s.x + rx * w * e + s.sn * 0.08, y, s.d + rd * w * e + s.cs * 0.08]);
    });
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uv), 2));
    this.group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, fog: true, color: 0xd6dcdc })));
    const pm = new THREE.InstancedMesh(merge([box(0.12, 3.6, 0.12, 0, 1, 0, flat(PAL.wood2))]), this.propMat, posts.length);
    posts.forEach(([x, y, d], i) => pm.setMatrixAt(i, M.makeTranslation(x, y, -d)));
    pm.computeBoundingSphere();
    this.group.add(pm);
  }
  /* The up-tracks: two grooves worn into the storm snow. */
  _skinTracks() {
    const pos = [];
    this.tracks = {};
    for (const id in this.m.skins) {
      let last = null;
      const T = (this.tracks[id] = []);
      this._along(this.m.skins[id], 1.6, (x, d, sn, cs) => {
        T.push([x, d]);
        const y = this.heightAt(x, d) + 0.1, q = [[-0.5, -0.22], [0.22, 0.5]].map(([a, b]) => [[x + cs * a, d - sn * a], [x + cs * b, d - sn * b]]);
        if (last) for (let s = 0; s < 2; s++) { const [a, b] = last.q[s], [c, e] = q[s]; for (const [p, yy] of [[a, last.y], [b, last.y], [c, y], [b, last.y], [e, y], [c, y]]) pos.push(p[0], yy, -p[1]); }
        last = { q, y };
      });
    }
    this.setTrack("west");
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
    this.skinMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x7d95a2, transparent: true, opacity: 0.75, fog: true, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    this.group.add(this.skinMesh);
  }
  setTrack(id) { this.track = id; this.skin = this.tracks[id]; }

  /* --- the terrain park, where the bunny hill was ----------------------------------------- */
  _parkGround() {
    const P = this.m.park, [a, b] = P.p, G = this.G, W = this.W, L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, ud = (b[1] - a[1]) / L;
    const y0 = this.heightAt(a[0], a[1]), y1 = this.heightAt(b[0], b[1]);
    const F = (this.pk = { a, L, ux, ud, y: (s) => y0 + ((y1 - y0) * s) / L, at: (o, s) => [a[0] + ux * s + ud * o, a[1] + ud * s - ux * o] });
    for (let j = Math.floor((b[1] - 30) / S); j <= (a[1] + 30) / S; j++) for (let i = Math.floor((a[0] - 45) / S); i <= (b[0] + 45) / S; i++) {
      const x = i * S - a[0], d = j * S - a[1], s = x * ux + d * ud, o = x * ud - d * ux;
      const m = (1 - sstep((Math.abs(o) - 19) / 9)) * sstep((s + 12) / 12) * (1 - sstep((s - L + 6) / 12));
      if (m <= 0) continue;
      const c = j * W + i;
      G[c] += (F.y(s) + parkProfile(o, s) - G[c]) * m;
      this.powg[c] = Math.round(this.powg[c] * (1 - m) + 40 * m);
    }
  }
  /* What a park lip throws you up at: the ground is sampled too coarsely to do it alone. */
  lipAt(x, d) {
    const F = this.pk, X = x - F.a[0], D = d - F.a[1], s = X * F.ux + D * F.ud, o = X * F.ud - D * F.ux;
    if (s < 0 || s > F.L || Math.abs(o) > 16) return -99;
    for (const k of KICKERS) if (Math.abs(o - k.o) < k.hw + 0.8 && s > k.s + k.ramp - 3.2 && s < k.s + k.ramp + 3) return 4.4 + 1.5 * k.h;
    return -99;
  }
  _park() {
    this.rails = [];
    const parts = [];
    for (const r of RAILS) {
      const F = this.pk, [x0, d0] = F.at(r.o, r.s), [x1, d1] = F.at(r.o, r.e), y0 = this.heightAt(x0, d0) + r.h, y1 = this.heightAt(x1, d1) + r.h * 0.9, len = Math.hypot(x1 - x0, d1 - d0);
      this.rails.push({ n: r.n, x0, d0, y0, y1, len, sn: (x1 - x0) / len, cs: (d1 - d0) / len, w: r.w });
      const g = railGeo(r, len + 0.4);
      g.rotateX(Math.atan2(y1 - y0, len)); g.rotateY(Math.PI - Math.atan2(x1 - x0, d1 - d0)); g.translate((x0 + x1) / 2, (y0 + y1) / 2, -(d0 + d1) / 2);
      parts.push(g);
    }
    // dye on the lips and up the edges of the ramps: white on white hides a jump
    const dye = new THREE.Color(0x2f7fae), strip = (a, b, w) => {
      const y0 = this.heightAt(a[0], a[1]) + 0.05, y1 = this.heightAt(b[0], b[1]) + 0.05, dx = b[0] - a[0], dd = b[1] - a[1], q = Math.hypot(dx, dd), g = box(w, 0.09, q, 0, 0, 0, flat(dye));
      g.rotateX(Math.atan2(y1 - y0, q)); g.rotateY(Math.PI - Math.atan2(dx, dd)); g.translate((a[0] + b[0]) / 2, (y0 + y1) / 2, -(a[1] + b[1]) / 2);
      parts.push(g);
    };
    for (const k of KICKERS) {
      const at = (o, t) => this.pk.at(k.o + o, k.s + t);
      strip(at(-k.hw, k.ramp - 0.5), at(k.hw, k.ramp - 0.5), 0.45); strip(at(-k.hw, k.ramp + k.table), at(k.hw, k.ramp + k.table), 0.3);
      for (const e of [-k.hw, k.hw]) { let l = null; for (let t = 0.5; t < k.ramp; t += 1.4) { const q = at(e, t); if (l) strip(l, q, 0.22); l = q; } }
    }
    // the gate at the top
    const gate = this.pk.at(1, -6), gy = this.heightAt(gate[0], gate[1]), ga = Math.PI - Math.atan2(this.pk.ux, this.pk.ud), post = [];
    for (const e of [-8.5, 8.5]) post.push(box(0.5, 6.4, 0.5, e, 2.8, 0, flat(new THREE.Color(0xd9683a))));
    post.push(box(17.5, 1.9, 0.3, 0, 5.3, 0, flat(new THREE.Color(0x1f5a63))));
    const pg = merge(post); pg.rotateY(ga); pg.translate(gate[0], gy, -gate[1]); parts.push(pg);
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 26;
    const cx = cv.getContext("2d"); cx.fillStyle = "#1f5a63"; cx.fillRect(0, 0, 256, 26); cx.fillStyle = "#e0a040"; cx.font = '26px "Jersey 10", monospace'; cx.textAlign = "center"; cx.fillText("CLUB COPY PARK", 128, 22);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.magFilter = THREE.NearestFilter;
    for (const e of [0, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(17, 1.72), new THREE.MeshBasicMaterial({ map: tx, fog: true })); m.position.set(gate[0], gy + 5.3, -gate[1]); m.rotation.y = ga + e * Math.PI; m.translateZ(0.2); this.group.add(m); }
    // bamboo and flags down the lips, so you can see them coming
    const cane = new THREE.Color(0xc9a54a), flagC = [new THREE.Color(0xd9683a), new THREE.Color(0x2f7f8a)];
    [[9, 25], [9, 70], [9, 119]].forEach(([o, s], i) => { for (const e of [-6.4, 6.4]) { const [x, d] = this.pk.at(o + e, s), y = this.heightAt(x, d); parts.push(box(0.09, 2.6, 0.09, x, y + 1.1, -d, flat(cane)), box(0.7, 0.5, 0.06, x + 0.36, y + 2.1, -d, flat(flagC[i % 2]))); } });
    this.group.add(new THREE.Mesh(merge(parts), this.propMat));
  }
  /* Nearest point on the up-track; pass where you were to keep to the same leg of a switchback. */
  skinNear(x, d, from = -1) {
    let b = 1e9, k = 0;
    for (let i = from < 0 ? 0 : Math.max(0, from - 4); i < (from < 0 ? this.skin.length : Math.min(this.skin.length, from + 9)); i++) { const q = (this.skin[i][0] - x) ** 2 + (this.skin[i][1] - d) ** 2; if (q < b) { b = q; k = i; } }
    return { dist: Math.sqrt(b), i: k };
  }

  /* --- per frame ------------------------------------------------------------------------ */
  reset() { for (const a of this.obs.values()) for (const o of a) o.flag = 0; }
  update(x, d, budget, t) {
    const ci = Math.floor(x / CM), cj = Math.floor(d / CM), R = Math.ceil(NEAR_R / CM), want = [];
    for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
      if (i < 0 || j < 0 || i >= this.w / CM || j >= this.l / CM) continue;
      const q = Math.hypot((i + 0.5) * CM - x, (j + 0.5) * CM - d);
      if (q < NEAR_R && !this.chunks.has(j * 100 + i)) want.push([q, i, j]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, i, j] of want.slice(0, budget)) {
      const k = j * 100 + i, m = new THREE.Mesh(this._patch(i, j, C, S, false), this.nearMat);
      this.group.add(m);
      this.chunks.set(k, m);
      this.coarse.get(k).visible = false;
    }
    for (const [k, m] of this.chunks) {
      const i = k % 100, j = (k - i) / 100;
      if (Math.hypot((i + 0.5) * CM - x, (j + 0.5) * CM - d) > NEAR_R + 120) { this.group.remove(m); m.geometry.setIndex(null); m.geometry.dispose(); this.chunks.delete(k); this.coarse.get(k).visible = true; }
    }
    for (const m of this.treeCells) { const q = Math.hypot(m.userData.x - x, m.userData.d - d); m.visible = q < TREE_R + 60; if (m.userData.lite) m.geometry = q < 210 ? m.userData.full : m.userData.lite; }
    this._bars(t);
    this._lotLive(x, d, t);
  }
}
