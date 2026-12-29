/* WHITEOUT — the parking lot. Low-poly island rigs, nose along +x, sitting on y = 0.
   Shapes are our own reading of each kind of truck: no badges, no plates. */
import * as THREE from "../vendor/three.module.min.js";
import { box, paint, flat } from "./world.js";

const C = (h) => new THREE.Color(h);
const SNOW = C(0xffffff), SHADE = C(0xa9bcc8), GLASS = C(0x1a252a), LIT = C(0xffc766), BLACK = C(0x15191a), STEEL = C(0x8d989b), CHROME = C(0xc3cccd), RUST = C(0x7d4526), LAMP = C(0xe8e2c8), TAIL = C(0xa32a1f), WOOD = C(0x7a5a3a), UNDER = C(0x7f929e);

/* A side view cut out of card and pulled to width. */
function prof(pts, w, col) {
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  g.translate(0, 0, -w / 2);
  return paint(g, typeof col === "function" ? col : flat(col));
}
/* Glass laid on a sloping edge of that side view, from a to b. */
function pane(a, b, w, col) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = (dy / l) * 0.035, ny = (-dx / l) * 0.035;
  const P = [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny]], h = w / 2, g = new THREE.BufferGeometry(), v = [];
  for (const s of [1, -1]) { const A = [P[0][0] - (s < 0 ? nx * 2 : 0), P[0][1] - (s < 0 ? ny * 2 : 0)], B = [P[1][0] - (s < 0 ? nx * 2 : 0), P[1][1] - (s < 0 ? ny * 2 : 0)], q = [[...A, h * s], [...A, -h * s], [...B, -h * s], [...A, h * s], [...B, -h * s], [...B, h * s]]; for (const e of q) v.push(...e); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  return paint(g, flat(col));
}
const snow = (x0, x1, y, w, h = 0.36) => prof([[x0, y - 0.02], [x1, y - 0.02], [x1 - 0.1, y + h * 0.7], [x1 - 0.4, y + h], [x0 + 0.35, y + h * 0.94], [x0 + 0.06, y + h * 0.6]], w, (t, x, yy) => t.copy(yy > y + h * 0.45 ? SNOW : SHADE));

/* Collects the parts of one rig: lit things go in their own pile so they glow at dusk. */
class Rig {
  constructor(R) { this.p = []; this.g = []; this.R = R; }
  add(...a) { this.p.push(...a); return this; }
  body(pts, w, col) { this.w = w; return this.add(prof(pts, w, col)); }
  /* side windows, both sides at once, sills and all */
  glass(list, lit) { for (const q of list) (lit ? this.g : this.p).push(prof(q, this.w + 0.05, lit ? LIT : GLASS)); return this; }
  stripe(x0, x1, y, h, col) { return this.add(box(x1 - x0, h, this.w + 0.03, (x0 + x1) / 2, y, 0, flat(col))); }
  wheels(xs, r = 0.37) {
    for (const x of xs) for (const s of [1, -1]) {
      const g = new THREE.CylinderGeometry(r, r, 0.26, 9); g.rotateX(Math.PI / 2); g.translate(x, r, s * (this.w / 2 - 0.09));
      const h = new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.28, 7); h.rotateX(Math.PI / 2); h.translate(x, r, s * (this.w / 2 - 0.08));
      this.add(paint(g, flat(BLACK)), paint(h, flat(STEEL)));
    }
    return this;
  }
  /* front and back: bumpers, grille, lamps */
  ends(f, b, y, col = STEEL, lampY = y + 0.32) {
    const w = this.w, l = w / 2 - 0.24;
    this.add(box(0.16, 0.2, w + 0.04, f + 0.05, y, 0, flat(col)), box(0.16, 0.2, w + 0.04, b - 0.05, y, 0, flat(col)), box(0.05, 0.26, w * 0.52, f + 0.02, lampY, 0, flat(BLACK)));
    for (const s of [1, -1]) this.add(box(0.06, 0.2, 0.24, f + 0.03, lampY, l * s, flat(LAMP)), box(0.06, 0.3, 0.14, b - 0.02, lampY + 0.12, (l + 0.12) * s, flat(TAIL)));
    return this;
  }
  rust(x0, x1, y, n) { for (let i = 0; i < n; i++) { const l = 0.18 + this.R() * 0.5; this.add(box(l, 0.09 + this.R() * 0.16, this.w + 0.035, x0 + (x1 - x0) * this.R(), y + this.R() * 0.14, 0, flat(RUST))); } return this; }
  /* bars, a couple of boards, whatever else came along */
  rack(x0, x1, y, load = true) {
    const w = this.w * 0.86;
    for (const x of [x0 + 0.2, (x0 + x1) / 2, x1 - 0.2]) this.add(box(0.06, 0.06, w, x, y + 0.1, 0, flat(BLACK)));
    for (const s of [1, -1]) this.add(box(x1 - x0, 0.05, 0.05, (x0 + x1) / 2, y + 0.16, (w / 2) * s, flat(BLACK)));
    if (!load) return this;
    const cols = [0xc9512f, 0x2f7f8a, 0xdcb24a, 0x7b4f9a, 0x4f8a4c];
    for (let i = 0, z = -w / 2 + 0.22; i < 3; i++, z += 0.36) if (this.R() < 0.7) this.add(box(1.55, 0.05, 0.27, (x0 + x1) / 2 - 0.3 + this.R() * 0.4, y + 0.2, z, flat(C(cols[(this.R() * 5) | 0]))));
    if (this.R() < 0.5) this.add(box(0.8, 0.32, 0.5, x0 + 0.55, y + 0.3, w / 2 - 0.3, flat(BLACK)));
    return this;
  }
  spare(x, y) { const g = new THREE.CylinderGeometry(0.36, 0.36, 0.22, 9); g.rotateZ(Math.PI / 2); g.translate(x - 0.13, y, 0); return this.add(paint(g, flat(BLACK))); }
  ladder(x, y0, y1, z) { for (const s of [-0.17, 0.17]) this.add(box(0.05, y1 - y0, 0.05, x - 0.09, (y0 + y1) / 2, z + s, flat(CHROME))); for (let y = y0 + 0.2; y < y1; y += 0.32) this.add(box(0.05, 0.04, 0.34, x - 0.09, y, z, flat(CHROME))); return this; }
  pipe(x, y, z) { this.smoke = [x, y + 0.75, z]; return this.add(box(0.13, 0.8, 0.13, x, y + 0.36, z, flat(BLACK)), box(0.24, 0.07, 0.24, x, y + 0.8, z, flat(STEEL))); }
  snow(...a) { return this.add(snow(...a)); }
}
const pick = (R, a) => C(a[(R() * a.length) | 0]);

/* --- the rigs: L long, W wide, H to the top of the snow ------------------------------------------- */
const KINDS = {
  // tall, narrow, cab over the wheels, right-hand drive and proud of it
  delica(R, live) {
    const r = new Rig(R), col = pick(R, [0x2f5a4a, 0x8a9396, 0x28496b, 0x7a2f33]), low = C(0xb9b39f);
    r.body([[-2.15, 0.5], [2.1, 0.5], [2.2, 0.75], [2.12, 1.12], [1.62, 1.98], [1.4, 2.06], [-2.02, 2.06], [-2.18, 1.9]], 1.68, col);
    r.stripe(-2.12, 2.16, 0.68, 0.32, low).stripe(-2.1, 2.1, 0.98, 0.05, C(0xd98a3a));
    r.glass([[[1.02, 1.22], [1.92, 1.22], [1.5, 1.86], [1.02, 1.86]]]).glass([[[-0.55, 1.22], [0.88, 1.22], [0.88, 1.86], [-0.55, 1.86]], [[-1.98, 1.22], [-0.7, 1.22], [-0.7, 1.86], [-1.94, 1.86]]], live);
    r.add(pane([2.08, 1.2], [1.66, 1.92], 1.46, GLASS), pane([-2.03, 1.94], [-2.18, 1.26], 1.36, GLASS));
    r.wheels([1.32, -1.3], 0.38).ends(2.18, -2.2, 0.56, BLACK, 0.86).spare(-2.24, 1.05);
    // bull bar and spots
    for (const s of [0.42, -0.42]) r.add(box(0.07, 0.72, 0.07, 2.42, 0.8, s, flat(CHROME)), box(0.12, 0.18, 0.2, 2.44, 1.2, s, flat(LAMP)));
    r.add(box(0.07, 0.07, 1.3, 2.42, 1.1, 0, flat(CHROME)), box(0.07, 0.07, 1.4, 2.42, 0.72, 0, flat(CHROME)));
    r.rack(-1.7, 1.1, 2.06).snow(-2.0, 1.35, 2.2, 1.5, 0.3);
    return Object.assign(r, { L: 4.9, H: 2.45 });
  },
  // half-ton with a slide-in on the back, brown stripes, permanent lean
  camper(R, live) {
    const r = new Rig(R), col = pick(R, [0x7c3d2a, 0x3c5870, 0x8f7a4e, 0x47553f]), W = 1.98;
    r.body([[-2.85, 0.62], [2.75, 0.62], [2.8, 1.22], [1.35, 1.3], [0.85, 1.92], [-0.35, 1.96], [-0.5, 1.28], [-2.85, 1.24]], W, col);
    r.stripe(-2.8, 2.76, 0.94, 0.22, C(0xd8cfb5));
    r.glass([[[-0.2, 1.3], [1.2, 1.3], [0.8, 1.8], [-0.16, 1.84]]]);
    r.add(pane([1.36, 1.32], [0.9, 1.88], 1.7, GLASS));
    r.wheels([1.85, -1.55], 0.41).ends(2.8, -2.88, 0.66, CHROME, 1.0).rust(-2.6, 2.5, 0.7, 6);
    // the box: over the cab at the front, over the tailgate at the back
    const cream = C(0xd9d2bd), Wb = 2.16; r.w = Wb;
    r.add(prof([[-3.15, 1.3], [-0.42, 1.3], [-0.42, 2.02], [1.2, 2.06], [1.42, 2.4], [1.1, 2.98], [-3.05, 3.02], [-3.15, 2.9]], Wb, cream));
    r.stripe(-3.13, 1.3, 2.14, 0.13, C(0x7a4a26)).stripe(-3.13, 1.35, 2.3, 0.1, C(0xcf7a2c)).stripe(-3.13, 1.38, 2.43, 0.07, C(0xe3b24c));
    r.glass([[[-2.5, 1.62], [-1.5, 1.62], [-1.5, 2.02], [-2.5, 2.02]], [[0.0, 2.52], [0.8, 2.52], [0.8, 2.84], [0.0, 2.84]], [[-1.2, 2.52], [-0.6, 2.52], [-0.6, 2.84], [-1.2, 2.84]]], live);
    r.add(box(0.05, 1.45, 0.66, -3.17, 2.1, 0.2, flat(C(0xc2b999)))); r.ladder(-3.15, 1.5, 3.05, -0.66);
    r.pipe(-2.2, 3.02, 0.6).snow(-3.05, 1.15, 3.0, Wb * 0.95, 0.42).snow(1.5, 2.72, 1.26, 1.7, 0.26);
    return Object.assign(r, { L: 6.1, W: Wb, H: 3.4 });
  },
  // retired from the district, lives here till April
  bus(R, live) {
    const r = new Rig(R), W = 2.42, y0 = C(0xd59a2c), teal = C(0x2f6f6c);
    r.body([[-5.2, 0.62], [3.7, 0.62], [3.7, 1.55], [3.35, 2.72], [3.0, 2.9], [-4.95, 2.9], [-5.2, 2.65]], W, y0);
    r.add(prof([[3.6, 0.62], [5.1, 0.62], [5.15, 1.36], [4.9, 1.52], [3.6, 1.6]], 1.9, y0));
    r.stripe(-5.18, 3.66, 1.0, 0.6, teal).stripe(-5.18, 3.68, 1.42, 0.06, BLACK).stripe(-5.18, 3.4, 2.62, 0.05, BLACK);
    const ws = []; for (let x = -4.8; x < 2.6; x += 0.92) ws.push([[x, 1.62], [x + 0.74, 1.62], [x + 0.74, 2.42], [x, 2.42]]);
    r.glass(ws.filter((q, i) => i % 3 !== 1)).glass(ws.filter((q, i) => i % 3 === 1), live);
    r.add(pane([3.7, 1.64], [3.38, 2.62], 2.1, GLASS), box(0.05, 1.5, 0.8, -5.22, 1.75, 0, flat(C(0xb5822a))), box(0.06, 0.6, 0.6, -5.25, 2.1, 0, flat(GLASS)));
    r.wheels([4.25, -3.0], 0.5).ends(5.14, -5.22, 0.66, BLACK, 1.12).rust(-5, 3.4, 0.68, 9);
    for (const s of [1, -1]) r.add(box(0.1, 0.16, 0.22, 3.2, 2.86, 0.85 * s, flat(TAIL)));
    r.pipe(-1.4, 2.9, 0.7).add(box(0.9, 0.7, 0.9, -4.2, 3.2, -0.5, flat(WOOD))).rack(-3.4, -1.9, 2.92);
    r.snow(-3.4, 3.1, 2.88, W * 0.92, 0.46).snow(3.75, 5.05, 1.5, 1.7, 0.3);
    return Object.assign(r, { L: 10.4, H: 3.4 });
  },
  // the plumber's old van: one door a different white
  cargo(R) {
    const r = new Rig(R), col = pick(R, [0xd6d8d2, 0xc9c5b4, 0x3f4f5c]), W = 2.0;
    r.body([[-2.8, 0.55], [2.65, 0.55], [2.7, 1.1], [1.95, 1.26], [1.32, 2.02], [1.05, 2.12], [-2.65, 2.12], [-2.8, 1.95]], W, col);
    r.glass([[[0.72, 1.24], [1.78, 1.24], [1.24, 1.88], [0.72, 1.88]]]);
    r.add(box(0.95, 1.3, W + 0.02, -0.2, 1.2, 0, flat(col.clone().multiplyScalar(0.86))), pane([1.94, 1.3], [1.36, 1.98], 1.76, GLASS), pane([-2.72, 1.98], [-2.82, 1.36], 1.5, GLASS));
    r.wheels([1.75, -1.6], 0.38).ends(2.72, -2.83, 0.6, STEEL, 0.94).rust(-2.6, 2.4, 0.6, 7).ladder(-2.8, 0.9, 2.15, 0.7);
    r.rack(-2.4, 0.8, 2.12, R() < 0.6).snow(-2.65, 1.1, 2.2, W * 0.9, 0.38).snow(1.95, 2.6, 1.18, 1.6, 0.2);
    return Object.assign(r, { L: 5.6, H: 2.55 });
  },
  // two-door 4x4 held together with stickers
  suv(R) {
    const r = new Rig(R), col = pick(R, [0x6d2b2b, 0x4c5b3e, 0xa58f5e, 0x39506a]), W = 1.74, top = C(0xc7c2b0);
    r.body([[-2.1, 0.62], [2.15, 0.62], [2.2, 1.18], [1.0, 1.26], [0.55, 1.88], [-2.0, 1.92], [-2.15, 1.24]], W, col);
    r.add(prof([[-2.06, 1.66], [0.66, 1.66], [0.5, 1.93], [-1.98, 1.96]], W + 0.02, top));
    r.glass([[[-0.35, 1.26], [0.86, 1.26], [0.52, 1.72], [-0.35, 1.74]], [[-1.85, 1.28], [-0.5, 1.28], [-0.5, 1.74], [-1.85, 1.74]]]);
    // somebody else's front fender
    r.add(box(0.8, 0.5, W + 0.03, 1.5, 0.95, 0, flat(pick(R, [0x8c8f8d, 0xb48a3c, 0x23282a]))), pane([1.02, 1.3], [0.6, 1.84], 1.5, GLASS));
    r.stripe(-2.08, 0.9, 1.05, 0.08, C(0xcf8a3a)).wheels([1.35, -1.3], 0.45).ends(2.2, -2.18, 0.7, BLACK, 1.0).rust(-2, 1.9, 0.68, 7).spare(-2.18, 1.15);
    r.rack(-1.7, 0.3, 1.94).snow(-1.95, 0.5, 2.06, W * 0.9, 0.3).snow(1.05, 2.1, 1.22, 1.5, 0.24);
    return Object.assign(r, { L: 4.6, H: 2.35 });
  },
  // bench seat, three-on-the-tree, a bed full of storm
  pickup(R) {
    const r = new Rig(R), col = pick(R, [0x3b6a78, 0x9a4b2e, 0xc2b27e, 0x5c6b52, 0x7b8285]), W = 1.92, canopy = R() < 0.45;
    r.body([[-2.6, 0.6], [2.5, 0.6], [2.56, 1.18], [1.15, 1.26], [0.72, 1.86], [-0.42, 1.88], [-0.55, 1.22], [-2.6, 1.2]], W, col);
    r.stripe(-2.56, 2.5, 0.9, 0.2, R() < 0.5 ? C(0xd8d2bf) : col.clone().multiplyScalar(0.7));
    r.glass([[[-0.28, 1.28], [1.0, 1.28], [0.66, 1.74], [-0.24, 1.76]]]);
    r.add(pane([1.17, 1.3], [0.77, 1.82], 1.66, GLASS), pane([-0.46, 1.8], [-0.56, 1.3], 1.5, GLASS));
    r.wheels([1.7, -1.6], 0.42).ends(2.55, -2.63, 0.66, CHROME, 0.98).rust(-2.5, 2.3, 0.66, 8);
    if (canopy) { r.add(prof([[-2.58, 1.2], [-0.56, 1.2], [-0.62, 1.84], [-2.4, 1.86]], W * 0.97, C(0xd3cfbf))); r.w = W * 0.97; r.glass([[[-2.2, 1.36], [-0.85, 1.36], [-0.85, 1.68], [-2.15, 1.68]]]); r.snow(-2.4, 0.66, 1.86, W * 0.9, 0.34); }
    else r.snow(-2.52, -0.6, 1.18, W * 0.86, 0.5).snow(-0.36, 0.64, 1.86, W * 0.88, 0.3).add(box(1.5, 0.05, 0.27, -1.5, 1.72, 0.2, flat(C(0x2f7f8a))));
    r.w = W; r.snow(1.2, 2.45, 1.22, 1.6, 0.26);
    return Object.assign(r, { L: 5.3, H: canopy ? 2.2 : 2.15 });
  },
  // shag inside, sunset outside
  oldvan(R, live) {
    const r = new Rig(R), W = 1.98, col = pick(R, [0x9c6b35, 0x314c5f, 0x6b3a4c, 0xcabd98]), s = [C(0xe3b24c), C(0xcf6f2c), C(0x8c2f28)];
    r.body([[-2.5, 0.55], [2.4, 0.55], [2.46, 1.12], [1.95, 1.24], [1.42, 1.96], [1.15, 2.06], [-2.4, 2.06], [-2.5, 1.9]], W, col);
    s.forEach((c, i) => r.add(prof([[-2.48, 1.0 + i * 0.09], [0.2, 0.78 + i * 0.09], [2.4, 0.78 + i * 0.09], [2.4, 0.86 + i * 0.09], [0.2, 0.86 + i * 0.09], [-2.48, 1.08 + i * 0.09]], W + 0.03, c)));
    r.glass([[[0.8, 1.24], [1.8, 1.24], [1.34, 1.84], [0.8, 1.84]]]).glass([[[-0.5, 1.34], [0.5, 1.34], [0.5, 1.8], [-0.5, 1.8]]], live);
    // the bubble window
    const b = new THREE.CylinderGeometry(0.27, 0.27, W + 0.1, 8); b.rotateX(Math.PI / 2); b.translate(-1.7, 1.56, 0); (live ? r.g : r.p).push(paint(b, flat(live ? LIT : GLASS)));
    r.add(pane([1.95, 1.28], [1.46, 1.92], 1.74, GLASS), pane([-2.44, 1.94], [-2.52, 1.36], 1.4, GLASS));
    r.wheels([1.6, -1.45], 0.38).ends(2.46, -2.53, 0.6, CHROME, 0.92).rust(-2.3, 2.2, 0.6, 5).spare(-2.52, 1.02);
    if (R() < 0.6) r.pipe(-1.0, 2.06, 0.5); r.snow(-2.4, 1.2, 2.04, W * 0.92, 0.4).snow(1.95, 2.38, 1.18, 1.6, 0.18);
    return Object.assign(r, { L: 5.1, H: 2.45 });
  },
  // the remote worker: diesel heater, lithium, one careful owner
  sprinter(R, live) {
    const r = new Rig(R), W = 2.02, col = pick(R, [0x5e676b, 0xdfe3e2, 0x2a3236, 0xa9977a]);
    r.body([[-3.1, 0.5], [2.95, 0.5], [3.02, 0.95], [2.35, 1.3], [1.72, 2.2], [1.35, 2.66], [1.0, 2.74], [-3.0, 2.74], [-3.12, 2.6]], W, col);
    r.stripe(-3.08, 2.98, 0.62, 0.22, BLACK);
    r.glass([[[1.05, 1.4], [2.16, 1.4], [1.7, 2.04], [1.05, 2.04]]]).glass([[[-1.0, 1.5], [0.4, 1.5], [0.4, 2.06], [-1.0, 2.06]]], live);
    r.add(pane([2.36, 1.34], [1.76, 2.14], 1.8, GLASS), box(0.05, 0.7, 1.5, -3.13, 1.78, 0, flat(GLASS)));
    r.wheels([2.1, -1.85], 0.39).ends(3.02, -3.14, 0.56, BLACK, 0.92).ladder(-3.12, 0.8, 2.78, 0.72);
    // rack, panel, rolled awning, a wall of ski box
    r.rack(-2.8, 0.9, 2.74, false).add(box(1.6, 0.05, 1.3, -1.7, 2.95, 0, flat(C(0x1b2b45))), box(3.0, 0.16, 0.16, -0.9, 2.62, W / 2 + 0.1, flat(BLACK)), box(0.5, 0.9, 1.1, -3.38, 1.3, 0.2, flat(BLACK)));
    r.snow(-0.8, 1.05, 2.86, W * 0.88, 0.24).snow(2.4, 2.95, 1.14, 1.6, 0.16);
    return Object.assign(r, { L: 6.4, H: 3.1 });
  },
  // the RV park: these have not moved since the last owner
  trailer(R, live) {
    const r = new Rig(R), W = 2.2, col = pick(R, [0xd4cfba, 0xb9c2bd, 0xcdb98f, 0x9fb0ae]), st = pick(R, [0x3f7a72, 0xb5552c, 0xc79a35, 0x5a6f8c]);
    r.body([[-2.9, 0.45], [2.6, 0.45], [3.0, 0.95], [2.9, 2.0], [2.45, 2.5], [-2.6, 2.5], [-3.0, 2.1]], W, col);
    r.stripe(-2.94, 2.96, 1.05, 0.34, st).stripe(-2.94, 2.96, 1.32, 0.07, st);
    r.glass([[[-2.3, 1.5], [-1.2, 1.5], [-1.2, 2.05], [-2.3, 2.05]], [[1.2, 1.5], [2.2, 1.5], [2.2, 2.05], [1.2, 2.05]]], live);
    r.add(box(0.7, 1.7, W + 0.05, 0.1, 1.4, 0, flat(C(0xc4bda3))), box(0.9, 0.12, 0.12, 3.4, 0.5, 0, flat(BLACK)), box(0.12, 0.5, 0.12, 3.7, 0.25, 0, flat(STEEL)));
    r.wheels([-0.2, -0.95], 0.36).rust(-2.6, 2.4, 0.5, 9);
    // the roof leaks, so: tarp, tyres to hold it, and a dish that gets one channel
    r.add(box(3.1, 0.06, W + 0.14, -0.9, 2.56, 0, flat(C(0x2f6fae))), box(0.5, 0.2, 0.5, -1.9, 2.68, 0.4, flat(BLACK)), box(0.5, 0.2, 0.5, -0.2, 2.68, -0.5, flat(BLACK)), box(0.05, 0.6, 0.05, 1.6, 2.8, 0.7, flat(STEEL)), box(0.1, 0.55, 0.55, 1.68, 3.05, 0.7, flat(C(0xb9bdb8))));
    r.pipe(0.9, 2.5, -0.6).snow(0.6, 2.4, 2.5, W * 0.9, 0.4);
    return Object.assign(r, { L: 6.4, H: 2.95 });
  },
  motorhome(R, live) {
    const r = new Rig(R), W = 2.3, col = C(0xd6cfb8), a = pick(R, [0x7a4a26, 0x8a2f3c, 0x2f5a63]), b = pick(R, [0xcf7a2c, 0xd9a13a]);
    r.body([[-3.6, 0.5], [2.9, 0.5], [3.5, 0.62], [3.6, 1.15], [2.75, 1.3], [2.3, 1.95], [3.05, 2.1], [3.2, 2.6], [2.8, 3.0], [-3.5, 3.0], [-3.65, 2.8]], W, col);
    r.stripe(-3.62, 3.4, 0.86, 0.3, a).stripe(-3.62, 2.6, 1.16, 0.12, b).add(prof([[2.0, 2.2], [3.1, 2.2], [3.18, 2.42], [2.0, 2.42]], W + 0.04, a));
    r.glass([[[1.5, 1.35], [2.6, 1.35], [2.2, 1.9], [1.5, 1.9]]]).glass([[[-0.9, 1.6], [0.7, 1.6], [0.7, 2.25], [-0.9, 2.25]], [[-3.1, 1.7], [-2.2, 1.7], [-2.2, 2.25], [-3.1, 2.25]]], live);
    r.add(pane([2.76, 1.34], [2.34, 1.9], 2.0, GLASS), box(0.7, 0.24, 0.7, -1.2, 3.1, 0, flat(C(0xb9bdb8))));
    r.wheels([2.5, -2.0], 0.42).ends(3.6, -3.68, 0.6, CHROME, 0.95).rust(-3.4, 3.2, 0.55, 8).ladder(-3.66, 0.9, 3.05, 0.7);
    r.pipe(0.2, 3.0, 0.6).snow(-3.4, -1.7, 3.0, W * 0.92, 0.42).snow(-0.4, 2.8, 3.0, W * 0.92, 0.4);
    return Object.assign(r, { L: 7.5, H: 3.4 });
  },
};
export const RIG_NAMES = { trailer: "OLD TRAILER", motorhome: "MOTORHOME", delica: "DELICA", camper: "DODGE CAMPER", bus: "SCHOOL BUS", cargo: "CARGO VAN", suv: "OLD 4X4", pickup: "PICKUP", oldvan: "SHAG VAN", sprinter: "SPRINTER" };
export function makeRig(kind, R, live) { const r = KINDS[kind](R, live); r.W = r.W || r.w;
  // dark underneath, and a patch of shade so it sits on the snow
  r.add(box(r.L * 0.86, 0.42, r.W * 0.78, 0, 0.42, 0, flat(BLACK)), box(r.L * 1.04, 0.1, r.W + 0.5, 0, 0.13, 0, flat(UNDER)));
  return r;
}

/* The hill asks for tarps and cooking behind the vehicles, so that is where they are. */
export function camp(r, R) {
  const x = -r.L / 2 - 0.1, h = Math.min(2.3, r.H - 0.4), w = r.W * 0.98, col = pick(R, [0x2f6fae, 0x2f6fae, 0x4a7a4e, 0xb8652f]);
  r.add(pane([x - 2.7, h - 0.45], [x, h], w, col), snow(x - 2.0, x - 0.5, h - 0.28, w * 0.8, 0.16));
  for (const s of [1, -1]) r.add(box(0.06, h, 0.06, x - 2.65, h / 2 - 0.3, (w / 2 - 0.06) * s, flat(STEEL)));
  for (let i = 0; i < 6; i++) r.g.push(box(0.09, 0.1, 0.09, x - 2.72, h - 0.5 - 0.06 * Math.sin((i / 5) * Math.PI), -w / 2 + (w * i) / 5, flat(LIT)));
  const seat = (sx, z, c) => r.add(box(0.5, 0.06, 0.5, sx, 0.45, z, flat(c)), box(0.07, 0.55, 0.5, sx + 0.24, 0.74, z, flat(c)), box(0.44, 0.42, 0.06, sx, 0.22, z + 0.2, flat(BLACK)), box(0.44, 0.42, 0.06, sx, 0.22, z - 0.2, flat(BLACK)));
  seat(x - 0.9, 0.45, pick(R, [0xb8442f, 0x2f6b5a, 0x33486b])); if (R() < 0.6) seat(x - 1.0, -0.42, pick(R, [0xb8442f, 0x2f6b5a, 0x33486b]));
  r.add(box(0.5, 0.72, 0.42, x - 2.0, 0.36, -0.5, flat(BLACK)));
}
/* Boards stood up in the bank. */
export function boards(R) {
  const p = [], cols = [0xc9512f, 0x2f7f8a, 0xdcb24a, 0x7b4f9a, 0xe7e4d8, 0x4f8a4c];
  for (let i = 0; i < 3; i++) { const b = box(0.28, 1.6, 0.05, 0, 0.7, 0, flat(C(cols[(R() * 6) | 0]))); b.rotateZ((R() - 0.5) * 0.3); b.rotateY((R() - 0.5) * 0.7); b.translate((i - 1) * 0.5, 0, 0); p.push(b); }
  return p;
}
