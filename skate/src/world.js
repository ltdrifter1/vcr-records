/* Builds the visible lot from the park data and owns everything in it that moves but is not the skater. */

import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, Scene, Vector3 } from "../vendor/three.min.js";
import { bakeGroup, toMesh } from "./bake.js";
import { material, pixelTexture } from "./ps1.js";
import { canvas, skyCanvas, treeCanvas } from "./textures.js";

const DECALS = new Set(["paint", "stencil", "stain", "manhole", "shadow"]);
const BLEND = new Set(["stain", "shadow"]);
const CUT = new Set(["paint", "stencil", "manhole", "fence", "weed", "mural", "poster0", "poster1", "poster2", "poster3", "poster4"]);
const DOUBLE = new Set(["fence", "weed", "lamp"]);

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
    this.level = 0;

    for (const [name, g] of park.groups) {
      const map = tex[name];
      if (!map) throw new Error("Missing texture: " + name);
      const m = material(map, { cut: CUT.has(name), blend: BLEND.has(name), decal: DECALS.has(name) || name.startsWith("poster") || name === "mural", double: DOUBLE.has(name), warp: name === "mural" || name === "sign" ? 0 : 0.45 });
      const mesh = toMesh(g, bakeGroup(park.col, g), m);
      mesh.renderOrder = BLEND.has(name) ? 3 : DECALS.has(name) ? 1 : 0;
      this.scene.add(mesh);
    }

    this.backdrop();
    this.speakers();
    this.pickups();
    this.shadow();
    this.particles = new Particles(this.scene);
  }

  backdrop() {
    const N = 24, R = 150, pos = [], uv = [], col = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      pos.push(Math.sin(a) * R, -14, Math.cos(a) * R, Math.sin(a) * R, 92, Math.cos(a) * R);
      uv.push((i / N) * 2, 0, (i / N) * 2, 1);
      col.push(1, 1, 1, 1, 1, 1);
      if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
    }
    const sky = new Mesh(geometry(pos, uv, col, idx), material(pixelTexture(skyCanvas()), { nofog: true, warp: 0, double: true, depthWrite: false }));
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    this.sky = sky;
    this.scene.add(sky);
    const lid = new Mesh(geometry([-R, 91, -R, R, 91, -R, R, 91, R, -R, 91, R], [0, 0, 1, 0, 1, 1, 0, 1], new Array(12).fill(1), [0, 1, 2, 0, 2, 3]), material(pixelTexture(solid("#98aca8")), { nofog: true, warp: 0, double: true, depthWrite: false }));
    lid.renderOrder = -11;
    this.lid = lid;
    this.scene.add(lid);

    /* Gravel past the fence, a neighbour's shed either side, and conifers. */
    const gp = [], gu = [], gc = [], gi = [];
    const slab = (x0, z0, x1, z1) => { const b = gp.length / 3; gp.push(x0, -0.05, z1, x1, -0.05, z1, x1, -0.05, z0, x0, -0.05, z0); gu.push(x0 / 6, z1 / 6, x1 / 6, z1 / 6, x1 / 6, z0 / 6, x0 / 6, z0 / 6); for (let i = 0; i < 4; i++) gc.push(0.78, 0.84, 0.76); gi.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    for (let z = -60; z < 70; z += 13) for (let k = 0; k < 4; k++) { slab(27 + k * 14, z, 41 + k * 14, z + 13); slab(-41 - k * 14, z, -27 - k * 14, z + 13); }
    this.scene.add(new Mesh(geometry(gp, gu, gc, gi), material(this.tex.asphalt, {})));

    const trees = [0, 1, 2].map((i) => material(pixelTexture(treeCanvas(40 + i), { clamp: true }), { cut: true, double: true, warp: 0 }));
    const quads = [[], [], []];
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 64; i++) {
      const side = i % 2 ? 1 : -1, h = 8 + rnd() * 8;
      quads[i % 3].push([side * (32 + rnd() * 22), -36 + rnd() * 86, h, side]);
    }
    for (let i = 0; i < 26; i++) quads[i % 3].push([-34 + i * 2.8 + rnd() * 2, 40 + rnd() * 12, 11 + rnd() * 8, 0]);
    quads.forEach((list, k) => {
      const p = [], u = [], c = [], ix = [];
      for (const [x, z, h, side] of list) {
        const w = h * 0.5, b = p.length / 3;
        if (side) p.push(x, -0.2, z - w / 2, x, -0.2, z + w / 2, x, h, z + w / 2, x, h, z - w / 2);
        else p.push(x - w / 2, -0.2, z, x + w / 2, -0.2, z, x + w / 2, h, z, x - w / 2, h, z);
        u.push(0, 0, 1, 0, 1, 1, 0, 1);
        const v = 0.8 + rnd() * 0.25;
        for (let i = 0; i < 4; i++) c.push(v, v, v);
        ix.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
      this.scene.add(new Mesh(geometry(p, u, c, ix), trees[k]));
    });
  }

  speakers() {
    const m = material(this.tex.cone, { cut: true, warp: 0 });
    this.cones = this.park.speakers.map((s) => {
      const q = new Mesh(quadGeo(1.3, 1.3, 0.92), m);
      q.position.set(s.x, s.y, s.z - 0.03);
      q.rotation.y = Math.PI;
      this.scene.add(q);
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
      this.scene.add(m);
      return m;
    });
    this.press = mk(disc("#d9b65c", "#e6e2d0", "#b9b5a4"), 1.35);
    this.press.position.copy(this.park.testPressing);
    this.press.userData.y = this.park.testPressing.y;
    this.scene.add(this.press);
  }

  shadow() {
    const [c, x] = canvas(32, 32);
    x.fillStyle = "#101514"; x.beginPath(); x.ellipse(16, 16, 10, 15, 0, 0, 7); x.fill();
    this.blobMat = material(pixelTexture(c, { clamp: true }), { blend: true, decal: true, warp: 0, alpha: 0.5 });
    this.blob = new Mesh(geometry([-0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, -0.5], [0, 0, 1, 0, 1, 1, 0, 1], new Array(12).fill(1), [0, 1, 2, 0, 2, 3]), this.blobMat);
    this.blob.renderOrder = 4;
    this.scene.add(this.blob);
  }

  /* Drop a flat shadow under a point: it is how you judge a landing. */
  placeShadow(p, f) {
    const h = this.park.col.ray(p.x, p.y + 0.5, p.z, 0, -1, 0, 14);
    this.blob.visible = !!h;
    if (!h) return 0;
    const n = new Vector3(h.nx, h.ny, h.nz), z = new Vector3(f.x, 0, f.z);
    const height = Math.max(0, p.y - h.y);
    if (z.lengthSq() < 0.01) z.set(0, 0, 1);
    z.addScaledVector(n, -z.dot(n)).normalize();
    const x = new Vector3().crossVectors(n, z);
    const s = Math.max(0.55, 1 - height * 0.09);
    this.blob.matrixAutoUpdate = false;
    this.blob.matrix.makeBasis(x.multiplyScalar(0.72 * s), n, z.multiplyScalar(1.15 * s));
    this.blob.matrix.setPosition(h.x + n.x * 0.02, h.y + n.y * 0.02, h.z + n.z * 0.02);
    this.blobMat.uniforms.uAlpha.value = Math.max(0.2, 0.55 - height * 0.05);
    return height;
  }

  update(dt, time, camera, level) {
    this.sky.position.set(camera.position.x, 0, camera.position.z);
    this.lid.position.set(camera.position.x, 0, camera.position.z);
    this.level += (level - this.level) * Math.min(1, dt * 22);
    this.cones.forEach((c, i) => {
      const k = 1 + this.level * (i < 3 ? 0.13 : 0.08) * (0.8 + 0.2 * Math.sin(time * 41 + i));
      c.scale.set(k, k, 1);
      c.position.z = this.park.speakers[i].z - 0.03 - this.level * 0.09;
    });
    for (const m of [...this.records, this.press]) {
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
