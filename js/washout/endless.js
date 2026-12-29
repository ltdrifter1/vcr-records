/* WASHOUT — endless. WHITEOUT's mountain with the snow off it, and the hill coming down
   behind you. The ground, the zones and what is standing on it are WHITEOUT's World. */
import { OB, SLOPE } from "../whiteout/world.js";
import { clamp, G_SLOPE, GRAV, JUMP_V, TAU } from "./ride.js";

const V = 23, KD = (G_SLOPE * SLOPE - 0.4) / (V * V), STICK = 3, MAX_GAP = 200;
const ZONES = { open: "THE CLEARCUT", glade: "SECOND GROWTH", park: "SEND LINE", narrows: "THE GULLY", cabins: "OLD CAMP", rocks: "ROCK GARDEN", split: "PICK ONE" };

export const EndlessMode = {
  _beginEndless() { const st = this.st; st.v = 9; st.vyS = -2.6; this.world.update(0, 99); st.x = 0; st.d = this.attract ? 30 : 0; st.y = this.world.heightAt(0, st.d); this.run.rain = 1; this.slide.mesh.visible = !this.attract; this._setBike("mtb"); },
  _stepEndless(h) {
    const st = this.st, W = this.world, run = this.run, K = this.keys;
    if (!this.attract) {
      run.time += h; if (run.time > 2.5) run.avD += V * W.speedScale(Math.max(0, run.avD)) * (0.8 + 0.0034 * run.time) * h;
      if (st.d - run.avD > MAX_GAP) run.avD = st.d - MAX_GAP; if (st.d - run.avD < 1.5) return this.finish("WASHED OUT AT " + Math.max(0, Math.round(st.d)).toLocaleString("en-US") + " M", false);
    }
    if (st.crash > 0) return this._stepCrash(h);
    this._timers(h); this._charge(h);
    const raw = (K.right ? 1 : 0) - (K.left ? 1 : 0); st.steer += (raw - st.steer) * Math.min(1, h * (raw === 0 ? 11 : 17));
    const m = W.speedScale(st.d), d0 = st.d;
    if (st.grounded) {
      this._manual(h); if (st.crash > 0) return;
      const sn = Math.sin(st.ph), cs = Math.cos(st.ph), gx = (W.heightAt(st.x + 1.2, st.d) - W.heightAt(st.x - 1.2, st.d)) / 2.4, ga = (W.heightAt(st.x + sn, st.d + cs) - W.heightAt(st.x - sn, st.d - cs)) / 2, vf = Math.min(1, st.v / (V * m)), brake = K.down && !st.man, low = (K.tuck || K.up) && !st.man && !brake; st.slope = ga; st.tuck = low; st.on = true;
      st.brake += ((brake ? 1 : 0) - st.brake) * Math.min(1, h * 10); st.skid += ((brake && Math.abs(st.steer) > 0.3 ? Math.sign(st.steer) : 0) - st.skid) * Math.min(1, h * 9);
      const rate = (2.9 - 0.95 * vf) * (low ? 0.66 : 1) * (st.man ? 0.5 : 1) * (1 + 0.5 * Math.abs(st.skid)); let y = st.steer * rate + clamp(-gx * 1.7, -1.3, 1.3); y -= st.ph * 0.45 * (1 - Math.abs(st.steer));
      st.yaw += (y - st.yaw) * Math.min(1, h * 14); st.ph = clamp(st.ph + st.yaw * h, -1.28, 1.28); st.th = st.ph; const lat = st.v * st.yaw; st.lean += (clamp(Math.atan(lat / 26), -0.9, 0.9) - st.lean) * Math.min(1, h * 12); st.lay += (clamp((Math.abs(st.steer) - 0.72) / 0.25, 0, 1) * clamp((vf - 0.5) / 0.25, 0, 1) - st.lay) * Math.min(1, h * 7);
      this._style(h, st.lay > 0.7 ? 0.3 : 0, st.lay > 0.7 ? 10 : 0, true);
      let acc = G_SLOPE * m * -ga - (KD / m) * st.v * st.v * (low ? 0.62 : 1) - 0.4 - 0.6 * Math.abs(st.steer) * rate * (st.v / 20); if (st.v < 10) acc += 10 - st.v; if (brake && st.v > 6) acc -= 12;
      st.v = Math.max(4.5, st.v + acc * h); st.rpm = vf;
      const nx = st.x + sn * st.v * h, nd = st.d + cs * st.v * h, gh = W.heightAt(nx, nd), vyG = (gh - st.y) / h;
      if (st.jumpBuf > 0) { st.jumpBuf = 0; st.vy = Math.max(st.vyS, Math.min(vyG, st.vyS + 6), -12) + JUMP_V * st.popK; st.y = Math.max(gh, st.y + st.vy * h); this._takeoff(true); }
      else if (st.vyS - GRAV * h - vyG > STICK) { st.vy = st.vyS - GRAV * h; st.y = Math.max(gh, st.y + st.vy * h); this._takeoff(false); this._lipPop(JUMP_V); }
      else { st.y = gh; st.load += (clamp((vyG - st.vyS) * 0.5, -1, 1) - st.load) * Math.min(1, h * 16); st.vyS += (vyG - st.vyS) * 0.45; }
      st.x = nx; st.d = nd; st.alt = st.y - gh;
    } else this._airStep(h);
    if (st.crash > 0 || this.attract) return;
    const fast = st.v > 0.93 * V * m; run.score += (st.d - d0) * (fast ? 2 : 1); run.dist = Math.max(0, st.d); if (st.v > run.topV) run.topV = st.v;
    if (st.grounded && run.chain > 0 && !st.man && (run.comboT -= h) <= 0) this._endChain(false);
    this._hitEndless(); if (st.crash > 0) return;
    const s = W.secAt(st.d); if (s.i !== run.lastSec) { run.lastSec = s.i; if (s.type !== "start") this.ui.zone(ZONES[s.type] || String(s.type).toUpperCase()); }
    if (s.type === "split" && !s.cutDone && st.d > s.d0 + (s.d1 - s.d0) * 0.55) { s.cutDone = true; if (Math.abs(st.x - W.base(st.d)) < 4.6) this._award("SHORTCUT", 1000, { quality: "THROUGH THE TREES" }); }
    const gap = st.d - run.avD; if (gap < 60 && !run.warned) { run.warned = true; this.sfx.warn(); } else if (gap > 90) run.warned = false;
  },
  _hitEndless() {
    const st = this.st, W = this.world, live = st.invuln <= 0; if (W.edge(st.x - W.base(st.d), st.d) > 34) return this._crash("LOST IN THE TREES", 0);
    for (const a of W.near(st.d, this._near)) for (const o of a) {
      if (o.flag & 4) continue; const dd = o.d - st.d, dx = o.x - st.x, h = st.y - o.y;
      if (dd < -2.2) { o.flag |= 4; if (!live || st.v < 11) continue; if (o.flag & 2) { if (o.t === OB.LOG) this._award("LOG HOP", 200, { small: true }); else if (o.t === OB.ROCK) this._award("ROCK HOP", 250, { small: true }); else if (o.t === OB.CABIN) this._award("CABIN CLEARED", 900, { trick: true }); else if (o.t === OB.CABINKICK) this._award("ROOF DROP", 250, { small: true }); } else if (o.flag & 1) this._award(o.t === OB.CABIN ? "WALL SHAVE" : "NEAR MISS", 100, { small: true }); continue; }
      if (dd > 7) continue; const r2 = dx * dx + dd * dd;
      if (o.t === OB.TREE) { if (h < o.h) { const R = o.r + 0.26; if (r2 < R * R) { if (live) return this._crash("TREE", this._pot()); continue; } if (r2 < (o.r + 1.8) ** 2 && !(o.flag & 1)) { o.flag |= 1; if (live) this.sfx.whoosh(); } } }
      else if (o.t === OB.ROCK) { const R = o.r + 0.2; if (r2 < R * R) { if (h < o.h) { if (live) return this._crash("ROCK", this._pot()); } else o.flag |= 2; } else if (r2 < (o.r + 1.7) ** 2 && h < o.h + 0.5) o.flag |= 1; }
      else if (o.t === OB.LOG) { if (Math.abs(dd) < 0.62 && Math.abs(dx) < o.len / 2) { if (h < o.h) { if (live) return this._crash("LOG", this._pot()); } else o.flag |= 2; } }
      else if (o.t === OB.CABIN) { const ax = Math.abs(dx), ad = Math.abs(dd); if (ax < o.hx + 0.3 && ad < o.hd + 0.3) { if (h < o.h) { if (live) return this._crash("CABIN", this._pot()); } else o.flag |= 2; } else if (ax < o.hx + 2 && ad < o.hd + 0.6 && h < o.h) o.flag |= 1; }
      else if (o.t === OB.CABINKICK && Math.abs(dx) < 3.4 && Math.abs(dd) < 1.5 && !st.grounded) o.flag |= 2;
    }
  },
  _recoverEndless() {
    const st = this.st, W = this.world; st.crash = 0; let u = st.x - W.base(st.d);
    const inCut = W.cutActive(st.d) && Math.abs(u) < 5 && Math.abs(u - W.mainOff(st.d)) > W.hwAt(st.d), line = inCut ? 0 : W.lineAt(st.d);
    if (inCut) u = clamp(u, -1.6, 1.6); else { const e = W.edge(u, st.d); if (e > -2.5) u += Math.sign(line - u) * (e + 3); }
    for (let n = 0; n < 6; n++) { let hit = false; const x = W.base(st.d) + u; for (const a of W.near(st.d, this._near)) for (const o of a) { if (o.t === OB.CABINKICK) continue; const r = (o.t === OB.LOG ? o.len / 2 : o.t === OB.CABIN ? o.hx : o.r) + 1.6; if (Math.abs(o.d - st.d) < (o.t === OB.CABIN ? o.hd + 1.5 : 2.5) && Math.abs(o.x - x) < r) hit = true; } if (!hit) break; if (inCut) st.d += 3; else u += (Math.sign(line - u) || 1) * 2.6; }
    st.x = W.base(st.d) + u; st.y = W.heightAt(st.x, st.d); st.th = st.ph = clamp((W.base(st.d + 20) + (inCut ? 0 : W.lineAt(st.d + 20)) - st.x) / 30, -0.5, 0.5); Object.assign(st, { v: 10, vy: 0, vyS: -3, grounded: true, spin: 0, flip: 0, grabs: {}, invuln: 1.7, yaw: 0 });
  },
  _botEndless() {
    const st = this.st, W = this.world, K = this.keys, look = 14 + st.v * 0.7, td = st.d + look; let tx = W.base(td) + W.lineAt(td), push = 0, hop = false;
    for (const a of W.near(st.d + look * 0.5, this._near2)) for (const o of a) { if (o.t === OB.CABINKICK) continue; const dd = o.d - st.d; if (dd < 1 || dd > look + 8) continue; const px = st.x + (tx - st.x) * Math.min(1, dd / look), gap = o.x - px, need = (o.t === OB.LOG ? o.len / 2 : o.t === OB.CABIN ? o.hx + 0.5 : o.r) + 2.3; if (Math.abs(gap) < need) { if (o.t === OB.LOG && o.len > 6) { if (dd < st.v * 0.2) hop = true; continue; } push += (gap > 0 ? -1 : 1) * (need - Math.abs(gap)) * (1.3 - dd / (look + 8)) * 1.8; } }
    const e = Math.atan2(tx + push - st.x, look) - st.ph; K.left = e < -0.05; K.right = e > 0.05; K.tuck = !this.attract && Math.abs(e) < 0.12 && st.grounded; if (hop && st.grounded) this.pressed.jump = true;
    if (!st.grounded) this._botAir(); else K.spin = K.grab = K.up = K.down = K.flip = false;
  },
};
