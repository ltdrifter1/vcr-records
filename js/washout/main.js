/* WASHOUT — a mountain bike game for Club Copy, and WHITEOUT's muddy sibling.
   The real trails and streets of Cumberland, BC; the logging roads of all of Vancouver
   Island by dirt bike, mountain bike or e-bike; and one hill with no bottom. Same tape,
   same combo loop: tricks bank on a clean landing and the chain climbs while you keep
   moving. How it rides is in ride.js, what you do with it is in modes.js. */
import * as THREE from "../vendor/three.module.min.js";
import { K as KC, C } from "./kit.js"; // first: it repaints the palette the rest is built from
import { Cumberland } from "./cumberland.js";
import { Island } from "./island.js";
import { ShoreMode } from "./shoremode.js";
import { World, PAL } from "../whiteout/world.js";
import { Tape, Backdrop, Spray, Trail, Slide } from "../whiteout/fx.js";
import { Music } from "../whiteout/music.js";
import { Link, LEG } from "../play/link.js";
import { Pad } from "../play/pad.js";
import { Extras } from "../play/extras.js";
import { dpr as density, pace } from "../play/pace.js";
import { fmt } from "../whiteout/ui.js";
import { TREE, WALL } from "./land.js";
import { BikeRider, BIKES } from "./bike.js";
import { Rain, Dust, Lamp, Cat, Tapes, Marker } from "./fx.js";
import { BikeSfx } from "./sfx.js";
import { BikeUI, BikeStore } from "./ui.js";
import { BikeDares, COMBO_T } from "./dares.js";
import { RideMode, clamp, PI, TAU } from "./ride.js";
import { EndlessMode } from "./endless.js";
import { ModeMode, MODES } from "./modes.js";
import { Atlas } from "./atlas.js";

const KEYMAP = {
  KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down",
  Space: "jump", KeyZ: "grab", KeyX: "spin", KeyJ: "spin", KeyC: "flip", ShiftLeft: "tuck", ShiftRight: "tuck",
};
const CAM_SWING = [0, 0.5, -0.5, 1.0, -1.0, 1.5, -1.5];

class Game {
  constructor() {
    this.store = new BikeStore();
    this.link = new Link("bike", { pause: () => this.pause(true), song: () => this.music.song(), vol: () => ({ m: this.store.data.music / 10, s: this.store.data.sfx / 10 }) });
    const was = this.link.carry; if (was && was.v) { this.store.data.music = Math.round(was.v.m * 10); this.store.data.sfx = Math.round(was.v.s * 10); this.store.save(); }
    this.ui = new BikeUI(this.store);
    const canvas = document.getElementById("view");
    try { this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" }); } catch (e) { this.ui.noGL(); return; }
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.Fog(PAL.fog.clone(), 70, 300);
    this.camera = new THREE.PerspectiveCamera(66, 16 / 9, 0.5, 2400);
    const hemi = new THREE.HemisphereLight(0xe3eaee, 0x6d7560, 2.4), sun = new THREE.DirectionalLight(0xfff0d8, 2.1); sun.position.set(-0.7, 1, 0.45); this.lights = [hemi, sun]; this.scene.add(hemi, sun);

    this.backdrop = new Backdrop(this.scene);
    this.cumb = this.ui.W = new Cumberland(this.scene);
    this.isle = new Island(this.scene); this.shores = {}; this.hillId = this._hillFirst();
    this.hill = new World(this.scene);
    this.world = this.hill;
    this.trail = new Trail(this.scene, 160); this.trail.gap = 0.8; this.trail.c.set(0x33261a); this.trail.b.set(0x6b5640); this.trail.k = 0.5;
    this.rider = new BikeRider(this.scene);
    this.spray = new Spray(this.scene, 700, 0x7a5c40, "4.0");
    this.dust = new Dust(this.scene);
    this.rain = new Rain(this.scene);
    this.slide = new Slide(this.scene); this.slide.mesh.material.color.set(0x5a4430);
    this.lamp = new Lamp(this.scene); this.cat = new Cat(this.scene); this.tapes = new Tapes(this.scene); this.marker = new Marker(this.scene);
    this.tape = new Tape(this.renderer);
    this.atlas = new Atlas(this);

    this.sfx = new BikeSfx(); this.sfx.vol = this.store.data.sfx / 10;
    this.music = new Music(); if (was && was.id) this.music.carry = was; this.music.setVolume(this.store.data.music / 10); this.music.on((m) => this.ui.music(m)); this.ui.music(this.music);

    this.keys = {}; this.pressed = {}; this.acts = {}; this.t = 0;
    this.cam = { yaw: 0, y: 0, fov: 66, airB: 0, side: 1, shake: 0, fish: 0.1, push: 0, swing: 0, lift: 0, sty: 0 };
    this._near = []; this._nearCam = []; this._near2 = []; this._bv = new THREE.Vector3(); this._f = {}; this._o = {}; this._c = new THREE.Color();
    this.slow = 1; this.hitstop = 0; this.paused = false;
    this.params = new URLSearchParams(location.search); this.botRun = this.params.has("bot");
    this._setBike("mtb");

    const want = this.params.get("mode"); this.pick = MODES.includes(want) ? want : MODES.includes(this.store.data.mode) ? this.store.data.mode : "day"; this.mode = "endless";
    this._bind(); this._resize(); this.ui.pick(this.pick); this.toTitle(); this._load(this.pick);
    this.last = performance.now();
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => { this.ui.screen("title"); if (this.link.direct) this.startRun(); });
    requestAnimationFrame((n) => this._frame(n));
  }
  get endless_() { return this.mode === "endless"; }
  get here() { return this.mode === "shore" ? this.hillNow : this.mode === "island" ? this.isle : this.mode === "endless" ? this.hill : this.cumb; }

  /* --- input --------------------------------------------------------------------------------------- */
  _bind() {
    const ui = this.ui.el;
    window.addEventListener("resize", () => this._resize());
    window.addEventListener("keydown", (e) => this._keydown(e));
    window.addEventListener("keyup", (e) => { const k = KEYMAP[e.code]; if (k) this.keys[k] = false; });
    window.addEventListener("blur", () => { this.keys = {}; });
    document.addEventListener("visibilitychange", () => { if (document.hidden && this.state === "run") this.pause(true); });
    window.addEventListener("pagehide", () => this._keep());
    window.addEventListener("pointerdown", () => this._gesture(), { passive: true });
    for (const b of ui.modes.children) {
      b.addEventListener("click", () => { this.setPick(b.dataset.mode); this.startRun(); });
      b.addEventListener("pointerenter", () => { if (this.state === "title" && this.pick !== b.dataset.mode) this.setPick(b.dataset.mode); });
      b.addEventListener("focus", () => { if (this.pick !== b.dataset.mode) this.setPick(b.dataset.mode); });
    }
    for (const b of document.querySelectorAll(".bookbtn")) b.addEventListener("click", () => { this.ui.book(this.ui.screenName !== "book"); b.blur(); this.sfx.ui(); });
    ui.btnMenu.addEventListener("click", () => this.toTitle());
    ui.btnQuit.addEventListener("click", () => this._quit());
    ui.btnRetry.addEventListener("click", () => this.startRun());
    ui.btnResume.addEventListener("click", () => this.pause(false));
    ui.dkPlay.addEventListener("click", () => { this._gesture(); if (!this._justWoke()) this.music.toggle(); this.sfx.ui(); });
    ui.dkSkip.addEventListener("click", () => { this._gesture(); if (!this._justWoke()) this.music.skip(); this.sfx.ui(); });
    ui.dkMusic.addEventListener("input", () => { const v = +ui.dkMusic.value; this.store.data.music = v; this.store.save(); this.music.setVolume(v / 10); });
    ui.dkSfx.addEventListener("input", () => { const v = +ui.dkSfx.value; this.store.data.sfx = v; this.store.save(); this.sfx.setVolume(v / 10); this.sfx.blip(4); });
  }
  _gesture() { this.sfx.unlock(); if (!this.music.want || this.music.status === "blocked") { this.music.start(); this._musicAt = performance.now(); } }
  _justWoke() { return performance.now() - (this._musicAt || -1e9) < 600; }
  _keydown(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const inField = e.target && e.target.tagName === "INPUT", scr = this.ui.screenName; this._gesture();
    const k = KEYMAP[e.code];
    if (scr === "atlas") { e.preventDefault(); if (!e.repeat || k) this.atlas.key(e.code, k); return; }
    if (k) { if (inField && this.state !== "run" && e.code.startsWith("Arrow")) return; e.preventDefault(); if (!e.repeat) { this.keys[k] = true; this.pressed[k] = true; } }
    if (e.repeat) return;
    if (scr === "book" && this.mode === "shore" && (k === "left" || k === "right")) { this.pressed = {}; this.ui.book(true, k === "left" ? -1 : 1); this.sfx.ui(); return; }
    if (scr === "book" && e.code !== "KeyL" && e.code !== "KeyM" && e.code !== "KeyN") { this.ui.book(false); this.sfx.ui(); this.pressed = {}; if (e.code !== "KeyR") return; }
    if (this.state === "title" && (k === "up" || k === "down" || k === "left" || k === "right")) {
      const i = MODES.indexOf(this.pick); this.setPick(MODES[(i + { left: 5, right: 1, up: 4, down: 2 }[k]) % 6]); // two across, three down
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); this.sfx.ui();
    }
    const go = this.state === "title" || (this.state === "over" && this.overT > 0.6);
    switch (e.code) {
      case "KeyR": if (this.state !== "title" || !this._waiting) this.startRun(); break;
      case "KeyE": this.acts.use = true; break;
      case "KeyT": this.acts.back = true; break;
      case "KeyV": this.acts.swap = true; break;
      case "KeyG": case "Tab": e.preventDefault(); if (this.state === "run" && !this.paused && this.mode !== "endless") this.atlas.open(); break;
      case "KeyL": if (this.state !== "run" || this.paused) { this.ui.book(this.ui.screenName !== "book"); this.sfx.ui(); } break;
      case "Digit1": case "Digit2": case "Digit3": case "Digit4": case "Digit5": case "Digit6": if (this.state === "title") this.setPick(MODES[+e.code.slice(5) - 1]); break;
      case "KeyQ": if (this.paused) this._quit(); else if (this.state === "over" && this.overT > 0.6) this.toTitle(); break;
      case "Enter": case "NumpadEnter": if (e.target && e.target.tagName === "BUTTON") break; if (this.paused) this.pause(false); else if (go) this.startRun(); break;
      case "Space": if (this.paused) this.pause(false); else if (go) this.startRun(); break;
      case "Escape": case "KeyP": if (this.state === "run") this.pause(!this.paused); break;
      case "KeyM": if (!this._justWoke()) this.music.toggle(); break;
      case "KeyN": if (!this._justWoke()) this.music.skip(); break;
    }
  }
  _resize() {
    const w = window.innerWidth, h = window.innerHeight, dpr = density();
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false);
    const px = this.tape.resize(Math.round(w * dpr), Math.round(h * dpr)); this.ui.setPx(px / dpr);
    const k = this.tape.rt.height / h; this.spray.points.material.size = 0.22 * k; this.dust.points.material.size = 0.62 * k;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.atlas.size();
  }

  /* --- run lifecycle -------------------------------------------------------------------------------- */
  _newRun() { return { score: 0, chain: 0, comboT: 0, comboTotal: 0, bestCombo: 0, bestTrick: null, time: 0, dist: 0, avD: -130, topV: 0, heat: 0, hot: false, dare: null, dareN: 0, crashes: 0, seen: {}, phase: "ride", hint: "", hintT: 0, warned: false, lastSec: -1, rain: 0 }; }
  /* fetch whatever a mode needs before it can be ridden */
  _load(m) {
    const W = m === "island" ? this.isle : m === "shore" ? this.hillNow : m === "endless" ? null : this.cumb; if (!W) return Promise.resolve(true);
    if (W.ready && !this._need(m)) return Promise.resolve(true);
    return W.load().then(() => (m === "island" ? this._islandWarm() : 0)).then(() => { if (this.state === "title" && this.pick === m && this.mode !== m) this.toTitle(); return true; }).catch((e) => { console.warn(e); return false; });
  }
  _need(m) { return m === "island" && !this.isle.warm; }
  setPick(m) {
    this.pick = m; this.store.data.mode = m; this.store.save(); this.ui.pick(m);
    if (this.state !== "title") return;
    if (m === "endless" || (this._ready(m))) { if (this.mode !== m) { clearTimeout(this._pickT); this._pickT = setTimeout(() => { if (this.state === "title" && this.pick === m) this.toTitle(); }, 120); } } else this._load(m);
  }
  _ready(m) { return m === "endless" || (m === "island" ? this.isle.ready && this.isle.warm : m === "shore" ? this.hillNow.ready : this.cumb.ready); }
  _setMode(mode) {
    this.mode = mode; const W = (this.world = this.here);
    this.cumb.group.visible = W === this.cumb; this.isle.group.visible = W === this.isle; this.hill.group.visible = W === this.hill; for (const k in this.shores) this.shores[k].group.visible = W === this.shores[k];
    this.ui.W = mode === "shore" ? W : this.cumb;
    this.backdrop.rings.visible = mode === "endless"; this.slide.mesh.visible = false;
    this.camera.far = mode === "island" ? 62000 : mode === "endless" ? 2400 : 16000; this.camera.near = mode === "island" ? 0.6 : 0.5; this.camera.updateProjectionMatrix();
    this.ui.mode(mode); this.cat.show(false); this.tapes.clear(); this.marker.show(false); this.lamp.on(false);
  }
  _spawn(seed) {
    this.st = this._newRider(); this.run = this._newRun(); this.bubs = []; this.ui.dare(null);
    Object.assign(this.cam, { airB: 0, push: 0, swing: 0, lift: 0 }); this.acts = {}; this.marker.show(false); this.cat.show(false); this.tapes.clear();
    this.world.reset(seed); this._begin(this.attract);
    const st = this.st; if (!this.endless_) this.world.update(st.x, st.d, 1e9, 0);
    st.y = this.world.heightAt(st.x, st.d); this.cam.y = st.y; this.cam.yaw = st.ph;
    this.trail.clear(); this.spray.clear(); this.dust.clear(); this.ui.clearHud(); this.paused = false; this.pressed = {}; this.keys.jump = false; this.slow = 1; this.hitstop = 0;
  }
  toTitle() {
    if (this.link.comp && !this.link.over && this.state === "run") return this.link.to("/play");
    this.state = "title"; this.attract = true; clearTimeout(this._overTimer); this.keys = {}; this.rider.show(true);
    this._setMode(this._ready(this.pick) ? this.pick : this.cumb.ready ? "day" : "endless"); this._spawn((Math.random() * 2147483647) | 0); this.st.invuln = 1e9;
    if (this.ui.screenName !== "boot") this.ui.screen("title");
  }
  startRun() {
    if (!this.renderer) return; this._gesture(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    const mode = this.state === "title" ? this.pick : this.mode;
    if (!this._ready(mode)) {
      if (this._waiting) return; this._waiting = true; this.ui.wait(true);
      this._load(mode).then((ok) => { this._waiting = false; this.ui.wait(false); if (ok && this._ready(mode)) this.startRun(); else this.ui.wait(false, "COULD NOT LOAD THE MAP. TRY AGAIN"); }); return;
    }
    clearTimeout(this._overTimer); if (this.attract) this.keys = {}; this._keep();
    this._setMode(mode); this.state = "run"; this.attract = false;
    this._spawn(this.link.comp ? this.link.comp.seed : this.params.has("seed") ? +this.params.get("seed") : (Math.random() * 2147483647) | 0);
    this.rider.show(true); this.ui.screen("hud"); this.ui.ticker(); this._hello(); this.ui.flash(0.5, 260); this.sfx.start();
  }
  pause(on) { if (this.state !== "run") return; this.paused = on; this.keys = {}; this.ui.behind = null; this.ui.screen(on ? "pause" : "hud"); this.sfx.ui(); if (on) { this._keep(); this.sfx.hush(); } }
  /* out of a run from the pause screen. The island remembers where you were */
  _quit() { if (this.state === "run" && this.mode === "island" && this.run.score > 0) { this.paused = false; return this._islandOver(); } this.toTitle(); }
  /* two minutes are up: over to the board */
  _legOver() {
    if (this.state !== "run") return; this._endChain(false); const a = this.run.att; if (a) this._tally(a.p > a.w.len * 0.8);
    this.state = "over"; this.overT = 0; this.result = { mode: this.mode, good: true }; this._keep(); this.ui.clearHud(); this.ui.flash(0.5, 400); this.sfx.hush(); this.sfx.best(); this.link.done(this.run.score);
  }
  /* the run is done, for better or worse */
  finish(head, good, stats) {
    const run = this.run; if (this.state !== "run") return; if (this.link.comp) return this._legOver(); this._endChain(false); this.state = "over"; this.overT = 0; this._keep();
    const own = this.store.of(this.mode); this.result = { mode: this.mode, head, good, score: Math.round(run.score), combo: Math.round(run.bestCombo), dist: run.dist, time: run.time, trick: run.bestTrick, stats, near: run.near, was: own.best, wasD: own.bestDist };
    this.rec = this.store.record(this.result); if (good) this.sfx.best(); else this.sfx.buried(); this.ui.flash(good ? 0.5 : 1, good ? 500 : 1100); this.ui.clearHud(); this.cam.shake = good ? 0 : 1;
    if (!good) this.rider.show(false); clearTimeout(this._overTimer);
    this._overTimer = setTimeout(() => { if (this.state !== "over") return; this.ui.over(this.result, this.rec); if (this.rec.isBest && !good) this.sfx.best(); }, good ? 900 : 600);
  }

  /* --- scoring --------------------------------------------------------------------------------------- */
  _award(label, pts, o = {}) {
    if (this.attract) return 0;
    const run = this.run, mult = o.link ? Math.min(25, Math.max(1, run.chain)) : Math.min(25, run.chain + 1), banked = Math.round(pts * (o.dare ? 1 : mult) * (run.hot ? 2 : 1));
    run.score += banked; if (o.dare && run.att) run.att.s0 += banked;
    if (!o.link || run.chain > 0) { run.comboTotal += banked; run.comboT = COMBO_T; }
    if (!o.link) run.chain += 1;
    if (o.trick && (!run.bestTrick || banked > run.bestTrick.pts)) run.bestTrick = { name: label, pts: banked };
    if (o.small) { this.ui.toast(label, "+" + fmt(banked)); this.sfx.blip(run.chain); }
    else { const note = [o.quality, mult > 1 && !o.dare ? fmt(pts) + " X" + mult : ""].filter(Boolean).join("  "); this.ui[o.dare || (o.link && !o.trick) ? "popNext" : "pop"](label, fmt(banked), note, (o.kind || "") + (banked >= 5000 ? " big" : "")); this.sfx.bank(mult, banked >= 3000); }
    if (o.trick) this._heat(0.07 + Math.min(0.22, pts / 7000)); if (!o.dare) this._dareCheck(label);
    return banked;
  }
  _fresh(label) {
    const seen = this.run.seen, key = label.replace(/ \d+ M$/, ""), n = seen[key] || 0; seen[key] = n + 1;
    return n === 0 ? { k: 1.25, note: "FRESH", link: false } : n === 1 ? { k: 1, note: "", link: false } : n === 2 ? { k: 0.8, note: "", link: false } : { k: 0.6, note: "PLAYED OUT", link: true };
  }
  _endChain(lost) { const run = this.run; if (run.comboTotal > run.bestCombo) run.bestCombo = run.comboTotal; if (!lost && run.chain >= 3) this.ui.toast("COMBO X" + run.chain, fmt(run.comboTotal)); run.chain = 0; run.comboT = 0; run.comboTotal = 0; }
  _step(h) { if (this.endless_) this._stepEndless(h); else { this._stepRide(h); if (this.st.grounded && !this.attract) this._wet(h); } }

  /* --- the lens --------------------------------------------------------------------------------------- */
  _camera(dt) {
    const st = this.st, W = this.world, c = this.cam, cam = this.camera, end = this.endless_, moto = this.moto, over = this.state === "over", ref = end ? 23 * W.speedScale(st.d) : moto ? 24 : 15, sf = Math.min(1.35, st.v / ref);
    let yawT = st.ph;
    if (end) yawT = st.ph * 0.5 + Math.atan2(W.base(st.d + 16) + W.mainOff(st.d + 16) - W.base(st.d - 2) - W.mainOff(st.d - 2), 18) * 0.3;
    else if (st.way && !st.way.dead && st.grounded && Math.abs(st.steer) < 0.6) { const o = st.way.at(clamp(st.ws + st.dir * (5 + st.v * 0.6), 0, st.way.len), this._o); let e = Math.atan2(o.x - st.x, o.d - st.d) - st.ph; e -= Math.round(e / TAU) * TAU; yawT += clamp(e, -0.7, 0.7) * 0.55; } // look where it goes
    if (this.attract) yawT += Math.sin(this.t * 0.19) * (this.mode === "island" ? 0.8 : 1.05);
    if (over) yawT = c.yaw + 0.5;
    let dy = yawT - c.yaw; dy -= Math.round(dy / TAU) * TAU; c.yaw += dy * Math.min(1, dt * (over ? 0.5 : 3.6 + 0.12 * st.v));
    const big = !st.grounded && st.alt > 1.2 && st.air > 0.2 && st.crash <= 0; c.airB += ((big ? 1 : 0) - c.airB) * Math.min(1, dt * (big ? 4.5 : 7)); c.y += (st.y - c.y) * Math.min(1, dt * (st.grounded ? 11 : 4));
    const far = this.attract ? 1.6 : over ? 4 : 0; c.sty += ((1 - this.slow) / 0.45 - c.sty) * Math.min(1, dt * 5);
    const dist = (5.1 + (moto ? 0.6 : 0) + far + 1.7 * sf - 1.3 * c.airB - 0.6 * st.lay - 1.5 * c.sty) * (1 - 0.3 * c.lift), hgt = 2.35 + far * 0.4 + 0.45 * sf - 0.95 * c.airB - 0.5 * st.lay - 1.1 * c.sty + Math.sin(this.t * 2.3) * 0.04;
    const orbit = c.yaw + c.side * (c.airB * 0.62 + c.sty * 0.75) + (st.man ? 0.35 * c.side : 0), lists = end ? W.near(st.d - dist * 0.5, this._nearCam) : W.near(st.x - Math.sin(orbit) * dist * 0.5, st.d - Math.cos(orbit) * dist * 0.5, this._nearCam);
    this._clearSwing(orbit, dist, lists, c.y + hgt); const boxed = this._boxed;
    c.push += (c.swing - c.push) * Math.min(1, dt * 7); c.lift += ((boxed ? 1 : 0) - c.lift) * Math.min(1, dt * (boxed ? 6 : 2.5));
    const oc = orbit + c.push, cx = st.x - Math.sin(oc) * dist, cd = st.d - Math.cos(oc) * dist; let cy = c.y + hgt + c.lift * 3.6; const fl = W.heightAt(cx, cd) + 1.05; if (cy < fl) cy = fl;
    const ahead = (6.5 + sf * 2) * (1 - 0.85 * c.airB) * (1 - 0.7 * c.lift), tx = st.x + Math.sin(c.yaw) * ahead, td = st.d + Math.cos(c.yaw) * ahead, sl = end ? -0.3 : clamp(st.slope, -0.5, 0.4) * (st.grounded ? 1 : 0.5); c.sl = (c.sl ?? sl) + (sl - (c.sl ?? sl)) * Math.min(1, dt * 4);
    const ty = c.y + 1.25 + c.sl * ahead * 0.85 + (st.y - c.y) * c.airB, danger = this._danger();
    c.shake = Math.max(0, c.shake - dt * 2.6);
    const rough = st.grounded && !st.crash && !end ? (st.pv ? 0 : st.on ? 0.018 : 0.07) * Math.min(1, st.v / 10) * (moto ? 1.4 : 1) : 0, sh = c.shake * 0.45 + danger * danger * 0.2 + rough, shx = (Math.random() - 0.5) * sh, shy = (Math.random() - 0.5) * sh;
    cam.position.set(cx + shx, cy + shy, -cd); cam.lookAt(tx, ty, -td);
    cam.rotateZ(-(st.lean || 0) * 0.16 * (st.grounded ? 1 : 0.3) + Math.sin(this.t * 1.7) * 0.009 + Math.sin(this.t * 2.9 + 1) * 0.006 + (Math.random() - 0.5) * sh * 0.05);
    const fovT = 63 + 17 * Math.min(1.2, sf) + (st.tuck ? 5 : 0) + 13 * c.airB + (this.attract ? 4 : 0) - 14 * c.sty; c.fov += (fovT - c.fov) * Math.min(1, dt * 5); if (Math.abs(cam.fov - c.fov) > 0.05) { cam.fov = c.fov; cam.updateProjectionMatrix(); }
    const fishT = 0.11 + 0.05 * sf + 0.28 * c.airB + 0.16 * c.sty + 0.08 * st.lay + (st.crash > 0 ? 0.25 : 0) + (this.attract ? 0.1 : 0); c.fish += (fishT - c.fish) * Math.min(1, dt * 6);
  }
  _clearSwing(orbit, dist, lists, y) {
    const st = this.st, c = this.cam, end = this.endless_;
    const blockedAt = (ang) => {
      const ax = st.x - Math.sin(ang) * dist, ad = st.d - Math.cos(ang) * dist, sx = st.x - ax, sd = st.d - ad, sl = sx * sx + sd * sd;
      for (const a of lists) for (const o of a) {
        const ox = o.x - ax, od = o.d - ad;
        if (!end && o.t === WALL) { const wx = (o.x0 ?? o.x), wd = (o.d0 ?? o.d); if (o.y + o.h < y - 0.4) continue; for (let k = 0; k < 0.9; k += 0.22) { const px = ax + sx * k - wx, pd = ad + sd * k - wd; if (Math.abs(px * o.cs + pd * o.sn) < o.hx + 0.5 && Math.abs(-px * o.sn + pd * o.cs) < o.hd + 0.5) return true; } continue; }
        if (o.t !== TREE && !(end && o.t === 3)) continue; if (ox > 14 || ox < -14 || od > 14 || od < -14) continue;
        const thick = !end && (o.up || 0) < y - o.y + 1.2, R = end ? (o.t === TREE ? 1.25 * o.s : 3.6) : thick ? Math.min(2.2, (o.w || 1) * 0.55) : o.r + 0.3, Rc = end ? (o.t === TREE ? 2.1 * o.s : 4.6) : thick ? Math.min(3, (o.w || 1) * 0.8) : o.r + 0.6;
        if (ox * ox + od * od < Rc * Rc) return true;
        const k = clamp((ox * sx + od * sd) / sl, 0, 0.86), px = ox - sx * k, pd = od - sd * k; if (px * px + pd * pd < R * R) return true;
      }
      return false;
    };
    let boxed = false;
    if (blockedAt(orbit + c.swing)) { boxed = true; for (const s of CAM_SWING) if (!blockedAt(orbit + s)) { c.swing = s; boxed = false; break; } } else if (c.swing && !blockedAt(orbit)) c.swing = 0;
    this._boxed = boxed;
  }

  _frame(now) {
    requestAnimationFrame((n) => this._frame(n));
    const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000)); if (pace((now - this.last) / 1000)) this._resize(); this.last = now;
    if (this.paused || this.ui.screenName === "atlas") { if (this.ui.screenName === "atlas") this.atlas.draw(dt); this.tape.render(this.scene, this.camera, this.t); return; }
    this.t += dt; const st = this.st, W = this.world, run = this.run, end = this.endless_;
    const styling = this.state === "run" && !st.grounded && st.crash <= 0 && st.grab && st.bone > 0.35 && st.alt > 1.1;
    this.slow += ((styling ? 0.55 : 1) - this.slow) * Math.min(1, dt * (styling ? 6 : 10)); let sdt = dt * this.slow; if (this.hitstop > 0) { this.hitstop -= dt; sdt = dt * 0.06; }
    if (this.state === "run" || this.state === "title") {
      if (this.attract || this.botRun) { if (end) this._botEndless(); else this._botRide(); }
      const n = Math.max(1, Math.ceil(sdt / (1 / 120))), h = sdt / n;
      for (let i = 0; i < n && (this.state === "run" || this.state === "title"); i++) { this._step(h); this.pressed = {}; this.acts = {}; }
    } else if (this.state === "over") { this.overT += dt; if (end) run.avD += 26 * dt * Math.max(0, 1 - this.overT * 0.6); else if (st.grounded) { st.v = Math.max(0, st.v - 4 * dt); } }
    this.pressed = {}; this.acts = {};
    if (this.state === "run") this._extras(dt, sdt);
    if (this.link.comp) { this.ui.leg = this.link.clock; if (this.state === "run" && this.link.tick(dt) && (st.grounded || this.link.t > LEG + 3)) this._legOver(); }
    if (this.mode === "island") { W.rv = st.crash > 0 ? 0 : st.v; W.rp = st.ph; } if (end) W.update(st.d, 1); else W.update(st.x, st.d, this.st.v > 20 ? 4.5 : 3, this.t, dt);

    const groundY = W.heightAt(st.x, st.d), sn = Math.sin(st.ph), cs = Math.cos(st.ph); st.nE = (W.heightAt(st.x + 1, st.d) - W.heightAt(st.x - 1, st.d)) / 2; st.nN = (W.heightAt(st.x, st.d + 1) - W.heightAt(st.x, st.d - 1)) / 2;
    if (W.ry !== undefined && st.grounded) { W.heightAt(st.x, st.d); if (W.on) { st.nE = st.slope * sn; st.nN = st.slope * cs; } }
    this.rider.pose(st, sdt, groundY, st.grounded ? Math.atan(st.slope) : 0);
    this._dirt(sdt, sn, cs); this.spray.update(sdt); this.dust.update(sdt, 0.8);
    this.trail.add(st.x, groundY, -st.d, sn, -cs, st.grounded && st.crash <= 0 && !st.pv, 0.045 + Math.abs(st.skid || 0) * 0.07 + (this.moto ? 0.03 : 0));
    this._camera(dt); this._present(dt, sdt);
    this.tape.render(this.scene, this.camera, this.t);
  }
  /* what the back wheel throws */
  _dirt(dt, sn, cs) {
    const st = this.st, run = this.run; if (!st.grounded || st.crash > 0 || st.rail || dt < 0.002) return;
    const dusty = !st.pv && !run.rain, hard = Math.abs(st.skid) + (this.moto && st.pedal ? 0.55 * clamp(1.3 - st.v / 24, 0.15, 1) : 0) + st.wash * 0.6 + (st.lay > 0.5 ? 0.25 : 0), x = st.x - sn * 0.8, d = st.d - cs * 0.8;
    if (!st.pv && hard > 0.12 && st.v > 2) { const side = -Math.sign(st.steer || 0); this.spray.emit(x, st.y + 0.05, -d, -sn * 4 + cs * side * 3 * Math.abs(st.skid), 2.2 + hard, cs * 4 + sn * side * 3 * Math.abs(st.skid), (hard * 3 + Math.random()) | 0, 2.6, 0.45); }
    if (st.pv && Math.abs(st.skid) > 0.5) this.dust.emit(x, st.y + 0.1, -d, 0, 0.6, 0, Math.random() < 0.5 ? 1 : 0, 0.6, 0.6, 1);
    if (dusty && (st.kind === "main" || st.kind === "track" || st.kind === "alley") && st.v > 8) this.dust.emit(x, st.y + 0.2, -d, sn * st.v * 0.25, 0.8, -cs * st.v * 0.25, Math.random() < (st.v / 30) * (this.moto ? 1.6 : 0.6) ? 1 : 0, 1.4, 1.6 + st.v * 0.05);
  }
}

Object.assign(Game.prototype, BikeDares, RideMode, EndlessMode, ModeMode);
Object.defineProperties(Game.prototype, Object.getOwnPropertyDescriptors(ShoreMode));
window.__ww = new Game();
window.__ww.pad = new Pad(window.__ww, { kind: "bike" });
window.__ww.extras = new Extras(THREE, window.__ww, "bike");
