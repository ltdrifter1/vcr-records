/* WASHOUT — rain, dust, a headlamp, a cat, tapes in the air and the thing that says where to throw them. */
import * as THREE from "../vendor/three.module.min.js";
import { C, K, box, flat, merge, mulberry32, lambert } from "./kit.js";

/* It is the wet coast. Short streaks in a box round the lens. */
export class Rain {
  constructor(scene, n = 900) {
    this.n = n; this.box = 34; const R = mulberry32(77); this.o = Float32Array.from({ length: n * 3 }, () => R() * this.box); this.p = new Float32Array(n * 6); this.k = 0; this.t = 0;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(this.p, 3)); this.m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xc4d0d2, transparent: true, opacity: 0.34, fog: true, depthWrite: false })); this.m.frustumCulled = false; this.m.visible = false; scene.add(this.m);
  }
  update(dt, cam, k) {
    this.k += (k - this.k) * Math.min(1, dt * 0.8); this.m.visible = this.k > 0.04; if (!this.m.visible) return; this.t += dt;
    const B = this.box, { o, p, n } = this, c = cam.position, m = Math.floor(n * Math.min(1, this.k)); this.m.geometry.setDrawRange(0, m * 2);
    for (let i = 0; i < m; i++) { const j = i * 3, q = i * 6, f = 21 + (i % 7), w = (v, a) => a + ((((v - a) % B) + B) % B) - B / 2, x = w(o[j] + this.t * 2.4, c.x), y = w(o[j + 1] - this.t * f, c.y), z = w(o[j + 2], c.z); p[q] = x; p[q + 1] = y; p[q + 2] = z; p[q + 3] = x - 0.07; p[q + 4] = y + 0.62; p[q + 5] = z; }
    this.m.geometry.attributes.position.needsUpdate = true;
  }
}

/* Gravel dust: hangs there behind you, and thins out. */
export class Dust {
  constructor(scene, n = 160) {
    this.n = n; this.i = 0; this.P = new Float32Array(n * 3).fill(-9999); this.V = new Float32Array(n * 3); this.L = new Float32Array(n); this.M = new Float32Array(n); this.A = new Float32Array(n); this.S = new Float32Array(n);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(this.P, 3)); g.setAttribute("al", new THREE.BufferAttribute(this.A, 1)); g.setAttribute("sz", new THREE.BufferAttribute(this.S, 1));
    const mat = new THREE.PointsMaterial({ color: 0xb8a88c, size: 1, sizeAttenuation: true, fog: true, transparent: true, opacity: 1, depthWrite: false });
    mat.onBeforeCompile = (s) => { s.vertexShader = "attribute float al; attribute float sz; varying float vA;\n" + s.vertexShader.replace("#include <logdepthbuf_vertex>", "vA = al; gl_PointSize = min( gl_PointSize * sz, 46.0 );\n#include <logdepthbuf_vertex>"); s.fragmentShader = "varying float vA;\n" + s.fragmentShader.replace("#include <opaque_fragment>", "vec2 q = gl_PointCoord - 0.5; float d = dot( q, q ); if ( d > 0.23 || fract( sin( dot( floor( gl_PointCoord * 9.0 ), vec2( 12.9, 78.2 ) ) + vA * 3.0 ) * 43758.5 ) > vA * ( 1.5 - d * 5.0 ) ) discard;\n#include <opaque_fragment>"); };
    mat.customProgramCacheKey = () => "dust"; this.points = new THREE.Points(g, mat); this.points.frustumCulled = false; scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, n, spread, size, life = 1.7) { while (n-- > 0) { const i = this.i++ % this.n, j = i * 3, r = () => (Math.random() - 0.5) * spread; this.P[j] = x + r() * 0.4; this.P[j + 1] = y; this.P[j + 2] = z + r() * 0.4; this.V[j] = vx + r(); this.V[j + 1] = vy * (0.6 + Math.random()); this.V[j + 2] = vz + r(); this.L[i] = this.M[i] = life * (0.7 + 0.6 * Math.random()); this.S[i] = size; } }
  update(dt, w) {
    for (let i = 0; i < this.n; i++) { if (this.L[i] <= 0) continue; const j = i * 3; this.L[i] -= dt; if (this.L[i] <= 0) { this.P[j + 1] = -9999; this.A[i] = 0; continue; } const k = 1 - Math.min(1, dt * 1.8); this.V[j] = this.V[j] * k + w * dt; this.V[j + 1] *= k; this.V[j + 2] *= k; this.P[j] += this.V[j] * dt; this.P[j + 1] += this.V[j + 1] * dt; this.P[j + 2] += this.V[j + 2] * dt; this.S[i] += dt * 1.7; this.A[i] = 0.42 * Math.min(1, (this.L[i] / this.M[i]) * 1.4); }
    const a = this.points.geometry.attributes; a.position.needsUpdate = a.al.needsUpdate = a.sz.needsUpdate = true;
  }
  clear() { this.L.fill(0); this.A.fill(0); for (let i = 0; i < this.n; i++) this.P[i * 3 + 1] = -9999; }
}

/* Lights on the bars and the lid. Off, it costs nothing. */
export class Lamp {
  constructor(scene) { this.l = new THREE.SpotLight(0xfff2d6, 0, 90, 0.62, 0.75, 0.9); this.g = new THREE.PointLight(0xffdca8, 0, 9, 1.4); this.scene = scene; scene.add(this.l, this.l.target, this.g); this.l.visible = this.g.visible = false; }
  on(v) { this.l.visible = this.g.visible = v; }
  at(st, k) { const sn = Math.sin(st.ph), cs = Math.cos(st.ph), l = this.l; l.position.set(st.x + sn * 0.6, st.y + 1.75, -(st.d + cs * 0.6)); l.target.position.set(st.x + sn * 14, st.y + 0.7 + (st.slope || 0) * 12, -(st.d + cs * 14)); l.intensity = 130 * k; this.g.position.set(st.x - sn, st.y + 2.2, -(st.d - cs)); this.g.intensity = 5 * k; }
}

/* The one you do not hear. Vancouver Island has a lot of them. */
export class Cat {
  constructor(scene) {
    this.m = lambert(); this.root = new THREE.Group(); const t = C(0xa8845a), d = C(0x7c5f40), w = C(0xe0d2b4), b = (W, h, l, x, y, z, c) => box(W, h, l, x, y, z, flat(c));
    this.root.add(new THREE.Mesh(merge([b(0.34, 0.4, 1.05, 0, 0.72, 0, t), b(0.24, 0.12, 0.9, 0, 0.53, 0, w), b(0.3, 0.42, 0.34, 0, 0.8, -0.5, t)]), this.m));
    this.head = new THREE.Mesh(merge([b(0.27, 0.25, 0.27, 0, 0, 0, t), b(0.16, 0.12, 0.13, 0, -0.06, -0.17, w), b(0.07, 0.09, 0.05, -0.1, 0.15, 0.03, d), b(0.07, 0.09, 0.05, 0.1, 0.15, 0.03, d)]), this.m); this.head.position.set(0, 0.96, -0.76); this.root.add(this.head);
    const eye = new THREE.MeshBasicMaterial({ color: 0xd9ff7a, fog: false }); this.eyes = new THREE.Mesh(merge([b(0.055, 0.045, 0.02, -0.07, 0.03, -0.145, K.W), b(0.055, 0.045, 0.02, 0.07, 0.03, -0.145, K.W)]), eye); this.head.add(this.eyes);
    this.legs = [[-0.13, -0.42], [0.13, -0.42], [-0.13, 0.42], [0.13, 0.42]].map(([x, z]) => { const g = new THREE.Group(); g.position.set(x, 0.62, z); g.add(new THREE.Mesh(merge([b(0.1, 0.62, 0.12, 0, -0.31, 0, t), b(0.11, 0.07, 0.17, 0, -0.6, -0.03, d)]), this.m)); this.root.add(g); return g; });
    this.tail = new THREE.Group(); this.tail.position.set(0, 0.82, 0.52); this.tail.add(new THREE.Mesh(merge([b(0.08, 0.08, 0.8, 0, 0, 0.4, t), b(0.09, 0.09, 0.16, 0, 0, 0.82, d)]), this.m)); this.root.add(this.tail); this.root.scale.setScalar(1.3); scene.add(this.root); this.t = 0; this.show(false);
  }
  show(v) { this.root.visible = v; }
  at(x, y, d, ph, v, dt) { this.t += dt * (3 + v * 0.75); const r = this.root, s = Math.sin(this.t), c = Math.cos(this.t), k = Math.min(1, v / 8); r.position.set(x, y + 0.13 * Math.abs(s) * k, -d); r.rotation.set(0.1 * c * k, -ph, 0, "YXZ"); this.legs.forEach((l, i) => (l.rotation.x = (i < 2 ? s : -s) * 0.85 * k + (i % 2) * 0.18 * c * k)); this.tail.rotation.x = -0.35 + 0.2 * s; this.head.rotation.x = -0.1 * c * k; }
}

/* A VHS on its way to somebody's porch. */
export class Tapes {
  constructor(scene) { this.g = merge([box(0.4, 0.09, 0.24, 0, 0, 0, flat(K.black)), box(0.26, 0.02, 0.17, 0, 0.05, 0, flat(C(0xe6c35c))), box(0.08, 0.025, 0.08, -0.07, 0.055, 0, flat(C(0xf0ecdf))), box(0.08, 0.025, 0.08, 0.07, 0.055, 0, flat(C(0xf0ecdf)))]); this.g.scale(1.5, 1.5, 1.5); this.scene = scene; this.m = lambert(); this.list = []; }
  throw(a, b, T, done) { const m = new THREE.Mesh(this.g, this.m); this.scene.add(m); this.list.push({ m, a, b, T, t: 0, done, r: Math.random() * 6 }); }
  update(dt) { for (const q of this.list) { if (q.rest) { if ((q.rest -= dt) <= 0) { this.scene.remove(q.m); q.dead = 1; } continue; } q.t += dt; const k = Math.min(1, q.t / q.T), y = q.a[1] + (q.b[1] - q.a[1]) * k + 4 * k * (1 - k) * (1.1 + q.T); q.m.position.set(q.a[0] + (q.b[0] - q.a[0]) * k, y, -(q.a[2] + (q.b[2] - q.a[2]) * k)); q.m.rotation.set(0.3 * (1 - k), q.r + q.t * 11 * (1 - k * 0.3), 0); if (k >= 1) { q.rest = 6; q.m.position.y = q.b[1] + 0.08; q.done(); } } this.list = this.list.filter((q) => !q.dead); }
  clear() { for (const q of this.list) this.scene.remove(q.m); this.list = []; }
}

/* Somewhere to be: a post of light you can see over the roofs. */
export class Marker {
  constructor(scene) {
    const g = new THREE.CylinderGeometry(0.55, 0.55, 26, 8, 1, true); g.translate(0, 13, 0); this.root = new THREE.Group(); this.post = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xe6c35c, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    const a = new THREE.ConeGeometry(0.7, 1.1, 4); a.rotateX(Math.PI); this.tip = new THREE.Mesh(a, new THREE.MeshBasicMaterial({ color: 0xe6c35c, fog: false })); const r = new THREE.TorusGeometry(2, 0.12, 4, 18); r.rotateX(Math.PI / 2); this.ring = new THREE.Mesh(r, this.tip.material); this.root.add(this.post, this.tip, this.ring); scene.add(this.root); this.show(false);
  }
  show(v) { this.root.visible = v; }
  at(x, y, d, t, r = 2, col = 0xe6c35c) { this.show(true); this.root.position.set(x, y, -d); this.tip.position.y = 4.4 + Math.sin(t * 4) * 0.35; this.tip.rotation.y = t * 2; this.ring.scale.set(r / 2, 1, r / 2); this.ring.position.y = 0.25 + 0.1 * Math.sin(t * 4); this.tip.material.color.setHex(col); this.post.material.color.setHex(col); }
}
