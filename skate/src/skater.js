/* Skater physics. Fixed step, no DOM, no rendering: main.js feeds it input and listens to its events.
   Arcade rules throughout. Speed belongs to the heading, rails are magnetic, landings forgive a lot. */

import { Vector3 } from "../vendor/three.min.js";
import { TUNE as T } from "./config.js";
import { seaTime, stepSea, wade } from "./surfer.js";
import { DECK, FOOT, SNOW, WALK, stepFoot, suits, swap, underfoot } from "./ground.js";
import { BUTTERS, DROPS, FLIPS, UPGRADES, GRABS, GRINDS, MANUALS, SLIDES, SNOW_FLIPS, SNOW_GRABS, SPECIALS, RAIL_SPECIAL, REVERT, SKITCH, dirKey } from "./tricks.js";

export const GROUND = 0, AIR = 1, GRIND = 2, BAIL = 3;

const UP = new Vector3(0, 1, 0);
const a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3();
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (x, y, t) => x + (y - x) * t;
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

/* Signed angle from u to v about axis n. */
function angleAbout(u, v, n) {
  c.crossVectors(u, v);
  return Math.atan2(c.dot(n), u.dot(v));
}

export class Skater {
  constructor(park, emit, rng = Math.random) {
    this.K = T; // the forgiving parts: EASY for people, see config.js
    this.park = park;
    this.col = park.col;
    this.emit = emit;
    this.rng = rng;
    this.carry = WALK.carry;
    this.p = new Vector3();
    this.v = new Vector3();
    this.n = new Vector3(0, 1, 0); // surface normal on the ground, body up in the air
    this.f = new Vector3(0, 0, 1); // heading
    this.safeP = new Vector3();
    this.safeF = new Vector3();
    this.takeoff = new Vector3();
    this.reset();
  }

  reset(spawn = this.park.spawn) {
    this.p.copy(spawn.p);
    this.f.copy(spawn.f);
    this.n.copy(UP);
    this.v.set(0, 0, 0);
    this.safeP.copy(spawn.p);
    this.safeF.copy(spawn.f);
    this.state = GROUND;
    this.speed = 5;
    this.fakie = false;
    this.turn = 0;
    this.surf = null;
    this.charging = false;
    this.charge = 0;
    this.manual = null;
    this.grind = null;
    this.vert = null;
    this.flip = null;
    this.grab = null;
    this.spin = 0; // player-made rotation in this air
    this.spinV = 0;
    this.airT = 0;
    this.groundT = 0;
    this.popped = true;
    this.linkT = 0;
    this.fromVert = false;
    this.revertT = 0;
    this.grindBuf = 0;
    this.railBlock = null;
    this.railBlockT = 0;
    this.bailT = 0;
    this.stateT = 0;
    this.grace = 0;
    this.wallT = 0;
    this.smooth = 0; // vertical pop hidden by the renderer
    this.red = false;
    this.pushing = false;
    this.pushT = 0;
    this.lastRail = null;
    this.takeoffRail = null;
    this.takeoff.copy(this.p);
    this.railTravel = 0;
    this.safeT = 0;
    this.airPeak = 0;
    this.freeze = false; // ignore input (run over)
    this.want = null; // a flip or grab waiting its turn: { flip, key, t }
    this.hop = 0; // time left on a jump let go just before touchdown
    this.hops = 0; // quick hops and manuals since the combo began or last touched a rail
    this.manuals = 0;
    this.fast = false; // last rolled on a road: hills may take you past the usual top speed
    this.offT = 0; // time spent somewhere you are not meant to be, like a roof or a cliff
    this.tow = null; // holding on to the back of something: { car, side, back, t, far }
    this.towWait = 0;
    this.sling = 0; // the speed you were let go at, wearing off
    this.honkT = 0;
    this.sea = null; // in the water, on the other board: see surfer.js
    this.ride = null; // what is on their feet, once they have looked down: see ground.js
    this.arm = null; // and what they are carrying, on foot
    this.off = this.swapT = 0;
    this.carries = 0; // times this combo has been carried from one board to another
    this.held = 0; // what was left of that when they jumped
    this.linkMax = this.K.linkWindow;
    this.slideT = 0; // sideways and stopping: long enough and it is a powerslide
    this.tweak = 0; // the longest grab of this air
    this.offBack = false; // left the ground backwards
  }

  get heading() { return this.f; }

  /* Would a jump right now carry the combo on? */
  get canHop() { return this.linkT > 0 && this.groundT <= this.K.hopWindow * T.hopShrink ** this.hops; }

  step(dt, inp) {
    if (this.freeze) inp = IDLE;
    this.stateT += dt;
    this.grindBuf = inp.grindP ? 0.28 : Math.max(0, this.grindBuf - dt);
    this.railBlockT = Math.max(0, this.railBlockT - dt);
    this.wallT = Math.max(0, this.wallT - dt);
    this.grace = Math.max(0, this.grace - dt);
    this.smooth *= Math.exp(-dt * 16);
    if (this.want && (this.want.t -= dt) <= 0 && (this.want.flip || !inp.grab)) this.want = null;
    this.hop = Math.max(0, this.hop - dt);
    this.towWait = Math.max(0, this.towWait - dt); this.honkT = Math.max(0, this.honkT - dt);
    this.sling = Math.max(0, this.sling - dt * 2.2);
    if (this.state !== BAIL) {
      if ((inp.flipP || inp.grabP) && (this.state !== GROUND || this.charging) && (!this.sea || this.state === AIR || this.sea.q > 0.8)) this.want = { flip: inp.flipP, key: dirKey(inp.x, inp.y), t: T.trickBuffer };
      if (inp.jumpP) { this.charging = true; this.charge = 0; }
      if (this.charging) this.charge += dt;
    }
    if (this.sea) { stepSea(this, dt, inp); return; }
    switch (this.state) {
      case GROUND: this.stepGround(dt, inp); break;
      case AIR: this.stepAir(dt, inp); break;
      case GRIND: this.stepGrind(dt, inp); break;
      default: this.stepBail(dt, inp);
    }
    if (this.park.traffic && this.p.x < -1060 && this.state < GRIND && !this.tow) this.meet(inp);
    if (this.p.x < -1400) { wade(this); if (this.sea) return; }
    if (this.offT > 0.45 || this.park.lost(this.p)) this.lose();
    else if (this.park.inside(this.p)) this.recover();
  }

  /* ---------------- ground ---------------- */

  stepGround(dt, inp) {
    if (this.tow) return this.stepTow(dt, inp);
    if (!this.ride) underfoot(this, 0); // just put here: look down
    if (this.ride === FOOT) { stepFoot(this, dt, inp); return underfoot(this, dt); }
    this.groundT += dt;
    const { n, f, p } = this;

    if (this.linkT > 0) {
      this.linkT -= dt;
      if (inp.grabP && this.fromVert) this.revert();
      if (this.linkT <= 0 && !this.manual) this.rest();
    }
    if (this.revertT > 0) this.revertT = Math.max(0, this.revertT - dt);

    /* Manual: hold the flip key. Pressed late in the air also counts. */
    if (!this.manual && inp.flip && ((inp.flipP && !this.charging) || this.manualBuf) && n.y > 0.85 && this.speed > 2.5) this.startManual(inp);
    this.manualBuf = false;
    if (this.manual) this.stepManual(dt, inp);
    if (this.state !== GROUND) return;

    /* Steering */
    this.turn += (inp.x - this.turn) * ease(T.turnEase, dt);
    let rate = lerp(T.turnSlow, T.turnFast, clamp(this.speed / 12, 0, 1));
    if (inp.y < 0 && !this.manual) rate *= 1.45;
    if (this.manual) rate *= 0.8;
    if (Math.abs(this.turn) > 0.001) f.applyAxisAngle(n, -this.turn * rate * dt);

    /* Slopes: gravity along the heading, and a slow fall-line pull that makes carving arc back down. */
    this.speed -= T.gravity * T.slopeGravity * f.y * dt;
    if (n.y < 0.8) {
      a.copy(UP).multiplyScalar(-1).addScaledVector(n, n.y); // downhill in plane
      b.crossVectors(f, n); // right
      f.applyAxisAngle(n, -a.dot(b) * T.gravity * 0.42 * dt / Math.max(this.speed, 3.5));
    }

    const boost = (this.red ? T.redBoost : 1) * ((this.surf && this.surf.pace) || 1);
    const flat = n.y > 0.9;
    this.pushing = false;
    if (this.manual) {
      this.speed -= 0.35 * dt;
    } else if (inp.y < 0 && !this.freeze) {
      this.speed = Math.max(0, this.speed - T.brake * (this.slideT > 0 ? T.slideBrake : 1) * dt);
    } else if (this.freeze) {
      this.speed = Math.max(0, this.speed - 3.2 * dt);
    } else if (flat) {
      const sprint = inp.y > 0;
      const goal = (sprint ? T.sprint : T.cruise) * boost;
      if (this.speed < goal) {
        this.speed += (sprint ? T.sprintAccel : T.pushAccel) * dt * (1.15 - 0.65 * (this.speed / goal));
        this.pushing = !this.charging && this.speed < goal - 0.4;
      } else this.speed -= (this.speed - goal) * T.overspeedDrag * dt;
    }
    if (this.ride === SNOW) this.pushing = false; // both feet are done up
    this.pushT = this.pushing ? this.pushT + dt : 0;
    this.stepSlide(dt, inp);
    if (this.speed < 0) {
      f.negate();
      this.speed = -this.speed;
      this.fakie = !this.fakie;
    }
    if (this.speed > T.maxSpeed) this.speed = this.fast ? Math.min(this.speed, Math.max(T.roadSpeed, this.sling)) : Math.max(T.maxSpeed, this.speed - 14 * dt);

    /* Grind from the ground: hold the key near a low rail and the board hops on. */
    if ((inp.grind || this.grindBuf > 0) && this.speed > 2 && this.tryGrind(inp, true)) return;

    if ((this.charging && inp.jumpR) || (this.hop > 0 && n.y > 0.85)) { this.ollie(); return; }
    if (!inp.jump && this.charging) this.charging = false;

    this.move(dt);
    this.unstick(dt, inp);

    this.mark(dt);
    underfoot(this, dt);
  }

  /* Remember the last good ground, and notice if this is not it. */
  mark(dt) {
    const { p, f, n } = this;
    this.offT = this.state === GROUND && this.surf && this.surf.out ? this.offT + dt : 0;
    if (this.state === GROUND && n.y > 0.92 && this.surf && !this.surf.ramp && !this.surf.out && !this.surf.wild) {
      this.safeT += dt;
      if (this.safeT > 0.35) { this.safeT = 0; this.safeP.copy(p); this.safeF.copy(f); }
    }
  }

  /* The combo is over: legs back, and into the bank with it. */
  rest() { this.hops = this.manuals = this.carries = 0; this.emit("bank"); }

  /* Brake and turn at speed and the board comes round sideways. Hold it there and it is a trick, and it keeps a combo going. */
  stepSlide(dt, inp) {
    const on = inp.y < 0 && !this.manual && !this.charging && this.n.y > 0.8 && Math.abs(this.turn) > 0.7 && this.speed > (this.slideT > 0 ? 3 : T.slideSpeed);
    if (!on) { if (this.slideT > T.slideTime) { this.linkT = this.K.linkWindow + 0.16; this.groundT = 0; } this.slideT = 0; return; }
    const was = this.slideT;
    this.slideT += dt;
    if (this.slideT < T.slideTime) return;
    const d = SLIDES[this.ride] || SLIDES.deck;
    if (was < T.slideTime) { this.emit("trick", { name: d.name, pts: d.pts, kind: "ground", rate: d.rate }); this.emit("slide", this.speed); }
    this.linkT = this.K.linkWindow;
    this.emit("hold", dt);
  }

  /* ---------------- traffic ---------------- */

  /* A truck or a van within reach. Hold grind by the back of it and you are on; get in front of it and you are not. */
  meet(inp) {
    const { p, f } = this;
    for (const c of this.park.traffic.cars) {
      const dx = p.x - c.p.x, dz = p.z - c.p.z, dy = p.y - c.p.y;
      if (dx * dx + dz * dz > 90 || dy < -1.6 || dy > c.tall) continue;
      const l = Math.hypot(c.f.x, c.f.z) || 1, fx = c.f.x / l, fz = c.f.z / l, along = dx * fx + dz * fz, side = -dx * fz + dz * fx, face = f.x * fx + f.z * fz;
      if (this.state === GROUND && this.ride !== FOOT && inp.grind && this.towWait <= 0 && c.v > 4 && face > -0.25 && along > -c.half - T.towReach && along < -c.half + 2.4 && Math.abs(side) < c.wide + T.towSide) return this.hitch(c, side, -along - c.half);
      const room = c.wide + 0.34;
      if (Math.abs(side) >= room || Math.abs(along) > c.half + 0.3) continue;
      if (this.state === GROUND && face < -0.4 && along > c.half - 1.6 && Math.abs(side) < c.wide * 0.85) { if (this.manual) this.emit("manualEnd"); return this.bail("traffic"); }
      /* Shouldered aside, towards whichever side you were nearer. */
      const s = side < 0 ? -1 : 1, push = room - Math.abs(side), h = this.col.ray(p.x, p.y + 0.4, p.z, -fz * s, 0, fx * s, push + 0.3);
      const k = h ? Math.max(0, h.t - 0.3) : push;
      p.x -= fz * s * k; p.z += fx * s * k;
      if (this.honkT <= 0) { this.honkT = 1.2; this.emit("honk", c); this.emit("scrape"); }
    }
  }

  hitch(c, side, back) {
    if (this.manual) this.emit("manualEnd");
    this.manual = null;
    this.linkT = 0;
    this.charging = false;
    this.want = null;
    this.fakie = false;
    this.pushing = false;
    this.hops = this.manuals = 0;
    this.tow = { car: c, side: clamp(side, -c.wide + 0.2, c.wide - 0.2), slip: side - clamp(side, -c.wide + 0.2, c.wide - 0.2), back: back - T.towGap, t: 0, far: 0 };
    this.emit("trick", { name: SKITCH.name, pts: SKITCH.pts, kind: "skitch", rate: SKITCH.rate });
    this.emit("towStart", c);
  }

  stepTow(dt, inp) {
    const w = this.tow, c = w.car, { p, f, n } = this;
    w.t += dt;
    this.turn += (inp.x - this.turn) * ease(T.turnEase, dt);
    w.side = clamp(w.side + inp.x * 2.4 * dt, -c.wide + 0.2, c.wide - 0.2);
    w.slip *= Math.exp(-dt * 6); w.back *= Math.exp(-dt * 6);
    this.park.traffic.behind(c, w.side + w.slip, a, T.towGap + w.back);
    this.speed = c.v;
    f.lerp(c.f, ease(14, dt)).normalize();
    const h = this.col.ray(a.x, a.y + 1.1, a.z, 0, -1, 0, 2.6);
    if (h && h.ny > 0.7) this.stick(h); else p.copy(a);
    w.far += c.v * dt;
    this.emit("hold", dt * (w.t < 6 ? 1 : 0.3)); // it is a lift, not a career
    this.emit("tow", c.v * dt);
    this.safeT += dt;
    if (this.safeT > 0.35 && n.y > 0.9) { this.safeT = 0; this.safeP.copy(p); this.safeF.copy(f); }
    const jump = this.charging && inp.jumpR;
    if (inp.grind && !jump && !this.freeze) { if (!inp.jump) this.charging = false; return; }
    /* Let go: you keep every bit of the speed. */
    this.tow = null;
    this.towWait = 0.5;
    this.speed = this.sling = c.v + (Math.abs(w.side) > c.wide * 0.5 ? 2.5 : 0); // and a bit more if you have swung out to pass
    this.fast = true;
    this.linkT = this.K.linkWindow;
    this.groundT = 0;
    this.fromVert = false;
    this.emit("towEnd", w);
    if (jump) this.ollie(); else this.charging = false;
  }

  /* Wedged in a corner: after two seconds on the same spot, point back at the middle of the lot, or at open ground. */
  unstick(dt, inp) {
    const { p, f, n } = this;
    if (!this.spot) this.spot = p.clone();
    if (inp.y < 0 || this.freeze || p.distanceToSquared(this.spot) > 2.2) { this.spot.copy(p); this.spotT = 0; return; }
    this.spotT = (this.spotT || 0) + dt;
    if (this.spotT < 2) return;
    this.spotT = 0;
    this.park.open(p, a).addScaledVector(n, -a.dot(n));
    if (a.lengthSq() < 0.01) return;
    f.copy(a.normalize());
    this.speed = Math.max(this.speed, 4.5);
  }

  move(dt) {
    const { p, n, f, col } = this;
    const step = this.speed * dt;

    /* Walls ahead */
    let h = col.ray(p.x + n.x * 0.36, p.y + n.y * 0.36, p.z + n.z * 0.36, f.x, f.y, f.z, step + 0.42);
    if (h && !h.surf.ramp && h.nx * n.x + h.ny * n.y + h.nz * n.z < T.wallAngle) {
      this.hitWall(h.nx, h.ny, h.nz);
      if (this.state !== GROUND) return;
    }

    b.copy(p).addScaledVector(f, this.speed * dt); // candidate
    const probe = 0.62;
    h = col.ray(b.x + n.x * probe, b.y + n.y * probe, b.z + n.z * probe, -n.x, -n.y, -n.z, probe + 0.3);
    if (h) {
      const same = h.nx * n.x + h.ny * n.y + h.nz * n.z;
      const rise = probe - h.t;
      const convex = h.nx * f.x + h.ny * f.y + h.nz * f.z > 0;
      if (convex && (same < T.launchAngle || (this.fast && same < T.crestAngle && this.speed > T.crestSpeed))) return this.launch();
      if (same > 0.95 && rise > T.stepUp) return this.hitWall(-f.x, 0, -f.z);
      if (same > 0.95 && rise > 0.05) this.smooth -= rise;
      this.stick(h);
    } else if (n.y > 0.9) {
      /* Kerbs: drop with the ground instead of becoming airborne for two frames. */
      h = col.ray(b.x, b.y + 0.3, b.z, 0, -1, 0, 0.3 + T.stepUp + 0.03);
      if (h && h.ny > 0.8) {
        this.smooth += b.y - h.y;
        this.stick(h);
      } else return this.launch();
    } else return this.launch();

    /* Shoulder room */
    a.crossVectors(f, n);
    for (const s of [1, -1]) {
      h = col.ray(p.x + n.x * 0.4, p.y + n.y * 0.4, p.z + n.z * 0.4, a.x * s, a.y * s, a.z * s, 0.34);
      if (h && !h.surf.ramp) {
        const push = 0.34 - h.t;
        p.x += h.nx * push; p.z += h.nz * push;
      }
    }
  }

  stick(h) {
    const { p, n, f } = this;
    p.set(h.x, h.y, h.z);
    n.set(h.nx, h.ny, h.nz);
    f.addScaledVector(n, -f.dot(n));
    if (f.lengthSq() < 1e-6) f.set(0, 0, 1).addScaledVector(n, -n.z);
    f.normalize();
    this.fast = !!h.surf.road;
    if (this.surf !== h.surf) {
      const was = this.surf && this.surf.id;
      this.surf = h.surf;
      if (was !== h.surf.id) this.emit("surface", h.surf.id);
    }
  }

  hitWall(nx, ny, nz) {
    const { f, n } = this;
    a.set(nx, ny, nz).addScaledVector(n, -(nx * n.x + ny * n.y + nz * n.z));
    if (a.lengthSq() < 1e-6) return;
    a.normalize();
    const into = -f.dot(a);
    if (into <= 0) return;
    if (into > 0.72) {
      if (this.speed > 3 && this.wallT <= 0) this.emit("bonk", this.speed);
      f.addScaledVector(a, 2 * into).normalize();
      this.speed = Math.max(1.6, this.speed * 0.38);
      if (this.manual) { this.manual = null; this.emit("manualEnd"); this.rest(); }
    } else {
      f.addScaledVector(a, into + 0.06).normalize();
      this.speed *= 1 - into * 0.12;
      if (this.wallT <= 0 && into > 0.3) this.emit("scrape");
    }
    this.wallT = 0.25;
  }

  ollie() {
    const { v, f, n, surf } = this;
    const k = clamp(this.charge / T.chargeTime, 0, 1);
    const pop = lerp(T.popMin, T.popMax, k);
    const off = this.hop > 0 ? T.jumpBuffer - this.hop : this.groundT; // how far from touchdown the jump was let go, either side
    this.hopped = this.linkT > 0 && n.y > 0.8 && off <= this.K.hopWindow * T.hopShrink ** this.hops;
    this.charging = false;
    this.hop = 0;
    v.copy(f).multiplyScalar(this.speed);
    const vertical = surf && surf.vert && n.y < 0.55;
    if (vertical && f.y > 0.25) {
      v.y += pop * T.vertPop;
      this.leaveGround(surf.vert);
    } else if (vertical) {
      v.addScaledVector(n, pop * 0.7);
      v.y += pop * 0.4;
      this.leaveGround(null);
    } else {
      if (v.y < 0) v.y *= 0.35; // ollies off stairs and banks go up, not down
      v.y += f.y > 0.2 ? pop * 0.8 : pop; // the ramp already did some of the work
      this.leaveGround(null);
    }
    this.popped = true;
    this.emit("ollie", k);
  }

  launch() {
    const { v, f, surf } = this;
    v.copy(f).multiplyScalar(this.speed);
    const vert = surf && surf.vert && f.y > 0.3 && this.n.y < 0.5 ? surf.vert : null;
    this.leaveGround(vert);
    this.popped = this.ride === FOOT; // no board, nothing to pop
  }

  leaveGround(vert) {
    this.state = AIR;
    this.stateT = 0;
    this.airT = 0;
    this.airPeak = this.p.y;
    this.manual = null;
    this.spin = 0;
    this.spinV = 0;
    this.spun = false;
    this.flip = null;
    this.grab = null;
    this.takeoff.copy(this.p);
    this.takeoffRail = null;
    this.railTravel = 0;
    this.tweak = 0; this.slideT = 0; this.offBack = this.fakie;
    this.held = 0;
    if (this.ride === FOOT) { this.held = this.linkT; this.linkT = 0; } // a jump is not the end of a run
    if (this.linkT > 0) {
      this.linkT = 0;
      if (this.hopped) { this.hops++; this.emit("hop", this.hops); } else this.rest();
    }
    this.hopped = false;
    this.setVert(vert);
    this.emit("air");
  }

  setVert(z) {
    this.vert = z;
    if (!z) return;
    const { v, p, n, f } = this;
    v.addScaledVector(z.n, -v.dot(z.n));
    n.copy(z.n);
    f.addScaledVector(n, -f.dot(n)).normalize();
    this.vertOff = p.clone().sub(z.o).dot(z.n);
  }

  startManual(inp) {
    const m = (this.ride === SNOW ? BUTTERS : MANUALS)[inp.y > 0 ? "u" : ""];
    /* Every manual in a row starts further off balance, so flat ground runs out. Rails give you your legs back. */
    const lean = (this.rng() - 0.5) * 0.16, sign = this.rng() < 0.5 ? -1 : 1, tired = this.manuals++, side = Math.sign(lean) || 1;
    this.manual = { def: m, nose: inp.y > 0, bal: lean + side * tired * T.manualTired, vel: side * tired * T.manualTired * 2, t: 0, sign };
    this.linkT = 0;
    this.want = null;
    this.emit("trick", { name: m.name, pts: m.pts, kind: "manual", rate: m.rate });
    this.emit("manualStart");
  }

  stepManual(dt, inp) {
    const m = this.manual;
    m.t += dt;
    this.balance(m, inp.y, dt, 0.8);
    this.emit("hold", dt);
    if (Math.abs(m.bal) >= 1) return this.bail("manual");
    if (!inp.flip || this.speed < 1.6) {
      this.manual = null;
      this.linkT = 0.12;
      this.emit("manualEnd");
    }
  }

  /* Inverted pendulum that starts asleep and wakes up. */
  balance(m, input, dt, ease0) {
    const wake = clamp((m.t - ease0) / 3.5, 0, 1.6);
    const k = 1.4 + wake * 2.6;
    m.vel += (m.bal * k + m.sign * (0.35 + wake * 0.5)) * dt;
    m.vel += input * (4.6 + wake * 2.2) * dt;
    m.vel *= Math.exp(-dt * 1.5);
    m.bal = clamp(m.bal + m.vel * dt, -1, 1);
    if (this.rng() < dt * 0.5) m.sign *= -1;
  }

  revert() {
    this.fromVert = false;
    this.fakie = !this.fakie;
    this.revertT = 0.3;
    this.linkT = this.K.linkWindow + 0.12;
    this.speed *= 0.97;
    this.emit("trick", { name: REVERT.name, pts: REVERT.pts, kind: "ground" });
    this.emit("revert");
  }

  /* ---------------- air ---------------- */

  stepAir(dt, inp) {
    const { p, v, n, f } = this;
    this.airT += dt;

    if (this.charging && inp.jumpR && !this.popped && this.airT < T.coyote) {
      v.y += lerp(T.popMin, T.popMax, clamp(this.charge / T.chargeTime, 0, 1)) * (this.vert ? T.vertPop : 0.9);
      this.popped = true;
      this.charging = false;
      this.emit("ollie", 0.5);
    }
    if (this.charging && inp.jumpR && this.popped) this.hop = T.jumpBuffer; // ollie() still has the charge
    if (!inp.jump) this.charging = false;

    v.y -= T.gravity * dt;
    this.airPeak = Math.max(this.airPeak, p.y);

    /* Spin */
    const special = this.flip && this.flip.def.body;
    const max = this.vert ? T.spinRateVert : T.spinRate;
    this.spinV += ((special || this.ride === FOOT ? 0 : -inp.x) * max - this.spinV) * ease(inp.x ? T.spinEase : T.spinEase * 1.5, dt);
    if (Math.abs(this.spinV) > 0.02) {
      const s = this.spinV * dt;
      f.applyAxisAngle(n, s);
      this.spin += s;
      if (Math.abs(this.spin) > 0.6) this.spun = true;
    }
    this.assist(dt, inp);

    /* Body comes upright out of kickers and bad exits */
    if (!this.vert && n.y < 0.9999) {
      a.copy(n);
      n.lerp(UP, ease(6, dt)).normalize();
      f.addScaledVector(n, -f.dot(n));
      if (f.lengthSq() < 1e-4) f.copy(a).addScaledVector(n, -a.dot(n));
      f.normalize();
    }

    this.stepTricks(dt, inp);

    if ((inp.grind || this.grindBuf > 0) && this.airT > 0.05 && this.tryGrind(inp, false)) return;

    if (this.vert) this.moveVert(dt);
    else this.moveAir(dt);
  }

  /* With no spin input the board eases to the nearest rideable angle. */
  assist(dt, inp) {
    if (inp.x || this.airT < 0.1) return;
    const { n, f, v } = this;
    if (this.vert) {
      a.set(0, -1, 0);
      if (!this.spun) {
        if (v.y > 3) return;
        const t = angleAbout(f, a, n);
        const rate = 4.6 * dt;
        f.applyAxisAngle(n, clamp(t || rate, -rate, rate));
        return;
      }
    } else {
      a.set(v.x, 0, v.z);
      if (a.lengthSq() < 1) return;
      a.addScaledVector(n, -a.dot(n)).normalize();
    }
    let t = angleAbout(f, a, n);
    if (t > Math.PI / 2) t -= Math.PI;
    if (t < -Math.PI / 2) t += Math.PI;
    f.applyAxisAngle(n, t * ease(T.assist, dt));
  }

  stepTricks(dt, inp) {
    if (this.ride === FOOT) { this.want = null; return; } // it is under your arm
    const w = this.want, snow = this.ride === SNOW;

    if (this.flip) {
      const fl = this.flip;
      fl.t += dt * fl.rush;
      if (w && w.flip && fl.def.up && fl.t > fl.def.time * 0.25) {
        const up = UPGRADES[fl.def.up], rush = this.rush(up, fl.t);
        this.want = null;
        if (rush <= T.flipRush) { // no room for another turn: finish the one you have
          fl.def = up;
          fl.rush = Math.max(1, rush);
          this.emit("upgrade", { name: up.name, pts: up.pts });
          this.emit("flick");
        }
      }
      if (fl.t >= fl.def.time) {
        this.flip = null;
        this.emit("catch");
      }
      return;
    }
    if (this.grab) {
      const g = this.grab;
      if (g.out > 0) {
        g.out -= dt;
        if (g.out <= 0) this.grab = null;
      } else {
        g.t += dt;
        this.tweak = Math.max(this.tweak, g.t);
        this.emit("hold", dt);
        if (!inp.grab || (w && w.flip)) g.out = 0.12;
      }
      return;
    }
    if (this.red && inp.flip && inp.grab && (inp.flipP || inp.grabP)) {
      const s = SPECIALS[inp.y > 0 ? "u" : inp.y < 0 || snow ? "d" : inp.x < 0 ? "l" : inp.x > 0 ? "r" : ""]; // strapped in, the whole of you goes round
      this.want = null;
      this.flip = { def: s, t: 0, rush: 1 };
      this.emit("trick", { name: s.name, pts: s.pts, kind: "special" });
      this.emit("flick");
      return;
    }
    if (!w) return;
    if (w.flip) {
      let t = (snow ? SNOW_FLIPS : FLIPS)[w.key], rush = this.rush(t, 0);
      if (snow && rush > 1.15) { t = SNOW_FLIPS[""]; rush = this.rush(t, 0); } // no room to go over: twist it and bring it back
      /* Too low to flip: treat it as an early manual. One that had to wait its turn only goes if it can be landed. */
      if (this.timeToLand() < 0.2 || (!inp.flipP && rush > T.flipRush)) return;
      this.want = null;
      this.flip = { def: t, t: 0, rush: clamp(rush, 1, T.flipRush) };
      this.emit("trick", { name: t.name, pts: t.pts, kind: "flip" });
      this.emit("flick");
    } else if (inp.grabP || (inp.grab && this.timeToLand() > 0.25)) {
      const g = (snow ? SNOW_GRABS : GRABS)[w.key];
      this.want = null;
      this.grab = { def: g, t: 0, out: 0 };
      this.emit("trick", { name: g.name, pts: g.pts, kind: "grab", rate: g.rate });
      this.emit("grab");
    }
  }

  /* How much faster than normal a flip has to turn to be caught before the ground arrives. */
  rush(def, t) { return (def.time * 0.8 - t) / Math.max(0.01, this.timeToLand()); }

  /* What the rider model needs to know about the water. Riders from other computers have one of these too. */
  get wet() { return this.sea; }

  timeToLand() {
    if (this.sea) return seaTime(this);
    const { p, v } = this;
    if (this.vert) {
      const h = p.y - (this.vert.H - 0.4);
      return (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * T.gravity * h))) / T.gravity;
    }
    let t = 0, x = p.x, y = p.y, z = p.z, vy = v.y;
    const dt = 0.05;
    for (let i = 0; i < 10; i++) {
      const nx = x + v.x * dt, ny = y + vy * dt - 0.5 * T.gravity * dt * dt, nz = z + v.z * dt;
      if (vy < 0) {
        a.set(nx - x, ny - y, nz - z);
        const l = a.length();
        a.divideScalar(l);
        const h = this.col.ray(x, y + 0.05, z, a.x, a.y, a.z, l + 0.05);
        if (h && (h.ny > 0.3 || h.surf.ramp)) return t + (h.t / l) * dt;
      }
      x = nx; y = ny; z = nz; vy -= T.gravity * dt; t += dt;
    }
    return 1;
  }

  moveAir(dt) {
    const { p, v, col } = this;

    /* Walls at waist height */
    const vh = Math.hypot(v.x, v.z);
    if (vh > 0.2) {
      const dx = v.x / vh, dz = v.z / vh;
      const h = col.ray(p.x, p.y + 0.55, p.z, dx, 0, dz, vh * dt + 0.36);
      if (h && !h.surf.ramp && h.ny < 0.5) {
        const into = v.x * h.nx + v.z * h.nz;
        if (into < 0) {
          a.set(v.x, 0, v.z).normalize();
          v.x -= h.nx * into * 1.35;
          v.z -= h.nz * into * 1.35;
          if (-into > 4 && this.wallT <= 0) { this.emit("bonk", -into); this.wallT = 0.3; }
          b.set(v.x, 0, v.z);
          if (b.lengthSq() > 0.01) this.f.applyAxisAngle(UP, angleAbout(a, b.normalize(), UP));
        }
      }
    }
    /* Shins: clip a ledge you almost made and you get pulled up onto it. Anything taller is a wall. */
    if (vh > 0.2) {
      const dx = v.x / vh, dz = v.z / vh;
      let h = col.ray(p.x, p.y + 0.08, p.z, dx, 0, dz, vh * dt + 0.2);
      if (h && !h.surf.ramp && h.ny < 0.5) {
        const hx = h.x, hz = h.z, nx = h.nx, nz = h.nz;
        h = v.y < 2.5 ? col.ray(hx + dx * 0.12, p.y + 0.7, hz + dz * 0.12, 0, -1, 0, 0.7) : null;
        if (h && h.ny > 0.7) {
          this.smooth += p.y - h.y;
          return this.land(h);
        }
        const into = v.x * nx + v.z * nz;
        if (into < 0) { v.x -= nx * into; v.z -= nz * into; }
      }
    }
    if (v.y > 0) {
      const h = col.ray(p.x, p.y + 1, p.z, 0, 1, 0, v.y * dt + 0.7);
      if (h) v.y = 0;
    }

    /* Feet. Start the sweep a little high so ledges you nearly cleared count as cleared. */
    const LIFT = 0.36;
    a.set(v.x * dt, v.y * dt - LIFT, v.z * dt);
    const len = a.length();
    a.divideScalar(len);
    const h = v.y <= 1 || this.airT > 0.12 ? col.ray(p.x, p.y + LIFT, p.z, a.x, a.y, a.z, len) : null;
    if (h && (h.ny > 0.35 || h.surf.ramp) && v.x * h.nx + v.y * h.ny + v.z * h.nz < 0.5) {
      this.smooth += p.y - h.y;
      this.land(h);
      return;
    }
    p.addScaledVector(v, dt);
  }

  moveVert(dt) {
    const { p, v, col, vert: z } = this;
    p.addScaledVector(v, dt);
    /* Stay a hand's width off the lip plane */
    const off = a.copy(p).sub(z.o).dot(z.n);
    this.vertOff += (0.14 - this.vertOff) * ease(8, dt);
    p.addScaledVector(z.n, this.vertOff - off);

    /* Side walls */
    const along = v.dot(z.t);
    if (Math.abs(along) > 0.3) {
      const s = Math.sign(along);
      const h = col.ray(p.x, p.y + 0.4, p.z, z.t.x * s, 0, z.t.z * s, Math.abs(along) * dt + 0.4);
      if (h && !h.surf.ramp) v.addScaledVector(z.t, -along * 1.4);
    }

    if (v.y > 0 || p.y > z.H + 0.02) return;

    /* Coming down below the lip: find whichever ramp is behind us. Crossing a gap to the next quarter works. */
    const h = col.ray(p.x + z.n.x * 0.7, p.y, p.z + z.n.z * 0.7, -z.n.x, 0, -z.n.z, 1.5);
    if (h && h.surf.ramp) {
      if (h.surf.vert) this.vert = h.surf.vert;
      this.fromVertAir = true;
      this.land(h);
      return;
    }
    /* Drifted off the end: turn it into an ordinary drop back into the park. */
    v.addScaledVector(z.n, 2.6);
    this.vert = null;
    a.set(v.x, 0, v.z).normalize();
    this.f.copy(a);
    this.n.copy(UP);
    this.spinV = 0;
  }

  settleAir() {
    /* Report the spin once per air: on landing or on catching a rail. */
    const deg = Math.floor((Math.abs(this.spin) * 180 / Math.PI + 42) / 180) * 180;
    if (this.spun && deg >= 180) this.emit("spin", { deg, fakie: this.fakie });
    this.spin = 0;
    this.spun = false;
  }

  land(h) {
    const { v, n, f } = this;
    const wasVert = !!this.fromVertAir;
    this.fromVertAir = false;
    const impact = -(v.x * h.nx + v.y * h.ny + v.z * h.nz);
    const body = n.clone(), walked = this.ride === FOOT, off0 = this.offBack;
    let crooked = 0;

    a.set(h.nx, h.ny, h.nz);
    b.copy(v).addScaledVector(a, -v.dot(a));
    let speed = b.length();

    /* Trick still going? */
    let fail = null;
    if (this.flip && this.flip.t < this.flip.def.time * 0.72) fail = "flip";
    else if (this.grab && this.grab.out <= 0 && this.grab.t > 0.02) {
      if (this.grab.t > 0.14) fail = "grab";
    }

    /* Angle between board and travel */
    d.copy(f).addScaledVector(a, -f.dot(a));
    if (d.lengthSq() < 1e-5) d.copy(b);
    d.normalize();
    let sketchy = false;
    if (speed > 1.2) {
      b.divideScalar(speed);
      const ang = Math.abs(angleAbout(d, b, a));
      const off = (crooked = Math.min(ang, Math.PI - ang));
      if (off > this.K.landSketchy) fail = fail || "angle";
      else if (off > this.K.landClean) sketchy = true;
      f.copy(b);
      /* Onto sand you run it out, whichever way the board was pointing. A flip still in the air is another matter. */
      if (walked || (suits(this, h.surf) === FOOT && fail !== "flip")) { fail = null; sketchy = false; this.fakie = false; }
      else if (!fail && ang > Math.PI / 2) this.fakie = !this.fakie;
    } else {
      f.copy(d);
      speed = Math.max(speed, 0.6);
    }
    this.p.set(h.x, h.y, h.z);
    this.surf = h.surf;
    n.copy(a);
    f.addScaledVector(n, -f.dot(n)).normalize();
    this.vert = null;
    this.flip = null;
    this.grab = null;

    if (fail && this.grace <= 0) {
      n.copy(UP);
      return this.bail(fail);
    }

    /* Dropping into transition should feel like a reward */
    this.fast = !!h.surf.road;
    this.speed = Math.min(this.fast ? T.roadSpeed : T.maxSpeed, speed * (sketchy ? 0.75 : 1));
    if (this.speed < 3 && h.ny > 0.9) this.speed = Math.max(this.speed, 2);
    this.state = GROUND;
    this.stateT = 0;
    this.groundT = 0;
    if (!this.charging) this.want = null;
    this.fromVert = wasVert;
    this.manualBuf = true;
    this.linkT = this.linkMax = this.K.linkWindow;
    this.slideT = 0;
    const to = suits(this, h.surf);
    if (walked) {
      this.spun = false;
      if (to === FOOT) { this.linkT = this.held; this.linkMax = Math.max(this.held, this.carry); }
      else { const t = DROPS[this.takeoff.y - this.p.y > WALK.bomb ? "bomb" : "cave"]; this.emit("trick", { name: t.name, pts: t.pts, kind: "drop" }); }
    }
    this.settleAir();
    this.emit("land", { impact, sketchy, air: this.airT, from: this.takeoff, fromRail: this.takeoffRail, body, vert: wasVert, height: this.airPeak - this.p.y, off: crooked, tweak: this.tweak, back: off0, foot: walked && to === FOOT });
    if (to !== this.ride && !(this.ride === SNOW && to === DECK)) { const cave = walked; swap(this, to); if (cave) this.linkT = Math.max(this.K.linkWindow, this.held); }
  }

  /* ---------------- rails ---------------- */

  tryGrind(inp, ground) {
    const { p, v, f } = this;
    if (!ground && v.y > 3.2 && !this.vert) return false;
    if (this.vert && v.y > 1.5) return false;
    if (this.flip && this.flip.t < this.flip.def.time * 0.55) return false;
    const vx = ground ? f.x * this.speed : v.x, vz = ground ? f.z * this.speed : v.z;
    const sp = Math.hypot(vx, vz);
    const reach = ground ? this.K.grindReachGround : this.K.grindReach;
    let best = null, bestScore = Infinity, bestS = 0;
    for (const r of this.park.near(p)) {
      if (this.railBlockT > 0 && r === this.railBlock) continue;
      const ab = r.dir;
      let s = (p.x - r.a.x) * ab.x + (p.y - r.a.y) * ab.y + (p.z - r.a.z) * ab.z;
      if (s < -0.35 || s > r.len + 0.35) continue;
      s = clamp(s, 0, r.len);
      const x = r.a.x + ab.x * s, y = r.a.y + ab.y * s, z = r.a.z + ab.z * s;
      const dh = Math.hypot(p.x - x, p.z - z), dy = y - p.y;
      const wide = this.vert ? 0.6 : reach;
      if (dh > wide || dy > this.K.grindUp || dy < -T.grindDown) continue;
      if (ground && Math.abs(dy) < 0.05 && r.kind === "coping") continue;
      if (ground && dy < -0.1 && !(this.surf && this.surf.vert)) continue;
      if (ground) {
        /* Only hop toward a rail that is ahead of or beside us, never behind */
        const ahead = (x - p.x) * f.x + (z - p.z) * f.z;
        if (ahead < -0.35) continue;
      }
      const along = vx * ab.x + vz * ab.z;
      const dir = along >= 0 ? 1 : -1;
      const left = dir > 0 ? r.len - s : s;
      if (left < 0.35 && !(dir > 0 ? r.next : r.prev)) continue;
      const align = sp > 0.5 ? Math.abs(along) / sp : 1;
      const score = dh + Math.abs(dy) * 0.6 + (1 - align) * 0.35;
      if (score < bestScore) { bestScore = score; best = r; bestS = s; }
    }
    if (!best) return false;
    this.startGrind(best, bestS, vx, vz, sp, inp, ground);
    return true;
  }

  startGrind(r, s, vx, vz, sp, inp, ground) {
    const { p, n, f } = this;
    const along = vx * r.dir.x + vz * r.dir.z;
    let sign = along >= 0 ? 1 : -1;
    if (Math.abs(along) < 0.12 * sp) {
      /* Dead perpendicular: go the way with more rail left, nudged by steering */
      a.crossVectors(f, n);
      const steer = (a.x * r.dir.x + a.z * r.dir.z) * inp.x;
      sign = Math.abs(steer) > 0.2 ? Math.sign(steer) : s < r.len / 2 ? 1 : -1;
    }
    /* Which way is the board pointing relative to the rail? */
    d.copy(f); d.y = 0;
    const flat = d.lengthSq() > 1e-4;
    d.normalize();
    a.set(r.dir.x, 0, r.dir.z).normalize();
    const cross = flat ? Math.abs(d.dot(a)) < 0.66 : false;
    const key = dirKey(inp.x, inp.y);
    let def = (cross ? GRINDS.across : GRINDS.along)[key];
    if (this.red && inp.flip && inp.grab) def = RAIL_SPECIAL;

    const from = { p: this.takeoff.clone(), rail: this.takeoffRail };
    const airborne = this.state === AIR;
    if (this.ride === FOOT) { // run at it, throw the board down on it, stand on that
      const t = DROPS[airborne && this.takeoff.y - this.p.y > WALK.bomb ? "bomb" : "cave"];
      this.emit("trick", { name: t.name, pts: t.pts, kind: "drop" });
      this.held = 0; this.spun = false;
      swap(this, this.arm === SNOW ? SNOW : DECK);
    } else if (!this.ride) this.ride = DECK;
    const airT = this.airT;
    if (airborne) {
      this.settleAir();
      if (this.flip) this.emit("catch");
    } else {
      this.linkT = 0;
      if (this.manual) this.emit("manualEnd");
      this.takeoff.copy(p);
      this.railTravel = 0;
    }
    /* Board now rides the rail heading; remember whether it was facing back */
    if (flat && !cross && d.dot(a) * sign < 0) this.fakie = !this.fakie;
    if (cross) {
      a.multiplyScalar(sign);
      this.slideSide = angleAbout(a, d, UP) >= 0 ? 1 : -1;
    }

    const x = r.a.x + r.dir.x * s, y = r.a.y + r.dir.y * s, z = r.a.z + r.dir.z * s;
    this.smooth += p.y - y;
    this.sideSmooth = Math.hypot(p.x - x, p.z - z);
    this.offX = p.x - x; this.offZ = p.z - z;
    p.set(x, y, z);
    this.state = GRIND;
    this.stateT = 0;
    this.want = null;
    this.hop = 0;
    this.hops = this.manuals = 0;
    this.vert = null;
    this.flip = null;
    this.grab = null;
    this.manual = null;
    n.copy(UP);
    f.copy(r.dir).multiplyScalar(sign);
    const speed = clamp(Math.max(Math.abs(along), sp * 0.72), T.grindMinSpeed, this.fast ? 19 : 14.5);
    this.speed = speed;
    this.grind = { rail: r, s, sign, def, cross, t: 0, bal: (this.rng() - 0.5) * 0.12, vel: 0, travel: 0 };
    this.grind.m = { bal: this.grind.bal, vel: 0, t: 0, sign: this.rng() < 0.5 ? -1 : 1 };
    this.emit("trick", { name: def.name, pts: def.pts, kind: def === RAIL_SPECIAL ? "special" : "grind", rate: def.rate });
    this.emit("grindStart", { rail: r, from, airborne, airT, ground });
  }

  stepGrind(dt, inp) {
    const g = this.grind;
    const { p, f, v } = this;
    g.t += dt;
    g.m.t = g.t;
    this.speed += -T.gravity * 0.36 * f.y * dt - T.grindFriction * dt;
    this.speed = clamp(this.speed, 4.4, this.fast ? T.roadSpeed : T.maxSpeed);
    const ds = this.speed * dt;
    g.s += ds * g.sign;
    g.travel += ds;
    this.railTravel += ds;
    if (g.rail.name === "pipeline") g.pipe = (g.pipe || 0) + ds;
    this.emit("hold", dt);
    this.emit("grindMove", ds);

    if (this.red && inp.flip && inp.grab && g.def !== RAIL_SPECIAL && (inp.flipP || inp.grabP)) {
      g.def = RAIL_SPECIAL;
      this.emit("trick", { name: g.def.name, pts: g.def.pts, kind: "special", rate: g.def.rate });
    }

    let r = g.rail;
    while (g.s > r.len || g.s < 0) {
      const next = g.sign > 0 ? r.next : r.prev;
      if (!next || next.dir.dot(r.dir) < 0.5) {
        p.copy(g.sign > 0 ? r.b : r.a);
        return this.endGrind(inp, false);
      }
      g.s = g.sign > 0 ? g.s - r.len : next.len + g.s;
      r = g.rail = next;
      f.copy(r.dir).multiplyScalar(g.sign);
    }
    p.copy(r.a).addScaledVector(r.dir, g.s);

    this.balance(g.m, inp.x, dt, 0.7);
    if (Math.abs(g.m.bal) >= 1) return this.bail("grind");

    if (this.charging && inp.jumpR) {
      this.endGrind(inp, true);
      return;
    }
    if (!inp.jump) this.charging = false;
    v.copy(f).multiplyScalar(this.speed);
  }

  endGrind(inp, jumped) {
    const g = this.grind;
    const { v, f, n, p } = this;
    const k = clamp(this.charge / T.chargeTime, 0, 1);
    v.copy(f).multiplyScalar(this.speed);
    if (jumped) {
      v.y = Math.max(v.y * 0.3, 0) + lerp(T.popMin, T.popMax, k) * 0.94;
      a.crossVectors(f, UP).normalize();
      v.addScaledVector(a, inp.x * 2.6);
    } else v.y = Math.max(v.y * 0.4, 0) + 1.7;
    this.charging = false;
    this.railBlock = g.rail;
    this.railBlockT = jumped ? 0.42 : 0.3;
    this.lastRail = g.rail;
    this.grind = null;
    this.state = AIR;
    this.stateT = 0;
    this.airT = 0;
    this.airPeak = p.y;
    this.popped = true;
    this.spin = 0;
    this.spinV = 0;
    this.spun = false;
    this.vert = null;
    this.takeoff.copy(p);
    this.takeoffRail = g.rail;
    this.tweak = 0; this.offBack = this.fakie;
    n.copy(UP);
    f.set(v.x, 0, v.z).normalize();
    this.emit("grindEnd", { rail: g.rail, travel: this.railTravel, pipe: g.pipe || 0, jumped });
    if (jumped) this.emit("ollie", k);
    this.emit("air");
  }

  /* ---------------- bails ---------------- */

  bail(why) {
    const { v, f } = this;
    if (this.state !== AIR) v.copy(f).multiplyScalar(this.speed);
    v.multiplyScalar(0.72);
    v.y = Math.max(v.y, 0) + 1.4;
    this.bailDir = f.clone();
    this.state = BAIL;
    this.stateT = 0;
    this.bailT = 0;
    this.tow = null;
    this.manual = null;
    this.grind = null;
    this.flip = null;
    this.grab = null;
    this.vert = null;
    this.charging = false;
    this.linkT = 0;
    this.bailBounce = 0;
    this.want = null;
    this.hop = 0;
    this.slideT = this.held = 0;
    this.hops = this.manuals = this.carries = 0;
    this.n.copy(UP);
    this.emit("bail", why);
  }

  stepBail(dt, inp) {
    const { p, v, col } = this;
    this.bailT += dt;
    v.y -= T.gravity * dt;
    const vh = Math.hypot(v.x, v.z);
    if (vh > 0.1) {
      const h = col.ray(p.x, p.y + 0.4, p.z, v.x / vh, 0, v.z / vh, vh * dt + 0.4);
      if (h && h.ny < 0.5) {
        const into = v.x * h.nx + v.z * h.nz;
        if (into < 0) { v.x -= h.nx * into * 1.4; v.z -= h.nz * into * 1.4; }
      }
    }
    const h = col.ray(p.x, p.y + 0.5, p.z, 0, -1, 0, 0.5 + Math.max(0, -v.y * dt) + 0.02);
    if (h && v.y <= 0) {
      p.y = h.y;
      if (v.y < -3.4 && this.bailBounce < 2) { this.bailBounce++; this.emit("tumble", -v.y); v.y *= -0.24; }
      else v.y = 0;
      const drag = Math.exp(-dt * 3.4);
      v.x *= drag; v.z *= drag;
    }
    p.addScaledVector(v, dt);
    if (this.bailT > this.K.bailTime || (this.bailT > (this.K.bailUp || 0.5) && (inp.jumpP || inp.flipP))) this.recover();
  }

  /* In the inlet, down a cliff or on somebody's roof: back to the last good ground, facing the way that has more of it. */
  lose() {
    this.offT = 0;
    this.emit(this.p.y < -2 ? "splash" : "lost");
    this.recover(true);
    const { p, f, col } = this;
    let best = -1;
    for (let i = 0; i < 8; i++) {
      a.copy(this.safeF).applyAxisAngle(UP, (i * Math.PI) / 4);
      let far = 0;
      while (far < 5) { const h = col.ray(p.x + a.x * (far + 1) * 2, p.y + 1, p.z + a.z * (far + 1) * 2, 0, -1, 0, 2); if (!h || h.surf.out || h.ny < 0.8) break; far++; }
      const w = col.ray(p.x, p.y + 0.5, p.z, a.x, 0, a.z, 10), room = Math.min(far * 2, w ? w.t : 10) - i * 0.01;
      if (room > best) { best = room; f.copy(a); }
    }
  }

  /* The boat has moved the whole world on: same deck, other berth. */
  shift(dx, dz) {
    for (const q of [this.p, this.safeP, this.takeoff]) { q.x += dx; q.z += dz; }
    if (this.spot) { this.spot.x += dx; this.spot.z += dz; }
    if (this.grind) this.grind.rail = this.grind.rail.twin || this.grind.rail;
    if (this.vert) this.vert = this.vert.twin || this.vert;
    this.railBlock = this.railBlock && (this.railBlock.twin || this.railBlock);
    this.takeoffRail = this.takeoffRail && (this.takeoffRail.twin || this.takeoffRail);
  }

  recover(back = false) {
    const { p, col } = this;
    const h = col.ray(p.x, p.y + 0.6, p.z, 0, -1, 0, 1.4);
    const ok = !back && h && h.ny > 0.95 && !h.surf.ramp && !h.surf.out && !this.park.inside(p);
    if (ok) { p.y = h.y; this.f.copy(this.bailDir || this.safeF); }
    else { p.copy(this.safeP); this.f.copy(this.safeF); }
    this.f.y = 0;
    if (this.f.lengthSq() < 1e-4) this.f.set(0, 0, 1);
    this.f.normalize();
    this.n.copy(UP);
    /* Do not get up facing a wall */
    for (let i = 0; i < 4; i++) {
      const w = col.ray(p.x, p.y + 0.5, p.z, this.f.x, 0, this.f.z, 2.2);
      if (!w || w.surf.ramp) break;
      this.f.applyAxisAngle(UP, Math.PI / 2);
    }
    this.v.set(0, 0, 0);
    this.state = GROUND;
    this.stateT = 0;
    this.groundT = 0;
    this.speed = 3.2;
    this.fakie = false;
    this.surf = null;
    this.smooth = 0;
    this.grace = 0.5;
    this.flip = this.grab = this.manual = this.grind = this.vert = this.tow = null;
    this.ride = this.arm = null;
    this.emit("recover");
  }
}

export const IDLE = { x: 0, y: 0, jump: false, flip: false, grab: false, grind: false, jumpP: false, jumpR: false, flipP: false, grabP: false, grindP: false };
