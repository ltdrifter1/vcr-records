/* WASHOUT — the kit both maps are built from: the colours of a wet coast, second-growth
   timber, what grows under it, dirt, and the trucks. The engine underneath is WHITEOUT's:
   its helpers are imported as they are, and only the shared palette is repainted here,
   before anything is built from it. */
import * as THREE from "../vendor/three.module.min.js";
import { PAL, hash2, vnoise, sstep, mulberry32, paint, merge, box, flat } from "../whiteout/world.js";
import { makeRig } from "../whiteout/rigs.js";

export const C = (h) => new THREE.Color(h);
const repaint = {
  fog: 0xaebab3, skyTop: 0x7b929d, snow: 0x84694b, snowShade: 0x556339, snowDirty: 0x5b4632, ice: 0x9a8260, dye: 0xd8c79a,
  pine: 0x1d3822, pine2: 0x2b4a2c, pineTip: 0x55713e, trunk: 0x4d3b2c, rock: 0x5b605a, rock2: 0x74786c, wood: 0x6a5138, wood2: 0x54402d, woodLight: 0xa88a5e, dark: 0x171a16, glass: 0x6f8a86,
};
for (const k in repaint) PAL[k].setHex(repaint[k]);
export const K = {
  moss: C(0x4f6530), moss2: C(0x6d7f3a), floor: C(0x4b4a2c), needle: C(0x6a4d30), grass: C(0x6f8142), lawn: C(0x5f8240), slash: C(0x83745a), stone: C(0x8b8c82),
  loam: C(0x553a25), dirt: C(0x86654a), hard: C(0xa5835c), dust: C(0xb89a74), gravel: C(0x8d8a80), gravel2: C(0x9f9a8c), tar: C(0x4a5052), tar2: C(0x5a6062), walk: C(0xa5a69c), kerb: C(0xc2c1b4), line: C(0xd9b23c), white: C(0xe7e7dc),
  plank: C(0xa98b60), plank2: C(0x80673f), bark: C(0x5a4632), bark2: C(0x7a4f36), alder: C(0x9b9d90), leaf: C(0x6d8a37), leaf2: C(0x8da447), fern: C(0x5f8a38), fern2: C(0x86a84a), black: C(0x16191a), W: C(0xffffff),
};

/* --- small textures: noise in light and dark, tinted by the vertex colours ------------------------- */
function tex(n, fn) {
  const cv = document.createElement("canvas"); cv.width = cv.height = n;
  const cx = cv.getContext("2d"), im = cx.createImageData(n, n);
  for (let i = 0; i < n * n; i++) { const v = Math.max(0, Math.min(255, fn(i % n, (i / n) | 0, i))); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
  cx.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/* twigs, cones, needles: short strokes, light and dark */
export const floorTex = () => tex(64, (x, y) => 212 + 46 * (hash2(x, y, 3) - 0.5) + (hash2(x >> 2, y, 5) < 0.2 ? -44 : 0) + (hash2(x, y >> 2, 6) < 0.13 ? 34 : 0) + 26 * (vnoise(x / 8, y / 8, 9) - 0.5));
/* packed dirt with stones in it, combed along the way it is ridden */
export const dirtTex = () => tex(64, (x, y) => 218 + 26 * (hash2(x, y, 13) - 0.5) + 30 * (hash2(x, y >> 4, 15) - 0.5) + (hash2(x >> 1, y >> 1, 16) < 0.05 ? 34 : 0) + (hash2(x, y, 17) < 0.05 ? -52 : 0));

export const lambert = (o = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...o });
export const capFog = (mat, cap) => {
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <fog_fragment>", "float fogFactor = min( smoothstep( fogNear, fogFar, vFogDepth ), " + cap + " );\n gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );"); };
  mat.customProgramCacheKey = () => "wcap" + cap;
  return mat;
};
export const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.count = 0; return m; };
export { box, flat, merge, paint, hash2, vnoise, sstep, mulberry32, PAL };

/* --- trees, one unit tall: scale them by the height the survey gives ------------------------------- */
const cyl = (r0, r1, y0, y1, n, col, x = 0, z = 0) => { const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, n, 1, true); g.translate(x, (y0 + y1) / 2, z); return paint(g, typeof col === "function" ? col : flat(col)); };
const skirt = (r, y0, h, n, a, b, rot = 0) => { const g = new THREE.ConeGeometry(r, h, n, 1, true); g.rotateY(rot); g.translate(0, y0 + h / 2, 0); return paint(g, (t, x, y) => t.copy(a).lerp(b, sstep((y - y0) / h) * 0.8)); };
const barkOf = (a, b) => (t, x, y, z, cx) => t.copy(a).lerp(b, hash2(Math.round(cx * 900), Math.round(y * 9), 4));
/* second-growth fir: a long bare pole with the green up top */
export function firGeo(lite) {
  const d = C(0x23402a), g = C(0x35592f), p = [cyl(0.0165, 0.007, -0.02, 0.9, lite ? 3 : 6, barkOf(K.bark, C(0x43352a)))];
  const T = lite ? [[0.115, 0.4, 0.34], [0.085, 0.62, 0.4]] : [[0.12, 0.37, 0.22], [0.112, 0.49, 0.22], [0.095, 0.61, 0.2], [0.072, 0.73, 0.17], [0.045, 0.85, 0.15]];
  T.forEach(([r, y, h], i) => p.push(skirt(r, y, h, lite ? 5 : 7, d, g, i * 0.6)));
  if (!lite) for (let i = 0; i < 5; i++) { const b = new THREE.BoxGeometry(0.05, 0.003, 0.003); b.translate(0.025, 0, 0); b.rotateZ(-0.25); b.rotateY(i * 2.4); b.translate(0, 0.17 + i * 0.045, 0); p.push(paint(b, flat(C(0x4a4438)))); }
  return merge(p);
}
/* red cedar: green nearly to the ground, and it droops */
export function cedarGeo(lite) {
  const d = C(0x2d4a28), g = C(0x5a7436), p = [cyl(0.022, 0.007, -0.02, 0.8, lite ? 3 : 6, barkOf(K.bark2, C(0x5d3f2d)))];
  const T = lite ? [[0.16, 0.14, 0.44], [0.115, 0.45, 0.54]] : [[0.165, 0.13, 0.26], [0.15, 0.29, 0.26], [0.125, 0.46, 0.24], [0.09, 0.63, 0.21], [0.055, 0.8, 0.2]];
  T.forEach(([r, y, h], i) => p.push(skirt(r, y, h, lite ? 5 : 7, d, g, i * 0.5)));
  return merge(p);
}
/* alder and maple: pale stems, light through the leaves */
export function alderGeo(lite) {
  const p = [cyl(0.019, 0.009, -0.02, 0.62, lite ? 3 : 5, barkOf(K.alder, C(0x74776a)))];
  const B = lite ? [[0, 0.68, 0, 0.2]] : [[0.02, 0.62, 0.02, 0.17], [-0.09, 0.72, 0.05, 0.13], [0.07, 0.78, -0.06, 0.14], [0, 0.9, 0.02, 0.1]];
  B.forEach(([x, y, z, r], i) => { const g = new THREE.IcosahedronGeometry(r, 0); g.scale(1, 0.95, 1); g.rotateY(i); g.translate(x, y, z); p.push(paint(g, (t, X, Y, Z, cx, cy) => t.copy(K.leaf).lerp(K.leaf2, sstep((cy - 0.5) / 0.45)))); });
  return merge(p);
}
/* a planted block, ten years on */
export function regenGeo() {
  const d = C(0x2f5230), g = C(0x6f9148);
  return merge([cyl(0.03, 0.01, -0.03, 0.4, 4, K.bark), skirt(0.27, 0.06, 0.5, 6, d, g), skirt(0.19, 0.36, 0.42, 6, d, g, 0.5), skirt(0.1, 0.68, 0.36, 5, d, g, 1)]);
}
/* sword fern: a rosette of bent blades */
export function fernGeo() {
  const v = [], c = [], n = 7;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + (i % 2) * 0.3, s = Math.sin(a), k = Math.cos(a), l = 0.85 + 0.25 * (i % 3) * 0.5, w = 0.13;
    const P = [[-w * 0.4, 0.02, 0.03], [w * 0.4, 0.02, 0.03], [w, 0.42, 0.42 * l], [-w, 0.42, 0.42 * l], [0, 0.3, 0.95 * l]].map(([x, y, z]) => [x * k + z * s, y, z * k - x * s]);
    for (const t of [[0, 1, 2], [0, 2, 3], [3, 2, 4]]) for (const q of t) { v.push(...P[q]); const e = q > 1 ? (q === 4 ? K.fern2 : K.fern) : K.moss; c.push(e.r, e.g, e.b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals();
  // light them from above whichever way they lean, or half of every fern goes black
  const N = g.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, 0, 1, 0);
  return g;
}
/* salal, huckleberry, fireweed: a low clump */
export function bushGeo(a = 0x3f6030, b = 0x7d9a46) {
  const p = [];
  [[0, 0.3, 0, 0.42], [0.4, 0.22, 0.15, 0.32], [-0.3, 0.2, 0.28, 0.3]].forEach(([x, y, z, r], i) => { const g = new THREE.IcosahedronGeometry(r, 0); g.scale(1, 0.85, 1); g.rotateY(i * 1.3); g.translate(x, y, z); p.push(paint(g, (t, X, Y, Z, cx, cy) => t.copy(C(a)).lerp(C(b), sstep(cy / 0.55)))); });
  return merge(p);
}
/* what they left the first time: a stump you could park on, notches and all */
export function stumpGeo() {
  const p = [cyl(1.15, 0.86, -0.4, 1.25, 8, (t, x, y, z, cx, cy) => t.copy(K.bark2).lerp(K.moss, hash2(Math.round(cx * 5), Math.round(cy * 6), 8) < 0.45 ? 0.7 : 0.1))];
  const top = new THREE.CircleGeometry(0.86, 8); top.rotateX(-Math.PI / 2); top.translate(0, 1.25, 0); p.push(paint(top, flat(C(0x8a7252))));
  for (const a of [0.4, 3.3]) { const b = box(0.36, 0.2, 0.16, 0, 0.78, 0.93, flat(K.black)); b.rotateY(a); p.push(b); }
  for (const [x, z] of [[0.3, 0.2], [-0.35, -0.1]]) { const b = new THREE.IcosahedronGeometry(0.3, 0); b.translate(x, 1.4, z); p.push(paint(b, flat(K.fern))); }
  return merge(p);
}
/* fresh ones, in the blocks */
export const cutGeo = () => merge([cyl(0.42, 0.34, -0.3, 0.55, 7, K.bark), (() => { const g = new THREE.CircleGeometry(0.34, 7); g.rotateX(-Math.PI / 2); g.translate(0, 0.55, 0); return paint(g, flat(C(0xc09a66))); })()]);
export function logGeo(top = K.moss) {
  const g = new THREE.CylinderGeometry(0.36, 0.4, 1, 7); g.rotateZ(Math.PI / 2); g.translate(0, 0.28, 0);
  return merge([paint(g, (t, x, y, z, cx, cy) => (Math.abs(cx) > 0.49 ? t.copy(C(0xb08f62)) : t.copy(cy > 0.45 ? top : K.bark)))]);
}
export function rockGeo() {
  const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const j = 0.75 + 0.45 * hash2(Math.round(p.getX(i) * 50), Math.round(p.getY(i) * 50) + Math.round(p.getZ(i) * 50) * 7, 11); p.setXYZ(i, p.getX(i) * j, p.getY(i) * j * 0.75 + 0.15, p.getZ(i) * j); }
  return merge([paint(g, (t, x, y, z, cx, cy) => t.copy(cy > 0.5 ? K.moss : PAL.rock2).lerp(PAL.rock, hash2(Math.round(cx * 9), Math.round(cy * 9), 5) * 0.8))]);
}

/* --- trucks: the ones from the lot at Mount Cain, with the snow swept off --------------------------- */
export function rig(kind, seed, live = false) {
  const r = makeRig(kind, mulberry32(seed), live);
  r.p = r.p.filter((g) => { const c = g.attributes.color, n = Math.min(c.count, 60); for (let i = 0; i < n; i++) { const R = c.getX(i), B = c.getZ(i); if (!(R > 0.97 && B > 0.97) && !(Math.abs(R - 0.397) < 0.02 && Math.abs(B - 0.578) < 0.02)) return true; } return false; });
  return r;
}
/* a bike, seen side on from a car's length away: for racks, tailgates and shop windows */
export function parkedBike(col = 0xc9512f) {
  const p = [], tube = (a, b, w, c) => { const dx = b[0] - a[0], dy = b[1] - a[1], g = box(Math.hypot(dx, dy), w, w, 0, 0, 0, flat(c)); g.rotateZ(Math.atan2(dy, dx)); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0); p.push(g); };
  for (const x of [-0.58, 0.62]) { const w = new THREE.TorusGeometry(0.33, 0.045, 4, 12); w.translate(x, 0.36, 0); p.push(paint(w, flat(K.black))); }
  const c = C(col);
  tube([-0.12, 0.36], [0.42, 0.78], 0.07, c); tube([-0.25, 0.76], [0.42, 0.84], 0.055, c); tube([-0.12, 0.36], [-0.27, 0.86], 0.05, c); tube([-0.58, 0.36], [-0.12, 0.36], 0.045, c); tube([-0.58, 0.36], [-0.25, 0.74], 0.035, c); tube([0.62, 0.36], [0.4, 0.92], 0.06, K.black);
  p.push(box(0.26, 0.05, 0.12, -0.3, 0.92, 0, flat(K.black)), box(0.05, 0.05, 0.74, 0.34, 1.0, 0, flat(K.black)));
  return merge(p);
}
/* over the tailgate, front wheels hanging: how bikes get up a hill here */
export function shuttle(seed = 5) {
  const r = rig("pickup", seed), p = [...r.p], cols = [0xc9512f, 0x2f7f8a, 0xdcb24a, 0x4f8a4c];
  cols.forEach((c, i) => { const b = parkedBike(c); b.rotateZ(0.32); b.translate(-2.25, 0.92, -0.66 + i * 0.44); p.push(b); });
  p.push(box(0.16, 0.7, r.W * 0.98, -2.66, 1.0, 0, flat(C(0x2a3b33))));
  return { geo: merge(p), L: r.L, W: r.W, H: r.H };
}
/* what grows on a stick: name boards, one sheet for all of them */
export function boards(list, heightAt, propMat, postCol = PAL.wood2) {
  const CW = 160, CH = 32, cols = 4, cv = document.createElement("canvas");
  cv.width = CW * cols; cv.height = CH * Math.ceil(list.length / cols);
  const cx = cv.getContext("2d"), pos = [], uv = [], posts = [];
  list.forEach((s, i) => {
    const X = (i % cols) * CW, Y = Math.floor(i / cols) * CH, warn = s.g === -2;
    cx.fillStyle = warn ? "#d9a52b" : s.bg || "#6b5236"; cx.fillRect(X, Y, CW, CH);
    cx.strokeStyle = "#1c1f19"; cx.lineWidth = 2; cx.strokeRect(X + 1, Y + 1, CW - 2, CH - 2);
    cx.textBaseline = "middle"; cx.textAlign = "left"; cx.fillStyle = warn ? "#171a16" : s.fg || "#f0ecdf"; cx.font = '24px "Jersey 10", monospace';
    const dot = s.g >= 0;
    if (dot) cx.fillText(s.t, X + 30, Y + 17, CW - 36); else { cx.textAlign = "center"; cx.fillText(s.t, X + CW / 2, Y + 17, CW - 10); }
    if (dot) {
      const mx = X + 16, my = Y + 16; cx.fillStyle = "#f0ecdf"; cx.fillRect(mx - 10, my - 11, 20, 22); cx.fillStyle = ["#2f8a4a", "#2f6fb0", "#14201f", "#14201f"][s.g]; cx.beginPath();
      if (s.g === 0) cx.arc(mx, my, 7, 0, 7); else if (s.g === 1) cx.rect(mx - 6, my - 6, 12, 12); else for (const o of s.g === 3 ? [-4, 4] : [0]) { const q = s.g === 3 ? 5 : 8; cx.moveTo(mx + o, my - q * 1.3); cx.lineTo(mx + o + q, my); cx.lineTo(mx + o, my + q * 1.3); cx.lineTo(mx + o - q, my); }
      cx.fill();
    }
    const y = heightAt(s.x, s.d), w = s.w || 1.25, h = w * 0.4, rx = s.cs, rd = -s.sn, up = s.up ?? 1.15;
    const q = (u, v) => [s.x + rx * w * u, y + up + h * v, -(s.d + rd * w * u)], u0 = X / cv.width, u1 = (X + CW) / cv.width, v1 = 1 - Y / cv.height, v0 = 1 - (Y + CH) / cv.height;
    for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { pos.push(...q(a, b)); uv.push(a < 0 ? u0 : u1, b ? v1 : v0); }
    for (const [a, b] of [[1, 0], [-1, 0], [-1, 1], [1, 0], [-1, 1], [1, 1]]) { const p = q(a, b); pos.push(p[0] + s.sn * 0.13, p[1], p[2] - s.cs * 0.13); uv.push(a > 0 ? u0 : u1, b ? v1 : v0); } // reads the right way from the other side too
    if (!s.bare) for (const e of [-0.8, 0.8]) posts.push([s.x + rx * w * e + s.sn * 0.06, y, s.d + rd * w * e + s.cs * 0.06, up + h]);
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter;
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  const out = new THREE.Group(), face = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, fog: true, color: 0xd2d2c6 }));
  out.add(face); out.face = face;
  if (posts.length) { const pm = inst(merge([box(0.1, 1, 0.1, 0, 0.5, 0, flat(postCol))]), propMat, posts.length), M = new THREE.Matrix4(); pm.count = posts.length; posts.forEach(([x, y, d, u], i) => pm.setMatrixAt(i, M.makeScale(1, u + 0.35, 1).setPosition(x, y - 0.3, -d))); pm.computeBoundingSphere(); out.add(pm); }
  return out;
}
