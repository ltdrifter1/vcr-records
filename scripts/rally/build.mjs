#!/usr/bin/env node
/* Cuts the rally stages out of the island's road map and writes data/rally/stages.json.
     node scripts/rally/build.mjs
   Every stage is a stretch of one named logging mainline from OpenStreetMap, as it lies in
   data/washout/island. The stretch that flows best wins: a mix of corners, a hairpin or two, room to jump. The crests are ours. */
import { writeFileSync, mkdirSync } from "node:fs";
import { meta, tile, chains, len, walk, high } from "./roads.mjs";
import { STAGES, STREETS, LEN } from "../../js/rally/stages.js";
import { line, notes, ideal, crests } from "../../js/rally/notes.js";
import { resample, KIND } from "../../js/washout/land.js";

const by = new Map();
for (const k of meta.tiles) { const t = tile(Math.floor(k / 64), k % 64); if (t) for (const w of t.ways) if (w.n) (by.get(w.n) || by.set(w.n, []).get(w.n)).push(w); }
/* bends as the game builds them: it rounds a surveyed line into a road, so the stage has to be cut from the rounded one */
const built = (L) => L.map((w) => { const p = resample(w.P.flat(), KIND[w.k === 3 ? "main" : w.k < 2 ? "highway" : "street"].st), P = []; for (let i = 0; i < p.length; i += 2) P.push([p[i], p[i + 1]]); return { P }; });
const place = (n) => meta.places.find((p) => p.n === n);
const out = {};
for (const S of STAGES) {
  const home = place(S.near); if (!home) throw new Error("no place " + S.near);
  const C = chains(built(by.get(S.road).filter((w) => w.k === 3))).filter((c) => len(c) >= LEN).sort((a, b) => Math.min(...a.map((p) => Math.hypot(p[0] - home.x, p[1] - home.d))) - Math.min(...b.map((p) => Math.hypot(p[0] - home.x, p[1] - home.d))));
  if (!C.length) throw new Error("no road " + S.road);
  const Q = walk(C[0], 10), W = LEN / 10; let best = null;
  for (let s = 0; s + W < Q.length; s += 20) for (const turn of [0, 1]) {
    const P = Q.slice(s, s + W + 1); if (turn) P.reverse(); if ((high(...P[W]) > high(...P[0])) !== !!S.up) continue;
    const L = line(P.flat(), (x, d) => high(x, d)), J = crests(L), g = [0, 0, 0, 0, 0, 0, 0]; let hair = 0; for (const n of notes(L, J)) if (n.g) { g[n.g]++; hair += n.hair; }
    const v = L.len / ideal(L, { sky: "sun" }), sc = -Math.abs(v - 27.5) * 0.9 + Math.min(4, J.length) * 0.8 + Math.min(2, hair) * 0.7 - g[1] * 0.25 + Math.min(4, g[2]) * 0.35 + Math.min(5, g[3]) * 0.3 + Math.min(6, g[4]) * 0.25 + Math.min(6, g[5]) * 0.2 + Math.min(4, g[6]) * 0.15 + Math.min(200, Math.abs(L.Y[0] - L.Y[L.N - 1])) / 90;
    if (!best || sc > best.sc) best = { sc, P };
  }
  const P = best.P.map((p) => [Math.round(p[0] * 2) / 2, Math.round(p[1] * 2) / 2]);
  const flat = P.flat(), L = line(flat, (x, d) => high(x, d)), J = crests(L), N = notes(L, J), T = ideal(L, S), lo = Math.min(...L.Y), hi = Math.max(...L.Y);
  out[S.id] = { p: flat, len: Math.round(L.len), t: Math.round(T * 10) / 10, y: [Math.round(L.Y[0]), Math.round(L.Y[L.N - 1]), Math.round(lo), Math.round(hi)], km: Math.round(Math.min(...P.map((p) => Math.hypot(p[0] - home.x, p[1] - home.d))) / 100) / 10 };
  console.log(S.id.padEnd(9), S.road.padEnd(20), "from", S.near, out[S.id].km + " km", "|", out[S.id].len + " m", "ideal", out[S.id].t + "s", "alt", out[S.id].y.join("/"), "corners", N.filter((n) => n.g).length, "of", N.filter((n) => n.g).map((n) => (n.dir < 0 ? "L" : "R") + n.g).join(" "), "jumps", J.length);
}
for (const S of STREETS) if (S.at) { const c = chains(built(by.get(S.road).filter((w) => Math.hypot(w.P[0][0] - S.at[0], w.P[0][1] - S.at[1]) < 3000))).sort((a, b) => Math.min(...a.map((p) => Math.hypot(p[0] - S.at[0], p[1] - S.at[1]))) - Math.min(...b.map((p) => Math.hypot(p[0] - S.at[0], p[1] - S.at[1]))))[0]; out[S.id] = { p: walk(c, 10).map((p) => [Math.round(p[0] * 2) / 2, Math.round(p[1] * 2) / 2]).flat(), len: Math.round(len(c)) }; console.log(S.id, S.road, out[S.id].len); }
mkdirSync(new URL("../../data/rally/", import.meta.url), { recursive: true });
writeFileSync(new URL("../../data/rally/stages.json", import.meta.url), JSON.stringify(out));
