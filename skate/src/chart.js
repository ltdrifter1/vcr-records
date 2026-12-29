/* The map, drawn from the same numbers the ground is built from: a small one while you skate, the whole coast on its own screen. */

import { FERRY, LANDS, ROADS, SPOTS, WORLD } from "./places.js";
import { C } from "./ui.js";
import { canvas } from "./textures.js";

const X0 = WORLD[0] + 175, Z0 = WORLD[1], WX = WORLD[2] - X0, WZ = WORLD[3] - Z0;
export const ISLE = [0, 1, 0, 1].map((k, i) => Math[i < 2 ? "min" : "max"](...LANDS[3].map((p) => p[k]))); // x0, z0, x1, z1
const SEA = "#33484a", LAND = "#74836f", SHORE = "#c9c5b1", ROAD = "#d9d5c2", HIGH = "#efecdf";

export function chart(k, road) {
  const [c, x] = canvas(Math.ceil(WX * k), Math.ceil(WZ * k));
  const at = (p) => [(p[0] - X0) * k, (p[1] - Z0) * k];
  const line = (pts, col, w) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); pts.forEach((p, i) => x[i ? "lineTo" : "moveTo"](...at(p))); x.stroke(); };
  x.lineJoin = x.lineCap = "round";
  x.fillStyle = SEA; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = "rgba(255,255,255,.045)"; for (let j = 0; j < c.height; j += 4) x.fillRect(0, j, c.width, 1);
  for (const l of LANDS) line([...l, l[0]], SHORE, Math.max(1.5, 6 * k));
  for (const l of LANDS) { x.fillStyle = LAND; x.beginPath(); l.forEach((p, i) => x[i ? "lineTo" : "moveTo"](...at(p))); x.fill(); }
  /* The ferry's line, dashed */
  x.setLineDash([3, 3]); line([[FERRY.a[0] + 30, FERRY.a[1]], [FERRY.b[0] - 30, FERRY.b[1]]], "#a9c2ba", 1); x.setLineDash([]);
  const mt = SPOTS.find((s) => s.id === "washington").box;
  x.fillStyle = "#e4e7e0"; x.beginPath(); x.ellipse(...at([(mt[0] + mt[2]) / 2, (mt[1] + mt[3]) / 2 - 4]), 44 * k, 28 * k, 0, 0, 7); x.fill();
  for (const r of ROADS) if (!r.up) line(r.p, ROAD, Math.max(1, r.w * road * k));
  for (const r of ROADS) if (r.up && !r.snow) { line(r.p, "#5d6a60", Math.max(2, r.w * road * k + 1.5)); line(r.p, HIGH, Math.max(1, r.w * road * k)); }
  return { c, at };
}

export class Chart {
  constructor() { this.small = chart(0.36, 1.7).c; this.big = null; }

  /* The whole coast in a box w wide. Returns a function from metres to pixels. */
  whole(ui, x, y, w) {
    const k = w / WX, h = Math.round(WZ * k);
    if (!this.big || this.bigK !== k) { this.big = chart(k, 1.1).c; this.bigK = k; }
    ui.rect(x - 2, y - 2, w + 4, h + 4, C.ink);
    ui.x.drawImage(this.big, x, y);
    return { h, at: (px, pz) => [x + (px - X0) * k, y + (pz - Z0) * k] };
  }

  /* North is up. Places you have not been are hollow; the boat sits on the edge until you are near it. */
  mini(g, x, y, s) {
    const { ui } = g, c = ui.x, k = 0.36, land = g.world.land.position, px = g.draw.x - land.x, pz = g.draw.z - land.z;
    const sx = (px - X0) * k - s / 2, sy = (pz - Z0) * k - s / 2;
    ui.rect(x - 2, y - 2, s + 4, s + 4, C.ink, 0.9);
    c.save(); c.beginPath(); c.rect(x, y, s, s); c.clip();
    ui.rect(x, y, s, s, SEA);
    c.drawImage(this.small, x - sx, y - sy);
    const at = (a, b) => [x + s / 2 + (a - px) * k, y + s / 2 + (b - pz) * k], seen = g.progress.d.spots;
    for (const q of SPOTS) { const [a, b] = at(q.go[0], q.go[2]); if (a < x - 4 || b < y - 4 || a > x + s + 4 || b > y + s + 4) continue; pin(c, a, b, 2.4, seen[q.id]); }
    if (g.park.traffic && px < -1000) for (const t of g.park.traffic.cars) { const [a, b] = at(t.p.x, t.p.z); if (a > x && b > y && a < x + s && b < y + s) { c.fillStyle = C.ink; c.fillRect(a - 2.5, b - 2.5, 5, 5); c.fillStyle = "#f4f2e6"; c.fillRect(a - 1.5, b - 1.5, 3, 3); } }
    for (const m of g.world.records) if (m.visible) { const [a, b] = at(m.position.x, m.position.z); if (a > x && b > y && a < x + s && b < y + s) { c.fillStyle = C.ink; c.fillRect(a - 2.5, b - 2.5, 5, 5); c.fillStyle = C.aqua; c.fillRect(a - 1.5, b - 1.5, 3, 3); } }
    if (!g.ferry.sailing) {
      const f = FERRY[px < -950 ? "b" : "a"]; let [a, b] = at(f[0], f[1]);
      const dx = a - (x + s / 2), dy = b - (y + s / 2), q = Math.min(1, (s / 2 - 6) / Math.max(1, Math.abs(dx), Math.abs(dy)));
      boat(c, x + s / 2 + dx * q, y + s / 2 + dy * q);
    } else boat(c, x + s / 2, y + s / 2 + 8);
    /* Friends stay on the edge when they are further off than this shows. */
    for (const m of g.friends.mates.all.values()) if (m.here) { const [a, b] = at(m.raw.x, m.raw.z), dx = a - (x + s / 2), dy = b - (y + s / 2), q = Math.min(1, (s / 2 - 5) / Math.max(1, Math.abs(dx), Math.abs(dy))), u = x + s / 2 + dx * q, v = y + s / 2 + dy * q, r = q < 1 ? 2.2 : 3.2; c.fillStyle = C.ink; c.beginPath(); c.arc(u, v, r + 1.4, 0, 7); c.fill(); c.fillStyle = m.col; c.beginPath(); c.arc(u, v, r, 0, 7); c.fill(); }
    you(c, x + s / 2, y + s / 2, g.sk.f, 5);
    c.restore();
    ui.rect(x, y, s, 1, "#fff", 0.25); ui.rect(x, y, 1, s, "#fff", 0.18);
  }
}

export function pin(c, a, b, r, on, col = C.gold) {
  c.fillStyle = C.ink; c.beginPath(); c.arc(a, b, r + 1.2, 0, 7); c.fill();
  c.fillStyle = on ? col : "#5f6b66"; c.beginPath(); c.arc(a, b, r, 0, 7); c.fill();
}

export function you(c, a, b, f, s) {
  c.save(); c.translate(a, b); c.rotate(Math.atan2(f.x, -f.z));
  for (const [q, col] of [[1.5, C.ink], [0, C.rust]]) { c.fillStyle = col; c.beginPath(); c.moveTo(0, -s - q * 1.4); c.lineTo(s * 0.72 + q, s * 0.8 + q * 0.7); c.lineTo(0, s * 0.4 + q * 0.6); c.lineTo(-s * 0.72 - q, s * 0.8 + q * 0.7); c.fill(); }
  c.restore();
}

function boat(c, a, b) {
  a = Math.round(a); b = Math.round(b);
  c.fillStyle = C.ink; c.fillRect(a - 6, b - 5, 12, 9);
  c.fillStyle = C.white; c.fillRect(a - 2, b - 4, 4, 3); c.fillRect(a - 5, b - 1, 10, 2); c.fillRect(a - 4, b + 1, 8, 2);
}
