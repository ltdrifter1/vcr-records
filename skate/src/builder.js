/* Turns level-design calls into render buffers, collision triangles, rails and vert zones in one pass.
   Knows nothing about WebGL or the DOM, so the whole map can be built and tested in Node.
   Triangles are filed by material inside 64 metre squares, so only what is near needs lighting and drawing. */

import { Vector3 } from "../vendor/three.min.js";

const V = (x, y, z) => new Vector3(x, y, z);
const tmpA = V(0, 0, 0), tmpB = V(0, 0, 0);

export const SURF = {
  asphalt: { id: "asphalt", ramp: false },
  concrete: { id: "concrete", ramp: false },
  wood: { id: "wood", ramp: false },
  metal: { id: "metal", ramp: false },
  bank: { id: "concrete", ramp: true },
  kicker: { id: "wood", ramp: true },
  stairs: { id: "stairs", ramp: true },
  wall: { id: "wall", ramp: false },
  /* pace: how fast pushing gets you, against the lot. road: hills may run past the usual top speed, and crests throw you. */
  road: { id: "asphalt", ramp: false, pace: 1.42, road: true },
  walk: { id: "concrete", ramp: false, pace: 1.22 },
  deck: { id: "wood", ramp: false, pace: 1.22 },
  grass: { id: "grass", ramp: false, pace: 0.8 },
  woods: { id: "grass", ramp: false, pace: 0.8, wild: true }, // you can ride it, but it is not somewhere to be put back
  /* ride: what you are on when it is under you, if that is not a skateboard. See ground.js. */
  sand: { id: "sand", ramp: false, ride: "foot" },
  snow: { id: "snow", ramp: false, pace: 1.1, road: true, ride: "snow" },
  drift: { id: "snow", ramp: false, pace: 0.9, road: true, ride: "snow", wild: true }, // beside the piste
  lip: { id: "snow", ramp: true, pace: 1.1, road: true, ride: "snow" }, // a kicker somebody has shaped
  pool: { id: "concrete", ramp: true, pace: 1.1 },
  water: { id: "water", ramp: false, wet: true },
  out: { id: "grass", ramp: false, out: true },
};

export const CHUNK = 64;

export class Builder {
  constructor(collision) {
    this.col = collision;
    this.chunks = new Map(); // "x,z" or a layer name -> material -> buffers
    this.layer = null; // set to file everything built meanwhile under one name: "far" is always drawn, "boat" sails
    this.ghost = false; // collision and rails only
    this.rails = [];
    this.solids = [];
    this.verts = [];
    this.xf = { x: 0, y: 0, z: 0, s: 0, c: 1 };
  }

  /* Place everything built inside fn at an offset and yaw. Nests. */
  at(x, y, z, yaw, fn) {
    const old = this.xf, s = Math.sin(yaw), c = Math.cos(yaw);
    const o = this.tf(V(x, y, z));
    this.xf = { x: o.x, y: o.y, z: o.z, s: old.s * c + old.c * s, c: old.c * c - old.s * s };
    fn();
    this.xf = old;
  }

  tf(p) {
    const t = this.xf;
    return V(p.x * t.c + p.z * t.s + t.x, p.y + t.y, -p.x * t.s + p.z * t.c + t.z);
  }

  group(mat, x, z) {
    const key = this.layer || Math.floor(x / CHUNK) + "," + Math.floor(z / CHUNK);
    let c = this.chunks.get(key);
    if (!c) this.chunks.set(key, (c = new Map()));
    let g = c.get(mat);
    if (!g) c.set(mat, (g = { pos: [], nrm: [], uv: [], tint: [], ctr: [], idx: [] }));
    return g;
  }

  /* Remember a footprint nobody should ever be inside. Local box, turned into a world one, or the oval that fits in it. */
  solid(x0, y0, z0, x1, y1, z1, oval = false) {
    const p = [this.tf(V(x0, y0, z0)), this.tf(V(x1, y0, z0)), this.tf(V(x0, y0, z1)), this.tf(V(x1, y0, z1))];
    const xs = p.map((q) => q.x), zs = p.map((q) => q.z), o = 0.25;
    this.solids.push([Math.min(...xs) + o, Math.min(...zs) + o, Math.max(...xs) - o, Math.max(...zs) - o, y0 + this.xf.y, y1 + this.xf.y - 0.3, oval]);
  }

  /* Corners counter-clockwise seen from the front. Subdivided so affine texturing and vertex light behave.
     opts: uv [u0,v0,u1,v1] | tile metres per repeat, cell, surf (null = no collision), tint, uvRot, bake */
  quad(mat, a, b, c, d, opts = {}) {
    a = this.tf(a); b = this.tf(b); c = this.tf(c); d = this.tf(d);
    const surf = opts.surf === undefined ? SURF.concrete : opts.surf;
    if (surf) {
      this.col.addTri(a, b, c, surf);
      this.col.addTri(a, c, d, surf);
    }
    if (!mat || this.ghost) return;
    const cx = (a.x + b.x + c.x + d.x) / 4, cy = (a.y + b.y + c.y + d.y) / 4, cz = (a.z + b.z + c.z + d.z) / 4;
    const g = this.group(mat, cx, cz);
    const cell = opts.cell || 1.8;
    const wu = Math.max(tmpA.subVectors(b, a).length(), tmpB.subVectors(c, d).length());
    const wv = Math.max(tmpA.subVectors(d, a).length(), tmpB.subVectors(c, b).length());
    const nu = Math.max(1, Math.round(wu / cell)), nv = Math.max(1, Math.round(wv / cell));
    const n = opts.normal || V(0, 0, 0).crossVectors(tmpA.subVectors(c, a), tmpB.subVectors(d, b)).normalize();
    const tint = opts.tint || [1, 1, 1];
    const tile = opts.tile || 4;
    const uv = opts.uv;
    const base = g.pos.length / 3;
    const p = V(0, 0, 0), q = V(0, 0, 0);
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const s = i / nu, t = j / nv;
        p.copy(a).lerp(b, s);
        q.copy(d).lerp(c, s);
        p.lerp(q, t);
        g.pos.push(p.x, p.y, p.z);
        g.nrm.push(n.x, n.y, n.z);
        g.ctr.push(cx, cy, cz);
        g.tint.push(tint[0], tint[1], tint[2], opts.bake === false ? 0 : 1);
        if (uv) {
          let us = s, ut = t;
          if (opts.uvRot) { us = t; ut = 1 - s; }
          g.uv.push(uv[0] + (uv[2] - uv[0]) * us, uv[1] + (uv[3] - uv[1]) * ut);
        } else if (opts.uvLocal) {
          g.uv.push((s * wu) / tile, (t * wv) / tile);
        } else if (Math.abs(n.y) > 0.6) g.uv.push(p.x / tile, -p.z / tile);
        else if (Math.abs(n.x) > Math.abs(n.z)) g.uv.push((n.x > 0 ? -p.z : p.z) / tile, p.y / tile);
        else g.uv.push((n.z > 0 ? p.x : -p.x) / tile, p.y / tile);
      }
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const k = base + j * (nu + 1) + i;
        /* Alternate the diagonal: hides affine seams the way console level editors did. */
        if ((i + j) & 1) g.idx.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1);
        else g.idx.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1);
      }
    }
  }

  tri(mat, a, b, c, opts = {}) {
    a = this.tf(a); b = this.tf(b); c = this.tf(c);
    const surf = opts.surf === undefined ? SURF.concrete : opts.surf;
    if (surf) this.col.addTri(a, b, c, surf);
    if (!mat || this.ghost) return;
    const g = this.group(mat, (a.x + b.x + c.x) / 3, (a.z + b.z + c.z) / 3);
    const n = V(0, 0, 0).crossVectors(tmpA.subVectors(b, a), tmpB.subVectors(c, a)).normalize();
    const base = g.pos.length / 3, tile = opts.tile || 4, tint = opts.tint || [1, 1, 1];
    [a, b, c].forEach((p, k) => {
      g.pos.push(p.x, p.y, p.z);
      g.nrm.push(n.x, n.y, n.z);
      g.ctr.push((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3);
      g.tint.push(tint[0], tint[1], tint[2], opts.bake === false ? 0 : 1);
      if (opts.uv) g.uv.push(opts.uv[k * 2], opts.uv[k * 2 + 1]);
      else if (Math.abs(n.y) > 0.6) g.uv.push(p.x / tile, -p.z / tile);
      else if (Math.abs(n.x) > Math.abs(n.z)) g.uv.push(p.z / tile, p.y / tile);
      else g.uv.push(p.x / tile, p.y / tile);
    });
    g.idx.push(base, base + 1, base + 2);
  }

  /* Axis-aligned box in the current transform. mats: { top, side, bottom } or a single name.
     sideOpts / topOpts pass through to quad. rails: edges of the top to make grindable, e.g. "ns", "ew". */
  box(mats, x0, y0, z0, x1, y1, z1, opts = {}) {
    const plain = typeof mats === "string";
    const top = plain ? mats : mats.top, side = plain ? mats : mats.side;
    const s = opts.surf === undefined ? SURF.concrete : opts.surf;
    const wall = opts.surf === null ? null : SURF.wall;
    const so = { surf: wall, tile: opts.tile, tint: opts.tint, cell: opts.cell, uv: opts.sideUv, bake: opts.bake };
    const faces = opts.faces || "tnsew";
    const f = mats.faces || {};
    if (faces.includes("t")) this.quad(top, V(x0, y1, z1), V(x1, y1, z1), V(x1, y1, z0), V(x0, y1, z0), { surf: s, tile: opts.topTile || opts.tile, tint: opts.topTint || opts.tint, cell: opts.cell, uv: opts.topUv, uvRot: opts.topRot, bake: opts.bake });
    if (faces.includes("s")) this.quad(f.s || side, V(x0, y0, z1), V(x1, y0, z1), V(x1, y1, z1), V(x0, y1, z1), f.s ? { ...so, uv: [0, 0, 1, 1] } : so);
    if (faces.includes("n")) this.quad(f.n || side, V(x1, y0, z0), V(x0, y0, z0), V(x0, y1, z0), V(x1, y1, z0), f.n ? { ...so, uv: [0, 0, 1, 1] } : so);
    if (faces.includes("e")) this.quad(f.e || side, V(x1, y0, z1), V(x1, y0, z0), V(x1, y1, z0), V(x1, y1, z1), f.e ? { ...so, uv: [0, 0, 1, 1] } : so);
    if (faces.includes("w")) this.quad(f.w || side, V(x0, y0, z0), V(x0, y0, z1), V(x0, y1, z1), V(x0, y1, z0), f.w ? { ...so, uv: [0, 0, 1, 1] } : so);
    if (faces.includes("b")) this.quad(side, V(x0, y0, z0), V(x1, y0, z0), V(x1, y0, z1), V(x0, y0, z1), so);
    const r = opts.rails || "";
    const kind = opts.railKind || "concrete", nm = opts.railName;
    if (r.includes("n")) this.rail([V(x0, y1, z0), V(x1, y1, z0)], { kind, name: nm });
    if (r.includes("s")) this.rail([V(x0, y1, z1), V(x1, y1, z1)], { kind, name: nm });
    if (r.includes("e")) this.rail([V(x1, y1, z0), V(x1, y1, z1)], { kind, name: nm });
    if (r.includes("w")) this.rail([V(x0, y1, z0), V(x0, y1, z1)], { kind, name: nm });
  }

  /* A round (hex) bar through points with optional posts. Collision is by magnet, not triangles. */
  bar(mat, pts, r = 0.05, opts = {}) {
    for (let i = 0; i + 1 < pts.length; i++) this.tube(mat, pts[i], pts[i + 1], r, opts.sides || 5, opts);
    for (const p of opts.posts || []) this.tube(mat, V(p.x, p.y0, p.z), V(p.x, p.y1, p.z), r * 0.85, 4, opts);
  }

  tube(mat, a, b, r, sides = 5, opts = {}) {
    const dir = V(0, 0, 0).subVectors(b, a).normalize();
    const ref = Math.abs(dir.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
    const u = V(0, 0, 0).crossVectors(dir, ref).normalize();
    const w = V(0, 0, 0).crossVectors(u, dir).normalize();
    const ring = (p, i) => {
      const t = (i / sides) * Math.PI * 2;
      return V(p.x, p.y, p.z).addScaledVector(u, Math.cos(t) * r).addScaledVector(w, Math.sin(t) * r);
    };
    for (let i = 0; i < sides; i++) {
      this.quad(mat, ring(a, i + 1), ring(a, i), ring(b, i), ring(b, i + 1), { surf: null, uvLocal: true, tile: 1, cell: opts.cell || 3, tint: opts.tint });
    }
  }

  /* Grindable polyline. */
  rail(pts, opts = {}) {
    const w = pts.map((p) => this.tf(p));
    let prev = null;
    for (let i = 0; i + 1 < w.length; i++) {
      const a = w[i], b = w[i + 1];
      const dir = V(0, 0, 0).subVectors(b, a);
      const len = dir.length();
      dir.divideScalar(len);
      const rail = { a, b, dir, len, next: null, prev, kind: opts.kind || "metal", name: opts.name || null, id: this.rails.length };
      if (prev) prev.next = rail;
      this.rails.push(rail);
      prev = rail;
    }
    if (opts.loop && prev) {
      const first = this.rails[this.rails.length - (w.length - 1)];
      prev.next = first;
      first.prev = prev;
    }
  }

  /* Rail bar, posts and grind line together. */
  handrail(pts, ground, opts = {}) {
    const r = opts.r || 0.055;
    const posts = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1];
      const n = Math.max(1, Math.round(a.distanceTo(b) / 2.4));
      for (let k = i === 0 ? 0 : 1; k <= n; k++) {
        const t = k / n;
        const e = 0.04;
        const tt = Math.min(1 - e, Math.max(e, t));
        const p = V(0, 0, 0).copy(a).lerp(b, tt);
        posts.push({ x: p.x, z: p.z, y0: ground(p.x, p.z), y1: p.y - r });
      }
    }
    this.bar(opts.mat || "metal", pts.map((p) => V(p.x, p.y - r, p.z)), r, { posts, tint: opts.tint });
    this.rail(pts, { kind: "metal", name: opts.name });
  }

  /* Quarter pipe in local space: lip along +X from x0 to x1 at z = 0, transition curving down toward +Z.
     Rotate with at(). Behind the lip sits a deck of the given depth. */
  quarter(x0, x1, H, opts = {}) {
    const segs = 9, R = opts.R || H;
    const maxA = Math.acos(1 - H / R);
    const mat = opts.mat || "ramp";
    const prof = [];
    for (let i = 0; i <= segs; i++) {
      const a = maxA * (1 - i / segs);
      prof.push({ y: R - Math.cos(a) * R, z: R * Math.sin(maxA) - Math.sin(a) * R });
    }
    const lipZ = 0;
    const zone = {
      n: V(this.xf.s, 0, this.xf.c),
      o: this.tf(V(x0, H, lipZ)),
      t: V(this.xf.c, 0, -this.xf.s),
      len: x1 - x0,
      H: H + this.xf.y,
    };
    const surf = { id: opts.surfId || "wood", ramp: true, vert: zone };
    this.verts.push(zone);
    let run = 0;
    for (let i = 0; i < segs; i++) {
      const p = prof[i], q = prof[i + 1];
      const seg = Math.hypot(p.y - q.y, p.z - q.z);
      this.quad(mat, V(x0, q.y, q.z), V(x1, q.y, q.z), V(x1, p.y, p.z), V(x0, p.y, p.z), {
        surf, cell: 2, tint: opts.tint,
        uv: [0, 1 - (run + seg) / 4, (x1 - x0) / 4, 1 - run / 4],
      });
      run += seg;
    }
    /* Side walls: fan from the back-bottom corner. */
    const depth = opts.deck === undefined ? 1.2 : opts.deck;
    for (const [x, flip] of [[x0, false], [x1, true]]) {
      for (let i = 0; i < segs; i++) {
        const p = prof[i], q = prof[i + 1];
        const a = V(x, 0, p.z), b = V(x, 0, q.z), c = V(x, q.y, q.z), d = V(x, p.y, p.z);
        if (flip) this.quad(opts.side || "plywood", b, a, d, c, { surf: SURF.wall, tint: opts.tint });
        else this.quad(opts.side || "plywood", a, b, c, d, { surf: SURF.wall, tint: opts.tint });
      }
      if (depth > 0) {
        const a = V(x, 0, -depth), b = V(x, 0, 0), c = V(x, H, 0), d = V(x, H, -depth);
        if (flip) this.quad(opts.side || "plywood", b, a, d, c, { surf: SURF.wall, tint: opts.tint });
        else this.quad(opts.side || "plywood", a, b, c, d, { surf: SURF.wall, tint: opts.tint });
      }
    }
    if (depth > 0) this.quad(opts.deckMat || "plywood", V(x0, H, 0), V(x1, H, 0), V(x1, H, -depth), V(x0, H, -depth), { surf: SURF.wood });
    const r = 0.055;
    this.tube("metal", V(x0, H - 0.02, 0.02), V(x1, H - 0.02, 0.02), r, 6);
    this.rail([V(x0, H + 0.03, 0.02), V(x1, H + 0.03, 0.02)], { kind: "coping", name: opts.name || null });
  }
}
