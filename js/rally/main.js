/* DUSTOUT — a rally game for Club Copy. Six stages on real logging mainlines of Vancouver
   Island against the clock, and four real main streets shut for ninety seconds of going
   sideways. The car is in car.js, the roads are in world.js, reading them is in notes.js. */
import * as THREE from "../vendor/three.module.min.js";
import { C } from "../washout/kit.js"; // first: it repaints the palette the rest is built from
import { Car, SURF, clamp, wrap, PI, TAU } from "./car.js";
import { Body } from "./body.js";
import { Roads, Village } from "./world.js";
import { speeds, say, GRIP } from "./notes.js";
import { OUT, STAGES, STREETS, HEAT, TIMES, points, medalT, medalP } from "./stages.js";
import { CarUI, CarStore, clock, LIST, MED } from "./ui.js";
import { CarSfx } from "./sfx.js";
import { Drift } from "./drift.js";
import { PAL } from "../whiteout/world.js";
import { Tape, Backdrop, Spray, Trail } from "../whiteout/fx.js";
import { Rain, Dust, Lamp } from "../washout/fx.js";
import { TREE, ROCK, WALL, STUMP } from "../washout/land.js";
import { Music } from "../whiteout/music.js";
import { fmt } from "../whiteout/ui.js";
import { Link } from "../play/link.js";
import { Pad } from "../play/pad.js";
import { Extras } from "../play/extras.js";
import { dpr as density, pace } from "../play/pace.js";

const KEYMAP = { KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", KeyW: "gas", ArrowUp: "gas", KeyS: "brake", ArrowDown: "brake", Space: "hand" };
/* the light. Which one a stage gets is part of the stage */
const SKY = {
  sun: { fog: C(0xb7d0de), sun: C(0xffe9bd), si: 5, sky: C(0x86b6e0), hi: 2.35, top: 0.95, dir: [-0.7, 1, 0.45], near: 60, far: 1700 },
  gold: { fog: C(0xdcaf74), sun: C(0xffae58), si: 4, sky: C(0xdcd2c6), hi: 1.95, dir: [-1, 0.34, 0.3], near: 40, far: 1300 },
  low: { fog: C(0xaab6b6), sun: C(0xe9ecea), si: 1.5, sky: C(0xdbe4e6), hi: 2.7, dir: [-0.3, 1, 0.3], near: 30, far: 900 },
  rain: { fog: C(0x8a9694), sun: C(0xd7dde0), si: 0.95, sky: C(0xccd6da), hi: 2.35, dir: [-0.3, 1, 0.3], near: 24, far: 620, rain: 1 },
  fog: { fog: C(0xb4bcba), sun: C(0xf2eee2), si: 1.2, sky: C(0xdbe2e2), hi: 2.7, dir: [-0.5, 1, 0.2], near: 14, far: 170 },
  dusk: { fog: C(0x5b5a72), sun: C(0xff8a55), si: 1.6, sky: C(0x97a6cc), hi: 1.3, dir: [-1, 0.16, 0.1], near: 30, far: 800, lamp: 0.8 },
  night: { fog: C(0x0a1119), sun: C(0x9db4d6), si: 0.42, sky: C(0x6a82a4), hi: 0.4, dir: [0.5, 1, -0.4], near: 8, far: 170, lamp: 1.5 },
};

class Game {
  constructor() {
    this.store = new CarStore();
    this.link = new Link("rally", { pause: () => this.pause(true), song: () => this.music.song(), vol: () => ({ m: this.store.data.music / 10, s: this.store.data.sfx / 10 }) });
    const was = this.link.carry; if (was && was.v) { this.store.data.music = Math.round(was.v.m * 10); this.store.data.sfx = Math.round(was.v.s * 10); this.store.save(); }
    this.ui = new CarUI(this.store); const canvas = document.getElementById("view");
    try { this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" }); } catch (e) { this.ui.noGL(); return; }
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.Fog(PAL.fog.clone(), 70, 300); this.camera = new THREE.PerspectiveCamera(66, 16 / 9, 0.4, 62000);
    const hemi = new THREE.HemisphereLight(0xe3eaee, 0x6d7560, 2.4), sun = new THREE.DirectionalLight(0xfff0d8, 2.1); this.lights = [hemi, sun]; this.scene.add(hemi, sun);
    this.backdrop = new Backdrop(this.scene); this.backdrop.rings.visible = false; this.roads = new Roads(this.scene, this.camera); this.village = null; this.W = null;
    this.car = new Car("rally"); this.body = new Body(this.scene); this.gbody = new Body(this.scene, { ghost: true }); this.gbody.show(false); this.gcar = new Car("rally");
    this.marks = [0, 1].map(() => { const t = new Trail(this.scene, 260); t.gap = 0.55; return t; });
    this.spray = new Spray(this.scene, 900, 0x8a7a64, "4.0"); this.dust = new Dust(this.scene, 420); this.rain = new Rain(this.scene); this.lamp = new Lamp(this.scene); this.lamp.l.distance = 150; this.lamp.l.angle = 0.7; this.tape = new Tape(this.renderer);
    this.sfx = new CarSfx(); this.sfx.vol = this.store.data.sfx / 10; this.sfx.voice = !!this.store.data.voice; this.music = new Music(); if (was && was.id) this.music.carry = was; this.music.setVolume(this.store.data.music / 10); this.music.on((m) => this.ui.music(m)); this.ui.music(this.music);
    this.keys = {}; this.t = 0; this.cam = { yaw: 0, y: 0, fov: 66, shake: 0, fish: 0.1, dip: 0, d: 6 }; this.near_ = []; this.o = {}; this.f = {}; this.i = { steer: 0, gas: 0, brake: 0, hand: 0 }; this.paused = false; this.env = { wet: 1, ground: (x, d, w) => this._ground(x, d, w) };
    this.params = new URLSearchParams(location.search); this.bot = this.params.has("bot");
    const cm = this.link.comp, m = cm ? (cm.id === "drift" ? "drift" : "rally") : this.params.get("mode"); this.mode = m === "rally" || m === "drift" ? m : this.store.data.mode === "drift" ? "drift" : "rally"; const at = cm ? cm.at : this.params.get("at"), k = LIST[this.mode].findIndex((s) => s.id === at); this.at = { rally: clamp(this.store.data.at.rally | 0, 0, STAGES.length - 1), drift: clamp(this.store.data.at.drift | 0, 0, STREETS.length - 1) }; if (k >= 0) this.at[this.mode] = k;
    this.state = "title"; this._bind(); this._resize(); this._mode(this.mode); this.last = performance.now(); this.ui.pick(this.mode, this.at[this.mode], "LOADING THE ROAD");
    fetch("/data/rally/stages.json?v=1").then((r) => { if (!r.ok) throw 0; return r.json(); }).then((d) => { this.data = this.ui.info = d; return document.fonts && document.fonts.ready; }).then(() => { this.ui.screen("title"); if (this.link.direct) this.startRun(); else this.toTitle(); }).catch(() => { this.ui.screen("title"); this.ui.pick(this.mode, this.at[this.mode], "COULD NOT LOAD. RELOAD THE PAGE"); });
    requestAnimationFrame((n) => this._frame(n));
  }
  get S() { return LIST[this.mode][this.at[this.mode]]; }

  /* --- input ------------------------------------------------------------------------------------- */
  _bind() {
    const ui = this.ui.el, on = (e, f) => e.addEventListener("click", () => { f(); e.blur(); });
    window.addEventListener("resize", () => this._resize()); window.addEventListener("keydown", (e) => this._keydown(e)); window.addEventListener("keyup", (e) => { const k = KEYMAP[e.code]; if (k) this.keys[k] = false; });
    window.addEventListener("blur", () => { this.keys = {}; }); document.addEventListener("visibilitychange", () => { if (document.hidden && (this.state === "run" || this.state === "count")) this.pause(true); }); window.addEventListener("pagehide", () => this.sfx.quiet()); window.addEventListener("pointerdown", () => this._gesture(), { passive: true });
    for (const b of ui.modes.children) on(b, () => { if (this.mode === b.dataset.mode) this.startRun(); else this.choose(b.dataset.mode, 0); });
    on(document.getElementById("stL"), () => this.choose(this.mode, -1)); on(document.getElementById("stR"), () => this.choose(this.mode, 1)); on(document.getElementById("btnGo"), () => this.startRun());
    on(ui.btnMenu, () => this.toTitle()); on(document.getElementById("btnOut"), () => this.link.to(OUT[this.S.id][1])); on(ui.btnQuit, () => this.toTitle()); on(ui.btnRetry, () => this.startRun()); on(ui.btnResume, () => this.pause(false));
    on(ui.dkPlay, () => { this._gesture(); if (!this._woke()) this.music.toggle(); this.sfx.ui(); }); on(ui.dkSkip, () => { this._gesture(); if (!this._woke()) this.music.skip(); this.sfx.ui(); });
    ui.dkMusic.addEventListener("input", () => { const v = +ui.dkMusic.value; this.store.data.music = v; this.store.save(); this.music.setVolume(v / 10); }); ui.dkSfx.addEventListener("input", () => { const v = +ui.dkSfx.value; this.store.data.sfx = v; this.store.save(); this.sfx.setVolume(v / 10); this.sfx.blip(4); });
  }
  _gesture() { this.sfx.unlock(); if (!this.music.want || this.music.status === "blocked") { this.music.start(); this._mAt = performance.now(); } }
  _woke() { return performance.now() - (this._mAt || -1e9) < 600; }
  _keydown(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return; const inField = e.target && e.target.tagName === "INPUT", k = KEYMAP[e.code]; this._gesture();
    if (k) { if (inField && e.code.startsWith("Arrow")) return; e.preventDefault(); if (!e.repeat) this.keys[k] = true; } if (e.repeat) return;
    const T = this.state === "title", go = T || (this.state === "over" && this.overT > 0.6);
    if (T && k && k !== "hand") { if (k === "left" || k === "right") this.choose(this.mode, k === "left" ? -1 : 1); else this.choose(this.mode === "rally" ? "drift" : "rally", 0); return; }
    switch (e.code) {
      case "KeyR": if (!this.busy) this.startRun(); break;
      case "KeyT": if (this.state === "run") this._recover(); break;
      case "KeyC": this.store.data.cam = (this.store.data.cam + 1) % 3; this.store.save(); break;
      case "KeyV": this.sfx.voice = !this.sfx.voice; this.store.data.voice = this.sfx.voice ? 1 : 0; this.store.save(); if (!this.sfx.voice) this.sfx.quiet(); if (this.state === "run") this.ui.toast("CO-DRIVER", this.sfx.voice ? "ON" : "OFF"); break;
      case "KeyE": if (this.state === "over" && go && !this.link.comp) this.link.to(OUT[this.S.id][1]); break; // out of the car and into another tape
      case "KeyQ": if (this.paused || go) this.toTitle(); break;
      case "Enter": case "NumpadEnter": if (e.target && e.target.tagName === "BUTTON") break; if (this.paused) this.pause(false); else if (go) this.startRun(); break;
      case "Space": if (this.paused) this.pause(false); else if (go) this.startRun(); break;
      case "Escape": case "KeyP": if (this.state === "run" || this.state === "count") this.pause(!this.paused); break;
      case "KeyM": if (!this._woke()) this.music.toggle(); break; case "KeyN": if (!this._woke()) this.music.skip(); break;
    }
  }
  _resize() {
    const w = innerWidth, h = innerHeight, dpr = density(); this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false); const px = this.tape.resize(Math.round(w * dpr), Math.round(h * dpr)); this.ui.setPx(px / dpr);
    const k = this.tape.rt.height / h; this.spray.points.material.size = 0.24 * k; this.dust.points.material.size = 0.8 * k; this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  /* --- getting there ------------------------------------------------------------------------------- */
  _mode(m) { this.mode = m; this.store.data.mode = m; this.ui.root.dataset.mode = m; this.ui.last = { track: this.ui.last.track }; }
  choose(m, by) {
    if (this.busy === 2) return; if (m !== this.mode) this._mode(m); const n = LIST[m].length; this.at[m] = (this.at[m] + by + n) % n; this.store.data.at[m] = this.at[m]; this.store.save(); this.sfx.ui(); this.ui.pick(m, this.at[m]); clearTimeout(this._ct); this._ct = setTimeout(() => { if (this.state === "title") this.toTitle(); }, 350);
  }
  /* bring the picked road in. Whatever was asked for last wins */
  async _load() {
    const S = this.S, m = this.mode, id = m + S.id; if (this.loaded === id) return true; const tk = (this.tk = (this.tk || 0) + 1); this.busy = this.busy || 1; this.ui.pick(m, this.at[m], "LOADING THE ROAD");
    try {
      while (this._loading) await this._loading; if (tk !== this.tk) return false; this.loaded = null;
      const job = m === "rally" ? this.roads.stage(S, this.data[S.id]) : S.id === "dunsmuir" ? (this.village = this.village || new Village(this.scene)).street() : this.roads.street(S, this.data[S.id]); this._loading = job.catch(() => {}); await job; this._loading = null;
      this.W = m === "drift" && S.id === "dunsmuir" ? this.village : this.roads; this.roads.group.visible = this.W === this.roads; if (this.village) this.village.group.visible = this.W === this.village; this.loaded = id; this.vs = null; if (tk === this.tk) this.busy = 0; if (this.state === "title") this.ui.pick(this.mode, this.at[this.mode]); return tk === this.tk;
    } catch (e) { console.warn(e); this._loading = null; if (tk === this.tk) { this.busy = 0; this.ui.pick(m, this.at[m], "COULD NOT LOAD THE ROAD. TRY AGAIN"); } return false; }
  }
  _look() {
    const L = SKY[this.S.sky], f = this.scene.fog, [hemi, sun] = this.lights; f.color.copy(L.fog); f.near = L.near; f.far = L.far; hemi.color.copy(L.sky); hemi.intensity = L.hi; sun.color.copy(L.sun); sun.intensity = L.si; sun.position.set(...L.dir); this.renderer.setClearColor(L.fog, 1); this.lamp.on(!!L.lamp); this.sky = L; this.wet = L.rain ? 1 : 0; this.env.wet = this.mode === "rally" ? (GRIP[this.S.sky] || 0.73) / 0.73 : L.rain ? 0.9 : 1;
    const p = this.backdrop.sky.geometry.attributes, top = L.fog.clone().lerp(L.sky, L.top || (L.lamp > 1 ? 0.05 : 0.35)).multiplyScalar(L.lamp > 1 ? 0.7 : 0.92), c = new THREE.Color(); for (let i = 0; i < p.position.count; i++) { const t = clamp(p.position.getY(i) / 1100, 0, 1); c.copy(L.fog).lerp(top, t ** 0.7); p.color.setXYZ(i, c.r, c.g, c.b); } p.color.needsUpdate = true;
  }
  /* put the car on its marks */
  _grid() {
    const W = this.W, m = this.mode, L = m === "rally" ? W.st.L : W.mid, s = m === "rally" ? 17 : L.len * (this.attract ? 0.3 : 0.12); this.L = L; this.car.set(m); this.body.use(m); L.at(s, this.o); W.reset(); this.world_(this.o.x, this.o.d, 1e9); const y = W.heightAt(this.o.x, this.o.d); this.car.put(this.o.x, this.o.d, y, this.o.th, this.attract ? 9 : 0); for (const w of this.car.w) { this._ground(this.car.x, this.car.d, w); }
    this.run = { t: 0, i: 0, s, hint: -1, sp: [], top: 0, side: 0, hits: 0, lastN: -1, off: 0, still: 0, rec: [], recT: 0, back: 0, air: 0, far: 0 }; this.drift = m === "drift" ? new Drift(this) : null; this.vs = speeds(L, m === "rally" ? 0.62 * this.env.wet : 0.5);
    Object.assign(this.cam, { yaw: this.o.th, y, shake: 0, dip: 0 }); this.marks.forEach((t) => t.clear()); this.dust.clear(); this.spray.clear(); this.ui.clearHud(); this.gh = null; this.gbody.show(false); this.hitT = 0;
  }
  world_(x, d, ms, dt = 0.016) { this.W.update(x, d, ms, ms > 1e8 ? 0 : this.t, dt, this.car.v); }
  async toTitle() {
    if (this.link.comp && this.state !== "title") return this.link.to("/play"); this.state = "title"; this.attract = true; this.paused = false; this.keys = {}; this.sfx.hush(); this.ui.screen("title"); this.ui.pick(this.mode, this.at[this.mode]); if (await this._load()) { if (this.state !== "title") return; this._look(); this._grid(); this.ready = true; }
  }
  async startRun() {
    if (!this.renderer || !this.data || this.busy === 2) return; this._gesture(); const go = this.state === "title" ? 1 : 0; this.busy = 2; const ok = await this._load(); this.busy = 0; if (!ok) return; this.attract = false; this.paused = false; this.sfx.quiet(); this._look(); this._grid(); this.ready = true;
    this.state = "count"; this.cT = 2.5; this.cN = 4; this.ui.screen("hud"); this.ui.flash(0.5, 260); if (go) this.ui.ticker(); this.ui.zone(this.S.n + (this.mode === "rally" ? ".  " + (this.data[this.S.id].len / 1000).toFixed(1) + " KM" : ".  " + this.S.town)); if (this.mode === "rally") this.ghost = this.store.ghost(this.S.id);
  }
  pause(on) { if (this.state !== "run" && this.state !== "count") return; this.paused = on; this.keys = {}; this.ui.screen(on ? "pause" : "hud"); this.sfx.ui(); if (on) this.sfx.hush(); }

  /* --- what is under a tyre, and what is in the way --------------------------------------------------- */
  _ground(x, d, w) {
    w.h = this.W.heightAt(x, d); const q = this.W.q, r = q.way; w.s = SURF.rough; if (!r || r.kind === "creek") return; const a = Math.abs(q.t), k = r.kind;
    if (a < r.hw + (r.o.walk ? 3 : 0.5)) w.s = k === "main" ? SURF.gravel : k === "street" || k === "avenue" || k === "highway" ? SURF.tar : SURF.track; else if (a < r.hw + 1.6) w.s = SURF.track;
  }
  _solid(h) {
    const c = this.car, L = this.W.near(c.x, c.d, this.near_); let gap = 9;
    for (const e of [1.12, -1.12]) {
      const sn = Math.sin(c.ph), cs = Math.cos(c.ph), px = c.x + sn * e, pd = c.d + cs * e, R = 0.9; for (const a of L) for (const o of a) {
        let nx, nd, dep; if (o.t === WALL) { const bx = px - (o.x0 ?? o.x), bd = pd - (o.d0 ?? o.d); if (Math.abs(bx) > 40 || Math.abs(bd) > 40 || c.y - 0.4 > o.y + o.h) continue; const u = bx * o.cs + bd * o.sn, v = -bx * o.sn + bd * o.cs, qu = clamp(u, -o.hx, o.hx), qv = clamp(v, -o.hd, o.hd); let eu = u - qu, ev = v - qv, l = Math.hypot(eu, ev); if (l > R) { gap = Math.min(gap, l - R); continue; } if (l < 1e-4) { const a1 = o.hx - Math.abs(u), a2 = o.hd - Math.abs(v); if (a1 < a2) { eu = Math.sign(u); ev = 0; dep = R + a1; } else { eu = 0; ev = Math.sign(v); dep = R + a2; } } else { eu /= l; ev /= l; dep = R - l; } nx = eu * o.cs - ev * o.sn; nd = eu * o.sn + ev * o.cs; }
        else {
          const dx = px - o.x, dd = pd - o.d, l = Math.hypot(dx, dd), r = R + (o.t === TREE ? o.r : o.r * 0.82); if (l > r + 1.2 || c.y - 0.5 > o.y + o.h || (o.t === ROCK && o.h < 0.5)) continue; if (l > r) { gap = Math.min(gap, l - r); continue; }
          if (o.t === TREE && !o.up) { if (this.t - (o.sq || -9) > 1) { o.sq = this.t; c.vx *= 0.93; c.vd *= 0.93; this.sfx.thump(0.3); this.spray.emit(o.x, c.y, -o.d, c.vx * 0.4, 3, -c.vd * 0.4, 14, 4, 0.7); } continue; } // young ones bend
          nx = dx / (l || 1); nd = dd / (l || 1); dep = r - l;
        }
        c.x += nx * dep; c.d += nd * dep; const rx = px - nx * R - c.x, rd = pd - nd * R - c.d, vx = c.vx + c.r * rd, vd = c.vd - c.r * rx, vn = vx * nx + vd * nd; if (vn >= 0) continue; // the heading turns right, so the spin goes the other way round
        const arm = nx * rd - nd * rx, J = (-1.28 * vn) / (1 + (arm * arm) / 1.75); c.vx += nx * J; c.vd += nd * J; c.r = clamp(c.r + (arm * J) / 1.75, -4, 4); const tx = -nd, td = nx, vt = c.vx * tx + c.vd * td; c.vx -= tx * vt * 0.05; c.vd -= td * vt * 0.05; this._hit(-vn, px - nx * R, pd - nd * R);
      }
    }
    this.gap = gap;
  }
  _hit(k, x, d) { const run = this.run; if (k < 1.4 || this.attract) return; const n = clamp(k / 14, 0, 1); if (this.t - this.hitT > 0.35) { this.sfx.smack(n); this.cam.shake = Math.max(this.cam.shake, 0.25 + n); if (k > 4) { run.hits++; this.ui.flash(0.25 * n, 160); } this.hitT = this.t; } this.spray.emit(x, this.car.y + 0.2, -d, 0, 3, 0, (6 + 20 * n) | 0, 6, 0.6); if (this.drift && this.state === "run") this.drift.hit(k); }
  _recover() {
    const c = this.car, run = this.run, L = this.L, f = L.find(c.x, c.d, this.mode === "rally" ? run.hint : -1, this.f), s = clamp(f.s - (this.mode === "rally" ? 6 : 0), 4, L.len - 12); L.at(s, this.o); const back = this.mode === "drift" && Math.cos(c.ph - this.o.th) < 0; c.put(this.o.x, this.o.d, this.W.heightAt(this.o.x, this.o.d), wrap(this.o.th + (back ? PI : 0)), 0); run.back = 0.8; run.off = run.still = 0; this.cam.yaw = c.ph; this.cam.y = c.y; this.marks.forEach((t) => t.clear()); this.ui.flash(0.6, 260); if (this.drift) this.drift.lose("");
  }

  /* --- every step ------------------------------------------------------------------------------------- */
  _hands(h) { const k = this.keys, i = this.i, want = (k.right ? 1 : 0) - (k.left ? 1 : 0), quick = want === 0 ? 7 : Math.sign(want) !== Math.sign(i.steer) ? 11 : 5.2; i.steer += clamp(want - i.steer, -quick * h, quick * h); i.gas = k.gas ? 1 : 0; i.brake = k.brake ? 1 : 0; i.hand = k.hand ? 1 : 0; }
  /* somebody who knows the road: the title screen, and the tests */
  _robot() {
    const c = this.car, L = this.L, i = this.i, run = this.run, f = L.find(c.x, c.d, run.hint, this.f); run.hint = f.i; const v = Math.max(5, c.v), dir = c.v > 3 ? Math.atan2(c.vx, c.vd) : c.ph, g = L.at(Math.min(L.len, f.s + 6 + v * 0.42), this.o), e = wrap(Math.atan2(g.x - c.x, g.d - c.d) - dir), k = L.K[Math.min(L.N - 1, (f.s / 4 + v * 0.06) | 0)];
    i.steer = clamp(e * 3.2 + k * 14 - f.t * 0.05, -1, 1); if (!c.down) i.steer *= 0.3; const a = Math.min(L.N - 1, Math.round((f.s + v * 0.3) / 4)), wide = Math.max(0, Math.abs(f.t) - 2) * 0.05 + Math.max(0, Math.abs(e) - 0.18) * 0.7, vt = Math.min(this.vs[a], this.vs[Math.min(L.N - 1, a + 2)]) * (this.pace || 0.95) * (1 - Math.min(0.4, wide));
    i.gas = c.v < vt ? 1 : 0; i.brake = c.v > vt + 1.2 ? clamp((c.v - vt) / 4, 0.3, 1) : 0; i.hand = 0; if (this.attract && f.s > L.len - 40) this._grid();
  }
  _step(h) {
    const c = this.car, run = this.run, st = this.state;
    if (st === "count") { this._hands(h); const g = this.i.gas; this.i.gas = this.i.brake = 0; this.i.hand = 1; c.step(this.i, h, this.env); c.vx = c.vd = c.r = 0; c.rpm += (0.15 + 0.7 * g - c.rpm) * Math.min(1, h * 9); this.cT -= h; const n = Math.ceil(this.cT / 0.62); if (n !== this.cN) { this.cN = n; if (n <= 0) { this.state = "run"; this.ui.count("GO"); this.sfx.beep(true); this.goT = 0.7; } else if (n <= 3) { this.ui.count(String(n)); this.sfx.beep(false); } } return; }
    if (st === "over") { this.i = { steer: 0, gas: 0, brake: c.vf > 1 ? 0.6 : 0, hand: c.vf > 1 ? 0 : 1 }; c.step(this.i, h, this.env); this._solid(h); return; }
    if (this.attract || this.bot) this._robot(); else this._hands(h); if (run.back > 0) { run.back -= h; this.i.gas = this.i.brake = 0; }
    c.step(this.i, h, this.env); this._solid(h); if (c.land > 0) { const k = c.land; c.land = 0; if (k > 0.12) { this.sfx.thump(k); this.cam.dip = Math.max(this.cam.dip, k); if (k > 0.45) this.cam.shake = Math.max(this.cam.shake, k * 0.5); for (const w of c.w) this.dust.emit(w.x, w.h + 0.1, -w.d, c.vx * 0.2, 1, -c.vd * 0.2, 3, 2.4, 2.4); } if (c.hang > (this.drift ? 0.7 : 0.45) && !this.attract) { run.air = Math.max(run.air, c.hang); this.ui.toast("AIR", (c.hang * c.v).toFixed(0) + " M"); if (this.drift) this.drift.gift("AIR", Math.round(c.hang * 600)); } }
    if (this.attract) return; run.t += h; run.top = Math.max(run.top, c.v); if (this.goT > 0 && (this.goT -= h) <= 0) this.ui.count("");
    if (c.v > 6 && Math.abs(c.beta) > 0.24 && c.down) run.side += c.v * h; run.still = c.v < 2.2 && (this.i.gas || this.i.brake) && !(run.back > 0) ? run.still + h : 0; if (run.still > 2.8) this._recover(); // hung up on something: nobody wants to sit there
    if (this.mode === "rally") this._stage(h); else this._street(h);
  }
  /* against the clock */
  _stage(h) {
    const c = this.car, run = this.run, W = this.W, L = this.L, f = L.find(c.x, c.d, run.hint, this.f); run.hint = f.i; const s = (run.s = f.s); run.i = Math.max(run.i, f.i); run.off = Math.abs(f.t) > 11 ? run.off + h : 0; if (run.off > 4 || Math.abs(f.t) > 45) this._recover();
    W.split.forEach((q, i) => { if (run.sp[i] === undefined && s >= q) { run.sp[i] = run.t; const b = this.store.best("rally", this.S.id), d = b && b.sp && b.sp[i] !== undefined ? run.t - b.sp[i] : null; this.ui.delta(d === null ? "SPLIT " + clock(run.t) : (d < 0 ? "-" : "+") + Math.abs(d).toFixed(1), d === null ? 0 : d < 0 ? -1 : 1); this.sfx.blip(d !== null && d < 0 ? 8 : 3); } });
    // call the next one with time to do something about it
    const N = W.st.N; let n = N.find((q) => q.i > run.lastN && q.e > s); if (n && n.s - s < 22 + c.v * 2.7) { run.lastN = n.i; let t = say(n); const m = N[n.i + 1]; if (m && n.gap < 26) { t += " " + say(m); run.lastN = m.i; } this.sfx.say(t); }
    run.recT -= h; if (run.recT <= 0) { run.recT = 0.1; run.rec.push(Math.round(c.x * 10), Math.round(c.d * 10), Math.round(c.y * 20), Math.round(c.ph * 100), Math.round(c.p * 100), Math.round(c.q * 100)); }
    if (s >= W.end) this.finish(); else if (run.t > 600) this.finish(true);
  }
  _street(h) { const c = this.car, run = this.run, H = this.L.at(this.L.len / 2, this.o); this.drift.step(h); run.far = Math.hypot(c.x - H.x, c.d - H.d) > this.L.len / 2 + 280 ? run.far + h : 0; if (run.far > 3) { run.far = 0; this._recover(); } const L = HEAT - run.t, n = Math.ceil(L); if (L <= 5 && n !== run.tick && n > 0) { run.tick = n; this.sfx.beep(false); } if (L <= 0) this.finish(); }

  /* --- done --------------------------------------------------------------------------------------------- */
  finish(dnf) {
    if (this.state !== "run") return; const run = this.run, m = this.mode, S = this.S, inf = this.data[S.id]; if (this.drift) this.drift.bank(true); this.state = "over"; this.overT = 0; this.sfx.quiet(); this.ui.clearHud(); this.ui.count("");
    const v = m === "rally" ? Math.round(run.t * 100) / 100 : Math.round(this.drift.score), md = dnf ? 0 : m === "rally" ? medalT(v, inf.t) : medalP(v, S), res = dnf ? { better: false, was: this.store.best(m, S.id) } : this.store.put(m, S.id, v, md, run.sp); if (!dnf && m === "rally" && res.better && !this.bot) this.store.ghost(S.id, run.rec); this.ui.flash(0.5, 420); this.sfx.best(); this.cam.over = this.cam.yaw;
    const was = res.was, nx = md < 3 ? (m === "rally" ? MED[md + 1] + " IS " + clock(inf.t * TIMES[md]) : MED[md + 1] + " IS " + fmt(points(S)[md])) : "GOLD. NOW GO FASTER";
    const rows = m === "rally" ? [["AVERAGE", Math.round(((this.W.end - this.W.go) / v) * 3.6) + " KM/H"], ["TOP SPEED", Math.round(run.top * 3.6) + " KM/H"], ["SIDEWAYS", Math.round((run.side / (this.W.end - this.W.go)) * 100) + "%"], ["LONGEST AIR", run.air ? run.air.toFixed(1) + " S" : "-"], ["HITS", String(run.hits)]] : [["LONGEST DRIFT", this.drift.longest.toFixed(1) + " S"], ["BIGGEST ANGLE", Math.round(this.drift.wide) + "\u00b0"], ["BEST CHAIN", fmt(this.drift.best)], ["TOP SPEED", Math.round(run.top * 3.6) + " KM/H"], ["HITS", String(run.hits)]];
    this.res = { head: dnf ? "OUT OF TIME" : S.n + (m === "rally" ? "" : ", " + S.town), good: !dnf, best: res.better, bestL: "YOUR BEST", bestT: was ? (m === "rally" ? clock(was.v) : fmt(was.v)) : "-", big: dnf ? "DNF" : m === "rally" ? clock(v) : fmt(v), next: md === 3 && m === "drift" ? "GOLD. NOW GO AGAIN" : nx, newT: res.was ? "NEW PERSONAL BEST" : "ON THE BOARD", m: md, rows };
    clearTimeout(this._ot); this._ot = setTimeout(() => { if (this.state !== "over") return; if (this.link.comp) this.link.done(dnf ? 0 : v); else { document.getElementById("btnOut").lastChild.textContent = OUT[S.id][0]; this.ui.result(this.res); } }, 900);
  }

  /* --- the picture ---------------------------------------------------------------------------------------- */
  _camera(dt) {
    const c = this.car, k = this.cam, cam = this.camera, W = this.W, sf = Math.min(1.3, c.v / 38), kind = this.attract ? 0 : this.store.data.cam, over = this.state === "over", dr = this.mode === "drift"; k.shake = Math.max(0, k.shake - dt * 2.4); k.dip = Math.max(0, k.dip - dt * 3);
    // sit behind where it is going, not where it is pointing: that is what makes a slide look like one
    const mv = c.v > 3 && c.vf > -1 ? wrap(Math.atan2(c.vx, c.vd) - c.ph) : 0; let want = c.ph + clamp(mv, -1.3, 1.3) * (kind === 2 ? 0 : dr ? 0.62 : 0.7); if (this.attract) want += Math.sin(this.t * 0.21) * 1.1 + 0.4; if (over) want = k.yaw + 0.55; k.yaw = wrap(k.yaw + wrap(want - k.yaw) * Math.min(1, dt * (over ? 0.6 : dr ? 4.6 : 5.6))); k.y += (c.y - k.y) * Math.min(1, dt * (c.down ? 12 : 5));
    const loose = c.down && c.sf.loose, sh = k.shake * 0.5 + (loose ? 0.02 * Math.min(1, c.v / 14) * (c.off ? 3 : 1) : 0), sx = (Math.random() - 0.5) * sh, sy = (Math.random() - 0.5) * sh, sn = Math.sin(k.yaw), cs = Math.cos(k.yaw);
    if (kind === 2) { const a = c.p * 1.2; cam.position.set(c.x + Math.sin(c.ph) * 0.35 + sx * 0.5, c.y + 0.72 + sy * 0.5, -(c.d + Math.cos(c.ph) * 0.35)); cam.lookAt(c.x + Math.sin(c.ph + c.beta * 0.25) * 20, c.y + 0.5 + Math.sin(a) * 20, -(c.d + Math.cos(c.ph + c.beta * 0.25) * 20)); cam.rotateZ(-c.q * 1.1); }
    else {
      const far = (kind === 1 ? 4.3 : 5.5) + (this.attract ? 1.2 : 0) + 1.5 * sf, hgt = (kind === 1 ? 1.35 : 1.9) + 0.25 * sf + (this.attract ? 0.3 : 0) - 0.35 * k.dip; let dist = far; const L = W.near(c.x - sn * 3, c.d - cs * 3, this.nc_ || (this.nc_ = []));
      const inside = (x, d) => { for (const a of L) for (const o of a) if (o.t === WALL && o.b && !(o.y + o.h < k.y + hgt)) { const bx = x - (o.x0 ?? o.x), bd = d - (o.d0 ?? o.d); if (Math.abs(bx * o.cs + bd * o.sn) < o.hx + 0.5 && Math.abs(-bx * o.sn + bd * o.cs) < o.hd + 0.5) return true; } else if (o.t === TREE && o.up && Math.hypot(x - o.x, d - o.d) < o.r + 0.45) return true; return false; }; for (let q = 1.6; q < far; q += 0.5) if (inside(c.x - sn * q, c.d - cs * q)) { dist = Math.max(1.8, q - 0.5); break; }
      k.d += (dist - k.d) * Math.min(1, dt * (dist < k.d ? 14 : 3)); const cx = c.x - sn * k.d, cd = c.d - cs * k.d; let cy = k.y + hgt + (far - k.d) * 0.35; const fl = W.heightAt(cx, cd) + 0.7; if (cy < fl) cy = fl; const ah = 5 + 3 * sf, sl = clamp(c.slope, -0.4, 0.4); k.sl = (k.sl || 0) + (sl - (k.sl || 0)) * Math.min(1, dt * 4);
      cam.position.set(cx + sx, cy + sy, -cd); cam.lookAt(c.x + sn * ah, k.y + 0.75 + k.sl * ah * 0.9 - 0.3 * k.dip, -(c.d + cs * ah)); cam.rotateZ(clamp(c.r, -2, 2) * -0.028 + Math.sin(this.t * 1.7) * 0.006 + (Math.random() - 0.5) * sh * 0.06);
    }
    const fv = 62 + 19 * sf + (kind === 2 ? 8 : 0) + (this.attract ? 2 : 0) + 6 * Math.min(1, c.slip) * sf; k.fov += (fv - k.fov) * Math.min(1, dt * 4); if (Math.abs(cam.fov - k.fov) > 0.05) { cam.fov = k.fov; cam.updateProjectionMatrix(); }
    const u = this.tape.u; k.fish += (0.09 + 0.09 * sf + 0.1 * Math.min(1, c.slip) - k.fish) * Math.min(1, dt * 4); u.uFish.value = k.fish; u.uChroma.value = 0.7 + 0.7 * sf + k.shake * 2; u.uNoise.value = 1 + k.shake * 1.5; u.uRush.value = over || this.attract ? 0 : clamp((c.v - 24) / 22, 0, 1) * 0.55; cam.updateMatrixWorld();
  }
  /* stones, dust, rubber, smoke */
  _mess(dt) {
    const c = this.car, loose = c.sf.loose, sn = Math.sin(c.ph), cs = Math.cos(c.ph), sl = c.slip; if (dt < 0.002) return;
    for (const k of [0, 1]) { const w = c.w[2 + k], tar = !w.s.loose, on = c.down > 1 && c.v > 1.5 && (tar ? sl > 0.26 && !this.wet : true); this.marks[k].c.set(tar ? 0x16181a : 0x4a3a2a); this.marks[k].b.set(tar ? 0x24282a : 0x9a8a70); this.marks[k].k = tar ? 0.62 : 0.4; this.marks[k].add(w.x, w.h, -w.d, sn, -cs, on, 0.11 + Math.min(0.14, sl * 0.14));
      if (!c.down) continue; const n = (dt * 60) * (loose ? Math.min(1, c.v / 22) * (0.55 + sl * 1.5) : Math.max(0, sl - 0.22) * 2.1); let m = (n + Math.random()) | 0;
      if (loose) { const wet = this.wet; if (!wet && m) this.dust.emit(w.x - sn * 0.5, w.h + 0.25, -(w.d - cs * 0.5), c.vx * 0.3, 0.9 + sl, -c.vd * 0.3, Math.min(3, m), 1.5 + sl * 2, 1.5 + c.v * 0.05 + sl, 1.5 + sl); const th = sl * 5 + c.spin * 5 + (c.v > 12 ? 0.7 : 0) + (wet ? c.v * 0.05 : 0); if (th > 0.3) this.spray.emit(w.x, w.h + 0.06, -w.d, -sn * (3 + 5 * c.spin) + c.vx * 0.25, 1.8 + sl * 2.2, cs * (3 + 5 * c.spin) - c.vd * 0.25, Math.min(6, (th * dt * 40 + Math.random()) | 0), 2.6, 0.5); }
      else if (m) this.dust.emit(w.x, w.h + 0.2, -w.d, c.vx * 0.14, 0.8, -c.vd * 0.14, Math.min(4, m), 1.2, this.wet ? 1.3 : 2.1 + sl, this.wet ? 0.7 : 1.7); }
    this.dust.points.material.color.setHex(loose ? 0x9c8a6e : this.wet ? 0xb9c4c8 : 0xdedfdc).multiplyScalar(this.sky.lamp > 1 ? 0.42 : this.sky.lamp ? 0.7 : 1);
  }
  _hud(dt) {
    const c = this.car, run = this.run, r = this.mode === "rally", S = this.S, kmh = c.v * 3.6, h = { kmh, rpm: c.rpm, gear: c.vf < -0.5 ? "R" : String(c.gear), mult: 1, held: 0, ang: null, hint: "", warn: "" };
    if (r) { const W = this.W, N = W.st.N, s = run.s, nx = []; for (const n of N) { if (n.e > s + 2 && n.s < s + 420) nx.push(n); if (nx.length === 3) break; } this.ui.notes(nx, s); h.lbl = "TIME"; h.big = clock(run.t); h.right = Math.max(0, (W.end - s) / 1000).toFixed(1) + " KM"; h.sub = S.n; if (run.off > 0.8 || run.still > 1.6) h.hint = "T  BACK ON THE ROAD"; if (c.v > 5 && Math.cos(c.ph - this.f.th) < -0.3) h.warn = "WRONG WAY"; }
    else { const D = this.drift; h.lbl = "SCORE"; h.big = fmt(D.score); h.right = clock(Math.max(0, HEAT - run.t)); h.sub = S.n; h.mult = D.mult; h.held = D.held; h.ang = D.on ? c.beta * -57.3 : null; this.ui.pot(D.pot > 60 ? D.name : "", D.pot > 60 ? Math.round(D.pot * D.mult) : 0); if (run.still > 1.6) h.hint = "T  BACK ON THE ROAD"; if (run.far > 0) h.warn = "TURN BACK"; }
    this.ui.drive(h); this.mT = (this.mT || 0) - dt; if (this.mT <= 0) { this.mT = 0.1; this.ui.chart(this); }
  }
  _ghosts() {
    const G = this.ghost, run = this.run; if (this.mode !== "rally" || !G || !G.length || (this.state !== "run" && this.state !== "count")) { if (this.gh) this.gbody.show(false); this.gh = null; return; } const f = (this.state === "count" ? 0 : run.t) / 0.1, i = Math.floor(f), u = f - i; if ((i + 2) * 6 > G.length) { this.gbody.show(false); this.gh = null; return; }
    const v = (k, q) => { const a = G[i * 6 + k] / q, b = G[(i + 1) * 6 + k] / q; return k === 3 ? a + wrap(b - a) * u : a + (b - a) * u; }, g = this.gcar; Object.assign(g, { x: v(0, 10), d: v(1, 10), y: v(2, 20), ph: v(3, 100), p: v(4, 100), q: v(5, 100), down: 0 }); const far = Math.hypot(g.x - this.car.x, g.d - this.car.d); this.gh = g; this.gbody.show(far > 4.5 && far < 240); this.gbody.pose(g, 1, 0);
  }
  _frame(now) {
    requestAnimationFrame((n) => this._frame(n)); const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000)); if (pace((now - this.last) / 1000)) this._resize(); this.last = now; if (!this.ready || !this.W || !this.run) return; if (this.paused) { this.tape.render(this.scene, this.camera, this.t); return; } this.t += dt;
    if (this.loaded || this.state !== "title") { const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n; for (let i = 0; i < n; i++) this._step(h); } if (this.state === "over") this.overT += dt; const c = this.car; if (this.loaded || this.state !== "title") this.world_(c.x, c.d, c.v > 20 ? 5 : 3, dt);
    if (this.W === this.village) this.village.crowd.eye = this.camera; this.body.pose(c, dt, this.i.brake || this.state === "count"); this._ghosts(); this._mess(dt); this.dust.update(dt, 0.7); this.spray.update(dt); this._camera(dt); this.body.show(this.attract || this.state === "over" || this.store.data.cam !== 2); this.rain.update(dt, this.camera, this.wet); this.backdrop.follow(this.camera, this.camera.position.y); if (this.sky.lamp) { this.lamp.at({ x: c.x + Math.sin(c.ph) * 1.6, d: c.d + Math.cos(c.ph) * 1.6, y: c.y - 0.6, ph: c.ph, slope: c.slope + (c.p - Math.atan(c.slope)) * 0.6 }, this.sky.lamp); }
    this.sfx.ride(c, !this.attract && (this.state === "run" || this.state === "count"), dt, { rain: this.wet, pop: () => { this.body.pop = 0.16; } }); if (!this.attract && (this.state === "run" || this.state === "count")) this._hud(dt); this.tape.render(this.scene, this.camera, this.t);
  }
}
window.__rl = new Game();
window.__rl.pad = new Pad(window.__rl, { kind: "rally" });
window.__rl.extras = new Extras(THREE, window.__rl, "rally");
