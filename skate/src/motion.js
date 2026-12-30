/* One rider, as sent to the others: a short row of whole numbers about fifteen times a second, and the other end of that,
   which plays the rows back a moment late so that everything between them can be filled in. No DOM, no network. */

import { Vector3 } from "../vendor/three.min.js";
import { FLIPS, GRABS, GRINDS, RAIL_SPECIAL, SNOW_FLIPS, SPECIALS, UPGRADES } from "./tricks.js";
import { DECK, FOOT, SNOW } from "./ground.js";
import { AIR, BAIL, GRIND, GROUND } from "./skater.js";

/* Every trick that has a pose. Both ends build the same list from the same trick book. */
const DEFS = [];
for (const book of [FLIPS, UPGRADES, SPECIALS, GRABS, GRINDS.along, GRINDS.across, { x: RAIL_SPECIAL }, SNOW_FLIPS]) for (const k in book) if (!DEFS.includes(book[k])) DEFS.push(book[k]);
const GRAB_SET = new Set(Object.values(GRABS)), RAIL_SET = new Set([...Object.values(GRINDS.along), ...Object.values(GRINDS.across), RAIL_SPECIAL]);

const BITS = ["fakie", "charging", "pushing", "popped", "vert", "cross", "left", "red", "manual", "nose", "still", "foot", "snow"];
export const WIDTH = 25;

const int = (v, k) => Math.round((Number.isFinite(v) ? v : 0) * k);

/* sea: 0 on land, 1 bound for the Island, 2 bound for the mainland. still: not moving because the game is paused. */
export function pack(sk, t, sea = 0, sail = 0, still = false) {
  const g = sk.state === GRIND ? sk.grind : null, trick = g || sk.flip || (sk.grab && sk.grab.out <= 0 ? sk.grab : null), m = sk.manual || (g && g.m);
  const on = { fakie: sk.fakie, charging: sk.charging, pushing: sk.pushing, popped: sk.popped, vert: !!sk.vert, cross: !!(g && g.cross), left: sk.slideSide < 0, red: sk.red, manual: !!sk.manual, nose: !!(sk.manual && sk.manual.nose), still, foot: sk.ride === FOOT, snow: sk.ride === SNOW || sk.arm === SNOW };
  const v = still ? 0 : 10;
  return [
    Math.round(t),
    int(sk.p.x, 100), int(sk.p.y + (sk.smooth || 0), 100), int(sk.p.z, 100),
    int(sk.v.x, v), int(sk.v.y, v), int(sk.v.z, v),
    int(sk.f.x, 100), int(sk.f.y, 100), int(sk.f.z, 100),
    int(sk.n.x, 100), int(sk.n.y, 100), int(sk.n.z, 100),
    sk.state, BITS.reduce((s, k, i) => s | (on[k] ? 1 << i : 0), 0),
    int(sk.speed, 10), int(sk.turn, 100), int(sk.spinV, 10),
    int(sk.state === AIR ? sk.airT : sk.state === BAIL ? sk.bailT : sk.state === GROUND ? sk.pushT : 0, 100),
    trick ? DEFS.indexOf(trick.def) + 1 : 0, trick ? int(trick.t, 100) : 0, m ? int(m.bal, 100) : 0, int(sk.revertT, 100),
    sea ? sea * 1000 + int(sail, 100) : 0,
    sk.tow ? (sk.tow.car.i + 1) * 1000 + int(sk.tow.side + 2, 100) : sk.sea ? -surfing(sk) : 0,
  ];
}

/* Surfing goes where the tow goes, below zero: what they are doing, then how far up the wave. */
const SEA = ["sit", "go", "dive", "stand", "pop", "snap", "drag", "tube", "float", "ten", "air", "under"];
function surfing(sk) {
  const s = sk.sea, w = s.mode === "paddle" ? (s.dive > 0 ? "dive" : s.go ? "go" : "sit") : s.mode !== "ride" ? s.mode : s.tube ? "tube" : s.float ? "float" : sk.manual && sk.manual.ten ? "ten" : s.snap > 0 ? "snap" : s.drag ? "drag" : s.t < 0.22 && !s.landed ? "pop" : "stand";
  return (SEA.indexOf(w) + 1) * 1000 + int(clamp(s.q || 0, 0, 1), 100);
}
function surfed(n) {
  const w = SEA[Math.floor(n / 1000) - 1], q = clamp((n % 1000) / 100, 0, 1);
  if (!w) return null;
  const low = ["sit", "go", "dive"].includes(w);
  return { mode: low ? "paddle" : w === "air" || w === "under" ? w : "ride", go: w === "go", dive: w === "dive" ? 1 : 0, q, t: w === "pop" ? 0 : 1, snap: w === "snap" ? 1 : 0, tube: w === "tube" ? 1 : 0, float: w === "float" ? 1 : 0, drag: w === "drag" ? 1 : 0, ten: w === "ten", brk: null };
}

/* Whatever arrives came from someone else's computer. */
export const valid = (s) => Array.isArray(s) && s.length === WIDTH && s.every(Number.isInteger) && s[0] > 0 && [1, 2, 3].every((i) => Math.abs(s[i]) < 4e5) && s.slice(4, 13).every((n) => Math.abs(n) < 1e4) && s[13] >= 0 && s[13] <= 3 && s[19] >= 0 && s[19] <= DEFS.length;

const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* Looks enough like a Skater for the rider model to pose from. */
export class Track {
  constructor() {
    this.rows = [];
    this.at = 0; // where playback has got to, in the shared clock
    this.lag = 150; // how far behind now we are playing
    this.p = new Vector3(); this.v = new Vector3(); this.n = new Vector3(0, 1, 0); this.f = new Vector3(0, 0, 1);
    this.state = GROUND;
    this.smooth = 0;
    this.speed = 0;
    this.sea = 0; this.sail = 0; // the ferry
    this.wet = null; // surfing: as much of Skater.sea as the rider model needs
    this.tow = null; // { i, side }: holding on to vehicle i. Where that is right now is for the timetable to say, not for us
    this.flip = this.grab = this.grind = this.manual = null;
    this.safe = null; // somewhere they were just rolling along: a good place to drop in beside them
  }

  get live() { return this.rows.length > 0; }

  /* Rows can come twice, late or out of order. now: the shared clock. */
  add(rows, now) {
    const seen = this.rows, last = seen.length ? seen[seen.length - 1][0] : 0;
    let fresh = 0;
    for (const s of rows) {
      if (!valid(s) || s[0] <= last - 4000 || s[0] > now + 5000) continue;
      if (s[0] > last) fresh = Math.max(fresh, s[0]);
      let i = seen.length;
      while (i && seen[i - 1][0] > s[0]) i--;
      if (i && seen[i - 1][0] === s[0]) continue;
      seen.splice(i, 0, s);
    }
    if (!fresh) return;
    /* Play as close to live as the line allows: far enough back that the next row is always here in time. */
    const gap = last && fresh - last < 5000 ? fresh - last : 0, need = clamp(now - fresh + gap * 1.15 + 45, 110, 4000);
    this.lag = need > this.lag ? need : lerp(this.lag, need, 0.04);
    if (!last || Math.abs(this.at - (now - this.lag)) > 3000) this.at = now - this.lag;
  }

  /* Move playback on and work out where they are. Returns what just happened: "ollie", "land", "bail" or null. */
  step(dt, now) {
    const rows = this.rows;
    if (!rows.length) return null;
    const off = now - this.lag - this.at;
    this.at += dt * 1000 * (1 + clamp(off / 900, -0.35, 0.6));
    while (rows.length > 2 && rows[1][0] <= this.at) rows.shift();
    const a = rows[0], b = rows[1] || a, was = this.state;
    if (rows.length === 1 && this.at > a[0] + 250) this.at = a[0] + 250; // ran out: wait there
    const span = b[0] - a[0], t = this.at - a[0], jump = b[23] !== a[23] && (!b[23] || !a[23]) || Math.hypot(b[1] - a[1], b[2] - a[2], b[3] - a[3]) > 400 + span * 4;
    const k = span ? clamp(t / span, 0, 1) : 0, s = span && k >= (jump ? 1 : 0.999) ? b : a, h = span / 1000;
    const { p, v } = this;
    if (!span || jump) { // one row, or a leap between two: do not slide across town
      const e = clamp(t / 1000, 0, s[14] & 1024 ? 0 : 0.25);
      p.set(s[1] / 100 + (s[4] / 10) * e, s[2] / 100 + (s[13] === GROUND ? (s[5] / 10) * e : 0), s[3] / 100 + (s[6] / 10) * e); v.set(s[4] / 10, s[5] / 10, s[6] / 10);
    } else {
      const k2 = k * k, k3 = k2 * k, h00 = 2 * k3 - 3 * k2 + 1, h10 = (k3 - 2 * k2 + k) * h, h01 = 3 * k2 - 2 * k3, h11 = (k3 - k2) * h, q = (i) => (h00 * a[i] + h01 * b[i]) / 100 + (h10 * a[i + 3] + h11 * b[i + 3]) / 10;
      /* A long gap with a curve through it would swing wide, so past a third of a second go straight. */
      if (h < 0.34) p.set(q(1), q(2), q(3)); else p.set(lerp(a[1], b[1], k) / 100, lerp(a[2], b[2], k) / 100, lerp(a[3], b[3], k) / 100);
      v.set(lerp(a[4], b[4], k) / 10, lerp(a[5], b[5], k) / 10, lerp(a[6], b[6], k) / 10);
    }
    const mix = (i) => (jump ? s[i] : lerp(a[i], b[i], k));
    this.f.set(mix(7), mix(8), mix(9)); if (this.f.lengthSq() < 100) this.f.set(s[7], s[8], s[9]); if (this.f.lengthSq() < 1) this.f.set(0, 0, 1); this.f.normalize();
    this.n.set(mix(10), mix(11), mix(12)); if (this.n.lengthSq() < 100) this.n.set(0, 1, 0); this.n.normalize();
    const same = s[13] === b[13] && s[13] === a[13], el = s === a ? t / 1000 : 0;
    BITS.forEach((n, i) => { this[n] = !!(s[14] & (1 << i)); });
    this.state = s[13];
    this.ride = this.foot ? FOOT : this.snow ? SNOW : DECK; this.arm = this.foot && this.snow ? SNOW : null; // both: carrying it
    this.speed = mix(15) / 10; this.turn = mix(16) / 100; this.spinV = mix(17) / 10;
    /* Timers run on by themselves between rows. */
    const clock = same && b[18] >= a[18] ? mix(18) / 100 : s[18] / 100 + (this.still ? 0 : el);
    this.airT = this.state === AIR ? clock : 0; this.bailT = this.state === BAIL ? clock : 0; this.pushT = this.state === GROUND ? clock : 0;
    this.revertT = Math.max(0, s[22] / 100 - el);
    this.slideSide = this.left ? -1 : 1;
    const def = s[19] ? DEFS[s[19] - 1] : null, tt = def && b[19] === a[19] && b[20] >= a[20] ? mix(20) / 100 : s[20] / 100 + (this.still ? 0 : el), bal = mix(21) / 100;
    this.flip = def && this.state === AIR && !GRAB_SET.has(def) && !RAIL_SET.has(def) ? { def, t: tt } : null;
    this.grab = def && this.state === AIR && GRAB_SET.has(def) ? { def, t: tt, out: 0 } : null;
    this.grind = this.state === GRIND ? { def: RAIL_SET.has(def) ? def : GRINDS.along[""], cross: this.cross, t: tt, bal, m: null } : null;
    if (this.grind) this.grind.m = this.grind;
    this.manual = this.manual && this.state === GROUND ? { nose: this.nose, bal } : null;
    this.tow = s[24] > 0 ? { i: Math.floor(s[24] / 1000) - 1, side: clamp((s[24] % 1000) / 100 - 2, -1.2, 1.2) } : null;
    this.wet = s[24] < 0 ? surfed(-s[24]) : null;
    if (this.wet && this.manual) this.manual.ten = this.wet.ten;
    this.sea = Math.floor(s[23] / 1000); this.sail = (s[23] % 1000) / 100;
    if (this.state === GROUND && !this.sea && !this.wet && this.n.y > 0.97 && this.speed > 2) this.safe = { p: p.clone(), f: this.f.clone() };
    if (was === this.state) return null;
    return this.state === BAIL ? "bail" : this.state === GROUND && was === AIR ? "land" : this.state === AIR && was === GROUND && this.popped ? "ollie" : null;
  }
}
