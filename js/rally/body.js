/* DUSTOUT — what the car looks like: a square hatchback from when the rules let them, on
   gravel tyres, with a lamp pod and a wing. It wears the label. Nose is -z, like everything here. */
import * as THREE from "../vendor/three.module.min.js";
import { C, K, box, flat, paint, merge, lambert } from "../washout/kit.js";
import { clamp } from "./car.js";

const PAPER = C(0xf0ecdf), INK = C(0x171b1c), RUST = C(0xd8562b), STRAW = C(0xe8b93a), TEAL = C(0x1f7f86), GLASS = C(0x2b3a40), GREY = C(0x4a5052);
export const LIVERY = { rally: [PAPER, RUST, STRAW, TEAL], drift: [C(0x1b2326), RUST, STRAW, PAPER], ghost: [C(0x9fd8dc), C(0x9fd8dc), C(0x9fd8dc), C(0x9fd8dc)] };
/* a side view, pulled out to a width at every corner. pts: [z, y, half width] going round */
function hull(pts, col) {
  const v = [], n = pts.length, tri = (a, b, c) => v.push(...a, ...b, ...c), R = pts.map(([z, y, w]) => [w, y, z]), L = pts.map(([z, y, w]) => [-w, y, z]);
  for (let i = 1; i < n - 1; i++) { tri(R[0], R[i], R[i + 1]); tri(L[0], L[i + 1], L[i]); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(R[i], L[i], L[j]); tri(R[i], L[j], R[j]); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return paint(g, typeof col === "function" ? col : flat(col));
}
const pane = (q, col) => { const g = new THREE.BufferGeometry(), [a, b, c, d] = q; g.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d, ...a, ...c, ...b, ...a, ...d, ...c], 3)); g.computeVertexNormals(); return paint(g, flat(col)); };
const cyl = (r, h, n, col, x, y, z, ax) => { const g = new THREE.CylinderGeometry(r, r, h, n); if (ax === "x") g.rotateZ(Math.PI / 2); if (ax === "z") g.rotateX(Math.PI / 2); g.translate(x, y, z); return paint(g, flat(col)); };

function shell([body, a, b, c], o = {}) {
  const p = [], bx = (w, h, d, x, y, z, q) => p.push(box(w, h, d, x, y, z, flat(q)));
  // the tub: nose at -2, tail at 1.95. The stripes go right round, so the top one paints the bonnet
  p.push(hull([[1.95, 0.34, 0.8], [1.98, 0.62, 0.84], [1.93, 0.92, 0.8], [1.5, 0.98, 0.8], [-0.95, 0.95, 0.81], [-1.9, 0.8, 0.77], [-2.04, 0.68, 0.78], [-2.06, 0.36, 0.76], [-1.7, 0.24, 0.78], [1.6, 0.24, 0.8]], body));
  p.push(hull([[1.72, 0.96, 0.75], [1.05, 1.36, 0.6], [-0.2, 1.38, 0.6], [-0.95, 0.94, 0.74]], body)); // cabin
  for (const [y, h, q] of [[0.56, 0.1, a], [0.67, 0.075, b], [0.75, 0.06, c]]) { p.push(hull([[1.965, y - h / 2, 0.852], [1.965, y + h / 2, 0.852], [-2.0, y + h / 2 - 0.05, 0.795], [-2.0, y - h / 2 - 0.05, 0.795]], q)); }
  bx(1.24, 0.05, 1.24, 0, 1.395, 0.42, a); bx(0.42, 0.13, 0.3, 0, 1.45, -0.02, INK); bx(0.36, 0.07, 0.05, 0, 1.45, -0.18, GREY); // roof, and the scoop that feeds two people air
  // glass
  p.push(pane([[-0.68, 0.98, -0.945], [0.68, 0.98, -0.945], [0.55, 1.345, -0.262], [-0.55, 1.345, -0.262]], GLASS), pane([[0.66, 0.99, 1.755], [-0.66, 0.99, 1.755], [-0.53, 1.33, 1.16], [0.53, 1.33, 1.16]], GLASS));
  for (const e of [-1, 1]) { const w = (y) => e * (0.755 - ((y - 0.94) / 0.44) * 0.15 + 0.006); p.push(pane([[w(1), 1, -0.72], [w(1), 1, 0.28], [w(1.32), 1.32, 0.28], [w(1.32), 1.32, -0.2]], GLASS), pane([[w(1), 1, 0.4], [w(1), 1, 1.45], [w(1.32), 1.32, 1.02], [w(1.32), 1.32, 0.4]], GLASS)); }
  // arches out past everything
  for (const e of [-1, 1]) for (const z of [-1.27, 1.27]) {
    for (let k = 0; k < 7; k++) { const t = -0.32 + (k / 6) * (Math.PI + 0.64), g = box(0.2, 0.1, 0.27, 0, 0, 0, flat(body)); g.rotateX(Math.PI / 2 - t); g.translate(e * 0.855, 0.36 + Math.sin(t) * 0.45, z + Math.cos(t) * 0.45); p.push(g); }
    bx(0.2, 0.4, 0.66, e * 0.76, 0.5, z, INK); if (z > 0) bx(0.3, 0.36, 0.03, e * 0.82, 0.32, z + 0.52, a); else bx(0.26, 0.28, 0.03, e * 0.8, 0.32, z + 0.5, a);
  }
  // nose and tail
  bx(1.5, 0.2, 0.12, 0, 0.4, -2.04, INK); bx(1.3, 0.13, 0.05, 0, 0.66, -2.06, INK); bx(1.56, 0.2, 0.1, 0, 0.42, 1.98, INK); p.push(hull([[-1.05, 0.965, 0.36], [-1.78, 0.85, 0.36], [-1.78, 0.78, 0.36], [-1.05, 0.88, 0.36]], INK));
  for (const e of [-1, 1]) { bx(0.28, 0.15, 0.04, e * 0.58, 0.66, -2.075, C(0xfff6d8)); bx(0.05, 0.34, 0.24, e * 0.7, 1.16, 1.82, a); bx(0.09, 0.1, 0.14, e * 0.86, 1.02, -0.66, body); }
  bx(1.5, 0.05, 0.36, 0, 1.35, 1.84, a); bx(1.5, 0.05, 0.03, 0, 1.39, 2.02, INK);
  if (o.lamps !== false) { bx(1.12, 0.05, 0.1, 0, 0.72, -2.1, INK); for (const x of [-0.45, -0.15, 0.15, 0.45]) { p.push(cyl(0.135, 0.12, 9, INK, x, 0.86, -2.02, "z"), cyl(0.115, 0.03, 9, C(0xfff4c8), x, 0.86, -2.09, "z")); } }
  p.push(cyl(0.05, 0.2, 7, GREY, -0.5, 0.3, 2.02, "z")); bx(0.02, 0.5, 0.02, 0.4, 1.62, 0.9, INK);
  return p;
}
function wheel(rim) {
  const p = [cyl(0.335, 0.24, 14, C(0x202322), 0, 0, 0, "x"), cyl(0.215, 0.25, 10, rim, 0, 0, 0, "x"), cyl(0.07, 0.262, 6, INK, 0, 0, 0, "x")];
  for (let i = 0; i < 4; i++) { const g = box(0.256, 0.07, 0.4, 0, 0, 0, flat(C(0x33383a))); g.rotateX((i * Math.PI) / 4); p.push(g); } return merge(p);
}
/* the bits you read: number, name, plate */
function decals(num) {
  const cv = document.createElement("canvas"); cv.width = 256; cv.height = 128; const c = cv.getContext("2d");
  c.fillStyle = "#f7f3e6"; c.beginPath(); c.arc(64, 64, 58, 0, 7); c.fill(); c.lineWidth = 6; c.strokeStyle = "#171b1c"; c.stroke(); c.fillStyle = "#171b1c"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = '104px "Jersey 10", monospace'; c.fillText(num, 64, 68);
  c.fillStyle = "#171b1c"; c.fillRect(128, 0, 128, 40); c.fillStyle = "#e8b93a"; c.font = '38px "Jersey 10", monospace'; c.fillText("CLUB COPY", 192, 23, 122);
  c.fillStyle = "#e7e7dc"; c.fillRect(128, 44, 128, 36); c.fillStyle = "#1f3f7a"; c.font = '36px "Jersey 10", monospace'; c.fillText("DUSTOUT", 192, 64, 120);
  c.fillStyle = "#d8562b"; c.fillRect(128, 84, 128, 44); c.fillStyle = "#f7f3e6"; c.font = '42px "Jersey 10", monospace'; c.fillText("VICTORIA", 192, 108, 122);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; const P = [], U = [], N = [];
  const q = (a, b, d, e, [u0, v0, u1, v1], n) => { const V = [a, b, d, a, d, e], T = [[u0, v0], [u1, v0], [u1, v1], [u0, v0], [u1, v1], [u0, v1]]; V.forEach((x, i) => { P.push(...x); U.push(T[i][0], T[i][1]); N.push(...n); }); };
  const R = [0, 0, 0.5, 1], B = [0.5, 0.69, 1, 1], L = [0.5, 0.375, 1, 0.655], M = [0.5, 0, 1, 0.34];
  q([0.835, 0.42, 0.34], [0.835, 0.42, -0.34], [0.825, 0.9, -0.34], [0.825, 0.9, 0.34], R, [1, 0, 0]); q([-0.835, 0.42, -0.34], [-0.835, 0.42, 0.34], [-0.825, 0.9, 0.34], [-0.825, 0.9, -0.34], R, [-1, 0, 0]);
  q([-0.35, 1.425, 0.72], [0.35, 1.425, 0.72], [0.35, 1.425, 0.14], [-0.35, 1.425, 0.14], [0.02, 0.05, 0.48, 0.95], [0, 1, 0]); // on the roof, the right way up from behind
  q([-0.56, 1.24, 1.335], [0.56, 1.24, 1.335], [0.525, 1.335, 1.165], [-0.525, 1.335, 1.165], B, [0, 0.5, 1]); q([-0.26, 0.5, 2.04], [0.26, 0.5, 2.04], [0.26, 0.63, 2.04], [-0.26, 0.63, 2.04], L, [0, 0, 1]);
  q([-0.72, 1.3, 2.045], [0.72, 1.3, 2.045], [0.72, 1.42, 2.045], [-0.72, 1.42, 2.045], M, [0, 0, 1]); q([0.55, 1.23, -0.485], [-0.55, 1.23, -0.485], [-0.545, 1.34, -0.28], [0.545, 1.34, -0.28], B, [0, 0.5, -1]);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }));
}

export class Body {
  constructor(scene, o = {}) {
    this.root = new THREE.Group(); this.tub = new THREE.Group(); this.root.add(this.tub); scene.add(this.root); this.ghost = !!o.ghost;
    this.mat = lambert(this.ghost ? { transparent: true, opacity: 0.32, depthWrite: false } : {});
    this.sh = {}; for (const k of this.ghost ? ["ghost"] : ["rally", "drift"]) { const m = new THREE.Mesh(merge(shell(LIVERY[k], { lamps: k !== "drift" })), this.mat); m.visible = false; this.tub.add(m); this.sh[k] = m; }
    if (!this.ghost) this.tub.add((this.dec = decals("98")));
    this.wh = [0, 1, 2, 3].map(() => { const g = new THREE.Group(), m = new THREE.Mesh(wheel(this.ghost ? LIVERY.ghost[0] : PAPER), this.mat); g.add(m); g.w = m; this.root.add(g); return g; });
    this.stop = new THREE.MeshBasicMaterial({ color: 0x4a1512 }); this.tail = new THREE.Mesh(merge([box(0.32, 0.17, 0.03, 0.58, 0.72, 2.0, flat(K.W)), box(0.32, 0.17, 0.03, -0.58, 0.72, 2.0, flat(K.W))]), this.stop); if (!this.ghost) this.tub.add(this.tail);
    // a fire out of the pipe when you lift
    this.fire = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.5, 5), new THREE.MeshBasicMaterial({ color: 0xffc04a, fog: false })); this.fire.geometry.rotateX(Math.PI / 2); this.fire.position.set(-0.5, 0.3, 2.35); this.fire.visible = false; this.tub.add(this.fire); this.pop = 0;
    // the shadow under it does more for the picture than the car does
    const s = new THREE.PlaneGeometry(2.1, 4.5); s.rotateX(-Math.PI / 2); this.shade = new THREE.Mesh(s, new THREE.MeshBasicMaterial({ color: 0x0a0d0c, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); this.shade.renderOrder = 2; if (!this.ghost) scene.add(this.shade);
    this.turn = 0; this.lean = this.dive = 0; this.use(this.ghost ? "ghost" : "rally");
  }
  use(k) { for (const n in this.sh) this.sh[n].visible = n === k; }
  show(v) { this.root.visible = v; this.shade.visible = v && !this.ghost; }
  /* put it where the physics says, and lean on it a bit */
  pose(c, dt, brake) {
    const r = this.root, sl = Math.atan(c.slope || 0), hs = Math.atan(((c.w[1].h + c.w[3].h) - (c.w[0].h + c.w[2].h)) / 3.12); r.position.set(c.x, c.y - 0.39, -c.d); r.rotation.set(0, -c.ph, 0, "YXZ");
    // the springs do the work; the picture is small, so it is drawn a little larger than life
    const air = !c.down, k = Math.min(1, dt * 14), dive = clamp(air ? c.p : sl + (c.p - sl) * 1.9, -0.7, 0.7), lean = clamp(air ? -c.q : hs + (-c.q - hs) * 1.75, -0.6, 0.6); this.dive += (dive - this.dive) * k; this.lean += (lean - this.lean) * k;
    this.tub.rotation.set(this.dive, 0, this.lean, "YXZ"); this.tub.position.y = Math.max(-0.1, Math.min(0.12, 0.11 - (c.w[0].c + c.w[1].c + c.w[2].c + c.w[3].c) / 4)) * 0.35;
    this.turn -= (c.lock ? 0 : c.vf + c.spin * 9 * (c.setup === "drift" ? 1.4 : 1)) * dt / 0.335;
    c.w.forEach((w, i) => { const g = this.wh[i], fx = i < 2 ? 1.27 : -1.27, rx = i & 1 ? 0.82 : -0.82, y = Math.max(-0.2, Math.min(0.2, w.h - (c.y - 0.39))) * (air ? 0 : 1) - (air ? 0.12 : 0); g.position.set(rx, 0.335 + clamp(y, -0.18, 0.18), -fx); g.rotation.set(0, i < 2 ? -c.st : 0, 0); g.w.rotation.x = i < 2 && c.setup === "drift" ? this.turn * 0.8 : this.turn; });
    if (this.ghost) return; this.stop.color.setHex(brake ? 0xff3a22 : 0x5a1a14); this.pop = Math.max(0, this.pop - dt); this.fire.visible = this.pop > 0; if (this.pop > 0) this.fire.scale.setScalar(0.6 + Math.random());
    const h = (c.w[0].h + c.w[1].h + c.w[2].h + c.w[3].h) / 4, up = Math.max(0, c.y - 0.39 - h); this.shade.position.set(c.x, h + 0.05, -c.d); this.shade.rotation.set(sl, -c.ph, hs, "YXZ"); this.shade.scale.setScalar(1 + up * 0.18); this.shade.material.opacity = 0.42 / (1 + up);
  }
}
