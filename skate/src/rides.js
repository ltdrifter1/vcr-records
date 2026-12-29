/* The trucks and vans on the Island roads. One sheet and one mesh each, moved about by the timetable in traffic.js.
   White logging pickups with a headache rack, and old pop-top campers. Nobody's badge is on any of them. */

import { Matrix4, Mesh, Vector3 } from "../vendor/three.min.js";
import { Builder } from "./builder.js";
import { V } from "./shapes.js";
import { toMesh } from "./bake.js";
import { material, pixelTexture } from "./ps1.js";
import { canvas, coat, crush, rng, speck } from "./textures.js";

const W = 256, H = 128, rect = (x, c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
const disc = (x, c, a, b, r) => { x.fillStyle = c; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); };

const brush = (x, q, cols, r) => { const [c, y] = canvas(q[2], q[3]); coat(y, q[2], q[3], cols, r, { contrast: 0.5 }); x.drawImage(c, q[0], q[1]); };

/* Where things are on a sheet: x, y, w, h. The front of the vehicle is at the left of every side view. */
const T = { side: [0, 0, 160, 40], glass: [0, 40, 100, 26], face: [160, 0, 72, 40], tail: [160, 40, 72, 30], shield: [100, 40, 60, 26], back: [0, 66, 60, 26], white: [232, 0, 24, 24], dark: [232, 24, 24, 16], steel: [232, 40, 24, 24], mesh: [60, 66, 60, 26], tyre: [120, 66, 26, 26], plate: [146, 66, 14, 26], red: [160, 72, 16, 16], wood: [176, 72, 16, 16], amber: [192, 72, 16, 16], flag: [208, 72, 24, 16], bed: [0, 92, 60, 30], box: [60, 92, 60, 22] };

function truckSheet() {
  const [c, x] = canvas(W, H), r = rng(77);
  const paint = (q, cols) => brush(x, q, cols, r);
  const white = ["#dfded2", "#ebeadf"];
  rect(x, "#24292a", 0, 0, W, H);
  paint(T.side, white); paint(T.white, white); paint(T.face, white); paint(T.tail, white); paint(T.back, white);
  /* Down the side: wing, two doors, bed. Then a week of logging road up the bottom of it. */
  { const [a, b, w, h] = T.side;
    for (const d of [47, 74, 101]) rect(x, "#a3a399", a + d, b + 2, 1, h - 10);
    rect(x, "#c9c8bc", a, b + 11, w, 1); rect(x, "#b5b4a8", a, b + 12, w, 1);
    for (const d of [68, 95]) rect(x, "#7c7f79", a + d, b + 8, 5, 2);
    x.fillStyle = "#33403f"; x.font = '700 11px "Chakra"'; x.fillText("808", a + 51, b + 26);
    rect(x, "#e6c46a", a, b + 7, 4, 4); rect(x, "#a04a3a", a + w - 4, b + 6, 4, 12);
    for (let i = 0; i < 260; i++) { const y = r() ** 2; rect(x, r() < 0.5 ? "#a19882" : "#8d846f", a + r() * w, b + h - 1 - y * 20, 1 + r() * 3, 1); }
    rect(x, "#7c7462", a, b + h - 4, w, 4); rect(x, "#3b4140", a + 40, b + h - 3, 62, 3);
    for (const d of [27, 130]) { disc(x, "#1d2120", a + d, b + h + 1, 17); rect(x, "#1d2120", a + d - 17, b + h, 34, 1); } }
  paint(T.glass, white); paint(T.shield, white); // after the wheel arches, which spill
  { const [a, b, w] = T.glass; rect(x, "#2c3837", a + 3, b + 3, 42, 21); rect(x, "#2c3837", a + 50, b + 3, 42, 21);
    x.fillStyle = "#6f8b86"; for (const d of [8, 58]) { x.beginPath(); x.moveTo(a + d, b + 24); x.lineTo(a + d + 12, b + 3); x.lineTo(a + d + 18, b + 3); x.lineTo(a + d + 6, b + 24); x.fill(); }
    disc(x, "#1a201f", a + 32, b + 13, 5); rect(x, "#1a201f", a + 26, b + 17, 13, 7); rect(x, "#8d4a3a", a + 27, b + 7, 10, 3); rect(x, "#8d4a3a", a + 23, b + 10, 6, 1); // the driver, cap on
    rect(x, "#8a8d86", a + w - 5, b, 1, 26); }
  { const [a, b, w] = T.shield; rect(x, "#2c3837", a + 3, b + 3, w - 6, 21); x.fillStyle = "#6f8b86"; x.beginPath(); x.moveTo(a + 8, b + 24); x.lineTo(a + 22, b + 3); x.lineTo(a + 32, b + 3); x.lineTo(a + 18, b + 24); x.fill(); disc(x, "#1a201f", a + 42, b + 14, 4); rect(x, "#1a201f", a + 37, b + 18, 11, 6); rect(x, "#1a201f", a + 30, b + 20, 24, 1); }
  { const [a, b, w] = T.back; rect(x, "#2c3837", a + 6, b + 3, w - 12, 17); }
  { const [a, b, w, h] = T.face; rect(x, "#24292a", a + 14, b + 7, 44, 20); for (let i = 0; i < 3; i++) rect(x, "#9ba09a", a + 14, b + 10 + i * 6, 44, 2); rect(x, "#9ba09a", a + 35, b + 7, 2, 20);
    for (const d of [2, 60]) { rect(x, "#7c7f79", a + d, b + 6, 10, 14); rect(x, "#efe9cd", a + d + 1, b + 8, 8, 9); rect(x, "#d99a4e", a + d + 1, b + 18, 8, 2); }
    for (const d of [20, 28, 42, 50]) rect(x, "#e0a050", a + d, b + 2, 3, 2); // running lights
    rect(x, "#8d846f", a, b + h - 8, w, 8); }
  { const [a, b, w, h] = T.tail; rect(x, "#b5b4a8", a + 10, b + 3, w - 20, 1); rect(x, "#b5b4a8", a + 10, b + h - 9, w - 20, 1); rect(x, "#7c7f79", a + 30, b + 6, 12, 3); for (const d of [1, w - 8]) { rect(x, "#a04a3a", a + d, b + 3, 7, 16); rect(x, "#d9d5c4", a + d, b + 12, 7, 4); }
    for (let i = 0; i < 120; i++) rect(x, r() < 0.5 ? "#a19882" : "#8d846f", a + r() * w, b + h - 1 - r() ** 2 * 18, 1 + r() * 3, 1); rect(x, "#d9d5c4", a + 29, b + h - 8, 14, 5); }
  paint(T.steel, ["#4b514f", "#5b625f"]); paint(T.dark, ["#222726", "#2b3130"]); paint(T.bed, ["#3a403e", "#474d4a"]);
  for (let i = 0; i < 7; i++) rect(x, "#2e3432", T.bed[0], T.bed[1] + 2 + i * 4, 60, 1);
  { const [a, b, w, h] = T.mesh; rect(x, "#1d2322", a, b, w, h); for (let i = 0; i < 6; i++) { rect(x, "#6a716d", a, b + 1 + i * 4, w, 2); rect(x, "#858b85", a, b + 1 + i * 4, w, 1); } } // louvres
  { const [a, b] = T.tyre; rect(x, "#1d2120", a, b, 26, 26); disc(x, "#262b2a", a + 13, b + 13, 13); disc(x, "#a9aca3", a + 13, b + 13, 7.4); disc(x, "#6a716d", a + 13, b + 13, 3); for (let i = 0; i < 8; i++) { const t = i * 0.785; rect(x, "#4b514f", a + 12.4 + Math.cos(t) * 5.3, b + 12.4 + Math.sin(t) * 5.3, 1.4, 1.4); } }
  { const [a, b, w, h] = T.plate; rect(x, "#2b302f", a, b, w, h); for (let i = 0; i < 9; i++) rect(x, "#363c3a", a + (i % 2) * 4, b + i * 3, 8, 1); } // tread
  { const [a, b, w, h] = T.box; rect(x, "#9da19a", a, b, w, h); for (let i = 0; i < 80; i++) rect(x, i % 2 ? "#b4b8b0" : "#868b84", a + (i * 7) % w, b + ((i * 13) % h), 2, 1); rect(x, "#6a716d", a, b + 6, w, 1); rect(x, "#4b514f", a + 26, b + 4, 7, 5); } // toolbox
  rect(x, "#9c4a36", ...T.red); rect(x, "#7f3a2a", T.red[0] + 4, T.red[1] + 5, 8, 6); rect(x, "#a3927a", ...T.wood); disc(x, "#c2b190", T.wood[0] + 8, T.wood[1] + 8, 7); disc(x, "#a3927a", T.wood[0] + 8, T.wood[1] + 8, 4.4); disc(x, "#c2b190", T.wood[0] + 8, T.wood[1] + 8, 2);
  rect(x, "#e0a050", ...T.amber); rect(x, "#f1cf86", T.amber[0] + 3, T.amber[1] + 3, 6, 6); rect(x, "#c9623a", ...T.flag);
  speck(x, W, H, 160, ["rgba(60,58,48,.18)"], r, 1);
  crush(c, x, 40);
  return c;
}

function vanSheet() {
  const [c, x] = canvas(W, H), r = rng(131);
  const paint = (q, cols) => brush(x, q, cols, r);
  const cream = ["#d8d3c0", "#e3dfcd"], grey = ["#cfcfca", "#dbdbd6"]; // the grey takes whatever colour the van is
  rect(x, "#24292a", 0, 0, W, H);
  paint(T.side, grey); paint(T.face, grey); paint(T.tail, grey); paint(T.white, cream); paint(T.back, cream);
  { const [a, b, w, h] = T.side; rect(x, "#a9a9a2", a, b + 13, w, 1); rect(x, "#ededea", a, b + 14, w, 1);
    for (const d of [38, 72, 76]) rect(x, "#9a9a94", a + d, b + 1, 1, h - 8); rect(x, "#9a9a94", a + 72, b + 18, 74, 1); rect(x, "#6f726c", a + 32, b + 8, 5, 2); rect(x, "#6f726c", a + 78, b + 8, 2, 5);
    for (let i = 0; i < 6; i++) rect(x, "#8a8d86", a + 140, b + 3 + i * 2, 11, 1); rect(x, "#d99a4e", a, b + 8, 4, 3); rect(x, "#a04a3a", a + w - 3, b + 6, 3, 9);
    for (let i = 0; i < 130; i++) rect(x, "#a29a88", a + r() * w, b + h - 1 - r() ** 2 * 12, 1 + r() * 2, 1); rect(x, "#4b5250", a, b + h - 3, w, 3);
    for (const d of [25, 126]) { disc(x, "#1d2120", a + d, b + h + 1, 14); rect(x, "#1d2120", a + d - 14, b + h, 28, 1); } }
  paint(T.glass, cream); paint(T.shield, cream);
  { const [a, b] = T.glass; for (const [d, w] of [[4, 22], [31, 30], [66, 29]]) { rect(x, "#2c3837", a + d, b + 4, w, 18); if (d > 10) { for (let k = 0; k < w - 4; k += 3) rect(x, k % 2 ? "#a4553f" : "#c08a5a", a + d + 2 + k, b + 5, 2, 16); rect(x, "#e0dccb", a + d + 2, b + 5, w - 4, 1); } } // curtains drawn in the back
    x.fillStyle = "#6f8b86"; x.beginPath(); x.moveTo(a + 7, b + 22); x.lineTo(a + 15, b + 4); x.lineTo(a + 19, b + 4); x.lineTo(a + 11, b + 22); x.fill(); disc(x, "#1a201f", a + 20, b + 13, 4); rect(x, "#1a201f", a + 15, b + 17, 11, 5); }
  { const [a, b, w] = T.shield; rect(x, "#2c3837", a + 3, b + 2, w - 6, 21); x.fillStyle = "#6f8b86"; x.beginPath(); x.moveTo(a + 8, b + 23); x.lineTo(a + 20, b + 2); x.lineTo(a + 31, b + 2); x.lineTo(a + 19, b + 23); x.fill(); disc(x, "#1a201f", a + 43, b + 12, 4); rect(x, "#1a201f", a + 38, b + 16, 11, 7); }
  { const [a, b, w] = T.back; rect(x, "#2c3837", a + 6, b + 3, w - 12, 19); for (let k = 0; k < 7; k++) rect(x, k % 2 ? "#a4553f" : "#c08a5a", a + 9 + k * 6, b + 5, 5, 15); }
  { const [a, b, w, h] = T.face; rect(x, "#3a403e", a + 4, b + 8, w - 8, 13); for (let i = 0; i < 4; i++) rect(x, "#565d5a", a + 4, b + 10 + i * 3, w - 8, 1); for (const d of [13, w - 13]) { disc(x, "#8a8d86", a + d, b + 14, 7); disc(x, "#efe9cd", a + d, b + 14, 5.4); } rect(x, "#d99a4e", a + 4, b + 23, 9, 3); rect(x, "#d99a4e", a + w - 13, b + 23, 9, 3); rect(x, "#a29a88", a, b + h - 6, w, 6); }
  { const [a, b, w, h] = T.tail; for (const d of [2, w - 9]) { rect(x, "#a04a3a", a + d, b + 4, 7, 14); rect(x, "#d99a4e", a + d, b + 4, 7, 4); rect(x, "#d9d5c4", a + d, b + 14, 7, 4); } rect(x, "#9a9a94", a + 12, b + 2, 1, h - 6); rect(x, "#9a9a94", a + w - 13, b + 2, 1, h - 6); rect(x, "#d9d5c4", a + 28, b + 12, 16, 6); rect(x, "#8a8d86", a + 32, b + 5, 8, 2); }
  paint(T.steel, ["#6a6f6a", "#7c817b"]); paint(T.dark, ["#222726", "#2b3130"]);
  { const [a, b, w, h] = T.mesh; rect(x, "#8a9a86", a, b, w, h); for (let i = 0; i < 20; i++) rect(x, "#7a8a78", a + i * 3, b, 1, h); rect(x, "#4a5753", a + 18, b + 7, 24, 12); } // the canvas of the pop-top
  { const [a, b] = T.tyre; rect(x, "#1d2120", a, b, 26, 26); disc(x, "#262b2a", a + 13, b + 13, 13); disc(x, "#d8d3c0", a + 13, b + 13, 7.4); disc(x, "#8a8d86", a + 13, b + 13, 4); }
  { const [a, b, w, h] = T.plate; rect(x, "#2b302f", a, b, w, h); }
  rect(x, "#6f958e", ...T.red); rect(x, "#e0dccb", T.red[0] + 6, T.red[1], 4, 16); rect(x, "#a3927a", ...T.wood); rect(x, "#c0ab60", ...T.amber); rect(x, "#a4553f", ...T.flag); rect(x, "#e0dccb", T.flag[0], T.flag[1] + 6, 24, 4);
  speck(x, W, H, 120, ["rgba(60,58,48,.16)"], r, 1);
  crush(c, x, 40);
  return c;
}

/* Small kit for drawing a body from the sheet. +z is forward. */
function kit(b) {
  const uv = (q, u0 = 0, u1 = 1, v0 = 0, v1 = 1) => [(q[0] + 0.5 + (q[2] - 1) * u0) / W, 1 - (q[1] + 0.5 + (q[3] - 1) * v1) / H, (q[0] + 0.5 + (q[2] - 1) * u1) / W, 1 - (q[1] + 0.5 + (q[3] - 1) * v0) / H];
  const q = (A, B, C, D, r, tint, ...cut) => b.quad("sheet", A, B, C, D, { surf: null, uv: uv(r, ...cut), tint, bake: false, cell: 1.6 });
  const o = {
    q,
    /* Both sides at once. x0 is the half width at the bottom, x1 at the top. zf0/zf1: where the front edge is, bottom and top. */
    sides(r, y0, y1, zb, zf, x0, x1 = x0, tint, zb1 = zb, zf1 = zf) {
      q(V(x0, y0, zf), V(x0, y0, zb), V(x1, y1, zb1), V(x1, y1, zf1), r, tint);
      q(V(-x0, y0, zb), V(-x0, y0, zf), V(-x1, y1, zf1), V(-x1, y1, zb1), r, tint, 1, 0);
    },
    front(r, y0, y1, z0, z1, x0, x1 = x0, tint) { q(V(-x0, y0, z0), V(x0, y0, z0), V(x1, y1, z1), V(-x1, y1, z1), r, tint); },
    rear(r, y0, y1, z0, z1, x0, x1 = x0, tint) { q(V(x0, y0, z0), V(-x0, y0, z0), V(-x1, y1, z1), V(x1, y1, z1), r, tint); },
    top(r, y0, y1, zb, zf, x0, x1 = x0, tint) { q(V(-x1, y1, zf), V(x1, y1, zf), V(x0, y0, zb), V(-x0, y0, zb), r, tint); },
    box(r, x0, y0, z0, x1, y1, z1, tint = [1, 1, 1]) {
      const d = tint.map((v) => v * 0.86);
      q(V(x0, y0, z1), V(x1, y0, z1), V(x1, y1, z1), V(x0, y1, z1), r, d); q(V(x1, y0, z0), V(x0, y0, z0), V(x0, y1, z0), V(x1, y1, z0), r, d);
      q(V(x1, y0, z1), V(x1, y0, z0), V(x1, y1, z0), V(x1, y1, z1), r, d); q(V(x0, y0, z0), V(x0, y0, z1), V(x0, y1, z1), V(x0, y1, z0), r, d);
      q(V(x0, y1, z1), V(x1, y1, z1), V(x1, y1, z0), V(x0, y1, z0), r, tint);
    },
    wheel(x, z, r, w) {
      const n = 8, at = (i) => { const a = ((i + 0.5) / n) * Math.PI * 2; return [r + Math.cos(a) * r, z + Math.sin(a) * r]; }, s = Math.sign(x), xo = x + (s * w) / 2, xi = x - (s * w) / 2, [a, c] = [T.tyre[0], T.tyre[1]];
      const U = (i) => { const t = ((i + 0.5) / n) * Math.PI * 2; return [(a + 13 + Math.sin(t) * 12) / W, 1 - (c + 13 - Math.cos(t) * 12) / H]; };
      for (let i = 0; i < n; i++) {
        const [y0, z0] = at(i), [y1, z1] = at(i + 1), hub = [(a + 13) / W, 1 - (c + 13) / H];
        if (s > 0) { b.tri("sheet", V(xo, r, z), V(xo, y0, z0), V(xo, y1, z1), { surf: null, bake: false, uv: [...hub, ...U(i), ...U(i + 1)] }); q(V(xo, y1, z1), V(xo, y0, z0), V(xi, y0, z0), V(xi, y1, z1), T.plate); }
        else { b.tri("sheet", V(xo, r, z), V(xo, y1, z1), V(xo, y0, z0), { surf: null, bake: false, uv: [...hub, ...U(i + 1), ...U(i)] }); q(V(xo, y0, z0), V(xo, y1, z1), V(xi, y1, z1), V(xi, y0, z0), T.plate); }
      }
    },
  };
  return o;
}

function truck(b) {
  const k = kit(b), X = 1, y0 = 0.62, belt = 1.34;
  k.box(T.dark, -0.7, 0.42, -2.9, 0.7, 0.66, 2.9);
  for (const z of [2.02, -1.98]) for (const s of [-1, 1]) k.wheel(s * 0.86, z, 0.44, 0.3);
  k.sides(T.side, y0 - 0.06, belt, -3.02, 3.02, X, X * 0.97);
  /* Bonnet, screen, roof, back of the cab. */
  k.top(T.white, belt, belt - 0.07, 1.3, 3.02, X * 0.97, X * 0.9);
  k.front(T.face, y0 - 0.04, belt - 0.07, 3.03, 3, X, X * 0.9);
  k.front(T.shield, belt, 2.02, 1.34, 0.72, X * 0.95, X * 0.8);
  k.sides(T.glass, belt, 2.02, -0.82, 1.34, X * 0.97, X * 0.82, [1, 1, 1], -0.76, 0.72);
  k.top(T.white, 2.02, 2.02, -0.76, 0.72, X * 0.82, X * 0.82, [1.06, 1.06, 1.04]);
  k.rear(T.back, belt - 0.5, 2.02, -0.82, -0.76, X * 0.95, X * 0.82);
  /* An open bed you can see into. */
  k.top(T.bed, 0.86, 0.86, -3, -0.82, 0.86);
  for (const s of [-1, 1]) { const A = [V(s * 0.84, 0.86, -3), V(s * 0.84, 0.86, -0.82), V(s * 0.84, belt, -0.82), V(s * 0.84, belt, -3)]; if (s > 0) A.unshift(A.pop()), k.q(A[1], A[2], A[3], A[0], T.bed, [0.8, 0.8, 0.8]); else k.q(A[1], A[0], A[3], A[2], T.bed, [0.8, 0.8, 0.8]); k.q(V(s > 0 ? 0.84 : -X, belt, -0.82), V(s > 0 ? X : -0.84, belt, -0.82), V(s > 0 ? X : -0.84, belt, -3.02), V(s > 0 ? 0.84 : -X, belt, -3.02), T.white); }
  k.rear(T.tail, y0, belt, -3.03, -3.03, X); k.front(T.bed, 0.86, belt, -2.97, -2.97, 0.84); k.box(T.white, -0.86, belt - 0.04, -3.03, 0.86, belt, -2.97);
  /* Bumpers, mirrors, steps. */
  k.box(T.steel, -1.02, 0.44, 3, 1.02, 0.72, 3.16, [1.5, 1.5, 1.45]); k.box(T.steel, -0.98, 0.46, -3.16, 0.98, 0.66, -3.02, [1.5, 1.5, 1.45]); k.box(T.dark, -0.07, 0.36, -3.3, 0.07, 0.48, -3.1);
  for (const s of [-1, 1]) { k.box(T.dark, s * 1.14 - 0.11, belt + 0.04, 1.02, s * 1.14 + 0.11, belt + 0.36, 1.12); k.box(T.steel, s * 0.98 - 0.09, 0.42, -0.7, s * 0.98 + 0.09, 0.5, 1.2); }
  /* The headache rack: a steel frame bolted to the bed rails, louvred over the back window, lights along the top. */
  const z = -0.96, c = [1, 1, 1];
  for (const s of [-1, 1]) {
    k.box(T.steel, s * 0.9 - 0.05, belt, z - 0.05, s * 0.9 + 0.05, 2.14, z + 0.05, c); k.box(T.steel, s * 0.9 - 0.05, belt, z - 0.5, s * 0.9 + 0.05, belt + 0.07, z, c);
    k.q(V(s * 0.9, belt + 0.04, z - 0.5), V(s * 0.9, belt + 0.04, z - 0.42), V(s * 0.9, 1.92, z), V(s * 0.9, 1.84, z - 0.03), T.steel, c); k.q(V(s * 0.9, belt + 0.04, z - 0.42), V(s * 0.9, belt + 0.04, z - 0.5), V(s * 0.9, 1.84, z - 0.03), V(s * 0.9, 1.92, z), T.steel, c);
    k.box(T.white, s * 0.62 - 0.1, 2.2, z - 0.05, s * 0.62 + 0.1, 2.36, z + 0.05, [1.1, 1.08, 0.94]);
  }
  k.box(T.steel, -0.95, 2.1, z - 0.05, 0.95, 2.2, z + 0.05, c); k.box(T.steel, -0.86, belt, z - 0.03, 0.86, belt + 0.08, z + 0.03, c);
  k.rear(T.mesh, belt + 0.08, 2.1, z - 0.02, z - 0.02, 0.56); k.front(T.mesh, belt + 0.08, 2.1, z + 0.02, z + 0.02, 0.56);
  for (const s of [-1, 1]) k.box(T.steel, s * 0.57 - 0.025, belt, z - 0.03, s * 0.57 + 0.025, 2.12, z + 0.03, c);
  k.box(T.amber, -0.1, 2.2, z - 0.08, 0.1, 2.4, z + 0.08, [1.25, 1.15, 0.95]);
  /* In the back: toolbox, fuel, a couple of rounds, and a whip with a flag so the haulers can see you. */
  k.box(T.box, -0.82, 0.86, -1.62, 0.82, 1.42, -1.08, [1.1, 1.1, 1.08]); k.box(T.red, 0.42, 0.86, -2.1, 0.7, 1.24, -1.74);
  for (const [x, w, y] of [[-0.42, 0.24, 0.86], [0.06, 0.2, 0.86], [-0.3, 0.2, 1.24]]) k.box(T.wood, x - w, y, -2.62, x + w, y + 0.38, -2.2);
  b.tube("sheet", V(-0.9, 2.1, z), V(-1, 3.5, z - 0.2), 0.016, 3, { tint: [0.2, 0.2, 0.2] });
  for (const f of [0, 1]) { const A = [V(-1, 3.24, z - 0.2), V(-1.02, 3.24, z - 0.62), V(-1.02, 3.5, z - 0.62), V(-1, 3.5, z - 0.2)]; f ? k.q(A[1], A[0], A[3], A[2], T.flag, [1.15, 1.1, 1.05]) : k.q(A[0], A[1], A[2], A[3], T.flag, [1.15, 1.1, 1.05]); }
}

function van(b, tint, extra) {
  const k = kit(b), X = 0.9, belt = 1.1, roof = 1.88;
  k.box(T.dark, -0.7, 0.28, -2.1, 0.7, 0.4, 2.1);
  for (const z of [1.54, -1.29]) for (const s of [-1, 1]) k.wheel(s * 0.79, z, 0.33, 0.22);
  k.sides(T.side, 0.34, belt, -2.24, 2.24, X, X, tint, -2.22, 2.2);
  k.front(T.face, 0.34, belt, 2.25, 2.2, X, X, tint); k.rear(T.tail, 0.34, belt, -2.25, -2.22, X, X, tint);
  k.sides(T.glass, belt, roof, -2.22, 2.2, X, X * 0.86, [1, 1, 1], -2.04, 1.62);
  k.front(T.shield, belt, roof, 2.2, 1.62, X, X * 0.86); k.rear(T.back, belt, roof, -2.22, -2.04, X, X * 0.86);
  k.top(T.white, roof, roof, -2.04, 1.62, X * 0.86, X * 0.86, [1.06, 1.06, 1.04]);
  k.box(T.steel, -0.92, 0.36, 2.2, 0.92, 0.52, 2.34, [1.35, 1.35, 1.3]); k.box(T.steel, -0.92, 0.36, -2.34, 0.92, 0.52, -2.2, [1.35, 1.35, 1.3]);
  for (const s of [-1, 1]) k.box(T.dark, s * 1 - 0.07, belt + 0.08, 1.74, s * 1 + 0.07, belt + 0.28, 1.82);
  /* The roof that goes up. One of them has left it up. */
  if (extra === 1) {
    k.sides(T.mesh, roof, 2.5, -1.9, 0.9, 0.7, 0.68, [1, 1, 1], -1.9, 0.5); k.rear(T.mesh, roof, 2.16, -1.9, -1.9, 0.7, 0.68); k.front(T.mesh, roof, 2.5, 0.9, 0.86, 0.7, 0.68);
    k.top(T.white, 2.2, 2.62, -1.96, 1, 0.76, 0.74, [1.06, 1.06, 1.04]); k.front(T.white, 2.52, 2.62, 1, 1, 0.74); k.sides(T.white, 2.1, 2.2, -1.96, -1.96, 0.76, 0.76);
    for (const s of [-1, 1]) { const A = [V(s * 0.76, 2.1, -1.96), V(s * 0.74, 2.5, 1), V(s * 0.74, 2.62, 1), V(s * 0.76, 2.2, -1.96)]; s > 0 ? k.q(A[1], A[0], A[3], A[2], T.white) : k.q(A[0], A[1], A[2], A[3], T.white); }
  } else { k.sides(T.white, roof, 2.06, -1.96, 1, 0.72, 0.62, [0.95, 0.95, 0.93], -1.86, 0.76); k.front(T.white, roof, 2.06, 1, 0.76, 0.72, 0.62); k.rear(T.white, roof, 2.06, -1.96, -1.86, 0.72, 0.62, [0.9, 0.9, 0.88]); k.top(T.white, 2.06, 2.06, -1.86, 0.76, 0.62, 0.62, [1.08, 1.08, 1.05]); }
  if (extra === 0) { // somebody is going to Tofino
    const N = [[-1.5, 0.03], [-1.2, 0.2], [-0.4, 0.27], [0.5, 0.25], [1.1, 0.14], [1.4, 0.02]];
    for (const [x, r, y] of [[0.24, T.red, 2.2], [-0.32, T.flag, 2.2]]) for (let i = 0; i + 1 < N.length; i++) { const [z0, w0] = N[i], [z1, w1] = N[i + 1]; k.q(V(x - w1, y, z1), V(x + w1, y, z1), V(x + w0, y, z0), V(x - w0, y, z0), r, [1.2, 1.2, 1.15], 0, 1, i / 6, (i + 1) / 6); k.q(V(x + w1, y - 0.05, z1), V(x - w1, y - 0.05, z1), V(x - w0, y - 0.05, z0), V(x + w0, y - 0.05, z0), r, [0.7, 0.7, 0.7]); for (const s of [-1, 1]) { const A = [V(x + s * w0, y - 0.05, z0), V(x + s * w1, y - 0.05, z1), V(x + s * w1, y, z1), V(x + s * w0, y, z0)]; s > 0 ? k.q(A[1], A[0], A[3], A[2], r) : k.q(A[0], A[1], A[2], A[3], r); } }
    for (const z of [-0.9, 0.5]) k.box(T.dark, -0.68, 2.06, z - 0.03, 0.68, 2.15, z + 0.03);
  }
}

const LOOKS = {
  truck: ["truck", (b) => truck(b)],
  van0: ["van", (b) => van(b, [0.98, 0.66, 0.36], 0)], // orange, boards on
  van1: ["van", (b) => van(b, [0.56, 0.74, 0.62], 1)], // green, roof up
  van2: ["van", (b) => van(b, [0.52, 0.68, 0.82], 2)], // blue
};

export function rideMeshes() {
  const sheets = { truck: material(pixelTexture(truckSheet(), { clamp: true }), { lit: true, warp: 0.12 }), van: material(pixelTexture(vanSheet(), { clamp: true }), { lit: true, warp: 0.12 }) }, out = {};
  for (const m in sheets) sheets[m].uniforms.uLight.value = 1.04;
  for (const k in LOOKS) {
    const b = new Builder(null);
    LOOKS[k][1](b);
    const g = [...b.chunks.values()].map((c) => c.get("sheet")).reduce((a, q) => { const n = a.pos.length / 3; for (const f of ["pos", "nrm", "uv", "tint"]) a[f].push(...q[f]); a.idx.push(...q.idx.map((i) => i + n)); return a; }, { pos: [], nrm: [], uv: [], tint: [], idx: [] });
    const col = new Float32Array(g.pos.length);
    for (let i = 0; i < g.pos.length / 3; i++) for (let j = 0; j < 3; j++) col[i * 3 + j] = g.tint[i * 4 + j];
    out[k] = toMesh(g, col, sheets[LOOKS[k][0]]);
  }
  return out;
}

const up = new Vector3(0, 1, 0), right = new Vector3(), M = new Matrix4();

/* One mesh per vehicle on the timetable, shown while it is near enough to see. */
export class Rides {
  constructor(traffic, land, shadow) {
    this.traffic = traffic;
    const looks = rideMeshes();
    this.list = traffic.cars.map((c) => {
      const g = new Mesh(looks[c.look].geometry, looks[c.look].material), s = new Mesh(shadow.geometry, shadow.material);
      for (const m of [g, s]) { m.matrixAutoUpdate = false; m.frustumCulled = m === g; m.visible = false; land.add(m); }
      s.renderOrder = 3;
      g.geometry.computeBoundingSphere();
      return { c, g, s };
    });
  }

  update(x, z) {
    for (const { c, g, s } of this.list) {
      const on = Math.hypot(c.p.x - x, c.p.z - z) < 200;
      g.visible = s.visible = on;
      if (!on) continue;
      right.crossVectors(up, c.f).normalize();
      const n = new Vector3().crossVectors(c.f, right);
      M.makeBasis(right, n, c.f).setPosition(c.p.x, c.p.y, c.p.z);
      g.matrix.copy(M);
      M.makeBasis(right.multiplyScalar(c.wide * 2.3), n, new Vector3().copy(c.f).multiplyScalar(c.half * 2.2)).setPosition(c.p.x + n.x * 0.03, c.p.y + n.y * 0.03, c.p.z + n.z * 0.03);
      s.matrix.copy(M);
      g.matrixWorldNeedsUpdate = s.matrixWorldNeedsUpdate = true;
    }
  }
}
