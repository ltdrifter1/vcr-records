/* Follow camera. Low, close and a bit wide, like the filmer is on a board too. */

import { PerspectiveCamera, Vector3 } from "../vendor/three.min.js";
import { AIR, GRIND, GROUND } from "./skater.js";
import { FOOT, SNOW } from "./ground.js";

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const at = new Vector3(), pos = new Vector3(), dir = new Vector3();

export class ChaseCam {
  constructor(col) {
    this.col = col;
    this.cam = new PerspectiveCamera(62, 16 / 9, 0.12, 640);
    this.yaw = 0; this.pitch = 0.16; this.dist = 3.9; this.pull = 3.9;
    this.focus = new Vector3();
    this.look = 0.95;
    this.shake = 0;
    this.roll = 0;
    this.shakeOn = true;
    this.t = 0;
  }

  /* Cut straight to the shot behind the rider. */
  snap(sk) {
    this.yaw = Math.atan2(sk.f.x, sk.f.z);
    this.focus.copy(sk.p);
    this.pitch = 0.16; this.dist = this.pull = 3.9; this.shake = 0; this.roll = 0;
    this.fresh = true;
  }

  kick(v) { if (this.shakeOn) this.shake = Math.min(1, this.shake + v); }

  follow(dt, sk, p) {
    this.t += dt;
    if (sk.sea) return this.surf(dt, sk, p);
    const { cam } = this;
    let want = this.yaw, rate = 5.5, dist = 3.8, pitch = 0.16, look = 0.92;
    const sp = sk.state === GROUND || sk.state === GRIND ? sk.speed : Math.hypot(sk.v.x, sk.v.z);

    if (sk.vert && sk.state === AIR) {
      /* Off a quarter: hold the wall in frame from inside the park, under the rider. */
      want = Math.atan2(-sk.vert.n.x, -sk.vert.n.z);
      rate = 3.4; dist = 5.7;
      /* Up: watch the air. Down: look over them at the landing. */
      if (sk.v.y > 0) { pitch = -0.02; look = 0.55; } else { pitch = 0.36; look = 0.1; }
    } else if (sk.state === GROUND) {
      if (sk.n.y > 0.45 || Math.hypot(sk.f.x, sk.f.z) > 0.6) want = Math.atan2(sk.f.x, sk.f.z);
      rate = sk.n.y > 0.8 ? 5.2 : 3.2;
      pitch = 0.16 - Math.max(-0.35, Math.min(0.5, sk.f.y)) * 0.42;
      dist = 3.55 + sp * 0.05;
      if (sk.ride === FOOT) { dist = 4; look = 1.05; } else if (sk.ride === SNOW) { dist = 4 + sp * 0.06; pitch += 0.05; } // see the hill
      else if (sk.slideT > 0) { dist = 3.2; pitch = 0.07; }
      if (sk.tow) { want += sk.tow.side < 0 ? 0.3 : -0.3; dist = 4.7; pitch += 0.05; } // look past the shoulder at what is pulling you
    } else if (sk.state === GRIND) {
      want = Math.atan2(sk.f.x, sk.f.z) + (sk.grind && sk.grind.cross ? 0.42 * (sk.slideSide || 1) : 0.32);
      rate = 4; dist = 3.35; pitch = 0.05; // down at the rail
    } else if (sk.state === AIR) {
      if (sp > 1.5) want = Math.atan2(sk.v.x, sk.v.z);
      rate = 3.6; dist = 4.1; pitch = 0.11 - Math.max(-0.4, Math.min(0.2, sk.v.y * 0.02));
      if (sk.grab) { const k = Math.min(1, sk.grab.t * 2.5); dist -= 0.8 * k; pitch -= 0.16 * k; } // get under it
    } else { rate = 1.2; dist = 4.8; pitch = 0.3; look = 0.6; }

    /* A full reversal picks a side and commits rather than dithering at 180 degrees. */
    let d = wrap(want - this.yaw);
    if (Math.abs(d) > 2.6) { if (!this.side) this.side = d >= 0 ? 1 : -1; d = this.side * Math.abs(d); } else this.side = 0;
    this.yaw = wrap(this.yaw + d * ease(rate, dt));
    this.pitch += (pitch - this.pitch) * ease(5, dt);
    this.dist += (dist - this.dist) * ease(3.2, dt);

    /* Height lags so an ollie reads as leaving the ground. */
    this.focus.x = p.x; this.focus.z = p.z;
    const up = sk.state !== AIR ? 11 : sk.v.y < -3 ? 15 : 7;
    if (this.fresh) this.focus.y = p.y; else this.focus.y += (p.y + sk.smooth - this.focus.y) * ease(up, dt);
    this.fresh = false;

    this.look += (look - this.look) * ease(5, dt);
    at.copy(this.focus); at.y += this.look;
    dir.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    const h = this.col.ray(at.x, at.y, at.z, dir.x, dir.y, dir.z, this.dist + 0.35);
    const room = h ? Math.max(1.15, h.t - 0.35) : this.dist;
    this.pull = room < this.pull ? room : this.pull + (room - this.pull) * ease(4, dt);
    pos.copy(at).addScaledVector(dir, this.pull);
    pos.y += Math.max(0, this.dist - this.pull) * 0.3; // squeezed against a wall: look down over the shoulder
    const floor = this.col.ray(pos.x, pos.y + 1.2, pos.z, 0, -1, 0, 1.5);
    if (floor && pos.y < floor.y + 0.3) pos.y = floor.y + 0.3;

    const lean = sk.state === GROUND ? sk.turn * 0.025 : sk.state === GRIND && sk.grind ? sk.grind.m.bal * -0.07 : 0;
    this.roll += (lean - this.roll) * ease(6, dt);
    this.shake *= Math.exp(-dt * 6.5);
    const s = this.shake * this.shake;
    at.x += Math.sin(this.t * 71) * 0.13 * s; at.y += Math.sin(this.t * 93 + 1) * 0.17 * s;
    cam.position.copy(pos);
    cam.up.set(Math.sin(this.roll) * Math.cos(this.yaw), Math.cos(this.roll), -Math.sin(this.roll) * Math.sin(this.yaw));
    cam.lookAt(at);
    const fov = 60 + Math.max(0, sp - 7) * 1.25 + (sk.red ? 2 : 0);
    cam.fov += (fov - cam.fov) * ease(4, dt);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  /* In the water. Lying down: from the beach side, looking at what is coming. Standing up: from behind and a little shoreward,
     down the line, so the wave is a wall on one side and you can see where it is going to break. */
  surf(dt, sk, p) {
    const { cam } = this, s = sk.sea, q = s.brk, up = s.mode === "ride" || s.mode === "air", h = up ? s.h || 1 : 0;
    const want = !up ? -Math.PI / 2 : Math.atan2(s.tube ? -0.16 : -0.52, s.side), rate = up ? 3.4 : 2.6;
    const dist = !up ? 5.6 : s.tube ? 3.3 : 4.5 + h * 0.35, pitch = !up ? 0.24 : s.tube ? 0.05 : 0.15, look = !up ? 0.7 : s.tube ? 0.6 : 0.75;
    this.yaw = wrap(this.yaw + wrap(want - this.yaw) * ease(rate, dt));
    this.pitch += (pitch - this.pitch) * ease(4, dt);
    this.dist += (dist - this.dist) * ease(2.6, dt); this.pull = this.dist;
    this.look += (look - this.look) * ease(5, dt);
    this.focus.x = p.x; this.focus.z = p.z;
    this.focus.y += (p.y - this.focus.y) * ease(s.mode === "air" ? 7 : up ? 6 : 4, dt);
    this.fresh = false;
    at.copy(this.focus); at.y += this.look;
    dir.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    pos.copy(at).addScaledVector(dir, this.dist);
    /* Never under the water, and never bounced by it. */
    const need = Math.max(0, q.level + q.height(pos.x, pos.z) + (s.tube ? 0.35 : 0.6) - pos.y);
    this.lift = (this.lift || 0) + (need - (this.lift || 0)) * ease(need > (this.lift || 0) ? 12 : 3, dt);
    pos.y += this.lift;
    /* Inside: right behind them, under the lip, looking out at the daylight. */
    this.deep = (this.deep || 0) + ((s.tube > 0.12 ? 1 : 0) - (this.deep || 0)) * ease(s.tube ? 5 : 9, dt);
    if (this.deep > 0.01) {
      const k = this.deep, x = p.x - 0.2, y = p.y + 0.72, z = p.z - s.side * 2.5;
      pos.set(pos.x + (x - pos.x) * k, pos.y + (y - pos.y) * k, pos.z + (z - pos.z) * k);
      at.set(at.x + (p.x + 0.05 - at.x) * k, at.y + (p.y + 0.62 - at.y) * k, at.z + (p.z + s.side * 2 - at.z) * k);
    }
    this.roll += ((up ? sk.turn * 0.05 : Math.sin(this.t * 0.9) * 0.012) - this.roll) * ease(5, dt);
    this.shake *= Math.exp(-dt * 6.5);
    const k = this.shake * this.shake;
    at.x += Math.sin(this.t * 71) * 0.13 * k; at.y += Math.sin(this.t * 93 + 1) * 0.17 * k;
    cam.position.copy(pos);
    cam.up.set(Math.sin(this.roll) * Math.cos(this.yaw), Math.cos(this.roll), -Math.sin(this.roll) * Math.sin(this.yaw));
    cam.lookAt(at);
    const fov = (up ? 64 : 60) + Math.max(0, sk.speed - 6) * 1.1 + this.deep * 16;
    cam.fov += (fov - cam.fov) * ease(3, dt);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  /* Tripod shots for the title: hold a spot, track the rider, cut when they get far. */
  /* Somewhere ahead of the rider, low, off to one side, on solid ground and with nothing in the way. */
  scout(p, sk) {
    const v = sk.state === AIR ? sk.v : sk.f, l = Math.hypot(v.x, v.z) || 1, fx = v.x / l, fz = v.z / l, sp = Math.min(20, Math.hypot(sk.v.x, sk.v.z) || sk.speed), out = [];
    for (let i = 0; i < 26 && out.length < 7; i++) {
      const go = 4 + sp * (0.5 + Math.random() * 0.75), side = (Math.random() < 0.5 ? -1 : 1) * (2.4 + Math.random() * 6);
      const x = p.x + fx * go - fz * side, z = p.z + fz * go + fx * side, g = this.col.ray(x, p.y + 5, z, 0, -1, 0, 9);
      if (!g || g.ny < 0.8 || g.surf.out) continue;
      const y = g.y + 0.5 + Math.random() ** 2 * 3;
      let tight = false;
      for (let k = 0; k < 6 && !tight; k++) tight = !!this.col.ray(x, y, z, Math.sin(k * 1.047), 0, Math.cos(k * 1.047), 0.9);
      if (!tight) out.push([x, y, z]);
    }
    return out;
  }

  tripod(dt, p, sk) {
    this.t += dt;
    const { cam } = this;
    this.shotT = (this.shotT === undefined ? 99 : this.shotT) + dt;
    const far = this.shot ? Math.hypot(this.shot[0] - p.x, this.shot[2] - p.z) : 99;
    const blocked = () => {
      dir.set(p.x - this.shot[0], p.y + 0.8 - this.shot[1], p.z - this.shot[2]);
      const l = dir.length(); dir.divideScalar(l);
      return !!this.col.ray(this.shot[0], this.shot[1], this.shot[2], dir.x, dir.y, dir.z, l - 0.6, true);
    };
    this.hid = this.shot && blocked() ? (this.hid || 0) + dt : 0;
    if (!this.shot || far > 60 || this.shotT > 9 || this.hid > 0.35 || (this.shotT > 1.8 && (far > 19 || far < 2))) {
      const shots = this.scout(p, sk);
      let best = null, score = Infinity;
      for (const s of shots) {
        if (s === this.shot) continue;
        this.shot2 = this.shot; this.shot = s;
        const d = Math.abs(Math.hypot(s[0] - p.x, s[2] - p.z) - 11) + (blocked() ? 60 : 0) + Math.random() * 3;
        this.shot = this.shot2;
        if (d < score) { score = d; best = s; }
      }
      if (best) { this.shot = best; this.shotT = 0; this.hid = 0; this.focus.copy(p); this.cut = true; } else if (!this.shot) this.shot = [p.x + 3, p.y + 2, p.z + 5];
    }
    this.focus.lerp(p, ease(6, dt));
    cam.position.set(this.shot[0] + Math.sin(this.t * 0.7) * 0.05, this.shot[1] + Math.sin(this.t * 0.9) * 0.04, this.shot[2]);
    cam.up.set(0, 1, 0);
    at.copy(this.focus); at.y += 0.8;
    cam.lookAt(at);
    const want = Math.max(24, Math.min(64, 2 * Math.atan(2.7 / Math.max(3, cam.position.distanceTo(at))) * 57.3 + 10));
    cam.fov += (want - cam.fov) * (this.cut ? 1 : ease(2.5, dt));
    this.cut = false;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
}
