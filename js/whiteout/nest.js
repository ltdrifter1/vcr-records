/* WHITEOUT — the Nest. A cedar sauna out behind the lodge that nothing in the game points at,
   except the smoke, three lanterns and somebody at the bar. NestWorld is the hut and the hot
   room, NestMode is sitting in it: throw water, the pot grows, get out before it gets you.
   Where it stands and what it looks like are ours. */
import * as THREE from "../vendor/three.module.min.js";
import { capSize } from "./people.js";
import { OB, PAL, hash2, merge, box, flat } from "./world.js";

const PI = Math.PI, C = (h) => new THREE.Color(h);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const NEST = [633.5, 1254.5], TURN = 2.75; // turned so its door looks away from the road
const FACE = [Math.sin(TURN), Math.cos(TURN)], STEP = [NEST[0] + FACE[0] * 3.6, NEST[1] + FACE[1] * 3.6];
const HOT = 0.8;

export const NestWorld = {
  _nest() {
    const g = [], lit = [], cedar = (t, x, y, z, cx, cy, cz) => t.copy(C(0x8a4f2c)).lerp(C(0x5f3520), hash2(Math.round(cy * 5), Math.round(cx + cz), 4)), y = Math.min(...[[0, 0], [2.4, 0], [-2.4, 0], [0, 2], [0, -2]].map(([a, b]) => this.heightAt(NEST[0] + a, NEST[1] + b))) + 0.15;
    // front is -z before it is turned
    g.push(box(4.8, 3.4, 3.8, 0, 0.75, 0, cedar), box(5.6, 0.22, 4.7, 0, 2.5, 0, flat(C(0x4a2c1c))), box(5.8, 0.55, 4.9, 0, 2.86, 0, flat(PAL.snow)), box(5.2, 0.35, 4.3, 0, 3.24, 0, flat(PAL.snow)));
    // the nest: sticks piled round the stack, and three eggs it has no business having
    for (let i = 0; i < 34; i++) { const a = (i / 34) * PI * 4 + hash2(i, 1, 6), r = 1.15 + 0.35 * hash2(i, 2, 6), s = box(1.7, 0.16, 0.16, 0, 0, 0, flat(C([0x5a4230, 0x7a5a3c, 0x44301f][i % 3]))); s.rotateZ(0.5 * (hash2(i, 3, 6) - 0.5)); s.rotateY(a + PI / 2 + 0.5 * (hash2(i, 4, 6) - 0.5)); s.translate(0.7 + Math.cos(a) * r, 3.45 + 0.75 * (i / 34) + 0.12 * hash2(i, 5, 6), 0.3 - Math.sin(a) * r); g.push(s); }
    for (const [x, z] of [[0.2, 0.1], [1.05, -0.2], [0.75, 0.85]]) { const e = new THREE.IcosahedronGeometry(0.42, 0); e.scale(1, 1.3, 1); e.translate(x, 4.05, z); const n = e.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = 0.62; c[i * 3 + 1] = 0.76; c[i * 3 + 2] = 0.74; } e.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.push(merge([e])); }
    g.push(box(0.3, 2.2, 0.3, 0.7, 4.2, 0.3, flat(C(0x23292b))), box(0.5, 0.12, 0.5, 0.7, 5.3, 0.3, flat(C(0x23292b))));
    // door, window, bench of boots, a pile of split wood, the plunge
    g.push(box(1, 1.9, 0.12, -1.1, 0.95, -1.95, flat(C(0x3f7a72))), box(0.1, 0.3, 0.12, -0.75, 0.95, -2.05, flat(C(0xdcb24a))), box(1.8, 0.12, 2.2, -1.1, -0.05, -3, flat(C(0x7a5a3a))));
    lit.push(box(1.3, 0.75, 0.1, 1, 1.4, -1.93, flat(C(0xff9a3c))), box(0.1, 0.6, 1.1, 2.44, 1.4, 0.2, flat(C(0xff9a3c))));
    for (let i = 0; i < 14; i++) g.push(box(0.95, 0.24, 0.24, -2.95, 0.15 + 0.25 * ((i / 5) | 0), -1 + 0.26 * (i % 5) + 0.12 * ((i / 5) | 0), flat(C(i % 2 ? 0xb98a55 : 0x96683c))));
    for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2, s = box(0.52, 0.85, 0.1, 0, 0.3, 0.8, flat(C(i % 2 ? 0x8a5a34 : 0x744a2a))); s.rotateY(a); s.translate(2.1, 0, -3.5); g.push(s); }
    g.push(box(1.3, 0.1, 1.3, 2.1, 0.5, -3.5, flat(C(0x4f8a9a))));
    const put = (parts, list, a = TURN) => { const m = merge(parts); m.rotateY(-a); m.translate(NEST[0], y, -NEST[1]); list.push(m); }, solid = [], glow = [];
    put(g, solid); put(lit, glow);
    // three lanterns, if you happen to look round the corner
    for (const [x, d] of [[630.5, 1276], [626, 1267], [627.5, 1258]]) { const h = this.heightAt(x, d); solid.push(box(0.09, 1.3, 0.09, x, h + 0.55, -d, flat(PAL.wood2))); glow.push(box(0.2, 0.26, 0.2, x, h + 1.3, -d, flat(C(0xffb04a)))); }
    this.lot.add(new THREE.Mesh(merge(solid), this.propMat), new THREE.Mesh(merge(glow), this.glowMat));
    this._put({ t: OB.CABIN, n: "NEST", x: NEST[0], d: NEST[1], y, hx: 2.6, hd: 2.1, a: TURN, r: 2.8, h: 3, flag: 0 });
    this.nestY = y; this.nestTop = [NEST[0] + 0.7 * Math.cos(TURN), y + 5.4, -NEST[1] + 0.7 * Math.sin(TURN)];
    this._nestRoom();
  },
  _nestRoom() {
    const g = (this.nest = new THREE.Group()), p = [], lit = [], ced = (t, x, y, z, cx, cy, cz) => t.copy(C(0xa8683a)).lerp(C(0x74421f), 0.8 * hash2(Math.round(cy * 6 + cz * 4), Math.round(cx * 2), 5));
    this.NO = [700, 3000, 1500];
    for (let i = 0; i < 9; i++) { const y = 0.16 + i * 0.31; p.push(box(6.4, 0.3, 0.2, 0, y, -2.3, ced), box(0.2, 0.3, 5, -3.1, y, 0, ced), box(0.2, 0.3, 5, 3.1, y, 0, ced), box(6.4, 0.3, 0.2, 0, y, 2.9, ced)); }
    for (let i = 0; i < 10; i++) p.push(box(0.62, 0.12, 5.4, -2.85 + i * 0.63, -0.06, 0.2, ced), box(0.62, 0.12, 5.4, -2.85 + i * 0.63, 2.85, 0.2, ced));
    // two benches: the top one is for show-offs
    for (const [y, z, w] of [[0.48, -0.85, 0.7], [1, -1.7, 1]]) for (let i = 0; i < 4; i++) p.push(box(4.6, 0.09, w / 4 - 0.03, -0.7, y, z + (w / 4) * (i - 1.5), flat(C(i % 2 ? 0xc08a55 : 0xb27c48))));
    p.push(box(4.5, 0.4, 0.08, -0.7, 0.22, -0.6, ced), box(4.5, 0.45, 0.08, -0.7, 0.72, -1.25, ced));
    // the stove, and the rocks on it
    p.push(box(1.05, 0.95, 0.95, 2.3, 0.48, -1.5, flat(C(0x1b2022))), box(0.2, 2, 0.2, 2.6, 1.9, -1.8, flat(C(0x1b2022))));
    for (let i = 0; i < 14; i++) { const r = new THREE.IcosahedronGeometry(0.17 + 0.07 * hash2(i, 1, 8), 0); r.translate(1.95 + 0.23 * (i % 4), 1.03 + 0.15 * ((i / 8) | 0), -1.85 + 0.23 * ((i >> 2) % 3)); const n = r.attributes.position.count, q = C(i % 3 ? 0x5b5450 : 0x7a4634), c = new Float32Array(n * 3); for (let k = 0; k < n; k++) { c[k * 3] = q.r; c[k * 3 + 1] = q.g; c[k * 3 + 2] = q.b; } r.setAttribute("color", new THREE.BufferAttribute(c, 3)); p.push(merge([r])); }
    lit.push(box(0.6, 0.3, 0.06, 2.3, 0.4, -1, flat(C(0xff7a2a))), box(0.12, 0.2, 0.12, -2.85, 2.2, -2, flat(C(0xffc766))), box(0.06, 0.8, 1.2, 3, 1.7, 0.9, flat(C(0x9fb8c6))));
    // bucket, ladle, and what somebody burned into the wall
    p.push(box(0.4, 0.36, 0.4, 1.45, 0.18, -0.5, flat(C(0xc79a62))), box(0.34, 0.03, 0.34, 1.45, 0.35, -0.5, flat(C(0x5b8fa0))));
    { const cv = document.createElement("canvas"); cv.width = 160; cv.height = 40; const c = cv.getContext("2d"); c.fillStyle = "#6b3d1f"; c.fillRect(0, 0, 160, 40); c.fillStyle = "#f0d9a8"; c.font = "bold 30px Arial, sans-serif"; c.textAlign = "center"; c.fillText("THE NEST", 80, 31, 150); const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.magFilter = THREE.NearestFilter; const m = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.45), new THREE.MeshBasicMaterial({ map: tx, fog: false })); m.position.set(-0.7, 2.5, -2.18); g.add(m); }
    g.add(new THREE.Mesh(merge(p), this.propMat), new THREE.Mesh(merge(lit), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
    this.ladle = new THREE.Mesh(merge([box(0.05, 0.05, 0.8, 0, 0, 0, flat(C(0x7a5230))), box(0.18, 0.12, 0.18, 0, -0.02, -0.45, flat(C(0xb98a4a)))]), this.propMat); g.add(this.ladle);
    const n = 240, sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.steam = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xf2e6d8, size: 0.3, sizeAttenuation: true, transparent: true, opacity: 0.2, depthWrite: false, fog: false })); capSize(this.steam.material, "9.0"); this.steam.frustumCulled = false; g.add(this.steam);
    g.position.set(this.NO[0], this.NO[1], -this.NO[2]); g.visible = false; this.group.add(g);
  },
  _nestLive(t) {
    const P = this.crowd, [ox, oy, od] = this.NO, L = this.ng || (this.ng = { heat: 0.2, toss: 0, out: 0 }), sit = (x, y, z, a, id, o = {}) => P.add(ox + x, oy + y - 0.86, od - z, a, id, t, "sit", { ghost: true, bare: true, puff: L.heat, ...o });
    // toques stay on. That is the rule
    [[-2.5, 1.1, -1.55], [-1.6, 1.1, -1.6], [0.4, 1.1, -1.55], [1.1, 0.6, -0.75], [-2.1, 0.6, -0.75]].forEach(([x, y, z], i) => sit(x, y, z, PI + 0.25 * (hash2(i, 1, 12) - 0.5), 6100 + i));
    sit(-0.6, 0.6, -0.75, PI - 0.3, 6200, { look: this.meLook });
    (this.crewIn || []).slice(0, 3).forEach((look, i) => sit(-1.35 + i * 0.8 + (i ? 0.45 : 0), 0.6, -0.75, PI, 6300 + i, { look }));
    const k = clamp(L.toss, 0, 1); this.ladle.position.set(1.45 + 0.7 * Math.sin(PI * k), 0.6 + 0.9 * Math.sin(PI * k), -0.6 - 0.5 * k); this.ladle.rotation.set(-1.4 * Math.sin(PI * k), -0.8, 0);
    const a = this.steam.geometry.attributes.position.array;
    for (let i = 0; i < a.length / 3; i++) { const u = (t * (0.1 + 0.25 * L.toss) + hash2(i, 1, 14)) % 1; a[i * 3] = 2.2 - (4.8 * hash2(i, 2, 14)) * u + 0.3 * Math.sin(t + i); a[i * 3 + 1] = 1.2 + 2.9 * u - 1.45 * u * u - 0.5 * hash2(i, 4, 14) * u; a[i * 3 + 2] = -1.5 + 3 * (hash2(i, 3, 14) - 0.3) * u; }
    this.steam.geometry.attributes.position.needsUpdate = true;
    this.steam.material.opacity = 0.05 + 0.32 * L.heat + 0.35 * L.toss;
  },
};

export const NestMode = {
  /* Nobody tells you it is here. */
  _nestNear() {
    const st = this.st, run = this.run, q = Math.hypot(st.x - STEP[0], st.d - STEP[1]);
    if (q > 9) return false;
    this._hint("E  ...KNOCK?", 0.2);
    if (this.acts.lift && st.grounded) { this.acts.lift = false; this._enterNest(); }
    return true;
  },
  _enterNest() {
    const run = this.run, st = this.st, W = this.world, first = !this.store.data.cain.nest;
    this._endChain(false); this._tally(); run.runN = "";
    run.phase = "lodge"; run.menu = null; run.nests = (run.nests || 0) + 1; run.lg = { m: "sauna", t: 0, x: 0.22, pot: 0, n: 0, cd: 0 };
    W.lg = W.lg || { tip: 0, hype: 0, me: "stand", on: false };
    W.nest.visible = true; W.ng = { heat: 0.22, toss: 0 };
    st.v = 0; st.steer = 0; st.tuck = false; st.pre = 0; st.butter = null; st.bspin = 0;
    this.rider.show(false); this.storm.points.visible = false; this._lz = 0;
    this.ui.flash(0.8, 400); this.sfx.hiss(0.5); this.ui.zone("THE NEST", -1);
    if (first) { this.store.data.cain.nest = 1; this.store.save(); this._award("YOU FOUND THE NEST", 4200, { quality: "SECRET SPOT. KEEP IT QUIET", kind: "perfect", link: true }); this.sfx.best(); }
  },
  _saunaStep(h) {
    const run = this.run, g = run.lg, P = this.pressed, L = this.world.ng;
    g.t += h; g.cd -= h; L.toss = Math.max(0, L.toss - h * 1.3);
    g.x += h * (0.02 + 0.006 * g.n); L.heat = g.x;
    this._hint("SPACE  THROW WATER      S  GET OUT", 0.2);
    g.txt = fmtPot(g);
    if (P.jump && g.cd <= 0 && g.t > 0.3) {
      // every ladle is worth more than the last, and nobody can say how hot it will get
      g.cd = 0.75; g.n++; g.x += 0.07 + 0.13 * Math.random(); g.pot += Math.round((400 * g.n) / Math.min(4, run.nests) / 10) * 10; L.toss = 1; L.heat = g.x;
      this.sfx.hiss(0.6 + 0.4 * g.x); this.sfx.tick(g.n * 2);
      if (g.x < 1) { if (g.x > HOT) this.sfx.warn(); if (Math.random() < 0.6) this.sfx.hey(); }
    }
    if (g.x >= 1) { this.sfx.lost(); this._leaveNest(false); return; }
    if (P.down) this._leaveNest(true);
  },
  /* out the door and straight into the snow */
  _leaveNest(ok) {
    const run = this.run, st = this.st, W = this.world, g = run.lg || { pot: 0, x: 0, n: 0 };
    run.menu = null; run.lg = null; run.phase = "ride"; run.clock += 4;
    W.nest.visible = false; this.rider.show(true); this.storm.points.visible = true;
    st.x = STEP[0] + FACE[0] * 3; st.d = STEP[1] + FACE[1] * 3; st.y = W.heightAt(st.x, st.d); st.v = 4; st.vyS = 0; st.grounded = true; st.th = st.ph = TURN; st.invuln = 1;
    this.cam.yaw = st.th; this.cam.y = st.y; this.trail.clear(); W.reset(); this.ui.flash(1, 600);
    if (!ok) { this.ui.pop("TOO HOT", g.pot ? "-" + g.pot.toLocaleString("en-US") : "", "THEY CARRIED YOU OUT", "bail"); this.sfx.crowd(0.6); return; }
    this.spray.emit(st.x, st.y + 0.3, -st.d, 0, 5, 0, 60, 9, 1);
    if (!g.n) return;
    const hot = g.x >= HOT;
    run.buzz = 0; run.loose = Math.min(120, 25 + 90 * g.x);
    this.sfx.whoosh(); this.sfx.hey();
    this._award("SNOW PLUNGE", g.pot * (hot ? 2 : 1), { quality: (hot ? "RED HOT X2.  " : "") + "LOOSE FOR " + Math.round(run.loose) + " SECONDS", kind: "perfect", link: true });
  },
  _nestCam() {
    const [x, y, d] = this.world.NO, t = this.t, cam = this.camera, k = this.run.lg ? this.run.lg.x : 0;
    cam.position.set(x + 0.7 + 0.25 * Math.sin(t * 0.3), y + 1.75 + 0.04 * Math.sin(t * 1.7), -d + 2.55);
    cam.lookAt(x + 0.05, y + 1.3, -d - 1.6);
    cam.rotateZ(Math.sin(t * 1.1) * 0.03 * k);
    cam.fov = 72 - 6 * k; cam.updateProjectionMatrix();
  },
};
const fmtPot = (g) => (g.pot ? (g.pot * (g.x >= HOT ? 2 : 1)).toLocaleString("en-US") : "0");
