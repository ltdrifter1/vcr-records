/* WHITEOUT — the rider. Dressed from figure.js, and jointed: knees and elbows are solved
   every frame, so hands really hold the board and really touch the snow.
   Board space: nose is -z, toe edge is +x (regular). Style is doing less. */
import * as THREE from "../vendor/three.module.min.js";
import { kit, loft, block, join, deck, clothMat, headgear, RIDERS, PAT, Z } from "./figure.js";

const UP = new THREE.Vector3(0, 0, 1), YUP = new THREE.Vector3(0, 1, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const SCALE = 1.3;
const THIGH = 0.36, SHIN = 0.36, UARM = 0.28, FARM = 0.28;
const SHO = 0.4, HEAD = 0.63; // shoulders and skull, up from the hips
const FOOT = 0.33; // half the stance: wide

export const GRABS = {
  indy: { name: "INDY", pts: 150 },
  method: { name: "METHOD", pts: 220 },
  stale: { name: "STALEFISH", pts: 190 },
  nose: { name: "NOSE GRAB", pts: 170 },
  tail: { name: "TAIL GRAB", pts: 170 },
  melon: { name: "MELON", pts: 180 },
  weddle: { name: "WEDDLE", pts: 190 },
  japan: { name: "JAPAN", pts: 260 },
  roast: { name: "ROAST BEEF", pts: 260 },
};

/* A grab is a hand (F front, B back), the spot on the board it holds, and the
   shape of the body: first as a plain grab, then boned out.
   kx ky kz swing the board off the hips (nose up, twist, toward the heels);
   fold bends the chest to the toes, side to the nose, tw opens the shoulders;
   fr is where the free hand floats, off the shoulder. */
const POSES = {
  indy: { hand: "B", at: V(0.16, 0.05, 0.06),
    a: { hy: 0.42, hx: -0.12, hz: 0.04, fold: 0.86, side: -0.06, tw: 0.1, kx: 0.05, ky: 0.1, kz: 0.12, fr: [0.1, 0.02, -0.5] },
    b: { hy: 0.47, hx: -0.12, hz: 0.2, fold: 0.86, side: -0.2, tw: -0.1, kx: -0.24, ky: 0.62, kz: 0.24, fr: [-0.2, 0.26, -0.46] } },
  method: { hand: "F", at: V(-0.16, 0.05, -0.12),
    a: { hy: 0.5, hx: 0.04, hz: 0.02, fold: 0.1, side: 0.1, tw: 0.25, kx: 0.05, ky: 0.1, kz: -0.72, fr: [0.12, 0.14, 0.5] },
    b: { hy: 0.52, hx: 0.12, hz: 0.06, fold: -0.32, side: 0.2, tw: 0.55, kx: 0.18, ky: 0.62, kz: -1.22, fr: [0.18, 0.42, 0.36] } },
  stale: { hand: "B", at: V(-0.16, 0.05, 0.1),
    a: { hy: 0.37, hx: 0.04, hz: 0.02, fold: 0.42, side: -0.3, tw: -0.6, kx: 0.0, ky: 0.05, kz: -0.5, fr: [0.2, 0.0, -0.46] },
    b: { hy: 0.4, hx: 0.05, hz: 0.14, fold: 0.34, side: -0.42, tw: -0.72, kx: -0.12, ky: -0.42, kz: -0.72, fr: [0.24, 0.3, -0.42] } },
  nose: { hand: "F", at: V(0.03, 0.09, -0.74),
    a: { hy: 0.44, hx: -0.08, hz: 0.06, fold: 0.5, side: 0.5, tw: 0.25, kx: 0.5, ky: 0.0, kz: 0.05, fr: [-0.04, 0.1, 0.5] },
    b: { hy: 0.48, hx: -0.06, hz: 0.2, fold: 0.42, side: 0.62, tw: 0.4, kx: 0.82, ky: 0.2, kz: 0.1, fr: [-0.12, 0.38, 0.4] } },
  tail: { hand: "B", at: V(0.03, 0.09, 0.74),
    a: { hy: 0.44, hx: -0.08, hz: -0.06, fold: 0.5, side: -0.5, tw: -0.2, kx: -0.5, ky: 0.0, kz: 0.05, fr: [0.1, 0.06, -0.5] },
    b: { hy: 0.48, hx: -0.06, hz: -0.2, fold: 0.42, side: -0.62, tw: -0.35, kx: -0.8, ky: -0.22, kz: 0.1, fr: [0.14, 0.38, -0.4] } },
  melon: { hand: "F", at: V(-0.16, 0.05, 0.0),
    a: { hy: 0.4, hx: 0.02, hz: 0.0, fold: 0.34, side: 0.18, tw: 0.5, kx: 0.0, ky: 0.05, kz: -0.4, fr: [0.08, 0.04, 0.5] },
    b: { hy: 0.45, hx: 0.02, hz: 0.16, fold: 0.3, side: 0.1, tw: 0.6, kx: -0.28, ky: 0.5, kz: -0.45, fr: [-0.1, 0.32, 0.42] } },
  weddle: { hand: "F", at: V(0.16, 0.05, -0.04),
    a: { hy: 0.41, hx: -0.12, hz: -0.02, fold: 0.84, side: 0.1, tw: -0.05, kx: 0.05, ky: -0.05, kz: 0.12, fr: [-0.02, 0.06, 0.5] },
    b: { hy: 0.46, hx: -0.12, hz: -0.18, fold: 0.84, side: 0.22, tw: 0.15, kx: 0.26, ky: -0.6, kz: 0.22, fr: [-0.24, 0.28, 0.44] } },
  japan: { hand: "F", at: V(0.16, 0.05, -0.12),
    a: { hy: 0.4, hx: -0.04, hz: 0.0, fold: 0.7, side: 0.16, tw: 0.0, kx: 0.1, ky: 0.1, kz: -0.1, fr: [0.0, 0.1, 0.5] },
    b: { hy: 0.4, hx: 0.08, hz: 0.04, fold: 0.34, side: 0.3, tw: 0.2, kx: 0.5, ky: 0.6, kz: -0.72, fr: [0.02, 0.4, 0.38] } },
  roast: { hand: "B", at: V(-0.16, 0.05, 0.02),
    a: { hy: 0.38, hx: -0.1, hz: 0.0, fold: 1.02, side: -0.06, tw: 0.2, kx: 0.0, ky: 0.05, kz: 0.1, fr: [0.12, 0.06, -0.5] },
    b: { hy: 0.42, hx: -0.12, hz: -0.14, fold: 1.0, side: 0.08, tw: 0.3, kx: 0.28, ky: -0.42, kz: 0.14, fr: [-0.1, 0.34, -0.42] } },
};

/* spring speed and damping per joint: hips are heavy, hands are loose */
const SPRING = {
  hx: [13, 0.8], hy: [15, 0.72], hz: [12, 0.8], fold: [11, 0.75], side: [11, 0.75], tw: [13, 0.75], roll: [11, 0.9], pitch: [14, 1],
  kx: [14, 0.8], ky: [12, 0.72], kz: [14, 0.8], look: [14, 0.9], nod: [9, 0.9],
  lx: [10, 0.6], ly: [10, 0.6], lz: [10, 0.6], rx: [9, 0.6], ry: [9, 0.6], rz: [9, 0.6],
  kn: [10, 0.8], kf: [10, 0.8], bn: [20, 0.45], bt: [20, 0.45], // bn, bt: the board bending at nose and tail
};

/* shapes for the rider: limbs are one unit long and get laid along their bones */
let G0 = null;
const shapes = () => {
  if (G0) return G0;
  const K = kit(1), { A, B, FIX } = Z, INK = new THREE.Color(0x14181a), GREY = new THREE.Color(0x3b4144);
  const ball = (r) => loft([-0.95, -0.6, 0, 0.6, 0.95].map((q) => { const w = r * Math.sqrt(1 - q * q); return [q * r, w, w * 1.05, 0, 0, A, 0.94]; }), 9);
  return (G0 = {
    K,
    thigh: loft([[-0.52, 0.1, 0.105, 0, 0, A, 0.86], [-0.4, 0.112, 0.118, 0, 0, A], [0, 0.12, 0.128, 0, 0, A], [0.44, 0.116, 0.122, 0, 0, A], [0.56, 0.07, 0.075, 0, 0, A, 0.9]], 10),
    shin: loft([[-0.5, 0.11, 0.12, 0, 0, A, 0.5], [-0.52, 0.146, 0.158, 0, 0, A, 0.8], [-0.3, 0.136, 0.146, 0, 0, A], [0.1, 0.116, 0.122, 0, 0, A], [0.46, 0.108, 0.114, 0, 0, A, 0.9]], 10),
    knee: ball(0.113), elbow: ball(0.077),
    uarm: loft([[-0.5, 0.074, 0.078, 0, 0, A, 0.9], [0, 0.081, 0.086, 0, 0, A], [0.38, 0.083, 0.09, 0, 0, A], [0.52, 0.046, 0.05, 0, 0, A, 0.95]], 9),
    farm: loft([[-0.52, 0.05, 0.053, 0, 0, A, 0.6], [-0.5, 0.062, 0.066, 0, 0, A, 0.85], [-0.2, 0.074, 0.079, 0, 0, A], [0.48, 0.074, 0.078, 0, 0, A, 0.92]], 9),
    hand: join([loft([[-0.12, 0.022, 0.032, -0.012, 0, A, 0.85], [-0.08, 0.034, 0.05, -0.008, 0, A], [-0.01, 0.038, 0.052, 0, 0, A], [0.05, 0.042, 0.046, 0, 0, A], [0.07, 0.05, 0.052, 0, 0, B, 0.8]], 8), loft([[-0.06, 0.014, 0.015, 0.062, 0, A], [0.01, 0.017, 0.018, 0.036, 0, A]], 5)]),
    hips: loft([[-0.13, 0.12, 0.09, 0, 0, A, 0.7], [-0.08, 0.19, 0.135, 0, 0, A, 0.9], [0.03, 0.195, 0.14, 0, 0, A], [0.13, 0.17, 0.125, 0, 0, A]], 10, { sq: 2.6 }),
    // long tee and the skirt of the jacket: hangs, and flies up when you drop
    hem: loft([[-0.27, 0.215, 0.165, 0, 0, B, 0.8], [-0.24, 0.222, 0.17, 0, 0, B], [-0.13, 0.215, 0.165, 0, 0, B, 0.75], [-0.13, 0.235, 0.18, 0, 0, A, 0.75], [-0.08, 0.236, 0.182, 0, 0, A], [0.06, 0.215, 0.165, 0, 0, A]], 10, { sq: 2.7 }),
    boot: join([loft([[0.05, 0.078, 0.17, 0, -0.03, FIX, GREY], [0.075, 0.08, 0.172, 0, -0.03, FIX, GREY], [0.075, 0.074, 0.165, 0, -0.03, B, 0.9], [0.12, 0.074, 0.15, 0, -0.025, B], [0.17, 0.074, 0.112, 0, -0.006, B], [0.27, 0.078, 0.096, 0, 0.004, B, 0.95]], 9, { sq: 2.8 }), block(0.2, 0.026, 0.26, 0, 0.062, 0, FIX, INK), block(0.175, 0.03, 0.055, 0, 0.13, -0.115, FIX, INK), block(0.17, 0.05, 0.045, 0, 0.19, -0.082, FIX, INK), block(0.13, 0.2, 0.025, 0, 0.19, 0.105, FIX, INK)]),
    cuffP: loft([[0.185, 0.105, 0.115, 0, 0, A, 0.45], [0.18, 0.15, 0.162, 0, -0.012, A, 0.8], [0.27, 0.142, 0.152, 0, -0.004, A], [0.35, 0.125, 0.135, 0, 0, A]], 10),
    mid: deck(0.3, -FOOT, FOOT, { nose: 0, tail: 0, n: 2, th: 0.045 }), tipN: deck(0.3, -0.5, 0, { nose: 0.34, tail: 0, th: 0.045, up: 0.12 }), tipT: deck(0.3, 0, 0.5, { nose: 0, tail: 0.34, th: 0.045, up: 0.12 }),
    inN: deck(0.15, -0.42, -0.06, { nose: 0.2, tail: 0.1, n: 7, th: 0.008, up: 0.066 }), inT: deck(0.15, 0.06, 0.42, { nose: 0.1, tail: 0.2, n: 7, th: 0.008, up: 0.066 }), band: block(0.302, 0.012, 0.24, 0, 0.044, 0, A, 1), pin: block(0.302, 0.012, 0.035, 0, 0.044, 0.17, A, 1),
    half: deck(0.15, -0.84, 0.64, { nose: 0.3, tail: 0.05, up: 0.13, flatTail: true, th: 0.045 }), pole: loft([[-1.03, 0.012, 0.012, 0, 0, FIX, INK], [-0.96, 0.012, 0.012, 0, 0, FIX, INK], [-0.95, 0.055, 0.055, 0, 0, FIX, INK], [-0.94, 0.012, 0.012, 0, 0, FIX, INK], [0.03, 0.013, 0.013, 0, 0, FIX, INK]], 5),
  });
};

export class Rider {
  constructor(scene, look = 0) {
    const add = (g, ...m) => { if (m.length) g.add(...m); return g; }, S = shapes(), c = () => new THREE.Color(1, 1, 1);
    const cloth = () => clothMat({ a: c(), b: c(), c: c(), d: c(), p: new THREE.Vector2() });
    const M = (this.M = { top: cloth(), pants: cloth(), glove: cloth(), pack: cloth(), board: cloth(), stripe: cloth(), hide: cloth(), hem: cloth() });
    const mesh = (g, m) => new THREE.Mesh(g, m);
    const G = () => new THREE.Group();
    // the kit faces -z and a rider's chest is over the toe edge, +x
    const face = (...m) => { const g = add(G(), ...m); g.rotation.y = -Math.PI / 2; return g; };
    this.root = G(); this.yaw = G(); this.tilt = G();
    this.pivot = G(); // tricks rotate about the hips, not the snow
    this.inner = G();
    this.root.add(this.yaw); this.yaw.add(this.tilt); this.tilt.add(this.pivot); this.pivot.add(this.inner);
    this.pivot.position.y = 0.6; this.inner.position.y = -0.6;
    this.root.scale.setScalar(SCALE);

    // board, with the boots ducked out on it and the cuffs stacked over them
    this.board = G();
    this.board.matrixAutoUpdate = false;
    add(this.board, mesh(S.mid, M.board), mesh(S.band, M.stripe), mesh(S.pin, M.stripe));
    // outside the bindings it flexes: under a press, off a pop, into a landing
    [this.bendN, this.bendT] = [-1, 1].map((e) => {
      const g = add(G(), mesh(e < 0 ? S.tipN : S.tipT, M.board)), i = mesh(e < 0 ? S.inN : S.inT, M.stripe);
      i.position.y = 0.042; g.position.z = e * FOOT; g.add(i);
      this.board.add(g);
      return g;
    });
    for (const s of [-1, 1]) {
      const b = face(mesh(S.boot, M.pants), mesh(S.cuffP, M.pants));
      b.position.z = s * FOOT; b.rotation.y += s < 0 ? 0.34 : -0.26;
      this.board.add(b);
    }
    this.inner.add(this.board);

    // limbs live in the same space as the board and are laid along their bones
    const limb = (...a) => { const g = add(G(), ...a); this.inner.add(g); return g; };
    const leg = () => ({ up: limb(mesh(S.thigh, M.pants)), lo: limb(mesh(S.shin, M.pants)), knee: limb(mesh(S.knee, M.pants)) });
    this.legF = leg(); this.legB = leg();
    const arm = () => ({ up: limb(mesh(S.uarm, M.top)), lo: limb(mesh(S.farm, M.top)), hand: limb(mesh(S.hand, M.glove)), elbow: limb(mesh(S.elbow, M.top)) });
    this.armF = arm(); this.armB = arm();
    this.hips = limb(face(mesh(S.hips, M.pants)));

    this.torso = G();
    this.hem = add(G(), face(mesh(S.hem, M.hem))); this.hem.position.y = 0.06;
    this.top = face(); this.top.scale.set(1.2, 0.8, 1.14);
    this.pack = face(mesh(S.K.pack, M.pack)); this.pack.scale.set(1.12, 0.92, 1.1); this.pack.position.y = -0.02;
    add(this.torso, this.hem, this.top, this.pack);
    this.head = G();
    this.head.position.set(0.03, HEAD, 0);
    this.lid = face(); this.mane = add(G(), face());
    add(this.head, this.lid, this.mane);
    this.lid.scale.setScalar(1.13); this.mane.scale.setScalar(1.13);
    this.torso.add(this.head);
    this.inner.add(this.torso);

    // touring: two halves of a board under skins, a pole in each hand
    this.skis = [-1, 1].map((sd) => {
      const g = add(G(), mesh(S.half, M.hide)), boot = add(G(), mesh(S.boot, M.pants), mesh(S.cuffP, M.pants));
      boot.position.y = 0; g.add(boot);
      this.inner.add(g);
      return { g, boot, sd };
    });
    this.poles = [0, 1].map(() => limb(mesh(S.pole, M.board)));
    this.look(look);
    this.gear(false, "ride");

    // contact shadow
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.9, 8), new THREE.MeshBasicMaterial({ color: 0x1b2a30, transparent: true, opacity: 0.4, depthWrite: false, fog: true }));
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.renderOrder = 2;
    scene.add(this.shadow);
    scene.add(this.root);

    this.t = 0;
    this.s = {}; this.v = {};
    for (const k in SPRING) { this.s[k] = 0; this.v[k] = 0; }
    Object.assign(this.s, { hy: 0.6, ly: -0.4, ry: -0.4 });
    this.g = { on: 0, bone: 0, press: 0, drag: 0, dragB: 0, pole: 0, tumble: 0, tx: 0, tz: 0, hem: 0, hemV: 0, hood: 0, vy: 0 };
    this._ = Array.from({ length: 12 }, () => new THREE.Vector3());
    this._q = Array.from({ length: 4 }, () => new THREE.Quaternion());
    this._m = new THREE.Matrix4(); this._e = new THREE.Euler();
  }

  /* Get dressed. i is one of RIDERS. */
  look(i) {
    const K = shapes().K, L = RIDERS[i] ? RIDERS[i].look : RIDERS[0].look, M = this.M, col = (h) => new THREE.Color(h);
    const set = (m, a, b, p = 0) => { const u = m.userData.u; u.cA.value.copy(a); u.cB.value.copy(b); u.cC.value.copy(L.skin); u.cD.value.copy(L.hc); u.pt.value.set(p, L.s); return m; };
    set(M.top, L.a, L.b, L.pat); set(M.pants, L.la, L.lb, L.lp); set(M.glove, L.glove ? L.g : L.skin, L.glove ? L.g : L.a); set(M.pack, col(0x2f5f66), col(0x14181a));
    set(M.hem, L.a, L.b.equals(L.a) ? L.la : L.b, L.pat === PAT.BLOCK ? 0 : L.pat); set(M.board, col(L.board[0]), col(L.board[2])); set(M.stripe, col(L.board[1]), col(L.board[1])); set(M.hide, col(L.board[0]), col(0x8a4a2c));
    for (const g of [this.top, this.lid, this.mane.children[0]]) { for (const m of g.children) if (m.material !== M.top) m.material.dispose(); g.clear(); }
    this.top.add(new THREE.Mesh(K[L.top], M.top));
    const wear = (g, n, a, b, p) => g.add(new THREE.Mesh(K[n], set(clothMat({ a: col(0), b: col(0), c: col(0), d: col(0), p: new THREE.Vector2() }), a, b, p)));
    if (L.x === "beads") wear(this.top, "beads", L.ha, L.hb, 0);
    for (const [n, a, b, p] of headgear(L)) wear(n === L.hair && n !== "crop" ? this.mane.children[0] : this.lid, n, a, b, p);
    this.lookI = i;
  }

  /* somebody left */
  dispose() {
    this.root.parent.remove(this.root, this.shadow);
    this.root.traverse((o) => { if (o.material) o.material.dispose(); }); this.shadow.material.dispose(); this.shadow.geometry.dispose();
  }
  gear(pack, kit) {
    this.pack.visible = pack;
    const w = (this.walking = kit === "skin");
    this.board.visible = !w;
    for (const k of this.skis) k.g.visible = w;
    for (const p of this.poles) p.visible = w;
  }

  /* Lay a limb from a to b, its front face toward `to`. */
  _bone(o, a, b, to) {
    const [, , , , , , y, x, z, c] = this._;
    y.subVectors(a, b);
    const l = y.length() || 1e-4;
    y.multiplyScalar(1 / l);
    z.crossVectors(to, y);
    if (z.lengthSq() < 1e-6) z.set(0, 0, 1); else z.normalize();
    x.crossVectors(y, z);
    this._m.makeBasis(x, y, z);
    o.quaternion.setFromRotationMatrix(this._m);
    o.position.copy(c.addVectors(a, b).multiplyScalar(0.5));
    o.scale.y = l;
  }
  /* Two bones from a toward c, bending toward `pole`. Moves c in if it is out of reach. */
  _joint(a, c, l1, l2, pole, mid) {
    const d = this._[10].subVectors(c, a);
    let l = d.length() || 1e-4;
    const max = (l1 + l2) * 0.995;
    d.multiplyScalar(1 / l);
    if (l > max) { l = max; c.copy(a).addScaledVector(d, l); }
    const k = (l * l + l1 * l1 - l2 * l2) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - k * k));
    const p = this._[11].copy(pole).addScaledVector(d, -pole.dot(d));
    if (p.lengthSq() < 1e-6) p.set(1, 0, 0);
    mid.copy(a).addScaledVector(d, k).addScaledVector(p.normalize(), h);
  }
  _leg(L, hip, ankle, pole) {
    const knee = this._[0];
    this._joint(hip, ankle, THIGH, SHIN, pole, knee);
    this._bone(L.up, hip, knee, pole); this._bone(L.lo, knee, ankle, pole);
    L.knee.position.copy(knee); L.knee.quaternion.copy(L.up.quaternion).slerp(L.lo.quaternion, 0.5);
  }
  _arm(A, sh, hand, pole) {
    const el = this._[0];
    this._joint(sh, hand, UARM, FARM, pole, el);
    this._bone(A.up, sh, el, pole); this._bone(A.lo, el, hand, pole);
    A.elbow.position.copy(el); A.elbow.quaternion.copy(A.up.quaternion).slerp(A.lo.quaternion, 0.5);
    A.hand.position.copy(hand); A.hand.quaternion.copy(A.lo.quaternion);
  }

  /* st: the game's rider state. groundY and slope come from the world. */
  pose(st, dt, groundY, slopePitch) {
    const s = this.s, g = this.g, k = (r) => Math.min(1, dt * r);
    const air = !st.grounded, crashed = st.crash > 0;
    const D = st.sw ? -1 : 1; // which end of the board is going first
    this.t += dt;
    const sp = Math.min(1, st.v / 22), lay = st.lay || 0, bang = st.bang || 0, sq = st.squash || 0;
    const toe = st.steer * D, side = toe < 0 ? -1 : 1, edge = Math.abs(toe); // +1 toe edge, -1 heel edge
    const breath = Math.sin(this.t * 1.9), bob = Math.sin(this.t * 7.3) * 0.014 * sp;

    /* The stance: wide and low, hips a little back, shoulders open down the hill,
       hands down by the pockets and nothing in a hurry. l is the leading hand, r the
       trailing one, both measured from the shoulder. */
    // left alone on a straight run he settles into it, and never the same way twice
    const easy = !air && !crashed && Math.abs(st.steer) < 0.15 && st.v > 9 && !st.tuck && !st.duck && !(st.stand > 0.2) && !st.bar && !st.butter && !st.rail && !(st.pre > 0) && sq < 0.05 && !(st.sketch > 0.01);
    this.idle = easy ? (this.idle || 0) + dt : 0;
    if (!easy && this.was) this.mood = ((this.mood || 0) + 1) % 4;
    this.was = easy;
    g.easy = lerp(g.easy || 0, easy && this.idle > 0.7 ? 1 : 0, k(4));
    const T = {
      hx: -0.09, hy: 0.6 - 0.05 * sp + bob, hz: 0.05 * D, fold: 0.3 + 0.08 * sp, side: -0.07 * D, tw: 0.62 * D, roll: 0, pitch: slopePitch,
      kx: 0, ky: 0, kz: 0, look: 1.42 * D, nod: 0.06 + 0.02 * breath,
      bn: 0.05 * lay, bt: 0.05 * lay,
      lx: 0.16, ly: -0.37 + 0.012 * breath, lz: 0.26, rx: -0.05, ry: -0.36 - 0.012 * breath, rz: 0.27,
      kn: 0.1, kf: 0.55, // knees: trailing one dropped in, leading one out over the toes
    };
    let press = 0, drag = 0, dragB = 0;
    if (!air) {
      T.roll = -toe * (0.2 + 0.4 * sp);
      T.ky = -st.steer * (0.16 + 0.2 * lay) * sp; // tail kicked out, never quite railing it
      if (st.bank) T.roll += Math.atan(st.bank) * 0.55 * D; // stand on a side slope, not through it
      if (side > 0) {
        // toes: knees drive in, hips over the edge, chest up, trailing hand floats
        T.hy -= edge * 0.05; T.hx += edge * 0.12; T.fold -= edge * 0.16; T.kn += edge * 0.25; T.rx -= edge * 0.12; T.ry += edge * 0.12; T.rz += edge * 0.1; T.lx += edge * 0.1;
      } else {
        // heels: sit down into it, lead hand out over the nose
        T.hy -= edge * 0.12; T.hx -= edge * 0.14; T.fold += edge * 0.26; T.lx += edge * 0.18; T.ly += edge * 0.16; T.lz += edge * 0.06; T.tw += edge * 0.18 * D;
      }
      if (lay > 0.01) {
        // laid out: long and low, a hand trailing in the snow
        if (side > 0) { T.roll -= lay * 0.27; T.hy += lay * 0.08; T.hx += lay * 0.1; T.fold -= lay * 0.3; T.tw -= lay * 0.45 * D; drag = lay; T.rx -= lay * 0.1; T.ry += lay * 0.3; T.rz += lay * 0.14; }
        else { T.roll += lay * 0.36; T.hy -= lay * 0.02; T.fold -= lay * 0.05; T.tw += lay * 0.25 * D; dragB = lay; T.lx += lay * 0.12; T.ly += lay * 0.2; T.lz += lay * 0.06; }
        T.nod -= lay * 0.12;
      }
      // hips lead the edge, shoulders fight it
      T.hx += toe * 0.07 * sp; T.side += edge * 0.1 * sp * D; T.tw -= toe * 0.2 * sp * D;
      if (g.easy > 0.01) {
        const e = g.easy, m = this.mood || 0, sway = Math.sin(this.t * 1.3), to = (q, v) => { T[q] = lerp(T[q], v, e); };
        if (m === 0) { to("hy", 0.64); to("fold", 0.2); to("lx", 0.05); to("ly", -0.47); to("lz", 0.1); to("rx", -0.2); to("ry", -0.42); to("rz", -0.1); } // hand behind the back
        else if (m === 1) { to("hy", 0.5); to("fold", 0.6); to("lx", 0.2); to("ly", -0.42); to("lz", 0.02); to("rx", 0.16); to("ry", -0.42); to("rz", 0.02); } // hands on the knees
        else if (m === 2) { to("hy", 0.6); to("hz", 0.1 * D); to("side", -0.24 * D); to("tw", 0.9 * D); to("lx", 0.12); to("ly", -0.24 + 0.05 * sway); to("lz", 0.36); to("rx", -0.1); to("ry", -0.5); to("rz", 0.1); } // leant back on the tail, one arm out
        else { to("hy", 0.66); to("fold", 0.12); to("tw", 0.8 * D); to("ly", -0.52); to("lz", 0.06); to("ry", -0.52); to("rz", 0.06); to("nod", -0.08); } // stood up, arms dead
        T.hz += 0.03 * e * sway; T.kn += 0.12 * e;
      }
      // coiled for a pop, and the float as an edge lets go
      const pr = st.pre || 0, pu = st.pump || 0;
      if (pr > 0) { T.hy -= 0.23 * pr; T.fold += 0.3 * pr; T.hz += 0.07 * pr * D; T.lx -= 0.1 * pr; T.ly += 0.03 * pr; T.lz -= 0.04 * pr; T.rx -= 0.26 * pr; T.ry += 0.12 * pr; T.kf += 0.2 * pr; }
      if (pu > 0) { T.hy += 0.09 * pu; T.fold -= 0.12 * pu; T.ly += 0.16 * pu; T.ry += 0.16 * pu; T.lz += 0.08 * pu; T.rz += 0.08 * pu; }
      if (st.rail) { const b = Math.min(1, Math.abs(st.bspin || 0) / 1.2); T.roll = 0; T.ky = 0; T.hy = 0.5 - 0.04 * b - 0.12 * pr; T.fold = 0.34 + 0.2 * b; T.tw = lerp(0.5 * D, -0.5 * Math.sign(st.bspin || 1), b); T.look = lerp(1.42 * D, clamp((st.bspin || 0) + 1.42 * D, -1.6, 1.6), b); T.nod = 0.3; T.lx = 0.05; T.ly = -0.14; T.lz = 0.4; T.rx = -0.05; T.ry = -0.1; T.rz = 0.42; T.kn = 0.3; }
      // knees are the suspension: fold into the bumps, reach down the backs of them
      const ld = st.load || 0;
      T.hy -= ld * (ld > 0 ? 0.17 : 0.06); T.fold += ld * 0.16; T.ly += 0.05 * ld; T.ry += 0.05 * ld;
      if (st.v < 2.5 && !st.butter) { const q = 1 - st.v / 2.5; T.hy += 0.09 * q; T.fold -= 0.1 * q; T.tw -= 0.2 * q * D; T.look -= 0.5 * q * D * (0.6 + 0.4 * Math.sin(this.t * 0.6)); }
      if (st.tuck) { T.hy = 0.42; T.fold = 0.98; T.side = 0.24 * D; T.tw = 0.72 * D; T.lx = 0.3; T.ly = -0.22; T.lz = 0.16; T.rx = -0.36; T.ry = -0.12; T.rz = 0.0; T.nod = -0.12; T.kn = 0.25; }
      if (st.stand > 0.02) { const e = st.stand, q = Math.sin(this.t * 5) * 0.05; for (const [n, v] of [["hy", 0.7], ["fold", -0.04], ["side", -0.14 * D], ["tw", 0.75 * D], ["lx", 0.3], ["ly", -0.02 + q], ["lz", 0.34], ["rx", -0.3], ["ry", -0.04 - q], ["rz", 0.34], ["nod", -0.1], ["kn", 0]]) T[n] = lerp(T[n], v, e); } // a sail
      if (st.bar) { T.hy = 0.6; T.fold = 0.08; T.hz = -0.1 * D; T.lx = 0.24; T.ly = -0.12; T.lz = 0.2; T.rx = 0.12; T.ry = -0.4; T.rz = 0.16; T.nod = -0.05; }
      if (st.duck) { T.hy = 0.31; T.fold = 1.02; T.lx = 0.24; T.ly = -0.34; T.rx = 0.1; T.ry = -0.36; T.nod = -0.1; }
      if (st.butter) {
        // all the weight out over one foot, the other leg floating, arms wide and loose
        press = (st.butter === "nose" ? 1 : -1) * D;
        T.hy = 0.55; T.hz = -0.27 * press; T.side = 0.3 * press; T.fold = 0.34; T.tw = 0.1 * press; T.kx = -0.44 * press; T.ky = 0; T.look = 1.2 * press;
        T.lx = 0.1; T.ly = -0.16; T.lz = 0.36; T.rx = -0.06; T.ry = -0.08; T.rz = 0.4; T.kn = T.kf = 0.45;
        if (press > 0) T.bn = 0.3; else T.bt = 0.3;
      }
      if (sq > 0.01) { T.hy -= 0.19 * sq * (1 - 0.6 * bang); T.fold += 0.24 * sq; T.lz += 0.08 * sq; T.rz += 0.08 * sq; T.ly += 0.08 * sq; T.ry += 0.08 * sq; T.bn += 0.2 * sq; T.bt += 0.2 * sq; }
      const sk = st.sketch || 0;
      if (sk > 0.01) {
        // barely: sat down on it, arms going round, fighting to stay on
        const q = this.t * 15, f = Math.min(1, sk * 1.4);
        T.hy -= 0.13 * f; T.hx -= 0.12 * f; T.fold += 0.3 * f; T.side += 0.22 * f * Math.sin(q * 0.6);
        T.lx += 0.22 * f * Math.sin(q); T.ly += f * (0.34 + 0.2 * Math.cos(q)); T.rx -= 0.22 * f * Math.sin(q + 1); T.ry += f * (0.36 + 0.2 * Math.cos(q + 1)); T.nod += 0.2 * f;
      }
      if (bang > 0.01) {
        // afterbang: arms dead, weight on the tail, looking somewhere else
        const b = Math.min(1, bang * 1.3);
        T.hy = lerp(T.hy, 0.63 - 0.12 * sq, b); T.hz += 0.1 * b * D; T.side = lerp(T.side, -0.3 * D, b); T.fold = lerp(T.fold, 0.12, b); T.tw = lerp(T.tw, 0.95 * D, b);
        T.lx = lerp(T.lx, 0.03, b); T.ly = lerp(T.ly, -0.5, b); T.lz = lerp(T.lz, 0.05, b); T.rx = lerp(T.rx, -0.05, b); T.ry = lerp(T.ry, -0.5, b); T.rz = lerp(T.rz, 0.06, b);
        T.look = lerp(T.look, 0.5 * D, b); T.nod = lerp(T.nod, -0.16, b); T.kn = lerp(T.kn, -0.1, b);
      }
    } else {
      // in the air: knees soft, board quiet, hands low
      const reach = st.vy < -3 && st.alt < 2.2 ? clamp(1 - st.alt / 2.2, 0, 1) : 0;
      T.hy = 0.5 + 0.12 * reach; T.fold = 0.42 - 0.1 * reach; T.roll = -toe * 0.12; T.pitch = Math.atan2(st.vy, Math.max(8, st.v)) * 0.42;
      T.lx = 0.14; T.ly = -0.32; T.lz = 0.28; T.rx = -0.08; T.ry = -0.3; T.rz = 0.3; T.kn = 0.3; T.ky = 0.12 * D;
      const pop = st.didJump ? clamp(1 - st.air / 0.32, 0, 1) : 0;
      if (pop > 0) { T.kx = 0.42 * pop * D; T.hy += 0.1 * pop; T.hz += 0.08 * pop * D; T.ly += 0.22 * pop; T.fold -= 0.16 * pop; T.bt = 0.34 * pop * (D > 0 ? 1 : 0); T.bn = 0.34 * pop * (D > 0 ? 0 : 1); } // snap it off the tail
      const sh = (st.shifty || 0);
      if (Math.abs(sh) > 0.02) { T.ky = sh * 0.95; T.tw = 0.3 * D - sh * 0.75; T.hy += 0.06 * Math.abs(sh); T.lz += 0.08; T.rz += 0.08; T.look = 1.42 * D; }
      if (st.rot === "spin") {
        // wound the other way off the lip, then the shoulders go and the board follows
        const w = st.spinDir, go = clamp((st.air - 0.04) / 0.16, 0, 1), up = st.tip || 0;
        T.hy = 0.45 - 0.05 * Math.min(1, up); T.fold = 0.5 + 0.14 * Math.min(1, up); T.tw = lerp(0.75 * w, -0.78 * w, go); T.ky = lerp(-0.1, 0.24, go) * w; T.nod = 0.16;
        T.side = -0.2 * w * D * Math.min(1, up); // the dropped shoulder
        if (w * D > 0) { T.lx = 0.3; T.ly = -0.26; T.lz = -0.14; T.rx = -0.22; T.ry = -0.22; T.rz = 0.24; } else { T.rx = 0.3; T.ry = -0.26; T.rz = -0.14; T.lx = -0.2; T.ly = -0.22; T.lz = 0.24; }
        if (go < 1) { T.lz = lerp(0.36, T.lz, go); T.rz = lerp(0.36, T.rz, go); }
      } else if (st.rot === "flip") { 
        // a wildcat lays back and looks for the snow; a tamedog dives over the nose
        const back = st.flipDir < 0;
        T.hy = 0.44; T.fold = back ? 0.3 : 0.72; T.side = (back ? -0.24 : 0.3) * D; T.lx = 0.2; T.ly = back ? -0.1 : -0.34; T.lz = 0.2; T.rx = 0.12; T.ry = -0.24; T.rz = 0.2; T.nod = back ? -0.35 : 0.4;
      }
    }
    g.on = lerp(g.on, st.grab && air ? 1 : 0, k(17));
    g.bone = lerp(g.bone, st.grab ? st.bone || 0 : 0, k(st.grab ? 10 : 14));
    if (st.grab) this._gt = st.grabType;
    const gp = POSES[st.grabType] || POSES.indy, F = gp.hand === "F";
    if (st.grab && air) {
      const b = g.bone;
      for (const q of ["hy", "hx", "hz", "fold", "side", "tw", "kx", "ky", "kz"]) T[q] = lerp(gp.a[q], gp.b[q], b);
      T.look = 1.3 * D - (st.rot === "spin" ? 0.9 * st.spinDir : 0); T.nod = 0.05 - 0.15 * b;
      // the hand that is not busy goes for the style
      const fr = [0, 1, 2].map((i) => lerp(gp.a.fr[i], gp.b.fr[i], b)), lead = (D > 0) !== F;
      if (lead) { T.lx = fr[0]; T.ly = fr[1]; T.lz = Math.abs(fr[2]); } else { T.rx = fr[0]; T.ry = fr[1]; T.rz = Math.abs(fr[2]); }
    }
    if (air && !crashed && Math.abs(st.w || 0) > 1.5) {
      // spotting: eyes stay on the landing, let go when the body runs out, and whip round to find it again
      const w = st.w > 0 ? 1 : -1;
      let l = 1.42 * D + st.spin;
      l -= Math.round(l / 6.28319) * 6.28319;
      T.look = l * w > 1.5 || Math.abs(l) > 1.95 ? -1.75 * w : l;
    }
    if (crashed) {
      const q = this.t * 11;
      Object.assign(T, { hy: 0.46, hx: 0, hz: 0, fold: 0.5, side: 0, tw: 0, roll: 0, kx: 0, ky: 0.2, kz: 0, look: 0, lx: 0.25 * Math.sin(q), ly: 0.15 * Math.cos(q * 0.8), lz: 0.42, rx: -0.25 * Math.sin(q * 0.9), ry: 0.15 * Math.sin(q * 0.7), rz: 0.42 });
      press = drag = dragB = 0;
    }

    // everything moves on springs, so weight arrives late and settles
    const n = Math.max(1, Math.ceil(dt / 0.017)), h = dt / n;
    for (const q in SPRING) {
      const [w, z] = SPRING[q];
      for (let i = 0; i < n; i++) { this.v[q] += (w * w * (T[q] - s[q]) - 2 * z * w * this.v[q]) * h; s[q] += this.v[q] * h; }
    }
    g.press = lerp(g.press, press, k(12)); g.drag = lerp(g.drag, drag, k(9)); g.dragB = lerp(g.dragB, dragB, k(9));
    // the tee and the hood are only along for the ride
    const lift = clamp(-(st.vy || 0) * (air ? 0.07 : 0) + sp * 0.12 + Math.sin(this.t * 13) * 0.05 * sp, -0.2, 0.75);
    for (let i = 0; i < n; i++) { g.hemV += (150 * (lift - g.hem) - 9 * g.hemV) * h; g.hem += g.hemV * h; }

    // tumble
    if (crashed) { g.tx += dt * (9 + st.v * 0.25); g.tz += dt * 5.5; g.tumble = 1; }
    else if (g.tumble > 0) { g.tumble = Math.max(0, g.tumble - dt * 6); g.tx = lerp(g.tx, Math.round(g.tx / 6.2832) * 6.2832, k(14)); g.tz = lerp(g.tz, Math.round(g.tz / 6.2832) * 6.2832, k(14)); if (g.tumble === 0) g.tx = g.tz = 0; }

    if (this.walking) this._walk(st, slopePitch);
    else {
      // a press stands on its tip: raise the rider by however far that tip would sink
      const a = 0.44 * Math.abs(g.press), up = Math.max(0, 0.6 * Math.sin(a) - s.hy * (1 - Math.cos(a))) * SCALE;
      this.root.position.set(st.x, st.y + 0.02 + up - Math.min(0.24, (st.sink || 0) * 0.6), -st.d); // deep, but never so deep you lose the knees
      this.yaw.rotation.y = -st.ph + (st.sw ? Math.PI : 0);
      this.tilt.rotation.set(s.pitch * D, 0, s.roll);
      // spin turns about the rider's own spine; a cork tips that spine over, a flip carries it right round
      const [q1, q2] = this._q, w = st.tipDir || 1;
      this.pivot.quaternion.setFromAxisAngle(this._[0].set(0.83 * D, 0, -0.56 * w * D), st.tip || 0)
        .multiply(q1.setFromEuler(this._e.set(-st.flip * D + g.tx, 0, 0, "XYZ")))
        .multiply(q2.setFromEuler(this._e.set(0, -st.spin - (st.bspin || 0), g.tz, "YXZ")));
      this._solve(D);
    }

    // shadow sticks to the snow and shrinks with height
    const alt = Math.max(0, st.y - groundY), sc = Math.max(0.35, 1.25 - alt * 0.06);
    this.shadow.position.set(st.x, groundY + 0.06, -st.d);
    this.shadow.scale.set(sc * 0.8, sc * 1.25, 1);
    this.shadow.rotation.set(-Math.PI / 2 + slopePitch, 0, st.ph, "YXZ");
    if (st.nE !== undefined) this.shadow.quaternion.setFromUnitVectors(UP, this._[0].set(-st.nE, 1, st.nN).normalize());
    this.shadow.material.opacity = Math.max(0.12, 0.42 - alt * 0.02);

    // flicker while invulnerable
    const blink = st.invuln > 0 && st.invuln < 5 && !crashed && Math.floor(st.invuln * 14) % 2 === 1;
    this.root.visible = !this.hidden && !blink;
  }

  _torso(x, y, z, fold, side, tw) {
    const t = this.torso, [q1, q2] = this._q;
    // bend first, then open the shoulders: the spine twists inside the bend
    q1.setFromEuler(this._e.set(-side, 0, -fold, "XYZ"));
    t.quaternion.copy(q1).multiply(q2.setFromAxisAngle(YUP, tw));
    t.position.set(x, y + 0.05, z);
    t.updateMatrix();
    this.hem.rotation.set(0, 0, fold * 0.5 - this.g.hem * 0.5);
    this.hem.scale.set(1 + this.g.hem * 0.25, 1 - Math.max(0, this.g.hem) * 0.3, 1 + Math.max(0, this.g.hem) * 0.25);
    this.mane.rotation.z = -clamp(this.g.hem * 0.55, -0.12, 0.5);
  }
  /* Keep the head level and looking where it means to, whatever the body is doing. */
  _look(yaw, nod, roll) {
    const [q1, q2, q3] = this._q;
    q1.copy(this.torso.quaternion).invert();
    q2.setFromEuler(this._e.set(0, 0, -roll * 0.45, "XYZ"));
    q3.setFromEuler(this._e.set(0, yaw, -nod, "YZX"));
    this.head.quaternion.copy(q1).multiply(q2).multiply(q3);
  }
  _solve(D) {
    const s = this.s, g = this.g, v = this._, B = this.board, [q1] = this._q;
    // the board swings about the hips
    q1.setFromEuler(this._e.set(s.kx, s.ky, s.kz, "YXZ"));
    v[1].set(0, -s.hy, 0).applyQuaternion(q1); v[1].y += s.hy;
    B.matrix.compose(v[1], q1, v[2].set(1, 1, 1));
    this._torso(s.hx, s.hy, s.hz, s.fold, s.side, s.tw);
    const gp = POSES[this._gt] || POSES.indy, T = this.torso.matrix, ge = gp.hand === "F" ? -1 : 1;
    if (g.on > 0.01) {
      // out of reach: suck the board up until the hand is really on it
      v[3].set(0, SHO, 0.25 * ge).applyMatrix4(T); v[4].copy(gp.at).applyMatrix4(B.matrix);
      const far = v[3].distanceTo(v[4]) - (UARM + FARM) * 0.985;
      if (far > 0) { v[1].addScaledVector(v[3].sub(v[4]).normalize(), far * g.on); B.matrix.setPosition(v[1]); }
    }
    this.bendN.rotation.x = s.bn; this.bendT.rotation.x = -s.bt;
    // hips and legs
    const py = s.tw * 0.35 + s.ky * 0.4, cp = Math.cos(py), sn = Math.sin(py);
    this.hips.position.set(s.hx, s.hy + 0.02, s.hz);
    this.hips.rotation.set(-s.side * 0.4, py, -s.fold * 0.45);
    for (const e of [-1, 1]) {
      const L = e < 0 ? this.legF : this.legB, lead = e === -D;
      v[3].set(s.hx + sn * 0.115 * e, s.hy, s.hz + cp * 0.115 * e);
      v[4].set(-0.01, 0.22, FOOT * e).applyMatrix4(B.matrix);
      v[5].set(1, 0.15, (lead ? s.kf : -s.kn) * e).transformDirection(B.matrix);
      this._leg(L, v[3], v[4], v[5]);
    }
    this._look(s.look, s.nod, s.roll);
    // arms: loose off the shoulder, or on the board, or in the snow
    for (const e of [-1, 1]) {
      const A = e < 0 ? this.armF : this.armB, lead = e === -D;
      const sh = v[1].set(0, SHO, 0.25 * e).applyMatrix4(T), hd = v[2];
      if (lead) hd.set(s.lx, SHO + s.ly, (0.25 + s.lz) * e); else hd.set(s.rx, SHO + s.ry, (0.25 + s.rz) * e);
      hd.applyMatrix4(T);
      if (g.on > 0.01 && e === ge) hd.lerp(v[3].copy(gp.at).applyMatrix4(B.matrix), g.on);
      const dr = lead ? g.drag : g.dragB;
      if (dr > 0.01) {
        // where the snow is, once the whole body has been tipped over
        const x = (lead ? 1.0 : -1.02), c = Math.cos(-s.roll), n = Math.sin(-s.roll), y = 0.05;
        hd.lerp(v[3].set(x * c - y * n, x * n + y * c, (lead ? 0.5 : 0.34) * e), dr);
      }
      v[4].set(-0.55, -0.6, 0.5 * e).transformDirection(T); // elbows down and out
      this._arm(A, sh, hd, v[4]);
    }
  }
  /* Uphill on two halves of a board: long lazy strides, weight in the poles. */
  _walk(st, slope) {
    const v = this._, g = this.g, go = Math.min(1, Math.abs(st.v) / 3), a = (st.stride || 0) * Math.PI, sw = Math.sin(a) * go;
    this.root.position.set(st.x, st.y + 0.02 - Math.min(0.24, (st.sink || 0) * 0.6), -st.d);
    this.yaw.rotation.y = -st.ph;
    this.tilt.rotation.set(slope * 0.95, 0, -st.steer * 0.06);
    this.pivot.rotation.set(0, 0, 0);
    const hy = 0.72 + 0.02 * Math.cos(a * 2) * go, lean = 0.24 + Math.max(0, slope) * 0.75;
    this.hips.position.set(0, hy + 0.01, 0.02); this.hips.rotation.set(-lean * 0.4, Math.PI / 2, 0);
    // face up the track: chest is +x, so turn it to -z, then lean into the hill
    const [q1, q2] = this._q;
    this.torso.quaternion.copy(q1.setFromAxisAngle(v[0].set(1, 0, 0), -lean)).multiply(q2.setFromAxisAngle(YUP, Math.PI / 2 + sw * 0.22));
    this.torso.position.set(0, hy + 0.05, 0.02); this.torso.updateMatrix();
    this.hem.rotation.set(0, 0, 0.1); this.hem.scale.set(1, 1, 1); this.mane.rotation.z = 0;
    this._look(Math.PI / 2 + 0.12 * Math.sin(this.t * 0.7), 0.16 - slope * 0.6, 0);
    this.skis.forEach((K, i) => {
      const z = -sw * K.sd * 0.32, back = Math.max(0, z) * 1.4;
      K.g.position.set(K.sd * 0.15, 0, z);
      K.boot.rotation.x = -back; K.boot.position.y = back * 0.1; // free heel
      const L = i ? this.legB : this.legF;
      this._leg(L, v[3].set(K.sd * 0.115, hy, 0.02), v[4].set(K.sd * 0.15, 0.22 + back * 0.16, z + back * 0.05), v[5].set(K.sd * 0.12, 0.2, -1));
      const A = i ? this.armB : this.armF, e = K.sd, r = sw * e;
      const sh = v[1].set(0, SHO, 0.25 * e).applyMatrix4(this.torso.matrix), hd = v[2].set(0.36 * e, hy + 0.12 + 0.05 * r, -0.3 - 0.2 * r);
      this._arm(A, sh, hd, v[4].set(0.6 * e, -0.7, 0.5));
      const P = this.poles[i];
      P.position.copy(hd); P.quaternion.setFromEuler(this._e.set(0.42 + 0.3 * r, 0, 0.06 * e));
    });
    g.press = 0;
  }

  show(v) { this.hidden = !v; this.root.visible = v; this.shadow.visible = v; }
}
