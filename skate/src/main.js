/* SHRED OR DIE, by Club Copy. Boot, loop, the rules of a run, and the wiring between everything else. */

import { Vector3 } from "../vendor/three.min.js";
import { HOUSE_SCORES, RUN_SECONDS, STEP } from "./config.js";
import { buildPark, spawnAt } from "./map.js";
import { SPOTS } from "./places.js";
import { Ferry } from "./ferry.js";
import { Chart } from "./chart.js";
import { AIR, BAIL, GRIND, GROUND, IDLE, Skater } from "./skater.js";
import { Console, pixelTexture } from "./ps1.js";
import { buildTextures, loadImage } from "./textures.js";
import { World } from "./world.js";
import { Rig } from "./rig.js";
import { DECKS, KITS, paintAtlas, paintDeck } from "./wardrobe.js";
import { ChaseCam } from "./camera.js";
import { Input } from "./input.js";
import { trick } from "./simple.js";
import { Link } from "../../js/play/link.js";
import { Score } from "./score.js";
import { GAP_NAMES, Progress } from "./progress.js";
import { Music } from "./music.js";
import { Sfx } from "./sfx.js";
import { C, UI } from "./ui.js";
import { Hud } from "./hud.js";
import { Showroom } from "./showroom.js";
import { DEMO } from "./demo.js";
import { playTape, seeded } from "./tape.js";
import { Touch } from "./touch.js";
import { Friends } from "./friends.js";
import * as screens from "./screens.js";

const $ = (id) => document.getElementById(id);
const storage = (k) => { try { return window[k]; } catch (e) { return null; } };

/* First-run coaching: shown until the player has done it once. */
const LESSONS = [
  ["ollie", "[SPACE] hold, then let go to ollie", "[JUMP] hold, then let go"],
  ["flip", "[X] in the air to flip the board. Point somewhere for a different one", "[TRICK] in the air"],
  ["grind", "[X] hold near a rail or ledge to grind", "[TRICK] hold near a rail"],
  ["grab", "[X] keep holding in a big air to grab", "[TRICK] keep holding in a big air"],
  ["hop", "[SPACE] let go right as you land: the combo carries on", "[JUMP] let go right as you land: keeps the combo"],
  ["manual", "[X] hold on the ground: manual, keeps a combo alive", "[TRICK] hold on the ground to manual"],
  ["map", "[TAB] the map: a whole city, a boat, and an island", "Pause for the map: a whole city, a boat, and an island"],
];

const SKITCH = ["skitch", "[X] hold behind a truck or a van: it tows you", "[TRICK] hold behind a truck or a van: it tows you"];

/* Places that are a way into the other two tapes, in free skate. */
const DOORS = {
  cumberland: ["[E] grab a bike: Cumberland's trails", "/washout?mode=day&go=1"],
  river: ["[E] dirt bikes: every logging road on the Island", "/washout?mode=island&at=CAMPBELL%20RIVER&go=1"],
  washington: ["[E] the van to Mount Cain: snow", "/whiteout?mode=day&go=1"],
  seylynn: ["[E] grab a bike: up to Mount Fromme", "/washout?mode=shore&at=fromme&go=1"],
  horseshoe: ["[E] grab a bike: up to Cypress", "/washout?mode=shore&at=cypress&go=1"],
};

const STAIRS = new Set(["Stair Set", "Plaza Set", "Sail Steps", "Thirteen Down"]);

class Game {
  constructor() {
    this.time = 0;
    this.screenT = 0;
    this.sel = 0;
    this.mode = "demo"; // demo | run | free
    this.screen = null;
    this.playing = false;
    this.clock = RUN_SECONDS;
    this.acc = 0;
    this.road = 0; // the time on the Island's timetable
    this.slow = 0;
    this.glitch = 0;
    this.fade = 0;
    this.hint = null;
    this.hintW = 200;
    this.covers = new Covers();
    this.calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.touch = window.matchMedia && matchMedia("(pointer: coarse)").matches;
    this.easy = {}; // what the trick button is up to
  }

  async boot() {
    const tell = $("say");
    this.progress = new Progress(storage("localStorage"));
    const d = this.progress.d;
    if (this.calm && !d.runs) d.set.shake = false;
    this.link = new Link("skate", { pause: () => { if (this.screen === screens.play) this.go("pause"); }, song: () => this.music.song(), vol: () => ({ m: d.set.music, s: d.set.sfx }) });
    const was = this.link.carry;
    if (was && was.v) { d.set.music = was.v.m; d.set.sfx = was.v.s; }

    /* Music first: it is the point. The catalogue is the one the shop is built from. */
    this.music = new Music({
      volume: d.set.music, last: d.lastTrack,
      onTrack: (t) => { this.hud && (this.hud.toast = 5); d.lastTrack = t.id; this.progress.save(); this.covers.load(t); },
    });
    this.sfx = new Sfx({ volume: d.set.sfx, on: d.set.sfxOn });
    const wake = () => { if (!this.music.gestured) this.wokeAt = performance.now(); this.music.start(true); this.sfx.unlock(); };
    for (const e of ["keydown", "pointerdown", "touchend"]) window.addEventListener(e, wake, { capture: true, passive: true });
    if (was && was.id) this.music.carry = was;
    fetch("/data/catalog.json").then((r) => { if (!r.ok) throw new Error("catalogue " + r.status); return r.json(); })
      .then((c) => { this.music.load(c); this.music.start(false); })
      .catch(() => this.music.set("dead"));

    tell.textContent = "Loading the city";
    const fonts = document.fonts ? Promise.all(["italic 24px Changa", "700 12px Chakra", "16px Marker"].map((f) => document.fonts.load(f))).catch(() => {}) : null;
    const cover = (id) => loadImage(`/${id}-cover-480.webp`);
    const [spy, champion, sun, modern] = await Promise.all([cover("art-nouveaux"), cover("champion-sound"), cover("setting-sun"), cover("modern-sounds"), fonts]);

    this.con = new Console($("screen"));
    const tex = await buildTextures({ spy, champion, sun, modern });
    this.logos = tex._logos;
    this.park = buildPark();
    this.ferry = new Ferry(this.park.gates, (n, ...d) => this.boat(n, ...d));
    this.world = new World(this.park, tex);
    this.chart = new Chart();
    this.sk = new Skater(this.park, (n, v) => this.on(n, v));
    this.score = new Score(this.sk, (n, v) => this.said(n, v));
    this.cam = new ChaseCam(this.park.col);

    this.atlases = {};
    this.deckTex = {};
    const deck = await this.deckFor(DECKS.find((k) => k.id === d.deck));
    const atlas = this.atlasFor(KITS.find((k) => k.id === d.kit));
    this.rig = new Rig(atlas, deck).addTo(this.world.scene);
    this.showroom = new Showroom((k) => this.atlasFor(k), (k) => this.deckFor(k));
    this.showroom.build(atlas, deck);
    this.dress();

    this.con.resize();
    this.friends = new Friends(this);
    this.ui = new UI(this.con, $("hits"), this.logos);
    this.hud = new Hud(this.ui);
    if (this.music.track) { this.hud.toast = 5; this.covers.load(this.music.track); }
    this.input = new Input(window, (c) => this.command(c), (a) => this.menu(a));
    this.touchpad = new Touch($("touch"), this.input);
    this.prev = new Vector3().copy(this.sk.p);
    this.draw = new Vector3().copy(this.sk.p);
    this.off = new Vector3();
    this.look();

    /* A keyboard sliding up is not a new screen size. */
    window.addEventListener("resize", () => { if (!document.activeElement || document.activeElement.tagName !== "INPUT") this.con.resize(); });
    document.addEventListener("focusout", (e) => { if (e.target.tagName === "INPUT") { window.scrollTo(0, 0); this.con.resize(); } });
    document.addEventListener("visibilitychange", () => { if (document.hidden && this.screen === screens.play) this.go("pause"); if (document.hidden) this.sfx.suspend(); });
    window.addEventListener("pagehide", (e) => { this.progress.save(); if (!e.persisted) this.friends.room.leave(); });

    this.demo();
    this.go("title");
    if (this.friends.invited) this.go("friends");
    else if (this.link.trip) this.go("run");
    else if (this.link.go_) this.go("free", SPOTS.find((s) => s.id === this.link.at) || null);
    this.last = performance.now();
    document.body.classList.add("ready");
    requestAnimationFrame((t) => this.frame(t));
  }

  /* ---------------- wardrobe and settings ---------------- */

  atlasFor(kit) { return (this.atlases[kit.id] = this.atlases[kit.id] || pixelTexture(paintAtlas(kit, this.logos))); }
  async deckFor(deck) { return (this.deckTex[deck.id] = this.deckTex[deck.id] || pixelTexture(await paintDeck(deck, this.logos, (id) => `/${id}-cover-480.webp`))); }

  dress() {
    const d = this.progress.d, kit = KITS.find((k) => k.id === d.kit), deck = DECKS.find((k) => k.id === d.deck);
    const atlas = this.atlasFor(kit);
    this.rig.mat.uniforms.map.value = this.rig.board.userData.mat.uniforms.map.value = atlas;
    this.rig.fit(kit);
    if (this.friends) this.friends.wear();
    this.deckFor(deck).then((t) => { this.rig.board.userData.deck.uniforms.map.value = t; this.showroom.wear(t); });
  }

  look() {
    const s = this.progress.d.set;
    this.con.crt = s.crt;
    this.cam.shakeOn = s.shake;
    this.con.resize();
    this.progress.save();
  }

  /* ---------------- getting around ---------------- */

  go(act, spot) {
    if (this.link.trip && !this.link.over && this.mode === "run" && this.playing) { // a leg of the triple: one go, and out is back to the shelf
      if (act === "title") return this.link.to("/play");
      if (act === "restart" || act === "free" || act === "run") return this.link.say("NO DO-OVERS ON THE TRIPLE");
    }
    switch (act) {
      case "hop": return this.link.hop();
      case "run": case "free": this.mode = act; this.sfx.play("ok"); this.start(spot, act === "free" && !spot && this.friends.on ? this.friends.line() : null); if (act === "free" && !spot && this.friends.on) this.meet(true); return;
      case "meet": this.go("resume"); return this.meet();
      case "battle": if (this.screen === screens.pause) this.go("resume"); return this.friends.call();
      case "restart": return this.start(spot);
      case "resume": this.sfx.play("ok"); this.screen = screens.play; this.input.begin(); break;
      case "pause": if (this.screen === screens.play) { this.input.end(); this.sfx.suspend(); this.sfx.play("back"); } this.sel = 0; this.screen = screens.pause; break;
      /* In a room, the way out of a run is back to the room. */
      case "title": case "room":
        if (this.friends.on) {
          if (act === "room" || this.friends.stage !== "called") this.friends.quit(); // backing out of a menu is not backing out of a battle
          if (this.mode !== "demo") this.demo();
          this.input.end(); this.sfx.play(act === "room" ? "ok" : "back");
          this.sel = 0; this.screen = screens.room;
          break;
        }
        if (this.mode !== "demo") this.demo();
        if (this.screen) this.sfx.play("back");
        this.sel = 0; this.screen = screens.title; this.input.end();
        break;
      default:
        this.from = this.screen === screens.play ? "play" : this.screen === screens.pause ? "pause" : "title";
        if (this.from === "play") { this.input.end(); this.sfx.suspend(); }
        this.sfx.play("ok");
        this.screen = screens[act];
        if (act === "map") this.progress.d.taught.map = 1;
        if (this.screen.enter) this.screen.enter(this);
    }
    this.screenT = 0;
    this.playing = this.screen === screens.play;
    document.body.classList.toggle("playing", this.playing);
  }

  /* Say it for anyone who is listening rather than looking. */
  tell(s) { $("live").textContent = s; }

  /* Drop in beside someone. quiet: do not mention it if there is nobody to join. */
  meet(quiet) {
    const s = this.friends.mates.spot(this.sk.p);
    if (!s) { if (!quiet) this.hud.call("NOBODY ASHORE", "they are at sea, or not skating yet", C.mist, 1.6); return; }
    if (this.score.combo) this.score.bank();
    /* A step to one side of them if there is ground there. */
    for (const k of [1.3, -1.3]) { const x = s.p.x - s.f.z * k, z = s.p.z + s.f.x * k, h = this.park.col.ray(x, s.p.y + 1, z, 0, -1, 0, 2); if (h && Math.abs(h.y - s.p.y) < 0.4 && h.ny > 0.9 && !this.park.inside({ x, y: h.y, z })) { s.p.set(x, h.y, z); break; } }
    this.sk.reset(s);
    this.ferry.reset(s.p.x < -950 ? "b" : "a");
    this.arrive();
    this.fade = 0.16;
    this.hud.call("MEET UP", "you and " + s.name, C.aqua, 1.3);
  }

  back() { this.sfx.play("back"); this.screen.back(this); }
  /* Leave a sub-screen for wherever it was opened from. */
  up() { this.go(this.from === "play" ? "resume" : this.from === "pause" ? "pause" : "title"); }
  leave() { this.music.handoff(storage("sessionStorage")); this.progress.save(); }

  hover(i) { if (this.sel !== i) { this.sel = i; this.sfx.play("move", 0.6); if (this.screen.moved) this.screen.moved(this); } }

  command(c) {
    const s = this.screen;
    if (this.link.open || this.link.gone) return this.link.nav(c);
    if (c === "use") { const d = this.door(); if (d) this.link.to(d[1]); return; }
    if (c === "restart" && this.link.trip) return;
    if (c === "music") { if (performance.now() - (this.wokeAt || -1e4) > 700) this.music.toggle(); return; }
    if (c === "next") return this.music.next(true);
    if (c === "sfx") { const q = this.progress.d.set; q.sfxOn = !this.sfx.on; if (q.sfxOn && !q.sfx) q.sfx = 0.7; this.sfx.setVolume(q.sfx); this.sfx.setOn(q.sfxOn); this.progress.save(); this.sfx.play("ok"); return; }
    if (c === "typed") { if (s.typed) s.typed(this); return; }
    if (c === "restart" && this.friends.on) {
      if (s === screens.standings) return this.friends.call();
      if (this.friends.vs && (s === screens.play || s === screens.pause)) { this.hud.call("NO DO-OVERS", "one clock for everybody", C.rust, 1.1); this.sfx.play("back"); return; }
    }
    if (c === "restart") { if (s === screens.play || s === screens.pause || s === screens.results) this.start(); return; }
    if (c === "map") { if (s === screens.play || s === screens.pause || s === screens.title) this.go("map"); else if (s === screens.map) this.back(); return; }
    if (c === "pause") { if (s === screens.play) this.go("pause"); else if (s !== screens.title) this.back(); return; }
    if (c === "ok" && s.ok) return s.ok(this);
    if (c === "back" && s !== screens.play) this.back();
  }

  menu(a) {
    if (this.link.open || this.link.gone) return this.link.nav(a);
    const s = this.screen;
    if (!s || !s.count) return;
    if (a === "jump") return s.ok && s.ok(this);
    if (s.dir) return s.dir(this, a);
    const n = s.count(this), flat = s.horizontal || s === screens.results;
    let d = 0;
    if (a === "up" || a === "down") d = flat ? 0 : a === "up" ? -1 : 1;
    if (a === "left" || a === "right") { if (s.side) return s.side(this, a === "left" ? -1 : 1); if (flat) d = a === "left" ? -1 : 1; }
    if (!d || n < 2) return;
    this.sel = (this.sel + d + n) % n;
    this.sfx.play("move");
    if (s.moved) s.moved(this);
  }

  /* ---------------- runs ---------------- */

  /* Zero to rolling in one frame. The music is not touched. */
  start(spot, line) {
    const d = this.progress.d;
    this.sk.rng = Math.random;
    /* Timed runs always drop in at the Plaza. Free skate goes where you say, or back to the last place you reached. */
    const s = this.mode === "free" && !line ? spot || this.here || SPOTS[0] : SPOTS[0];
    this.reset(line || spawnAt(s));
    this.ferry.reset(s.isle ? "b" : "a");
    this.here = s;
    this.spotT = 0;
    this.sailed = false;
    this.free = false;
    this.run = { timed: this.mode === "run", score: 0, stats: this.score.stats, flags: { spin: 0, stairflip: false, hill: 0, bridge: false, north: false }, been: d.spots, goals: [], unlocks: [], rank: 0, best: false };
    this.aim = this.mode === "run" && d.runs && !line ? this.progress.nextGoal() : null;
    this.clock = RUN_SECONDS;
    this.overT = 0;
    this.ending = 0;
    this.warned = 11;
    this.screen = screens.play;
    this.screenT = 0;
    this.playing = true;
    this.lessonT = 0;
    this.result = null;
    this.input.begin();
    this.fade = 0.12;
    this.cam.cam.clearViewOffset();
    document.body.classList.add("playing");
    if (this.mode === "run" && !d.taught.go && !line) { d.taught.go = 1; this.hud.call("ROLL IN", "two minutes, one city. land what you start.", C.aqua, 1.9); }
  }

  /* Everybody on the line. From here the battle's clock is the clock. */
  lineUp(spawn) { this.mode = "run"; this.start(null, spawn); }

  reset(spawn) {
    this.sk.reset(spawn);
    this.score.reset();
    this.hud.reset();
    this.world.particles.list.length = 0;
    for (const m of this.world.records) m.visible = true;
    this.world.press.visible = true;
    this.arrive();
  }

  /* The skater has just been put somewhere else: bring everything that follows them. */
  arrive() {
    this.prev.copy(this.sk.p);
    this.off.set(0, 0, 0);
    this.acc = 0; this.slow = 0; this.glitch = 0;
    this.cam.snap(this.sk);
    this.world.land.position.set(0, 0, 0); this.world.land.updateMatrix(); this.world.land.updateMatrixWorld(true);
    this.world.stream(this.sk.p, 90);
  }

  demo() {
    this.mode = "demo";
    this.here = null;
    this.sk.rng = seeded(DEMO.seed);
    this.ferry.reset();
    this.reset();
    this.tape = playTape(DEMO.runs);
    this.cam.shot = null;
    this.sfx.suspend();
  }

  finish() {
    this.sk.freeze = true;
    this.input.end();
    if (this.score.combo) this.score.bank();
    const s = this.score;
    this.checkGoals();
    const r = this.progress.finish(s.score, s.stats, Date.now());
    this.result = { ...r, score: s.score, stats: s.stats, goals: this.run.goals, unlocks: [...this.run.unlocks, ...r.unlocks] };
    this.sel = 0;
    const vs = this.friends.vs;
    if (vs) this.friends.done(s.score, s.stats.bestCombo);
    this.screen = vs ? screens.standings : screens.results;
    this.screenT = 0;
    this.playing = false;
    if (this.link.trip) this.link.done(s.score);
    document.body.classList.remove("playing");
    this.tell(`Run over. Score ${s.score}. ${r.pb ? "New personal best." : "Best " + this.progress.d.pb + "."} ${vs ? "Waiting for the others." : "Press R to go again."}`);
  }

  tickRun(dt) {
    if (this.mode !== "run") return;
    const sk = this.sk, race = this.friends.racing;
    if (race && this.friends.held) return;
    /* The clock waits for the first crossing, so the Island fits in a run. Going round in circles on the boat does not pay. */
    this.free = !race && this.ferry.sailing && this.sailed === 1 && this.clock > 0;
    if (this.free) return;
    if (this.clock > 0) {
      this.clock = race ? this.friends.left : Math.max(0, this.clock - dt);
      const s = Math.ceil(this.clock);
      if (s < this.warned && s > 0) { this.warned = s; this.sfx.play("tick", 1.3, s <= 3 ? 1.5 : 1); }
      if (this.clock === 0) this.sfx.play("horn", 0.9);
      return;
    }
    /* Time is up, but whatever you are in the middle of still counts. */
    this.overT += dt;
    const rest = sk.state === GROUND && !sk.manual && !this.score.combo;
    if (sk.state === BAIL) this.ending += dt; else if (rest) this.ending += dt * 3;
    if (this.ending > 0.9 || this.overT > 15) this.finish();
  }

  /* All aboard. */
  boat(name, to, dx, dz) {
    const quiet = this.mode === "demo";
    if (name === "sail") {
      this.sailed = (this.sailed || 0) + 1;
      if (quiet) return;
      this.sfx.play("ship", 1);
      this.score.stats.ferry++;
      this.hud.card = { n: to === "island" ? "TO THE ISLAND" : "TO THE MAINLAND", s: this.mode === "run" && this.sailed === 1 && !this.friends.racing ? "clock stopped until she docks" : "skate the car deck while you wait", t: 0 };
      this.checkGoals();
      return;
    }
    /* Docked: the rider has just been moved to the far berth, so everything that follows them moves too. */
    for (const q of [this.prev, this.draw, this.cam.focus]) { q.x += dx; q.z += dz; }
    for (const q of this.world.particles.list) { q.x += dx; q.z += dz; }
    if (!quiet) this.sfx.play("ship", 0.7, 1.12);
  }

  /* Where are you, and have you been here before? */
  place(dt) {
    const sk = this.sk;
    if (this.here && this.here.id === "lonsdale" && sk.f.z > 0.5) this.run.flags.hill = Math.max(this.run.flags.hill, sk.speed * 3.6);
    this.spotT -= dt;
    if (this.spotT > 0 || this.ferry.sailing || sk.state === BAIL) return;
    this.spotT = 0.2;
    const s = this.park.spotAt(sk.p);
    if (!s || (this.shown === s.id && s === this.here)) return;
    this.here = s; this.shown = s.id;
    const seen = this.score.stats.spots, d = this.progress.d, now = !seen[s.id], fresh = !d.spots[s.id];
    if (s.id === "lions" || s.id === "second") this.run.flags.bridge = true;
    else if (this.run.flags.bridge && ["quay", "lonsdale", "seylynn", "horseshoe"].includes(s.id)) this.run.flags.north = true;
    if (now) { seen[s.id] = 1; if (this.screenT > 0.5) this.score.visit(fresh); }
    if (fresh) { d.spots[s.id] = 1; this.progress.save(); }
    this.hud.card = { n: s.n, s: s.s, t: 0, no: fresh ? this.progress.spotCount : 0, pts: now && this.screenT > 0.5 ? (fresh ? 1000 : 250) : 0 };
    if (now) this.sfx.play(fresh ? "stamp" : "tick", 1);
    this.passed();
    this.checkGoals();
  }

  checkGoals() {
    const r = this.run;
    if (!r) return;
    r.score = this.score.score;
    for (const g of this.progress.checkGoals(r)) { r.goals.push(g); this.hud.push("GOAL", g.name, C.gold); this.sfx.play("goal"); this.progress.save(); }
    for (const u of this.progress.checkUnlocks()) { r.unlocks.push(u); this.hud.push(u.type === "deck" ? "NEW BOARD" : "NEW KIT", u.item.name, C.aqua); }
  }

  /* ---------------- events ---------------- */

  on(name, d) {
    const demo = this.mode === "demo", sk = this.sk, fx = this.world.particles, sfx = this.sfx, mute = demo;
    const say = (n, v, r) => { if (!mute) sfx.play(n, v, r); };
    this.score.on(name, d); // the demo keeps score too, unseen: a full meter changes how the rider moves
    const vary = 0.94 + Math.random() * 0.12;
    switch (name) {
      case "ollie":
        say("pop", 0.7 + (d || 0) * 0.35, vary * (1.08 - (d || 0) * 0.14));
        this.taught("ollie");
        break;
      case "land":
        this.rig.onLand(d.impact);
        say("land", Math.min(1.2, 0.35 + d.impact * 0.07), vary * (d.impact > 8 ? 0.86 : 1));
        fx.emit(d.impact > 6 ? 9 : 4, sk.p, { vy: 0.9, spread: 1.4, g: 2, life: 0.4, size: 0.05, grow: 0.16, colours: DUST });
        if (d.impact > 9) this.cam.kick(0.35);
        if (d.sketchy) { say("screech", 0.6); }
        break;
      case "flick": say("flick", 0.8, vary); break;
      case "catch": say("catch", 0.8, vary); break;
      case "grab": say("grab", 0.8, vary); break;
      case "revert": say("screech", 0.9, vary); fx.emit(6, sk.p, { vy: 0.5, spread: 1.2, g: 1, life: 0.4, size: 0.05, grow: 0.2, colours: DUST }); break;
      case "manualStart": this.taught("manual"); break;
      case "towStart":
        this.taught("skitch");
        say("clack", 0.9, 0.8);
        if (!demo) this.hud.call("HANGING ON", d.name.toLowerCase() + ", let go to slingshot", C.aqua, 1.5);
        break;
      case "towEnd": say("scrape", 0.5, 1.3); this.checkGoals(); break;
      case "honk": say("honk", 0.8, d.kind === "van" ? 1.35 : 1); break;
      case "grindStart":
        this.off.set(sk.offX || 0, 0, sk.offZ || 0);
        this.taught("grind");
        if (d.rail.kind === "metal" || d.rail.kind === "coping") say("clank", 0.75, vary * (d.rail.name === "pipeline" ? 0.7 : 1)); else say("clack", 1, vary * (d.rail.kind === "wood" ? 0.8 : 1));
        break;
      case "bail":
        this.rig.onBail(sk);
        say("slam", 1, vary); say("clatter", 0.8, vary);
        this.cam.kick(0.85);
        this.slow = 0.1;
        if (!demo) this.glitch = this.calm ? 0.15 : 0.75;
        fx.emit(14, sk.p, { vy: 1.8, spread: 2.2, g: 7, life: 0.5, size: 0.05, grow: 0.1, colours: DUST });
        break;
      case "tumble": say("slam", 0.45, 1.2); fx.emit(5, sk.p, { vy: 0.8, spread: 1.4, g: 2, life: 0.35, size: 0.05, grow: 0.15, colours: DUST }); break;
      case "splash":
        say("splash", 1, vary);
        for (const c of [WET, [[0.86, 0.9, 0.87]]]) fx.emit(26, { x: sk.p.x, y: -2.4, z: sk.p.z }, { vy: 5, spread: 2.6, g: 11, life: 0.8, size: 0.09, colours: c });
        if (!demo) { this.glitch = this.calm ? 0.15 : 0.6; this.fade = 0.16; }
        break;
      case "lost": if (!demo) { this.glitch = this.calm ? 0.15 : 0.6; this.fade = 0.16; } break;
      case "bonk": say("clack", 0.9, 0.7); this.cam.kick(0.25); break;
      case "scrape": say("scrape", 0.6, vary); break;
      case "trick": if (d.kind === "flip" || d.kind === "special") this.taught("flip"); if (d.kind === "grab") this.taught("grab"); if (d.kind === "special") { this.glitch = Math.max(this.glitch, 0.25); this.hud.call(d.name.toUpperCase(), "", C.rust, 1.1); } break;
      default:
    }
  }

  said(name, d) {
    if (name === "bank") this.rig.onBank(d.combo.mult >= 4);
    if (this.mode === "demo") return;
    const { hud, sfx, run } = this;
    switch (name) {
      case "bank":
        hud.bank(d);
        this.friends.bank(d.total);
        sfx.play(d.total >= 12000 ? "big" : "bank", Math.min(1.1, 0.4 + d.total / 9000), 1 + Math.min(0.35, d.combo.mult * 0.025));
        if (d.total >= 25000) this.cam.kick(0.4);
        { const fresh = { gap: [], trick: [] };
          for (const it of d.combo.items) {
            if (it.gap ? !GAP_NAMES.includes(it.name) : it.kind === "spin") continue;
            if (this.progress.learn(it.name, it.gap)) fresh[it.gap ? "gap" : "trick"].push(it.name);
          }
          for (const k of ["trick", "gap"]) if (fresh[k].length) hud.push(`NEW ${k.toUpperCase()}${fresh[k].length > 1 ? "S" : ""}`, fresh[k].join(", "), k === "gap" ? C.gold : C.aqua);
        }
        this.passed();
        this.checkGoals();
        break;
      /* Each trick in a combo sounds one step higher, so you can hear how much is riding on it. */
      case "trick": { const n = this.score.combo ? this.score.combo.mult : 0; if (n > 1) sfx.play("note", 0.5, 2 ** (SCALE[Math.min(n - 2, SCALE.length - 1)] / 12)); } break;
      case "hop": hud.linked = 0.6; sfx.play("tick", 0.9, 1.5); this.taught("hop"); break;
      case "lost": hud.lost(d); sfx.play("lost", d.lost > 500 ? 1 : 0.5); break;
      case "gap":
        hud.call(d.name.toUpperCase(), "+" + d.pts, C.gold, 1.2);
        sfx.play("gap");
        if (STAIRS.has(d.name) && d.flips.some((f) => /Kickflip/.test(f))) run.flags.stairflip = true;
        this.checkGoals();
        break;
      case "spin": run.flags.spin = Math.max(run.flags.spin, d); if (d >= 540) this.checkGoals(); break;
      case "sketchy": hud.call("SKETCHY", "", C.mist, 0.7); break;
      case "red": if (d) { hud.call("IN THE RED", "flip and grab together: special", C.rust, 1.6); sfx.play("red"); } break;
      default:
    }
  }

  /* Names on the board go by while you skate, not only afterwards. */
  passed() {
    if (this.mode !== "run") return;
    const r = this.run, s = this.score.score, pb = this.progress.d.pb, n = HOUSE_SCORES.filter(([, v]) => s >= v).length;
    if (n > r.rank) { r.rank = n; this.hud.push("PASSED", HOUSE_SCORES[n - 1][0], C.rust); }
    if (pb && s > pb && !r.best) { r.best = true; this.hud.call("NEW BEST", "and still going", C.gold, 1.8); this.sfx.play("goal"); }
  }

  taught(k) { if (this.mode !== "demo") this.progress.d.taught[k] = 1; }

  /* Standing somewhere that leads to another tape? */
  door() { if (this.mode !== "free" || !this.playing || this.friends.on) return null; const s = this.park.spotAt(this.sk.p); return (s && DOORS[s.id]) || null; }

  lesson(dt) {
    const way = this.door();
    if (way !== this.way) { this.way = way; this.wayT = 0; }
    if (way && !this.input.touched && (this.wayT += dt) < 9) { this.hint = way[0]; return; }
    /* From the second run on, open with one goal. Lessons wait until it has gone. */
    if (this.aim && this.playing) {
      const s = RUN_SECONDS - this.clock;
      this.hint = s > 0.4 && !this.run.goals.includes(this.aim) ? "THIS RUN:  " + this.aim.name.replace(/ in (a|one) run$/, "") : null;
      if (s > 5) this.aim = null;
      return;
    }
    const t = this.progress.d.taught, cars = this.park.traffic;
    /* The first time something with a bumper comes by, say what it is for. */
    if (!t.skitch && this.playing && cars && this.sk.p.x < -1060 && cars.near(this.sk.p).d < 40) { this.hint = SKITCH[this.input.touched ? 2 : 1]; return; }
    const next = this.playing ? LESSONS.find(([k]) => !t[k]) : null;
    if (!next) { this.hint = null; return; }
    if (this.lessonKey !== next[0]) { this.lessonKey = next[0]; this.lessonT = 0; }
    this.lessonT += dt;
    /* Wait a beat, show for a while, then get out of the way and try again later. */
    const phase = this.lessonT % 16;
    this.hint = phase > 1.6 && phase < 10 ? next[this.input.touched ? 2 : 1] : null;
  }

  pickups() {
    const p = this.sk.p, w = this.world, near = (m, r) => m.visible && Math.hypot(m.position.x - p.x, m.position.y - p.y - 0.8, m.position.z - p.z) < r;
    w.records.forEach((m, i) => {
      if (!near(m, 1.35)) return;
      m.visible = false;
      const pts = this.score.pickup("record");
      this.sfx.play("vinyl", 1, 1 + i * 0.06);
      w.particles.emit(14, m.position, { vy: 2, spread: 2.4, g: 5, life: 0.6, size: 0.06, colours: CHIPS });
      this.hud.push(`45  ${this.score.stats.records} OF 5`, "+" + pts, C.aqua);
      this.passed();
      if (this.score.stats.records === 5) this.hud.call("FULL SET", "all five 45s", C.gold, 1.6);
      this.checkGoals();
    });
    if (near(w.press, 1.7)) {
      w.press.visible = false;
      this.score.pickup("press");
      this.sfx.play("vinyl"); this.sfx.play("goal");
      w.particles.emit(26, w.press.position, { vy: 2.4, spread: 3, g: 4, life: 0.9, size: 0.07, colours: [[0.95, 0.8, 0.4], [0.95, 0.93, 0.85]] });
      this.passed();
      this.hud.call("TEST PRESSING", "+5,000", C.gold, 2);
      this.checkGoals();
    }
  }

  /* ---------------- the frame ---------------- */

  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    const real = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.tick(real);
  }

  tick(real) {
    const { sk, input } = this;
    this.time += real;
    this.screenT += real;
    input.poll();
    this.music.update(real);

    const paused = this.mode !== "demo" && [screens.pause, screens.options, screens.map].includes(this.screen);
    let dt = Math.min(real, 0.05);
    if (paused) dt = 0;
    /* In a room the trucks run on everyone's clock. Drift back onto it if we have fallen behind; jump if we are miles off. */
    let pace = 1;
    if (this.friends.on) {
      const late = this.friends.room.now() / 1000 - this.road;
      if (Math.abs(late) > 1.5) { if (sk.tow) { this.on("towEnd", sk.tow); sk.tow = null; } this.road += late; } else pace += Math.max(-0.12, Math.min(0.12, late * 0.6));
    }
    if (this.slow > 0) { this.slow -= real; dt *= 0.18; }

    this.acc += dt;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.prev.copy(sk.p);
      let inp = IDLE;
      if (this.playing) { inp = trick(input.sample(), sk, this.easy); if (this.friends.held) inp = WAIT; }
      else if (this.mode === "demo") { inp = this.tape(); if (!inp) { this.demo(); this.fade = 0.25; inp = IDLE; } }
      this.road += STEP * pace;
      if (this.park.traffic) this.park.traffic.set(this.road);
      sk.step(STEP, inp);
      this.ferry.step(STEP, sk);
      if (this.playing || this.mode === "demo") this.score.tick(STEP);
      if (this.playing) this.tickRun(STEP);
    }
    if (this.playing) { this.pickups(); this.place(dt); }
    this.world.sail(this.ferry);
    if (dt) this.lesson(dt);

    const p = this.draw, jump = this.prev.distanceToSquared(sk.p) > 0.6;
    if (jump) p.copy(sk.p); else p.lerpVectors(this.prev, sk.p, this.acc / STEP);
    this.off.multiplyScalar(Math.exp(-dt * 15));
    p.add(this.off);

    if (dt) {
      this.rig.beat = this.music.level(this.time);
      this.rig.update(dt, sk, p, this.park);
      this.shade(dt, p);
      this.trails(dt, p);
    }
    const title = this.mode === "demo", W = this.con.uiW;
    if (title) this.cam.tripod(dt || 0.001, p, sk); else if (dt) this.cam.follow(dt, sk, p);
    const cam = this.cam.cam;
    if (cam.aspect !== this.con.aspect) { cam.aspect = this.con.aspect; cam.updateProjectionMatrix(); }
    if (title && this.screen === screens.title) cam.setViewOffset(W, this.con.uiH, -Math.min(118, W * 0.18), 0, W, this.con.uiH); else if (cam.view && cam.view.enabled) cam.clearViewOffset();
    /* Draw the traffic at the same moment the rider is drawn at, or it shivers. */
    const cars = this.park.traffic;
    if (cars) cars.set(this.road - (STEP - this.acc) * pace);
    this.friends.tick(real, dt, paused);
    this.world.placeShadow(p, sk.f);
    this.world.update(dt || real, this.time, cam, this.music.level(this.time));
    this.sfx.ride(sk, this.playing || (this.screen === screens.results && dt > 0), cars && sk.p.x < -1000 ? cars.near(sk.p) : null);

    /* interface */
    const { ui, hud } = this;
    hud.update(real);
    ui.begin();
    if (this.playing) hud.draw(this, real);
    if (this.screen.draw) this.screen.draw(this);
    this.friends.banner(ui);
    hud.strip(this);
    ui.end();

    const u = this.con.u;
    this.glitch = Math.max(0, this.glitch - real * 2.6);
    u.uGlitch.value = this.glitch * (this.calm ? 0.3 : 1);
    this.fade = Math.max(0, this.fade - real);
    u.uFade.value = 1 - Math.min(1, this.fade * 7);
    const room = this.screen === screens.boards;
    if (room) this.showroom.update(real, this.con.aspect);
    this.con.render(this.world.scene, cam, this.time, room ? [[this.showroom.scene, this.showroom.cam]] : null);
  }

  /* The rider goes dark indoors and under things, like everything else in the lot already does. */
  shade(dt, p) {
    this.shadeT = (this.shadeT || 0) - dt;
    if (this.shadeT <= 0) {
      this.shadeT = 0.08;
      const col = this.park.col;
      const sun = col.ray(p.x, p.y + 0.9, p.z, -0.42, 0.74, 0.52, 30, true), sky = col.ray(p.x, p.y + 0.9, p.z, 0.05, 1, 0.02, 30, true);
      this.lit = sky ? 0.6 : sun ? 0.82 : 1.04;
    }
    this.light = (this.light || 1) + ((this.lit || 1) - (this.light || 1)) * Math.min(1, dt * 8);
    this.rig.setLight(this.light);
  }

  trails(dt, p) {
    const sk = this.sk, fx = this.world.particles;
    this.dustT = (this.dustT || 0) - dt;
    if (this.dustT > 0) return;
    this.dustT = 0.03;
    const back = { vx: -sk.f.x * sk.speed * 0.18, vz: -sk.f.z * sk.speed * 0.18 };
    if (sk.state === GRIND) {
      const metal = sk.grind.rail.kind === "metal" || sk.grind.rail.kind === "coping";
      if (metal) fx.emit(2, p, { ...back, vy: 1.5, spread: 1.1, g: 12, life: 0.3, size: 0.022, colours: SPARKS });
      else fx.emit(1, p, { ...back, vy: 0.7, spread: 0.6, g: 5, life: 0.35, size: 0.035, grow: 0.08, colours: sk.grind.rail.kind === "wood" ? CHIPS : DUST });
    } else if (sk.state === GROUND && Math.abs(sk.turn) > 0.85 && sk.speed > 10.5) fx.emit(1, p, { vy: 0.4, spread: 0.5, g: 1, life: 0.3, size: 0.03, grow: 0.15, colours: DUST });
    if (sk.red && sk.state !== BAIL && Math.random() < 0.3) fx.emit(1, { x: p.x, y: p.y + (sk.state === AIR ? 0 : 0.05), z: p.z }, { ...back, vy: 0.9, spread: 0.5, g: -1, life: 0.35, size: 0.026, colours: [[0.86, 0.36, 0.2], [0.95, 0.68, 0.3]] });
  }

  kick() { this.world.particles.emit(30, this.sk.p, { vy: 4, spread: 2.6, g: 5, life: 1.1, size: 0.05, colours: CHIPS }); }
}

const WAIT = { ...IDLE, y: -1 }; // on the line, brake on
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; // semitones up from the first linked trick
const DUST = [[0.72, 0.72, 0.66], [0.62, 0.64, 0.6], [0.8, 0.79, 0.72]];
const SPARKS = [[1, 0.86, 0.5], [1, 0.68, 0.3], [1, 0.95, 0.8]];
const WET = [[0.42, 0.54, 0.53], [0.56, 0.68, 0.65]];
const CHIPS = [[0.53, 0.69, 0.65], [0.79, 0.38, 0.25], [0.86, 0.84, 0.77], [0.85, 0.7, 0.36]];

/* Sleeves for the music strip, shrunk to 30 fat pixels. */
class Covers {
  constructor() { this.map = new Map(); }
  get(t) { return t && this.map.get(t.release.id); }
  load(t) {
    const id = t.release.id;
    if (this.map.has(id)) return;
    this.map.set(id, null);
    loadImage(t.cover).then((img) => {
      if (!img) return;
      const c = document.createElement("canvas"); c.width = c.height = 30;
      const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, 30, 30);
      this.map.set(id, c);
    });
  }
}

/* ------------------------------------------------------------------ */

function fail(why) {
  document.body.classList.add("failed");
  $("say").textContent = why;
}

const probe = document.createElement("canvas").getContext("webgl2");
if (!probe) fail("This needs WebGL 2, which this browser has turned off or does not have. Any current Chrome, Edge, Firefox or Safari will run it.");
else {
  const lose = probe.getExtension("WEBGL_lose_context");
  if (lose) lose.loseContext();
  const game = new Game();
  window.skate = game;
  game.boot().catch((e) => { console.error(e); fail("The city did not load. Refresh to try again."); });
}
