/* Surfing. Skate into the sea at a break and you are lying on a surfboard; ride a wave to the sand and you are running up it with the board under your arm: see ground.js.
   The waves are swell.js's, so they are as big, as far apart and as clean as the report says. Everything after take-off
   happens in the wave's own frame: it is a ramp that keeps coming, steepest beside the part that is breaking.
   No DOM and no drawing. `sk` is the Skater; what is only true in the water lives on sk.sea. */

import { Vector3 } from "../vendor/three.min.js";
import { TUNE as T } from "./config.js";
import { SURF } from "./tricks.js";
import { AIR, BAIL, GROUND } from "./skater.js";
import { FOOT, carry } from "./ground.js";

const UP = new Vector3(0, 1, 0), a = new Vector3(), b = new Vector3(), c = new Vector3(), was = new Vector3();
const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const lerp = (x, y, t) => x + (y - x) * t;
const PI = Math.PI;

export const WAVE = {
  wade: 0.4, // metres of water before you are swimming
  out: 6.6, in: 4.6, side: 5, // paddling, m/s
  sprint: 1.9, // and with a wave coming up behind: as fast as people really go, so it is the wave that catches you
  dive: 0.95, // seconds a duck dive lasts
  gravity: 11, // down the face
  turn: 4.1, turnFast: 2.7,
  link: 2.6, // seconds between turns before a combo banks
  air: 12.5,
  foam: 0.6, // seconds in the white water before it has you
};

/* Is there enough water here to swim in? */
export function wade(sk) {
  const brk = sk.park.breakAt && sk.park.breakAt(sk.p);
  if (!brk || sk.p.x > brk.edge + 1) return;
  const deep = brk.level + brk.height(sk.p.x, sk.p.z) - sk.p.y;
  if (deep < WAVE.wade || sk.p.x > brk.edge - WAVE.wade / 0.05) { if (deep < 1.2 || sk.state !== AIR) return; }
  if (sk.manual) sk.emit("manualEnd");
  const v = sk.state === AIR ? Math.hypot(sk.v.x, sk.v.z) : sk.speed;
  drop(sk);
  sk.state = GROUND;
  sk.linkT = 0;
  sk.emit("bank");
  sk.sea = { brk, mode: "paddle", vx: clamp(sk.f.x * v, -9, 3), vz: clamp(sk.f.z * v, -6, 6), t: 0, dive: 0, hit: -1e9, wait: 0.5, spray: 0 };
  sk.f.set(sk.f.x < 0.2 ? sk.f.x : -0.2, 0, sk.f.z).normalize();
  sk.n.copy(UP);
  sk.emit("wade", brk);
}

function drop(sk) {
  sk.manual = sk.grind = sk.flip = sk.grab = sk.vert = sk.tow = sk.want = null;
  sk.charging = sk.pushing = sk.fakie = false;
  sk.hops = sk.manuals = sk.carries = 0; sk.hop = 0; sk.offT = 0; sk.slideT = sk.held = 0;
  sk.ride = sk.arm = null;
  sk.surf = null;
}

export function stepSea(sk, dt, inp) {
  const s = sk.sea;
  s.t += dt;
  s.wait = Math.max(0, s.wait - dt);
  was.copy(sk.p);
  ({ paddle, ride, air, under })[s.mode](sk, s, dt, inp);
  if (!sk.sea) return;
  sk.v.copy(sk.p).sub(was).divideScalar(dt);
  sk.safeP.set(s.brk.x + 8, 0.02, clamp(sk.p.z, s.brk.z0 + 8, s.brk.z1 - 8)); sk.safeF.set(-1, 0, 0);
}

/* ---------------- lying down ---------------- */

function paddle(sk, s, dt, inp) {
  const { p, f } = sk, q = s.brk;
  s.dive = Math.max(0, s.dive - dt);
  if (inp.grindP && s.dive <= 0 && s.wait <= 0) { s.dive = WAVE.dive; sk.emit("dive"); }
  if (sk.linkT > 0 && (sk.linkT -= dt) <= 0) sk.emit("bank");
  /* The camera looks out to sea, so up is out, down is in. */
  const out = inp.y > 0, back = inp.y < 0, k = s.dive > 0 ? 0.45 : 1;
  const behind = back && q.waves.some((w) => { const d = p.x - q.crest(w, p.z); return d > 0 && d < 22 && w.h > 0.3 && w.X > 9 && !q.look(w, p.z).broken; });
  const gx = (out ? -WAVE.out : behind ? WAVE.sprint : back ? WAVE.in : 0) * k, gz = -inp.x * WAVE.side * k, e = ease(gx || gz ? 3.2 : 1.6, dt);
  s.vx += (gx - s.vx) * e; s.vz += (gz - s.vz) * e;
  s.go = !!(gx || gz);
  s.turn = inp.x;
  p.x += s.vx * dt; p.z += s.vz * dt;
  hold(s, p);
  was.y = p.y; // steps in height are the sea's business
  if (s.go) { b.set(gx, 0, gz).normalize(); f.lerp(b, ease(back ? 7 : 4.5, dt)); f.y = 0; if (f.lengthSq() < 0.01) f.set(0, 0, 1); f.normalize(); }

  for (const w of q.waves) {
    const d = p.x - q.crest(w, p.z), look = q.look(w, p.z), sh = q.shape(w, look.steep);
    if (d > sh.L * 1.15 + 1 || d < -1.5) continue;
    const ready = w.X < w.Xb * 1.45 + 6 && w.h > 0.3 && w.X > 9;
    /* A wave under you, and you are going its way: up you get. */
    if ((back || inp.jumpP) && ready && s.wait <= 0 && s.dive <= 0 && d > sh.L * 0.08 && look.ahead > -4 && look.steep > 0.19) return catchIt(sk, s, w, look, d, inp);
    if (s.hit === w.n || !look.broken || d > w.h * 1.1) continue;
    s.hit = w.n;
    if (s.dive > 0) { s.vx = Math.min(s.vx, -1); sk.emit("ducked", w.h); continue; }
    if (w.h < 0.75) { s.vx = 4; sk.emit("slap", w.h); continue; }
    return tumble(sk, s, w, clamp(0.7 + w.h * 0.22, 0.8, 1.7), false);
  }
  const y = q.level + q.height(p.x, p.z) - (s.dive > 0 ? Math.sin((s.dive / WAVE.dive) * PI) * 1.1 : 0);
  p.y += (y - p.y) * ease(14, dt);
  sk.speed = Math.hypot(s.vx, s.vz);
  sk.turn += (inp.x - sk.turn) * ease(6, dt);
  sk.n.lerp(UP, ease(6, dt)).normalize();
  if (p.x > q.edge - WAVE.wade / 0.05 + 1.5 && s.t > 0.4) ashore(sk, s, 4.5);
}

/* The edges of the surf: rocks at each end, open ocean outside. */
function hold(s, p) {
  const q = s.brk;
  if (p.z < q.z0 + 3) { p.z = q.z0 + 3; s.vz = Math.max(0, s.vz); }
  if (p.z > q.z1 - 3) { p.z = q.z1 - 3; s.vz = Math.min(0, s.vz); }
  if (p.x < q.edge - 158) { p.x = q.edge - 158; s.vx = Math.max(0, s.vx); }
}

function ashore(sk, s, speed) {
  const { p, f } = sk, combo = s.mode === "ride";
  p.y = s.brk.floor(p.x);
  sk.sea = null;
  sk.state = GROUND;
  sk.v.set(0, 0, 0);
  f.set(Math.max(0.5, f.x), 0, f.z * 0.6).normalize();
  sk.n.copy(UP);
  sk.speed = speed;
  sk.groundT = 0; sk.surf = null; sk.manual = null; sk.charging = false; sk.fakie = false;
  sk.ride = FOOT; sk.arm = null; // up the beach with it under your arm
  if (combo) sk.linkT = carry(sk); // step off still in it: get to something hard and the combo goes on
  sk.emit("ashore");
}

/* ---------------- standing up ---------------- */

function catchIt(sk, s, w, look, d, inp) {
  const q = s.brk, sh = q.shape(w, look.steep), z = sk.p.z;
  let side = look.side;
  if (inp.x) side = -Math.sign(inp.x);
  if (side > 0 ? q.z1 - z < 14 : z - q.z0 < 14) side = -side;
  s.mode = "ride"; s.n = w.n; s.side = side; s.t = 0; s.z = z;
  s.q = clamp(1 - d / sh.L, 0.45, 0.92);
  s.phi = side > 0 ? -0.95 : PI + 0.95;
  s.v = Math.max(5.2, w.c * 0.85); // it is moving, so you are
  s.flow = 0; s.did = null; s.landed = false; s.climb = false; s.foam = 0; s.tube = 0; s.float = 0; s.snap = 0; s.pump = 0; s.nose = 0; s.drag = 0; s.pop = 0; s.jumpT = 9; s.far = 0; s.top = 0; s.wheel = 0;
  s.late = look.steep > 0.86;
  sk.linkT = WAVE.link + 1.2;
  sk.manual = null; sk.charging = false;
  sk.emit("trick", { name: s.late ? SURF.late.name : SURF.drop.name, pts: Math.round((s.late ? SURF.late.pts : SURF.drop.pts) * clamp(0.6 + w.h * 0.3, 0.6, 1.8)), kind: "surf" });
  sk.emit("catch-wave", { h: w.h, side });
}

/* Flow: go from one turn into a different one and each is worth more and leaves you faster. Stand there and it drains away. */
const FLOW = 8;
const trick = (sk, t, k = 1) => {
  const s = sk.sea;
  if (s && s.mode === "ride" && t.name !== s.did) { s.did = t.name; s.flow = Math.min(FLOW, (s.flow || 0) + 1); s.v = Math.min(17, s.v + 0.12 * s.flow); if (s.flow === 4 || s.flow === FLOW) sk.emit("flow", s.flow); }
  sk.linkT = WAVE.link; sk.emit("trick", { name: t.name, pts: Math.round(t.pts * k * (1 + 0.07 * ((s && s.flow) || 0))), kind: "surf", rate: t.rate });
};

function ride(sk, s, dt, inp) {
  const q = s.brk, w = q.waves.find((v) => v.n === s.n), { p, f, n } = sk;
  if (!w) return leave(sk, s, "end");
  const L = q.look(w, s.z, s.side), ahead = L.ahead, steep = L.steep, sh = q.shape(w, steep), H = sh.H, W = sh.L, e = sh.e;
  s.ahead = ahead; s.steep = steep; s.h = H; s.X = w.X;
  if (sk.linkT > 0 && (sk.linkT -= dt) <= 0) { sk.emit("bank"); s.flow = 0; s.did = null; }

  /* The slope where you are standing. */
  const on = s.q > 0, u = clamp(s.q, 0.001, 1), rise = on ? H * e * u ** (e - 1) : 0, dS = Math.hypot(W, rise), sin = rise / dS;
  const sp = Math.sin(s.phi), cp = Math.cos(s.phi) * s.side; // cp > 0: heading down the line
  const soup = ahead < -0.6 && !s.tube && !s.float;

  /* Hold jump to press down into the board; let go to come up off it. At the lip that throws you, anywhere else it is speed. */
  s.jumpT += dt; s.pump = Math.max(0, s.pump - dt);
  if (sk.charging && inp.jumpR) { s.pop = clamp(sk.charge / T.chargeTime); s.jumpT = 0; if (s.pump <= 0 && !soup) { s.v += 1.5 * s.pop * (0.4 + steep); s.pump = 0.55; sk.emit("pump"); } }
  if (!inp.jump) sk.charging = false;

  /* ---- things you hold ---- */
  const trim = Math.abs(sp) < 0.55 && cp > 0;
  const deep = q.deep; // how far back the tube goes, metres
  const cover = deep > 0 && H > 0.9 && w.X < w.Xb && ahead < 2.6 && ahead > -deep && s.q > 0.12 && s.q < 0.88;
  if (inp.grind && cover && cp > 0 && !s.float) {
    if (!s.tube) { trick(sk, SURF.tube, 0.7 + H * 0.25); sk.emit("tube", true); }
    s.tube += dt; sk.linkT = WAVE.link; sk.emit("hold", dt);
  } else if (s.tube) { if (s.tube > 0.7 && ahead > -0.5) { trick(sk, SURF.spat, clamp(s.tube)); sk.emit("spat"); } s.tube = 0; sk.emit("tube", false); }
  const drag = inp.grind && !s.tube && !s.float && on && s.q > 0.2 && trim && !soup;
  if (drag) { if (!s.drag) trick(sk, SURF.drag); s.drag += dt; sk.linkT = WAVE.link; sk.emit("hold", dt); } else if (s.drag && !inp.grind) s.drag = 0;

  if (!sk.manual && inp.flipP && trim && !soup && !s.tube && !s.float && s.t > 0.4) {
    sk.manual = { nose: true, bal: (sk.rng() - 0.5) * 0.14, vel: 0, t: 0, sign: sk.rng() < 0.5 ? -1 : 1 };
    s.nose = 0; trick(sk, SURF.five); sk.want = null;
  }
  if (sk.manual) {
    const m = sk.manual;
    m.t += dt; s.nose += dt; sk.linkT = WAVE.link;
    sk.balance(m, inp.y, dt, 0.9);
    sk.emit("hold", dt);
    if (s.nose > 1.5 && !m.ten) { m.ten = true; trick(sk, SURF.ten); }
    if (Math.abs(m.bal) >= 1) return wipe(sk, s, w, "nose");
    if (!inp.flip || soup) sk.manual = null;
  }

  /* ---- steering ---- */
  sk.turn += (inp.x - sk.turn) * ease(13, dt);
  let rate = lerp(WAVE.turn, WAVE.turnFast, clamp(s.v / 13)) * (sk.manual ? 0.35 : s.tube ? 0.5 : 1) * (inp.y < 0 ? 1.25 : 1);
  if (s.snap > 0) { s.snap -= dt; rate = 0; const t = s.side > 0 ? -0.85 : PI + 0.85; s.phi += wrap(t - s.phi) * ease(9, dt); }
  else {
    s.phi += sk.turn * rate * dt;
    s.wheel += sk.turn * rate * dt;
    /* Hands off and it finds its own line, half way up and going the right way. */
    if (!inp.x) {
      const mid = s.tube ? 0.46 : 0.52, t = clamp((mid - s.q) * 1.5, -0.75, 0.75), want = s.side > 0 ? t : PI - t;
      s.phi += wrap(want - s.phi) * ease(soup ? 1 : 3.4, dt);
      if (Math.abs(wrap(want - s.phi)) < 0.3) s.wheel = 0;
    }
  }
  s.phi = wrap(s.phi);

  /* ---- speed: gravity, what the wave gives you, and drag ---- */
  /* The part that is breaking runs along the wave at `line`. Left alone you settle just ahead of it; push and you race it. */
  const line = w.X > w.Xb ? 3.6 : Math.min(12.5, w.c / (s.side > 0 ? q.tanR : q.tanL)), can = 5.6 + steep * 9;
  if (!soup) s.v += (clamp(line * 1.06 + clamp((4.5 - ahead) * 0.42, -2.2, 3.4) + (inp.y > 0 ? 2 : 0), 3.4, can) - q.c.chop * 0.8 - s.v) * ease(on ? 1.25 : 1.9, dt);
  s.v += -WAVE.gravity * sin * sp * (sp > 0 ? 0.42 : 1) * dt; // the way up is kinder than it should be, or nobody would reach the top
  if (inp.y < 0) s.v -= (s.tube ? 4.4 : 6) * dt;
  if (s.drag) s.v -= 1.3 * dt;
  if (s.tube) { s.v += (line - 0.25 + inp.y * 1.7 - s.v) * ease(3.4, dt); }
  if (soup) s.v += (3 - s.v) * ease(1.4, dt);
  s.v = clamp(s.v, soup ? 1.5 : 2.2, 17);

  /* ---- along and up ---- */
  const cz = Math.cos(s.phi), sy = Math.sin(s.phi);
  s.z += s.v * cz * dt;
  s.far += s.v * dt;
  s.q += (s.v * sy * dt) / dS;
  /* Too slow and the wave takes you up with it. */
  if (on && !soup) s.q += (Math.max(0, 4.6 - s.v) * 0.16 * dt * 2.6) / W;
  if (s.q < -0.9) { s.q = -0.9; if (sy < 0) s.phi += wrap((s.side > 0 ? 0 : PI) - s.phi) * ease(5, dt); }

  if (soup) {
    s.foam += dt;
    s.q += (-0.12 - s.q) * ease(3, dt); // rolled down in front of it
    const mad = H > 0.85 && s.foam > WAVE.foam && ahead < -1.6 && Math.cos(s.phi) * s.side > 0.35 && s.X > 12;
    if (mad && s.t > 0.7) return wipe(sk, s, w, "foam");
  } else s.foam = Math.max(0, s.foam - dt * 2);

  turns(sk, s, sp, sy, cz * s.side, ahead, H);

  /* ---- the top ---- */
  if (s.float) {
    s.float += dt; s.q = 1; sk.linkT = WAVE.link; sk.emit("hold", dt);
    s.v = Math.max(s.v - 1.6 * dt, 4);
    s.phi += wrap((s.side > 0 ? 0 : PI) - s.phi) * ease(8, dt);
    if (!inp.grind || s.float > 1.7 || ahead < -11) { s.float = 0; s.q = 0.97; s.snap = 0.3; }
  } else if (s.q >= 1) {
    const up = s.v * sy;
    if (up > 2.2 && (s.jumpT < 0.34 || sk.charging) && steep > 0.16) return launch(sk, s, w, up);
    if (inp.grind && steep > 0.3 && up > 0.6) { s.float = 0.001; trick(sk, SURF.floater); sk.emit("lip", 0.5); s.q = 1; }
    else if (steep < 0.2 || s.v < 2.6 || inp.y < 0) return leave(sk, s, "kick"); // pull back at the top and you are off
    else {
      s.q = 0.985; s.snap = 0.34; s.v *= 0.93; s.climb = false; s.wheel = 0;
      trick(sk, up > 6 ? SURF.snap : SURF.lip, clamp(0.55 + up * 0.09, 0.6, 1.6));
      sk.emit("lip", clamp(up / 8, 0.3, 1.2));
    }
  }

  if (s.z > q.z1 - 5 || s.z < q.z0 + 5) return leave(sk, s, "end");

  /* ---- back into the world ---- */
  const v = Math.max(s.q, s.q <= 1 ? s.q : 1);
  p.set(q.crest(w, s.z) + (1 - v) * W, q.level + (v > 0 ? H * v ** e : 0), s.z);
  if (soup) p.y = Math.max(p.y, q.level + q.height(p.x, p.z) * 0.8);
  p.y += q.c.chop * 0.07 * Math.sin(s.far * 2.3 + s.t * 5) * clamp(s.v / 8);
  /* The board points where it is going through the water: along the wave, and in with it. */
  c.set(-W, rise, 0).divideScalar(dS); // up the face
  f.set(0, 0, cz * s.v).addScaledVector(c, sy * s.v).addScaledVector(c, -w.c * (soup ? 1.2 : 0.42)).normalize();
  b.set(rise, W, 0).normalize();
  n.lerp(b.lerp(UP, 0.12), ease(16, dt)).normalize();
  f.addScaledVector(n, -f.dot(n)).normalize();
  sk.speed = s.v; sk.pushing = false; sk.state = GROUND;
  s.spray = on && !soup ? Math.abs(sk.turn) * clamp((s.v - 4) / 7) : 0;
  if (p.x > q.edge - WAVE.wade / 0.05) { if (s.t > 3) trick(sk, SURF.sand); sk.emit("beached", s.t); return ashore(sk, s, clamp(s.v * 0.8, 4.5, 8)); }
}

const wrap = (r) => Math.atan2(Math.sin(r), Math.cos(r));

/* A turn is named when it is over: where it was, how hard, and which way round. */
function turns(sk, s, was, now, along, ahead, H) {
  const k = clamp(0.5 + s.v * 0.07, 0.6, 1.5);
  s.top = Math.max(s.top, s.q);
  if (s.climb && now < -0.22) {
    s.climb = false;
    const w = Math.abs(s.wheel); s.wheel = 0;
    if (w > 5.4) trick(sk, SURF.three, k);
    else if (s.back) { s.cut = 1.6; trick(sk, SURF.cutback, k); sk.emit("lip", 0.35); }
    else if (s.top > 0.72 && w > 0.6) { trick(sk, SURF.top, k); sk.emit("lip", 0.25); }
    s.top = 0; s.back = false;
  } else if (!s.climb && now > 0.22) {
    s.climb = true; s.top = s.q;
    const w = Math.abs(s.wheel); s.wheel = 0;
    if (s.back && s.cut > 0 && ahead < 5) { trick(sk, SURF.round, k); sk.emit("lip", 0.6); }
    else if (s.low < 0.34 && w > 0.7 && s.v > 6) trick(sk, SURF.bottom, k * (0.8 + H * 0.15));
    s.low = 1; s.back = false;
  }
  s.low = Math.min(s.low === undefined ? 1 : s.low, s.q);
  s.cut = Math.max(0, (s.cut || 0) - 1 / 120);
  if (along < -0.3) s.back = true;
}

/* ---------------- over the top ---------------- */

function launch(sk, s, w, up) {
  const q = s.brk, k = Math.max(s.pop, sk.charging ? clamp(sk.charge / T.chargeTime) : 0);
  s.mode = "air"; s.t = 0;
  s.ay = s.h; s.ax = 0.1;
  s.vy = up * 0.62 + lerp(2.4, 4.6, k);
  s.vz = s.v * Math.cos(s.phi);
  const land = (2 * s.vy) / WAVE.air;
  s.va = (q.shape(w, Math.max(0.4, s.steep)).L * 0.42) / land; // it will still be there: come down on the face
  sk.state = AIR; sk.stateT = 0; sk.airT = 0; sk.airPeak = sk.p.y;
  sk.spin = sk.spinV = 0; sk.spun = false; sk.flip = sk.grab = null; sk.manual = null;
  sk.popped = true; sk.charging = false; sk.vert = null; sk.takeoff.copy(sk.p); sk.takeoffRail = null; sk.linkT = 0;
  sk.emit("air");
  trick(sk, SURF.punt, clamp(0.6 + up * 0.08, 0.7, 1.4)); sk.linkT = 0;
  sk.emit("lip", 1);
  sk.emit("ollie", k);
}

/* Where the face will be when you come down, near enough. */
export function seaTime(sk) {
  const s = sk.sea;
  if (s.mode !== "air") return 1;
  const h = s.ay - s.h * 0.45;
  return Math.max(0, (s.vy + Math.sqrt(Math.max(0, s.vy * s.vy + 2 * WAVE.air * h))) / WAVE.air);
}

function air(sk, s, dt, inp) {
  const q = s.brk, w = q.waves.find((v) => v.n === s.n), { p, f, n } = sk;
  if (!w) return leave(sk, s, "end");
  sk.airT += dt;
  if (!inp.jump) sk.charging = false;
  const special = sk.flip && sk.flip.def.body;
  sk.spinV += ((special ? 0 : -inp.x) * T.spinRate - sk.spinV) * ease(inp.x ? T.spinEase : T.spinEase * 1.5, dt);
  if (Math.abs(sk.spinV) > 0.02) { const r = sk.spinV * dt; f.applyAxisAngle(n, r); sk.spin += r; if (Math.abs(sk.spin) > 0.6) sk.spun = true; }
  n.lerp(UP, ease(5, dt)).normalize();
  f.addScaledVector(n, -f.dot(n)); if (f.lengthSq() < 1e-4) f.set(1, 0, s.side); f.normalize();
  /* Hands off, it comes round to the nearest end that lands. */
  a.set(w.c * 0.7 + s.va, 0, s.vz).normalize();
  let t = Math.atan2(c.crossVectors(f, a).dot(n), f.dot(a));
  if (!inp.x && sk.airT > 0.1) { let g = t; if (g > PI / 2) g -= PI; if (g < -PI / 2) g += PI; f.applyAxisAngle(n, g * ease(5, dt)); }
  sk.stepTricks(dt, inp);

  s.vy -= WAVE.air * dt;
  s.ay += s.vy * dt; s.ax += s.va * dt; s.z += s.vz * dt;
  s.z = clamp(s.z, q.z0 + 4, q.z1 - 4);
  p.set(q.crest(w, s.z) + s.ax, q.level + s.ay, s.z);
  sk.airPeak = Math.max(sk.airPeak, p.y);
  sk.speed = Math.hypot(s.vz, s.va);
  const L = q.look(w, s.z, s.side), sh = q.shape(w, L.steep), v = 1 - s.ax / sh.L, y = v > 0 ? sh.H * Math.min(1, v) ** sh.e : 0;
  s.ahead = L.ahead; s.steep = L.steep; s.h = sh.H;
  if (s.vy > 0 || s.ay > y) return;

  /* Down. */
  let why = null, rough = false;
  t = Math.abs(t);
  const off = Math.min(t, PI - t);
  if (sk.flip && sk.flip.t < sk.flip.def.time * 0.72) why = "flip";
  else if (sk.grab && sk.grab.out <= 0 && sk.grab.t > 0.14) why = "grab";
  else if (off > sk.K.landSketchy) why = "angle";
  else if (L.ahead < -3 && sh.H > 0.85) why = "foam";
  else if (off > sk.K.landClean) rough = true;
  if (why) return wipe(sk, s, w, why);
  sk.flip = sk.grab = null; sk.state = GROUND; sk.stateT = 0; sk.groundT = 0;
  sk.settleAir();
  s.mode = "ride"; s.t = Math.max(s.t, 0.75); s.q = clamp(v, 0.05, 0.96); s.foam = 0; s.snap = 0; s.wheel = 0; s.top = 0; s.low = 1; s.climb = false; s.back = false; s.jumpT = 9; s.pop = 0;
  s.phi = s.side > 0 ? -0.6 : PI + 0.6; s.phi = wrap(s.phi); s.landed = true; sk.fakie = false;
  s.v = clamp(Math.abs(s.vz) * 0.92 + 1.8, 5, 14) * (rough ? 0.75 : 1);
  sk.linkT = WAVE.link;
  f.set(0.6, 0, s.side).normalize();
  sk.emit("land", { impact: -s.vy, sketchy: rough, air: sk.airT, from: sk.takeoff, fromRail: null, body: n.clone(), vert: false, height: sk.airPeak - p.y, wet: true });
}

/* ---------------- getting off ---------------- */

/* Out over the back, on purpose or because there is no wave left. What you had is yours. */
function leave(sk, s, how) {
  const { p, f } = sk, w = s.brk.waves.find((v) => v.n === s.n);
  if (w) { p.x = s.brk.crest(w, clamp(s.z, s.brk.z0, s.brk.z1)) - Math.max(2, w.h * 1.6); s.hit = w.n; }
  drop(sk);
  sk.state = GROUND;
  s.mode = "paddle"; s.t = 0; s.dive = 0; s.wait = 0.7; s.tube = s.float = 0;
  s.vx = -2.5; s.vz = clamp(s.v * Math.cos(s.phi) * 0.4, -4, 4);
  f.set(-1, 0, s.side * 0.4).normalize();
  sk.linkT = 0;
  sk.emit("bank");
  sk.emit("over", how);
}

function wipe(sk, s, w, why) {
  sk.f.y = 0; sk.f.normalize();
  sk.bail(why);
  tumble(sk, s, w, clamp(1.1 + w.h * 0.3, 1.2, 2.6), true);
}

/* Held under and rolled in towards the beach. */
function tumble(sk, s, w, secs, bailed) {
  s.mode = "under"; s.t = 0; s.secs = secs; s.roll = w.c * 0.55; s.hit = w.n; s.dive = 0; s.bailed = bailed; s.tube = s.float = 0;
  sk.manual = null; sk.linkT = 0;
  sk.state = BAIL; sk.bailT = 0;
  if (!bailed) sk.emit("mauled", w.h);
}

function under(sk, s, dt, inp) {
  const { p } = sk, q = s.brk;
  sk.bailT += dt;
  s.roll *= Math.exp(-dt * 1.1);
  p.x += s.roll * dt;
  hold(s, p);
  const deep = Math.sin(clamp(s.t / s.secs) * PI) * Math.min(1.5, q.depth(p.x) * 0.6);
  p.y += (q.level + q.height(p.x, p.z) * 0.6 - deep - p.y) * ease(9, dt);
  sk.speed = s.roll;
  const dry = p.x > q.edge - WAVE.wade / 0.05;
  if (s.t < s.secs && !dry && !(s.t > 0.45 && inp.jumpP)) return;
  sk.state = GROUND; sk.stateT = 0;
  sk.f.set(-1, 0, 0); sk.n.copy(UP);
  sk.emit("recover");
  if (dry) return ashore(sk, s, 3.4);
  s.mode = "paddle"; s.t = 0; s.wait = 0.5; s.vx = 0; s.vz = 0;
}
