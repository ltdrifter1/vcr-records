/* WHITEOUT — a downhill arcade snowboarding game for Club Copy.
   One endless mountain. Tricks bank on a clean landing, the chain climbs
   while you keep moving, and a slide follows you down: it gets faster the
   longer you last, so every run ends, and the only question is the score.
   The other two modes ride the real Mount Cain: see cain.js and tour.js. */
import * as THREE from "../vendor/three.module.min.js";
import { CainWorld } from "./cain.js";
import { CainMode } from "./tour.js";
import { DareMode, COMBO_T } from "./dares.js";
import { CrewMode } from "./crew.js";
import { World, OB, ZONE_NAMES, PAL, SLOPE } from "./world.js";
import { Rider, GRABS } from "./rider.js";
import { Tape, Backdrop, Snowfall, Spray, Trail, Slide } from "./fx.js";
import { Sfx } from "./sfx.js";
import { Music } from "./music.js";
import { Link, LEG } from "../play/link.js";
import { Pad } from "../play/pad.js";
import { Extras } from "../play/extras.js";
import { dpr as density, pace } from "../play/pace.js";
import { UI, Store, fmt } from "./ui.js";

const PI = Math.PI, TAU = PI * 2;
const GRAV = 21; // floaty on purpose
const JUMP_V = 7.2;
const G_SLOPE = 15;
const V_CRUISE = 23; // m/s riding straight, untucked, at the top of the mountain
const KD = (G_SLOPE * SLOPE - 0.4) / (V_CRUISE * V_CRUISE);
const TUCK_DRAG = 0.62;
const STICK = 3.2; // how hard the snow holds the board down over small bumps
const SPIN_V = 9.5, FLIP_V = 7.3; // rad/s, once wound up
const CORK_V = 1.45, CORK_TIP = 1.95; // dips per second, and how far past sideways one goes
const CORKS = ["", "CORK", "DOUBLE CORK", "TRIPLE CORK", "QUAD CORK"], TIMES = ["", "", "DOUBLE ", "TRIPLE "];
const TWEAK_T = 0.45, BONE_T = 0.85, BUTTER_V = 5.4;
const MAX_GAP = 200;
const EASY = ["indy", "method", "melon", "stale", "tail", "nose", "japan"]; // what X picks for you

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const angDiff = (a, b) => { let d = a - b; while (d > PI) d -= TAU; while (d < -PI) d += TAU; return d; };
const approach = (v, target, step) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));

const KEYMAP = {
  KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down",
  Space: "jump", KeyZ: "grab", KeyX: "spin", KeyJ: "spin", KeyC: "flip", ShiftLeft: "tuck", ShiftRight: "tuck",
};

const MODES = ["day", "tour", "abel", "endless"];
const CAM_SWING = [0, 0.5, -0.5, 1.0, -1.0, 1.5, -1.5];

class Game {
  constructor() {
    this.store = new Store();
    this.link = new Link("snow", { pause: () => this.pause(true), song: () => this.music.song(), vol: () => ({ m: this.store.data.music / 10, s: this.store.data.sfx / 10 }) });
    const was = this.link.carry; if (was && was.v) { this.store.data.music = Math.round(was.v.m * 10); this.store.data.sfx = Math.round(was.v.s * 10); this.store.save(); }
    this.ui = new UI(this.store);
    const canvas = document.getElementById("view");
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    } catch (e) {
      this.ui.noGL();
      return;
    }
    const r = this.renderer;
    r.setClearColor(PAL.fog, 1);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(PAL.fog.clone(), 70, 300);
    this.fogBase = PAL.fog.clone();
    this.fogWhite = new THREE.Color(0xe6ebec);
    this.camera = new THREE.PerspectiveCamera(66, 16 / 9, 0.5, 2400);
    const hemi = new THREE.HemisphereLight(0xe3eaee, 0x7d8d90, 2.75), sun = new THREE.DirectionalLight(0xfff0d8, 1.9);
    this.lights = [hemi, sun];
    this.scene.add(hemi);
    sun.position.set(-0.7, 1, 0.45);
    this.scene.add(sun);

    this.backdrop = new Backdrop(this.scene);
    this.endless = this.world = new World(this.scene);
    this.cainW = this.ui.W = new CainWorld(this.scene);
    this.trailE = this.trail = new Trail(this.scene);
    this.trailC = new Trail(this.scene, 1500);
    this.trailC.gap = 1.3; this.trailC.k = 0.8; this.trailC.c.set(0x8199a8); // a trench, not a scratch
    this.rider = new Rider(this.scene);
    this.spray = new Spray(this.scene);
    this.pow = new Spray(this.scene, 2200, 0xd0dde4, "4.0");
    this.snow = new Snowfall(this.scene);
    this.storm = new Snowfall(this.scene, 1500);
    this.slide = new Slide(this.scene);
    this.tape = new Tape(r);

    this.sfx = new Sfx();
    this.sfx.vol = this.store.data.sfx / 10;
    this.music = new Music(); if (was && was.id) this.music.carry = was;
    this.music.setVolume(this.store.data.music / 10);
    this.music.on((m) => this.ui.music(m));
    this.ui.music(this.music);

    this.keys = {};
    this.pressed = {};
    this.acts = {};
    this.t = 0;
    this.cam = { yaw: 0, y: 0, fov: 66, airB: 0, side: 1, shake: 0, fish: 0.1, push: 0, swing: 0, lift: 0, sty: 0 };
    this._near = [];
    this._bv = new THREE.Vector3();
    this.slow = 1; this.hitstop = 0;
    this._nearCam = [];
    this._near2 = [];
    this.paused = false;
    this.params = new URLSearchParams(location.search);
    this.botRun = this.params.has("bot");

    this.pick = MODES.includes(this.params.get("mode")) ? this.params.get("mode") : MODES.includes(this.store.data.mode) ? this.store.data.mode : "day";
    this.mode = "endless"; this.cain = false;
    this._bind();
    this._crewInit();
    this._resize();
    this.ui.pick(this.pick);
    this.toTitle();
    this._loadCain();
    this.last = performance.now();
    const ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    ready.then(() => { this.ui.screen("title"); if (this.crew.invite) this._crewOpen(); else if (this.link.direct) this.startRun(); });
    requestAnimationFrame((n) => this._frame(n));
  }

  /* --- input ----------------------------------------------------------------- */
  _bind() {
    const ui = this.ui.el;
    window.addEventListener("resize", () => this._resize());
    window.addEventListener("keydown", (e) => this._keydown(e));
    window.addEventListener("keyup", (e) => { const k = KEYMAP[e.code]; if (k) this.keys[k] = false; });
    window.addEventListener("blur", () => { this.keys = {}; });
    document.addEventListener("visibilitychange", () => { if (document.hidden && this.state === "run") this.pause(true); });
    window.addEventListener("pointerdown", () => this._gesture(), { passive: true });
    for (const b of ui.modes.children) {
      b.addEventListener("click", () => { this.setPick(b.dataset.mode); this.startRun(); });
      b.addEventListener("pointerenter", () => { if (this.state === "title" && this.pick !== b.dataset.mode) this.setPick(b.dataset.mode); });
      b.addEventListener("focus", () => { if (this.pick !== b.dataset.mode) this.setPick(b.dataset.mode); });
    }
    for (const b of document.querySelectorAll(".bookbtn")) b.addEventListener("click", () => { this.ui.book(this.ui.screenName !== "book"); b.blur(); this.sfx.ui(); });
    ui.btnMenu.addEventListener("click", () => this.toTitle());
    ui.btnQuit.addEventListener("click", () => this.toTitle());
    ui.btnRetry.addEventListener("click", () => this.startRun());
    ui.btnResume.addEventListener("click", () => this.pause(false));
    ui.dkPlay.addEventListener("click", () => { this._gesture(); if (!this._justWoke()) this.music.toggle(); this.sfx.ui(); });
    ui.dkSkip.addEventListener("click", () => { this._gesture(); if (!this._justWoke()) this.music.skip(); this.sfx.ui(); });
    ui.dkMusic.addEventListener("input", () => { const v = +ui.dkMusic.value; this.store.data.music = v; this.store.save(); this.music.setVolume(v / 10); });
    ui.dkSfx.addEventListener("input", () => { const v = +ui.dkSfx.value; this.store.data.sfx = v; this.store.save(); this.sfx.setVolume(v / 10); this.sfx.blip(4); });
  }
  /* First touch of any key or button: browsers only allow sound after it. */
  _gesture() {
    this.sfx.unlock();
    if (!this.music.want || this.music.status === "blocked") { this.music.start(); this._musicAt = performance.now(); }
  }
  /* True when this same press is what just started the music. */
  _justWoke() { return performance.now() - (this._musicAt || -1e9) < 600; }
  _keydown(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const inField = e.target && e.target.tagName === "INPUT";
    this._gesture();
    if (this._crewKey(e)) return;
    if (e.code === "KeyW" || e.code === "ArrowUp") { if (!e.repeat) this.crew.upAt = performance.now(); }
    const k = KEYMAP[e.code];
    if (k) {
      if (inField && this.state !== "run" && e.code.startsWith("Arrow")) return; // let the volume sliders work
      e.preventDefault();
      if (!e.repeat) { this.keys[k] = true; this.pressed[k] = true; }
    }
    if (e.repeat) return;
    if (this.ui.screenName === "book" && e.code !== "KeyL" && e.code !== "KeyM" && e.code !== "KeyN") { this.ui.book(false); this.sfx.ui(); this.pressed = {}; if (e.code !== "KeyR") return; }
    if (this.state === "title" && (k === "up" || k === "down" || k === "left" || k === "right")) {
      // the crew button is the row under the two rows of mountains
      const i = MODES.indexOf(this.pick), b = this.ui.el.btnCrew, on = document.activeElement === b;
      if (!on && ((k === "down" && i > 1) || (k === "up" && i < 2))) b.focus();
      else { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); this.setPick(MODES[on ? (k === "up" ? 2 + (i % 2) : i % 2) : (i + { up: 2, down: 2, left: 3, right: 1 }[k]) % 4]); }
      this.sfx.ui();
    }
    switch (e.code) {
      case "KeyR": if (!this._comp()) this.startRun(); break;
      case "KeyG": if (this.state === "run" && !this.paused) this._regroup(); break;
      case "KeyV": if (this.state === "title") this._nextLook(1); break;
      case "Digit5": if (this.state === "title") { e.preventDefault(); this._crewOpen(); } break;
      case "KeyB": this.acts.beacon = true; break;
      case "KeyE": this.acts.lift = true; break;
      case "KeyT": this.acts.split = true; break;
      case "KeyL": if (this.state !== "run" || this.paused) { this.ui.book(this.ui.screenName !== "book"); this.sfx.ui(); } break;
      case "Digit1": case "Digit2": case "Digit3": case "Digit4": if (this.state === "title") this.setPick(MODES[+e.code.slice(5) - 1]); else if (this.state === "run" && !this.paused) this._crewSay(+e.code.slice(5) - 1); break;
      case "KeyQ": if (this.paused || (this.state === "over" && this.overT > 0.6)) this.toTitle(); break;
      case "Enter": case "NumpadEnter":
        if (e.target && e.target.tagName === "BUTTON") break; // the button's own click handles it
        if (this.paused) this.pause(false);
        else if (this.state === "title" || (this.state === "over" && this.overT > 0.6)) this.startRun();
        break;
      case "Space":
        if (this.paused) this.pause(false);
        else if (this.state === "title" || (this.state === "over" && this.overT > 0.6)) this.startRun();
        break;
      case "Escape": case "KeyP":
        if (this.state === "run") this.pause(!this.paused);
        break;
      case "KeyM": if (!this._justWoke()) this.music.toggle(); break;
      case "KeyN": if (!this._justWoke()) this.music.skip(); break;
    }
  }
  _resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const dpr = density();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    const px = this.tape.resize(Math.round(w * dpr), Math.round(h * dpr));
    this.ui.setPx(px / dpr);
    // point sprites are sized against the canvas, but drawn into the small target
    const k = this.tape.rt.height / h;
    this.spray.points.material.size = 0.3 * k;
    this.pow.points.material.size = 0.36 * k;
    this.snow.points.material.size = this.storm.points.material.size = 1.5 / dpr;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /* --- run lifecycle ------------------------------------------------------- */
  _newRider() {
    return {
      x: 0, d: 0, y: 0, th: 0, ph: 0, v: 8, vy: 0, vyS: -2.4, grounded: true, air: 0, alt: 0, steer: 0, tuck: false, slope: -SLOPE,
      spin: 0, flip: 0, spinDir: 1, flipDir: 1, rot: null, grab: false, grabType: "indy", grabT: 0, grabs: {}, tickN: 0,
      crash: 0, invuln: 0, squash: 0, sw: false, pre: 0, popK: 0, cv: 0, cvSide: 0, pump: 0, rail: null, railCd: 0, jumpBuf: 0, didJump: false,
      bone: 0, boneLvl: 0, grabHold: {}, shifty: 0, shiftyT: 0, swTake: false,
      w: 0, fw: 0, spinTo: 0, flipTo: 0, cork: 0, corkN: 0, tip: 0, tipDir: 1, load: 0, sketch: 0,
      butter: null, bspin: 0, bdir: 1, butterT: 0, bsettle: false, bn: 0, bang: 0, lay: 0, layT: 0, hardSide: 0, hardT: -9, slashCd: 0,
      stand: 0, standT: 0, upT: 0, dnT: 0, noU: false, noD: false, saved: false,
    };
  }
  _newRun() {
    return { score: 0, chain: 0, comboT: 0, comboTotal: 0, bestCombo: 0, bestTrick: null, time: 0, avD: -130, topV: 0, heat: 0, hot: false, dare: null, dareN: 0, buzz: 0, crashes: 0, lastSec: -1, warned: false, seen: {} };
  }
  _loadCain() {
    return this.cainW.load().then(() => { if (this.state === "title" && this.pick !== "endless" && !this.cain) this.toTitle(); }).catch(() => { this.cainErr = true; });
  }
  setPick(m) {
    this.pick = m;
    this.store.data.mode = m; this.store.save();
    this.ui.pick(m);
    if (this.state === "title" && (m === "endless") === this.cain) this.toTitle();
  }
  /* Swap mountains. */
  _setMode(mode) {
    this.mode = mode;
    const c = (this.cain = mode !== "endless");
    this.world = c ? this.cainW : this.endless;
    this.trail = c ? this.trailC : this.trailE;
    this.endless.group.visible = !c; this.cainW.group.visible = c;
    this.trailE.mesh.visible = !c; this.trailC.mesh.visible = c;
    this.snow.points.visible = !c; this.storm.points.visible = c; this.pow.points.visible = c;
    this.backdrop.rings.visible = !c;
    this.backdrop.sky.material.color.setScalar(c ? 1.4 : 1); // storm light: bright and flat
    this.camera.far = c ? 9000 : 2400; this.camera.updateProjectionMatrix();
    this.white = 0;
    this.lights[0].intensity = 2.75; this.lights[1].intensity = 1.9;
    this.ui.mode(mode);
  }
  _spawn(seed) {
    this.st = this._newRider();
    this.run = this._newRun();
    this.bubs = []; this.ui.dare(null);
    this.cam.airB = 0; this.cam.push = 0; this.cam.swing = 0; this.cam.lift = 0;
    this.acts = {};
    this.world.reset(seed);
    if (this.cain) {
      this._cainStart(this.attract);
      this.world.update(this.st.x, this.st.d, 12, 0);
    } else {
      this.rider.gear(false, "ride");
      this.world.update(0, 99);
      this.st.y = this.world.heightAt(0, 0);
      this.cam.y = this.st.y; this.cam.yaw = 0;
    }
    this.trail.clear();
    this.spray.clear();
    this.ui.clearHud();
    this.paused = false;
    this.pressed = {};
    this.keys.jump = false; // the key that started the run is not a jump
    this.slow = 1; this.hitstop = 0;
  }
  toTitle() {
    if (this.link.comp && !this.link.over && this.state === "run") return this.link.to("/play");
    this.state = "title"; this.crew.hold = false;
    this.attract = true;
    clearTimeout(this._overTimer);
    this.keys = {};
    this.rider.show(true);
    this._setMode(this.cainW.ready ? this.pick : "endless");
    this._spawn((Math.random() * 2147483647) | 0);
    this.st.invuln = 1e9;
    if (!this.cain) { this.st.d = 30; this.st.y = this.world.heightAt(0, 30); }
    this.slide.mesh.visible = false;
    if (this.crew.net.in) this._crewOpen();
    else if (this.ui.screenName !== "boot" && this.ui.screenName !== "crew") this.ui.screen("title");
  }
  startRun() {
    if (!this.renderer) return;
    this._gesture();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    const mode = this._crewMode() || (this.state === "title" ? this.pick : this.mode), crew = !!this._crewMode();
    if (mode !== "endless" && !this.cainW.ready) {
      // still fetching the mountain: go the moment it lands
      if (this._waiting) return;
      this._waiting = true; this.ui.wait(true);
      this._loadCain().then(() => { this._waiting = false; this.ui.wait(false); if (this.cainW.ready) this.startRun(); else this.ui.wait(false, "COULD NOT LOAD MT CAIN. TRY AGAIN"); });
      return;
    }
    clearTimeout(this._overTimer);
    if (this.attract) this.keys = {}; // the title's autopilot lets go of the controls
    this._setMode(mode);
    this.state = "run";
    this.attract = false;
    const seed = crew ? this.crew.game.seed : this.link.comp ? this.link.comp.seed : this.params.has("seed") ? +this.params.get("seed") : (Math.random() * 2147483647) | 0;
    this._spawn(seed);
    this.slide.mesh.visible = !this.cain;
    this.rider.show(true);
    this.ui.screen("hud");
    this.ui.ticker();
    this.ui.pop({ tour: "WEST BOWL", abel: "MOUNT ABEL" }[mode] || "DROP IN", "", { day: "STORM DAY.  10:00 AM", tour: "BEACON ON.  DUCK THE ROPE.  HOME BY DARK", abel: "BEACON ON.  EAST ROPE.  HOME BY DARK" }[mode] || "", "perfect");
    this.ui.flash(0.5, 260);
    this.sfx.start();
    if (crew) this._crewSpawn();
  }
  pause(on) {
    if (this.state !== "run") return;
    this.paused = on;
    this.keys = {};
    this.ui.behind = null;
    this.ui.screen(on ? "pause" : "hud");
    this.sfx.ui();
  }
  /* two minutes are up: over to the board */
  _legOver() {
    if (this.state !== "run") return; this._endChain(false); if (this.run.att) this._tally();
    this.state = "over"; this.overT = 0; this.result = { mode: this.mode, good: true }; this.store.save(); this.ui.ff(false); this.ui.clearHud(); this.ui.flash(0.5, 400); this.sfx.best(); this.link.done(this.run.score);
  }
  buried() {
    const run = this.run, st = this.st;
    if (this.state !== "run") return;
    if (this.link.comp) return this._legOver();
    this._endChain(false);
    this.state = "over";
    this.overT = 0;
    this.result = {
      score: Math.round(run.score), combo: Math.round(run.bestCombo), dist: Math.max(0, st.d), time: run.time,
      trick: run.bestTrick, topKmh: run.topV * 3.6,
    };
    this.result.was = this.store.of(this.mode).best; this.result.wasD = this.store.of(this.mode).bestDist;
    this.rec = this.store.record(this.result);
    this.sfx.buried();
    this.ui.flash(1, 1100);
    this.ui.clearHud();
    this.rider.show(false);
    this.cam.shake = 1;
    clearTimeout(this._overTimer);
    if (this._comp()) return this._crewDone({ t: run.time, s: run.score });
    this._overTimer = setTimeout(() => {
      if (this.state !== "over") return;
      this.ui.over(this.result, this.rec);
      if (this.rec.isBest) this.sfx.best();
    }, 600);
  }

  /* --- scoring ------------------------------------------------------------- */
  _award(label, pts, o = {}) {
    if (this.attract) return 0;
    const run = this.run;
    const mult = o.link ? Math.min(25, Math.max(1, run.chain)) : Math.min(25, run.chain + 1);
    const banked = Math.round(pts * (o.dare ? 1 : mult) * (run.hot ? 2 : 1) * (run.buzz ? 1 + 0.15 * Math.min(4, run.buzz) : 1));
    run.score += banked;
    if ((o.dare || run.rvLine) && run.att) run.att.s0 += banked; // dares and the RV park do not count toward a run's medal
    if (!o.link || run.chain > 0) { run.comboTotal += banked; run.comboT = COMBO_T; }
    if (!o.link) run.chain += 1;
    if (o.trick && (!run.bestTrick || banked > run.bestTrick.pts)) run.bestTrick = { name: label, pts: banked };
    if (o.small) {
      this.ui.toast(label, "+" + fmt(banked));
      this.sfx.blip(run.chain);
    } else {
      const note = [o.quality, mult > 1 && !o.dare ? fmt(pts) + " X" + mult : ""].filter(Boolean).join("  ");
      this.ui[o.dare || (o.link && !o.trick) ? "popNext" : "pop"](label, fmt(banked), note, (o.kind || "") + (banked >= 5000 ? " big" : ""));
      this.sfx.bank(mult, banked >= 3000);
    }
    if (o.trick) this._crewTrick(label, banked);
    if (o.trick) this._heat(0.07 + Math.min(0.22, pts / 7000));
    if (!o.dare) this._dareCheck(label);
    return banked;
  }
  /* Style is variety: a trick is worth most the first time, and a played-out one
     stops growing the multiplier. */
  _fresh(label) {
    const seen = this.run.seen, key = label.replace(/^(BIG|HUGE) /, "");
    const n = seen[key] || 0;
    seen[key] = n + 1;
    return n === 0 ? { k: 1.25, note: "FRESH", link: false } : n === 1 ? { k: 1, note: "", link: false } : n === 2 ? { k: 0.8, note: "", link: false } : { k: 0.6, note: "PLAYED OUT", link: true };
  }
  _endChain(lost) {
    const run = this.run;
    if (run.comboTotal > run.bestCombo) run.bestCombo = run.comboTotal;
    if (!lost && run.chain >= 3) this.ui.toast("COMBO X" + run.chain, fmt(run.comboTotal));
    run.chain = 0; run.comboT = 0; run.comboTotal = 0;
  }
  /* What the current air is worth so far. */
  _airWorth(st, final) {
    const names = [];
    let pts = 0;
    const nFlip = Math.round(Math.abs(st.flip) / TAU), nSpin = Math.round(Math.abs(st.spin) / PI), nCork = Math.min(4, Math.round(st.cork));
    // regular, turning left opens the chest downhill: frontside. Switch frontside is a cab.
    const sw = st.swTake, fs = st.spin > 0 === sw, way = sw ? (fs ? "CAB" : "SWITCH BS") : fs ? "FS" : "BS", deg = nSpin * 180;
    if (nFlip) {
      const x = TIMES[nFlip] ?? nFlip + "X ", back = st.flip < 0;
      names.push(nSpin ? [way, x + (back ? "RODEO" : "MISTY"), deg].join(" ") : (sw ? "SWITCH " : "") + x + (back ? "WILDCAT" : "TAMEDOG"));
      pts += 350 * nFlip * (nFlip + 1);
    } else if (nSpin) names.push([way, CORKS[nCork], deg].filter(Boolean).join(" "));
    if (nSpin) pts += 50 * nSpin * (nSpin + 1) + 320 * nCork * (nCork + 1);
    if (st.shiftyT >= 0.3) { names.push("SHIFTY"); pts += 120 + 200 * Math.min(1.2, st.shiftyT); }
    const live = st.grab && !final ? st.grabType : "";
    const grab = (k, t) => {
      const hold = Math.max(st.grabHold[k] || 0, k === live ? st.grabT : 0);
      names.push((hold >= BONE_T ? "BONED " : hold >= TWEAK_T ? "TWEAKED " : "") + GRABS[k].name);
      pts += GRABS[k].pts + 380 * t + (hold >= BONE_T ? 450 : hold >= TWEAK_T ? 160 : 0);
    };
    for (const k in st.grabs) grab(k, st.grabs[k] + (k === live ? st.grabT : 0));
    if (live && !(live in st.grabs)) grab(live, st.grabT);
    if (sw && (nFlip || nSpin)) pts *= 1.2;
    let airPts = 0;
    if (st.air >= 0.9) airPts = Math.round((90 * st.air * st.air) / 10) * 10;
    return { names, pts: Math.round(pts / 10) * 10, airPts, nFlip, nSpin, nCork };
  }

  /* --- physics --------------------------------------------------------------- */
  _step(h) {
    if (this.crew.hold && !this.attract) return; // on the line, waiting for go
    if (this.cain) return this._stepCain(h);
    const st = this.st, W = this.world, run = this.run, K = this.keys, P = this.pressed;
    if (!this.attract) {
      run.time += h;
      // the slide: slow at first, faster the longer you last
      if (run.time > 2.5) run.avD += V_CRUISE * W.speedScale(Math.max(0, run.avD)) * (0.8 + 0.0034 * run.time) * h;
      if (st.d - run.avD > MAX_GAP) run.avD = st.d - MAX_GAP;
      if (st.d - run.avD < 1.5) return this.buried();
    }
    if (st.crash > 0) return this._stepCrash(h);
    st.invuln = Math.max(0, st.invuln - h);
    st.squash = Math.max(0, st.squash - h * 3.2);
    this._charge(h);

    const raw = (K.right ? 1 : 0) - (K.left ? 1 : 0);
    st.steer += (raw - st.steer) * Math.min(1, h * (raw === 0 ? 11 : 17));
    const m = W.speedScale(st.d);
    const d0 = st.d;

    if (st.grounded) {
      const drag = this._stance(h, false);
      const sn = Math.sin(st.ph), cs = Math.cos(st.ph);
      const gx = (W.heightAt(st.x + 1.2, st.d) - W.heightAt(st.x - 1.2, st.d)) / 2.4;
      const ga = (W.heightAt(st.x + sn * 1.2, st.d + cs * 1.2) - W.heightAt(st.x - sn * 1.2, st.d - cs * 1.2)) / 2.4;
      st.slope = ga;
      const vf = Math.min(1, st.v / (V_CRUISE * m));
      this._groundStyle(h, vf, st.v / (V_CRUISE * m));
      const rate = (2.8 - 0.95 * vf) * (st.tuck ? 0.62 : 1) * (st.butter ? 0.45 : 1);
      st.th += st.steer * rate * h;
      st.th += clamp(-gx * 1.7, -1.3, 1.3) * h; // banks turn you back downhill
      st.th -= st.th * 0.45 * h * (1 - Math.abs(st.steer)); // and the fall line pulls gently
      st.th = clamp(st.th, -1.28, 1.28);
      const slip = this._edge(h, vf);

      let acc = G_SLOPE * m * -ga - (KD / m) * st.v * st.v * (st.tuck ? TUCK_DRAG : drag) - 0.4 - 1.1 * slip * Math.abs(st.steer) * rate * (st.v / 20);
      if (st.v < 10) acc += 10 - st.v;
      if (st.v > 7) acc -= this._scrub();
      if (st.butter) acc -= 1.2;
      st.v = Math.max(4.5, st.v + acc * h);

      const nx = st.x + sn * st.v * h, nd = st.d + cs * st.v * h;
      const gh = W.heightAt(nx, nd);
      const vyG = (gh - st.y) / h;
      if (st.jumpBuf > 0) {
        st.jumpBuf = 0;
        st.vy = Math.max(st.vyS, Math.min(vyG, st.vyS + 6), -12) + JUMP_V * st.popK;
        st.y = Math.max(gh, st.y + st.vy * h);
        this._takeoff(true);
      } else if (st.vyS - GRAV * h - vyG > STICK) {
        st.vy = st.vyS - GRAV * h;
        st.y = Math.max(gh, st.y + st.vy * h);
        this._takeoff(false);
        this._lipPop(JUMP_V);
      } else {
        st.y = gh;
        st.load += (clamp((vyG - st.vyS) * 0.5, -1, 1) - st.load) * Math.min(1, h * 16);
        st.vyS += (vyG - st.vyS) * 0.45;
      }
      st.x = nx; st.d = nd;
      st.alt = st.y - gh;
    } else {
      this._airStep(h);
    }
    if (st.crash > 0) return;
    if (this.attract) return;

    // distance pays, speed pays double
    const fast = st.v > 0.93 * V_CRUISE * m;
    run.score += (st.d - d0) * (fast ? 2 : 1);
    if (st.v > run.topV) run.topV = st.v;
    if (st.grounded && run.chain > 0 && !st.butter) {
      run.comboT -= h;
      if (run.comboT <= 0) this._endChain(false);
    }
    this._collide();
    this._zones();
  }

  /* The board goes where it is pointed once the edge bites. Throw it in fast and it slides first,
     and a slide costs speed; hold the arc and it locks in and carries. Gives back what the turn costs. */
  _edge(h, vf) {
    const st = this.st, on = Math.abs(st.steer), bite = Math.min(1, st.cv / 0.42);
    st.ph += angDiff(st.th, st.ph) * Math.min(1, h * (12 - 5.5 * vf * on * (1 - bite)));
    st.bite = on > 0.62 ? bite : 0;
    return 1.45 - 0.95 * bite;
  }
  _rush(dt, k) {
    const to = this.state === "run" && !this.paused && this.st.crash <= 0 ? clamp((k - 0.62) / 0.6, 0, 1) * (this.st.grounded ? 1 : 0.55) + (this.st.tuck && k > 0.5 ? 0.18 : 0) : 0, u = this.tape.u.uRush;
    u.value += (to - u.value) * Math.min(1, dt * 4);
  }
  /* Get low and it runs; stand up into the wind and it slows, gently first, then an edge goes in.
     Gives back what the air costs you. */
  _stance(h, push) {
    const st = this.st, K = this.keys, low = !st.butter && (K.tuck || (K.up && !push)), tall = K.down && !low && !st.duck && !st.butter;
    st.tuck = low;
    st.upT = K.up ? st.upT + h : 0; st.dnT = K.down ? st.dnT + h : 0;
    st.standT = tall ? st.standT + h : 0;
    st.stand += ((tall ? 1 : 0) - st.stand) * Math.min(1, h * 9);
    return low ? 0.55 : 1 + 1.1 * st.stand;
  }
  _scrub() { const st = this.st; return st.standT > 0 ? 3.5 + 11 * Math.min(1, Math.max(0, st.standT - 0.25) / 0.5) : 0; }

  /* Hold jump to sink into it, let go to pop. A tap still ollies. Ride off a lip with it
     loaded and it goes by itself; let go right on the lip yourself and it goes higher. */
  _charge(h) {
    const st = this.st, K = this.keys, P = this.pressed;
    st.jumpBuf -= h;
    st.pump = Math.max(0, st.pump - h * 2.6);
    if (!st.grounded) { if (P.jump) { st.jumpBuf = 0.13; st.popK = 0.95; } st.pre = 0; return; }
    if (P.jump || (K.jump && !st.pre)) st.pre = Math.max(st.pre, st.tuck ? 0.5 : 0.2);
    if (!st.pre) return;
    if (K.jump) { st.pre = Math.min(1, st.pre + h / 0.5); return; }
    st.popK = 0.88 + 0.44 * st.pre + (this.run.hot ? 0.1 : 0) + (this.run.loose > 0 ? 0.12 : 0);
    const W = this.world, e = 3.2, sn = Math.sin(st.ph), cs = Math.cos(st.ph);
    const lip = st.v > 9 && W.heightAt(st.x + sn * e, st.d + cs * e) < st.y + (st.vyS / st.v) * e - 0.3;
    if (lip && st.pre > 0.45) { st.popK += 0.16; if (!this.attract) { this.ui.toast("PERFECT POP", ""); this.sfx.tick(9); } }
    st.pre = 0; st.jumpBuf = 0.13;
  }
  _lipPop(v) {
    const st = this.st;
    if (!st.pre) return;
    st.vy += v * (0.78 + 0.4 * st.pre); st.didJump = true; st.pre = 0; st.jumpBuf = 0;
    this.sfx.jump();
  }

  /* Butters, laid-out carves and slashes: the same moves on every mountain. */
  _groundStyle(h, vf, vr) {
    const st = this.st, run = this.run, K = this.keys, P = this.pressed;
    st.bang = Math.max(0, st.bang - h * 1.5);
    st.sketch = Math.max(0, st.sketch - h * 1.5);
    st.slashCd -= h;
    // butters: hold spin on the snow to press the board and come round on it
    if (P.spin && !st.butter && !st.bsettle && st.v > 7) {
      st.butter = K.down ? "tail" : "nose"; st.bspin = 0; st.butterT = 0;
      st.bdir = K.left ? -1 : K.right ? 1 : st.bdir;
      this.sfx.whoosh();
    }
    if (st.butter) {
      if (!K.spin) this._butterEnd(false);
      else { st.butterT += h; st.bspin += st.bdir * BUTTER_V * h; st.tuck = false; }
    } else if (st.bsettle) {
      const to = Math.sign(st.bspin) * st.bn * PI;
      st.bspin = approach(st.bspin, to, 11 * h);
      if (st.bspin === to) { if (st.bn % 2) st.sw = !st.sw; st.bspin = 0; st.bsettle = false; }
    }
    // hold an edge and it loads up like a spring: come off it and it throws you into the next one
    const es = Math.abs(st.steer) > 0.62 && !st.butter && !st.tuck ? Math.sign(st.steer) : 0;
    if (es && es === st.cvSide) st.cv = Math.min(1.1, st.cv + h * (0.6 + 0.6 * vf));
    else {
      if (st.cvSide && st.cv > 0.32 && vf > 0.35) {
        st.v += Math.max(0, Math.min(2.6 * st.cv, (1.24 - vr) * 9)); st.pump = Math.min(1, 0.4 + st.cv);
        if (!this.attract) {
          this.sfx.whoosh();
          run.link = run.time - (run.linkT || -9) < 1.5 ? (run.link || 0) + 1 : 1; run.linkT = run.time;
          if (run.link >= 4 && run.link % 4 === 0) this._award("LINKED X" + run.link, 40 * run.link, { small: true, link: true });
        }
      }
      st.cv = 0; st.cvSide = es;
    }
    // laid over at speed: hand in the snow
    const layTo = st.tuck || st.butter ? 0 : clamp((Math.abs(st.steer) - 0.72) / 0.25, 0, 1) * clamp((vr - 0.5) / 0.25, 0, 1);
    st.lay += (layTo - st.lay) * Math.min(1, h * 7);
    if (st.lay > 0.6) st.layT += h;
    else if (st.layT > 0) {
      if (st.layT >= 0.5) this._award("LAID OUT CARVE", Math.round((40 + 160 * Math.min(2.5, st.layT)) / 10) * 10, { small: true, link: true });
      st.layT = 0;
    }
    // a hard change of edge throws a slash
    if (Math.abs(st.steer) > 0.8) {
      const side = st.steer > 0 ? 1 : -1;
      if (side !== st.hardSide && run.time - st.hardT < 0.45 && st.slashCd <= 0 && vf > 0.65 && !st.butter) {
        st.slashCd = 0.9;
        const sn0 = Math.sin(st.ph), cs0 = Math.cos(st.ph);
        this.spray.emit(st.x, st.y + 0.1, -st.d, -cs0 * side * 7 + sn0 * st.v * 0.5, 4.2, -sn0 * side * 7 - cs0 * st.v * 0.5, 34, 5, 0.85);
        this.sfx.whoosh();
        this._award("SLASH", 60, { small: true, link: true });
      }
      st.hardSide = side; st.hardT = run.time;
    }
  }
  _airStep(h) {
    const st = this.st, W = this.world, K = this.keys;
    st.air += h;
    st.tuck = false;
    // a late press right off the lip still counts
    if (st.jumpBuf > 0 && !st.didJump && st.air < 0.14) { st.vy += JUMP_V * 0.9; st.didJump = true; st.jumpBuf = 0; this.sfx.jump(); }
    st.vy -= GRAV * h;
    if (!K.spin) st.ph += st.steer * 0.85 * h;
    st.th = st.ph;
    const sn = Math.sin(st.ph), cs = Math.cos(st.ph);
    st.stand *= 1 - Math.min(1, h * 6); st.standT = 0;
    const drift = K.spin || K.flip ? 0 : st.steer * 3.4 * h; // lean, and you go there
    st.x += sn * st.v * h + cs * drift; st.d += cs * st.v * h - sn * drift; st.y += st.vy * h;
    if (this.cain && this._railTry()) return;
    this._tricks(h);
    const gh = W.heightAt(st.x, st.d);
    st.alt = st.y - gh;
    if (st.y <= gh) this._land(gh);
  }

  _takeoff(jumped) {
    const st = this.st;
    st.grounded = false;
    st.air = 0;
    st.didJump = jumped;
    st.grabs = {};
    st.spin = 0; st.flip = 0; st.rot = null; st.rotUsed = false; st.tickN = 0;
    st.w = st.fw = st.spinTo = st.flipTo = st.cork = st.corkN = st.tip = st.sketch = 0;
    st.grabHold = {}; st.bone = 0; st.boneLvl = 0; st.shifty = 0; st.shiftyT = 0; st.bang = 0; st.lay = 0; st.layT = 0;
    if (st.bsettle) { if (st.bn % 2) st.sw = !st.sw; st.bspin = 0; st.bsettle = false; }
    if (st.butter) this._butterEnd(true); // the butter carries off the lip into the spin
    st.swTake = st.sw; st.wasArmed = false;
    this.cam.side = st.steer < -0.2 ? -1 : st.steer > 0.2 ? 1 : -this.cam.side;
    // W or S held on the way in was how you were standing, not a trick
    st.noU = st.upT > 0.3; st.noD = st.dnT > 0.3; st.upT = st.dnT = 0; st.saved = false; st.byC = false;
    if (jumped) this.sfx.jump();
  }

  /* Come off a butter: onto the snow (it settles to the nearest 180) or off a lip. */
  _butterEnd(lip) {
    const st = this.st;
    const n = Math.round(Math.abs(st.bspin) / PI), off = Math.abs(Math.abs(st.bspin) - n * PI);
    const kind = st.butter === "tail" ? "TAIL" : "NOSE", t = st.butterT;
    st.butter = null;
    if (lip) {
      if (n % 2) st.sw = !st.sw;
      st.spin = st.bspin - Math.sign(st.bspin) * n * PI; st.bspin = 0;
      if (this.keys.spin) { st.rot = "spin"; st.spinDir = st.bdir; st.w = st.bdir * BUTTER_V; st.rotUsed = true; }
    } else { st.bsettle = true; st.bn = n; }
    if (this.attract || t < 0.15) return;
    if (!lip && off > 0.62) { st.v *= 0.9; this.ui.toast("SLOPPY BUTTER", ""); return; }
    const label = n ? kind + " BUTTER " + n * 180 : kind + " PRESS";
    if (!n && t < 0.3) return;
    const f = this._fresh(label);
    const pts = Math.round(((n ? 60 * n * (n + 1) : 60) + 150 * Math.min(2, t)) * f.k / 10) * 10;
    this._award(label, pts, { small: n < 2, trick: n >= 2, quality: f.note, link: f.link });
  }

  _tricks(h) {
    const st = this.st, K = this.keys, P = this.pressed;
    // a real air, not a bump: tricks only arm once you are clearly off the snow
    const armed = st.alt > 0.9 || (st.didJump && st.air > 0.1);
    if (armed) st.wasArmed = true;
    // spins and flips
    if (!K.up || P.up) st.noU = false;
    if (!K.down || P.down) st.noD = false;
    const up = K.up && !st.noU, dn = K.down && !st.noD;
    // how long until you are down: near the end the rider lets go and brings it round for you
    const left = st.alt < 0 ? 0 : (st.vy + Math.sqrt(Math.max(0, st.vy * st.vy + 2 * GRAV * st.alt))) / GRAV, late = !this.attract && !this.botRun && st.air > 0.3 && left < 0.3;
    // X on its own: a tap is a 180, held it is a grab, a different one each time. X with a direction spins or flips
    const way = K.left || K.right || up || dn || K.flip; let tap = false;
    if (st.tk) {
      if (!K.spin) { tap = st.tk < 0.17 && !st.grab; st.tk = 0; }
      else if (way && !st.grab) { st.tk = 0; P.spin = true; }
      else st.tk += h;
    } else if (armed && K.spin && !way && !late && !st.rot && !st.grab && !this.attract && !this.botRun && (P.spin || !st.rotUsed) && Math.abs(st.steer) < 0.35) { st.tk = 1e-4; st.tkN = (st.tkN || 0) + 1; }
    const held = st.tk >= 0.17, turn = (K.spin && !st.tk) || K.flip || tap;
    if (late && turn && st.rot) { st.saved = true; st.rot = null; st.rotUsed = true; }
    if (armed && turn && !late && !st.rot && (P.spin || P.flip || tap || !st.rotUsed)) {
      st.rotUsed = true;
      if (K.flip || up || dn) { st.rot = "flip"; st.flipDir = up ? 1 : -1; st.byC = !!K.flip; if (K.flip && K.spin) st.spinDir = K.left ? -1 : K.right ? 1 : st.spinDir; }
      else {
        st.rot = "spin"; if (K.left) st.spinDir = -1; else if (K.right) st.spinDir = 1;
        if (st.air < 0.25 && st.steer * st.spinDir > 0.4) st.w += st.spinDir * 2.5; // set it off the edge
      }
    } else if (armed && st.rot === "spin" && K.spin && P.tuck && st.corkN - st.cork < 1 && st.corkN < 4) {
      // drop a shoulder mid-spin and it goes off axis. Once you send it, it has to come round
      if (!st.corkN) st.tipDir = st.spinDir;
      st.corkN++;
      this.sfx.whoosh();
    }
    if (st.rot === "spin" && P.flip) { st.rot = "flip"; st.flipDir = up ? 1 : -1; st.byC = true; } // X, then C: it goes over as well
    if (st.rot === "flip" && st.byC && !K.flip) st.rot = K.spin ? "spin" : null;
    if (!turn) st.rotUsed = false;
    // momentum: it winds up, whips round when you are balled up on a grab, and hangs when you open out
    const ball = st.grab ? 1.2 - 0.42 * st.bone : 1;
    let spinning = (K.spin || tap) && !st.tk && st.rot === "spin", flipping = turn && st.rot === "flip";
    if (flipping && (K.left || K.right || (st.byC && K.spin))) { spinning = true; if (K.left || K.right) st.spinDir = K.left ? -1 : 1; }
    if (spinning) {
      st.w += (st.spinDir * SPIN_V * ball * (st.cork < st.corkN ? 1.12 : 1) * (flipping ? 0.85 : 1) - st.w) * Math.min(1, h * 14);
      st.spin += st.w * h;
      st.spinTo = (Math.round(st.spin / PI + st.spinDir * 0.22) || st.spinDir) * PI; // a tap is a 180
    } else st.spin = this._settle("w", st.spin, st.spinTo, late ? 15 : SPIN_V, h);
    if (flipping) {
      st.fw += (st.flipDir * FLIP_V * ball - st.fw) * Math.min(1, h * 13);
      st.flip += st.fw * h;
      // a tap goes all the way round, if there is room for it
      st.flipTo = (Math.round(st.flip / TAU + st.flipDir * 0.12) || (Math.abs(st.flip) + (left - 0.12) * 7.6 > TAU ? st.flipDir : 0)) * TAU;
    } else st.flip = this._settle("fw", st.flip, st.flipTo, late ? 13 : FLIP_V, h);
    if (!turn) st.rot = null;
    if (st.cork < st.corkN) st.cork = Math.min(st.corkN, st.cork + CORK_V * h * (late ? 1.9 : 1));
    const dip = Math.sin(st.cork * PI);
    st.tip = CORK_TIP * dip * dip;
    const n = Math.round(Math.abs(st.spin) / PI) + Math.round(Math.abs(st.flip) / TAU) * 2 + Math.round(st.cork);
    if (n !== st.tickN) { if (n > st.tickN) this.sfx.tick(n); st.tickN = n; }
    // grabs
    if (armed && (K.grab || held) && !st.grab && !(late && left < 0.16)) {
      st.grab = true; st.grabT = 0;
      st.grabType = up ? (K.left ? "melon" : K.right ? "weddle" : "nose") : dn ? (K.left ? "japan" : K.right ? "roast" : "tail") : K.left ? "method" : K.right ? "stale" : held ? EASY[st.tkN % EASY.length] : "indy";
      this.sfx.grab();
    }
    if (st.grab) {
      st.grabT += h;
      // hold it and it bones out
      st.bone = clamp((st.grabT - 0.28) / 0.55, 0, 1);
      const lvl = st.grabT >= BONE_T ? 2 : st.grabT >= TWEAK_T ? 1 : 0;
      if (lvl > st.boneLvl) { st.boneLvl = lvl; this.sfx.tick(3 + lvl * 2); }
      if (!(K.grab || held) || (late && left < 0.13)) {
        if (st.grabT >= 0.18) {
          st.grabs[st.grabType] = (st.grabs[st.grabType] || 0) + st.grabT;
          st.grabHold[st.grabType] = Math.max(st.grabHold[st.grabType] || 0, st.grabT);
        }
        st.grab = false; st.bone = 0; st.boneLvl = 0;
      }
    }
    // steer in the air without spinning: a shifty
    const sh = armed && !turn && !st.rot && !st.grab ? st.steer : 0;
    st.shifty += (sh - st.shifty) * Math.min(1, h * 10);
    if (Math.abs(st.shifty) > 0.7) st.shiftyT += h;
  }

  /* Let go and the rotation carries on round to the next clean landing, then holds. */
  _settle(k, a, to, max, h) {
    const st = this.st, d = to - a;
    const want = Math.sign(d) * Math.min(max, Math.abs(d) * 9 + 1.2);
    st[k] += (want - st[k]) * Math.min(1, h * 16);
    if (Math.abs(d) <= Math.abs(st[k] * h) + 1e-4) { st[k] = 0; return to; }
    return a + st[k] * h;
  }

  _land(gh) {
    const st = this.st, W = this.world;
    const sn = Math.sin(st.ph), cs = Math.cos(st.ph);
    const ga = (W.heightAt(st.x + sn * 1.2, st.d + cs * 1.2) - W.heightAt(st.x - sn * 1.2, st.d - cs * 1.2)) / 2.4;
    const impact = Math.max(0, -(st.vy - ga * st.v));
    const spinOff = Math.abs(st.spin - Math.round(st.spin / PI) * PI);
    const flipOff = Math.abs(st.flip - Math.round(st.flip / TAU) * TAU);
    const tip = st.tip, off = st.spin - Math.round(st.spin / PI) * PI;
    const worth = this._airWorth(st, true);
    const heldGrab = st.grab;
    const spinning = st.rot !== null && (this.keys.spin || this.keys.flip);
    const air = st.air;

    st.y = gh; st.grounded = true; st.vyS = ga * st.v; st.alt = 0; st.slope = ga;
    st.grab = false; st.rot = null; st.bone = 0; st.shifty = 0; st.tk = 0;
    if (worth.nSpin % 2) st.sw = !st.sw;
    st.spin = 0; st.flip = 0; st.w = st.fw = st.cork = st.corkN = st.tip = 0;
    st.bspin = off; st.bsettle = true; st.bn = 0; // short or long: the board slides round the rest
    st.squash = Math.min(1, 0.35 + impact / 16);
    this.spray.emit(st.x, gh, -st.d, sn * st.v * 0.3, 2.5, -cs * st.v * 0.3, Math.min(40, 6 + impact * 2) | 0, 6, 0.7);

    if (this.attract) { this.sfx.land(Math.min(1, impact / 18)); return; }
    let bail = "";
    const soft = this.cain ? 0.25 * W.powAt(st.x, st.d) : 0; // deep snow forgives
    if (air < 0.3 || !st.wasArmed) bail = "";
    else if (heldGrab) bail = "LET GO BEFORE YOU LAND";
    else if (flipOff > 1 + soft) bail = "LANDED UPSIDE DOWN";
    else if (tip > 1.1 + soft) bail = "LANDED MID CORK";
    else if (spinOff > 1.1 + soft) bail = "CAME DOWN SIDEWAYS";
    if (bail) return this._crash(bail, worth.pts + worth.airPts);

    this.cam.shake = Math.max(this.cam.shake, Math.min(0.6, impact / 30));
    const tricked = worth.names.length > 0 && st.wasArmed;
    if (!tricked && !worth.airPts) { if (impact > 2.5) this.sfx.land(Math.min(1, impact / 22) * 0.6); return; }

    const sketchy = spinOff > 0.5 || flipOff > 0.45 || tip > 0.45;
    const clean = !sketchy && !spinning && (!st.saved || this.run.loose > 0) && spinOff < 0.25 && flipOff < 0.25;
    const perfect = clean && tricked && spinOff < 0.08 && flipOff < 0.08 && tip < 0.1 && ga < -0.2;
    let q = 1, quality = "", kind = "";
    if (sketchy) { q = 0.6; quality = "SKETCHY"; st.v *= 0.8; st.sketch = 1; }
    else if (perfect) { q = 1.5; quality = "STOMPED"; kind = "perfect"; st.v += 2.4; }
    else if (clean && tricked) { q = 1.25; quality = "CLEAN"; st.v += 1.2; }
    else if (st.saved && tricked) quality = "HELD ON";
    if (!sketchy && tricked && air >= 0.7) {
      // stomp it, then ride away like nothing happened
      st.bang = 1;
      this.hitstop = perfect ? 0.09 : 0.05;
      for (const side of [-1, 1]) this.spray.emit(st.x, gh + 0.1, -st.d, cs * side * 6 + sn * st.v * 0.4, 3, sn * side * 6 - cs * st.v * 0.4, perfect ? 22 : 12, 4, 0.8);
    }
    let label = worth.names.join(" ");
    let pts = worth.pts;
    if (worth.airPts) {
      pts += worth.airPts;
      if (!tricked) label = (air >= 3.2 ? "MONSTER AIR" : air >= 2.4 ? "HUGE AIR" : air >= 1.6 ? "BIG AIR" : "AIR") + " " + air.toFixed(1) + "S";
      else if (air >= 1.6) quality = [quality, air >= 2.4 ? "HUGE" : "BIG"].filter(Boolean).join("  ");
    }
    const f = tricked ? this._fresh(label) : { k: 1, note: "", link: false }, seen = !sketchy && pts >= 200 ? this._watched() : "";
    if (seen) { q *= 1.5; f.note = seen; }
    this.lastAir = air;
    pts = Math.round((pts * q * f.k) / 10) * 10;
    this.sfx.land(Math.min(1, impact / 20));
    const banked = this._award(label, pts, { quality: [quality, f.note].filter(Boolean).join("  "), kind, trick: tricked, link: f.link });
    this.lastAir = 0;
    if (perfect) this._heat(0.12); else if (clean && tricked) this._heat(0.05);
    if (perfect || banked >= 4000) this.ui.flash(0.35, 220);
    // spinning flat and never corked one: say how, once in a while
    if (worth.nCork) { if (!this.store.data.cork) { this.store.data.cork = 1; this.store.save(); } }
    else if (worth.nSpin >= 2 && !worth.nFlip && !this.store.data.cork && (this.run.tipN = (this.run.tipN || 0) + 1) < 3) this.ui.toast("TAP SHIFT MID SPIN", "CORK");
  }

  _crash(why, lost) {
    const st = this.st, run = this.run;
    if (st.crash > 0 || st.invuln > 0 || this.attract) return;
    st.crash = 0.95;
    if (run.hot) this.ui.toast("HEATER OUT", "");
    run.heat = 0; run.hot = false;
    st.v *= 0.4;
    st.grab = false; st.rot = null; st.tuck = false;
    st.rail = null; st.pre = 0; st.cv = 0; st.pump = 0;
    st.butter = null; st.bsettle = false; st.bspin = 0; st.bone = 0; st.shifty = 0; st.lay = 0; st.layT = 0; st.bang = 0; st.sketch = 0; st.tip = st.cork = st.corkN = st.w = st.fw = 0;
    run.crashes += 1;
    const pot = Math.round(lost || 0);
    this._endChain(true);
    this.ui.pop("BAIL", pot > 0 ? "-" + fmt(pot) : "", why, "bail");
    this.ui.pot("", 0);
    this.sfx.crash();
    if (pot > 0) this.sfx.lost();
    this.cam.shake = 1;
    this.spray.emit(st.x, st.y + 0.4, -st.d, 0, 4, 0, 46, 9, 0.9);
  }
  _stepCrash(h) {
    const st = this.st, W = this.world;
    st.crash -= h;
    st.steer *= 1 - Math.min(1, h * 8);
    const sn = Math.sin(st.ph), cs = Math.cos(st.ph);
    st.v = Math.max(0, st.v - (st.grounded ? 16 : 3) * h);
    st.x += sn * st.v * h; st.d += cs * st.v * h;
    const gh = W.heightAt(st.x, st.d);
    if (!st.grounded) {
      st.vy -= GRAV * h; st.y += st.vy * h;
      if (st.y <= gh) { st.y = gh; st.grounded = true; this.sfx.land(0.8); }
    } else st.y = gh;
    st.alt = st.y - gh;
    if (st.crash <= 0 && st.grounded) this._recover();
    else if (st.crash <= 0) st.crash = 0.05;
  }
  /* Back on the board, pointed downhill, clear of whatever you hit. */
  _recover() {
    if (this.cain) return this._recoverCain();
    const st = this.st, W = this.world;
    st.crash = 0;
    let u = st.x - W.base(st.d);
    // in the cut through the trees there is no room to step aside: get up further down it
    const inCut = W.cutActive(st.d) && Math.abs(u) < 5 && Math.abs(u - W.mainOff(st.d)) > W.hwAt(st.d);
    const line = inCut ? 0 : W.lineAt(st.d);
    if (inCut) u = clamp(u, -1.6, 1.6);
    else { const e = W.edge(u, st.d); if (e > -2.5) u += Math.sign(line - u) * (e + 3); }
    for (let tries = 0; tries < 6; tries++) {
      let blocked = false;
      const x = W.base(st.d) + u;
      for (const a of W.near(st.d, this._near)) {
        for (const o of a) {
          if (o.t === OB.CABINKICK) continue;
          const reach = (o.t === OB.LOG ? o.len / 2 : o.t === OB.CABIN ? o.hx : o.r) + 1.6;
          if (Math.abs(o.d - st.d) < (o.t === OB.CABIN ? o.hd + 1.5 : 2.5) && Math.abs(o.x - x) < reach) blocked = true;
        }
      }
      if (!blocked) break;
      if (inCut) st.d += 3; else u += (Math.sign(line - u) || 1) * 2.6;
    }
    st.x = W.base(st.d) + u;
    st.y = W.heightAt(st.x, st.d);
    st.th = st.ph = clamp((W.base(st.d + 20) + (inCut ? 0 : W.lineAt(st.d + 20)) - st.x) / 30, -0.5, 0.5);
    st.v = 10; st.vy = 0; st.vyS = -3; st.grounded = true;
    st.spin = 0; st.flip = 0; st.grabs = {};
    st.invuln = 1.7;
  }

  _collide() {
    const st = this.st, W = this.world;
    const u = st.x - W.base(st.d);
    if (W.edge(u, st.d) > 34) return this._crash("LOST IN THE TREES", 0);
    const live = st.invuln <= 0;
    const lists = W.near(st.d, this._near);
    for (let li = 0; li < lists.length; li++) {
      const a = lists[li];
      for (let i = 0; i < a.length; i++) {
        const o = a[i];
        if (o.flag & 4) continue;
        const dd = o.d - st.d;
        if (dd < -2.2) {
          // behind us now: pay out what it earned
          o.flag |= 4;
          if (!live || st.v < 11) continue;
          if (o.flag & 2) {
            if (o.t === OB.LOG) this._award("LOG HOP", 200, { small: true });
            else if (o.t === OB.ROCK) this._award("ROCK HOP", 250, { small: true });
            else if (o.t === OB.CABIN) this._award("CABIN CLEARED", 900, { trick: true });
            else if (o.t === OB.CABINKICK) this._award("ROOF DROP", 250, { small: true });
          } else if (o.flag & 1) this._award(o.t === OB.CABIN ? "WALL SHAVE" : "NEAR MISS", 100, { small: true });
          continue;
        }
        if (dd > 7) continue;
        const dx = o.x - st.x;
        const h = st.y - o.y;
        if (o.t === OB.TREE) {
          const r2 = dx * dx + dd * dd;
          if (h < o.h) {
            const rr = o.r + 0.28;
            if (r2 < rr * rr) { if (live) return this._crash("TREE", this._pot()); continue; }
            if (r2 < (o.r + 2.0) * (o.r + 2.0)) { if (!(o.flag & 1)) { o.flag |= 1; if (live) this.sfx.whoosh(); } }
          }
        } else if (o.t === OB.ROCK) {
          const r2 = dx * dx + dd * dd, rr = o.r + 0.2;
          if (r2 < rr * rr) { if (h < o.h) { if (live) return this._crash("ROCK", this._pot()); } else o.flag |= 2; }
          else if (r2 < (o.r + 1.8) * (o.r + 1.8) && h < o.h + 0.5) { if (!(o.flag & 1)) { o.flag |= 1; if (live) this.sfx.whoosh(); } }
        } else if (o.t === OB.LOG) {
          if (Math.abs(dd) < 0.62 && Math.abs(dx) < o.len / 2) { if (h < o.h) { if (live) return this._crash("LOG", this._pot()); } else o.flag |= 2; }
        } else if (o.t === OB.CABIN) {
          const ax = Math.abs(dx), ad = Math.abs(dd);
          if (ax < o.hx + 0.3 && ad < o.hd + 0.3) { if (h < o.h) { if (live) return this._crash("CABIN", this._pot()); } else o.flag |= 2; }
          else if (ax < o.hx + 2.0 && ad < o.hd + 0.6 && h < o.h) o.flag |= 1;
        } else if (o.t === OB.CABINKICK) {
          if (Math.abs(dx) < 3.4 && Math.abs(dd) < 1.5 && !st.grounded) o.flag |= 2;
        }
      }
    }
  }
  _pot() {
    const st = this.st;
    if (st.grounded) return 0;
    const w = this._airWorth(st, false);
    return w.pts + w.airPts;
  }
  _zones() {
    const st = this.st, W = this.world, run = this.run;
    const s = W.secAt(st.d);
    if (s.i !== run.lastSec) {
      run.lastSec = s.i;
      if (s.type !== "start") this.ui.zone(ZONE_NAMES[s.type]);
    }
    if (s.type === "split" && !s.cutDone && st.d > s.d0 + (s.d1 - s.d0) * 0.55) {
      s.cutDone = true;
      if (Math.abs(st.x - W.base(st.d)) < 4.6) this._award("SHORTCUT", 1000, { quality: "THROUGH THE TREES" });
    }
    const gap = st.d - run.avD;
    if (gap < 60 && !run.warned) { run.warned = true; this.sfx.warn(); }
    else if (gap > 90) run.warned = false;
  }

  /* --- autopilot: rides the title screen (and ?bot runs) -------------------- */
  _bot() {
    const st = this.st, W = this.world, K = this.keys;
    const look = 14 + st.v * 0.7;
    const td = st.d + look;
    let tx = W.base(td) + W.lineAt(td);
    let push = 0, hop = false;
    for (const a of W.near(st.d + look * 0.5, this._near2)) {
      for (const o of a) {
        if (o.t === OB.CABINKICK) continue;
        const dd = o.d - st.d;
        if (dd < 1 || dd > look + 8) continue;
        const px = st.x + (tx - st.x) * Math.min(1, dd / look);
        const gap = o.x - px;
        const need = (o.t === OB.LOG ? o.len / 2 : o.t === OB.CABIN ? o.hx + 0.5 : o.r) + 2.3;
        if (Math.abs(gap) < need) {
          if (o.t === OB.LOG && o.len > 6) { if (dd < st.v * 0.2) hop = true; continue; }
          push += (gap > 0 ? -1 : 1) * (need - Math.abs(gap)) * (1.3 - dd / (look + 8)) * 1.8;
        }
      }
    }
    tx += push;
    const err = Math.atan2(tx - st.x, look) - st.th;
    K.left = err < -0.05; K.right = err > 0.05;
    K.tuck = !this.attract && Math.abs(err) < 0.12 && st.grounded;
    if (hop && st.grounded) this.pressed.jump = true;
    if (!st.grounded) {
      this._botAir();
    } else { K.spin = K.grab = K.up = K.down = false; }
  }
  /* Read the air, send what fits in it, and be done in time to spot the landing. */
  _botAir() {
    const st = this.st, K = this.keys;
    const left = (st.vy + Math.sqrt(Math.max(0, st.vy * st.vy + 2 * GRAV * st.alt))) / GRAV;
    if (st.air < 0.06) this._botGrab = (Math.random() * 9) | 0;
    K.up = K.down = false;
    K.spin = st.didJump || st.alt > 1.5 ? left > 0.5 && (K.spin || left > 0.7) : false;
    K.grab = st.air > 0.22 && left > 0.32 && st.alt > 1;
    if (K.spin) {
      K.left = K.right = false;
      if (!st.rot) { this.pressed.spin = true; if (st.air < 0.12) st.spinDir = Math.random() < 0.5 ? -1 : 1; }
      else if (left > 0.95 && st.corkN - st.cork < 0.25) this.pressed.tuck = true;
    }
    if (K.grab && !st.grab) { const g = this._botGrab; K.up = g > 5; K.down = g > 2 && g < 6; K.left = g % 3 === 1; K.right = g % 3 === 2; }
  }

  /* --- per-frame presentation ------------------------------------------------ */
  _camera(dt) {
    const st = this.st, W = this.world, c = this.cam, cam = this.camera;
    const m = W.speedScale(st.d);
    const sf = Math.min(1.35, st.v / (V_CRUISE * m));
    const course = Math.atan2(W.base(st.d + 16) + W.mainOff(st.d + 16) - W.base(st.d - 2) - W.mainOff(st.d - 2), 18);
    let yawT = st.ph * 0.5 + course * 0.3;
    if (this.attract) yawT += Math.sin(this.t * 0.21) * 1.15;
    if (this.state === "over") yawT = c.yaw + 0.5;
    c.yaw += (yawT - c.yaw) * Math.min(1, dt * (this.state === "over" ? 0.5 : 3.2));
    const big = !st.grounded && st.alt > 1.4 && st.air > 0.22 && st.crash <= 0;
    c.airB += ((big ? 1 : 0) - c.airB) * Math.min(1, dt * (big ? 4.5 : 7));
    c.y += (st.y - c.y) * Math.min(1, dt * (st.grounded ? 11 : 4));
    const far = this.attract ? 3 : this.state === "over" ? 6 : 0;
    c.sty += ((1 - this.slow) / 0.45 - c.sty) * Math.min(1, dt * 5);
    const dist = (6.3 + far + 1.9 * sf - 2.0 * c.airB - 1.1 * st.lay - 2.0 * c.sty) * (1 - 0.35 * c.lift);
    const hgt = 2.8 + far * 0.45 + 0.5 * sf - 1.3 * c.airB - 0.8 * st.lay - 1.5 * c.sty + Math.sin(this.t * 2.3) * 0.05;
    const orbit = c.yaw + c.side * (c.airB * 0.75 + c.sty * 0.75);
    // keep trunks and cabin walls out of the sight line: swing round whatever is in the way
    const lists = W.near(st.d - dist * 0.5, this._nearCam);
    const boxed = (this._clearSwing(orbit, dist, lists), this._boxed);
    c.push += (c.swing - c.push) * Math.min(1, dt * 7);
    // nowhere clear to stand: crane up over the trees instead
    c.lift += ((boxed ? 1 : 0) - c.lift) * Math.min(1, dt * (boxed ? 6 : 2.5));
    const oc = orbit + c.push;
    const cx = st.x - Math.sin(oc) * dist, cd = st.d - Math.cos(oc) * dist;
    let cy = c.y + hgt + c.lift * 6;
    const floor = W.heightAt(cx, cd) + 1.2;
    if (cy < floor) cy = floor;
    const ahead = 9 * (1 - 0.85 * c.airB) * (1 - 0.8 * c.lift);
    const tx = st.x + Math.sin(c.yaw) * ahead, td = st.d + Math.cos(c.yaw) * ahead;
    const ty = c.y + 1.1 - SLOPE * ahead * 0.9 + (st.y - c.y) * c.airB;

    const danger = this._danger();
    c.shake = Math.max(0, c.shake - dt * 2.6);
    const sh = c.shake * 0.5 + danger * danger * 0.22;
    const shx = (Math.random() - 0.5) * sh, shy = (Math.random() - 0.5) * sh;
    cam.position.set(cx + shx, cy + shy, -cd);
    cam.lookAt(tx, ty, -td);
    const hand = Math.sin(this.t * 1.7) * 0.011 + Math.sin(this.t * 2.9 + 1) * 0.007; // handheld
    cam.rotateZ(-st.steer * (0.05 + 0.06 * st.lay) * (st.grounded ? 1 : 0.3) + hand + (Math.random() - 0.5) * sh * 0.05);
    const sty = c.sty;
    const fovT = 64 + 17 * Math.min(1.2, sf) + (st.tuck ? 6 : 0) - 4 * st.stand + 15 * c.airB + (this.attract ? 4 : 0) - 14 * sty;
    c.fov += (fovT - c.fov) * Math.min(1, dt * 5);
    if (Math.abs(cam.fov - c.fov) > 0.05) { cam.fov = c.fov; cam.updateProjectionMatrix(); }
    const fishT = 0.11 + 0.05 * sf + 0.3 * c.airB + 0.16 * sty + 0.1 * st.lay + (st.crash > 0 ? 0.25 : 0) + (this.attract ? 0.1 : 0);
    c.fish += (fishT - c.fish) * Math.min(1, dt * 6);
  }
  _clearSwing(orbit, dist, lists) {
    const st = this.st, c = this.cam;
    const blockedAt = (ang) => {
      const ax = st.x - Math.sin(ang) * dist, ad = st.d - Math.cos(ang) * dist;
      const sx = st.x - ax, sd = st.d - ad, sl = sx * sx + sd * sd;
      for (let li = 0; li < lists.length; li++) {
        const a = lists[li];
        for (let i = 0; i < a.length; i++) {
          const o = a[i];
          if (o.t !== OB.TREE && o.t !== OB.CABIN) continue;
          const ox = o.x - ax, od = o.d - ad;
          if (ox > 14 || ox < -14 || od > 14 || od < -14) continue;
          const R = o.t === OB.TREE ? 1.25 * o.s : 3.6, Rc = o.t === OB.TREE ? 2.1 * o.s : 4.6;
          if (ox * ox + od * od < Rc * Rc) return true; // lens in the branches
          const k = clamp((ox * sx + od * sd) / sl, 0, 0.86);
          const px = ox - sx * k, pd = od - sd * k;
          if (px * px + pd * pd < R * R) return true;
        }
      }
      return false;
    };
    let boxed = false;
    if (blockedAt(orbit + c.swing)) {
      boxed = true;
      for (let i = 0; i < CAM_SWING.length; i++) if (!blockedAt(orbit + CAM_SWING[i])) { c.swing = CAM_SWING[i]; boxed = false; break; }
    } else if (c.swing && !blockedAt(orbit)) c.swing = 0;
    this._boxed = boxed;
    return c.swing;
  }
  _danger() {
    if (this.attract) return 0;
    if (this.cain) return this.state === "over" ? (this.result.good ? 0 : 0.7) : this.run.slab ? clamp(1 - this.run.slab.gap / 60, 0, 1) : 0;
    if (this.state === "over") return 1;
    return clamp(1 - (this.st.d - this.run.avD) / 110, 0, 1);
  }

  _frame(now) {
    requestAnimationFrame((n) => this._frame(n));
    const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
    if (pace((now - this.last) / 1000)) this._resize();
    this.last = now;
    if (this.paused && !this._comp()) { this._crewFrame(dt); // nobody else stops for you in a race
      this.tape.render(this.scene, this.camera, this.t); return; }
    this.t += dt;
    const st = this.st, W = this.world, run = this.run;

    // style time: bone a grab out up high and the tape slows down for it
    const styling = this.state === "run" && !st.grounded && st.crash <= 0 && st.grab && st.bone > 0.35 && st.alt > 1.2;
    const floaty = this.state === "run" && run.mellow > 0 && !st.grounded && st.crash <= 0 && st.alt > 0.8 ? 0.8 : 1;
    this.slow += ((styling ? 0.55 : floaty) - this.slow) * Math.min(1, dt * (styling ? 6 : 10));
    let sdt = dt * this.slow;
    if (this.hitstop > 0) { this.hitstop -= dt; sdt = dt * 0.06; } // a stomp lands like a hit

    if (this.state === "run" || this.state === "title") {
      if (this.attract || this.botRun) { if (this.cain) this._botCain(); else this._bot(); }
      const n = Math.max(1, Math.ceil(sdt / (1 / 120)));
      const h = sdt / n;
      for (let i = 0; i < n && (this.state === "run" || this.state === "title"); i++) {
        this._step(h);
        this.pressed = {}; this.acts = {};
      }
    } else if (this.state === "over") {
      this.overT += dt;
      run.avD += 26 * dt * Math.max(0, 1 - this.overT * 0.6);
    }
    this.pressed = {}; this.acts = {};
    if (this.state === "run") this._extras(dt, sdt);
    if (this.link.comp) { this.ui.leg = this.link.clock; if (this.state === "run" && this.link.tick(dt) && (this.st.grounded || this.link.t > LEG + 3)) this._legOver(); }
    this._crewFrame(dt);
    if (this.cain) {
      st.nE = (W.heightAt(st.x + 1.5, st.d) - W.heightAt(st.x - 1.5, st.d)) / 3; st.nN = (W.heightAt(st.x, st.d + 1.5) - W.heightAt(st.x, st.d - 1.5)) / 3;
      this.rider.pose(st, sdt, W.heightAt(st.x, st.d), Math.atan(st.slope));
      this.spray.update(sdt);
      this._frameCain(dt, sdt);
      this.tape.render(this.scene, this.camera, this.t);
      return;
    }
    W.update(st.d, 1);

    // rider, shadow, snow thrown off the edge
    const groundY = W.heightAt(st.x, st.d);
    this.rider.pose(st, sdt, groundY, Math.atan(st.slope));
    const sn = Math.sin(st.ph), cs = Math.cos(st.ph);
    if (st.grounded && st.crash <= 0 && st.v > 8) {
      const carve = Math.abs(st.steer), lay = st.lay;
      if (carve > 0.3 || this.keys.down || st.butter) {
        const side = -Math.sign(st.steer || 1), out = 4 + lay * 5;
        const n = (carve * 3 + lay * 7 + (this.keys.down ? 3 : 0) + (st.butter ? 3 : 0)) * this.slow;
        this.spray.emit(st.x - sn * 0.5, st.y, -st.d + cs * 0.5, cs * side * out + sn * st.v * 0.35, 1.6 + carve * 1.6 + lay * 2.2, sn * side * out - cs * st.v * 0.35, (n + Math.random()) | 0, 2.6 + lay * 1.5, 0.55 + lay * 0.25);
      }
    }
    // powder boiling past you when the slide is on your tail
    const dz = this._danger();
    if (dz > 0.3 && this.state === "run") {
      const n = (dz * 5) | 0;
      for (let i = 0; i < n; i++) {
        const ox = (Math.random() - 0.5) * 18, back = 2 + Math.random() * 9;
        this.spray.emit(st.x - sn * back + cs * ox, st.y + Math.random() * 3.5, -st.d + cs * back + sn * ox, sn * (st.v + 16), 1, -cs * (st.v + 16), 1, 3, 0.7);
      }
    }
    this.spray.update(sdt);
    this.trail.add(st.x, groundY, -st.d, sn, -cs, st.grounded && st.crash <= 0, 0.1 + Math.abs(st.steer) * 0.12 + st.lay * 0.16);
    this._camera(dt);
    this.snow.update(dt, this.camera, 3);
    this.backdrop.follow(this.camera, this.camera.position.y - 120);

    // the slide closes in: fog whitens and tightens, the tape bleaches
    const danger = this._danger();
    const fog = this.scene.fog;
    fog.color.copy(this.fogBase).lerp(this.fogWhite, danger * 0.8);
    fog.near = 70 - 50 * danger; fog.far = 300 - 150 * danger;
    this.renderer.setClearColor(fog.color, 1);
    if (!this.attract) this.slide.update(this.t, W, run.avD);
    const u = this.tape.u;
    u.uFish.value = this.cam.fish; this._rush(dt, st.v / (V_CRUISE * W.speedScale(st.d)));
    u.uChroma.value = 0.7 + 1.6 * this.cam.airB + this.cam.shake * 2.5 + danger * 0.8 + (1 - this.slow) * 2.2;
    u.uNoise.value = 1 + danger * 1.6 + this.cam.shake * 2;
    const whiteT = this.state === "over" ? 0.62 : danger * danger * 0.3;
    u.uWhite.value += (whiteT - u.uWhite.value) * Math.min(1, dt * 3);

    // sound beds
    const m = W.speedScale(st.d);
    const active = this.state === "run" || this.state === "title";
    this.sfx.drive(clamp(st.v / (V_CRUISE * m * 1.3), 0, 1), st.crash > 0 ? 0 : Math.abs(st.steer), st.grounded, this.state === "run" ? clamp(1 - (st.d - run.avD) / 130, 0, 1) : this.state === "over" ? 0.5 : 0, active && !this.attract);

    if (this.state === "run") {
      this.ui.hud({
        score: run.score, dist: Math.max(0, st.d), time: run.time, kmh: st.v * 3.6, speedFrac: st.v / (V_CRUISE * m * 1.27),
        chain: run.chain, comboT: st.grounded ? run.comboT / COMBO_T : 1, gap: st.d - run.avD,
      });
      if (!st.grounded && st.crash <= 0 && st.air > 0.2) {
        const w = this._airWorth(st, false);
        this.ui.pot(w.names.join(" + "), w.names.length ? w.pts + w.airPts : 0);
      } else this.ui.pot("", 0);
    }
    this.tape.render(this.scene, this.camera, this.t);
  }
}

Object.assign(Game.prototype, DareMode, CainMode, CrewMode);
window.__wo = new Game();
window.__wo.pad = new Pad(window.__wo, { kind: "snow" });
window.__wo.extras = new Extras(THREE, window.__wo, "snow");
