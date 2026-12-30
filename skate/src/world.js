/* Everything you can see that is not the skater. The map arrives in 64 metre squares: each is lit the first time it comes
   near, a few milliseconds a frame, and drawn only while it is near. While the ferry sails, `land` is what moves. */

import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, Mesh, Scene, Vector3 } from "../vendor/three.min.js";
import { CHUNK } from "./builder.js";
import { bakeGroup, toMesh } from "./bake.js";
import { SHIFT } from "./ferry.js";
import { Rides } from "./rides.js";
import { U, material, pixelTexture } from "./ps1.js";
import { canvas } from "./textures.js";
import { Sea } from "./waves.js";
import { panorama, seaCanvas } from "./textures-city.js";

const DECALS = new Set(["paint", "stencil", "stain", "manhole", "shadow", "laneY", "noSkate"]);
const BLEND = new Set(["stain", "shadow"]);
const CUT = new Set(["paint", "stencil", "manhole", "fence", "weed", "mural", "poster0", "poster1", "poster2", "poster3", "poster4", "laneY", "lattice", "railWhite", "trestle", "conifer0", "conifer1", "conifer2", "maple", "cherry", "palm", "fern", "logEnd", "clock"]);
const DOUBLE = new Set(["fence", "weed", "lamp", "conifer0", "conifer1", "conifer2", "maple", "cherry", "palm", "fern", "trestle", "railWhite", "foam"]);
const STILL = new Set(["mural", "sign", "signs", "clock", "bigQ", "clubShop", "mural1"]); // no texture swim on anything you read
const SMALL = new Set(["metal", "lamp", "gold", "laneY", "paint", "shadow", "weed", "hedge", "signBack", "logEnd", "lantern", "railYellow", "railRed", "ironGreen", "carGlass", "carTop", "carSide", "plank", "hazard", "guard"]);
const UNDER = { rock: 4, forest: 4, asphalt: 3, tarmac: 3, grass: 2, sand: 2, pavers: 2, sidewalk: 1, slab: 1 }; // bottom of the pile first
const SEE = 205, NEARBY = 105; // metres: how far squares are drawn, and how far their small stuff is

export function geometry(pos, uv, col, idx, nrm) {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute("aCol", new BufferAttribute(new Float32Array(col), 3));
  if (nrm) g.setAttribute("normal", new BufferAttribute(new Float32Array(nrm), 3));
  g.setIndex(idx);
  return g;
}

export function quadGeo(w, h, c = 1) {
  return geometry([-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0], [0, 0, 1, 0, 1, 1, 0, 1], new Array(12).fill(c), [0, 1, 2, 0, 2, 3]);
}

export class World {
  constructor(park, tex) {
    this.park = park;
    this.tex = tex;
    this.scene = new Scene();
    this.scene.matrixWorldAutoUpdate = true;
    this.land = new Group();
    this.land.matrixAutoUpdate = false;
    this.scene.add(this.land);
    this.level = 0;
    this.mats = {};
    this.layers = {};
    this.squares = [];
    U.uFogR.value.set(46, 196);
    for (const [key, groups] of park.chunks) {
      if (/^-?\d/.test(key)) { const [x, z] = key.split(",").map(Number); this.squares.push({ x: (x + 0.5) * CHUNK, z: (z + 0.5) * CHUNK, todo: [...groups], group: new Group(), small: [], d: 0 }); continue; }
      const g = (this.layers[key] = new Group());
      for (const [name, q] of groups) g.add(this.mesh(name, q, key === "far"));
      (key === "far" ? this.land : this.scene).add(g);
    }
    for (const s of this.squares) { s.group.visible = s.group.matrixAutoUpdate = false; this.land.add(s.group); }

    this.backdrop();
    this.speakers();
    this.pickups();
    this.shadow();
    if (park.traffic) this.rides = new Rides(park.traffic, this.land, { geometry: this.blob.geometry, material: this.mat("shadow") });
    if (park.breaks.length) this.surf = new Sea(park, this.land);
    this.particles = new Particles(this.scene);
  }

  mat(name, far) {
    const k = far ? name + "*" : name;
    if (this.mats[k]) return this.mats[k];
    const map = this.tex[name];
    if (!map) throw new Error("Missing texture: " + name);
    return (this.mats[k] = material(map, { cut: CUT.has(name), blend: BLEND.has(name), decal: DECALS.has(name) || name.startsWith("poster") || name === "mural", double: DOUBLE.has(name), warp: STILL.has(name) || far || name.startsWith("conifer") ? 0 : name === "road" ? 0.2 : 0.38, far, under: UNDER[name] }));
  }

  mesh(name, g, far) {
    const m = toMesh(g, bakeGroup(this.park.col, g), this.mat(name, far));
    m.renderOrder = BLEND.has(name) ? 3 : DECALS.has(name) ? 1 : 0;
    m.frustumCulled = !far;
    return m;
  }

  /* Light one material of the nearest square that still needs it. False when there is nothing left in range. */
  light(x, z, reach) {
    let best = null;
    for (const s of this.squares) if (s.todo.length && s.d < reach && (!best || s.d < best.d)) best = s;
    if (!best) return false;
    const [name, g] = best.todo.pop(), m = this.mesh(name, g);
    best.group.add(m);
    if (SMALL.has(name)) best.small.push(m);
    return true;
  }

  /* Decide what is near. `rush` lights everything within that many metres before returning: used when you jump somewhere. */
  stream(cam, rush = 0) {
    const x = cam.x - this.land.position.x, z = cam.z - this.land.position.z;
    for (const s of this.squares) {
      s.d = Math.hypot(Math.max(0, Math.abs(s.x - x) - CHUNK / 2), Math.max(0, Math.abs(s.z - z) - CHUNK / 2));
      s.group.visible = s.d < SEE;
      const close = s.d < NEARBY;
      if (s.close !== close || s.small.length !== s.n) { s.close = close; s.n = s.small.length; for (const m of s.small) m.visible = close; }
    }
    if (rush) { while (this.light(x, z, rush)); return; }
    const end = performance.now() + 3;
    while (this.light(x, z, SEE + 24) && performance.now() < end);
  }

  backdrop() {
    const N = 32, R = 150, pos = [], uv = [], col = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      pos.push(Math.sin(a) * R, -9, Math.cos(a) * R, Math.sin(a) * R, 88, Math.cos(a) * R);
      uv.push(i / N, 0, i / N, 1);
      col.push(1, 1, 1, 1, 1, 1);
      if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
    }
    const [here, west] = panorama();
    const sky = new Mesh(geometry(pos, uv, col, idx), material(pixelTexture(here), { second: pixelTexture(west), nofog: true, warp: 0, double: true, depthWrite: false, depthTest: false }));
    sky.renderOrder = -10;
    const lid = new Mesh(geometry([-R, 87, -R, R, 87, -R, R, 87, R, -R, 87, R], [0, 0, 1, 0, 1, 1, 0, 1], new Array(12).fill(1), [0, 1, 2, 0, 2, 3]), material(pixelTexture(solid("#98aca8")), { nofog: true, warp: 0, double: true, depthWrite: false, depthTest: false }));
    lid.renderOrder = -11;
    this.sky = [sky, lid];

    /* One sheet of water, wherever you are. It is moved in whole tiles so the pattern stays put. */
    const S = 24, n = 20, wp = [], wu = [], wc = [], wi = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { wp.push((i - n / 2) * S, 0, (j - n / 2) * S); wu.push(i * 2, j * 2); wc.push(0.96, 1, 1); if (i < n && j < n) { const k = j * (n + 1) + i; wi.push(k, k + n + 1, k + n + 2, k, k + n + 2, k + 1); } }
    this.seaMat = material(pixelTexture(seaCanvas(), { mips: true }), { warp: 0, scroll: true });
    this.sea = new Mesh(geometry(wp, wu, wc, wi), this.seaMat);
    for (const m of [...this.sky, this.sea]) { m.frustumCulled = false; this.scene.add(m); }
  }

  /* The report, chalked up at each beach. */
  chalk(surf) {
    this.chalks = this.chalks || this.park.breaks.filter((b) => !b.secret).map((b) => {
      const [c, x] = canvas(128, 88), t = pixelTexture(c, { clamp: true }), m = new Mesh(quadGeo(1.9, 1.3, 1), material(t, { warp: 0, double: true }));
      m.position.set(b.board[0], b.board[1], b.board[2]); m.rotation.y = b.board[3];
      this.land.add(m);
      return { b, x, t };
    });
    for (const { b, x, t } of this.chalks) {
      const w = surf.words(b);
      x.fillStyle = "#6f5a42"; x.fillRect(0, 0, 128, 88); x.fillStyle = "#28302e"; x.fillRect(4, 4, 120, 80);
      x.fillStyle = "rgba(220,226,214,.07)"; for (let i = 0; i < 9; i++) x.fillRect(8 + ((i * 37) % 80), 8 + i * 8, 34, 4);
      const put = (s, y, size, col) => { let z = size; do { x.font = `${z}px "Marker"`; z--; } while (x.measureText(s).width > 112 && z > 7); x.fillStyle = col; x.fillText(s, 9, y); };
      put(b.town + (surf.firing ? ", firing" : surf.live ? " today" : " usually"), 17, 13, "#d8b45c");
      put(w.size, 43, 25, "#e8eadf"); put(w.swell, 57, 12, "#b9cfc6"); put(w.wind.replace(/^\S+ km\/h \S+, /, "wind " ), 69, 11, "#b9cfc6"); put(surf.now.water ? Math.round(surf.now.water) + "° water, " + w.face : w.face, 80, 11, "#d98f6d");
      t.needsUpdate = true;
    }
  }

  speakers() {
    const m = material(this.tex.cone, { cut: true, warp: 0 });
    this.cones = this.park.speakers.map((s) => {
      const q = new Mesh(quadGeo(1.3, 1.3, 0.92), m);
      q.position.set(s.x, s.y, s.z - 0.03);
      q.rotation.y = Math.PI;
      this.land.add(q);
      return q;
    });
  }

  pickups() {
    const disc = (label, body, groove) => {
      const [c, x] = canvas(64, 64);
      const ring = (r, col) => { x.fillStyle = col; x.beginPath(); x.arc(32, 32, r, 0, 7); x.fill(); };
      ring(31, body);
      for (let r = 28; r > 15; r -= 3) { x.strokeStyle = groove; x.beginPath(); x.arc(32, 32, r, 0, 7); x.stroke(); }
      x.fillStyle = "rgba(255,255,255,.22)"; x.beginPath(); x.moveTo(32, 32); x.arc(32, 32, 30, -0.9, -0.5); x.fill(); x.beginPath(); x.moveTo(32, 32); x.arc(32, 32, 30, 2.2, 2.6); x.fill();
      ring(13, label); ring(7, body === "#1d2120" ? "#d8d4c3" : "#24292a"); ring(5, label);
      return pixelTexture(c, { clamp: true });
    };
    const mk = (tex, size) => new Mesh(quadGeo(size, size, 1.08), material(tex, { cut: true, double: true, warp: 0, nofog: true }));
    const labels = ["#6f9a92", "#b8a05a", "#a4553f", "#8c9a7f", "#d8d4c3"];
    this.records = this.park.records.map((p, i) => {
      const m = mk(disc(labels[i], "#1d2120", "#3c4341"), 0.95);
      m.position.copy(p);
      m.userData.y = p.y;
      this.land.add(m);
      return m;
    });
    /* Not on the map. The gold ones are doors. */
    this.doors = (this.park.doors || []).map((d) => { const m = mk(disc("#d9b65c", "#d8b45c", "#b08c3a"), 1.1); m.position.set(d.x, d.y + 1.3, d.z); m.userData.y = d.y + 1.3; this.land.add(m); return m; });
    this.press = mk(disc("#d9b65c", "#e6e2d0", "#b9b5a4"), 1.35);
    this.press.position.copy(this.park.testPressing);
    this.press.userData.y = this.park.testPressing.y;
    this.land.add(this.press);
  }

  shadow() {
    const [c, x] = canvas(32, 32);
    x.fillStyle = "#101514"; x.beginPath(); x.ellipse(16, 16, 10, 15, 0, 0, 7); x.fill();
    this.blobTex = pixelTexture(c, { clamp: true });
    this.blob = this.newBlob();
  }

  /* One each: how faint it is depends on how high you are. */
  newBlob() {
    const mat = material(this.blobTex, { blend: true, decal: true, warp: 0, alpha: 0.5 });
    const m = new Mesh(geometry([-0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, -0.5], [0, 0, 1, 0, 1, 1, 0, 1], new Array(12).fill(1), [0, 1, 2, 0, 2, 3]), mat);
    m.renderOrder = 4;
    this.scene.add(m);
    return m;
  }

  /* Drop a flat shadow under a point: it is how you judge a landing. */
  /* seen: where to draw it, if the world has slid since. */
  placeShadow(p, f, blob = this.blob, seen = p) {
    const h = this.park.col.ray(p.x, p.y + 0.5, p.z, 0, -1, 0, 14);
    blob.visible = !!h;
    if (!h) return 0;
    const n = new Vector3(h.nx, h.ny, h.nz), z = new Vector3(f.x, 0, f.z);
    const height = Math.max(0, p.y - h.y);
    if (z.lengthSq() < 0.01) z.set(0, 0, 1);
    z.addScaledVector(n, -z.dot(n)).normalize();
    const x = new Vector3().crossVectors(n, z);
    const s = Math.max(0.55, 1 - height * 0.09);
    blob.matrixAutoUpdate = false;
    blob.matrix.makeBasis(x.multiplyScalar(0.72 * s), n, z.multiplyScalar(1.15 * s));
    blob.matrix.setPosition(h.x + n.x * 0.02 + seen.x - p.x, h.y + n.y * 0.02, h.z + n.z * 0.02 + seen.z - p.z);
    blob.matrixWorldNeedsUpdate = true;
    blob.material.uniforms.uAlpha.value = Math.max(0.2, 0.55 - height * 0.05);
    return height;
  }

  /* Where the ferry is, and how much of the crossing has gone under it. */
  sail(ferry) {
    const o = this.land.position;
    if (o.x !== ferry.off.x || o.z !== ferry.off.z) { o.set(ferry.off.x, 0, ferry.off.z); this.land.updateMatrix(); this.land.updateMatrixWorld(true); }
    const b = ferry.side === "b";
    for (const k of ["boat", "gatee", "gatew"]) this.layers[k].position.set(b ? SHIFT.x : 0, 0, b ? SHIFT.z : 0);
    this.layers.gatee.visible = b || !ferry.isOpen;
    this.layers.gatew.visible = !b || !ferry.isOpen;
  }

  update(dt, time, camera, level) {
    const c = camera.position, o = this.land.position;
    for (const m of this.sky) m.position.set(c.x, c.y - 2, c.z);
    const T = 12, x = c.x - o.x, z = c.z - o.z;
    this.sea.position.set(Math.round(x / T) * T + o.x, -2.6 + (this.surf ? this.surf.tide(x, z) : 0) + Math.sin(time * 0.7) * 0.05, Math.round(z / T) * T + o.z);
    this.seaMat.uniforms.uOffset.value.set((time * 0.012) % 1, (Math.sin(time * 0.23) * 0.04 + time * 0.007) % 1);
    this.sky[0].material.uniforms.uMix.value = Math.max(0, Math.min(1, (-1210 - x) / 90));
    if (this.surf) this.surf.update(time, x, z);
    this.stream(c);
    if (this.rides) this.rides.update(x, z);
    this.level += (level - this.level) * Math.min(1, dt * 22);
    this.cones.forEach((c, i) => {
      const k = 1 + this.level * (i < 3 ? 0.13 : 0.08) * (0.8 + 0.2 * Math.sin(time * 41 + i));
      c.scale.set(k, k, 1);
      c.position.z = this.park.speakers[i].z - 0.03 - this.level * 0.09;
    });
    for (const m of [...this.records, this.press, ...this.doors]) {
      if (!m.visible) continue;
      m.rotation.y = time * 2.6;
      m.position.y = m.userData.y + Math.sin(time * 2.2 + m.position.x) * 0.08;
    }
    this.particles.update(dt, camera);
  }
}

function solid(col) {
  const [c, x] = canvas(2, 2);
  x.fillStyle = col;
  x.fillRect(0, 0, 2, 2);
  return c;
}

/* One buffer of camera-facing squares: dust, sparks, chips, spin-off confetti. */
const MAX = 120;
class Particles {
  constructor(scene) {
    this.list = [];
    this.pos = new Float32Array(MAX * 12);
    this.col = new Float32Array(MAX * 12);
    const uv = new Float32Array(MAX * 8), idx = [];
    for (let i = 0; i < MAX; i++) { uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8); const k = i * 4; idx.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    this.geo = new BufferGeometry();
    this.geo.setAttribute("position", new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    this.geo.setAttribute("aCol", new BufferAttribute(this.col, 3).setUsage(DynamicDrawUsage));
    this.geo.setAttribute("uv", new BufferAttribute(uv, 2));
    this.geo.setIndex(idx);
    this.mesh = new Mesh(this.geo, material(pixelTexture(solid("#ffffff")), { warp: 0, nofog: true, double: true }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
  }

  emit(n, p, o) {
    for (let i = 0; i < n; i++) {
      if (this.list.length >= MAX) this.list.shift();
      const r = Math.random, sp = o.spread || 1;
      this.list.push({
        x: p.x + (r() - 0.5) * 0.2, y: p.y + 0.04, z: p.z + (r() - 0.5) * 0.2,
        vx: (o.vx || 0) + (r() - 0.5) * 2 * sp, vy: (o.vy || 1) * (0.4 + r()), vz: (o.vz || 0) + (r() - 0.5) * 2 * sp,
        g: o.g === undefined ? 9 : o.g, life: (o.life || 0.4) * (0.6 + r() * 0.8), t: 0, s: (o.size || 0.06) * (0.6 + r() * 0.8), c: o.colours[(r() * o.colours.length) | 0], grow: o.grow || 0,
      });
    }
  }

  update(dt, cam) {
    const e = cam.matrixWorld.elements;
    const rx = e[0], ry = e[1], rz = e[2], ux = e[4], uy = e[5], uz = e[6];
    this.list = this.list.filter((p) => (p.t += dt) < p.life);
    this.pos.fill(0);
    this.list.forEach((p, i) => {
      p.vy -= p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const s = (p.s + p.grow * p.t) * (1 - (p.t / p.life) * 0.5);
      const o = i * 12;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], k) => {
        this.pos[o + k * 3] = p.x + (rx * a + ux * b) * s;
        this.pos[o + k * 3 + 1] = p.y + (ry * a + uy * b) * s;
        this.pos[o + k * 3 + 2] = p.z + (rz * a + uz * b) * s;
        this.col.set(p.c, o + k * 3);
      });
    });
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aCol.needsUpdate = true;
  }
}
